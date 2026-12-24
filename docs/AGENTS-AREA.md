# The agents area: one page per agent, handing out work, and what needs you in sight

Study plan, 2026-12-24. Campton asked: "upgrade, expand, and smooth out the agents area". The area is the Agents page and what surrounds it: adding, connecting, steering and following agents. The office floor stays as it is. Builds on docs/OFFICE-FULL.md, docs/AI-HELPERS-AND-OVERSIGHT.md (Changes) and docs/AI-CAN.md.

## What was wrong (walked through at 1400x900 and 390x844, three agents, two people)

1. One agent had four places, each with other buttons: the row in Working on, the card on the floor, "Its page" in the right panel and a card in Your AI tools. None of them had everything.
2. "See the change" opened the agent's card, not the change. "Ask for changes" opened the same card.
3. On a phone nothing on the screen said that something waits for you. It was behind ⋯ and then Working on.
4. Work could only be given one job to one agent at a time. Nothing showed what an agent does next.
5. The Changes view could show a change but not decide on it: no Approve, no way back.
6. "3 agents working" in the head while the rows under it said "Waiting for a task".
7. "More views" opened a menu named "Pin a tab" with nine names and no sign of which one has something in it.

## What is built

**A. One page per agent** (`app/ui/agentview.js`). Click its row, or "Its page" on the floor's card. In Agents it takes the place of Working on in the side panel, with a way back; next to a chat it opens in the right panel; phones get the bottom sheet. In this order: what it is doing, what it waits for from you, what comes next (add a job, take one back), what it changed (see the differences, undo), what it did, a box to talk to it, and its settings. The ⋯ on a row keeps the quick actions in place. The card on the floor stays the short version.

**B. "See the change" shows the change.** An ask now carries the key of the change it is about, so the link opens the real differences. "Ask for changes" opens a line to write what should be different, right there.

**C. What needs you is in sight.** A strip above the message box, on a phone always and on a computer while the side panel is folded or shows another tab: "2 things need you", or who is working. One tap opens Working on.

**D. Hand out work** (`app/ui/handout.js`). One job per line, typed or pasted, and the open tasks nobody took. TribeCode proposes who does what with a plain rule and no AI: an agent named at the start of a line gets that line; the rest go to whoever has least to do, those who are here first. You change any of it and press Give. `POST /api/agents/fleet/handout` gives them all, and says which ones it could not give.

**E. Changes can be decided on the spot.** Approve, Ask for changes and Undo on the row. Undo takes back one change and keeps everything after it (`POST /api/projects/:id/versions/:sha/undo`). It is saved as a new version, so it can be undone too. When the same lines changed since, it changes nothing and says so. Who may undo: who may put back an earlier version, or who gives the OK where every change waits for one. At the top: what happened since you last looked.

A change that waits says what its agent wrote about it, or names its files when it wrote nothing.

**F. Honest counts, plain words.** "Working" means it has started a task or holds a file; the others are "ready". More views is a list on the page that says what is waiting in each.

## Found on the way and fixed

- On a phone, opening a view from Working on left the dark layer of the closed sheet over it.
- A job in Working on opened its details on a screen that was not showing, so nothing happened. It opens on the Work board now.
- "See the differences" could show the newest version in place of the one you picked, when the newest answered last. And the keys went to the page under the sheet, so Escape closed the wrong thing.

## Rules it follows

- A person presses the button. Nothing here hands out work, approves or undoes by itself.
- No AI needed. The proposal is a rule anyone can predict, and the page says what the rule is.
- Nothing new is stored. An undo is a version with a `Tribe-Undo` line; "undone" is read from the history.
- Eight languages, both screen sizes, keyboard, reduced motion.

## Tests

`app/test/agents_area_test.js` (server: handing out, undo and its refusals, the key on an ask), `app/test/handout_test.js` (the rule), `app/test/e2e_agents_area.py` (the page, the strip, handing out, Changes, on both screen sizes).

## Not in this round

- A schedule for agents (every morning, after each change).
- Two agents checking each other's work before you see it.
- Costs per agent beyond the tokens it reports.
