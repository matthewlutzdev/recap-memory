// How fast the offline engine is on this computer. node benchmarks/speed/run.js [memories ...] [--json]
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
import { addTo, answers, newBrain, pack, parse, readBrain, searchBrain, store } from "../../package/lib/brain.js";
const sizes = process.argv.slice(2).map(Number).filter(Boolean), json = process.argv.includes("--json"), out = {};
const things = "garden server backup router camera kitchen boiler invoice school bicycle printer window battery sensor heating folder switch cable".split(" "); let seed = 7;
const next = (n) => (seed = seed * 16807 % 2147483647) % n, word = () => things[next(18)] + next(400);
for (const n of sizes.length ? sizes : [100, 1000, 10000, 100000]) {
  const dir = mkdtempSync(join(tmpdir(), "recap-speed-")), path = join(dir, "my.brain"), figures = out[n] = {};
  const time = (name, times, fn) => { const l = []; for (let i = 0; i < times; i++) { const t = performance.now(); fn(i); l.push(performance.now() - t); } l.sort((a, b) => a - b); const at = (p) => +l[Math.min(l.length - 1, Math.floor(l.length * p))].toFixed(3); figures[name] = { p50: at(.5), p95: at(.95), p99: at(.99), times }; };
  try {
    const b = newBrain(); b.memories = Array.from({ length: n }, (_, i) => ({ id: `m${i}`, content: `Note ${i}: the ${word()} near the ${word()} uses ${word()} and ${word()}.`, date: "2026-01-01" })); store(path, b);
    const few = n > 20000 ? 5 : 20, q = (i) => `What uses the ${things[i % 18]}${i * 7 % 400} near the ${things[i % 7]}${i % 400}?`;
    time("open the file", few, () => readBrain(path));
    let k = readBrain(path); time("first search after opening", few, (i) => { if (i) k = readBrain(path); const t = performance.now(); searchBrain(k, q(i)); return t; });
    figures["first search after opening"].note = "opening included"; time("search", 200, (i) => searchBrain(k, q(i)));
    time("search with a word that is everywhere", 50, (i) => searchBrain(k, `note near ${things[i % 18]}${i}`));
    time("save one memory", few, (i) => addTo(path, `A new fact, number ${i}, about the ${word()}`));
    const s = answers(path), call = (name, args) => { const r = s.answer({ id: 1, method: "tools/call", params: { name, arguments: args } }); if (r.result.isError) throw new Error(r.result.content[0].text); }; call("search_memory", { query: "warm" });
    time("an AI searches", 100, (i) => call("search_memory", { query: q(i) }));
    time("an AI saves, then searches", few, (i) => { call("remember", { content: `The ${word()} was moved, step ${i}` }); call("search_memory", { query: q(i) }); });
    figures["file, MB"] = +(statSync(path).size / 1e6).toFixed(1); globalThis.gc?.(); figures["memory in use, MB"] = Math.round(process.memoryUsage().rss / 1e6);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  if (!json) { console.log(`\n${n.toLocaleString("en")} memories`); for (const [k, v] of Object.entries(figures)) console.log(typeof v === "number" ? `  ${k.padEnd(40)}${String(v).padStart(9)}` : `  ${k.padEnd(40)}${String(v.p50).padStart(9)} ms median${String(v.p95).padStart(9)} p95${String(v.p99).padStart(9)} p99`); }
}
if (json) console.log(JSON.stringify(out, null, 1));
