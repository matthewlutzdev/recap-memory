import { createHash, randomBytes } from "node:crypto";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { addTo, answers, ASPECTS, attachData, fileOf, forgetKey, isOpen, lockedFile, lockFile, newBrain, openLocked, problems, readBrain, searchBrain, store, unlockFile } from "./brain.js";
import { goodPassword, isLocked, same } from "./vault.js";

/** The dashboard for one .brain file. It runs on this computer, listens only to this computer, and calls nobody. */
const HERE = new URL("../home/", import.meta.url), VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const PAGES = { "/": ["index.html", "text/html; charset=utf-8"], "/app.js": ["app.js", "text/javascript; charset=utf-8"], "/brain.js": ["brain.js", "text/javascript; charset=utf-8"], "/docs.js": ["docs.js", "text/javascript; charset=utf-8"], "/style.css": ["style.css", "text/css; charset=utf-8"], "/icon.svg": ["icon.svg", "image/svg+xml"] };
/** What the owner can put on their site and take off again. */
export const PARTS = ["memory", "chats", "vault", "encryption", "mcp", "docs", "backups"];
const SAFE = { "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY", "Cross-Origin-Resource-Policy": "same-origin", "Cross-Origin-Opener-Policy": "same-origin", "Cache-Control": "no-store" };
const hash = (t) => createHash("sha256").update(String(t)).digest(), hex = (t) => hash(t).toString("hex"), text = (x) => typeof x === "string" && x.trim() !== "";
const memoryId = (m) => hex(typeof m === "string" ? m : `${m.id ?? ""}\n${m.content}\n${m.date ?? ""}`).slice(0, 16);
class No extends Error { constructor(status, m) { super(m); this.status = status; } }

export const folder = () => process.env.RECAP_HOME || join(homedir(), ".recap-memory");
/** What was chosen, in a file that only this user can read. Of the keys of agents it keeps only fingerprints. */
export class Choices {
  constructor(at = join(folder(), "home.json")) {
    this.at = at; let d = {}; if (existsSync(at)) try { d = JSON.parse(readFileSync(at, "utf8")); } catch { throw new Error(`${at} is not valid JSON. Correct it, or move it away to start fresh.`); }
    this.d = { parts: PARTS, name: "", theme: "dark", autolock: 0, keep: 10, agents: [], site: "", ...d };
    this.d.parts = Array.isArray(this.d.parts) ? this.d.parts.filter((p) => PARTS.includes(p)) : PARTS;
  }
  save() { mkdirSync(dirname(this.at), { recursive: true, mode: 0o700 }); const next = `${this.at}.${process.pid}.new`; writeFileSync(next, JSON.stringify(this.d, null, 1) + "\n", { mode: 0o600 }); renameSync(next, this.at); }
}

async function body(q, most) {
  const parts = []; let n = 0; if (Number(q.headers["content-length"]) > most) throw new No(413, `This is too large. The most is ${Math.round(most / (1 << 20))} MB.`);
  for await (const c of q) { if ((n += c.length) > most) throw new No(413, `This is too large. The most is ${Math.round(most / (1 << 20))} MB.`); parts.push(c); }
  return Buffer.concat(parts);
}

/** The sign-in of the page. It stays the same, so that a bookmark works after a restart. */
const c0 = (choices) => choices.d.pass ??= randomBytes(32).toString("base64url");
const wideHost = (h) => h === "0.0.0.0" || h === "localhost" ? "127.0.0.1" : h.includes(":") ? `[${h}]` : h;
/** Starts it, and gives the address with the sign-in at its end. `port` 0 takes any free one. */
export async function openHome({ file, port = 7722, host = "127.0.0.1", choices = new Choices(), now = () => Date.now() } = {}) {
  const path = resolve(file ?? choices.d.file ?? join(folder(), "my.brain")), copies = `${path}.copies`, c = choices.d, pass = c0(choices), started = now();
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  if (!existsSync(path)) store(path, newBrain());
  if (!lockedFile(path)) readBrain(path);                       // says what is wrong with it before anything starts
  c.file = path; choices.save();
  const mcp = answers(path); let used = now(), gone = [], wrong = [], once = randomBytes(32).toString("base64url");          // the browser is opened with this one: other users of the computer can see how programs were started

  const names = () => existsSync(copies) ? readdirSync(copies).filter((n) => /^\d{4}-\d\d-\d\d[\w.-]*\.brain$/.test(n)).sort().reverse() : [];
  /** A copy of the file as it lies there: if it is locked, so is the copy. */
  const copy = () => {
    mkdirSync(copies, { recursive: true, mode: 0o700 }); const base = new Date(now()).toISOString().replace(/[:.]/g, "-"); let name = `${base}.brain`; for (let n = 2; existsSync(join(copies, name)); n++) name = `${base}-${n}.brain`;
    copyFileSync(path, join(copies, name)); chmodSync(join(copies, name), 0o600); for (const old of names().slice(Math.max(1, c.keep))) rmSync(join(copies, old)); return name;
  };
  /** Before the first change of a day there is always a copy. */
  const before = () => { const last = names()[0]; if (!last || last.slice(0, 10) !== new Date(now()).toISOString().slice(0, 10)) copy(); };
  const lock = () => { forgetKey(path); mcp.forget(); gone = []; };
  const awake = () => { if (c.autolock && lockedFile(path) && isOpen(path) && now() - used > c.autolock * 60000) lock(); };
  const timer = setInterval(awake, 15000); timer.unref();
  const change = (fn) => { before(); const b = readBrain(path), r = fn(b); const bad = problems(b); if (bad.length) throw new No(400, bad[0]); store(path, b); return r; };
  const find = (b, id) => { const i = b.memories.findIndex((m) => memoryId(m) === id); if (i < 0) throw new No(404, "This memory is no longer there."); return i; };
  const shown = (m, b) => { const o = typeof m === "string" ? { content: m } : m; return { id: memoryId(m), content: o.content, kind: o.kind, aspect: o.aspect, tags: Array.isArray(o.tags) ? o.tags.slice(0, 12) : undefined, date: o.date, outdated: o.status === "outdated" || undefined, private: ["confidential", "restricted"].includes(o.sensitivity) || undefined, by: (b.agents ?? []).find((a) => a.id === o.by)?.name, language: o.code?.language }; };
  const wordsOf = (o, k, most) => { const v = o?.[k]; if (!text(v)) throw new No(400, "Write something first."); if (v.length > most) throw new No(400, `This can have up to ${most.toLocaleString("en")} characters.`); return v.trim(); };

  const state = () => {
    const locked = lockedFile(path), open = isOpen(path), base = { version: VERSION, file: path, size: statSync(path).size, locked, open, parts: c.parts, all: PARTS, name: c.name, theme: c.theme, autolock: c.autolock, keep: c.keep, site: c.site, port: address.port, mcp: c.parts.includes("mcp"), started: new Date(started).toISOString(), copies: names().length, last_copy: names()[0]?.slice(0, 10), agents: c.agents.map(({ hash: _, ...a }) => a), node: process.execPath, program: process.argv[1] };
    if (!open) return base; const b = mcp.now(), sides = {}; for (const m of b.memories) if (m?.aspect) sides[m.aspect] = (sides[m.aspect] ?? 0) + 1;
    return { ...base, memories: b.memories.length, chats: b.conversations?.length ?? 0, files: b.files?.length ?? 0, sides, aspects: ASPECTS, newest: b.memories.slice(-5).reverse().map((m) => shown(m, b)) };
  };
  const API = {
    "GET /api/state": () => state(),
    "PUT /api/choices": ({ o }) => {
      const next = { ...c };
      if (o.parts !== undefined) { if (!Array.isArray(o.parts) || o.parts.some((p) => !PARTS.includes(p)) || new Set(o.parts).size !== o.parts.length) throw new No(400, "There is no such part."); next.parts = o.parts; }
      if (o.theme !== undefined) { if (!["dark", "light"].includes(o.theme)) throw new No(400, "Dark or light."); next.theme = o.theme; }
      if (o.name !== undefined) next.name = String(o.name).trim().slice(0, 40);
      if (o.autolock !== undefined) { if (![0, 5, 15, 60, 480].includes(o.autolock)) throw new No(400, "Choose one of the times."); next.autolock = o.autolock; }
      if (o.keep !== undefined) { if (![3, 10, 30, 100].includes(o.keep)) throw new No(400, "Choose one of the numbers."); next.keep = o.keep; }
      if (o.site !== undefined) { const s = String(o.site).trim().replace(/\/$/, ""); if (s && !/^https:\/\/[a-z0-9.-]+(:\d{1,5})?$/i.test(s)) throw new No(400, "Write it like https://brain.example.home"); next.site = s.toLowerCase(); }
      Object.assign(c, next); choices.save(); return state();
    },
    "GET /api/memories": ({ u }) => {
      const b = mcp.now(), q = (u.searchParams.get("q") ?? "").trim(), side = u.searchParams.get("aspect") ?? "", from = Math.max(0, Number(u.searchParams.get("offset")) || 0); let list = b.memories;
      if (q) { const hit = searchBrain({ ...b, conversations: [], files: [] }, q, { limit: 200, chats: false, outdated: true }).map((x) => x.text), by = new Map(list.map((m) => [typeof m === "string" ? m : m.content, m])); list = hit.map((t) => by.get(t)).filter(Boolean); } else list = list.slice().reverse();
      if (side) list = list.filter((m) => m?.aspect === side); return { total: list.length, items: list.slice(from, from + 50).map((m) => shown(m, b)) };
    },
    "POST /api/memories": ({ o }) => { const said = wordsOf(o, "content", 8000); if (o.aspect && !ASPECTS.includes(o.aspect)) throw new No(400, "There is no such side."); before(); if (!addTo(path, said, new Date(now()), { aspect: o.aspect || undefined })) throw new No(409, "That was in it already."); return { ok: true }; },
    "PATCH /api/memories": ({ o }) => change((b) => { const i = find(b, o.id), m = typeof b.memories[i] === "string" ? { content: b.memories[i] } : b.memories[i], at = new Date(now()).toISOString();
      if (o.content !== undefined) { const said = wordsOf(o, "content", 8000); if (said !== m.content) { (m.history ??= []).push({ content: m.content, at }); m.content = said; m.updated_at = at; } }
      if (o.outdated !== undefined) { if (o.outdated) m.status = "outdated"; else delete m.status; } b.memories[i] = m; return shown(m, b); }),
    "DELETE /api/memories": ({ o }) => change((b) => { const i = find(b, o.id); gone.push([i, b.memories[i]]); gone = gone.slice(-20); b.memories.splice(i, 1); return { ok: true }; }),
    "POST /api/undo": () => { const last = gone.pop(); if (!last) throw new No(409, "There is nothing to undo."); return change((b) => { b.memories.splice(Math.min(last[0], b.memories.length), 0, last[1]); return { ok: true }; }); },
    "GET /api/chats": ({ u }) => { const b = mcp.now(), q = (u.searchParams.get("q") ?? "").toLowerCase().trim(), all = (b.conversations ?? []).map((x, i) => ({ i, title: x.title ?? "A chat", date: x.date, n: x.messages?.length ?? 0, x })).filter(({ x }) => !q || (x.title ?? "").toLowerCase().includes(q) || (x.messages ?? []).some((m) => String(m.text ?? "").toLowerCase().includes(q))).reverse(); return { total: all.length, items: all.slice(0, 200).map(({ x, ...r }) => r) }; },
    "GET /api/chat": ({ u }) => { const x = (mcp.now().conversations ?? [])[Number(u.searchParams.get("i"))]; if (!x) throw new No(404, "This chat is no longer there."); return { title: x.title ?? "A chat", date: x.date, model: x.model, messages: (x.messages ?? []).slice(0, 2000).map((m) => ({ role: m.role, text: m.text ?? "", at: m.at, model: m.model })) }; },
    "GET /api/files": () => ({ items: (mcp.now().files ?? []).map((f) => ({ id: f.id, name: f.name ?? f.id, type: f.type ?? "", size: f.size, alt: f.alt, date: f.date, here: !!(f.path || f.data), text: typeof f.text === "string" })).reverse() }),
    "GET /api/file": ({ u }) => { const b = mcp.now(), f = (b.files ?? []).find((x) => x.id === u.searchParams.get("id")), data = f && fileOf(b, f.id); if (!data) throw new No(404, "This file is not in the brain."); return { raw: data, name: f.name ?? f.id }; },
    "POST /api/files": async ({ q, u }) => { const data = await body(q, 25 << 20), name = basename(String(u.searchParams.get("name") ?? "")).slice(0, 200); if (!name || !data.length) throw new No(400, "This file is empty."); before(); if (!attachData(path, name, data, String(u.searchParams.get("about") ?? "").slice(0, 2000), new Date(now()))) throw new No(409, "That was in it already."); return { ok: true }; },
    "DELETE /api/files": ({ o }) => change((b) => { const n = (b.files ?? []).length; b.files = (b.files ?? []).filter((f) => f.id !== o.id); if (b.files.length === n) throw new No(404, "This file is no longer there."); for (const m of [...b.memories, ...(b.conversations ?? []).flatMap((x) => x.messages ?? [])]) if (Array.isArray(m?.files)) { m.files = m.files.filter((x) => x !== o.id); if (!m.files.length) delete m.files; } return { ok: true }; }),
    "POST /api/lock": () => { if (!lockedFile(path)) throw new No(409, "Set a password first."); lock(); return state(); },
    "POST /api/unlock": ({ o }) => {
      wrong = wrong.filter((t) => t > now() - 60000); if (wrong.length >= 10) throw new No(429, "Too many wrong passwords. Wait a minute.");
      try { openLocked(path, String(o.password ?? "")); } catch (e) { if (e.code !== "LOCKED") throw e; wrong.push(now()); throw new No(403, "The password is wrong."); } used = now(); mcp.forget(); return state();
    },
    /** The first password, or a new one. A new one needs the old one again. */
    "POST /api/password": ({ o }) => { goodPassword(o.password); if (lockedFile(path)) prove(o.old); copy(); lockFile(path, o.password); if (o.clean) for (const n of names()) if (!isLocked(readFileSync(join(copies, n)))) rmSync(join(copies, n)); mcp.forget(); return state(); },
    "DELETE /api/password": ({ o }) => { if (!lockedFile(path)) throw new No(409, "This file has no password."); prove(o.old); copy(); unlockFile(path); mcp.forget(); return state(); },
    "POST /api/agents": ({ o }) => { const name = wordsOf(o, "name", 60); if (c.agents.length >= 50) throw new No(400, "Fifty agents are the most."); const key = `rb_${randomBytes(32).toString("base64url")}`; c.agents.push({ id: randomBytes(6).toString("hex"), name, read: !!o.read, since: new Date(now()).toISOString(), hash: hex(key) }); choices.save(); return { key, agents: state().agents }; },
    "DELETE /api/agents": ({ o }) => { const n = c.agents.length; c.agents = c.agents.filter((a) => a.id !== o.id); if (c.agents.length === n) throw new No(404, "It was taken out already."); choices.save(); return state(); },
    "GET /api/copies": () => ({ folder: copies, items: names().map((n) => ({ name: n, size: statSync(join(copies, n)).size, locked: lockedFile(join(copies, n)) })) }),
    "POST /api/copies": () => { copy(); return state(); },
    /** Puts a copy back. What is there now is copied first, so that this can be undone too. */
    "PUT /api/copies": ({ o }) => { if (!names().includes(o.name)) throw new No(404, "This copy is no longer there."); const data = readFileSync(join(copies, o.name)); if (!isOpen(path)) throw new No(423, "Unlock it first."); if (lockedFile(path) && !isLocked(data) && !o.sure) throw new No(409, "This copy has no password. Putting it back takes the encryption off."); copy(); const next = `${path}.${process.pid}.new`; writeFileSync(next, data, { mode: 0o600, flag: "wx" }); renameSync(next, path); if (isLocked(data)) { try { mcp.forget(); mcp.now(); } catch { lock(); } } else { forgetKey(path); mcp.forget(); } return state(); },
    "GET /api/export": ({ u }) => { if (u.searchParams.get("as") === "locked") return { raw: readFileSync(path), name: basename(path) }; const b = mcp.now(), next = join(dirname(path), `.${randomBytes(8).toString("hex")}.brain`); try { store(next, b); return { raw: readFileSync(next), name: basename(path) }; } finally { rmSync(next, { force: true }); } },
    /** Takes in another .brain file. What is there already stays as it is, and nothing comes in twice. */
    "POST /api/import": async ({ q, u }) => {
      const data = await body(q, 512 << 20), next = join(dirname(path), `.${randomBytes(8).toString("hex")}.brain`); let from; mcp.now(); writeFileSync(next, data, { mode: 0o600, flag: "wx" });
      try { if (lockedFile(next)) { const pw = q.headers["x-password"]; if (!pw) throw new No(423, "This file has a password."); try { openLocked(next, decodeURIComponent(pw)); } catch { throw new No(403, "The password is wrong."); } } from = readBrain(next); const files = new Map((from.files ?? []).filter((f) => f.path).map((f) => [f.path, fileOf(from, f.id)])); before(); return merge(from, files); } finally { forgetKey(next); rmSync(next, { force: true }); }
    },
  };
  const prove = (old) => { try { openLocked(path, String(old ?? "")); } catch { throw new No(403, "The old password is wrong."); } };
  const merge = (from, bytes) => {
    const b = readBrain(path), word = (m) => (typeof m === "string" ? m : m.content).trim().toLowerCase(), have = new Set(b.memories.map(word)), chats = new Set((b.conversations ?? []).map((x) => hex(JSON.stringify([x.title, x.messages])))), n = { memories: 0, chats: 0, files: 0 }, names2 = new Map((b.agents ?? []).map((a) => [a.id, a])), key = new Map(), more = new Map();
    for (const a of from.agents ?? []) { let id = a.id; for (let k = 2; names2.has(id) && names2.get(id).name !== a.name; k++) id = `${a.id}-${k}`; key.set(a.id, id); if (!names2.has(id)) { names2.set(id, { ...a, id }); (b.agents ??= []).push({ ...a, id }); } }
    const as = new Map(); for (const f of from.files ?? []) { const same2 = (b.files ?? []).find((x) => f.sha256 && x.sha256 === f.sha256); if (same2) { as.set(f.id, same2.id); continue; } let id = f.id; for (let k = 2; (b.files ?? []).some((x) => x.id === id); k++) id = `${f.id}-${k}`; as.set(f.id, id); (b.files ??= []).push({ ...f, id }); if (f.path) more.set(f.path, bytes.get(f.path)); n.files++; }
    const fit = (m) => typeof m === "string" ? m : { ...m, ...(m.by && { by: key.get(m.by) }), ...(Array.isArray(m.files) && { files: m.files.map((x) => as.get(x) ?? x) }) };
    for (const m of from.memories) if (!have.has(word(m))) { have.add(word(m)); b.memories.push(fit(m)); n.memories++; }
    for (const x of from.conversations ?? []) if (!chats.has(hex(JSON.stringify([x.title, x.messages])))) { (b.conversations ??= []).push({ ...x, messages: (x.messages ?? []).map(fit) }); n.chats++; }
    store(path, b, more); return n;
  };

  const listen = host, server = createServer(async (q, r) => {
    const say = (code, d, h = {}) => { const data = Buffer.isBuffer(d) ? d : Buffer.from(typeof d === "string" ? d : JSON.stringify(d)); r.writeHead(code, { ...SAFE, "Content-Type": "application/json; charset=utf-8", "Content-Length": data.length, ...h }); r.end(q.method === "HEAD" ? undefined : data); };
    try {
      // Only under its own names. So a web page somewhere cannot reach it through a name that suddenly points to this computer.
      const own = [`127.0.0.1:${address.port}`, `localhost:${address.port}`, `[::1]:${address.port}`], site = c.site ? new URL(c.site) : null, host = String(q.headers.host ?? "").toLowerCase(), from = q.headers.origin;
      const wide = !["127.0.0.1", "::1", "localhost"].includes(listen) && (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(host) || host === `host.docker.internal:${address.port}`);          // a number cannot be made to point elsewhere
      if (!own.includes(host) && !wide && host !== site?.host) throw new No(421, "Open it at http://127.0.0.1:" + address.port);
      if (from !== undefined && !(wide && from === `http://${host}`) && !own.some((h) => from === `http://${h}`) && from !== site?.origin) throw new No(403, "Another website may not ask here.");
      const u = new URL(q.url, "http://home"), bearer = /^Bearer (.{1,200})$/.exec(q.headers.authorization ?? "")?.[1] ?? "";
      if (u.pathname === "/mcp") {
        if (!c.parts.includes("mcp")) throw new No(404, "The MCP server is switched off.");
        const mark = hash(bearer), a = c.agents.find((x) => same(Buffer.from(x.hash, "hex"), mark)); if (!a) return say(401, { error: "This agent has no key. Make one in the dashboard, under MCP server." }, { "WWW-Authenticate": "Bearer" });
        if (q.method !== "POST") return say(405, { error: "Use POST." }, { Allow: "POST" });
        let m; try { m = JSON.parse(await body(q, 8 << 20)); } catch (e) { if (e instanceof No) throw e; return say(400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Not valid JSON" } }); }
        const day = new Date(now()).toISOString().slice(0, 10); if (a.last !== day) { a.last = day; choices.save(); }
        awake(); if (m?.method === "tools/call" && isOpen(path)) { used = now(); if (m.params?.name !== "search_memory") before(); }
        const said = Array.isArray(m) ? { jsonrpc: "2.0", id: null, error: { code: -32600, message: "One message at a time" } } : mcp.answer(m, { app: { name: a.name }, readOnly: a.read }); if (!said) { r.writeHead(202, SAFE); return r.end(); } return say(200, said);
      }
      if (u.pathname.startsWith("/api/")) {
        if (u.pathname === "/api/enter" && q.method === "POST" && once && same(hash(bearer), hash(once))) { once = ""; return say(200, { pass }); }
        if (!same(hash(bearer), hash(pass))) throw new No(401, "Open the address that the terminal shows.");
        const run = API[`${q.method} ${u.pathname}`]; if (!run) throw new No(404, "There is no such thing here.");
        awake(); const files = q.method === "POST" && ["/api/files", "/api/import"].includes(u.pathname); let o = {}; if (!files && !["GET", "HEAD"].includes(q.method)) { const t = await body(q, 1 << 20); try { o = t.length ? JSON.parse(t) : {}; } catch { throw new No(400, "Not valid JSON"); } if (!o || typeof o !== "object" || Array.isArray(o)) throw new No(400, "Not an object"); }
        const d = await run({ q, u, o }); if (u.pathname !== "/api/state") used = now();
        return d?.raw ? say(200, d.raw, { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(d.name)}` }) : say(200, d);
      }
      const page = PAGES[u.pathname]; if (!page || !["GET", "HEAD"].includes(q.method)) throw new No(404, "There is no such page."); say(200, readFileSync(new URL(page[0], HERE)), { "Content-Type": page[1] });
    } catch (e) { if (r.headersSent) return r.destroy(); say(e.status ?? (e.code === "LOCKED" ? 423 : e.code && /^E[A-Z]+$/.test(e.code) ? 500 : 400), { error: e.code && /^E[A-Z]+$/.test(e.code) ? `The computer refused: ${e.code}` : e.message, ...(e.code === "LOCKED" && { locked: true }) }, q.complete ? {} : { Connection: "close" }); }
  });
  await new Promise((ok, no) => { server.once("error", (e) => no(e.code === "EADDRINUSE" ? new Error(`Port ${port} is in use. Is the dashboard open already? Or choose another one with --port 7733.`) : e)); server.listen(port, listen, ok); });
  const address = server.address();
  return { url: `http://${wideHost(listen)}:${address.port}/#${pass}`, first: `http://${wideHost(listen)}:${address.port}/#once-${once}`, file: path, close: () => { clearInterval(timer); lock(); server.closeAllConnections?.(); return new Promise((f) => server.close(f)); } };
}
