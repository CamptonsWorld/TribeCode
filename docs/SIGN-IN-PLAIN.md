# Sign-in made plain

Study plan for item 9 of `docs/USER-JOURNEY.md` ("Signing in"). Written before the build, as
`CAMPTON_PHILOSOPHY.md` §12 asks.

## What a person hits today

- Four words for "who you are" (guest, Tribe ID, account, sign in with GitHub or Google) and no one place that says
  which of them this person has right now, and what each one is for.
- tribecode.org has no Log in. A person who made a cloud tribe last week and comes back on another computer has
  nothing to click. The tribe's own sign-in page exists (`<name>.tribecode.org/signin.html`) but nobody is told.
- "Continue with GitHub" needs the host to make a developer app on GitHub and paste an id and a secret. On a new
  cloud tribe the sign-in page says "This tribe hasn't turned on Discord, GitHub or Google sign-in."

## What this adds

### Part A: say it plainly (the app and the website)

1. **"Who am I here?"** (`app/ui/whoami.js`), one row in the profile menu, also from Flint ("who am I here", "am I
   signed in", "how do I get back in on another device") and Ctrl K. One sheet, four rows, each with a yes or a no and
   one line on what it is for:
   - **You**: your name and what you are in this tribe (owner, builder, looking around), or "only in this browser".
   - **This device**: this browser or app holds the key that lets you in. Clearing the browser's data removes it.
     Button: Sign in on another device.
   - **A sign-in you can use anywhere**: the GitHub, Google or Discord account linked to you, or the account you are
     signed in to. If none: "Not set up. If you lose this device, the owner has to let you back in." Button: Link one
     (Settings › Account & sign-in).
   - **Your Tribe ID**: your own ID for direct messages, saved on this device, or "not made yet".
   A line at the top says the answer in one sentence, amber when the only way in is this one device.
2. **Log in on the website** (`site/login.html`, linked from the top of every page): "Which tribe?" Type its name or
   paste its link. A cloud tribe's name is checked (`start.tribecode.org/api/check`) and the person lands on that
   tribe's own sign-in page. A wrong name says so. The names used on this device are remembered and offered next
   time. Two lines under it cover the other cases: a tribe on someone's computer (use the link they gave you, or open
   the desktop app) and no tribe yet (Start a free tribe).

### Part B: GitHub sign-in with no setup (the relay and the server)

The relay already holds TribeCode's GitHub app for Connect GitHub (`relay/src/ghauth.mjs`,
docs/GITHUB-CONNECT.md). Sign-in reuses it, and the tribe never sees a GitHub token for it:

```
tribe server   POST /api/oauth/github/start        as today: a flow, a one-time cookie
tribe server   GET  /api/oauth/go/<fid>            -> broker /gh/id/start?r=<tribe>/api/oauth/github/done&f=<state>
broker         GET  /gh/id/start                   -> github.com (PKCE, signed state), the same app, no extra scope
broker         GET  /gh/callback                   swaps the code, reads the person's GitHub id, name and picture,
                                                   drops the token, and sends the browser back with a ticket
tribe server   GET  /api/oauth/github/done?f&t     checks the flow and the cookie, then asks the broker
broker         POST /gh/id/redeem { ticket, f }    -> { id, login, name, avatar } straight to the tribe server over TLS
tribe server                                       from here on exactly the host-configured path (join, sign in, link)
```

- The ticket is the identity, encrypted by the broker with a key only it has, good for two minutes and for one flow
  id. A browser cannot make or change one. The tribe gets the identity from the broker itself, not from the browser.
- The broker still keeps nothing.
- A tribe uses this only when `/gh/health` answers `signin: true` with the built-in client id. A host who set up
  their own GitHub app keeps theirs. `TRIBE_GITHUB_BROKER=off` turns it off.
- The broker's page "Sign in to this tribe with GitHub?" comes first, with the tribe's address, as Connect GitHub does. A
  tribe on this computer's own address, or one that TribeCode Cloud runs, skips it.
- The broker asks GitHub to take the sign-in's token back as soon as it has read the name (best effort).
- The host sees "On · built in" under Settings > Account & sign-in > GitHub, with one switch, "Built in", to turn it
  off for the tribe (`PUT /api/oauth/config/github { builtin: false }`).

It goes live for cloud tribes when the Relay workflow runs on main (the relay and the cloud's server code ship
together). That step needs Campton's OK.

## Rules kept

- Nobody needs an account. Every row in "Who am I here?" is optional except the device's key.
- No new place stores a password or a token.
- The website's Log in sends a person to their tribe. It does not sign anyone in itself, because an account belongs
  to a tribe.

## Tests

- `app/test/e2e_who_am_i.py`: the four rows for a host, a friend, a spectator and browser-only; the amber line; the
  buttons; Flint; 390px.
- `app/test/e2e_site_login.py`: the link on every page, a name that exists, one that does not, a pasted link,
  remembered names, seven languages.
- `app/test/gh_signin_broker_test.js`: the relay's real broker under Node with a pretend GitHub. On with no setup,
  join, sign back in, no token at the tribe, the token taken back, eight refusals (a made-up ticket, another flow's,
  another address's, an old one, a replay, a missing cookie and more), an older broker, the host's switch, a host's
  own GitHub app.
- `app/test/e2e_gh_signin_built_in.py`: the same clicked through in a browser: the invite page, a new device, the
  host's switch, a phone.
- `app/test/gh_signin_broker_test.js`: broker + tribe + a pretend GitHub: join, sign back in, a forged ticket, a
  ticket for another flow, a replay, a missing cookie, an old broker (`signin` not announced).

## Not in this step

- One TribeCode account across tribes.
- Google or Discord without setup (each needs its own app owned by TribeCode).
