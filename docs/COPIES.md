# Every friend keeps a copy (p12)

Camp asked for it to be "user friendly to push and pull from each other, understanding auto-GitHub". In the app those
words never show up. People see **Send my changes**, **Get the latest**, **backed up** and **saved versions**.

## What each person has

- **A copy on each device.** Each member's TribeCode keeps a copy of what they can see in the tribe: the projects list,
  the website and app designs, docs, tasks and chat. It lives in the browser's storage for that tribe's address
  (`tribecode.copy:*`). It never holds sign-ins, keys, tokens, invites, or anyone's private messages. `app/ui/copies.js`
  keeps a list of what may be copied and what never is.
- **Live while connected.** The editors already follow each other live over the websocket. Each successful read
  refreshes the copy (`TribeClient.api` → `TribeCopies.keep`).
- **Read and change offline.** When the computer that runs the tribe can't be reached, reads come from the copy: the chat,
  the dashboard, the projects, the Work board and Files, also after the app was closed and opened again. App Creator and
  the website designer open from it too. Edits wait on the device: messages, tasks and pages in the outbox, designs as
  "saved on this device" drafts.
- **Only for whoever saw it.** Somebody else who signs in on the same device doesn't get the copy. What the first person
  wrote waits until they are back, and never goes out in another name.
- **Catches up on reconnect.** When the connection comes back, what waited is sent and the latest is fetched. The copy is
  also refreshed every 10 minutes while connected.

## The chat

The last 60 messages of the open project's chat show the moment TribeCode opens, before the tribe has answered and while
its computer is off (`app/ui/chatkeep.js`). Private chats are never kept. A message that arrives while the list of messages
is still on its way is put into it; it used to disappear until the next visit.

## Tasks and pages

With the tribe off you go on working (`app/ui/awaywork.js`). What you add, change or delete on the Work board and in Files
shows at once, says **Waits to send**, is still there after closing the app, and goes out in order when the tribe is back.
Before, it was gone from the screen once the tribe was back, and never arrived.

- **Somebody changed the same page meanwhile.** Different lines are put together. When both changed the same line, yours is
  kept as a page of its own next to theirs, and a line says so. A page somebody deleted comes back with what you wrote.
- **You type on while the tribe comes back.** Every key counts on top of the text it was typed into, so your words and your
  caret stay in their line, whatever others changed above and below (`mineOn` in `app/ui/docs.js`). The bar that asked you
  to pick one of two versions of a page is gone.
- **The tribe says no.** It stays on this device, a change to a page as a page of its own. A line on the Work board and in
  Files offers to add it to the open project.
- **Once, not twice.** Each new task or page has a number of its own, so asking again after a lost answer makes one thing
  (`madeBefore` in `server/index.js`). Two windows show the same waiting things, and one of them sends.
- **The last words.** Leaving a page or putting the app away a moment after typing no longer drops them, on a slow line or on
  one that is dead without anybody knowing yet. What has no answer from the tribe is kept for the next start.
- **Written from outside.** A page that another app or an AI helper changes on disk is taken line by line (`diffLines` in
  `server/ot.js`), so what somebody is typing in between stays where it is.

## Two people change the same thing

In the same minute, or one person on a computer and a phone. Whoever saved last used to wipe out what the other one had
done, without a word. Now a save says what it started from (`was`), and what somebody else changed since is put together
with it. One file does that for the browser and the server: `app/ui/merge.js`.

| What | Put together | Both changed the very same bit |
|---|---|---|
| A page in Files | letter by letter, live (`server/ot.js`) | both stay |
| A code file | line by line, the way git does it (`lines`) | you are asked: yours, theirs or both |
| A website or an app in the designers | block by block (`data`, see below) | you are asked, block by block |
| Your notes on Home, the vision | line by line (`keep`) | both lines stay |
| A task: its text, its steps, its labels | line by line, step by step (`keep`) | both lines stay; a tick is whoever saves last |
| The Launch kit, Motion Studio, the words of a website made from a template | field by field (`keep`) | that one field: whoever saves last |

**Code files.** Nothing is saved before you picked. A file somebody deleted while you wrote in it, and a new file whose name
is taken, ask too, and so does "Send to the main copy" when somebody changed the main copy since you began yours. An AI
sends whole files and doesn't say what it started from: that is what it read last. On the same lines it is told to read the
file again.

**A task** takes its changes field by field. Agents write their progress notes into its text, so a change to the text, the
steps or the labels says what it started from (`{ subtasks, was: { subtasks } }`), also when it waits for the tribe
(`awaywork.js`). What a task holds besides its title is one rule, `TribeTaskCore` in `taskcore.js`: the tribe, a tribe that
lives in a browser, a move and a saved copy all put a change into a task with it.

**A new thing that saves itself** sends `was` too, and the server answers with what it has now. `TribeCopies.follow` is the
browser's half: one question at a time, what you typed meanwhile goes on top, and while the tribe is off the change waits on
this device. Draw it again with `TribeUI.typed(el, true)`, and the cursor stays in its word.

## A tribe in your browser

Everybody starts with one: no computer, no account, everything in this browser (`app/ui/offline.js`). Three things keep it
whole:

- **How it is written down** (`solostore.js`). Two tabs put their changes together the way two people do. When the small
  store is full, long texts go to the browser's big one. When there is no room anywhere, it says so and saves a copy.
- **What a tribe's computer does for it** (`soloserver.js`): votes, the Work board, bugs, the calendar, meetings, reminders,
  "Send later", check-ins, suggestions and search. That is the same code as on a computer, `app/ui/both/*.js`: `server/`
  has a file of the same name around each of them. The browser fetches it a few seconds after such a tribe has opened, so a
  first visit stays small ([FIRST-VISIT.md](FIRST-VISIT.md)). Of several tabs one looks at the clock.
- **What comes along** when it moves to a computer, or is saved in a file and opened again (`both/moving.js`,
  `moveover.js`, `tribecopy.js`; on a computer `server/soloimport.js` and `server/tribecopy.js`). A move keeps the names of
  things, so links between them work, and can be asked for again after it broke off. An opened copy gets new names: it may
  stand beside the original. What somebody else wrote has their name in front.

A file in `both/`:

- reads no files and has no `window`. What it needs is handed in. Another shared file it uses is named in its first line, as
  the others do it (`merge.js` in `board.js`);
- gets `store`, the folder of one project: `readMd`, `writeMd`, `listMd`, `readJSON`, `writeJSON`, and `own(name)`, the name
  a new record gets;
- has `pack(me)` and `bring(was, me, h)` when it keeps something with a project. What comes in is a file from somebody:
  take the fields you know, checked, and leave alone what is there already;
- is named in `PARTS` (`offline.js`) and `SHELL` (`sw.js`).

## When both sides changed something

Each design remembers the last few versions it started from (`setBase`/`getBase`, by `rev`). When a save meets a newer
version, `merge3(base, mine, theirs)` puts the two together:

- objects are merged key by key;
- lists of things with an `id` are merged by id: pages, sections, screens, blocks and widgets. New blocks from both
  sides are kept, blocks removed on one side stay removed, and a reordered list keeps the newer order;
- different blocks are put together by themselves, and a quiet line says so;
- the same block changed on both sides is the only case where a person chooses: **Two people changed this** · Keep mine /
  Keep theirs / Keep both. Keep both keeps their block and puts a copy of yours right after it. One field outside any
  block offers only Keep mine / Keep theirs. "Decide later" changes nothing.

Where this runs:
- App Creator: opening with changes that couldn't be sent, a save that meets a newer version, and changes sent with App
  Creator closed.
- The website designer: a save that meets a newer version, and opening with a draft made away from an older version.
- With no known starting version, the old whole-design choice is still there as a fallback.

## Send my changes · Get the latest

Click the status line under your name (`tribestatus.js`). The card has a **Your copy** section:
- "3 changes to send", or "Up to date · 2 min ago";
- **Send my changes** and **Get the latest**. Both happen by themselves; the buttons do it now;
- **Who sent what**: the last saves that reached the tribe, folded by person and thing ("Camp sent 4 changes to the
  website"). The server keeps it in `.tribe/copies-log.json`, read at `GET /api/copies/log`, limited to projects the
  reader can see. It holds names and what changed, never content.

The status line adds "· 3 to send" while changes wait. All of this works the same for a friend's copy of the host's tribe
and for two computers of the same person: each device is simply another member device with its own copy.

## The direct path between friends

- **Ready now:** the tribe server is the meeting point. Over Tailscale or the same Wi-Fi, a friend's TribeCode talks
  straight to the host's computer, with no cloud in between (see ONLINE-MODES.md, "Run your own server"). That is the
  direct friend-to-friend path today, and the copy makes it work when that computer sleeps.
- **Later:** copies flowing friend to friend over WebRTC with no tribe server at all. It would need a signalling step,
  NAT traversal (STUN/TURN), and the same merge run on both ends. Calls already use WebRTC; data does not. Not built.

## Backup on GitHub

One card, in **Agents & office › Get set up** and in **Where it lives** (`TribeGitHubConnect.backup`):
- the sentence "every change is saved to your GitHub, so nothing is lost and friends can get the latest even when your
  computer is off";
- **On/Off**. On means `mode: auto, trigger: save`: a moment after each save, the design files and the project folder go
  to GitHub. The design files written by `designfiles.js` now start a backup too;
- "Backed up a minute ago" and **See it on GitHub**;
- **What is backed up**: the website and app designs as real files (`site/site.json`, `app-web/app-design.json` and the
  pages), plus the project folder's code and docs. **Never** backed up: keys, passwords and sign-ins, `.tribe/`, or
  anyone's private messages. `server/sync.js` refuses `.env`, `.env.*`, `*.pem`, `*.key`, `id_rsa*`, `id_ed25519*`,
  `.npmrc` and `secrets/`, whatever a `.gitignore` says, and `.tribe/` is never staged;
- **Get the latest from GitHub**, for a friend when nobody's computer is on. It reads `site/site.json` and
  `app-web/app-design.json` from the backup through GitHub's contents API, puts them in this device's copy, and the
  editors open them. That works for a public backup. For a private one it says so plainly: there is no token in the
  browser, so the friend opens it on github.com with their own sign-in.
- **Keep the tribe going on GitHub when everyone's offline** (opt-in, GITHUB-MAILBOX.md): chat and tasks keep moving
  through a `tribe-data` line of the backup while nobody's computer is on, and the tribe's computer catches up after.
  **Publish** puts the website on GitHub Pages.
- With the backup on, the save line where you work says "Saved · a copy goes to GitHub". It is a quiet line, not a popup.

## What the owner sets up on GitHub

The token path works today with nothing to set up: someone pastes a token, or the host already has the `gh` CLI signed
in. For one-button "Sign in with GitHub" (the device flow):

1. Create an OAuth App under the TribeCode GitHub account or org (Settings › Developer settings › OAuth Apps › New),
   with homepage `https://camptonsworld.github.io/TribeCode/` and callback `http://localhost:4747`.
2. Tick **Enable Device Flow**.
3. Put its Client ID (not a secret) in `BUILTIN_CLIENT_ID` in `server/github-auth.js`, or set `TRIBE_GITHUB_CLIENT_ID`
   on a host. Until then the device flow stays behind that setting, and the token path is the fallback.

More detail in GITHUB-AND-FOLDERS.md and GITHUB-CONNECT.md.

## Tested

`app/test/merge_test.js` compares `lines` with git itself on random texts. `app/test/same_file_test.js` and
`app/test/e2e_code_edit.py` have two people and an AI in one code file, `app/test/two_people_test.js` and
`app/test/e2e_two_people.py` do the same with notes, the Launch kit, Motion Studio, a website's words and the vision.

For a tribe in a browser: `app/test/solo_store_test.js` and `app/test/e2e_solo_tabs.py` (two tabs, a full browser),
`app/test/e2e_solo_server.py` (what a tribe's computer does, also with two tabs and in the evening), `app/test/moving_test.js`,
`app/test/e2e_move_all.py`, `app/test/e2e_move_work.py` and `app/test/e2e_move_to_cloud.py` (everything comes along, once,
also after a break, and an odd file does no harm).

`app/test/e2e_chat_at_once.py` and `app/test/e2e_away_work.py` play the chat and an evening of tasks and pages with the
tribe off, on a computer and a phone, with two people on one device and two windows. `app/test/e2e_page_together.py` has two
people type in one page without a pause while the tribe goes off and on. `app/test/live_pages_test.js` is the server's side.

`app/test/e2e_copies_sync.py` covers:
- two members, with the friend offline: changes to different blocks are put together, and the same block offers the
  choice, where Keep both keeps the two;
- the counts and buttons, and who sent what;
- the backup turned on from its card, with a local bare git repo standing in for GitHub (`TRIBE_GITHUB_GIT`). It records
  the design files, with no `.env`, no `.tribe/` and no key;
- the host turned off: the friend gets the latest from the backup. Its "api.github.com" is answered in the page from that
  bare repo.

GitHub's real API is never called.
