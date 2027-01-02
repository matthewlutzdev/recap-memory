import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { LEVELS, alone, idOf, openFor, problems, readBrain, replace, sealFor, store } from "./brain.js";
import { topicOf } from "./topics.js";

/** Keeps the memories of a file and of the online account in step. Only runs when you ask for it, and asks before it sends.
    Nothing is deleted on either side: what is gone online is marked as outdated here, and what you changed here is proposed there, for you to decide.
    What is marked confidential or restricted never leaves. If a memory changed on both sides, both versions stay. FILE.sync remembers how things stood; without it, equal texts find each other again. */
const print = (m) => createHash("sha256").update(m.content.trim()).digest("hex").slice(0, 24), GONE = (m) => m.status === "outdated" || !!(m.valid_to && Date.parse(m.valid_to) <= Date.now());
const whole = (m) => typeof m === "string" ? { content: m } : m;
export const sheet = (path) => `${path}.sync`;
function remembered(path, site) { try { const s = JSON.parse(openFor(path, readFileSync(sheet(path)))); if (s.site === site && s.of) return s; } catch (e) { if (e.code === "LOCKED") throw e; } return { site, of: {} }; }

async function online(recap, topic) {
  const all = new Map(); for (let offset = 0; offset != null;) { const r = await recap.list({ sort: "oldest", include_outdated: true, limit: 100, offset, ...(topic && { topic }) }); for (const m of r.memories) all.set(m.id, m); offset = r.next_offset; } return all;
}

/** How private it is, and until when it may be kept, as it stands online. */
const marks = (o) => ({ ...(o.sensitivity && o.sensitivity !== "personal" && { sensitivity: o.sensitivity }), ...(o.expires_at && { expires_at: o.expires_at }) });
/** Only ever more careful: a mark that was set here stays. */
const stricter = (m, o) => { const x = marks(o), mine = LEVELS.indexOf(m.sensitivity ?? "personal"); if (mine < 0 || LEVELS.indexOf(o.sensitivity) <= mine) delete x.sensitivity; if (m.expires_at) delete x.expires_at; return x; };

/** What would happen, without doing any of it. */
export function plan(brain, there, known) {
  const p = { mark: [], bring: [], update: [], retire: [], send: [], propose: [], link: [], both: [], kept: 0 }, linked = new Set(Object.values(known).map((k) => k.id)), here = new Map(brain.memories.map((m) => [idOf(m), whole(m)])), taken = new Set(), texts = new Map([...there.values()].map((o) => [print(o), o]));
  for (const [id, m] of here) {
    const k = known[id], o = k ? there.get(k.id) : linked.has(id) ? undefined : there.get(id) ?? texts.get(print(m)); if (!o) { if (k) { if (k.seen && !GONE(m)) p.retire.push({ id, k }); } else if (GONE(m)) ; else if (PRIVATE.has(m.sensitivity) || m.expires_at) p.kept++;          // online there is no way yet to send the date along, and without it the memory would stay there for good
       else p.send.push({ id, m }); continue; }
    if (taken.has(o.id) || !k && linked.has(o.id)) continue; taken.add(o.id); if (Object.keys(stricter(m, o)).length) p.mark.push({ id, o }); const was = k?.was ?? print(o), mine = print(m) !== was, theirs = print(o) !== was;
    if (!k && print(m) !== print(o)) p.both.push({ id, m, o });          // the same id with two texts, and nobody knows which came first
    else if (theirs && mine && print(m) !== print(o)) p.both.push({ id, m, o });
    else if (theirs && !mine) p.update.push({ id, o });
    else if (mine && !theirs && !PRIVATE.has(m.sensitivity)) { if (!(k.asked === print(m))) p.propose.push({ id, o, m, action: "update" }); }
    else if (GONE(o) && !GONE(m)) p.retire.push({ id, k: { id: o.id, was } });
    else if (GONE(m) && !GONE(o)) { if (k?.asked !== "outdated") p.propose.push({ id, o, m, action: "outdated" }); }
    if (p.both.at(-1)?.id !== id && p.update.at(-1)?.id !== id && (!k?.seen || print(m) === print(o) && theirs)) p.link.push({ id, o, k });
  }
  for (const [id, k] of Object.entries(known)) if (!here.has(id) && there.has(k.id) && !taken.has(k.id)) { taken.add(k.id); if (k.asked !== "forget" && !GONE(there.get(k.id))) p.propose.push({ id, o: there.get(k.id), action: "forget" }); }
  for (const o of there.values()) if (!taken.has(o.id) && !GONE(o)) p.bring.push(o);
  return p;
}
export const count = (p) => ({ bring: p.bring.length + p.update.length + p.both.length, retire: p.retire.length, send: p.send.length, propose: p.propose.length });

/** `agree(counts)` is asked before anything leaves this computer or changes. `way` is "both", "pull" or "push". */
export async function sync(path, recap, { way = "both", topic, agree, now = new Date() } = {}) {
  const pull = way !== "push", push = way !== "pull", s = remembered(path, recap.site), note = () => replace(sheet(path), sealFor(path, Buffer.from(JSON.stringify(s)))), at = now.toISOString();
  const there = await online(recap, topic), p = plan(readBrain(path), there, topic ? Object.fromEntries(Object.entries(s.of).filter(([, k]) => there.has(k.id))) : s.of);
  if (topic) p.send = p.send.filter(({ id, m }) => !s.of[id] && topicOf(m) === topic);
  if (!pull) p.mark = p.bring = p.update = p.both = p.retire = []; if (!push) p.send = p.propose = [];
  // A key that may see less than before looks like a great deletion. Then nothing is touched.
  const linked = Object.keys(s.of).length, gone = p.retire.filter(({ k }) => !there.has(k.id)).length; if (gone > 5 && gone > linked / 4) throw new Error(`${gone} of ${linked} memories are not visible online any more. Nothing was changed. If you did not delete them, look at what this sign-in may see, under Apps.`);
  const n = { ...count(p), kept: p.kept }; if (n.bring + n.retire + n.send + n.propose && agree && !await agree(n)) return null;
  if (n.bring + n.retire + p.link.length + p.mark.length) alone(path, () => {          // read again: somebody may have saved meanwhile
    const b = readBrain(path), find = (id) => b.memories.findIndex((m) => idOf(m) === id), change = (id, f) => { const i = find(id); if (i >= 0) b.memories[i] = f({ id, ...whole(b.memories[i]) }); }, ids = new Set(b.memories.map(idOf));
    const add = (o, { id = o.id, ...more } = {}) => { while (ids.has(id)) id = randomBytes(8).toString("hex"); ids.add(id); b.memories.push({ id, content: o.content, ...(o.kind && { kind: o.kind }), ...(o.topic && { topic: o.topic }), ...(o.tags?.length && { tags: o.tags }), ...(o.date && { date: o.date }), ...marks(o), ...(o.source_label && { x_source: o.source_label }), ...more }); s.of[id] = { id: o.id, was: print(o), seen: true }; return id; };
    for (const o of p.bring) add(o);
    for (const { id, o } of p.mark) change(id, (m) => ({ ...m, ...stricter(m, o) }));
    for (const { id, o } of p.update) { let mine = {}; change(id, (m) => (mine = stricter(marks(o), m), { ...m, status: "outdated", valid_to: at })); delete s.of[id]; add(o, { id: randomBytes(8).toString("hex"), replaces: id, ...mine }); }
    for (const { id, m, o } of p.both) { delete s.of[id]; add(o, { x_conflicts_with: id, ...stricter(marks(o), m) }); }
    for (const { id } of p.retire) change(id, (m) => ({ ...m, status: "outdated", valid_to: m.valid_to ?? at }));
    for (const { id, o, k } of p.link) s.of[id] = { ...(k?.asked && print(o) === k.was && { asked: k.asked }), id: o.id, was: k && print(o) !== k.was ? print(o) : k?.was ?? print(o), seen: true };
    const wrong = problems(b); if (wrong.length) throw new Error(`What came from online does not fit into the file: ${wrong[0]}`); store(path, b); note();
  });
  let failed = 0;
  for (let i = 0; i < p.send.length; i += 25) {          // the sheet is written after every 25, so an interrupted run goes on where it stopped
    const some = p.send.slice(i, i + 25), r = await recap.rememberMany(some.map(({ m }) => ({ content: m.content, ...(KINDS.has(m.kind) && { kind: m.kind }), ...(m.tags?.length && { tags: m.tags.slice(0, 20) }), ...(m.date && { valid_from: m.date }) })));
    r.results.forEach((x, j) => { if (x.id) s.of[some[j].id] = { id: x.id, was: print(some[j].m) }; else failed++; }); note();
  }
  if (p.send.length) { const now = await online(recap); for (const { id } of p.send) if (now.has(s.of[id]?.id)) s.of[id].seen = true; note(); }          // what this sign-in may send but not see must not look deleted later
  for (const { id, o, m, action } of p.propose) { await recap.propose(o.id, { action, reason: "Changed in the file on your own computer", ...(action === "update" && { content: m.content }) }); s.of[id] = { ...(s.of[id] ?? { id: o.id, was: print(o) }), asked: action === "update" ? print(m) : action }; note(); }
  return { ...n, failed };
}
const PRIVATE = new Set(["confidential", "restricted"]), KINDS = new Set(["semantic", "episodic", "procedural", "preference", "goal", "project", "decision", "code"]);
