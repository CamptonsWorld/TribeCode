# TribeCode on phones

*Also on this page, further down: [Starting a tribe from a phone, and sharing hosting](#starting-a-tribe-from-a-phone-and-sharing-hosting); [Hosting a tribe from a phone](#hosting-a-tribe-from-a-phone).*

## One tap: invite a friend

On the host: Home → **Invite a friend** (or the rail **+**, the "you're hosting" banner, or double-click **`Invite-A-Friend.bat`** on the Desktop). It makes a fresh project, turns on the link that works from anywhere (Tailscale Funnel or cloudflared), and copies it. Paste it in a text.

## A friend with only a phone

No TribeCode at home and no Claude Code subscription needed. Everything runs on the host's computer; the phone is a full member.

1. **Tap the link → type a name → Join.** The phone opens the app at its private link and offers **Add to Home Screen**.
2. **Chat shows "You're in"**: three big actions and the roles. No setup steps, no GitHub, no link to manage.
   - **Ask AI**: types `@ai` in the chat. The tribe's AI answers in the chat (see below).
   - **Voice note**: say it; it's typed out.
   - **Add an idea**: goes into the project notes that become the plan.
   - **Pick a role**: tap one to own that part (its folders and tasks follow).
3. **Talk to…** (top right in Chat) leads with Ask AI and says who answers right now. "Have Claude Code on a computer? Connect it too" is there for later.

### `@ai`: the tribe's AI, for anyone (server/askai.js)
A question after `@ai` goes to whatever AI the tribe has right now:
1. your own Claude Code, if it's online;
2. a teammate's Claude Code that's online, the host's first. It uses their subscription, so they decide in **Settings › Plan & AI › Friends can ask my AI**: *Ask me each time* (default: one tap on their phone), *Always*, or *Never*;
3. the host's local model (Ollama), which answers in the chat right away;
4. nobody: the question goes on the board as a task for the next Claude that connects.
The Claude that takes it answers in the same chat, starting with @name.

A friend who joins on a **computer** gets "One line connects your Claude Code" right after joining, with "No Claude Code? Skip this: type @ai" under it.

## Today: the installable web app (iPhone, iPad, Android)

No App Store needed. Your friend's phone gets the same TribeCode, laid out for a phone: bottom tab bar, chat tab, swipeable task board, tap-to-move tasks.

1. On your PC: **Invite friends**. The window shows a link and a **QR code** that point at your PC's network address.
2. Your friend points the iPhone camera at the QR code and opens the link, picks a name, and is in.
3. After joining, the phone opens a private link (`/m/<key>/`) and shows a guided sheet: **Share → Add to Home Screen**. The installed app opens full screen from its own icon, already signed in (iPhone Home Screen apps don't share storage with Safari, so the key in the link signs them in). Sign a phone out any time from **Settings › Account & sign-in**.

### Reaching your PC
- **Easiest:** as the host, turn on **Invite friends → Share beyond my Wi-Fi** for a public https address (Tailscale Funnel or a Cloudflare tunnel). See [HOSTING.md](HOSTING.md).
- **Same Wi-Fi:** works right away (the QR uses your Wi-Fi address).
- **Anywhere else:** install [Tailscale](https://tailscale.com) on the PC and the phone (free for personal use), sign both in, and TribeCode automatically puts the Tailscale address in the invite.
- **Voice huddles on a phone** need HTTPS (browsers block the mic on plain `http://` addresses). Run `tailscale serve 4747` on the PC once and share the `https://…ts.net` address it prints. Everything, including voice, then works on the phone.

## The phone layout

Below 820px wide the same app switches to a phone layout (`app/ui/mobile2.js` + `mobile2.css`, ported from the demo's phone screens). Desktop is untouched.

- **No header outside Chat.** A bare project line (the project's circle and name) sits at the top. Tap it, or **swipe from the left edge**, for the Discord-style panel: the project circles in a column on the left, the section list (New, Search, Chat, Docs & files, Updates, Tasks, Huddle, More, Pinned, Recents) beside it. Swipe back to close.
- **The rack** at the bottom: your avatar (your profile) · Chat · Docs · Updates · Tasks · the orange action (New task on Tasks, New doc on Docs, the New menu elsewhere). Badges show unread chat and things waiting on you.
- **In Chat** the composer owns the bottom, so the rack's icons move into a compact top bar, with **Talk to…** on the right: my Claude (your Claude Code's private chat), Qwen brain (`@brain` in #general), my desktop (hand a change to a computer that can push), #agents, #general and direct messages (friends first).
- **The composer:** `+` (photo, file, task, and Start a vote when votes are available) · the message · the mic, which turns into the orange send arrow as you type. One tap on the mic records a voice note: pause/resume, stop to preview and play it back, delete, or send.
- **Updates:** approvals that need you come first as the hero, each with an optional comment and big Approve / Deny buttons, then what happened, then what was decided.
- **Docs:** the pinned repo hero (with its picture: README art, the latest screenshot, or a tile), the living notes journal, files, then screenshots.
- **Tasks and Home:** a short **Suggested** list from today's plan (or open tasks nobody has) with Take it / Give to Claude, and a "Suggest a task" box.
- **Profiles:** tap your avatar, a person in Talk to…, or an avatar in chat. Add friend (kept on this phone), Network (their agents, projects and people), Message, Ask their Claude (in #agents).
- **Links opened inside Messenger, Instagram, Facebook, TikTok and similar apps** show a banner on the join pages: on Android it opens Chrome directly; on iPhone it copies the link and says to tap ••• → Open in Safari (those in-app browsers can't add TribeCode to the Home Screen or keep you signed in).

## Next: native iOS app (App Store / TestFlight)

TribeCode's desktop app is built with Tauri 2, which also builds iOS apps from the same code. Steps once a Mac is available:

| Step | What | Needs |
| --- | --- | --- |
| 1 | `cd app && npx tauri ios init` (creates the Xcode project) | Mac with Xcode 15+ |
| 2 | Point the iOS app at a tribe: it opens the join screen (scan QR / paste link) instead of hosting | small UI change, already supported by the in-app join flow |
| 3 | `npx tauri ios build`, upload to App Store Connect | Apple Developer account ($99/year) |
| 4 | Invite your friend through **TestFlight** (no App Store review needed for testers) | your friend's Apple ID email |

What the native app adds over the web app: push notifications when the app is closed, the mic without HTTPS, and a real App Store listing. Hosting a tribe stays on desktop: phones join.

---

## Starting a tribe from a phone, and sharing hosting

A tribe's code lives in its shared GitHub repo. To keep the tribe online and quick, someone runs it on a computer or server that stays on: the server, the chat, the docs, the repo and the agents' endpoint all run
there. Phones can't do that job (iOS and Android stop background apps, and there's no Node on a phone). So the plan is
not "host on the phone"; it's "a phone can start everything, and the hosting lives with whoever has a computer, and
can move".

### Words
- **Owner**: who started the tribe. Decides who hosts, can delete projects.
- **Host**: the computer running the tribe right now.
- **Co-host**: a computer that keeps a recent copy and can take over.

### Phase 1: start from a phone (shipped in v0.6.9, first part)
Phone Home's **+**, before you have a tribe, asks **Who runs it?**
1. **My own computer**: shares a link to yourself; install, open, and the app hosts (zero-step setup).
2. **A friend's computer**: shares a message asking a friend to host and send back the invite link.
3. **I have an invite link**: join.

Next in phase 1:
- **Pair a computer by QR**: the phone shows a QR; the desktop app scans it (or opens `tribecode://pair?…`), starts
  hosting with the phone's name as owner, and the phone is signed in immediately (a device link, like /m/<key>/).
- **Draft tribe on the phone**: until a host exists, ideas, voice notes, a vision and tasks are kept on the phone
  (IndexedDB). When the first host comes online, the draft moves in (one import call), so nothing waits on a computer.

### Phase 2: links that survive a move
Today an invite link is the host's address. If hosting moves, links break.
- The GitHub Pages friend link (`go.html#s=<host>&c=<code>`, site.js) becomes the stable address: the host publishes
  its current address to a small JSON on Pages (or a gist) each time it starts; `go.html` reads it and redirects.
- Phones remember the stable address, not the host's, so they follow a move without a new invite.

### Phase 3: move hosting in one tap
- **Move to another computer** (a row planned for Settings › Tribe & admin › Hosting): the owner picks a member who has the desktop app.
- The current host makes a backup (the existing Download backup: members, projects, chat, docs, tasks), sends it
  to the new host over the tribe connection, the new host restores and starts, and publishes its address (phase 2).
- Repos move by git (they're already on GitHub with autopilot); local-only repos are included in the backup.

### Phase 4: co-hosts and failover
- Members who turn on **Co-host** keep a copy: every few minutes the host pushes an encrypted snapshot (the backup
  format, encrypted with a key only tribe members' apps hold) to a private GitHub repo or straight to co-hosts.
- If the host has been offline for a while, a co-host's app offers **Take over hosting**; the owner (or any member
  if the owner is away too) taps it, the co-host restores the newest snapshot and publishes its address.
- When the old host comes back, it sees it's no longer the host and becomes a co-host.
- Phones show who hosts: "Host: Milo's PC · online", and "Ask Maya to host" when it's away.

### Working with desktop people
- Phones are full members: chat, voice notes, docs, tasks, votes, approvals, @ai (a teammate's Claude, the local
  model, or the board), and their own Claude Code from any computer later.
- Desktop people bring the Claude Codes, the repos, and the hosting; phone people bring ideas, reviews, approvals.

### Order
1. QR pairing (phase 1). 2. Draft tribe on the phone (phase 1). 3. Stable links (phase 2). 4. Move hosting (phase 3).
5. Co-hosts + failover (phase 4). Each step is useful alone and keeps "self-hosted, zero dependencies".

*Brought in from `MOBILE-TRIBES.md` on 2026-12-16. The page as it was is kept in [archive/MOBILE-TRIBES.md](archive/MOBILE-TRIBES.md).*

---

## Hosting a tribe from a phone

A tribe needs a host: something that keeps it online so friends and agents can reach it. Phones are bad at that job (iOS and
Android pause apps in the background, and phones don't ship Node.js), so TribeCode gives a phone four honest options. The
phone picks one in **Where should your tribe live?** (the "+" on the phone's Home with no tribe yet, `app/ui/phonehost.js`).

| Option | Friends can join | Needs | Good for |
|---|---|---|---|
| **This phone** | Not yet | Nothing | Starting right now: ideas, tasks, notes, chat with Flint |
| **Free cloud** | Yes, from anywhere | A free Render account | A tribe that stays up without anyone's computer |
| **My Android** | Yes, from anywhere | Termux | Hosting from an Android phone you keep charged |
| **A computer** | Yes | The desktop app on a PC or Mac | The everyday setup |

### This phone (instant)

A own tribe that lives in this phone's browser (the PWA): you, Flint and an empty first project. Tasks, docs, the vision and chat
are kept on the phone (localStorage and IndexedDB) and survive reloads and restarts. It runs on the same in-browser backend as the
offline demo (`app/ui/offline.js`, `mode: 'solo'`), without the pretend people or demo data. Flint answers from its built-in
intent router, and from the in-browser model if you turned that on.

What it can't do: invites, other people, agents, GitHub, huddles. The pill says **On this phone · move to a host for friends**.

**Move to a host.** When there's a host (any of the options below), open the pill › **Move to a host**, paste an invite link to it
and tap **Move**. The phone joins that tribe with your name, sends everything in one call (`POST /api/import/solo`,
`server/soloimport.js`; anyone allowed to start projects there can do it), and signs in to the host. Each phone project becomes a
project on the host with its tasks, docs, vision and chat. Then the phone copy is deleted.

### Free cloud (Render)

Opens Render's one-click deploy for this repo (see `docs/CLOUD.md`). Render makes a setup code; open the new address, enter the
code and your name, and you're the host. The free plan sleeps after 15 minutes with nobody around and cloud save brings the tribe
back when it wakes.

### My Android (Termux)

Install **Termux** from F-Droid or its GitHub releases (not the old Play Store build), open it and paste:

```
curl -fsSL https://raw.githubusercontent.com/CamptonsWorld/TribeCode/main/scripts/phone/termux-host.sh | bash
```

`scripts/phone/termux-host.sh` installs Node.js, Git and cloudflared, gets TribeCode, takes a wake lock, starts the tribe and
prints an invite link (a Cloudflare quick tunnel, copied with `termux-clipboard-set` when Termux:API is installed). Open
`http://localhost:4747` in Chrome on the same phone to use the app as the host.

Honest limits:
- Keep Termux open. Android can still stop it to save battery: allow Termux to run unrestricted in the battery settings.
- Keep the phone charging for long sessions; a tribe server keeps the CPU and network busy.
- The quick-tunnel address changes each time it starts, so invite links from an earlier run stop working.
- iPhones can't do this (no background Node). Use This phone, Free cloud or a computer.

### A computer

The existing flow: send yourself the download link, install the desktop app, and it hosts when you make your first project. Or
ask a friend with a computer to host and send you the invite.

*Brought in from `PHONE-HOSTING.md` on 2026-12-16. The page as it was is kept in [archive/PHONE-HOSTING.md](archive/PHONE-HOSTING.md).*
