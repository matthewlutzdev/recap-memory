import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { addTo, alike, forgetKey, lockedFile, lockFile, openLocked, readBrain, searchBrain, store } from "../lib/brain.js";
import { openHome } from "../lib/home.js";
import { isLocked, keyFor, newKey, seal, unseal } from "../lib/vault.js";

const BIN = fileURLToPath(new URL("../bin/recap-memory.js", import.meta.url)), PASS = "correct horse battery";
let dir, file, home, clock, base, pass;
const start = async (more = {}) => { home = await openHome({ file, port: 0, now: () => clock, ...more }); [base, pass] = home.url.split("/#"); return home; };
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "recap-home-")); file = join(dir, "my.brain"); process.env.RECAP_HOME = join(dir, "own"); clock = Date.parse("2027-01-05T10:00:00Z"); });
afterEach(async () => { await home?.close(); home = null; forgetKey(file); });
async function ask(way, o, { head = {}, key = pass, raw } = {}) { const [method, path] = way.split(" "), r = await fetch(`${base}/api/${path}`, { method, headers: { Authorization: `Bearer ${key}`, ...head }, body: raw ?? (o && JSON.stringify(o)) }); const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = t; } return { code: r.status, d, head: r.headers }; }
const mcp = async (key, method, params, id = 1) => { const r = await fetch(`${base}/mcp`, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id, method, params }) }); const t = await r.text(); return { code: r.status, d: t && JSON.parse(t) }; };
/** A question with any Host and Origin, as a hostile page would cause it. */
const bare = (path, headers, method = "GET") => new Promise((ok) => { const q = request({ host: "127.0.0.1", port: new URL(base).port, path, method, headers }, (r) => { let t = ""; r.on("data", (d) => t += d); r.on("end", () => ok({ code: r.statusCode, t })); }); q.end(); });

test("a locked file: only the password opens it, and any change is noticed", () => {
  const k = newKey(PASS), plain = Buffer.from("The NAS is called Otto"), one = seal(plain, k), two = seal(plain, k);
  assert.ok(isLocked(one) && !one.includes("Otto") && !one.equals(two)); assert.equal(unseal(one, keyFor(one, PASS)).toString(), "The NAS is called Otto");
  assert.throws(() => keyFor(one, "correct horse batterz"), /password is wrong/);
  for (const at of [30, 60, one.indexOf(10) + 1, one.length - 1]) { const bad = Buffer.from(one); bad[at] ^= 1; assert.throws(() => unseal(bad, k)); }
  assert.throws(() => unseal(one.subarray(0, -1), k)); assert.throws(() => newKey("short"), /at least 10/);
  // A file that would use up the memory or the time of this computer is refused before any work is done.
  const line = JSON.parse(one.subarray(0, one.indexOf(10)).toString()); for (const more of [{ n: 1 << 30 }, { r: 4096 }, { p: 1000 }, { n: "x" }, { kdf: "none" }, { cipher: "aes-256-cbc" }, { salt: "" }]) assert.throws(() => keyFor(Buffer.concat([Buffer.from(JSON.stringify({ ...line, ...more }) + "\n"), one.subarray(one.indexOf(10) + 1)]), PASS), /damaged/);
});

test("a locked file is never written back in the clear", () => {
  addTo(file, "The NAS is called Otto"); lockFile(file, PASS); assert.ok(lockedFile(file) && !readFileSync(file).includes("Otto")); addTo(file, "The boiler is a Vaillant"); assert.ok(!readFileSync(file).includes("Vaillant"));
  forgetKey(file); assert.throws(() => readBrain(file), /locked/); assert.throws(() => addTo(file, "x y z"), /locked/); assert.throws(() => store(file, { format: "recap.brain/2", memories: [] }), /locked/); assert.ok(lockedFile(file));
  openLocked(file, PASS); assert.equal(searchBrain(readBrain(file), "boiler")[0].text, "The boiler is a Vaillant"); if (process.platform !== "win32") assert.equal(statSync(file).mode & 0o777, 0o600);
});

test("nothing without the sign-in, and nothing for other websites", async () => {
  await start(); addTo(file, "The NAS is called Otto");
  for (const key of ["", "x", pass.slice(0, -1), `${pass}x`]) for (const way of ["GET state", "GET memories", "GET export", "GET file?id=x", "POST memories", "DELETE memories"]) { const r = await ask(way, way.startsWith("GET") ? undefined : {}, { key }); assert.equal(r.code, 401); assert.ok(!JSON.stringify(r.d).includes("Otto")); }
  const port = new URL(base).port, good = { Host: `127.0.0.1:${port}`, Authorization: `Bearer ${pass}` };
  assert.equal((await bare("/api/state", good)).code, 200);
  for (const Host of ["evil.example", `evil.example:${port}`, `127.0.0.1.evil.example:${port}`, `192.168.1.5:${port}`, "127.0.0.1"]) { assert.equal((await bare("/api/state", { ...good, Host })).code, 421); assert.equal((await bare("/", { Host })).code, 421); }
  for (const Origin of ["https://evil.example", "null", `http://localhost:1`, `https://127.0.0.1:${port}`]) for (const path of ["/api/state", "/mcp"]) assert.equal((await bare(path, { ...good, Origin }, path === "/mcp" ? "POST" : "GET")).code, 403);
  for (const path of ["/../package.json", "/%2e%2e/package.json", "/home.json", "/lib/home.js", "/api/", "/api/__proto__", "/api/constructor"]) assert.equal((await bare(path, good)).code, 404);
  const page = await fetch(base); assert.match(page.headers.get("content-security-policy"), /default-src 'none'; script-src 'self'/); assert.ok(!(await page.text()).includes(pass)); assert.equal(page.headers.get("access-control-allow-origin"), null);
});

test("the address for the browser works once", async () => {
  await start(); const once = home.first.split("#once-")[1], enter = () => fetch(`${base}/api/enter`, { method: "POST", headers: { Authorization: `Bearer ${once}` } });
  assert.notEqual(once, pass); assert.equal((await ask("GET state", undefined, { key: once })).code, 401); assert.equal((await (await enter()).json()).pass, pass); assert.equal((await enter()).status, 401);
  await home.close(); await start(); assert.equal(home.url.split("#")[1], pass);                     // a bookmark still works after a restart
  if (process.platform !== "win32") assert.equal(statSync(join(dir, "own", "home.json")).mode & 0o777, 0o600);
});

test("memories: add, find, change, mark, delete and undo", async () => {
  await start(); assert.equal((await ask("POST memories", { content: "Honesty first", aspect: "values" })).code, 200); assert.equal((await ask("POST memories", { content: "honesty first" })).code, 409); assert.equal((await ask("POST memories", { content: " " })).code, 400); await ask("POST memories", { content: "The NAS is called Otto" });
  let [m] = (await ask("GET memories?q=nas")).d.items; assert.equal(m.content, "The NAS is called Otto"); assert.equal((await ask("GET memories?aspect=values")).d.total, 1);
  m = (await ask("PATCH memories", { id: m.id, content: "The NAS is called Emma" })).d; assert.equal(readBrain(file).memories[1].history[0].content, "The NAS is called Otto"); m = (await ask("PATCH memories", { id: m.id, outdated: true })).d; assert.ok(m.outdated);
  assert.equal((await ask("DELETE memories", { id: m.id })).code, 200); assert.equal((await ask("DELETE memories", { id: m.id })).code, 404); assert.equal((await ask("GET memories")).d.total, 1); await ask("POST undo", {}); assert.equal((await ask("GET memories")).d.total, 2); assert.equal((await ask("POST undo", {})).code, 409);
  writeFileSync(file, JSON.stringify({ format: "recap.brain/2", memories: ["Written by hand"], x_mine: 7 })); const [own] = (await ask("GET memories")).d.items; await ask("PATCH memories", { id: own.id, content: "Changed here" }); assert.equal(readBrain(file).x_mine, 7);
});

test("duplicates: found, and the owner decides", async () => {
  const said = ["The backup of the photos runs every night on the NAS", "Every night the backup of the photos runs on the NAS", "The backup of the photos never runs every night on the NAS", "Port 8080 belongs to the photo server at home", "Port 9090 belongs to the photo server at home", "Something else"];
  // the quick way must find what comparing everything with everything finds
  const bag = "red blue green nas photo backup night server port home garden gate".split(" "), many = Array.from({ length: 400 }, (_, i) => bag.filter((_, j) => (i * 7919 + j * j * 31 + i * j) % 5 < 3).join(" ")), like = (x, y) => { const a = new Set(x.split(" ")), b = new Set(y.split(" ")), n = [...a].filter((w) => b.has(w)).length; return n / (a.size + b.size - n); };
  let n = 0; for (let i = 0; i < many.length; i++) for (let j = 0; j < i; j++) if (many[i] && many[j] && like(many[i], many[j]) >= .75) n++; assert.ok(n > 100); assert.equal(alike({ memories: many.filter(Boolean) }).length, n);
  await start(); for (const content of said) await ask("POST memories", { content }); let { d } = await ask("GET alike"); assert.equal(d.total, 1); assert.deepEqual([d.items[0].a.content, d.items[0].b.content], said.slice(0, 2));
  await ask("POST apart", { a: d.items[0].b.id, b: d.items[0].a.id }); assert.equal((await ask("GET alike")).d.total, 0); assert.equal((await ask("GET memories")).d.total, 6);
  writeFileSync(file, JSON.stringify({ format: "recap.brain/2", memories: [{ content: "Old", date: "2024-02-01" }, { content: "New", date: "2026-02-01" }, "No date"] })); assert.deepEqual((await ask("GET memories?sort=date")).d.items.map((m) => m.content), ["New", "Old", "No date"]);
});

test("the vault: files go in and out unchanged, and leave the memories that name them", async () => {
  await start(); const bytes = Buffer.from([137, 80, 78, 71, 0, 255, 10, 13]);
  assert.equal((await ask("POST files?name=gate.png", null, { raw: bytes })).code, 400); assert.equal((await ask("POST files?name=x.exe&about=y", null, { raw: bytes })).code, 400); assert.equal((await ask("POST files?name=../../gate.png&about=Our%20gate", null, { raw: bytes })).code, 200);
  const [f] = (await ask("GET files")).d.items; assert.equal(f.name, "gate.png"); const r = await fetch(`${base}/api/file?id=${f.id}`, { headers: { Authorization: `Bearer ${pass}` } }); assert.deepEqual(Buffer.from(await r.arrayBuffer()), bytes); assert.equal(r.headers.get("content-type"), "application/octet-stream"); assert.match(r.headers.get("content-disposition"), /^attachment/);
  await ask("DELETE files", { id: f.id }); assert.equal((await ask("GET files")).d.items.length, 0); assert.deepEqual(readBrain(file).memories.map((m) => [m.content, m.files]), [["Our gate", undefined]]);
  assert.equal((await ask("POST files?name=big.txt", null, { raw: Buffer.alloc((25 << 20) + 1, 97) }).catch(() => ({ code: 413 }))).code, 413);
});

test("encryption: set, lock, unlock, change and take off", async () => {
  await start(); await ask("POST memories", { content: "The NAS is called Otto" }); assert.equal((await ask("POST lock", {})).code, 409); assert.equal((await ask("POST password", { password: "short" })).code, 400);
  await ask("POST copies", {}); assert.ok((await ask("POST password", { password: PASS, clean: true })).d.locked); assert.ok(!readFileSync(file).includes("Otto")); for (const n of readdirSync(`${file}.copies`)) assert.ok(isLocked(readFileSync(join(`${file}.copies`, n))));
  assert.equal((await ask("POST lock", {})).d.open, false); for (const way of ["GET memories", "GET chats", "GET files", "GET export"]) assert.equal((await ask(way)).code, 423); assert.equal((await ask("POST memories", { content: "Sneaked in" })).code, 423); assert.equal((await ask("GET state")).d.memories, undefined);
  assert.equal((await ask("POST password", { password: "another long one" })).code, 403); assert.equal((await ask("DELETE password", {})).code, 403);
  assert.equal((await ask("POST unlock", { password: "wrong wrong wrong" })).code, 403); assert.equal((await ask("POST unlock", { password: PASS })).d.memories, 1);
  assert.equal((await ask("POST password", { password: "another long one", old: PASS })).code, 200); await ask("POST lock", {}); assert.equal((await ask("POST unlock", { password: PASS })).code, 403); assert.equal((await ask("POST unlock", { password: "another long one" })).code, 200);
  assert.equal((await ask("DELETE password", { old: "another long one" })).d.locked, false); assert.equal(readBrain(file).memories.length, 1);
  assert.ok(!readFileSync(join(dir, "own", "home.json"), "utf8").includes(PASS));
});

test("guessing the password is slow, and it locks by itself", async () => {
  await start(); await ask("POST password", { password: PASS }); await ask("PUT choices", { autolock: 5 }); clock += 4 * 60000; assert.equal((await ask("GET memories")).code, 200); clock += 6 * 60000; assert.equal((await ask("GET state")).d.open, false); assert.equal((await ask("GET memories")).code, 423);
  for (let i = 0; i < 10; i++) assert.equal((await ask("POST unlock", { password: `guess number ${i}` })).code, 403); assert.equal((await ask("POST unlock", { password: PASS })).code, 429); clock += 61000; assert.equal((await ask("POST unlock", { password: PASS })).code, 200);
});

test("the MCP server: a key for each agent, and only what it may", async () => {
  await start(); await ask("POST memories", { content: "The NAS is called Otto" }); const full = (await ask("POST agents", { name: "LM Studio" })).d.key, look = (await ask("POST agents", { name: "Guest", read: true })).d.key;
  for (const key of ["", "x", pass]) assert.equal((await mcp(key, "tools/list")).code, 401); assert.equal((await ask("GET state", undefined, { key: full })).code, 401);          // the key of an agent does not open the dashboard
  assert.ok(!readFileSync(join(dir, "own", "home.json"), "utf8").includes(full)); assert.equal((await mcp(full, "initialize", { protocolVersion: "2025-06-18" })).d.result.protocolVersion, "2025-06-18"); assert.equal((await fetch(`${base}/mcp`, { headers: { Authorization: `Bearer ${full}` } })).status, 405);
  assert.deepEqual((await mcp(look, "tools/list")).d.result.tools.map((t) => t.name), ["search_memory", "show_source", "list_recent"]); assert.ok((await mcp(look, "tools/call", { name: "remember", arguments: { content: "Sneaked in" } })).d.result.isError);
  assert.match((await mcp(look, "tools/call", { name: "search_memory", arguments: { query: "nas name" } })).d.result.content[0].text, /Otto/); assert.match((await mcp(full, "tools/call", { name: "remember", arguments: { content: "Backups run at three" } })).d.result.content[0].text, /true/); assert.equal((await ask("GET memories?q=backups")).d.items[0].by, "LM Studio");
  await Promise.all(Array.from({ length: 20 }, (_, i) => mcp(full, "tools/call", { name: "remember", arguments: { content: `Machine number ${i} is on` } }))); assert.equal(readBrain(file).memories.length, 22);          // many at once, and none is lost
  await ask("POST password", { password: PASS }); await ask("POST lock", {}); assert.match((await mcp(full, "tools/call", { name: "search_memory", arguments: { query: "nas" } })).d.result.content[0].text, /locked/); await ask("POST unlock", { password: PASS });
  await ask("PUT choices", { parts: ["memory"] }); assert.equal((await mcp(full, "tools/list")).code, 404); await ask("PUT choices", { parts: ["memory", "mcp"] }); assert.equal((await mcp(full, "tools/list")).code, 200);
  await ask("DELETE agents", { id: (await ask("GET state")).d.agents[0].id }); assert.equal((await mcp(full, "tools/list")).code, 401); assert.equal((await mcp(look, "tools/list")).code, 200);
});

test("the owner chooses what is on the site", async () => {
  await start(); assert.deepEqual((await ask("PUT choices", { parts: ["docs", "memory"], name: "Sam", theme: "light" })).d.parts, ["docs", "memory"]); for (const bad of [{ parts: ["x"] }, { parts: ["docs", "docs"] }, { parts: "docs" }, { theme: "red" }, { autolock: 1 }, { keep: 0 }, { site: "http://x.example" }, { site: "https://x.example/path" }]) assert.equal((await ask("PUT choices", bad)).code, 400);
  await ask("PUT choices", { site: "https://brain.example.home" }); const head = { Host: "brain.example.home", Origin: "https://brain.example.home", Authorization: `Bearer ${pass}` }; assert.equal((await bare("/api/state", head)).code, 200); assert.equal((await bare("/api/state", { ...head, Host: "other.example.home" })).code, 421);
  await home.close(); await start(); const s = (await ask("GET state")).d; assert.deepEqual([s.parts, s.name, s.theme], [["docs", "memory"], "Sam", "light"]);
});

test("copies: before the first change of a day, a few of them, and back again", async () => {
  await start(); for (let d = 0; d < 5; d++) { await ask("POST memories", { content: `Day number ${d}` }); await ask("POST memories", { content: `Later on day ${d}` }); clock += 86400000; } assert.equal((await ask("GET copies")).d.items.length, 5); await ask("PUT choices", { keep: 3 }); await ask("POST copies", {}); const { items } = (await ask("GET copies")).d; assert.equal(items.length, 3);
  await ask("PUT copies", { name: items[2].name }); assert.ok(readBrain(file).memories.length < 10); for (const name of ["../my.brain", "x", items[2].name + "/.."]) assert.equal((await ask("PUT copies", { name })).code, 404);
  await ask("POST password", { password: PASS }); const open = (await ask("GET copies")).d.items.find((x) => !x.locked).name; assert.equal((await ask("PUT copies", { name: open })).code, 409); assert.ok(lockedFile(file)); assert.equal((await ask("PUT copies", { name: open, sure: true })).d.locked, false);
});

test("bringing in another brain keeps what is there, and nothing comes twice", async () => {
  await start(); await ask("POST memories", { content: "The NAS is called Otto" }); const raw = Buffer.from(JSON.stringify({ format: "recap.brain/2", agents: [{ id: "a", type: "person", name: "Mia" }], memories: ["the nas is called otto", { content: "The car is blue", by: "a" }], conversations: [{ title: "Trip", messages: [{ role: "user", text: "Where to?" }] }], files: [{ id: "f", name: "a.txt", type: "text/plain", data: "aGk=" }] }));
  assert.deepEqual((await ask("POST import", null, { raw })).d, { memories: 1, chats: 1, files: 1 }); const again = (await ask("POST import", null, { raw })).d; assert.deepEqual([again.memories, again.chats], [0, 0]); assert.equal((await ask("POST import", null, { raw: Buffer.from("{}") })).code, 415); assert.deepEqual(readdirSync(dir).filter((n) => n.startsWith(".")), []);
  const other = join(dir, "other.brain"); addTo(other, "A secret garden"); lockFile(other, "a password of its own"); forgetKey(other); const locked = readFileSync(other); assert.equal((await ask("POST import", null, { raw: locked })).code, 423); assert.equal((await ask("POST import", null, { raw: locked, head: { "X-Password": "nope" } })).code, 403); assert.equal((await ask("POST import", null, { raw: locked, head: { "X-Password": encodeURIComponent("a password of its own") } })).d.memories, 1); assert.deepEqual(readdirSync(dir).filter((n) => n.startsWith(".")), []);
});

test("a file that comes in never takes the place of another one with the same name inside", async () => {
  const { fileOf } = await import("../lib/file.js");
  // Both are changed by hand to the very same id and path inside.
  const { zip } = await import("../lib/zip.js"), raw = (says) => zip([["brain.json", Buffer.from(JSON.stringify({ format: "recap.brain/2", memories: [], files: [{ id: "f", name: "a.txt", type: "text/plain", path: "files/a.txt" }] }))], ["files/a.txt", Buffer.from(says)]]);
  writeFileSync(file, raw("mine")); await start(); assert.equal((await ask("POST import", null, { raw: raw("theirs") })).d.files, 1); assert.equal((await ask("POST import", null, { raw: raw("theirs") })).d.files, 0);
  const b = readBrain(file); assert.deepEqual(b.files.map((f) => fileOf(b, f.id).toString()), ["mine", "theirs"]);
});

test("no way around the limit on guesses, nothing readable on the disk, and a failed save blocks nothing", async () => {
  await start(); await ask("POST memories", { content: "The NAS is called Otto" }); await ask("POST password", { password: PASS, clean: true });
  // Watches the folder while the readable export is made: it must never touch the disk.
  const { watch } = await import("node:fs"), seen = [], w = watch(dir, (_, n) => seen.push(n)); assert.match(JSON.stringify((await ask("GET export")).d), /Otto/); await new Promise((f) => setTimeout(f, 50)); w.close(); assert.deepEqual(seen, []);
  await ask("POST lock", {}); for (let i = 0; i < 10; i++) assert.equal((await ask(i % 2 ? "POST password" : "DELETE password", { password: "a new long one", old: `guess number ${i}` })).code, 403);
  for (const way of ["POST password", "DELETE password", "POST unlock"]) assert.equal((await ask(way, { password: PASS, old: PASS })).code, 429);
  clock += 61000; assert.equal((await ask("POST unlock", { password: PASS })).code, 200);
  writeFileSync(`${file}.${process.pid}.new`, "left behind by a crash"); assert.equal((await ask("POST memories", { content: "Still works" })).code, 200);
});

test("a brain that would be too large to open again is not saved", () => {
  addTo(file, "The NAS is called Otto"); const b = readBrain(file); b.files = Array.from({ length: 21 }, (_, i) => ({ id: `${i}`, path: `files/${i}` })); const big = Buffer.alloc(25 << 20);
  assert.throws(() => store(file, b, new Map(b.files.map((f) => [f.path, big]))), /up to 512 MB/); assert.equal(readBrain(file).memories.length, 1);
});

test("the commands: home, lock and unlock", async () => {
  const run = (args, { input = "", env = {} } = {}) => new Promise((ok) => { const p = spawn(process.execPath, [BIN, ...args], { cwd: dir, env: { PATH: "", HOME: dir, RECAP_HOME: join(dir, "own"), ...env } }); let out = ""; p.stdout.on("data", (d) => out += d); p.stderr.on("data", (d) => out += d); p.on("close", (code) => ok({ code, out })); p.stdin.end(input); });
  await run(["brain", "add", file, "The NAS is called Otto"]); assert.match((await run(["brain", "lock", file], { input: PASS })).out, /Encrypted/); assert.ok(lockedFile(file)); assert.match((await run(["brain", "ask", file, "nas"], { input: PASS })).out, /Otto/); assert.match((await run(["brain", "ask", file, "nas"], { input: "wrong wrong wrong" })).out, /password is wrong/); assert.match((await run(["brain", "mcp", file])).out, /locked/);
  assert.match((await run(["brain", "add", file, "Second thing"], { env: { RECAP_BRAIN_PASSWORD: PASS } })).out, /Remembered/); assert.match((await run(["brain", "unlock", file], { input: PASS })).out, /no password now/); assert.equal(readBrain(file).memories.length, 2); assert.equal((await run(["home", "--port", "0"])).code, 1);
  const p = spawn(process.execPath, [BIN, "home", file, "--port", "47722", "--quiet"], { env: { PATH: "", HOME: dir, RECAP_HOME: join(dir, "own") } }); let out = ""; await new Promise((ok) => p.stderr.on("data", (d) => { out += d; if (out.includes("Ctrl+C")) ok(); })); assert.match(out, /http:\/\/127\.0\.0\.1:47722\/#/); assert.equal((await fetch("http://127.0.0.1:47722/")).status, 200); p.kill("SIGTERM"); await new Promise((ok) => p.on("close", ok));
});

test("a key sees only as much as the owner allows, and the owner can say what is private and until when", async () => {
  await start(); for (const content of ["The boiler pin is 9144", "The boiler is loud"]) await ask("POST memories", { content });
  const m = (await ask("GET memories?q=9144")).d.items[0], set = (o) => ask("PATCH memories", { id: m.id, ...o }); assert.equal((await ask("POST agents", { name: "X", upTo: "all" })).code, 400); assert.equal((await set({ sensitivity: "secret" })).code, 400); assert.equal((await set({ expires: "someday" })).code, 400);
  const { key } = (await ask("POST agents", { name: "Low" })).d, { key: high } = (await ask("POST agents", { name: "High", upTo: "restricted" })).d, sees = async (k) => JSON.stringify(await mcp(k, "tools/call", { name: "search_memory", arguments: { query: "boiler pin" } })).includes("9144");
  assert.ok(await sees(key)); assert.equal((await set({ sensitivity: "restricted" })).d.private, true); assert.ok(!await sees(key)); assert.ok(await sees(high)); assert.equal((await ask("GET memories?q=9144")).d.items[0].sensitivity, "restricted");
  assert.equal((await set({ expires: "2020-01-01" })).d.expired, true); assert.ok(!await sees(high)); assert.equal((await ask("GET memories?q=9144")).d.total, 1); assert.equal((await set({ expires: "" })).d.expired, undefined); assert.ok(await sees(high));
});

test("the command line keeps to the level as well", () => {
  writeFileSync(file, JSON.stringify({ format: "recap.brain/2", memories: [{ id: "a", content: "The pin is 9144", sensitivity: "confidential" }] })); const run = (args, input) => spawnSync(process.execPath, [BIN, "brain", ...args], { input, encoding: "utf8" }), q = `${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "search_memory", arguments: { query: "pin" } } })}\n`;
  assert.match(run(["mcp", file], q).stdout, /9144/); assert.doesNotMatch(run(["mcp", file, "--up-to", "personal"], q).stdout, /9144/); const bad = run(["mcp", file, "--up-to", "all"], q); assert.match(bad.stderr, /--up-to can be/); assert.equal(bad.stdout, ""); assert.match(run(["ask", file, "pin"]).stdout, /9144.*confidential/);
});
