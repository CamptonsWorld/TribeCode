# TribeCode design philosophy

The one page to read before any change to TribeCode, by a person or an AI agent. It says how TribeCode should look,
feel, read and behave, and why. It is distilled from Campton's standing rules and from:

- [`CAMPTON_PHILOSOPHY.md`](../CAMPTON_PHILOSOPHY.md): the beliefs shared by every Campton product.
- [`DESIGN-SYSTEM.md`](DESIGN-SYSTEM.md): the exact values (palette, radii, chat bubbles, navigation, motion tokens).
- [`design-tokens.json`](design-tokens.json): the same values for machines.
- [`MOBILE.md`](MOBILE.md): the phone layout.

This page holds the principles and the checks. It does not repeat hex values, sizes or token tables: look those up in
`DESIGN-SYSTEM.md`. If this page and `DESIGN-SYSTEM.md` disagree on a value, `DESIGN-SYSTEM.md` wins and this page gets
fixed in the same change.

Last reviewed: 2026-12-06.

## 1. The thesis

TribeCode is the campfire where a few friends and their AIs build one thing together. It should feel like a calm,
well-made tool: quiet surfaces, weighty controls, honest words, everything yours and reversible, with AI folded into
things you already do.

## 2. Look: flat matte

- **Flat and matte.** Solid surfaces. Depth comes only from luminance steps (canvas, surface, raised) and 1px borders.
- **Never:** glows, drop shadows, blur, see-through panels, gradients on surfaces or text, gloss, "AI sparkle".
- **Raised means lighter, never darker.** The thing you are on steps *up* one luminance level and gets a clear 1px
  border. A selected tile must not look sunk into the page (Campton, 2026-12-06: the tribe icon looked "pressed in").
  Press feedback is a short scale on the mark, not a darker hole.
- **Tokens only.** Every color, radius, duration and curve is a `var(--token)`. No palette hex and no raw duration in
  feature CSS. Themes change tokens, never layout or components.
- **One hero per screen.** Only the most important thing gets the raised card. Everything else is a plain card or a list.
- **Real content as flare.** A hero may carry a real picture from the project. Never decoration, never text on a picture.

## 3. Color

- Surfaces, text and resting controls stay monochrome. Color is earned.
- Ember is the one action color in every theme (primary buttons, the flame, the "you are here" pill, active links).
- Teal means live (connected, in a call, agents working). Indigo means other people. Green is only the online dot.
  Rose is only errors and destructive actions.
- Two colors per component: one fill and one ink.
- Body text reaches 4.5:1 on every surface in every theme (`node scripts/theme-contrast.js`).

## 4. Type

- Inter everywhere (Inter Display for big titles). Monospace only for real code, keyboard keys, file paths and IDs
  that a person copies. Never for labels.
- Tabular numbers where numbers update.
- A section is an eyebrow (what kind of thing) and a title (what it is). Never the same word in both.
- Long text gets a reading layout: line-height 1.6, about 65 characters per line.

## 5. Icons

- Stroke icons, 1.6px, Lucide style, from `app/ui/icons.js` and the `#i-*` sprite. Only status dots, avatars and the
  flame are filled.
- No emoji in the app's own chrome (buttons, menus, headers, empty states). An icon is the control; an emoji is content.

## 6. Emoji

Emoji are content people write: in messages, reactions, channel faces, project faces and helper pictures.

- **Flat and matte, the same on every device.** TribeCode draws emoji with one flat set (Twemoji, as the "Tribe Emoji"
  font, `app/ui/emojiflat.css`) instead of each system's glossy or 3D set. Emoji the set does not have fall back to the
  system's.
- **Fitted.** An emoji sits in a square box sized from its container, centred, on the text baseline in running text.
  No filters, shadows, outlines or tinted glows. In a tile (a project face, a reaction chip, a picker cell) the emoji
  takes about 60% of the tile and the tile is a flat tint with a 1px border.
- **Never as chrome.** The font only covers characters that are emoji by default, so arrows, checks and stars used as
  text stay plain. Prefer a stroke icon over any symbol character in chrome.
- The set's licence (CC-BY 4.0) is credited in `NOTICE`.

## 7. Motion

- Short and functional. Use `--dur-*` and `--ease-*`; animate named properties (opacity, transform), never `all`,
  never layout.
- Things arrive on `--ease-out` and leave faster. Move 2 to 8px. No bounce.
- A window grows from the button that opened it and returns there.
- `prefers-reduced-motion` stops all of it, and the finished state must read without motion.
- Section changes go through `TribeMotion.swap(fn)`.

## 8. Layout and section clarity

- Every screen reads top to bottom as a few clear sections, not a wall of cards.
- Generous spacing on desktop, tight on phones.
- Contained, not scattered: every feature has one home (a panel, a tab, a sheet, a window). Nothing floats loose.
- Desktop: project circles on the rail, a calm sidebar, the right panel for context. You (avatar, Messages, the bell,
  Settings) live in the bottom-left strip. The top right stays quiet.
- Tap and click targets are at least 36px.

## 9. Phones

- Phones are first-class: design the 390px version on purpose, in the same change.
- A window on desktop is a full-screen sheet on a phone, with a back arrow, not a smaller window.
- No horizontal scroll. No header repeated above content. The bottom rack holds the main places.

## 10. Words

- Plain, short, honest. Say what happens and what it changes.
- No exclamation marks, no "Oops", no "simply", no marketing.
- Never in main UI text: repo, ship, sync, host, merge, P2P, peer. Say "this computer", "your friends", "copy",
  "send", "bring in".
- Warm words where they fit: tribe, friends, huddle, campfire, helper.
- No TribeCode prices anywhere.

## 11. Simplicity

- Zero-step defaults. The first screen works with nothing set up.
- One way to do each thing. Before adding a feature, extend the one that already does that job.
- Sleek and bare: no repeated labels, no second control style, depth one step away under "More".
- Cut before you add.

## 12. AI

- Everything works with no AI. AI makes it better and is never the only way.
- Tiers, and say which one answered: no AI, in this browser, on this computer, a stronger AI the person brings.
- Any model the person likes. Bring it without keys where possible (hand off to the person's own ChatGPT or Claude
  app, or let their agent join over MCP). Never route requests through someone's subscription sign-in or handle
  their tokens.
- A model proposes; a person presses the button. AI output is the same undoable edit a person makes.
- A few doors, not sparkles everywhere.

## 13. Privacy and trust

- Local first: plain files on the person's own computer. Nothing leaves without a step the person takes.
- Tokens and keys are never logged, shown, exported or put in a URL. A private key never leaves the device that made it.
- Copies and exports never include secrets or other people's direct messages.
- Be honest about what is private and what is not, in the place it matters (the DM header says so).
- Accounts, two-step sign-in and payments stay off until Campton turns them on.

## 14. The check before you ship

1. Did you read this page and look up exact values in `DESIGN-SYSTEM.md`?
2. Tokens only? No glow, shadow, blur or gradient? Does "selected" step up, not sink?
3. Stroke icons in chrome, flat emoji only as content?
4. Works at 1400x900 and 390x844? Targets at least 36px? Reduced motion respected?
5. Plain words? None of the banned words?
6. Works with no AI? Says who answered when there is one?
7. No secret in a log, a URL, a copy or the screen?
8. One way to do it? Did you extend the existing feature instead of adding a second?
9. A test in `app/test/`, a line in `package.json` `test`, and screenshots you looked at?
10. A study plan in `docs/` for the feature, kept current (`CAMPTON_PHILOSOPHY.md` §12)?
