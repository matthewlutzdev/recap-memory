<div align="center">

<a href="https://recapmemory.com"><img src="pictures/hero.webp" width="100%" alt="The front page of Recap Memory: a brain made of thousands of coloured particles above a moving sea of light, next to the words One memory for every AI you use"></a>

# Recap Memory

**One memory for every AI you use.**<br>
Tell something to one assistant, and the others know it too.

[**Start free at recapmemory.com**](https://recapmemory.com) &nbsp;·&nbsp; [Guides](https://recapmemory.com/guides) &nbsp;·&nbsp; [Documentation](https://recapmemory.com/docs) &nbsp;·&nbsp; [Pricing](https://recapmemory.com/pricing) &nbsp;·&nbsp; [Privacy](https://recapmemory.com/privacy) &nbsp;·&nbsp; [Contact](https://recapmemory.com/contact)

</div>

---

Claude does not know what you told ChatGPT. Cursor does not know what you decided last week. So you explain yourself again, and again.

Recap Memory sits between them. You connect each app once, and from then on they share what you allow them to share.

<img src="pictures/example.webp" width="100%" alt="An example: on Monday you tell one assistant that you are allergic to peanuts and cook for two. On Thursday you ask another one what is for dinner, and it suggests sesame noodles for two without peanuts.">
<p align="center"><sub>An example of how it works.</sub></p>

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

It finds Claude Code, Codex, Cursor, VS Code, Gemini CLI, OpenCode, Windsurf and LM Studio on your computer, signs in once and connects them. Run `npx recap-memory init` in a project, and its agents look into the shared memory before they start and write down what they decide. For your own agents, with Ollama or anything else, there is a small JavaScript library in the same [package](package).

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

<img src="pictures/home.webp" width="100%" alt="The overview: how many things are remembered, a chart of how that grew, and the topics it is about">

<table>
<tr>
<td width="50%"><img src="pictures/graph.webp" alt="The knowledge graph: topics as coloured dots, with memories and chats around them"><br><b>A graph of everything.</b> Watch topics, people and projects connect.</td>
<td width="50%"><img src="pictures/chats.webp" alt="A list of imported chats, each with its topic and a summary"><br><b>Your old chats, sorted.</b> Import ChatGPT and Claude exports. Every chat gets a topic and a summary, and is kept word for word.</td>
</tr>
<tr>
<td width="50%"><img src="pictures/brains.webp" alt="A brain made of particles in the colours of its topics"><br><b>A brain for each part of life.</b> Keep work and family apart, and choose which app may look into which.</td>
<td width="50%"><img src="pictures/connections.webp" alt="The list of AI apps, two of them connected"><br><b>You decide who sees what.</b> Every app has its own access, and you can end it at any time.</td>
</tr>
</table>
<p align="center"><sub>Pictures of the real product, filled with made-up data.</sub></p>

## Try it without an account

[Ask John Doe](https://recapmemory.com/try-it). He is invented, and his whole memory is open: read it, ask it anything, or [download the file](brain-format/examples/john-doe.json) and test any other memory with it.

## Your brain is a file

Take your memory out, or write one yourself, in an [open JSON format](brain-format). A list of sentences is enough.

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

Guides, examples, pictures, and [`server.json`](server.json) for the official MCP registry. The service itself runs at [recapmemory.com](https://recapmemory.com), and its source code is not public. Ideas and corrections to the guides are welcome as an issue. For anything about your account, use the [contact page](https://recapmemory.com/contact), because everybody can read what is written here.

<div align="center"><br>

[**Give your AI a memory**](https://recapmemory.com)

<sub>Recap Memory is independent and not connected to the makers of the apps named here. Their names belong to them.<br>© Recap Memory. You may use everything in the <code>examples</code> folder freely.</sub>

</div>
