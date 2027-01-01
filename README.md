<div align="center">

<a href="https://recapmemory.com"><img src="pictures/hero.webp" width="100%" alt="The front page of Recap Memory: a brain made of thousands of coloured particles above a moving sea of light, next to the words One memory for every AI you use"></a>

<p align="center"><a href="https://recapmemory.com/demo"><b>▶ Watch the 24 second demo</b></a></p>

# Recap Memory

**One memory for every AI you use.**<br>
Online for all your apps, or offline in one file for your home lab.

[**Start free at recapmemory.com**](https://recapmemory.com) &nbsp;·&nbsp; [Benchmarks](https://recapmemory.com/benchmarks) &nbsp;·&nbsp; [Developers](https://recapmemory.com/developers) &nbsp;·&nbsp; [Guides](https://recapmemory.com/guides) &nbsp;·&nbsp; [Documentation](https://recapmemory.com/docs) &nbsp;·&nbsp; [Pricing](https://recapmemory.com/pricing) &nbsp;·&nbsp; [Privacy](https://recapmemory.com/privacy) &nbsp;·&nbsp; [Contact](https://recapmemory.com/contact)

</div>

---

Claude does not know what you told ChatGPT. Cursor does not know what you decided last week. So you explain yourself again, and again.

Recap Memory sits between them. You connect each app once, and from then on they share what you allow them to share.

<img src="pictures/example.webp" width="100%" alt="An example: on Monday you tell one assistant that you are allergic to peanuts and cook for two. On Thursday you ask another one what is for dinner, and it suggests sesame noodles for two without peanuts.">
<p align="center"><sub>An example of how it works.</sub></p>

## It remembers more, and costs less

500 questions about old chats, from the public test LongMemEval-S:

```
Recap Memory  █████████████████████████ 98.2%
Supermemory   ████████████████████████  97.0%
Mem0          ████████████████████████  94.8%
Zep           ███████████████████████   90.2%
Letta         ███████████████████       77.7%
```

The best score each one publishes or is credited with. Each used its own answering model, so small gaps mean little. [All 18 memories, sources, limits and the raw data](benchmarks), or [with pictures and proof for every answer](https://recapmemory.com/benchmarks).

## In numbers

| | |
|---|---|
| **$0** | for 1 GB online, with every feature and no card |
| **90+** | services your AI can use through it, such as Notion and Linear |
| **8** | local agents connected with one command |
| **0** | accounts, keys or internet needed for the [offline version](#offline-for-home-labs) |
| **30 ms** | to search 100,000 memories offline, once the file is loaded ([how it was measured](package#the-numbers)) |
| **0** | other packages that the offline version installs |

### What memory costs elsewhere

| | Free | First paid plan, a month |
|---|---|---|
| **Recap Memory** | 1 GB, no monthly limit on searches | **$1.99** for 10 GB |
| [Supermemory](https://supermemory.ai/pricing) | $5 of credits a month | $19 |
| [Mem0](https://docs.mem0.ai/platform/pricing) | 10,000 adds and 1,000 retrievals a month for 30 days, then with your own AI key | By use, or a contract |
| [Zep](https://www.getzep.com/pricing) | 10,000 credits a month | $125 for 50,000 credits, billed monthly |

<sub>Read on their pages in December 2026. They mostly sell to developers who build memory into a product, and we make it for people, so the plans do not hold the same things.</sub>

## Offline, for home labs

No account, no cloud, nothing to pay. The memory is one `.brain` file on your disk, with a local MCP server for LM Studio, Claude Code or any other agent.

```sh
npm install -g recap-memory

recap-memory brain add my.brain "The NAS is called Otto"
recap-memory brain ask my.brain "what is the NAS called"
recap-memory brain mcp my.brain        # a local MCP server
recap-memory home my.brain             # your own dashboard
recap-memory home my.brain --watch ~/inbox   # and a folder it learns from
recap-memory brain import my.brain chatgpt-export.zip     # from version 0.6
recap-memory brain speed               # measure it on your own machine
```

![The dashboard at home, with a made-up person](pictures/home-lab.webp)

**Your own dashboard.** Memory, chats, vault, encryption, MCP server, local docs and backups. Choose which of them are on it, and add or remove them at any time. The file can have a password: AES-256-GCM, and [what that does not protect against](package#encryption-and-its-limits).

| Memories in the file | First search | Every next one |
|--:|--:|--:|
| 1,000 | 8 ms | 0.5 ms |
| 10,000 | 59 ms | 2.4 ms |
| 100,000 | 399 ms | 30 ms |

Pull the network cable, and it still works. It searches by words. With [Ollama](package#search-by-meaning-if-you-want-it) it also searches by meaning, in many languages. Want the same memories online too? [`brain sync`](package#the-same-memories-online-only-if-you-want-it) asks first, and only then sends anything.

[Everything about it](package), its [open file format](https://github.com/matthewlutzdev/brain-format), and [setup for Ollama, Open WebUI, Home Assistant, n8n and Docker](https://recapmemory.com/developers).

## Connect it in a minute

| App | What to do |
|---|---|
| **Claude**, on the web, desktop and phone | [**Add to Claude**](https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Recap%20Memory&connectorUrl=https%3A%2F%2Frecapmemory.com%2Fmcp), then press Add and Connect. By hand: Settings, Connectors, Add custom connector, `https://recapmemory.com/mcp` ([guide](https://recapmemory.com/guides/claude-memory)) |
| **ChatGPT** | Open [chatgpt.com/plugins](https://chatgpt.com/plugins), press plus, *Add custom MCP server*, and paste the same address, if your plan allows it ([guide](https://recapmemory.com/guides/chatgpt-memory)) |
| **Claude Code** | `claude mcp add --transport http --scope user recapmemory https://recapmemory.com/mcp` ([guide](https://recapmemory.com/guides/claude-code-memory)) |
| **Codex** | `codex mcp add recapmemory --url https://recapmemory.com/mcp` ([guide](https://recapmemory.com/guides/codex-memory)) |
| **Gemini CLI** | `gemini mcp add --transport http --scope user recapmemory https://recapmemory.com/mcp` ([guide](https://recapmemory.com/guides/gemini-cli-memory)) |
| **Cursor** | Copy [`examples/cursor.mcp.json`](examples/cursor.mcp.json) to `~/.cursor/mcp.json` ([guide](https://recapmemory.com/guides/cursor-memory)) |
| **VS Code** | Copy [`examples/vscode.mcp.json`](examples/vscode.mcp.json) to `.vscode/mcp.json` ([guide](https://recapmemory.com/guides/cursor-memory)) |
| **All agents on one computer** | `npx recap-memory connect` ([guide](https://recapmemory.com/local-agents), [npm](https://www.npmjs.com/package/recap-memory), [code](package)) |
| **Ollama, LM Studio, Open WebUI** | Use an access key ([guide](https://recapmemory.com/guides/local-llm-memory)) |
| **Home Assistant** | Add the Model Context Protocol integration ([guide](https://recapmemory.com/guides/home-assistant-memory)) |
| **Your own program** | One web request. See [`examples/ask_memory.py`](examples/ask_memory.py) and the [API](docs/API.md) |

Then try it. Tell one app *“Remember that I am allergic to peanuts”*, open another, and ask *“What should I cook tonight?”*

## Plugins for Claude Code and Codex

The same connection, plus skills that tell the AI when to look something up and how to save it well. Use a plugin or the command above, not both. They run no code on your computer.

```sh
# Claude Code
claude plugin marketplace add matthewlutzdev/recap-memory
claude plugin install recap-memory@recap-memory

# Codex
codex plugin marketplace add matthewlutzdev/recap-memory
codex plugin add recap-memory@recap-memory
```

See what is in them: [Claude](plugins/claude), [Codex and ChatGPT](plugins/chatgpt).

## Local agents that share a brain

```sh
npx recap-memory connect
```

It finds Claude Code, Codex, Cursor, VS Code, Gemini CLI, OpenCode, Windsurf and LM Studio on your computer, signs in once and connects them. With `npx recap-memory auto on`, every chat in Claude Code and Codex is saved by itself. Run `npx recap-memory init` in a project, and its agents look into the shared memory before they start and write down what they decide. With `npx recap-memory auto on`, Claude Code gets what fits with every question by itself. For your own agents, with Ollama or anything else, there is a small JavaScript library in the same [package](package).

## Connect Notion, Linear and more, once

Connect a service at [recapmemory.com/services](https://recapmemory.com/services), and add this address to your AI app instead of the first one. It has your memory and your services:

```
https://recapmemory.com/all
```

- More than 90 services, among them Notion, Linear, Todoist, Jira and Confluence, ClickUp, Airtable, Miro, GitLab, Cloudflare, Supabase, Calendly, Granola and WordPress.com. [See them all](https://recapmemory.com/connectors).
- For Gmail, Google Drive, Slack and thousands of others, connect Zapier or Make and set them up there.
- An app uses them only if you allow it, and only on the side they belong to: work services stay out of reach of your home AI.
- At first, only reading is on. You switch on each other tool yourself.

This is new. [How it works, and its limits](https://recapmemory.com/guides/connect-notion-linear-to-every-ai).

## See what it knows

Your brain starts as one dot. Everything you tell it makes it grow, until each part of your life has its own colour. [Take a closer look](https://recapmemory.com/closer-look).

<img src="pictures/growing.webp" width="100%" alt="A brain that grows: first one glowing dot, then a few lines between dots, then a whole brain made of coloured particles">

<img src="pictures/home.webp" width="100%" alt="The dashboard: a brain made of coloured particles, one colour for each part of life, next to how many memories, chats and apps there are">

<table>
<tr>
<td width="50%"><img src="pictures/graph.webp" alt="The map: topics with their memories and chats around them, and what connects them"><br><b>A map of everything.</b> Watch topics, people and projects connect.</td>
<td width="50%"><img src="pictures/chats.webp" alt="Imported chats as tiles, one for each topic, with how many there are"><br><b>Your old chats, sorted.</b> Import ChatGPT and Claude exports. Every chat gets a topic and a summary, and is kept word for word.</td>
</tr>
<tr>
<td width="50%"><img src="pictures/brains.webp" alt="Three brains made of coloured particles, floating in space, with streams of light between them"><br><b>A brain for each part of life.</b> Keep work and family apart, and choose which app may look into which.</td>
<td width="50%"><img src="pictures/connections.webp" alt="The list of AI apps, three of them connected"><br><b>You decide who sees what.</b> Every app has its own access, and you can end it at any time.</td>
</tr>
<tr>
<td width="50%"><img src="pictures/memories.webp" alt="Memories as tiles, one for each topic, with how many there are"><br><b>Nothing to read.</b> What it knows, sorted by itself, one tap away.</td>
<td width="50%"><img src="pictures/export.webp" alt="The Export page: one button that downloads my.brain, and three steps to run it at home"><br><b>Take it all with you.</b> One file with everything, and three steps to run it at home, offline.</td>
</tr>
</table>
<p align="center"><sub>Pictures of the real product, filled with made-up data.</sub></p>

## Try it without an account

[Ask John Doe](https://recapmemory.com/try-it). He is invented, and his whole memory is open: read it, ask it anything, or [download the file](brain-format/examples/john-doe.brain) and test any other memory with it.

## .brain: one file format for AI memory

[`.brain`](https://github.com/matthewlutzdev/brain-format) is one open file for everything an AI remembers: who you are, with your values, beliefs and boundaries, your memories, chats, pictures and code, and which person, agent and model said it. Free for any app.

```json
{ "format": "recap.brain/2", "memories": ["I am allergic to peanuts"] }
```

## What it does

- **Remembers** facts, preferences, goals, decisions with their reasons, and code worth keeping.
- **Finds by meaning.** Search for “foods I must avoid” and it finds the peanuts.
- **Asks when things disagree.** Two home cities? It keeps both and asks you which is right.
- **Shows who looked.** Every search and every change is listed, with the app that made it.
- **Lets you leave.** Export or delete everything, at any time, on every plan.

## Is it safe?

The honest version:

- Each account is its own encrypted file with its own key.
- **We hold that key**, because you sign in without a password. A stolen disk is useless, but whoever runs the service could technically open an account. We do not, unless you ask or the law forces us.
- What a connected app looks up goes to the company behind that app.
- No app can change or delete a memory. It can only suggest, and you decide.
- The key to a service you connect is in your encrypted file, goes only to that service, and is shown to nobody. A page an AI reads there can hold hidden instructions, so be careful with tools that send or delete.
- Turn on two-step sign-in, with your face, a fingerprint, an app or a security key.

More in [Is AI memory private?](https://recapmemory.com/guides/ai-memory-privacy) Found a security problem? Please read [SECURITY.md](SECURITY.md).

## What it costs

1 GB is free, with every feature and no card. That holds thousands of chats. Larger plans only add room: see [pricing](https://recapmemory.com/pricing).

## What is in this repository

The [benchmark data](benchmarks), the open source [package](package) with the offline version, the [file format](https://github.com/matthewlutzdev/brain-format), plugins, guides, examples, pictures, and [`server.json`](server.json) for the official MCP registry. Open source here means MIT, see [LICENSE](LICENSE), and you are [welcome to help](CONTRIBUTING.md). The service itself runs at [recapmemory.com](https://recapmemory.com), and its source code is not public. Ideas and corrections to the guides are welcome as an issue. For anything about your account, use the [contact page](https://recapmemory.com/contact), because everybody can read what is written here.

<div align="center"><br>

[**Give your AI a memory**](https://recapmemory.com)

<sub>Recap Memory is independent and not connected to the makers of the apps named here. Their names belong to them.<br>© Recap Memory. You may use everything in the <code>examples</code> folder freely.</sub>

</div>
