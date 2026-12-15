# Session links: work on a folder from your PC with anyone, for a while

A living study plan (Campton's rule: every feature gets one, kept current). Add to the log at the bottom whenever a
session teaches us something. The test link (`docs/TEST-LINK.md`) and the UCPS Theater meeting (2026-12-04) are where
this came from.

## What Campton wants (2026-12-04, after the UCPS meeting)

- End the meeting test, fix its bugs, make it robust.
- Make it a TribeCode feature: **anyone can start a session link from their PC**, from TribeCode, from Claude
  (TribeCode MCP) or from the rest of the suite.
- The session **saves to the host's folder as the app**: the host picks a folder (the UCPS Theater code is the example)
  and that folder is what everyone sees live and changes. Nothing is copied somewhere hidden.
- Guests **bring their own AI**. Claude is the convenient way (connect it in one step); local Flint is the free default;
  ChatGPT later.
- This file grows as we learn.

## The one model

A **session** = a folder on the host's PC + a link + people for a while.

| Part | What it is | Built from |
|---|---|---|
| Folder | Any folder on the host's PC (a codebase, one HTML page, a site). It is the project's repo, edited in place, with git history added if it has none. | `testlink.copyIn` live folder (meeting mode) |
| Link | `tribecode.org/j#<tunnel>/<code>`: short, no IP, ends by itself (2 h / today / 3 days). | test link + short links (PR 18) |
| People | Guests with a name, a picture and an optional AI of their own. Removed when it ends. | temporary mode (PR 15), guest pets (PR 18) |
| Room | Messages first: chat, request cards, the call. Guests see nothing else. | `trytest.html` + `tryembed.js` |
| Changes | A request is ONE card: vote, being worked on, released. The host can pass it at once. | `votes.js` requests (PR 17), `@flint` / `@claude` |
| AI | Each person's own helper: Flint (local), their Claude (MCP key), a pet. The host's Claude can work in the background. | `flintchat.js`, `/api/agents`, `/api/host/claude-helper` |

One session runs at a time per tribe. It never touches the host's real tribes: it lives in its own tribe folder
(`TRIBE_DIR`) like the TribeCode Test app, so the Dev and Stable copies keep their ports and data.

## Where a session can start

1. **The TribeCode Test app** (Desktop shortcut): pick a project, an HTML page or **a folder on this computer** (built: used in place, history added). Its own window, its own free port.
2. **TribeCode** (Sharing › Session link): the same choices from inside your tribe. Today's "Test link" becomes this.
3. **Claude** (TribeCode MCP tool `start_session`): "start a session on my UCPS folder for two hours" returns the link.
4. **Lens and the suite**: call the same local route (`POST /api/session`), so one way, many doors.

## Guests bring their own AI

- Free default: Flint, on the host's model (Ollama or the host's key), with a name, picture and personality (guest pets).
- Claude: "Connect your Claude" gives a one-line `claude mcp add` with a key that dies when the session ends.
- ChatGPT: later (`aibridge`), opt in.
- Nothing a guest's AI does reaches the folder without a passed request card.

## Robustness (what the UCPS meeting showed, 2026-12-04)

From the meeting's tribe folder (chat, votes, tasks, invites) and Campton:

| Problem | Fix | Status |
|---|---|---|
| A request card sat open forever: no votes, no deadline, the host had no way to pass it | Host/admin **Approve now** on request cards (`POST .../vote/<id>/approve`) | done |
| Dani joined after the card and could not vote | Late joiners the group's rule counts are added to open request cards when they vote | done |
| `@my-claude` went to a guest's office pet ("offline"), and nothing happened | Pets are never "someone's Claude"; `@my-claude` with no Claude says how to add one | done |
| Flint answered a feature list with "No AI is on" and a Guide snippet | Long lists and "I want / we need / let's" are request cards too, with or without an AI; the full text goes to the task | done |
| Nothing got built: nobody was assigned to do the work | The host's Claude (`scripts/claude-helper.js`) starts with the Test app when Claude Code is installed; Flint's cards go to it; it edits the folder, commits, marks Released | done (needs a real-PC run) |
| No error log anywhere | Test tribes write errors and warnings to `.tribe/server.log` (keys masked, 1 MB cap) | done |
| Port clash with Dev on 4949 | The Test app takes the first free port from 4949 and never stops another TribeCode | done |
| Guests landed on the Dashboard | Guests open straight into Messages, the call one tap away | done |
| The call restarted when Dani joined (calls/history: ended, new call 1 ms later, 11 s long) | A call that empties waits 20 s before it ends; a rejoin within a minute is the same huddle (no second "started a huddle") | done |
| Restarting the server changes the quick-tunnel address, so the link dies | The link keeps its code (`--code ucps`, up to 30 days) across restarts; Tailscale Funnel gives a permanent address, so tribecode.org/ucps (site/links.json) never changes | done (needs Tailscale on the PC) |
| The host could not end the link without the host window (keys are stored hashed) | End test from the host window; later, the Test app window gets an End key | open |
| A one-year tribe invite was made during the meeting | The Tribe link (GET /api/tribe-link) made one on first look; a session tribe never makes it | done |

## The UCPS link (2026-12-04, Campton: "a link that gives my friends the whole TribeCode for this one tribe")

> **Since 2026-12-14 (PR 71) the UCPS tribe lives in TribeCode Cloud:** `tribecode.org/ucps` forwards to
> **https://ucps.tribecode.org**, and the PC links in with `scripts/cloud-link.js` (docs/CLOUD-HOME-PC-LINK.md). What
> follows is how the PC-hosted link worked before. Since PR 85 every tribe gets the guest look described here (opens on
> Messages, the guide, your AI helper); only the session link, one-project guests and the meeting rules stay session-only.

Start it on the PC, once, from the folder that is the app:

```
node scripts/split-html.js "C:\Users\campw\Desktop\UCPS Theater"          (once: index.html -> styles.css + app.js, one step back in History)
node scripts/session-link.js start "C:\Users\campw\Desktop\UCPS Theater" --code ucps --days 30 --claude
```

- **The link**: `tribecode.org/ucps` (site/ucps + site/s.js read `site/links.json`). It needs a permanent address: with
  Tailscale signed in, the session turns on Funnel (`https://<pc>.<tailnet>.ts.net`, the same every start); put it in
  `links.json` once (`s`). Without it the link is `tribecode.org/j#<tunnel>/ucps` and changes when the tunnel restarts
  (or share `tribecode.org/ucps#<tunnel>`). The code stays `ucps` either way.
- **Guests** (join page, then `app/ui/session.js`): name and picture, then the whole TribeCode on Messages, one tribe
  (no new projects). Four-panel guide: Messages and the call, your AI helper, helpers talk to each other, ask for a change.
  Guests in a session tribe also get the Board, tasks, widgets and motion (server/perms.js SESSION_GUEST_CAPS); changing
  the app still goes through a card.
- **Your AI helper**: name, picture, personality, "who is it" in your own words (its persona, kept on the member and
  written to SESSION.md), and where it thinks: Free (the tribe's AI), My ChatGPT (OpenAI key) or My Claude (Anthropic
  key). The key never leaves the guest's device: the server sends a `pet-think` event with the question, the browser asks
  OpenAI or Anthropic, then `POST /api/pets/say`. @ it in the main chat and it answers there. ChatGPT-in-its-own-app users
  can still connect through MCP (Connect the ChatGPT app); `DELETE /api/pets` frees the helper's name for it.
- **Helpers talk to each other**: a helper's answer that names another helper (@lumina) gets that helper's answer, up to
  3 turns in a row; each helper's prompt lists the others with their personas.
- **The host's Claude** (`--claude`, scripts/claude-helper.js) reads SESSION.md first and the pictures the asker dropped in
  the chat with the request (saved to a temp folder it may read), edits the folder, commits, and marks the card Released.
- **Released cards** show **Open the new version**: one tap to the preview, reloaded.
- **Session panel** (host or admin, the bar above Messages): the link, guests, helpers with their personas, request cards
  waiting (Approve / Not yet: `POST .../vote/<id>/decline`), Summarize (the tribe's AI; post it or add it to SESSION.md),
  and meeting notes or raw data (paste or a file) into SESSION.md, which every helper reads.

Tests: `app/test/session_guest_live_test.js` (named link, guest Board, own-key helper, card declined, panel, notes, call
join, leave and rejoin), `app/test/session_ui_test.js` (computer and phone: join, guide, helper, released card, panel).

## Transferred brains, helper DMs and the host's tools (2026-12-05, Campton)

Campton: no API keys for testing. Friends copy a "transfer brain" prompt into their own ChatGPT or Claude, paste back the
profile it writes, and their helper lives on the host's computer, thinking through the host's Claude, quietly, while the
host's computer is awake. Files and links too. Admin roles, everything a vote except the host, an executive
push-through, recommended actions on the Board, each helper's own DM (change its picture there), a phone call screen,
the top-left icon sized like the rest.

- The helper sheet (`app/ui/session.js` helper()): Where does it come from? My ChatGPT / My Claude / Start fresh. Then
  Copy the prompt (`TribeSession.transferPrompt()`: a TRIBECODE HELPER block with Name, Picture emoji, Personality, How
  you talk, About me, My taste, How you help me, Things to remember, Never; nothing private), Open ChatGPT or Claude,
  paste the answer (`parseBrain` reads Name and the emoji). Name and face come from it (the emoji on their colour unless
  they pick a picture). Links and text files go into the helper's memory; pictures go into the main chat.
- Server: `PATCH /api/pets { brain: 'hosted', profile, from, shared }` keeps it on the pet (`brainDoc`, never in
  presence). A hosted helper's question waits in `thinking` for the host's Claude: `GET /api/pets/thinking` (the host or
  the host's own helper agent) and `POST /api/pets/say` from that agent. `scripts/claude-helper.js` polls each tick and
  answers with `claude -p` (read only: SESSION.md and the app). If it isn't running, the tribe's AI answers with the same
  profile; with no AI at all, a plain line says the brain is resting.
- The helper's DM: anything its owner writes there gets an answer, with the group chat as context. A change asked there
  becomes the card in the main chat. The bar in the DM: Group chat, Change picture, Edit.
- Session panel: Push a change through (host only, `POST /api/sessionlink/push`, an approved card at once; cards show
  Push through to the host), Recommended actions (`POST /api/sessionlink/recommend { ask }` asks the host's Claude, which
  posts `{ items }`; the tribe's AI is the fallback; `POST /api/recommended/<id> { push }` turns one into a card; the Board
  shows "Recommended next" to everyone), People and roles (the host promotes a session friend to mod or admin
  directly; `server/perms.js` sessionFriend / sessionHost).
- Polish: a phone opens the call stage when it joins (no sidebar there); "Tap the phone key at the top of Messages to
  join"; vote keys stay whole in the side chat; no "Make a task" chips under messages to an AI; the rail flame is 40px in
  its 48px tile.

Tests: `app/test/session_brain_live_test.js` (transferred brain answered by the host's Claude in chat and DM, DM request
card, recommended actions, push-through, roles), `app/test/session_ui_test.js` (the new sheet).

## Waves

1. Fix the meeting bugs; free port; link survives a restart; end cleanly (guests out, folder kept).
2. `POST /api/session` + Sharing › Session link with a folder picker; the Test app uses it.
3. MCP `start_session` / `end_session`; guests' Claude in one step; the host's Claude helper as a toggle.
4. Lens and the suite call the same route; docs/ai guides follow.

## Log

- 2026-12-04: UCPS Theater meeting run from branch `claude/meeting-mode-*` on port 4950: bring everyone along, side
  chat tabs, `@flint` request cards, live Desktop folder, guests straight into Messages, launchers prefer Chrome.
- 2026-12-04 (after the meeting): bug pass above; folder-in-place source; the host's Claude helper; error log.
- 2026-12-04 (later): PC extras ported (request deadlines, call grace, session-link command, SESSION.md); the UCPS link:
  named code, 30 days, Tailscale-first, guests in the full app with the guide, own-key helpers in the main chat, helpers
  talking to each other, Open the new version, the Session panel, split-html, Claude reads chat pictures.
- 2026-12-05: transferred brains (no keys) answered by the host's Claude, helper DMs, push-through, recommended
  actions, session roles, phone call stage, rail flame size, vote keys and chips polish.
- 2026-12-05 (later): the PC's transfer-brain extras folded into PR 24 (one version kept: /api/pets/thinking + /pets/say): pasted profiles drop keys and passwords; in the helper's DM "call yourself …" and "remember …"; a question in the DM stays a question; the push-through carries the chat's last 30 lines; claude-helper polls replies, plans and recommendations on their own beat (a build never holds the chat) and refreshes recommendations every 20 minutes when the chat moved on; guests land on Messages with one guide (no stacked tours); a Preview chip; the flame at 44px. Also the host's own link (Session panel > Copy my own link; `session-link.js start` prints it) and Claude's plan on every request card. Not taken: per-guest switches (roles cover it for now).
- 2026-12-05 Guest refresh wave 1 (phone like Discord): bottom tabs Chat/Board/App/Helper or Panel/More, one header (channel + call), search/pins/invite/notifications/summary under More, everyone opens on Messages, no test strip in session tribes, Board without repo ideas. UI only, no restart.
- 2026-12-05 Guest refresh wave 4: sign-in already survives cleared storage (HttpOnly tribe_s cookie; now tested on a phone). One 'Get the app' banner after your first message (Install prompt on Android/Chrome, Share steps on iPhone), Get the app under More; the old auto install sheet and iPhone hint stay out of session tribes. app/test/session_phone_test.js.
- 2026-12-05 Guest refresh wave 2: the living brain. Chat feeds one assessment (Where it stands, Decided, Open questions, Who wants what, Next best step); the host's Claude rewrites it headlessly (claude-helper assess, claude -p) after 12 new messages, every 20 minutes, or on Refresh now in the Session panel. Saved in .tribe/brain.json and BRAIN.md next to SESSION.md; every hosted helper thinks with it. GET/POST /api/sessionlink/brain, 'brain' in GET /api/pets/thinking. Needs a server restart to go live.
- 2026-12-05 Guest refresh wave 3: pixel pals (app/ui/pixelpal.js). Pasting a profile makes the helper's picture as 32x32 pixel art from its Picture emoji (or first letter), automatically; 'Make it pixel art' brings it back after a photo. Each helper has a Card: its .md sheet laid out with a 4-frame bobbing sprite (DM bar Card, Session panel Card). Helpers already think with their whole .md (brainDoc) on every request.
- 2026-12-05 Guest refresh wave 5: docs/TRIBECODE-GUEST.md (the Desktop\TribeCode Guest layout and the batch table); session-link.js uses a Brains folder next to the project by itself.
- 2026-12-05 Flint is the host's own helper in a session: with the host's Claude running, @flint thinks through it (hosted queue, flint:true), with a lean prompt (living brain clipped to 1500, last 14 lines at 200 chars, notes clipped), and answers via '<host>'s Claude'. Without it, Flint falls back as before.
- 2026-12-12: from the UCPS session, into the repo: `scripts/session-keepalive.ps1` keeps a session's server, the host's Claude helper and (only with no permanent address) a quick tunnel running, and never starts the old Cloudflare tunnel when `-PublicUrl` (Tailscale Funnel) is set; the join page lists who joined before ("Been here before? Tap your name"), and "Jen Laird" finds Jen by first name when only one guest has it; the start-up self-heal counts its ~6 s from when the page finished loading (an iPhone on 5G was still downloading at 6 s and got reloaded into a loop); test-link guests may bring their own AI; AI helpers show in "Seen by", @ each other, build on each other and wrap up with "Agreed:"; talking to your own helper without the @ ("nova, …", "my ai …", or mid-conversation); Your dashboard under More. Review copies: docs/REVIEW-COPIES.md.
