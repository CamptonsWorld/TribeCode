# Online and sharing, one simple model

Study plan and handoff for Campton's ask on 2026-12-04: "simplify TribeCode's online and sharing services". Branch
`claude/project-thread-4egzwm`. Related pages: `ONLINE-MODES.md` (the status words, unchanged), `CLOUD.md` (free cloud),
`HOSTING.md` (your own server), `COPIES.md` (friends' copies).

## What was confusing

Going online, sharing, backup and hosting were spread over nine places, each with its own words and list:

| Place | What it offered |
| --- | --- |
| Where your tribe lives (`tribeladder.js`) | A "Right now" panel plus four numbered steps (On this computer, With friends, GitHub, In the cloud), with seven options and two "Coming later" tags |
| Sharing and backup card › More options (`sharecard.js` → `livingrepo.js`) | Home / GitHub / Hosting rows, then Move to a folder, Connect GitHub, Share through a synced folder, Backup settings, History, Share, Who can reach this computer |
| Hosting pill popout (`hostpill.js`) | Who can reach you, address, Keep the tribe on this computer, Invite, How we're connected, Settings |
| How your tribe works (`tribehow.js`) | Four rows of text (files, friends' copy, what never leaves, GitHub) |
| How we're connected (`netmap.js`) | The network picture |
| Where should it live? (`setuplocal.js`) | GitHub repo, This computer, Free cloud, Phone, Decide later |
| The phone chooser (`phonehost.js`) | This phone, Free cloud, My Android, A computer |
| Where it lives (`wherelives.js`) | Folder, friends, online, for a website or app |
| Publish (`publish.js`, `publishreal.js`) | A play link, then zip, GitHub page, itch.io, installable app, app packages |

## The one model

> Your tribe lives on this computer. Friends join with one link. If you want it open while this computer is off, pick
> one of two places.

Two questions, and nothing else to choose:

1. **Friends.** One button: Invite a friend (or Share this tribe when it is only in this browser, which moves it to this
   computer first). The link is the same for friends and AI helpers.
2. **When this computer is off.** Friends get in while it is on. To keep it open all the time: Free cloud or Your own
   server. Nothing else.

Everything else is folded under **Backup and more**: Backup on GitHub, the Desktop folder, a .tribe file, How we're
connected, Your copy, and Folder and GitHub settings (the old list, for people who need it).

Publishing a website or game is a different verb (make one thing public), so it stays in Publish.

## What changed (wave 1, built)

- `tribeladder.js`: the sheet is now "Sharing and backup": one sentence for what is true now (with Try again when it
  can't be reached, and How it works), the two questions, and the fold. The old step names (`a`–`d`, `github`, `cloud`)
  still open the right place. Removed: the four numbered steps, "Always on / Optional / You are here", "An always-on
  computer" (no button), "TribeCode cloud" and "Directly between friends" (both "Coming later").
- `sharecard.js`: the dashboard card's More options opens that same sheet instead of a second list. `TribeShare.list()`
  is the old list, reached from the fold.
- `tribehow.js`: "Here's how your tribe works" is now a picture with three stops (This computer, One link, Friends; one
  line each), the folder, and one quiet line that sign-ins and keys never leave. GitHub moved to the Sharing sheet. The
  create flow's last step says "Here's where your tribe lives".
- `tribestatus.js`: exports `copySection` so Your copy shows in the fold.

## Owned by other threads (not changed here)

- The invite sheet and the one-click invite link: "Simplify TribeCode profile settings" (`inviteone.js`). This sheet only
  calls `TribeInvite.open()`.
- The background service failing on Windows: "Stop Windows blocking TribeCode's background service".
- The phone app and notifications: "Offer TribeCode phone app and notifications".

## Next waves (not built)

1. **The link works anywhere by itself.** Today a friend outside the Wi-Fi needs the internet link turned on. With the
   Cloudflare relay Campton chose for calls (`TRIBE-CHAT.md`, Lens Relay), invites should just work from anywhere, and
   "How we're connected" becomes a detail nobody needs.
2. **Stay open, one answer.** When the relay can hold a sleeping tribe's messages, "When this computer is off" becomes a
   single switch, with Free cloud and Your own server under it for people who want them.
3. **Fold the setup and phone choosers into the same two questions.** `setuplocal.js` Where should it live? and
   `phonehost.js` still offer four or five homes. They should ask the same two questions.
4. **Retire the hosting pill popout** (`hostpill.js`); the pill is already hidden, but its popout is still reachable
   from Folder and GitHub settings › Who can reach this computer.

## Tests

`e2e_local_first`, `e2e_online_modes`, `e2e_real_tribe`, `e2e_folder_home`, `e2e_rooms` follow the new sheet.
`e2e_online_modes` fails later at the invite sheet's height (725 px against 720), which also fails on `main` before this
change.
