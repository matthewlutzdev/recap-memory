import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { isOpen, lockFile, pieces, readBrain, searchBrain } from "../lib/brain.js";
import { Choices, openHome } from "../lib/home.js";
import { fetched, take } from "../lib/take.js";
import { intoBrain, nightly, online, watch } from "../lib/watch.js";
import { zip } from "../lib/zip.js";

const dir = mkdtempSync(join(tmpdir(), "recap-take-")), B = (x) => Buffer.from(x), file = (n) => join(dir, n), PNG = Buffer.concat([B("\x89PNG\r\n\x1a\n"), Buffer.alloc(40)]);
after(() => rmSync(dir, { recursive: true, force: true }));
const said = (p) => readBrain(p).memories.map((m) => m.content);

test("Word, PowerPoint and web pages are kept as their words", () => {
  const p = file("words.brain"), doc = zip([["[Content_Types].xml", B("<x/>")], ["word/document.xml", B('<w:p><w:pPr/><w:r><w:t>We launch in</w:t></w:r><w:r><w:t xml:space="preserve"> May &amp; June.</w:t></w:r></w:p><w:p><w:r><w:t>Otto pays.</w:t></w:r></w:p>')]]);
  assert.deepEqual(take(p, "plan.docx", doc), { memories: 0, chats: 0, files: 1 }); assert.equal(readBrain(p).files[0].text, "We launch in May & June.\nOtto pays.");
  take(p, "talk.pptx", zip([["[Content_Types].xml", B("<x/>")], ["ppt/slides/slide10.xml", B("<a:p><a:t>Ten</a:t></a:p>")], ["ppt/slides/slide2.xml", B("<a:p><a:t>Two</a:t></a:p>")]])); assert.equal(readBrain(p).files[1].text, "# Slide 1\nTwo\n\n# Slide 2\nTen");
  assert.throws(() => take(p, "a.xlsx", zip([["[Content_Types].xml", B("<x/>")], ["xl/workbook.xml", B("<x/>")]])), /Excel/);
  take(p, "bread.html", B("<html><head><title>Bread</title><script>bad()</script></head><body><nav>Home</nav><main><h1>Bread</h1><p>Mix flour &amp; water, then wait.</p></main></body></html>")); const t = readBrain(p).files[2]; assert.equal(t.name, "Bread.txt"); assert.match(t.text, /Mix flour & water/); assert.doesNotMatch(t.text, /bad|Home/);
});

test("a project goes in as code without its keys and libraries, and a newer copy makes the old part history", () => {
  const p = file("code.brain"), z = (body) => zip([["shop-main/pay.py", B(body)], ["shop-main/node_modules/x/a.js", B("library()")], ["shop-main/.env", B("KEY=1")], ["shop-main/README.md", B("# Shop")]]);
  assert.equal(take(p, "shop.zip", z('API_KEY = "abcdef123456"\ndef settle(order):\n    return order.pay()\n')).memories, 1); assert.match(said(p)[0], /^# shop\/pay\.py\n/); assert.doesNotMatch(said(p)[0], /abcdef123456/);
  assert.equal(take(p, "shop.zip", z('API_KEY = "abcdef123456"\ndef settle(order):\n    return order.pay()\n')).memories, 0); assert.equal(readBrain(p).files[0].name, "shop-main README.md");
  assert.equal(take(p, "shop.zip", z("def settle(order):\n    return order.refund()\n")).memories, 1); const b = readBrain(p); assert.deepEqual(b.memories.map((m) => m.status), ["outdated", undefined]); assert.match(searchBrain(b, "settle order")[0].text, /refund/);
  assert.ok(pieces("a.ts", "function one() {}\n\n".repeat(400)).length > 2);
});

test("a ZIP of photos brings the day, the people and the words of Google Photos", () => {
  const p = file("photos.brain"); const n = take(p, "takeout.zip", zip([["Trip/a.png", PNG], ["Trip/a.png.json", B('{"title":"a.png","description":"At the lake","photoTakenTime":{"timestamp":"1714694400"},"people":[{"name":"Ana"}]}')]]));
  assert.deepEqual(n, { memories: 1, chats: 0, files: 1 }); assert.deepEqual(said(p), ["Photo from 2024-05-03 with Ana, Trip: At the lake"]); assert.equal(readBrain(p).memories[0].date.slice(0, 10), "2024-05-03");
});

test("links: a project, a page, and what is refused", async () => {
  const asked = [], get = async (u) => { asked.push(u); return u.includes("secret") ? new Response("", { status: 404 }) : u.includes("codeload") ? new Response(zip([["app-HEAD/a.py", B("def a():\n    return 1\n")]])) : new Response(`<title>Bread</title><p>${"Mix flour and water. ".repeat(4)}</p>`, { headers: { "content-type": u.includes("film") ? "video/mp4" : "text/html; charset=utf-8" } }); }, p = file("links.brain");
  const f = await fetched("github.com/ana/app", get); assert.equal(asked[0], "https://codeload.github.com/ana/app/zip/HEAD"); assert.equal(take(p, f.name, f.data).memories, 1); assert.match(said(p)[0], /^# app\/a\.py/);
  const w = await fetched("https://example.com/bread", get); take(p, w.name, w.data, { about: w.about }); assert.match(said(p)[1], /^Saved web page: Bread \(https:\/\/example\.com\/bread\), \d{4}-/);
  await assert.rejects(fetched("github.com/ana/secret", get), /private/); await assert.rejects(fetched("https://example.com/film", get), /Only pages/); await assert.rejects(fetched("not a link", get), /not a link|did not answer/);
});

test("a folder is watched, and only read", async () => {
  const p = file("watched.brain"), box = file("box"), lines = []; mkdirSync(join(box, "sub"), { recursive: true }); mkdirSync(join(box, "@eaDir")); writeFileSync(join(box, "a.txt"), "The gate code changed"); writeFileSync(join(box, "sub", "b.py"), "def b():\n    return 2\n"); writeFileSync(join(box, "@eaDir", "x.txt"), "thumbnail"); writeFileSync(join(box, "c.txt.part"), "half");
  writeFileSync(file("outside.txt"), "not yours"); symlinkSync(file("outside.txt"), join(box, "link.txt"));
  const start = () => watch(box, { give: intoBrain(p, { take, isOpen }), seen: file("seen.json"), say: (t) => lines.push(t), every: 1e6 }), w = start(); await new Promise((f) => setTimeout(f, 50)); assert.equal(lines.length, 0);          // seen once: it may still be on its way
  await w.look(); assert.equal(lines.length, 2); assert.ok(lines[0].startsWith("a.txt: 1 file")); assert.equal(await w.look(), 0); w.stop(); assert.ok(existsSync(join(box, "a.txt")));
  const again = start(); await again.look(); await again.look(); assert.equal(lines.length, 2);          // it knows after a restart
  lockFile(p, "correct horse battery"); const { forgetKey } = await import("../lib/brain.js"); forgetKey(p); writeFileSync(join(box, "d.txt"), "later"); await again.look(); await again.look(); assert.match(lines.at(-1), /locked.*tried again/); again.stop();
  assert.throws(() => watch(file("nowhere"), {}), /not a folder/);
});

test("a folder goes online with the key, and waits when there is no connection", async () => {
  const got = []; let down = true; const server = createServer(async (q, r) => { const parts = []; for await (const c of q) parts.push(c); if (down) { r.writeHead(503); return r.end('{"error":"Busy"}'); } got.push([q.url, q.headers.authorization, Buffer.concat(parts).toString()]); r.writeHead(q.url.includes("bad") ? 400 : 200); r.end(q.url.includes("bad") ? '{"error":"Not this"}' : "Got it."); });
  await new Promise((f) => server.listen(0, "127.0.0.1", f)); const give = online(`http://127.0.0.1:${server.address().port}`, "k1");
  await assert.rejects(give("a.txt", B("hello")), (e) => e.later && e.message === "Busy"); down = false; assert.equal(await give("x/a b.txt", B("hello")), "Got it."); assert.deepEqual(got[0], ["/v1/add?name=a%20b.txt", "Bearer k1", "hello"]); await assert.rejects(give("bad.txt", B("x")), (e) => !e.later && e.message === "Not this"); server.close(); server.closeAllConnections?.();
});

test("the nightly copy runs now and then at three", async () => {
  const lines = [], n = nightly(async () => "done", (t) => lines.push(t), () => new Date(2027, 0, 5, 14, 0)); await n.first; n.stop(); assert.deepEqual(lines, ["done"]); assert.equal(n.next(), 13 * 3600000); const bad = nightly(async () => { throw new Error("no"); }, (t) => lines.push(t)); await bad.first; bad.stop(); assert.match(lines[1], /did not work: no/);
});

test("the dashboard takes everything in, and shows what the folder brought", async () => {
  const box = file("inbox"); mkdirSync(box); writeFileSync(join(box, "note.txt"), "Water the plants"); const home = await openHome({ file: file("home.brain"), port: 0, choices: new Choices(file("home.json")), inbox: box, every: 60 });
  const [base, pass] = home.url.split("/#"), ask = async (m, p, body) => { const r = await fetch(`${base}/api/${p}`, { method: m, headers: { Authorization: `Bearer ${pass}` }, body }); return { status: r.status, d: await r.json() }; };
  for (let i = 0; i < 60 && !(await ask("GET", "state")).d.news.length; i++) await new Promise((f) => setTimeout(f, 50)); const s = (await ask("GET", "state")).d; assert.match(s.news[0].text, /^note\.txt: 1 file/); assert.equal(s.inbox, box);
  assert.deepEqual((await ask("POST", "import?name=pay.ts", "export function pay() {\n  return 1;\n}\n")).d, { memories: 1, chats: 0, files: 0 }); assert.equal((await ask("POST", "import?name=a.zip", zip([["x.bin", B("x")]]))).status, 415); assert.equal((await ask("POST", "link", JSON.stringify({ url: "" }))).status, 400); await home.close();
});
