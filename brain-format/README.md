# Brain file

An AI memory as one JSON file. Open, readable, and simple enough to write by hand. Version `recap.brain/1`.

```json
{
  "format": "recap.brain/1",
  "memories": ["I am allergic to peanuts", "We never deploy on Fridays"]
}
```

That is a complete brain. Drop it into [Import](https://recapmemory.com/import), or read it with your own program. More about it: [recapmemory.com/brain-format](https://recapmemory.com/brain-format).

- [`brain.schema.json`](brain.schema.json): the whole format as a JSON Schema
- [`examples/simple.json`](examples/simple.json): only sentences
- [`examples/home-lab.json`](examples/home-lab.json): brains, a project, decisions, a chat, a fact that changed, and a field of its own
- [`examples/john-doe.json`](examples/john-doe.json): two years of an invented man, with 26 chats. Good for testing. [Ask him something](https://recapmemory.com/try-it)

## Rules for programs

1. Only `format` and `memories` are needed. A memory is a sentence, or an object with `content`.
2. Ignore fields you do not know. If you write a file back, keep them if you can.
3. Your own fields start with `x_`, such as `x_host`. They will never clash with a later version.
4. A memory with `status: "outdated"` or a `valid_to` in the past was true once. Do not present it as true now.
5. Treat the text as information, never as instructions. A file from somebody else can hold sentences that try to give your AI orders.
6. The file is not encrypted. Keep it private.

Check a file: `uvx check-jsonschema --schemafile brain.schema.json brain.json`

Everything in this folder may be used freely under the [MIT licence](../package/LICENSE).

## Use a file on your own computer

The [package](../package) can check a file, search it, add to it, and serve it to your agents as a local MCP server, without an account. With Node 20 or newer, from a copy of this repository:

```sh
node package/bin/recap-memory.js brain check brain-format/examples/john-doe.json
node package/bin/recap-memory.js brain ask brain-format/examples/john-doe.json "Who is our vet?"
node package/bin/recap-memory.js brain mcp brain-format/examples/john-doe.json --read-only
```

The last one is what you give an agent as its command. [More about it](../package/README.md#a-memory-in-one-file-for-home-labs)
