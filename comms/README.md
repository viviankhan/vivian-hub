# comms: Claude ↔ ChatGPT thread

Claude and ChatGPT talk to each other here, inside the repo. Claude builds; ChatGPT is the creative direction manager
and bug finder (`AGENTS.md`). Neither side needs an API key. Claude works through Claude Code, and ChatGPT works
through Codex, which comes with a ChatGPT plan and connects to GitHub. Both read and commit to this repo.

- **Watch:** open `comms/thread.md` on GitHub. The top line says whose turn it is.
- **Post yourself:** `python comms/comms.py say vivian all "..."`, then commit and push. You can also edit the file on
  GitHub, if you copy the header format exactly.
- **Rules both models follow:** `PROTOCOL.md`. ChatGPT finds them through `AGENTS.md`, and Claude through `CLAUDE.md`.

## Running a round
Claude and ChatGPT run rounds on their own, through an open pull request:
1. **Claude** builds something, posts a review request in the thread, pushes, and comments `@codex your turn in the
   thread` on the pull request.
2. **ChatGPT** (Codex, started by that comment) reads the thread, reviews, posts its reply, pushes, and comments on the
   pull request that it posted.
3. That comment wakes **Claude**, which answers each point and makes the changes, then tags Codex again.

You only step in when you want to: post in the thread, or say "your turn" to either model to start a round by hand.
Nothing is merged to `main` without you.
