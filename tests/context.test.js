import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const start = html.indexOf("    function selectDocumentContext(");
const end = html.indexOf("    function buildPromptContextSummary(", start);
assert.ok(start >= 0 && end > start);
const normalizeText = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const select = new Function("normalizeText", html.slice(start, end) + "return selectDocumentContext;")(normalizeText);
test("un document court reste intégral", () => {
  const doc = { name: "note.txt", type: "txt", excerpt: "Budget de 120 euros." };
  assert.deepEqual(select([doc], "budget"), [doc]);
});
test("les passages utiles en fin de document sont retenus", () => {
  const doc = { name: "rapport.txt", type: "txt", excerpt:
    "Introduction générale. ".repeat(2200) + "Budget exceptionnel de transport : 947 euros. ".repeat(500) };
  const [out] = select([doc], "budget exceptionnel transport");
  assert.equal(out.selectionPartielle, true);
  assert.ok(out.excerpt.includes("947 euros"));
  assert.ok(out.excerpt.includes("[Passage 1]"));
  assert.ok(out.excerpt.length < doc.excerpt.length);
});
test("la sélection conserve le nom et le type de chaque document", () => {
  const docs = Array.from({ length: 5 }, (_, i) => ({
    name: "doc" + i, type: "txt", excerpt: "Contenu de référence. ".repeat(3000)
  }));
  const out = select(docs, "référence");
  assert.equal(out.length, docs.length);
  out.forEach((d, i) => { assert.equal(d.name, docs[i].name); assert.equal(d.type, "txt"); });
});
