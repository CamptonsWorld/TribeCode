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
