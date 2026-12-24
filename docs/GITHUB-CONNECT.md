# Connect GitHub

*Also on this page, further down: [Instant GitHub collaboration](#instant-github-collaboration); [GitHub web sign-in and least privilege](#github-web-sign-in-and-least-privilege).*

One flow, the same from every door: **Connect GitHub → sign in → pick or create where the project goes → done**, ending on
"Connected as @name", the link, and when it was last backed up.

This page is the map of the code, what the owner has to do once to switch on one-click sign-in, and a checklist.

## What people see

1. **Sign in** (feat/githubtap). Three short lines on what GitHub does (a private backup, history with everyone's
   name, friends get the latest when your computer is off), then the way in that fits:
   - this computer's GitHub CLI login first, when there is one: "Use my GitHub login on this computer";
   - with a client id: one "Connect GitHub" button, then the code screen (big code, already copied, Open GitHub,
     "Waiting for GitHub"), then "Connected as @name";
   - with no client id and no CLI login (today's default): "Paste a token instead" is the main button, with GitHub's
     prefilled token page. The owner's own app id box is under "Advanced", never up front.
2. **Pick or create.** "Create a new one" (the project's name is filled in, private by default) or "Use one I have" (a
   list of theirs, or type `owner/name`).
3. **Done.** Connected as @name, the link, "Last backup …" or "No backup yet", and Back up now.

A tribe that lives only in a browser (no TribeCode behind the page) has nowhere safe to keep a sign-in, so there the same
block asks for `owner/name` and an optional token that stays on that device.

## What "one click" still needs from the owner

Nothing in the code. One value:

| What | Where it goes | Notes |
| --- | --- | --- |
| **GitHub app id** (the OAuth App's *Client ID*, looks like `Ov23li…`) | Any one of: `config/github-client-id` (TribeCode's own, ships to everyone, baked into the desktop bundle); the Advanced box in the Connect GitHub sheet or Settings › Projects and backup › GitHub (saved to `.tribe/github.json`); the `TRIBE_GITHUB_CLIENT_ID` environment variable | Public value, safe to commit. **No client secret is used.** |

Order of precedence: environment → Settings → built-in. As soon as any of them is set, `GET /api/github` answers
`configured: true` and the button appears for every member, with no code change and no restart for the Settings path.

### Registering the app (once, about two minutes)

1. github.com › Settings › Developer settings › **OAuth Apps** › New OAuth App.
2. Application name: `TribeCode`. Homepage URL: `https://camptonsworld.github.io/TribeCode/`.
3. Authorization callback URL: GitHub requires the field. Sign-in by code never calls it, so any of the URLs below is
   fine; use the one for where TribeCode runs so it is already right if a redirect sign-in is added later.
4. Tick **Enable Device Flow**. (Without it GitHub answers `device_flow_disabled` and the sheet says so.)
5. Copy the **Client ID** into one of the places in the table above.

### Callback URLs, per place TribeCode runs

Not called today (see step 3). Reserved so the registration never has to change:

| Where TribeCode runs | Callback URL to register |
| --- | --- |
| Desktop app | `tribecode://github/callback` (the app already owns the `tribecode://` link type) |
| Self-run (`npm start`) | `http://localhost:4747/api/github/callback` |
| Cloud (Render or your own server) | `https://<your-address>/api/github/callback` |

A GitHub OAuth App takes one callback URL. If all three are ever needed with a redirect sign-in, register one app per
place or move to a GitHub App, which takes several.

### Owner checklist

- [ ] OAuth App registered, **Enable Device Flow** ticked.
- [ ] Client ID put in `config/github-client-id` (every install; needs a release), or pasted under Advanced in
      Settings › Projects and backup › GitHub (one tribe), or set as `TRIBE_GITHUB_CLIENT_ID` (one server).
- [ ] Open Connect GitHub as the owner: the three lines and one "Connect GitHub" button show.
- [ ] Open it as a second member: the same button shows.
- [ ] Sign in, create a new one, press Back up now, open the link.

## Still off on purpose

Accounts, two-step sign-in and payments stay built but switched off (`docs/ACCOUNTS.md`, `docs/archive/AUTH-PLAN.md`). This flow
does not depend on them and does not turn them on. Signing in to GitHub here is only a saved GitHub sign-in per member; it
is not a TribeCode account.

## Where secrets live

- A member's GitHub sign-in is saved on the computer that runs the tribe, in `.tribe/secrets/<member>.json` (mode 0600).
- It is sent to the server once (the token path) or never touches a browser at all (the code path).
- No answer to a browser carries it. Other members get `signedIn: false` for themselves and cannot list, create or back up
  with someone else's sign-in. Agents cannot sign in. Log lines mask anything shaped like a token.
- `app/test/e2e_github_connect.py` checks all of that against the stand-in GitHub.

## Map of the code

| Piece | File | What it does |
| --- | --- | --- |
| The flow | `app/ui/ghconnect.js` (`TribeGitHubConnect.open`, `.mount`) | The sheet and the inline block: sign in → pick or create → done |
| The sign-in block | `app/ui/github.js` (`TribeGitHub.mount`) | The button, the short code, the app id box, the token box |
| Sign-in on the server | `server/github-auth.js` | `GET /api/github`, `PUT /api/github/config`, `POST/GET/DELETE /api/github/device`, `POST /api/github/token`, `POST /api/github/gh`, `POST /api/github/signout` |
| Pick or create | `server/github-auth.js` | `GET /api/github/repos` (theirs, newest first), `POST /api/github/repos { name, private }` |
| Connecting a project | `server/sync.js` | `PUT /api/projects/:id/sync { kind: 'github', repo, branch }`, `GET` for the status the Done step shows |
| Browser-only tribes | `app/ui/setuplocal.js` (`github.connect`), `app/ui/ghphone.js` | A link and an optional token on that device |

### Every door, and what it opens

| Door | Code | Opens |
| --- | --- | --- |
| Setup › More options › GitHub | `app/ui/tribenew.js` | `TribeGitHubConnect.mount` inline |
| Sharing and backup card › More options › GitHub | `app/ui/livingrepo.js` `where()`, `github()` | `TribeGitHubConnect.open` |
| A project's steps › Connect GitHub | `app/ui/projects.js` `connectGithub()` | `TribeGitHubConnect.open` |
| Ctrl K › Connect GitHub | `app/ui/ghconnect.js` | `TribeGitHubConnect.open` |
| Settings › Projects and backup › GitHub | `app/ui/settings.js` | The sign-in block alone (signing in or out, the app id box) |
| Publish › A link that stays up | `app/ui/publishreal.js` | The sign-in block alone; Publish makes its own place for the published page |
| Browser-only tribe › Sharing and backup › Connect GitHub | `app/ui/offline.js`, `app/ui/setuplocal.js` | The link-and-token path (`TribeGitHubConnect.open` hands over to it) |
| Phone, no server | `app/ui/ghphone.js` | The token sheet on the phone |

Not yet folded in: the older guided sheets inside `setuplocal.js` for a browser-only tribe keep their own screens, and
Publish creates its own place rather than asking. Both use the same sign-in.

## Testing against the stand-in

`app/test/ghmock.py` stands in for both `api.github.com` and `github.com/login/*`. Point the server at it with
`TRIBE_GITHUB_API` and `TRIBE_GITHUB_WEB`. `python app/test/e2e_github_connect.py` covers: one-click off and the token
path, a refused token, create, a taken name, an account that may not create, pick, one-click on with an approved and a
denied sign-in, the secrecy checks, and a 390px phone.

---

## Instant GitHub collaboration

Link GitHub once and you are on the tribe's code at once. No invite emails, no waiting. Leave the tribe, and you are off
it again.

### How it works

- The **owner** links GitHub in the tribe (Settings › Projects and backup) and lists the **team code** repos (same tab,
  Team code, saved as `collabRepos` in `.tribe/github.json`). The GitHub backup repo of each project counts too, for the
  people who can open that project.
- When a **member** links GitHub (the short code approved on github.com, the device flow with TribeCode's OAuth App
  `config/github-client-id`), `server/ghcollab.js` uses the owner's sign-in to add them to each repo
  (`PUT /repos/{repo}/collaborators/{login}`, `push` by default), then accepts the invitation with the member's own new
  sign-in (`PATCH /user/repository_invitations/{id}`). So they are in before the sheet closes.
- The owner's sign-in is, in order: the host's GitHub link in the tribe, `TRIBE_GITHUB_ADMIN_TOKEN`, the GitHub CLI login
  on the host computer. When GitHub turns one down, the next is tried. With none, nothing happens and the member's status
  says "The tribe owner has not linked GitHub yet".
- **TribeCode's own GitHub app can't add or take off people.** It only has Contents and Pull requests, and managing people
  needs GitHub's Administration right. The GitHub CLI login, a token with that right, or an OAuth App (`Ov…`) can. When
  every sign-in is turned down, the owner gets a link to the page on GitHub.
- A sweep at start (and when the owner links GitHub or saves the list) adds everyone who linked GitHub earlier. Agents,
  spectators and guest passes are never added (the friends in a session tribe are, until its link ends). `collabAuto:
  false` in `.tribe/github.json` turns it off.

### When someone leaves

- **Off the code at once** when they are removed, leave, delete their account, or their guest pass runs out. Taken out of
  one project, they come off that project's repo. Made a spectator, they come off all of them. An invitation they never
  accepted is taken back.
- **Only where TribeCode added them.** It keeps a list, `.tribe/github-collab.json`, with the number of their GitHub
  account, so a changed name on GitHub doesn't matter. Someone who was on the repo before, or was added by hand, stays,
  and the owner decides.
- **Then it asks GitHub whether they are off.** GitHub answers at once and finishes a moment later, and an organization or
  a team can still let them in.
- **Who is left is on the owner's list,** "Still on your code": at the top of Members, and in Settings › Projects and
  backup › Team code. Each line has the reason, **Take them off** (or **Try again**) and **They can stay**. The owner also
  gets one notice. When GitHub was only out of reach, TribeCode tries again every five minutes.
- **Their saved GitHub sign-in is deleted** from the tribe's computer, also for people who left before this was built.
- The windows for removing someone and for leaving name the repos before anything happens, and the activity log has a
  line for each person who came off.
- Taking a repo off the team code list, or a project off GitHub, takes nobody off.

### The one reminder

In a tribe that has code on GitHub (team code, or a project backed up there), a person who hasn't linked GitHub sees one
calm card (`app/ui/ghnudge.js`). It waits until no first screen, guide or sheet is open, and a tribe with nothing on
GitHub never shows it. The card has what linking does,
the sign-in right there, "No GitHub account? Make one free" (github.com/signup) and Skip. Showing it tells the host
(`POST /api/github/nudge`), so it never comes back, on any device. It needs a GitHub client id. Automated browsers see it
only with `?ghnudge=1`.

### API

- `GET /api/github` has `nudge: true` while the reminder is due (never in a tribe with no code on GitHub).
- `GET /api/github/collab` → `{ repos, teamRepos, auto, permission, owner: { ready, via }, me, members?, left? }` (members
  and left: owner only).
- `PUT /api/github/collab` `{ repos?, auto? }` owner only, then a sweep. `POST /api/github/collab`: sweep now.
- `POST /api/github/collab` `{ off: { id, repo? } }` takes someone on the list off, `{ keep: { id, repo? } }` lets them stay.
  Owner only.
- `GET /api/team/remove?member=<id>` → `{ comesOff }`: the repos somebody would come off. `GET /api/team/me` has the same for
  yourself.
- `POST /api/github/nudge`: the reminder was shown.

Tests: `app/test/ghcollab_live_test.js`, `app/test/ghcollab_leave_test.js`, `app/test/e2e_gh_nudge.py`,
`app/test/e2e_github_leave.py` (all against `app/test/fakegithub.js`).

*Brought in from `GITHUB-COLLAB.md` on 2026-12-16. The page as it was is kept in [archive/GITHUB-COLLAB.md](archive/GITHUB-COLLAB.md).*

---

## GitHub web sign-in and least privilege

Study plan and how-to for "Connect GitHub" without a code. (Asked 2026-12-12: GitHub's device-flow page said
"requested from Scottsdale <IP>" and asked for every public and private repo plus Workflow.)

### What changes

1. **No code, no IP page.** Connect GitHub opens GitHub's normal "Authorize TribeCode" page in a new tab. One click,
   then the tab says "GitHub is linked" and closes; TribeCode updates by itself. The "requested from <place, IP>" line
   only exists in GitHub's device flow, which this replaces. The device flow (the short code) stays as the fallback.
2. **Least privilege.**
   - With a **GitHub App** (client id `Iv…`), a member's sign-in reaches only the repos the app is installed on, with
     only the app's permissions (Contents and Pull requests read/write, Metadata read). No "all your private repos",
     no Workflow. Sign-ins last 8 hours and renew themselves (refresh token), and a renewal ends every older copy. When
     GitHub turns one down (the sign-in was taken back there, ran out, or a copy of it was renewed somewhere else),
     TribeCode forgets the sign-in and tells the person to connect again.
   - With the old **OAuth App** (client id `Ov…`), TribeCode now asks for `repo` only, not `workflow`
     (`TRIBE_GITHUB_SCOPE` changes it). OAuth Apps can't be narrowed to single repos: that is why the GitHub App is the goal.

### How it works

GitHub's web sign-in needs a client secret and a fixed callback address, but every tribe has its own address. So the
relay (relay/src/ghauth.mjs, the same Cloudflare worker as docs/ONE-LINK-TRIBE.md) holds the secret and the callback
`https://auth.tribecode.org/gh/callback` for every tribe:

1. The tribe server makes a flow id and a one-time P-256 key pair (`POST /api/github/web`), and sends the browser to
   `auth.tribecode.org/gh/start` with its done address and public key. That browser keeps a cookie from the tribe.
2. The broker shows the tribe's address and waits for **Continue to GitHub**. No page for this computer's own address, nor
   for a tribe that TribeCode Cloud runs right now (the relay knows, see [CLOUD-TRIBES.md](CLOUD-TRIBES.md)).
3. The broker sends the browser to GitHub (PKCE S256, signed state, a cookie). GitHub sends it back to the broker, which
   takes the answer only in that same browser.
4. The broker swaps the code for a token, seals it to the tribe's key (ECDH + AES-GCM) and sends the browser to the
   tribe's `/api/github/web/done`. Only that tribe server can open it; the broker keeps nothing.
5. With the tribe's cookie from step 1 the tribe server saves the sign-in as before (server/github-auth.js), so pushes,
   the collab invites and everything else work unchanged. In a browser without it (a phone opens GitHub outside a Home
   Screen app) the tribe first asks "Link @login to Maya?".

A tribe on a plain `http` address on the Wi-Fi uses the short code, because the broker sends a sign-in only to https or to
this computer. Why it asks and checks: [SCAN-FIXES.md](SCAN-FIXES.md), part 6.

A self-hoster with a fixed address can skip the broker: set `TRIBE_GITHUB_CLIENT_SECRET` and register
`<their address>/api/github/web/callback` on their own app. `TRIBE_GITHUB_BROKER=off` turns the broker off.

A tribe uses the broker only once `/gh/health` answers with the same client id as `config/github-client-id`, so
nothing changes until the steps below are done.

### Steps that need the owner (CamptonsWorld)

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

*Brought in from `GITHUB-WEB-SIGNIN.md` on 2026-12-16. The page as it was is kept in [archive/GITHUB-WEB-SIGNIN.md](archive/GITHUB-WEB-SIGNIN.md).*

The same broker also signs people in to a tribe with GitHub with no setup by the host (`/gh/id/start`, `/gh/id/redeem`):
see [SIGN-IN-PLAIN.md](SIGN-IN-PLAIN.md) part B. Tests: app/test/gh_signin_broker_test.js, app/test/e2e_gh_signin_built_in.py.
