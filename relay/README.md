# The TribeCode relay

One Cloudflare Worker that gives every tribe an address of its own, with nothing to install. It does three jobs:

1. **Permanent links.** `https://<name>.tribecode.org` reaches a tribe on someone's computer. The tribe's server calls out to the relay over one WebSocket ([`server/relaylink.js`](../server/relaylink.js)), and friends' requests travel back down it. `tribecode.org/t/<name>` forwards there.
2. **Connect GitHub.** `https://auth.tribecode.org/gh/*` holds the one client secret GitHub's web sign-in needs, so no tribe has to ([GITHUB-CONNECT.md](../docs/GITHUB-CONNECT.md), [SIGN-IN-PLAIN.md](../docs/SIGN-IN-PLAIN.md)).
3. **TribeCode Cloud.** `tribecode.org/start` makes tribes that need nobody's computer. They run in one Cloudflare Container ([`server/farm.js`](../server/farm.js)) that starts when someone opens a tribe and stops when all of them are quiet, with each tribe's folder kept in R2 between runs ([CLOUD-TRIBES.md](../docs/CLOUD-TRIBES.md)).

**What it keeps:** each name with the public key that owns it, the public counts of tribes made from an idea ([TRIBE-ORIGIN.md](../docs/TRIBE-ORIGIN.md)), the folders of cloud tribes, and what any tribe published with a play link ([PLAY-LINKS.md](../docs/PLAY-LINKS.md)). Everything else of a tribe on someone's computer it passes on and keeps none. The GitHub sign-in keeps nothing.

**Who owns a name:** the first server to use it. After that only the same key (`.tribe/relay.json` in the tribe folder, or `TRIBE_RELAY_KEY`) can answer for it. For a cloud tribe the key is not enough: only TribeCode Cloud itself can ([Kept apart](../docs/CLOUD-TRIBES.md#kept-apart)).

## Files

| File | What it has |
|---|---|
| `src/index.js` | The addresses, the relay itself (`TribeRelay`), the cloud's container (`TribeFarm`) and its storage (`FarmStore`). The top comment lists every message on the host's socket. |
| `src/ghauth.mjs` | GitHub sign-in. The top comment lists every step and what is sealed for whom. |
| `wrangler.toml` | Routes, bindings and the cloud's size. |

## Try it on your computer

```bash
cd relay && npm install
npm run dev                                                # the relay at http://127.0.0.1:8787, with no cloud tribes
TRIBE_RELAY_DEV=http://127.0.0.1:8787 npm start            # in another window, from the top folder: a tribe that uses it
npm test                                                   # the relay end to end, on this computer only
```

The other tests are in `app/test`: `farm_store_test.js`, `farm_apart_test.js`, `farm_live_test.js`, `cloud_link_test.js`, `tribe_progress_relay_test.js` and `gh_web_signin_test.js`. [`relay.yml`](../.github/workflows/relay.yml) runs all of them on every pull request that touches the relay.

## How it goes live

Merging to `main` deploys it, when the merge touches the relay or anything in the cloud's image (`server/`, `app/ui/`, `templates/`, `docs/guide/`, the `Dockerfile`…). Cloud tribes move to the new version at their next quiet moment, at most about 3 minutes after their first request, and each tribe is saved just before it moves. Nobody has to run anything. After a merge that changes how the farm runs, the workflow's last step asks the live farm whether every tribe is a user of its own ([Kept apart](../docs/CLOUD-TRIBES.md#kept-apart)) and writes the answer in its log.

It needs these repository secrets: `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` to deploy, and `GH_APP_CLIENT_ID`, `GH_APP_CLIENT_SECRET` and `GH_STATE_KEY` for GitHub sign-in. Without them the step says so and passes. The account needs Workers Paid and R2.

## Settings

| Name | Where | What it does |
|---|---|---|
| `ROOT_DOMAIN` | `wrangler.toml` | The domain tribes live under. |
| `FARM_INSTANCE` | `wrangler.toml` | The size of the cloud's container (`standard-1`). |
| `FARM_MAX_AWAKE` | `wrangler.toml` | How many cloud tribes can be awake at once (22). |
| `FARM_START` | optional | The name of the page that makes tribes (`start`). |
| `GH_CLIENT_ID`, `GH_CLIENT_SECRET`, `GH_STATE_KEY` | secrets | GitHub sign-in. Any long random text works for the state key. |
| `GH_SCOPE`, `GH_CALLBACK` | optional | What an OAuth App asks for (`repo`), and the callback address. |
| `DEV`, `FARM_OFF`, `GH_WEB`, `GH_API` | tests | A name in a header instead of the address, no container, a pretend GitHub. |

**A relay of your own:** change `ROOT_DOMAIN` and the routes to your domain, point `*.<your domain>` at Cloudflare, deploy with `npx wrangler deploy`, and start tribes with `TRIBE_RELAY=<your domain>`.

## Is it working?

| Address | What it says |
|---|---|
| `https://<name>.tribecode.org/_relay/status` | Is the name taken, is its server connected right now, and does TribeCode Cloud run it (`cloud`). |
| `https://auth.tribecode.org/gh/health` | Is GitHub sign-in set up. |
| `https://start.tribecode.org/api/health` | How many cloud tribes there are, how many are awake, and whether each is a user of its own (`apart`). Asking wakes the farm. |
| `https://<name>.tribecode.org/_relay/progress` | The public counts of a tribe made from an idea, or 404. |

The Worker's own log is in the Cloudflare dashboard, under Workers › `tribecode-relay` › Observability.
