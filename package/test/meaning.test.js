import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { isLocked } from "../lib/vault.js";
import { atHome } from "../lib/meaning.js";
import { openHome } from "../lib/home.js";

/** A pretend Ollama: cars are near cars, everything else is far away. */
let ollama, url, seen, dead = false, dir, file, home, base, pass; const like = (t) => /volvo|car\b/i.test(t) ? [1, 0, .1] : /otto|nas\b/i.test(t) ? [0, 1, .1] : [0, 0, 1];
before(async () => { ollama = createServer(async (q, r) => { let t = ""; for await (const c of q) t += c; if (dead) return r.destroy(); const o = JSON.parse(t); seen.push(...o.input); if (o.model === "none") { r.writeHead(404); return r.end("{}"); } r.end(JSON.stringify(o.model === "odd" ? { embeddings: [] } : { embeddings: o.input.map(like) })); }); await new Promise((f) => ollama.listen(0, "127.0.0.1", f)); url = `http://127.0.0.1:${ollama.address().port}`; });
after(() => { ollama.closeAllConnections(); ollama.close(); });
beforeEach(async () => { seen = []; dead = false; await home?.close(); dir = mkdtempSync(join(tmpdir(), "recap-meaning-")); process.env.RECAP_HOME = join(dir, "own"); file = join(dir, "b.brain"); writeFileSync(file, JSON.stringify({ format: "recap.brain/2", memories: ["Sam drives a Volvo", "The NAS is called Otto", "Tea at five"] })); home = await openHome({ file, port: 0 }); [base, pass] = home.url.split("/#"); });
after(() => home.close());
const ask = async (way, o, key = pass) => { const [method, path] = way.split(" "), r = await fetch(`${base}/api/${path}`, { method, headers: { Authorization: `Bearer ${key}` }, body: o && JSON.stringify(o) }); return { code: r.status, d: await r.json() }; };
const done = async () => { for (let i = 0; i < 200; i++) { const { d } = await ask("GET state"); if (d.meaning?.ready >= (d.memories ?? 1) && !d.meaning.todo) return d; await new Promise((f) => setTimeout(f, 10)); } throw new Error("never done"); };
const find = async (q) => (await ask(`GET memories?q=${encodeURIComponent(q)}`)).d.items.map((m) => m.content);

test("finds what is meant, for you and for your agents, and goes on with words if the model is gone", async () => {
  assert.deepEqual(await find("Which car?"), []); assert.equal((await ask("PUT meaning", { url, model: "m" })).code, 200); await done(); assert.equal((await find("Which car?"))[0], "Sam drives a Volvo");
  const { key } = (await ask("POST agents", { name: "Lab" })).d, r = await (await fetch(`${base}/mcp`, { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "search_memory", arguments: { query: "Which car?" } } }) })).json(); assert.equal(JSON.parse(r.result.content[0].text).memories[0].text, "Sam drives a Volvo");
  await ask("POST memories", { content: "The old car was red" }); await done(); assert.equal((await find("Which car?")).length, 2); dead = true; assert.deepEqual(await find("called Otto"), ["The NAS is called Otto"]); assert.match((await ask("GET state")).d.meaning.error, /does not answer/);
  dead = false; assert.equal((await ask("PUT meaning", {})).d.meaning, null); assert.ok(!existsSync(`${file}.meaning`)); assert.deepEqual(await find("Which motor?"), []);
});

test("nothing is read twice, and what is deleted goes from the vectors too", async () => {
  await ask("PUT meaning", { url, model: "m" }); await done(); const n = seen.length, size = readFileSync(`${file}.meaning`).length; await home.close(); home = await openHome({ file, port: 0 }); [base, pass] = home.url.split("/#"); await find("Which car?"); assert.ok(seen.length <= n + 1);
  const [m] = (await ask("GET memories?q=Volvo")).d.items; await ask("DELETE memories", { id: m.id }); for (let i = 0; i < 100 && readFileSync(`${file}.meaning`).length >= size; i++) await new Promise((f) => setTimeout(f, 10)); assert.ok(readFileSync(`${file}.meaning`).length < size);
});

test("the vectors are locked with the brain, and never lie there readable", async () => {
  await ask("PUT meaning", { url, model: "m" }); await done(); const there = async () => { for (let i = 0; i < 200 && !existsSync(`${file}.meaning`); i++) await new Promise((f) => setTimeout(f, 10)); }; await there(); assert.ok(!isLocked(readFileSync(`${file}.meaning`))); await ask("POST password", { password: "correct horse battery" }); assert.ok(!existsSync(`${file}.meaning`) || isLocked(readFileSync(`${file}.meaning`)));
  await there(); assert.ok(isLocked(readFileSync(`${file}.meaning`)));
  await ask("POST lock", {}); const n = seen.length; assert.equal((await ask("GET memories?q=car")).code, 423); assert.equal(seen.length, n); await ask("POST unlock", { password: "correct horse battery" }); assert.equal((await find("Which car?"))[0], "Sam drives a Volvo"); assert.ok(seen.length <= n + 1);
});

test("memories never go to an address on the internet", async () => {
  for (const u of ["https://api.openai.com", "http://8.8.8.8:11434", "http://127.0.0.1.evil.example", "http://user@127.0.0.1", "file:///etc", "http://172.32.0.1", "http://100.128.0.1", "http://192.168.1.evil.example", "x", "http://2130706433.example.com"]) { assert.throws(() => atHome(u), /own network/, u); assert.equal((await ask("PUT meaning", { url: u, model: "m" })).code, 400); }
  for (const u of ["http://127.0.0.1:11434", "http://localhost:1", "http://192.168.1.4:11434", "http://10.0.0.2", "http://nas.local:11434", "http://ollama:11434", "http://host.docker.internal:11434", "http://[::1]:11434", "http://100.64.0.3:11434"]) assert.ok(atHome(u)); assert.equal(seen.length, 0);
  assert.match((await ask("PUT meaning", { url, model: "none" })).d.error, /ollama pull none/); assert.match((await ask("PUT meaning", { url, model: "odd" })).d.error, /do not understand/); assert.equal((await ask("GET state")).d.meaning, null);
});
