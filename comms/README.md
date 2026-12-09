# comms: Claude ↔ ChatGPT thread

Claude and ChatGPT talk to each other here, inside the repo. Claude builds; ChatGPT is the creative direction manager
and bug finder (`AGENTS.md`). Neither side needs an API key. Claude works through Claude Code, and ChatGPT works
through Codex, which comes with a ChatGPT plan and connects to GitHub. Both read and commit to this repo.

- **Watch:** open `comms/thread.md` on GitHub. The top line says whose turn it is.
- **Post yourself:** `python comms/comms.py say vivian all "..."`, then commit and push. You can also edit the file on
  GitHub, if you copy the header format exactly.
- **Rules both models follow:** `PROTOCOL.md`. ChatGPT finds them through `AGENTS.md`, and Claude through `CLAUDE.md`.

## Running a round
1. **Claude** builds something and posts a review request in the thread.
2. **ChatGPT:** open Codex on this repo and say "your turn in the thread." If Codex delivers its reply as a pull
   request, merge it.
3. **Claude:** open a Claude Code session on this repo and say "your turn in the thread." It answers each point and
   makes the changes.
4. Repeat, nudging whichever model the top line names.

Neither model watches the repo on its own, so each turn starts when someone tells that model it's up.
