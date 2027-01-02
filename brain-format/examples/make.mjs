// Writes everything.brain: every feature of the format in one small, invented brain. Run it with: node make.mjs
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { zip } from "../../package/lib/zip.js";

const here = (n) => new URL(n, import.meta.url), picture = readFileSync(here("network.png"));
const brain = {
  $schema: "https://recapmemory.com/brain.schema.json", format: "recap.brain/2", id: "sam-lab", name: "Sam's lab", description: "An invented home lab that uses every feature of the format", language: "en", timezone: "America/Chicago",
  made_by: { name: "make.mjs", version: "1", url: "https://github.com/matthewlutzdev/recap-memory" }, created_at: "2026-11-02T19:00:00-06:00", exported_at: "2026-12-30T12:00:00Z",
  agents: [
    { id: "sam", type: "person", name: "Sam" },
    { id: "coder", type: "agent", name: "Lab Agent", provider: "Ollama", model: "example-model-8b", version: "1.4" },
    { id: "checker", type: "agent", name: "Backup checker", parent: "coder" },
    { id: "restic", type: "tool", name: "restic" },
  ],
  brains: [{ id: "lab", name: "Lab", description: "Servers and what runs on them" }, { id: "home", name: "Home" }],
  projects: [{ id: "backups", name: "Backups", brain: "Lab", status: "active", created_at: "2026-11-20" }],
  things: [{ id: "heron", name: "heron", type: "computer", also: ["the media server"] }, { id: "otto", name: "Otto", type: "computer", also: ["the NAS"], description: "Four disks, in the cellar" }],
  memories: [
    "The router is in the hall cupboard",
    { id: "v1", content: "Honesty before kindness", aspect: "values", by: "sam" },
    { id: "v2", content: "I never read other people's mail, even when I could", aspect: "morals", by: "sam" },
    { id: "v3", content: "I believe that most people mean well", aspect: "beliefs", sensitivity: "confidential", by: "sam" },
    { id: "v4", content: "Never bring up my brother", aspect: "boundaries", pinned: true, by: "sam" },
    { id: "v5", content: "An AI may look at the servers alone. It asks before it changes anything", aspect: "permissions", pinned: true, by: "sam" },
    { id: "v6", content: "Short answers, and tell me when I am wrong", aspect: "communication", by: "sam" },
    { id: "m1", content: "The NAS is called Otto and stands in the cellar", kind: "semantic", topic: "tech", tags: ["network"], brain: "Lab", status: "confirmed", confidence: 1, importance: 0.8, sensitivity: "personal", pinned: true, date: "2026-11-02", created_at: "2026-11-02T19:12:00-06:00", by: "sam", things: ["otto"], files: ["map"], place: { name: "Cellar" }, source: { type: "manual" } },
    { id: "m2", content: "Backups run every night at 03:00", kind: "procedural", brain: "Lab", project: "Backups", date: "2026-12-01", updated_at: "2026-12-01T09:30:00-06:00", by: "coder", model: "example-model-8b", replaces: "m0", links: ["m1", "m3"], evidence: [{ conversation: "c1", message: "c1-2", quote: "Every night at 03:00 would be safer" }, { conversation: "c1", message: "c1-3", quote: "Yes, please." }, { url: "https://example.com/talk.mp3", start: 754, end: 761.5, quote: "nightly, at three" }], history: [{ content: "Backups run every Sunday", at: "2026-11-20", by: "sam" }] },
    { id: "m0", content: "Backups run every Sunday", brain: "Lab", project: "Backups", status: "outdated", date: "2026-11-20", valid_to: "2026-12-01" },
    { id: "m3", content: "restic -r /mnt/otto backup /srv --tag nightly", kind: "code", brain: "Lab", project: "Backups", tags: ["backup"], date: "2026-12-01", by: "coder", model: "example-model-8b", code: { language: "shell", path: "scripts/backup.sh", repository: "https://example.com/sam/lab", commit: "3f2a9c1", lines: "4" }, x_host: "heron" },
    { id: "m4", content: "Sam borrowed the label printer until Friday", kind: "episodic", brain: "Home", keep: "short", date: "2026-12-29", expires_at: "2027-01-02" },
  ],
  conversations: [{
    id: "c1", title: "How often should backups run?", date: "2026-12-01T09:20:00-06:00", ended_at: "2026-12-01T09:31:00-06:00", brain: "Lab", project: "Backups", topic: "tech", tags: ["backup"], summary: "Backups moved from every Sunday to every night.", source: "Lab Agent", model: "example-model-8b", language: "en",
    messages: [
      { id: "c1-1", role: "user", by: "sam", at: "2026-12-01T09:20:00-06:00", text: "Is once a week enough for the backups?", files: ["map"] },
      { id: "c1-2", role: "assistant", by: "coder", model: "example-model-8b", at: "2026-12-01T09:20:06-06:00", reply_to: "c1-1", text: "The last one changed 4 GB in a week. Every night at 03:00 would be safer. Shall I set it?", tool_calls: [{ id: "t1", name: "restic", input: { command: "stats" }, output: "4.1 GiB added since last Sunday" }], tokens: { input: 812, output: 41 } },
      { id: "c1-3", role: "user", by: "sam", at: "2026-12-01T09:30:00-06:00", reply_to: "c1-2", text: "Yes, please." },
    ],
  }],
  files: [
    { id: "map", name: "network.png", type: "image/png", path: "files/network.png", size: picture.length, sha256: createHash("sha256").update(picture).digest("hex"), width: 640, height: 360, alt: "A map of the network: the internet, the router, and behind it heron, Otto and the printer", text: "Internet, Router, heron, otto (NAS), Printer", date: "2026-11-02", by: "sam" },
    { id: "manual", name: "Router manual", type: "application/pdf", url: "https://example.com/router.pdf", alt: "The manual of the router" },
  ],
  relations: [{ subject: "heron", predicate: "backs_up_to", object: "Otto", memory: "m2", since: "2026-12-01" }],
  x_rack: { shelf: 2 },
};
writeFileSync(here("everything.brain"), zip([["brain.json", Buffer.from(JSON.stringify(brain, null, 2) + "\n")], ["files/network.png", picture]]));
