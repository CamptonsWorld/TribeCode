# Test link, temporary mode, the TribeCode Test app and calls that work anywhere

Study plan and handoff for Campton's plan "TribeCode: Test Link and Assemble Plan" (2026-12-04), steps 0 to 2.
Branch `claude/project-thread-5jhcs2`. Related pages: `ONLINE-AND-SHARING.md` (the one Sharing sheet), `VOICE-VIDEO.md`
(calls), `ANY-LLM.md` and `TRIBE-AGENTS-SEAMLESS.md` (friends' AIs), `ROLES-AND-PERMISSIONS.md`.

## What Campton wants

> "The test link today should open a test tribe in my own testing environment. Let's create a new icon on the desktop
> for it, in addition to the dev mode for this testing standalone single purpose. It should work exactly as the tribe
> code works, but just a 24-hour example tribe. And the users should be able to add their agents to the chat. I think
> they use ChatGPT in the browser, so make it easy, and the overlay integrated, and the ability for their agents to
> message the messages chat to say hello."

Defaults Campton can change: the link lasts **today**, opens on the **project's live app**, guests may turn on
**Notes** (captions), and the test tribe lives on **Campton's PC** (Free cloud later).

## What already exists (build on it, don't add a second way)

| Piece | Where | What it gives us |
| --- | --- | --- |
| One-time guest pass | `server/index.js` `POST /api/invites { guest, hours }`, `joinByInvite` | A member with `guestUntil`; every key (and their AIs' keys) stops working after it (`stillValid`) |
| Join page | `app/ui/join.html` at `/join/<code>` | Name, optional picture, color, Join; phone device links; "link expired" states |
| Sharing sheet | `app/ui/tribeladder.js` | The one place for friends and links (Friends row) |
| Calls | `server/calls.js` (`/api/calls/ice`, `/api/calls/config`), `app/ui/huddle.js`, `call.js` | ICE servers from config; `relay-needed` when a peer fails |
| Friends' AIs | `server/agentauth.js` (OAuth with dynamic registration), `server/agentshub.js` (ChatGPT setup text), `app/ui/inviteagent.js` | ChatGPT on the web joins as "Riley's ChatGPT" and says hello when it connects |
| Desktop shortcuts | `scripts/desktop/Tools/Setup-TribeCode-Dev.ps1`, `Working/Start-Working.bat` | TribeCode Dev (:4848) and Release (:4747) |

## The one model

A **test link** is an invite with `test: true`. It is the guest pass grown up: many people may use it, everyone it lets
in is a guest until the link ends, it opens on one project, and it ends early with End test.

### Server (`server/testlink.js`)

- `GET /api/testlink` (host or admin): the test link that is running, or none.
- `POST /api/testlink { project, hours, opens }`: makes one (`opens`: `app` | `chat` | `call`). One at a time: making a
  new one ends the old one. Up to 30 guests.
- `DELETE /api/testlink`: End test. The link stops, every guest it let in is signed out at once (their sockets close),
  and a line in the project's chat says the test ended. Their messages and notes stay, under their name.
- A sweep every 30 s ends a test whose time ran out the same way.
- `GET /api/invites/<code>` adds `test: { opens, ends }` so the join page can say what it is.
- `joinByInvite`: a test guest's `guestUntil` is the link's end (not "a day after joining"), `testLink` is set, and they
  are in the one project only.

### What guests may do (temporary mode rules)

Guests are builders with `guestUntil` and `testLink`, so every existing guest check applies (no AI brain of the host's,
no ledger, no checks). On top of that `perms.can` refuses test guests (and their AIs) every capability except
**calls.start** and **agents.add**. So they look, chat, call, react and suggest (a refused
change becomes a request, `server/changereq.js`), and can't change the main app or invite anyone. The tribe's "Who
decides" setting still applies to everyone else. Guests see only the project the link opens on.

Campton's step 0 lets guests bring their own AI (ChatGPT). Their AI follows the same guest rules and stops when its
person does. Ordinary one-time guest passes still can't bring an AI.

### The friend's side

1. `/join/<code>` (the same join page): "Camp invited you to test Dani and Jen's learning experience", the time left,
   one name field, an optional picture, Join. No account, no download.
2. Join opens `/try/<code>` (`app/ui/trytest.html`): the project's live app full screen, with a slim bar on top:
   who's here, **Join call**, **Chat**, **Bring your AI**, and the time left.
3. Chat, Join call and Bring your AI open the real TribeCode beside the app (a drawer holding the app at that view), so
   calls, Notes (captions), screen share and AI sign-in are exactly what members use. Opens on `chat` or `call` starts
   with that drawer open.

### Campton's side

Sharing sheet › Friends › **Test link**: what it opens on (live app, chat, call), how long (2 hours, today, 3 days),
Make link. Then the link with Copy and QR, the time left, who has joined, and **End test**.

## The TribeCode Test app (step 0)

A third Desktop icon, **TribeCode Test**, beside TribeCode Release and TribeCode Dev:

- `scripts/desktop/Test/Start-Test.bat`: the same Working code (no second download), its own folder
  (`%USERPROFILE%\TribeCode-Test`) and its own port (**4949**), with `TRIBE_TEST_TRIBE=1`. It opens in an Edge app
  window so it never fights the desktop app's single window.
- On a fresh test tribe the page offers **Start the test tribe**: your name, and the project to copy in, listed from your
  real tribe (`%USERPROFILE%\TribeCode`) and TribeCode Dev's (`Desktop\TribeCode\Working\tribe-data`), or an example
  project. The project's app is copied (a git clone of its folder), so nothing in the real tribe changes.
  `POST /api/host/test-tribe` does it (this computer only, the app's own page only, test tribes only).
- It makes the 24-hour test link at once and shows it with Copy and QR. A banner shows the time left. After 24 hours or
  End test, guests are signed out.
- The https link: the test app's status line offers Make it permanent (Tailscale) like any tribe. Tailscale's Funnel
  serves one port per address, so while the test runs it points at 4949.
- Setup: `Set up TribeCode Dev.bat` now also makes the TribeCode Test shortcut (amber flame with a TEST tag).

## Friends' ChatGPT in the chat (step 0)

ChatGPT can't run inside TribeCode (OpenAI blocks embedding), so the integration goes both ways:

- Bring your AI › ChatGPT (`inviteagent.js`, text from `agentshub.js`): the four steps with Copy address, then
  "Riley's ChatGPT is connected" and what it last did. New: **ready prompts** to copy into ChatGPT: "Say hello in our
  TribeCode chat", "Summarize the chat", "Suggest an idea for <project>".
- The hello: ChatGPT uses the `reply` tool; ChatGPT asks its person to confirm the first message, then it shows in
  Messages with an AI tag.
- Later wave: TribeCode's chat as a card inside ChatGPT (MCP app widgets).

Limits to tell friends: ChatGPT on the web only; OpenAI doesn't say which plans include custom MCP servers; ChatGPT
answers when its person talks to it.

## Calls that work anywhere (step 2)

Settings › Tribe & admin › **Calls** (host only):

- **Cloudflare** (recommended, 1,000 GB free, then $0.05/GB): a TURN key id and API token. The server asks
  `POST https://rtc.live.cloudflare.com/v1/turn/keys/<id>/credentials/generate-ice-servers` (Bearer token, `ttl`) for
  short-lived passwords and caches them; the token never leaves the server.
- **Metered Open Relay** (20 GB a month free): app name and API key; the server asks
  `https://<app>.metered.live/api/v1/turn/credentials?apiKey=<key>`.
- **Test** fetches relay passwords now and says plainly whether it worked.
- Without a key calls behave as today. When a peer can't connect the call says so in plain words, and the host sees
  where to add a relay.

`GET /api/calls/ice` adds the relay's servers to the STUN list. Short-lived passwords live up to 24 h and are refreshed
an hour before they end.

## The meeting test (wave 2, Campton 2026-12-04)

Campton wants the Test tribe ready for a meeting today: Dani's UCPS Theater (one HTML file, made outside this repo) as
"Dani and Jen's learning experience", office pets that work, an approval board, and a link that reads tribecode.org.
TribeCode is pasting inspiration, chatting, and living notes from meetings, all starting from Messages, so the test turns
those on rather than adding new ones.

- **One-file experiences.** The start screen lists the newest .html files in Downloads and on the Desktop
  (`TRIBE_TEST_HTML` replaces where to look), named from their `<title>`. Picking one makes a project whose live app is
  that page (`test-projects/<name>/index.html`, a fresh git repo). A file named like UCPS is picked first. The file is
  never committed to this repo. "Call the project" renames it.
- **Office pets.** Gitcat and Claudio are AI helpers that belong to the host (`role: 'agent'`, `pet: true`), so they
  stand on the office floor like any helper. `@gitcat …` in Messages gets an answer from the pet, using the tribe's AI.
  A request ("add a starfield", "can you fix the title") becomes a Board task assigned to the pet, and the pet says so.
  Changes still reach the main app through How we decide (server/flintchat.js).
- **Approval board.** Setup asks "Everyone votes" (the council style with the whole group, majority) or "One person
  decides" (lead). It is the same group style the tribe already has (server/groupstyle.js).
- **AI and relay.** The Test tribe copies the real tribe's AI settings (`.tribe/llm.json` and the key file) and call
  relay, on this computer only, unless it already has its own.
- **tribecode.org link.** Setup starts a Cloudflare quick tunnel and so does every later start while a test runs. Once
  the tribe has an https address, invite links go through `https://tribecode.org/app/go.html#…` (server/site.js).
  The address behind it changes with each start. The strip always shows the current link.

## Status (2026-12-04, wave 1 built)

Built and tested in the cloud: the server (`server/testlink.js`), the sheet and strip (`app/ui/testlink.js`), the join
page words, the guest page (`app/ui/trytest.html`), the Test app's first screen (`app/ui/test-start.html`,
`POST /api/host/test-tribe`), the launcher and icon (`scripts/desktop/Test/`, `Tools/icons/tribecode-test.*`), the relay
(`server/calls.js`, `app/ui/relaysettings.js`) and ChatGPT's ready prompts (`app/ui/inviteagent.js`).

Not yet proven on real devices: the Edge app window and Tailscale on CAMPTOP, a call between two networks through
Cloudflare, ChatGPT's custom MCP sign-in from a guest account, iPhone Safari on `/try`.

Gotchas found while building: `#tl-*` ids belong to talent.js (its Escape handler removes `#tl-sheet`), so this feature
uses `tst-`. The live app iframe stays sandboxed without `allow-same-origin`, like the Dashboard's, so a project's code
can't read the guest's key.

## Tests

- `app/test/testlink_live_test.js`: make a link, join as a guest, guest can chat but not edit the app or invite, End
  test signs them out, time running out does the same.
- `app/test/calls_relay_test.js`: the relay config, a fake Cloudflare and Metered, Test, credentials never in public
  config.
- `app/test/test_link_ui_test.js`: the sheet, the strip, the join page words, the `/try` page with its bar and chat drawer, a phone, End test, Settings › Calls, the Test app's first screen; screenshots with `TRIBE_SHOTS_DIR`.

## Not in this wave

Free cloud as the test tribe's home (runs while the PC is off); ChatGPT widgets; voice channels beyond one call.

## Session links

Anyone can turn a folder on their own computer into a session that friends join, with the folder as the app and a
growing SESSION.md: see docs/SESSION-LINKS.md (`node scripts/session-link.js start "<folder>"`).
