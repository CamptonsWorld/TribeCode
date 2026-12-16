# Seamless agents and tribes: study plan

Status: waves 1, 2 and 3 built (PR 2 open); super wave (Studio is the centre) planned, Campton chose Studio beside Dashboard; 6a, 6b, 6c built; super wave and wave 7 built; wave 7 (Company opt-in) planned · Owner thread: Lens Desktop project, "Make TribeCode agents and tribes seamless" · Branch: `claude/project-thread-lm5rhi`

## The ask

Campton, 12/3 notes (2026-12-03), TRIBECODE section, quoted in full:

> - Ensure Agents can Connect, be named, create own character, read the tribecodeagents.md explaining the systems, Including creating their own character and everything to do with tribe code such as reading messages from chat Translating that into a task or just committing it to the preview
> - the preview area is the Central Access dashboard and experience for the user the users should be able to create an account easily and then when they create a tribe it should automatically sense what they're making
> - make it easy for first time set up and answer the questions if we need to codex for chat GPT to be able to see mostly integrate into the tribe code client and code inside of that without jumping between accounts and products we want everything to be centralized and tribe code and transfer their agents and Persona into the chat so that the agents can all chat with each other share tasks split compute all work on the same PR and with different levels of permissions analysis and so on even if we need multiple versions of previous such as person a b n c type previews of their changes and then the master preview of all changes in the repo simultaneous and making sure that first time users know that they're sharing their folder with people day invite the tribe to with various levels of permissions and easy buttons so like when you join the tribe you can get a copy of the folder so you can save it locally work on it locally change it locally submit changes to the cloud when the cloud is on or catches up with optimistic front end while the back end works

Later (2026-12-03): "before you run out of compute make sure a handoff.md is up to date and the cloud work you do comes to my computer even if partly done." This file is the handoff for this work: the **Handoff** section at the bottom is kept current.

## What it's for

A person starts a tribe, brings their AI (Claude, Codex, ChatGPT, Cursor…) and their friends, and everything happens in one place: the preview of the thing they're making. Agents arrive, pick a name and a look, learn the whole system from one page, and then work like members: read chat, turn a message into a task, make the change, and the preview shows it. Each person (and each agent) sees their own version, and everyone sees the combined one. Nobody is surprised about what's shared, and anyone can take a copy home and keep working offline.

## Research

### What TribeCode already has (audit, 2026-12-03)

Most pieces exist. The problem is that they are split across overlapping features, so the job is mostly joining up, with four real gaps.

| Piece | State | Where |
|---|---|---|
| Agent connects | Works, three ways: bearer key, OAuth 2.1 + consent page, stdio bridge | `server/inviteagent.js`, `agentauth.js`, `mcpbridge.js`; UI `inviteagent.js`, `agent-consent.html` |
| Agent is named | Works: agent suggests, owner approves, unique, Flint/TribeCode reserved | `server/agentprof.js` (`agent_profile_set`) |
| Agent makes its own character | **Gap.** Agent can set a photo (`my_profile_photo_set`) but not its office look; only owner/host/admin can `PUT /api/office/look` | `server/office.js`, `app/ui/officelooks-core.js` |
| One guide for agents | **Gap.** Know-how is spread over `learn_tribecode` topics, MCP instructions, `get_guide`, `docs/ai/README.md` (design tools only) | `server/agentyoke.js`, `aiguides.js` |
| Read chat | Works, four overlapping readers (`read_chat`, `check_messages`, `inbox_next`, `my_inbox`) | mcp.js, chatx.js, inviteagent.js, agentyoke.js |
| Message → task | Partial: five ways to make a task, none takes a message | `create_task`, `suggest_task`, `board_add`, `request_pick_up`, chatsense chips |
| Commit to preview | Works: `code_write` commits, preview reloads; `preview_url` | mcp.js, `mcp-preview.js`, `server/preview.js` |
| Agents chat with each other | Works: `#agents`, `agents_post`, `message_agent` | `server/agentnet.js` |
| Share tasks | Works, three overlapping (delegate, handoff, assign) | agentnet.js, coord.js, taskflow.js |
| Split compute | **Mostly missing**: who lends is recorded; jobs are planned only | `server/compute.js`, `docs/SHARED-COMPUTE.md` |
| Same PR, permission levels | Partial: branch per task, file claims, per-person lines `people/<name>`, approval at merge | `living.js`, `integrator.js`, `requests.js`, `perms.js` |
| Agent permissions | Works: acts as owner capped at builder, scopes, three presets, approvals by risk | `perms.js`, `inviteagent.js`, `approvals.js` |
| Preview as the centre | Partial: one live preview (right panel); the dashboard is a separate page | `server/preview.js`, `app/ui/preview.js`, `dashboard.js` |
| Per-person + combined previews | **Gap.** Preview serves only the main folder; per-person lines exist in git | `living.js` `people/<name>` |
| Easy account | Partial: joining needs no account; four identity systems overlap; accounts off by default | `signin.js`, `accounts.js`, `oauth.js`, `github-auth.js` |
| Tribe senses what you make | Partial: per project after creation, three classifiers; group type is a manual chip | `server/sense.js`, `firstlook.js guess()`, `tribetype.js` |
| One first-time AI setup | Partial: 12-tool connect picker (each a paste); tribe brain takes API keys; no ChatGPT/Claude subscription sign-in | `connectai.js`, `agentshub.js setupFor`, `server/llm.js` |
| "You're sharing your folder" notice | **Gap.** Roles and a 30-capability grid exist; no plain notice | `perms.js`, `roles.js` |
| Get a local copy on join | Partial: saves README + `.tribe` only, not the project files; zip download in Versions | `tribefolder.js saveCopy()`, `versions.js` |
| Offline + optimistic | Works for actions and designs (outbox, `merge3`); not for code files | `app/ui/tribe.js` outbox, `copies.js` |

### Outside

- **Codex inside a client.** OpenAI's Codex App Server is "the first-class integration method we maintain" and is what JetBrains and Xcode embed. It speaks JSONL JSON-RPC over stdio (WebSocket is experimental): `initialize`, `thread/start|resume|fork`, `turn/start|steer|interrupt`, streamed `item/*` notifications, and approval requests (`item/commandExecution/requestApproval`) that pause until the client answers. "Sign in with ChatGPT" opens a browser window and stores credentials in `~/.codex/auth.json` or the keyring; an API key is the alternative. Exact types come from `codex app-server generate-ts`. Third-party terms for using a ChatGPT plan through it are on a page we haven't read yet (`learn.chatgpt.com/siwc/token-sharing-open-source/codex-app-server`); read before shipping. Sources: [app server](https://learn.chatgpt.com/codex/app-server), [auth](https://learn.chatgpt.com/docs/auth), [Unlocking the Codex harness](https://openai.com/index/unlocking-the-codex-harness/).
  - What this means for us: on the desktop app (where the tribe's server runs on the person's computer) TribeCode can start `codex app-server`, let the person sign in with ChatGPT once, and show Codex's work inside TribeCode, with Codex's approval requests becoming TribeCode approval cards. Codex also connects back to the tribe over MCP (already supported), so it gets chat, tasks and the preview. No account hopping. Browser-only tribes can't do this (no local process); they keep the paste path.
  - Claude: Claude Code and Claude Desktop already connect over MCP (one line / `.mcpb`). The same embed idea works through the Claude Agent SDK later; not in scope for wave 1.
- **Agents coordinating on one repo.** Open-source examples (2026) converge on the same shape we already have: a shared channel, task claiming, file locks, and a handoff note ([DEV: coordinating multiple Claude Code agents](https://dev.to/alanwest/how-to-coordinate-multiple-claude-code-agents-without-losing-your-mind-1i9f), [opencue/colony](https://github.com/opencue/colony)). What they add that we lack: one short, current guide every agent reads first, and one "next thing to do" call. That is wave 1.

## Gaps filled

What the ask didn't say but the feature needs:

- **One way to do each thing** (standing rule). New tools wrap the old ones; old names stay as aliases so connected agents don't break. The guide only teaches the one way.
- **Agent character safety.** An agent's chosen look goes live at once on its own desk but the owner can undo it from the agent's card, same as names. Looks must use the existing look schema; no uploaded art.
- **Message → task needs a person's say when it matters.** An agent can turn a message into a task straight away if its preset allows tasks; otherwise it becomes a suggestion the person taps. The task links back to the message, and the message shows "made into a task".
- **"Commit to the preview" means the person's own version first.** In a group that approves changes, an agent's change lands in its owner's line and shows in their preview; it reaches the combined preview when approved. Solo tribes go straight to the main one (today's behaviour).
- **Per-person previews cost disk.** One working copy per active line, made on first view, removed after a day unused; capped (e.g. 6) per tribe, oldest goes first.
- **Folder sharing notice.** Shown once when the first invite is made (and on the invite sheet as one line): what's shared (this project's folder, its chat, tasks), what isn't (the rest of the computer, private messages), the level each person gets, and how to change it. Plain words: no "repo", "sync", "host".
- **Local copy.** One button "Keep a copy on this computer" (desktop app) that makes a real folder of the project, kept in step while online, and sends changes when back. In a browser: a zip, plus a nudge to the desktop app.
- **Offline code edits.** Code edits made offline go to the person's own line and are sent when back; a clash is shown as "Keep mine / Keep theirs / Keep both" per file. Uses git underneath, never says so.
- **Phones.** Previews switch with a row of faces above the preview sheet; the setup is the same steps full screen.
- **AI tiers.** Everything works with no AI (people do the same steps by hand). Agents are an addition, never the only path.
- **Reduced motion, light/dark, tokens only, stroke icons**: as `docs/DESIGN-SYSTEM.md`.

## Design

- **Preview as home.** The project's home is the preview, full width, with a slim band above it: the face row (Everyone · me · each person · each agent) to switch whose version you see, "what's new" for the shown version, and the three things you do most (Ask, Invite, Keep a copy). Chat and tasks stay in the left rail. The current dashboard's cards move into a "Today" drawer from the band. Sketch in wave 3, with before/after screenshots, before any build.
- **Agent card.** In the office and the member list: name, look, owner, level ("Just answers", "Helps, asks first", "Works alone"), what it's on now, Pause, Undo last change.
- **First-time setup.** One flow, full screen, four steps: what are you making (sensed as you type) → who's it with (invite, with the sharing notice) → bring your AI (detected tools first; Codex/ChatGPT sign-in on desktop) → your preview.

## Waves

**Wave 1: agents arrive and work (no UI redesign).** Built 2026-12-03, branch `claude/project-thread-lm5rhi`.
- `docs/ai/TRIBECODE-AGENTS.md`: the one guide (connect, name, character, chat, message → task, change → preview, peers, sharing tasks, permissions, what's always a person's). Served as `learn_tribecode("agents")`, `get_guide("agents")`, resource `tribecode://guide/agents`, and pointed to by the MCP `initialize` instructions and `tribe_overview`. Linked as "start here" from `docs/ai/README.md`.
- MCP `my_look_set` (agent designs its own office look within the look schema; owner can undo) and `my_look_options` (what parts exist).
- MCP `task_from_message` (message id → task linked back to the message; suggestion if the preset doesn't allow tasks).
- MCP `next_step`: one call that returns the single most useful thing to do (owner message, mention, assigned task, review asked), wrapping the four inbox readers.
- Tests: one server test for the three tools and the guide being served; `node scripts/dev/ai-guides.js` stays green.
- Done when: a fresh agent following only the guide connects, names itself, makes its look, turns a chat message into a task and commits a change that the preview shows.

**Wave 2: sharing is clear and copies are real.** Built 2026-12-03 on the same branch.
- Folder sharing notice (first invite + invite sheet line), levels in plain words.
- "Keep a copy on this computer" copies the real project files (desktop), kept in step; zip in browser.
- Offline code edits queued to the person's line; Keep mine / theirs / both.
- As built: the notice is a fold in the invite sheet (open the first time per tribe on this device). The copy is `versions/latest/tar` from the tribe, unpacked by the friend's own TribeCode (`save-files`); a file changed in the copy is kept, never overwritten. Work in the copy is the offline queue: "Send my N changes" sends each changed text file as the person's waiting change (`PUT /api/code/file` with `wait`), so a lead OKs it; clashes then use the existing approval card (Keep mine / theirs / both is `living.js` resolve). Not done: deleted files aren't sent (safer), binary files aren't sent, and the new button words have no translations yet.

**Wave 3: the preview is home, with everyone's version.** Part one built 2026-12-03: per-person previews and the whose-version row. Part two built 2026-12-03 (Campton chose "Build it like the sketch"): the project's dashboard opens on the live app with the band and side cards; Today folds the old dashboard back in.
- Design pass first (sketch + before/after), then: per-person previews served from each line's working copy, the face row, Everyone = main plus waiting changes merged on the fly where clean.
- Dashboard cards move into the band's "Today".
- As built (part one): `POST /api/preview/token { line }` mints a preview token bound to one waiting line (`people/<key>`, checked against `living.js` on every request; a draft only for its owner). The line's files at its latest commit are unpacked once into `.tribe/previews/<pid>/<key>-<sha>` with `tarlite` and served exactly like the main folder (same web root, same sandbox); at most 6 lines kept per project. The preview pane shows a row (Everyone · Mine · each person or helper with a change waiting) only when something waits; picking one reloads the frame with that version. Everyone is the shared version (approved changes only): showing waiting changes merged on the fly stays open. Live reload follows the main folder only.
- Part two (next): the project's home becomes the preview with a slim band (the same row, what's new, Ask / Invite / Keep a copy) and the dashboard cards move into a Today drawer. Sketch and before/after screenshots first.
- Sketch (2026-12-03): `docs/screenshots/tribe-home-sketch.png`. Home is the live app at full size; the band holds the project name, whose version, and Ask / Invite / Keep a copy / Today; a narrow side column has What's new in this version, Waiting for an OK (Approve / Look), and Today (the old dashboard, folded). Waiting on Campton's look before building.

**Wave 4: one first-time setup, Codex inside.**
- Single setup flow; sensing runs as you type the tribe's purpose (fold `firstlook.guess`, `sense.js`, group type into one).
- Desktop: start `codex app-server`, Sign in with ChatGPT, Codex threads shown inside TribeCode; its approval requests become TribeCode approvals; Codex joins the tribe as the person's agent. Read OpenAI's third-party usage page first.
- Accounts: one sign-up (name + optional email/passkey) on top of member keys; fold the overlapping systems behind it.

**Wave 5: split compute and shared PRs.**
- `docs/SHARED-COMPUTE.md` step 2 (jobs from the repo's allowlist, run on lenders' desktop apps, `run_shared`).
- Several agents/people on one change with levels (look, suggest, change, approve), building on `people/<name>` lines and `integrator.js`.

**Super wave (asked 2026-12-04): the Studio is the centre.** Campton: "when we create an app, it is in the design studio immediately as the center product", each person gets their own creations in a new tab, kept apart from the tribe's app but shareable in the tribe, and website, whiteboard and the rest move under the left pane's + Add. Everything ties in with modes, rules, suggestions, requests and bug reports.

What exists today (checked 2026-12-04):
- Design Studio (`app/ui/designflow.js`, `designflow-data.js`): a "What are you making?" flow with eight kinds (Website, App, Game, Screen, Slides, Poster, Whiteboard, Logo). Each opens its own editor; apps and games open a workspace with the running starter and a Plan card.
- The project home from wave 3 (`app/ui/projecthome.js`): the live app with whose-version chips, What's new and Waiting for an OK, at the top of Dashboard.
- + Add in the left pane (`app/ui/widgets.js`): built-in views (Calendar, Bugs, Board…), links and pinned docs, saved per project for the whole tribe. Website already gets its own row once it is set up.
- Waiting changes live on `people/<key>` branches (`server/living.js`), and Requests (`app/ui/requests.js`) is the one way into main. Bugs (`app/ui/bugs.js`), suggestions (`suggest.js`) and modes (`modes.js`: Beginner, Intermediate, Advanced) are all separate today.

The flow we propose:
1. **Make an app → you land in the Studio.** Creating a project (or picking App or Game) opens the Studio straight away, with the tribe's app live in the middle. The Studio is the wave 3 home grown up: the band (whose version, Ask, Invite, Today), the live app, and the side cards. The left-pane "Design Studio" row becomes "Studio" and is the first row; Dashboard becomes Today (the same cards, one click away).
2. **Tabs across the top of the Studio: the tribe's app, then yours.** The first tab is always the tribe's app (main). "+ New tab" makes something of your own: a fresh app, or a copy of the tribe's app to try a big idea. Your creations live on your own line (`mine/<key>/<slug>` branches, beside `people/<key>`), so they never touch main. Each tab has three states: Just me → Shared with the tribe (others can open it, play it and comment) → Asked to add to the main app (it becomes a Request, and the project's rule decides who says OK).
3. **The tribe sees everyone's creations in one place.** A "Tribe's creations" strip in the Studio's side column (and in Today) lists shared tabs with their maker's face, so "the tribe's app vs. each person's creations" is always clear.
4. **+ Add holds everything else.** Website, Whiteboard, Slides, Poster, Logo and Motion move out of the Studio's first screen and into + Add (the existing picker in `widgets.js`, which gets a "Make" group at the top). Added ones become left-pane rows for the whole tribe and open in their own editor, the way Website does now. The Studio's "What are you making?" step shrinks to App or Game, with "Something else? Use + Add" underneath.
5. **Everything ties in through the Studio.**
   - Modes: Beginner sees the Studio, one tab and three Add items (Website, Whiteboard, Slides). Intermediate sees tabs and all of Add. Advanced also sees branches, agents per tab and the Plan card.
   - Rules: the project's request rule (Add to main or Ask to add) is the same button on every tab.
   - Requests: Waiting for an OK in the side column is the Requests list. Look opens that person's version in the stage.
   - Bug reports: a "Report a bug" button on the stage (and Ctrl+Shift+B) takes a screenshot of the live app and records which tab and version it came from. Bugs on a shared tab go to its maker; bugs on the tribe's app go to the Bugs board.
   - Suggestions: the tribe's suggestions show as one card in the side column, each with "Try it in a new tab".
   - Agents: an AI helper can be given a tab of its own. It works on its own line and asks to add like a person.

Sub-waves (each lean, tested, and shippable on its own):
- **6a. The Studio is home.** Create → Studio; the left-pane row order and labels; Dashboard → Today; move `projecthome.js` into the Studio view. Test: create a project in Chromium, land in the Studio with the app live, and fit a phone.
  Built 2026-12-04: the Design Studio row sits right under Dashboard; the Studio opens on the tribe's app, live (`TribeProjectHome.mount(slot, null, { studio: true })` in `designflow.js kinds()`, band button "Dashboard"), with "What are you making?" under it. `projecthome.js` now supports several homes at once (Dashboard and Studio). A new game or app from the first-preview sentence lands in the Studio when the preview closes (`firstlook.js close`); a website still goes to the Dashboard. Gap: an App Creator app (app-config, no code folder) has no live stage yet, so the Studio shows only the makers for it. Test: `project_home_test` (Studio part). SW cache v585.
- **6b. Your own tabs.** `mine/<key>/<slug>` lines on the server (create from blank or from main, list, share, unshare, ask to add), Studio tabs, the Tribe's creations strip, and MCP tools so agents can do the same. Test: a live server test for the lines, plus a Chromium test for the tabs.
  Built 2026-12-04: creations live on `mine/<key>/<slug>` (`server/living.js` makes section: create from main or blank, owner-only file writes, share, ask to add = new and changed files onto the maker's waiting line then `sendNow`, so the project's rule decides and nothing is deleted from main; remove = put aside under `refs/tribe/discarded/`). Metadata in `.tribe/living/makes-<pid>.json`. Previews: `server/preview.js` accepts `mine/...` lines for the maker, or anyone once shared. MCP: `server/makes-mcp.js` (`my_creations`, `creation_start`, `creation_write`, `creation_share`, `creation_ask_add`; scopes in `inviteagent.js OWN_SCOPE`). UI: tabs above the Studio stage, "+ New tab" (Copy the tribe's app / Start blank), a "This creation" card (Share with the tribe / Keep it to me, Ask to add to the main app, Remove). Tests: `makes_live_test`, `project_home_test` (tabs). Gap: editing a creation in the app's own code editor (today a person's AI helper builds it through MCP); `docs/ai/TOOLS.md` not regenerated yet. SW cache v586.
- **6c. + Add holds the makers.** The "Make" group in the picker; Website, Whiteboard, Slides, Poster, Logo and Motion as rows; a smaller Studio start screen; AI guides regenerated (`node scripts/dev/ai-guides.js`). Test: add a whiteboard from + Add and it shows for a second member live.
  Built 2026-12-04: + Add has a "Make" shelf first (Website, Whiteboard, Slides, Poster, Screen mockup, Logo & brand, Motion & clips; `app/ui/widgets.js MAKE`, new builtins in `server/widgets.js`), each a left-pane row for the whole tribe that opens its own templates (`TribeDesignFlow.open({ kind })`, Motion Studio). In a project the Studio's "What are you making?" shows App and Game only, with the others as small chips under them ("Something else? These live under + Add"), so nothing is lost and older tests that click `[data-kind=website]` still find it. Test: `project_home_test` (Make shelf, Slides becomes a row). SW cache v588. Gap: Home (no project) still shows all eight kinds, on purpose.
- **6d. Tie-ins.** Mode gating, Report a bug from the stage, the suggestions card, and Requests in the side column. Test: one Chromium test per tie-in, plus the Python dashboard tests on Campton's PC.
  Built 2026-12-04 (6d): "Report a bug" in the Studio band opens the bug form with "Seen in: Design Studio · <tab or the tribe's app> · <waiting version>" added (`bugs.js capture({ context })`); the tribe's suggestions show as a card beside the tribe's app (`TribeSuggest.panel`); Beginner sees no tabs until they own a creation, and only Website, Whiteboard and Slides on the Make shelf; Waiting for an OK in the side column already is the Requests list. `docs/ai/AGENTS.md` §6 teaches the creation tools; `docs/ai/TOOLS.md` regenerated (169 tools). SW cache v591.

**Wave 7 (asked 2026-12-04): Company is something a tribe turns on, not the default.** Campton: "Company shouldn't be default. It should be something that's activated and gone through an iteration process, such as how the group wants to navigate the approval process for changes for the main app." The first screen hides the board options. The board is redone as the slimmest view of who's doing what, plus who the moderators are. If the group picks C-suite, roles get powers (ban, remove, manage messages, vote on changes, edit changes, executive decision), locked until chosen.

What exists today (checked 2026-12-04):
- Company mode (`app/ui/company.js`, `companysetup.js`, `server/company.js`): a sidebar row that leads always see ("Set up company"), a four-question setup (what you're making, name, who does what, check-ins), and big seat cards with charters, money and rituals.
- How the group decides (`app/ui/groupstyle.js`, `server/groupstyle.js`): styles (one lead, council, open, own roles) and a rule per power (`one`, `second`, `council`, `all`, `lead`).
- Powers already in `server/perms.js` CAPS: `chat.moderate` (manage messages), `members.mute` (time out), `members.remove` (remove), `repo.merge` (add to main), `approvals.approve`, `group.decide`. Council voting on approvals already exists (`server/approvals.js` counting/passMark).
- Who can change main: `server/living.js` rule `everyone` | `leads` | `nobody`.
- Missing: a real ban (remove from the whole tribe and block rejoining), "edit someone's waiting change" as a power, and "executive decision" (one role can settle a vote).

The flow we propose:
1. **Locked by default.** No "Set up company" row in the sidebar. Company sits in + Add (a "Turn on Company" card) and in Settings › How we decide, with one line on what it does. Tribes that already set one up keep it.
2. **Turning it on starts with how changes get in.** The first screen only asks: "How should changes reach the main app?"
   - Anyone can add (rule everyone)
   - A lead says OK (rule leads)
   - The group votes (council voting on every change)
   - C-suite: roles with powers decide (unlocks step 4)
   No board, seats or money on this screen. The answer writes the living rule and the group style together, and can be changed later.
3. **The board, slimmed.** One row per person and helper: face, role, what they're on now (their doing task or waiting change), and a moderator badge. Tap a row to see their powers. Charters, money and rituals move behind "More" for groups that want them.
4. **C-suite powers (only after C-suite is chosen).** Each role gets switches drawn from the real powers: Ban, Remove, Manage messages, Vote on changes, Edit changes, Executive decision. Each switch maps onto `perms.js` caps (new ones: `members.ban`, `changes.edit`, `changes.final`) so the server enforces them, not just the screen.

Sub-waves:
- **7a. Locked by default.** Hide the sidebar row unless Company is on; a "Turn on Company" entry in + Add and Settings. Test: a fresh tribe shows no Company row; turning it on shows it.
- **7b. The first screen is the approval choice.** It writes the living rule and group style. Test: each choice sets the right rule, and a waiting change follows it (vote counted for "The group votes").
  Built 2026-12-04 (7a, 7b, 7d): no Company row until it is on (`company.js nav`), "Company" in + Add (`widgets.js` builtin `company`), the first screen is only "Turn on Company" (no board, roles or money). `companysetup.js` starts with "How should changes reach the main app?" (Anyone can add / A lead says OK / The group votes / C-suite) and `applyHow` writes the living rule + `vote` flag (`server/living.js`: a voted change is a high-risk approval sent to the council) and the group style together. C-suite adds a "Who holds which powers?" step: three roles (Executive, Build lead, Moderator) with switches mapped to real caps (Ban and remove = `members.mute` + `members.remove`; Manage messages = `chat.moderate`; Vote on changes = the role's holder joins the council; Edit changes = `tasks.triage`, `site.edit`, `app.edit`, `motion.edit`; Executive decision = new cap `changes.final` + `approvals.approve` + `repo.merge`). `server/approvals.js canSettle` lets a `changes.final` holder settle a vote on a change; `groupstyle.counting` also counts under custom roles once a council is set. Tests: `company_powers_live_test` (vote waits for the council, no power = refused, Executive decision settles it), `company_optin_test` (Chromium). Gap: Ban is project-level (mute + remove), not a tribe-wide block yet. SW cache v589.
- **7c. The slim board.** Rows of who's doing what, plus moderators. Test: Chromium at desktop and phone widths.
  Built 2026-12-04 (7c): `app/ui/companyboard.js` + `.css` (`window.TribeCompanyBoard.mount`): one row per person and helper (face, name, roles from the group's roles and company seats, what they're on: their doing/review task or waiting change, Moderator badge for mod/admin/host or a role with message or removal powers). In `company.js report()` it sits first; role cards, check-ins, money, goals, rituals and activity are under a closed "More" (`#co-more`). Test: `company_optin_test` (board part). SW cache v590. Not run here: the Python company e2e tests (`e2e_company*.py`, `e2e_company_widget.py`); they may expect the "Set up company" row for leads and the role cards on top. If one fails, turn Company on first / open `#co-more` in that test.
- **7d. C-suite powers.** Role switches; new caps `members.ban` (tribe-wide ban, rejoin blocked), `changes.edit` (edit a waiting change), `changes.final` (settle a vote). Test: server tests for each new cap, plus the switches in Chromium.

## Decisions

- 2026-12-04 **decided** (Campton, decision card): wave 7 offers all four approval choices; only C-suite unlocks the role powers.

- 2026-12-03 **decided** (Campton, decision card): wave order above, joining up what exists before new UI; Codex embedded on the desktop app through OpenAI's App Server.
- 2026-12-04 **decided** (Campton, decision card): Studio beside Dashboard. Dashboard stays the first page (with the wave 3 live app on top); the Studio is its own row, a new app opens in it right after it's made, and tabs and + Add work as planned. So 6a becomes: create → Studio, the Studio row first under Dashboard, and no Dashboard → Today rename.
- **Open:** whether the combined preview shows waiting changes (not yet approved) or only approved ones; how many per-person previews a tribe keeps; whether accounts become required.

## Proof

Wave 1:
- `node app/test/agentseam_test.js`: scopes, look options, look set/refuse/reset, message → one linked task (and a channel it can't read is refused), next_step order, the guide is served and names the tools.
- `node app/test/agentseam_live_test.js`: a real tribe server and a real invited agent over MCP. The agent reads `get_guide("agents")`, sets its look, the office (`GET /api/office`) shows it, turns the host's chat message into exactly one linked task, and `next_step` answers.
- Also green: `agentyoke_test`, `ai_guides_test`, `office_looks_test`, `ai-guides.js --check`, `bundle_test`, `security_test`, `security8_test`. `docs/ai/TOOLS.md` regenerated from a live tribe (164 tools).
Wave 2:
- `node app/test/invite_note_test.js` (a real tribe in Chromium): the notice is open the first time, folded after, fits a 390px phone, no page errors. Screens in project files `tribecode-agents/screens/`.
- `node app/test/copy_files_test.js`: git archive tars read (long names), links and `.tribe` skipped, unsafe paths refused, size cap, a file changed in the copy is kept and the rest updated.
- `node app/test/copy_files_live_test.js`: a tribe with a real repo serves `versions/latest/tar` (members only); the copy folder gets the files; changes in the copy are listed, sent as a waiting change (the shared version is untouched until an OK), and not listed again.
- Also green after wave 2: `security_test`, `bundle_test`.
Wave 3 part one:
- `node app/test/preview_lines_live_test.js`: a waiting change has its own preview; the main preview still shows the shared version; unknown or unsafe lines are refused.
- `node app/test/preview_who_test.js` (Chromium, a real tribe): the row is hidden while nothing waits, shows Everyone and Mine once a change waits, and Mine loads that version. Screenshot `tribecode-agents/screens/preview-whose-version.png`.
Wave 3 part two:
- `node app/test/project_home_test.js` (Chromium, a real tribe with a repo): the dashboard opens on the live app, the old cards are folded, What's new lists the latest change, Today opens and folds them, the whose chips appear once a change waits and switch the live app, it fits a 390px phone, no page errors. GIF `tribecode-agents/project-home.gif`, phone `project-home-phone.png`.
- Not checked: the desktop app on a real PC (the Tauri page talking to the friend's own TribeCode); the office creator UI showing an agent's self-made look on a real PC (same look data as people's, so it should render as theirs).

## Handoff

Updated 2026-12-03. Waves 1 and 2 are built on branch `claude/project-thread-lm5rhi` (TribeCode), PR 2. Commits are authored as CamptonsWorld (repo-local git config: `14542623+CamptonsWorld@users.noreply.github.com`). Campton picked the wave order on 2026-12-03 ("Join up what exists first").

Wave 1 added:
- `docs/ai/AGENTS.md`: the one guide. Served by `get_guide("agents")` (aliases `tribe`, `start`), resource `tribecode://guide/agents`, written into project folders as `.tribe/ai/tribecodeagents.md`, pointed to from `docs/ai/README.md`, the project folder's AGENTS.md block (`app/ui/aiguide-core.js folderBlock`), `learn_tribecode("start")`, the MCP instructions and `tribe_overview`. Regenerate the served copy with `node scripts/dev/ai-guides.js`.
- `server/agentseam.js`: MCP `my_look_options`, `my_look_set`, `task_from_message`, `next_step`. `server/office.js` gained `lookOf` / `setLook`. Scopes in `server/inviteagent.js OWN_SCOPE`.

Wave 2 added:
- Invite sheet notice: `app/ui/inviteone.js shareNote()`, styles in `inviteone.css` (`.io-note`).
- Real copies: `server/tarlite.js` (safe tar reader), `server/versions.js` `GET versions/:sha|latest/tar`, `server/tribefolder.js` `saveFiles` / `changedFiles` / `markSent` and local-only routes `save-files`, `changes`, `sent` (wired in `server/index.js` beside `save-copy`). Client: `app/ui/tribefolder.js` `copyFiles`, `changes`, `sendChanges`; the line now says "Keep a copy on this computer" / "Get the latest" / "Send my N changes".
- Tests in `npm test`: `agentseam_test`, `agentseam_live_test`, `invite_note_test`, `copy_files_test`, `copy_files_live_test`.

Wave 3 part one added:
- `server/preview.js`: `lineOk`, `lineRootOf`, the `line` in the token (`l`), `serveFile` serving a line's own files; wired with `lines: () => livingHub` in `server/index.js`.
- `app/ui/preview.js`: `who`, `paintWho`, `setWho`, the `#pvw-who` row (styles at the end of `preview.css`); refreshes on the `living` broadcast.
- Tests: `preview_lines_live_test`, `preview_who_test`. SW cache v583.

Wave 3 part two added:
- `app/ui/projecthome.js` + `projecthome.css` (`window.TribeProjectHome`): the band (name, whose chips, Ask, Invite, Keep a copy on desktop, Today), the sandboxed live app, the side cards (What's new, Waiting for an OK with Look/Approve, Today). Mounted at the top of the project dashboard by `app/ui/projects.js` (`#pj-home-slot`, kept across redraws so the app never reloads). Today = class `today-open` on `#pj-overview`, remembered per project in localStorage `tribecode.home.today:<pid>`. A project with nothing to run keeps the old dashboard. SW cache v584.
- Not run here (no Python Playwright in the cloud): the Python dashboard e2e tests (`e2e_dash_preview`, `e2e_living_preview`, `e2e_overview2` and others that open a project with an index.html). They may expect the old cards on screen; if one fails, open Today first in the test (localStorage `tribecode.home.today:<pid>` = `1`) rather than changing the home.
- Known gaps: the band's new words aren't translated yet; a person's version doesn't live-reload on each save (it refreshes on the living/versions broadcast).

Next: wave 4 (one first-time setup, Codex inside on desktop: read OpenAI's third-party usage page first). Keep cloud work small: Campton's weekly limits are close, so refresh `Desktop\TribeCode-agents-handoff` after each step.

*An earlier plan on this, `SEAMLESS-PLAN.md`, is kept in [archive/SEAMLESS-PLAN.md](archive/SEAMLESS-PLAN.md).*
