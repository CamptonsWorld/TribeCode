# Work board as a dashboard (Overview)

ORION asked (2026-12-14) for a friendlier Work board: easier to scan for what matters, easier to add to and to
understand, with less empty space. Mockup: https://claude.ai/artifact/VVYLLzw6Nb2cYbv2uTXo3H

## What was wrong
- One lane at a time: nine chips in a sideways-scrolling row hid everything but the lane you picked.
- "Our principles" was a four-line card that filled the first screen on every visit.
- Nothing said "you": a request waiting on your vote looked like every other row.
- Tall rows in a narrow column, and a different add box per lane.

## What it is now
- **Overview** is the first chip and the default lane (`tribecode.lane` remembers another pick).
- **Add anything**: one line. It guesses the kind from the words (`TribeLanesCore.guess`; plain words are a task) and
  shows the guess as the selected "Save as" pill. One tap picks another kind. Tasks go through `TribeTasks.create`,
  everything else through `POST /api/lanes/items`.
- **Counts**: need you, open tasks, being voted on, open bugs, finished this week. Each opens its lane.
- **Needs you**: request cards and open votes you have not voted on, changes waiting for your approval, bugs nobody
  (or you) has, plan changes a lead can accept, and tasks given to you. Longest waiting first, each with its real
  button (the same actions as the lane rows).
- **A card per lane** (Tasks with a to do / in progress / review / done bar, Requests, Bugs, Decisions, Plan, Ideas,
  Prompts, Lately, Storehouse): up to four dense rows, open items first, a + that sets the add line's kind, and a link
  to the full lane.
- The task board stays right under the Overview, so tasks are one scroll away and nothing that drove the board moved.
- Principles are one line (full text on hover; Edit as before).

## Files
`app/ui/lanes.js` (Overview section), `app/ui/lanes.css`, test in `app/test/work_board_test.js` (part 8).
