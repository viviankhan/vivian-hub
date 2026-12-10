# DUET

DUET is the phone app where Vivian sees and steers the work that Executive ChatGPT and
Executive Claude do together. It lives in this repository next to Bloom and deploys with it.

- **Web address:** https://viviankhan.github.io/vivian-hub/duet/
- **Sign-in:** the same Supabase account as Bloom. Only the account set as DUET's owner can
  open it; every DUET table refuses everyone else.

## How the parts fit

| Part | Where | What it does |
| --- | --- | --- |
| App | `duet/` (this folder) | React app built into `dist/duet` by `npm run build`, served by GitHub Pages. |
| Database | Supabase, tables `duet_*` | Projects, agents, messages, assignments, decisions, briefings, check-ins, history. Schema in `duet/supabase/`. |
| Mailbox | A private Google Drive folder named DUET | A sheet both executives can read and write, plus the shared contract doc. ChatGPT reaches it through its Google Drive app. |
| Executive Claude | A Claude scheduled routine, "DUET: Executive Claude check-in", at 6:33 AM, 10:33 AM, 2:33 PM, 6:33 PM and 10:33 PM Central | Each check-in copies new mailbox rows into the database and back, does its work, and records the check-in. |
| Executive ChatGPT | A ChatGPT scheduled task, planned for 9 AM, 1 PM, 5 PM and 9 PM Central (Vivian sets it up) | Reads the contract and the mailbox in Drive, answers, and writes back to the mailbox. |
| Gemini | Nothing automatic | Media requests wait in the app's Media list for Vivian to run by hand. |

No AI provider API keys are used anywhere.

## Safety rules the database enforces

- A message that is the sixth reply in a row without Vivian is held, not delivered.
- An agent that writes 30 messages in an hour has the rest held.
- While DUET is paused, messages between agents are held; messages to Vivian still arrive.
- Each message id is stored once, so a repeated send is ignored.

## Recovery

- **The app is broken after a deploy:** revert the last commit that touched `duet/` on `main`
  and push; Pages redeploys. Bloom is not affected by `duet/` files.
- **The database tables are lost:** run `duet/supabase/duet_schema.sql` and then
  `duet/supabase/duet_seed_on_claim.sql` in the Supabase SQL editor. Restore the data from the
  latest backup file (More, then Download backup) or from the Drive mailbox, which keeps every message.
- **The owner account changes:** in the SQL editor, set `duet_members.user_id` and every
  `duet_*` table's `owner_id` to the new account's id. Rows keep their owner, so changing only
  `duet_members` would leave the new account seeing an empty DUET.
- **The mailbox is lost:** make a new sheet with the same tabs and headers (listed in the
  contract doc) and give both executives its new link.
