# Fixes from the scan of 2026-12-23

The scan found nine known problems ([HANDOFF-2026-12-23.md](HANDOFF-2026-12-23.md#known-problems-found-on-2026-12-23)).
Number 1 was fixed the same day (#130). Campton's word on the rest: park the money part, do the others. This page is the
study plan for numbers 2 to 5, written before each one was built (CAMPTON_PHILOSOPHY.md §12). Part 6 comes from the same
scan. So does one more, which has its own page: cloud tribes are kept apart ([CLOUD-TRIBES.md](CLOUD-TRIBES.md#kept-apart)).

## 1. A game made before the tribe is shared is kept (known problem 2)

**Problem.** On the website, "A snake game for our group" makes a game in a few seconds. The game was only drawn on that
screen: the tribe that lives in the browser had no code to put it in. Reload, or move the tribe to a computer, and it was
gone. Websites and apps made the same way were kept.

**Fix.**

- **It is saved as the project's code, in the browser.** The game's files go where Files › Code already keeps files on
  this device (`app/ui/phonelocal.js`). The dashboard, Preview and Files › Code show them, and an edit there shows in
  Preview.
- **It can be changed there with no AI.** Beside the game, "make it faster" or "make it purple" changes the setting in
  `config.js` (`app/ui/previewflint.js`), with Undo. Flint says plainly which jobs need the tribe online.
- **It moves with the tribe.** One call, `POST /api/projects/:id/flint/bring`, puts the files in the project's folder on
  the host. It never writes over a file: a second game gets its own folder in `builds/`, and a GitHub file edited on
  both sides is kept twice. Sending it again adds nothing. A host from before this call gets the same files one by one,
  as Files › Code saves them. If they don't arrive, the move stops, says so, and everything stays in the browser.
- **It is in every copy.** The folder or zip copy and **Download a copy** have the files. A saved `.tribe` file and a
  friend's read-only link have the starter's name and settings, never code: an opened file is someone else's data. Code
  written by hand is not in those two, and the **Saved** sheet says so.
- **A new idea asks first** when the game was changed since it was made.

**Found on the way, and fixed.**

- **Keep editing** on a game went to the dashboard instead of the game, on a computer too (`app/ui/preview.js`).
- A friend's read-only link never opened for someone new to the website: the first screen replaced the address before it
  was read (`app/ui/hub.js`).

**Tests.** `app/test/e2e_keep_game.py` (the whole path in a browser, with a host of today, one from before and one that
fails once), `app/test/bring_code_test.js` (the host's call: names, links, clashes, GitHub edits, who may), and
`app/test/starters_test.js` (every starter also runs as one page).

## 2. Every way to the free cloud moves the tribe (known problem 3)

**Problem.** A tribe that already runs on a computer had three buttons for the free cloud. Two of them opened a new, empty
tribe and never said that the real one had stayed behind. The third had four steps to do by hand, left the code out, and
cut long task lists short.

**Fix.** One screen, **Move it to the cloud**, behind every **Free cloud** button of a tribe that runs somewhere already
(`move()` in `app/ui/tribecopy.js`). The host names the tribe and presses **Move it there**.

![The move, before you press it](screenshots/cloud-move.png)

- **Every project goes with its code, designs, docs, tasks, chat, bugs, ideas, decisions and dates**, archived ones too, and
  everything keeps its name, so links between them work. Your own reminders come along. Big projects go in parts (`POST /api/import/more`),
  so a long task list or chat arrives whole. For each project the screen then lists what arrived and what stayed.
- **Stopping half way is safe.** The new tribe is remembered. Pressing **Try again**, even after a reload, goes on in the
  same one, and nothing arrives twice.
- **Nobody is left behind.** Everyone who opens the old tribe sees where it went, with a button that joins the new one. The
  host can take that notice down. Nothing is deleted on the computer.
- **Only the host can move it.** A friend is told who can, and may save a copy or start a cloud tribe of their own.
- **By hand** is one tap away, for a server of your own.

![After the move](screenshots/cloud-move-done.png)

**What stays, and the screen says so.** Pictures and other uploaded files (a bug brings its own), whiteboards, notes, money,
other channels and direct messages. A task that was somebody's says whose, because friends join the new place again. Of
the code: keys and secrets, hidden files, links that lead out of the project, files over 4 MB, and what is over 2,000
files or 24 MB in one project. The history of the code stays too. A project on public GitHub is cloned again in the
cloud, with your unsaved edits on top. A private one arrives as files, and you sign in to GitHub there to connect it.

**Found on the way, and fixed.** Two tasks made in the same millisecond could get the same id, and the second one then
replaced the first (`createTask` in `server/index.js`, `addTask` in `app/ui/offline.js`).

**Tests.** `app/test/e2e_move_to_cloud.py` (the whole move between two real servers, stopped half way, on a computer and a
phone), `app/test/move_code_test.js` (what is copied, what never is, who may), `app/test/e2e_cloud_home.py` and
`app/test/e2e_tribe_copies.py`.

## 3. The cloud link opens the join page (found while testing number 3)

**Problem.** `tribecode.org/t/<name>` is the link the start page, the app and our docs tell people to send. It opened the
website's welcome tour, a pretend tribe with nothing about the real one. Only the longer link inside **Invite** let a
friend in. A friend who pasted a tribe link into the app was told to paste "the full invite link".

**Fix.** A cloud tribe's address now has a front door (`door()` in `server/index.js`).

- **Somebody new** gets the join page with the tribe's name, types a name and is in. If a friend sent them a link to a
  message, they land on that message.
- **People who are in the tribe** go straight to the app, as before.
- **The link works from the first minute** of a new cloud tribe, and the screens that make one say who can use it:
  "Anyone with this link picks a name and they're in."
- **The host decides.** Turn the tribe link off in **Invite**, or give it another name, and the address shows a page that
  says whose tribe it is, how to get an invite, and where members sign in. That page never gives out the invite code.
- **Paste it anywhere.** Where the app asks for an invite link, the tribe link works too: on the website it opens, and the
  installed app joins there and then.
- **The tour stays on the website.** A tribe's own address never shows it.

**Know this.** A tribe link was already open to anyone who has it, at `<name>.tribecode.org/t/<name>`. Now the short
address leads to the same page, for tribes that are in the cloud already too. A tribe whose host never opened **Invite** has
no link yet, so its address stays closed until they do.

**Tests.** `app/test/e2e_cloud_door.py` (a newcomer, a member, a message link, a closed link, a phone, a pasted link) and
`app/test/farm_live_test.js` (through the real relay code).

## 4. A cloud save that fails is tried again, and nothing is lost over it (known problem 4)

**Problem.** A cloud tribe's folder is on a disk that is wiped each time the cloud goes to sleep, so it is saved to
Cloudflare's file store first. When a save failed, only a log line said so. The farm answered "all saved", the machine
stopped, and the work since the last good save was gone. A new tribe could be promised to its maker without being saved.
A tribe whose saved copy was missing opened as an empty one.

**Found on the way: big tribes.** One request out of a Cloudflare container may carry 100 MB
([their limit](https://developers.cloudflare.com/containers/configuration/outbound-traffic/)). A tribe that packs to more
than that, and a few videos are enough, went in one request, so by that limit none of its saves could work.

**Fix** (`server/farm.js`, `relay/src/index.js`).

- **It tries again.** Three times in a row, then every minute, whether the tribe is awake or asleep.
- **The machine stays on until everything is saved.** The farm now answers "not yet" and names the tribes. While that
  lasts, nobody is put to sleep for nothing. After a day of trying it stops anyway: a day costs about $1
  ([prices](https://developers.cloudflare.com/containers/pricing/)), but a machine that can never stop would cost money
  for ever, and no update could reach it. A farm that doesn't answer at all gets five minutes, as before.
- **People hear of it.** After ten minutes everyone in the tribe sees "TribeCode Cloud can't save this tribe right now. It
  keeps trying. Keep a copy to be safe.", with **Save a copy**. It leaves by itself when a save works again.
- **Big tribes are saved in parts.** The old copy stays until the last part is in.
- **A new tribe is saved before its maker hears about it.** If that fails, they are told so, and the name stays free.
- **Never an empty tribe in place of a real one.** A saved copy that is missing says so. One that arrives half way is
  thrown away. Before, half a copy could pass for the tribe's folder and be saved over the whole one.

**What can still be lost.** If the machine itself dies without a warning: what was done since the last save, 5 minutes at
most while saves work.

**Tests.** `app/test/farm_store_test.js` (a store that refuses, a tribe over 100 MB, missing and half copies),
`app/test/farm_hold_test.js` (when the relay may stop the farm), `app/test/farm_r2_live_test.js` (the real store code, with
a local R2), `app/test/farm_live_test.js` (a new tribe while the store is down, a wiped disk) and
`app/test/e2e_cloud_unsaved.py` (the notice, on a computer and a phone).

## 5. Whoever leaves the tribe comes off its code on GitHub (known problem 5)

**Problem.** Linking GitHub puts a person on the tribe's repositories. Nothing took them off again. Someone who was
removed, who left, or whose guest pass ran out could still change the code on GitHub, while the app said "Their access
ends now". The tribe's computer also kept their saved GitHub sign-in.

**Found on the way.**

- Someone invited to one project was put on the repositories of every project, also of projects they can't open here.
- A 24-hour guest got lasting access.
- An owner who signs in with TribeCode's own GitHub app (the usual way) can't add or take off anyone: GitHub doesn't
  give that app the right to manage people. The GitHub login on the tribe's computer often can, but wasn't tried.
- Two people linking GitHub in the same second could wipe each other's entry in the list of who was added.

**Fix** (`server/ghcollab.js`, `server/github-auth.js`, `server/team.js`).

- **TribeCode remembers whom it added,** with the GitHub account's number, so a changed GitHub name doesn't matter.
- **They come off when they go.** Removed, left, account deleted, guest pass over: off every repository TribeCode added
  them to. Taken out of a project: off that project's repository. Made a spectator: off all of them. An invitation they
  never accepted is taken back. TribeCode then asks GitHub whether they are really off.
- **Only what TribeCode did.** Someone who was on the repository before, or was added by hand, stays. The owner sees them
  at the top of **Members**, under "Still on your code", with **Take them off** and **They can stay**.
- **The same list when it doesn't work.** GitHub refuses, or can't be reached: the owner gets a notice, the reason, and a
  link to the right page on GitHub. When GitHub was only away, TribeCode tries again by itself.
- **Their saved GitHub sign-in is deleted at once,** also of people who left before this version.
- **People get the code of their own projects,** plus the team code the owner lists. Guest passes don't get any. The
  friends in a session tribe still do, until its link ends.
- **It is said beforehand.** The windows for removing someone and for leaving name the repositories.

**People added before this version.** TribeCode didn't write down whom it added, so it doesn't guess: when one of them
leaves, they go on the owner's list.

**Not done.** Taking a repository off the team code list, or disconnecting a project from GitHub, takes nobody off it.

**Tests.** `app/test/ghcollab_leave_test.js` (the server against a stand-in for GitHub) and
`app/test/e2e_github_leave.py` (the windows and the list, on a computer and a phone).

## 6. GitHub asks you first, and the sign-in ends where it began

**Problem.** **Connect GitHub** gives a tribe a sign-in that can change your code. The sign-in service at
`auth.tribecode.org` has to be sure of two things: that you meant this tribe, and that the browser coming back from
GitHub is the one that left. It wasn't strict enough about either.

**Fix** (`relay/src/ghauth.mjs`, `relay/src/index.js`, `server/github-auth.js`, `server/farm.js`, `server/relaylink.js`).

- **It asks first.** Before anything goes to GitHub, a page shows the tribe's address and waits for **Continue to GitHub**.
  The same page comes before **Continue with GitHub**, the way to sign in to a tribe.
- **No page where there is nothing to ask:** a tribe on this computer's own address, and a tribe that TribeCode Cloud runs.
  An address under `tribecode.org` isn't enough for that, because a tribe on anyone's computer can have one. The cloud
  proves itself to the relay each time it connects, and the sign-in service asks the relay.
- **It ends in the browser where it began.** GitHub's answer counts only in the browser that the service sent to GitHub.
  The tribe saves the sign-in at once only in the browser where Connect GitHub was pressed. In any other one, like the
  browser a phone opens from a Home Screen app, the tribe asks first, by name: "Link @maya-gh to Maya?", with **No**.
- **A plain `http` address on your Wi-Fi** goes straight to the short code, because the service never sends a sign-in there.

**Know this.** A tribe on your own computer with a `<name>.tribecode.org` link shows one page more than before. The
service's part works for every version of TribeCode at once. The tribe's part reaches the installed app with the next
release.

**Tests.** `app/test/gh_web_signin_test.js`, `app/test/gh_signin_broker_test.js` and `app/test/farm_hold_test.js` (the
cloud's proof), all against a pretend GitHub, and `app/test/e2e_gh_web_signin.py` and `app/test/e2e_gh_signin_built_in.py`
(the pages in a browser).
