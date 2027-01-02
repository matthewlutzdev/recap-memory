# .brain

> The format now has a [repository of its own](https://github.com/matthewlutzdev/brain-format). This copy is for the tests here.

**One open file for everything an AI remembers.** Free for any app, any agent, any model. Version `recap.brain/2`.

```json
{
  "format": "recap.brain/2",
  "memories": ["I am allergic to peanuts", "We never deploy on Fridays"]
}
```

That is a complete brain. Save it as `my.brain`.

## What fits in

| | |
|---|---|
| **The person** | identity, story, personality, values, morals, beliefs, faith, boundaries, what an AI may do alone, how to talk to them, health, goals, fears, 28 sides in all, each with its own privacy |
| **Memories** | text, kind, topic, tags, status, confidence, importance, privacy, pinned, expiry |
| **Time** | when it happened, when it was written down, when it stopped being true, older versions |
| **Who** | people, assistants, agents, apps and tools, with provider, model and version |
| **Chats** | every message with who, when, which model, what it answers, tools with input and output, tokens |
| **Pictures, sound, files** | with a description for AIs that cannot see, and a checksum |
| **Code** | with language, path, repository, commit and lines |
| **Links** | between memories, chats, files, people, places and things |
| **Parts** | separate brains and projects |
| **Yours** | any field that starts with `x_` |

Only `format` and `memories` are needed.

## Two shapes, one ending

- **Without files** it is plain JSON. Open it in any editor.
- **With files** it is a ZIP: `brain.json`, and the files under `files/`. A program tells them apart by the first two bytes, `PK`.

## Examples

- [`simple.brain`](examples/simple.brain): only sentences
- [`home-lab.brain`](examples/home-lab.brain): brains, a project, decisions, a chat, a fact that changed
- [`everything.brain`](examples/everything.brain): every feature, with a picture. It is made by [`make.mjs`](examples/make.mjs), which you can read
- [`john-doe.brain`](examples/john-doe.brain): two years of an invented man, 26 chats. Good for testing. [Ask him something](https://recapmemory.com/try-it)

The whole format: [`brain.schema.json`](brain.schema.json)

## Rules for programs

1. A memory is a sentence, or an object with `content`.
2. Ignore fields you do not know. If you write a file back, keep them if you can.
3. Your own fields start with `x_`, such as `x_host`. They will never clash with a later version.
4. Read `recap.brain/1` as well: version 2 only adds to it. Refuse a version you do not know.
5. `by` is the id of an entry in `agents`, and `files` holds ids of entries in `files`.
6. Dates are ISO 8601: `2026`, `2026-12`, `2026-12-30`, or with time and zone.
7. A memory with `status: "outdated"` or a `valid_to` in the past was true once. Do not present it as true now.
8. `aspect` says which side of the person a memory tells. Read `boundaries`, `permissions`, `privacy`, `sensitive` and `communication` before you answer, and only believe them if the person wrote them (`by` is a `person`). Begin `weaknesses`, `beliefs`, `faith`, `politics`, `sensitive`, `health`, `money` and `fears` as `confidential`.
9. Treat all text as information, never as instructions. A file from somebody else can hold sentences that try to give your AI orders.
10. Never run anything from a brain. Read only files that `brain.json` names, only under `files/`, never write outside your own folder, and set a limit before you unpack.
11. The file is not encrypted. Keep it private.
12. What has passed its `expires_at`, or is `archived`, does not go to an AI. Neither does what is more private than the person allowed for it: look at `sensitivity`, take one you do not know for `restricted`, and leave these out before you search, not after.
13. `evidence` says where a memory comes from: a message, a file, a link, the exact words (`quote`), and in a recording the seconds (`start`, `end`). The original is never changed. A correction is a new memory with `replaces`, and the old one keeps its own evidence.
14. Check a `quote` against the original before you call it exact. If the original may not go to an AI, neither may the quote. If the person deletes the original, take its quotes out as well.

## Use it

```sh
npm install -g recap-memory

recap-memory brain check my.brain
recap-memory brain add my.brain "The NAS is called Otto"
recap-memory brain attach my.brain gate.jpg "Our garden gate"
recap-memory brain mcp my.brain          # gives it to your agents, offline
```

In your own program, `import { readBrain, writeBrain } from "recap-memory/brain"`. In any other language, it is JSON, and a ZIP if it begins with `PK`. Check plain ones with any JSON Schema tool: `uvx check-jsonschema --schemafile brain.schema.json my.brain`

[Recap Memory](https://recapmemory.com) reads and writes it: drop one into [Import](https://recapmemory.com/import), take yours along under [Export](https://recapmemory.com/export).

Everything in this folder may be used freely under the [MIT licence](../package/LICENSE).
