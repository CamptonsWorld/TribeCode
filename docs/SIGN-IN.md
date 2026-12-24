# Sign in with Discord, GitHub or Google

*Also on this page, further down: [Sign in on another device](#sign-in-on-another-device).*

Friends can join a tribe from an invite with **Continue with Discord / GitHub / Google** instead of typing a name, and
later sign back in on a new phone or laptop with **Sign in with …** at `/signin.html`, with no fresh invite.
Picking a name still works the same as before.

**GitHub works with no setup.** TribeCode's own GitHub app does it, through `auth.tribecode.org`, and the tribe never sees a
GitHub token for it ([SIGN-IN-PLAIN.md](SIGN-IN-PLAIN.md)). Discord and Google stay off until the host sets them up.

Code: `server/oauth.js` (flow + API), `app/ui/oauth.js` + `oauth.css` (buttons, Settings › Account & sign-in),
`app/ui/join.html`, `app/ui/signin.html`. Test: `app/test/e2e_oauth.py`.

## Before you start: pick the address friends use

This part is for Discord, Google, or a GitHub app of your own. The provider sends people back to a **redirect URI** that must match exactly what you register:

```
<public base>/api/oauth/<provider>/callback
```

The public base is the tribe's public https link when sharing is on, otherwise the address the page was opened on. **Turn
the public link on first.** The permanent link (`https://<name>.tribecode.org`) and a Tailscale Funnel address
(`https://<machine>.<tailnet>.ts.net`) never change. A Cloudflare quick tunnel gets a new random address every start, so
you would have to update the redirect URI at the provider each time. `TRIBE_PUBLIC_URL` / `--public-url` pins it by hand.

Settings › Account & sign-in shows the exact redirect URI for each provider, with a Copy button. Copy it from there.

## Discord (2 minutes)

1. Open https://discord.com/developers/applications and click **New Application**. Name it after your tribe.
2. Go to **OAuth2**. Under **Redirects**, click **Add Redirect** and paste the Discord redirect URI from Settings › Account & sign-in. Save.
3. Copy the **Client ID**. Click **Reset Secret** and copy the **Client Secret**.
4. In TribeCode, on the host computer: Settings › Account & sign-in › Discord. Paste both and click **Save**. The badge turns **On**.

Scope used: `identify` (user id, display name, avatar; no email).

## GitHub

There is nothing to set up: Settings › Account & sign-in › GitHub says **On · built in**, with a switch to turn it off.

To use a GitHub app of your own instead (2 minutes):

1. Open https://github.com/settings/developers › **OAuth Apps** › **New OAuth App**.
2. Homepage URL: your tribe's public link. **Authorization callback URL**: paste the GitHub redirect URI from Settings › Account & sign-in.
3. Click **Register application**, copy the **Client ID**, then **Generate a new client secret** and copy it.
4. Settings › Account & sign-in › GitHub: paste both and click **Save**.

Scope used: `read:user` (id, login, name, avatar). This is a different OAuth App from the one in Settings › Projects and backup › GitHub (which uses
the device flow to push code). You can use the same app for both: add the callback URL and generate a secret.

## Google (2 minutes)

1. Open https://console.cloud.google.com/apis/credentials (create a project if asked).
2. If asked, set up the **OAuth consent screen**: External, an app name, your email. While it is in "Testing", add your friends'
   Google accounts as test users, or click **Publish app**: `openid profile` needs no Google review.
3. **Create credentials › OAuth client ID › Application type: Web application**.
4. Under **Authorized redirect URIs**, paste the Google redirect URI from Settings › Account & sign-in. Click **Create**.
5. Copy the **Client ID** and **Client secret** into Settings › Account & sign-in › Google and click **Save**.

Scopes used: `openid profile` (id, name, picture; no email).

## How it works

- **Join**: the join page shows a button for each provider that is on. After the provider approves, the server creates the
  member exactly like `POST /api/join` (same invite checks; the invite use is consumed), named after the provider profile, with
  the provider avatar (https, the provider's own image CDN only) and the identity `{provider, id}` linked to the member. If that
  identity is already linked to someone in the tribe, the person is signed in instead and no duplicate account is created.
- **Sign back in**: `/signin.html` (linked from the join page) issues a **new device token** for the member whose identity matches.
  It does not rotate their existing key. The new sign-in is a device (`server/devices.js`): other devices stay signed in, and it
  shows up in the member's device list where it can be revoked on its own. Rotating would silently sign every other device out.
- **Link / Unlink**: Settings › Account & sign-in › Linked accounts (in a browser; the desktop app says to use the browser).

Security:

- Authorization code flow with **PKCE (S256)** for all three, plus a random `state` for each flow.
- Flow records live in memory for **10 minutes**. `state`, the launch URL and the result code are each **single use**. A replayed
  callback kills the flow.
- The flow is bound to the browser that started it. The launch step (`/api/oauth/go/<id>`) sets an HttpOnly, SameSite=Lax cookie
  holding a nonce, and the callback refuses to continue without it. A link forwarded to someone else can't be finished.
- The member key is never put in a URL. The callback redirects to the page with a one-time result code in the **fragment**
  (`#oauth=…`), which browsers don't send to servers or put in logs. The page trades it for the key with `POST /api/oauth/finish`
  and removes it from the address bar.
- Only the member who started a link flow can finish it, and an account already linked to someone else can't be linked again.
- Client secrets live in `.tribe/oauth.json` (0600) on the host. API responses only say `hasSecret`. Only the host can view the
  setup, and changing it only works from the host computer (`isLocal`: never through a tunnel).
- Rate limits on every public endpoint. Provider text is cleaned on the server and escaped in the UI.

Test hooks: `TRIBE_OAUTH_DISCORD_BASE`, `TRIBE_OAUTH_GITHUB_BASE`, `TRIBE_OAUTH_GOOGLE_BASE` point a provider at a mock.

## Sign in with Apple (config-gated)

Apple is off and hidden until the host sets an **Apple Services ID** (the client id) and a client secret in Settings ›
Account & sign-in (or `TRIBE_OAUTH_APPLE_ID` / `TRIBE_OAUTH_APPLE_SECRET`). The flow follows the same code + PKCE pattern as the
others; Apple has no profile endpoint, so the stable user id comes from the token answer's `id_token` (`sub`).

In the iPhone app (the Tauri iOS build, or `?platform=ios` in a browser to try it), Discord and Google sign-in are hidden
while Apple is not configured (App Store 4.8). GitHub stays: it connects repositories.

Still to do before submitting (TODO(appstore) in `server/oauth.js`): make the client secret JWT from the team's `.p8` key
instead of pasting one, ask for `name email` (needs `response_mode=form_post`, so a POST callback), verify the
`id_token` signature against Apple's keys, and use Apple's own button artwork.

---

## Sign in on another device

Move your sign-in to your phone or a second computer the way you link WhatsApp or Signal: one screen, one scan or one code, done. There are no accounts, passwords or OAuth.

Code: `server/signin.js` (the flow), `server/lanfind.js` (finding a tribe on the same Wi-Fi), `server/devices.js` (device records), `app/ui/devlink.js` + `devlink.css` (the sheet, "Have a code?", the landing). Tests: `app/test/signin_test.js`, `app/test/e2e_signin_device.py`.

### What people see

- **On the signed-in device:** the profile menu, Settings › Account & sign-in and Ctrl K all open the same sheet, **Sign in on another device**. It has:
  - a QR code,
  - an 8-character code shown as `K7FM-2QDA`, with a live countdown and **New code**,
  - a **Moves all your tribes** switch, on by default when this device is in more than one tribe,
  - the list of your devices (browser, system, last used), each with **Remove**.
- **Scan:** the phone's camera opens the link and the phone is signed in as you, already in the tribe. The first device shows "Signed in on iPhone · Safari" with **Undo**, which removes that device.
- **Type the code:** on the new device, **Have a code?** lives on the join page, the friend landing page (`go.html`), the welcome and empty states, and the Log in sheet. Typing the code makes the first device ask "Sign in on Chrome on Windows?" with **Approve** and **Not me**. Only Approve signs the new device in.

### Security choices

- **Each sign-in is its own device.** A scan or an approved code makes a new device record with its own key (`devices.create` + `redeem`). Remove or Undo signs out only that device. Phones also get their `/m/<key>/` address, so Add to Home Screen stays signed in.
- **The QR needs no yes; the code does.** The QR's link carries a long random key (192 bits) in its `#fragment`, which browsers never send to a server, so it never lands in a log or a Referer. The page reads the key and removes it from the address bar at once. The 8-character code is short (40 bits), so it only asks the first device. Someone who guesses it still can't get in without that Approve.
- **One use, 10 minutes.** A code and its QR belong to one sign-in. Using either one closes both. Making a new code replaces the old one.
- **Wrong guesses lock the code.** Code attempts are rate-limited per address (10 a minute). A wrong code counts against every open code, and 5 wrong tries lock them; the first device then says so and offers New code. Someone on the network can make you press New code, but they can't get in.
- **Hashes only, compared in constant time.** Codes, link keys and the new device's wait ticket are kept only as SHA-256 hashes and compared with `crypto.timingSafeEqual`. Everything lives in memory and is gone after 10 minutes or a restart. Nothing logs a code, a key or a token, and the end-to-end test reads both servers' output to check.
- **Codes use Crockford base32.** There is no I, L, O or U, and typing O counts as 0, I or L as 1, so look-alikes can't cause a wrong try.

### Moves all your tribes

A device can be in several tribes; `accounts.js` keeps each one's address and key. With the switch on:

1. The first device asks each of its other tribes for a **one-time device key** (`POST /api/device-link` with `once: true`). An unused one turns off after 15 minutes, and works once. It is named after the device that uses it.
2. It bundles `{tribeId, name, addresses[], key}` for each tribe and **encrypts the bundle in the browser** with AES-GCM (WebCrypto) and a random 256-bit secret.
3. Only the ciphertext goes to the current tribe (`PUT /api/signin/:id/bundle`). The secret goes only in the QR link's `#fragment`, so no server ever sees it. The tribe can't read the bundle. It deletes the bundle on its first read or after 10 minutes.
4. The new device decrypts the bundle. Before it sends a key anywhere, it checks that the address answers with that tribe's id. After redeeming, it checks the id again. It saves each tribe in its accounts and address book, then lands in the first tribe.

WebCrypto exists only on secure pages: https, localhost and the desktop app. When either side would be a plain http page (a same-Wi-Fi address), only the current tribe moves. The sheet then says "Other tribes: open this on a secure link to move them too."

A typed code moves only the current tribe. A secret sent over the approve step would pass through the server, which would defeat the encryption.

### Finding the tribe from a typed code

The new device sends the code only to a tribe it can name:

1. **The page is already on a tribe's address** (it opened a link, the join page, or `go.html` with an address): the code goes there.
2. **The desktop app**, which may know no address yet: its own server asks the home network once over UDP (port 47474). The question carries a slow hash of the code (PBKDF2, 60,000 rounds) and a random nonce; it never carries the code or its quick hash. A tribe answers only if it holds an open code with that hash. Its answer carries its addresses and a proof, `sha256(sha256('code:'+code) + ':' + nonce + ':' + tribeId)`. Only the asker, who knows the code, can check the proof, so a fake answer is dropped before any code is sent to it.
   - A tribe listens only when it is on a home network (a private IPv4 address), never in the cloud, and answers only private senders, at most 30 times a minute.
   - `TRIBE_NO_FIND=1` turns discovery off.
3. **Otherwise** the device shows one line: "Open your tribe's link on this device first, or scan the QR."

### API

| Route | Who | What |
| --- | --- | --- |
| `POST /api/signin` | member | A new code: `{id, code, key, base, left}`. `base` is the best https address, else the best reachable one. |
| `GET /api/signin/:id` | owner | `waiting`, `asking` (+ who), `used` (+ device), `locked`, `expired` or `replaced`. |
| `POST /api/signin/:id/answer` | owner | `{approve, ask}`: Approve or Not me. |
| `PUT /api/signin/:id/bundle` | owner | The encrypted bundle `{data, iv}` (base64url, at most 24 KB). |
| `DELETE /api/signin/:id` | owner | Cancel. |
| `POST /api/signin/link` | anyone | `{key}` from the QR → `{token, member, tribe, addresses, path?, bundle?}`. |
| `POST /api/signin/code` | anyone | `{code}` → `{wait}` (202); the first device is asked. |
| `POST /api/signin/wait` | anyone | `{wait}` → `waiting`, `refused`, or `approved` + the key (handed over once). |
| `POST /api/signin/find` | this computer | `{code}` → tribes on this Wi-Fi that hold it. |

*Brought in from `SIGN-IN-ANOTHER-DEVICE.md` on 2026-12-16. The page as it was is kept in [archive/SIGN-IN-ANOTHER-DEVICE.md](archive/SIGN-IN-ANOTHER-DEVICE.md).*
