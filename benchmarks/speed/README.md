# Speed of the offline search

```sh
node benchmarks/speed/run.js 1000 10000
```

It makes a brain with made-up memories, and measures opening, searching and saving on your own computer. `p50` is the middle value, `p95` the slowest of twenty, `p99` the slowest of a hundred.

Version 0.6 against 0.7, in milliseconds (p50), on 4 cores of a shared cloud server with Node 22, 1 January 2027:

| | 1,000 | 10,000 | 100,000 |
|---|--:|--:|--:|
| Search | 0.40 → 0.21 | 4.5 → 2.3 | 68 → 44 |
| An AI saves, then searches | 5.8 → 3.6 | 49 → 26 | 534 → 378 |
| First search after opening | 5.1 → 4.5 | 38 → 36 | 398 → 389 |
| Save one memory | 1.4 → 1.6 | 11.0 → 10.4 | 124 → 123 |

Each save writes the whole file again, so it takes longer in a large file. Both versions gave the same answers to 2,400 random questions.
