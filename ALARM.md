# Bloom sets your alarm

A web app can't set the iPhone alarm. A Shortcut can (Clock's **Create Alarm**), so Bloom works out when you wake
and hands that time to a Shortcut. You make the Shortcut once.

## When Bloom says you wake

In this order (lib/goodnight.js `wakeFor`):

1. A wake-up on that morning's schedule: anything called wake up, get up, alarm, or Rise and Shine. Its start time.
2. Otherwise the morning's first timed thing, less your **minutes to get ready** (60 to start), or your **up-by time**
   if that is earlier.
3. Nothing on the morning and no up-by time: no alarm. The Shortcut leaves your alarms alone.

Say goodnight too late for the sleep you need, and that wake-up goes later first, as far as there's room before the
morning's first set thing (lib/morningFit.js `laterMorning`). The alarm gets the later time.

Goodnight comes eight and a half hours before the same time.

You'll find these in **How you're running → settings → Sleep & evenings**: Alarm Shortcut, Minutes to get ready, and a
line saying the next wake time.

## Make the Shortcut (iOS 17 or later)

In **Shortcuts**, tap **+**, name it **Bloom Alarm**, and add these actions:

1. **If** → Shortcut Input → *has any value*.
   - Inside it: **Set Variable** → name it `Wake`, set to Shortcut Input.
   - Under **Otherwise**: **Get Contents of URL** with your wake-time link (Settings → Connections → Location & phone signals,
     under More Shortcuts: *Copy the wake time link*), then **Set Variable** `Wake` to Contents of URL.
2. **If** → `Wake` → *is* → `none` → **Stop This Shortcut**.
3. **Find Alarms** (it may be listed as Find Alarm) → **Add Filter** → Label *is* `Bloom`.
4. **If** → Alarms → *has any value* → **Delete Alarms** → Alarms. This removes yesterday's Bloom alarm, and only that one.
5. **Create Alarm** → Time: the `Wake` variable, Label: `Bloom`. If the Time field won't take `Wake`, put
   **Get Dates from Input** (input: `Wake`) just before it and use its Dates.
6. Optional: **Run Shortcut** → your sleep Shortcut, if you use one, because Done at goodnight now opens this one instead.

Then in Bloom, type `Bloom Alarm` under **Alarm Shortcut**.

## How it runs

- **At goodnight**: Done opens Bloom Alarm with the wake time. No internet needed for this.
- **Any time**: **Set alarm now** in Sleep & evenings does the same.
- **With Bloom closed** (optional): Shortcuts → Automation → **Time of Day**, for example 10 PM daily → **Run
  Immediately** → Run Shortcut **Bloom Alarm**. Run this way, it has no input, so it asks the wake-time link. That needs
  a connection that reaches Bloom's server. The time it gets is the one Bloom last worked out while open; if that time
  has passed, it falls back to your up-by time, or `none`.

The wake-time link answers `7:30 AM` (or `none`) as plain text, and JSON with `&f=json`
(supabase/functions/wake-alarm).
