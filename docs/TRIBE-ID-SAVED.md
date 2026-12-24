# Saved Tribe ID, accounts optional: study plan

Status: waves 1 and 3 released in v0.53.0; wave 4 (move it with a QR code) built 2026-12-23; wave 2 (an account remembers your public ID) is open   ·   Owner thread: [Make accounts optional with saved Tribe ID](https://claude.ai/code/project/chan_018boJ48PonboF7LtxzYDjrn?thread=cmsg_018boJ48PonboF7LtxzYDjrnVZaXGGkYGZoLhvByLkv2GP)

## The ask

Campton, 2026-12-08:

> Scan all of tribe code for performance and consistency. Update all versions of tribe code that I have to the latest
> version. Make sure everything refreshes every time you update, and make sure we're linked succinctly with the new PR
> repo on Campton's World, and make sure that nobody needs an account but can use an account, that we link GitHub
> eventually, and the tribe ID is something that someone can save as a cookie or cached.

This plan covers the last part: no account needed, an account still possible, GitHub linked later, and a Tribe ID a
person can keep (saved or cached). The scan and the local copies are other threads.

## What it's for

A friend opens a TribeCode link and is in. No sign-up, no password, no email. They still need to be the same person next
week, on the same laptop or on their phone, so friends can find them and trust their messages. The Tribe ID is that
"same person": a key made on their device. Today it lives only in the browser, so clearing site data or a new device
silently gives them a new ID. This makes the ID something they can keep, without an account and without TribeCode ever
holding it.

## Research

What already exists on main (v0.52.1):

- **No account is needed today.** Joining is a member key from an invite link, a device link or the host reclaim
  (docs/ACCOUNTS.md). The accounts server (`server/accounts.js`) is off unless `TRIBE_ACCOUNTS=1`. The Log in sheet has
  **Continue as guest**. So "nobody needs an account but can use one" is already true; nothing here makes it a
  requirement.
- **Tribe ID** (docs/DM-WINDOW-PLAN.md, `app/ui/tribeid.js`, `server/identity.js`): an Ed25519 key made by WebCrypto,
  kept in IndexedDB, public half linked to the member on the tribe's computer, used to sign direct messages. The key was
  made extractable "so a later move my ID to another device can exist". That later step is this plan.
- **GitHub**: per-host sign-in (`server/oauth.js`), Connect GitHub for projects (docs/GITHUB-CONNECT.md), and accounts
  already keep `providers: [{ provider: 'github', subject, name }]`.
- **Promises** (tribecode.org/proof, `scripts/prove.js`): no account server, nothing contacted unprompted, and keys never
  in a log or file. Anything saved must stay on the person's device.

Platform facts:

- Browsers may clear IndexedDB under storage pressure unless the site asks `navigator.storage.persist()`. Chrome grants
  it to installed or engaged sites, Firefox asks, Safari also wipes script-written storage after 7 days without a visit
  unless the site is added to the Home Screen.
- Ed25519 in WebCrypto: Chrome 137+, Firefox 129+, Safari 17+. JWK export of an Ed25519 private key gives `d` and `x`.
- PBKDF2-SHA256 at 600,000 rounds is OWASP's 2023+ floor for a password-locked secret. AES-GCM 256 seals it.
- Prior art: Keybase paper keys, Signal's backup passphrase, Nostr `ncryptsec` (a passphrase-encrypted private key you
  keep), WebAuthn passkeys (synced, but they cannot export a signing key for our format).

## Gaps filled

- **Cookie or cache?** Cached, not a cookie. A cookie is sent to the tribe's computer with every request, and the key
  must never leave the device (the Proof page). The key stays in IndexedDB. Only the public ID is remembered in
  `localStorage` (`tribecode.tribeid.v1`: id, when made, when backed up, whether storage is kept). The public ID is
  already shared with the tribe, so this reveals nothing new.
- **Kept, not cleared**: the app asks the browser to keep its storage (`navigator.storage.persist`) once an ID exists.
- **Lost key, noticed**: if `localStorage` remembers an ID but IndexedDB no longer has its key (site data partly cleared,
  Safari's 7-day rule), a new ID is made so everything still works, and Friends says plainly that the earlier one was
  lost, with **Restore from backup**.
- **Backup file**: Friends › Your Tribe ID › **Save a backup** asks a passphrase twice (8 or more characters) and
  downloads `tribe-id-<…>.tribeid.json`. Inside: the public ID, the salt, the IV and the sealed key. Nothing is uploaded.
- **Restore**: choose the file or paste its text, type the passphrase. A wrong passphrase, a tampered file or a file
  whose key does not match its ID is refused and nothing changes. The restored ID replaces this device's and is linked
  to you again in the tribe, so friends who added it see you.
- **Phones**: the file can be pasted, so a backup moves through Notes or a message to yourself.
- **Safety**: no passphrase hints, no recovery by TribeCode (there is nothing to recover from). Clear copy says so.
- **AI tiers**: none. This works with no AI.
- **Not built (yet)**: syncing the key through an account, a passkey wrap. (QR transfer: wave 4.)

## Design

Messages window › Friends, in the existing Your Tribe ID card (DESIGN-PHILOSOPHY: extend the existing feature, one way to
do it): one line under the ID ("Clearing this browser would lose it. Save a backup to keep it." or "Backup saved
<date>.") and two 36px buttons, **Save a backup** and **Restore**. The backup and restore steps are the window's
existing sheet (flat, 1px border, tokens only), full width from the bottom on a phone. The lost card is the same card
shape with a brighter edge (`--edge-pop`), above the ID card. Checked at 1400x900 and 390x844.

## Waves

- [x] **Wave 1: keep it on the device** (this PR). `tribeid.js`: `persist`, `saved`, `lost`, `backup`, `restore`.
  `msgwin.js`: kept line, backup and restore sheets, lost card. Test: `app/test/tribeid_saved_test.js`.
- [ ] **Wave 2: an account remembers it (optional)**. When someone uses an account, the account keeps their public
  Tribe ID(s) (`accounts.json` `tribeIds`, public only) so a new device signed in to it says "This account's Tribe ID is
  tc:z…: restore it from your backup". Signing up with `link: true` carries the device's ID over. The key itself never
  goes to the account. Guests and people without accounts keep wave 1 unchanged.
- [x] **Wave 3: link GitHub to your Tribe ID** (stacked on wave 1). A signed public gist, public only, optional:
  Friends › Your Tribe ID › **Link GitHub**: type your GitHub username, **Copy the note** (signed by your Tribe ID:
  `tribecode-github-v1|<login>|<Tribe ID>|<date>`), post it as a public gist, paste the gist's link, **Link**. This
  browser reads the gist and checks owner, ID and signature; the tribe keeps `{ login, gist, at, sig }` beside your
  public ID only after checking the signature itself (`POST /api/identity/github`, no network). Friends see
  "GitHub @login" on your row and a GitHub button that checks the gist from their own browser. **Unlink GitHub** removes
  it. A new ID (restored or lost) drops the link, since the gist names the old ID. Test: `app/test/tribeid_github_test.js`.
- [x] **Wave 4: move it with a QR code** (2026-12-23). Signing in on a new phone left the Tribe ID behind, so the phone
  made its own and the two devices took turns being "you". Now **Sign in on another device** brings it: the key goes into
  the bundle that already moves your other tribes, sealed with AES-GCM by a random secret that is only in the picture's
  `#fragment`. The tribe's computer holds the sealed bundle 10 minutes at most and deletes it on the first read; it never
  has the secret. **Brings your Tribe ID** turns it off. A typed code can't bring it (it has no secret). A device that
  already has another ID is asked which to keep. Needs https, like every Tribe ID. Undo signs the new device out but can't
  take the ID back, so the sheet says to scan only with a device that is yours. Friends › Your Tribe ID has **Move to
  another device**. Test: `app/test/e2e_tribeid_move.py`.
- [ ] **Later, GitHub through the host's sign-in**: when a host has turned on GitHub sign-in (`server/oauth.js`), the
  same link can be made with one click instead of a gist. Kept for later because it needs each host to register an
  OAuth app, and the gist works for everyone today.

## Decisions

- 2026-12-08, decided: cached in the browser (IndexedDB key, `localStorage` public facts) plus a passphrase-locked backup
  file, not a cookie, because cookies travel to the server.
- 2026-12-08, decided: accounts stay optional and off by default; nothing in this plan requires one.
- **open**: the name, "Tribe ID" or "Lens ID" (Campton said "tribe ID" in this ask).
- 2026-12-08, decided (Campton: "do what you recommend"): GitHub is linked by a signed public gist first. It needs no account, no OAuth app and no server call to GitHub; any friend can check it. Host sign-in comes later as a shortcut.
- **open**: whether an account may also hold an encrypted copy of the backup (convenient, but it puts a sealed key on a
  server, which the Proof page would then have to say).

## Proof

- `node app/test/tribeid_saved_test.js`: made with no account; same ID after reload; only public facts remembered;
  backup sheet checks the passphrase and downloads a sealed file; no request carried the file or the passphrase;
  clearing IndexedDB makes a new ID and shows the lost card; wrong passphrase refused; right one restores the same ID and
  the tribe links it again; tampered and foreign files refused.
- `node app/test/tribeid_github_test.js`: the server keeps a GitHub link only when it is signed by the member's own ID for
  their own gist (forged, other user's gist and bad names refused; re-publishing keeps it; unlink works); Link GitHub in the
  window refuses a gist posted by someone else and links your own (also with Windows line ends); a friend sees
  "GitHub @login" and Check confirms it; a gist that changed owner or lost the statement fails the check; every gist read
  came from a browser, never the tribe's computer.
- `node app/test/msgwin_test.js` and `node app/test/identity_test.js` still pass.
- Checked in headless Chromium at 1400x900 and 390x844. Not yet checked on a real phone, Safari or Firefox.
