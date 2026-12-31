# Help make it better

Found a mistake, or miss something? [Open an issue](https://github.com/matthewlutzdev/recap-memory/issues). Say what you did, what you expected and what happened. Never paste your own memories or a key.

## Change the package

You need Node.js 20 or later. There is nothing to install: the package uses no other packages.

```sh
git clone https://github.com/matthewlutzdev/recap-memory
cd recap-memory/package
node --test test/*.test.js
node bin/recap-memory.js home ../brain-format/examples/john-doe.brain
```

- `lib` holds the code, `home` the dashboard, `test` the tests.
- Every fix comes with a test that fails without it.
- No new packages, and nothing that contacts a server unless the user asks for it.
- `lib/engine.json`, `test/engine-cases.json` and `home/brain.js` are made from the online service, so changes there get lost. Tell us in an issue instead.

The [file format](https://github.com/matthewlutzdev/brain-format) has a repository of its own, and the code of the online service is not public. For anything about security, read [SECURITY.md](SECURITY.md) first.
