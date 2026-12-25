# Take it: claiming work and handing it to an AI

ORION asked (2026-12-14) for an easy way to claim a fix and send it to your own AI, or say you're doing it by hand.
Plan doc: https://claude.ai/artifact/LKLprUkif6p41f9yD8EA7L · mockups (Flow, TakeIt artboards): https://claude.ai/artifact/VVYLLzw6Nb2cYbv2uTXo3H.
ORION said "do it" without answering the plan's four questions, so these defaults were picked (each is easy to change):

| Question | Picked |
| --- | --- |
| Can AI work skip Review? | No. AI work always stops at Review; a person checks it. |
| Show "Send to my AI" without an AI? | Yes, turned off, with a "Connect your AI" link under it. |
| When is a quiet AI card nudged? | After 2 hours with no news (`NUDGE_MS` in `takeit-core.js`). |
| Steps 1 and 2 only, or the one-line board too? | Steps 1 and 2 now (tasks and bugs, Send to my AI). Requests and ideas get Take it once they become tasks. The one-line board (Inbox → Ready → Doing → Review → Done) waits for ORION's look. |

## What it does
Every open task and bug with nobody on it shows one button, **Take it**: on the task board (it replaces Assign and
Claim), in the Work board lanes, on the Overview and in Needs you. It opens a sheet with the ways to do the work:

1. **I'll do it myself.** Yours, by hand. The card says "You · by hand".
2. **Send to my AI** (named, e.g. "Send to Pixel"). Your AI is assigned; the brief lands in your private thread with it
   (server/agentyoke.js), which it reads with `my_inbox`. It posts notes with `work_update` and finishes with
   `work_done`, which moves the task to Review and tells you. The card says "Your AI · Pixel: <its last note>".
3. **Copy for any AI.** Yours; the sheet shows and copies a ready brief (title, notes, steps, labels, the principles,
   and "reply with Done"). The card says "You · with an AI" and the row's button is **Done**.
4. **Ask the tribe's AI** (a quieter link): an open Ask an agent hand-off (server/coord.js). The card says "Waiting for
   a tribe AI" until one takes it, then "Flint · tribe AI".
5. **Give it to someone** (a quieter link): the old Assign menu. Leads still assign; the server decides who may.

**Hand back** sits on any card you hold (yours or your AI's). It asks for an optional reason, tells your AI to stop,
closes a tribe ask, and puts the task back as open with "Handed back by Camp: <reason>". A lead may hand back anyone's.

**Needs you** gets a row when your AI finishes ("Pixel finished · check it", with Check it) and when an AI card has had
no news for 2 hours ("No news from Pixel", with Take back next to Done).

A bug is taken through its task (`POST /api/bugs/<id>/task`), so it reaches Review the same way and the bug follows
its task (`bugs.onTask` copies the task's person onto the bug).

## Data
`task.took = { how: 'me' | 'ai' | 'copy' | 'tribe', by, at, agent?, handoff?, last?, doneAt? }`,
`task.progress = [{ at, by, text }]` (last 10), `task.handedBack = { by, byName, at, reason? }`. Under a council a
take also sets `claimed`, and the claim limit applies.

## API
- `POST /api/tasks/<id>/take { how, agent? }` → `{ task, brief? }` (brief for `copy`)
- `POST /api/tasks/<id>/handback { reason? }` → `{ task }`
- MCP `work_update { id, note }`, `work_done { id, note }` (only the AI that has the task)

## Files
`app/ui/takeit-core.js` (the brief, the card line, the nudge, what changes in the task; shared with the server),
`app/ui/takeit.js` + `.css` (sheet, chip, Hand back), `server/takeit.js`, hooks in `app/ui/tasks.js` and `app/ui/lanes.js`.
A tribe that lives in a browser answers the same calls (`app/ui/offline.js`); there is nobody else in it, so the sheet
leaves out the two quieter links.
Tests: `app/test/take_it_test.js` (TAKEIT_SHOTS=<folder> saves screenshots), `app/test/e2e_solo_tasks.py` (in a browser).
