import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { addTo, alone, answers, idOf, merge, readBrain } from "../lib/brain.js";
import { fromExport } from "../lib/exports.js";
import { zip } from "../lib/zip.js";

const BIN = fileURLToPath(new URL("../bin/recap-memory.js", import.meta.url)); let dir, file;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "recap-ideas-")); file = join(dir, "my.brain"); });
const call = (name, args = {}, path = file) => { const r = answers(path).answer({ id: 1, method: "tools/call", params: { name, arguments: args } }, { app: { name: "Lab" } }).result; return r.isError ? { error: r.content[0].text } : JSON.parse(r.content[0].text); };

test("a memory that changed: the new one counts, the old one stays as history", () => {
  call("remember", { content: "The NAS is called Otto", aspect: "work" }); const [old] = call("search_memory", { query: "NAS" }).memories; assert.ok(old.id && old.date && old.by === "Lab");
  const { id } = call("replace_memory", { id: old.id, content: "The NAS is called Emma" }), { memories } = call("search_memory", { query: "what is the NAS called" }); assert.deepEqual(memories.map((m) => [m.text, !!m.outdated]), [["The NAS is called Emma", false], ["The NAS is called Otto", true]]);
  const b = readBrain(file); assert.equal(b.memories[1].replaces, old.id); assert.equal(b.memories[1].aspect, "work"); assert.equal(b.memories[1].id, id); assert.ok(b.memories[0].valid_to);
  assert.match(call("replace_memory", { id: old.id, content: "Again" }).error, /replaced already/); assert.match(call("replace_memory", { id: "nope", content: "x" }).error, /no memory with this id/); assert.match(call("replace_memory", { id, content: "The NAS is called Emma" }).error, /says that already/);
  writeFileSync(file, JSON.stringify({ format: "recap.brain/2", memories: ["The car is red"] })); const [m] = call("search_memory", { query: "car" }).memories; assert.ok(call("replace_memory", { id: m.id, content: "The car is blue" }).saved);          // written by hand, without an id
});

test("the newest first, without a search word, and chats never crowd out memories", () => {
  for (let i = 0; i < 12; i++) addTo(file, `Rack ${i} is cold`, new Date(Date.UTC(2027, 0, i + 1)));
  call("save_chat", { title: "Racks", messages: Array.from({ length: 40 }, () => ({ role: "user", text: "rack rack rack cold" })) });
  const r = call("list_recent", { limit: 3 }); assert.deepEqual(r.memories.map((m) => m.text), ["Rack 11 is cold", "Rack 10 is cold", "Rack 9 is cold"]); assert.equal(r.chats[0].title, "Racks");
  const f = call("search_memory", { query: "rack cold", limit: 6 }); assert.equal(f.memories.length, 6); assert.equal(f.chats.length, 3); assert.ok(f.chats.every((c) => c.chat === "Racks")); assert.deepEqual(call("list_recent", {}, join(dir, "none.brain")).memories, []);
});

test("many programs save at the same moment, and nothing is lost", async () => {
  await Promise.all(Array.from({ length: 8 }, (_, p) => new Promise((ok) => { const c = spawn(process.execPath, [BIN, "brain", "mcp", file]); c.on("close", ok); c.stdin.end(Array.from({ length: 15 }, (_, i) => JSON.stringify({ jsonrpc: "2.0", id: i, method: "tools/call", params: { name: "remember", arguments: { content: `Fact ${i} of program ${p}` } } })).join("\n") + "\n"); })));
  assert.equal(readBrain(file).memories.length, 120); assert.ok(!existsSync(`${file}.lock`));
});

test("a lock that somebody left behind does not stop anybody, a living one does", () => {
  const dead = spawnSync(process.execPath, ["-p", "process.pid+' '+require('os').hostname()"]).stdout.toString().trim(); writeFileSync(`${file}.lock`, dead); assert.ok(addTo(file, "Still works")); assert.ok(!existsSync(`${file}.lock`));
  assert.throws(() => alone(file, () => { throw new Error("oops"); }), /oops/); assert.ok(addTo(file, "And again"));
});

const GPT = (n) => [{ title: "Trip", conversation_id: "c1", create_time: 1767225600, current_node: `n${n}`, mapping: Object.fromEntries([["n0", { message: null, parent: null, children: ["n1"] }], ["old", { message: { author: { role: "user" }, content: { parts: ["Abandoned"] } }, parent: "n0", children: [] }], ...Array.from({ length: n }, (_, i) => [`n${i + 1}`, { message: { author: { role: i % 2 ? "assistant" : "user" }, create_time: 1767225600 + i, content: { parts: [`Said ${i}`, { asset_pointer: "x" }] }, metadata: { model_slug: "gpt-x" } }, parent: `n${i}`, children: [] }])]) }];
const CLAUDE = [{ uuid: "u1", name: "Garden", created_at: "2026-05-01T10:00:00Z", chat_messages: [{ sender: "human", text: "When to plant?", created_at: "2026-05-01T10:00:00Z" }, { sender: "assistant", text: "", content: [{ type: "text", text: "In May" }, { type: "tool_use", name: "x" }] }] }];
test("exports of ChatGPT and Claude, as they come", () => {
  const z = zip([["conversations-000.json", Buffer.from(JSON.stringify(GPT(2)))], ["conversations-001.json", Buffer.from(JSON.stringify([{ ...GPT(1)[0], title: "Other", conversation_id: "c2" }]))], ["user.json", Buffer.from("{}")], ["image.png", Buffer.from("x")]]);
  assert.deepEqual(merge(file, fromExport(z, "chatgpt.zip")), { memories: 0, chats: 2, files: 0 }); let b = readBrain(file); const trip = b.conversations.find((c) => c.id === "c1"); assert.deepEqual(trip.messages.map((m) => [m.role, m.text]), [["user", "Said 0"], ["assistant", "Said 1"]]); assert.equal(trip.source, "ChatGPT"); assert.equal(trip.model, "gpt-x"); assert.equal(trip.date, "2026-01-01T00:00:00.000Z");
  assert.deepEqual(merge(file, fromExport(z, "chatgpt.zip")).chats, 0); assert.equal(merge(file, fromExport(Buffer.from(JSON.stringify(GPT(4))), "conversations.json")).chats, 1); b = readBrain(file); assert.equal(b.conversations.length, 2); assert.equal(b.conversations.find((c) => c.id === "c1").messages.length, 4);          // the same chat went on
  assert.equal(merge(file, fromExport(z, "chatgpt.zip")).chats, 0); assert.equal(readBrain(file).conversations.find((c) => c.id === "c1").messages.length, 4);          // an older export takes nothing away
  const c = fromExport(zip([["conversations.json", Buffer.from(JSON.stringify(CLAUDE))], ["memories.json", Buffer.from(JSON.stringify([{ conversations_memory: "**Work**\n\nSam runs a garden shop.\n\n- Likes short answers", project_memories: {} }]))]]), "claude.zip");
  assert.deepEqual(c.conversations[0].messages.map((m) => m.text), ["When to plant?", "In May"]); assert.deepEqual(c.memories.map((m) => m.content), ["Work", "Sam runs a garden shop.", "Likes short answers"]);
  assert.ok(fromExport(zip([["Conversations__x.zip", z]]), "portal.zip").conversations.length === 2);
});

test("memories of other tools, and what is none of it", () => {
  const f = (x, n = "x.json") => fromExport(Buffer.from(typeof x === "string" ? x : JSON.stringify(x)), n); assert.deepEqual(f({ results: [{ memory: "Likes tea", created_at: "2026-01-02", categories: ["food"] }] }).memories, [{ content: "Likes tea", date: "2026-01-02T00:00:00.000Z", tags: ["food"] }]);
  assert.deepEqual(f('{"type":"entity","name":"Otto","entityType":"server","observations":["Runs Debian"]}\n{"type":"relation","from":"Sam","to":"Otto","relationType":"owns"}', "memory.jsonl").memories.map((m) => m.content), ["Otto: Runs Debian", "Sam owns Otto"]);
  for (const x of ["{}", "[]", "nonsense", "[1,2]", "null", '{"a":{"b":1}}', '[{"mapping":{}}]', '[{"mapping":{"__proto__":{}},"current_node":"constructor"}]', '[{"chat_messages":[null,1]}]', '[{"messages":[null]}]', '[null]']) assert.equal(f(x), null, x);
  assert.ok(idOf("a") !== idOf("b"));
});

test("import in the terminal", () => { const at = join(dir, "conversations.json"); writeFileSync(at, JSON.stringify(CLAUDE)); const r = spawnSync(process.execPath, [BIN, "brain", "import", file, at]); assert.match(String(r.stderr), /0 memories, 1 chats/); assert.equal(JSON.parse(readFileSync(file)).conversations[0].title, "Garden"); });
