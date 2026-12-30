# Recap Memory for Claude

One memory that Claude shares with your other AI apps. Tell Claude something once, and ChatGPT, Cursor or a model on your own computer can know it too, if you connect them.

## What you get

- **The Recap Memory connector** (`https://recapmemory.com/mcp`), so that Claude can look things up in your memory and add to it.
- **`/recap-memory:recall`** finds what you have said before: preferences, projects, people, decisions and the reasons for them.
- **`/recap-memory:remember`** saves something in a sentence that still makes sense later.

Both skills also start by themselves when they fit.

## Set it up

You need a free account at [recapmemory.com](https://recapmemory.com). In Claude Code:

```
/plugin marketplace add matthewlutzdev/recap-memory
/plugin install recap-memory@recap-memory
```

Then type `/mcp`, choose recapmemory and sign in. You choose there what Claude may see.

## Try

- "What do you remember about how I like my code?"
- "Remember that we never deploy on Fridays."
- "What did I decide about the database, and why?"

## Your data

The plugin runs no code on your computer. When Claude uses a tool, it sends the search words, or the text to be saved, to recapmemory.com. What Claude reads from your memory goes to Anthropic, like anything you type in Claude. Claude cannot change or delete a memory: it proposes a change, and you decide. You can export or delete everything, and end the connection, at any time.

[Privacy](https://recapmemory.com/privacy) · [Security](https://recapmemory.com/trust) · [Help](https://recapmemory.com/contact)
