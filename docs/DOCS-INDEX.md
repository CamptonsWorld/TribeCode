# Docs index

Every doc in the repo, one line each, by topic. Made by `node scripts/dev/docs-index.js` from `docs/docs-map.json`: do not edit this page by hand.

Status: **current** matches the app. **being built** is a plan in progress. **built** is a finished plan, kept as the record of why. **report** is a dated review or research. **made by a script** is written by a tool.

The Guide people read in the app is `docs/guide/` (42 pages), and the one-screen answers and lessons are `templates/quickguides.json`. The check of all of it is [DOCS-AUDIT.md](DOCS-AUDIT.md).

## Start here

Start with [README.md](../README.md).

| Doc | What it is | Status |
| --- | --- | --- |
| [README.md](../README.md) | What TribeCode is, how to get it, a short feature list, connecting your AI, security | current |
| [FEATURES.md](FEATURES.md) | The full tour: how it flows, every feature with pictures, the roadmap (the long middle of the README until 2026-12-16) | current |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | How to help, with and without code: run it, test it, which script makes which file, sending a change | current |
| [HANDOFF.md](../HANDOFF.md) | How to run, test and ship; map of the code; state and next steps | current |
| [CONFIGURATION.md](CONFIGURATION.md) | Every setting for running a tribe: start options, environment variables, per-tribe switches, an always-on Claude | current |
| [CODE-MAP.md](CODE-MAP.md) | Every code file in one line, made from the comment at the top of each | made by a script |
| [AGENTS.md](../AGENTS.md) | Rules for AI coding agents working on the repo | current |
| [CLAUDE.md](../CLAUDE.md) | One line that sends an AI coding agent to AGENTS.md | current |
| [CAMPTON_PHILOSOPHY.md](../CAMPTON_PHILOSOPHY.md) | How Campton makes products across Lens, TribeCode and ThumbDesk: beliefs, look, AI tiers, workflow | current |
| [CHANGELOG.md](../CHANGELOG.md) | Every release | current |
| [SECURITY.md](../SECURITY.md) | What is protected, how to report a problem | current |
| [HANDOFF-2026-12-23.md](HANDOFF-2026-12-23.md) | The latest dated handoff: what shipped since v0.54, the plan in progress, known problems, things that mislead | current |
| [HANDOFF-2026-12-15.md](HANDOFF-2026-12-15.md) | The dated handoff before the latest one: v0.53, the cloud, the Test look for every tribe | built |
| [HANDOFF-2026-12-06.md](HANDOFF-2026-12-06.md) | An older dated handoff: the test and session links, v0.52 | built |
| [SESSION-HANDOFF.md](SESSION-HANDOFF.md) | What the owner wants every time, how releases are done, and how two sessions share the repo | current |
| [CONTEXT.md](CONTEXT.md) | The living vision, user requests and decisions | current |
| [VISION.md](VISION.md) | The product's vision (not a tribe's own VISION.md, which the Board votes on) | current |
| [DOCS-INDEX.md](DOCS-INDEX.md) | This page | made by a script |
| [DOCS-AUDIT.md](DOCS-AUDIT.md) | The 2026-12-16 check of every doc, guide page, quick guide and lesson: keep, update, merge or archive | report |
| [TEST-TO-REAL-APP.md](TEST-TO-REAL-APP.md) | The plan in progress: the Test/UCPS version becomes the real app | being built |
| [OVERHAUL-PLAN.md](OVERHAUL-PLAN.md) | The overhaul study plan: stage 0 (launch week) mostly done, stages 1 to 6 wait for Campton | being built |
| [ONE-PAGER.md](ONE-PAGER.md) | The one-page plan to a product that works start to finish | current |
| [FEATURES-NEXT.md](FEATURES-NEXT.md) | Features wanted next, written during the v0.4 audit (2026-11-06) | report |

In the archive: [archive/SESSION-HANDOFF-2026-12-15.md](archive/SESSION-HANDOFF-2026-12-15.md) (the session handoff before 2026-12-23, with its notes on v0.46 to v0.53)

## Design, words and brand

Start with [DESIGN-PHILOSOPHY.md](DESIGN-PHILOSOPHY.md).

| Doc | What it is | Status |
| --- | --- | --- |
| [DESIGN-PHILOSOPHY.md](DESIGN-PHILOSOPHY.md) | TribeCode's look, feel, words and rules on one page, with the check to run before finishing (§14) | current |
| [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) | The exact design values: colors, radii, fonts, motion, components | current |
| [BRAND.md](BRAND.md) | The logo, wordmark, icon and Flint art, and how to regenerate them | current |
| [NAVIGATION.md](NAVIGATION.md) | Where every button goes, and the one router that keeps it consistent | current |
| [I18N-GLOSSARY.md](I18N-GLOSSARY.md) | The words TribeCode uses in each language | current |
| [I18N-REPORT.md](I18N-REPORT.md) | Language report: what is translated and what is missing | made by a script |
| [I18N-REPORT-NOTES.md](I18N-REPORT-NOTES.md) | Notes kept beside the language report | report |
| [AD-PLAYBOOK.md](AD-PLAYBOOK.md) | How TribeCode's short video ads are made, so every cut follows the same rules | current |
| [SCREENSHOT-PERMISSIONS.md](SCREENSHOT-PERMISSIONS.md) | Screenshots of other people's tools: what we may use, and who to ask | current |
| [UI-CLEANUP.md](UI-CLEANUP.md) | Old screens and files removed in v0.31 and what replaced them | report |
| [SETTINGS-AUDIT.md](SETTINGS-AUDIT.md) | Settings audit (feat/settings-tabs, 2026-11-12) | report |
| [UX-SWEEP-P13.md](UX-SWEEP-P13.md) | UX sweep, pass 13 | report |
| [POLISH-AUDIT.md](POLISH-AUDIT.md) | Ranked polish gaps against best-in-class editors and builders | report |

In the archive: [archive/ART-CONTINUITY.md](archive/ART-CONTINUITY.md) (Art continuity: the website against the app) · [archive/WIDGETS-AUDIT.md](archive/WIDGETS-AUDIT.md) (Widgets audit (feat/widgets-v2, 2026-11-12))

## Agents

Start with [ai/LIVING.md](ai/LIVING.md).

| Doc | What it is | Status |
| --- | --- | --- |
| [ai/LIVING.md](ai/LIVING.md) | All of TribeCode on one page for an AI: every part, its tools, and what is not an AI's to do | current |
| [ai/README.md](ai/README.md) | TribeCode for AI agents: start here | current |
| [ai/AGENTS.md](ai/AGENTS.md) | Working in a tribe: the guide for AI agents | current |
| [ai/TOOLS.md](ai/TOOLS.md) | Tools for agents, by feature | made by a script |
| [ai/WEBSITE.md](ai/WEBSITE.md) | Building a website in TribeCode: the guide for AI agents | made by a script |
| [ai/APP.md](ai/APP.md) | Designing a phone app in TribeCode: the guide for AI agents | made by a script |
| [ai/MOTION.md](ai/MOTION.md) | Making a motion graphic in TribeCode: the guide for AI agents | made by a script |
| [ANY-LLM.md](ANY-LLM.md) | Any AI works: how each tool connects (Claude Code, Codex, Gemini CLI, Cursor, VS Code, local models), with what was checked in its docs | current |
| [AGENTS-AREA.md](AGENTS-AREA.md) | Study plan, built 2026-12-24: one page per agent, handing out several jobs at once, what needs you in sight, undo one change | being built |
| [AI-HELPERS-AND-OVERSIGHT.md](AI-HELPERS-AND-OVERSIGHT.md) | Study plan, waves 1 to 9 built: connect an AI with no terminal, Flint's default brain, a helper of your own, LIVING.md, GitHub for every member, Changes, and this docs check | being built |
| [AI-HELPERS-RESEARCH.md](AI-HELPERS-RESEARCH.md) | Agents in TribeCode: what MCP can really do (research, 2026-11-30) | report |
| [AI-CAN.md](AI-CAN.md) | "What your AI can do here": one card with six plain rows, awake or asleep, on the AI's profile and from Flint (USER-JOURNEY item 5) | built |
| [TAKE-IT.md](TAKE-IT.md) | Take it: claiming work and handing it to an AI | built |
| [CLAUDE-HOOKS.md](CLAUDE-HOOKS.md) | How a stronger AI reads a website or app design and proposes changes a person approves | current |
| [TRIBE-AGENTS-SEAMLESS.md](TRIBE-AGENTS-SEAMLESS.md) | Seamless agents and tribes: study plan (waves 1 to 3 shipped, the super wave planned) | being built |
| [OPEN-SPACE.md](OPEN-SPACE.md) | The Office: Open Space, a pixel-art office for Claude Code sessions, inside TribeCode | current |
| [OFFICE-SPACE.md](OFFICE-SPACE.md) | Office Space: the office view of who is working where | current |
| [SHARED-COMPUTE.md](SHARED-COMPUTE.md) | Friends lend their computers to the tribe for heavy work: builds, test runs, code analysis | current |

In the archive: [archive/SEAMLESS-PLAN.md](archive/SEAMLESS-PLAN.md) (An old plan, kept for the record. Seamless plan: build with friends and your own AI, with nothing to set up)

## Flint, the built-in helper

Start with [FLINT-TIERS.md](FLINT-TIERS.md).

| Doc | What it is | Status |
| --- | --- | --- |
| [FLINT-TIERS.md](FLINT-TIERS.md) | Flint's tiers: what is free, and what needs a stronger AI | current |
| [FLINT-CAPABILITY.md](FLINT-CAPABILITY.md) | Flint's scores by editor and skill type, with no model and with a model (generated) | made by a script |
| [FLINT-MEANING.md](FLINT-MEANING.md) | Flint: search by meaning | current |
| [FLINT-HONEST.md](FLINT-HONEST.md) | Flint with no AI says "I don't know" instead of guessing, reads a glossary, and hands a question to your AI (USER-JOURNEY item 4) | built |
| [FLINT-CAMERA.md](FLINT-CAMERA.md) | Flint's camera: study plan | built |
| [FLINT-RESEARCH.md](FLINT-RESEARCH.md) | How far Flint goes with no AI, and which models to add on top | report |
| [FLINT-APP-KNOWLEDGE.md](FLINT-APP-KNOWLEDGE.md) | Flint's app-building knowledge: what was read, and what it became | report |
| [FLINT-CREATORS.md](FLINT-CREATORS.md) | A plan, not built: Flint driving Blender, Photoshop and other creative apps | being built |
| [HOME-AND-FLINT-PANE.md](HOME-AND-FLINT-PANE.md) | Home, tribe dashboards and Flint's pane: study plan | built |
| [TELEGRAM.md](TELEGRAM.md) | Flint in a Telegram group: token, one-tap group link, @flint answers, mirror, and the waves after | being built |
| [SOLO.md](SOLO.md) | Solo mode and the Secretary: TribeCode with zero friends | current |
| [VOICE-VIDEO.md](VOICE-VIDEO.md) | Voice, video and the Secretary: how it works locally | current |
| [DESK-PET-PLAN.md](DESK-PET-PLAN.md) | The desk pet study plan: research, Rust or web, the feature set, waves, what is built | being built |

In the archive: [archive/GROK-SCOPE.md](archive/GROK-SCOPE.md) (Grok's scope, and how TribeCode gives each ability as a basic feature)

## Where a tribe lives: this computer, the cloud, links

Start with [HOSTING.md](HOSTING.md).

| Doc | What it is | Status |
| --- | --- | --- |
| [HOSTING.md](HOSTING.md) | Hosting a tribe: the tribe's computer, and how friends reach it | current |
| [CLOUD.md](CLOUD.md) | A tribe in the cloud: TribeCode Cloud with nothing to set up, or your own free server on Render | current |
| [CLOUD-TRIBES.md](CLOUD-TRIBES.md) | Cloud tribes that sleep: TribeCode Cloud on Cloudflare, no rented server | current |
| [relay/README.md](../relay/README.md) | The relay at Cloudflare: permanent links, GitHub sign-in and TribeCode Cloud, how to try it and how it goes live | current |
| [DOWNLOAD-NOTES.md](DOWNLOAD-NOTES.md) | Download notes on the site: Browser or desktop, what to know first (the Mac notes), what happens next (USER-JOURNEY item 10) | built |
| [SMALL-JOURNEY-FIXES.md](SMALL-JOURNEY-FIXES.md) | Small journey fixes: Skip leaves the welcome, and a game's suggested next things are game things (USER-JOURNEY item 11) | built |
| [SCAN-FIXES.md](SCAN-FIXES.md) | Fixes from the 2026-12-23 scan: a game made before sharing is kept, moving to the free cloud, a cloud save that fails, leaving and GitHub, GitHub asks first | built |
| [FIRST-VISIT.md](FIRST-VISIT.md) | A friend's first visit: a faster start on a phone, one welcome at a time, mentions on the tab bar | built |
| [SIGN-IN-PLAIN.md](SIGN-IN-PLAIN.md) | Sign-in made plain: "Who am I here?" (four rows, yes or no), Log in on the website ("Which tribe?"), and GitHub sign-in with no setup through the relay (USER-JOURNEY item 9) | built |
| [CLOUD-FRONT-DOOR.md](CLOUD-FRONT-DOOR.md) | A free cloud tribe from the website and the app, and Connect your AI never dead-ends (USER-JOURNEY items 2 and 3) | built |
| [TRIBE-ORIGIN.md](TRIBE-ORIGIN.md) | A tribe that starts knowing its idea: a site that makes a cloud tribe (World of Ideas) sends the idea's summary and link; the tribe starts with VISION.md and a chat line, links back to the idea, and shares counts-only progress the idea page reads through the relay | built |
| [GITHUB-CARDS.md](GITHUB-CARDS.md) | GitHub links in chat as cards: what they show, why no sign-in is used, how they work | built |
| [OPEN-JAMS.md](OPEN-JAMS.md) | Open game jams between tribes: the page, entering, one vote for each tribe, what keeps it honest | built |
| [RESTORE-POINTS.md](RESTORE-POINTS.md) | Restore points for cloud tribes: what is kept, what does not go back, how it stays safe | built |
| [REPLY-THREADS.md](REPLY-THREADS.md) | Reply threads and links to a message: what they do, what was left out on purpose, how they work | built |
| [PLAY-LINKS.md](PLAY-LINKS.md) | Play links that stay online with the computer off, and Remix this for anyone: what the relay keeps, the limits, safety | built |
| [ONE-LINK-TRIBE.md](ONE-LINK-TRIBE.md) | One link and the tribe is live: stable links, the app from the CDN, first run (study plan, waves 0 to 2 live) | being built |
| [LIGHT-HOSTING.md](LIGHT-HOSTING.md) | Light hosting: local first, GitHub as the shared truth | current |
| [ONLINE-MODES.md](ONLINE-MODES.md) | Online and offline, in plain words | current |
| [WHERE-IS-MY-STUFF.md](WHERE-IS-MY-STUFF.md) | "Where is my stuff?": every copy on one sheet with its last save, Download as a zip, and a note for a project that lives only in a browser (USER-JOURNEY item 6) | built |
| [DATA.md](DATA.md) | Where a tribe's data lives: one folder on the tribe's computer | current |
| [COPIES.md](COPIES.md) | Every friend keeps a copy (p12) | current |
| [SESSION-LINKS.md](SESSION-LINKS.md) | Session links: work on a folder from your PC with anyone, for a while | current |
| [TEST-LINK.md](TEST-LINK.md) | Test link, temporary mode, the TribeCode Test app and calls that work anywhere | current |
| [TRIBECODE-GUEST.md](TRIBECODE-GUEST.md) | TribeCode Guest | current |
| [UPDATES.md](UPDATES.md) | How TribeCode updates itself, for people using it and for whoever cuts a release | current |
| [WEB-AND-DESKTOP.md](WEB-AND-DESKTOP.md) | The web app and the desktop app: what is the same and what is different | current |
| [WINDOWS-SIGNING.md](WINDOWS-SIGNING.md) | Signing the Windows installer with Azure Artifact Signing | built |
| [DESKTOP-HOME-EASY-START.md](DESKTOP-HOME-EASY-START.md) | Desktop Home and an easy start: study plan | built |
| [DEMO-TRIBE.md](DEMO-TRIBE.md) | A ready-made tribe for testing with friends | current |

In the archive: [archive/CLOUD-HOME-PC-LINK.md](archive/CLOUD-HOME-PC-LINK.md) (Now part of CLOUD-TRIBES.md. A tribe that lives in the cloud, with the host's PC linked to it) · [archive/ONLINE-AND-SHARING.md](archive/ONLINE-AND-SHARING.md) (Now part of ONLINE-MODES.md. Online and sharing, one simple model) · [archive/WHERE-IT-LIVES.md](archive/WHERE-IT-LIVES.md) (Now part of ONLINE-MODES.md. Where it lives: a folder, your friends, online)

## GitHub and versions

Start with [LIVING-REPO.md](LIVING-REPO.md).

| Doc | What it is | Status |
| --- | --- | --- |
| [LIVING-REPO.md](LIVING-REPO.md) | The living repo: a project is a folder on this computer with GitHub or a shared folder as its copy | current |
| [GITHUB-CONNECT.md](GITHUB-CONNECT.md) | Connect GitHub: the sign-in, what it may do, and the Backup card | current |
| [GITHUB-AND-FOLDERS.md](GITHUB-AND-FOLDERS.md) | GitHub sign-in, Desktop folders and Home Screen apps, with no terminal | current |
| [GITHUB-MAILBOX.md](GITHUB-MAILBOX.md) | Keep the tribe going on GitHub when everyone's offline | current |
| [GITHUB-PLAIN-WORDS.md](GITHUB-PLAIN-WORDS.md) | The lesson "GitHub in plain words" and the small GitHub word tags on History, Backup and Suggested changes (USER-JOURNEY item 7) | built |
| [REVIEW-COPIES.md](REVIEW-COPIES.md) | Review copies: study plan | built |
| [REQUESTS-RESEARCH.md](REQUESTS-RESEARCH.md) | Requests: how other tools make "propose, review, accept" feel simple | report |
| [PATH-AUDIT.md](PATH-AUDIT.md) | Path audit: a folder, then friends, then GitHub (pass 4) | report |
| [MERGE-FLOW.md](MERGE-FLOW.md) | How pull requests merge themselves once checks pass (automerge.yml) | current |
| [BATCH-TESTING.md](BATCH-TESTING.md) | How testing runs in launch week: the essentials on every change, the whole suite at night | current |

In the archive: [archive/GITHUB-COLLAB.md](archive/GITHUB-COLLAB.md) (Now part of GITHUB-CONNECT.md. Instant GitHub collaboration: friends added to the repository as they join) · [archive/GITHUB-WEB-SIGNIN.md](archive/GITHUB-WEB-SIGNIN.md) (Now part of GITHUB-CONNECT.md. GitHub web sign-in and least privilege) · [archive/GITHUB-MAILBOX-RESEARCH.md](archive/GITHUB-MAILBOX-RESEARCH.md) (Now part of GITHUB-MAILBOX.md. GitHub as the tribe's mailbox: research and design)

## Signing in, people and roles

Start with [ACCOUNTS.md](ACCOUNTS.md).

| Doc | What it is | Status |
| --- | --- | --- |
| [ACCOUNTS.md](ACCOUNTS.md) | Accounts: the per-tribe member key, Tribe ID, and what an account adds | current |
| [SIGN-IN.md](SIGN-IN.md) | Sign in with Discord, GitHub or Google from an invite | current |
| [SIGNUP-FLOWS.md](SIGNUP-FLOWS.md) | Sign-up flows: every way in, and what happens when it fails | current |
| [TRIBE-ID-SAVED.md](TRIBE-ID-SAVED.md) | Keep your Tribe ID with no account: kept in the browser, a locked backup file, restore | built |
| [ROLES-AND-PERMISSIONS.md](ROLES-AND-PERMISSIONS.md) | Who can do what, how a group decides (one lead, a council, open, own roles), Ask them, folders | current |
| [NOTIFICATIONS.md](NOTIFICATIONS.md) | Notifications for each project, channel and DM | current |
| [TRIBE-TYPE-RESEARCH.md](TRIBE-TYPE-RESEARCH.md) | What kind of group? (feat/tribetype research) | report |

In the archive: [archive/SIGN-IN-ANOTHER-DEVICE.md](archive/SIGN-IN-ANOTHER-DEVICE.md) (Now part of SIGN-IN.md. Sign in on another device) · [archive/AUTH-PLAN.md](archive/AUTH-PLAN.md) (An old plan, kept for the record. Auth plan: where real sign-in plugs in) · [archive/PRESENCE-SIDEBAR.md](archive/PRESENCE-SIDEBAR.md) (Where everyone is: calm "here now" and the sidebar) · [archive/FIRST-RUN-WAYFINDING.md](archive/FIRST-RUN-WAYFINDING.md) (First run: fewer tours, an obvious invite) · [archive/SIMPLICITY-PASS-PEOPLE.md](archive/SIMPLICITY-PASS-PEOPLE.md) (Simplicity pass: people, joining and chat)

## Messages, work and planning

Start with [PROJECTS.md](PROJECTS.md).

| Doc | What it is | Status |
| --- | --- | --- |
| [PROJECTS.md](PROJECTS.md) | Project rooms: a tribe has projects, each with its own chat, tasks, docs and code | current |
| [DM-WINDOW-PLAN.md](DM-WINDOW-PLAN.md) | Messages window, Tribe ID and flat emoji: study plan | built |
| [MESSAGES-ASSEMBLER.md](MESSAGES-ASSEMBLER.md) | Messages assembler: study plan | built |
| [SESSION-PANEL-PLAN.md](SESSION-PANEL-PLAN.md) | The Tribe panel and the bar above Messages: the calmer design (study plan, shipped) | built |
| [CHAT-SENSING.md](CHAT-SENSING.md) | Chat sensing: suggestion chips under messages | current |
| [SUGGESTIONS.md](SUGGESTIONS.md) | Suggestions: the tribe's ever-evolving ideas | current |
| [WORK-BOARD-PLAN.md](WORK-BOARD-PLAN.md) | Work board: every chip true, and the board as the project's storehouse | current |
| [BOARD-RESEARCH.md](BOARD-RESEARCH.md) | Board: how small groups capture and sort without process | report |
| [COMPANY.md](COMPANY.md) | Company mode: seats, charters, money, rituals, autopilot and approvals | current |
| [LINK-READER.md](LINK-READER.md) | Link reader, voice notes and summaries (plan, built) | built |
| [CRAFTS.md](CRAFTS.md) | Docs, Sheets and Slides: the three light editors | current |
| [EXPORT.md](EXPORT.md) | Exporting docs, sheets and slides | current |
| [TIDY-PROJECTS.md](TIDY-PROJECTS.md) | Tidy projects: Archive, Recently deleted with Restore, and Flint's Tidy up | built |

In the archive: [archive/CHAT-HEADER-B.md](archive/CHAT-HEADER-B.md) (Chat header, option B (session tribes such as UCPS)) · [archive/CHAT-SENSING-RESEARCH.md](archive/CHAT-SENSING-RESEARCH.md) (Chat sensing: how others suggest actions without being noisy) · [archive/WORK-BOARD-DASHBOARD.md](archive/WORK-BOARD-DASHBOARD.md) (Now part of WORK-BOARD-PLAN.md. Work board as a dashboard (Overview)) · [archive/WORK-BACKEND.md](archive/WORK-BACKEND.md) (Now part of WORK-BOARD-PLAN.md. Work: the backend plan) · [archive/SIMPLICITY-PASS-WORK.md](archive/SIMPLICITY-PASS-WORK.md) (Simplicity pass: work screens (2026-11-30))

## Making things: websites, apps, designs, games, motion

Start with [WEBSITE.md](WEBSITE.md).

| Doc | What it is | Status |
| --- | --- | --- |
| [WEBSITE.md](WEBSITE.md) | Every project gets its own public website: how it is made, edited and published | current |
| [WEBSITE-GENERATOR.md](WEBSITE-GENERATOR.md) | The website generator and Customize: how a project becomes a page that does not look generated | current |
| [SITE-CREATOR.md](SITE-CREATOR.md) | The website designer's layout (one row, More, four tabs), zoom, code and your own CSS, spacing handles, shortcuts, and how fast it is | current |
| [SITE-TEMPLATES.md](SITE-TEMPLATES.md) | The sixteen website templates | current |
| [SITE-3D.md](SITE-3D.md) | Moving and 3D backgrounds for websites | current |
| [OPENPAGE-PORT.md](OPENPAGE-PORT.md) | What was ported from OpenPage (MIT) into the website designer, and what we do differently | report |
| [APP-CREATOR.md](APP-CREATOR.md) | App Creator: designing a phone app screen by screen | current |
| [APP-BUILDING.md](APP-BUILDING.md) | Building apps: common questions | current |
| [EDITOR-PARITY.md](EDITOR-PARITY.md) | The design canvas compared with Figma, Figma Make and Grok Build, and the phased build plan | current |
| [EDITOR-UPGRADE.md](EDITOR-UPGRADE.md) | Study plan: what VS Code, Cursor, Zed, Sublime and JetBrains do best, the MIT projects checked, the editor keys and palette matching built in wave 1 | built |
| [MOTION-STUDIO.md](MOTION-STUDIO.md) | Motion Studio | current |
| [GAME-STUDIO.md](GAME-STUDIO.md) | Game Studio: the plan for building a multiplayer browser game together | being built |
| [STUDIO-SCOPING.md](STUDIO-SCOPING.md) | Open-source code to build on, per kind of project (research) | report |
| [ASSETS.md](ASSETS.md) | Assets, inspiration and site templates: what can be pulled into a project and where it comes from | current |
| [VIEWERS.md](VIEWERS.md) | Asset viewers: 3D models and pixel art open where you see them | current |
| [STARTERS.md](STARTERS.md) | Starters to remix | current |
| [BUILD-KIT.md](BUILD-KIT.md) | What every builder (Flint, the preview loop, each AI) is given so results match | current |
| [FLINT-CORE.md](FLINT-CORE.md) | The Flint core: a small multiplayer game engine offered as a starter, how to use it, its limits and next steps | current |
| [PUBLISH.md](PUBLISH.md) | One Publish sheet: zip, a link that stays up, itch.io, installable, Android and iPhone builds | current |
| [SHARE-CLIPS.md](SHARE-CLIPS.md) | Share a clip, social posts and the website's creator demos | current |
| [WORKSHOP.md](WORKSHOP.md) | The Workshop: the tribe's shared library of skills, recipes, templates and assets | current |
| [MARKETPLACE.md](MARKETPLACE.md) | Modules and the Marketplace: making things for TribeCode and sharing them | current |
| [TRENDING.md](TRENDING.md) | The Marketplace's daily Trending on GitHub shelf | current |

In the archive: [archive/SITE-EDITOR-ASSESSMENT.md](archive/SITE-EDITOR-ASSESSMENT.md) (Website editor: what was broken, what changed, what is left) · [archive/CREATORS-VS-RIVALS.md](archive/CREATORS-VS-RIVALS.md) (The website creator and App Creator next to Figma and Lovable) · [archive/ASSET-LIBRARY.md](archive/ASSET-LIBRARY.md) (Now part of ASSETS.md. The design library) · [archive/LIVE-PREVIEW.md](archive/LIVE-PREVIEW.md) (Live preview and tribe-first setup (feat/live-preview)) · [archive/PASS3-AUDIT.md](archive/PASS3-AUDIT.md) (Pass 3 audit: the creator area) · [archive/PASS4-POLISH.md](archive/PASS4-POLISH.md) (Pass 4 polish: what a beginner's walk through the two creators found)

## Phones

Start with [MOBILE.md](MOBILE.md).

| Doc | What it is | Status |
| --- | --- | --- |
| [MOBILE.md](MOBILE.md) | TribeCode on phones: joining, the phone layout, what works | current |
| [MOBILE-COMPLETE.md](MOBILE-COMPLETE.md) | Mobile, feature complete | current |
| [PHONE-APP-MODE.md](PHONE-APP-MODE.md) | Phone app mode: a per-project switch for building an iPhone and Android app | current |
| [PHONE-JOIN-OFFER.md](PHONE-JOIN-OFFER.md) | After joining on a phone: Home Screen and notifications | built |
| [PHONE-REPORT.md](PHONE-REPORT.md) | Every phone feature exercised with saved data (generated by tests) | made by a script |
| [HOMESCREEN-PATH.md](HOMESCREEN-PATH.md) | Put it on your phone: from a project to an icon on the home screen | current |
| [BROWSER-APP.md](BROWSER-APP.md) | TribeCode as an installable browser app (PWA) | current |
| [APP-STORE.md](APP-STORE.md) | TribeCode in the App Store and Google Play: store rules, packaging, the review checklist | being built |
| [LAUNCH-KIT.md](LAUNCH-KIT.md) | The Launch kit: from a working app to the App Store and Google Play | current |
| [REAL-DEVICE-CHECK.md](REAL-DEVICE-CHECK.md) | Real-device check (about 15 minutes) | current |

In the archive: [archive/MOBILE-TRIBES.md](archive/MOBILE-TRIBES.md) (Now part of MOBILE.md. Starting a tribe from a phone, and sharing hosting) · [archive/PHONE-HOSTING.md](archive/PHONE-HOSTING.md) (Now part of MOBILE.md. Hosting a tribe from a phone)

## Learning and help

Start with [LESSONS.md](LESSONS.md).

| Doc | What it is | Status |
| --- | --- | --- |
| [LESSONS.md](LESSONS.md) | Lessons: from nothing to a published website and an app on your home screen | current |
| [LEARN-ASSESSMENT.md](LEARN-ASSESSMENT.md) | Learning in TribeCode: is it worth having? | report |
| [HELP-NEXT.md](HELP-NEXT.md) | Help, guide and "what next" (feat/help-next) | current |
| [USER-JOURNEY.md](USER-JOURNEY.md) | The whole journey walked step by step, from the site to a linked AI, with a ranked list of fixes | report |

## Testing, tools and releases

Start with [DEV-TOOLS.md](DEV-TOOLS.md).

| Doc | What it is | Status |
| --- | --- | --- |
| [VERSION-JUMP.md](VERSION-JUMP.md) | Why the app seemed to jump between versions (late Test look, desktop/browser/Cloud at different versions) and the fixes | current |
| [DEV-TOOLS.md](DEV-TOOLS.md) | Developer tools: the small scripts for checking, seeding, testing and soaking | current |
| [EXPLORER.md](EXPLORER.md) | The Explorer and self-heal: TribeCode clicks through itself like a curious friend | current |
| [EXPLORE-REPORT.md](EXPLORE-REPORT.md) | Explore report (generated by npm run explore) | made by a script |
| [TEST-REPORT.md](TEST-REPORT.md) | Test report, made by npm run dev:test | made by a script |
| [TRUTH-TEST.md](TRUTH-TEST.md) | Every screen reaches the backend without errors (generated) | made by a script |
| [COMMS-SMOKE.md](COMMS-SMOKE.md) | The communications smoke test: every way people and their AIs talk, end to end | current |
| [CLAIMS.md](CLAIMS.md) | Claims ledger: every claim the site and README make, and the test behind it | current |
| [LOOPS-REPORT.md](LOOPS-REPORT.md) | End-to-end journeys walked, what was broken and fixed, and what still needs real devices | report |
| [NIGHTLY-UPGRADE.md](NIGHTLY-UPGRADE.md) | The nightly self-upgrade as a scheduled task | current |
| [LAUNCH.md](LAUNCH.md) | Launch guide: what has to be true before TribeCode is called launched | current |
| [BETA-KIT.md](BETA-KIT.md) | Beta kit: what to send testers and what to ask them | current |
| [PREMIUM.md](PREMIUM.md) | What is free, what Premium adds, and how it is checked | current |
| [REVIEWS.md](REVIEWS.md) | Reviews and feedback: every review shown is from a real person | current |

## Reviews and reports, by date

| Doc | What it is | Status |
| --- | --- | --- |
| [REVIEW-2026-11-11.md](REVIEW-2026-11-11.md) | Review after v0.29.0 (2026-11-11) | report |
| [REVIEW-2026-11-12.md](REVIEW-2026-11-12.md) | Hardening pass (2026-11-12) | report |
| [APP-AUDIT-2026-11-13.md](APP-AUDIT-2026-11-13.md) | App audit, 2026-11-13 | report |
| [milestones/2026-11-07-explorer.md](milestones/2026-11-07-explorer.md) | Milestone check 2026-11-07 (v0.5.0 release → feat/explorer) | report |

In the archive: [archive/RESEARCH-2026-11.md](archive/RESEARCH-2026-11.md) (Research: the vibe-coding landscape, November 2026) · [archive/CLEANUP-REPORT.md](archive/CLEANUP-REPORT.md) (Cleanup report (2026-11-12, after v0.31.2)) · [archive/REPO-CLEANUP.md](archive/REPO-CLEANUP.md) (Repository clean-up (2026-11-13)) · [archive/board-tab-icons.md](archive/board-tab-icons.md) (Board tab icons (handoff)) · [archive/README.md](archive/README.md) (What the archive is) · [archive/EASY-EVERYTHING.md](archive/EASY-EVERYTHING.md) (Easy everything: one tap for every part of TribeCode) · [archive/FEATURE-ASSESSMENT-SHIP-FLOW.md](archive/FEATURE-ASSESSMENT-SHIP-FLOW.md) (Feature assessment: sharing, sending and working together) · [archive/FEATURE_SPEC.md](archive/FEATURE_SPEC.md) (The v0.0.1 feature spec) · [archive/NEXT-PHASE.md](archive/NEXT-PHASE.md) (The plan written after v0.25) · [archive/PHONE-APPS.md](archive/PHONE-APPS.md) (Phone apps (plan), replaced by APP-STORE.md and PHONE-HOSTING.md) · [archive/README-2026-12-16.md](archive/README-2026-12-16.md) (The README as it was before it was shortened)

222 docs.
