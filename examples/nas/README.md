# Recap Memory on a NAS

Two setup files for Docker Compose. [Steps for Synology, QNAP, Unraid and TrueNAS](https://recapmemory.com/guides/ai-memory-on-a-nas).

| File | What it does |
|---|---|
| [offline.yaml](offline.yaml) | Your memory on your NAS: a dashboard, an MCP server for your AI, and a folder it learns from. Nothing goes online |
| [online.yaml](online.yaml) | For an online account: a copy home every night. Sending a folder online is in it too, switched off |

They were checked with Docker Compose and the programs inside were tested, but **not on a real NAS yet**. If you try one, [tell us how it went](https://github.com/matthewlutzdev/recap-memory/issues).

The dashboard has a sign-in, but no HTTPS of its own. Use it in a network you trust, or put your own HTTPS address in front of it. Do not open port 7722 to the internet.
