# A cloud tribe from the browser, and Connect your AI never dead-ends: study plan

Status: parts A and B built   ·   Owner thread: TribeCode project, "Build the user journey fixes"

## The ask

Campton, 2026-12-16, after reading docs/USER-JOURNEY.md: "Do everything you suggest next. For me. With updates along
the way". This plan is items 2 and 3 of that list:

- 2: a "Start a free tribe" button on the site and in the no-tribe box, and "Put my tribe in the cloud" in the app
  using TribeCode Cloud in place of the Render steps.
- 3: Connect your AI never dead-ends. With no tribe, say why a tribe is needed and offer cloud, this computer, or join.

## What it's for

The browser is the front door. A person who opens tribecode.org and clicks around should always be one click from a
real tribe, without installing anything. Today the only button for that is hidden in the Docs page.

## What was there

- `tribecode.org/start` (the farm's own page, `server/farm.js`) makes a cloud tribe from a tribe name and a person's
  name and signs them in as its host. It works and nothing on the home page links to it.
- In the browser app with no tribe, `TribeApp.openInvite()` and `TribeApp.connectClaude()` both ended in
  `joinOrHost()`: a box titled "Join a tribe" with one input and "To host your own tribe, open the TribeCode desktop
  app (developers can also run npm start)".
- Inside the app, every "Free cloud" choice (`app/ui/cloudhome.js`) walks the Render route: deploy, then paste an
  address and a setup code.

## Part A (built)

1. **The website** (`site/index.html`): one line under the two hero buttons, "Start a free tribe in the cloud ·
   nothing to install, and it stays on when your computer is off", to `https://tribecode.org/start`. In all seven
   languages (`site/lang/*.json`).
2. **The app's box** (`app/ui/app.js` `joinOrHost(opts)`, styles in `app/ui/styles.css`): in a browser it is now
   "Start or join a tribe" with three ways, in this order:
   - **In the cloud**: Start a free tribe (opens `tribecode.org/start`). The main button.
   - **On this computer**: Get the desktop app.
   - **Have an invite link?** The same input and Join button as before (`#join-link`, `#join-go`).
   The developer line about `npm start` is gone.
3. **Connect your AI with no tribe** (`connectClaude`): opens the same box with its own heading, "Your AI needs a
   tribe to join", and one sentence saying why. The desktop app keeps its own box (Host on this computer).

Test: `app/test/e2e_cloud_front_door.py` serves the site and the app the way Pages does and checks the link on the
first screen, both headings, the three ways, and that the box fits at 390px.

## Part B (built): move into TribeCode Cloud from inside the app

A person with a project in the browser, or a tribe on their computer, who picked Free cloud had to make a Render
account. TribeCode Cloud is now the first choice there:

- `app/ui/cloudhome.js`: the first thing shown is one field, **Name your tribe**, with its link under it
  (`tribecode.org/t/<name>`) and the screen's own Move button. `connect({ cloud })` asks the farm for a new tribe
  (`POST start.tribecode.org/api/create`), redeems the sign-in link it answers with
  (`POST <tribe>/api/device-link/redeem`) and returns the same `{ server, token, claimed }` as before, so the three
  screens that use it (Where should it live?, the phone chooser, the create flow) move the project with the code they
  already had (`POST /api/import/solo`). The create flow fills the name in from the tribe's name.
- The Render fields are still there, under **Use my own Render account instead**.
- `server/farm.js`: `/api/create` and `/api/check` answer browsers on other addresses (CORS, and the preflight).
  Making a tribe needs no sign-in and sends no cookie, so any origin may ask; the limits per address are unchanged.
  Merging this redeploys TribeCode Cloud (`relay.yml`); tribes are saved before a restart, as on every deploy.
- A taken name, a too-short name and a cloud that can't be reached each say so in one sentence under the field.
- A site that makes a tribe for an idea (World of Ideas) can also send `about` and `source` with the create call;
  the tribe then starts with a VISION.md, a chat line and a link back to the idea (docs/TRIBE-ORIGIN.md).

Tests: `app/test/e2e_cloud_home.py` (a stand-in farm and a third tribe server: name it, the project moves in, the
person is its host; taken and empty names; the Render path under its own line; the create flow; 390px),
`app/test/farm_live_test.js` (the preflight and CORS on the real farm through the relay), `e2e_phone_solo`.

## DESIGN-PHILOSOPHY §14

Tokens only, 1px borders, no shadows. Plain words, no jargon ("npm start" removed). One main button. Works at
1400 and 390. No AI needed. Test and plan included.
