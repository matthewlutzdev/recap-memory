# Does the search notice that nothing fits?

From version 0.11 every result says how much of the question is in it (`match`), and is called `weak` below 0.4. This measures how often that is right.

```sh
curl -LO https://huggingface.co/datasets/xiaowu0162/longmemeval-cleaned/resolve/main/longmemeval_s_cleaned.json
node run.mjs longmemeval_s_cleaned.json
```

470 questions of [LongMemEval](https://github.com/xiaowu0162/LongMemEval), each about hundreds of chat messages. Search by words only. Two halves, to see whether the numbers hold. We had seen both when we chose the limit of 0.4:

| At a limit of 0.4 | First 217 | Other 253 |
|---|--:|--:|
| The question is asked in the chats of somebody else: rightly called weak | 71 % | 72 % |
| Only the answer was taken out, the talk about the same thing stays: rightly called weak | 28 % | 29 % |
| The right message, called weak by mistake | 24 % | 25 % |

The last row counts the 187 and 219 questions where the right message was among the first five results.

**What this means.** It notices most questions about something else. It does not notice that the one missing fact is missing, when there is a lot about the same subject. And it is wrong about one right message in four. That is why nothing is left out because of it, unless you set `min_match` yourself. An agent should still check that a result answers the question.

**By meaning.** Each model has its own scale, so each has its own limit. Our own 45 questions from [home-search](../home-search), one result each:

| Model | Limit | Right answer, called weak by mistake | Answer taken out: called weak, or nothing found |
|---|--:|--:|--:|
| `embeddinggemma` | 0.37 | 2 of 40 | 39 of 45 |
| `nomic-embed-text` | 0.6 | 6 of 28 | 37 of 45 |

We chose these limits on the same 45 questions, so expect less with yours. Other models get 0.6, which we did not test. `node meaning.mjs embeddinggemma` runs it again.

The order of the results is the same as in version 0.10: 50 results for each of the 470 questions, compared one by one.

2 January 2027.
