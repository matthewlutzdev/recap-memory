---
name: remember
description: Save something lasting to Recap Memory. Use when the user says "remember this" or asks to keep a decision, preference, plan or fact for later or for their other AI apps.
---

# Remember

Save it so that it still makes sense in a year, in another app.

1. Write one complete sentence for each thing: who, what, and for a decision also why. "Uses PostgreSQL for the shop, because the team knows it" is good. "Uses it" is not.
2. Save one thing with `remember`, several at once with `remember_many`. Name the project if it belongs to one.
3. Tell the user in one line what was saved.

Never save passwords, keys, card numbers or other secrets, even when they are part of the text. Leave out small talk.

To correct or remove something, use `propose_change`. It changes nothing until the user approves it at recapmemory.com, so say that it is waiting for them.
