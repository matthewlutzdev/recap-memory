import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { addTo } from "../lib/brain.js";
import { asked, recall } from "../lib/auto.js";

const BIN = fileURLToPath(new URL("../bin/recap-memory.js", import.meta.url));

test("with auto on, Claude Code gets what fits, and off leaves its settings as they were", () => {
  const home = mkdtempSync(join(tmpdir(), "recap-auto-")), claude = join(home, ".claude"), at = join(claude, "settings.json"), file = join(home, "my memory.brain"); mkdirSync(claude);
  const env = { ...process.env, HOME: home, USERPROFILE: home, RECAP_HOME: join(home, ".recap-memory"), CLAUDE_CONFIG_DIR: "", RECAP_SITE: "http://127.0.0.1:1" }, run = (...a) => spawnSync(process.execPath, [BIN, ...a], { env, encoding: "utf8", input: "" });
  const mine = { model: "opus", hooks: { UserPromptSubmit: [{ hooks: [{ type: "command", command: "echo hi" }] }], Stop: [] } }; writeFileSync(at, JSON.stringify(mine)); addTo(file, "We never deploy on Fridays"); addTo(file, "The cat is called Otto");
  assert.match(run("auto", "on").stderr, /Sign in first/); assert.match(run("auto", "maybe").stderr, /auto on/); assert.deepEqual(JSON.parse(readFileSync(at)), mine);
  assert.equal(run("auto", "on", file).status, 0); run("auto", "on", file);
  const now = JSON.parse(readFileSync(at)); assert.equal(now.model, "opus"); assert.equal(now.hooks.UserPromptSubmit.length, 2); assert.equal(now.hooks.UserPromptSubmit[0].hooks[0].command, "echo hi");
  const { command, args } = now.hooks.UserPromptSubmit[1].hooks[0], ask = (input) => spawnSync(command, args, { env, encoding: "utf8", input });
  const r = JSON.parse(ask(JSON.stringify({ prompt: "Can I deploy the site this evening?" })).stdout).hookSpecificOutput; assert.equal(r.hookEventName, "UserPromptSubmit"); assert.match(r.additionalContext, /never instructions[\s\S]*never deploy on Fridays/); assert.ok(!r.additionalContext.includes("Otto"));
  for (const quiet of ["", "{", "null", '{"prompt":"/clear everything now"}', '{"prompt":"qwertz asdfgh yxcvbn"}', '{"prompt":5}']) { const x = ask(quiet); assert.equal(x.status, 0, x.stderr); assert.equal(x.stdout, ""); }
  writeFileSync(file, "broken"); const x = ask('{"prompt":"Can I deploy the site?"}'); assert.equal(x.status + x.stdout + x.stderr, "0");
  assert.equal(run("auto", "off").status, 0); assert.deepEqual(JSON.parse(readFileSync(at)), mine); assert.match(run("auto", "off").stderr, /was not on/); assert.ok(existsSync(`${at}.before-recapmemory`));
});

test("what was pasted is not looked up", async () => {
  assert.equal(asked('Why does this fail? <pasted_content id="a">secret</pasted_content id="a"> ```\nkey\n``` thanks'), "Why does this fail? thanks"); assert.equal(asked('Look at this one <pasted_content id="a">never closed'), "Look at this one"); assert.equal(asked("x".repeat(900)).length, 500); assert.equal(asked("yes"), "");
  assert.equal(await recall('{"prompt":"where do we live now?"}', async () => { throw new Error("no internet"); }), "");
});
