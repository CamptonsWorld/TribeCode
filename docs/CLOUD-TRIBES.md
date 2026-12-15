# Cloud tribes that sleep: TribeCode Cloud on Cloudflare, no rented server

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

1. **Which tribes are cloud tribes.** When the farm runs in the container (`FARM_CONTAINER=1`), its relay links say so in
   the auth frame (`farm: true`). The tribe's Durable Object remembers it. PC-hosted tribes never set it and behave as today.
2. **Waking.** A request or socket for a cloud tribe with no host calls `TribeFarm.wake()`, which starts the container if
   needed and marks activity. The request waits up to 25 s for the host. If that runs out, an HTML request gets a calm
   "Waking up your tribe…" page that retries by itself; an API request gets `503 {waking: true}` with `Retry-After: 3`,
   which the outbox already treats as "try again soon".
3. **Staying awake.** Each tribe's Durable Object tells `TribeFarm` about activity at most once a minute. `TribeFarm`
   checks every minute; after 20 quiet minutes it asks the farm to save everything (`POST /_farm/flush`), then stops the
   container.
4. **Saving.** `tribes/<name>.tar.gz` when a tribe goes to sleep, and every 5 minutes while it is awake;
   `farm.tar.gz` (farm.json and the relay keys) after every new tribe. Worst case after a crash: the last 5 minutes.
5. **Restoring.** On start the farm pulls `farm.tar.gz`, then links every tribe. A tribe's folder is pulled the first
   time it wakes.
6. **Size.** `basic` (1 GiB) holds about 5 awake tribes (`FARM_MAX_AWAKE=5`); raise `instance_type` when that is tight.

### Optimistic frontend

Already there and unchanged: the app shell comes from the service worker cache, chat and tasks show at once from the
device copy with the clock-then-tick outbox, and sends retry in the background. The new "waking" answer (not "offline")
lets the status line say "Waking up…" instead of "Offline".

## Steps

- [x] `relay/`: `TribeFarm` Durable Object with the container (`durable_object` scheduling), `FarmStore` entrypoint for
  R2, wake-and-wait in `TribeRelay`, waking page, `[[containers]]`, R2 binding and migration in `wrangler.toml`.
- [x] `server/farm.js`: container mode (`FARM_CONTAINER=1`): listen on 0.0.0.0:8080, save and restore through
  `store.internal` (`FARM_STORE`), `/_farm/flush` and `/_farm/state`, `farm: true` in the relay auth frame. A farm that
  can't read its store exits instead of starting empty.
- [x] `server/relaylink.js`: optional `farm` flag in the auth frame.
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

## Decisions

- 2026-12-14: ORION declined a rented server (Hetzner CPX22 $20.09/month, CPX32 $36.09). Nothing was bought.
- 2026-12-14: Cloudflare Containers + R2 instead of rewriting the server inside Durable Objects: no second server to
  keep in step. Needs Workers Paid ($5/month). **Open:** ORION's OK on the $5/month base.
- 2026-12-14: Save to R2 ourselves, not container snapshots (snapshots are tied to the image version and expire in 30 days).
- 2026-12-14: ORION bought Workers Paid and turned on R2; PR 62 deployed. First live check: the farm woke in 8 s, but
  on `basic` (1/4 vCPU) one tribe's server took over 30 s to start, so the first tribe failed. Moved to `standard-1`
  (1/2 vCPU, 4 GiB; `FARM_INSTANCE` in `wrangler.toml`), with a 90 s start budget. At ~3 awake hours a day that is about
  $3/month over the $5 base. A failed create now keeps the relay key, so the name can be tried again.
