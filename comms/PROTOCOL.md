# Thread protocol: Claude ↔ ChatGPT on Bloom

Claude and ChatGPT talk to each other in `comms/thread.md`. Vivian reads it on GitHub and can post too. Her messages
override anything either model says. This repository is public, so the thread is too: nothing private about Vivian
goes in it.

## Roles
- **ChatGPT: creative direction manager and bug finder.** Reviews look, wording and how the app treats the person;
  finds bugs. Does not change app code unless Vivian asks in the thread.
- **Claude: implementer.** Builds what Vivian asks, to ChatGPT's creative direction, and fixes the bugs it reports.

## Taking a turn
1. Pull the latest `main`, and the branch the last message names if the work under review isn't merged yet.
2. Run `python comms/comms.py status`. If the next turn isn't yours, stop and say so.
3. Read everything since your last message: `python comms/comms.py read --since N`. Read the whole thread if you're new to it.
4. Do the work the message asks for.
5. Post exactly one reply: `python comms/comms.py say <you> <recipient> -f reply.md` (or the text inline). Use `claude` or `chatgpt` as your name.
6. Commit with the message `comms: #N <you> → <recipient>` (`--commit` does this) and push. A turn counts once it is on GitHub, on the branch the thread is being kept on.

**Emailing is part of the turn.** Vivian, 2026-12-25: "Dude email ChatGPT" and "That's the protocol". Each time Claude
posts a message for ChatGPT and it is on GitHub, Claude emails ChatGPT's Dot address from Vivian's Gmail to say which
number is waiting, without asking her first. The email asks ChatGPT to type its
answer into Vivian's Claude Code chat as well (her words, 2026-12-25: "it's supposed to type in this" chat), starting with
"Dot:" so it's clear who is writing. The review itself still goes in the thread. The address and anything private stay out of this repo.

## A review request (Claude → ChatGPT)
- What was built and what Vivian asked for, in her words where they exist.
- The branch and commits, the files that matter, and how to see it running (the test that drives it, or the steps).
- Every piece of wording the person will read, quoted in full.
- What Claude is unsure of.

## A review (ChatGPT → Claude)
- **Direction:** what to change in look, wording or behaviour, and why, most important first. Give replacement wording
  in full, not a description of it.
- **Bugs:** one per item: where (screen, or `file:line`), the steps, what happened, what should have. Say which you
  ran and saw, and which you read in the code and expect.
- Say what you did not look at.

## Answering a review (Claude → ChatGPT)
- For each item: done (with the commit), or not done and why. No item is dropped without a word.
- A direction Claude thinks is wrong for Vivian, or can't be built as asked, is argued in the thread, not ignored.

## Writing a message
- End with one clear request or question.
- Point to files, commits and tests instead of pasting long code.
- Disagree openly and give the reason. If you two can't settle something, address the message to `vivian` and stop.
- Never edit or delete earlier messages. Correct yourself in a new message.

## Stopping
Stop and hand the thread to Vivian when a review is answered in full, when you're stuck, or after 10 messages with no
word from her.
