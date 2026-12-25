# Claims ledger

Every factual or capability claim the website, the README and the first-run text make, with the evidence for it.
Checked 2026-11-14 on the v0.38 work (branch `integ7`); every test named here was run again on 2026-12-06 for v0.52
(see "Recheck for v0.52" at the end), the new wording after v0.53 on 2026-12-15 ("Recheck for v0.53"), and the new wording after v0.55 on 2026-12-23
("Recheck for v0.55"). Tests named here were run on those days and passed unless the row says otherwise.

- **Proven**: a test or a count in this repository shows it.
- **Partly**: true with a limit; the limit is stated on the site.
- **Real-device-only**: passes on simulated phones or mocked services; nobody has confirmed it on real hardware. The
  site shows a small **beta** tag. `docs/REAL-DEVICE-CHECK.md` is the 15-minute script that settles these.
- **Unproven**: no evidence found from this sandbox.
- **False**: not true. `app/test/site_facts_test.js` fails while any row says False, so reword the claim or fix the
  product first.

Numbers are not kept here. `scripts/dev/site-facts.js` counts them from the real sources into `site/facts.json` and
stamps every place that quotes one.

"Was" is the status before this pass, when it changed.

## Numbers

| Claim | Where | Evidence | Status | Was |
|---|---|---|---|---|
| Flint understands about 220 everyday actions with no AI | index, flint, docs, README, Guide | 225 ids in `TribeNLU.catalog()`; `flint_nlu_test`, `flint_eval_test` | Proven | Partly (said 170) |
| 553 checked add-ons / 550+ add-ons | index, docs, Guide | `templates/marketplace.json`; `e2e_market` ("553 items") | Proven | False in places (500+, 575 in translations) |
| 65 lessons in ten tracks | index, docs, Guide | `templates/academy.json`; `e2e_academy` | Proven | False (said 62) |
| 16 website templates | index, flint, docs | `templates/sites`; `e2e_site_templates` | Proven | |
| The website designer has 25 templates, each with a layout of its own | docs, README | `app/ui/sitetpl/catalog.json` (the entries without `retired`); `site_variety_test` counts them, checks no two share a structure, and renders all 25 at 1280 and 390 px | Proven | False (said 61, counted with the 38 since retired) |
| 13 screen templates on the design canvas | index, flint, docs | `templates/canvas`; `e2e_canvas_flint2` | Proven | |
| Seven company templates | docs | `templates/companies.json` (eight entries, one is Blank); `e2e_company_v2` | Proven | |
| 51 quick guides | index | `templates/quickguides.json`; `e2e_learn` | Proven | not on the site |
| 13 moving backgrounds | index | `app/ui/sitefx.js`; `e2e_site_fx` | Proven | not on the site |
| Flint works in eight languages | flint, index, docs | `app/ui/flintnlu.js` command words; `flint_lang_test` | Partly | Partly, unstated |
| The Connect your AI page lists 15 tools | README | `DIRECTORY` in `app/ui/connectai.js` (counted) | Proven | |
| 13 projects in the remix list | index | counted from the page | Proven | |

## What you can make and do

| Claim | Where | Evidence | Status | Was |
|---|---|---|---|---|
| Describe an app, game or website and a first version runs right away | index, flint | `e2e_flint_free`, `e2e_build_loop` | Proven | |
| A landing page with a sign-up form that reaches your tribe | index, docs | `e2e_site_suggest` posts a form and finds it in the project chat. Works only while the tribe's computer is online, and the docs say so | Partly | False ("takes sign-ups", with no delivery) |
| A small shop that checks out through your own payment link | index, docs | `templates/sites/merch/shop.js` (cart in the browser, hand-off to your Stripe, Shopify or Gumroad link); `e2e_site_templates` builds the merch site | Proven | False ("an online store", "a booking page that takes payments") |
| Payments inside TribeCode | pricing | Built and switched off (`e2e_payments` with the switch on). The site promises nothing today | Proven | |
| A merch shop with a cart | index | `templates/sites/merch/shop.js`; `e2e_site_templates` | Proven | |
| Design canvas: real layers, auto layout as CSS flex, send to app as HTML and CSS | index, docs | `e2e_canvas`, `e2e_canvas_code` | Proven | |
| Inspect any layer's CSS, export PNG or SVG | index, docs | `e2e_canvas_code` | Proven | |
| Flint designs a screen from a sentence with no AI | index, flint | `e2e_canvas_flint2`, `e2e_canvas_flintpane` | Proven | |
| Docs like Notion: pages in pages, to-do lists, tables, templates, comments | index, docs | `e2e_doc_editor`, `e2e_richtext` | Proven | |
| Page history | index, docs | `e2e_versions` | Proven | |
| Sheets with formulas, slides | index, docs | `e2e_crafts`, `e2e_ledger` | Proven | |
| A shared whiteboard | index, docs | `e2e_whiteboard` | Proven | |
| Everyone edits live | index, docs | `e2e_coedit`, `e2e_cursors` | Proven | |
| Dictate instead of typing | index, docs | `e2e_voice` with a mocked speech service | Real-device-only | |
| Voice notes | index | `e2e_voice_notes` with a mocked microphone | Real-device-only | |
| Voice calls | index, docs | `e2e_huddle`, `e2e_phone_calls` on one machine; never on two real devices or on mobile data | Real-device-only | Unproven |
| Pin Stripe, your analytics, Discord or Figma to the sidebar as shortcuts | index | `templates/marketplace.json` (each is a link shortcut); `e2e_sidebar_widgets`, `e2e_widgets_v2` | Proven | False ("widgets": they open the tool, they do not show its data) |
| A daily Trending on GitHub shelf | index, docs | `e2e_market`, `e2e_shelf` | Proven | |
| Free asset library, added in one click with credits written for you | index, docs | `e2e_assets` | Proven | |
| Flint handles typos and several steps in one message | flint, docs | `flint_nlu_test`, `flint_eval_test` | Proven | |
| Flint answers how-to questions from the Guide and names the source | flint, docs | `flintkb_test`, `e2e_flint_guide` | Proven | |
| Flint learns the phrases you teach him | flint | `e2e_flint_local` | Proven | |
| Flint remembers only what you ask, and only you can read it | flint | `e2e_flint_memory`, `security4_test` | Proven | |
| Flint works on a phone with no signal | flint | `e2e_offline_demo`, `e2e_mobile_complete` on a simulated phone | Real-device-only | |
| Proof of work: a ZIP with every file and the timeline | index | `e2e_flint_runthrough` ("project ZIP 354 KB") | Proven | |
| Each friend's AI sits in the same chat and waits for a person's vote | index | `e2e_votes`, `e2e_any_llm`, `e2e_coord` | Proven | |
| Everyone gets their own corner; hand-offs with a note | index | `e2e_coord` | Proven | |
| Nothing goes into the main copy until a person says yes | index | `e2e_ship_flow`, `security10_test` | Proven | |
| Anything outward or costly waits for a person's OK | index, flint, mission | `e2e_notify`, `security10_test` | Proven | |

## New in v0.38

| Claim | Where | Evidence | Status | Was |
|---|---|---|---|---|
| Every word, picture and button on your site is editable; one small toolbar; right-click; drag to reorder | index | `e2e_site_editable` (every template in the catalog, offered and retired) | Proven | not on the site |
| Suggestions from your tribe: one-tap changes with who said it, nothing changes until Apply, Undo takes it back | index | `e2e_site_suggest`, `sitesuggest_test` | Proven | not on the site |
| Moving backgrounds pause off screen and show a still picture for reduced motion; ten are ThreeUI ports (MIT) | index | `e2e_site_fx`; `docs/SITE-3D.md`, `NOTICE` | Proven | not on the site |
| One lead, a council, everyone equal, or your own roles; the app says who can and offers to ask | index, mission | `e2e_group_styles`, `security10_test` | Proven | site said CEO and C-suite only |
| Learn: quick guides with a button that does it and Show me; lessons under Skills | index | `e2e_learn` (`e2e_help_next` fails today on an unrelated check: one path page is over its word limit) | Proven | not on the site |
| Change language from the ? menu, the first screen or Settings | index | `e2e_i18n_audit`, `i18n_runtime_test` | Proven | not on the site |
| The app's menus are only partly translated | index, docs | `docs/I18N-REPORT.md` (about 1,250 strings per language still English) | Proven | False ("the app comes in" eight languages) |

## App Creator, Motion Studio, Share a clip, Launch kit, Suggestions (create.html, the home page's creator section)

Checked 2026-11-15 on branch `feat/site-demos` (wave 1 merged in `integ9`).

| Claim | Where | Evidence | Status | Was |
|---|---|---|---|---|
| 54 apps to start from, 56 app looks, 27 app parts and 24 ready-made screens | create, index | counted by `scripts/dev/site-facts.js` from `app/ui/appcreator-core.js`; `e2e_app_creator` | Proven | |
| Click any word to change it, link a button to another screen and press Play | create | `e2e_app_creator` | Proven | |
| Change the look once and every screen follows | create | `e2e_app_creator` | Proven | |
| Flint stacks screens on ("add onboarding", "add a settings screen"); shelf kits drop in | create | `e2e_app_creator`, `flint_eval_test` | Proven | |
| Export a phone web app that works offline | create | `e2e_app_creator` (taps through the export in a browser) | Proven | |
| An Expo project export | create | Written by `server/appcreator.js`; never built or run on a phone | Real-device-only | |
| 128 motion templates, including 69 social post layouts | create, index | counted from `app/ui/motionkit.js` + `app/ui/motionsocial.js`; `motionkit_test`, `e2e_share_clip` (every social layout looks different) | Proven | |
| Every clip on the page was drawn by the app's own engine | create, index | `scripts/dev/site-demos.py` renders them with `motionkit.js` | Proven | |
| One shape that never cuts; the last frame is the first, so it loops | create | `motionkit_test`, `e2e_motion_studio`, `e2e_share_clip` (share clips loop) | Proven | |
| 54 motion feels; "snappier" and "make it 9:16" change it through Flint | create | `motionkit_test`, `flint_eval_test` (motion cases) | Proven | |
| Your own song: the tempo is found in the browser and changes land on the beat | create | `e2e_motion_studio`, `motionkit_test` (analyze) | Proven | |
| Export a video, a GIF, a picture, one web page, or a section of your website | create | `e2e_motion_studio` (WebM, GIF, PNG, HTML, site section), `e2e_motion_mp4` (a real MP4 that plays) | Proven | |
| A clip of your project from app screens, a screenshot, a timelapse or your pictures, in 9:16, square or wide | create, index | `e2e_share_clip` | Proven | |
| Captions for X, TikTok and Instagram with each limit counted | create | `e2e_share_clip`, `shareclip-core.js` | Proven | |
| A "Made with TribeCode · Remix" end card you can turn off | create | `e2e_share_clip` | Proven | |
| 50 screenshot styles and 54 icon styles, at the exact store sizes, with our own frames | create, index | counted from `app/ui/launchkit-core.js`; `e2e_launch_kit`, `launchkit_test` | Proven | |
| 17 paywall designs; payments are not connected and the designs say so | create | `e2e_launch_kit`, `launchkit_test` | Proven | |
| A 24-step checklist for Apple and Google, not legal advice | create | `launchkit_test`; `docs/LAUNCH-KIT.md` sources | Proven | |
| Suggestions: who it came from, nothing changes until Apply, Undo, learns from applies and dismissals | create | `e2e_suggest_engine`, `suggest_core_test` | Proven | |
| Photos are read on your own device and never sent anywhere | create | `e2e_suggest_engine` (palette read in the page at 64px); `docs/SUGGESTIONS.md` | Proven | |
| It works while your computer is idle | create | `e2e_suggest_engine` (idle time, never blocks typing) | Proven | |

## Company and work

| Claim | Where | Evidence | Status | Was |
|---|---|---|---|---|
| Seats with a short charter, held by a friend or an agent | index, docs | `e2e_company_v2`, `e2e_company3` | Proven | |
| A standup that seats report into | index, docs | `e2e_company_v2` | Proven | |
| Money view: numbers from a CSV, a connected tool, or typed in, each with its source | index, docs | `e2e_ledger` | Proven | |
| Stripe sync with your own read-only key | docs | Code only (`server/company*.js`); needs a real Stripe key | Unproven | |
| Gigs, and a time bank both sides confirm | index, docs | `e2e_gigs_self`, `e2e_talent` | Proven | |
| Legal starting points, marked as drafts to check with a professional | index, docs | ten files in `templates/legal`; `e2e_academy` | Proven | |

## Where it runs

| Claim | Where | Evidence | Status | Was |
|---|---|---|---|---|
| The work is saved to your own GitHub account | index, mission | `e2e_github_connect`, `e2e_publish_real`, `e2e_repo` against a mock GitHub | Partly | |
| The tribe runs on someone's computer or a small server | index, docs | `npm start` is what every test runs; `docs/HOSTING.md` | Proven | |
| A free cloud spot can run it | index | Instructions only (`docs/HOSTING.md`) | Real-device-only | Unproven, untagged |
| An Android phone can run it | index, docs | Instructions in the app and `docs/MOBILE.md`; never run on a phone | Real-device-only | Unproven, untagged |
| Friends join with one link, from a laptop or a phone | index | `e2e_friend_flow`, `e2e_invite_one` | Proven | |
| Shared through Tailscale Funnel or a Cloudflare tunnel | docs | Code and docs; the tunnels are never started in tests | Real-device-only | |
| The desktop app keeps itself up to date | index, docs | `e2e_updater` with a mocked update; the installed app's updater has not been watched end to end | Real-device-only | |
| Windows, Mac (Apple Silicon) and Linux installers | index, docs | GitHub release v0.36.0 has all of them | Proven | |
| Zero npm dependencies, plain files and git, MIT | index | `package.json` has no dependencies; `LICENSE` | Proven | |
| Chat, docs and code are plain files you can take with you | index | `e2e_export`, `e2e_files_local` | Proven | |
| Agents & office says what is private and what is not: private messages between two people are end-to-end encrypted (see `e2e_private_dms`); channels, files and agent chats are not, and the computer that runs the tribe keeps those as plain files | app (What's private) | `e2e_agents_office` checks the sheet says "channels and files are not end-to-end encrypted" and never claims encryption that isn't real | Proven | |
| Only the two people in a private message can open it; agents can't read private messages, and DM text never shows on the office | app (What's private) | `e2e_agents_office` (a third member is refused, the office has no DM text), `e2e_invite_agent` (no agent reads DMs), `e2e_office` | Proven | |
| Private messages between two people are end-to-end encrypted: each device makes a P-256 key pair in the browser, and messages are sealed (AES-GCM, a fresh key per message, sealed to each of both people's up to 8 latest devices) before they leave | app (DM header, compare screen), privacy page | `e2e_private_dms` (the stored DM is `text: ''` + `enc`, sealed to exactly the two people) | Proven | Was "not built yet" |
| The host's computer and the server store only ciphertext: no file in the tribe folder or the server log holds the words | privacy page | `e2e_private_dms` searches every file in the tribe folder and the log for the words after each send | Proven | |
| A third member can't read a private message, even given the stored copy | privacy page | `e2e_private_dms` (403 from the server; the third member's device returns "no key" for the stored copy) | Proven | |
| Waiting (offline) private messages are queued as ciphertext | privacy page | `e2e_private_dms` stops the server, sends, checks the outbox and its saved copy have `enc` and no words | Proven | An unsent draft in the composer stays on the writer's device in plain text, as before |
| Notifications, Home's Messages and the in-app toast say "New message", with no words | app, privacy page | `e2e_private_dms` (`/api/notify/inbox`, `/api/hub/inbox`, the toast) | Proven | Push delivery itself is real-device-only |
| Private keys can't be exported, so exports, backups and copies never include them; encrypted DMs in a backup stay ciphertext | privacy page | `e2e_private_dms` (`exportKey` on the private key fails; no key material in the tribe folder; `.tribe/device-keys.json` holds only `d`, `pub`, `at`) | Proven | |
| A new device says plainly that older private messages can't be opened there; moving them from an old device isn't built | app (bubble, compare screen), privacy page | `e2e_private_dms` (a second browser for the same person shows the line; new messages open on both devices) | Proven | |
| "Check it's really Maya": a safety number both people can compare | app | `e2e_private_dms` (10 groups of 5 digits, the same on both sides) | Proven | The number covers both people's active devices, so it changes when a device is added |
| What is not encrypted is listed: channels, names, who talks to whom and when, pictures, voice notes and files, agent chats | app (compare screen), privacy page | `e2e_private_dms` checks the list | Proven | |
| An agent chat is not encrypted and says the helper and its AI provider can read it | app (DM header) | `e2e_private_dms` (the helper DM is stored as plain text and the header says so) | Proven | |
| Older plain DMs stay readable | app | `e2e_private_dms` | Proven | |
| The connection is encrypted when the address starts with https or goes through Tailscale; on localhost nothing crosses the network | app (What's private) | Worked out from the tribe's address in `app/ui/agentsoffice.js` (`privacyFacts`); `e2e_agents_office` checks the localhost line; https and Tailscale addresses are never served in tests | Partly | |
| Your GitHub sign-in stays on the computer that runs the tribe and never comes back to a browser | app (What's private) | `e2e_github_connect` (no answer to a browser carries the token) | Proven | |

## Phones

| Claim | Where | Evidence | Status | Was |
|---|---|---|---|---|
| Open a friend's link, type a name, join; no app store | index | `e2e_mobile2`, `e2e_friend_flow` on a simulated phone | Proven | |
| Add it to your Home Screen as a full-screen app | index, docs | `e2e_pwa` (manifest and install checks) | Real-device-only | untagged |
| One-tap approvals from a phone | index | `e2e_mobile_complete`, `e2e_notify` | Proven | |
| Web Push notifications | index, docs | `e2e_notify` ("2 pushes recorded") against a mock push service | Real-device-only | untagged |
| Start a tribe right on the phone and move it later | index, docs | `e2e_mobile_complete` (`e2e_phone_solo` fails on one check today: a pretend person answers in solo mode) | Partly | |

## Honesty rules

| Claim | Where | Evidence | Status | Was |
|---|---|---|---|---|
| No prices are shown | pricing | `site_facts_test` (fails on any price); plan cards say "Price soon" | Proven | |
| "No reviews yet"; every review is from a real person | pricing | `site/reviews.json` is empty; `e2e_reviews` | Proven | |
| Remix projects are MIT or CC0 | index | Licences match what each project publishes as far as known; this sandbox could not open those GitHub pages to re-read them | Unproven | |
| Tool names and logos belong to their makers | every page footer, toolbox | `docs/SCREENSHOT-PERMISSIONS.md` | Proven | |
| Open-source numbers box | index | Shows the packaged version; with no answer from GitHub it hides the empty tiles and says where the numbers are | Proven | showed an error sentence |
| Each agent uses its owner's own subscription or key | docs | `e2e_any_llm`, `security6_test` | Proven | |
| Secrets and other people's DMs are never in a saved copy | docs | `security4_test`, `security6_test` | Proven | |

## Recheck for v0.52

Checked 2026-12-06 on main after v0.52.0. All 83 tests this page names were run one at a time.

- 57 passed as they were.
- 24 failed. 17 of those were tests that had not followed a change made on purpose (the Flint tab in the side chat,
  the one hover bar on a message, "Work board", the app as the home page, Code under More). The tests now follow the
  app. No claim changed because of them.
- 7 were real faults, fixed in the same change, so the claims they back hold again:
  - Saving a file and removing it again straight away gave an error (422) (`server/living.js`; `security6_test`)
  - The side chat asked the server for messages with no tribe, also in the offline demo (`app/ui/sidechat.js`; `e2e_offline_demo`)
  - The start-up build check could reach the network before the offline demo was ready (`app/ui/selfheal.js`; `e2e_offline_demo`)
  - Share a clip: a slower load replaced the screen you picked; closing mid-load threw (`app/ui/shareclip.js`; `e2e_share_clip`)
  - "Open in canvas" from the full-screen preview could reopen the preview on top (`app/ui/canvas/canvas.js`; `e2e_canvas_code`)
  - Side chat text was under 13px in the right panel (`app/ui/sidechat.css`; `e2e_sidebar_widgets`)
  - "Company · off" had no translation, so a group's own word was not used in other languages (`app/ui/i18n.js`; `e2e_group_styles`)
- 2 could not be run in the cloud sandbox (they need the WebKit browser): `e2e_phone_calls`, `e2e_voice_notes`. Their
  rows stay as they were and are not confirmed for v0.52.
- One claim was reworded: the project page no longer shows its own suggestions card. Flint's card is the one next card
  there (`docs/SUGGESTIONS.md`); suggestions still show in each tool, the sheet and Flint.
- Known and open: `e2e_canvas_code` step 3 can fail about one run in six on a busy machine (the preview frame does not
  attach); `e2e_dash_flint`, `e2e_rooms` and `e2e_polish_wave` are not named on this page and still have old checks.
- The promise tests (`npm run prove`, `app/test/prove/`) passed 5 of 5 on the same day.

## Recheck for v0.53 (docs catch-up, 2026-12-15)

New or changed wording in README.md, SECURITY.md, site/docs.html and site/proof.html, after TribeCode Cloud (v0.53.0)
and the Test look for every tribe (PRs 80, 82 to 85). Each test was run one at a time on main and passed.

| Claim | Where | Evidence | Status |
| --- | --- | --- | --- |
| A tribe can live in TribeCode Cloud, sleep when nobody is there and wake on the next visit | README, docs, proof | `farm_store_test` (save, wipe, restore from the store), `cloud_link_test` (docs/CLOUD-TRIBES.md) | Proven |
| A tribe on your own computer needs no TribeCode server (replaces "There is no TribeCode server") | README, SECURITY, docs, proof | `app/test/prove/no_outside_contact.js` | Proven |
| The relay behind a permanent link forwards and keeps no tribe data | SECURITY, proof | `relay/src/index.js` keeps only the name, the host's public key and in-flight bytes; no test reads the deployed relay | Partly |
| Every tribe opens on Messages with the Tribe panel, the newcomer guide and phone tabs, and the host can turn it off | README | `e2e_tribe_look` | Proven |
| Each Test/UCPS behaviour is a per-tribe switch, on by default | README, HANDOFF | `session_features_live_test` | Proven |
| Signed Windows installers | README roadmap, proof "Not yet" | Not claimed as done until the v0.54.0 release (PR 81) ships a signed build | Unproven |

## Recheck for v0.55 (docs pass, 2026-12-23)

New or changed wording in README.md, docs/FEATURES.md, the Guide, relay/README.md, site/docs.html and site/proof.html.
Each test here ran on 2026-12-23 and passed. The relay ones ran against the relay's real code in `wrangler dev` on this
computer (`cd relay && npm install` first, or they skip), never against the live service.

| Claim | Where | Evidence | Status |
| --- | --- | --- | --- |
| The Windows installer is signed (settles the last row of the v0.53 list) | proof, docs | `TribeCode_0.55.0_x64-setup.exe`, downloaded from the release page, carries a certificate from Microsoft's code-signing service; `release_signing_test` keeps the step in the build | Proven |
| **Share beyond my Wi-Fi** tries the tribe's own `tribecode.org` link first, then Tailscale Funnel, then a Cloudflare quick tunnel | README, docs, proof, Guide | `/api/share/public` in `server/index.js`, then `server/share.js`; `relay_live_test`. Limit: no test runs the real Tailscale or Cloudflare | Partly |
| A cloud tribe sleeps after 20 quiet minutes, is saved when it goes to sleep and every 5 minutes while awake; a save that fails is tried again and the tribe is told | README, FEATURES, Guide, docs | `IDLE_MS`, `SAVE_MS` and `save()` in `server/farm.js`, `allSaved()` in `relay/src/index.js`; `farm_store_test`, `farm_hold_test`, `farm_r2_live_test`, `farm_live_test`, `e2e_cloud_unsaved`. Limit: not checked on the live service | Proven |
| Moving a tribe from a computer to the cloud brings every project with its code, designs, docs, tasks, chat, bugs, ideas, decisions and dates; pictures, uploaded files, whiteboards, other channels, keys and direct messages stay behind | README, FEATURES, Guide, docs | `move()` in `app/ui/tribecopy.js`, `server/tribecopy.js`, `server/soloimport.js`; `app/ui/both/moving.js`; `e2e_move_to_cloud`, `move_code_test`, `moving_test`. Limit: 2,000 code files or 24 MB in one project, 4 MB a file; the screen lists what stayed | Proven |
| `tribecode.org/t/<name>` opens a cloud tribe's join page for somebody new and the app for its members, and the host can turn it off | FEATURES, Guide, docs | `door()` in `server/index.js`; `e2e_cloud_door`, `farm_live_test`. Limit: not checked on the live service | Proven |
| Whoever leaves a tribe or is removed comes off its code on GitHub where TribeCode had added them, and their saved GitHub sign-in is deleted; anyone else who can still change the code is listed for the owner | FEATURES, Guide, docs, SECURITY | `server/ghcollab.js`; `ghcollab_leave_test`, `e2e_github_leave`, against a pretend GitHub. Limit: GitHub doesn't let TribeCode's own app take people off, so the owner may have to do it there; not checked on the live service | Partly |
| A tribe started in the browser brings everything along when it moves: chat with its pictures, voice notes, files and votes, tasks, bugs, ideas, decisions, reminders and meetings, docs with their comments, uploaded files, whiteboards, sketches, notes, money and calendar entries, dashboard cards, archived projects, and the website, app or game made there | README, FEATURES | `server/soloimport.js`, `sendAll` in `app/ui/setuplocal.js`, `app/ui/moveover.js`, `bring` in `server/flintfree.js`, `app/ui/both/moving.js`; `e2e_move_all`, `e2e_move_work`, `e2e_setup_local`, `e2e_keep_game`, `bring_code_test`. Limit: a code file over 4 MB, or more than 1,000 of them, stays behind; saved versions stay on the device; what a tribe refuses is named and stays on the device | Proven |
| Cloud tribes are kept apart: a project's scripts never run there, each tribe's server is a user of its own that can't open another tribe's folder, and only the farm can open the storage or answer for a cloud tribe's address | SECURITY, docs | `farm_apart_test`, as root and on the real image's system; `farm_hold_test` for the address. The live farm answered on 2026-12-24 that every tribe is a user of its own (`apart` in `/api/health`; the Relay workflow asks it after every change to the farm) | Proven |
| Signing in with GitHub hands the tribe your GitHub id, name and picture, and the relay keeps nothing | README, proof | `gh_signin_broker_test`, `gh_web_signin_test`, against a pretend GitHub. Limit: not checked on the live service | Partly |
| Before a GitHub sign-in goes to a tribe on the internet, a page names its address and waits for you, unless TribeCode Cloud runs the tribe; it ends in the browser where it began | SECURITY, docs | `gh_web_signin_test`, `gh_signin_broker_test`, `farm_hold_test`, `e2e_gh_web_signin`. Limit: not checked on the live service | Partly |
| A tribe made from an idea on World of Ideas shares counts only | README, FEATURES, proof | `tribe_origin_test`, `tribe_progress_relay_test` | Proven |
| **Where is my stuff?** lists every copy with its last save | README, Guide, docs | `e2e_my_stuff` | Proven |
| A review copy goes live only when everyone gives it a thumbs-up | README, FEATURES, Guide | `review_copies_live_test`, `review_copies_ui_test` | Proven |
| A test link ends by itself, and its guests can't invite anyone or change roles | FEATURES, Guide, docs | `testlink_live_test`, `test_link_ui_test` | Proven |
| A device code works once, for 10 minutes | Guide, docs | `signin_test`, `e2e_signin_device` | Proven |
| An agent joins from the tribe's own link, or from the picker, with its owner's access and never more | README, Guide, docs | `invite_note_test` (the link's plain-text page for an AI), `e2e_invite_agent` | Proven |
| Every setting the server reads is in docs/CONFIGURATION.md | CONTRIBUTING, CONFIGURATION | `config_doc_test` | Proven |
| The Docs page says the same thing in all 8 languages | docs | `e2e_site_i18n` | Proven |
| Until the code has a page, Preview shows the app or website you designed, to friends who join too | FEATURES, Guide | `preview_made_live_test`, `e2e_preview_made` | Proven |

The promise tests (`npm run prove`) passed 5 of 5 on the same day.
