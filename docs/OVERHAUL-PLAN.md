# TribeCode overhaul: study plan

Status: **building Stage 0 (launch week)**, approved by Campton 2026-12-06; stages 1 to 6 wait · Written 2026-12-06 on `session-app-copy` (v0.52.0) · Stages 1 to 6 are not built, and nothing gets deleted or rewritten until Campton says yes. §4 (the Test version becomes the real app) is carried by [TEST-TO-REAL-APP.md](TEST-TO-REAL-APP.md).

Covers: a fresh read of the whole codebase, how to segment it, an honest answer on Rust, a clutter list, the modes of TribeCode (Code, Studio, Guest, the Admin panel), local-first sign-in, where TribeCode Test goes, and features that are missing.

## The ask

Campton, 2026-12-06, in full:

> "Overall, we should keep a lightweight version of Code and assess the desktop features, allow everything to work in the desktop, alert the user of cookies, the cryptographic sort of sign-in, and then optimum sign-ins that we could choose under your recommendation. I think GitHub would be a solid one to start with because that's where repos go in and out of and connect people to each other. So people could have browser sessions with a quiet locally running server, as well as baking that into our overall philosophy, direct connection, you own your own files, and then we only have cloud where necessary. And then think this out with Fable, deep research pen, polish, suggest features that I'm missing. Think about it like an elite software engineer, and then segment our code, assess if we need to rewrite in Rust, refresh the entire analysis of the code base, and then clear all the clutter and give me solid modes of tribe code to work with the admin panel and stoked in features. And then also everything that we have with tribe code test baked in somewhere with all of the elite features, again, assessed with Fable and then built out."

Added the same day, 2026-12-06 (project chat):

> "Yep, merge, and let's batch all of our testing so that we don't have to build an exe every time. So let's do that nightly or something as changes go through. Whatever you think necessary for our development this week. It's launch week, so let's prepare that for Claude Code. And do a radical fable assessment of features and things that I should do to make the internet know its promises and truths. Number 1."

(Batched testing and nightly builds are handled in the release thread, not here.)

## What it's for

TribeCode grew very fast: 132 releases in about a month. Everything works, but everything is also always on. The app loads every feature at once, there are a dozen ways to sign in, and the newest and best work (session links, the Messages window, Tribe ID, desk pets) lives in a side lane called Test. This plan turns that into a small, fast core with clear modes on top, one honest sign-in, and a repo a new person or agent can find their way around.

## The short version

0. **Launch week comes first (§0).** Make every promise checkable by a stranger, fix the four places where a promise is not yet fully true, and give Claude Code users a one-line way in. The big overhaul (stages 2 to 6) starts after launch.
1. **Do not rewrite in Rust.** The problem is shape, not language. Fix the shape in the code we have, grow Rust only inside the desktop shell where it pays, and look again once the core is small.
2. **One feature list drives everything.** Today `index.html` loads 340 scripts and 230 stylesheets (13.5 MB) on every open. A single manifest that says "this feature, these files, these modes" makes a light Code mode real instead of hidden-with-CSS.
3. **Four ways to open TribeCode:** Code (light), Studio (everything), Guest (a friend's link, which is where TribeCode Test lands), and the Admin panel (one place for the person who runs the tribe).
4. **One sign-in:** your Tribe ID (a key made on your device) proves who you are, a plain cookie keeps you signed in, GitHub is the first "sign in with", and a short honest notice says what is stored. No hosted TribeCode account server.
5. **A quiet server:** the desktop app keeps a small server running in the tray, listening only on this computer until you choose to share.
6. **Clear about 96 MB of clutter** (old test screenshots), archive about 40 finished docs, and replace the 15,600-character test line with a small runner.

---

## 0. Launch week: promises and truths (number 1)

The goal: the internet should be able to **check** TribeCode's promises, not just read them. Most tools say "local-first" and "private". Almost none hand you the test that proves it. That is the launch story, and it fits "honest claims" in the philosophy.

### The promises, checked against the code today

| Promise | True today? | Evidence | What makes it provable |
|---|---|---|---|
| **Free and open source, no lock-in** | Yes | MIT; zero npm dependencies on the server and in the app | A test that fails if a dependency is ever added |
| **Your files are yours: plain files in one folder** | Yes | Everything is Markdown, JSON and git in the tribe folder; nothing is in a format only TribeCode reads | A test that makes a tribe, then reads every file with plain tools |
| **No TribeCode cloud, no account needed** | Yes | There is no TribeCode server. Password accounts exist but are switched off | Say it with the list of what *is* contacted (below) |
| **No telemetry, no tracking, no ads** | Yes as far as found, **not yet proven by a test** | No analytics code found | A test that opens the app, uses it, and fails if the browser or the server contacts any address it should not |
| **Works with no AI** | Yes | Flint understands about 220 actions with no model; tests exist | Already in the claims ledger |
| **Any AI you like, never your subscription sign-in** | Yes | Agents join over MCP with their own key; no Claude sign-in is handled | Already decided and documented |
| **Humans decide, agents do** | Yes | Approval cards, permission table, activity log | Already tested |
| **"Direct connection"** | **Partly. Do not claim "peer to peer".** | Friends connect to the host's computer, never to ours. That is true and worth saying. But it is a star around the host, and with a Cloudflare quick link, Cloudflare can read the traffic | Say exactly: "Your friends connect to your computer, not to ours." Label each kind of link with who can see it. True peer-to-peer is Stage 6 |
| **"Cloud only where needed"** | True, **but not written down in one place** | Calls ask a Google server for each person's address (standard for calls, but it is a third party). The free Render server sees everything on it. Picture search reaches Openverse and Wikimedia when used | Publish the "What leaves this computer" table (§5) in the app and on the site |
| **Safe by default** | **Three gaps** | (1) Welcome back lets anyone who types an earlier guest's name become them. (2) The server listens on every network address, not only this computer. (3) Installers are unsigned, so Windows and Mac warn on first open | Fix 1 this week. Fix 2 this week if the tests stay green, else right after. 3 is an owner task that needs accounts and some money |

Also stale: the claims ledger (`docs/CLAIMS.md`) was last checked at v0.38 and the app is v0.52. The privacy and terms pages still say "draft".

### What to build this week (small, in this order)

1. **Close the welcome-back hole.** Welcome back was made for a friend returning after the link changed, and a new link is a new address, so their browser has no cookie and no Tribe ID to show. Proof from the device cannot cover that case until links stop changing (§6). So for now: a returning friend with device proof walks straight in; one without it waits for the host (or any admin) to press OK on "Jen is back on a new device". **Open for Campton:** that adds one tap for the host each time a friend returns after a restart. The alternative is a short personal come-back code each guest is shown once.
2. **Fix the words.** Everywhere the site, README or app says or implies "direct" or "peer to peer": use "Your friends connect to your computer, not to ours." Each link type gets one honest line (private network; a link through Tailscale; a quick link Cloudflare can see into).
3. **`npm run prove`: the promises as tests.** One command, about eight short tests, each named after a promise: no outside contact, files are plain, works offline, works with no AI, no dependency, no secret in an address or a log, a guest cannot become someone else, everything can be exported. It prints a plain scorecard.
4. **A Proof page** at tribecode.org/proof and in the app's Help: each promise, one sentence, the test that proves it, and "check it yourself" with the one command. Plus the "What leaves this computer" table. The same facts in `SECURITY.md`.
5. **Rerun the claims ledger** for v0.52 and fix or reword anything that fails. Take "draft" off privacy and terms once Campton has read them.
6. **For Claude Code users, a one-line way in** (next section).
7. **Listen on this computer only** until sharing is turned on. Do it this week only if the invite and phone tests still pass; otherwise it is the first thing after launch.

Not this week: the manifest, the route table, new sign-in, the tray, modes. Those are real work and launch week is the wrong time to move foundations.

### Ready for Claude Code

What exists: an MCP server with tools for chat, tasks, files, approvals and more; "Invite your agent" that hands Claude Code one `claude mcp add` line; an OAuth sign-in for apps that sign in; a learning pack so Claude knows TribeCode; hooks notes in `docs/CLAUDE-HOOKS.md`.

What is missing for a Claude Code user who has never heard of TribeCode:

| Gap | Fix | Size |
|---|---|---|
| The README opens with the whole product. A Claude Code user needs 60 seconds | A "You use Claude Code?" block at the very top: three steps, one picture | Small |
| Starting from source needs a clone | **`npx tribecode`**: starts the server, opens the app, prints the invite link and the `claude mcp add` line. The server has zero dependencies, so the package is just the repo's files. Publishing to npm is a public step, so it is Campton's call | Small |
| Joining a tribe from inside Claude Code takes copy and paste | **A Claude Code plugin** in this repo: the MCP connection, a few slash commands (join a tribe, what is my tribe doing, hand off my work, ask for an OK) and the hooks. Then it is one install line inside Claude Code. Check the plugin format against the current Claude Code docs before building | Medium |
| "What does my Claude do in a tribe?" | A two-minute recording of the real thing: two people, two Claudes, one project, one approval | Campton records; the demo tribe is ready |
| Trust | The Proof page, linked from the first screen of the README | Above |

### What Campton does (only a person can)

1. Read and approve the privacy and terms pages.
2. Register the TribeCode GitHub App (five minutes) so "Connect GitHub" is one click.
3. Decide on publishing `npx tribecode` to npm.
4. Start code signing (Windows and Mac). It will not be done by launch day; the download page should say plainly why the first open shows a warning and how to check the download.
5. Record the two-minute demo.
6. Post. Suggested order: the Claude Code community first (the plugin and the proof page are the hook), then Show HN with the title built on the proof ("…and here is the test that proves it"), then X. Drafts can be written in this project; posting is Campton's.

### The radical part, in one line

Ship the proof with the promise. A stranger runs one command and sees eight promises pass on their own computer. That is something a cloud product cannot copy.

---

## 1. The codebase as it is (measured 2026-12-06)

| Area | Files | Lines | Note |
|---|---|---|---|
| `server/` | 202 | 44,576 | Plain Node, zero npm dependencies. Lines are very long, so it reads like 80-90k. |
| `app/ui/` | 1,325 | 145,584 | 341 JS files (103k lines), 227 CSS, 16 pages. Plain browser JS, no framework. |
| `app/test/` | 434 | 101,709 | 333 Python Playwright tests and 79 Node tests. |
| `app/src-tauri/` | 19 | 668 | The desktop shell. `main.rs` is 453 lines and only starts and stops the server. |
| `scripts/` | 164 | 15,535 | 19 npm scripts. |
| `site/`, `templates/`, `promo/` | 527 | ~55,000 | Website, starters, ads. |
| `docs/` | 790 | 20,238 | 107 MB, of which 104 MB is screenshots. |

### What is strong (keep it)

- **Zero dependencies** on the server and in the browser. Nothing to audit, nothing to break on install.
- **Careful process handling.** Every program TribeCode starts (git, tunnels, checks) is launched with an argument list, never a pasted command string.
- **Sound basics:** request size limits, rate limits, a storage helper that writes safely (`server/store.js`), keys stored only as hashes, a checksum check before the tunnel helper is ever run.
- **No dead files.** Every server module and every UI file is used by something. The weight is whole features, not leftovers.
- **Tests exist for nearly everything**, and the design rules are written down and followed.

### What an elite engineer would flag

**Server**

- `server/index.js` is 2,217 lines and wires 176 modules by hand. There is no route table: about 900 lines of `if` chains decide where a request goes. Nobody can list the endpoints (estimate: 800 to 1,000).
- **70 modules write files on their own** (157 direct writes) next to the good storage helper. 91 different JSON files under `.tribe/`, rewritten whole on each change, with no version numbers and no locking, in a folder that git and the person's own editor also write to.
- **1,138 blocking disk calls** against 6 non-blocking ones. Every request waits on the disk.
- **It listens on every network address by default** (`0.0.0.0`) and tells "is this the host's own computer" by reading headers. That is careful code doing a job the network setting should do.
- Every answer allows any website to read it (`Access-Control-Allow-Origin: *`). That is only safe because sign-in rides in a header today. It becomes unsafe the day a cookie signs requests, so the two must change together (see §5).
- Keys still travel in addresses: `?token=` on the live connection and on media, and `/m/<key>/` phone links.
- `TRIBE_TEST` appears 39 times in production code, and about 150 `TRIBE_*` switches exist.

**Sign-in**

- **12 separate ways to get signed in** (invite code, tribe link, guest pass, phone link, QR code, welcome back, four providers, passwords, email links, passkeys, agent sign-in), **3 kinds of token** and **7 credential files**. Four of those ways all solve "same person, new device".
- **Welcome back trusts a typed name.** On a test link, anyone who types an earlier guest's name becomes that guest (limited to 5 tries a minute). This is the one real hole found, and Tribe ID fixes it.
- **Tribe ID does not sign anyone in yet.** It signs a proof and direct messages, and its key is stored as exportable.
- Two key systems (Tribe ID, and a second key for message encryption) and two unrelated GitHub connections (one for sign-in that needs a secret per host, one for repos that does not).

**App**

- **Everything loads at once:** 340 scripts and 230 stylesheets, 13.5 MB, 571 requests, 326 of them blocking. The two language files alone are 1.8 MB. The offline cache pre-loads 654 files (19.7 MB).
- **No lazy loading and no feature list.** `index.html` and `sw.js` are both kept by hand. The only "light" view today (`?embed=try`) loads all 13.5 MB and hides most of it with CSS.
- **The same job done several times:** at least 20 first-run, welcome and tour modules; 5 people panels; 4 chat surfaces; 5 home screens; 6 board-like screens; 4 generations of the office; 3 agent dashboards; 3 website systems on the server.
- **257 or so storage keys** with no single wrapper (47 files have their own helper).
- **The code view is a plain text box.** No highlighting while typing, no search inside files, no find and replace, no tabs, no terminal.

**Desktop**

- No tray icon and no background mode: closing the window stops the server. "Open at login" passes `--minimized`, which nothing reads.
- The server ships as a copy of Node with the code injected (about 93 MB for a trivial program in public benchmarks).

**Repo**

- 96 MB of test screenshots are committed. `DOCS-INDEX.md` is missing 67 of 145 docs. Three of the four handoff docs are stale (`HANDOFF.md` still says v0.31). `npm test` is one 15,606-character line that stops at the first failure and cannot run a subset. No workflow runs on pull requests.

---

## 2. Segmenting the code

### The rule

One **feature manifest** (`app/features.json`, with a small script that builds `index.html`'s tags and the `sw.js` list from it). Each feature says: its name, its UI files, its server module, the sidebar places it adds, and which modes include it. The sidebar registry that already exists (`DEST` in `app/ui/shell.js`, about 55 places) becomes the reader of that manifest. The server gets the matching thing: a **route table** where each module registers its own routes, so `index.js` shrinks to start-up.

Three rings:

| Ring | What is in it | Loaded |
|---|---|---|
| **Core** | start-up, router, storage, sign-in, people and roles, chat and messages, calls, notifications, projects, files, code, versions, tasks, your agent, Flint's basics, settings, sharing | Always |
| **Studio packs** | docs, sheets, slides, whiteboard; website designer; design canvas; App Creator and Motion Studio; office and pets; Work, company and market; tours and demo; phone hosting | Only when opened, or when the mode includes them |
| **Edge** | payments, cloud hosting, accounts with passwords | Off unless switched on (as today) |

### Server: 13 domains

| Domain | Modules | Lines | Ring | Verdict |
|---|---|---|---|---|
| Core HTTP and storage | 15 | 3,174 | Core | Split `index.js`; one writer |
| Identity, sign-in, roles | 18 | 4,002 | Core | Merge to one sign-in (§5) |
| Chat, DMs, voice, calls | 18 | 4,162 | Core | Merge the two channel stores; captures become a pack |
| Projects, repo, sync, docs, preview | 23 | 5,857 | Core | The heart. Three overlapping repo models to reconcile |
| Agents and MCP | 21 | 4,673 | Core | What makes TribeCode different. Merge the small MCP shims |
| Flint | 11 | 1,814 | Core (basics) | Most of Flint lives in the browser |
| Website, design, canvas, creators | 24 | 5,837 | Pack | Three site systems: retire `sitegen.js` |
| Tasks, board, planning | 15 | 3,182 | Core (tasks) + pack | Board, lanes, requests and suggestions overlap |
| Work, company, market | 21 | 4,751 | Pack | Nearly a separate product. Off by default |
| Hosting, sharing, copies | 18 | 3,286 | Core (sharing) | About six "copy of the tribe" tools to merge |
| Notifications, presence, home | 12 | 2,913 | Core | Dashboards become a pack |
| Payments | 2 | 426 | Edge | As is |
| Onboarding and demo | 4 | 499 | Pack | As is |

After this, the always-on server core is roughly 20,000 lines instead of 44,576.

### App: what Code mode loads

| Domain | Files | Size | In Code mode |
|---|---|---|---|
| Shell, router, core | 54 | 1,100 KB | About 15 files; the five home screens merge into one |
| Chat, messages, calls, people | 30 | 702 KB | Yes, with one chat surface and one people panel |
| Projects, files, code, preview | 42 | 1,110 KB | Code, repo, versions, files, preview, the free AI bridge, GitHub |
| Tasks and requests | 12 | 304 KB | Tasks and requests only |
| Your AI and agents | 26 | 575 KB | Invite your agent, your private thread, connect an AI |
| Flint | 27 | 967 KB | Five files (chat, understanding, local actions, commands, memory) |
| Sign-in and settings | 23 | 516 KB | Yes |
| Languages | 2 | 1,807 KB | One language at a time |
| Session and messages | 7 | 151 KB | Messages window, Tribe ID, catalog |
| Everything else (docs suite, designers, creators, office, Work, tours, demo, phone hosting) | 98 | about 4,000 KB | No. Loaded when opened in Studio |

Target for Code mode: **under 1.5 MB and under 40 requests at start**, from 13.5 MB and 571.

---

## 3. Rust: the honest answer

**Not now, and never all of it.**

Why not:

- The server is not slow because of Node. It is hard to change because of one giant wiring file, no route table, 70 writers and 12 sign-in paths. A rewrite in any language would copy those problems or stall for months.
- About 30,000 of the 44,576 server lines are text-shaping feature logic (templates, prompts, catalogs). Rust buys nothing there.
- The co-editing engine (`ot.js`) is shared byte for byte with the browser. A Rust copy means two versions to keep equal.
- The Rust side can only be compiled in CI today. A Rust-first codebase slows every change Campton's agents make.

Where Rust does pay, and already has a home (`app/src-tauri`):

| Job | Why Rust | When |
|---|---|---|
| Tray icon, close-to-tray, the quiet server, start at login | It is the desktop shell's job and the plugins exist | Stage 4 |
| Looking after helper programs (server, tunnel, Claude helper) | Kill-trees and timeouts are reliable there; `main.rs` half does it | Stage 4 |
| Keeping secrets in the system's own vault | Windows Credential Manager, macOS Keychain | Stage 4 |
| Direct connections between computers | iroh (Rust, 1.0 since June 2026) dials a computer by its key, punches through home routers, and falls back to a relay that cannot read the traffic | Stage 6, prototype first |
| Watching folders | Node's watcher is unreliable on Linux | Stage 6, if needed |

**Checkpoint after Stage 2.** Once the core is one route table, one writer and about 20,000 lines, moving the HTTP, sign-in and storage layer into the Rust shell becomes a contained project that also removes the 93 MB Node runtime from the installer. Decide then, with numbers, not now on a hunch.

This matches CAMPTON_PHILOSOPHY §8: Lens is Tauri + Rust for the OS, web for the surfaces. TribeCode gets the same split.

---

## 4. Modes

A naming note first. "Mode" already means several things in the code (Beginner / Intermediate / Advanced, Simple | Advanced, phone app mode, solo mode), and `docs/ONLINE-MODES.md` says a person should never have to understand a mode. So: the existing Beginner / Intermediate / Advanced becomes **Level**, and "mode" means only the four below. A person never picks from a mode menu on first run; each mode is simply how you got in.

| Mode | Who it is for | How you get in | What loads |
|---|---|---|---|
| **Code** | You and a few friends building one thing | Default in a browser, and a "Code" switch on desktop | Core only: projects, files, code, preview, chat and Messages, calls, tasks, your agent, Flint |
| **Studio** | Everything TribeCode can do | Default in the desktop app | Core, plus every pack, each loaded when first opened |
| **Guest** | A friend with a link, no install, no account | A session or test link | The shared app or project, chat, calls, "bring your AI", the session bar |
| **Admin** | Whoever runs the tribe | One place in the bottom-left strip, hosts and admins only | The Admin panel |

The **desk pet** stays what it is: a small window, not a mode.

**Everything works on desktop.** Studio is the full set. The few things the desktop lacks today get added: an offline outbox (the browser has one through its service worker, desktop does not), and the tray. The few things only the desktop can do (hosting, picking a folder, the pet window) are named plainly in the browser instead of hidden.

### Code mode: what it needs that is missing

1. A real editor. Recommendation: CodeMirror 6, kept as one vendored file in the repo and loaded only when a file is opened. It is MIT, and it is the "add a dependency only when it removes more than it adds" case: writing our own is months. **This bends the no-dependency rule, so it is Campton's call.**
2. Search inside files, find and replace, and tabs.
3. A side-by-side diff and a "save with a note" view.
4. A run panel: the project's check, build and dev-server output beside the file. A full terminal comes later, behind a host-only switch, because it runs anything.
5. A dock that keeps chat and your agent beside the code (`sidechat.js` and `msgwin.js` already are the parts).

### Admin panel: one place, gathered from eleven

Today admin controls sit in 59 files. The panel gathers them, it does not copy them (each section moves, per "one way to do each thing"):

- **People:** members, roles, the permission table, who is waiting.
- **Links:** every invite, session and test link, with time left and End.
- **Sign-in:** which ways are on, devices and sessions with Sign out, the cookie notice text.
- **Sharing:** where the tribe is reachable, the tunnel or direct link, the server log.
- **Safety:** moderation, the word filter, and an **activity log you can actually read** (the data exists in `.tribe/audit.jsonl`; there is no viewer).
- **Health:** version, storage used, backups, "check everything" and restart.
- **Sessions:** the session panel's host controls.
- **Money:** plan and payments, hidden while payments are off.

### Where TribeCode Test goes

Everything from Test and the UCPS session becomes regular product:

| Test feature | Lands in | Work needed |
|---|---|---|
| Session links (`scripts/session-link.js`, bat files) | Guest mode + Sharing › Session link | Start and end from the app, not a script. A session becomes per-tribe state, not a server-wide switch (`TRIBE_TEST_TRIBE`) |
| Session panel and bar | Admin › Sessions (host), Guest mode (bar) | Already general |
| Welcome back | Sign-in | Prove it with Tribe ID, not a typed name |
| Catalog of shared pictures and links | Core chat | Already general |
| Brains folder and brain pictures | Your agent settings | Needs a screen; today it is a start-up flag |
| The host's Claude helper | A managed helper the desktop shell starts and stops | Today an outside script |
| Messages window, Tribe ID | Core | Already general |
| Desk pets | Studio pack + its own window | Nova and Lumina become sample pets, not built-in defaults |
| `tribecode.org/ucps` and `site/ucps` | Named links for any tribe | Remove the UCPS-only page; keep the mechanism |
| The link changing on every restart | Stable addresses (§6) | Tailscale Funnel now, direct connection later |
| NEXT-REFRESH-PLAN batches (phone shell, parity, living brain, agent identity, logins, one desktop folder) | Folded into Stages 3 and 5 | Batch 5 (cookie sign-in) is §5 of this plan |

On Campton's PC the lanes shrink from four (Stable, Working, Test, UCPS Session) to two: **Release** and **Dev**. A test tribe or a session is just something you start from inside either.

---

## 5. Sign-in, local first

### The principle (to add to CAMPTON_PHILOSOPHY and DESIGN-PHILOSOPHY §13)

> **Direct by default. Your files stay yours. Cloud only where it is needed, and we say where.**

The complete list of where anything outside the two computers is involved, to publish in the app as "What leaves this computer":

| Thing | Why it cannot be local | What it sees |
|---|---|---|
| tribecode.org pages and friend-link redirects | A link has to open somewhere | Nothing: the address after `#` never leaves the browser |
| A relay, only when two computers cannot reach each other directly | Home routers block incoming connections | With a direct-connection relay: scrambled traffic only. With a Cloudflare quick tunnel: Cloudflare can see traffic, and we say so |
| GitHub | It is where the project's code lives, by the person's choice | The code and whatever the person sends there |
| Phone notifications | Phones only accept pushes from Apple and Google | A short encrypted message |
| Updates | New versions come from GitHub releases | A download |

No TribeCode account server. `SECURITY.md` says "There is no TribeCode server", and this plan keeps that true.

### The design

**1. Who you are: your Tribe ID.** A key pair made on your device (it exists today: `tc:z6Mk…`). Changes:

- Made non-exportable by default, so a script in the page cannot copy it. A backup is something you ask for: a recovery file or approving a second device.
- One key system. Message encryption derives from the same identity instead of a second, unrelated key.

**2. Proving it: a signed challenge.** The server sends a one-time random value; your device signs it together with the tribe and the address it is talking to; the server checks the signature against the public key it already has for you. No password, nothing reusable crosses the network, and a copied link is worth nothing. This replaces:

- welcome back by typed name,
- phone links with the key in the address (`/m/<key>/`),
- the QR and 8-character code for a new device (it becomes "approve this device from one you already use"),
- `?token=` on the live connection (a one-time ticket instead).

Invite links stay, because joining for the first time needs one. Agent keys stay, because agents are not browsers.

**3. Staying signed in: one plain cookie.** After the proof, the server sets one cookie holding a random session number, not your key. It is unreadable by scripts (`HttpOnly`), never sent to other sites (`SameSite=Strict`), and listed in Settings › Devices with Sign out per device. Because a cookie will now sign requests, three things change in the same stage: only TribeCode's own pages may call the server (no more "any website"), every change checks where it came from, and the server listens only on this computer unless sharing is on.

**4. Telling people: a notice, not a wall.** A cookie that keeps you signed in is "strictly necessary" under UK and EU rules, so no consent click is required, but regulators call clear information good practice, and it fits "honest claims". So, on first open in a browser, one quiet line at the bottom:

> TribeCode keeps one cookie on this device so you stay signed in. Nothing is tracked. **What's stored** · **OK**

"What's stored" opens a page listing the cookie and everything kept in the browser, with "Forget this device". The website (tribecode.org) gets the same line. If analytics or ads were ever added, that would need real consent; the philosophy already forbids both.

**5. Sign in with GitHub, first.** Agreed with Campton's pick: it is where the code goes in and out, and it connects people. How, with no cloud:

- One registered **GitHub App** named TribeCode (GitHub now prefers Apps over OAuth apps: narrower permissions, tokens that expire in 8 hours and refresh). Its public id ships in `config/github-client-id`. **Registering it is a five-minute job only Campton can do.**
- The **device flow**: TribeCode shows a short code, you type it at github.com, done. It is the only GitHub flow that needs no secret, and a secret cannot be shipped inside an app people download. GitHub's normal web flow needs a secret even with its newer protections, so it would force a hosted server. The device flow already exists in `server/github-auth.js`.
- **One GitHub connection instead of two.** The same sign-in tells TribeCode who you are (name, picture) and, if you allow it, lets it send to your repos. The older per-host provider path is retired for GitHub.
- **A friend joining a host** signs in the same way: the host's computer shows the code, the friend approves at github.com, the host reads only the name and picture and throws the token away.
- **A proof anyone can check:** your Tribe ID posted on your GitHub profile ties the two together, so friends see "Verified on GitHub" without trusting any server of ours.

**6. What comes after GitHub (recommendation, in order):**

| Option | Verdict |
|---|---|
| Tribe ID alone | Always works, no GitHub needed. This is "works with no cloud" |
| GitHub | First provider, as above |
| Passkeys (fingerprint, face, security key) | Second. Already built in `auth3.js`. Best as "unlock on this device" |
| Sign in with ChatGPT | Third, for bringing a ChatGPT brain without keys. Needs registration with OpenAI; already an open decision |
| Google, Discord, Apple | Not now. Each needs a secret, so each needs a hosted server. Keep the code behind its switch |
| Passwords, email links | Stay off (`TRIBE_ACCOUNTS`). Only for a hosted tribe |
| Claude subscription sign-in | No. Already decided: the person's own Claude Code is the allowed path |

### Browser sessions on a quiet local server

- The desktop app keeps the server running in the **tray** when the window closes. One menu: Open TribeCode, Open in browser, Sharing on or off, Quit.
- **"Open in browser"** opens `http://localhost:4747` already signed in (a one-time code passed once, then the cookie).
- **Start at login** starts in the tray, silently (the `--minimized` flag finally does something).
- The server listens **only on this computer** by default. Turning on sharing opens it to the home network or a link, and the tray icon shows that it is open.

---

## 6. Direct connection

Today every friend talks to the host's computer (a star). The only truly direct paths are the same home network, a Tailscale network, and call audio and video. A Cloudflare quick tunnel changes its address on every restart (the LINK.txt problem) and Cloudflare can read what passes.

Plan, in order of certainty:

1. **Now:** make Tailscale Funnel the recommended link. It is stable across restarts and the encryption ends on the host's own computer. The quick tunnel stays as the zero-setup fallback, labelled honestly.
2. **Prototype (Stage 6):** iroh inside the desktop shell, for desktop-to-desktop. A tribe's address becomes the host's key, so **links never change again**; most traffic goes straight between the two computers; the fallback relay cannot read it.
3. **Honest limit:** a friend in a plain browser with no install still needs an ordinary https link, so the Funnel or tunnel stays for Guest mode. Direct connection is for people who have the app.

---

## 7. Clutter to clear

Nothing below is removed until Campton approves. "Safe" means nothing in the repo names it.

| # | Item | Files | Saves | Risk |
|---|---|---|---|---|
| 1 | Screenshots in `docs/screenshots` that nothing names | 190 | 40.8 MB | Safe |
| 2 | Screenshots named only by the test that writes them (stop committing test output; keep the 60 that the README and docs use) | 303 | 54.9 MB | Check that no test compares against one |
| 3 | App fonts from `.otf` to `.woff2`. Done ([FIRST-VISIT.md](FIRST-VISIT.md)); the full fonts are kept in `scripts/fonts/` | 5 | 2.7 MB of app download | Five callers to update |
| 4 | Finished audits, research and reviews moved to `docs/archive/` | about 40 | Clarity | Fix paths in code comments |
| 5 | One handoff doc instead of four (three are stale); fix `AGENTS.md` | 4 | Clarity | Low |
| 6 | `DOCS-INDEX.md` built by a script (67 docs missing today) | 1 | Clarity | Safe |
| 7 | Stale generated reports and `.explore/findings.json` (from v0.5): regenerate or stop tracking | 6 | Small | Code reads the paths |
| 8 | Three scripts nothing names; 13 one-off scripts moved to `scripts/oneoff/` | 16 | Clarity | Low |
| 9 | The `npm test` line replaced by a manifest and a runner (groups, run one, keep going on failure, summary); checks run on pull requests | n/a | The biggest upkeep win | Structural |
| 10 | Unused ad images, three reference pictures, site demo in four formats | about 12 | about 3.5 MB | Check each |
| 11 | Server: retire `sitegen.js`, the old `invite-claude` routes, debug routes in production paths | several | about 1,000 lines | Needs tests green |
| 12 | Doc clusters merged: 12 phone docs, 9 hosting docs, 6 Flint docs, 5 sign-in docs, 8 website docs, 4 session docs | about 45 | Clarity | Slow, do last |

Kept on purpose: `scripts/pages-compat` (old invite links still work through it), `render.yaml` and `Dockerfile` (cloud path), `mobile/`, `Tools/`, `config/`, the duplicate images between the app and the site (they publish separately).

Items 1 and 2 are about 90% of everything removable. Old copies stay in git history; shrinking history itself is a separate, riskier step and is **not** proposed.

And per "cut before you add", merges inside the app (not deletions of features): 20 welcome and tour modules down to one first-run path and one tour; 5 people panels to the Messages window plus one member list; 5 home screens to one; 4 office generations to one; 3 agent dashboards to one.

---

## 8. Features you are missing

Ranked by how much they matter. The first ten are in the stages below; the rest are captured so nothing is lost.

1. **A real code editor**, search in files, tabs, and a run panel (§4).
2. **Links that never change** when the host restarts (§6).
3. **Devices and sessions list** with Sign out per device.
4. **A way back in if you lose a device:** a recovery file for your Tribe ID, or approve from a second device. Today a lost browser is a lost identity.
5. **"Verified on GitHub"** on a person, checked without a TribeCode server.
6. **A quiet tray server** with Open in browser.
7. **A readable activity log** and server log in Admin.
8. **A "What leaves this computer" page** and "What's stored on this device" with Forget this device.
9. **Sessions from the app:** start, end, pick a folder, all without bat files; and Gather all messages (today a bat file on Campton's PC) as a button.
10. **A health check** ("Check everything") that tests storage, the link, the agents and updates, and says what is wrong in plain words.
11. **Each agent in its own copy of the project** (a git worktree), merged only after an OK. Every rival tool now treats this as standard for running several agents at once.
12. **A review screen for agent work:** the diff, the test result and Approve in one place.
13. **Secrets in the system vault** instead of files.
14. **Encrypted backups** you can restore on a new computer in one step.
15. **Storage that can upgrade itself:** version numbers on saved files and a move to one small database for the things that change most (members, sessions, devices).
16. **An offline outbox on desktop**, so messages typed while disconnected send later (the browser has this; desktop does not).
17. **Watch your agents from your phone** with one-tap approve (pushes and approvals exist; the screen does not).
18. **Signed installers** for Windows and Mac (already an owner to-do; it is why first open shows a warning).
19. **A speed budget that is tested:** Code mode under 1.5 MB at start, checked in CI so it cannot creep back.
20. **Per-language loading**, so a person downloads one language, not all.
21. **A terminal**, host-only and off by default.
22. **Named links for any tribe** (`tribecode.org/<name>`), not just UCPS.

---

## 9. Stages

Each stage ends merged and working, with the DESIGN-PHILOSOPHY §14 check run. Version bumps and merges to main are Campton's call each time, because main releases.

| Stage | What | Changes behavior? | Done when |
|---|---|---|---|
| **0. Launch week** | §0: welcome-back fix, honest words, `npm run prove`, the Proof page, claims rerun, the Claude Code way in | Small, safe changes | A stranger can check every promise with one command |
| **1. Clear the clutter** | §7 items 1-9 | No | Repo is about 96 MB lighter, one handoff, a test runner, checks on pull requests |
| **2. Foundations** | Feature manifest and loader; server route table; one file writer; listen on this computer only | No new features; the app gets much faster | Code mode loads under 1.5 MB; `index.js` under 400 lines; every endpoint listed in one generated doc |
| **3. Sign-in** | Tribe ID challenge, session cookie, cookie notice, devices list, recovery, one GitHub connection, welcome back fixed | Yes | 12 ways in become 5: invite, Tribe ID, GitHub, passkey, agent key |
| **4. Quiet server** | Tray, close to tray, Open in browser, start at login, secrets in the system vault, managed helpers | Yes (desktop) | Closing the window keeps friends connected |
| **5. Modes** | Code mode with the editor and run panel; Guest mode with sessions started from the app; the Admin panel; Test folded in | Yes | Two lanes on Campton's PC instead of four; UCPS runs as an ordinary session |
| **6. Direct connection and the Rust checkpoint** | iroh prototype; decide on moving the server core into the shell | Prototype only | A written yes or no, with measurements |

Rough size: Stage 1 is a day. Stages 2 and 3 are the big ones. Stage 2 comes before 3 on purpose, because changing sign-in inside a 2,217-line wiring file is how things break.

---

## Decisions

Decided in this plan (change any of them):

- No full Rust rewrite; Rust grows in the desktop shell (§3).
- "Mode" means Code, Studio, Guest, Admin; the old Beginner / Intermediate / Advanced becomes Level (§4).
- No hosted TribeCode account server (§5).
- GitHub first, through the device flow and one GitHub App (§5).

Decided by Campton, 2026-12-06:

- "Launch week first": Stage 0 now, clean-up and the overhaul after.
- Welcome back on test links: "cache them for now in this isolated test later can be a code or pin". So guests stay remembered as they are today, and a come-back code or PIN comes later. The Proof page lists it under "Not yet".

Built in Stage 0 so far (branch `claude/launch-proof`):

- `npm run prove` and five promise tests in `app/test/prove/` (no tracking, plain files, keys stay secret, works with no AI, no dependencies).
- The first run found the server asking tribecode.org "are you up?" at start-up and every ten minutes. Fixed in `server/site.js`: it asks only once the tribe has a public address.
- The Proof page (`site/proof.html`), linked from every footer, Settings › Legal and `SECURITY.md`.
- `bin/tribecode.js` (`npm run here`): start on a folder, print the Claude Code line and a friend link.
- A Claude Code plugin (`claude-plugin/`, `.claude-plugin/marketplace.json`); passes `claude plugin validate`.
- A Claude Code block at the top of the README.

Still open in Stage 0: rerun the whole claims ledger for v0.52; listen on this computer only until sharing is on; take "draft" off privacy and terms after Campton reads them.

**Open, for Campton:**

0. Go ahead with Stage 0 (launch week) now? Publish `npx tribecode` to npm?
1. Go ahead with Stage 1, including deleting the 493 test screenshots? (Can run beside launch week: it changes no behavior.)
2. May Code mode use CodeMirror, vendored in the repo, as the one exception to "no dependencies"?
3. Register the TribeCode GitHub App (five minutes, only Campton can).
4. Work, company and market: keep in Studio but off by default, or move out to their own product later?
5. Carried over from earlier docs: "Tribe ID" or "Lens ID"; register Sign in with ChatGPT; Tailscale Funnel for a permanent link; code signing.

## Proof

What this plan rests on, and what was not checked:

- Counts come from `wc`, `du`, `git ls-files` and `grep` on `session-app-copy` at `bbd34a4`, by four separate read-throughs (server, app, clutter, sign-in and session docs). Nothing was run: no tests, no server, no build.
- Read on Campton's PC, files only: `Desktop\TribeCode` (Test, Working, Stable, Tools) and `Desktop\UCPS Session`. Nothing there was changed.
- Not verified: the exact number of endpoints; the real installer size (the build folder is empty in a checkout); real start-up time; whether any test compares against a committed screenshot; whether every "living" doc is still true.
- Corrected along the way: the updater key in `tauri.conf.json` is a placeholder on purpose; the release workflow fills it in.

## Sources

- GitHub: [Authorizing OAuth apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) (device flow needs no secret; web flow needs one), [User access tokens for GitHub Apps](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app) (8-hour tokens, refresh, fine-grained permissions), [Best practices](https://docs.github.com/en/enterprise-cloud@latest/apps/oauth-apps/building-oauth-apps/best-practices-for-creating-an-oauth-app) ("GitHub Apps are preferred"; a desktop app "cannot secure your client secret").
- UK ICO: [Rules on cookies and similar technologies](https://ico.org.uk/for-organisations/guide-to-pecr/guidance-on-the-use-of-cookies-and-similar-technologies/what-are-the-rules-on-cookies-and-similar-technologies) (strictly necessary storage needs no consent; clear information is still good practice; the rules cover any storage on the device, not only cookies).
- iroh: [Iroh 1.0: Dial Keys, not IPs](https://iroh.computer/blog/v1) (June 2026; stable protocol; Rust with Node, Python, Swift and Kotlin bindings; runs in browsers through relays).
- Single-file runtimes: [Updated SEA benchmarks](https://notes.billmill.org/dev_blog/2026/02/updated_SEA_benchmarks.html) (Node 93 MB, Bun 57 MB, Deno 72 MB for a trivial program).
- Rival tools: [Best shared workspaces for Claude Code and Codex](https://nimbalyst.com/blog/best-shared-workspaces-for-claude-code-and-codex/) (written by a vendor, used only for the list of what the category expects: separate logins, several agents, shared context, isolated copies per agent, visibility, review, controls).
