# Code map

Every code file in one line. Made by `node scripts/dev/code-map.js` from the first comment in each file: do not edit this page by hand, change the comment.

New here? Read the short tour in [HANDOFF.md](../HANDOFF.md) first, then look a file up on this page. The tests are in `app/test`, one per feature.

## The tribe server

`server/`, 222 files. Plain Node, no packages. `index.js` starts everything and answers `/api`; each other file is one feature or one shared piece. Most features have a screen of the same name in `app/ui`.

| File | What it does | Doc |
| --- | --- | --- |
| [academy.js](../server/academy.js) | the Role Academy and Offload (templates/academy.json, templates/freemodels.json) |  |
| [accounts.js](../server/accounts.js) | Accounts scaffold for launch | [ACCOUNTS](ACCOUNTS.md) [APP-STORE](APP-STORE.md) |
| [admin.js](../server/admin.js) | the local admin door, used to finish an update | [UPDATES](UPDATES.md) |
| [agentauth.js](../server/agentauth.js) | Sign-in for MCP clients that sign in instead of sending a key (the claude.ai connector form, ChatGPT's custom MCP server, an editor or CLI set up… | [ANY-LLM](ANY-LLM.md) |
| [agentnet.js](../server/agentnet.js) | Agents talking to agents, per project: #agents a shared channel every connected agent reads/posts over MCP (agents\_read, agents\_post); humans see it… |  |
| [agentprof.js](../server/agentprof.js) | Agent profiles: each person's AI agents show up in chat as themselves, with a profile their owner controls: a name ("Maya's Claude" -&gt; "Pixel"), a… |  |
| [agentseam.js](../server/agentseam.js) | Seamless agents, wave 1. What an agent needs that nothing else gave it: my\_look\_options every part and colour an office character can have, by… | [TRIBE-AGENTS-SEAMLESS](TRIBE-AGENTS-SEAMLESS.md) [AGENTS](ai/AGENTS.md) |
| [agentshub.js](../server/agentshub.js) | Solo mode: "Your agents" hub |  |
| [agentyoke.js](../server/agentyoke.js) | Your AI, yoked to you. People's own agents (any MCP app) plug into every TribeCode feature, keep their own profile, learn TribeCode, pick up… | [AI-HELPERS-RESEARCH](AI-HELPERS-RESEARCH.md) [TOOLS](ai/TOOLS.md) |
| [aibasics.js](../server/aibasics.js) | "Basic features, supercharged by AI": the AI half of every ✦ (app/ui/aibasics.js) | [DESIGN-SYSTEM](DESIGN-SYSTEM.md) |
| [aichanges.js](../server/aichanges.js) | Changes: what every agent changed, and what is waiting | [AI-HELPERS-AND-OVERSIGHT](AI-HELPERS-AND-OVERSIGHT.md) |
| [aiconnect.js](../server/aiconnect.js) | Connecting an AI with no terminal | [AI-HELPERS-AND-OVERSIGHT](AI-HELPERS-AND-OVERSIGHT.md) |
| [aiguides.js](../server/aiguides.js) | What an agent needs to design well here | [README](ai/README.md) |
| [appcreator.js](../server/appcreator.js) | App Creator's server side | [APP-CREATOR](APP-CREATOR.md) |
| [applink.js](../server/applink.js) | App links: a stable, private address for one project's live app, made to live on a Home Screen. /app/&lt;key&gt;/ a full-screen launcher page: the… |  |
| [approvals.js](../server/approvals.js) | Approvals: anyone (especially Claude agents over MCP) asks a human before doing something |  |
| [askai.js](../server/askai.js) | "@ai": the tribe's AI for anyone, including a friend on a phone with no Claude Code and no TribeCode at home |  |
| [assetkit.js](../server/assetkit.js) | The built-in part of the asset library (templates/assets.json, "how": "built-in"): things TribeCode makes on the spot, with no download and no… |  |
| [assets.js](../server/assets.js) | The asset library (templates/assets.json): open sound effects, 3D models, rigged/animated models, textures and HDRIs, pixel art, icons, fonts and… |  |
| [assist.js](../server/assist.js) | Assist: help write the vision and suggest tasks (app/ui/assist.js) |  |
| [auth3.js](../server/auth3.js) | the second step of an account sign-in, and passkeys | [ACCOUNTS](ACCOUNTS.md) |
| [backup.js](../server/backup.js) | Tribe backup: the whole tribe folder as one .tar.gz, streamed (zero dependencies) | [DATA](DATA.md) |
| [betakit.js](../server/betakit.js) | Beta kit: what a small first beta needs to run safely and learn from it | [BETA-KIT](BETA-KIT.md) |
| [board.js](../server/board.js) | The approval board on a tribe's computer: what a proposal goes through is app/ui/both/board.js, which a tribe that lives in a browser runs too… |  |
| [brain.js](../server/brain.js) | Local brain: talks to Ollama on the host |  |
| [brainhub.js](../server/brainhub.js) | p13 Files · Brain: the project's living brain, shown at the top of Files ("What we know") |  |
| [bugs.js](../server/bugs.js) | The bug inbox on a tribe's computer: what happens to a bug is app/ui/both/bugs.js, which a tribe that lives in a browser runs too… |  |
| [buildkit.js](../server/buildkit.js) | Build kit: one curated open-source stack per kind of project (templates/buildkit.json): three.js + physics for 3D, Phaser/KAPLAY/PixiJS for 2D… |  |
| [bus.js](../server/bus.js) | Shared event bus for server modules |  |
| [buslog.js](../server/buslog.js) | Keeps the last few hundred bus.notify events for debugging (GET /api/debug/bus-log with --dev or TRIBE\_TEST=1) |  |
| [callnotes.js](../server/callnotes.js) | p13b: meeting notes from a call, saved as captures (files/captures/\*.md + .json), so they show in Files and feed the Brain and TRIBE\_CONTEXT like… |  |
| [calls.js](../server/calls.js) | Calls around the huddle (server/index.js keeps the roster and relays WebRTC signaling): everything else a call needs that isn't audio/video itself | [TEST-LINK](TEST-LINK.md) |
| [canvas.js](../server/canvas.js) | Design canvas: a Figma-class design file per project | [EDITOR-PARITY](EDITOR-PARITY.md) |
| [canvasai.js](../server/canvasai.js) | Flint and agents on the design canvas | [EDITOR-PARITY](EDITOR-PARITY.md) |
| [canvaschat.js](../server/canvaschat.js) | Flint's conversation on a design file (app/ui/canvas/flintpane.js): the Make-style chat beside the Design canvas |  |
| [canvascode.js](../server/canvascode.js) | Canvas -&gt; code: "Send to app" writes a design frame into the project's code as plain HTML + CSS, commits it, and the live preview reloads on its own | [EDITOR-PARITY](EDITOR-PARITY.md) |
| [capture-html.js](../server/capture-html.js) | a small, dependency-free HTML reader for the link reader. decodeBody(buffer, contentType) -&gt; text, with the charset taken from the header, a BOM… | [LINK-READER](LINK-READER.md) |
| [capture-recipes.js](../server/capture-recipes.js) | recipes decide a capture's sections, cue phrases and the plain-words prompt | [LINK-READER](LINK-READER.md) |
| [capture-sum.js](../server/capture-sum.js) | the deterministic summarizer (no model needed). docs/LINK-READER.md "Summaries without heavy AI". summarize({ text / lines, recipe, corpus, people… | [LINK-READER](LINK-READER.md) |
| [captures.js](../server/captures.js) | Captures, the link reader and voice notes | [LINK-READER](LINK-READER.md) |
| [catalog.js](../server/catalog.js) | The chat's living catalog (Campton, 2026-12-06): every picture and link shared in a chat, with what Flint knows about it |  |
| [cbor.js](../server/cbor.js) | A small CBOR decoder (RFC 8949), enough for WebAuthn: attestation objects and COSE keys |  |
| [chan2.js](../server/chan2.js) | p16-chan: channel sections, announcements, "Seen by", the tribe's own emoji, status (away / do not disturb with a timer) and message retention |  |
| [changereq.js](../server/changereq.js) | Change requests: the one way someone suggests a change they can't make alone in a creator tool, and the one way an agent's refused change waits for a… | [ROLES-AND-PERMISSIONS](ROLES-AND-PERMISSIONS.md) |
| [channels.js](../server/channels.js) | Chat channels: each project has its #general (the project's own channel, see projects.js) plus any channels its people create |  |
| [chatsense.js](../server/chatsense.js) | Chat sensing, host side. The browser notices when a message implies an action and shows one quiet row of chips under it (app/ui/chatsense.js, rules… | [CHAT-SENSING](CHAT-SENSING.md) |
| [chatx.js](../server/chatx.js) | Chat extras: voice notes and pasted images (stored under chat/media/), replies, forwards (to a channel, a DM or your daily notes), reactions, pins… |  |
| [checks.js](../server/checks.js) | Real build results: a small runner on the host |  |
| [claims.js](../server/claims.js) | Soft file claims: "I'm editing this" markers that people and agents respect |  |
| [cloudlink.js](../server/cloudlink.js) | A tribe that lives in the cloud with the host's PC linked to it | [CLOUD-TRIBES](CLOUD-TRIBES.md) |
| [cloudsave.js](../server/cloudsave.js) | Cloud save: a free cloud host wipes the tribe's files when it sleeps or restarts | [CLOUD](CLOUD.md) |
| [codefiles.js](../server/codefiles.js) | Code-aware Files (app/ui/codefiles.js): browse the project's pinned repo — branches, a folder tree, a file viewer, file-name search, recent changes… |  |
| [company.js](../server/company.js) | Company mode (v0.27): a project becomes a company with seats (CEO, Build, Grow, Run, …), each held by a person and/or an agent, with a charter (this… |  |
| [compute.js](../server/compute.js) | Shared compute (quiet, opt-in): people lend their computer for the tribe's heavy repo work (builds, test runs, analysis) | [SHARED-COMPUTE](SHARED-COMPUTE.md) |
| [connections.js](../server/connections.js) | Special connections: desktop apps on the host's computer that work with a project, such as ArtCraft (github.com/storytold/artcraft, an open-source… |  |
| [context.js](../server/context.js) | Living context file: TRIBE\_CONTEXT.md, a compact brief of the whole tribe that AI agents (and people) can read or paste in one go |  |
| [coord.js](../server/coord.js) | Coordination for many humans running many agents on one app (all per project): Agents panel every agent with owner, task/branch, claimed files, last… |  |
| [copies.js](../server/copies.js) | Who sent what: a short history of the changes that reached the tribe, for the "Send my changes · Get the latest" control by the tribe status… | [COPIES](COPIES.md) |
| [dashband.js](../server/dashband.js) | The dashboard's top: a preview band of the main project, and "Needs attention" under it |  |
| [demo.js](../server/demo.js) | The demo tribe (scripts/start-demo-tribe.js): one local-only call that turns folders the script already copied (templates/lantern-run… |  |
| [designfiles.js](../server/designfiles.js) | A design as real files in the project's folder | [ONLINE-MODES](ONLINE-MODES.md) |
| [designplans.js](../server/designplans.js) | Design plans: the recommended process for each design (a game, an app, a website, a screen, slides, a poster, a whiteboard, a logo), one JSON file… |  |
| [devices.js](../server/devices.js) | Device links: a private, revocable URL (/m/&lt;key&gt;/) that signs a member in on another device |  |
| [diskcap.js](../server/diskcap.js) | Caps for folders the server fills on its own: proof-of-work ZIPs, the Blender scripts, the inspiration thumbnail cache, screenshot versions, capture… | [REVIEW-2026-11-12](REVIEW-2026-11-12.md) |
| [dm.js](../server/dm.js) | Direct messages + typing indicators |  |
| [docs.js](../server/docs.js) | Shared docs: one Markdown file per page, versioned saves with conflict detection, and local-brain TL;DRs written next to each doc as… |  |
| [docsx.js](../server/docsx.js) | Notion-lite extras for Docs, kept out of docs.js: templates/\*.md "New doc from template" (seeded with five, teams add their own) [[Page title]] links… |  |
| [drift.js](../server/drift.js) | Drift radar: compares every branch in the project repo with the main line, so the tribe can see who is behind, who is ahead, and which branches… |  |
| [dropzone.js](../server/dropzone.js) | the desktop app's drops on Linux |  |
| [embeds.js](../server/embeds.js) | Link previews for chat: the host's server fetches a page's title / description / site / image so the chat can show a small card, and proxies preview… |  |
| [export.js](../server/export.js) | Folders on the host's Desktop: export a project, keep a live copy, and drop a shortcut to its app |  |
| [farm.js](../server/farm.js) | TribeCode Cloud: one always-on server that hosts everyone's tribes | [ONE-LINK-TRIBE](ONE-LINK-TRIBE.md) [CLOUD-TRIBES](CLOUD-TRIBES.md) |
| [files.js](../server/files.js) | Asset files for the viewers: 3D models (GLB/glTF) and pixel art (PNG sprite sheets, GIFs, Aseprite/TexturePacker JSON sheets) inside the project's… | [VIEWERS](VIEWERS.md) |
| [flint.js](../server/flint.js) | Flint: TribeCode's built-in helper (app/ui/flint.js) |  |
| [flintchat.js](../server/flintchat.js) | Flint in chat: anyone can write @flint in a project channel (or in a DM they are in) and Flint answers there as a chat member: his own pixel face… |  |
| [flintfacts.js](../server/flintfacts.js) | Flint's project memory: a small list of facts about the project (names, dates, decisions, words) that Flint gathers in each member's browser as… |  |
| [flintfree.js](../server/flintfree.js) | Flint's free tier: what Flint does with no AI at all, what a small free model adds, and what honestly needs a stronger AI | [FLINT-TIERS](FLINT-TIERS.md) |
| [flintkb.js](../server/flintkb.js) | Flint's local knowledge base (flint-local): "how do I…" answered from TribeCode's own docs, with no model |  |
| [flintllm.js](../server/flintllm.js) | Flint's local model on the host: a thin, loopback-only bridge to an OpenAI-compatible server running ON THIS MACHINE (Ollama, LM Studio, llama.cpp… |  |
| [flintmem.js](../server/flintmem.js) | Flint's memory, skills, project words and drafts (v0.27.1) |  |
| [flintmodel.js](../server/flintmodel.js) | Flint's local helper, tier 1: where the browser gets the small word-embedding model from |  |
| [flintrun.js](../server/flintrun.js) | Flint's run-through and proof of work | [FLINT-TIERS](FLINT-TIERS.md) [FLINT-CREATORS](FLINT-CREATORS.md) |
| [flow.js](../server/flow.js) | The one-click project flow: Create project -&gt; this computer hosts the room -&gt; invite link (+ public https when share.js can) -&gt; chat opens with a… |  |
| [folderhome.js](../server/folderhome.js) | A folder on this computer as a project's home |  |
| [ghcards.js](../server/ghcards.js) | GitHub links in chat: turns a link to a pull request, an issue or a repository into what its card shows (title, state, who, size) | [GITHUB-CARDS](GITHUB-CARDS.md) |
| [ghcollab.js](../server/ghcollab.js) | Instant GitHub collaboration: link GitHub once, and you are on the tribe's code at once | [GITHUB-CONNECT](GITHUB-CONNECT.md) [SCAN-FIXES](SCAN-FIXES.md) |
| [ghmailbox.js](../server/ghmailbox.js) | Keep the tribe going on GitHub when everyone's offline | [GITHUB-MAILBOX](GITHUB-MAILBOX.md) |
| [gifs.js](../server/gifs.js) | GIFs for the chat composer |  |
| [gists.js](../server/gists.js) | Gists: short structured updates from agents (and TribeCode itself) instead of code dumps. { kind: progress/upgrade/plan/blocker/assessment, title… |  |
| [github-auth.js](../server/github-auth.js) | Sign in to GitHub inside TribeCode, so pushes just work (no token pasting, no terminal) | [GITHUB-AND-FOLDERS](GITHUB-AND-FOLDERS.md) |
| [gitutil.js](../server/gitutil.js) | Small git/shell agents shared by the repo autopilot, change requests and the integrator |  |
| [goback.js](../server/goback.js) | Going back to a restore point: the last step, run by server/farm.js as the tribe's own user, never as the farm, because a tribe's folder can hold… | [RESTORE-POINTS](RESTORE-POINTS.md) |
| [groupstyle.js](../server/groupstyle.js) | How this group decides. ONE setting per project (with a tribe default), layered on the SAME capability table as server/perms.js | [TRIBE-TYPE-RESEARCH](TRIBE-TYPE-RESEARCH.md) |
| [guide.js](../server/guide.js) | The Guide (app/ui/guide.js): short how-to pages kept as Markdown in docs/guide/\*.md, served read-only |  |
| [homescreen.js](../server/homescreen.js) | Put it on your phone: the server side of the guided path from a project to an icon on a phone's home screen | [HOMESCREEN-PATH](HOMESCREEN-PATH.md) |
| [hub.js](../server/hub.js) | The Global Hub: what you see when no project is selected (app/ui/hub.js) |  |
| [hubinbox.js](../server/hubinbox.js) | Home's Messages: app/ui/both/hubinbox.js, which a tribe that lives in a browser runs too (app/ui/soloserver.js) |  |
| [hubtasks.js](../server/hubtasks.js) | Home's "Your tasks": app/ui/both/hubtasks.js, which a tribe that lives in a browser runs too (app/ui/soloserver.js) |  |
| [huddlesum.js](../server/huddlesum.js) | After-huddle summary. A project setting, "Post a summary after each huddle" (off by default; the tribe host or the project's lead switches it in the… |  |
| [identity.js](../server/identity.js) | Tribe ID: each person's own cryptographic ID, made on their device | [DM-WINDOW-PLAN](DM-WINDOW-PLAN.md) [TRIBE-ID-SAVED](TRIBE-ID-SAVED.md) |
| [imgcolors.js](../server/imgcolors.js) | The main colors of a picture, on the server, with no dependencies (the inspiration board, server/inspo.js). colors(buffer, k = 6) -&gt; ['#RRGGBB', …]… |  |
| [index.js](../server/index.js) | TribeCode server: zero dependencies, Node 22+ |  |
| [insights.js](../server/insights.js) | Insights feed for the Home "AI Insights" panel: GET /api/insights, POST /api/insights/explorer |  |
| [inspo.js](../server/inspo.js) | The inspiration board (v0.25): drop pictures, Pinterest boards and pins, Dribbble or Behance shots, any gallery or website, Google Fonts links or… |  |
| [integrator.js](../server/integrator.js) | Master integrator: lets one Claude Code agent (the host's, when "Integrator agent" is on) collect everyone's branches, check them, ask the humans for… |  |
| [inviteagent.js](../server/inviteagent.js) | Invite your agent: bring your own AI agent into the tribe as easily as inviting a friend |  |
| [jam.js](../server/jam.js) | Jam mode (v0.27): a game jam inside your tribe | [OPEN-JAMS](OPEN-JAMS.md) |
| [lanes.js](../server/lanes.js) | The Work board's lanes on a tribe's computer: what they hold and who may do what is app/ui/both/lanes.js, which a tribe that lives in a browser runs… |  |
| [lanfind.js](../server/lanfind.js) | Find a tribe on this Wi-Fi from a typed sign-in code | [SIGN-IN](SIGN-IN.md) |
| [launchkit.js](../server/launchkit.js) | Launch kit storage: one small record per project with the store text, the screenshot plan, the icon, the paywall design, the checklist ticks and… | [LAUNCH-KIT](LAUNCH-KIT.md) [COPIES](COPIES.md) |
| [ledger.js](../server/ledger.js) | Money (v0.27 company mode, phases 3): one plain ledger per company project |  |
| [legal.js](../server/legal.js) | Legal documents. Plain-English starting templates (templates/legal/\*.json) with fill-in fields, short "what this means" notes and generic… |  |
| [live.js](../server/live.js) | Live co-editing for Docs: one server-authoritative OT session per open doc |  |
| [living.js](../server/living.js) | The living repo: every save in a project becomes a small, readable version in that project's own history, with the person who made it as the author… | [LIVING-REPO](LIVING-REPO.md) |
| [llm.js](../server/llm.js) | The tribe's brain: one small provider layer for every AI feature on the server (Flint, Ask AI, the vision drafts and phrase chips, suggested tasks… |  |
| [look.js](../server/look.js) | Look: tribe-wide and per-project customization (Settings › Look, the project menu's Customize; app/ui/look.js) |  |
| [makes-mcp.js](../server/makes-mcp.js) | Your own creations for agents and MCP clients: the same tabs people get in the Design Studio | [TRIBE-AGENTS-SEAMLESS](TRIBE-AGENTS-SEAMLESS.md) |
| [market.js](../server/market.js) | The Marketplace (v0.27 company): one curated catalog of real things a tribe can add (templates/marketplace.json): sidebar widgets, company templates… |  |
| [mcp-flow.js](../server/mcp-flow.js) | MCP tools for the project flow (server/flow.js): agents report with gists instead of code dumps, read the living plan and their role |  |
| [mcp-people.js](../server/mcp-people.js) | MCP tools for the person view (server/people.js), kept out of mcp.js so branches merge cleanly. mcp.js hooks in with two lines: TOOLS… |  |
| [mcp-preview.js](../server/mcp-preview.js) | MCP tool for app preview (server/preview.js): agents hand humans a link to the live app ("see it here") |  |
| [mcp-secretary.js](../server/mcp-secretary.js) | MCP tools for the Secretary (server/secretary.js), kept out of mcp.js so branches merge cleanly. mcp.js hooks in with one line in TOOLS… |  |
| [mcp-workshop.js](../server/mcp-workshop.js) | Workshop tools for Claude Code agents (server/workshop.js) |  |
| [mcp.js](../server/mcp.js) | MCP endpoint (Streamable HTTP, JSON responses) so each member's Claude Code joins the tribe: claude mcp add --transport http tribecode… |  |
| [mcpbridge.js](../server/mcpbridge.js) | tribecode-mcp.js: a tiny stdio &lt;-&gt; HTTP bridge so ANY MCP app that only starts a program can join a tribe |  |
| [media.js](../server/media.js) | short-lived, signed, read-only media links (pictures, voice notes, files, screenshots, PLAN.md) |  |
| [meetings.js](../server/meetings.js) | Scheduled meetings on a tribe's computer: app/ui/both/meetings.js, which a tribe that lives in a browser runs too (app/ui/soloserver.js) |  |
| [moderation.js](../server/moderation.js) | Moderation: the minimum the app stores ask of any app where people post things, kept small and visible to the host. \* Report: anyone can report a… | [APP-STORE](APP-STORE.md) |
| [motionstudio.js](../server/motionstudio.js) | Motion Studio's files: one motion graphic per JSON file in the project, at motion/&lt;key&gt;.motion.json (projects other than the first under… | [MOTION-STUDIO](MOTION-STUDIO.md) |
| [msgsearch.js](../server/msgsearch.js) | Message search on a tribe's computer: the index and its rules are app/ui/both/msgsearch.js, which a tribe that lives in a browser runs too… |  |
| [mycopy.js](../server/mycopy.js) | A copy on your own computer, for every member | [AI-HELPERS-AND-OVERSIGHT](AI-HELPERS-AND-OVERSIGHT.md) |
| [mysettings.js](../server/mysettings.js) | Settings that belong to a person, kept on the tribe's server | [SETTINGS-AUDIT](SETTINGS-AUDIT.md) |
| [network.js](../server/network.js) | "How we're connected" and invites from the friends list | [ONLINE-MODES](ONLINE-MODES.md) |
| [notify.js](../server/notify.js) | Notification hub ("pocket agent") |  |
| [oauth.js](../server/oauth.js) | Sign in with Discord / GitHub / Google (and Apple, config-gated; see PROVIDERS.apple): for JOINING a tribe from an invite and for signing back in on… | [SIGN-IN](SIGN-IN.md) [SIGN-IN-PLAIN](SIGN-IN-PLAIN.md) |
| [office.js](../server/office.js) | The office: a calm floor where every member of the tribe and every agent has a desk, and the screen at each desk says what they are doing right now… |  |
| [onboard.js](../server/onboard.js) | p16: new-member onboarding |  |
| [openspace.js](../server/openspace.js) | Open Space (github.com/Fantomiald/open-space, MIT): a pixel-art office where several Claude Code sessions work side by side, run from the browser |  |
| [origin.js](../server/origin.js) | Where a tribe came from. A site that makes a tribe through TribeCode Cloud (POST start.tribecode.org/api/create, server/farm.js) can say what the… | [TRIBE-ORIGIN](TRIBE-ORIGIN.md) |
| [ot.js](../server/ot.js) | Operational transform for plain text, shared by the server and the browser (same file in server/ot.js and app/ui/ot.js; app/test/ot\_test.js checks… |  |
| [packs.js](../server/packs.js) | the download manager for optional packs | [STUDIO-SCOPING](STUDIO-SCOPING.md) [LINK-READER](LINK-READER.md) |
| [pendstore.js](../server/pendstore.js) | Pending one-time things that must survive a restart: email links and provider sign-up tickets (server/accounts.js), the desktop app's handoff codes… | [REVIEW-2026-11-12](REVIEW-2026-11-12.md) |
| [people.js](../server/people.js) | Person view: click anyone (a human or an agent) and see what they and their Claude are doing, in the context of the project's chat |  |
| [perms.js](../server/perms.js) | Roles & privileges: the single source of truth for who may do what |  |
| [phoneapp-templates.js](../server/phoneapp-templates.js) | Phone app starters (server/phoneapp.js) |  |
| [phoneapp.js](../server/phoneapp.js) | Phone app mode: a per-project switch for building an iPhone / Android app | [PHONE-APP-MODE](PHONE-APP-MODE.md) |
| [pins.js](../server/pins.js) | Comment pins: drop a comment on a spot of the live preview, talk it through in a thread, @mention people, resolve it | [EDITOR-PARITY](EDITOR-PARITY.md) |
| [places.js](../server/places.js) | Where everyone is: each client reports the place it is in (a doc, the website designer, a chat channel, a task, the preview, a design canvas…) as one… |  |
| [plan.js](../server/plan.js) | The calendar on a tribe's computer: app/ui/both/plan.js, which a tribe that lives in a browser runs too (app/ui/soloserver.js) |  |
| [playshelf.js](../server/playshelf.js) | Play links that stay online, and "Remix this" for anyone. shelf(): what this tribe has published, for the relay to keep, so /play/&lt;slug&gt;/ works with… | [PLAY-LINKS](PLAY-LINKS.md) |
| [premium.js](../server/premium.js) | Premium and AI credits, checked on the server | [REVIEW-2026-11-12](REVIEW-2026-11-12.md) [PREMIUM](PREMIUM.md) |
| [preview.js](../server/preview.js) | App preview: the app the tribe is building, live, inside TribeCode and in any browser tab (phones too). /preview/&lt;projectId&gt;/&lt;pt&gt;/&lt;path&gt; the… |  |
| [profiles.js](../server/profiles.js) | Profiles: how each person shows up in the tribe, Discord/Root style |  |
| [projects.js](../server/projects.js) | Project rooms: a tribe has projects, and each project is its own room with its own people, chat channel, tasks, docs, proposals, calendar, bugs… |  |
| [publish.js](../server/publish.js) | Publish (v0.27): one click turns what the preview shows into a public play link, with a safety check first. /play/&lt;slug&gt;/&lt;path&gt; the published… | [PLAY-LINKS](PLAY-LINKS.md) |
| [publishreal.js](../server/publishreal.js) | Publish for real: the play link's siblings | [PUBLISH](PUBLISH.md) |
| [pwa.js](../server/pwa.js) | The share target without a service worker | [BROWSER-APP](BROWSER-APP.md) |
| [relaylink.js](../server/relaylink.js) | The tribe's permanent link through the TribeCode relay | [ONE-LINK-TRIBE](ONE-LINK-TRIBE.md) |
| [repo.js](../server/repo.js) | Repo autopilot: live status of the project repo (--repo), an opt-in autopilot that keeps it in sync, "needs a desktop" change requests from phones… |  |
| [requests.js](../server/requests.js) | Requests: the GitHub mirror of "Ask to add", and "Ask Maya to change this" | [LIVING-REPO](LIVING-REPO.md) |
| [reviews.js](../server/reviews.js) | Review copies: a safe copy of the tribe's app at its own link, played side by side with the live one, that goes live only when every member gives it… | [REVIEW-COPIES](REVIEW-COPIES.md) |
| [rituals.js](../server/rituals.js) | Check-ins (standup, weekly review, retro): app/ui/both/rituals.js, which a tribe that lives in a browser runs too (app/ui/soloserver.js) |  |
| [rooms.js](../server/rooms.js) | HTTP for project rooms (server/projects.js) and the shared repo workspace (server/workspace.js): GET /api/projects visible projects with badge counts… | [TIDY-PROJECTS](TIDY-PROJECTS.md) |
| [sched.js](../server/sched.js) | Scheduled messages and reminders on a tribe's computer: app/ui/both/sched.js, which a tribe that lives in a browser runs too (app/ui/soloserver.js) |  |
| [scratch.js](../server/scratch.js) | Your notes on Home: quick notes and snippets that belong to no project yet (app/ui/hub.js) | [COPIES](COPIES.md) |
| [sealbox.js](../server/sealbox.js) | Secrets this server must be able to read back (a TOTP secret, the Stripe keys) are never written in the clear: AES-256-GCM with a key that lives in… |  |
| [seatpilot.js](../server/seatpilot.js) | Seat autopilot (v0.27 company mode, phase 4): each seat of a company can run on a schedule |  |
| [secretary.js](../server/secretary.js) | The Secretary: a quiet background agent on the host that reads what the tribe makes, keeps notes, and dreams up connections |  |
| [sense.js](../server/sense.js) | Project sense: what is this project, really? |  |
| [sessionfeatures.js](../server/sessionfeatures.js) | The Test/UCPS behaviours, one switch each, per tribe | [TEST-TO-REAL-APP](TEST-TO-REAL-APP.md) |
| [sessionmd.js](../server/sessionmd.js) | Session links: SESSION.md, the growing notes of every session, kept in the project's own folder (the host's folder IS the app) | [SESSION-LINKS](SESSION-LINKS.md) |
| [setup.js](../server/setup.js) | Project setup: the light, deterministic steps after the vision |  |
| [share.js](../server/share.js) | "Share beyond my Wi-Fi": give the host a public https address for the tribe |  |
| [sharedhost.js](../server/sharedhost.js) | TribeCode Cloud keeps many tribes on one machine | [CLOUD-TRIBES](CLOUD-TRIBES.md) |
| [shelf.js](../server/shelf.js) | The starter shelf (templates/shelf.json): open-source tools, libraries and Claude Code skills that fit a project's type |  |
| [shellbundle.js](../server/shellbundle.js) | The app shell in a handful of files. index.html lists about 340 scripts and 230 stylesheets | [ONE-LINK-TRIBE](ONE-LINK-TRIBE.md) |
| [ship.js](../server/ship.js) | Ship it: review what changed before it goes to GitHub, decide together, or let Turbo send it at a calm moment |  |
| [showcase.js](../server/showcase.js) | Website: every project gets its own public page, made from what the project already has | [WEBSITE-GENERATOR](WEBSITE-GENERATOR.md) |
| [signin.js](../server/signin.js) | Sign in on another device: a member moves their sign-in to a phone or a second computer with a QR code (a one-time link) or an 8-character code | [SIGN-IN](SIGN-IN.md) |
| [site.js](../server/site.js) | The TribeCode website on GitHub Pages as the friend entry point |  |
| [sitedesign.js](../server/sitedesign.js) | The website designer's server side |  |
| [siteflint.js](../server/siteflint.js) | Flint edits the project website, locally (no AI needed), and the Saved shelf of website versions |  |
| [sitegen.js](../server/sitegen.js) | Site generator: the Website builder's "Design it for me" (server/showcase.js holds the state, routes and publishing) | [WEBSITE-GENERATOR](WEBSITE-GENERATOR.md) |
| [sitelib.js](../server/sitelib.js) | Website template library: ~16 real, distinct website templates in templates/sites/&lt;id&gt;/ (link in bio, merch shop, portfolio, café, band, wedding… |  |
| [sitesuggest.js](../server/sitesuggest.js) | What a tribe said that its website could use: app/ui/both/sitesuggest.js, which a tribe that lives in a browser runs too (app/ui/soloserver.js) |  |
| [sitetemplates.js](../server/sitetemplates.js) | Site templates (v0.25): the host turns any project's website into a template, and new projects start from it in the setup guide ("Make the starter" →… |  |
| [smtp.js](../server/smtp.js) | A minimal SMTP client for TribeCode's sign-in mail | [ACCOUNTS](ACCOUNTS.md) |
| [snap.js](../server/snap.js) | Flint's camera: Agents take their own screenshots of the app they build, the live one or their own review copy, and show them in the chat, so the… | [FLINT-CAMERA](FLINT-CAMERA.md) |
| [soloimport.js](../server/soloimport.js) | Phone tribe -&gt; real host. A tribe started "on this phone" lives only in that browser (app/ui/offline.js, solo mode) | [MOBILE](MOBILE.md) |
| [store.js](../server/store.js) | File-backed storage: everything is Markdown / JSON / JSONL inside the tribe folder |  |
| [storehouse.js](../server/storehouse.js) | The storehouse on a tribe's computer: app/ui/both/storehouse.js, which a tribe that lives in a browser runs too (app/ui/soloserver.js) |  |
| [stripe.js](../server/stripe.js) | Stripe, with no SDK: form-encoded calls over https, and the webhook's signature (HMAC-SHA256 over "&lt;t&gt;.&lt;raw body&gt;", compared in constant time, 5… | [PREMIUM](PREMIUM.md) |
| [studios.js](../server/studios.js) | Studios (v0.27): free, open-source creative apps people use beside TribeCode (templates/studios.json) — ArtCraft, Blender, Krita, Pixelorama, Godot… |  |
| [suggest.js](../server/suggest.js) | The suggestion engine on a tribe's computer: the queue and what it learns is app/ui/both/suggest.js, which a tribe that lives in a browser runs too… |  |
| [sync.js](../server/sync.js) | GitHub as an optional synced copy of any home |  |
| [takeit.js](../server/takeit.js) | Take it: one button on every piece of work | [TAKE-IT](TAKE-IT.md) |
| [talent.js](../server/talent.js) | v0.27 Company mode, the work side (Agent C "talent"): find vibecoding work, hire people into a tribe, trade time, share compute |  |
| [tarlite.js](../server/tarlite.js) | A small, safe tar reader for project copies: reads what `git archive --format=tar` writes (ustar, pax headers) and returns plain files | [TRIBE-AGENTS-SEAMLESS](TRIBE-AGENTS-SEAMLESS.md) |
| [taskflow.js](../server/taskflow.js) | How work is shared on the Work board |  |
| [team.js](../server/team.js) | Team management: the Members page, leaving, handing over ownership, invite controls, the plain "What each role can do" grid and the activity log |  |
| [telegram.js](../server/telegram.js) | Flint in a Telegram group | [TELEGRAM](TELEGRAM.md) |
| [testlink.js](../server/testlink.js) | Test link and temporary mode | [TEST-LINK](TEST-LINK.md) |
| [thumb.js](../server/thumb.js) | The pinned repo's thumbnail ("Flare": the one hero area per screen may carry real imagery) |  |
| [tpldir.js](../server/tpldir.js) | Where templates/ lives (v0.27) |  |
| [trendcheck.js](../server/trendcheck.js) | Validator for templates/trending.json, shared by server/trending.js (checks downloads) and scripts/dev/trending-check.js (checks the file before the… |  |
| [trending.js](../server/trending.js) | "Trending on GitHub": the daily feed of viral, permissively licensed open source repos for building apps, games and sites (templates/trending.json… |  |
| [tribecopy.js](../server/tribecopy.js) | A copy of the tribe in one file: "Save on this computer", "Send a copy" and "Move to the cloud" |  |
| [tribefolder.js](../server/tribefolder.js) | The tribe's folder on the Desktop |  |
| [uploads.js](../server/uploads.js) | Files (the Files center, app/ui/hub.js): upload any kind of file, either to your own shelf (only you) or to the current project (everyone in it) |  |
| [versions.js](../server/versions.js) | Versions, in one place: a timeline of a project's saves and ships with who, when, the message and the files, and what you can do with each one: see… |  |
| [visuals.js](../server/visuals.js) | Visual compare: screenshots tracked over time, grouped by screen name. visuals/&lt;screen&gt;/&lt;timestamp&gt;.png the image visuals/&lt;screen&gt;/&lt;timestamp&gt;.json {… |  |
| [voice.js](../server/voice.js) | Huddle captions, meeting transcripts and meeting notes ("Notes" in the call) |  |
| [votes.js](../server/votes.js) | Team votes in chat, on a tribe's computer |  |
| [webpush.js](../server/webpush.js) | Web Push with node:crypto only: VAPID (RFC 8292) + aes128gcm payload encryption (RFC 8291 / RFC 8188). const wp = require('./webpush'); const keys =… |  |
| [weekly.js](../server/weekly.js) | p16: the weekly digest. Every Monday at 9:00 in each person's own time zone (a setting, on by default) an inbox item "Your week in &lt;tribe&gt;": per… |  |
| [whiteboard.js](../server/whiteboard.js) | Whiteboard: a persistent, shared board per project that anyone in the crew can draw on, write on and stick notes to |  |
| [widgets.js](../server/widgets.js) | Sidebar widgets: the extra rows a tribe adds under a project's core rows (Dashboard · Messages · Files · Work board · Agents Hub), and the two rows… |  |
| [workfeed.js](../server/workfeed.js) | Work feeds, Phase 2 groundwork | [WORK-BOARD-PLAN](WORK-BOARD-PLAN.md) |
| [workfetch.js](../server/workfetch.js) | The careful fetch for other tribes' gig feeds | [WORK-BOARD-PLAN](WORK-BOARD-PLAN.md) |
| [workshop.js](../server/workshop.js) | The Workshop: a tribe-wide library of things people and their agents discovered, kept apart from projects |  |
| [workspace.js](../server/workspace.js) | Shared repo workspace for project rooms: start a project from a folder (local path, browser upload, or a git URL to clone), make a folder a git repo… |  |
| [ws.js](../server/ws.js) | Minimal RFC 6455 WebSocket server (text frames, ping/pong, close) |  |

## The app people see

`app/ui/`, 373 files. Plain browser JavaScript, loaded by `index.html`. A file ending in `-core` or `core` has no screen: the browser, the server and the tests share it. The styles are in the `.css` file of the same name.

| File | What it does | Doc |
| --- | --- | --- |
| [abilities.js](../app/ui/abilities.js) | Abilities + gigs for yourself |  |
| [academy.js](../app/ui/academy.js) | the Academy view (server/academy.js) |  |
| [accounts.js](../app/ui/accounts.js) | Accounts on this device: Log in, Log out, Continue as guest, an account switcher and, for testing, mounted TEST guest accounts | [ACCOUNTS](ACCOUNTS.md) |
| [addrbook.js](../app/ui/addrbook.js) | Address book: a tribe can be reached at several addresses (the internet link, Tailscale, the same Wi-Fi, this computer), and a quick internet link… |  |
| [agent-consent.js](../app/ui/agent-consent.js) | The consent page for an AI app that signs in to this tribe (server/agentauth.js, GET /connect/authorize lands here with #rid=…): Claude on the web… |  |
| [agentprof.js](../app/ui/agentprof.js) | Agents in chat: Flint and each person's AI agents show up in chat as themselves, never as people. \* Rendering agents chatx.js calls: avatar(id)… |  |
| [agentsdash.js](../app/ui/agentsdash.js) | Agents dashboard, now Agents: the office fills the page (officefull.js lays it out, with agentsoffice.js's shared parts) |  |
| [agentshub.js](../app/ui/agentshub.js) | Solo mode: "Your agents" (#/agents-hub) |  |
| [agentsoffice.js](../app/ui/agentsoffice.js) | Agents: one view for the people and agents of a tribe | [CLAIMS](CLAIMS.md) |
| [agentview.js](../app/ui/agentview.js) | One page per agent: what it is doing, what it needs from you, what comes next, what it changed, what it did lately, a box to talk to it, and its… | [AGENTS-AREA](AGENTS-AREA.md) |
| [agentyoke.js](../app/ui/agentyoke.js) | You and your AI: a private thread between a person and their own agent, "You and Pixel" |  |
| [aibasics-core.js](../app/ui/aibasics-core.js) | "Basic features, supercharged by AI": the deterministic half | [DESIGN-SYSTEM](DESIGN-SYSTEM.md) |
| [aibasics.js](../app/ui/aibasics.js) | "Basic features, supercharged by AI" | [DESIGN-SYSTEM](DESIGN-SYSTEM.md) |
| [aiboost.js](../app/ui/aiboost.js) | One way to say "this needs an AI" | [DESIGN-SYSTEM](DESIGN-SYSTEM.md) |
| [aibridge-core.js](../app/ui/aibridge-core.js) | The AI bridge's logic, no DOM, no dependencies: it runs in the browser (window.TribeBridgeCore) and in Node (app/test/aibridge\_core\_test.js) |  |
| [aibridge.js](../app/ui/aibridge.js) | The free AI bridge: help from ChatGPT, Gemini, Claude, Copilot or Le Chat on their free plans, with no subscription and no key |  |
| [aican.js](../app/ui/aican.js) | "What your AI can do here": one sheet that says, in plain words, what a linked AI can do in this tribe and whether it is listening | [AI-CAN](AI-CAN.md) |
| [aichanges.js](../app/ui/aichanges.js) | Changes: what every agent changed, and what is waiting | [AI-HELPERS-AND-OVERSIGHT](AI-HELPERS-AND-OVERSIGHT.md) [AGENTS-AREA](AGENTS-AREA.md) |
| [aiconsent.js](../app/ui/aiconsent.js) | Ask once before data first goes to a cloud AI | [APP-STORE](APP-STORE.md) |
| [aiguide-core.js](../app/ui/aiguide-core.js) | What an AI needs to design well here | [README](ai/README.md) |
| [aiguides-data.js](../app/ui/aiguides-data.js) | Generated by scripts/dev/ai-guides.js from docs/ai/\*.md |  |
| [aisetup.js](../app/ui/aisetup.js) | Your AI's profile: one small block for how an agent shows up in chat, the same everywhere |  |
| [app.js](../app/ui/app.js) | App shell: theme, profile, Home checklist, drop zone, and hooks used by onboarding/tour/updater |  |
| [appcreator-core.js](../app/ui/appcreator-core.js) | App Creator engine: the app document, its components, themes, edits and exports | [APP-CREATOR](APP-CREATOR.md) |
| [appcreator-data.js](../app/ui/appcreator-data.js) | App Creator content: the stroke icons an app can use, the twelve full-app templates and the kits (screens you stack onto any app: settings… | [APP-CREATOR](APP-CREATOR.md) |
| [appcreator-more.js](../app/ui/appcreator-more.js) | App Creator: forty more full-app templates and more kits, written in a short form so each app reads like a storyboard | [APP-CREATOR](APP-CREATOR.md) |
| [appcreator-parts.js](../app/ui/appcreator-parts.js) | App Creator: more parts and more ready-made screens | [APP-CREATOR](APP-CREATOR.md) |
| [appcreator-plus.js](../app/ui/appcreator-plus.js) | App Creator, the deeper tools | [APP-CREATOR](APP-CREATOR.md) |
| [appcreator.js](../app/ui/appcreator.js) | App Creator: design a phone app screen by screen, click anything to edit it, link taps between screens and play it as a prototype, change the whole… | [APP-CREATOR](APP-CREATOR.md) |
| [appfeatures.js](../app/ui/appfeatures.js) | App features Flint adds with no AI: small, working behaviours for phone apps, written from scratch for TribeCode | [FLINT-APP-KNOWLEDGE](FLINT-APP-KNOWLEDGE.md) [APP-BUILDING](APP-BUILDING.md) |
| [askagent.js](../app/ui/askagent.js) | Ask an agent: friends without an AI of their own can still build |  |
| [assetlib-data.js](../app/ui/assetlib-data.js) | The design library's own content: named colour palettes and short UI sounds, both made for TribeCode (CC0: use them anywhere, no credit needed), plus… |  |
| [assetlib.js](../app/ui/assetlib.js) | The design library: ONE place to find colours, fonts, icons, pictures, sounds, motion feels, moving backgrounds, App Creator parts and screens, and… |  |
| [assets.js](../app/ui/assets.js) | The asset library (v0.25): find open sounds, 3D models, rigged/animated models, textures, pixel sprites, icons, fonts and motion, hear or see them… |  |
| [assist.js](../app/ui/assist.js) | Assist (server/assist.js): write the vision with help, and suggested tasks wherever "New task" opens |  |
| [auth2.js](../app/ui/auth2.js) | the sign-in steps that come after a provider or an email link, the desktop app's own provider sign-in, and Settings › Account › Sign-in methods (plus… | [SIGNUP-FLOWS](SIGNUP-FLOWS.md) [ACCOUNTS](ACCOUNTS.md) |
| [auth3.js](../app/ui/auth3.js) | the second step of a sign-in, passkeys, and their settings. \* challenge(d, base) a sign-in answered { need: 'two-step', ticket }: a trusted device… | [ACCOUNTS](ACCOUNTS.md) [SIGNUP-FLOWS](SIGNUP-FLOWS.md) |
| [awaywork.js](../app/ui/awaywork.js) | Tasks and pages while the tribe's computer is off | [COPIES](COPIES.md) |
| [betakit.js](../app/ui/betakit.js) | Beta kit: what a small first beta needs to run safely and learn | [BETA-KIT](BETA-KIT.md) |
| [billing.js](../app/ui/billing.js) | billing in Settings. \* Settings › Plan & AI › Billing and receipts: whose plan this is (yours or the tribe's), Manage billing (Stripe's customer… | [PREMIUM](PREMIUM.md) |
| [board.js](../app/ui/board.js) | Approval board: proposals + votes, VISION.md, milestones (release = git tag on the host) |  |
| [brainpick.js](../app/ui/brainpick.js) | Flint's brain: pick what Flint thinks with |  |
| [brainworker.js](../app/ui/brainworker.js) | Flint's built-in model (WebLLM) runs here, in a dedicated module worker, not in the page |  |
| [brandkit.js](../app/ui/brandkit.js) | The brand kit: one small record per project, shared by the website designer (Style › Brand kit, app/ui/sitestudio.js) and the Design canvas (the… |  |
| [browser.js](../app/ui/browser.js) | TribeCode's own small browser: a marketplace item's source or docs, a GitHub page, a published preview or a help link, without leaving the app |  |
| [browserfolder.js](../app/ui/browserfolder.js) | A folder you pick or create, from a web page |  |
| [bugs.js](../app/ui/bugs.js) | Bug board: one-key capture (Ctrl+Shift+B) with repro steps and screenshots, automatic crash reports, triage columns (New / Confirmed / In progress /… |  |
| [call.js](../app/ui/call.js) | The call stage (#/call): everyone's camera or face in a grid (or speaker view), screens big, and the things a call needs around it: reactions, raise… |  |
| [captions.js](../app/ui/captions.js) | Call Notes (live captions + the meeting transcript) |  |
| [capture.js](../app/ui/capture.js) | "Capture to notes": while on, your own speech (in a huddle or not) becomes timestamped lines in your daily notes doc "Notes · &lt;Name&gt; · &lt;YYYY-MM-DD&gt;" |  |
| [captures.js](../app/ui/captures.js) | Files › Captures. Paste a link or record a voice note; get tidy notes back | [LINK-READER](LINK-READER.md) |
| [catalog.js](../app/ui/catalog.js) | The chat's living catalog (server/catalog.js, Campton 2026-12-06): every picture and link shared in this chat, newest first, with what Flint knows… |  |
| [chan2.js](../app/ui/chan2.js) | p16-chan: channel sections and announcements, "Seen by", the tribe's own emoji, status (active / away / do not disturb with a timer, a custom status… |  |
| [changes.js](../app/ui/changes.js) | How changes work here, in every creator tool |  |
| [channels.js](../app/ui/channels.js) | Chat channels: the project's channels (#general + created ones), the New channel dialog, a channel's menu (edit name / emoji / topic, background… |  |
| [chatkeep.js](../app/ui/chatkeep.js) | The chat is there the moment TribeCode opens, and loses nothing on the way. load(ch, limit) the messages of a chat, as the tribe has them | [COPIES](COPIES.md) |
| [chatrich.js](../app/ui/chatrich.js) | Rich chat messages: pictures in a small grid with a viewer, link previews, click-to-load YouTube / Vimeo, pictures and GIFs linked by URL, the GIF… |  |
| [chatsense-core.js](../app/ui/chatsense-core.js) | Chat sensing, the pure part | [CHAT-SENSING](CHAT-SENSING.md) |
| [chatsense.js](../app/ui/chatsense.js) | Chat sensing: when a new chat message implies an action, one quiet row of chips shows under it for readers who can act ("Report a bug", "Make a… | [CHAT-SENSING](CHAT-SENSING.md) |
| [chatx.js](../app/ui/chatx.js) | Chat messages, richer: one renderer for #general and DMs with replies, forwards, reactions, pins, edited/deleted states, voice notes (hold the… |  |
| [checkedcode.js](../app/ui/checkedcode.js) | Code from the internet, checked before it runs |  |
| [claude-consent.js](../app/ui/claude-consent.js) | claude-consent.html moved to agent-consent.html: carry the request id (#rid=…) across |  |
| [cloudhome.js](../app/ui/cloudhome.js) | Free cloud, the one way. Every place that offers "Free cloud" shows these same fields and calls connect(): setuplocal.js (Where should it live?)… | [CLOUD](CLOUD.md) [CLOUD-FRONT-DOOR](CLOUD-FRONT-DOOR.md) |
| [codeedit-core.js](../app/ui/codeedit-core.js) | The code editor's keys, the pure part | [EDITOR-UPGRADE](EDITOR-UPGRADE.md) |
| [codefiles.js](../app/ui/codefiles.js) | Code-aware Files: when the project is code (a pinned repo, or project sense says game / app / site / tool / bot / api / 3d), the project's Files view… |  |
| [coedit.js](../app/ui/coedit.js) | Live co-editing for Docs: OT client session per open doc, remote carets drawn over the textarea, and the "Editing now" roster |  |
| [company.js](../app/ui/company.js) | Company mode (v0.27), client side |  |
| [companyboard.js](../app/ui/companyboard.js) | The slim board: the top of the Company page is one row per person and AI helper in the project: face, name, their roles, what they're on right now… | [TRIBE-AGENTS-SEAMLESS](TRIBE-AGENTS-SEAMLESS.md) |
| [companylinks.js](../app/ui/companylinks.js) | Company links (v0.27): connects the Company view (company.js) to the parts built beside it, through the mount points and events company.js exposes… |  |
| [companysetup.js](../app/ui/companysetup.js) | Company setup by questions |  |
| [connectai.js](../app/ui/connectai.js) | Connect your AI: the shared pieces for bringing any coding agent into the tribe |  |
| [coord.js](../app/ui/coord.js) | Coordinate (Agents Hub: the Agents dashboard (agentsdash.js), Ownership map, Conflict radar, Hand-offs, Reviews, Daily plan) plus the agents list in… |  |
| [copies.js](../app/ui/copies.js) | Every friend keeps a copy | [COPIES](COPIES.md) |
| [cowork.js](../app/ui/cowork.js) | Working together inside the creator tools: see where the others are in the website designer, App Creator and Motion Studio |  |
| [creatorshell.js](../app/ui/creatorshell.js) | The creators' shared shell: the same Back button, the same place for Undo and Redo, and one Flint column in every full-screen creating tool (the… |  |
| [creatorwin.js](../app/ui/creatorwin.js) | The window stays a window (v0.44): in the desktop app a full-screen creator (App Creator, the website designer, Motion Studio, the Launch kit, the… |  |
| [cropper.js](../app/ui/cropper.js) | Picture cropper (Discord-style): pick an image, drag to frame it, zoom with the slider / wheel / pinch, see it as the round rail bubble and the… |  |
| [cursors.js](../app/ui/cursors.js) | Live cursors: see where your friends are pointing, like in Figma |  |
| [dashband.js](../app/ui/dashband.js) | The dashboard's top: a large preview band of the main project, then "Needs attention" |  |
| [dashboard.js](../app/ui/dashboard.js) | p15: your dashboard (the personal Home, #/hub), one calm page in order of what needs you: · "Right now" (the one hero): the 1-3 things that need you… |  |
| [dashfresh.js](../app/ui/dashfresh.js) | A tribe's dashboard, freshened | [HOME-AND-FLINT-PANE](HOME-AND-FLINT-PANE.md) |
| [dashstill.js](../app/ui/dashstill.js) | The dashboard stands still. projects.js writes a project's page as one text and other files fill places in it (the preview, Needs attention, Sharing… |  |
| [deck.js](../app/ui/deck.js) | Slides: a light deck maker inside Files | [CRAFTS](CRAFTS.md) |
| [demointro.js](../app/ui/demointro.js) | The intro before "See how TribeCode works": a few full-screen slides that say what the tour shows, how to drive it and that it's all pretend, before… |  |
| [demowatch.js](../app/ui/demowatch.js) | "See how TribeCode works": a hands-off, ~2-minute tour that starts from a BLANK SLATE |  |
| [designflow-data.js](../app/ui/designflow-data.js) | The Design flow's content: what you can make, the templates for each kind, and a recommended process (the plan) for each |  |
| [designflow.js](../app/ui/designflow.js) | The Design flow: clicking Design (Home › Design, or Design in a project) opens a creation flow instead of an empty canvas list |  |
| [deskpet.js](../app/ui/deskpet.js) | Desk pet: a small standalone agent chat | [DESK-PET-PLAN](DESK-PET-PLAN.md) [DESIGN-PHILOSOPHY](DESIGN-PHILOSOPHY.md) |
| [deskpetlink.js](../app/ui/deskpetlink.js) | Reach the desk pet from the app: a Ctrl K entry, "Open my desk pet", and "Take it to the desktop" on your agent's sheet in a session, which fills the… | [DESK-PET-PLAN](DESK-PET-PLAN.md) |
| [devicelocal.js](../app/ui/devicelocal.js) | A project that lives only on this device, first-class. offline.js keeps the on-device tribe (solo mode); this file answers the parts of the API it… |  |
| [devlink.js](../app/ui/devlink.js) | Sign in on another device | [SIGN-IN](SIGN-IN.md) |
| [devslate.js](../app/ui/devslate.js) | Clean-slate dev profile. Loaded before store.js | [DEV-TOOLS](DEV-TOOLS.md) |
| [digest.js](../app/ui/digest.js) | p15: the digest: what needs you, ranked, from data the app already has |  |
| [director.js](../app/ui/director.js) | The demo tour: a scripted, about three-minute walk through the showcase tribe that drives the real app |  |
| [dm.js](../app/ui/dm.js) | Direct messages and typing indicators in the room panel |  |
| [doclayout.js](../app/ui/doclayout.js) | The shared document editor |  |
| [docs.js](../app/ui/docs.js) | Docs: shared Markdown pages with a Notion-style slash menu, live co-editing (coedit.js), autosave, preview, file import, and local-brain TL;DRs |  |
| [docsx.js](../app/ui/docsx.js) | Notion-lite extras for Docs (server: server/docsx.js). docs.js calls these hooks: renderList(el, list, ctx) pinned docs on top, then a nested tree… |  |
| [doctpl-data.js](../app/ui/doctpl-data.js) | The company-running template library, shared data for app/ui/doctpl.js and tests |  |
| [doctpl.js](../app/ui/doctpl.js) | Company-running templates: standups, reviews, OKRs, briefs, launch and website plans, hiring, onboarding, investor updates, retros and postmortems… |  |
| [dropzone.js](../app/ui/dropzone.js) | one drop system for the whole app |  |
| [e2ee.js](../app/ui/e2ee.js) | Private messages: end-to-end encryption for DMs between two people |  |
| [emojipick.js](../app/ui/emojipick.js) | The emoji picker: one picker for reactions ("More reactions" on a message) and the composer's emoji button |  |
| [exporter.js](../app/ui/exporter.js) | Export docs, sheets and slides (v0.20), zero dependencies: real Word (.docx), Excel (.xlsx) and PowerPoint (.pptx) files built in the browser (a… | [EXPORT](EXPORT.md) |
| [feedback.js](../app/ui/feedback.js) | Feedback and reviews: a small card to rate TribeCode and say how it went | [REVIEWS](REVIEWS.md) |
| [filegrid.js](../app/ui/filegrid.js) | Files as a grid: when no doc is open, the Notes tab shows every file like a drive: a row of folders, then cards with a file-type icon, the name, and… |  |
| [filesbrain.js](../app/ui/filesbrain.js) | p13 Files · What we know: the project's living brain, as the top of Files (server/brainhub.js) |  |
| [filesview.js](../app/ui/filesview.js) | Files: one component for every Files dashboard, Home's (your files everywhere) and a project's |  |
| [firstlook.js](../app/ui/firstlook.js) | First preview: the sentence someone types when they start a project becomes a working first version they can look at straight away, with no AI.… |  |
| [firstmake.js](../app/ui/firstmake.js) | First version from the sentence |  |
| [firstrun.js](../app/ui/firstrun.js) | Focused first run (v0.28, from the breakout research: time to the "aha" moment) |  |
| [fleet.js](../app/ui/fleet.js) | The Agent fleet: one calm page that says what your agents are doing and what to do next |  |
| [flint.js](../app/ui/flint.js) | Flint: TribeCode's built-in helper (the thing you strike to start a campfire: it lives in the room and gets things going) |  |
| [flintcmds.js](../app/ui/flintcmds.js) | Flint's everyday commands that need no AI: timers, motion, notifications, presence, chat pins and reactions, task reopen / unassign / priority, a… |  |
| [flintconv.js](../app/ui/flintconv.js) | Flint's conversation memory, tier 0: what was just said and done stays in mind for the session, so a follow-up can lean on it: "tell sam too", "and… |  |
| [flintcreate.js](../app/ui/flintcreate.js) | Flint in the creators: one Flint for the website designer and App Creator, at three levels, plus the hand-off to a stronger AI | [CLAUDE-HOOKS](CLAUDE-HOOKS.md) [FLINT-CREATORS](FLINT-CREATORS.md) |
| [flintdash.js](../app/ui/flintdash.js) | Flint's card on the project dashboard: "Do this next" (one to three concrete things, each one click from done) and "Living updates" (what is… |  |
| [flintdevice.js](../app/ui/flintdevice.js) | "Running on your device": the panel on Flint's page that shows local AI plainly |  |
| [flintembed.js](../app/ui/flintembed.js) | Flint's local helper, tier 1: static word-embedding inference in plain JS | [FLINT-RESEARCH](FLINT-RESEARCH.md) |
| [flintfacts.js](../app/ui/flintfacts.js) | Flint's project memory: a small list of facts about this project that Flint picks up on this device as people work, and uses in his answers, plans… |  |
| [flintfly.js](../app/ui/flintfly.js) | Flint at work (v0.27.2): when Flint changes something, a small flame with a short label ("Opening", "Writing…", "Moving", "Editing", "Done ✓") glides… |  |
| [flintgreet.js](../app/ui/flintgreet.js) | Flint says hello: a short, local greeting instead of an empty Flint panel, and once a day a small bubble near Flint's Ask box when TribeCode opens |  |
| [flintgrow.js](../app/ui/flintgrow.js) | Flint grows your idea: he knows where the learning lives in TribeCode and points you at the right one for what you're growing: a company, an app or… |  |
| [flintguide.js](../app/ui/flintguide.js) | Flint, the guide: the mascot (assets/flint.svg, the logo's flame with blinking pixel eyes) flies across the screen to whatever he's showing you… |  |
| [flintlang.js](../app/ui/flintlang.js) | Flint in the person's language |  |
| [flintlessons.js](../app/ui/flintlessons.js) | Flint's lessons: a short built-in lesson for every feature, with "Show me" that opens the real place and rings the real control |  |
| [flintllm.js](../app/ui/flintllm.js) | Flint's local model, tier 2: one small interface over a language model that runs on hardware you control, opt-in |  |
| [flintlocal.js](../app/ui/flintlocal.js) | Flint's local hands (flint-local): runs what app/ui/flintnlu.js understood, with no model at all. flint.js calls handle(text, H) first; H = { say… |  |
| [flintmax.js](../app/ui/flintmax.js) | Flint, maxed out with no AI: the design intelligence, copy helpers and editor moves that run on rules, small tables and a little math, offline and… | [FLINT-RESEARCH](FLINT-RESEARCH.md) |
| [flintmeaning.js](../app/ui/flintmeaning.js) | Flint's meaning layer. One place that answers "what did they mean?" for commands and for search, at whatever level this device has: built-in a word… |  |
| [flintmem.js](../app/ui/flintmem.js) | Flint, grown up (v0.27.1) |  |
| [flintmodel.js](../app/ui/flintmodel.js) | Flint's local helper, tier 1: a small word-embedding model the person opts into downloading | [FLINT-RESEARCH](FLINT-RESEARCH.md) |
| [flintnlu.js](../app/ui/flintnlu.js) | Flint's local brain (flint-local): understands what people ask with no language model at all |  |
| [flintpage.js](../app/ui/flintpage.js) | Flint's page: who Flint is, "Flint's levels" (no AI, local helper, local model, your AI, credits) with the active one marked, and "What I can do… |  |
| [flintpane.js](../app/ui/flintpane.js) | Flint's pane: with the tribe look on, the whole right panel is Flint | [HOME-AND-FLINT-PANE](HOME-AND-FLINT-PANE.md) |
| [flintplan.js](../app/ui/flintplan.js) | Flint's planner, tier 0: a goal becomes a short, visible plan of his ordinary commands |  |
| [flintrun.js](../app/ui/flintrun.js) | Watch Flint build: a scripted run-through where Flint drives the real app with only his normal commands, as if a person were making an app, a website… |  |
| [flintsem.js](../app/ui/flintsem.js) | Flint's matching by meaning, shared by search, duplicate-task detection, related docs, comment groups and the short summary |  |
| [flintsetup.js](../app/ui/flintsetup.js) | "Give Flint a local brain (recommended)": the one setup step for Flint's on-device intelligence |  |
| [flinttour.js](../app/ui/flinttour.js) | Flint's tour (v0.28.1): the one guided look around, for someone who just opened TribeCode |  |
| [float.js](../app/ui/float.js) | Floating quick looks, shared by every feature: TribeFloat.peek.register(kind, async (id, el) =&gt; card) hover (desktop) / long-press (touch) cards on… | [DESIGN-SYSTEM](DESIGN-SYSTEM.md) |
| [flow.js](../app/ui/flow.js) | The one-click project flow, client side (server/flow.js): create(name) Create project -&gt; room, invite link, repo, GitHub; opens the project's chat… |  |
| [focus.js](../app/ui/focus.js) | Your focus: the top of the right panel is where you act |  |
| [folderread.js](../app/ui/folderread.js) | Flint reads a dropped folder (or a pile of files) in the browser, before anything is uploaded, with no AI |  |
| [folders.js](../app/ui/folders.js) | A project's app on the Home Screen, a shortcut on the host's Desktop, and the project as a Desktop folder |  |
| [fontlib.js](../app/ui/fontlib.js) | TribeCode font library: one list of open-licence font pairs for the site editor, App Creator, the Launch kit and the design library |  |
| [framerun.js](../app/ui/framerun.js) | Runs a page's inline scripts inside a sandboxed preview frame when the app runs under a CSP without 'unsafe-inline' (the desktop app… |  |
| [friendinvite.js](../app/ui/friendinvite.js) | Invite from your friends list | [ONLINE-MODES](ONLINE-MODES.md) |
| [ghconnect.js](../app/ui/ghconnect.js) | Connect GitHub: the one flow | [GITHUB-CONNECT](GITHUB-CONNECT.md) [LIVING-REPO](LIVING-REPO.md) |
| [ghmailbox.js](../app/ui/ghmailbox.js) | Keep the tribe going on GitHub when everyone's offline | [GITHUB-MAILBOX](GITHUB-MAILBOX.md) |
| [ghmailcore.js](../app/ui/ghmailcore.js) | The GitHub mailbox core: shared by the tribe's computer (server/ghmailbox.js) and a friend's device (app/ui/ghmailbox.js) | [GITHUB-MAILBOX](GITHUB-MAILBOX.md) |
| [ghnudge.js](../app/ui/ghnudge.js) | One reminder to link GitHub | [GITHUB-CONNECT](GITHUB-CONNECT.md) [SCAN-FIXES](SCAN-FIXES.md) |
| [ghphone.js](../app/ui/ghphone.js) | GitHub from a phone, no server | [MOBILE-COMPLETE](MOBILE-COMPLETE.md) [AUTH-PLAN](archive/AUTH-PLAN.md) |
| [ghwords.js](../app/ui/ghwords.js) | GitHub in plain words: TribeCode says "saved version" and "Send my changes"; github.com says "commit" and "push" | [GITHUB-PLAIN-WORDS](GITHUB-PLAIN-WORDS.md) |
| [gists.js](../app/ui/gists.js) | Gists, client side: compact cards for the short structured updates agents post (server/gists.js) |  |
| [github.js](../app/ui/github.js) | Sign in to GitHub inside TribeCode (server/github-auth.js) | [GITHUB-CONNECT](GITHUB-CONNECT.md) |
| [groupstyle.js](../app/ui/groupstyle.js) | How this group decides. One sheet, reachable from Company, People and Settings: what kind of group it is, the style (one lead, a council, open, our… |  |
| [guide.js](../app/ui/guide.js) | The Guide (#/guide, #/guide/&lt;slug&gt;): how to TribeCode in a handful of short pages, tucked away | [HELP-NEXT](HELP-NEXT.md) |
| [handout.js](../app/ui/handout.js) | Hand out work: several jobs to several agents at once | [AGENTS-AREA](AGENTS-AREA.md) |
| [healthpill.js](../app/ui/healthpill.js) | The health pill: quiet when all is well, there when it matters |  |
| [help.js](../app/ui/help.js) | Help: a filled "?" at the far right of the title bar |  |
| [helpersetup.js](../app/ui/helpersetup.js) | Set up your agents (v0.22): the right panel's first card, until it's done |  |
| [homegit.js](../app/ui/homegit.js) | Connect GitHub, on Home › Code |  |
| [homehub.js](../app/ui/homehub.js) | Home's Messages and previews | [HOME-AND-FLINT-PANE](HOME-AND-FLINT-PANE.md) |
| [homeplus.js](../app/ui/homeplus.js) | Home, wave 2: two sections on your personal Home (hub.js gives them slots) | [HOME-AND-FLINT-PANE](HOME-AND-FLINT-PANE.md) |
| [homescreen-core.js](../app/ui/homescreen-core.js) | Put it on your phone: the shared core | [HOMESCREEN-PATH](HOMESCREEN-PATH.md) |
| [homescreen.js](../app/ui/homescreen.js) | Put it on your phone: one guided path from any project (an App Creator app, a code app, a game, a website) to an icon on a phone's home screen | [HOMESCREEN-PATH](HOMESCREEN-PATH.md) |
| [hostpill.js](../app/ui/hostpill.js) | Hosting status, top left of the title bar (replaces the old "Hi, you're hosting" banner) |  |
| [hub.js](../app/ui/hub.js) | Home (#/hub): your command center, shown with no tribe/project selected and on every launch |  |
| [huddle.js](../app/ui/huddle.js) | Calls ("huddles"): peer-to-peer WebRTC for small groups, signaled over the tribe WebSocket, using the "perfect negotiation" pattern so anyone can add… |  |
| [i18n-more.js](../app/ui/i18n-more.js) | More translations, kept apart from the big table in i18n.js so other work can keep adding rows at the end of that table without conflicts | [I18N-GLOSSARY](I18N-GLOSSARY.md) |
| [i18n.js](../app/ui/i18n.js) | App languages (v0.26): the same eight as the website (site/i18n.js): English, Español, Português, Français, Deutsch, 日本語, 简体中文, 한국어 |  |
| [icons.js](../app/ui/icons.js) | One shared set of minimalist stroke icons | [DESIGN-SYSTEM](DESIGN-SYSTEM.md) |
| [inapp.js](../app/ui/inapp.js) | In-app browser escape (join.html, go.html) |  |
| [inspo.js](../app/ui/inspo.js) | The inspiration board (v0.25), on the dashboard: drop pictures, paste a Pinterest board or pin, a Dribbble shot, any gallery or site, a Google Fonts… |  |
| [inspoboard.js](../app/ui/inspoboard.js) | Your inspiration board: a Pinterest-like board of genuine, openly licensed pictures and sounds, per person (and per project), that Flint reads to… |  |
| [inviteagent.js](../app/ui/inviteagent.js) | Invite your agent: the one way a person's own AI agent joins (server/inviteagent.js) |  |
| [inviteone.js](../app/ui/inviteone.js) | The one invite sheet. Every way to invite opens it: Home's "Invite a friend", the sidebar rows, People, a project's menu, the create-a-tribe flow… |  |
| [jam.js](../app/ui/jam.js) | Jam mode (v0.27): a game jam inside the tribe (server/jam.js) | [OPEN-JAMS](OPEN-JAMS.md) |
| [keyboard.js](../app/ui/keyboard.js) | Phones: the message bar rides up with the on-screen keyboard, the way the best chat apps do it. iPhone Safari doesn't shrink the page when the… |  |
| [lanes-core.js](../app/ui/lanes-core.js) | The Work board, the pure part |  |
| [lanes.js](../app/ui/lanes.js) | The Work board: the Work board workspace sorts everything a tribe keeps track of | [BOARD-RESEARCH](BOARD-RESEARCH.md) [WORK-BOARD-PLAN](WORK-BOARD-PLAN.md) |
| [launchkit-core.js](../app/ui/launchkit-core.js) | Launch kit, the part with no drawing: store sizes, the style catalogues (screenshot styles, icon styles, caption starters, paywall layouts), store… | [LAUNCH-KIT](LAUNCH-KIT.md) |
| [launchkit-draw.js](../app/ui/launchkit-draw.js) | Launch kit drawing: every picture the kit makes is drawn here on a canvas, at full size for the stores and small for the style thumbnails, so a… | [LAUNCH-KIT](LAUNCH-KIT.md) |
| [launchkit.js](../app/ui/launchkit.js) | Launch kit: everything to put an app in the App Store and Google Play, built in and free | [LAUNCH-KIT](LAUNCH-KIT.md) |
| [ledger.js](../app/ui/ledger.js) | Money (v0.27 company mode): the company's books, plain |  |
| [legal.js](../app/ui/legal.js) | Legal documents (server/legal.js) |  |
| [lessons.js](../app/ui/lessons.js) | Lessons: short tracks a person DOES in the real tool |  |
| [linkhero.js](../app/ui/linkhero.js) | The invite link, front and center |  |
| [livingrepo.js](../app/ui/livingrepo.js) | The project's living repo: where it lives and its code repository are one thing |  |
| [localdoc.js](../app/ui/localdoc.js) | Local document smarts: small, dependency-free features that read any text with no model at all, in the browser and on the server | [DESIGN-SYSTEM](DESIGN-SYSTEM.md) |
| [localfiles.js](../app/ui/localfiles.js) | Files kept on this device: every create and open tool in Files works with no tribe |  |
| [logo.js](../app/ui/logo.js) | The logo's flicker (assets/icon-animated.svg, scripts/icon.js): a few pixels of the flame move, nothing else |  |
| [look.js](../app/ui/look.js) | Look: customize the tribe, a project and your own view (Settings › Look, the project menu's Customize, Ctrl K) |  |
| [makelink.js](../app/ui/makelink.js) | "Make this" links from tribecode.org's gallery |  |
| [market-art.js](../app/ui/market-art.js) | Marketplace pictures: every item that has no screenshot of its own gets a small drawn picture of what it really is, built from the item's own data… |  |
| [market.js](../app/ui/market.js) | The Marketplace: real, checked things a tribe can add — Claude Code skills, MCP servers, open-source libraries / tools / studios, starters, sidebar… |  |
| [mcpdir.js](../app/ui/mcpdir.js) | TribeCode MCP (#/mcp): a calm directory of the tools that can use this project through TribeCode's MCP server, like Notion's "Notion MCP" page |  |
| [md.js](../app/ui/md.js) | Small, safe Markdown renderer (escapes all HTML first) |  |
| [media.js](../app/ui/media.js) | signed, short-lived media links (server/media.js) |  |
| [meetings.js](../app/ui/meetings.js) | p14: scheduled meetings. One sheet ("Schedule a meeting") opened from the calendar, the composer "+", the call button in a channel or DM header… |  |
| [members.js](../app/ui/members.js) | Members: the tribe's people in one place, for its leads (the owner and admins) |  |
| [mentions.js](../app/ui/mentions.js) | @ in the chat box (v0.20): a small picker for people, agents and @ai |  |
| [merge.js](../app/ui/merge.js) | Two people changed the same thing: what both started from, what each of them made of it, and the two put together | [COPIES](COPIES.md) |
| [mobile2.js](../app/ui/mobile2.js) | The real app on phones (&lt; 820px), ported from the demo's phone layout (app/ui/demo.html): - Discord-mobile panel: swipe from the left (or tap the… |  |
| [moderation.js](../app/ui/moderation.js) | Safety (docs/APP-STORE.md, App Store 1.2 + 5.1.1(v), Google Play UGC + account deletion): report, block, and delete your account, kept calm and out… | [APP-STORE](APP-STORE.md) |
| [modes.js](../app/ui/modes.js) | Experience modes (v0.20): Beginner, Intermediate or Advanced decides how much of TribeCode a person sees |  |
| [motion.js](../app/ui/motion.js) | TribeMotion: one place for view changes. swap(fn) runs fn inside a View Transition (a short cross-fade defined in motion.css) when the browser… |  |
| [motionkit.js](../app/ui/motionkit.js) | ! TribeCode Motion Kit: the engine behind Motion Studio |  |
| [motionsocial.js](../app/ui/motionsocial.js) | ! TribeCode Motion Kit, social posts and share clips |  |
| [motionstudio.js](../app/ui/motionstudio.js) | Motion Studio: make motion graphics in the app | [MOTION-STUDIO](MOTION-STUDIO.md) |
| [moveover.js](../app/ui/moveover.js) | What you made alone comes along when your tribe moves | [WHERE-IS-MY-STUFF](WHERE-IS-MY-STUFF.md) |
| [msgsearch.js](../app/ui/msgsearch.js) | Message search. Ctrl K shows a Messages group with the top hits as you type; "See all results" opens the search view (full screen on phones) with… |  |
| [msgwin.js](../app/ui/msgwin.js) | The Messages window: friends, direct messages, calls and your agent in one window | [DM-WINDOW-PLAN](DM-WINDOW-PLAN.md) [DESIGN-PHILOSOPHY](DESIGN-PHILOSOPHY.md) |
| [mycopy.js](../app/ui/mycopy.js) | A copy on your own computer, and your own line on GitHub | [AI-HELPERS-AND-OVERSIGHT](AI-HELPERS-AND-OVERSIGHT.md) |
| [mystuff.js](../app/ui/mystuff.js) | "Where is my stuff?": one sheet that lists every copy of your work, where it is, when it was last saved and the one button for it; Download as a zip… | [WHERE-IS-MY-STUFF](WHERE-IS-MY-STUFF.md) |
| [netmap.js](../app/ui/netmap.js) | Your network: one picture of how everyone is connected | [ONLINE-MODES](ONLINE-MODES.md) |
| [newcomer.js](../app/ui/newcomer.js) | Newcomer start. Two rules for someone who has nothing yet. blank() The first project a TribeCode server makes on its own (the desktop app's or a… |  |
| [nextopts.js](../app/ui/nextopts.js) | Next options: one calm way to say "this part needs a computer or a host" and hand over the next best steps, in order, so a phone never shows a dead… | [MOBILE-COMPLETE](MOBILE-COMPLETE.md) |
| [nextstep.js](../app/ui/nextstep.js) | What should I do next?: one engine that looks at the real state of the current project and answers with ONE best next step and why, two alternatives… | [HELP-NEXT](HELP-NEXT.md) |
| [notifgroups.js](../app/ui/notifgroups.js) | Notification settings for each project, channel and DM, the way Discord does them. \* Right-click a project circle (long-press on a phone): Mark as… | [NOTIFICATIONS](NOTIFICATIONS.md) |
| [notify.js](../app/ui/notify.js) | Pocket agent, client side: title-bar bell + unread count, slide-over Inbox (All / Needs you / Mentions) with inline approve/deny, Settings →… |  |
| [oauth.js](../app/ui/oauth.js) | Sign in with Discord / GitHub / Google, and Apple once the host sets its Services ID. \* Join page (/join/&lt;code&gt;) and sign-in page (/signin.html)… | [SIGN-IN](SIGN-IN.md) |
| [office.js](../app/ui/office.js) | The office: a calm floor where every person and every agent in the tribe has a desk, and the screen at each desk says what they are doing right now… |  |
| [officefull.js](../app/ui/officefull.js) | The office, full page: how a project's Agents looks (agentsdash.js paints its parts into this frame) |  |
| [officelooks-core.js](../app/ui/officelooks-core.js) | Office looks, the shared core (browser and Node): what a character can wear, the colour palettes, and the palette swap that recolours a part |  |
| [officelooks.js](../app/ui/officelooks.js) | Your look: the character creator for Office Space |  |
| [officeops.js](../app/ui/officeops.js) | Local operations in the office: what you and Flint do on this computer shows on the office floor, with no tribe, offline or shared |  |
| [officespace-art.js](../app/ui/officespace-art.js) | Office Space art: loads the pixel art in app/ui/officespace/ and turns it into ready-to-draw canvases |  |
| [officespace-sets.js](../app/ui/officespace-sets.js) | Office Space sets: how the floor looks |  |
| [officespace.js](../app/ui/officespace.js) | Office Space: the office as a Pixel Agents style floor |  |
| [offline.js](../app/ui/offline.js) | Offline demo tribe: a pretend tribe that lives only in this browser, so anyone can try hosting (on a computer or a phone) with no server and no… | [MOBILE](MOBILE.md) |
| [offlinechat.js](../app/ui/offlinechat.js) | Offline messages. When the tribe can't be reached (the host's computer is off or asleep, or the network dropped): - Messages shows one calm line… |  |
| [offload.js](../app/ui/offload.js) | Offload (server/academy.js + templates/freemodels.json) |  |
| [onboard.js](../app/ui/onboard.js) | p16: new-member onboarding (server/onboard.js) |  |
| [ot.js](../app/ui/ot.js) | Operational transform for plain text, shared by the server and the browser (same file in server/ot.js and app/ui/ot.js; app/test/ot\_test.js checks… |  |
| [ownserver.js](../app/ui/ownserver.js) | Run your own server. Advanced, for people who want their tribe on a computer that stays on (a home PC, a Raspberry Pi, a small VPS), or friends… | [ONLINE-MODES](ONLINE-MODES.md) |
| [palette-core.js](../app/ui/palette-core.js) | The Ctrl K palette's matching, the pure part | [EDITOR-UPGRADE](EDITOR-UPGRADE.md) |
| [palette.js](../app/ui/palette.js) | Ctrl+K command palette: jump to views, docs, tasks and people, or run any action |  |
| [panes.js](../app/ui/panes.js) | Resizable panes (desktop): drag the line between the sidebar and the page, or between the page and the right panel (or the preview), to resize |  |
| [people.js](../app/ui/people.js) | Person view: click a name or avatar (chat, room list, agents panel) and a calm panel opens inside the chat column (a bottom sheet on phones): who… |  |
| [peoplepanel.js](../app/ui/peoplepanel.js) | People: the People button in the top bar (with how many are online) opens a panel with two tabs |  |
| [permalink.js](../app/ui/permalink.js) | A permanent link. When friends reach this tribe only through a quick internet link, its address is new each time this computer restarts, so old… |  |
| [personalize.js](../app/ui/personalize.js) | Make it yours (v0.28): the first thing a new host sees, before the focused first run asks what to make |  |
| [phoneapp.js](../app/ui/phoneapp.js) | Phone app mode: build an iPhone / Android app in a project | [PHONE-APP-MODE](PHONE-APP-MODE.md) |
| [phonehost.js](../app/ui/phonehost.js) | Where should your tribe live? | [MOBILE](MOBILE.md) [CLOUD](CLOUD.md) |
| [phonelocal.js](../app/ui/phonelocal.js) | Phone-only completeness: the API paths a tribe that lives only on this device (offline.js solo mode) used to answer with a "needs a host" error | [MOBILE-COMPLETE](MOBILE-COMPLETE.md) |
| [pins.js](../app/ui/pins.js) | Comment pins + presence. Server: server/pins.js | [EDITOR-PARITY](EDITOR-PARITY.md) |
| [pixelpal.js](../app/ui/pixelpal.js) | Pixel pals: an agent's picture as pixel art, made on the spot from the profile its owner pasted (the Picture line's emoji, or its first letter), an… | [SESSION-LINKS](SESSION-LINKS.md) |
| [pixelportrait-data.js](../app/ui/pixelportrait-data.js) | Made by scripts/dev/pet-portraits.js from design/inspiration/pets/ |  |
| [pixelportrait.js](../app/ui/pixelportrait.js) | Pixel portraits: a profile picture for an agent or desk pet, made on the spot from an inspiration image or a few words | [DESK-PET-PLAN](DESK-PET-PLAN.md) |
| [plan.js](../app/ui/plan.js) | Planning: Calendar view (week + month), natural-language quick add from the palette, task due chips, the Home "Upcoming" card, event/task/person… |  |
| [plans.js](../app/ui/plans.js) | The plan chip and its pop-out |  |
| [plusmenu.js](../app/ui/plusmenu.js) | The composer "+" (desktop pill and phone composer): one menu for everything you can add to a conversation |  |
| [polish.js](../app/ui/polish.js) | "Polish it": what a careful designer would tidy before showing the work, found by rules | [CLAUDE-HOOKS](CLAUDE-HOOKS.md) |
| [prefs.js](../app/ui/prefs.js) | Personal preferences that change how the app behaves on this device |  |
| [premium.js](../app/ui/premium.js) | Premium, calm and honest. TribeCode is free and open source; Premium is for what costs real money to run (a hosted relay and cloud, AI credits on our… | [PREMIUM](PREMIUM.md) |
| [presence.js](../app/ui/presence.js) | Where everyone is. This tab reports the place it is in (a doc, the website designer, a chat channel, a task, the preview, a design canvas…) as one… |  |
| [preview.js](../app/ui/preview.js) | App preview: the app the tribe is building, live, in the right panel (desktop), a full-screen sheet (phones) or a normal browser tab |  |
| [previewflint.js](../app/ui/previewflint.js) | Flint beside the live preview (v0.27, Figma Make style): while the app, game or site runs in the preview, Flint stays open next to it | [FLINT-TIERS](FLINT-TIERS.md) |
| [profilemenu.js](../app/ui/profilemenu.js) | Top-right profile button: your avatar with a quiet connection dot, and a menu of the things that are about you |  |
| [profiles.js](../app/ui/profiles.js) | Profiles: avatars, name colors, status and the profile popout, in one place other renderers call. \* Avatars: initials on a color (the default), an… |  |
| [projecthome.js](../app/ui/projecthome.js) | The project's home is its preview | [TRIBE-AGENTS-SEAMLESS](TRIBE-AGENTS-SEAMLESS.md) |
| [projects.js](../app/ui/projects.js) | Project rooms, client side: the Projects cascade in the sidebar (each project unfolds into Overview, Chat, Docs, Tasks, Requests and More ›), the… |  |
| [pubcore.js](../app/ui/pubcore.js) | Publish for real: the shared core | [PUBLISH](PUBLISH.md) |
| [publish.js](../app/ui/publish.js) | Publish (v0.27): one click turns what the preview shows into a public link (server/publish.js), worded by what it is: a game's play link, a link to… | [PLAY-LINKS](PLAY-LINKS.md) |
| [publishphone.js](../app/ui/publishphone.js) | Publish for real from a phone alone | [PUBLISH](PUBLISH.md) |
| [publishreal.js](../app/ui/publishreal.js) | Publish for real: the "Where it goes" part of the one Publish sheet (publish.js draws the sheet and calls TribePublishReal.mount) | [PUBLISH](PUBLISH.md) |
| [pwa.js](../app/ui/pwa.js) | The browser app, as far as browsers go | [BROWSER-APP](BROWSER-APP.md) |
| [qr.js](../app/ui/qr.js) | Minimal QR code encoder (byte mode, error correction M, versions 1-10) |  |
| [quickguides.js](../app/ui/quickguides.js) | Quick guides and learning progress | [LEARN-ASSESSMENT](LEARN-ASSESSMENT.md) |
| [reco.js](../app/ui/reco.js) | Recommended next (v0.27): a small card on the project dashboard that senses what the project is (server/sense.js: game, site, app, business…), where… |  |
| [relaysettings.js](../app/ui/relaysettings.js) | Calls that work anywhere: Settings › Tribe & admin › Calls | [TEST-LINK](TEST-LINK.md) |
| [reorder.js](../app/ui/reorder.js) | Put the rail and the sidebar in your own order |  |
| [repo.js](../app/ui/repo.js) | The Code page: which branch is open in TribeCode and which one is on GitHub, side by side; every branch and whether GitHub has it; "needs a desktop… |  |
| [repohero.js](../app/ui/repohero.js) | The pinned repo hero, with "Flare": real imagery on the screen's one hero area | [DESIGN-SYSTEM](DESIGN-SYSTEM.md) |
| [requests.js](../app/ui/requests.js) | Requests: the one way to put your changes into the main version, and the one list of what others asked to add | [LIVING-REPO](LIVING-REPO.md) [REQUESTS-RESEARCH](REQUESTS-RESEARCH.md) |
| [restorepoints.js](../app/ui/restorepoints.js) | Restore points of a cloud tribe: the list in Settings &gt; Tribe & admin &gt; Backups, and going back to one | [RESTORE-POINTS](RESTORE-POINTS.md) |
| [reviewcopy.js](../app/ui/reviewcopy.js) | Review copies: try a change on a safe copy of the tribe's app at its own link, play it side by side with the live app, and it goes live only when… | [REVIEW-COPIES](REVIEW-COPIES.md) |
| [richtext.js](../app/ui/richtext.js) | Rich text (WYSIWYG) editing over Markdown, for project docs and personal notes (hub.js noteEditor) |  |
| [roles.js](../app/ui/roles.js) | Roles & privileges. \* Role badges: small tonal pills (Host ember-soft, Admin indigo-soft, 🛡️ Mod teal-soft) for chat names, people lists, profiles.… |  |
| [router.js](../app/ui/router.js) | One router: the single source of truth for where you are. place: 'global' (your own dashboard: Home, Files, Design, Code, Work, Agent fleet)… | [NAVIGATION](NAVIGATION.md) |
| [sched.js](../app/ui/sched.js) | p16: Send later, Remind me and slash commands in the composer (server/sched.js) |  |
| [screenintro.js](../app/ui/screenintro.js) | Screen intros: a short set of 1-3 slides that says what a screen is for and what it can do |  |
| [secretary.js](../app/ui/secretary.js) | The Secretary view (#/secretary): today's digest as the one hero card, ask what the team knows, the inspiration board (realizations with their… |  |
| [secsum.js](../app/ui/secsum.js) | Secretary summaries without an AI: plain-rules, deterministic, the same in the browser and on the server. summarize(texts, n) -&gt; the n sentences that… |  |
| [selfheal.js](../app/ui/selfheal.js) | Self-heal: the first script on the page (index.html loads it before anything else) | [UPDATES](UPDATES.md) [EXPLORER](EXPLORER.md) |
| [sense.js](../app/ui/sense.js) | Project sense, client side: the Dashboard's small "Inspiration" card and the copy that follows what the project is (a game, an app, a website…) |  |
| [session.js](../app/ui/session.js) | Session links in the app: a tribe made for one session (TRIBE\_TEST\_TRIBE), such as the UCPS Theater link | [SESSION-LINKS](SESSION-LINKS.md) |
| [settings.js](../app/ui/settings.js) | Zero-step setup + one calm Settings page (replaces the old first-run wizard). \* First launch: name = the computer's user name (desktop: home folder… | [SETTINGS-AUDIT](SETTINGS-AUDIT.md) |
| [setup.js](../app/ui/setup.js) | Setup after the vision, client side |  |
| [setuplocal.js](../app/ui/setuplocal.js) | Optimistic setup: a project starts instantly on this device, and where it lives is the last step, optional, and can be chosen any time later. start()… | [LIGHT-HOSTING](LIGHT-HOSTING.md) [MOBILE](MOBILE.md) |
| [sharecard.js](../app/ui/sharecard.js) | Sharing and backup: one plain card on the project's dashboard says who can see the tribe and where it is saved, in one sentence, with at most two… |  |
| [shareclip-core.js](../app/ui/shareclip-core.js) | Share a clip, the parts with no screen: the caption drafts for X, TikTok and Instagram, their limits and checks, and which Motion Studio template a… | [SHARE-CLIPS](SHARE-CLIPS.md) |
| [shareclip.js](../app/ui/shareclip.js) | Share a clip: one place to turn a project into a short clip for X, TikTok, Instagram or YouTube, with the words to post beside it | [SHARE-CLIPS](SHARE-CLIPS.md) |
| [sheet.js](../app/ui/sheet.js) | Sheets: a light spreadsheet inside Files | [CRAFTS](CRAFTS.md) |
| [shell.js](../app/ui/shell.js) | The shell around every view (the mix of Discord and the Claude desktop app): far-left circle rail (projects.js draws the circles) / the project's… |  |
| [ship.js](../app/ui/ship.js) | Ship it: the "Ready to ship" card at the top of the Code repository view |  |
| [shortcuts.js](../app/ui/shortcuts.js) | Custom keyboard shortcuts |  |
| [showcase.js](../app/ui/showcase.js) | Showcase mode: a lively pretend tribe for people who just want to look |  |
| [sidechat.js](../app/ui/sidechat.js) | Side chat (meeting mode): the right panel's Flint dock gets three tabs, so the group chat is there wherever Flint is |  |
| [sidefoot.js](../app/ui/sidefoot.js) | The sidebar's foot rows: "Preview" and "Invite friends" are plain sidebar rows like Messages and Files, each with a small thumbnail on the left… |  |
| [signup.js](../app/ui/signup.js) | Sign up. One sheet, three ways in, in this order: Continue as guest instant and local (accounts.js guest()), nothing to fill in Create an account a… | [ACCOUNTS](ACCOUNTS.md) |
| [signupnudge.js](../app/ui/signupnudge.js) | "Ready to make your own?": one calm pop-up after the tour with Flint for someone with no account. demowatch.js arms it when the tour ends (the Your… | [SIGNUP-FLOWS](SIGNUP-FLOWS.md) |
| [sitecfg.js](../app/ui/sitecfg.js) | The website designer's model, shared by the browser (window.TribeSiteCfg) and the server (require) | [OPENPAGE-PORT](OPENPAGE-PORT.md) |
| [sitedesigner-frame.js](../app/ui/sitedesigner-frame.js) | The website designer's preview helper |  |
| [sitedesigner.js](../app/ui/sitedesigner.js) | The website designer, rebuilt on OpenPage's model (github.com/buildingopen/openpage, MIT; reimplemented in plain JS, see NOTICE): one JSON config… |  |
| [siteedit-core.js](../app/ui/siteedit-core.js) | Flint's local website edits: plain sentences -&gt; edit operations on the project website draft, with no AI | [DESIGN-SYSTEM](DESIGN-SYSTEM.md) |
| [sitefx.js](../app/ui/sitefx.js) | Moving and 3D backgrounds for the website designer: the model |  |
| [sitefxui.js](../app/ui/sitefxui.js) | Moving and 3D backgrounds in the website designer: the controls |  |
| [siteimport.js](../app/ui/siteimport.js) | HTML → website designer config |  |
| [sitelib.js](../app/ui/sitelib.js) | Website templates: a gallery of 16 real website templates (link in bio, merch shop, café, band, portfolio, …) and a Customize panel with three skill… |  |
| [siteparts.js](../app/ui/siteparts.js) | The website designer's element tools |  |
| [siteshelf.js](../app/ui/siteshelf.js) | Saved designs (the "Saved shelf" in older notes; the project's history is Versions, versions.js): snapshots of the project website (a flat thumbnail… |  |
| [sitestudio.js](../app/ui/sitestudio.js) | The website designer's whole-site tools. sitedesigner.js owns the designer; this file adds four things to its right panel and top bar, all on the… |  |
| [sitesuggest-core.js](../app/ui/sitesuggest-core.js) | Suggested changes to the website, drawn from what the tribe already said |  |
| [sitesuggest.js](../app/ui/sitesuggest.js) | The website designer's Suggestions: changes to the site drawn from what the tribe already said in chat, tasks, docs, updates, Board decisions and… |  |
| [soloserver.js](../app/ui/soloserver.js) | What a tribe's computer does for it, done here for a tribe that lives in this browser: votes in the chat, the Work board with its bugs, ideas and… | [COPIES](COPIES.md) |
| [solostore.js](../app/ui/solostore.js) | How a tribe that lives in this browser is written down. offline.js uses it. localStorage holds such a tribe as one text | [COPIES](COPIES.md) |
| [speech.js](../app/ui/speech.js) | Speech-to-text on this device (Web Speech API: Chrome, Edge, Safari incl. iOS) |  |
| [stage.js](../app/ui/stage.js) | How far along the current project is, so the room panel and Flint can start simple and grow with the tribe. new nothing yet (no vision, no task): the… |  |
| [starterkit.js](../app/ui/starterkit.js) | The app and game starters' shared rules, used by the Design flow in the browser (app/ui/designflow.js) and by Flint's free builds on the server… | [STARTERS](STARTERS.md) |
| [storage.js](../app/ui/storage.js) | Storage & sync (v0.26): one card in Settings that says, in plain words, where everything lives and what keeps it safe |  |
| [store.js](../app/ui/store.js) | Local, per-device settings |  |
| [storehouse.js](../app/ui/storehouse.js) | The storehouse: the Work board's last chip | [WORK-BOARD-PLAN](WORK-BOARD-PLAN.md) |
| [studios.js](../app/ui/studios.js) | Studios (v0.27): free, open-source creative apps people use beside TribeCode — ArtCraft, Blender, Krita, Pixelorama, Godot, LMMS, Audacity, Kdenlive… |  |
| [suggest-core.js](../app/ui/suggest-core.js) | The suggestion engine's pure parts, shared by the browser (app/ui/suggest.js), the host (server/suggest.js) and the unit test… | [SUGGESTIONS](SUGGESTIONS.md) |
| [suggest.js](../app/ui/suggest.js) | The tribe's suggestion engine: one place where ideas drawn from what the tribe does wait for a person to say yes | [SUGGESTIONS](SUGGESTIONS.md) |
| [suggestkinds.js](../app/ui/suggestkinds.js) | The suggestion engine's built-in providers, registered with window.TribeSuggest: site what the tribe said that would change the website talk features… | [SUGGESTIONS](SUGGESTIONS.md) |
| [support-contact.js](../app/ui/support-contact.js) | The one support contact for TribeCode's public pages (support.html, delete-account.html, privacy.html) and the app | [APP-STORE](APP-STORE.md) |
| [sw.js](../app/ui/sw.js) | Offline shell for the installed app |  |
| [takeit-core.js](../app/ui/takeit-core.js) | Take it, the pure part. One button on every piece of work claims it and says \*how\* it gets done: by hand, by your own AI, with any AI (a copied… | [TAKE-IT](TAKE-IT.md) |
| [takeit.js](../app/ui/takeit.js) | Take it: one button on every task and bug | [TAKE-IT](TAKE-IT.md) |
| [talent.js](../app/ui/talent.js) | Work (server/talent.js), redesigned in feat/work-v2 | [WORK-BOARD-PLAN](WORK-BOARD-PLAN.md) |
| [taskcore.js](../app/ui/taskcore.js) | What a task holds besides its title: one rule for everybody who writes one | [COPIES](COPIES.md) |
| [tasknews.js](../app/ui/tasknews.js) | Task news (v0.26): the Work board badge counts task updates you haven't seen — a task someone else added, moved, assigned or finished since you last… |  |
| [tasks.js](../app/ui/tasks.js) | Task Board. A strip of status counts that filter (Needs someone · In progress · Waiting for review · Done this week · Overdue), one full-width "Add a… |  |
| [telegram.js](../app/ui/telegram.js) | Flint in Telegram: Settings › Tribe & admin › Telegram | [TELEGRAM](TELEGRAM.md) |
| [testlink.js](../app/ui/testlink.js) | Test link: one link for a group chat that lasts a set time, lets friends in as guests, opens on one project, and stops with End test… | [TEST-LINK](TEST-LINK.md) |
| [themes.js](../app/ui/themes.js) | Themes (Settings › Theme) |  |
| [threads.js](../app/ui/threads.js) | Reply threads and links to a message | [REPLY-THREADS](REPLY-THREADS.md) |
| [tidy.js](../app/ui/tidy.js) | Tidy up: one sheet to put projects away and get them back | [TIDY-PROJECTS](TIDY-PROJECTS.md) |
| [tribe.js](../app/ui/tribe.js) | Connection to the tribe server: REST + WebSocket with auto-reconnect |  |
| [tribecopy.js](../app/ui/tribecopy.js) | Copies of the tribe: one way to keep, send, show and move a tribe | [SCAN-FIXES](SCAN-FIXES.md) |
| [tribefolder.js](../app/ui/tribefolder.js) | The tribe's folder on the Desktop |  |
| [tribehow.js](../app/ui/tribehow.js) | How your tribe works: the same plain words for the person who makes a tribe and for a friend who joins |  |
| [tribeid.js](../app/ui/tribeid.js) | Tribe ID: your own cryptographic ID, made and kept on this device | [DM-WINDOW-PLAN](DM-WINDOW-PLAN.md) [TRIBE-ID-SAVED](TRIBE-ID-SAVED.md) |
| [tribeladder.js](../app/ui/tribeladder.js) | Where your tribe lives: one memorable place that says whether your tribe is online, and the ladder of four optional steps for where it lives | [ONLINE-MODES](ONLINE-MODES.md) |
| [tribenew.js](../app/ui/tribenew.js) | The one create-a-tribe flow |  |
| [tribestatus.js](../app/ui/tribestatus.js) | Where the tribe runs and whether you're connected, in ONE set of words | [ONLINE-MODES](ONLINE-MODES.md) |
| [tribetype.js](../app/ui/tribetype.js) | What kind of group. One compact row of five chips on the create sheet's first step (tribenew.js), Friends picked from the start so the default path… | [TRIBE-TYPE-RESEARCH](TRIBE-TYPE-RESEARCH.md) |
| [tryembed.js](../app/ui/tryembed.js) | Test guests (app/ui/trytest.html opens TribeCode in its drawer as /?embed=try): only the tribe's Messages and its call |  |
| [uikit.js](../app/ui/uikit.js) | Shared UI agents. The rules live in uikit.css; this file holds the two that need code |  |
| [updater.js](../app/ui/updater.js) | Auto-update: check GitHub Releases, download in the background, then one click restarts straight into the new version. \* "Download updates in the… | [UPDATES](UPDATES.md) |
| [userbar.js](../app/ui/userbar.js) | Desktop: your avatar, Messages (friends, direct messages, calls: msgwin.js) and the inbox bell live in a small bar at the bottom left of the sidebar… |  |
| [versions.js](../app/ui/versions.js) | Versions, in one place. A timeline of the project's saves and ships (who, when, the message, the files), with the website designer's saved versions… |  |
| [viewers.js](../app/ui/viewers.js) | Asset viewers: a 3D model viewer for GLB / glTF and a pixel-art animation viewer for PNG sprite sheets, GIFs and Aseprite / TexturePacker JSON sheets | [VIEWERS](VIEWERS.md) |
| [visuals.js](../app/ui/visuals.js) | Visuals: screenshots tracked over time, grouped by screen ("Earlier shots"; the project's history is Versions) |  |
| [voicenote.js](../app/ui/voicenote.js) | Voice notes outside the chat composer: a small recorder sheet (pause, resume, delete, done) with a live waveform and a live transcript where the… |  |
| [votes.js](../app/ui/votes.js) | Team votes in chat (server/votes.js). chatx.js renders a message with a `vote` through TribeVotes.card; this file owns the card, its taps (vote… |  |
| [wcards.js](../app/ui/wcards.js) | Live widget cards: the small cards the "+ Add" picker puts in the sidebar, in a project and on Home |  |
| [web.js](../app/ui/web.js) | "The website IS the app": first-visit intro, device links (/m/&lt;key&gt;/) that keep an iPhone Home Screen app signed in, the guided "Add to Home Screen… |  |
| [website.js](../app/ui/website.js) | Website: Files › Website. feat/website-one: the website designer is the one website tool, so this page shows the designer's site and nothing else to… |  |
| [weekly.js](../app/ui/weekly.js) | p16: the weekly digest (server/weekly.js) |  |
| [welcome.js](../app/ui/welcome.js) | Flint's welcome: the first thing someone sees after "Open in your browser" on the website (app/?welcome=1), or on a first visit to the hosted web app |  |
| [wherelives.js](../app/ui/wherelives.js) | Where it lives: one plain sheet for a project's website and phone app | [ONLINE-MODES](ONLINE-MODES.md) |
| [whiteboard.js](../app/ui/whiteboard.js) | Whiteboard: a shared, persistent board for the crew |  |
| [whoami.js](../app/ui/whoami.js) | "Who am I here?": one sheet that says, in plain words, who this person is in this tribe and what lets them in | [SIGN-IN-PLAIN](SIGN-IN-PLAIN.md) |
| [widgets.js](../app/ui/widgets.js) | Sidebar widgets: the rows under a project's core rows (Dashboard · Messages · Files · Work board · Agents Hub), drawn into #nest-extra: Preview game… |  |
| [workcore.js](../app/ui/workcore.js) | Work's smart suggestions, the rules half | [DESIGN-SYSTEM](DESIGN-SYSTEM.md) |
| [workfeeds.js](../app/ui/workfeeds.js) | Work Phase 2: other tribes' gig feeds in Gigs › Public |  |
| [workloop.js](../app/ui/workloop.js) | Work, the whole loop: post a need -&gt; match people or agents -&gt; assign -&gt; track progress -&gt; review -&gt; credit (time bank hours and/or a line in Money) |  |
| [workshop.js](../app/ui/workshop.js) | The Workshop (#/workshop): a tribe-wide library apart from projects |  |

## Parts that run in both places

`app/ui/both/`, 15 files. The same file runs on a tribe’s computer (`server/<name>.js` is a one-line wrapper) and in a tribe that lives in a browser (`app/ui/soloserver.js`). What such a file may use: [COPIES.md](COPIES.md).

| File | What it does | Doc |
| --- | --- | --- |
| [board.js](../app/ui/both/board.js) | Approval board: proposals, votes, milestones and VISION.md |  |
| [bugs.js](../app/ui/both/bugs.js) | Bug inbox: self-sorting (triage by brain or heuristics), self-healing (duplicates merge, bugs resolve when their linked task is done) |  |
| [hubinbox.js](../app/ui/both/hubinbox.js) | Home's Messages: the newest line of every conversation the person can read, across all their projects |  |
| [hubtasks.js](../app/ui/both/hubtasks.js) | Home's "Your tasks": the open tasks given to you or taken by you, across every project you can see, and how many open tasks nobody has taken yet | [HOME-AND-FLINT-PANE](HOME-AND-FLINT-PANE.md) |
| [lanes.js](../app/ui/both/lanes.js) | The Work board: one place that sorts what a tribe keeps track of, so nothing said in chat gets lost and the group stays true to its principles | [BOARD-RESEARCH](BOARD-RESEARCH.md) [WORK-BOARD-PLAN](WORK-BOARD-PLAN.md) |
| [meetings.js](../app/ui/both/meetings.js) | p14: scheduled meetings. A meeting is a calendar event (server/plan.js, calendar/&lt;id&gt;.md) with kind: 'meeting' and: scope 'project' (everyone in the… |  |
| [moving.js](../app/ui/both/moving.js) | What a project takes along when it moves or is saved in a file, beside its tasks, pages and chat: bugs and decisions, the rest of the Work board… |  |
| [msgsearch.js](../app/ui/both/msgsearch.js) | Message search: one index over the chat messages a member can read, kept in memory and up to date as messages come in, change or go away |  |
| [plan.js](../app/ui/both/plan.js) | Planning: calendar events (calendar/&lt;id&gt;.md), task due dates, and reminders |  |
| [rituals.js](../app/ui/both/rituals.js) | Rituals: recurring company check-ins built on the calendar (server/plan.js) and the doc templates (app/ui/doctpl.js) |  |
| [sched.js](../app/ui/both/sched.js) | p16: scheduled messages and reminders (app/ui/sched.js) |  |
| [sitesuggest.js](../app/ui/both/sitesuggest.js) | Suggested changes to a project's website, drawn from what the tribe said |  |
| [storehouse.js](../app/ui/both/storehouse.js) | The storehouse: the Work board's last chip | [WORK-BOARD-PLAN](WORK-BOARD-PLAN.md) |
| [suggest.js](../app/ui/both/suggest.js) | The tribe's suggestion engine, host side | [SUGGESTIONS](SUGGESTIONS.md) |
| [votes.js](../app/ui/both/votes.js) | Team votes in chat. A vote is a chat message with a `vote` field, so it lives in the project's chat file next to the conversation it came from, and… |  |

## The design canvas

`app/ui/canvas/`, 8 files.

| File | What it does | Doc |
| --- | --- | --- |
| [canvas.js](../app/ui/canvas/canvas.js) | Design canvas (P1-A, #/canvas): a Figma-class editor for the project |  |
| [code.js](../app/ui/canvas/code.js) | Design canvas &lt;-&gt; code. Four things that turn a design into the app and back: - Send to app: the selected frame becomes HTML + CSS in the project… | [EDITOR-PARITY](EDITOR-PARITY.md) |
| [extras.js](../app/ui/canvas/extras.js) | Design canvas polish: the things people expect from a design tool that the core editor left out | [POLISH-AUDIT](POLISH-AUDIT.md) |
| [flint.js](../app/ui/canvas/flint.js) | Flint on the design canvas | [EDITOR-PARITY](EDITOR-PARITY.md) |
| [flintpane.js](../app/ui/canvas/flintpane.js) | Talk to Flint beside the design canvas, like Figma Make: the canvas on the left, a chat with Flint on the right |  |
| [layers.js](../app/ui/canvas/layers.js) | Design canvas: the left panel (P1-B/P1-D) |  |
| [props.js](../app/ui/canvas/props.js) | Design canvas: the right panel (P1-B/P1-D) |  |
| [scene.js](../app/ui/canvas/scene.js) | Design canvas scene graph | [EDITOR-PARITY](EDITOR-PARITY.md) |

## Moving backgrounds for websites

`app/ui/sitefx/`, 3 files.

| File | What it does | Doc |
| --- | --- | --- |
| [fx.js](../app/ui/sitefx/fx.js) | ! Moving backgrounds for websites made in TribeCode |  |
| [fx3d.js](../app/ui/sitefx/fx3d.js) | ! The 3D moving backgrounds for websites made in TribeCode |  |
| [three.min.js](../app/ui/sitefx/three.min.js) | @license Copyright 2010-2023 Three.js Authors SPDX-License-Identifier: MIT |  |

## The desktop app

`app/src-tauri/src/`, 3 files. A Tauri window around the same app, with the server inside it.

| File | What it does | Doc |
| --- | --- | --- |
| [drops.rs](../app/src-tauri/src/drops.rs) | Where a dropped folder lies on this computer |  |
| [main.rs](../app/src-tauri/src/main.rs) | The desktop window: starts the tribe server that ships inside the app, shows its page, and does what a web page can’t (links that open the app, notifications, updating itself) |  |
| [window.rs](../app/src-tauri/src/window.rs) | The app's window: tauri.conf.json's own settings, plus what that file can't say |  |

## The relay and TribeCode Cloud

`relay/src/`, 4 files. Runs at Cloudflare. How it works: [relay/README.md](../relay/README.md).

| File | What it does | Doc |
| --- | --- | --- |
| [ghauth.mjs](../relay/src/ghauth.mjs) | GitHub sign-in broker: "Connect GitHub" becomes one click on github.com, with no code to type and no "requested from &lt;your city, your IP&gt;" page… | [GITHUB-CONNECT](GITHUB-CONNECT.md) [SIGN-IN-PLAIN](SIGN-IN-PLAIN.md) |
| [index.js](../relay/src/index.js) | TribeCode relay: every tribe gets https://&lt;name&gt;.&lt;ROOT\_DOMAIN&gt; with nothing to install | [ONE-LINK-TRIBE](ONE-LINK-TRIBE.md) [PLAY-LINKS](PLAY-LINKS.md) |
| [jam.mjs](../relay/src/jam.mjs) | Open game jams between tribes: a jam one tribe runs and any tribe can enter | [OPEN-JAMS](OPEN-JAMS.md) |
| [play.mjs](../relay/src/play.mjs) | Play links that stay online: the relay keeps what a tribe published and answers /play/&lt;slug&gt;/ itself, so the link works with the tribe's computer off… | [PLAY-LINKS](PLAY-LINKS.md) |

## The website

`site/`, 16 files. Scripts of tribecode.org. The pages are the `.html` files beside them.

| File | What it does | Doc |
| --- | --- | --- |
| [aiswap.js](../site/aiswap.js) | "One chat for people and their \_\_\_." — the last word rolls through Claude, Gemini and Codex |  |
| [company-show.js](../site/company-show.js) | Company section (v0.27): plays the "Lantern Games" company mock and the three explainers on the home page |  |
| [create.js](../site/create.js) | Creator demos on the website (create.html and the home page's creator section) |  |
| [design-show.js](../site/design-show.js) | "Design it, then build it" (v0.28): plays the Design canvas mock while it is on screen |  |
| [flint-local.js](../site/flint-local.js) | Meet Flint, "no AI needed" (v0.28): cycles a few real phrasings through the parse card, typed in with their typos, then shows the steps Flint's local… |  |
| [flint.js](../site/flint.js) | Meet Flint (v0.27.1): every visual on the page is a live copy of the TribeCode app (the homepage stage's mk-\* pieces plus the views below), drawn at… |  |
| [i18n.js](../site/i18n.js) | Languages for the website (v0.25, whole pages since v0.30): a 🌐 picker in the top bar |  |
| [kit.js](../site/kit.js) | "Everything in one place" (v0.27): tabs for Docs, Flint, Widgets, Studios and Games & apps |  |
| [learn-art.js](../site/learn-art.js) | Lesson scenes for the Learn modules (learn.html), in the same style as the homepage's hero widget: the pixel night scene behind, and a real-looking… |  |
| [login.js](../site/login.js) | Log in on the website: "Which tribe?" You log in to your tribe, not to TribeCode, so this page only finds the tribe and sends you to its own sign-in… | [SIGN-IN-PLAIN](SIGN-IN-PLAIN.md) |
| [main.js](../site/main.js) | TribeCode download site: the download for your OS, live GitHub numbers, and the looping app mocks |  |
| [nav.js](../site/nav.js) | The site's Features mega-menu (v0.27.1) |  |
| [s.js](../site/s.js) | Named session links: tribecode.org/&lt;name&gt; (a folder with a one-line index.html) reads /links.json and hands the friend to the join page (app/go.html)… | [SESSION-LINKS](SESSION-LINKS.md) |
| [showcase.js](../site/showcase.js) | The gallery's filters: All · Apps · Websites · Docs & company · Design · Games |  |
| [toolbox.js](../site/toolbox.js) | The free toolbox (toolbox.html, and the teaser on the homepage) |  |
| [vibe-anim.js](../site/vibe-anim.js) | "How vibecoding works" scene (v0.27), built to the hero widget's standard | [DESIGN-SYSTEM](DESIGN-SYSTEM.md) |

## The one-line start

`bin/`, 1 file.

| File | What it does | Doc |
| --- | --- | --- |
| [tribecode.js](../bin/tribecode.js) | tribecode [folder]: the one-line way in for people who already use Claude Code | [OVERHAUL-PLAN](OVERHAUL-PLAN.md) |

## Tools for running a tribe

`scripts/`, 38 files.

| File | What it does | Doc |
| --- | --- | --- |
| [all-messages.js](../scripts/all-messages.js) | Gather every conversation the host can read into one Markdown file | [MESSAGES-ASSEMBLER](MESSAGES-ASSEMBLER.md) |
| [app-fonts.py](../scripts/app-fonts.py) | Makes the app's typeface files (app/ui/assets/fonts/\*.woff2, and the @font-face lines of app/ui/fonts.css) from the full Inter fonts in… | [FIRST-VISIT](FIRST-VISIT.md) |
| [build-sidecar.js](../scripts/build-sidecar.js) | Builds the TribeCode server as a standalone executable (Node SEA) and places it where Tauri expects a sidecar… |  |
| [bundle-server.js](../scripts/bundle-server.js) | Bundles server/\*.js into one CommonJS file (dist/tribecode-server.js) so it can be turned into a standalone executable with Node's Single Executable… |  |
| [campton-portrait.py](../scripts/campton-portrait.py) | Builds site/assets/creator/campton-at-work.{gif,webp} from a cleaned-up pixel portrait (me-cut.png) |  |
| [check-tauri-config.py](../scripts/check-tauri-config.py) | Validates app/src-tauri/tauri.conf.json without building Rust (that only happens in CI): - against Tauri v2's config schema (from… |  |
| [claude-helper.js](../scripts/claude-helper.js) | The host's Claude, working in the background of a test or session tribe | [SESSION-LINKS](SESSION-LINKS.md) [FLINT-CAMERA](FLINT-CAMERA.md) |
| [cloud-link.js](../scripts/cloud-link.js) | This PC, linked to a tribe that lives in TribeCode Cloud | [CLOUD-TRIBES](CLOUD-TRIBES.md) |
| [cloud-move.js](../scripts/cloud-move.js) | Move a session tribe from this PC into TribeCode Cloud | [CLOUD-TRIBES](CLOUD-TRIBES.md) |
| [explore_audit.js](../scripts/explore_audit.js) | The Explorer's in-page probes (scripts/explore.py injects this before any app script runs) |  |
| [explore.py](../scripts/explore.py) | TribeCode Explorer: clicks around the real app like a curious user, then writes what it found | [EXPLORE-REPORT](EXPLORE-REPORT.md) [EXPLORER](EXPLORER.md) |
| [fetch-flint-model.js](../scripts/fetch-flint-model.js) | Puts Flint's small local model (Model2Vec potion-base-8M, MIT, about 30 MB) in app/ui/flint-model/, so it ships inside the TribeCode install (app/ui… |  |
| [flint-runthrough.js](../scripts/flint-runthrough.js) | Watch Flint build: starts TribeCode on a throwaway tribe folder and opens the app with the run-through playing | [FLINT-TIERS](FLINT-TIERS.md) |
| [icon.js](../scripts/icon.js) | The TribeCode icon (since v0.9.9): a solid orange pixel-art flame between two white pixel brackets, on the Campfire grey slate (#282828, since… |  |
| [invite-friend.js](../scripts/invite-friend.js) | One click: get a friend (iPhone, Android or another computer) into your tribe |  |
| [live.js](../scripts/live.js) | Live test mode: runs the tribe server, pulls new commits from GitHub every 20 s, restarts the server when server code changes, and makes open browser… |  |
| [make-installer-art.py](../scripts/make-installer-art.py) | Draws the Windows installer images (NSIS + MSI/WiX) in the matte TribeCode style: canvas #12151A, the fire logo, one thin Ember line, no gradients or… |  |
| [mcp-stdio.js](../scripts/mcp-stdio.js) | TribeCode stdio &lt;-&gt; HTTP MCP bridge, for Claude Desktop and any MCP client that only speaks stdio |  |
| [milestone-report.py](../scripts/milestone-report.py) | Milestone comparison: the previous release vs this checkout, side by side |  |
| [moved-server.js](../scripts/moved-server.js) | The old address of a tribe that moved to TribeCode Cloud, and nothing else | [CLOUD-TRIBES](CLOUD-TRIBES.md) |
| [pixel-art.js](../scripts/pixel-art.js) | The site and app illustrations, as pixel art | [BRAND](BRAND.md) |
| [prove.js](../scripts/prove.js) | npm run prove: TribeCode's promises, checked on your own computer | [OVERHAUL-PLAN](OVERHAUL-PLAN.md) |
| [readme-shots.py](../scripts/readme-shots.py) | README screenshots of the real app, with realistic data, in the default Campfire theme |  |
| [render-icons.py](../scripts/render-icons.py) | Rasterises the icon SVGs (scripts/icon.js) and the wordmark lockups (scripts/wordmark.js) into every PNG, ICO and ICNS the app, installers, website… |  |
| [render-logo-gif.py](../scripts/render-logo-gif.py) | Renders the flickering logo (scripts/icon.js frames) as GIFs for the website and README |  |
| [session-link.js](../scripts/session-link.js) | Session links: anyone with TribeCode on their computer turns a folder into a live session that friends join with one link | [SESSION-LINKS](SESSION-LINKS.md) |
| [setup-release.js](../scripts/setup-release.js) | One-time release setup + first release, in one command: node scripts/setup-release.js (uses version from app/package.json) node… |  |
| [site-fire.py](../scripts/site-fire.py) | The website stage's burning corner (site/index.html .stage\_\_fire), as flat pixel art |  |
| [site-shots.py](../scripts/site-shots.py) | Screenshots and the demo video for the showcase site (site/, published at /about/ by .github/workflows/pages.yml) |  |
| [split-html.js](../scripts/split-html.js) | Split a one-file experience (an index.html with its CSS and JS inside) into a folder of plain files, so a session's helpers (the host's Claude, a… | [SESSION-LINKS](SESSION-LINKS.md) |
| [start-demo-tribe.js](../scripts/start-demo-tribe.js) | One command: a ready-made demo tribe to test TribeCode with friends |  |
| [start-test-project.js](../scripts/start-test-project.js) | One click: a real test project to build with a friend |  |
| [starter-shots.py](../scripts/starter-shots.py) | Real screenshots for the website's starter cards (site/assets/starters/\*.jpg) |  |
| [theme-contrast.js](../scripts/theme-contrast.js) | Checks every theme (app/ui/themes.js + themes.css on top of the base modes in styles.css, shell.css and bubbles.css): body text must reach 4.5:1… |  |
| [update-from-source.js](../scripts/update-from-source.js) | update a TribeCode copy that runs from source (git clone), safely, and make sure the NEW code runs | [UPDATES](UPDATES.md) |
| [wordmark-glyphs.py](../scripts/wordmark-glyphs.py) | Traces the "TribeCode" wordmark from Inter Bold (scripts/fonts/Inter-Bold.otf, SIL OFL) into scripts/wordmark-glyphs.json, which scripts/wordmark.js… |  |
| [wordmark-pixel.js](../scripts/wordmark-pixel.js) | The pixel wordmark (since v0.15.1): chunky pixel letters, "Tribe" in white and "Code" in Ember, each with a darker shade along the bottom edges and a… |  |
| [wordmark.js](../scripts/wordmark.js) | Draws the "TribeCode" wordmark (Inter Bold outlines from scripts/wordmark-glyphs.json, no font needed) and writes every lockup used by the README… |  |

## Tools for working on TribeCode

`scripts/dev/`, 66 files. More on the ones you will use: [DEV-TOOLS.md](DEV-TOOLS.md).

| File | What it does | Doc |
| --- | --- | --- |
| [ai-guides.js](../scripts/dev/ai-guides.js) | The master guides for AI agents: fills their generated parts from the app's own data and writes the copy the server and the app serve… |  |
| [ai-tools-doc.js](../scripts/dev/ai-tools-doc.js) | Writes docs/ai/TOOLS.md: every MCP tool an agent gets, by feature | [TOOLS](ai/TOOLS.md) |
| [app-bundle.js](../scripts/dev/app-bundle.js) | What a project on this device needs from the server, bundled into the app |  |
| [buildid.js](../scripts/dev/buildid.js) | the build id. Every release gets one id (UTC time + git commit, e.g. 20261127T101500Z-1a2b3c4), written into the places that must agree after an… |  |
| [clean-accounts.js](../scripts/dev/clean-accounts.js) | Refresh the username database and clean the tribe's account data before launch | [ACCOUNTS](ACCOUNTS.md) |
| [clean-slate.js](../scripts/dev/clean-slate.js) | Clean-slate dev profile: TribeCode on its own port with a throwaway tribe folder, signed in as a local guest (the TEST "Guest" account… | [DEV-TOOLS](DEV-TOOLS.md) |
| [code-map.js](../scripts/dev/code-map.js) | Writes docs/CODE-MAP.md: every code file in one line, so nobody has to guess where something lives | [CODE-MAP](CODE-MAP.md) |
| [demo-data.js](../scripts/dev/demo-data.js) | Data for the offline demo (app/ui/offline.js), so the website's live demo (/app/?demo=…) can show the newer features with no server: Flint's… |  |
| [demo-thumbs.py](../scripts/dev/demo-thumbs.py) | Small JPEG copies of the website template thumbnails (templates/sites/&lt;id&gt;/thumb.png) for the offline demo's template gallery (app/ui/demo/sites/)… |  |
| [design-thumbs.py](../scripts/dev/design-thumbs.py) | Preview thumbnails for the Design flow's galleries: real renders, written as small WebP (480x300). app/ui/starters/thumbs/&lt;id&gt;.webp every app and… |  |
| [design-tokens.js](../scripts/dev/design-tokens.js) | Builds docs/design-tokens.json, the machine-readable copy of the design system that AI agents (Claude Code, Cursor, a member's own agent) read before… |  |
| [docs-index.js](../scripts/dev/docs-index.js) | Writes docs/DOCS-INDEX.md from docs/docs-map.json, so the index can't fall behind | [DOCS-INDEX](DOCS-INDEX.md) [DOCS-AUDIT](DOCS-AUDIT.md) |
| [doctor.js](../scripts/dev/doctor.js) | npm run dev:doctor — is this machine ready to develop and test TribeCode? |  |
| [feedback-digest.js](../scripts/dev/feedback-digest.js) | Feedback digest (v0.27): reads the website's feedback (GitHub issues labelled "feedback", from the form on tribecode.org and… |  |
| [fixed-clock.js](../scripts/dev/fixed-clock.js) | A fixed clock and seeded randomness for screenshot runs (scripts/dev/fixedclock.py, scripts/dev/live-thumbs.py) |  |
| [fixedclock.py](../scripts/dev/fixedclock.py) | A fixed clock and seeded randomness for every screenshot and thumbnail run, so two runs give the same pictures |  |
| [flint-capability.js](../scripts/dev/flint-capability.js) | Flint's capability report: what he can do with no model and with the local helper, by editor and by skill type, and where he is weakest | [FLINT-CAPABILITY](FLINT-CAPABILITY.md) |
| [flint-eval-cases.js](../scripts/dev/flint-eval-cases.js) | Writes app/test/flint\_eval.json: Flint's evaluation set for websites, the design canvas, preview edits, lessons and the app's global commands |  |
| [flint-fixture-model.js](../scripts/dev/flint-fixture-model.js) | A small FIXTURE model for Flint's local helper (app/ui/flintembed.js), in the same two-file format a published Model2Vec model uses… |  |
| [flint-meaning-eval.js](../scripts/dev/flint-meaning-eval.js) | Search by meaning, measured | [FLINT-MEANING](FLINT-MEANING.md) |
| [flint-nlu-cases.js](../scripts/dev/flint-nlu-cases.js) | Writes app/test/flint\_nlu\_cases.json: phrasings → the intent and slots Flint's local brain should find |  |
| [flint-words.py](../scripts/dev/flint-words.py) | Build Flint's built-in word table (app/ui/flintwords.bin), the "tier 0.5" meaning layer that ships with the app |  |
| [i18n-audit.js](../scripts/dev/i18n-audit.js) | Language audit. Walks the app in every language (app/test/e2e\_i18n\_audit.py --full does the walking, headless) and writes docs/I18N-REPORT.md: per… | [I18N-REPORT](I18N-REPORT.md) |
| [i18n-dedupe.js](../scripts/dev/i18n-dedupe.js) | Removes rows of app/ui/i18n.js that are defined again further down |  |
| [infographic.py](../scripts/dev/infographic.py) | Render docs/infographic/index.html to docs/infographic/tribecode-infographic.png at 2x (Playwright + Chrome) |  |
| [live-thumbs.py](../scripts/dev/live-thumbs.py) | npm run dev:thumbs — every thumbnail the Workshop and the website show for TribeCode's own free things, made live from the real thing with one… |  |
| [loop.js](../scripts/dev/loop.js) | npm run dev:loop — reset/restart soak test for the tribe server |  |
| [market-catalog.js](../scripts/dev/market-catalog.js) | The Marketplace catalog. Three jobs: node scripts/dev/market-catalog.js writes app/ui/market-catalog.json, the slim copy of… |  |
| [market-thumb.py](../scripts/dev/market-thumb.py) | Make one small Marketplace thumbnail: python3 -I scripts/dev/market-thumb.py &lt;in-image&gt; &lt;out.webp&gt; Reads a repo's own preview image (taken from its… |  |
| [motion-sheet.py](../scripts/dev/motion-sheet.py) | A contact sheet of Motion Studio templates (one category), drawn by the real engine at each template's thumbnail beat |  |
| [nlu-try.js](../scripts/dev/nlu-try.js) | Try Flint's local brain from the terminal: node scripts/dev/nlu-try.js "add a task to buy milk tomorrow" "open calendar" |  |
| [office-looks-parts.py](../scripts/dev/office-looks-parts.py) | Office Space character parts made from the shipped ones, in the same style, sheet layout and frame grid |  |
| [office-looks-sheet.js](../scripts/dev/office-looks-sheet.js) | Contact sheets for Office Space characters, drawn with the same rules the app uses (app/ui/officelooks-core.js), to compare parts and colours side by… |  |
| [officespace-catalog.js](../scripts/dev/officespace-catalog.js) | Office Space art: flatten the furniture manifests in app/ui/officespace/furniture/\*/manifest.json (Pixel Agents format, MIT, (c) 2026 Pablo De Lucca)… |  |
| [pet-portraits.js](../scripts/dev/pet-portraits.js) | Pixel portraits for the built-in desk pets | [DESK-PET-PLAN](DESK-PET-PLAN.md) |
| [png-lite.js](../scripts/dev/png-lite.js) | A small PNG reader and writer for dev scripts and tests (no dependencies): 8-bit greyscale, grey+alpha, RGB, RGBA and palette images (with tRNS), not… |  |
| [pwa-assets.py](../scripts/dev/pwa-assets.py) | Makes the extra install assets the web app manifest points at: app/ui/assets/icon-monochrome.png 512px, white silhouette on transparent (Android… | [BROWSER-APP](BROWSER-APP.md) |
| [pwa-audit.js](../scripts/dev/pwa-audit.js) | A Lighthouse-style self-check for the installable web app | [BROWSER-APP](BROWSER-APP.md) |
| [relay-key.js](../scripts/dev/relay-key.js) | Make a key for a tribe's permanent link (server/relaylink.js), for a cloud server whose disk may be wiped |  |
| [release.js](../scripts/dev/release.js) | npm run dev:release — get a release ready, without pushing anything | [UPDATES](UPDATES.md) |
| [reset.js](../scripts/dev/reset.js) | npm run dev:reset — clean out dev and test leftovers |  |
| [seed.js](../scripts/dev/seed.js) | npm run dev:seed — a realistic tribe to click around in, on a throwaway folder |  |
| [shots.py](../scripts/dev/shots.py) | npm run dev:shots — regenerate every screenshot the README, the website and the docs use, keeping only real changes | [WEBSITE](WEBSITE.md) |
| [showcase-thumbs.py](../scripts/dev/showcase-thumbs.py) | Thumbnails for the website's gallery (site/index.html #gallery): genuine renders of what TribeCode makes, written as WebP to site/assets/showcase/… |  |
| [site-art.js](../scripts/dev/site-art.js) | Placeholder pictures for the website templates (templates/sites/&lt;id&gt;/img/\*.svg) |  |
| [site-curated.js](../scripts/dev/site-curated.js) | The website templates the gallery offers (site-templates2) |  |
| [site-demos.py](../scripts/dev/site-demos.py) | Render the website's creator demos (site/assets/create/) from the real code, so the site shows exactly what the app makes |  |
| [site-facts.js](../scripts/dev/site-facts.js) | One source for every number the website and the README quote | [CLAIMS](CLAIMS.md) |
| [site-gallery.py](../scripts/dev/site-gallery.py) | The website template gallery: app/ui/sitetpl/{catalog.json, &lt;id&gt;.json, thumbs/&lt;id&gt;.webp} |  |
| [site-icons.js](../scripts/dev/site-icons.js) | The website's app mocks use the app's own line icons (app/ui/icons.js), so the site and the app never drift |  |
| [site-links.py](../scripts/dev/site-links.py) | Checks every link and button on the website (site/) the way Pages serves it: site/ at the root and app/ui at /app/ |  |
| [site-quick.js](../scripts/dev/site-quick.js) | The website's Learn page (site/learn.html) shows the same quick guides the app does (templates/quickguides.json), so the site, the app and Flint… |  |
| [site-sheet.py](../scripts/dev/site-sheet.py) | A contact sheet of the website templates the gallery offers, to look at them side by side |  |
| [site-thumbs.js](../scripts/dev/site-thumbs.js) | Gallery thumbnails for the website templates: renders each templates/sites/&lt;id&gt; into a temp folder (the same copy a project gets), serves it, and… |  |
| [site-toolbox.js](../scripts/dev/site-toolbox.js) | The website's "free toolbox" page (site/toolbox.html) shows the same tools the app's Workshop › Studios lists (templates/studios.json), so the site… |  |
| [site-variety.js](../scripts/dev/site-variety.js) | How alike are the website templates? |  |
| [sitefx-thumbs.py](../scripts/dev/sitefx-thumbs.py) | The picker thumbnails of the website designer's moving backgrounds |  |
| [stamp-ui.js](../scripts/dev/stamp-ui.js) | every script and stylesheet the app page loads carries the app's version (x.js?v=0.41.1), so a new version never reuses an old cached copy (the… |  |
| [starters.js](../scripts/dev/starters.js) | App and game starters. Each starter is a folder in app/ui/starters/&lt;id&gt;/ with: STARTER.json the source of truth: title, kind, summary, the source… | [STARTERS](STARTERS.md) |
| [tasks-shots.py](../scripts/dev/tasks-shots.py) | Screenshots of the Tasks page for a design pass: empty, List, Board and a 390px phone, seeded with a mixed board (an offer waiting on you, one… |  |
| [test-batch.js](../scripts/dev/test-batch.js) | Run the npm test chain in batches, without stopping at the first failure | [BATCH-TESTING](BATCH-TESTING.md) |
| [test.js](../scripts/dev/test.js) | npm run dev:test — the whole `npm test` suite, in parallel | [TEST-REPORT](TEST-REPORT.md) |
| [toolbox-shots.py](../scripts/dev/toolbox-shots.py) | Web sizes of the real tool screenshots listed in templates/studio-shots.json | [SCREENSHOT-PERMISSIONS](SCREENSHOT-PERMISSIONS.md) |
| [trending-check.js](../scripts/dev/trending-check.js) | Validates templates/trending.json (the "Trending on GitHub" feed) before a daily job commits it |  |
| [try-app-builds.js](../scripts/dev/try-app-builds.js) | Builds and opens, on GitHub, the apps that TribeCode makes for people (Publish &gt; Android app, Computer app, iPhone app) | [PUBLISH](PUBLISH.md) |
| [vapid-keys.js](../scripts/dev/vapid-keys.js) | Prints a fresh Web Push (VAPID) key pair as environment variables for hosts whose files get wiped (Render's free plan): set both on the service and… |  |

749 files.
