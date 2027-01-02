import { createHash, randomBytes } from "node:crypto";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { addTo, alike, alone, answers, ASPECTS, attachData, expired, fileOf, forgetKey, idOf, isOpen, LEVELS, lockedFile, lockFile, newBrain, openLocked, pack, problems, readBrain, replace, searchBrain, sourceOf, store, unlockFile } from "./brain.js";
import { atHome, meaning } from "./meaning.js";
import { fetched, take } from "./take.js";
import { LABEL, topicOf, topicsOf } from "./topics.js";
import { goodPassword, isLocked, keyFor, same, unseal } from "./vault.js";
import { intoBrain, watch } from "./watch.js";

/** The dashboard for one .brain file. It runs on this computer, listens only to this computer, and calls nobody but the address of a link that you give it. */
const HERE = new URL("../home/", import.meta.url), VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const PAGES = { "/": ["index.html", "text/html; charset=utf-8"], "/app.js": ["app.js", "text/javascript; charset=utf-8"], "/brain.js": ["brain.js", "text/javascript; charset=utf-8"], "/docs.js": ["docs.js", "text/javascript; charset=utf-8"], "/style.css": ["style.css", "text/css; charset=utf-8"], "/icon.svg": ["icon.svg", "image/svg+xml"] };
/** What the owner can put on their site and take off again. */
export const PARTS = ["memory", "chats", "vault", "encryption", "mcp", "docs", "backups"];
const SAFE = { "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY", "Cross-Origin-Resource-Policy": "same-origin", "Cross-Origin-Opener-Policy": "same-origin", "Cache-Control": "no-store" };
const hash = (t) => createHash("sha256").update(String(t)).digest(), hex = (t) => hash(t).toString("hex"), text = (x) => typeof x === "string" && x.trim() !== "";
class No extends Error { constructor(status, m) { super(m); this.status = status; } }

export const folder = () => process.env.RECAP_HOME || join(homedir(), ".recap-memory");
/** What was chosen, in a file that only this user can read. Of the keys of agents it keeps only fingerprints. */
export class Choices {
  constructor(at = join(folder(), "home.json")) {
    this.at = at; let d = {}; if (existsSync(at)) try { d = JSON.parse(readFileSync(at, "utf8")); } catch { throw new Error(`${at} is not valid JSON. Correct it, or move it away to start fresh.`); }
    this.d = { parts: PARTS, name: "", theme: "dark", autolock: 0, keep: 10, agents: [], site: "", ...d };
    this.d.parts = Array.isArray(this.d.parts) ? this.d.parts.filter((p) => PARTS.includes(p)) : PARTS;
  }
  save() { mkdirSync(dirname(this.at), { recursive: true, mode: 0o700 }); replace(this.at, JSON.stringify(this.d, null, 1) + "\n"); }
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
export async function openHome({ file, port = 7722, host = "127.0.0.1", choices = new Choices(), now = () => Date.now(), inbox, every } = {}) {
  const path = resolve(file ?? choices.d.file ?? join(folder(), "my.brain")), copies = `${path}.copies`, c = choices.d, pass = c0(choices), started = now();
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  if (!existsSync(path)) store(path, newBrain());
  if (!lockedFile(path)) readBrain(path);                       // says what is wrong with it before anything starts
  c.file = path; choices.save();
  const mcp = answers(path), sense = meaning(path, mcp.now, c.meaning); let used = now(), gone = [], wrong = [], once = randomBytes(32).toString("base64url");          // the browser is opened with this one: other users of the computer can see how programs were started

  const names = () => existsSync(copies) ? readdirSync(copies).filter((n) => /^\d{4}-\d\d-\d\d[\w.-]*\.brain$/.test(n)).sort().reverse() : [];
  /** A copy of the file as it lies there: if it is locked, so is the copy. */
  const copy = () => {
    mkdirSync(copies, { recursive: true, mode: 0o700 }); const base = new Date(now()).toISOString().replace(/[:.]/g, "-"); let name = `${base}.brain`; for (let n = 2; existsSync(join(copies, name)); n++) name = `${base}-${n}.brain`;
    copyFileSync(path, join(copies, name)); chmodSync(join(copies, name), 0o600); for (const old of names().slice(Math.max(1, c.keep))) rmSync(join(copies, old)); return name;
  };
  /** Before the first change of a day there is always a copy. */
  const before = () => { const last = names()[0]; if (!last || last.slice(0, 10) !== new Date(now()).toISOString().slice(0, 10)) copy(); };
  const lock = () => { forgetKey(path); mcp.forget(); sense.forget(); gone = []; };
  const awake = () => { if (c.autolock && lockedFile(path) && isOpen(path) && now() - used > c.autolock * 60000) lock(); };
  const timer = setInterval(awake, 15000); timer.unref(); const news = [];
  const eye = inbox ? watch(inbox, { seen: join(dirname(choices.at), "watched.json"), every, give: (name, data) => { const r = intoBrain(path, { take: (_p, n, d) => { before(); return take(path, n, d, { now: new Date(now()) }); }, isOpen })(name, data); void sense.work(); return r; }, say: (t) => { if (news[0]?.text !== t) { news.unshift({ text: t, at: new Date(now()).toISOString() }); news.length = Math.min(news.length, 30); } } }) : null;
  const takeIn = (name, data, about) => { before(); const n = take(path, name, data, { about, now: new Date(now()) }); if (!n) throw new No(415, "There is nothing in this file that we know how to read."); return n; };
  const change = (fn) => alone(path, () => { before(); const b = readBrain(path), r = fn(b); const bad = problems(b); if (bad.length) throw new No(400, bad[0]); store(path, b); return r; });
  const find = (b, id) => { const i = b.memories.findIndex((m) => idOf(m) === id); if (i < 0) throw new No(404, "This memory is no longer there."); return i; };
  const shown = (m, b) => { const o = typeof m === "string" ? { content: m } : m; return { id: idOf(m), content: o.content, kind: o.kind, aspect: o.aspect, topic: LABEL[topicOf(m)], tags: Array.isArray(o.tags) ? o.tags.slice(0, 12) : undefined, date: o.date, outdated: o.status === "outdated" || Date.parse(o.valid_to) < Date.now() || undefined, private: o.sensitivity !== undefined && !["public", "personal"].includes(o.sensitivity) || undefined, sensitivity: o.sensitivity === undefined || LEVELS.includes(o.sensitivity) ? o.sensitivity : "restricted", expires: o.expires_at, expired: expired(o) || undefined, sources: !!(o.evidence?.length || o.from || o.files?.length || o.replaces) || undefined, by: (b.agents ?? []).find((a) => a.id === o.by)?.name, language: o.code?.language }; };
  const pair = (a, b) => hex([a, b].sort().join("\n")).slice(0, 16);
  const wordsOf = (o, k, most) => { const v = o?.[k]; if (!text(v)) throw new No(400, "Write something first."); if (v.length > most) throw new No(400, `This can have up to ${most.toLocaleString("en")} characters.`); return v.trim(); };

  const state = () => {
    const locked = lockedFile(path), open = isOpen(path), base = { version: VERSION, file: path, size: statSync(path).size, locked, open, parts: c.parts, all: PARTS, name: c.name, theme: c.theme, autolock: c.autolock, keep: c.keep, site: c.site, port: address.port, inbox: inbox && resolve(inbox), news: open ? news : [], mcp: c.parts.includes("mcp"), started: new Date(started).toISOString(), copies: names().length, last_copy: names()[0]?.slice(0, 10), agents: c.agents.map(({ hash: _, ...a }) => a), meaning: sense.state() || null, node: process.execPath, program: process.argv[1] };
    if (!open) return base; const b = mcp.now(), sides = {}; for (const m of b.memories) if (m?.aspect) sides[m.aspect] = (sides[m.aspect] ?? 0) + 1;
    return { ...base, memories: b.memories.length, chats: b.conversations?.length ?? 0, files: b.files?.length ?? 0, sides, topics: topicsOf(b), aspects: ASPECTS, newest: b.memories.slice(-5).reverse().map((m) => shown(m, b)) };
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
    "PUT /api/meaning": async ({ o }) => { const next = o.model ? { url: atHome(o.url), model: String(o.model).trim() } : null; if (next && !/^[\w.:/-]{1,100}$/.test(next.model)) throw new No(400, "This is not the name of a model."); await sense.choose(next); c.meaning = next; choices.save(); return state(); },
    "GET /api/memories": async ({ u }) => {
      const q = (u.searchParams.get("q") ?? "").trim(), near = q ? await sense.near(q) : undefined, b = mcp.now(), side = u.searchParams.get("aspect") ?? "", topic = u.searchParams.get("topic") ?? "", from = Math.max(0, Number(u.searchParams.get("offset")) || 0); let list = b.memories;
      if (q) { const hit = searchBrain({ ...b, conversations: [], files: [] }, q, { limit: 200, chats: false, outdated: true, hidden: true, near }).map((x) => x.text), by = new Map(list.map((m) => [typeof m === "string" ? m : m.content, m])); list = hit.map((t) => by.get(t)).filter(Boolean); } else list = list.slice().reverse();
      if (side) list = list.filter((m) => m?.aspect === side); if (topic) list = list.filter((m) => topicOf(m) === topic);
      if (u.searchParams.get("sort") === "date") { const when = (m) => Date.parse(m?.date) || 0; list = list.slice().sort((x, y) => when(y) - when(x)); } return { total: list.length, items: list.slice(from, from + 50).map((m) => shown(m, b)) };
    },
    "GET /api/source": ({ u }) => { const b = mcp.now(); find(b, u.searchParams.get("id")); return sourceOf(b, u.searchParams.get("id"), { hidden: true }); },
    /** What looks like the same thing twice. Only the owner takes one out, or says that both stay. */
    "GET /api/alike": () => { const b = mcp.now(), all = alike(b).filter((p) => !(c.apart ?? []).includes(pair(idOf(p.a), idOf(p.b)))); return { total: all.length, items: all.slice(0, 50).map((p) => ({ a: shown(p.a, b), b: shown(p.b, b) })) }; },
    "POST /api/apart": ({ o }) => { c.apart = [...new Set([...(c.apart ?? []), pair(wordsOf(o, "a", 200), wordsOf(o, "b", 200))])].slice(-5000); choices.save(); return { ok: true }; },
    "POST /api/memories": ({ o }) => { const said = wordsOf(o, "content", 8000); if (o.aspect && !ASPECTS.includes(o.aspect)) throw new No(400, "There is no such side."); before(); if (!addTo(path, said, new Date(now()), { aspect: o.aspect || undefined })) throw new No(409, "That was in it already."); return { ok: true }; },
    "PATCH /api/memories": ({ o }) => change((b) => { const i = find(b, o.id), m = typeof b.memories[i] === "string" ? { content: b.memories[i] } : b.memories[i], at = new Date(now()).toISOString();
      if (o.content !== undefined) { const said = wordsOf(o, "content", 8000); if (said !== m.content) { (m.history ??= []).push({ content: m.content, at }); m.content = said; m.updated_at = at; } }
      if (o.sensitivity !== undefined) { if (!LEVELS.includes(o.sensitivity)) throw new No(400, "There is no such level."); m.sensitivity = o.sensitivity; }
      if (o.expires !== undefined) { if (!o.expires) delete m.expires_at; else if (typeof o.expires !== "string" || Number.isNaN(Date.parse(o.expires))) throw new No(400, "This is not a date."); else m.expires_at = o.expires; }
      if (o.outdated !== undefined) { if (o.outdated) m.status = "outdated"; else { delete m.status; delete m.valid_to; } } b.memories[i] = m; return shown(m, b); }),
    "DELETE /api/memories": ({ o }) => { const last = change((b) => { const i = find(b, o.id); return [i, ...b.memories.splice(i, 1)]; }); gone = [...gone, last].slice(-20); return { ok: true }; },
    "POST /api/undo": () => { const last = gone.at(-1); if (!last) throw new No(409, "There is nothing to undo."); change((b) => { b.memories.splice(Math.min(last[0], b.memories.length), 0, last[1]); }); gone.pop(); return { ok: true }; },
    "GET /api/chats": ({ u }) => { const b = mcp.now(), q = (u.searchParams.get("q") ?? "").toLowerCase().trim(), all = (b.conversations ?? []).map((x, i) => ({ i, title: x.title ?? "A chat", date: x.date, n: x.messages?.length ?? 0, x })).filter(({ x }) => !q || (x.title ?? "").toLowerCase().includes(q) || (x.messages ?? []).some((m) => String(m.text ?? "").toLowerCase().includes(q))).reverse(); return { total: all.length, items: all.slice(0, 200).map(({ x, ...r }) => r) }; },
    "GET /api/chat": ({ u }) => { const x = (mcp.now().conversations ?? [])[Number(u.searchParams.get("i"))]; if (!x) throw new No(404, "This chat is no longer there."); return { title: x.title ?? "A chat", date: x.date, model: x.model, messages: (x.messages ?? []).slice(0, 2000).map((m) => ({ role: m.role, text: m.text ?? "", at: m.at, model: m.model })) }; },
    "GET /api/files": () => ({ items: (mcp.now().files ?? []).map((f) => ({ id: f.id, name: f.name ?? f.id, type: f.type ?? "", size: f.size, alt: f.alt, date: f.date, here: !!(f.path || f.data), text: typeof f.text === "string" })).reverse() }),
    "GET /api/file": ({ u }) => { const b = mcp.now(), f = (b.files ?? []).find((x) => x.id === u.searchParams.get("id")), data = f && fileOf(b, f.id); if (!data) throw new No(404, "This file is not in the brain."); return { raw: data, name: f.name ?? f.id }; },
    "POST /api/files": async ({ q, u }) => { const data = await body(q, 25 << 20), name = basename(String(u.searchParams.get("name") ?? "")).slice(0, 200); if (!name || !data.length) throw new No(400, "This file is empty."); before(); if (!attachData(path, name, data, String(u.searchParams.get("about") ?? "").slice(0, 2000), new Date(now()))) throw new No(409, "That was in it already."); return { ok: true }; },
    "DELETE /api/files": ({ o }) => change((b) => { const n = (b.files ?? []).length; b.files = (b.files ?? []).filter((f) => f.id !== o.id); if (b.files.length === n) throw new No(404, "This file is no longer there."); for (const m of [...b.memories, ...(b.conversations ?? []).flatMap((x) => x.messages ?? [])]) if (Array.isArray(m?.files)) { m.files = m.files.filter((x) => x !== o.id); if (!m.files.length) delete m.files; } return { ok: true }; }),
    "POST /api/lock": () => { if (!lockedFile(path)) throw new No(409, "Set a password first."); lock(); return state(); },
    "POST /api/unlock": ({ o }) => {
      prove(o.password); used = now(); mcp.forget(); return state();
    },
    /** The first password, or a new one. A new one needs the old one again. */
    "POST /api/password": ({ o }) => { goodPassword(o.password); if (lockedFile(path)) { prove(o.old); copy(); } lockFile(path, o.password); if (o.clean) for (const n of names()) if (!isLocked(readFileSync(join(copies, n)))) rmSync(join(copies, n)); mcp.forget(); return state(); },
    "DELETE /api/password": ({ o }) => { if (!lockedFile(path)) throw new No(409, "This file has no password."); prove(o.old); copy(); unlockFile(path); mcp.forget(); return state(); },
    "POST /api/agents": ({ o }) => { const name = wordsOf(o, "name", 60); if (c.agents.length >= 50) throw new No(400, "Fifty agents are the most."); if (o.upTo !== undefined && !LEVELS.includes(o.upTo)) throw new No(400, "There is no such level."); const key = `rb_${randomBytes(32).toString("base64url")}`; c.agents.push({ id: randomBytes(6).toString("hex"), name, read: !!o.read, upTo: o.upTo ?? "confidential", since: new Date(now()).toISOString(), hash: hex(key) }); choices.save(); return { key, agents: state().agents }; },
    "DELETE /api/agents": ({ o }) => { const n = c.agents.length; c.agents = c.agents.filter((a) => a.id !== o.id); if (c.agents.length === n) throw new No(404, "It was taken out already."); choices.save(); return state(); },
    "GET /api/copies": () => ({ folder: copies, items: names().map((n) => ({ name: n, size: statSync(join(copies, n)).size, locked: lockedFile(join(copies, n)) })) }),
    "POST /api/copies": () => { copy(); return state(); },
    /** Puts a copy back. What is there now is copied first, so that this can be undone too. */
    "PUT /api/copies": ({ o }) => { if (!names().includes(o.name)) throw new No(404, "This copy is no longer there."); const data = readFileSync(join(copies, o.name)); if (!isOpen(path)) throw new No(423, "Unlock it first."); if (lockedFile(path) && !isLocked(data) && !o.sure) throw new No(409, "This copy has no password. Putting it back takes the encryption off."); alone(path, () => { copy(); replace(path, data); }); if (isLocked(data)) { try { mcp.forget(); mcp.now(); } catch { lock(); } } else { forgetKey(path); mcp.forget(); } return state(); },
    "GET /api/export": ({ u }) => { if (u.searchParams.get("as") === "locked") return { raw: readFileSync(path), name: basename(path) }; return { raw: pack(mcp.now()), name: basename(path) }; },
    /** A web page or a public project on GitHub, fetched now because the owner asked for it. */
    "POST /api/link": async ({ o }) => { const f = await fetched(wordsOf(o, "url", 2000)); mcp.now(); return takeIn(f.name, f.data, f.about); },
    /** Takes in a file of any kind. What is there already stays as it is, and nothing comes in twice. */
    "POST /api/import": async ({ q, u }) => {
      let data = await body(q, 512 << 20); mcp.now();
      if (isLocked(data)) { const pw = q.headers["x-password"]; if (!pw) throw new No(423, "This file has a password."); try { data = unseal(data, keyFor(data, decodeURIComponent(pw))); } catch { throw new No(403, "The password is wrong."); } }
      const name = basename(String(u.searchParams.get("name") ?? "")).slice(0, 200); return takeIn(name, data, String(u.searchParams.get("about") ?? "").slice(0, 2000));
    },
  };
  /** Every way in that takes the password goes through here, so that all of them share one limit. */
  const prove = (pw) => {
    wrong = wrong.filter((t) => t > now() - 60000); if (wrong.length >= 10) throw new No(429, "Too many wrong passwords. Wait a minute.");
    try { openLocked(path, String(pw ?? "")); } catch (e) { if (e.code !== "LOCKED") throw e; wrong.push(now()); throw new No(403, "The password is wrong."); }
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
        awake(); if (m?.method === "tools/call" && isOpen(path)) { used = now(); if (!["search_memory", "list_recent"].includes(m.params?.name)) before(); }
        const said = Array.isArray(m) ? { jsonrpc: "2.0", id: null, error: { code: -32600, message: "One message at a time" } } : mcp.answer(m, { app: { name: a.name }, readOnly: a.read, upTo: a.upTo, near: m?.params?.name === "search_memory" ? await sense.near(m.params.arguments?.query) : undefined }); if (m?.method === "tools/call") void sense.work(); if (!said) { r.writeHead(202, SAFE); return r.end(); } return say(200, said);
      }
      if (u.pathname.startsWith("/api/")) {
        if (u.pathname === "/api/enter" && q.method === "POST" && once && same(hash(bearer), hash(once))) { once = ""; return say(200, { pass }); }
        if (!same(hash(bearer), hash(pass))) throw new No(401, "Open the address that the terminal shows.");
        const run = API[`${q.method} ${u.pathname}`]; if (!run) throw new No(404, "There is no such thing here.");
        awake(); const files = q.method === "POST" && ["/api/files", "/api/import"].includes(u.pathname); let o = {}; if (!files && !["GET", "HEAD"].includes(q.method)) { const t = await body(q, 1 << 20); try { o = t.length ? JSON.parse(t) : {}; } catch { throw new No(400, "Not valid JSON"); } if (!o || typeof o !== "object" || Array.isArray(o)) throw new No(400, "Not an object"); }
        const d = await run({ q, u, o }); if (q.method !== "GET") void sense.work(); if (u.pathname !== "/api/state") used = now();
        return d?.raw ? say(200, d.raw, { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(d.name)}` }) : say(200, d);
      }
      const page = PAGES[u.pathname]; if (!page || !["GET", "HEAD"].includes(q.method)) throw new No(404, "There is no such page."); say(200, readFileSync(new URL(page[0], HERE)), { "Content-Type": page[1] });
    } catch (e) { if (r.headersSent) return r.destroy(); say(e.status ?? (e.code === "LOCKED" ? 423 : e.code && /^E[A-Z]+$/.test(e.code) ? 500 : 400), { error: e.code && /^E[A-Z]+$/.test(e.code) ? `The computer refused: ${e.code}` : e.message, ...(e.code === "LOCKED" && { locked: true }) }, q.complete ? {} : { Connection: "close" }); }
  });
  await new Promise((ok, no) => { server.once("error", (e) => no(e.code === "EADDRINUSE" ? new Error(`Port ${port} is in use. Is the dashboard open already? Or choose another one with --port 7733.`) : e)); server.listen(port, listen, ok); });
  const address = server.address(); void sense.work();
  return { url: `http://${wideHost(listen)}:${address.port}/#${pass}`, first: `http://${wideHost(listen)}:${address.port}/#once-${once}`, file: path, close: () => { clearInterval(timer); eye?.stop(); sense.stop(); lock(); server.closeAllConnections?.(); return new Promise((f) => server.close(f)); } };
}
