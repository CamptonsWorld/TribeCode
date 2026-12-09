# Work board: every chip true, and the board as the project's storehouse

Study plan (CAMPTON_PHILOSOPHY.md §12), written before the build. A Fable pass: an honest look at what is there, a plan
in waves, then the build. Status of each wave is at the bottom and is kept current.

## What Campton asked (2026-12-09)

> "Some of these buttons not working to their truth. Do a fable pass to make them all function with the simple UI. It
> should be a complete version management, iteration management, project warehouse, storehouse. So update tribe code
> fundamentally with a fable pass."

His screenshot was the Work board's row of chips: All, Tasks, Requests, Ideas, Prompts, Plan, Bugs, Decisions.

Two things are asked for:

1. Each chip must show what its name says, from the real data, and each button on a row must do what its label says.
2. The Work board should also be the place where the project's history is kept: versions, iterations, and everything
   the project has made and decided, with a way to look back and to go back.

The look stays as it is: the principles card, one row of chips, one calm list.

## Where the code is

| Part | File |
|---|---|
| The chips and the list | `app/ui/lanes.js`, `app/ui/lanes.css`, `app/ui/lanes-core.js` (word rules for Save to board) |
| What each lane reads | `server/lanes.js` (`GET /api/lanes`), wired in `server/index.js` |
| Tasks | `app/ui/tasks.js`, `tasks/*.md` |
| Request cards in chat | `server/votes.js` (a vote with `request`), drawn by `app/ui/votes.js` |
| Changes waiting to be added | `server/living.js`, `app/ui/requests.js` |
| Ideas | `server/suggest.js` (the suggestion queue), `server/board.js` (proposals) |
| Plan | `VISION.md`, `milestones.json` (`server/board.js`), plan updates in `.tribe/lanes/<pid>.json` |
| Bugs | `server/bugs.js`, `bugs/*.md` |
| Decisions | `decisions/*.md`, written by `/decide`, closed votes, approved proposals and the Work board |
| Versions | `server/versions.js`, `app/ui/versions.js` (History: see, compare, restore, name, download) |

## Assessment: what each chip did before this pass

Checked by reading the code and by running a tribe with one of everything in it (a request card asked by a friend and
released, a second card still open, a poll, a `/decide`, a task, a bug, an idea, a prompt, a plan change, a saved ask).
The live UCPS tribe was read too: all of its lanes were empty.

| Chip | What it showed | True? | What was wrong, and why |
|---|---|---|---|
| All | Every lane's rows in one list, newest first | Partly | Request cards from chat were missing (see Requests). Decisions carry only a date, so a decision made a minute ago said "15h ago" and sorted below older things. |
| Tasks | The task board (not done tasks counted on the chip) | Yes | Nothing wrong. Open from the All list goes to the task. |
| Requests | Changes waiting to be added to the main version, and asks saved from chat | No | The request cards people make in Messages ("@flint make the title gold", voted on, worked on, released) were never read: `server/lanes.js` only looked at `living.js` waiting changes and its own saved asks. With an open card in chat the lane said "Nothing is waiting to be added." There was no way to add a request here. "Ask someone" on a saved ask opened an empty "Ask someone to change something" sheet that did not carry the ask, and with nobody else in the tribe it only said "Invite a friend first". |
| Ideas | The suggestion queue and open proposals | Partly | "Make a task" made the task and left the idea in the list, so a second press made a second task. On a proposal the same button skipped the vote the proposal was waiting for. |
| Prompts | Saved prompts with a use count | Yes | Use copies the text and counts the use. |
| Plan | Only proposed changes to the plan | No | The plan itself (`VISION.md`) and the milestones were never shown. With a plan written and nothing proposed the lane said "No plan changes waiting." and looked empty. |
| Bugs | Open bugs | Partly | "I'll fix it" took the bug, and then the row had no button at all: no way to say it was fixed. Fixed bugs left without a trace. |
| Decisions | Files in `decisions/` | Partly | A decided vote lost its result: "Approved:" was cut from the title, "Not yet: ..." was left in, and a poll read backwards ("Yes: Should the lobby be red?"). Votes posted by Flint showed "someone" as the person. No "See in chat" for a vote (the file stores `vote`, the lane looked for `msg`). Votes still open were not shown anywhere on the board. Times were wrong (date only). |

Smaller things found on the way:

- The row's "..." button opened nothing when no menu item applied (a watcher, or an item already flagged).
- The board did not redraw when a vote in chat changed, because it did not listen for chat updates.
- The "why" box under Plan and the prompt box under Prompts were 220px tall in a code font: a global `textarea.input`
  rule from another feature reached them.

## Plan

### Wave 1: every chip truthful and working, same simple UI

| Chip | After |
|---|---|
| All | Everything below in one list by real time, request cards included. |
| Tasks | Unchanged. |
| Requests | Three kinds in one list, each row saying its stage: request cards from the project's chat (Voting with the count and Approve / Not yet, Being worked on with Open task, Released with See it, Not yet), changes waiting to be added (as before), and saved asks (Make a task). A short form adds an ask. The empty text is only shown when all three are empty. |
| Ideas | Make a task takes the idea off the list (it is answered "yes" in the suggestion queue). A proposal gets Vote, which opens it on the Approval board. |
| Prompts | Unchanged. |
| Plan | "The plan" card on top: the first lines of `VISION.md`, then the milestones with how many of their tasks are done. Under it, proposed changes with Accept and Decline, then the ones already decided. |
| Bugs | Severity on the row. After "I'll fix it", the person on it (or a lead) gets Fixed. Recently fixed bugs stay listed under the open ones. |
| Decisions | The result on every row (Approved, Not yet, the winning option, the counts), who decided or asked, the real time, and See in chat for votes. Votes still open are listed first with "Vote in chat". Approved proposals say their milestone. |

Server: `GET /api/lanes` gains `lanes.requests`, `lanes.voting`, `lanes.fixed`, richer `lanes.decisions`, and `plan`
(`{ goal, milestones }`). No new store. Request cards are read with `votes.list()` from the project's main channel.

### Wave 2: the storehouse (versions, iterations, everything kept)

One more chip at the end of the row, **Storehouse**, in the same list look. It reads what already exists and adds two
small records. Nothing is copied.

1. **Version entries.** Each released request is a version of the project: Version 1, Version 2, in the order they
   were released. An entry says what changed (the request, and the files where a history exists), who asked, who
   approved, who built it, when, and the saved version it points to. The link to the saved version is recorded at the
   moment of release (`.tribe/lanes/<pid>.json` `releases`), from the project's own history (`server/versions.js`).
2. **Iterations.** Work is grouped over time. The stretch since the last close is "Now". A lead presses
   "Close this iteration", gives it a name, and the newest saved version gets that name in History (the existing
   `tag`), so the project can be put back to "the end of Iteration 2". The last close can be undone.
3. **The warehouse view.** Under each iteration: its versions, decisions, finished tasks, fixed bugs, plan changes and
   milestones, and how many times the files were saved. One line of totals on top.
4. **Look back and go back.** A version entry with a saved version opens History (`TribeVersions`) on that version,
   where see, compare, restore (always as a new version) and download already live. No second restore is built.

Server: `server/storehouse.js`, `GET /api/lanes/storehouse`, `POST /api/lanes/storehouse/iterations`,
`DELETE /api/lanes/storehouse/iterations/last`. UI: `app/ui/storehouse.js` + `.css` (`window.TribeStorehouse`), mounted
by `lanes.js`.

### Later waves (not in this pass)

- Request cards from channels other than the project's main one.
- A version entry for work that did not start as a request (a task done by hand, a merged change request).
- Search and filters inside the storehouse, and an export of it as one document.
- Renaming an iteration, and planning the next one (goals up front).
- Phone polish beyond the shared list (the chips and rows already work at 390px).

## Rules followed

Plain browser JS and CSS, tokens only, flat matte, stroke icons, 36px targets, no banned words in the UI, works with no
AI, nothing duplicated (History stays the one place to restore). `docs/DESIGN-PHILOSOPHY.md` §14 was run before finishing.

## Status (2026-12-09)

- **Wave 1: built.** Every chip reads the real thing and every row button does what it says. Requests has the
  request cards from the project's chat with their stage and the real vote; Decisions has results, counts, the person,
  the real time, the way back to chat and the votes still open; Plan shows the plan above its proposed changes; Bugs
  has Fixed and keeps fixed bugs; an idea or a saved ask that becomes a task leaves its lane; a proposal gets Vote.
  A row with nothing in its "more" menu has no "more" button. The board redraws when a vote changes in chat.
- **Wave 2: built, first cut.** The Storehouse chip: totals, iterations (the open one and the closed ones), version
  entries for released requests (who asked, who approved, who built it, files changed, the saved version), decisions,
  finished tasks, fixed bugs, plan changes and milestones under each iteration. "See what changed" opens History on
  that version (`TribeVersions.open(pid, { sha })`), where restore already lives. A lead closes an iteration with a
  name (the newest saved version gets that name in History unless a person already named it) and can undo the last
  close. The approval of a released request is part of its version entry, not a second decision row.
- **Honest limits of this cut.**
  - The saved version of a release is read a few seconds after the request is released (saves land a little late).
    Requests released before this change have no recorded version; the storehouse then uses the newest save made
    between approval and release, and says "No saved version" when there is none.
  - A project with no folder has no file history. The storehouse says so and still keeps everything else.
  - Only the project's main channel is read for request cards and votes.
  - With nine chips the row scrolls inside itself when the column is narrow (it already did with eight at 1400px with
    the right panel open). The chips were not made smaller.
- **Left for later:** the list under "Later waves" above.

Test: `app/test/work_board_test.js` (Requests through Released, Decisions, Plan, Bugs, Ideas, Prompts, All, the
Storehouse with close and undo, and the phone at 390px). `app/test/e2e_board.py` expects nine chips.

Design check (`docs/DESIGN-PHILOSOPHY.md` §14): tokens only, no shadow, glow, blur or gradient; stroke icons; looked
at 1400x900 and 390x844 screenshots, targets 36px or more, reduced motion respected (one chevron turn); plain words and
none of the banned ones; nothing needs AI; no secret shown; restore stays in History (one way to do it); test and
`package.json` line added; this plan kept current.
