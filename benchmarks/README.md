# Benchmarks

**893 of 896 evidence messages found. 491 of 500 answers right (98.2%).** On [LongMemEval-S](https://github.com/xiaowu0162/LongMemEval), a public test with 500 questions about old chats. Every reply, answer and grade is in this folder. [See it with pictures](https://recapmemory.com/benchmarks).

## Next to the big names

| | Right answers | |
|---|--:|---|
| **Recap Memory** | **98.2%** | Answered by Claude Opus 5.6. 94.4% with Claude Sonnet 5.5. |
| [Supermemory](https://aimemorybenchmark.com/benchmarks/longmemeval) | 97% | Answered by GPT-4o, as the public list has it. Its own page says 94%, with Claude Sonnet 5.5. |
| [Mem0](https://aimemorybenchmark.com/benchmarks/longmemeval) | 94.8% | The list does not name the model that answered. |
| [Zep](https://aimemorybenchmark.com/benchmarks/longmemeval) | 90.2% | Answered by GPT-5.4. |
| [Letta](https://aimemorybenchmark.com/benchmarks/longmemeval) | 77.7% | Answered by GPT-4.1-mini, and measured by a competitor. |

## And everyone else

| | Right answers | |
|---|--:|---|
| [memhole](https://github.com/nanafy/memhole/blob/HEAD/docs/BENCHMARKS.md) | 98.2% | Answered by Claude Sonnet 5.6, the best of its readings. 97.4% with Sonnet 5.5. |
| [Exabase M-1](https://aimemorybenchmark.com/benchmarks/longmemeval) | 96.4% | Answered by Gemini 3 Flash. |
| [Maximem Synap](https://www.maximem.ai/blog/synap-number-one-longmemeval) | 95.6% | Answered by Gemini 3.8 Flash. |
| [Agent Zero Memory](https://arxiv.org/abs/2608.29606) | 95.6% | Answered by GPT-5.5. |
| [Mastra](https://mastra.ai/research/observational-memory) | 94.9% | Answered by GPT-5 mini. |
| [Hindsight](https://aimemorybenchmark.com/benchmarks/longmemeval) | 94.6% | The list does not name the model that answered. |
| [Backboard](https://aimemorybenchmark.com/benchmarks/longmemeval) | 93.4% | The list does not name the model that answered. |
| [MemMachine](https://aimemorybenchmark.com/benchmarks/longmemeval) | 93% | Answered by GPT-5 mini. |
| [ByteRover](https://aimemorybenchmark.com/benchmarks/longmemeval) | 92.8% | Answered by Gemini 3 Flash. |
| [Honcho](https://aimemorybenchmark.com/benchmarks/longmemeval) | 92.6% | Answered by Gemini 3 Pro. |
| [MemOS](https://aimemorybenchmark.com/benchmarks/longmemeval) | 89.2% | Answered by GPT-4.1-mini. |
| [EverOS](https://aimemorybenchmark.com/benchmarks/longmemeval) | 83% | Answered by GPT-4.1-mini. |
| [Cognee](https://aimemorybenchmark.com/benchmarks/longmemeval) | 51.8% | Answered by GPT-4.1-mini, and measured by a competitor. |

memhole, a free open source tool, shares first place with us. With Claude Sonnet 5.5 answering, it is ahead: 97.4%, and we get 94.4%.

These are the best scores each project publishes or is credited with, read on 30 December 2026. Where a project's own page and the public list differ, the higher one counts. We did not run their tools. Each used its own answering model, so small gaps mean little. Something wrong or out of date? Please open an issue.

## Only the search, without any AI

| The test marks 896 messages as evidence | Found |
|---|--:|
| **Recap Memory**, in a reply of 20 KiB | **893** |
| Recap Memory, in 12 KiB | 890 |
| [memhole](https://github.com/nanafy/memhole/blob/HEAD/docs/BENCHMARKS.md), in about 13 KB | 892 |

We found no such number from Supermemory, Mem0, Zep or Letta.

## Check it yourself

```sh
curl -LO https://huggingface.co/datasets/xiaowu0162/longmemeval-cleaned/resolve/main/longmemeval_s_cleaned.json
python count.py longmemeval_s_cleaned.json
```

It compares every returned message with the test, letter by letter, and counts the evidence again. It needs no account and asks no AI. To grade the answers again, use the grading prompts of LongMemEval with the `answer` fields.

## How it was done

1. For each question, a new encrypted account was made with the same program that runs recapmemory.com. The chats of that question were saved with their dates.
2. The question was asked once, word for word, with the tool `recall_chats`. The reply had to fit into 20 KiB of compact JSON. "Today" was the date of the question.
3. Claude Opus 5.6 at medium effort answered from that reply alone, with [these instructions](instructions.txt). It had no tools and did not see the correct answer.
4. Claude Sonnet 5.5 graded the answers with LongMemEval's own prompts. We kept every grade.

The search settings and the instructions were chosen on 232 questions. The other 268 were not looked at until everything was fixed.

| | Evidence, Recap | Evidence, memhole 1.13 | Answers, Recap | Answers, memhole 1.13 |
|---|---:|---:|---:|---:|
| 232 questions used for settings | 411 of 411 | 408 | 230 | 224 |
| 268 unseen questions | 482 of 485 | 480 | 261 | 263 |

memhole's columns are its published list for the same questions, all of which it says it used during development.

## What this does not show

- **One run, one try per question.** A second run would differ by a few answers.
- **The answering model matters as much as the memory.** With Claude Sonnet 5.5 instead of Opus 5.6, the same replies and instructions give 472 of 500 (94.4%).
- **This is the online memory.** The offline version searches by words only and was not part of this test.
- The chats are in English, about 50 per question. A real account can hold thousands.
- Some questions have a disputed answer key.
- This is a test of remembering chats. It says nothing about other things you may want.

## Files

| File | What is in it |
|---|---|
| `longmemeval-s.jsonl.gz` | One line per question: the reply, the answer with its reasoning, the grade, the search time, and how much evidence fits in 20, 12, 8 and 4 KiB |
| `instructions.txt` | What the answering model was told |
| `count.py` | Counts everything again |

How the offline package finds things, by words and by meaning, has [a small test of its own](home-search). Its speed, and how each version compares, is [here](speed). Whether it notices that nothing fits is [here](no-match).

The quoted chats are from LongMemEval by Di Wu and others, under the MIT licence.
