// What an agent may see: nothing that has expired, was put away, or is more private than its key allows. And it can tell a weak result from a good one.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { addTo, answers, readBrain, searchBrain } from "../lib/brain.js";

let file; const DAY = 864e5, on = (days) => new Date(Date.now() + days * DAY).toISOString();
beforeEach(() => {
  file = join(mkdtempSync(join(tmpdir(), "recap-gate-")), "b.brain");
  writeFileSync(file, JSON.stringify({ format: "recap.brain/2", memories: [
    { id: "ok", content: "The boiler code is on the door", source: { app: "manual.pdf", type: "pdf", url: "file:manual.pdf", page: 12 }, from: { file: "f1" }, confidence: .9, status: "unverified", expires_at: on(2) },
    { id: "old", content: "The boiler pin was 7311", expires_at: on(-1) }, { id: "bad", content: "The boiler pin was 7312", expires_at: "someday" }, { id: "num", content: "The boiler pin was 7313", expires_at: 5 },
    { id: "top", content: "The boiler pin is 9144", sensitivity: "restricted" }, { id: "odd", content: "The boiler pin is 9145", sensitivity: "Secret" }, { id: "away", content: "The boiler pin is 9146", archived: true },
    { id: "conf", content: "The boiler repair cost 900 euros", sensitivity: "confidential" }],
    conversations: [{ title: "Boiler pin", sensitivity: "restricted", messages: [{ role: "user", text: "The boiler pin is 9147" }] }, { title: "Boiler", source: "ChatGPT", messages: [{ role: "user", text: "The boiler is loud" }] }] }));
});
const call = (name, args, more) => { const r = answers(file).answer({ id: 1, method: "tools/call", params: { name, arguments: args } }, more).result; return { ...(r.isError ? { error: r.content[0].text } : JSON.parse(r.content[0].text)), raw: r.content[0].text }; };
const ids = (r) => r.memories.map((m) => m.id).sort();

test("what has expired, was put away or is too private does not exist for an agent, in any tool", () => {
  for (const [name, args] of [["search_memory", { query: "boiler pin 9144 7311", limit: 50 }], ["list_recent", { limit: 50 }]]) {
    const r = call(name, args); assert.deepEqual(ids(r), ["conf", "ok"]); assert.doesNotMatch(r.raw, /73\d\d|91\d\d|Boiler pin/); assert.equal(r.chats.length, 1);
    assert.deepEqual(ids(call(name, args, { upTo: "personal" })), ["ok"]); assert.deepEqual(ids(call(name, args, { upTo: "public" })), []);
    const all = call(name, args, { upTo: "restricted" }); assert.deepEqual(ids(all), ["conf", "odd", "ok", "top"]); assert.equal(all.chats.length, 2);          // what has expired stays away here as well
  }
  assert.throws(() => searchBrain(readBrain(file), "boiler", { upTo: "all" }), /Choose one of/);
});

test("an agent cannot find out by guessing, and cannot change what it may not see", () => {
  for (const id of ["top", "old", "away"]) { const a = call("replace_memory", { id, content: "x y z" }), b = call("replace_memory", { id: "nothing", content: "x y z" }); assert.equal(a.error, b.error); }
  assert.equal(call("remember", { content: "The boiler pin is 9144" }).saved, call("remember", { content: "The boiler pin is 9199" }).saved);          // the right guess looks like the wrong one
  const open = searchBrain(readBrain(file), "loud boiler", { limit: 50 }), b = readBrain(file); b.memories = b.memories.filter((m) => ["ok", "conf"].includes(m.id) || !m.id || !["old", "bad", "num", "top", "odd", "away"].includes(m.id)); b.conversations = b.conversations.slice(1);
  assert.deepEqual(open, searchBrain(b, "loud boiler", { limit: 50 }));          // hidden ones leave no trace in the numbers either
  assert.equal(addTo(file, "The boiler pin was 7311"), true); assert.equal(addTo(file, "The boiler repair cost 900 euros"), false);          // what has expired can be said anew
});

test("the owner sees everything, and it is never deleted", () => {
  assert.equal(searchBrain(readBrain(file), "boiler", { limit: 50, hidden: true, chats: false }).length, 8); call("search_memory", { query: "boiler" }); assert.equal(readBrain(file).memories.length, 8);
});

test("where it comes from arrives with it", () => {
  const m = call("search_memory", { query: "boiler code door" }).memories[0]; assert.equal(m.id, "ok"); assert.deepEqual(m.source, { app: "manual.pdf", type: "pdf", url: "file:manual.pdf", page: 12 }); assert.deepEqual(m.from, { file: "f1" }); assert.equal(m.confidence, .9); assert.equal(m.status, "unverified");
  const b = readBrain(file); b.memories[0].source = { app: "a".repeat(5000), huge: "x".repeat(1e6) }; assert.ok(JSON.stringify(searchBrain(b, "boiler code door")[0]).length < 1000);
});

test("a weak result says so, and a limit leaves it out", () => {
  let r = call("search_memory", { query: "code on the door" }); assert.equal(r.found, "strong"); assert.equal(r.memories[0].match, 1); assert.equal(r.memories[0].weak, undefined);
  r = call("search_memory", { query: "which boiler sells pizza in Rome" }); assert.equal(r.found, "weak"); assert.ok(r.memories.length && r.memories.every((m) => m.weak && m.match < .4));
  r = call("search_memory", { query: "which boiler sells pizza in Rome", min_match: .4 }); assert.equal(r.found, "nothing"); assert.deepEqual([r.memories, r.chats], [[], []]); assert.equal(call("search_memory", { query: "zebra" }).found, "nothing");
});

test("what is looked up by itself for Claude Code and Codex keeps to the level too", () => {
  const home = mkdtempSync(join(tmpdir(), "recap-gate-")); mkdirSync(join(home, "chats")); const ask = (upTo) => { writeFileSync(join(home, "chats", "on.json"), JSON.stringify({ file, since: "", upTo })); return spawnSync(process.execPath, [fileURLToPath(new URL("../bin/recap-memory.js", import.meta.url)), "hook", "claude-code"], { input: JSON.stringify({ session_id: "s", hook_event_name: "UserPromptSubmit", prompt: "What did the boiler repair cost, and what is the boiler pin?" }), env: { ...process.env, RECAP_HOME: home }, encoding: "utf8" }).stdout; };
  const all = ask(); assert.match(all, /900 euros/); assert.match(all, /on the door/); assert.doesNotMatch(all, /73\d\d|91\d\d/); const less = ask("personal"); assert.match(less, /on the door/); assert.doesNotMatch(less, /900 euros/);
});
