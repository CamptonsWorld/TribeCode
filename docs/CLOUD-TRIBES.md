# Cloud tribes that sleep: TribeCode Cloud on Cloudflare, no rented server

*Also on this page, further down: [Kept apart](#kept-apart) and [A tribe that lives in the cloud, with the host's PC linked to it](#a-tribe-that-lives-in-the-cloud-with-the-hosts-pc-linked-to-it).*

Status: live, released in v0.53.0 (2026-12-15); the UCPS tribe lives at ucps.tribecode.org (PR 71) · Owner thread: [Host tribes without a rented server](https://claude.ai/code/project/chan_01XBU1ug4KM6F4c7JNYcz7m3?thread=cmsg_01XBU1ug4KM6F4c7JNYcz7m3Tj2ANzYbHS1u1aPpkaZVhJ)

## The ask

ORION, 2026-12-14, after being shown a $20/month Hetzner server for TribeCode Cloud:

> "neither - it doesn't justify a tribe with 10 messaages a day and very few files, we need a clever seamless way for
> the average user and optimiistic frontend, clear backend"
>
> "plan build then do on my pc"

## What it's for

A tribe with ten messages a day should cost close to nothing and need nobody's computer. When nobody is in it, nothing
runs. When someone opens the link, it wakes in a few seconds, and while it wakes their app already works from the
device copy (optimistic, as chat does today).

## The short answer

Keep everything we already built (relay, farm, tribe server, outbox) and change where the farm runs:

- **The farm runs in a Cloudflare Container** started by the relay, instead of on a VPS that is always on. The container
  sleeps when every tribe has been quiet for 20 minutes, and costs nothing while asleep.
- **Tribe folders are saved to R2** (Cloudflare's file store) as one archive per tribe, when the tribe goes to sleep and
  every 5 minutes while it is awake. On wake, the farm pulls back only the tribes someone opens.
- **The relay wakes the farm.** A friend's request to a cloud tribe with no host online starts the container and waits
  for the tribe to dial in (usually 3 to 8 seconds), instead of showing "this tribe's computer is off".

No new server code paths for tribes: `server/index.js` and `server/relaylink.js` are unchanged. The new parts are small:
a `TribeFarm` Durable Object that owns the container, a storage handler for R2, and save/restore in `server/farm.js`.

## Research

| Option | Cost for a quiet tribe | Rewrite? | Notes |
|---|---|---|---|
| Hetzner CPX22 VPS running the farm | ~$20/month (the €4–9 CX plans are "temporarily not available", seen 2026-12-14) | None | Always on, pays for idle time |
| Tribe logic rewritten inside each Durable Object (SQLite) | ~$0 (free tier) | The whole server (~100 modules, git, MCP, helpers) | Months of work; two servers to keep in step |
| **Farm in a Cloudflare Container that sleeps, data in R2** | **$5/month Workers Paid base, quiet tribes inside its included usage** | **None for tribes** | Cold start 1–3 s for the container ([FAQ](https://developers.cloudflare.com/containers/faq/)) plus the tribe's own start |

Containers prices, read 2026-12-14 ([pricing](https://developers.cloudflare.com/containers/pricing/)): Workers Paid
($5/month) includes 25 GiB-hours of memory, 375 vCPU-minutes and 200 GB-hours of disk a month; then $0.0000025 per
GiB-second. Billing stops when the container sleeps. A `basic` instance is 1/4 vCPU, 1 GiB, 4 GB disk.

Rough month for a few quiet tribes: awake about 3 hours a day on `basic` is ~90 GiB-hours, ~65 over the included 25, so
about $0.60 on top of the $5 base. R2: 10 GB storage free.

Container disk is wiped when it sleeps. Container snapshots exist (public beta), but a snapshot is tied to the image
version and expires after 30 days, so a deploy could lose data. We save tribe archives to R2 ourselves instead.

The container reaches R2 through an outbound intercept: requests to `http://store.internal/...` are handled by a Worker
entrypoint with the R2 binding ([outbound traffic](https://developers.cloudflare.com/containers/platform-details/outbound-traffic/)),
so no R2 keys live in the container.

## Design

```
friend ──https──▶ <name>.tribecode.org ──▶ TribeRelay DO "<name>"
                                              │ host online? forward (unchanged)
                                              │ cloud tribe, host offline? ──▶ TribeFarm DO ──start──▶ Container
                                              │      wait for the host socket (≤ 25 s)                 │ node server/farm.js
                                              ◀────────────── outbound websocket per tribe ─────────────┘ (relaylink, unchanged)
                                                                                                         │ http://store.internal
                                                                                     Storage entrypoint ◀┘ ──▶ R2 "tribecode-tribes"
```

1. **Which tribes are cloud tribes.** When the farm runs in the container (`FARM_CONTAINER=1`), its relay links prove it in
   the auth frame (`farm`: a signature made with the token the container was started with, which only the farm has). The
   tribe's Durable Object checks it with `TribeFarm` and remembers it. From then on nobody else can answer for that name
   (see [Kept apart](#kept-apart)). PC-hosted tribes can't make one and behave as today.
2. **Waking.** A request or socket for a cloud tribe with no host calls `TribeFarm.wake()`, which starts the container if
   needed and marks activity. The request waits up to 25 s for the host. If that runs out, an HTML request gets a calm
   "Waking up your tribe…" page that retries by itself; an API request gets `503 {waking: true}` with `Retry-After: 3`,
   which the outbox already treats as "try again soon".
3. **Staying awake.** Each tribe's Durable Object tells `TribeFarm` about activity at most once a minute. `TribeFarm`
   checks every minute; after 20 quiet minutes it asks the farm to save everything (`POST /_farm/flush`), then stops the
   container. If the farm says something isn't saved, it stays on and is asked again every minute, for a day at most.
4. **Saving.** `tribes/<name>.tar.gz` when a tribe goes to sleep, and every 5 minutes while it is awake;
   `farm.tar.gz` (farm.json and the relay keys) after every new tribe. Worst case after a crash: the last 5 minutes.
   A save that fails is tried again every minute, an archive over 90 MB goes in parts, and after 10 minutes the people in
   the tribe are told ([SCAN-FIXES.md](SCAN-FIXES.md), section 4). `start.tribecode.org/api/health` says how many tribes
   are waiting to be saved (`unsaved`).
5. **Restoring.** On start the farm pulls `farm.tar.gz`, then links every tribe. A tribe's folder is pulled the first
   time it wakes.
6. **Size.** It runs on `standard-1` (1/2 vCPU, 4 GiB) since 2026-12-14, because `basic` was too slow to start a tribe.
   `FARM_MAX_AWAKE` caps how many tribes are awake at once: 22 since 2026-12-23, 15 before. Each tribe's server runs with a
   smaller heap (`LEAN` in `server/farm.js`): in a test with a page load and 120 messages it peaked at 136 MB instead of
   168, so 22 fit in about 3 GB. Memory is billed by the machine's size, so this costs nothing extra; raising
   `FARM_INSTANCE` does. Both are in `relay/wrangler.toml`.
7. **When it is full.** The quietest tribe sleeps to make room: first one nobody has open, then one that is only open in
   tabs where nobody has done anything for 10 minutes (`FARM_QUIET_MS`). Before 2026-12-23 an open tab held its place for
   as long as it stayed open. A tab that only reconnects never pushes another tribe out.

### Optimistic frontend

Already there and unchanged: the app shell comes from the service worker cache, chat and tasks show at once from the
device copy with the clock-then-tick outbox, and sends retry in the background. The new "waking" answer (not "offline")
lets the status line say "Waking up…" instead of "Offline".

## Steps

- [x] `relay/`: `TribeFarm` Durable Object with the container (`durable_object` scheduling), `FarmStore` entrypoint for
  R2, wake-and-wait in `TribeRelay`, waking page, `[[containers]]`, R2 binding and migration in `wrangler.toml`.
- [x] `server/farm.js`: container mode (`FARM_CONTAINER=1`): listen on 0.0.0.0:8080, save and restore through
  `store.internal` (`FARM_STORE`), `/_farm/flush` and `/_farm/state`, its proof in the relay auth frame. A farm that
  can't read its store exits instead of starting empty.
- [x] `server/relaylink.js`: the farm's proof in the auth frame (a plain flag until 2026-12-23).
- [x] Tests: `app/test/farm_store_test.js` (save, wipe, restore a tribe and farm.json against a fake store; a store that
  can't be read stops the farm). Relay tests run `wrangler dev --enable-containers=false --var FARM_OFF:1`.
- [x] Deploy: Actions › Relay creates the `tribecode-tribes` bucket if it's missing, then `wrangler deploy` builds the
  image on GitHub's runner (no Docker needed on CAMPTOP).
- [x] Setup (ORION, in the Cloudflare dashboard of the account that holds tribecode.org): Workers Paid ($5/month), turn
  on R2, and give the `CLOUDFLARE_API_TOKEN` repo secret "Containers: Edit" and "Workers R2 Storage: Edit".
- [ ] Check: `tribecode.org/start` makes a tribe, the container sleeps after 20 minutes, the tribe wakes with its
  messages on the next visit.

Updates: after a deploy, the farm moves to the new version at its first quiet moment, or at most 3 minutes
(`FARM_ROLL_MS`) after the relay first sees it busy: every tribe is saved to R2, the farm restarts, and the next request
wakes each tribe (a short reconnect). ORION asked for updates to reach everyone right away (2026-12-14).

Known limits: a friend's open tab keeps a live socket but never wakes the farm by itself; its next request does. If the
container is killed without warning, up to 5 minutes of a tribe's changes can be lost.

## Kept apart

Added 2026-12-23. This part is also the study plan for the change.

**The problem.** A tribe's server was written for a computer of its own. There it may run a project's scripts, open a
folder by its path and show what another program on that computer serves, because the people who ask are the friends you
invited. In TribeCode Cloud many tribes share one machine, and they don't know each other. There, nothing a tribe asks for
may reach past the tribe.

**The plan: four walls, each good on its own.**

1. **A cloud tribe never does the things that only make sense on your own computer.** `server/farm.js` starts every tribe
   with `TRIBE_FARM=1`, and `server/sharedhost.js` is the one place that says what follows from it.

   | What | On your own computer | In a cloud tribe |
   |---|---|---|
   | A project's scripts: `npm test`, the **Check command**, a `check` in `tribe.json` | Run when you say so | Never run. A web page still gets the check that only reads its files. The **Integrator agent** leaves the decision to the people who approve. |
   | **Dev server** port in **Preview** | Shows that program | Not offered. The preview shows the project's files. |
   | A project from a folder or a path, a shared folder for syncing | Yes | No. Drop the files in, or use GitHub. |
   | Packs, tunnel programs, a model server on localhost | Yes | No. The tribe has its own address already, and Flint uses the model in your browser or one with a key. |
   | A request from "this computer" | Trusted, for setting up | Nothing counts as this computer. A new tribe needs its setup code, which only the farm has. |

2. **Every tribe is a user of its own on that machine.** The farm gives each one a number (kept in `farm.json`), a folder
   only it can open, and its own home and temporary files. The list of tribes, the relay keys and the farm's own files are
   closed to all of them. When a tribe goes to sleep, everything that still runs under its number stops. The farm tries
   this once when it starts. Where it can't work (a farm on a PC, or not started as root) the tribes share the farm's user
   as before, and `/api/health` says `apart: false`.
3. **Only the farm can open the store.** Its requests carry the token its container was started with (`x-farm-token`), the
   relay checks it, and no tribe is given it. The token is new at every start.
4. **Only TribeCode Cloud answers for a cloud tribe's address.** Every tribe proves its name to the relay with a key. For a
   tribe on your own computer that is all it takes. For a cloud tribe the relay also wants the farm's proof ([Design](#design),
   point 1), so the key alone, wherever a copy of it may be, opens nothing: that host is turned away and the farm stays.

Git gets the same care: in a cloud tribe it runs no hooks and no helper programs, takes no folder for git's own just
because it looks like it, and talks https only. A file with one of git's own names (`.git`, in any spelling a disk could
read that way) can't be put into a project, on any computer.

**What it isn't.** Tribes still share the machine's processor and memory, so a busy one can slow the others down. The
people who run TribeCode Cloud can open what is in it, as with any host. Your own farm (`node server/farm.js`) keeps its
tribes apart in the same way when it runs as root on Linux.

**Tests.** `app/test/farm_hold_test.js`: who may answer for a cloud tribe's name. `app/test/farm_apart_test.js`: two tribes
on one farm, everything in the table, the names, the store's token on both sides, and the users with sleep and wake. The Relay workflow runs it as root, as in the container, on every change.
After a merge that changes how the farm runs, that workflow also asks the live farm whether every tribe is a user of its own.
It said yes on 2026-12-24 (#137).

## Decisions

- 2026-12-14: ORION declined a rented server (Hetzner CPX22 $20.09/month, CPX32 $36.09). Nothing was bought.
- 2026-12-14: Cloudflare Containers + R2 instead of rewriting the server inside Durable Objects: no second server to
  keep in step. Needs Workers Paid ($5/month), bought the same day.
- 2026-12-14: Save to R2 ourselves, not container snapshots (snapshots are tied to the image version and expire in 30 days).
- 2026-12-14: ORION bought Workers Paid and turned on R2; PR 62 deployed. First live check: the farm woke in 8 s, but
  on `basic` (1/4 vCPU) one tribe's server took over 30 s to start, so the first tribe failed. Moved to `standard-1`
  (1/2 vCPU, 4 GiB; `FARM_INSTANCE` in `wrangler.toml`), with a 90 s start budget. At ~3 awake hours a day that is about
  $3/month over the $5 base. A failed create now keeps the relay key, so the name can be tried again.

---

## A tribe that lives in the cloud, with the host's PC linked to it

Plan, 2026-12-14. Asked by ORION for the UCPS tribe: "B" — move UCPS into TribeCode Cloud (docs/CLOUD-TRIBES.md) so
tribecode.org/t/ucps is always on, and keep what the host's PC gives the group today (Flint and @claude, live edits to
the theater from Claude on the PC) whenever that PC is on.

### Today

```
friends ──https──> camptop.tail26b7b1.ts.net (Tailscale Funnel) ──> CAMPTOP :4970  server/index.js  (data: <theater>/.tribecode-session)
                                                                     └─ scripts/claude-helper.js  (localhost only: Flint, @claude, plans, brain)
Claude sessions on the PC edit <theater>/ ──> the server's folder watcher reloads everyone's preview
```

The laptop is the tribe: lid shut, reboot without log-on, or a network blip and the tribe is gone.

### After

```
friends ──https──> ucps.tribecode.org (relay) ──> TribeCode Cloud farm ──> tribes/ucps   (sleeps after 20 quiet min, saved to R2)
                                                         ^
CAMPTOP (when on): scripts/cloud-link.js ───quiet calls──┘   runs claude-helper against the cloud tribe, and keeps
                                                             <theater>/ on the PC and tribes/ucps/project in step
```

### Pieces

1. **Quiet calls** (relay + relaylink + farm). A request with `x-tribe-quiet: 1` never wakes the farm or a sleeping
   tribe and never counts as use: asleep → `503 {asleep:true}`. The PC's helper polls every few seconds; without this
   it would keep the cloud awake (and billing) all day. When people are in the tribe it's awake anyway, so the helper
   answers them as it does today.
2. **Import a tribe into the farm** (farm.js). `import/<name>.tar.gz` in the store holds a tribe's data folder with its
   project in `project/`. On boot and on `POST /_farm/import` (token-guarded), the farm unpacks it to `tribes/<name>`,
   points `projects.json` at `tribes/<name>/project`, registers it (title from `.tribe/tribe.json`, `session: true` so it
   starts with the session-tribe settings UCPS has today: `TRIBE_TEST_TRIBE`, `TRIBE_SESSION_MD`), saves it as
   `tribes/<name>.tar.gz` and deletes the import. The relay name is claimed by the farm's own key on first start.
3. **Packing** (`scripts/cloud-move.js pack <folder>`). Makes `import/<name>.tar.gz` from a session folder: the data
   folder, the project (git-tracked files plus SESSION.md, BRAIN.md, TRIBE_CONTEXT.md; no `.git`, no node_modules), and a
   PC link agent: a member `{role:'agent', owner: host, name:'Claude'}` with a fresh token whose hash goes in members.json
   and whose token stays on the PC (`~/.tribecode/cloud-link/<name>.json`, never in the archive or a log).
   The archive is uploaded to R2 by hand in the Cloudflare dashboard (it holds members' data: it never goes through
   GitHub).
4. **Helper against a remote tribe** (claude-helper.js). `--url https://ucps.tribecode.org --link <file>` instead of
   `--port`: it uses the link token rather than `POST /api/host/claude-helper` (that one stays this-computer-only), works
   in the PC's copy of the project, sends every call quiet, and treats `asleep` as "nothing to do yet".
5. **Keeping the project in step** (`scripts/cloud-link.js`). On the PC: watches `<theater>/` and sends changed files to
   `PUT /api/link/files` (link token only; a normal call, so an edit wakes the tribe and everyone sees it); every minute,
   quietly asks `GET /api/link/files?since=` for files changed in the cloud and writes them on the PC. Same file changed
   on both sides since the last sync: the PC's version wins and the cloud's is kept in
   `~/.tribecode/cloud-link/conflicts/<time>/` (outside the project, so it never syncs back up).
6. **Moving people's sign-ins** (index.js). The old server, started with `TRIBE_MOVED_TO=https://ucps.tribecode.org`,
   answers every page with a hop: a member who has the sign-in cookie goes to `…/moved#k=<their key>` (a fragment: never
   sent to a server or logged), where `POST /api/moved` checks the key against the copied members and devices and sets
   the cookie on the new address. Everyone else goes to the new address and joins as usual. On the PC this is
   `scripts/moved-server.js --to <new address>`: it reads no tribe data and runs none of the tribe's own work (Telegram,
   reminders, the AI), so nothing happens twice. It stays behind the Funnel for a few weeks, so old links and installed
   apps keep working.
7. **Cut-over** (at a quiet time, ORION's OK on the time). Pack, upload, import, check ucps.tribecode.org shows the
   tribe with its messages; change the keep-alive task to run cloud-link.js plus the moved server instead of the full
   server; set `site/links.json` `ucps` to `s: https://ucps.tribecode.org`.

### Cost

UCPS on standard-1 while awake. Ten messages a day in a few sittings is a few awake hours a day: inside the $5 plan's
included hours. A browser tab left open keeps a tribe awake (its live socket); if that shows up on the bill, the app
can close its socket when the tab has been hidden for 20 minutes.

### Tests

- `app/test/farm_store_test.js`: import from the store (registers, rewrites the project path, deletes the import).
- `app/test/cloud_link_test.js`: quiet calls don't wake a sleeping farm tribe; a link token can push and pull files;
  the PC wins a conflict; `TRIBE_MOVED_TO` hands a signed-in member's key over and `/api/moved` rejects a wrong key.

### Known limits

- Flint's camera (`/snap`, screenshots of the app) needs a browser on the tribe's server; the cloud image has none, so
  "@flint show me the app" answers that it couldn't take one. Everything else Flint and @claude do works from the PC.
- The PC's `.git` and the cloud copy's `.git` go separate ways after the move (files are synced, not commits).

### Not doing

- No live two-way file system (rclone, a mounted disk): the project is small and changes in bursts.
- Ollama "brain" stays off in the cloud (it was off for UCPS already).

*Brought in from `CLOUD-HOME-PC-LINK.md` on 2026-12-16. The page as it was is kept in [archive/CLOUD-HOME-PC-LINK.md](archive/CLOUD-HOME-PC-LINK.md).*
