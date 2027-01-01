import assert from "node:assert/strict"; import { mkdtempSync, rmSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path"; import { test } from "node:test";
import { answers, newBrain, store } from "../lib/brain.js";
test("speed: searches and saves stay fast, and a change is seen at once", () => {
  const dir = mkdtempSync(join(tmpdir(), "recap-")), path = join(dir, "my.brain"), b = newBrain();
  b.memories = Array.from({ length: 5000 }, (_, i) => ({ id: `m${i}`, content: `Note ${i}: the boiler near the router uses cable ${i % 90}` })); store(path, b);
  const s = answers(path), call = (name, args) => JSON.parse(s.answer({ id: 1, method: "tools/call", params: { name, arguments: args } }).result.content[0].text), took = (fn) => { const l = []; for (let i = 0; i < 9; i++) { const t = performance.now(); fn(i); l.push(performance.now() - t); } return l.sort((x, y) => x - y)[4]; };
  call("search_memory", { query: "warm" });
  for (let i = 0; i < 3; i++) { call("remember", { content: `The sailing boat number ${i} is blue` }); assert.equal(call("search_memory", { query: `sailing boat number ${i}` }).memories[0].text, `The sailing boat number ${i} is blue`); }
  const search = took(() => call("search_memory", { query: "which router uses cable 7" })), save = took((i) => { call("remember", { content: `A thing, ${i}` }); call("search_memory", { query: "thing" }); });
  assert.ok(search < 40, `a search took ${search} ms`); assert.ok(save < 400, `saving and searching took ${save} ms`);          // about ten times what a slow computer needs
  rmSync(dir, { recursive: true, force: true });
});
