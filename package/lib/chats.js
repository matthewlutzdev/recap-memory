import { createHash } from "node:crypto";
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { folder, writePrivately } from "./keys.js";
import { addChat, withoutSecrets } from "./brain.js";

/** Saves the chats of coding agents by program. The agent starts it after every reply and is never asked, so nothing depends on a model that remembers to do it.
    The agent writes each chat into a file of its own on this computer. Here stands how far we have read it: a save that fails is simply done again next time. */
export const AGENTS = {
  "claude-code": { label: "Claude Code", dir: () => process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"), chats: (d) => list(join(d, "projects")).flatMap((p) => list(join(d, "projects", p)).map((f) => join(d, "projects", p, f))), says: claude },
  codex: { label: "Codex", dir: () => process.env.CODEX_HOME || join(homedir(), ".codex"), chats: (d) => list(join(d, "sessions"), true).map((f) => join(d, "sessions", f)), says: codex },
};
const list = (d, recursive = false) => { try { return readdirSync(d, { recursive }); } catch { return []; } };
const hash = (t) => createHash("sha256").update(t).digest("hex").slice(0, 32), json = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };
const here = () => join(folder(), "chats"), sheet = (agent, session) => join(here(), `${hash(`${agent}\n${session}`)}.json`), put = (p, x) => { mkdirSync(here(), { recursive: true, mode: 0o700 }); writePrivately(p, JSON.stringify(x)); };

/** Where chats go and since when: { file } or the online memory of { profile }. Nothing said before `since` is saved. */
export const going = () => json(join(here(), "on.json"));
export function setGoing(on) { const at = join(here(), "on.json"); if (!on) return rmSync(at, { force: true }); put(at, on); }
/** What went wrong last, or null. */
export const problem = () => json(join(here(), "problem.json"));
export const lastSaved = () => json(join(here(), "saved.json"))?.at;

const words = (content, types) => typeof content === "string" ? content : Array.isArray(content) ? content.filter((b) => types.includes(b?.type) && typeof b.text === "string").map((b) => b.text).join("\n") : "";
// What programs write under the name of the user: reports, commands and instructions.
const MACHINE = /^\s*(?:<(?:command-|local-command|task-notification|bash-|system-reminder|environment_context|user_instructions|turn_aborted|subagent_notification|skill>|INSTRUCTIONS>)|# AGENTS\.md instructions|Caveat: The messages below|\[Request interrupted)/;
const human = (t) => { const s = t.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, "").trim(); return MACHINE.test(s) ? "" : s; };

function claude(d) {
  if (d.type === "ai-title") return { title: d.aiTitle };
  if (d.isSidechain || d.isMeta || d.isCompactSummary || d.isVisibleInTranscriptOnly || d.isApiErrorMessage) return null;
  if (d.type === "assistant") return { role: "assistant", text: words(d.message?.content, ["text"]), model: d.message?.model };
  const a = d.type === "attachment" && d.attachment?.type === "queued_command" && d.attachment.commandMode === "prompt" ? d.attachment : null;          // what you typed while it was still working
  if (a ? a.origin?.kind && a.origin.kind !== "human" : d.type !== "user" || (d.origin?.kind && d.origin.kind !== "human")) return null;
  return { role: "user", text: human(words(a ? a.prompt : d.message?.content, ["text"])) };
}
function codex(d) {
  const p = d.payload; if (d.type === "session_meta") return p?.source?.subagent ? { stop: true } : { cwd: p?.cwd }; if (d.type === "turn_context") return { model: p?.model };
  if (d.type === "event_msg") return p?.type === "user_message" ? { role: "user", text: human(String(p.message ?? "")) } : p?.type === "agent_message" ? { role: "assistant", text: String(p.message ?? "") } : null;
  return d.type === "response_item" && p?.type === "message" && ["user", "assistant"].includes(p.role) ? { role: p.role, text: p.role === "user" ? human(words(p.content, ["input_text"])) : words(p.content, ["output_text"]) } : null;
}

/** What an agent saved in this step, from its own log. So a memory can point to what was said, without asking the model for it. */
function kept(d) {
  const calls = d?.type === "assistant" && !d.isSidechain && Array.isArray(d.message?.content) ? d.message.content.filter((x) => x?.type === "tool_use").map((x) => [x.name, x.input]) : d?.type === "response_item" && d.payload?.type === "function_call" ? [[d.payload.name, d.payload.arguments]] : [];
  return calls.filter(([name]) => /(?:^|__|\.)(?:remember|replace_memory)$/.test(name)).map(([, a]) => { try { return (typeof a === "string" ? JSON.parse(a) : a)?.content; } catch { return null; } }).filter((t) => typeof t === "string");
}

/** The whole lines of a file from a place on, each with the place where it ends. A line still being written is left for next time. */
function* lines(path, from) {
  const f = openSync(path, "r"), part = Buffer.allocUnsafe(1 << 20); let parts = [], at = from, n;
  try {
    while ((n = readSync(f, part, 0, part.length, at))) {
      let begin = 0; for (let i; (i = part.subarray(0, n).indexOf(10, begin)) >= 0; begin = i + 1) { yield [Buffer.concat([...parts, part.subarray(begin, i)]).toString("utf8"), at + i + 1]; parts = []; }
      if (begin < n) parts.push(Buffer.from(part.subarray(begin, n))); at += n;
    }
  } finally { closeSync(f); }
}

/** What people and the AI said since then, word for word, without keys, tool output and <private> parts. */
export function said(agent, path, from = 0, { since = "", last = "" } = {}) {
  const out = []; let end = from, title, model, cwd, run = last ? [last] : [], who = last.split(":")[0];
  for (const [line, at] of lines(path, from)) {
    end = at; let d; try { d = JSON.parse(line); } catch { continue; } const k = kept(d); if (k.length && out.length) (out.at(-1).saved ??= []).push(...k); const m = d && typeof d === "object" && AGENTS[agent].says(d); if (!m) continue;
    if (m.stop) return { messages: [], end: statSync(path).size }; if (m.title) title = String(m.title); if (m.model) model = m.model; if (m.cwd) cwd = m.cwd; if (!m.role) continue;
    const text = withoutSecrets(m.text.replace(/<private>[\s\S]*?(?:<\/private>|$)/gi, "")).trim(); if (!text || (since && !(d.timestamp >= since))) continue;
    const key = `${m.role}:${hash(text)}`; if (m.role !== who) { run = []; who = m.role; } if (run.includes(key)) continue; run.push(key);          // Codex writes some messages twice
    out.push({ role: m.role, text: text.slice(0, 190_000), at: d.timestamp, end: at, key });
  }
  return { messages: out, end, title, model, cwd };
}

const wait = (ms) => new Promise((f) => setTimeout(f, ms));
async function only(path, fn) {          // one save at a time for each chat
  const at = `${path}.lock`; mkdirSync(here(), { recursive: true, mode: 0o700 });
  for (let n = 0; ; n++) {
    try { writeFileSync(at, String(process.pid), { flag: "wx", mode: 0o600 }); break; } catch (e) { if (!["EEXIST", "EPERM"].includes(e.code)) throw e; }
    try { if (Date.now() - statSync(at).mtimeMs > 300_000) { rmSync(at, { force: true }); continue; } } catch { continue; } if (n > 300) return; await wait(200);
  }
  try { return await fn(); } finally { rmSync(at, { force: true }); }
}

/** Brings one chat up to date. `hint` is the print of the newest reply, which the agent may still be writing into its file. */
export async function save({ agent, session, path, cwd }, { on = going(), hint, online } = {}) {
  if (!on || !AGENTS[agent] || !session) return 0; const at = sheet(agent, session);
  return await only(at, async () => {
    const to = on.file ?? `online ${on.profile}`, old = json(at) ?? {}, s = { from: 0, ...old, agent, session, path: path || old.path, cwd: cwd || old.cwd }; if (s.to !== to) { s.to = to; delete s.chat; }
    if (!s.path || !existsSync(s.path)) { if (path) put(at, s); else rmSync(at, { force: true }); return 0; }
    if (statSync(s.path).size < s.from) s.from = 0;
    const get = () => said(agent, s.path, s.from, { since: on.since, last: s.last }); let r = get();
    for (let n = 0; hint && n < 20 && !r.messages.some((m) => m.key === `assistant:${hint}`) && s.last !== `assistant:${hint}`; n++) { await wait(250); r = get(); }
    s.cwd ||= r.cwd; let n = 0; put(at, s);          // in line before it is sent, so a save that fails is found again
    while (r.messages.length) {          // in parts, each written down as soon as it is safe, so that nothing is sent twice
      let k = 0, size = 0; while (k < r.messages.length && k < 500 && (!k || size + r.messages[k].text.length < 1e6)) size += r.messages[k++].text.length;
      const part = r.messages.splice(0, k), messages = part.map(({ role, text, at }) => ({ role, text, at })), by = { name: AGENTS[agent].label };
      if (on.file) { s.chat ??= hash(`${session}\n${part[0].end}`).slice(0, 16); addChat(on.file, { id: s.chat, title: r.title, messages: messages.map((m, i) => ({ ...m, saved: part[i].saved })), model: r.model }, by); }
      else s.chat = await send(online, s.chat, messages, r.title);
      n += k; s.from = part.at(-1).end; s.last = part.at(-1).key; put(at, s);
    }
    s.from = Math.max(s.from, r.end); put(at, s); return n;
  });
}
async function send(me, id, messages, title) {
  const body = messages.map((m) => ({ role: m.role, content: m.text }));
  try { return (await me.saveConversation(body, { conversation_id: id, title: title?.slice(0, 200) })).id; }
  catch (e) { if (!id || ![400, 404].includes(e.status)) throw e; return (await me.saveConversation(body, { title: title?.slice(0, 200) })).id; }          // it was deleted, or is full: go on in a new one
}

/** One chat and, when `all`, every other one that is behind: after a crash, a stop in the middle or a day without internet. */
export async function keep(one, { hint, all = false } = {}) {
  const on = going(); if (!on) return 0; let n = 0, bad;
  const online = on.file ? null : await (async () => { const { RecapMemory } = await import("./client.js"); return new RecapMemory({ profile: on.profile }); })().catch((e) => { bad = e; }), go = async (x, h) => { for (;;) try { n += await save(x, { on, hint: h, online }) ?? 0; return; } catch (e) { if (e.status === 429 && e.retryAfter > 0 && e.retryAfter <= 60) await wait(e.retryAfter * 1000); else { bad = e; return; } } };          // many chats at once: wait for our turn
  if (!bad && one) await go(one, hint);
  if (!bad && all) for (const s of behind()) { await go({ agent: s.agent, session: s.session }); if (bad) break; }
  if (bad) put(join(here(), "problem.json"), { at: new Date().toISOString(), text: String(bad.message).slice(0, 300) }); else { rmSync(join(here(), "problem.json"), { force: true }); if (n) put(join(here(), "saved.json"), { at: new Date().toISOString() }); }
  return n;
}
const sheets = () => list(here()).filter((f) => /^[0-9a-f]{32}\.json$/.test(f)).map((f) => json(join(here(), f))).filter((s) => s?.path && AGENTS[s.agent]);
const behind = () => sheets().filter((s) => { try { return statSync(s.path).size > s.from; } catch { return true; } });

/** Puts every chat that is on this computer in line. */
export function past() {
  let n = 0; for (const [agent, a] of Object.entries(AGENTS)) for (const path of a.chats(a.dir())) { const session = /([0-9a-f]{8}-[0-9a-f-]{27})\.jsonl$/.exec(path)?.[1]; if (session && !existsSync(sheet(agent, session))) { put(sheet(agent, session), { agent, session, path: resolve(path), from: 0 }); n++; } }
  return n;
}
/** The chat a session is saved in, so that it is not shown to itself. */
export const chatOf = (agent, session) => json(sheet(agent, session))?.chat;
/** How the last chat in this folder ended. Read from the agent's own file, so it works without internet and no second copy lies around. */
export function leftOff(session, cwd, on = going()) {
  const s = sheets().filter((x) => x.cwd === cwd && x.session !== session && existsSync(x.path)).map((x) => ({ ...x, when: statSync(x.path).mtimeMs })).sort((a, b) => b.when - a.when)[0]; if (!s || !on) return "";
  const { messages } = said(s.agent, s.path, Math.max(0, statSync(s.path).size - 400_000), { since: on.since }), ask = messages.findLast((m) => m.role === "user"), end = messages.findLast((m) => m.role === "assistant"); if (!ask && !end) return "";
  const cut = (t, n) => t.length > n ? `${t.slice(0, n)} …` : t, tail = (t, n) => t.length > n ? `… ${t.slice(-n)}` : t;
  return `The last chat in this folder, with ${AGENTS[s.agent].label}, ended on ${new Date(s.when).toISOString().slice(0, 10)}.${ask ? `\nThe user's last message: ${cut(ask.text, 600)}` : ""}${end ? `\nHow the last reply ended: ${tail(end.text, 1200)}` : ""}`;
}
export const print = (text) => text ? hash(withoutSecrets(String(text).replace(/<private>[\s\S]*?(?:<\/private>|$)/gi, "")).trim()) : "";
