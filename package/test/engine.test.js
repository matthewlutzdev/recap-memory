import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ofChat, sort, topicOf, topicsOf } from "../lib/topics.js";

const cases = JSON.parse(readFileSync(new URL("./engine-cases.json", import.meta.url))), john = JSON.parse(readFileSync(new URL("../../brain-format/examples/john-doe.brain", import.meta.url)));
test("sorts exactly like the engine of recapmemory.com", () => {
  for (const { text, topic, strength } of cases.texts) { const [t, s] = sort(text); assert.equal(t, topic, text); assert.ok(Math.abs(s - strength) < 1e-5, text); }
  for (const { id, topic } of cases.chats) assert.equal(ofChat(john.conversations.find((c) => c.id === id))[0], topic, id);
  assert.ok(cases.texts.length > 90 && cases.chats.length === 26);
});
test("what was chosen by hand counts more than the words", () => { assert.equal(topicOf({ content: "docker bug", topic: "food" }), "food"); assert.equal(topicOf({ content: "docker bug", topic: "Money" }), "money"); assert.equal(topicOf({ content: "docker bug", topic: "x" }), "coding"); assert.equal(topicsOf(john).reduce((n, t) => n + t.n, 0), 38); });
