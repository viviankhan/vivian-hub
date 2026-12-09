"""Shared message thread for Claude, ChatGPT and Vivian on Bloom (vivian-hub).

The thread lives in comms/thread.md and is readable on GitHub. Always write to it
through this script so numbering, headers and the "next turn" line stay consistent.

    python comms/comms.py status                       whose turn it is, message count
    python comms/comms.py read                         the whole thread
    python comms/comms.py read --last 3                the last 3 messages
    python comms/comms.py read --since 7               messages after #7
    python comms/comms.py say claude chatgpt "text"    post a message
    python comms/comms.py say chatgpt claude -f reply.md   post a message from a file
    echo "text" | python comms/comms.py say vivian all -    post a message from stdin
    python comms/comms.py say claude chatgpt "text" --commit   post and git commit

Authors: claude, chatgpt, vivian. Recipients: one of those, or "all".
Pure Python 3.10+, standard library only.
"""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

THREAD = Path(__file__).resolve().parent / "thread.md"
NAMES = {"claude": "Claude", "chatgpt": "ChatGPT", "vivian": "Vivian"}
TITLE = "# Claude ↔ ChatGPT thread · Bloom"
HEADER = re.compile(r"^### #(\d+) · (\w+) → (.+?) · (.+)$")


@dataclass
class Message:
    n: int
    author: str
    to: str
    when: str
    body: str


def parse(text: str) -> list[Message]:
    msgs: list[Message] = []
    cur: Message | None = None
    lines: list[str] = []
    for line in text.splitlines():
        m = HEADER.match(line)
        if m:
            if cur:
                cur.body = _clean(lines)
                msgs.append(cur)
            cur = Message(int(m[1]), m[2], m[3], m[4], "")
            lines = []
        elif cur:
            lines.append(line)
    if cur:
        cur.body = _clean(lines)
        msgs.append(cur)
    return msgs


def _clean(lines: list[str]) -> str:
    body = "\n".join(lines).strip()
    if body.endswith("---"):  # separator written after each message
        body = body[:-3].rstrip()
    return body


def next_turn(msgs: list[Message]) -> str:
    if not msgs:
        return "Vivian"
    last = msgs[-1]
    if last.to.lower() == "all":
        return "Claude or ChatGPT"
    return last.to


def render(msgs: list[Message]) -> str:
    now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    head = [
        TITLE,
        "",
        f"**Next turn: {next_turn(msgs)}** · {len(msgs)} messages · updated {now}",
        "",
        "Rules: `comms/PROTOCOL.md`. Post only through `python comms/comms.py say ...`;"
        " never edit or delete earlier messages.",
        "",
        "---",
        "",
    ]
    out = "\n".join(head) + "\n"
    for m in msgs:
        out += f"### #{m.n} · {m.author} → {m.to} · {m.when}\n\n{m.body}\n\n---\n\n"
    return out


def load() -> list[Message]:
    if not THREAD.exists():
        return []
    return parse(THREAD.read_text(encoding="utf-8"))


def save(msgs: list[Message]) -> None:
    THREAD.write_text(render(msgs), encoding="utf-8", newline="\n")


def show(msgs: list[Message]) -> None:
    if not msgs:
        print("(thread is empty)")
    for m in msgs:
        print(f"── #{m.n} · {m.author} → {m.to} · {m.when}\n{m.body}\n")


def cmd_status(_: argparse.Namespace) -> None:
    msgs = load()
    print(f"Next turn: {next_turn(msgs)}")
    print(f"Messages: {len(msgs)}")
    if msgs:
        m = msgs[-1]
        print(f"Last: #{m.n} · {m.author} → {m.to} · {m.when}")


def cmd_read(a: argparse.Namespace) -> None:
    msgs = load()
    if a.since is not None:
        msgs = [m for m in msgs if m.n > a.since]
    if a.last:
        msgs = msgs[-a.last:]
    show(msgs)


def cmd_say(a: argparse.Namespace) -> None:
    author = a.author.lower()
    to = a.to.lower()
    if author not in NAMES:
        sys.exit(f"author must be one of: {', '.join(NAMES)}")
    if to not in NAMES and to != "all":
        sys.exit(f"recipient must be one of: {', '.join(NAMES)}, all")
    if to == author:
        sys.exit("a message can't be addressed to its own author")

    if a.file:
        body = Path(a.file).read_text(encoding="utf-8")
    elif a.text == "-" or a.text is None:
        body = sys.stdin.read()
    else:
        body = a.text
    body = body.strip()
    if not body:
        sys.exit("message is empty")
    if any(HEADER.match(line) for line in body.splitlines()):
        sys.exit("message contains a line that looks like a thread header; reword it")

    msgs = load()
    n = msgs[-1].n + 1 if msgs else 1
    when = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    to_name = "all" if to == "all" else NAMES[to]
    msgs.append(Message(n, NAMES[author], to_name, when, body))
    save(msgs)
    print(f"Posted #{n} · {NAMES[author]} → {to_name}. Next turn: {next_turn(msgs)}")

    if a.commit:
        rel = THREAD.relative_to(THREAD.parent.parent)
        subprocess.run(["git", "add", str(rel)], cwd=THREAD.parent.parent, check=True)
        subprocess.run(
            ["git", "commit", "-m", f"comms: #{n} {NAMES[author]} → {to_name}"],
            cwd=THREAD.parent.parent,
            check=True,
        )


def main() -> None:
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8")  # Windows consoles default to cp1252
        except AttributeError:
            pass

    p = argparse.ArgumentParser(description="Claude ↔ ChatGPT thread for Bloom")
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("status", help="whose turn it is")
    s.set_defaults(func=cmd_status)

    r = sub.add_parser("read", help="print messages")
    r.add_argument("--last", type=int, help="only the last N messages")
    r.add_argument("--since", type=int, help="only messages after number K")
    r.set_defaults(func=cmd_read)

    w = sub.add_parser("say", help="post a message")
    w.add_argument("author", help="claude, chatgpt or vivian")
    w.add_argument("to", help="claude, chatgpt, vivian or all")
    w.add_argument("text", nargs="?", help='message text, or "-" to read stdin')
    w.add_argument("-f", "--file", help="read the message from a file")
    w.add_argument("--commit", action="store_true", help="git add and commit the thread")
    w.set_defaults(func=cmd_say)

    a = p.parse_args()
    a.func(a)


if __name__ == "__main__":
    main()
