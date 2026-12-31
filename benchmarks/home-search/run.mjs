// The search of the package recap-memory on your own computer: by words, and by meaning with a model in Ollama.
//   node run.mjs [MODEL...]        for example: node run.mjs embeddinggemma nomic-embed-text
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readBrain, searchBrain } from "../../package/lib/brain.js";
import { meaning } from "../../package/lib/meaning.js";

const { facts, groups } = JSON.parse(readFileSync(new URL("questions.json", import.meta.url))), john = JSON.parse(readFileSync(new URL("../../brain-format/examples/john-doe.brain", import.meta.url)));
const file = join(mkdtempSync(join(tmpdir(), "recap-bench-")), "b.brain"); writeFileSync(file, JSON.stringify({ ...john, memories: [...john.memories, ...facts] }));          // John's memories and chats are in the way on purpose
const b = readBrain(file), out = {};
for (const model of ["", ...process.argv.slice(2)]) {
  const m = model ? meaning(file, () => b, { url: process.env.OLLAMA ?? "http://127.0.0.1:11434", model }) : null, t0 = performance.now(); if (m) { await m.work(); if (m.state().error) throw new Error(m.state().error); } const read = Math.round(performance.now() - t0), row = {}, times = [];
  for (const [name, list] of Object.entries(groups)) {
    let first = 0, three = 0; const missed = [];
    for (const [q, i] of list) { const at = performance.now(), hits = searchBrain(b, q, { limit: 3, chats: false, near: await m?.near(q) }).map((x) => x.text); times.push(performance.now() - at); first += hits[0] === facts[i]; three += hits.includes(facts[i]); if (!hits.includes(facts[i])) missed.push(q); }
    row[name] = `${first} first, ${three} in the first three, of ${list.length}`; if (process.env.MISSED) row[`${name}, missed`] = missed;
  }
  times.sort((x, y) => x - y); out[model || "words only"] = { ...row, "one search, the middle one": `${times[times.length >> 1].toFixed(1)} ms`, ...(m && { "reading everything once": `${read} ms for ${m.state().ready} texts` }) }; m?.stop();
}
console.log(JSON.stringify(out, null, 1));
