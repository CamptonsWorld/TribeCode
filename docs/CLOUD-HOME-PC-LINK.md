# A tribe that lives in the cloud, with the host's PC linked to it

Plan, 2026-12-14. Asked by ORION for the UCPS tribe: "B" — move UCPS into TribeCode Cloud (docs/CLOUD-TRIBES.md) so
tribecode.org/t/ucps is always on, and keep what the host's PC gives the group today (Flint and @claude, live edits to
the theater from Claude on the PC) whenever that PC is on.

## Today

```
friends ──https──> camptop.tail26b7b1.ts.net (Tailscale Funnel) ──> CAMPTOP :4970  server/index.js  (data: <theater>/.tribecode-session)
                                                                     └─ scripts/claude-helper.js  (localhost only: Flint, @claude, plans, brain)
Claude sessions on the PC edit <theater>/ ──> the server's folder watcher reloads everyone's preview
```

The laptop is the tribe: lid shut, reboot without log-on, or a network blip and the tribe is gone.

## After

```
friends ──https──> ucps.tribecode.org (relay) ──> TribeCode Cloud farm ──> tribes/ucps   (sleeps after 20 quiet min, saved to R2)
                                                         ^
CAMPTOP (when on): scripts/cloud-link.js ───quiet calls──┘   runs claude-helper against the cloud tribe, and keeps
                                                             <theater>/ on the PC and tribes/ucps/project in step
```

## Pieces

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
   and whose token stays on the PC (`%APPDATA%/TribeCode/cloud-link/<name>.json`, never in the archive or a log).
   The archive is uploaded to R2 by hand in the Cloudflare dashboard (it holds members' data: it never goes through
   GitHub).
4. **Helper against a remote tribe** (claude-helper.js). `--url https://ucps.tribecode.org --link <file>` instead of
   `--port`: it uses the link token rather than `POST /api/host/claude-helper` (that one stays this-computer-only), works
   in the PC's copy of the project, sends every call quiet, and treats `asleep` as "nothing to do yet".
5. **Keeping the project in step** (`scripts/cloud-link.js`). On the PC: watches `<theater>/` and sends changed files to
   `PUT /api/link/files` (link token only; a normal call, so an edit wakes the tribe and everyone sees it); every minute,
   quietly asks `GET /api/link/files?since=` for files changed in the cloud and writes them on the PC. Same file changed
   on both sides since the last sync: the PC's version wins and the cloud's is kept in
   `%APPDATA%/TribeCode/cloud-link/conflicts/<time>/` (outside the project, so it never syncs back up).
6. **Moving people's sign-ins** (index.js). The old server, started with `TRIBE_MOVED_TO=https://ucps.tribecode.org`,
   answers every page with a hop: a member who has the sign-in cookie goes to `…/moved#k=<their key>` (a fragment: never
   sent to a server or logged), where `POST /api/moved` checks the key against the copied members and devices and sets
   the cookie on the new address. Everyone else goes to the new address and joins as usual. On the PC this is`n   `scripts/moved-server.js --to <new address>`: it reads no tribe data and runs none of the tribe's own work (Telegram,
   reminders, the AI), so nothing happens twice. It stays behind the Funnel for a few weeks, so old links and installed
   apps keep working.
7. **Cut-over** (at a quiet time, ORION's OK on the time). Pack, upload, import, check ucps.tribecode.org shows the
   tribe with its messages; change the keep-alive task to run cloud-link.js plus the moved server instead of the full
   server; set `site/links.json` `ucps` to `s: https://ucps.tribecode.org`.

## Cost

UCPS on standard-1 while awake. Ten messages a day in a few sittings is a few awake hours a day: inside the $5 plan's
included hours. A browser tab left open keeps a tribe awake (its live socket); if that shows up on the bill, the app
can close its socket when the tab has been hidden for 20 minutes.

## Tests

- `app/test/farm_store_test.js`: import from the store (registers, rewrites the project path, deletes the import).
- `app/test/cloud_link_test.js`: quiet calls don't wake a sleeping farm tribe; a link token can push and pull files;
  the PC wins a conflict; `TRIBE_MOVED_TO` hands a signed-in member's key over and `/api/moved` rejects a wrong key.

## Known limits

- Flint's camera (`/snap`, screenshots of the app) needs a browser on the tribe's server; the cloud image has none, so
  "@flint show me the app" answers that it couldn't take one. Everything else Flint and @claude do works from the PC.
- The PC's `.git` and the cloud copy's `.git` go separate ways after the move (files are synced, not commits).

## Not doing

- No live two-way file system (rclone, a mounted disk): the project is small and changes in bursts.
- Ollama "brain" stays off in the cloud (it was off for UCPS already).
