import { createHash } from "node:crypto";
import { isZip, unzip } from "./zip.js";

/** Turns what other programs export into a brain, on this computer: ChatGPT, Claude, the MCP memory server, Mem0 and plain lists.
    It follows the reader of the online edition (reading.py). Gives null if it is nothing of the kind. */
const text = (x) => typeof x === "string" && x.trim() !== "", obj = (x) => x && typeof x === "object" && !Array.isArray(x), list = (x) => Array.isArray(x) ? x : [];
const when = (t) => { const d = new Date(typeof t === "number" ? t * (t > 1e11 ? 1 : 1000) : text(t) ? t : NaN); return Number.isNaN(+d) ? undefined : d.toISOString(); };
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const chat = (id, title, date, source, messages, model) => messages.length ? clean({ id: text(id) ? id : createHash("sha256").update(JSON.stringify([title, messages])).digest("hex").slice(0, 16), title: String(title || messages[0].text).slice(0, 200), date: when(date) ?? messages[0].at, source, model, messages }) : null;

/** From the last message back to the first, so that abandoned edits and repeated answers are left out. */
function chatgpt(c) {
  const map = c.mapping, seen = new Set(), said = []; let at = c.current_node, model; if (!Object.hasOwn(map, at)) at = Object.keys(map).reverse().find((k) => !list(map[k]?.children).length);
  while (text(at) && Object.hasOwn(map, at) && !seen.has(at)) {
    seen.add(at); const m = map[at]?.message, role = m?.author?.role, k = m?.content;
    if (role === "user" || role === "assistant") { const t = (list(k?.parts).filter((p) => typeof p === "string").join("\n") || (typeof k?.text === "string" ? k.text : "")).trim(); if (t) said.push(clean({ role, text: t, at: when(m.create_time) })); if (role === "assistant") model ??= m.metadata?.model_slug; }
    at = map[at]?.parent;
  }
  return chat(c.conversation_id ?? c.id, c.title, c.create_time, "ChatGPT", said.reverse(), text(model) ? model : undefined);
}
const words = (m) => text(m?.text) ? m.text : text(m?.content) ? m.content : list(m?.content).filter((x) => text(x?.text) && (x.type ?? "text") === "text").map((x) => x.text).join("\n");
const plain = (items) => items.map((m) => clean({ role: ["user", "human"].includes(String(m?.role ?? m?.sender).toLowerCase()) ? "user" : "assistant", text: words(m), at: when(m?.created_at ?? m?.timestamp ?? m?.at) })).filter((m) => text(m.text));
const claude = (c) => chat(c.uuid, c.name, c.created_at, "Claude", plain(c.chat_messages));

const KEYS = ["content", "memory", "text", "fact", "note", "statement", "value"];
const note = (x) => { const said = text(x) ? x : obj(x) ? x[KEYS.find((k) => text(x[k]))] : ""; return text(said) ? clean({ content: said.trim(), date: when(x.date ?? x.created_at), tags: list(x.tags ?? x.categories).filter(text).length ? list(x.tags ?? x.categories).filter(text) : undefined, status: x.status === "outdated" ? "outdated" : undefined }) : null; };
const graph = (all) => all.flatMap((e) => text(e?.name) ? list(e.observations).filter(text).map((o) => ({ content: `${e.name}: ${o.trim()}`, tags: text(e.entityType) ? [e.entityType] : undefined })) : text(e?.from) && text(e.to) && text(e.relationType) ? [{ content: `${e.from} ${e.relationType.replaceAll("_", " ")} ${e.to}` }] : []).map(clean);

function read(name, d) {
  const out = { memories: [], conversations: [] };
  if (/(^|\/)memories\.json$/i.test(name)) {
    const kept = (Array.isArray(d) ? d : [d]).flatMap((x) => [x?.conversations_memory, ...Object.values(obj(x?.project_memories) ? x.project_memories : {})]).filter(text);
    if (kept.length) { out.memories = kept.flatMap((t) => t.split(/\n\s*\n|\n(?=\s*[-*] )/)).map((t) => t.replace(/^\s*[-*] /, "").replaceAll("**", "").trim()).filter((t) => t && !t.startsWith("#")).map((content) => ({ content: content.slice(0, 8000), tags: ["Claude memory"], status: "unverified" })); return out; }
  }
  if (obj(d) && Array.isArray(d.entities)) { out.memories = graph([...d.entities, ...list(d.relations)]); return out; }
  if (obj(d)) d = obj(d.mapping) || Array.isArray(d.chat_messages) || Array.isArray(d.messages) ? [d] : ["conversations", "memories", "items", "data", "results"].map((k) => d[k]).find((v) => Array.isArray(v) && v.length) ?? [];
  if (!Array.isArray(d)) return out;
  if (d.some((x) => x?.type === "entity" && text(x.name))) { out.memories = graph(d); return out; }
  if (d.length && d.every((m) => text(m?.role) && words(m))) { out.conversations = [chat(undefined, name.replace(/\.\w+$/, ""), undefined, undefined, plain(d))].filter(Boolean); return out; }
  for (const x of d) {
    const c = obj(x?.mapping) ? chatgpt(x) : Array.isArray(x?.chat_messages) ? claude(x) : Array.isArray(x?.messages) ? chat(x.id, x.title ?? x.name, x.date ?? x.created_at, undefined, plain(x.messages)) : null;
    if (c) out.conversations.push(c); else if (!x?.mapping && !x?.chat_messages && !x?.messages) { const m = note(x); if (m) out.memories.push(m); }
  }
  return out;
}
const json = (name, raw) => { const t = raw.toString("utf8").replace(/^\uFEFF/, ""); try { return read(name, JSON.parse(t)); } catch { /* one object on each line? */ } try { return read(name, t.split("\n").filter(text).map((l) => JSON.parse(l))); } catch { return { memories: [], conversations: [] }; } };

export function fromExport(raw, name = "", inside = false) {
  const all = { format: "recap.brain/2", memories: [], conversations: [] }, take = (x) => { for (const k of ["memories", "conversations"]) for (const y of x?.[k] ?? []) all[k].push(y); };
  if (isZip(raw)) {
    const z = unzip(raw), names = [...z.keys()].filter((n) => !/(^|\/)(\.|__MACOSX)/.test(n)).sort(), chats = names.filter((n) => /(^|\/)conversations([-_]\d+)?\.json$/i.test(n));
    if (chats.length) for (const n of [...chats, ...names.filter((n) => /(^|\/)memories\.json$/i.test(n))]) take(json(n, z.get(n)()));
    else if (!inside) for (const n of names.filter((n) => /\.zip$/i.test(n) && /conversation|chat/i.test(n)).slice(0, 50)) take(fromExport(z.get(n)(), n, true));          // OpenAI's privacy portal puts ZIPs into a ZIP
  } else take(json(name, raw));
  if (!all.memories.length && !all.conversations.length) return null;
  all.conversations.sort((a, b) => (a.date ?? "") < (b.date ?? "") ? -1 : 1); return all;
}
