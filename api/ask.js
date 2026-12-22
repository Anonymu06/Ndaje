export const config = { maxDuration: 60 };

const hits = new Map();
function tooMany(key, max, windowMs) {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter(t => now - t < windowMs);
  arr.push(now);
  hits.set(key, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > max;
}
function fail(res, status, code, message, retryAfter) {
  if (retryAfter) res.setHeader("Retry-After", String(retryAfter));
  return res.status(status).json({ error: { code, message, ...(retryAfter ? { retryAfter } : {}) } });
}
const str = { type: "STRING" };
const list = items => ({ type: "ARRAY", items });
const obj = (properties, required = Object.keys(properties)) => ({ type: "OBJECT", properties, required });
const meetingSchema = obj({
  infos_suffisantes: { type: "BOOLEAN" },
  questions_manquantes: list(str),
  interventions: list(obj({ dot_id: str, repond_a: str, type_livrable: str, message: str,
    bloque: { type: "BOOLEAN" }, critere_factuel: str })),
  decision_finale: str, livrable_final: str,
  synthese_awa: obj({ tranche: str, a_verifier_en_reel: str }),
  actions: list(str),
  analyse_structuree: obj({
    faits: list(str), hypotheses: list(str),
    options: list(obj({ option: str, avantages: str, risques: str })),
    questions_repondues: list(obj({ question: str, reponse: str })),
    verifications: list(str),
    plan: list(obj({ action: str, responsable: str, echeance: str, critere: str }))
  })
});

const documentSchemas = {
  direct: obj({ reponses: list(obj({ dot_id: str, message: str })) }),
  word: obj({ title: str, subtitle: str, sections: list(obj({
    heading: str, paragraphs: list(str), bullets: list(str), rows: list(list(str))
  }, ["heading"])) }, ["title", "sections"]),
  powerpoint: obj({ title: str, slides: list(obj({
    title: str, bullets: list(str)
  })) })
};

// Google may return RetryInfo or an HTTP Retry-After header.
export function retrySeconds(response, body) {
  const header = response.headers?.get("retry-after");
  if (header && /^\d+$/.test(header)) return Math.max(1, Number(header));
  const info = Array.isArray(body?.error?.details)
    ? body.error.details.find(d => String(d?.["@type"] || "").endsWith("RetryInfo")) : null;
  const match = /^(\d+(?:\.\d+)?)s$/.exec(String(info?.retryDelay || ""));
  return match ? Math.max(1, Math.ceil(Number(match[1]))) : null;
}

export default async function handler(req, res) {
  const t0 = Date.now();
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return fail(res, 405, "METHOD", "Méthode non autorisée");
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (tooMany("req:" + ip, 40, 60000)) return fail(res, 429, "RATE", "Trop de requêtes. Réessaie dans une minute.", 60);
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return fail(res, 401, "AUTH", "Connecte-toi à ton compte pour utiliser l’IA.");
  try {
    const auth = await fetch("https://fxymckwzsugwenyymtte.supabase.co/auth/v1/user", {
      headers: { apikey: "sb_publishable_Pz7X9UKLxnl3mnrRs0wVzA_RyNyOhK7", Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(8000)
    });
    if (!auth.ok) return fail(res, 401, "AUTH", "Session expirée, reconnecte-toi.");
  } catch { return fail(res, 502, "AUTH_CHECK", "Vérification de session impossible."); }
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) return fail(res, 500, "CONFIG", "Le service IA n’est pas configuré.");
  const input = req.body?.body || {};
  if (!Array.isArray(input.contents) || !input.contents.length ||
      !input.contents.every(c => Array.isArray(c?.parts) && c.parts.every(p => typeof p?.text === "string")))
    return fail(res, 400, "BAD_REQUEST", "Requête invalide.");
  const gc = input.generationConfig || {};
  const temp = Number(gc.temperature);
  const payload = {
    contents: input.contents,
    generationConfig: {
      responseMimeType: "application/json",
      maxOutputTokens: Math.min(12288, Math.max(256, Number(gc.maxOutputTokens) || 4096)),
      temperature: Number.isFinite(temp) ? Math.min(1.2, Math.max(0, temp)) : 0.65
    }
  };
  if (input.systemInstruction) payload.systemInstruction = input.systemInstruction;
  if (req.body?.task === "meeting") payload.generationConfig.responseSchema = meetingSchema;
  else if (Object.hasOwn(documentSchemas, req.body?.task || ""))
    payload.generationConfig.responseSchema = documentSchemas[req.body.task];
  const serialized = JSON.stringify(payload);
  if (serialized.length > 400000) return fail(res, 413, "TOO_LARGE", "Requête trop volumineuse.");
  const models = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];
  // Délais : le modèle principal garde la plus grande part ; le secours reçoit ce qui reste
  // sous le plafond de la fonction (maxDuration = 60 s, marge de sécurité incluse).
  const TOTAL_MS = 56000, FIRST_MS = 45000, MIN_FALLBACK_MS = 8000;
  const elapsed = () => (Date.now() - t0) + "ms";
  let last = null, quota = null, timedOut = false;
  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const remaining = TOTAL_MS - (Date.now() - t0);
    if (remaining < (i === 0 ? 1000 : MIN_FALLBACK_MS)) break;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), i === 0 ? Math.min(FIRST_MS, remaining) : remaining);
    let upstream, raw;
    try {
      upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: serialized, signal: ctrl.signal
      });
      raw = await upstream.text();
    } catch (e) {
      if (ctrl.signal.aborted) timedOut = true;
      console.error("[ask] appel Gemini échoué", model, ctrl.signal.aborted ? "timeout" : String(e?.message || e).slice(0, 200), elapsed());
      last = { status: 502 };
      continue;
    } finally { clearTimeout(timer); }
    if (upstream.ok) {
      try { console.log("[ask] OK", model, "finishReason=" + (JSON.parse(raw)?.candidates?.[0]?.finishReason || "?"), "taille=" + raw.length, elapsed()); } catch {}
      res.status(200).setHeader("Content-Type", "application/json; charset=utf-8");
      return res.send(raw);
    }
    let detail = {}; try { detail = JSON.parse(raw); } catch {}
    console.error("[ask] Gemini a refusé", model, upstream.status, detail?.error?.status || "", String(detail?.error?.message || raw).slice(0, 300), elapsed());
    const retry = retrySeconds(upstream, detail);
    last = { status: upstream.status, retry };
    if (upstream.status === 429) {
      quota = { retry };
      break; // Ne pas remplacer le modèle principal par Flash-Lite après une limite de quota.
    }
    if (![404, 500, 502, 503, 504].includes(upstream.status)) break;
  }
  if (last?.status === 429) {
    const wait = last.retry || quota?.retry;
    return fail(res, 429, "QUOTA", "Le quota ou la capacité Gemini est atteint. La réunion reste ouverte ; réessaie après le délai indiqué par le service.", wait);
  }
  return fail(res, timedOut ? 504 : 502, "UPSTREAM", "Le service IA est momentanément indisponible. Tu peux reprendre la réunion.");
}
