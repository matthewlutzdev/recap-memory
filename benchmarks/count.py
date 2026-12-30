"""Counts the evidence and the grades again, from the raw replies. Needs only Python.

    curl -LO https://huggingface.co/datasets/xiaowu0162/longmemeval-cleaned/resolve/main/longmemeval_s_cleaned.json
    python count.py longmemeval_s_cleaned.json"""
import gzip
import json
import sys
import unicodedata
from pathlib import Path


def clean(text):
    """Recap Memory takes out invisible characters when it saves a chat, because they can hide instructions. That changes 6 of the 22,993 messages here, none of them evidence."""
    text = unicodedata.normalize("NFC", text).replace("\r\n", "\n").replace("\r", "\n")
    return "".join(c for c in text if c in "\n\t\u200d\u200c" or unicodedata.category(c) not in ("Cc", "Cf", "Cs", "Co")).strip()


test = {q["question_id"]: q for q in json.load(open(sys.argv[1], encoding="utf-8"))}
marked = found = right = whole = asked = largest = 0
with gzip.open(Path(__file__).parent / "longmemeval-s.jsonl.gz", "rt", encoding="utf-8") as f:
    for r in map(json.loads, f):
        q, asked, right = test.pop(r["question_id"]), asked + 1, right + r["right"]
        said = {(m["role"], clean(m["content"])) for s in q["haystack_sessions"] for m in s}
        got = {({"user": "user", "ai": "assistant"}[who], text) for c in r["reply"]["chats"] for _, who, text in c["messages"]}
        assert got <= said, "a message in the reply is not word for word in the test"
        evidence = [(m["role"], m["content"].strip()) for s in q["haystack_sessions"] for m in s if m.get("has_answer")]
        here = sum(e in got for e in evidence)
        marked, found, whole = marked + len(evidence), found + here, whole + (bool(evidence) and here == len(evidence))
        largest = max(largest, len(json.dumps(r["reply"], ensure_ascii=False, separators=(",", ":")).encode()))
assert not test, "some questions are missing"
print(f"evidence found   {found} of {marked} messages, {100 * found / marked:.2f}%")
print(f"all of it found  {whole} questions")
print(f"largest reply    {largest} bytes, the limit is {20 * 1024}")
print(f"answers right    {right} of {asked}, {100 * right / asked:.1f}%, as graded")
