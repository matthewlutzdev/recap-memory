import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import { addTo, idOf, lockFile, readBrain, replaceMemory, store } from "../lib/brain.js";
import { sync } from "../lib/sync.js";
import { isLocked } from "../lib/vault.js";

/** A pretend online account with the same answers as the real one. */
let file, far, sent, fail; const text = (m) => typeof m === "string" ? m : m.content, home = (all) => readBrain(file).memories.filter((m) => all || m.status !== "outdated").map(text).sort(), up = () => far.memories.filter((m) => m.status !== "outdated").map((m) => m.content).sort();
beforeEach(() => {
  file = join(mkdtempSync(join(tmpdir(), "recap-sync-")), "b.brain"); writeFileSync(file, JSON.stringify({ format: "recap.brain/2", memories: ["Tea at five", { id: "h2", content: "Otto runs Debian" }, { id: "h3", content: "Bipolar since 2011", sensitivity: "confidential" }] })); sent = []; fail = 0;
  far = { site: "https://x.example", memories: [], proposals: [], add(content, more) { const m = { id: `o${this.memories.length + 1}`, content, status: "unverified", source_label: "You", kind: "semantic", topic: "other", tags: [], date: "2026-01-01T00:00:00Z", ...more }; this.memories.push(m); return m; },
    async list({ limit, offset, topic }) { const all = this.memories.filter((m) => !topic || m.topic === topic), end = offset + Math.min(limit, 2); return { memories: all.slice(offset, end), next_offset: end < all.length ? end : null }; },
    async rememberMany(ms) { if (fail && sent.length >= fail) throw new Error("The internet is gone"); sent.push(...ms); return { results: ms.map((m) => { const twin = this.memories.find((x) => x.content === m.content); return { id: (twin ?? this.add(m.content)).id, duplicate: !!twin }; }) }; },
    async propose(id, change) { this.proposals.push({ id, ...change }); } };
});
const go = (o) => sync(file, far, o), still = async () => { const n = await go({ agree: () => assert.fail("nothing should be left to do") }); assert.equal(n.bring + n.send + n.propose + n.retire, 0); };

test("both sides get what they miss, private things stay, and the second time nothing happens", async () => {
  far.add("Dana signs offers"); far.add("Tea at five"); far.add("Old fact", { status: "outdated" }); const n = await go(); assert.deepEqual([n.bring, n.send, n.kept], [1, 1, 1]);
  assert.deepEqual(home(), ["Bipolar since 2011", "Dana signs offers", "Otto runs Debian", "Tea at five"]); assert.deepEqual(up(), ["Dana signs offers", "Otto runs Debian", "Tea at five"]); assert.ok(!JSON.stringify(sent).includes("Bipolar")); await still(); await still();
});
test("nothing leaves and nothing changes until you agree", async () => { far.add("New"); const was = readFileSync(file, "utf8"); assert.equal(await go({ agree: async (n) => { assert.deepEqual([n.send, n.bring], [2, 1]); return false; } }), null); assert.equal(sent.length, 0); assert.equal(readFileSync(file, "utf8"), was); assert.ok(!existsSync(`${file}.sync`)); });
test("a change online comes home, and the old text stays as history", async () => {
  await go(); far.memories.find((m) => m.content === "Otto runs Debian").content = "Otto runs NixOS"; await go(); assert.ok(home().includes("Otto runs NixOS") && !home().includes("Otto runs Debian")); assert.ok(home(true).includes("Otto runs Debian")); await still();
});
test("a change at home is proposed online, once, and never forced", async () => {
  await go(); const id = readBrain(file).memories.find((m) => text(m) === "Otto runs Debian").id, o = far.memories.find((m) => m.content === "Otto runs Debian"); store(file, { ...readBrain(file), memories: readBrain(file).memories.map((m) => m.id === id ? { ...m, content: "Otto runs Arch" } : m) });
  await go(); assert.deepEqual(far.proposals.map((p) => [p.id, p.action, p.content]), [[o.id, "update", "Otto runs Arch"]]); assert.equal(o.content, "Otto runs Debian"); await still(); o.content = "Otto runs Arch"; await still(); o.content = "Otto runs Void"; await go(); assert.ok(home().includes("Otto runs Void")); await still();
});
test("what an agent replaced at home goes up as new, with the old one proposed as outdated", async () => { await go(); replaceMemory(file, "h2", "Otto runs Alpine"); await go(); assert.ok(up().includes("Otto runs Alpine")); assert.equal(far.proposals[0].action, "outdated"); far.memories.find((m) => m.content === "Otto runs Debian").status = "outdated"; await still(); });
test("changed on both sides: both stay on both sides", async () => {
  await go(); store(file, { ...readBrain(file), memories: readBrain(file).memories.map((m) => m.id === "h2" ? { ...m, content: "Otto runs Arch" } : m) }); far.memories.find((m) => m.content === "Otto runs Debian").content = "Otto runs Void"; await go(); await go();
  for (const side of [home(), up()]) assert.ok(side.includes("Otto runs Arch") && side.includes("Otto runs Void"), side); assert.equal(far.proposals.length, 0); await still();
});
test("deleted online is marked as outdated here, deleted here is proposed there", async () => {
  await go(); far.memories = far.memories.filter((m) => m.content !== "Tea at five"); await go(); assert.ok(!home().includes("Tea at five") && home(true).includes("Tea at five")); store(file, { ...readBrain(file), memories: readBrain(file).memories.filter((m) => idOf(m) !== "h2") }); await go(); assert.equal(far.proposals[0].action, "forget"); assert.ok(!home().includes("Otto runs Debian")); await still();
});
test("a sign-in that sees less does not look like a great deletion, and what it never saw is left alone", async () => {
  for (let i = 0; i < 30; i++) addTo(file, `Fact number ${i}`); await go(); await go(); const all = far.memories; far.memories = all.slice(0, 5); await assert.rejects(go(), /not visible online/); far.memories = all; await still();
  addTo(file, "Seen by nobody"); const add = far.rememberMany; far.rememberMany = async () => ({ results: [{ id: "hidden" }] }); await go(); far.rememberMany = add; await still(); await still(); assert.ok(home().includes("Seen by nobody"));
});
test("an interrupted run goes on where it stopped, and without the sheet equal texts find each other", async () => {
  for (let i = 0; i < 60; i++) addTo(file, `Fact number ${i}`); fail = 25; await assert.rejects(go(), /internet/); assert.equal(sent.length, 25); fail = 0; await go(); assert.equal(sent.length, 62); assert.equal(new Set(sent.map((m) => m.content)).size, 62); await still(); rmSync(`${file}.sync`); await still(); assert.equal(up().length, 62);
});
test("one way only, one topic only, and the sheet is locked with the file", async () => {
  far.add("Leo is allergic to nuts", { topic: "health" }); far.add("Rent is 900", { topic: "money" }); await go({ way: "pull", topic: "health" }); assert.equal(sent.length, 0); assert.ok(home().includes("Leo is allergic to nuts") && !home().includes("Rent is 900"));
  lockFile(file, "correct horse battery"); await go({ way: "push" }); assert.ok(!home().includes("Rent is 900")); assert.ok(isLocked(readFileSync(`${file}.sync`)));
});
test("how private it is and until when it may stay comes along, and only ever gets stricter", async () => {
  const of = (c) => readBrain(file).memories.find((m) => text(m) === c && m.status !== "outdated"), soon = "2999-01-01T00:00:00Z";
  far.add("Salary is 5000", { sensitivity: "restricted", expires_at: soon }); const tea = far.add("Tea at five", { sensitivity: "personal" }); addTo(file, "Only until Friday"); store(file, { ...readBrain(file), memories: readBrain(file).memories.map((m) => text(m) === "Only until Friday" ? { ...m, expires_at: soon } : m) });
  await go(); assert.equal(of("Salary is 5000").sensitivity, "restricted"); assert.equal(of("Salary is 5000").expires_at, soon); assert.ok(!JSON.stringify(sent).includes("Friday")); assert.equal(of("Tea at five").sensitivity, undefined); await still();
  tea.sensitivity = "confidential"; await go(); assert.equal(of("Tea at five").sensitivity, "confidential"); tea.sensitivity = "public"; await go(); assert.equal(of("Tea at five").sensitivity, "confidential");          // files from before 0.11 heal this way
  tea.content = "Tea at six"; await go(); assert.equal(of("Tea at six").sensitivity, "confidential"); await still();
});
