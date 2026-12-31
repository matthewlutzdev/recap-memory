import { readFileSync } from "node:fs";

/** Sorts into the same 14 topics as recapmemory.com, by the same words. engine.json comes from there, and engine-cases.json checks that both answer alike. */
const { topics, sure: SURE } = JSON.parse(readFileSync(new URL("./engine.json", import.meta.url), "utf8"));
export const LABEL = Object.fromEntries(topics.map((t) => [t.id, t.label])), IDS = topics.map((t) => t.id);
const stem = (w) => { for (const end of ["ies", "ing", "es", "s"]) if (w.endsWith(end) && w.length - end.length >= 3) return w.slice(0, -end.length) + (end === "ies" ? "y" : ""); return w; };
const OWNER = new Map(); for (const t of topics) for (const w of t.words.split(" ").filter(Boolean)) OWNER.set(stem(w), [...(OWNER.get(stem(w)) ?? []), t.id]);

/** [topic, strength]. Under SURE the words alone do not settle it. */
export function sort(text, kind) {
  if (kind === "code") return ["coding", 9];
  text = text.slice(0, 40000); const score = new Map(), seen = new Map(), fences = text.split("```").length - 1; if (fences) score.set("coding", 2 * Math.min(4, fences >> 1));
  for (const [raw] of text.toLowerCase().matchAll(/[a-z][a-z+#-]{1,30}/g)) {
    const w = stem(raw), owners = OWNER.get(w), n = (seen.get(w) ?? 0) + 1; if (!owners || n > 3) continue; seen.set(w, n);          // one repeated word cannot decide alone
    for (const t of owners) score.set(t, (score.get(t) ?? 0) + (n === 1 ? 1 : .3) / owners.length);
  }
  if (!score.size) return ["other", 0];
  const [[top, a], [, b] = ["", 0]] = [...score].sort((x, y) => y[1] - x[1]); return [top, a - b >= .5 ? a : Math.min(a, 1)];
}
/** What the user wrote, and the title, say more about the topic than the replies do. */
export function ofChat({ title = "", messages }) {
  const all = (messages ?? []).filter((m) => typeof m.text === "string"), mine = `${title}\n${all.filter((m) => m.role === "user").map((m) => m.text.slice(0, 3000)).join("\n")}`, first = sort(mine); if (first[1] >= SURE) return first;
  const again = sort(`${mine}\n${all.slice(0, 20).map((m) => m.text.slice(0, 2000)).join("\n")}`); return again[1] > first[1] ? again : first;
}
const own = (t) => IDS.includes(t) ? t : IDS.find((x) => LABEL[x].toLowerCase() === String(t).toLowerCase());
const KEPT = new WeakMap();
const known = (x, how) => { if (typeof x === "string") return sort(x)[0]; if (!KEPT.has(x)) KEPT.set(x, own(x.topic) ?? how()); return KEPT.get(x); };
/** The topic of a memory. What was chosen by hand counts more than the words. */
export const topicOf = (m) => known(m, () => sort(`${m.content} ${Array.isArray(m.tags) ? m.tags.join(" ") : ""}`, m.kind)[0]);
/** How much there is about each topic, the biggest first. */
export function topicsOf(b) {
  const n = new Map(), add = (t) => n.set(t, (n.get(t) ?? 0) + 1); b.memories.forEach((m) => add(topicOf(m))); (b.conversations ?? []).forEach((c) => add(known(c, () => ofChat(c)[0])));
  return [...n].sort((x, y) => (x[0] === "other") - (y[0] === "other") || y[1] - x[1]).map(([id, count]) => ({ id, label: LABEL[id], n: count }));
}
