# GitHub web sign-in and least privilege

Study plan and how-to for "Connect GitHub" without a code. (Asked 2026-12-12: GitHub's device-flow page said
"requested from Scottsdale <IP>" and asked for every public and private repo plus Workflow.)

## What changes

1. **No code, no IP page.** Connect GitHub opens GitHub's normal "Authorize TribeCode" page in a new tab. One click,
   then the tab says "GitHub is linked" and closes; TribeCode updates by itself. The "requested from <place, IP>" line
   only exists in GitHub's device flow, which this replaces. The device flow (the short code) stays as the fallback.
2. **Least privilege.**
   - With a **GitHub App** (client id `Iv…`), a member's sign-in reaches only the repos the app is installed on, with
     only the app's permissions (Contents and Pull requests read/write, Metadata read). No "all your private repos",
     no Workflow. Sign-ins last 8 hours and renew themselves (refresh token).
   - With the old **OAuth App** (client id `Ov…`), TribeCode now asks for `repo` only, not `workflow`
     (`TRIBE_GITHUB_SCOPE` changes it). OAuth Apps can't be narrowed to single repos: that is why the GitHub App is the goal.

## How it works

GitHub's web sign-in needs a client secret and a fixed callback address, but every tribe has its own address. So the
relay (relay/src/ghauth.mjs, the same Cloudflare worker as docs/ONE-LINK-TRIBE.md) holds the secret and the callback
`https://auth.tribecode.org/gh/callback` for every tribe:

1. The tribe server makes a flow id and a one-time P-256 key pair (`POST /api/github/web`), and sends the browser to
   `auth.tribecode.org/gh/start` with its done address and public key.
2. The broker sends the browser to GitHub (PKCE S256, signed state). GitHub sends it back to the broker.
3. The broker swaps the code for a token, seals it to the tribe's key (ECDH + AES-GCM) and sends the browser to the
   tribe's `/api/github/web/done`. Only that tribe server can open it; the broker keeps nothing.
4. The tribe server saves the sign-in as before (server/github-auth.js), so pushes, the collab invites
   (docs/GITHUB-COLLAB.md) and everything else work unchanged.

A tribe whose address isn't on tribecode.org or this computer gets one "Connect GitHub to your tribe at <address>?"
page first, so a link someone else made can't quietly send your sign-in to their server.

A self-hoster with a fixed address can skip the broker: set `TRIBE_GITHUB_CLIENT_SECRET` and register
`<their address>/api/github/web/callback` on their own app. `TRIBE_GITHUB_BROKER=off` turns the broker off.

A tribe uses the broker only once `/gh/health` answers with the same client id as `config/github-client-id`, so
nothing changes until the steps below are done.

## Steps that need the owner (CamptonsWorld)

1. **Create the GitHub App** (github.com › Settings › Developer settings › GitHub Apps › New, under CamptonsWorld):
   - Name: TribeCode. Homepage: https://tribecode.org.
   - Callback URL: `https://auth.tribecode.org/gh/callback`. Tick "Expire user authorization tokens".
     Leave "Request user authorization (OAuth) during installation" off. Tick "Enable Device Flow" (the fallback).
   - Webhook: off.
   - Repository permissions: Contents read & write, Pull requests read & write, Metadata read.
     Administration read & write only if members' sign-ins should invite others (not needed: invites use the owner's
     GitHub CLI login).
   - Where can it be installed: Any account.
   - Generate a client secret.
2. **Install the app** on CamptonsWorld, on the repos the tribe works in (UCPS-Theater, TribeCode).
3. **Repo secrets** on CamptonsWorld/TribeCode: `GH_APP_CLIENT_ID`, `GH_APP_CLIENT_SECRET`, and `GH_STATE_KEY`
   (any long random string). Plus the relay's own `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
4. **Cloudflare**: tribecode.org's DNS on Cloudflare with a proxied `*.tribecode.org` record (covers `auth.`), and
   the route line in relay/wrangler.toml uncommented. Then run Actions › Relay.
5. **Switch the client id**: put the app's client id (`Iv…`) in `config/github-client-id`. Members sign in again once.

Tests: app/test/gh_web_signin_test.js (broker + tribe servers + fake GitHub), app/test/e2e_gh_web_signin.py.

The same broker also signs people in to a tribe with GitHub with no setup by the host (`/gh/id/start`, `/gh/id/redeem`):
see docs/SIGN-IN-PLAIN.md part B. Tests: app/test/gh_signin_broker_test.js, app/test/e2e_gh_signin_built_in.py.
