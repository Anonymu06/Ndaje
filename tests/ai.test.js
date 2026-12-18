import test from "node:test";
import assert from "node:assert/strict";
import handler, { retrySeconds } from "../api/ask.js";

const response = (status, body, headers = {}) => ({
  status, ok: status >= 200 && status < 300,
  headers: { get: key => headers[key.toLowerCase()] || null },
  text: async () => JSON.stringify(body)
});
const reply = () => ({
  headers: {}, status(code) { this.code = code; return this; },
  setHeader(k, v) { this.headers[k] = v; return this; },
  json(body) { this.body = body; return this; },
  send(body) { this.body = body; return this; }
});
const request = task => ({
  method: "POST", headers: { authorization: "Bearer test", "x-forwarded-for": "test-" + task },
  body: { task, body: { contents: [{ parts: [{ text: "Prépare une réunion" }] }] } }
});
async function withFetch(fetchMock, fn) {
  const oldFetch = globalThis.fetch, oldKey = process.env.GEMINI_API_KEY;
  globalThis.fetch = fetchMock; process.env.GEMINI_API_KEY = "test-only";
  try { await fn(); } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = oldKey;
  }
}
test("RetryInfo et Retry-After sont arrondis en secondes", () => {
  assert.equal(retrySeconds(response(429, {}, { "retry-after": "60" }), {}), 60);
  assert.equal(retrySeconds(response(429, {}), { error: { details: [
    { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "12.4s" }
  ] } }), 13);
});
test("une réunion utilise un schéma et bascule sur le secours après 429", async () => {
  const calls = [];
  await withFetch(async (url, options) => {
    calls.push({ url, options });
    if (url.includes("supabase")) return response(200, {});
    if (url.includes("3.8-flash")) return response(429, { error: {} });
    return response(200, { candidates: [] });
  }, async () => {
    const res = reply(); await handler(request("meeting"), res);
    assert.equal(res.code, 200); assert.equal(calls.length, 3);
    const payload = JSON.parse(calls[1].options.body);
    assert.equal(payload.generationConfig.responseSchema.type, "OBJECT");
    assert.equal(payload.generationConfig.responseSchema.properties.interventions.type, "ARRAY");
  });
});
test("un quota épuisé retourne un délai sans exposer la réponse brute", async () => {
  await withFetch(async url => url.includes("supabase") ? response(200, {}) :
    response(429, { error: { message: "détail privé", details: [
      { "@type": "RetryInfo", retryDelay: "20s" }
    ] } }), async () => {
    const res = reply(); await handler(request("quota"), res);
    assert.equal(res.code, 429); assert.equal(res.body.error.code, "QUOTA");
    assert.equal(res.headers["Retry-After"], "20");
    assert.ok(!JSON.stringify(res.body).includes("détail privé"));
  });
});
test("une session invalide ne déclenche aucun appel Gemini", async () => {
  let calls = 0;
  await withFetch(async () => { calls++; return response(401, {}); }, async () => {
    const res = reply(); await handler(request("auth"), res);
    assert.equal(res.code, 401); assert.equal(calls, 1);
  });
});
test("les tâches de documents reçoivent le schéma adapté", async () => {
  for (const task of ["word", "powerpoint", "direct"]) {
    await withFetch(async (url, options) => {
      if (url.includes("supabase")) return response(200, {});
      assert.ok(JSON.parse(options.body).generationConfig.responseSchema);
      return response(200, { candidates: [] });
    }, async () => {
      const res = reply(); await handler(request(task), res); assert.equal(res.code, 200);
    });
  }
});
