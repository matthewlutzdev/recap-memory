// Does the search notice that nothing fits? Each question is asked three times: with its answer in the chats,
// after only the answer was taken out (the same talk about the same thing stays), and in the chats of somebody else.
//   curl -LO https://huggingface.co/datasets/xiaowu0162/longmemeval-cleaned/resolve/main/longmemeval_s_cleaned.json
//   node run.mjs longmemeval_s_cleaned.json [OTHER_BRAIN_JS]        the second one: compare the order of the results with another version
import { readFileSync } from "node:fs";
import { searchBrain } from "../../package/lib/brain.js";

const all = JSON.parse(readFileSync(process.argv[2])), other = process.argv[3] && (await import(process.argv[3])).searchBrain, LIMITS = [.3, .4, .5, .6, .7];
const n = { questions: 0, "right message first": 0, "right message in the first five": 0 }, good = [], gone = [], strange = []; let same = 0, asked = 0;
for (const [k, q] of all.entries()) {
  if (q.question_id.endsWith("_abs")) continue;
  const chats = (without, q1 = q) => ({ format: "recap.brain/2", memories: [], conversations: q1.haystack_sessions.map((s, i) => ({ title: "", date: q1.haystack_dates[i], messages: s.filter((m) => !without || !m.has_answer).map((m) => ({ role: m.role, text: m.content })) })) });
  const proof = new Set(q.haystack_sessions.flat().filter((m) => m.has_answer).map((m) => m.content)); if (!proof.size) continue;
  const b = chats(), hits = searchBrain(b, q.question, { limit: 5, chats: "only" }), left = searchBrain(chats(true), q.question, { limit: 5, chats: "only" }); n.questions++;
  if (proof.has(hits[0]?.text)) n["right message first"]++; const five = hits.some((h) => proof.has(h.text)); if (five) { n["right message in the first five"]++; good.push(Math.max(...hits.filter((h) => proof.has(h.text)).map((h) => h.match))); } gone.push(Math.max(0, ...left.map((h) => h.match)));
  strange.push(Math.max(0, ...searchBrain(chats(false, all[(k + all.length / 2 | 0) % all.length]), q.question, { limit: 5, chats: "only" }).map((h) => h.match)));
  if (other) { asked++; const was = other(b, q.question, { limit: 50, chats: "only" }).map((h) => h.text), is = searchBrain(b, q.question, { limit: 50, chats: "only" }).map((h) => h.text); same += JSON.stringify(was) === JSON.stringify(is); }
}
const part = (l, f) => `${Math.round(100 * l.filter(f).length / l.length)} %`;
console.log(JSON.stringify({ ...n, ...(other && { "same order as the other version": `${same} of ${asked}` }), limits: Object.fromEntries(LIMITS.map((x) => [x, { "right message, called weak by mistake": part(good, (m) => m < x), "chats of somebody else, rightly called weak": part(strange, (m) => m < x), "only the answer taken out, rightly called weak": part(gone, (m) => m < x) }])) }, null, 1));
