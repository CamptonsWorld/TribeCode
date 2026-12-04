# Tribe chat: study plan

Status: **wave 1 built** (PR open, `e2e_tribe_chat` passes; not yet seen on a real PC) (branch `claude/project-thread-4q3ljo`). Kept current until every wave is live. Hand-off at the end of this file (§10); a copy lives on Campton's PC in `Desktop\TribeCode-chat-handoff`.

## 1. The ask (Campton, 2026-12-04, verbatim)

> TribeCode chat should work identically to this in our own style, capture every flow frame, setting, and ability function and be relentless in testing and qa

> None of the tribe code features work for the chat, so be relentless in the upgrade of the chat and the functions within it. Ensure the server functionality works dynamically, and tell me what I need to do on my end to make this seamless for the user. Make sure we're caught up with this still.

> Move the friends icon to the bottom left, away from the bug information, so on. And from tribe code.

> Ensure end-to-end DMs work in our clever way. Optimistic front end with clever back end, updating when users log in together, and then a cloud option in case we want to make this robust and seamless. But ensure that friends can add each other. There's one-time logins. We use the best login features, cryptographic login signatures, and through other means necessary, suggest the best way. Do it, build it out, polish, test it.

A 30-second screen recording came with it (Discord desktop, a server named "TribeCode"). Stills: project files `tribecode-chat/refs/` (kept out of the repo). **Worked from stills only (one per second plus scene changes); the audio was not heard.**

## 2. Catalogue of the recording (every frame, flow, setting, ability)

| t | Screen | What is on it |
|---|---|---|
| 0–3 s | Text channel `#general` | Server rail (logo, servers, add, discover). Server header "TribeCode ▾" + add-people icon. Events, Server Boosts. **Text Channels ▾ +** with `# general` (hover: invite, settings). **Voice Channels ▾ +** with `🔊 General`. Header: threads, notifications, pinned, member list, search. Welcome card: "Welcome to TribeCode", checklist (Invite your friends, Personalize your server with an icon ✓, Send your first message, Add your first app, Unlock perks). Composer: +, gift, GIF, sticker, emoji, apps. User bar: avatar, name, activity, mic (muted, caret), headphones (deafened, caret), gear. Activity row above it ("Rocket League"). |
| 3 s | Join voice | One click on `🔊 General` joins. The channel turns green with a live timer (0:04), "Set a channel status ✎", your row under it with mute/deafen/activity icons, "Invite to Voice". **Voice Connected** panel above the user bar: signal icon, "General / TribeCode", noise suppression, disconnect; buttons camera, share screen, activities, soundboard. |
| 5–7 s | Voice stage + chat | Stage tiles: your avatar tile (muted icon, name, activity chip), an activity tile. "Invite to Voice", "Choose Activity". Chat beside the stage: "Welcome to General!", "This is the start of the General channel.", Edit Channel, composer "Message General", close ✕ (tooltip Close). |
| 8 s | Control bar | Mic + caret, camera + caret, **Share Your Screen** (tooltip), activities, soundboard, ⋯ (**More Options**), red hang up; left: invite; right: pop out, full screen. |
| 9–14 s | Screen share picker | Tabs **Applications · Entire Screen · Devices**; loading spinner then window thumbnails with titles; hover "Share Screen"; footer: stream preset "Gaming · Smoother video · 720p · 30fps", **SD / HD**, settings gear; a paid upsell bar (not copied). |
| 15–21 s | Back on stage | Timer counts (0:15, 0:21); tooltip More Options. |
| 22–25 s | Chat in voice | Typing in "Message General" beside the stage. |
| 26 s | Disconnect | Tooltip **Disconnect** on the Voice Connected panel; click leaves. |
| 27–28 s | Voice channel, empty | Big "General · No one is currently in voice · **Join Voice**" on a tinted stage. Sidebar back to the plain user bar. |
| 29 s | Back to `#general` | Welcome card again. |

Settings seen: mute and deafen (with device carets), camera, screen share quality (SD/HD, 720p/30fps preset), channel status, channel edit, invite to voice. Abilities seen: join/leave voice by click, live timer, who is in voice listed under the channel, chat inside a voice channel, share a window or a whole screen, pop-out and full-screen stage.

## 3. What TribeCode already has (audit, 2026-12-04)

| Piece | State | Where |
|---|---|---|
| Channels | Create, rename, archive, sections, announcements, backgrounds; reached only from the "# general ▾" dropdown | `server/channels.js`, `server/chan2.js`, `app/ui/channels.js`, `chan2.js`, `dm.js` |
| Messages | Send, edit, react, pins, GIFs, pictures, embeds, search, threads, read receipts; `e2e_chat2` passes | `server/index.js`, `chatx.js`, `chatrich.js` |
| Calls | One "huddle" per tribe server: WebRTC mesh (6 people), mute, deafen, hand, camera, screen, reactions, in-call chat, polls, lobby, ring, TURN config | `server/index.js` (huddle), `server/calls.js`, `app/ui/huddle.js`, `call.js` |
| Private messages | End-to-end sealed per device (P-256 ECDH + AES-GCM); only while the tribe's computer is reachable | `server/dm.js`, `app/ui/e2ee.js` |
| Friends | Friends tab in People, friend invites | `peoplepanel.js`, `friendinvite.js` |
| Sign-in | Invite links, provider sign-in, two-step (TOTP), passkeys (WebAuthn), trusted devices; two-step and passkeys off by default | `server/auth3.js`, `auth2.js`, `docs/ACCOUNTS.md` |
| Offline | GitHub mailbox (updates every minute), outbox on each device | `server/ghmailbox.js`, `docs/GITHUB-MAILBOX.md` |

**What Campton saw (2026-12-04):** "when I hit webcam, nothing pops up. When I hit closed captions, nothing pops up." Causes found:
- **Webcam:** the camera did turn on, but your own video only showed in the full call view (#/call), which nothing opened. The sidebar's huddle card had no video at all. Fixed: turning your camera (or a share) on opens the voice channel page at once with your tile playing; a private call opens the full call view.
- **Captions:** CC put a two-line strip inside the small huddle card in the sidebar, and the speech recognizer failed silently. In the desktop app (WebView2) the Web Speech API exists but cannot reach its speech service (`network` / `service-not-allowed` errors), so no line ever arrived and nothing said why. Fixed: captions show big on the stage for everyone in the call, and when this device can't caption it says so in one plain line (others' captions still show). Real captions inside the desktop app need on-device speech (wave 2).

**Why "none of it works" for real friends (also likely):** everything lives on one tribe computer. When that computer is off, asleep, or not reachable from a friend's network (no Tailscale, no tunnel), a friend sees nothing arrive and calls never connect. Calls on different networks also need a relay (TURN), which is set up by hand today. Confirming with Campton what he sees (asked 2026-12-04).

## 4. Design (TribeCode's own style)

Flat matte, tokens only, 1px borders, stroke icons from `icons.js`, no emoji in chrome, plain words. Discord's layout, TribeCode's look:

- **Channel list in the sidebar.** In Messages, the sidebar shows the tree: *Text channels* (+) and *Voice channels* (+), then *Direct messages*. Hover a channel: invite, settings. The dropdown stays for phones.
- **Voice channels.** Click joins. Joined channel shows a live timer in `--ok`, a status line, and who is in it with mute/deafen icons; "Invite to voice" row. Wave 1 has one voice channel per project (the existing huddle, named *General*); wave 2 adds several.
- **Voice bar.** Above the user bar while in voice: "Voice connected · General / <tribe>", disconnect; camera, share screen, more. The user bar gets mute and deafen toggles.
- **Friends button** moves from the top bar into the user bar at the bottom left (away from Report a bug and Help).
- **Voice channel page.** Empty: "General · No one is in voice yet · Join voice". In a call: the call stage (call.js) with the control bar, and the channel's chat beside it (close ✕).
- **Screen share picker.** Our own sheet before the browser's: *A window · Your whole screen · A browser tab* plus quality (Smooth 720p 30fps / Sharp 1080p 30fps / Text 1080p 5fps). Browsers do not list windows to a page, so the sheet sets the hint and the browser's own picker shows the real thumbnails. No upsell bar.
- **Captions on the stage:** CC in the control bar; the last two lines with names over the bottom of the stage; Caption my voice / Pause mine; End and write notes.
- **Camera pops up:** turning the camera on from anywhere opens the voice page with your video.
- **Welcome checklist** (wave 2) at the top of an empty channel: Invite your friends, Give your tribe a picture, Send your first message, Bring your agent. Each line ticks when done.

## 5. Private messages, friends and sign-in (recommendation)

Best fit for "optimistic front end, clever back end, cloud option":

1. **Optimistic send** (exists for channels; extend to private messages): the message shows at once with a clock, ticks when the tribe's computer stores it, and waits in the outbox when offline.
2. **Peer to peer when online together:** when both people are connected, sealed messages also go straight over the existing WebRTC data path, so they arrive even if the tribe computer stalls.
3. **Cloud relay (option):** a small store-and-forward relay that only ever holds sealed messages (it cannot read them) and passes call signalling and TURN. Same relay as Lens's planned "Lens Relay" (Cloudflare Worker + Durable Objects + Cloudflare Realtime TURN, generous free tier), so Lens Chat and TribeCode share it. Off until Campton picks it.
4. **Friends add each other:** a friend code (short, from your device key) and the invite link; both sides accept; friends sync across tribes on the relay.
5. **Sign-in:** passkeys first (WebAuthn, already built), one-time email or code links as the fallback, and each device signs its requests with its own key (Ed25519 or P-256), so no password is ever stored. Turn on passkeys by default once real devices pass `docs/REAL-DEVICE-CHECK.md`.

## 6. Waves

| Wave | Contents | Status |
|---|---|---|
| 1 | Friends button bottom left; channel tree in the sidebar; Voice channels section (huddle = General); voice bar; mute/deafen in the user bar (also before joining); voice channel page (empty + join); chat beside the stage; camera that opens the page; captions on the stage with a plain failure line; screen share picker with quality; tests | built |
| 2 | Captions inside the desktop app (on-device Whisper in a worker, or Windows speech through Tauri); several voice channels per project (server: per-room rosters) with a lasting text chat each; channel status; welcome checklist; friend codes; private messages optimistic + peer to peer | planned |
| 2a | Cloudflare relay for calls: Settings › Tribe & admin › Calls between homes (Turn Token ID + API Token, Save and test); server fetches 24 h credentials and caches them; token in `.tribe/secrets/cloudflare-turn.json` | built |
| 3 | Cloudflare relay for offline sealed messages and friends across tribes (Worker + Durable Objects, shared with Lens Relay), passkeys on by default | planned (Campton picked Cloudflare) |

## 7. Tests

- `app/test/e2e_tribe_chat.py`: two people in one tribe. Friends button in the user bar; channel tree lists text + voice channels; create a channel from the + ; join voice by click (fake media), both see each other under the channel with the timer; mute and deafen reflect for the other person; voice bar disconnect; voice page empty state + Join voice; chat beside the stage sends to the channel; screen share picker options and quality; welcome checklist ticks after the first message; 390 px phone has no sideways scroll.
- Overlay parity: `scripts/dev/chat-parity.py` renders our screens at 1280×720 next to the stills (project files `tribecode-chat/parity/`).

## 8. What Campton needs to do (seamless for users)

1. **Calls between different homes need a relay.** Campton picked Cloudflare. Steps: free account at dash.cloudflare.com › Realtime › TURN Server › Create (name it Lens Relay) › copy the Turn Token ID and API Token › TribeCode on the tribe's computer › Settings › Tribe & admin › Calls between homes › paste both › Save and test. The token stays on that computer.
2. **The tribe's computer must be reachable.** Today that is your PC with Tailscale. For friends to chat when your PC sleeps, turn on the GitHub mailbox (updates every minute) now, or choose the cloud relay in wave 3.
3. **Desktop app permissions:** the first time someone turns on the camera, Windows may ask. If nothing shows, Windows Settings › Privacy › Camera must allow desktop apps.
4. **Code signing** (already on the list): unsigned installers make Windows warn on first open, which scares new users away.

## 9. Decisions

- 2026-12-04: functional parity with the recording, TribeCode's look; no paid upsell copied.
- 2026-12-04: wave 1 keeps one voice channel per project (the existing call); several voice channels need server changes (wave 2).
- 2026-12-04: Campton picked the Cloudflare relay, shared with Lens.
- 2026-12-04: the chat beside the stage is the call's chat (saved with the call), until voice channels get their own lasting chat in wave 2.

## 10. Hand-off

- Branch `claude/project-thread-4q3ljo`. Wave 1 code: `app/ui/chatrail.js` + `chatrail.css` (channel tree, voice channels, voice bar, mute/deafen), `app/ui/voiceroom.js` + `voiceroom.css` (voice page, camera pop-up, captions, share picker, chat beside the stage), `app/ui/userbar.js` (Friends moved into the user bar), `app/ui/shell.js` (the tree replaces the old streams list, open by default), `app/ui/huddle.js` (share takes surface + quality), `app/ui/speech.js` (remembers why speech failed: `problem()`, `tribe:speech`). Test: `app/test/e2e_tribe_chat.py --shots` (shots to `TRIBE_SHOT_DIR`). Stills: project files `tribecode-chat/refs/`.
- Class prefixes `crl-` (tree) and `vx-` (voice page): `cr-` and `vr-` were already taken by cowork.css and versions.css.
- Next: wave 2 (see §6). Start with on-device captions for the desktop app, then server voice rooms.
- Coordinate with the agents/tribes work (PR 2, `docs/TRIBE-AGENTS-SEAMLESS.md`): it does not touch these files.
