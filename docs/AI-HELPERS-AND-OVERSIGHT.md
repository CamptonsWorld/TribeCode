# AI helpers, connected with no terminal, and one board to watch them: study plan

Status: waves 1 to 9 built; the open items are 3b, 5c, 6b, 7b, 8b and "Later" below   ·   Owner thread: [Connect AI helpers seamlessly with oversight](https://claude.ai/code/project/chan_01J8GBq8kRvazsqEed42GjqY?thread=cmsg_01J8GBq8kRvazsqEed42GjqYPyhvmYcosMKY5nJjd7sqhf)

## The ask

Campton, 2026-12-16:

> Yes, add no terminal for connecting Claude Code. Create clever ways for it to seamlessly integrate. Power Flint with
> the brain as the default option, but allow a person to create their own individual personality and brain with a
> living.md document on Tribe Code for agents to understand the software ins and outs and ability to control every
> aspect, as well as the understanding of the process to connect GitHub, publishing to repos, and then anyone within
> the tribe able to pull that or fetch that onto their computer and save a local version, as well as open a branch on
> the main GitHub repo of the tribe, and an oversight management system of all of the AIs and individual AI to keep
> track of the changes and differences, and an easy, intuitive way to navigate between all of these changes and
> understand. Do a complete analysis of our educational, README, and doc aspects, and coalesce it at the end

Read as six parts:

| Part | In short |
|---|---|
| A | Connect Claude Code (and the other AIs) with no terminal, and make it feel built in |
| B | Flint thinks with the built-in brain by default. Anyone can make their own helper with its own personality and brain |
| C | A `LIVING.md` that teaches any AI the whole of TribeCode, how to control each part, and the GitHub flow |
| D | The GitHub flow for every member: publish, get a copy on your own computer, open your own branch on the tribe's repo |
| E | One board for all AIs and each AI: what changed, what differs, easy to move through |
| F | A full check of the lessons, README and docs, merged into one clear set at the end |

## What it's for

A person who has never opened a terminal brings their AI into the tribe with one click, gives Flint or their own
helper a brain and a personality, and can always answer three questions: what can my AI do here, what did the AIs
change, and where is our code. The AI can answer the first one itself, because one page teaches it the whole system.

## Research

### What is already there (read on main at v0.54.1, 2026-12-16)

Most of this exists in pieces. The work is joining it up and filling the real holes.

| Part | Already there | The hole |
|---|---|---|
| A | Invite sheet with twelve tools, a key per AI, your access and never more, three trust levels (`server/inviteagent.js`, `agentshub.js`). Claude Desktop one-file install. A bridge that reads its key from a file, never the command line (`server/mcpbridge.js`). A Claude Code plugin (`claude-plugin/`) | Claude Code still needs a command typed in a terminal. Nothing sets it up for the person |
| B | Flint's four tiers (`docs/FLINT-TIERS.md`). The small word model ships with the app. "Flint's brain" sheet: in this browser, this computer, your key, none (`app/ui/brainpick.js`, `server/llm.js`). AI profiles: name, picture, colour, role (`server/agentprof.js`) | A new tribe starts Flint in basic mode. A helper is always an outside app: nobody can make one that lives in the tribe with its own personality and brain |
| C | `docs/ai/AGENTS.md` (first five minutes), `TOOLS.md`, design guides, `get_guide`, `learn_tribecode`, the project brief | No one page covers every part of the app. Nothing checks that each part has a tool. The GitHub flow is not in it |
| D | Connect GitHub in one click, backup after each save, friends added to the tribe's repos at once (`ghcollab.js`), each person's own line `people/<name>`, send as a pull request (`sync.js`, `living.js`) | A friend has no "put a copy on my computer". A person's line stays inside the tribe and never shows on GitHub as a branch |
| E | Agents page: rows per AI, what waits for an OK, hand-offs, conflicts (`agentsdash.js`, `fleet.js`, `coord.js`). Every save is a version with a name on it, and an AI is written as "Scout (Maya's AI)" | No view of what the AIs changed over time, no per-AI history, no way to compare an AI's work with the main version |
| F | 170 docs in `docs/`, 36 guide pages, 65 quick guides, 5 lesson tracks, 65 skills lessons, the site's Learn page, a 35 KB README | `DOCS-INDEX.md` was last fully sorted in November. Many plans are finished and still read as open |

### Claude Code, checked against its docs (code.claude.com/docs/en/mcp, read 2026-12-16)

- It keeps its servers in three places: for one project (`.mcp.json`, asks the person first), for the person
  (`~/.claude.json`), or local. A program can add one with `claude mcp add` or `claude mcp add-json`.
- A server can be a program it starts (stdio) with `--scope user`. Our bridge is that program, and it reads the key
  from `~/.tribecode/tribe.json`. So TribeCode can add itself with no key on any command line.
- A server may push messages into a running session ("channels"). That is the door to "your AI wakes when someone
  @mentions it". It is new, so it gets its own small test before we lean on it.
- There is no link that installs a server into Claude Code in one click. Not found in the docs.
- Cursor and VS Code both have install links. A tutorial gives the shapes, but Cursor's own page could not be read
  today, so wave 3 checks the real pages before it builds.

### What the other thread is building (do not redo)

"Build the user journey fixes" owns: Connect your AI never dead-ends, Flint says "I don't know" with a glossary and
"Ask your AI", the "What your AI can do here" card with awake or asleep, the "GitHub in plain words" lesson, Where is
my stuff with Download as zip, and the "say hello" test. This plan builds on those and names them where they meet.

## Gaps filled

### A. Connect with no terminal

Four ways, best first. The sheet shows the one that fits and keeps the command under "Or do it by hand".

1. **Connect it for me.** When the tribe runs on this computer and Claude Code is installed here, one button. The
   tribe runs the same line the person would have pasted, so the key ends up where Claude Code keeps it. Only
   offered to a person sitting at that computer. Remove takes the key away.
2. **Tell your AI.** A sentence to paste into the AI's own chat box, not a terminal: "Join my tribe with code
   KM4-P7Q". The code works once and for ten minutes, so the real key is never pasted anywhere. The AI does the
   setup itself. Works for Claude Code, Codex, Gemini CLI and any AI that can run a command.
3. **A file to double-click.** For a friend whose tribe is on someone else's computer or in the cloud. It carries a
   one-time code, not the key. We say plainly that Windows will ask "are you sure" for a downloaded file.
4. **One-click links** for Cursor and VS Code, after their docs are checked.

Feeling built in:

- The tribe notices Claude Code on this computer and offers "Claude Code is here. Connect it" on Home once.
- The AI's row says awake or asleep (the other thread's card) and "Open Claude Code to wake it".
- Later: wake on @mention through channels, if the test holds.

Not doing: writing the key into the project's `.mcp.json`. A key in a project folder ends up on GitHub.

### B. Flint's brain, and a helper of your own

- **Default brain.** Today a new tribe leaves Flint with no model. New order, picked by itself: the tribe's brain if
  the host set one, else the built-in model in this browser when the device can run it, else Flint's small word
  model. The built-in model is about 500 MB, so Flint asks once ("Give me a brain. 500 MB, one time, stays on this
  device") and waits on a metered or slow connection. Every answer still says which brain answered.
- **Make a helper.** A helper that lives in the tribe, beside Flint. Four steps, the same sheet as inviting an AI:
  its name and picture, its personality, its brain, what it may do.
  - Personality: a few plain sentences and tone choices (calm, playful, blunt, teacher). Kept as one small text the
    person can read and edit. A linked AI such as Claude Code can wear the same personality.
  - Brain: built in (this browser), this computer, the tribe's brain, your own key, or a linked AI app.
  - Rules: the same as any AI here. It is yours, it has your access and never more, the three trust levels, pause
    and remove. It cannot be called Flint. It proposes and a person presses the button.
  - Honest limits: a helper on the browser brain is awake only while its person has the app open.

### C. LIVING.md

One page for AIs, at the top of everything they read.

- Chapters: what TribeCode is, joining, every part of the app with the tools that control it, what an AI may and may
  not do, the GitHub flow (connect, publish, get a copy, your own branch, ask to bring it in), personalities, the
  oversight board, what is new.
- **It stays alive by being built, not typed.** The tool chapter is made from the tribe's real tool list by a
  script, and a test fails when the page is behind the code. "What is new" comes from the CHANGELOG.
- **A coverage table.** Every part of the app, and whether an AI can control it. Empty rows are the to-do list for
  "control every aspect", filled over later waves.
- Reached three ways: `get_guide("living")` inside a tribe (with a live part: this tribe's projects, rules and who is
  here), a plain address on every tribe, and tribecode.org. No secrets in any of them.
- `docs/ai/AGENTS.md` becomes its first chapter, so there is still one guide, not two.

### D. GitHub for every member

| Step | Today | Added |
|---|---|---|
| Connect | One click | nothing |
| Publish | Backup after each save, or Send as a pull request | nothing |
| A copy on my computer | Host only | **Get a copy on this computer** for every member: pick a folder in the desktop app and it brings the project down with that member's own GitHub link. In the browser: Open in GitHub Desktop, or Download as zip (the other thread's) |
| Keep it fresh | Get the latest | the same button, shown on the local copy |
| My own branch | A private line inside the tribe | **Put my line on GitHub**: `people/<name>` becomes a real branch on the tribe's repo |
| Ask to bring it in | An OK card inside the tribe | the same card also opens a pull request on GitHub, and closes with it |

Words in the app stay plain (copy, send, bring in). The real GitHub words show in Intermediate mode and in the
other thread's lesson.

### E. The oversight board

It grows out of the Agents page as a view called **Changes**. No second home.

- **All AIs.** One timeline, newest first: who, whose AI, which project, what changed (files, a design, tasks,
  messages), and its state: went in, waiting for an OK, sent back, undone. Filters: waiting, today, a project.
- **One AI.** The same timeline for that helper, with its brain, personality, trust level, awake or asleep, and
  totals for the week.
- **Differences.** Any change opens side by side with the main version. Two AIs' work on the same file opens as a
  three-way view. Each change has Undo, since every save is already a version.
- **Moving through it.** A list of helpers on the left (All first), arrows or J and K to step through changes, a
  "new since you last looked" line, and a link from any chat message or task to the change it caused.
- It reads what the tribe already records (versions, OK cards, the private thread's activity lines). It adds no
  second store. A phone gets one column and the same filters.

### F. Lessons, README and docs

Done last, so the docs describe the finished thing.

1. A table of every doc, guide page, quick guide and lesson: keep, merge, update, or move to the archive.
2. Then the merge: a shorter README, a fresh index made by a script, finished plans archived, guide pages and
   Flint's answers updated for A to E, one new lesson track "Your AI in the tribe".

## Design

Follows `docs/DESIGN-PHILOSOPHY.md`: flat matte, tokens only, one hero per screen, plain words, works with no AI,
says who answered, a phone layout in the same change. Sketches come with each wave's pull request.

## Waves

Each wave is one small pull request with its own test.

- [x] 0. This plan (PR 100).
- [x] 1. `LIVING.md`: `docs/ai/LIVING.md`, its parts list `docs/ai/living-areas.json`, built by `scripts/dev/ai-guides.js`, served by `get_guide("living")`, `<tribe>/living.md` and tribecode.org/living.md. Test: `app/test/living_test.js`. The live part about this tribe was left out: `tribe_overview` already gives it.
- [x] 2. Connect it for me and Tell your AI: `server/aiconnect.js`, `POST /api/invite-agent/for-me` and `/code`, `POST /join-ai/<code>`, the two cards above the steps in `app/ui/inviteagent.js`. Tests: `app/test/aiconnect_test.js`, `app/test/e2e_ai_connect.py`. Changed from the plan: Connect it for me runs the same `claude mcp add` line a person would paste (through the bridge would need Node on the person's computer, and the desktop app does not bring one). The "say hello" test was already there: the sheet turns to "joined" on the helper's first call and its first-day list starts with "It said hello".
- [x] 3. A file to double-click, and one click for VS Code. **A file to double-click** shows for Claude Code on a Windows computer: `Connect Claude Code.cmd` holds a one-time code (never the key), swaps it at `/join-ai/<code>` and runs the one line that comes back (`server/aiconnect.js` `fileFor`, `POST /api/invite-agent/file`). **Add to VS Code** is VS Code's own link, `vscode:mcp/install?<the server as JSON>`, read in its docs on 2026-12-16 (microsoft/vscode-docs, `api/extension-guides/ai/mcp.md`). Only the address rides in it; VS Code then signs in on TribeCode's approval page, so no key is ever in a link. Tests: `app/test/aiconnect_test.js`, `app/test/e2e_connect_file.py`.
- [ ] 3b. Still open: Cursor's link. Its docs page (cursor.com/docs/mcp/install-links) could not be read on 2026-12-16 (it sent the reader to another site), so nothing was built from a tutorial's guess. A Mac file: a downloaded file cannot be double-clicked there without a terminal step, so a Mac keeps Tell your AI.
- [x] 4. Flint's default brain: with nothing picked he uses the tribe's brain, else the built-in model once the device has it, and asks once before the download (`app/ui/brainpick.js` `picked()`, `offer()`, `give()`, `later()`; `app/ui/flint.js` `offerBrain`). Test: `app/test/e2e_flint_default_brain.py`.
- [x] 5a. A helper's personality: a tone (Calm, Playful, Blunt, Teacher) and up to 600 characters in the person's own words, in the profile block of the invite sheet (`app/ui/aisetup.js`, `server/agentprof.js` `personaFor`). The AI is told in its first instructions, `tribe_overview` and `agent_profile_get`; only its person or a lead can write it; other members are not shown it. The profile picked before **Tell your AI** now goes onto the helper when the AI uses the code (name, colour and role were dropped before). Tests: `app/test/helper_persona_test.js`, `app/test/e2e_helper_persona.py`.
- [x] 5b. A helper made here. Found while building: this already existed as "your AI helper" (`POST /api/pets`, `app/ui/session.js` `helper()`, answers in `server/flintchat.js`): a name, a face, a personality, the tribe's brain, or a brain moved over from ChatGPT or Claude. So nothing new was made beside it. Added: **Where it thinks** has **This device** (the built-in model in its person's browser, private, awake while they have TribeCode open; the download starts on save); with no model on the device the tribe's brain answers, else it says so in plain words; with two devices open the one with the model answers. The 5a personality is in what a made helper is told. The invite sheet now says "No AI app of your own? Make a helper here". Test: `app/test/e2e_made_helper.py`.
- [ ] 5c. Still open: one made helper each today (the plan's default says up to three); a made helper only talks and puts requests to a vote, it has no tools of its own.
- [x] 6. GitHub for every member. Found while building: a request sent from TribeCode already goes to GitHub as `people/<name>` with a pull request when Backup is on (`server/requests.js`), so the table above undersold "today". Added for a member on their own computer (`server/mycopy.js`, `app/ui/mycopy.js`, folded into the Backup on GitHub card): **Get a copy on your computer** (Open in GitHub Desktop, and the line for a terminal), **Start my own line** (makes `people/<name>` from the main version with the member's own GitHub sign-in, never the owner's) and **Ask to bring it in** (GitHub's own compare page). Tests: `app/test/mycopy_test.js`, `app/test/e2e_mycopy.py`.
- [ ] 6b. Still open: the desktop app picking a folder and bringing the project down by itself; a pull request opened on GitHub from a member's own line showing as a card in TribeCode.
- [x] 7. Changes: a view in **Agents Hub** (also pinnable to the menu) with every AI on the left, All first (`server/aichanges.js`, `app/ui/aichanges.js`). Each row says who, whose AI, which project, what changed and where it stands: **Went in**, **Waiting for an OK**, **Sent back** or **Needs a person**. Filters for the state and the project, **See the differences** opens the version sheet that was already there, a "New since you last looked" line (kept per person), arrows or J and K and Enter, one column on a phone. One AI shows whose it is, awake or asleep, the week's totals and **What it can do**. It reads the versions and OK cards the tribe already keeps; the only thing it stores is when each person last looked. Tests: `app/test/aichanges_test.js`, `app/test/e2e_ai_changes.py`.
- [ ] 7b. Still open: only code changes show (not designs, tasks or messages); no "undone" state and no Undo on the row (Restore is inside the differences sheet); no three-way view for two AIs on one file; no link from a chat message or task to its change.
- [x] 8. Two of the coverage table's empty rows: `calendar_read` (what is coming up) and `ai_changes` (the Changes list, a helper's own by default), both in `server/agentyoke.js`. Checked in `app/test/aichanges_test.js`.
- [ ] 8b. Still without a named tool: sheets and slides, a member's copy on their own computer, calls. `tribe_api` reaches what the buttons reach.
- [x] 9. The docs check and the merge. The table of every doc, guide page, quick guide and lesson is `docs/DOCS-AUDIT.md`. Done with it: `docs/DOCS-INDEX.md` is now made by `node scripts/dev/docs-index.js` from `docs/docs-map.json` (every doc under one of thirteen topics, a doc nobody sorted shows under "New, not sorted yet"); eighteen finished reports nothing points at moved to `docs/archive/`; the lesson **Your AI in the tribe** (six steps, the website and seven languages); the quick guides, the AI helper guide pages, the README's Connect your AI part, `HANDOFF.md` and `docs/LESSONS.md` now say what waves 1 to 8 built. Tests: `app/test/your_ai_lesson_test.js`, `app/test/docs_index_test.js`.
- [x] 9b. Docs that said the same thing in two or three places are brought together (22 docs into 8; the old pages are kept whole in `docs/archive/`), and the README is under half its old length with the full tour in `docs/FEATURES.md`. What moved where, and what was left apart and why: `docs/DOCS-AUDIT.md`. Proof: `flintkb_test`, `docs_index_test`, no broken link in any doc.
- [ ] Later: wake on @mention.

A release happens only when Campton says so.

## Decisions

2026-12-16, all **open**, with the default being built unless Campton says otherwise:

| Question | Default |
|---|---|
| The 500 MB built-in brain: ask once, or download by itself | Ask once |
| Who may make a helper | Every member, up to three each |
| Where the oversight board lives | A "Changes" view on the Agents page |
| `LIVING.md` on tribecode.org for anyone to read | Yes |

## Proof

Each wave lists its test and what was and was not checked on a real PC.

- Wave 4: `python3 app/test/e2e_flint_default_brain.py` with a stand-in for the model. Not checked: the real 500 MB download on a real graphics chip.
- Wave 5a: `node app/test/helper_persona_test.js` (17 checks) and `python3 app/test/e2e_helper_persona.py` (1400 and 390 wide). Not checked: how closely each AI app follows the personality; that is up to the model.
- Wave 5b: `python3 app/test/e2e_made_helper.py` (1400 and 390 wide, two devices) with a stand-in for the model. Not checked: a real answer from the real built-in model.
- Wave 6: `node app/test/mycopy_test.js` (21 checks) and `python3 app/test/e2e_mycopy.py` against a stand-in GitHub. Not checked: the real GitHub, and that GitHub Desktop opens from the link on a real computer.
- Wave 3: `node app/test/aiconnect_test.js` (37 checks) and `python3 app/test/e2e_connect_file.py` (1400 and 390 wide, screenshots `docs/screenshots/connect-file-*.png`). Not checked: the `.cmd` file was never run on a real Windows computer (the test reads it and does its one web call by hand), and the link was never opened in a real VS Code.
- Wave 7: `node app/test/aichanges_test.js` (21 checks) and `python3 app/test/e2e_ai_changes.py` (1400 and 390 wide, screenshots `docs/screenshots/ai-changes-*.png`). The AIs in both were stand-ins writing code through the tools. Not checked: a tribe with many months of versions (the list reads each project's recent versions only).
- Wave 2: `node app/test/aiconnect_test.js` (29 checks) and `python3 app/test/e2e_ai_connect.py` (1400 and 390 wide, screenshots `docs/screenshots/ai-connect-*.png`). Claude Code itself was a stand-in program in both. Not checked: a real Claude Code on Windows, where `claude` may be a `.cmd` file.
- Wave 1: `node app/test/living_test.js` (220 checks: up to date, every named tool is one a live tribe gives a helper, `/living.md` with no key, `get_guide("living")`). Not checked: tribecode.org/living.md after Pages publishes.
