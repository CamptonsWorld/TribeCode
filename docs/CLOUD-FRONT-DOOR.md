# A cloud tribe from the browser, and Connect your AI never dead-ends: study plan

Status: part A built (the website link and the app's box) · part B planned (move a tribe into TribeCode Cloud from inside the app)   ·   Owner thread: TribeCode project, "Build the user journey fixes"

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

## Part B (next): move into TribeCode Cloud from inside the app

Today a person with a project in the browser, or a tribe on their computer, who picks Free cloud has to make a Render
account. Part B makes TribeCode Cloud the first choice there:

- `server/farm.js` `POST /api/create` answers browsers on other addresses (CORS for the app's own pages) and also
  returns the new host's key, so the app can move the project in without a second sign-in.
- `app/ui/cloudhome.js`: the first thing shown is one field, the tribe's name, with its link under it and one button.
  `connect()` gains that path and returns the same `{ server, token, claimed }`, so the three screens that use it
  (Where should it live?, the phone chooser, the create flow) move the project with the code they already have
  (`POST /api/import/solo`). The Render fields stay under "Use my own Render account instead".
- A change to `server/farm.js` redeploys TribeCode Cloud when it merges (`relay.yml`). Tribes are saved before a
  restart, as on every deploy.

## DESIGN-PHILOSOPHY §14

Tokens only, 1px borders, no shadows. Plain words, no jargon ("npm start" removed). One main button. Works at
1400 and 390. No AI needed. Test and plan included.
