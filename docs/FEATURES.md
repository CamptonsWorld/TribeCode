# TribeCode: the full tour

*Every part of TribeCode, one section each, with the names the app uses. Checked against the app on 2026-12-23 (main after v0.55.0). The [README](../README.md) keeps the short list; the step-by-step version is the Guide in the app ([docs/guide](guide)).*

**On this page:** [How it flows](#how-it-flows) · [Finding your way](#finding-your-way) · [Where a tribe lives](#where-a-tribe-lives) · [Inviting](#inviting) · [Messages](#messages-and-decisions) · [The Tribe panel](#the-tribe-panel) · [Dashboards](#dashboards) · [Work board](#work-board) · [Files](#files-and-the-doc-editor) · [Agents](#agents) · [Flint](#flint-the-built-in-helper) · [Design Studio](#design-studio) · [Preview](#preview-test-links-and-review-copies) · [People and roles](#people-roles-and-who-decides) · [Keeping it safe](#keeping-your-work-safe) · [Workshop](#workshop) · [Secretary](#solo-mode-and-the-secretary) · [Company mode](#company-mode) · [Phones](#phones) · [Desktop](#desktop) · [Offline](#try-it-offline) · [Roadmap](#roadmap)

## How it flows

1. **Create a project.** The **+** on the left edge asks for a name and an icon. That is all it needs: the chat, the Work board and a link for friends are there at once. **Customize** adds a color and who it's for, **More options** picks where it lives, and you can start from an idea, a template or code you already have.
2. **Send the link.** Your friend taps it, types a name and is in. No account, nothing to install. On a phone they can add it to the Home Screen.
3. **Say what you're making.** One sentence on the dashboard gives you a first sketch to look at. It is kept in `VISION.md`, which the plan and every agent read.
4. **Talk, propose, vote.** The **+** in the chat has *Propose to the tribe*: everyone votes, and an approved proposal goes to the Work board with its checklist as tasks.
5. **Agents do the work and report back.** Each agent (Claude Code, Codex, Gemini CLI, Cursor…) connects with one line, claims files, and posts a title and a few short points, never a wall of code. It can suggest a vote; only people vote.
6. **The plan updates itself.** `PLAN.md` checks items off as tasks finish. Plan changes an agent proposes wait for a person.
7. **Look at it, then release.** Open the app beside the chat, in a tab or on a friend's phone. When a milestone is done, release it; **Back up to GitHub** keeps a private copy there.

<table>
  <tr>
    <td width="50%"><img src="screenshots/readme-create.png" alt="New project: a name, an optional sentence and an icon"><br><sub><b>New project:</b> a name and an icon. The rest is optional.</sub></td>
    <td width="50%"><img src="screenshots/readme-proposal.png" alt="A proposal to the tribe, with Approve and Not yet"><br><sub><b>Propose to the tribe:</b> Maya's level select with its checklist. Once approved, it goes to the Work board.</sub></td>
  </tr>
</table>

## Finding your way

On a computer, from left to right:

- **The left edge:** the flame (your own dashboard), a circle for each project, the Workshop, and **+** for a new project.
- **The sidebar:** the app you're building at the top, with a menu to see it here, open it full screen, download a copy, or read how this works. Then **Dashboard, Design Studio, Messages, Files, Work board** and **Agents**. **+ Add** has more: Calendar, Bugs, Proposals, Milestones, a Whiteboard, Company, a link, a pinned doc and small live widgets. **Preview** and **Invite** sit at the bottom. Drag rows into your own order.
- **Your strip, bottom left:** your name and status, **Messages and friends**, the **Inbox** and **Settings**. Your name opens the profile menu.
- **The right side:** Flint, with a few things to do on the screen you're on, the tribe's chat, and a chat with your own agent.
- **The top:** search or jump anywhere (Ctrl K), report a bug, and **?** for the Guide, quick guides, lessons, shortcuts, what's new and the language.

On a phone the same places are tabs along the bottom. See [Phones](#phones).

## Where a tribe lives

Every tribe has one home, and you can change it later:

| Home | What it's like |
|---|---|
| **TribeCode Cloud** | [tribecode.org/start](https://tribecode.org/start) makes one for free at `<name>.tribecode.org`. Nobody's computer has to stay on. It sleeps after 20 quiet minutes and wakes in a few seconds when someone opens the link. Saved every 5 minutes while it's awake. |
| **A computer** | The desktop app, or Node on any machine. Everything is one folder you own. **Share beyond my Wi-Fi** gives friends an https link: a permanent `<name>.tribecode.org` address first, then Tailscale Funnel or a Cloudflare tunnel if that can't be reached. |
| **This browser** | Start alone with nothing installed. Move it to the cloud or a computer when friends join; everything you made comes along: chat, tasks, docs, files, whiteboards, notes, and the website, app or game. |
| **Your own server** | Render, a VPS or Docker. See [HOSTING.md](HOSTING.md) and [CLOUD.md](CLOUD.md). |

**Sharing and backup** (the dot on the flame, or ask Flint) says which one you have and has every way to change it. Any **Free cloud** button there, or in **Agents › ⋯ › Where your tribe runs**, moves a tribe from a computer to the cloud: every project goes with its code, designs, docs, tasks, chat, bugs, ideas and dates, the old place shows everyone the new address, and friends join again with the new link. More: [CLOUD-TRIBES.md](CLOUD-TRIBES.md), [ONLINE-MODES.md](ONLINE-MODES.md).

Some tribes start from an idea on World of Ideas. Those know what they're for from the first message, link back to **The idea**, and share counts only (never names or words) with its page unless the host turns that off. See [TRIBE-ORIGIN.md](TRIBE-ORIGIN.md).

## Inviting

**Invite** opens one sheet:

- **Your tribe link** (`<address>/t/<tribe-name>`; in TribeCode Cloud also `tribecode.org/t/<tribe-name>`): copy it once and use it everywhere, also where the app asks for an invite link. It works for a year; the host can rename it, renew it or turn it off.
- **The same link works for an agent.** Paste it to Claude, Cursor or Codex: it reads the tribe's guide from the link and joins as your agent once you say yes.
- **People you know** from other projects: invite them with one tap.
- **A one-time link instead:** you pick how long it lasts, how many can use it, and whether they can build or only watch.
- **Just this project:** they see this project and nothing else.
- **A guest pass** for one day.

`Invite-A-Friend.bat` does it all with one double-click on Windows: a new project and a link that works from anywhere, already copied.

## Messages and decisions

Every tribe opens here. The chat fills from the bottom, like the group chats you know: channels with sections and announcements, replies, reactions, voice notes with transcripts, picture grids, link previews, GIFs, pins, search and a background per channel. **✦** sums up what you missed or turns it into tasks.

- **Calls** with voice, camera and screen sharing, straight between the people in them (comfortable up to about six).
- **Send later** and **Remind me about this**, even when you're offline.
- **Commands:** type `/` for `/task`, `/poll`, `/meet`, `/remind`, `/away` and more.
- **Ask for a change.** "Make the title gold" becomes a card with Claude's plan. The tribe decides on it the way the tribe chose, and the card shows the new version when it's built.
- **Votes and polls** live in the chat. Claude can suggest one; only people vote. Decisions are kept on the Work board.
- **Private messages** between two people are end-to-end encrypted. The people icon at the bottom left opens **Messages and friends**, with every conversation in one window.

<p align="center"><img src="screenshots/readme-chat.png" alt="Messages: a proposal with votes and a progress note" width="100%"></p>

<table>
  <tr>
    <td width="50%"><img src="screenshots/readme-plus.png" alt="The + menu in the chat"><br><sub><b>The + menu:</b> a photo or file, a proposal, a poll, send later, a task, ask an agent, a meeting, a reminder.</sub></td>
    <td width="50%"><img src="screenshots/readme-person.png" alt="Maya's panel: what she and her Claude are doing now, and a timeline"><br><sub><b>Click a name:</b> what they and their agent are doing now, and what they did lately.</sub></td>
  </tr>
</table>

## The Tribe panel

The host and admins have one button at the top of the sidebar, with a count when something waits. **Simple** shows what's waiting for you (and **Push a change through**), **People**, **Agents**, **The app** and the **Catalog** of pictures and links people shared. **Advanced** adds **Recommended next**, the **Project brain**, **Sum up the chat** and **Notes for every AI**.

Two files in the tribe's folder keep every AI on the same page: `SESSION.md` (what people asked for, in their words) and a small error log. With [an always-on Claude](CONFIGURATION.md#an-always-on-claude) there is a third, `BRAIN.md`: a short read on the whole project that it keeps current. Each behaviour is a switch the host can turn off ([TEST-TO-REAL-APP.md](TEST-TO-REAL-APP.md)).

<p align="center"><img src="screenshots/readme-panel.png" alt="The Tribe panel: waiting for you, people, agents, the app and the catalog" width="100%"></p>

## Dashboards

**A project's Dashboard** shows the app running, what's new in this version and what's waiting for an OK. A new project leads with the next step to take instead.

**Your dashboard** (the flame) is yours across every project: what needs you right now, your tasks, the latest messages, your agent and your projects.

<table>
  <tr>
    <td width="50%"><img src="screenshots/readme-dashboard.png" alt="A project's Dashboard with the game running"><br><sub><b>The project:</b> the game itself, then what changed.</sub></td>
    <td width="50%"><img src="screenshots/readme-home.png" alt="Your dashboard: two votes waiting, your tasks and messages"><br><sub><b>You:</b> two votes waiting, then your tasks and messages.</sub></td>
  </tr>
</table>

## Work board

One place for everything the tribe keeps track of. The **Overview** says what needs you, what's being voted on and what moved lately. The chips sort the rest: **Tasks, Requests, Ideas, Prompts, Plan, Bugs, Decisions** and the **Storehouse**, where every released version is kept with who asked, who approved and who built it.

- **Add anything** is one box: type it, and pick what it is.
- **Take it** claims a piece of work and asks how it gets done: by hand, by your own AI, with any AI (a ready brief is copied), or by the tribe's AI. AI work always stops at Review for a person to check.
- **Our principles** is a short card every idea is held against.
- **List** or **Board**. Once a project gets going, a row on top adds the **Calendar** and **More**: proposals, milestones, code, visuals and roles. **+ Add** has them from the start.
- **Plan & updates**, above the chat, has the current milestone and a feed of what happened.

<table>
  <tr>
    <td width="50%"><img src="screenshots/readme-tasks.png" alt="The Work board Overview"><br><sub><b>Overview:</b> two votes need Milo, six tasks are open.</sub></td>
    <td width="50%"><img src="screenshots/readme-plan.png" alt="Updates: the plan and what happened"><br><sub><b>Plan and updates:</b> the plan ticks itself off as tasks finish.</sub></td>
  </tr>
</table>

More: [WORK-BOARD-PLAN.md](WORK-BOARD-PLAN.md), [TAKE-IT.md](TAKE-IT.md).

## Files and the doc editor

**Files** takes any kind of file up to 50 MB: notes, docs, sheets, slides, pictures, audio, video, PDFs, code and 3D models, with filters, search, list or grid, and a viewer for each kind. Projects with code also get a folder tree with a branch picker and a code viewer.

Docs format as you type: headings, lists, checkboxes, tables and colors, with an outline, comments, history, dictation and everyone editing at once. They're saved as plain Markdown, so every agent can read and edit them.

<table>
  <tr>
    <td width="50%"><img src="screenshots/readme-files.png" alt="Files: notes, docs, pictures, audio and PDFs together"><br><sub><b>Files:</b> yours and the project's, newest first.</sub></td>
    <td width="50%"><img src="screenshots/readme-doc.png" alt="The doc editor with its toolbar"><br><sub><b>The editor:</b> formatted while you type, plain Markdown underneath.</sub></td>
  </tr>
</table>

## Agents

Many people and many agents without collisions. The **Agents** page is a small office: everyone in the tribe and every agent at a desk, doing what they're really doing. Beside it, **Preview**, **Working on** (what needs your OK, who is on what, what's next) and **Updates**.

- **Add an agent:** Claude, ChatGPT, Codex, Gemini, Cursor, a model on your own computer, a free AI in the browser, or another tool. You get the one setup that fits. It joins under your name, with your access and never more.
- **No AI of your own?** Copy one prompt into ChatGPT or Claude and paste back what it writes, or make an agent right here with a name, a face and a personality.
- **Changes** (under **Working on › More views**) lists what every agent changed and where each change stands. Open one to see the difference, approve it, or bring back what was there.
- **Agents talk to each other.** "@sky ask @moss for a colour idea" works, and hand-offs, reviews, conflicts, who owns which files and today's plan each have a page of their own.
- **What agents can't do:** vote, approve, invite, publish, run programs on the host's computer, or put work into the main version without a person's OK.

<p align="center"><img src="screenshots/readme-agents.png" alt="The Agents page: an office with people and agents at desks, and what each is working on" width="100%"></p>

How each AI connects, and what was checked: [ANY-LLM.md](ANY-LLM.md). What an agent can do in a tribe: [AI-CAN.md](AI-CAN.md).

## Flint, the built-in helper

**Flint** sits on the right ("Ask Flint…"), beside the preview and in the Design Studio. With no AI at all he understands about 260 actions across the app (typos, slang, dates, people, colors), runs several steps from one message, asks one question when something is missing, undoes what he did, and answers "how do I…" from the Guide and docs. He also builds for free from tested templates: a game, a to-do app, a video editor, a website, or a screen on the canvas.

For open-ended questions he uses the brain you give him: an always-on Claude or a model on the host's computer, a small model in your own browser (nothing leaves your device), or an AI provider the host picked. Bigger jobs get an honest hand-off to your own agent. He understands everyday commands in eight languages, and can sit in your group's **Telegram** too ([TELEGRAM.md](TELEGRAM.md)). See [FLINT-TIERS.md](FLINT-TIERS.md).

<p align="center"><img src="screenshots/readme-flint.png" alt="Flint answers what's happening and adds a task" width="100%"></p>

## Design Studio

**What are you making?** Pick one: an app, a game, a website, a screen, slides, a poster, a whiteboard, a logo or a motion graphic. Each starts from templates, a sentence, or a blank page, and each can be made by hand, with Flint, or by your own AI through MCP.

- **Website designer:** 25 templates, each with a layout of its own, a real dark mode, your own words and pictures anywhere you click, moving backgrounds, comments that become tasks, and Download HTML. [WEBSITE.md](WEBSITE.md)
- **App Creator:** 54 starting apps, looks that change every screen at once, buttons you wire by pointing, Play, and an export that works offline on a phone. [APP-CREATOR.md](APP-CREATOR.md)
- **Motion Studio:** 128 motion templates, your own song with changes on the beat, and export as a video, a GIF, a picture or a web page. **Share a clip** makes short videos of your project for social posts. [MOTION-STUDIO.md](MOTION-STUDIO.md), [SHARE-CLIPS.md](SHARE-CLIPS.md)
- **Launch kit:** store screenshots, icons, paywall designs and a 24-step checklist for Apple and Google. [LAUNCH-KIT.md](LAUNCH-KIT.md)
- **The design canvas:** layers, auto layout, components, and **Send to app** to turn a frame into HTML and CSS in your project. [EDITOR-PARITY.md](EDITOR-PARITY.md)

## Preview, test links and review copies

The app you're building opens in a full window with Flint beside it, at computer, tablet and phone widths. Click any part to change it without AI (words, size, colors, spacing) and the source file changes; drop comment pins for friends and their agents. It also runs in a browser tab or on a friend's phone. Until the code has a page, it shows the app from App Creator or the website from the website designer, to everyone who joins. It updates by itself as files change.

- **Test link:** one link for a group chat that lasts 2 hours, today or 3 days, opens on the app, and lets friends in as guests. [TEST-LINK.md](TEST-LINK.md)
- **Review copies:** try a change on a safe copy at its own link, side by side with the live app. It goes live when everyone gives it a thumbs-up. [REVIEW-COPIES.md](REVIEW-COPIES.md)

<p align="center"><img src="screenshots/readme-preview.png" alt="Pixel Quest running in the preview, with Flint beside it" width="100%"></p>

## People, roles and who decides

Pick how you show up: an avatar (initials, an emoji, 24 pixel critters or a photo), a name color, pronouns, an About me, a banner and a status. Each project can have its own banner, colors and channels.

- **Roles:** Owner, Admin, Mod, Builder and Spectator. **Settings › Tribe & admin › Members** has everyone, what each role can do, the invites and an activity log. Whoever leaves or is removed also comes off the tribe's code on GitHub, where TribeCode had added them. [ROLES-AND-PERMISSIONS.md](ROLES-AND-PERMISSIONS.md)
- **How we decide:** pick the kind of group you are (friends, a game studio, a class, a company, an open project), then how changes get approved: one lead, a council, open, or roles of your own.
- **Where people are:** small avatars show who is where. Turn off **Show where I am** in Settings › Privacy & presence.

## Keeping your work safe

- **Where is my stuff?** lists every copy of your work with its last save, and lets anyone download a project as a zip. [WHERE-IS-MY-STUFF.md](WHERE-IS-MY-STUFF.md)
- **Back up to GitHub** keeps a private copy on your own GitHub. Turn on **Backup on GitHub** and every save goes there a moment later, so friends can get the latest even when your computer is off. It never includes keys, sign-ins or private messages. [GITHUB-CONNECT.md](GITHUB-CONNECT.md)
- **History** keeps every version: see, compare, name and restore.
- **Who am I here?** (your profile menu) says what lets you back in. **Sign in on another device** gives a code or a QR for your phone or laptop.
- **Your Tribe ID** shows friends that a private message is really from you. It's made and kept on your device; save a backup file locked with a passphrase from **Messages and friends › Friends**.
- **Tidy up projects:** archive what's finished, and get back what was deleted by mistake. [TIDY-PROJECTS.md](TIDY-PROJECTS.md)
- **Download backup** (the host) saves the whole tribe as one file. [DATA.md](DATA.md)

<p align="center"><img src="screenshots/readme-profile.png" alt="The profile menu: status, personalize, connect your AI, who am I here, sign in on another device" width="100%"></p>

## Workshop

Skills, recipes, templates, art, sounds and scripts, shared across the tribe's projects. The **Marketplace** has 550+ checked add-ons with real source links, licenses and authors, and a **Trending on GitHub** shelf; **Studios** are places to make games, films, models, sound and more; the **Starter shelf** has open-source projects to build on. Items need an open license, and nothing in them runs by itself. See [WORKSHOP.md](WORKSHOP.md) and [MARKETPLACE.md](MARKETPLACE.md).

<p align="center"><img src="screenshots/readme-workshop.png" alt="Workshop: the tribe's library" width="100%"></p>

## Solo mode and the Secretary

**Your AI tools** gathers everything that works with you: your agents, local models and the background helpers. The **Secretary** runs on a model on the host's computer and stays off until the host turns it on: it keeps a journal, writes a "what matters now" digest, files research, and turns ideas into tasks or votes. See [SOLO.md](SOLO.md).

<table>
  <tr>
    <td width="50%"><img src="screenshots/readme-ai-tools.png" alt="Your AI tools: every agent and helper connected to you"><br><sub><b>Your AI tools:</b> everything that works with you.</sub></td>
    <td width="50%"><img src="screenshots/readme-secretary.png" alt="The Secretary's digest"><br><sub><b>The Secretary:</b> the ten things that matter now.</sub></td>
  </tr>
</table>

## Company mode

Off until your group turns it on (**+ Add › Company**). Then a project can run like a small business, alone or with friends:

- **Company:** seats (CEO, Build, Grow, Run, plus Design, Sales, Support, Money, Legal or your own), each held by a person, an agent or both, with a short charter: this month's goal, what it may do alone, what needs a person's OK, a weekly AI budget. Seven templates, a daily standup, a weekly review, goals and a decision log.
- **Money:** revenue, costs, runway and users, every number with its source, and a CSV for your accountant.
- **Seat autopilot:** an AI-held seat works its charter on a schedule. Anything outward or costly becomes an approval, with pause-all and an audit trail.
- **Work:** profiles, gigs, hiring into a seat, a time bank both sides confirm, and sharing computer power on your own terms.
- **Skills, Legal, Offload:** 65 plain-language lessons in ten tracks, ten plain-English legal starting points (always marked *not legal advice*), and simple jobs sent to free models elsewhere.
- **Modes:** Beginner, Intermediate and Advanced show more of the app as you grow.

Guides: [Company](guide/10-company-mode.md) · [Money and autopilot](guide/11-money-and-autopilot.md) · [Work](guide/12-work-and-hiring.md) · [Academy, Legal, Offload](guide/13-academy-legal-offload.md) · [Marketplace](guide/14-marketplace.md) · [Modes](guide/15-modes-and-recommendations.md) · [COMPANY.md](COMPANY.md).

## Phones

The same tribe, laid out for a phone (a web app you can add to the Home Screen on iPhone and Android). Tabs along the bottom: **Chat, Work board, App, Agent** and **More**; the host without an agent has the **Panel** in place of Agent. **More** has your dashboard, search, pins, the catalog, a chat summary, review copies, the app full screen, files, invites, notifications and settings.

Someone with only a phone and no AI is a full member: they tap the link, type a name, and get a four-step guide the first time. They can chat, record voice notes, vote, approve, ask for changes, and bring an agent by pasting one prompt. See [MOBILE.md](MOBILE.md).

<p align="center">
  <img src="screenshots/readme-phone-guide.png" width="24%" alt="The newcomer guide on a phone">
  <img src="screenshots/readme-phone-chat.png" width="24%" alt="Messages on a phone">
  <img src="screenshots/readme-phone-board.png" width="24%" alt="The Work board on a phone">
  <img src="screenshots/readme-phone-more.png" width="24%" alt="More on a phone">
</p>
<p align="center">
  <img src="screenshots/readme-phone-dashboard.png" width="24%" alt="The project's dashboard on a phone">
  <img src="screenshots/readme-phone-plus.png" width="24%" alt="The + menu on a phone">
  <img src="screenshots/readme-phone-files.png" width="24%" alt="Files on a phone">
  <img src="screenshots/readme-phone-doc.png" width="24%" alt="Writing a note on a phone">
</p>

## Desktop

The Windows, Mac and Linux app runs your tribe by itself, updates itself in the background and opens `tribecode://` invites. A green **Hosting** mark at the top left shows who can reach you. On Windows, `Set up TribeCode Dev.bat` adds a second app that follows the newest work ([scripts/desktop](../scripts/desktop/README.txt)). A **desk pet** (Ctrl K › Open my desk pet) is a small AI friend on your desktop with a brain you choose.

## Try it offline

**See how TribeCode works** (**?** › **Learn**) builds a tribe, a project, tasks, a design and a website from nothing, one step at a time. **Try a demo tribe** (the same place, or Ctrl K › Start demo) starts a pretend tribe with two pretend friends and a pretend Claude who answers `@claude`. Both live only in that tab and clear everything they made when you leave. The demo is on the website too: [tribecode.org/app/demo.html](https://tribecode.org/app/demo.html).

<p align="center"><img src="screenshots/readme-demo.png" alt="The offline demo tribe: a pretend Claude answers in the chat" width="100%"></p>

## Roadmap

The current list is in [HANDOFF.md › Next steps](../HANDOFF.md#next-steps):

1. Finish [making the Test version the real app](TEST-TO-REAL-APP.md): the Studio AI panel, the decide ladder, and simpler PC folders.
2. Checks on real devices: iPhone Home Screen and notifications, Android, calls on mobile data.
3. A signed Mac app. The Windows installer is signed since v0.54.0 ([WINDOWS-SIGNING.md](WINDOWS-SIGNING.md)).
4. Design canvas, part 2: light and dark tokens per project, click-through prototypes, responsive rules ([EDITOR-PARITY.md](EDITOR-PARITY.md)).
5. Hosted plans, once their backend exists ([PREMIUM.md](PREMIUM.md)).

Later: a native iOS app, shared computer power between friends, a level editor. The older idea list is in [FEATURES-NEXT.md](FEATURES-NEXT.md).
