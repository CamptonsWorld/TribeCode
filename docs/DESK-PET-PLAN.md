# Desk pet: study plan

Status: wave 1 live in v0.52.0; wave 2 (reach it from the app) built, not on a real PC yet   ·   Owner thread: the "desk pets" session, 2026-12-06

Related: [DESIGN-PHILOSOPHY.md §15](DESIGN-PHILOSOPHY.md) (how small agent windows look, learned from Lens Chat), [SESSION-LINKS.md](SESSION-LINKS.md) (helpers and transfer brains), `CAMPTON_PHILOSOPHY.md` §4 (generated pixel art), §7 (AI tiers, the presence ladder).

## The ask

Campton, 2026-12-06, in full:

> Make sure to change Nova's picture to the pixelated version of the inspiration image that I sent you, and have a system for the profile images of these inspiratory images or descriptions with our tokenless pixel generator. But if you need a brain for it and the brain is connected, you can use Opus to flourish it, to make it appropriate for the profile icon and build out its animated feature set, desktop, pet, agent window type feature. And we're going to need to have a standalone version of this agent desktop chat feature app where people can plug in their own brain and then have a custom themed overlay and profile picture for their desktop agent, similar to the foundational design UI of Lens Chat. You can go ahead and sense any necessary files to find Lens Chat on my desktop to mimic an initial version of our chat, and then add that to the design philosophy for these windows.

> Desktop pet feature app should be Fable assessed, recommended, studied, understood. And with our design being sleek and minimal, such as just the profile picture, profile settings, brain settings, personality data, local only arrangement, and themed chat that it can change itself through talking with it, and then chat logs, chat commands, separate chats, folders, design documents, design ability, and the most simple user-friendly UI for this possible in a lightweight way. Assess if this is better written in Rust and understand this throughout the entire process. Build with the scaffolding of Opus and then do Fable assessments to suggest features, flourish design items, and hunt for bugs.

## What it's for

A person who wants one small, friendly AI on their desktop that is theirs: its own face, its own way of talking, its own colours, and a brain they choose. It sits in a corner as a picture that blinks. Press it and a small chat opens. Nothing leaves the computer unless they plug in a brain that needs it. It is the helper from a TribeCode session (Nova, Lumina), taken out of the session and given a home.

## Research

**Desk pets and desktop agents today**

| App | Stack | What to learn |
|---|---|---|
| Lens pets (Campton's own, `LensUI` `docs/plans/pets.md` §10, merged 2026-12-04) | Tauri 2 + Rust, React windows `petmaker` and `petchat` | The same split we recommend: Rust owns windows and the chat log, web owns the surfaces. Its pet chat is the design reference (see the windows doc). |
| [OpenPets](https://github.com/alvinunreal/openpets) (MIT) | Electron, TypeScript | Agents talk to the pet over a local MCP server (`status`, `react`, `say`), guarded by a per-run token; speech is filtered for paths and secrets. A good later wave: let Claude Code make the pet react. |
| [lil-buddy](https://dev.to/cjlogic/i-built-a-desktop-ai-companion-that-walks-across-your-screen-tauri-rust-285j) (MIT) | Tauri 2, React, Rust | Personas, a tray, custom themes, local only. Close to this ask. |
| Shimeji, VPet, WindowPet, Codex pets | native, C#, Tauri | Walking sprites that roam the screen. Charming, and the first thing people turn off. We start at "Passive" on the presence ladder: it blinks, it does not roam. |

Patterns were read, no code was copied.

**Bring your own brain.** Four doors, in the order of the AI tiers:

1. **No AI.** The pet's own commands (look, notes, chats, documents). Always works.
2. **On this computer.** Ollama (`/api/chat`, `/api/tags`), which TribeCode already speaks (`server/brain.js`). Ollama accepts requests from `localhost` pages and from Tauri windows by default.
3. **Your ChatGPT or Claude, by copy and paste.** No key and no sign-in: the pet shows a card, you copy the question into your own app and paste the answer back. This is the session's "transfer brain" idea and the AI bridge's Copy out / Paste back, used per message. We never handle anyone's subscription or tokens.
4. **Your own key.** Claude, ChatGPT, or any service that speaks the same chat format (LM Studio, a home server). The key stays on the device, is never shown again, never logged and never put in an address.

**Rust or web?** Short answer: **the shell in Rust (Tauri 2, which the repo already has), the surfaces in the same plain JS and CSS as the rest of TribeCode. Do not rewrite the pet in Rust.**

| | Web in Tauri 2 (recommended) | All Rust (egui / iced / Slint) | Electron |
|---|---|---|---|
| Installer | about 3 to 10 MB | about 2 to 6 MB | about 80 to 150 MB |
| Memory, idle | a webview: roughly 15 to 110 MB depending on the OS ([one overlay measured 14 MB on Windows 11, 20 to 110 MB across macOS versions](https://dev.to/manasightgg/why-i-chose-tauri-v2-for-a-desktop-overlay-in-2026-597h)) | about 5 to 20 MB | 150 MB and up |
| Always on top, no frame, no taskbar | window options, no Rust code | yes | yes |
| See-through window | Windows and Linux: an option. macOS: needs `macOSPrivateApi` (no Mac App Store) | yes | yes |
| Clicks pass through the empty parts | not per pixel. Either keep the window as small as the pet (what we do, so it is not needed), or poll the cursor in Rust and toggle `setIgnoreCursorEvents` | yes, own hit-testing | per window, with forwarding |
| Over fullscreen apps on macOS | needs the `tauri-nspanel` plugin | manual | manual |
| Shares TribeCode's tokens, themes, chat rules, tests | yes, the same files | no: a second UI toolkit, a second look to keep true | yes |
| Text, emoji, IME, accessibility, markdown | the browser's | each toolkit's own, weaker | the browser's |
| Can we build it here | the web part yes; **Rust only compiles in CI** | every change is a CI round trip | yes |

Only the linked overlay measurement is a real number; the other sizes are rough, from general experience, and nothing was measured here.

Why this, plainly:

- The pet is a picture and a chat. The chat is text, and browsers are the best text toolkit there is. An all-Rust chat would be a second control style, which breaks "one way to do each thing".
- What Rust is truly needed for is small and can wait: a tray icon, start with the computer, the key in the OS keychain instead of browser storage, calming down for fullscreen apps and games, and (only if the pet ever roams) click-through.
- Wave 1 needs **no Rust code at all**: the windows are opened from JS with options, and one small capability file says what they may do. That matters because a Rust mistake here is only found in CI.
- If idle memory ever matters (the pet is on all day), the cheap win is not a rewrite: keep the pet window as a tiny native Rust window that draws the sprite sheet, and open the web chat only when pressed. That is wave 4, and it is the one place a little pure Rust earns its keep.

## Gaps filled

- **States.** No chats yet (the pet is the hero, four things to try). Thinking (three square dots; the pet twinkles). A brain that fails (says why in plain words, a link to Brain settings, never the key). Storage full (says so, points to export).
- **Honest tiers.** Every answer says who answered: No AI · On this computer · Pasted by you · Your key.
- **A model only proposes a look.** With a brain connected, the reply may end in one `THEME:` line. The same rules check it; anything malformed is dropped. Undo sits under the answer.
- **Not every colour word is a request.** "What does a blue whale eat" changes nothing. Only asks ("make it…", "go light", "use your colours", "/theme …") do.
- **Contrast.** Whatever colour is asked for, text on it is black or white by measured contrast, and accent-coloured text is nudged until it reads at 4.5:1.
- **Undo.** Look changes, deleted chats, deleted documents, removed folders and emptied chats all offer Undo. Delete everything asks first.
- **Privacy.** One switch stops keeping chats. The key lives in its own slot, so exports and the saved state never contain it. The picture maker never sends the picture anywhere; "Polish it with an AI" sends only the 48x48 grid as text.
- **Reduced motion.** The portrait holds still; bubbles do not rise.
- **Phones and narrow windows.** One layout: at 760 px and under, the list slides over. The small desktop chat window uses the same layout.
- **Presence ladder.** Wave 1 is "Passive": it blinks and twinkles, reacts when you send, and never moves on its own.
- **Finding the eyes is a guess.** It works on clear faces and can miss on painted ones, so the maker lets you press each eye, and the built-in portraits have theirs set by hand.

## Design

The feature set, kept to the list in the ask:

| Part | What it is |
|---|---|
| Profile picture | A 48x48 pixel portrait from an inspiration picture, from a few words, or a built-in (Nova, Lumina). It blinks and its mark twinkles. |
| Profile settings | Name, and a few words about it. |
| Brain settings | No AI · On this computer · Your ChatGPT or Claude (copy and paste) · Your own key. |
| Personality data | Plain text you can read and change. "Bring it from ChatGPT or Claude" copies one prompt and takes back a `DESK PET` block. Notes it was asked to remember are listed, each with a remove button. |
| Local only | Everything in this app on this device. One line under the list says so. Export in one press. |
| Themed chat it can change | "make it moss green", "go light", "use your colours", "bigger text", "reset the look". A theme is three things: an accent, a tint for the surfaces, dark or light. |
| Chat logs | Each chat is its log. `/export` or the chat's menu saves it as `.md`. |
| Chat commands | `/help /new /theme /name /remember /forget /doc /design /folder /export /clear /brain /look`. Type `/` to see them. |
| Separate chats, folders | New chat; folders that fold; move, rename, delete from each row's menu. |
| Design documents | Plain `.md` notes kept beside the chats, in a reading layout. `/doc` saves the last answer. |
| Design ability | `/design a reading app` starts a design document with the current colours written in. It can re-theme itself. With a brain it can fill the document. |

How the pixel portrait is made (no AI): crop → take a colour cast out if asked → stretch the lightness and push the colour (so a dim painting still gives clear flat colours) → choose about 14 colours with k-means in OKLab, the middle of the picture counting for more → each 48x48 cell takes its most common colour, never a blend → fold the backdrop's rare colours into its main three → remove stray single pixels → find the brightest warm spot (the star, the ember) and the eyes → draw the eyes as a lash line and a pupil. The idle animation is eight frames: the mark grows into a small cross of square pixels in two palette colours and shrinks again, then one blink. No glow.

Where an AI helps (Opus is good at it): the portrait is plain text (a colour list and a 48x48 grid of digits). `refinePrompt()` asks a model to redraw that grid as cleaner pixel art in the same format; `refined()` checks the reply and refuses anything malformed. In the maker this is "Polish it with an AI": ask the connected brain, or copy the text to your own Claude and paste the answer back. The original picture is never sent.

Screens: `docs/screenshots/deskpet-*.png` (desktop 1400x900, phone 390x844, the pet window).

## Waves

- [x] **Wave 1 (this branch).** `app/ui/pixelportrait.js` (portraits from pictures and words, idle frames, look notes, text format, refine hook) · Nova's and Lumina's portraits in `app/ui/assets/pets/` · helpers named Nova or Lumina get their portrait in the app's pixel pals · `app/ui/deskpet.html` + `.js` + `.css` (the chat, the pet alone with `?pet=1`, four brains, look by talking, chats, folders, documents, commands, logs) · `app/src-tauri/capabilities/deskpet.json` · test `app/test/deskpet_test.js`.
- [x] **Wave 2: reach it from the app** (2026-12-06, `app/ui/deskpetlink.js`, test `deskpet_link_test.js`; the profile-menu row and the saved picture back to the helper are not done). A Ctrl K entry and a row in the profile menu that open the chat window (`TribeDeskPet.open()`); in a session, "Take my helper to the desktop" fills the pet from the helper's sheet. The pet's saved picture becomes the helper's picture (one line in `session.js`, see Decisions).
- [ ] **Wave 3: its own small app.** A second Tauri config (`TribeCode Pet`) with a tray icon, start with the computer, the key in the OS keychain, chats as `.md` files in a folder the person picks, remembered window place, calm-down for fullscreen and games.
- [ ] **Wave 4: lighter and livelier.** The pet window as a tiny native Rust window; presence levels Lively and Showtime; a local MCP tool so Claude Code can make the pet react and speak; several pets.

## Decisions

- 2026-12-06 **Decided:** Tauri 2 shell + plain web surfaces. No all-Rust rewrite.
- 2026-12-06 **Decided:** the pet window is as small as the pet, so no click-through and no Rust in wave 1.
- 2026-12-06 **Decided:** the copy-and-paste brain works per message, as a card in the chat.
- 2026-12-06 **Decided:** portraits are 48x48, at most 36 colours, stored as text.
- 2026-12-06 **Decided:** British "colours" in the pet's words, matching the session's helper text.
- **Open:** Nova's picture inside a running session is saved data on the host, set by Nova's owner. The code now gives any helper named Nova or Lumina the portrait on its card and when a fresh helper is named that; an existing Nova keeps her saved picture until her owner presses Save in "Your AI helper" after `session.js` (owned by another branch) uses `TribePixel.avatar(name)` for the default, or picks `app/ui/assets/pets/nova-256.png` by hand.
- **Open:** see-through corners on macOS need `macOSPrivateApi` and a Cargo feature. Left off: on macOS the pet is a square tile.
- **Open:** default model names for the key brain follow `session.js` (`claude-haiku-5-5`, `gpt-5-mini`); the field is free text.

## Proof

- `node app/test/deskpet_test.js`: 133 checks in headless Chromium (generator, theme rules, chat, commands, folders, documents, three brains with mocked services, key handling, the pet window, a 390 px phone, design-rule checks on the CSS).
- Looked at: desktop 1400x900 (empty, chat, settings), phone 390x844 (chat, list), the pet window.
- **Not checked:** inside the Tauri desktop app (the two windows, always on top, dragging, the capability file compiling in CI); a real Ollama; a real Claude or ChatGPT key; a real phone; macOS and Linux.

## Fable pass (2026-12-06)

Bugs found in the first build and fixed before the commit:

- Every bubble replayed its entrance on each redraw. Only new messages rise now.
- The composer drew a second focus ring inside the well (a specificity slip against the global `:focus-visible`).
- A message typed while the brain was thinking was silently dropped; it now stays in the box with a short note.
- `/new` with no chat open made two chats.
- The brain was sent the pet's own no-AI lines as if it had said them, and the turns could start with the pet or repeat a role. It now gets only the turns a brain answered, then the question.
- "give me a blue whale fact" re-themed the chat blue. A colour word alone no longer counts as an ask.
- The pet window stacked one storage listener per redraw.
- Dragging the pet with Tauri's drag region would have swallowed the press that opens the chat; it now starts the drag itself after 4px.
- A portrait's strongest colour was often too dark to be an accent (Nova's came out maroon); it is lifted into a clear mid tone.
- The backdrop pass could repaint dark hair as backdrop; it now only touches colours that mostly live on the picture's edges.
- "1 notes".

Suggestions, in the order they would earn their place:

1. **Take my helper to the desktop.** One button on a session helper's card that fills the desk pet from its sheet and picture. This is what makes the two features one.
2. **The pet reacts to Claude Code.** A local MCP tool (`pet_react`, `pet_say`) so the pet twinkles when a build passes and says one short line, like OpenPets and Lens pets do.
3. **Moods as frames.** Thinking (eyes up), pleased (a longer twinkle), asleep after ten quiet minutes (eyes closed, mark dim). All from the same portrait data.
4. **A look is a file.** Save and load a theme and portrait together as one `.md` (the personality notes already carry the picture), so friends can trade pets.
5. **Ask before a brain sees a document.** When a document is open and a cloud brain is on, a small line under the composer: "Nova can read this document. Turn off".
6. **Search across chats** in the list, once someone has more than about twenty.
7. **Cut:** if the copy-and-paste brain is rarely used per message, keep it only for bringing the personality over.
