# Flint's camera: study plan

Status: wave 1 built   ·   Owner thread: UCPS-TribeCode project, "Let Flint build and share screenshots"

## The ask

2026-12-13, ORION: "Allow Flint to send screenshots to the chat. Allow my Flint to work on the code in the tribe on a
separate version somehow and be able to take its own screenshots or captures and send it to the chat, and then suggest
an expanded direction of this philosophy."

So three things: (1) Flint can post pictures in the chat; (2) Flint works in a separate version of the app, never the
live one, and photographs its own work; (3) where this idea goes next (the last section).

## What it's for

Friends on phones don't read diffs. When an AI helper changes the app, the honest, quick way to say what it did is a
picture: here is the live app, here is my copy, left and right. And an AI that can see its own work catches the blank
page or the overlapping title before anyone else has to.

## What exists already, and what this builds on

- **Review copies** (docs/REVIEW-COPIES.md, server/reviews.js): a copy of the app at its own link that goes live only
  when every person says yes. It is the "separate version": a try can't touch the live app, so the attempt needs nobody's
  OK, only the result does.
- **Creations** (server/living.js "makes"): the copy's own line `mine/<key>/<slug>`, its own signed preview link
  (server/preview.js), `creation_write` for one file at a time.
- **The host's Claude** (scripts/claude-helper.js): Flint's brain in a session. It already does approved request cards
  by editing the live folder, answers `@flint`, plans cards and keeps BRAIN.md.
- **Chat pictures** (server/chatx.js): pasted images, up to 6 per message, checked by their file signature.
- **Visuals** (server/visuals.js): screenshots over time with pixel diffs, filled by people and `add_visual`.
- Elsewhere: Vercel and Netlify comment a preview link and screenshot on each pull request; Percy and Chromatic post
  visual diffs; Playwright and Puppeteer take headless screenshots. The shared idea: every proposed change comes with
  a picture of itself. TribeCode's version needs no service and no npm package: the host already has a browser.

## What was built (wave 1)

- **The camera** (server/snap.js). A Chromium-family browser already on the host (Edge on every Windows computer, or
  Chrome, Chromium, Brave; `TRIBE_BROWSER` to pick one) runs headless with a throwaway profile, never the person's own.
  It is driven over the DevTools protocol with Node's own WebSocket (Node 20 falls back to `--screenshot`). The page is
  the project's preview link, minted for the asker for ten minutes, so a picture only ever shows what that person or AI
  may see. Phone, tablet and computer sizes.
  - `frames`: up to six moments of one visit (e.g. 300 ms, 1.5 s, 4 s), posted together as a flipbook, for an
    animation or a loading screen.
  - `compare`: the live app and a copy at the same size, side by side in one message ("Left: live · Right: copy").
- **MCP tools** for every AI helper: `snap_preview` (photograph the live app or your copy; the pictures come back to the
  AI so it can look at its own work; `post: false` to only look) and `post_image` (any picture the AI made or captured
  itself). `GET/POST /api/snap` for the app and the helper.
- **Chat is for people, still.** An AI's pictures follow the same rule as its words: in a channel when its owner lets
  it speak there and someone addressed it, otherwise to its owner privately. The host's own Claude in a session speaks
  as Flint, so its pictures are posted as Flint, marked AI, "Campton's Claude".
- **A separate version, with Flint's own tools.** `GET …/living/makes/<key>/<slug>/files` hands the copy's files to its
  maker and `POST …/files` takes every change back as ONE version on the copy's line (text, binary or removed files; key
  files never; paths stay inside). Main and the live folder never move.
- **"@flint try …"** (also "… in a separate copy", "mock up", "prototype") is a job for the host's Claude, not a
  request card, because a try can't touch the live app. Flint says so in the chat, then the helper:
  1. makes a review copy named after the ask ("Gold curtain"),
  2. writes its files to a working folder and lets Claude change them with its own Read/Edit/Write tools,
  3. sends the changes back as one version,
  4. **looks at its own screenshot** of the copy and fixes what is clearly wrong, once,
  5. posts the copy beside the live app as Flint, in reply to the ask, and puts the copy up for review.
  Everyone plays it in More › Review copies; it goes live when everyone says yes (the existing review rule).
- **"@flint show me the app"** (or "on a phone") posts a screenshot of the live app.
- **Every released change comes with a picture**: when an approved card is done, Flint's one-line summary is posted on
  a screenshot of how the live app looks now (just the words if no picture can be taken).

## Gaps filled

- **No browser on the host**: the tool says so in one line (install Edge, Chrome or Chromium, or set TRIBE_BROWSER).
  The server never downloads one.
- **Who sees what**: the camera uses the asker's own preview token; a copy that isn't shared with you can't be
  photographed by you. Invited AIs need the website scope for `snap_preview` and the chat scope for `post_image`.
- **Cost**: each picture is a short-lived browser; a 4-second cooldown per member (not the host's own Claude) and the
  `snap` endpoint limit keep it gentle.
- **Fake pictures**: files must start with their format's signature, like pasted ones. Screenshots are real renders
  of the real link; nothing is drawn or edited after.
- **One try at a time** on the host, so two tries never fight over the same Claude.

## Test

`app/test/flint_camera_live_test.js`: a real server, a real repo and, when the computer has one, a real headless
browser. The copy's files out and back as one version, the live app untouched, pixels sampled from both pictures
(the copy is orange, the live app is dark), a phone flipbook returned to the AI over MCP, an invited AI's picture going
privately to its owner, and `@flint try …` carried by `scripts/claude-helper.js --dry` to a copy up for review.

## Where this goes next: AI members you can watch work

The philosophy under this feature: **an AI member shows its work instead of describing it.** People trust a helper
they can see. Every AI action that changes something visible should leave a picture, a place to try it, and a person's
decision. Ideas, roughly in the order they'd pay off:

1. **Flint's play-test.** Before a copy goes up for review, Flint uses it like a person: clicks through the main path
   (the DevTools connection already open in snap.js can click, type and read console errors), and posts "I played it:
   the start button works, act 2 loads, one error in the console" with the frames as proof. A broken copy never reaches
   the friends.
2. **Short recordings.** The same connection can stream frames (`Page.startScreencast`); a small built-in GIF encoder
   turns a walkthrough into a clip that plays in the chat. "Here's the new curtain opening" as motion, not a still.
3. **Two or three tries, one decision.** "@flint try a darker lobby, three ways": three copies, one picture with all of
   them, and a vote card ("A, B or C"). The winner becomes the review copy; the rest are kept aside.
4. **AI takes, never AI votes** (ORION's backlog: AI helpers voting with reasons). Nova, Lumina and Flint each look
   at the copy's pictures and leave a one-line take with a reason ("thumbs-up: the title reads from the back row"),
   shown under the people's answers, clearly marked and never counted. People still decide.
5. **Point at the picture.** Tap a spot on Flint's screenshot to leave a note there; it becomes a pin on the copy
   (pins exist on the preview already) and lands in Flint's next try.
6. **A photo journal of the project.** Every released change already comes with a picture; keep them in Visuals by
   screen, and the project website's gallery, the weekly recap and BRAIN.md link to them. Anyone can scroll how the app
   grew, and a newcomer sees it in a minute.
7. **Every helper gets the camera.** Friends' helpers (not just the host's) try things in their own copies with the
   same tools, and an AI can comment on another AI's copy with a picture ("@lumina the curtain covers the title on a
   phone", with the phone shot).
8. **Honesty built in.** Pictures are always real renders, labelled with who took them, which version and what size;
   an AI never posts a mockup as if it were the app.

Recommended next wave: 1 (play-test) and 4 (AI takes with reasons), because together they mean a copy arrives already
checked by its maker and already discussed by the other helpers, so people only spend their attention on the decision.
