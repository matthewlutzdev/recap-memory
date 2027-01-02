# recap-memory

**A memory for your AI. Offline in one file, or online for every app you use.**

| | Offline | Online |
|---|---|---|
| **Good for** | Home labs, local models, private machines | The same memory in Claude, ChatGPT, your phone and your computer |
| **Where it lives** | One `.brain` file on your disk, with a password if you like | Encrypted at [recapmemory.com](https://recapmemory.com). We hold the key |
| **Internet** | Only to install it | Yes |
| **Account** | None | Free for 1 GB, no card |
| **Dashboard** | `recap-memory home`, on your own computer | recapmemory.com |
| **Search** | Matches words | Matches words and meaning |
| **Start** | `npx recap-memory brain add my.brain "..."` | `npx recap-memory connect` |

You can move between the two at any time, in both directions.

## The numbers

| | |
|---|---|
| Size of the download | about 80 kB |
| Other packages it installs | 0 |
| Accounts, keys or models needed offline | 0 |
| Agents it connects with one command | 8 |

How long the offline search takes:

| Memories in the file | First search | Every next one |
|--:|--:|--:|
| 1,000 | 8 ms | 0.5 ms |
| 10,000 | 59 ms | 2.4 ms |
| 100,000 | 399 ms | 30 ms |

Measured on a cloud server (Intel Xeon, 2.60 GHz, Node 22) with made-up memories of about 15 words. The middle one of three runs. This is the search alone, inside a running MCP server: reading a large file the first time, and starting Node for a single command, come on top. Do not believe us, measure yours:

```sh
npx recap-memory brain speed
```

## Offline, for home labs

Needs Node 20 or later.

```sh
npm install -g recap-memory

recap-memory brain add my.brain "The NAS is called Otto"
recap-memory brain ask my.brain "what is the NAS called"
```

**Tell it who you are:** values, morals, beliefs, boundaries, what an AI may do alone, 28 sides in all.

```sh
recap-memory brain add my.brain "Honesty before kindness" --aspect values
recap-memory brain add my.brain "Never bring up my brother" --aspect boundaries
```

**Pictures, documents and code fit in too** (from version 0.4):

```sh
recap-memory brain attach my.brain gate.jpg "Our garden gate"
recap-memory brain attach my.brain backup.sh "Backs up the server"
recap-memory brain unpack my.brain pictures/     # and out again
recap-memory brain convert old.json new.brain    # from the older format
```

Each memory keeps its time, and which agent and model wrote it. Say "save this chat", and your agent keeps the whole chat with `save_chat`.

**Give it to your AI.** `brain mcp` is a local MCP server for LM Studio, Claude Code, Cursor and any other agent that can start a program:

```json
{ "mcpServers": { "brain": { "command": "recap-memory", "args": ["brain", "mcp", "/home/me/my.brain"] } } }
```

With a local model, nothing leaves your house. If the agent uses a model online, what it looks up goes to that company.

It has six tools:

| Tool | What it does |
|---|---|
| `search_memory` | Finds memories, and old chats apart from them. Each memory has its id, its date, who saved it, where it comes from, and how well it fits |
| `show_source` | The originals behind one memory, word for word, and what it said before (from version 0.12) |
| `list_recent` | The newest memories and chats, without a search word. For the start of a session |
| `remember` | Saves one fact, preference or decision |
| `replace_memory` | Something changed: saves what is true now, and keeps the old one marked as outdated |
| `save_chat` | Keeps a whole chat, when you ask for it |

No agent can delete. That is yours alone, in the dashboard.

**Bring what you have.** A GitHub project or a web page (`recap-memory brain fetch my.brain github.com/you/app`), Word, PowerPoint, code and photos as ZIP. Exports of ChatGPT and Claude, the memory file of the MCP memory server, and lists from Mem0 are read on your own computer:

```sh
recap-memory brain import my.brain chatgpt-export.zip
```

Import a newer export later, and only what is new comes in.

**Make it yours.** The file is an [open format](https://recapmemory.com/brain-format), and a list of sentences is enough. Fields of your own, such as `x_host`, are kept. Change it by hand while the server runs, and the next search sees it. `brain check my.brain` says in plain words what is wrong with it.

**Look, but do not write.** Add `--read-only` after the file.

**What an agent may see** (from version 0.11). These never reach an agent, whichever tool it uses:

- what has passed its `expires_at`, or is `archived`
- what is more private than allowed. `sensitivity` can be `public`, `personal`, `confidential` or `restricted`. An agent sees up to `confidential`, unless you say otherwise: `brain mcp my.brain --up-to personal`, or for each key in the dashboard

They stay in the file, and you still see them in the dashboard, where you can also set both. An agent is not told that something was held back: with that it could guess.

**Where it comes from, word for word** (from version 0.12). A memory can point to several places: a message in a chat, a file, a link, the exact words, and the seconds in a recording.

```json
{ "content": "Backups run every night at three",
  "evidence": [
    { "conversation": "c1", "message": "c1-3", "quote": "Every night at three, please." },
    { "file": "talk", "start": 754, "end": 761.5, "quote": "nightly, at three" }
  ] }
```

- Search only says how many sources there are. `show_source` brings the originals when it matters, so they do not fill up the context.
- It compares the quoted words with the original and says `exact: false` if they are not there. It cannot check a link or the sound of a recording, only a text that is in the file.
- With `auto on`, the program sets the link itself when Claude Code or Codex saves something. Nobody has to ask the AI for it.
- The original stays as it is. A correction is a new memory with its own sources, and the old one keeps its own.
- In the dashboard, press **Source** at a memory.

**When something new contradicts something old.** An agent that saves a memory is shown up to three older ones that share at least half of its words, and is asked whether they are still true. It decides: the program does not understand the meaning. What already contradicts itself in your file is not searched for.

**Does it fit, and where is it from?** (from version 0.11). Every result has a `match` from 0 to 1: how much of the question is in it, where rare words count more. Below 0.4 it is marked `weak`. `found` says `strong`, `weak` or `nothing` for the whole answer, and `min_match` leaves out what is below your own limit. `weak` is a hint and not a judge: [we measured how often it is right](https://github.com/matthewlutzdev/recap-memory/tree/main/benchmarks/no-match). `source`, `from`, `confidence` and `status` come along as they stand in your file, so an agent can name the page it read.

**Try it with a whole life.** [John Doe](https://recapmemory.com/downloads/john-doe.brain) is made up, with 26 chats and 12 memories:

```sh
recap-memory brain ask john-doe.brain "What is Leo allergic to?"
```

**Its limits.** It matches words, so "car" does not find "Volvo", unless you turn on [search by meaning](#search-by-meaning-if-you-want-it). Without a password the file is not encrypted, and only your user can open it. Several agents can use one file at once: they take turns saving, so nothing is lost. If you change the file by hand at the very same moment, whoever saves last wins.

## Your own dashboard at home

From version 0.5. One command, and nothing else to install:

```sh
recap-memory home my.brain
```

![The dashboard with a made-up person: a brain of particles, the number of memories, chats and files, and the newest memories](https://raw.githubusercontent.com/matthewlutzdev/recap-memory/main/pictures/home-lab.webp)

You choose what is on it. Add or remove a part at any time, and nothing is deleted:

| Part | What it does |
|---|---|
| **Home** | Your memory as a brain. It starts as one dot and grows with what you add. Every colour is a topic |
| **New memory** | Write, say it, drop files, or paste a link to a GitHub project or a web page (from version 0.8) |
| **Import** | Drop any file on the page: a brain, a ChatGPT or Claude export, pictures, PDF, Word, PowerPoint, code, or a ZIP of a project or of photos |
| **Memory** | Add, search, change, mark as outdated, delete and undo. Find duplicates, and see everything by month (from version 0.7) |
| **Chats** | Read and search the chats your agents saved |
| **Vault** | Pictures, documents and code, up to 25 MB each |
| **Encryption** | A password for the whole file, and locking by itself |
| **MCP server** | A key for each agent. Look only, or look and add. Take one away without touching the others |
| **Local docs** | The handbook, and your own documents, without internet |
| **Backups** | A copy before the first change of a day. Put one back, bring a brain in, save it |

It listens to your own computer only, needs a sign-in, and goes out to the internet only when you paste a link. The handbook inside shows how to run it as a service, behind your own HTTPS address, and with Docker.

### A folder that remembers, and a NAS

From version 0.8. Point it at a folder, and whatever lands there is remembered: notes, scans, photos, code. Your files are only read, never changed.

```sh
recap-memory home my.brain --watch ~/inbox     # into your own file, at home
RECAP_KEY=... recap-memory send ~/inbox        # into your online memory instead
RECAP_KEY=... recap-memory backup ~/copies     # your online memories as a file, every night
```

For Synology, QNAP, Unraid and TrueNAS there are [setup files](https://github.com/matthewlutzdev/recap-memory/tree/main/examples/nas) and [steps, click by click](https://recapmemory.com/guides/ai-memory-on-a-nas). They have not been tried on a real NAS yet. If you do, [tell us how it went](https://github.com/matthewlutzdev/recap-memory/issues).

**What is read:** the text of Word, PowerPoint and web pages, code without its libraries and passwords, and from a Google Photos export the day, the people and the description. Pictures and PDF files are kept, but this version does not look inside them.

### Search by meaning, if you want it

The search looks for words. With [Ollama](https://ollama.com) on your computer it also finds what you mean, in many languages: "car" finds the Volvo, and "Wie heißt meine Frau?" finds "Sam's wife is called Mia".

```sh
ollama pull embeddinggemma
```

Then turn it on under **Your site**. The right memory was among the first three, out of 52 memories:

| Questions | Words only | With `embeddinggemma` | With `nomic-embed-text` |
|---|--:|--:|--:|
| With the same words | 10 of 10 | 10 of 10 | 10 of 10 |
| With other words | 1 of 20 | 18 of 20 | 19 of 20 |
| In 15 other languages | 1 of 15 | 14 of 15 | 5 of 15 |

A small test of our own. [Run it yourself](https://github.com/matthewlutzdev/recap-memory/tree/main/benchmarks/home-search). One search took about 35 ms on 4 processor cores without a graphics card, almost all of it the model.

It only accepts an address in your own network, so no memory goes to the internet. It works for the dashboard and for agents that use its MCP server, not for `brain mcp`. What it computes lies beside your file in `my.brain.meaning`, with the same password, and can be deleted at any time.

### The same memories online, only if you want it

```sh
recap-memory brain sync my.brain
```

It says what would go where, and asks before anything leaves your computer. `--pull` or `--push` goes one way only, `--topic work` takes one topic only.

- Memories marked as private stay at home.
- Nothing is deleted. What is gone online is marked as outdated in your file. What you changed at home is proposed online, and you decide there.
- If a memory changed on both sides, you keep both versions.
- If the internet stops halfway, run it again. It goes on where it stopped.

You need a free account and `recap-memory login`. Chats, pictures and files are not part of it. Move those with Import and Export. Online, your memories are encrypted too, but we hold the key.

### Encryption, and its limits

```sh
recap-memory brain lock my.brain      # and unlock
```

The whole file is encrypted with AES-256-GCM, with a key that scrypt makes from your password. Both come with Node.

- **It helps** if somebody gets the disk, the computer or a copy of the file.
- **It does not help** against programs that run as you while the file is open, or against a weak password.
- **If you forget the password, the memory is gone.** Nobody can open it, and we cannot either.
- Copies from before the password stay readable until you delete them. The dashboard offers to. Traces of them can stay on the disk, so encrypt the disk as well.
- With `--host` you can open the dashboard to your network. That connection is not encrypted. Put HTTPS in front of it, or use an SSH tunnel.

## Online, for every app

On the public test LongMemEval-S, the online memory led to 98.2% right answers. Supermemory is listed with 97%, Mem0 with 94.8% and Zep with 90.2%, each with an answering model of its own. [All 18 scores, limits and raw data](https://github.com/matthewlutzdev/recap-memory/tree/main/benchmarks). The offline version was not part of this test.

```sh
npx recap-memory connect
```

It finds Claude Code, Codex, Cursor, VS Code, Gemini CLI, OpenCode, Windsurf and LM Studio on your computer, opens your browser once to sign in, and connects them. Tell one something, and the others know it too.

**From offline to online:** drop your file into [Import](https://recapmemory.com/import). **And back:** `npx recap-memory brain save my.brain`.

## Agents that work on the same project

```sh
cd my-project
npx recap-memory init
```

This adds a short note to `AGENTS.md`, and to `CLAUDE.md` if you have one: look into the shared memory before a task, and write down decisions, fixes and what is next. So one agent can go on where another stopped.

### Every chat is saved by itself

Normally an AI decides itself when to save something or look it up, and sometimes it does not. From version 0.10 that no longer depends on it. Claude Code and Codex run Recap Memory themselves:

```sh
npx recap-memory auto on my.brain     # into your file, without internet
npx recap-memory auto on              # into your online memory
npx recap-memory auto on --past       # the chats already on this computer too
npx recap-memory auto                 # is it on, and when was the last save
npx recap-memory auto off
```

| When | What happens |
|---|---|
| A chat begins | The AI reads how the last chat in this folder ended |
| You ask something | The AI gets what fits from your memory |
| It has answered | The chat is saved word for word, in the background |
| The save failed, or you stopped in the middle | It is caught up when the next chat begins, and you are told |

- Saved: what you wrote and what the AI answered, also what you typed while it was still working.
- Left out: the output of tools, known kinds of keys and passwords, and everything between `<private>` and `</private>`.
- Without `--past`, nothing from before you turned it on is saved.
- Codex asks you once to trust it: type `/hooks` and allow the four entries of recap-memory.
- For one session without it, start the agent with `RECAP_AUTO=off`.
- With the online memory, the first 500 letters of each question go to recapmemory.com to look up what fits. Pasted text and code blocks are left out there. It asks you before it switches on.
- Other agents, and ChatGPT or Claude in the browser, cannot do this yet. There, the AI saves when you ask, or you import an export.

## From the terminal

```sh
npx recap-memory remember "We never deploy on Fridays"
npx recap-memory ask "when can I deploy?"
npx recap-memory status
```

## In your own agent

```sh
npm install recap-memory
npx recap-memory login
```

```js
import { RecapMemory } from "recap-memory";

const memory = new RecapMemory();
await memory.remember("Mia is allergic to peanuts", { tags: ["family"] });
const { memories } = await memory.search("what can Mia not eat?");
```

**A model that can call tools** (Ollama, LM Studio, or any server that speaks OpenAI's format): give it `memory.tools()`, and answer its calls with `memory.run(call)`. [`examples/ollama.mjs`](https://github.com/matthewlutzdev/recap-memory/blob/main/package/examples/ollama.mjs) is a complete agent in 20 lines.

**A model that cannot:** `await memory.prompt("What should I cook?")` returns your question with what is known about you in front of it.

On a server, set `RECAP_KEY` to an access key from Apps instead of signing in.

## The .brain format in your own program

```js
import { newBrain, readBrain, writeBrain, fileOf } from "recap-memory/brain";

const brain = readBrain("my.brain");
brain.memories.push({ content: "Otto has four disks", date: "2026-12-30", by: "me" });
brain.agents = [...(brain.agents ?? []), { id: "me", type: "person", name: "Sam" }];
writeBrain("my.brain", brain);
```

With types for every field. The [format](https://github.com/matthewlutzdev/brain-format) is open, and free for any app.

## Different agents, different brains

When you sign in, you choose which brains the agents may see. To give one agent a choice of its own:

```sh
npx recap-memory connect cursor --as work
```

## Notion, Linear and other services

Connect a service once at [recapmemory.com/services](https://recapmemory.com/services), and your agents can use it too. When you sign in, switch on **Let it use my connected services**. Signed in before version 0.2? Allow it at recapmemory.com under Apps. At first, agents can only read there. There are [more than 90 services](https://recapmemory.com/connectors), and Zapier or Make for the rest.

In your own agent, give the model the tools for it, or call a service yourself:

```js
memory.tools(["search_memory", "remember", "find_service_tools", "read_from_service"]);

const { tools } = await memory.services("open tickets");
const { content } = await memory.useService(tools[0].tool, { query: "login bug" }, { only_reads: true });
```

`read_from_service` refuses every tool that can change something. For those there is `change_in_service`. Ask the user before you let a model use it.

## Good to know

- **After `connect`, the memory is online**, not on your computer: encrypted at recapmemory.com, with the key held by the service, so it is not end-to-end encrypted. What an agent looks up goes to the company behind its model, or stays with you if the model runs at home.
- **Your sign-in** is in `~/.recap-memory`, in a file only your user can read. It is not written into the settings of any agent. End the access at any time under [Apps](https://recapmemory.com/connections).
- **No agent can change or delete a memory.** It can add, and propose changes that you approve.
- **What it changes on your computer:** one entry called `recapmemory` in the settings of each agent, with a copy of the file from before beside it. With `auto on`, four hooks in the settings of Claude Code and Codex as well. `npx recap-memory disconnect` takes both out again.
- **Limits:** 1 GB is free. Agents that share a sign-in share its limit of 60 requests a minute and 2,000 a day, which you can change.

MIT licence. Recap Memory is independent and not connected to the makers of the agents named here.
