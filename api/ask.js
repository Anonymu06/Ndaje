import crypto from "node:crypto";

export const config = { maxDuration: 60 };

// Limiteur en mémoire : best-effort, par instance serverless (suffit contre un essai de codes naïf).
const hits = new Map();
function tooMany(key, max, windowMs) {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  arr.push(now);
  hits.set(key, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > max;
}

function safeEqual(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function fail(res, status, code, message) {
  return res.status(status).json({ error: { code, message } });
}

export default async function handler(req, res) {
  if (req.method !== "POST") return fail(res, 405, "METHOD", "Méthode non autorisée");

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (tooMany(`req:${ip}`, 40, 60_000)) return fail(res, 429, "RATE", "Trop de requêtes, réessaie dans une minute");

  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return fail(res, 401, "AUTH", "Connecte-toi à ton compte pour utiliser l'IA");
  try {
    const authCheck = await fetch("https://kckiyrtkhpdhjsrcmkjo.supabase.co/auth/v1/user", {
      headers: { apikey: "sb_publishable_9hdw4HnY0wrAWWqZZrfzIg_YWPV5ugx", Authorization: `Bearer ${token}` }
    });
    if (!authCheck.ok) return fail(res, 401, "AUTH", "Session expirée, reconnecte-toi");
  } catch {
    return fail(res, 502, "AUTH_CHECK", "Vérification de session impossible");
  }

  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) return fail(res, 500, "CONFIG", "GEMINI_API_KEY manquante sur Vercel");

  // Le client n'envoie que les contenus et la config de génération ; le modèle est choisi côté serveur.
  const input = (req.body && req.body.body) || {};
  if (!Array.isArray(input.contents) || input.contents.length === 0) return fail(res, 400, "BAD_REQUEST", "Requête invalide");
  const payload = { contents: input.contents };
  if (input.systemInstruction) payload.systemInstruction = input.systemInstruction;
  const gc = input.generationConfig || {};
  payload.generationConfig = {
    responseMimeType: gc.responseMimeType === "application/json" ? "application/json" : "text/plain",
    maxOutputTokens: Math.min(Number(gc.maxOutputTokens) || 4096, 8192),
    temperature: Math.min(Math.max(Number(gc.temperature) || 0.65, 0), 1.5)
  };
  const serialized = JSON.stringify(payload);
  if (serialized.length > 400_000) return fail(res, 413, "TOO_LARGE", "Requête trop volumineuse");

  // Modèles par défaut : Gemini 3.8 Flash, puis 3.5 Flash-Lite si le premier n'est pas disponible. Les variables GEMINI_MODELS/GEMINI_MODEL restent facultatives.
  const models = (process.env.GEMINI_MODELS || process.env.GEMINI_MODEL || "gemini-3.8-flash,gemini-3.5-flash-lite")
    .split(",").map((m) => m.trim()).filter(Boolean);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 55_000);
  try {
    let last = null;
    for (const model of models) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const upstream = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: serialized,
        signal: ctrl.signal
      });
      const text = await upstream.text();
      last = { status: upstream.status, text };
      if (upstream.status === 404 && models.length > 1) continue; // modèle introuvable : essaie le suivant
      break;
    }
    res.status(last.status).setHeader("Content-Type", "application/json; charset=utf-8");
    return res.send(last.text);
  } catch (err) {
    const aborted = err && err.name === "AbortError";
    return fail(res, aborted ? 504 : 502, "UPSTREAM", aborted ? "Délai dépassé côté Gemini" : "Erreur proxy Gemini");
  } finally {
    clearTimeout(timer);
  }
}
