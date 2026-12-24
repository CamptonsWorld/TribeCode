# The Test version becomes the real app: study plan

Plan, 2026-12-15. Asked by Campton: "the test version we use for UCPS should essentially be the new functioning of our
real app": its features, its look, its bug fixes, the cloud work and the rest. This plan carries out
`docs/OVERHAUL-PLAN.md` §4 "Where TribeCode Test goes" with a measured list of what is left. Steps 1 to 3 are done, and most
of step 5; what is left is in [HANDOFF-2026-12-23.md](HANDOFF-2026-12-23.md).

## Where things stand (checked 2026-12-15)

- *Update 2026-12-15, later:* v0.53.0 is released (step 1), and steps 2 and 3 are done (below). What follows in this
  list is how things stood when the plan was written.
- **Main is ahead of the shipped app.** The desktop app is v0.52.1 (Dec 7). Main has 44 merged PRs since: TribeCode
  Cloud (the farm, `tribecode.org/t/<name>`, `/start`), the UCPS tribe moved to `ucps.tribecode.org` (PR 71), the
  relay, GitHub web sign-in, instant GitHub collaboration, review copies, Flint's camera and Telegram, the Work board
  Overview and Take it, the "here now" sidebar, app shell bundles (594 requests down to 33), perf fixes and the code editor.
  The browser at tribecode.org already shows main; the desktop app gets none of it until a release.
- **`session-app-copy` is fully in main** (0 commits ahead). Nothing is stranded there.
- **The UCPS look and behaviour sit behind one server-wide switch,** `TRIBE_TEST_TRIBE`, in 28 places in `server/`
  and the `session-tribe` class in `app/ui/`. A normal tribe gets none of it.
- **`dev` is one squashed commit from Dec 2**, 164 commits behind main, with 59 files that clash. The three things on
  it that main lacks: the Studio AI panel, the decide ladder, and permission styles.
- **The Test copy on the PC** is clean and 10 commits behind main. A stash from Dec 12 ("live edits before update") is
  still there.

## What the Test version has that a normal tribe doesn't

| # | Behaviour (today session-only) | Where | Becomes |
|---|---|---|---|
| 1 | Phone layout: bottom tabs, no title bar, the clutter hidden | `session.css` (html.session-tribe, @media) | The app's phone layout for everyone |
| 2 | The four-panel guide (Messages and the call, your agent, helpers talk, ask for a change) in place of the first-run tour | `session.js`, `firstrun.js`, `flinttour.js`, `screenintro.js` | The newcomer guide for every tribe; retire the older tours |
| 3 | Your agent with a transferred brain (prompt, profile, picture), thinking through the host's Claude | `session.js`, `scripts/claude-helper.js`, Brains folder | "Your agent" settings screen; the host helper becomes a managed helper (OVERHAUL §4) |
| 4 | Flint answers as the host's helper when the host's Claude is on | `server/flintchat.js` 118, 200; `index.js` asFlint | On for every tribe with a host helper |
| 5 | The living brain (BRAIN.md) and SESSION.md for every AI | `server/sessionmd.js`, `index.js` brain* | On for every tribe; a setting to turn it off |
| 6 | Friends' everyday tools: Work board, tasks, widgets, motion | `server/perms.js` SESSION_GUEST_CAPS | Default for invited friends; changing the app still goes through a request card |
| 7 | Request cards with Claude's plan, a short deadline, approved by the host | `server/votes.js` 168, `index.js` 1015, 1864 | The normal way to ask for a change |
| 8 | Host can raise a friend to mod or admin from the panel | `perms.js` promoted | Part of People for every tribe |
| 9 | Control panel: the link, everyone's helpers, waiting cards, chat summary, notes into SESSION.md | `session.js` panel | Admin › Sessions (OVERHAUL §4), next to the Overview |
| 10 | Error log in the tribe folder (`.tribe/server.log`, errors only, 1 MB cap, no secrets) | `index.js` 71 | On for every tribe |
| 11 | A 30-day link with its own short code ("ucps") | `server/testlink.js` | Named links for any tribe, served by the cloud (`tribecode.org/t/<name>`) |
| 12 | No second one-year invite next to the session link | `index.js` 861 | Stays session-only |
| 13 | One tribe, one project for guests (no + project) | `session.css` 156 | Stays for guests only |

## How (small steps, each its own PR)

1. **Ship what is already on main.** Release v0.53.0 so the desktop app matches main and the cloud. A version bump
   needs Campton's OK. First `npm run prove` and the session tests, one at a time with `TRIBE_NO_DOWNLOAD=1`.
   *Done 2026-12-15:* v0.53.0 released (PR 79).
2. **Make the switch per tribe.** Replace the server-wide `TRIBE_TEST_TRIBE` checks with one helper,
   `session.on(name)`, that reads a per-tribe settings list (default: on). `TRIBE_TEST_TRIBE=1` still forces all on, so
   the cloud farm and UCPS keep working. No behaviour changes in this step. Test: every row above with the switch on
   and off.
   *Done 2026-12-15:* `server/sessionfeatures.js` (features `errorLog`, `brain`, `sessionMd`, `hostHelper`, `requestCards`,
   `aiHelper`, `friendTools`, `friendRoles`, all off by default), `GET/POST /api/features` (host only),
   `app/test/session_features_live_test.js`. Rows 11 to 13 and the session-only setup stay on `isSession()`.
3. **Turn rows 1 to 11 on for every tribe, a few at a time.** Order: 10 (log), 5 (brain), 4 and 7 (Flint and request
   cards), 1 and 2 (phone layout and guide), 6 and 8 (friends' tools and roles), 3 and 9 (helper screen, admin panel),
   11 (named links). Each step gets screenshots at 1400x900 and 390x844 and its `app/test/` test. Each removes the old
   copy it replaces, so there is one way to do each thing (DESIGN-PHILOSOPHY §14.8).
   *Campton, 2026-12-15:* all 8 behaviours go to every tribe; only the UCPS-only bits stay private (its link page,
   Nova and Lumina, the session link itself, one-project guests). *Batch 1 done:* `errorLog`, `brain`, `sessionMd` on by default.
   *Batch 2 done:* `hostHelper`, `requestCards` on by default. The meeting rules that came with request cards (only the
   host decides at once, a request closes in 30 minutes, the host pushes one through alone) stay with session tribes,
   because every other tribe already has its own rule for who decides (its group style).
   *Batch 3 done:* `aiHelper`, `friendTools`, `friendRoles` on by default. All eight server behaviours are now on for every
   tribe.
   *Batch 4 done (Campton chose "make it the default"):* `look`, the Test look (rows 1, 2, 9): opens on Messages, tabs
   at the bottom on phones, the newcomer guide, your helper and the host's panel, which says "Tribe" outside a session.
   A host can turn it off for the classic screens. The classic-screen tests start with `TRIBE_FEATURES_OFF=look`;
   `e2e_tribe_look.py` covers the default and runs in the essentials. Step 3 is finished.
4. **Bring the dev features over, fresh on main.** Studio AI (panel, server, `e2e_studio_ai.py`), then the decide
   ladder with permission styles (`decideladder*`, `perm_styles_test.js`, `ROLES-AND-PERMISSIONS.md`). Rebuild each
   from dev's files; don't merge dev. Then delete the `dev` branch (after Campton's OK).
5. **Cloud as the home.** With rows 1 to 11 on, every cloud tribe gets the UCPS experience. The desktop app offers
   "Put my tribe in the cloud" (`scripts/cloud-move.js` from inside the app) and the PC link (`cloud-link.js`).
   Check the UCPS move finished: ucps.tribecode.org shows the old messages and members.
   *Built 2026-12-17 (v0.55.0):* the app moves a tribe itself (Agents › ⋯ › Where your tribe runs › Move it to the cloud).
   Since 2026-12-23 it is one button, and the code comes along (SCAN-FIXES.md, section 2).
   Linking a PC is still a script, `scripts/cloud-link.js`.
6. **The PC lanes shrink to Release and Dev** (OVERHAUL §4). The Test copy follows main on every start. "Start UCPS
   Link.bat" runs the cloud link instead of a home-network server. "Gather all messages.bat" reads the cloud tribe. The
   old `UCPS Session` folder is kept as a backup until Campton says it can go.
7. **Release** when the dev features of step 4 are in (Campton's OK). v0.54.0 shipped step 3 and Windows signing on
   2026-12-15, and v0.55.0 shipped the cloud move on 2026-12-17.

## Decisions for Campton

- Is anything in the table *not* wanted for every tribe? Claude's suggestion: everything except 12 and 13.
  *Answered 2026-12-15:* all of it, apart from the UCPS-only bits (see step 3).
- Should friends get the wider tools (row 6) in every tribe, or only where the host turns it on? Claude's suggestion:
  on by default, with a switch in People.
- OK to release v0.53.0 now with what is already on main? *Answered: yes, released 2026-12-15.*

## Proof

Each step: its test in `app/test/` and a line in `package.json`; `npm run prove` stays green; screenshots looked at.
At the end, a tribe started fresh from the desktop app, and one from tribecode.org/start, look and act like UCPS did.
