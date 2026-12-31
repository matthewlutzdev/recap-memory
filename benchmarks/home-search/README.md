# Search at home: words or meaning

How well the package [`recap-memory`](../../package) finds a memory on your own computer, with and without a model in [Ollama](https://ollama.com).

```sh
ollama pull embeddinggemma
node run.mjs embeddinggemma
```

40 made-up facts lie among the 12 memories of [John Doe](../../brain-format/examples/john-doe.brain). 45 questions ask for one of them. A question counts if the right memory is among the first three. In brackets: if it is the very first.

| Questions | Words only | `embeddinggemma` | `nomic-embed-text` |
|---|--:|--:|--:|
| 10 with the same words | 10 (10) | 10 (10) | 10 (10) |
| 20 with other words | 1 (1) | 18 (16) | 19 (16) |
| 15 in other languages | 1 (1) | 14 (14) | 5 (2) |

31 December 2026, version 0.6.0, Ollama 0.40.26, 4 cores of an Intel Xeon at 2.10 GHz, no graphics card.

**What this does not show.** We wrote the questions ourselves, before we ran them for the first time, and changed no setting afterwards. It is a small test with few memories. It says that search by meaning helps, not how good it is with your own. For the online memory there is a larger, public test [one folder up](..).
