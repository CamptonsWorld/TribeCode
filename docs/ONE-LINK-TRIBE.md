# One link, and the tribe is live: study plan

Status: waves 0–2 live; TribeCode Cloud live and released in v0.53.0 (docs/CLOUD-TRIBES.md); later waves planned   ·   Owner thread: [Make TribeCode one-link easy for anyone](https://claude.ai/code/project/chan_01XBU1ug4KM6F4c7JNYcz7m3?thread=cmsg_01XBU1ug4KM6F4c7JNYcz7m3MsbjXE9o57HFnHwD1d6E4h)

## The ask

Campton, 2026-12-11, after the UCPS session ran smoothly on the permanent link:

> "seems to be smoother today, tribecode should be this easy for anyone to use, share a link with their friend, they can
> connect and tirbe is live, works offline seamlessly with optimistic front end and everything how do we achiedve"

## What it's for

Anyone who installs TribeCode, not only Campton with a Claude session watching his PC, should be able to start a tribe,
send one link, and have friends (and their AIs) inside a minute later. The link never changes. When the host's computer
sleeps, or a friend's phone loses signal, everyone keeps working and it all catches up by itself. Today that only works
because of hand-built pieces on CAMPTOP: a keep-alive job, a Tailscale Funnel, a links.json entry, a tribe-specific
GitHub app. This plan turns each of those into product.

## The short answer

Most of the parts already exist (outbox, device copies, `merge3`, cloud save, the session panel, welcome back, Tribe ID,
Invite your agent). Three things are missing, in this order:

1. **A link that never changes and needs nothing installed.** A small TribeCode relay at `tribecode.org` that the host's
   app dials out to. No tunnel, no Tailscale account, no port forwarding. Every tribe gets `<name>.tribecode.org`
   (`tribecode.org/<name>` can keep forwarding to it).
2. **The app comes from the web, the tribe comes from the host.** Serve the ~575 app files from tribecode.org (a CDN)
   as a few bundled files, so the host's home internet only carries tribe data. This is what broke the office view.
3. **One write path that is always optimistic.** Every change (not only chat and tasks) is an operation with a client
   id, applied on the device first, kept in one outbox, and confirmed or merged later. When the host is off, the relay
   holds sealed operations until it is back.

Then make the first five minutes and "bring your AI" match: one link for people and AIs, one address that never moves.

## Research

### What we learned on the live UCPS tribe (2026-12-04 to 2026-12-11)

| What happened | Why | What it teaches |
|---|---|---|
| Cloudflare quick tunnel changed URL on every restart | Quick tunnels are throwaway by design | Links must be ours, not the tunnel's |
| Some of the ~250–574 app files failed through the quick tunnel; the office view broke until a reload | Hundreds of separate requests through a home PC and a tunnel with no uptime promise; one miss breaks a feature | Don't send the app shell through the host. Bundle it and serve it from a CDN |
| Tailscale Funnel (`camptop.tail26b7b1.ts.net`) fixed both | Stable name, real HTTPS, steadier transport | Proof that a stable address is the fix. But each host needs a Tailscale account and CLI, which "anyone" won't have |
| The server was sometimes not running | Started by hand from a `.bat`; nothing restarted it | The host app must run the server as a service that starts at login and restarts itself |
| GitHub sign-in needed a new OAuth App with Device Flow; the repo still names the old one (`Ov23lio0HSXmE0OZe0Xb`) | The id is per app and was set only for the UCPS tribe | Ship one TribeCode-owned client id in `config/github-client-id` so every tribe has it |
| Guests found adding ChatGPT confusing | ChatGPT custom MCP needs Developer mode and a paid plan ([OpenAI help](https://help.openai.com/en/articles/12584461-developer-mode-and-mcp-connectors)), and the address changed with every tunnel | Say the plan requirement up front, keep the address fixed, and give a no-setup path (Flint) as the default |
| The council rule blocked removing a member | `groupstyle` council counting applied to a safety action | The owner can always remove someone. Safety actions never wait for a vote |
| Phones had no route to the personal dashboard | Missing route on mobile | Fixed in the Test copy, still uncommitted; land it |

### What TribeCode already has

| Need | Built | Where |
|---|---|---|
| Stable address (manual) | Share beyond my Wi-Fi tries Tailscale Funnel, then Cloudflare | `docs/HOSTING.md`, `/api/share/public` |
| Named links | `tribecode.org/<name>` from `site/links.json` | `site/s.js`, PR 46 |
| Always-on option | Free cloud on Render with cloud save from members' browsers | `docs/CLOUD.md`, `server/cloudsave.js` |
| Optimistic chat | Clock then tick, outbox, background sync, server drops repeats by client id | `tribe.js`, `sw.js`, `pwa.js` |
| Offline copies and merging | Device copy of what you can see, `merge3`, Keep mine / Keep theirs / Keep both | `docs/COPIES.md`, `copies.js` |
| Status words | One list of states (On this computer, Offline · 3 waiting…) | `docs/ONLINE-MODES.md`, `tribestatus.js` |
| Offline via GitHub | GitHub mailbox, about once a minute | `docs/GITHUB-MAILBOX.md` |
| Joining | Join page, welcome back, remembered sign-in, phone device links | `join.html`, `docs/SESSION-LINKS.md` |
| Bring your AI | Invite your agent: OAuth for claude.ai and ChatGPT, keys for CLIs, Flint as default | `docs/ANY-LLM.md` §4 |

### Options for the stable link

| Option | Anyone can do it? | Link stable? | Works when host is off? | Cost to us |
|---|---|---|---|---|
| Cloudflare quick tunnel (today's fallback) | Yes, needs `cloudflared` | No | No | None |
| Tailscale Funnel (today on CAMPTOP) | Needs a Tailscale account and CLI ([Funnel docs](https://tailscale.com/docs/features/tailscale-funnel)) | Yes | No | None |
| Cloudflare named tunnel per host | Needs a Cloudflare account and a domain | Yes | No | None |
| Render free cloud | Needs a Render account, sleeps, wipes files | Yes | Yes, with a one-minute wake | None |
| **TribeCode relay** (Cloudflare Worker + one Durable Object per tribe, WebSockets with hibernation) | **Yes, nothing to install or sign up for** | **Yes** | **Partly: holds sealed operations until the host is back** | Free tier to start ([Durable Objects free tier](https://developers.cloudflare.com/changelog/2025-04-07-durable-objects-free-tier), [limits](https://developers.cloudflare.com/durable-objects/platform/limits)); a few dollars a month at scale |

The relay is the only row that is both "anyone" and "stable". It also matches the next waves already written in
`docs/ONLINE-MODES.md` ("the link works anywhere by itself" and "stay open, one answer").

## Recommendation

Build the **TribeCode relay** and make it the default, keep Tailscale Funnel and your own server as advanced options,
and move the app shell to the CDN. The tribe's data still lives in the host's folder (local first, unchanged). The relay
only forwards, and keeps sealed operations for a while when the host is away. It never holds a readable copy.

```
friend's browser ──https──▶ campfire.tribecode.org ──(app files from the CDN)
                                  │
                                  ▼  websocket, per tribe
                         relay (Durable Object "campfire")
                                  ▲  outbound websocket, kept open by the host app
                                  │
                         host PC: tribe server + tribe folder
```

## Gaps filled

- **Names.** `<name>.tribecode.org`, picked at create time, checked for clashes, changeable by the owner (old name
  forwards for 30 days). Session links keep working as `tribecode.org/<name>` through `links.json` until the relay is live.
- **Same origin.** App files and API must look like one origin for the service worker, cookies and the MCP OAuth flow,
  and the app calls `/api` from the origin's root, so each tribe needs its own host name: `<name>.tribecode.org`, not a
  path. Found while building wave 2.
- **Who proves they're the host.** The host app registers the name with a key made on first run (the Tribe ID Ed25519
  key already in `server/identity.js`). Only that key can connect as host.
- **Privacy.** Relayed traffic is TLS to the relay and then TLS to the host. Held operations are sealed with the
  tribe's key (as cloud save already does), so the relay can count and forward them but not read them. Say this in one
  line on the Sharing sheet.
- **Host off.** Friends still open the link (shell from the CDN, data from their device copy), see "Offline · Camp's
  computer is asleep", and keep working. Their changes wait on the device and, once wave 3 lands, in the relay.
- **Abuse.** Per-tribe size and rate limits on the relay; tribes unused for 90 days release their name; a report link.
- **Desktop service.** The host app installs the server as a login service (Windows Task Scheduler or service, macOS
  LaunchAgent) with restart on failure and no idle sleep while friends are connected. This replaces the CAMPTOP
  keep-alive script.
- **Phones as hosts.** Unchanged: phones join, they don't host (Termux stays in `MOBILE.md`).
- **AI tiers.** Flint works with no setup and no account. Claude and ChatGPT connect to the fixed address. A guest's
  AI acts only through request cards (unchanged).
- **Reduced motion, design.** No new visual language: the link card, status words and sheets already exist; follow
  `DESIGN-PHILOSOPHY.md` and run its §14 check on each wave.

## Design

### First run (host)

1. Install TribeCode (desktop app). One screen: "Name your tribe". Create.
2. The tribe opens on Messages with the link card already filled: `campfire.tribecode.org`, **Copy link**,
   **Share**, a QR code. No "Where should it live?" question first; it stays one tap away under Sharing and backup.
3. A small line under the card: "Your friends can join while this computer is on. Keep it open all the time" (one
   switch, later waves).

### First run (friend)

1. Opens the link on any device. Join page: name and picture, optional **Sign in with GitHub** (one TribeCode app for
   everyone). Join.
2. Lands in Messages. One banner after their first message: **Get the app** (already built).
3. One quiet card: "Bring your AI? Flint is already here. Or connect Claude or ChatGPT." Never blocks the chat.

### Bring your own AI

| AI | What the friend does | Honest line shown |
|---|---|---|
| Flint | Nothing | Free, built in |
| Claude (claude.ai, Desktop, Code) | Copy one address or one line; signs in with OAuth | Works on any Claude plan that allows custom connectors |
| ChatGPT | Settings › Developer mode › add the address; signs in with OAuth | Needs a paid ChatGPT plan with Developer mode |
| Codex, Gemini CLI, Cursor, others | One line, own key | Works with your own tool |

The address is always `<name>.tribecode.org/mcp`, so a connected AI never breaks when the host restarts.

### Offline and optimistic, one model

Every write is an **operation**: `{ id, kind, target, change, base, by, at }`.

1. Applied to the device copy at once and drawn by the real renderer (as chat does today: clock, then tick).
2. Put in the one outbox (IndexedDB, mirrored for background sync), shared by chat, tasks, docs, votes, members, designs.
3. Sent to the host when reachable, else to the relay, which keeps it sealed until the host returns.
4. The host applies it once (client id), answers with a sequence number, and broadcasts. Everyone's copy moves to that
   sequence.
5. Clashes: text uses the existing OT (`ot.js`), designs use `merge3`, lists merge by id, and only "the same thing
   changed by two people" asks Keep mine / Keep theirs / Keep both.
6. A rejected operation (lost permission, item deleted) is shown in place with one line and Undo, never silently dropped.

## Waves

- [ ] **Wave 0, quick wins (no new infra)**
  - `config/github-client-id` → CamptonsWorld's app (`Ov23liRUvYVALT6SzgkO`) so every tribe has GitHub sign-in.
  - Commit the phone route to the personal dashboard from the Test copy (after the other thread finishes there).
  - The owner and admins can always remove a member: `members.remove` skips council counting for them
    (`SAFETY_CAPS` in `server/groupstyle.js`). Test: `app/test/council_remove_live_test.js`.
  - Shell retries: the service worker tries each app file up to three times when the network drops it or a tunnel
    answers 5xx, and falls back to the cached copy (`fetchTry` in `app/ui/sw.js`; install already retried once).
  - Done when: a fresh tribe offers GitHub sign-in, a council tribe's owner removes someone, a phone reaches the dashboard.
- [x] **Wave 1, the app in a few files** (built 2026-12-11)
  - `server/shellbundle.js` (zero dependencies) joins each run of neighbouring script and stylesheet tags in
    `index.html` into one stylesheet, one script and one defer script, served at content-hashed addresses next to the
    page (also under `/m/<key>/`), gzipped and cacheable for good. The source files stay one IIFE per feature and are
    still edited live: a bundle is rebuilt when one of its files changes, and `index.html`'s ETag follows.
  - Safety: each file is wrapped in try/catch (one file that throws doesn't stop the rest), files with top-level
    `let/const/class` stay unwrapped, a bundle that doesn't parse isn't used, and files that read their own address
    (`i18n.js`, `themes.js`, `framerun.js`) stay separate. `?bundle=0` or `TRIBE_NO_BUNDLE=1` turns it off.
  - Result: a cold load went from 594 requests to 33 (574 tags in `index.html` to 10), no page errors.
    Test: `app/test/shell_bundle_live_test.js` (in CI essentials).
  - Moved to wave 2: serving the bundles from tribecode.org's CDN, because the page and its API must share one origin
    (service worker, cookies, MCP sign-in), which the relay gives us.
  - Later: the service worker still precaches the individual files listed in `SHELL`; switch it to the bundles.
- [ ] **Wave 2, the relay and the permanent link** (relay and host link built 2026-12-11; not deployed yet)
  - [x] `relay/` (Cloudflare Worker + one Durable Object per tribe, WebSocket hibernation): the host's socket, friends'
    sockets, HTTP forwarding with streamed answers (Server-Sent Events work), the name given to the first Ed25519 key
    that signs for it, a calm "this tribe's computer is off or asleep" page (503) when the host is away.
  - [x] `server/relaylink.js`: the tribe server dials out, signs with a key kept in `.tribe/relay.json`, replays each
    request on 127.0.0.1 with `X-Forwarded-For` always set (a relayed request is never local), carries `/ws`,
    reconnects with backoff. `GET/POST/DELETE /api/share/relay`; **Share beyond my Wi-Fi** tries the relay first
    (named after the tribe link's slug) and falls back to Tailscale, then Cloudflare, as soon as the relay can't be
    reached. Once online it is the tribe's public address for invites.
  - [x] Test: `app/test/relay_live_test.js` runs the relay in `wrangler dev`: page and bundles, API not local, join,
    live chat over the socket, a second key refused, off and asleep, back after a restart, Share beyond my Wi-Fi.
    Also checked in Chrome through the relay: join page and app load with no page errors.
  - [x] `.github/workflows/relay.yml`: the test on changes; deploy from main once the Cloudflare secrets exist.
  - [ ] **Deploy** (Campton): a Cloudflare account, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository
    secrets, tribecode.org's DNS on Cloudflare with a proxied `*.tribecode.org` record, then uncomment `routes` in
    `relay/wrangler.toml` and run Actions › Relay.
  - [ ] Sharing sheet: show "Your permanent link" with the name and Change name; desktop service at login with restart
    (replaces the keep-alive script); serve bundles from the CDN edge.
  - Done when: a new install on a second PC gets a working friend link with nothing else installed, and the link
    survives a host restart and a reboot.
- [ ] **Wave 3, one outbox, held by the relay when the host is off**
  - Generalise the chat outbox into the operation model above, one area at a time (tasks, docs, votes, designs).
  - Relay keeps sealed operations (size cap, 7 days) and hands them to the host on reconnect.
  - Done when: two friends chat and edit tasks with the host off for an hour, and everything lands in order on return,
    with no duplicates (test with a killed host and throttled network).
- [ ] **Wave 4, first run and bring-your-AI**
  - Create flow ends on Messages with the link card (no "where should it live" first).
  - Join → Messages → optional AI card; MCP address fixed to the relay; ChatGPT plan line.
  - Done when: someone who has never seen TribeCode starts a tribe and gets a friend and an AI in under five minutes,
    timed on a real PC and a real phone.
- [ ] **Wave 5 (optional), stay open when the host is off**
  - Relay serves recent messages from its sealed store to members with the key, so chat reads work with the host off;
    Free cloud and Your own server stay as the "always on" choices.

## Always on: TribeCode Cloud (building 2026-12-13)

ORION, 2026-12-12: "what if my computer is offline" · "we need a 24 7 version". 2026-12-13: "how do I set up the
tribecode.org/t/TRIBENAMES for everyone in a cloud or a service effortless seamless?" · "give me the link, the steps,
and then what to tell me userbase" · "no i want a cloud where my computer or no ones has to be ON all time time" · "and
how much cost for 10k users".

**The model.** One always-on server, the farm (`server/farm.js`), hosts everyone's tribes. Anyone opens
`tribecode.org/start`, names a tribe and lands in it signed in as its host. Friends use `tribecode.org/t/<name>`, which
the relay forwards to the front door of `https://<name>.tribecode.org`: the join page for somebody new, the app for
people who are in ([SCAN-FIXES.md](SCAN-FIXES.md), section 3).
- The farm holds one relay link per tribe. Idle links cost almost nothing, because the relay hibernates.
- Each tribe's server (`server/index.js`, its own folder and process, cloud mode) starts on the first request or live
  socket and stops after 20 quiet minutes. At most `FARM_MAX_AWAKE` (60) run at once; the quietest one sleeps to make room.
- Starting a tribe: the farm bootstraps it locally and hands back a device link (`/m/<key>/`), so there's no setup code
  and no account. Limits: 5 new tribes per address per hour, `FARM_MAX_TRIBES` in all. Names are reserved like the relay's.
- Single tribes still work: `TRIBE_RELAY_NAME` + `TRIBE_RELAY_KEY` (`scripts/dev/relay-key.js`),
  `deploy/render-always-on.yaml`.
- Deploy: `deploy/vps.sh` (Docker on any Linux server; no domain, no open ports). The relay routes `tribecode.org/t/*`
  and `tribecode.org/start`.
- Test: `app/test/farm_live_test.js`. It covers the start page through the relay, create and sign in as host, taken and
  reserved names, a friend joins, sleep and wake with data kept, farm restart, and `/t/<name>` forwarding.

**Cost at 10k users** (prices read 2026-12-13). Assumptions: about 6 people per tribe (about 1,700 tribes), about 10%
of tribes awake at once, about 160 MB per awake tribe (measured), about 100 GB of files, about 300 MB of traffic per
user per month.
| | Server | Relay (Cloudflare Workers Paid: $5 base, $0.15/M requests, $12.50/M GB-s) | Total / month |
|---|---|---|---|
| VPS, 32–64 GB (e.g. Hetzner CX53 €29.99, 32 GB, 20 TB traffic) | ~$35–70 | ~$50–600 | ~$100–700 |
| Render (4c-32g $350, disk $0.25/GB, Pro $25, bandwidth $0.15/GB) | ~$400 + ~$450 traffic | same | ~$1,000–1,500 |

The relay's range is mostly Durable Object time while tribes are busy. Serving the app files from the CDN edge, instead
of through each tribe's object, is the next saving.

**Next.** Each tribe's GitHub backup off the server; a per-tribe disk quota; a status page; and moving a PC tribe into
the cloud with "Move it there".

## Decisions

- 2026-12-11: Campton chose "Yes, start with quick wins": wave 0 now, then wave 1, then the relay on a free Cloudflare account.
- 2026-12-11: Wave 0 switches `config/github-client-id` to `Ov23liRUvYVALT6SzgkO` (the CamptonsWorld app, Device Flow on).
- 2026-12-11: Links are `<name>.tribecode.org` (a host name per tribe), because the app calls `/api` from its origin's
  root. This needs tribecode.org's DNS on Cloudflare (GitHub Pages keeps serving tribecode.org itself).
- 2026-12-11: **Recommended:** TribeCode relay on Cloudflare under tribecode.org as the default link. **Open**: Campton's OK
  and whose Cloudflare account it runs on (free tier first).
- 2026-12-11: **Open:** may the relay hold sealed operations while the host is off (wave 3), or only forward?
- 2026-12-11: **Open:** ChatGPT path: keep Developer mode with an honest plan line (recommended), or also register
  "Sign in with ChatGPT" (from `HANDOFF-2026-12-06.md` open item 5).
- 2026-12-11: Kept: tribe data stays in the host's folder. The relay never holds a readable copy.

## Proof

Nothing built yet. Each wave adds its Playwright test in `app/test/` and a line in `package.json` `test`, and is checked
on a real PC and phone before it is ticked.
