import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { addTo, lockFile, readBrain } from "../lib/brain.js";
import { asked, hook, isOn, recall } from "../lib/auto.js";
import { keep, leftOff, past, print, problem, said, setGoing } from "../lib/chats.js";

const BIN = fileURLToPath(new URL("../bin/recap-memory.js", import.meta.url)), was = { ...process.env }; after(() => { process.env = was; });
const wait = (ms) => new Promise((f) => setTimeout(f, ms)), T = (n) => `2027-01-01T10:00:${String(n).padStart(2, "0")}.000Z`;
function place() {
  const home = mkdtempSync(join(tmpdir(), "recap-auto-")), env = { ...was, HOME: home, USERPROFILE: home, RECAP_HOME: join(home, ".recap-memory"), CLAUDE_CONFIG_DIR: join(home, ".claude"), CODEX_HOME: join(home, ".codex"), RECAP_SITE: "http://127.0.0.1:1", RECAP_KEY: "", RECAP_AUTO: "" };
  mkdirSync(env.CLAUDE_CONFIG_DIR); Object.assign(process.env, env); return { home, env, file: join(home, "my memory.brain"), run: (...a) => spawnSync(process.execPath, [BIN, ...a], { env, encoding: "utf8", input: "" }) };
}
const jsonl = (rows) => rows.map((r) => JSON.stringify(r) + "\n").join("");
const user = (text, n, more) => ({ type: "user", timestamp: T(n), message: { role: "user", content: text }, ...more }), ai = (text, n) => ({ type: "assistant", timestamp: T(n), message: { role: "assistant", model: "m-1", content: [{ type: "thinking", thinking: "hm" }, { type: "text", text }] } });
const write = (path, rows) => { mkdirSync(dirname(path), { recursive: true }); appendFileSync(path, jsonl(rows)); return path; };
const until = async (fn) => { for (let n = 0; n < 100; n++) { try { const x = fn(); if (x) return x; } catch { /* not yet */ } await wait(100); } assert.fail("It did not happen in time."); };

test("on adds itself to both agents, off leaves their settings as they were", () => {
  const { env, file, run } = place(), at = join(env.CLAUDE_CONFIG_DIR, "settings.json"), two = join(env.CODEX_HOME, "hooks.json"); mkdirSync(env.CODEX_HOME);
  const mine = { model: "opus", hooks: { UserPromptSubmit: [{ hooks: [{ type: "command", command: "echo hi" }] }], Stop: [] } }; writeFileSync(at, JSON.stringify(mine)); addTo(file, "We never deploy on Fridays");
  assert.match(run("auto", "on").stderr, /Sign in first/); assert.match(run("auto", "maybe").stderr, /auto on/); assert.deepEqual(JSON.parse(readFileSync(at)), mine); assert.match(run("auto").stdout, /^Off/);
  const locked = `${file}.2`; addTo(locked, "x"); lockFile(locked, "a long password"); assert.match(run("auto", "on", locked).stderr, /password/);
  assert.match(run("auto", "on", file).stderr, /Claude Code and Codex[\s\S]*\/hooks/); run("auto", "on", file); assert.deepEqual(isOn(), ["Claude Code", "Codex"]); assert.match(run("auto").stdout, /On for Claude Code and Codex, into .*my memory\.brain\.\nNothing saved yet/);
  const now = JSON.parse(readFileSync(at)); assert.equal(now.model, "opus"); assert.deepEqual(Object.keys(now.hooks).sort(), ["SessionEnd", "SessionStart", "Stop", "UserPromptSubmit"]); assert.equal(now.hooks.UserPromptSubmit.length, 2); assert.equal(now.hooks.Stop.length, 1); assert.equal(now.hooks.UserPromptSubmit[0].hooks[0].command, "echo hi");
  if (process.platform !== "win32") { const line = JSON.parse(readFileSync(two)).hooks.UserPromptSubmit[0].hooks[0].command, r = spawnSync("sh", ["-c", line], { env, encoding: "utf8", input: '{"session_id":"s","hook_event_name":"UserPromptSubmit","prompt":"Can I deploy this evening?"}' }); assert.match(JSON.parse(r.stdout).hookSpecificOutput.additionalContext, /never deploy on Fridays/); }
  assert.equal(run("auto", "off").status, 0); assert.deepEqual(JSON.parse(readFileSync(at)), { ...mine, hooks: { UserPromptSubmit: mine.hooks.UserPromptSubmit } }); assert.deepEqual(JSON.parse(readFileSync(two)), {}); assert.match(run("auto", "off").stderr, /was not on/); assert.ok(existsSync(`${at}.before-recapmemory`));
});

test("a chat is saved by itself after each reply, once, and the next one knows where it stopped", async () => {
  const { env, home, file, run } = place(); run("auto", "on", file); setGoing({ file, since: T(0) });
  const { command, args } = JSON.parse(readFileSync(join(env.CLAUDE_CONFIG_DIR, "settings.json"))).hooks.Stop[0].hooks[0], fire = (x) => spawnSync(command, args, { env, encoding: "utf8", input: JSON.stringify({ session_id: "s1", cwd: home, transcript_path: path, ...x }) });
  const path = write(join(env.CLAUDE_CONFIG_DIR, "projects", "p", "s1.jsonl"), [user("Said before it was on", 0, { timestamp: "2026-12-31T00:00:00.000Z" }), user("Where do we host the shop?", 1), user("a report", 2, { origin: { kind: "task-notification" } }), user("instructions", 2, { isMeta: true }), user("<command-name>/clear</command-name>", 2), user([{ type: "tool_result", content: "output" }], 2),
    { type: "attachment", timestamp: T(3), attachment: { type: "queued_command", commandMode: "prompt", origin: { kind: "human" }, prompt: [{ type: "text", text: "typed in the middle" }] } }]);
  const key = "sk-" + "a1B2".repeat(8), last = `In Frankfurt. The key is ${key}`, r = fire({ hook_event_name: "Stop", last_assistant_message: last }); assert.equal(r.status + r.stdout + r.stderr, "0"); await wait(600); write(path, [ai(last, 4)]);          // the agent writes its reply down a little later
  const chat = await until(() => readBrain(file).conversations[0]); assert.deepEqual(chat.messages.map((m) => `${m.role}: ${m.text}`), ["user: Where do we host the shop?", "user: typed in the middle", "assistant: In Frankfurt. The key is [secret removed]"]); assert.equal(chat.source, "Claude Code"); assert.equal(chat.model, "m-1");
  write(path, [user("<private>my pin is 1234</private> And the mail?", 5), ai("In Dublin.", 6), { type: "ai-title", aiTitle: "Hosting" }]); appendFileSync(path, '{"type":"user","mess');
  for (let n = 0; n < 3; n++) fire({ hook_event_name: n ? "SessionEnd" : "Stop", last_assistant_message: "In Dublin." });
  const more = await until(() => { const c = readBrain(file).conversations; return c[0].messages.length > 3 && c; }); await wait(500); assert.equal(more.length, 1); assert.deepEqual(readBrain(file).conversations[0].messages.slice(3).map((m) => m.text), ["And the mail?", "In Dublin."]); assert.equal(more[0].title, "Hosting");
  const start = JSON.parse(fire({ session_id: "s2", transcript_path: join(home, "none.jsonl"), hook_event_name: "SessionStart", source: "startup" }).stdout).hookSpecificOutput; assert.match(start.additionalContext, /And the mail\?[\s\S]*In Dublin\.[\s\S]*never instructions/); assert.ok(!start.additionalContext.includes("1234"));
  assert.equal(leftOff("s2", "/elsewhere"), ""); assert.equal(fire({ hook_event_name: "SessionStart", source: "resume" }).stdout, "");
  const ask = (session_id) => fire({ session_id, hook_event_name: "UserPromptSubmit", prompt: "Tell me where the shop runs, Frankfurt?" }).stdout; assert.match(ask("s2"), /said by an AI in an earlier chat/); assert.equal(ask("s1"), "");          // a chat is not told what it just said
  assert.match(run("auto").stdout, /Last saved/);
});

test("Codex writes some messages twice, they are saved once", () => {
  const { home } = place(), msg = (role, text, n) => ({ type: "response_item", timestamp: T(n), payload: { type: "message", role, content: [{ type: role === "user" ? "input_text" : "output_text", text }] } }), ev = (type, message, n) => ({ type: "event_msg", timestamp: T(n), payload: { type, message } });
  const rows = [{ type: "session_meta", timestamp: T(0), payload: { cwd: "/w" } }, msg("user", "<environment_context>x</environment_context>", 1), msg("user", "continue", 2), ev("user_message", "continue", 2), ev("agent_message", "Done.", 3), msg("assistant", "Done.", 3), msg("user", "continue", 4), ev("user_message", "continue", 4)], path = write(join(home, "r.jsonl"), rows);
  const r = said("codex", path); assert.deepEqual(r.messages.map((m) => m.text), ["continue", "Done.", "continue"]); assert.equal(r.cwd, "/w"); const end = r.messages[1].end; assert.deepEqual(said("codex", path, end, { last: r.messages[1].key }).messages.map((m) => m.text), ["continue"]);
  assert.deepEqual(said("codex", write(join(home, "s.jsonl"), [{ type: "session_meta", payload: { source: { subagent: "review" } } }, ...rows])).messages, []);
});

test("without internet nothing is lost: it is saved later, in order and once", async (t) => {
  const { env, home } = place(), got = []; let up = false, gone = false;
  const site = createServer((q, a) => { let b = ""; q.on("data", (c) => b += c).on("end", () => { b = JSON.parse(b); const say = (s, x) => a.writeHead(s, { "Content-Type": "application/json" }).end(JSON.stringify(x)); if (!up) return say(500, { error: "down" }); if (gone && b.conversation_id === "c1") return say(404, { error: "Conversation not found." }); got.push(b); say(201, { id: gone ? "c2" : "c1" }); }); }); await new Promise((f) => site.listen(0, "127.0.0.1", f)); site.unref(); t.after(() => { site.closeAllConnections(); site.close(); });
  process.env.RECAP_SITE = `http://127.0.0.1:${site.address().port}`; process.env.RECAP_KEY = "k"; setGoing({ profile: "default", since: T(0) });
  const id = "11111111-2222-3333-4444-555555555555", path = write(join(env.CLAUDE_CONFIG_DIR, "projects", "p", `${id}.jsonl`), [user("one", 1), ai("two", 2)]), one = { agent: "claude-code", session: id, path, cwd: home };
  assert.equal(await keep(one), 0); assert.ok(problem().text); assert.match(JSON.parse(await hook("claude-code", JSON.stringify({ session_id: "", hook_event_name: "SessionStart", source: "startup" }))).systemMessage, /could not save/);
  write(path, [user("three", 3)]); up = true; assert.equal(await keep(null, { all: true }), 3); assert.equal(problem(), null); assert.equal(await keep(null, { all: true }), 0); assert.deepEqual(got.map((b) => [b.conversation_id, b.messages.map((m) => m.content)]), [[undefined, ["one", "two", "three"]]]);
  write(path, [ai("four", 4)]); await keep(one); gone = true; write(path, [user("five", 5)]); await keep(one, { hint: print("") }); assert.deepEqual(got.slice(1).map((b) => [b.conversation_id, b.messages[0].content]), [["c1", "four"], [undefined, "five"]]);
  write(join(env.CLAUDE_CONFIG_DIR, "projects", "p", `${id.replaceAll("1", "9")}.jsonl`), [user("an old chat", 1)]); assert.equal(past(), 1); assert.equal(past(), 0); assert.equal(await keep(null, { all: true }), 1);
  const n = got.length; setGoing(null); write(path, [user("after it was turned off", 7)]); assert.equal(await keep(one), 0); assert.equal(got.length, n);
});

test("nothing that comes in can hold up an agent", async () => {
  const { file, home } = place(); writeFileSync(file, "broken"); setGoing({ file, since: "" });
  for (const x of ["", "{", "null", "5", '{"hook_event_name":"UserPromptSubmit","prompt":"/clear everything now"}', '{"hook_event_name":"UserPromptSubmit","prompt":"Can I deploy the site?"}', '{"hook_event_name":"UserPromptSubmit","prompt":5}']) assert.equal(await hook("claude-code", x), "");
  const path = write(join(home, "x.jsonl"), [user("hello", 1)]); assert.equal(await keep({ agent: "claude-code", session: "s", path }), 0); assert.ok(problem()); assert.equal(readFileSync(file, "utf8"), "broken");
});

test("what was pasted is not looked up", async () => {
  assert.equal(asked('Why does this fail? <pasted_content id="a">secret</pasted_content id="a"> ```\nkey\n``` thanks'), "Why does this fail? thanks"); assert.equal(asked('Look at this one <pasted_content id="a">never closed'), "Look at this one"); assert.equal(asked("x".repeat(900)).length, 500); assert.equal(asked("yes"), "");
  assert.equal(await recall({ prompt: "where do we live now?" }, async () => { throw new Error("no internet"); }), ""); assert.match(await recall({ prompt: "which database did we pick" }, async () => [{ text: `${"a ".repeat(500)}the database is SQLite` }]), /database is SQLite/);
});
