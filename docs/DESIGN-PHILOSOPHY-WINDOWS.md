# Design philosophy: small agent windows

A section for `docs/DESIGN-PHILOSOPHY.md`. That file is being written on another branch (`feat/dm-window`), so this one stands alone until the two are merged; then it becomes its "Windows" section and this file goes.

It covers the small windows an AI helper lives in: the desk pet (`app/ui/deskpet.*`), a helper's own chat, and any later pop-out. It is drawn from **Lens Chat**, read on Campton's desktop on 2026-12-06 (`LensUI`: the pet chat screenshot in `handoff-inbox/pets-maker-chat/chat-dark.png`, `src/ai/AskPanel.css`, and Lens home's chat in `src/browser`), and it sits under `docs/DESIGN-SYSTEM.md` and `CAMPTON_PHILOSOPHY.md`, which win where they are more specific.

## What Lens Chat does, and what we keep

| Lens Chat | In TribeCode's windows |
|---|---|
| The top is the helper: its pixel face in a rounded tile, its name in bold, one quiet line under it ("Talking to Lens"), and a single control on the right. | The same. The line says where it thinks ("No AI · everything stays here", "Thinks on this computer · qwen3"). Pressing the face opens its profile. |
| Almost everything is monochrome. The only colour on screen is the pet. | Surfaces and text stay on tokens. The one colour is the accent, on your own bubbles and the send button, and the person may change it. |
| Your bubble is a solid, high-contrast fill on the right. The helper's is a bordered surface on the left with a small label for who spoke. | Yours: the accent, with black or white text chosen by measured contrast. The helper's: `--surface` with a 1px `--edge`. Under each answer, one small label says which brain answered. |
| A small note under a bubble says where it went ("To connected apps"). | The same slot holds the tier label and at most two text links (Undo, Open it, Brain settings). No buttons inside bubbles. |
| One composer: a rounded well, the placeholder "Message Ember", and a square send button that is dim until there is something to send. | The same, 36px send button, "Message <name>". Enter sends, Shift Enter makes a line. Typing `/` lists commands above the well. |
| An empty chat is calm: a title, one line, a 2x2 grid of things to try. | The same, with the portrait as the one hero of the screen. |
| A tier badge and a privacy line live in the header; a hint row with keys sits under the input. | The tier is in the header line and under each answer. We dropped the hint row: the placeholder and `/` are enough. |
| The well uses an inset shadow, and panels may carry a soft panel shadow. | **Not kept.** TribeCode is flatter than Lens: no shadows at all. The well is a surface with a border that steps brighter on focus. |

## Rules

1. **The helper is the header.** Face, name, one status line. No app title, no logo, no breadcrumbs. The window is the helper.
2. **One hero.** The portrait is the only picture. It is pixel art drawn crisp (`image-rendering: pixelated`), in a square tile with a 1px border. It never floats loose and never glows.
3. **Small life, never restless.** The portrait blinks and its mark twinkles every few seconds; it reacts when you send and when an answer lands. It holds still under reduced motion and when the window is hidden. It does not walk, bounce or call for attention (presence level "Passive").
4. **Two bubble kinds, nothing else in the stream.** Yours and the helper's. A card appears only when the person must do something (the copy-and-paste brain). System news is a toast with Undo.
5. **Say who answered.** No AI · On this computer · Pasted by you · Your key. Small, under the answer, always.
6. **One well.** One input and one button. Everything else (new chat, folders, settings) lives in the list or the header.
7. **The list is a drawer on small windows.** At 760px and under the chats and folders slide over the chat and close with a tap outside or Escape. A desktop pet's chat window is small, so this is the normal case there.
8. **Settings are a page in the same window,** not a second window: five short sections, one open at a time, each row saying its current state when closed.
9. **Themes change colour, never layout.** A theme is an accent, a tint and dark or light. The tint only moves the surface steps (canvas, surface, raised, edge) along one hue at low strength, so the luminance ladder that gives the UI its depth is unchanged. Text colour stays on tokens. Every accent is checked for 4.5:1.
10. **The helper may restyle its own window, and only that.** It proposes; the rules check; Undo sits under its answer. It never changes the main app's theme.
11. **The pet alone is a tile, not a ghost.** The desktop pet window is exactly the size of the portrait tile: a solid matte square with a 1px border, always on top, dragged by the picture, pressed to open the chat. Nothing see-through hangs over other apps, so nothing needs to pass clicks through, and it reads the same on every OS.
12. **Sizes.** Header 56px. Portrait 40px in the header, 144px on the empty chat, 120px as the desktop pet. Bubbles 16px corners with a 6px tail corner, at most 78% wide (86% on small windows). Every control at least 36px.
13. **Plain words.** "Brain", not "model provider". "On this computer", not "local inference". "Kept on this device only." No exclamation marks.

## Checklist for a new window

- Does the header show only the helper and one line?
- Is there exactly one picture and one accent colour?
- Does every answer say who answered?
- Does it work at 340px wide, and with reduced motion?
- Can everything it changes be undone from where it happened?
- With no AI connected, is it still useful and honest?
