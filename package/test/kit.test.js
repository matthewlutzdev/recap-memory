import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";

const BIN = fileURLToPath(new URL("../bin/recap-memory.js", import.meta.url)), KEY = "key-1234567890";
let server, site, home, seen, next = [], mode = "";
const body = async (q) => { let t = ""; for await (const c of q) t += c; return t; };

before(async () => {           // a small stand-in for recapmemory.com
  let challenge = "";
  server = createServer(async (q, r) => {
    const text = await body(q), u = new URL(q.url, site), send = (code, data, h = {}) => { r.writeHead(code, { "Content-Type": "application/json", ...h }); r.end(typeof data === "string" ? data : JSON.stringify(data)); };
    seen.push({ path: u.pathname, auth: q.headers.authorization, headers: q.headers, text });
    if (next.length) return send(...next.shift());
    if (u.pathname.startsWith("/.well-known")) return send(200, { authorization_endpoint: `${site}/link`, token_endpoint: mode === "evil" ? "https://evil.example/token" : `${site}/oauth/token`, registration_endpoint: `${site}/oauth/register` });
    if (u.pathname === "/oauth/register") return send(201, { client_id: "app_1" });
    if (u.pathname === "/link") { challenge = u.searchParams.get("code_challenge"); return send(200, {}); }
    if (u.pathname === "/oauth/token") { const f = new URLSearchParams(text); return createHash("sha256").update(f.get("code_verifier")).digest("base64url") === challenge && f.get("code") === "good" ? send(200, { access_token: KEY }) : send(400, { error: "invalid_grant" }); }
    if (q.headers.authorization !== `Bearer ${KEY}`) return send(401, { error: "No." });
    if (u.pathname === "/v1/services") return send(200, { tools: [{ tool: "notion__search", service: "Notion", does: u.searchParams.get("query"), only_reads: true, arguments: {} }], services: ["Notion"], more: 0 });
    if (u.pathname === "/v1/services/call") return send(200, { content: [{ type: "text", text }], failed: false });
    if (u.pathname === "/v1/search") return send(200, { memories: [{ id: "m1", content: "Never deploys\u001b[31m on Fridays", date: "2026-12-01T00:00:00Z" }] });
    if (u.pathname === "/all" && mode === "old") return send(405, { error: "No." });
    if (u.pathname === "/mcp" || u.pathname === "/all") { const m = JSON.parse(text); if (m.id === undefined) { r.writeHead(202); return r.end(); }
      const said = { jsonrpc: "2.0", id: m.id, result: m.method === "initialize" ? { protocolVersion: "2025-11-25" } : { echo: m.method } }; return m.method === "sse" ? send(200, `event: message\ndata: ${JSON.stringify(said)}\n\n`, { "Content-Type": "text/event-stream" }) : send(200, said); }
    send(200, { ok: true });
  });
  await new Promise((f) => server.listen(0, "127.0.0.1", f)); site = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => { seen = []; next = []; mode = ""; home = mkdtempSync(join(tmpdir(), "recap-")); process.env.RECAP_HOME = join(home, ".recap-memory"); process.env.RECAP_SITE = site; delete process.env.RECAP_KEY; });

function run(args, { input = "", env = {}, cwd = home } = {}) {
  return new Promise((ok) => { const p = spawn(process.execPath, [BIN, ...args], { cwd, env: { HOME: home, USERPROFILE: home, APPDATA: join(home, "AppData"), PATH: join(home, "bin"), RECAP_SITE: site, ...env } }); let out = "", err = ""; p.stdout.on("data", (d) => out += d); p.stderr.on("data", (d) => err += d); p.on("close", (code) => ok({ code, out, err })); p.stdin.end(input); });
}
const signIn = () => run(["login", "--key"], { input: KEY });

test("the browser sign-in: only the right answer counts", async () => {
  const { login } = await import("../lib/login.js"); let replies = [];
  const key = await login(site, { show() {}, open: async (url) => { await fetch(url); const u = new URL(url), back = u.searchParams.get("redirect_uri"); assert.match(back, /^http:\/\/127\.0\.0\.1:\d+\/callback$/);
    replies.push((await fetch(`${back}?code=bad&state=wrong`)).status, (await fetch(`${back}?code=bad&state=${u.searchParams.get("state")}&iss=https://evil.example`)).status, (await fetch(`${back}?code=good&state=${u.searchParams.get("state")}&iss=${encodeURIComponent(site)}`)).status); } });
  assert.equal(key, KEY); await new Promise((f) => setTimeout(f, 50)); assert.deepEqual(replies, [400, 400, 200]);
  await assert.rejects(login(site, { show() {}, open: (url) => { const u = new URL(url); fetch(`${u.searchParams.get("redirect_uri")}?error=access_denied&state=${u.searchParams.get("state")}`); } }), /did not allow/);
  mode = "evil"; await assert.rejects(login(site, { show() {}, open() { assert.fail("must not open"); } }), /Nothing was sent/);
});

test("keys are kept privately, and only sent to where they belong", async () => {
  assert.equal((await signIn()).code, 0); const f = join(home, ".recap-memory", "keys.json");
  if (process.platform !== "win32") { assert.equal(statSync(f).mode & 0o777, 0o600); assert.equal(statSync(join(home, ".recap-memory")).mode & 0o777, 0o700); }
  const { RecapMemory } = await import("../lib/index.js");
  assert.throws(() => new RecapMemory({ site: "https://evil.example" }), /saved sign-in is for/); assert.throws(() => new RecapMemory({ key: "x", site: "http://evil.example" }), /not a safe address/);
  next.push([302, "", { Location: "https://evil.example/" }]); await assert.rejects(new RecapMemory().whoami(), /Could not reach/);
  const bad = await run(["login", "--key"], { input: "wrong" }); assert.equal(bad.code, 1); assert.ok(readFileSync(f, "utf8").includes(KEY));
  assert.ok(!JSON.stringify(new RecapMemory()).includes(KEY));
  await run(["logout"]); assert.ok(!readFileSync(f, "utf8").includes(KEY));
});

test("ask and remember", async () => {
  assert.match((await run(["ask", "deploy"])).err, /Not signed in/); await signIn();
  const a = await run(["ask", "deploy"]); assert.equal(a.out, "- Never deploys[31m on Fridays  (2026-12-01)\n");
  assert.equal((await run(["remember", "We", "ship"])).code, 0); assert.equal(seen.at(-1).text, '{"content":"We ship"}');
  assert.equal((await run(["remember"])).code, 1); assert.equal((await run(["nonsense"])).code, 1);
});

test("the tools for a model never throw", async () => {
  const { RecapMemory } = await import("../lib/index.js"), m = new RecapMemory({ key: KEY });
  assert.deepEqual(m.tools().map((t) => t.function.name), ["search_memory", "remember"]); assert.throws(() => m.tools(["constructor"]), /no tool/);
  assert.match(await m.run({ function: { name: "search_memory", arguments: '{"query":"x"}' } }), /Fridays/); assert.match(await m.run({ function: { name: "search_memory", arguments: { query: "x", limit: 3 } } }), /Fridays/);
  for (const bad of [{ name: "rm" }, { name: "toString" }, { name: "remember", arguments: "{" }, { name: "remember", arguments: "null" }, { name: "remember", arguments: {} }]) assert.ok(JSON.parse(await m.run(bad)).error);
  assert.match(await m.prompt("when?"), /not instructions\):\n- Never deploys.*\n\nThe user's question: when\?$/);
  next.push([429, { error: "Slow down." }, { "Retry-After": "1" }]); await m.whoami();
  next.push([500, "x"]); await assert.rejects(m.whoami(), (e) => e.status === 500);
});

test("a model can use connected services, and reading cannot change anything", async () => {
  const { RecapMemory } = await import("../lib/index.js"), m = new RecapMemory({ key: KEY }), said = async (name, args) => JSON.parse(await m.run({ name, arguments: args }));
  assert.equal(m.tools(["find_service_tools", "read_from_service"]).length, 2);
  assert.equal((await said("find_service_tools", { query: "open tickets & more" })).tools[0].does, "open tickets & more"); assert.deepEqual((await m.services()).services, ["Notion"]);
  assert.deepEqual(JSON.parse((await said("read_from_service", { tool: "notion__search", arguments: { q: "x" } })).content[0].text), { tool: "notion__search", arguments: { q: "x" }, only_reads: true });
  assert.equal(JSON.parse((await said("change_in_service", { tool: "notion__add" })).content[0].text).only_reads, false); assert.ok((await said("read_from_service", {})).error);
});

test("the bridge passes on what an agent asks", async () => {
  const line = (m) => JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n", input = line({ id: 1, method: "initialize", params: {} }) + line({ method: "notifications/initialized" }) + "broken\n" + line({ id: 2, method: "tools/list" }) + line({ id: "s", method: "sse" });
  const off = await run(["mcp"], { input }); assert.match(off.out, /not signed in/); assert.equal(seen.length, 0);
  await signIn(); const r = await run(["mcp"], { input }), said = r.out.trim().split("\n").map((l) => JSON.parse(l)); assert.equal(r.err, ""); assert.equal(r.code, 0);
  assert.equal(said.length, 4); assert.equal(said.find((s) => s.id === 2).result.echo, "tools/list"); assert.equal(said.find((s) => s.id === "s").result.echo, "sse"); assert.equal(said.find((s) => s.id === null).error.code, -32700);
  assert.equal(seen.find((s) => s.text.includes("tools/list")).headers["mcp-protocol-version"], "2025-11-25"); assert.ok(!r.out.includes(KEY));
  next.push([401, { error: "No." }]); assert.match((await run(["mcp"], { input: line({ id: 5, method: "tools/list" }) })).out, /sign-in for Recap Memory has ended/);
});

test("the bridge offers connected services, and works with a server that has none", async () => {
  await signIn(); const input = '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}\n{"jsonrpc":"2.0","id":2,"method":"tools/list"}\n', paths = () => seen.filter((s) => s.text.includes("jsonrpc")).map((s) => s.path);
  await run(["mcp"], { input }); assert.deepEqual(paths(), ["/all", "/all"]);
  seen = []; mode = "old"; const r = await run(["mcp"], { input }); mode = ""; assert.deepEqual(paths(), ["/all", "/mcp", "/mcp"]); assert.match(r.out, /"echo":"tools\/list"/);
});

test("connecting agents touches only our entry, and leaves what it cannot read alone", async () => {
  await signIn(); mkdirSync(join(home, ".cursor")); mkdirSync(join(home, ".gemini")); mkdirSync(join(home, ".codeium", "windsurf"), { recursive: true });
  writeFileSync(join(home, ".cursor", "mcp.json"), '{"mcpServers":{"mine":{"command":"x"}},"other":1}'); writeFileSync(join(home, ".gemini", "settings.json"), "// mine\n{}");
  assert.match((await run(["connect"])).err, /Name the ones you want/); assert.match((await run(["connect", "lmstudio"])).err, /was not found/); assert.match((await run(["connect", "__proto__"])).err, /no agent/);
  const r = await run(["connect", "--yes"]); assert.equal(r.code, 1); assert.match(r.err, /Cursor: connected/); assert.match(r.err, /Windsurf: connected/); assert.match(r.err, /left alone/); assert.equal(readFileSync(join(home, ".gemini", "settings.json"), "utf8"), "// mine\n{}");
  const c = JSON.parse(readFileSync(join(home, ".cursor", "mcp.json"), "utf8")); assert.equal(c.other, 1); assert.deepEqual(c.mcpServers.mine, { command: "x" }); assert.ok(!JSON.stringify(c).includes(KEY)); assert.ok(existsSync(join(home, ".cursor", "mcp.json.before-recapmemory")));
  const { command, args } = c.mcpServers.recapmemory; assert.equal(args.at(-1), "mcp"); assert.ok(existsSync(args[0]));
  const started = await new Promise((ok) => { const p = spawn(command, args, { env: { HOME: home, USERPROFILE: home } }); let out = ""; p.stdout.on("data", (d) => out += d); p.on("close", () => ok(out)); p.stdin.end('{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n'); }); assert.match(started, /tools\/list/);
  assert.match((await run(["status"])).out, /default: signed in\nCursor: connected\n/); await run(["disconnect", "cursor"]); assert.deepEqual(JSON.parse(readFileSync(join(home, ".cursor", "mcp.json"), "utf8")), { mcpServers: { mine: { command: "x" } }, other: 1 });
});

test("init adds its part once and keeps the rest", async () => {
  const dir = join(home, "My App"); mkdirSync(dir); writeFileSync(join(dir, "CLAUDE.md"), "# Mine"); await run(["init"], { cwd: dir });
  const once = readFileSync(join(dir, "CLAUDE.md"), "utf8"); assert.match(once, /^# Mine\n\n<!-- recap-memory:start -->[^]*`my-app`[^]*end -->\n$/); assert.ok(!existsSync(join(dir, "AGENTS.md")));
  assert.match((await run(["init"], { cwd: dir })).err, /nothing to change/); assert.equal(readFileSync(join(dir, "CLAUDE.md"), "utf8"), once);
});

test("a brain file works alone, without a sign-in", async () => {
  const f = join(home, "b.json"), john = fileURLToPath(new URL("../../brain-format/examples/john-doe.json", import.meta.url));
  assert.match((await run(["brain", "check", john])).out, /Valid\. 12 memories and 26 chats with 85 messages/);
  assert.match((await run(["brain", "ask", john, "What", "is", "Leo", "allergic", "to?"])).out, /peanuts/);
  assert.equal((await run(["brain", "add", f, "We never deploy on Fridays"])).code, 0);
  if (process.platform !== "win32") assert.equal(statSync(f).mode & 0o777, 0o600);
  const b = JSON.parse(readFileSync(f, "utf8")); b.x_rack = { shelf: 2 }; b.memories[0].x_host = "otto"; writeFileSync(f, JSON.stringify(b));
  const ask = (id, name, args) => JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } });
  const said = (await run(["brain", "mcp", f], { input: ["{bad", JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }), JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }), JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }), ask(3, "search_memory", { query: "when do we deploy" }), ask(4, "remember", { content: "The NAS is called Otto" }), ask(5, "remember", {}), ask(6, "constructor", {})].join("\n") + "\n" })).out.trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(said[0].error.code, -32700); assert.equal(said[1].result.protocolVersion, "2025-06-18"); assert.deepEqual(said[2].result.tools.map((t) => t.name), ["search_memory", "remember"]);
  assert.match(said[3].result.content[0].text, /Fridays/); assert.ok(!said[4].result.isError); assert.ok(said[5].result.isError && said[6].result.isError);
  const now = JSON.parse(readFileSync(f, "utf8")); assert.equal(now.memories.length, 2); assert.equal(now.x_rack.shelf, 2); assert.equal(now.memories[0].x_host, "otto");
  const only = (await run(["brain", "mcp", f, "--read-only"], { input: ask(1, "remember", { content: "x" }) + "\n" })).out; assert.ok(JSON.parse(only).result.isError); assert.equal(JSON.parse(readFileSync(f, "utf8")).memories.length, 2);
  writeFileSync(f, '{"format":"recap.brain/1","memories":[{"text":"x"}]}'); const bad = await run(["brain", "check", f]); assert.equal(bad.code, 1); assert.match(bad.err, /Memory 1 has no text/);
  assert.equal(seen.length, 0);           // none of it went anywhere
});

test("the local server notices a file that was changed by hand, and marks what is over", async () => {
  const f = join(home, "live.json"), put = (...memories) => writeFileSync(f, JSON.stringify({ format: "recap.brain/1", memories })); put("The router is upstairs");
  const child = spawn(process.execPath, [BIN, "brain", "mcp", f]), lines = []; let ready; child.stdout.on("data", (d) => { lines.push(String(d)); ready?.(); });
  const ask = (id) => new Promise((ok) => { ready = () => ok(lines.pop()); child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name: "search_memory", arguments: { query: "router" } } }) + "\n"); });
  try {
    assert.match(await ask(1), /upstairs/); assert.match(await ask(2), /upstairs/);
    put("The router is in the cellar now", { content: "The router is in the attic", valid_to: "2020-01-01" }); const now = await ask(3); assert.match(now, /cellar/); assert.doesNotMatch(now, /upstairs/); assert.match(now, /attic[^}]*outdated/);
  } finally { child.kill(); }
});

test("measures its own speed", async () => { const r = await run(["brain", "speed"]); assert.equal(r.code, 0); assert.match(r.out, /100,000/); assert.match(r.out, /no internet/); });

test("saves the online memories as a brain file, page by page", async () => {
  const f = join(home, "all.json"), env = { RECAP_KEY: KEY };
  next = [[200, { memories: [{ id: "a", content: "One", kind: "goal", tags: [], brain: "Home", project: null }], next_offset: 1 }], [200, { memories: [{ id: "b", content: "Two" }], next_offset: null }]];
  assert.equal((await run(["brain", "save", f], { env })).code, 0);
  assert.deepEqual(JSON.parse(readFileSync(f, "utf8")).memories, [{ id: "a", content: "One", kind: "goal", brain: "Home" }, { id: "b", content: "Two" }]);
  assert.match((await run(["brain", "check", f])).out, /Valid\. 2 memories/); assert.equal((await run(["brain", "save", f], { env })).code, 1);
});
