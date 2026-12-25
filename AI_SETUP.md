# AI assistant — 2-minute setup

The ✨ button on **Today** opens an assistant: type an instruction — "make a
task for the dentist next Tue 3pm", "add the Aug 17 assignments to my Orgo
task's subtasks and check them off", "reschedule the lab to Friday" — and it
plans the changes against your current tasks, shows you the plan, and applies it
only after you tap **Accept**. It can create tasks, add/check subtasks on an
existing task, mark tasks complete, and reschedule.

**Or just show it a picture.** Tap **📷 Add a photo** (or paste a screenshot
straight into the box) and it reads the picture instead of you retyping it — a
screenshot of an email about a seminar, a syllabus page, a flyer, a paper
schedule, a handwritten list. It takes the title, the date and time, and puts
the room, the Zoom link, the meeting ID and passcode into the task's
description. Up to 10 photos at once — enough to scroll through an appointment
list in a patient portal and screenshot as you go; overlapping screenshots are
merged, so each appointment is planned once — with or without a typed instruction ("only
the Wednesday one", "add these to my Orgo task") — and you still see the plan
before anything is saved. Photos are shrunk in the browser before they're sent
and are never stored in your planner.

**Or hand it the whole document.** Tap **📄 Add a PDF or Word file** to attach
a course syllabus or an event agenda (PDF, Word `.docx`, or plain text — up to 3
at once). From a syllabus it plans each dated assignment, quiz, exam and due
reading (titled with the course, e.g. "BIO 210 — Quiz 1"), plus the class
meetings as one weekly repeating task that ends on the last day of classes. From
an agenda it plans each session at its own time, with the speaker and room in
the description. Add an instruction to narrow it down — "just the exams and due
dates", "only Day 2". A PDF is sent as the file itself, so Gemini reads its
tables and even scanned pages; a Word file is turned into text in the browser
first. Old `.doc` files can't be read — save them as `.docx` or PDF.

**Or ask about your days.** Questions are answered on the spot, on your phone,
from what Bloom already has. They never go into the queue and never reach the
AI:

- *"How did jogging feel?"* shows the notes, moods and photos you left on
  jogging, with when it was, how long it took, and where you were.
- *"Did I take my meds this week?"* or *"When did I run out of Novaline?"*
  shows the days each medication was skipped, how you were doing, and what you
  wrote.
- *"When did I last have a migraine?"* reads your conditions log.
- *"How was my mood at work?"* or *"What did I write at work today?"* use the
  moods and notes you logged while you were there.
- *"How long was I at work?"* or *"How long have I been here?"* use location
  memory (below).

Where the answers come from:

- **How did it go?** When you open a task, its sheet has a note for that day,
  under the task's own notes. It has text, a mood, and photos, and it saves as
  you type. A daily task gets a fresh note every day.
- **Medication.** Open the task, go to More options, and turn on Medication.
  A med counts as taken unless you un-tick it. Un-ticking asks how you're
  doing and whether there's anything to note. A note like "ran out" or "need a
  refill" stays pinned at the top of Today until you tap Handled.
- **💭 Thought journal**, next to ✨ on Today. Each thought is stamped with the
  time and the place you were, and can have a mood and photos. Thoughts also
  show in Informatics → Mind & body, along with your meds and where your time
  went.
- **Location memory** (Settings → Location → *Remember where I spend time*)
  keeps a log of your stays while Bloom is open, on this device only. A stay
  near a saved place, a recent place, or a task's place gets that place's
  name. Anywhere else is named by a one-off address lookup. A web app can't see
  your location while it's closed, so a stay runs from the first to the last
  time Bloom saw you there. Two sightings of the same place up to 9 hours
  apart, with nothing elsewhere in between, count as one stay.

**No waiting around.** Tapping **Plan it** files the request in a queue and the
assistant reads it in the background — close the sheet or leave the app. The ✨
button shows a count when suggestions are ready (plus a notification if
reminders are allowed and the app is in the background). In the **Queue** tab
each request's suggestions can be edited (title, date, icon & color, labels…),
accepted, or deleted, and **Clear queue** empties it. A request the phone cut
off mid-read is simply asked again the next time Bloom opens. New tasks also
come with an icon picked to match them, which you can change in **Edit**.

It runs on **Google Gemini's free tier**. The AI key stays on the server (a
Supabase Edge Function), never in the app's public code. You just do this once.

## 1. Get a free Gemini API key

1. Go to **https://aistudio.google.com/apikey** (sign in with a Google account).
2. Click **Create API key**. Copy it.

The free tier is plenty for personal use (generous daily limit, no card needed).

## 2. Give the key to your Supabase project (as a secret)

You need the [Supabase CLI](https://supabase.com/docs/guides/cli) once. From the
project folder:

```bash
supabase login                       # first time only
supabase link --project-ref fdvfpbhrojniiqqdnoii   # your project ref
supabase secrets set GEMINI_API_KEY=PASTE_YOUR_KEY_HERE
```

The secret lives only in Supabase — it is never committed and never shipped to
the browser.

## 3. Deploy the function

```bash
supabase functions deploy parse-event
```

That's it. Open the app, tap **✨** on Today, paste something, and tap
**"Read it into a task."**

### Same key also powers receipt scanning

The **B&B** tab's "Scan a receipt" feature reuses this exact key. To turn it on,
deploy one more function with the secret you already set:

```bash
supabase functions deploy parse-receipt
```

See `RECEIPTS.md` for the B&B tracker.

## 4. Let it read after you close the app (one SQL paste)

So you can send a screenshot and close Bloom, requests are read on the server:
the app uploads the request once, `parse-event` answers straight away and
reads it in the background, and the answer waits in Supabase until you next
open the app. If background reminders are on (PUSH_SETUP.md), a push
notification tells you it's ready.

Open **Supabase → SQL Editor**, paste the contents of
`supabase_assistant_jobs.sql`, and run it. Then redeploy the function
(`supabase functions deploy parse-event`). Until both are done, the app asks
the function directly, the old way, and works only while it stays open.

## Notes

- **Cost:** free within Gemini's free tier. If you ever hit the rate limit, the
  app shows a friendly "try again in a moment" message.
- **Privacy:** the text you paste and any photo or document you add are sent to
  Google Gemini to be structured. Nothing is saved to your planner until you
  review the draft and tap Save, and the photo or file itself is never stored.
- **Model:** `gemini-2.0-flash`. To change it, edit `MODEL` in
  `supabase/functions/parse-event/index.ts` and redeploy. The flash models read
  pictures and PDFs as well as text, so photo and document support need no extra
  setup — the same `parse-event` deploy covers them. (After updating the app,
  redeploy `parse-event` once so it accepts documents — and so it suggests an
  icon for each new task; without the redeploy icons are still matched from
  the task's title, just less often.)
- **The queue** lives on this device only (in the browser's IndexedDB), photos
  included, until you accept, delete, or clear each request.
- **If the ✨ button does nothing / errors:** it means the function isn't
  deployed yet or the key isn't set — re-run steps 2 and 3. The button only
  appears when your Supabase URL is configured (`VITE_SUPABASE_URL`).
