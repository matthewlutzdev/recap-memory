# recap-memory

**One memory for the AI agents on your computer.** Tell Claude Code something, and Codex, Cursor and your own Ollama script know it too.

```sh
npx recap-memory connect
```

It finds the agents on your computer, opens your browser once to sign in, and connects them. You need a free account at [recapmemory.com](https://recapmemory.com).

Works with Claude Code, Codex, Cursor, VS Code, Gemini CLI, OpenCode, Windsurf and LM Studio. Needs Node 20 or later, and installs nothing else.

## Agents that work on the same project

```sh
cd my-project
npx recap-memory init
```

This adds a short note to `AGENTS.md`, and to `CLAUDE.md` if you have one: look into the shared memory before a task, and write down decisions, fixes and what is next. So one agent can go on where another stopped.

## From the terminal

```sh
npx recap-memory remember "We never deploy on Fridays"
npx recap-memory ask "when can I deploy?"
npx recap-memory status
```

## A memory in one file, for home labs

From version 0.3. No account and no internet. The memory is an [open JSON file](https://recapmemory.com/brain-format) on your disk.

```sh
npx recap-memory brain add brain.json "The NAS is called Otto"
npx recap-memory brain ask brain.json "what is the NAS called"
npx recap-memory brain check brain.json
```

`brain mcp` makes it a local MCP server for any agent that can start a program:

```json
{ "mcpServers": { "brain": { "command": "npx", "args": ["-y", "recap-memory", "brain", "mcp", "/home/me/brain.json"] } } }
```

Add `--read-only` if the agent may look but not write. Fields of your own, such as `x_host`, are kept. The search here matches words. The online memory also matches meaning.

`npx recap-memory brain save brain.json` takes your online memories out as such a file. To bring one in, drop it into [Import](https://recapmemory.com/import).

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

On a server, set `RECAP_KEY` to an access key from AI Connections instead of signing in.

## Different agents, different brains

When you sign in, you choose which brains the agents may see. To give one agent a choice of its own:

```sh
npx recap-memory connect cursor --as work
```

## Notion, Linear and other services

Connect a service once at [recapmemory.com/services](https://recapmemory.com/services), and your agents can use it too. When you sign in, switch on **Let it use my connected services**. Signed in before version 0.2? Allow it at recapmemory.com under AI Connections. At first, agents can only read there. There are [more than 90 services](https://recapmemory.com/connectors), and Zapier or Make for the rest.

In your own agent, give the model the tools for it, or call a service yourself:

```js
memory.tools(["search_memory", "remember", "find_service_tools", "read_from_service"]);

const { tools } = await memory.services("open tickets");
const { content } = await memory.useService(tools[0].tool, { query: "login bug" }, { only_reads: true });
```

`read_from_service` refuses every tool that can change something. For those there is `change_in_service`. Ask the user before you let a model use it.

## Good to know

- **The memory is online**, not on your computer: encrypted at recapmemory.com, with the key held by the service, so it is not end-to-end encrypted. What an agent looks up goes to the company behind its model, or stays with you if the model runs at home.
- **Your sign-in** is in `~/.recap-memory`, in a file only your user can read. It is not written into the settings of any agent. End the access at any time under [AI Connections](https://recapmemory.com/connections).
- **No agent can change or delete a memory.** It can add, and propose changes that you approve.
- **What it changes on your computer:** one entry called `recapmemory` in the settings of each agent, with a copy of the file from before beside it. `npx recap-memory disconnect` takes it out again.
- **Limits:** 1 GB is free. Agents that share a sign-in share its limit of 60 requests a minute and 2,000 a day, which you can change.

MIT licence. Recap Memory is independent and not connected to the makers of the agents named here.
