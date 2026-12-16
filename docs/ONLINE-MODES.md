# Online and offline, in plain words

*Also on this page, further down: [Online and sharing, one simple model](#online-and-sharing-one-simple-model); [Where it lives: a folder, your friends, online](#where-it-lives-a-folder-your-friends-online).*

A person should never have to understand a "mode" to keep working. This page is the one list of states a person can
actually be in, the one word for each, and where it shows. Code: `app/ui/tribestatus.js` (`describe()` decides the
words, `app/test/tribestatus_test.js` checks them).

## What was confusing (before p10)

- Four different things spoke about it, each with its own words: the line under your name ("On this computer",
  "Online", "Reconnecting…", "Just you for now"), the top pill ("Waking up the tribe…", "Offline · 3 waiting"), the
  hosting pill ("Hosting"), and the line above the message box ("Your tribe is offline").
- A friend on a free-cloud tribe could be told "Camp's computer is off", though no computer of Camp's was involved.
- Some places showed a dead box with the raw error ("Couldn't open this: This needs the tribe online"), with no reason
  in plain words and no way on. The invite sheet's AI helper part did this.
- Running your own always-on server was only in `docs/HOSTING.md`; nothing in the app said how.

## The states, and the one word for each

| What is true | Words people see | Dot |
| --- | --- | --- |
| The offline demo | **Demo** · Nothing leaves this browser | grey |
| A tribe kept only in this browser | **Only on this device** · Put it online to invite friends | grey |
| No tribe yet | **Just you for now** | grey |
| This computer runs the tribe, connected | **On this computer** | green |
| A friend's computer runs it, connected | **On Camp's computer** (first name) | green |
| A free cloud server runs it (Render) | **Free cloud** | green |
| Your own server that stays on | **Always-on server** | green |
| Connected, messages still sending | (same place) · **Sending 2…** | green |
| A moment after a drop (under 8 s) | **Connecting…** | amber |
| A napping free cloud server waking (about a minute) | **Free cloud · waking up** | amber |
| Can't be reached, and this device writes through the tribe's GitHub copy (GITHUB-MAILBOX.md) | **Through GitHub · updates every minute** | amber |
| Can't be reached | **Offline** or **Offline · 3 waiting**, with why: "Camp's computer is off or asleep", "The free cloud server isn't answering", "Your server isn't answering", or "Your tribe can't be reached right now" | red |

The rule behind them: messages, tasks and edits made while offline **wait and send by themselves** when the tribe is
back (the outbox in `tribe.js`). There is no switch to flip.

## Where it shows

- **The line under your name** (bottom left, `userbar.js`): always there, always the state above. Tap it for a small
  card that says what it means and the one or two things to do: Try again now, Invite a friend, Put it online, Where it
  lives, Who can reach you (on the computer that runs it), Run your own server.
- **The top pill** (`healthpill.js`): only while something needs attention (connecting, offline, messages waiting).
  Same words. Tap to try again.
- **The pill on the computer that runs it** (`hostpill.js`): "On this computer"; tap for who can reach you.
- **Above the message box** (`offlinechat.js`): the same reason, and how many messages are waiting.
- **Settings › Projects and backup › Where your tribe runs**: the same words, and Run your own server.
- **Where it lives** (step 2): the same words, and Run your own server.

## How we're connected (p13)

One sheet, **Your network · How we're connected** (`app/ui/netmap.js`, `GET /api/network` in `server/network.js`),
opened from the status line's card, the "On this computer" pill and Settings › Where your tribe runs.

- A flat picture: the tribe's computer in the middle, each person around it with one label. The server sees which way
  each signed-in request came (only the kind is kept, never the address, in `.tribe/network-seen.json`):

  | Label | When |
  | --- | --- |
  | **This computer** | the same computer (loopback, no proxy header) |
  | **Same Wi-Fi** | a home-network address (10/8, 172.16/12, 192.168/16, link-local, fc00::/7) |
  | **Private link (Tailscale)** | a Tailscale address (100.64/10, fd7a:115c:a1e0::/48) |
  | **Internet link** | through Cloudflare / Tailscale Funnel (a proxy header) or a public address |
  | **Offline · has a copy** | offline, but connected before (so their device keeps a copy, COPIES.md) |
  | **Waiting to connect** | never connected yet, or an in-app invite not answered yet |

- Three sentences under it: where the tribe meets ("…and everyone keeps a copy on their own device"), who can reach it,
  and what happens when that computer is off (friends keep their copy and catch up; plus the GitHub backup line when
  it is on).
- One button per fix: **Turn on the internet link** (the computer that runs the tribe; `POST /api/share/public`),
  **Fix it** when that fails (Settings › this computer), **Try again now** when the tribe can't be reached. With the
  tribe off, the sheet draws the last picture it saw (kept on the device) and says so.
- The "On this computer" pill uses the same words (Same Wi-Fi, Private link (Tailscale), Internet link); its old
  "Share beyond my Wi-Fi" (which only reopened the invite sheet) now opens this sheet.

## Invite from your friends list (p13)

- The invite sheet's **A friend** starts with **People you know**: everyone you can already see in the tribe (your
  projects' people, starred friends first) who isn't in the open project yet (on Home: people who only see some
  projects, invited to the whole tribe). **Invite** sends an in-app invite. The tribe link, QR and one-time links stay.
- A friend's profile card and the People panel show **Invite to <project>** for the same people.
- The invite shows in their Home (**Invites · Someone invited you**, Join / Not now), in their inbox, and as a toast if
  they're in the app. **Nobody is added until they press Join.** Join adds the project (or the whole tribe), posts
  "joined … (invited by Camp)" and lands them on its dashboard with "Camp invited you." on the welcome card.
- API: `GET /api/friend-invites/people?project=`, `POST /api/friend-invites {to, project}`, `GET /api/friend-invites`,
  `POST /api/friend-invites/<id> {answer: 'join'|'later'}` (only the invited person can answer). Invites run out after
  14 days. The same permission rules as links: project-scoped people invite only to their projects.
- Not built: friends from a different tribe (another TribeCode server). Each tribe knows only its own people; reaching
  across tribes would need a directory both servers trust.

## Joining (p13)

`join.html`, `go.html` and the app's Paste invite link say the same thing for each case: **Checking the link…**;
**This tribe's computer is off right now** ("You'll join as soon as it's back. We'll remember this link and keep
checking": the link is kept in `tribecode.pendingJoin` and retried every 10–15 s, with **Try again now**);
**This link has expired** / **This link doesn't work** ("Ask your friend for a new one"); **Too many tries**; **You're
already in <tribe>** (then it opens; a key that stopped working falls back to the name step instead of a dead redirect).
After joining, the welcome card names who invited you (`/api/join` returns `invitedBy`).

## Things that can't work offline

Each says why in one line and offers the one fix, never a raw error. Inviting someone while the tribe can't be reached:
"Your tribe can't be reached right now", with Try again (and the tribe's address to copy when there is a public one).
In the demo: "The demo can't invite real people", with Make my own tribe.

## Run your own server (advanced)

Settings › Projects and backup › Run your own server (also Where it lives, the status card and Ctrl K). Code:
`app/ui/ownserver.js`.

1. **On a computer that stays on** (a home PC, a Raspberry Pi, a small server). Copy one command:
   - Docker (restarts by itself, keeps the tribe in a volume):
     ```
     git clone https://github.com/CamptonsWorld/TribeCode.git && cd TribeCode
     docker build -t tribecode .
     docker run -d --name tribecode --restart unless-stopped -p 4747:4747 -v tribecode-data:/data -e TRIBE_SETUP_CODE=<code> tribecode
     ```
   - Node 22 and git:
     ```
     git clone https://github.com/CamptonsWorld/TribeCode.git && cd TribeCode
     TRIBE_CLOUD=1 TRIBE_SETUP_CODE=<code> npm start
     ```
   The app makes a long random setup code and puts it in the command. Then paste the server's address and the code:
   `TribeCloudHome.connect()` claims the empty server (`POST /api/bootstrap`), the same step as Free cloud. A tribe
   kept only on this device moves there; a tribe that is already shared opens the new one beside it. `TRIBE_CLOUD=1`
   is what allows claiming from another device with the code (`server/index.js`).
2. **Peer to peer over Tailscale.** Tailscale links devices directly and privately (WireGuard). Friends you add to your
   Tailscale network open this computer's Tailscale address (shown with Copy when Tailscale runs, from
   `/api/health` `lan[].kind === 'tailscale'`). No cloud in between.

### What is real and what is not built

- **Works today:** an always-on server you run (Docker or Node), claimed from the app; friends connecting straight to
  your computer over Tailscale; a public https address through Tailscale Funnel or a Cloudflare quick tunnel
  (Share beyond my Wi-Fi, `server/share.js`).
- **Not built:** every friend's app keeping a full copy of the tribe and syncing directly with the others (true
  multi-copy peer to peer). Today one computer or server runs the tribe and the others connect to it, so it has to be
  on. Calls already connect people directly (WebRTC), but the tribe's data does not travel that way.
- **Built in p12 (docs/COPIES.md):** every friend's device keeps a copy of what they can see. They can read and change it
  offline, and it catches up on reconnect. Designs are put together block by block, with "Two people changed this" only
  for the same block. Send my changes / Get the latest sits by the status line. "Get the latest from GitHub" works when
  nobody's computer is on. The tribe server is still the meeting point; friend-to-friend over WebRTC is still later.

## GitHub, one status everywhere

`TribeGitHubConnect.status()` and `.chip(el)` (`app/ui/ghconnect.js`): "GitHub · Connected as @name" or
"GitHub · Not connected" with **Connect**, which always opens the one Connect GitHub sheet. A tribe kept only in this
browser says "Copy on GitHub" when it has one. Shown in Where it lives (step 3); Settings keeps the full sign-in block.

---

## Online and sharing, one simple model

Study plan and handoff for Campton's ask on 2026-12-04: "simplify TribeCode's online and sharing services". Branch
`claude/project-thread-4egzwm`. Related pages: `ONLINE-MODES.md` (the status words, unchanged), `CLOUD.md` (free cloud),
`HOSTING.md` (your own server), `COPIES.md` (friends' copies).

### What was confusing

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

### The one model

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

### What changed (wave 1, built)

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

### Owned by other threads (not changed here)

- The invite sheet and the one-click invite link: "Simplify TribeCode profile settings" (`inviteone.js`). This sheet only
  calls `TribeInvite.open()`.
- The background service failing on Windows: "Stop Windows blocking TribeCode's background service".
- The phone app and notifications: "Offer TribeCode phone app and notifications".

### Next waves (not built)

1. **The link works anywhere by itself.** Today a friend outside the Wi-Fi needs the internet link turned on. With the
   Cloudflare relay Campton chose for calls (`TRIBE-CHAT.md`, Lens Relay), invites should just work from anywhere, and
   "How we're connected" becomes a detail nobody needs.
2. **Stay open, one answer.** When the relay can hold a sleeping tribe's messages, "When this computer is off" becomes a
   single switch, with Free cloud and Your own server under it for people who want them.
3. **Fold the setup and phone choosers into the same two questions.** `setuplocal.js` Where should it live? and
   `phonehost.js` still offer four or five homes. They should ask the same two questions.
4. **Retire the hosting pill popout** (`hostpill.js`); the pill is already hidden, but its popout is still reachable
   from Folder and GitHub settings › Who can reach this computer.

### Tests

`e2e_local_first`, `e2e_online_modes`, `e2e_real_tribe`, `e2e_folder_home`, `e2e_rooms` follow the new sheet.
`e2e_online_modes` fails later at the invite sheet's height (725 px against 720), which also fails on `main` before this
change.

*Brought in from `ONLINE-AND-SHARING.md` on 2026-12-16. The page as it was is kept in [archive/ONLINE-AND-SHARING.md](archive/ONLINE-AND-SHARING.md).*

---

## Where it lives: a folder, your friends, online

One path for a website (the website designer) and a phone app (App Creator), in three steps. Each step works without
the next one. The app shows it as one sheet, **Where it lives** (`app/ui/wherelives.js`), reached from the website
designer's download menu, App Creator's Export menu and Publish.

| Step | What is true | The one button |
|---|---|---|
| 1 In a folder | The design is real files in the project's folder, written a moment after every change | Open the folder |
| 2 With your friends | One link lets friends in. Everyone changes the same website and app, live, by their role | Invite a friend |
| 3 Online | A public address on the person's own GitHub account. It stays up when every computer is off | Put it online |

The words stay true for a tribe kept on a computer and for one kept on a free cloud spot: the sheet says "where this
tribe is kept", never "on your friend's computer".

### 1. In a folder

`server/designfiles.js` writes each design out as files, with no button to press:

- `<project folder>/site/`: `index.html` and the other pages, `assets/`, `fonts/`, `README.md`, and `site.json` (the design).
- `<project folder>/app-web/`: the phone web app (`index.html`, `app.js`, `sw.js`, `manifest.webmanifest`, `icon.svg`,
  `fonts/`) and `app-design.json` (the design).

The project folder is the folder the project was given (Files › Folder), else its code folder, else
`<tribe folder>/projects/<id>/`. When a project gets a folder later, the files follow it there on the next look or save,
and our untouched files leave the old place.

Rules the writer keeps:

- **Never silently over a person's own edits.** A list of what was written (path and hash) is kept in
  `.tribe/designfiles/<project>.json`. A file on disk that is neither what TribeCode wrote last nor what it is about to
  write was changed outside. Nothing is written then. The editors ask:
  - **Use the design**: their versions are first copied to `<project folder>/.my-changes/<time>/`, then the design is written.
  - **Keep my files**: the designer stops writing that folder. Publishing uses their files. "Write the design again" in
    the sheet turns it back on (and copies theirs aside first).
- **Only our own files are ever removed**, and only when untouched. A file a person added to `site/` or `app-web/`
  stays. Export no longer empties `app-web/` or `app-expo/`.
- **No path leaves the folder** and no write goes through a shortcut (symlink).
- **The folder is the way back.** With no saved design in the tribe's own data, `site/site.json` or
  `app-web/app-design.json` is read. Clearing the browser's storage loses nothing: the design is kept where the tribe is.
- **Open the folder** answers only on the computer that keeps the tribe (`isLocal`); anyone else is told where it is.

With no tribe at all (the app opened in a browser with nothing set up) a design is kept in that browser only, and the
sheet says so. When that person starts or joins a tribe, the design they made comes along into a project that has none yet.

HTTP: `GET /api/projects/:id/design-files`, `POST …/design-files/open`, `…/resolve { kind, use }`, `…/write { kind }`.
Websocket: `{ type: 'design-files', project, kind, held }`. Setting: `TRIBE_DESIGNFILES_MS` (the wait after a save, 700).

### 2. With your friends

Nothing new to learn: the invite link is the one in Invite. What this pass checked and fixed for the two editors:

- A friend who joins sees the same website and app and changes them by their role (`site.edit`, `app.edit`; others
  suggest, see `docs/ROLES-AND-PERMISSIONS.md` §5). The files in the folder follow whoever made the change.
- **When the tribe cannot be reached** both editors say so in the saved line ("Not saved yet: can't reach the tribe.
  Kept on this device"), keep the change on the device, try again by themselves, and send it when the tribe is back.
  App Creator did not do this before pass 4: it showed "Not saved: offline" once and the change was lost on close.
- A change kept on the device from a closed editor is sent the next time the editor opens. If someone changed the app
  in between, the person chooses **Keep mine** or **Keep theirs**.
- App Creator never opens a blank app, or the design kept on the device from before the tribe, in place of the tribe's
  app when the tribe cannot be reached. It says "Can't reach the tribe right now" instead.

### 3. Online

Publish › Where it goes (`server/publishreal.js`, `docs/PUBLISH.md`) now works with no code folder: it reads the
designed website or app straight from the project folder.

- **What goes online?** appears when the project has both a website and a phone app. Each keeps its own record and
  its own link (`<name>` and `<name>-app`), so one never replaces the other.
- **A link that stays up** publishes to the person's own GitHub account (GitHub Pages), shows the public address, and
  **Update it** publishes the newest design: pending file writes are finished first.
- The play link (Publish's first row) also works for a designed website or app with no code folder.
- Free limits and their sources are in `docs/HOMESCREEN-PATH.md` (Put it on your phone shows them in the app).
- The token is the member's own, kept on the computer that keeps the tribe. It is in no response, log or project file.

Saved versions and GitHub for the whole folder already existed and are part of the path:

- **Saved versions** (`server/versions.js`): in a folder with git, a saved version is a real commit; a plain folder
  gets a private history. Restore is always a new version.
- **GitHub as a copy of the folder** (`server/sync.js`): send the folder to a project on GitHub, and bring back
  changes a friend made there. A change that comes back onto a file the designer writes is treated like any outside
  edit: held, and the person chooses.

### Test

`app/test/e2e_path_journey.py` walks all of it once for a website and an app on a fresh folder. GitHub is a stand-in
(`app/test/ghmock.py` and a local bare git repository). What it found and what is left: `docs/PATH-AUDIT.md`.

*Brought in from `WHERE-IT-LIVES.md` on 2026-12-16. The page as it was is kept in [archive/WHERE-IT-LIVES.md](archive/WHERE-IT-LIVES.md).*
