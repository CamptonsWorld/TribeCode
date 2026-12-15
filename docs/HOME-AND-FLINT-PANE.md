# Home, tribe dashboards and Flint's pane: study plan

Status: wave 1 shipped (PR 92), waves 2 and 3 in review   ·   Owner thread: TribeCode project, "Refresh TribeCode dashboards and Flint pane"

## The ask

Campton, 2026-12-15:

> Make sure that our home menu for the user also has messages and everything else necessary and their own agent's room
> and whatever else makes sense for the dashboard and things going on. Make it clear what the tasks are and do a
> freshening of the Tribe Code tribes dashboard to make them flow and have feel and a little bit of life to them without
> being overwhelming. And spruce up the main user's dashboard page as well, and Flint functionality as the right side
> pane across the entire app.

(The same message asked to fix sign-in on the desktop app and the jumping between Home and a tribe. Another thread
does those. This plan stays off the navigation code in `app.js` `show()` and `hub.js` `open()` until that fix lands.)

## What it's for

When you open TribeCode you should see, in one calm look, what needs you, what your friends are saying, what you are
working on, what your own AI helper is up to, and how each tribe is doing. When you go into a tribe its dashboard
should feel alive (who's here, what just changed, what's being worked on) without turning into a wall of cards. And
Flint should always be in the same place, the right side, with something useful to say about the screen you are on.

## What is there today (screenshots in `docs/screenshots/before-*.png`)

- **Right panel** (`#tour-room`): "Background helpers", a "Connect your AI" card, "Start a note", then a small Main |
  Flint chat squeezed at the bottom. On Home it also holds "AI Insights". Flint's tab is almost empty (just a box).
  When you are on Messages, the Main tab repeats the same chat you are looking at. Design Studio, Preview and the
  website designer have their own Flint (`.flint-mount`), so Flint lives in two kinds of places.
- **Home** (`hub.js`, `dashboard.js`, `homehub.js`): greeting, Right now, Messages, Your projects ("Jump back in").
  Good bones. Missing: your tasks, your helper, any sense of what is happening in each tribe.
- **Tribe dashboard** (`projects.js`, `dashband.js`, `flintdash.js`): preview band, Flint's card (Do this next, Living
  updates, Next step), Add files, Needs attention. "Connect your AI" shows up here, in the right panel and in Next step.
  No one is visible: you can't tell who is here or who is doing what.

## Gaps filled

- **No AI:** every section works with no AI. Flint's pane says which tier answered (§12 and §15 of
  DESIGN-PHILOSOPHY.md). With no AI, Flint still gives the screen's suggestions (they come from the app's own state).
- **Empty states:** a new person with one tribe and nothing done sees short, friendly first steps, not empty boxes.
- **Phones:** same order in one column. Flint's pane becomes a full-screen sheet from the flame button.
- **Reduced motion:** all life (arrivals, the fire, dots) stops; the screen reads the same without it.
- **Hide Flint:** the panel toggle stays and is remembered per device.
- **One home per thing:** Connect your AI shows in one place only (Flint's status line when there is no AI).
  Background helpers move to Agents. Notes move to Home's "Your notes" line and Flint's `/note`.

## Design

### 1. Flint is the right pane, everywhere

One pane, the full height of the right side, on every screen (Home, Messages, Dashboard, Files, Work board, Design
Studio, Preview, website designer). It replaces the stack in `#tour-room` and the separate `.flint-mount` copies.

- **Header (§15):** Flint's face, "Flint", one line saying where it thinks ("No AI · everything stays here",
  "On this computer · qwen3"). With no AI, the line ends with "Give Flint a brain", which opens the existing setup.
- **For this screen:** up to three small suggestions for where you are, each one click: on Home what needs you, on a
  tribe dashboard "do this next", on a file "Summarize it", on the Work board "Take the oldest open task".
  Dismissible. This is where AI Insights and the dashboard's Do this next go.
- **The conversation** fills the rest, with the one composer at the bottom ("Message Flint", `/` for commands).
- **Tabs Flint | Tribe chat | My AI** stay (sidechat.js), Flint first and the default. (The Tribe chat tab stays on
  Messages too: it holds the host's "Bring everyone to".)
- Design Studio, Preview and the website designer keep Flint's tools by giving the same pane a context, not a second
  Flint.

### 2. Your Home

Top to bottom, one hero:

1. **Greeting** (as now) with a one-line "today" under it: "2 things need you · Jen and Sam are online".
2. **Right now** (the hero, as now).
3. **Your tasks** (new): the tasks you took or were given, across all your tribes. Doing, then Up next, due ones first,
   five at most, each with its tribe's face and a tick to finish it. Under them one line: "4 open tasks nobody has
   taken" that opens the Work board. Server: `GET /api/hub/tasks`, like `/api/hub/inbox`.
4. **Messages** (as now, DMs and @mentions first, five at most, "All messages").
5. **Your helper's room** (new): your own AI helper (your connected Claude, else your office pet) in a tile with its
   portrait, what it is doing ("Working on: jump sound", "Waiting for your OK", "Resting"), its last line, and two
   buttons: Talk to it (opens the My AI tab in Flint's pane) and Give it a task. With no helper: one line and "Bring
   your helper".
6. **Your tribes** (replaces Jump back in): one row per tribe with its face, who is here now (small avatars with the
   online dot), one line of what last happened ("Jen changed the title screen · 5m") and the unread count.
7. **Today** (meetings and due dates, only when there are some).

### 3. Each tribe's dashboard

1. **Header:** face, name, the one sentence, and **here now**: the avatars of people online and helpers working
   (teal ring = working). Click one to see where they are.
2. **Preview band** (the hero, as now).
3. **The work, clear** (new): three short columns, Doing now · Up next · Done this week, each row with who has it.
   An untaken row has "Take it". "Open the Work board" under them.
4. **What's happening** (replaces Living updates): a calm feed of the last few changes, grouped by person, newest on
   top, five at most. New items arrive with a 4px fade in.
5. **Needs attention** (as now, slimmer). Add files moves into the Files row of the sidebar's drop target.
- Flint's card leaves the dashboard; its Do this next moves to Flint's pane.

### Life, without overwhelm

- Presence dots and the "working" teal ring update live.
- New feed items and finished tasks arrive with a short fade and 4px move (`--dur-*`, `--ease-out`), once.
- The tribe's campfire picture on Home flickers gently only while someone is online.
- Nothing pulses, bounces or counts up. Under reduced motion it all holds still.
- Flat matte, tokens only, one hero per screen (DESIGN-PHILOSOPHY.md §2).

## Waves

Each wave is one pull request into main with 1400x900 and 390x844 screenshots, a Playwright test and a line in
`package.json` `test`. Old tests that check removed bits (`e2e_dash_flint`, `e2e_dash_room`, `e2e_home_hub`,
`e2e_flint_dashboard`) get updated in the same wave.

- [x] **Wave 1, Flint's pane:** (`app/ui/flintpane.js` + `.css`, desktop only; phones keep the full-screen Flint) one right pane on every screen, header, For this screen, tabs Flint first,
  Background helpers to Agents, Connect your AI in one place. Test `e2e_flint_pane.py`.
- [x] **Wave 2, Home:** (`app/ui/homeplus.js` + `.css`, `server/hubtasks.js`) Your tasks (`/api/hub/tasks`) with a tick and Undo, Your helper's room, who is here now on each tribe. The today line is the greeting's chips that are already there.
  Tests `hub_tasks_test.js`, `e2e_home_v3.py`.
- [x] **Wave 3, Tribe dashboards:** (`app/ui/dashfresh.js` + `.css`, Test look only) here now, the work in three columns ("Who's on what"), What's happening, Flint's card moved out (its Do this next is in the pane's For this screen; the next setup step stays on the page).
  Test `e2e_dash_fresh.py`.

## Decisions

- 2026-12-15 (Claude, reading the ask): "their own agent's room" = a place on Home for your own AI helper. **Open:**
  Campton may have meant the Agents office room instead.
- 2026-12-15 Campton OK'd the plan as written ("Build it as planned"). Flint is the default tab in the pane (Tribe chat one click away). The current default is the chat.
- 2026-12-15 (with the plan): Background helpers move to Agents (above Working on) and notes to For this screen.
- 2026-12-15 (wave 1): Design Studio, Preview and the website designer keep their own Flint beside the work for now; the
  right pane is Flint on every other screen. Agents keeps the office's own side panel (Flint is in its box).
- 2026-12-15 (wave 2): "their own agent's room" stays a card on Home ("Your helper's room") with Talk to it and Give it a
  task; the Agents office keeps the whole team. Your own helper isn't listed again under Your AI helpers.
- 2026-12-15 (wave 3): Needs attention and Add files stay as they are for now. Recent changes and Up next are hidden
  under the Test look, since What's happening and Who's on what show the same. Done this week hides on phones while empty.
- 2026-12-15 (wave 2): tasks show once. Your tasks holds them; Right now keeps only late ones; Today keeps meetings.

## Proof

- Wave 1: `app/test/e2e_flint_pane.py` (header, no-AI line, For this screen per screen, tabs, fold, hide, helpers on
  Agents, phones and the old look unchanged). Screenshots `docs/screenshots/flint-pane-*-1400.png`.
- Wave 2: `app/test/hub_tasks_test.js` (mine, open, order, spectators), `app/test/e2e_home_v3.py` (tasks once, tick and
  Undo, helper's room with and without a helper, who is here, phones), `e2e_dashboard.py` updated. Screenshots
  `docs/screenshots/home-v3-*.png`.
- Wave 3: `app/test/e2e_dash_fresh.py` (Flint's card off the page and its next step in the pane, the three columns with
  who has each, Take it, here now, What's happening, a new task arrives live, phones one column). Screenshots
  `docs/screenshots/tribe-dash-fresh-*.png`. The older classic dashboard tests (`e2e_dash_flint`, `e2e_dash_room`,
  `e2e_dash_layout`, `e2e_dash_preview`, `e2e_home_parity`) were already failing on main before these waves.

Screenshots of each wave at 1400x900 and 390x844, the tests above, DESIGN-PHILOSOPHY.md §14 check in each PR.
Not checked yet on Campton's desktop app.
