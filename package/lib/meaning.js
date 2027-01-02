import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { isOpen, openFor, replace, sealFor, textsOf } from "./brain.js";

/** Search by meaning with a model on your own computer or network, through Ollama. It is optional: without it, or while it does not answer, the words decide.
    The vectors lie beside the brain in FILE.meaning, locked with the same password. They can always be made again, so they are never exported. */
const print = (t) => createHash("sha256").update(t).digest().subarray(0, 16).toString("latin1"), cut = (t) => t.slice(0, 2000), LIKE = .3, ENOUGH = { embeddinggemma: .37 };          // from where on it is likely the answer: each model has its own scale, see benchmarks/no-match
const PRIVATE = /^(localhost|127(\.\d+){3}|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2}|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])(\.\d+){2}|\[::1\]|\[f[cd][0-9a-f:]+\]|[a-z0-9_-]+|[a-z0-9_.-]+\.(local|lan|home|internal|home\.arpa))$/i;
/** Only an address at home. A memory is never sent to one on the internet. */
export function atHome(url) { let u; try { u = new URL(url); } catch { u = null; } if (!u || !/^https?:$/.test(u.protocol) || !PRIVATE.test(u.hostname) || u.username) throw new Error("Write an address on this computer or in your own network, such as http://127.0.0.1:11434"); return u.origin; }

async function embed({ url, model }, texts, query, wait) {
  // These models were trained with a word in front that says what the text is for.
  const as = /nomic/.test(model) ? (t) => (query ? "search_query: " : "search_document: ") + t : /embeddinggemma/.test(model) ? (t) => (query ? "task: search result | query: " : "title: none | text: ") + t : (t) => t; let r;
  try { r = await fetch(`${url}/api/embed`, { method: "POST", redirect: "error", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model, input: texts.map(as), truncate: true }), signal: AbortSignal.timeout(wait) }); } catch { throw new Error(`Ollama does not answer at ${url}.`); }
  if (r.status === 404) throw new Error(`Ollama does not have this model yet. Run: ollama pull ${model}`); const d = await r.json().catch(() => ({})), v = d.embeddings;
  if (!r.ok || !Array.isArray(v) || v.length !== texts.length || !v.every((x) => Array.isArray(x) && x.length === v[0].length && x.length)) throw new Error("Ollama gave an answer that we do not understand.");
  return v.map((x) => { const f = Float32Array.from(x); let n = 0; for (const y of f) n += y * y; n = Math.sqrt(n) || 1; return f.map((y) => y / n); });
}

export function meaning(path, brain, conf) {
  const file = `${path}.meaning`, asked = new Map(); let set = conf, have = null, busy = false, again = false, error = "", todo = 0, stopped = false, made = 0;
  const load = () => {
    if (have) return have; have = new Map(); if (!existsSync(file)) return have;
    try {
      const raw = openFor(path, readFileSync(file)), end = raw.indexOf(10), h = JSON.parse(raw.subarray(0, end)); if (h.model !== set.model) return have;
      const one = 16 + h.dim * 4; for (let at = end + 1; at + one <= raw.length; at += one) have.set(raw.toString("latin1", at, at + 16), new Float32Array(new Uint8Array(raw.subarray(at + 16, at + one)).buffer));
    } catch { have = new Map(); } return have;          // damaged, or from another password: it is made again
  };
  const save = (texts) => {
    const keep = [...new Set(texts.map(print))].filter((k) => have.has(k)); have = new Map(keep.map((k) => [k, have.get(k)])); if (!keep.length) return rmSync(file, { force: true });          // what was deleted from the brain goes from here too
    replace(file, sealFor(path, Buffer.concat([Buffer.from(JSON.stringify({ model: set.model, dim: have.get(keep[0]).length }) + "\n"), ...keep.flatMap((k) => { const v = have.get(k); return [Buffer.from(k, "latin1"), Buffer.from(v.buffer, v.byteOffset, v.byteLength)]; })])));
  };
  const texts = () => textsOf(brain()).map(cut);
  /** Works through what is new, a few at a time, so that everything else goes on meanwhile. */
  async function work() {
    if (!set || stopped) return; if (busy) { again = true; return; } busy = true;
    try {
      do {
        again = false; let n = 0, all = texts(); load();
        for (const mine = set; mine === set && !stopped && isOpen(path);) {
          const want = [...new Set(all.filter((t) => !have.has(print(t))))]; todo = want.length; if (!todo) break; const some = want.slice(0, 32), v = await embed(set, some, false, 120000);
          if (mine !== set || stopped || !isOpen(path) || !have) break; some.forEach((t, i) => have.set(print(t), v[i])); made += some.length; error = ""; if (++n % 32 === 0) save(all); all = texts();
        }
        if (set && !stopped && isOpen(path) && have && (n || !existsSync(file) || have.size > new Set(all).size)) save(all);
      } while (again);
    } catch (e) { if (e.code !== "LOCKED") error = e.message; } finally { busy = false; }
  }
  const api = {
    work, forget() { have = null; asked.clear(); }, stop() { stopped = true; },
    state: () => set && { ...set, error: error || undefined, todo, ready: have?.size ?? 0 },
    async choose(next) { if (next) await embed(next, ["Does it work?"], true, 60000); set = next; error = ""; todo = 0; have = null; asked.clear(); rmSync(file, { force: true }); void work(); },
    /** How close each text is to the question, for searchBrain. Gives undefined if only the words can decide. */
    async near(question) {
      if (!set || !isOpen(path) || !text(question)) return undefined; let q = asked.get(question);
      if (!q) { try { [q] = await embed(set, [cut(question)], true, 4000); error = ""; } catch (e) { error = e.message; return undefined; } if (asked.size > 200) asked.delete(asked.keys().next().value); asked.set(question, q); }
      if (!set || !isOpen(path)) return undefined; const h = load(); void work();
      return Object.assign((t) => { const v = h.get(print(cut(t))); if (!v || v.length !== q.length) return 0; let s = 0; for (let i = 0; i < v.length; i++) s += v[i] * q[i]; return s > LIKE ? s : 0; }, { enough: ENOUGH[set.model.split(":")[0]] ?? .6 });
    },
  };
  return api;
}
const text = (x) => typeof x === "string" && x.trim() !== "";
