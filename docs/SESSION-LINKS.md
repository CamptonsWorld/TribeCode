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

1. **TribeCode** (Sharing › Session link): pick a folder, how long, who decides. Today's "Test link" becomes this.
2. **The TribeCode Test app** (Desktop shortcut): the same, as its own window and port.
3. **Claude** (TribeCode MCP tool `start_session`): "start a session on my UCPS folder for two hours" returns the link.
4. **Lens and the suite**: call the same local route (`POST /api/session`), so one way, many doors.

## Guests bring their own AI

- Free default: Flint, on the host's model (Ollama or the host's key), with a name, picture and personality (guest pets).
- Claude: "Connect your Claude" gives a one-line `claude mcp add` with a key that dies when the session ends.
- ChatGPT: later (`aibridge`), opt in.
- Nothing a guest's AI does reaches the folder without a passed request card.

## Robustness (what the meeting showed)

- Port clash: the Test app took 4949, which Dev also used. A session must pick a free port by itself and say which.
- Restarting the server changed the quick-tunnel address, so the link died. Restart must keep the link (named tunnel
  when the host has one, or re-announce the new address under the same short code).
- Guests landed on the Dashboard: fixed, guests open straight into Messages with the call one tap away.
- Bugs Campton saw in the meeting: _to fill from his list and the server logs._

## Waves

1. Fix the meeting bugs; free port; link survives a restart; end cleanly (guests out, folder kept).
2. `POST /api/session` + Sharing › Session link with a folder picker; the Test app uses it.
3. MCP `start_session` / `end_session`; guests' Claude in one step; the host's Claude helper as a toggle.
4. Lens and the suite call the same route; docs/ai guides follow.

## Log

- 2026-12-04: UCPS Theater meeting run from branch `claude/meeting-mode-*` on port 4950: bring everyone along, side
  chat tabs, `@flint` request cards, live Desktop folder, guests straight into Messages, launchers prefer Chrome.
