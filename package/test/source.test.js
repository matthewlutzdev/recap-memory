// Where a memory comes from: the exact words, several places, times in a recording, and nobody has to be asked for it.
import assert from "node:assert/strict";
import { appendFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import { addChat, addMemory, answers, merge, problems, readBrain, replaceMemory, sourceOf, store } from "../lib/brain.js";
import { save } from "../lib/chats.js";

let dir, file; const at = (min) => new Date(Date.now() + min * 6e4).toISOString();
const SAID = "We moved the backup to three at night, because Sunday was too late.";
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "recap-source-")); file = join(dir, "b.brain"); process.env.RECAP_HOME = join(dir, "home");
  writeFileSync(file, JSON.stringify({ format: "recap.brain/2", memories: [{ id: "old", content: "Backups run every Sunday" }],
    conversations: [{ id: "c1", title: "Backups", messages: [{ id: "1", role: "user", text: `Hello. ${SAID}` }, { role: "assistant", text: "Good." }] }, { id: "c2", title: "Hidden", sensitivity: "restricted", messages: [{ id: "1", role: "user", text: "The alarm code is 9144 and nobody knows" }] }],
    files: [{ id: "rec", name: "talk.mp3", type: "audio/mpeg", url: "https://example.com/talk.mp3", text: "so we said nightly, at three, fine" }, { id: "priv", name: "diary.mp3", sensitivity: "restricted", url: "https://example.com/d.mp3" }] }));
});
const call = (name, args, more) => { const r = answers(file).answer({ id: 1, method: "tools/call", params: { name, arguments: args } }, more).result; return r.isError ? { error: r.content[0].text } : JSON.parse(r.content[0].text); };

test("the words of the person lead to the message, with what was said around it", () => {
  const { id } = call("remember", { content: "Backups run every night at 03:00", quote: SAID.toUpperCase().slice(0, 40) }), hit = call("search_memory", { query: "backups night" }).memories.find((m) => m.id === id); assert.equal(hit.sources, 1);
  const [s] = call("show_source", { id }).sources; assert.equal(s.exact, true); assert.deepEqual(s.chat.messages.map((m) => [m.who, m.this]), [["user", true], ["assistant", undefined]]); assert.ok(s.chat.messages[0].text.includes(SAID));
});

test("several places, and the seconds of a recording", () => {
  const { id } = call("remember", { content: "Backups run at three", sources: [{ conversation: "c1", quote: SAID }, { file: "talk.mp3", quote: "nightly, at three", start: 3754, end: 3761.5 }, { url: "https://example.com/x", start: 5 }] }), r = call("show_source", { id });
  assert.equal(r.sources.length, 3); assert.deepEqual([r.sources[1].time, r.sources[1].exact, r.sources[1].file.id], ["1:02:34 to 1:02:41", true, "rec"]); assert.equal(r.sources[2].time, "0:05"); assert.equal(r.sources[2].exact, undefined); assert.deepEqual(problems(readBrain(file)), []);
  for (const sources of [[{ conversation: "nothing" }], [{ file: "nothing" }], [{ start: 9, end: 3, url: "x" }], "x"]) assert.ok(call("remember", { content: "Another fact", sources }).error);
  assert.equal(readBrain(file).memories.length, 2);
});

test("words that are not in the original are not called exact, and a lost original is said", () => {
  const b = readBrain(file); b.memories.push({ id: "x", content: "A", evidence: [{ conversation: "c1", message: "1", quote: "We never make backups" }, { conversation: "gone", quote: "Some words" }, { file: "gone" }] }); store(file, b);
  const s = call("show_source", { id: "x" }).sources; assert.equal(s[0].exact, false); assert.ok(s[1].missing && s[2].missing); assert.equal(s[1].exact, undefined);
});

test("nothing comes out through a source that the agent may not see, and guessing tells it nothing", () => {
  const b = readBrain(file); b.memories.push({ id: "x", content: "There is an alarm", evidence: [{ conversation: "c2", message: "1", quote: "The alarm code is 9144" }, { file: "priv", quote: "Code 9144" }], from: { conversation: "c2", message: "1" } }, { id: "top", content: "Secret 9144", sensitivity: "restricted" }, { id: "new", content: "All is well", replaces: "top" }); store(file, b);
  for (const t of [call("show_source", { id: "x" }), call("show_source", { id: "new" }), call("search_memory", { query: "alarm" }), call("list_recent", {})]) assert.doesNotMatch(JSON.stringify(t), /9144|c2|Hidden|priv|diary/);
  assert.equal(call("search_memory", { query: "alarm" }).memories[0].sources, undefined); assert.equal(call("show_source", { id: "x" }, { upTo: "restricted" }).sources.length, 2); assert.equal(sourceOf(readBrain(file), "new", { hidden: true }).before[0].text, "Secret 9144");
  for (const s of [{ conversation: "c2" }, { file: "diary.mp3" }, { file: "priv" }]) assert.equal(call("remember", { content: "A guess", sources: [s] }).error, call("remember", { content: "A guess", sources: [s.file ? { file: "zz" } : { conversation: "zz" }] }).error);
  assert.equal(call("show_source", { id: "top" }).error, call("show_source", { id: "zz" }).error);
  const g = call("remember", { content: "Guess one", quote: "The alarm code is 9144" }), w = call("remember", { content: "Guess two", quote: "The alarm code is 5555" }); assert.deepEqual(Object.keys(call("show_source", { id: g.id }).sources[0]), Object.keys(call("show_source", { id: w.id }).sources[0]));
});

test("a correction has its own source, and the old one keeps its own", () => {
  const a = addMemory(file, "The NAS is Otto", new Date(), { sources: [{ quote: SAID }] }), n = call("replace_memory", { id: a, content: "The NAS is Emma", quote: "No, call it Emma from now on" }).id, r = call("show_source", { id: n });
  assert.equal(r.sources.length, 1); assert.equal(r.sources[0].quote, "No, call it Emma from now on"); assert.equal(r.before[0].text, "The NAS is Otto"); assert.equal(call("show_source", { id: a }).sources[0].exact, true);
});

test("a chat that is saved later finds the memories that came from it", () => {
  const { id } = call("remember", { content: "The cat is called Minka", quote: "our cat is called Minka" }); assert.equal(call("show_source", { id }).sources[0].chat, undefined);
  addChat(file, { id: "later", messages: [{ role: "user", text: "By the way, our cat is called Minka." }] }, { name: "X" }); const [s] = call("show_source", { id }).sources; assert.equal(s.exact, true); assert.equal(s.chat.messages[0].this, true);
});

test("with automatic saving the program sets the source itself, for Claude Code and Codex", async () => {
  const logs = { "claude-code": (t, c) => [{ type: "user", timestamp: t, message: { role: "user", content: "I drive a red Volvo" } }, { type: "assistant", timestamp: t, message: { content: [{ type: "tool_use", name: "mcp__brain__remember", input: { content: c } }] } }, { type: "assistant", timestamp: t, message: { content: [{ type: "text", text: "Noted." }] } }],
    codex: (t, c) => [{ type: "event_msg", timestamp: t, payload: { type: "user_message", message: "I drive a red Volvo" } }, { type: "response_item", timestamp: t, payload: { type: "function_call", name: "mcp__brain__remember", arguments: JSON.stringify({ content: c }) } }, { type: "event_msg", timestamp: t, payload: { type: "agent_message", message: "Noted." } }] };
  for (const [agent, log] of Object.entries(logs)) {
    const path = join(dir, `${agent}.jsonl`), c = `The car of ${agent} is red`; writeFileSync(path, ""); const older = addMemory(file, `Older ${agent}`, new Date(Date.now() - 9e6)); for (const x of [...log(at(-1), c), ...log(at(-1), `Older ${agent}`)]) appendFileSync(path, `${JSON.stringify(x)}\n`); const id = addMemory(file, c);
    await save({ agent, session: agent, path }, { on: { file, since: "" } }); const [s] = sourceOf(readBrain(file), id).sources; assert.equal(s.chat.messages.find((m) => m.this).text, "I drive a red Volvo"); assert.equal(sourceOf(readBrain(file), older).sources, undefined); assert.ok(!JSON.stringify(readBrain(file)).includes("\"saved\""));
  }
});

test("two brains put together: every source still leads to its own chat", () => {
  const other = { format: "recap.brain/2", memories: [{ id: "m", content: "Dana likes tea", evidence: [{ conversation: "c1", message: "1", quote: "I like tea so much" }] }], conversations: [{ id: "c1", title: "Tea", messages: [{ id: "1", role: "user", text: "I like tea so much" }] }] };
  merge(file, other); const [s] = sourceOf(readBrain(file), "m").sources; assert.equal(s.exact, true); assert.equal(s.chat.title, "Tea"); assert.equal(readBrain(file).conversations.length, 3);
});

test("who saves something that may contradict is shown what was there", () => {
  const r = call("remember", { content: "Backups run every Monday" }); assert.equal(r.before[0].id, "old"); assert.match(r.next, /replace_memory/); assert.equal(call("remember", { content: "Leo plays chess" }).before, undefined);
  const b = readBrain(file); b.memories.push({ id: "h", content: "Zebra pin is 9144", sensitivity: "restricted" }); store(file, b); assert.equal(call("remember", { content: "Zebra pin is 9144 or so" }).before, undefined);
});
