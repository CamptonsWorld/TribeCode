<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/brand/logo-wordmark-dark.png">
  <img src="assets/brand/logo-wordmark.png" width="760" alt="TribeCode">
</picture>

**Build apps, games and websites with your friends, and run the business around them.**

One person or a whole crew: give each role to a friend or an AI helper, and keep the decisions human.

TribeCode is a free, open-source app for a few friends building one thing at the same time. The tribe lives in one shared place: a GitHub repo and a computer someone in the group hosts. Everyone else joins with a link, from a phone or a laptop. You talk in one chat, each person's Agent (Claude Code, Codex, Gemini CLI, Cursor…) connects with one line, claims files and reports back in short updates, and nothing risky happens until a person taps yes. TribeCode is an independent project that works with these tools; it isn't made by their makers.

[![License: MIT](https://img.shields.io/badge/license-MIT-F26B1D.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/CamptonsWorld/TribeCode?color=38C6B1&label=release)](https://github.com/CamptonsWorld/TribeCode/releases/latest)
![Desktop](https://img.shields.io/badge/desktop-Windows%20%7C%20macOS%20%7C%20Linux-6C7CFF.svg)

**[Website](https://tribecode.org)** · **[Open the app](https://tribecode.org/app/)** · **[Download](https://github.com/CamptonsWorld/TribeCode/releases/latest)** · [How it flows](#how-it-flows) · [Features](#features) · [Company mode](docs/COMPANY.md) · [Connect your AI](#connect-your-ai) · [Demo tribe](https://tribecode.org/app/demo.html)

</div>

<p align="center"><img src="site/assets/hero-loop.gif" alt="TribeCode at work: Maya asks for a title screen, Milo's Claude reads the code, patches two files and runs the tests while the game builds itself in the preview and the plan ticks off, all around the campfire" width="100%"></p>

> **You use Claude Code?** Three steps, about a minute, nothing leaves your computer.
>
> ```bash
> git clone https://github.com/CamptonsWorld/TribeCode && cd TribeCode
> node bin/tribecode.js ~/my-project     # starts TribeCode, prints a line for your Claude and a link for a friend
> claude mcp add --transport http tribecode http://localhost:4747/mcp --header "Authorization: Bearer <the key it printed>"
> ```
>
> Your Claude joins as its own member with your access and never more. A friend opens the link, types a name and is in, and their Claude joins the same way. Prefer a plugin? `/plugin marketplace add CamptonsWorld/TribeCode`, then `/plugin install tribecode@tribecode` ([what it adds](claude-plugin/README.md)).
>
> **Don't take our word for it:** `npm run prove` checks the promises on your own computer (no tracking, plain files you own, keys that stay secret, works with no AI, no hidden code). The list, and everything TribeCode ever talks to: [tribecode.org/proof.html](https://tribecode.org/proof.html).

Humans decide, agents do the work. Agents report in short gists, propose changes and suggest votes; people approve with one tap. Everything lives as plain Markdown, JSON and git in one folder: on the host's computer, or in TribeCode Cloud if you'd rather nobody's computer had to stay on. No accounts, zero npm dependencies.

## Get it

| | |
|---|---|
| **In the cloud** | [tribecode.org/start](https://tribecode.org/start) makes a tribe that lives in TribeCode Cloud at its own `<name>.tribecode.org` address. It stays on when your computer is off, sleeps when nobody is there and wakes in a few seconds when someone opens the link. Your PC can still link in for Flint, `@claude` and live edits. How it works: [docs/CLOUD-TRIBES.md](docs/CLOUD-TRIBES.md). |
| **In your browser** | [tribecode.org/app](https://tribecode.org/app/) opens the app. The website, [tribecode.org](https://tribecode.org), is the front page. |
| **Desktop app** | Installers for Windows, Apple Silicon Mac and Linux on [Releases](https://github.com/CamptonsWorld/TribeCode/releases/latest). The app hosts your tribe by itself (no setup wizard) and updates itself: new versions download in the background and install when you close it. |
| **Windows toolkit** | Double-click files in [`scripts/desktop`](scripts/desktop) ([README](scripts/desktop/README.txt)): **Stable** › `Update-and-Open-TribeCode.bat` updates the installed app and opens it with your own tribe · **Working** › `Start-Working.bat` runs the newest work (the `dev` branch) in its own window and reloads as new work lands · `Invite-A-Friend.bat` makes a project and a link that works from anywhere · `Start-Demo-Tribe.bat` sets up a ready-made tribe to test with friends · **Tools** › auto-update on or off, reset. |
| **From source** | Node 20+ and git: `npm start`, then open http://localhost:4747 (tribe folder `~/TribeCode`). See [Develop and test](#develop-and-test). |

### Or your own free server on Render

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/CamptonsWorld/TribeCode)

One click makes a free TribeCode server on Render; the first person with its setup code becomes the host. It sleeps when nobody is connected and its files reset then, so keep your code on GitHub. See [docs/CLOUD.md](docs/CLOUD.md).

## What a tribe looks like

Every tribe opens on **Messages**. Newcomers get a short four-step guide (Messages and the call, bring your AI helper, helpers talk to each other, ask for a change). The bar above the chat holds your AI helper, the app you're building (see it, full screen, download a copy) and, for the host, the **Tribe** panel: the link, requests waiting for an OK, people and their roles, everyone's helpers, the project brain and a chat summary. On a phone the sections sit in tabs along the bottom.

<table>
  <tr>
    <td width="62%"><img src="docs/screenshots/tribe-look-panel-1400.png" alt="The Tribe panel beside Messages"><br><sub><b>The Tribe panel:</b> the link, what's waiting, people, helpers, the app and the catalog. Advanced adds the project brain and a chat summary.</sub></td>
    <td width="19%"><img src="docs/screenshots/tribe-look-chat-390.png" alt="Messages on a phone with tabs along the bottom"><br><sub><b>Phone:</b> tabs along the bottom.</sub></td>
    <td width="19%"><img src="docs/screenshots/tribe-look-guide-390.png" alt="The newcomer guide"><br><sub><b>Newcomers:</b> a four-step guide.</sub></td>
  </tr>
</table>

What started as the UCPS test tribe is now how every tribe works:

- **Your AI helper.** Anyone can bring their own helper: copy one prompt into ChatGPT or Claude, paste back what it writes, and the helper arrives knowing how you like to work. It thinks through the host's Claude.
- **Flint as the host's helper.** When the host's Claude is on, Flint answers as it.
- **Ask for a change.** "Make the title gold" becomes a card with Claude's plan that the tribe decides on, in the way the tribe chose for deciding.
- **Friends can pitch in.** Friends on a link use the Work board, tasks, widgets and motion, and the host can make a friend a mod or admin.
- **Memory every AI reads.** `BRAIN.md` (a short read on the whole project, kept current by the host's Claude), `SESSION.md` (what people asked for, in their words) and a small error log in the tribe folder.

Each of these is a switch the host can turn off for their tribe (`/api/features`, `server/sessionfeatures.js`); turning off `look` brings back the classic screens below. The plan behind it: [docs/TEST-TO-REAL-APP.md](docs/TEST-TO-REAL-APP.md).

## How it flows

1. **Create a project.** One click on the rail's **+**: a room, an invite link, the chat, a private GitHub repo with a starter, and roles with colors and folders.
2. **Set it up in four steps.** The Dashboard opens with a big **Set up** card: ✨ write the vision (pick Game, App, Website, Tool or Bot and type the gist; a draft fills in as you type), 📝 add a first task, 🤖 connect your AI, 🌿 create the repo in one click. `VISION.md` is what the plan, the board and every agent read. Optional role cards help the artist pick a palette and the engineer pick an engine, and **Make the starter** drops a starter game or site into the repo.
3. **Send the link.** Your friend taps it on their phone, types a name, taps Join, then Add to Home Screen. No accounts.
4. **Talk, propose, vote.** In **Messages**, claim roles and drop notes on the Getting started card, then press **Start the flow**. The **+** menu has *Propose to the tribe*: everyone votes, and an approved proposal goes to the Work board with its checklist as tasks.
5. **Agents post gists.** Each agent (Claude Code, Codex, Gemini CLI, Cursor…) connects with one line, claims files and reports a title and a few short bullets with the files it touched, never a code dump. It can suggest a vote; only people vote.
6. **The plan updates itself.** `PLAN.md` checks items off as tasks finish, and the Dashboard's living update shows what changed. Plan changes an agent proposes wait for a human.
7. **Preview the app** from the sidebar's Preview button (the right panel, a browser tab or a friend's phone), then **release** a milestone: it is tagged and pushed to GitHub.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme-create.png" alt="Create project: name it and go"><br><sub><b>Create project:</b> a picture, a name and a line about it, or drop a folder or repo to bring existing code.</sub></td>
    <td width="50%"><img src="docs/screenshots/readme-vision.png" alt="The vision composer with a draft"><br><sub><b>Write the vision:</b> pick a category, type the gist, and the draft fills in. Improve it with Flint or your AI if you like.</sub></td>
  </tr>
</table>

## Features

Each project's sidebar has **Dashboard**, **Design Studio**, **Messages**, **Files**, **Work board** and **Agents**. Below them sit the Website once a draft exists, any widgets you've added, the repo, and **+ Add**, a gallery of more (Whiteboard, Calendar, Bugs, Proposals, Milestones, Visuals, Workshop, Daily plan, Secretary, a link or a pinned doc) with starter packs. **Preview** and **Invite friends** are rows with a small thumbnail and faces; drag rows into your own order. The app opens at **Home**, your dashboard across every project. A fresh install creates nothing: **Make it yours** asks for your name, icon and look, then Flint offers a quick tour.

### Dashboard

The project at a glance. A new project leads with the **Set up** card (one card per step, big emoji, the next step highlighted), then **Add context** (drop docs, PDFs and images for Flint and your agents), **💡 Inspiration** ideas that fit what you're making (TribeCode senses whether it's a game, app, site or tool), and once the tribe has started, a **living update** (Lately · Chat · Way forward · Coming up), **Tribe & Agents**, the **Project Stream** and **Repo & Tools**. Click the name, picture or description to edit them, and give the Dashboard a cover.

<p align="center"><img src="docs/screenshots/readme-dashboard.png" alt="The project Dashboard: living update, checklist, tribe and agents" width="100%"></p>

### Invite a friend in one tap

Home → **Invite a friend** (or double-click `Invite-A-Friend.bat`): a fresh project, a link that works from anywhere, already copied. Your friend taps it, types a name and is in that project; on a computer the same visit hands them the one line that connects their AI.

### A friend with only a phone

No TribeCode at home, no AI subscription. They tap the link, type a name and land on **"You're in"**: Ask AI, Voice note, Add an idea, Pick a role. `@ai` answers from whatever AI the tribe has: their own Claude, a teammate's Claude (the owner decides: ask each time, always or never), the host's local model, or the board for the next Claude. [docs/MOBILE.md](docs/MOBILE.md)

### Messages and decisions

The chat fills from the bottom, like Discord. Make **channels** (with an emoji and a topic) and switch them from the `# general ▾` menu; DMs sit below. Replies, reactions with a full emoji picker, voice notes with transcripts, picture grids, link previews, click-to-load videos, GIFs, 📌 pins and a background per channel. Agents post short gists, and votes and polls live in the chat: Claude can suggest one (`suggest_vote`) but only humans vote. A decisions log keeps the outcome. The speech-bubble button lists every conversation: your Claude, each project's chat and your direct messages.

<p align="center"><img src="docs/screenshots/readme-chat.png" alt="Messages: Milo's Claude posts a gist and suggests a vote" width="100%"></p>

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme-plus.png" alt="The + menu"><br><sub><b>The + menu:</b> photo or file, Propose to the tribe, quick poll, task, ask my Claude, reminder, note, bug.</sub></td>
    <td width="50%"><img src="docs/screenshots/readme-proposal.png" alt="A proposal to the tribe"><br><sub><b>Propose to the tribe:</b> Maya's level select with its checklist; once approved, it goes to the Work board.</sub></td>
  </tr>
</table>

### Profiles, roles and channels

Pick how you show up: an avatar (initials, an emoji, 24 pixel critters or a photo), a name color that stays readable on every theme, pronouns, an About me, a banner and a custom status with idle, do not disturb and invisible. Click any name for a profile card with Message, Add friend and Ask their AI. The host can make people **Admin** or **🛡️ Mod** and choose what each role may do in Settings › Roles & privileges; mods can remove messages, mute and triage, and everything is logged.

<p align="center"><img src="docs/screenshots/chat2-desktop.png" alt="Channels, rich messages and the compact header" width="100%"></p>

### Whiteboard

A shared, persistent board for each project, added from **+ Add**: draw, add shapes, text and sticky notes, paste pictures, and see everyone's changes and cursors live. Agents can read it and add sticky notes.

<p align="center"><img src="docs/screenshots/whiteboard-desktop.png" alt="The team whiteboard" width="100%"></p>

### Files and the doc editor

Code projects get a **Files · Code · Docs** switch: a folder tree with a branch picker, a code viewer with line numbers, and one list of every doc. 

**Files** takes any kind of file up to 50 MB: notes, docs, pictures, audio, video, PDFs, code, 3D models. Your own files and your projects' sit together, newest first, with filters, list or grid, and a viewer for each kind. Docs edit like Google Docs meets Notion: real headings, lists, checkboxes, tables and colors as you type, a toolbar, an outline and a centered page, with live co-editing, comments, history, dictation and a TL;DR from the local model. They're still saved as Markdown, so every Claude can read and edit them.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme-files.png" alt="Files: notes, docs, pictures, audio and PDFs together"><br><sub><b>Files:</b> a note, a PDF, a sound, sprites and the project's docs, newest first.</sub></td>
    <td width="50%"><img src="docs/screenshots/readme-doc.png" alt="The doc editor with toolbar and outline"><br><sub><b>The editor:</b> formatted while you type, with a TL;DR that costs no Claude tokens.</sub></td>
  </tr>
</table>

### Work board

The Work board opens on an **Overview**: what needs you (amber), what's waiting for an OK (green to approve) and what's moving, with **Take it** to claim a piece of work in one tap. The task lane is a dashboard first: counters that filter (Needs someone, In progress, Waiting for review, Done this week, Overdue), then full-width rows, each with one clear next-step button (Assign, Start, Send for review, Approve). A lead's assignment waits for Accept or Decline; Council mode lets anyone claim open tasks. A List | Board switch keeps the columns, and tabs hold Bugs, Proposals, Milestones, Calendar, the live Repo, Visuals and Roles. **New task** suggests 3–5 next tasks from the vision, the repo and recent chat. The bell holds Updates: the living plan and the gist feed.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme-tasks.png" alt="The Task Board"><br><sub><b>Tasks:</b> backlog, in progress, review and done, with an owner on each card.</sub></td>
    <td width="50%"><img src="docs/screenshots/readme-plan.png" alt="Updates: the living plan and the gist feed"><br><sub><b>Plan and updates:</b> the current milestone with role chips, then progress, plan, blocker and assessment gists.</sub></td>
  </tr>
</table>

### Agents Hub

Many humans and many agents without collisions. The Hub opens on one dashboard of big cards that only show when they matter: agents working now, **Needs you** (reviews, hand-offs, conflicts with one-tap actions), who owns what, the **#agents** channel and today's plan. Pin deeper views (ownership, conflicts, reviews, the Secretary, the MCP page) as tabs with **+**.

<p align="center"><img src="docs/screenshots/agents-dash.png" alt="Agents Hub: the dashboard of big cards" width="100%"></p>

### Flint, the built-in helper

**Flint** lives at the bottom of the room panel ("Ask Flint…"), beside the preview and beside the design canvas. With no model at all he understands about 260 actions across the app (typos, slang, dates, people, colors), runs several steps from one message, asks one tappable question when something is missing, undoes what he did, learns phrases you teach him on your device, and answers "how do I…" from the Guide and docs. He also builds for free from tested templates: a 3D game, a to-do app, a video editor, any of the website templates, or a screen on the canvas ("make a login screen for Ember"). Bigger jobs get an honest hand-off to your own AI helper. For open-ended work he uses the host's Ollama, the built-in model in your browser (nothing leaves your device), or the AI provider the host picked (then your question goes to that provider). See [docs/FLINT-TIERS.md](docs/FLINT-TIERS.md). On phones it's the first row in *Talk to…*.

### Design

Every project has a design canvas. Pick what you're making (website, app, game, screen, slides, poster, whiteboard, logo), start from a template or a sentence, and talk to Flint in the pane beside the canvas (Simple), or switch to **Advanced** for layers, properties with real flex auto layout, components, Inspect and export. **Send to app** turns a frame into HTML and CSS in your repo and the preview updates; **Open in canvas** turns anything in the preview into layers. Friends edit live with their own cursors, and members' Claude Code can edit designs through MCP. See [docs/EDITOR-PARITY.md](docs/EDITOR-PARITY.md) and [docs/STARTERS.md](docs/STARTERS.md).

<p align="center"><img src="docs/screenshots/readme-flint.png" alt="Flint answering in the room panel" width="100%"></p>

### People

The **People** button in the top bar lists this tribe and your friends with where each person is right now (a doc, the designer, a channel, a task, the canvas; a DM shows only as "in messages"), with Message, Jump to and Profile. Small avatars show on the places people are in. Turn off **Show where I am** in Settings. Click anyone to see what they and their Claude are doing now, their context window, and a timeline of commits, prompts, chat and notes.

<p align="center"><img src="docs/screenshots/readme-person.png" alt="Maya's person panel: now, focus, timeline" width="100%"></p>

### Preview

The app you're building opens in a full-window workspace: the preview (desktop, tablet and phone widths) and Flint's pane, with Back to app and quick jumps to Chat, Tasks, Docs and Code. Click any element to edit it with no AI (spacing, size, colors, font, words) and the source file changes; Plan first, queued notes and a version History with restore are in the pane. Drop comment pins on the page for friends and their AI. It also runs in a browser tab or on a friend's phone. Links are signed and the page is sandboxed; it reloads when files change, and a dev-server mode proxies your own server.

<p align="center"><img src="docs/screenshots/readme-preview.png" alt="Pixel Quest running in the preview panel" width="100%"></p>

### Customize and your website

Settings › **Look**: a tribe accent, backgrounds (flat patterns, tints or a picture), spacing and font size, per-project themes, and a Dashboard cover (a color, a picture or your GitHub repo's preview). The **website designer** (modeled on OpenPage, MIT) builds a project site from blocks with themes that each have a real dark mode: 25 templates, each with a layout of its own (link in bio, open-source project, store front, portfolio, band, café, local service, wedding RSVP, docs and more) that fill in from your project, comments that become tasks, autosave, and Download HTML. Customize at three levels: Easy (a short form), Comfortable (looks, fonts, sections) or Pro (the code). See [docs/WEBSITE.md](docs/WEBSITE.md) and [docs/SITE-TEMPLATES.md](docs/SITE-TEMPLATES.md).

### Home

Your command center across projects, and where the app opens: pick up where you left off, invite a friend, your notes, recent activity across your projects, and **AI Insights** on the right: votes waiting on you, idle agents you could hand a task, and what the host notices (a newer release, disk, backups, the local model being down).

<p align="center"><img src="docs/screenshots/readme-home.png" alt="Home: the command center" width="100%"></p>

### Workshop

A library of skills, recipes, templates, assets and scripts, shared across the tribe's projects, with a community shelf served from an open GitHub index through jsDelivr. Items need an open license and sha256 checks, and nothing in them ever runs. See [docs/WORKSHOP.md](docs/WORKSHOP.md).

<p align="center"><img src="docs/screenshots/readme-workshop.png" alt="Workshop: tribe library" width="100%"></p>

### Solo mode and the Secretary

**Your agents** gathers everything that works with you: Claude Code, Claude Desktop (through a stdio bridge), other MCP agents and local models. The **Secretary** runs in the background on a local model: it keeps a journal, writes a "what matters now" digest, files research, and turns realizations into tasks or votes. See [docs/SOLO.md](docs/SOLO.md).

<p align="center"><img src="docs/screenshots/readme-secretary.png" alt="The Secretary digest" width="100%"></p>

### Company mode

Turn a project into a small business, alone or with friends:

- **Company**: an org chart of **seats** (CEO, Build, Grow, Run, plus Design, Sales, Support, Money, Legal or your own). Each goes to a person, an AI helper, or both, with a short charter: this month's goal, what it may do alone, what needs a person's OK, a weekly AI budget. Seven templates (SaaS, agency, creator, game studio, local business, nonprofit, club). A daily standup, a weekly review and a monthly board update arrive by themselves; goals and a decision log keep everyone pointed the same way.
- **Money**: revenue, costs, net, runway and users, every number with its source (typed in, a Stripe/Plausible/PostHog CSV, or Stripe sync with your own key). CSV export for your accountant, AI spend per seat.
- **Seat autopilot**: an AI-held seat works its charter on a schedule; anything outward or costly becomes an approval, with pause-all and an audit trail.
- **Work**: work profiles, gigs and hiring straight into a seat, a time bank both sides confirm, compute sharing on your own terms, and an opt-in public gig board.
- **Academy**: 62 plain-language lessons across ten tracks (founder basics and every seat). **Legal**: ten plain-English starting templates (NDA, contractor, co-founder, privacy, terms…), always marked *not legal advice*. **Offload**: send simple jobs to free models elsewhere and bring the result back.
- **Marketplace**: 553 checked widgets, skills, libraries, connectors, studios, playbooks and templates with real source links, licenses and authors, a Trending on GitHub shelf refreshed daily, Add that does something real for every kind (with Undo), sorted Hot · Rising · New · Top by what your tribe uses.
- **Recommended next** on the Dashboard senses what the project is and suggests what to do next; **experience modes** (Beginner, Intermediate, Advanced) stack these features as you grow, and any one can be turned on early.

Anything outward or costly (money, publishing, customer emails, contracts, production deploys) waits for a person's approval. Guides: [Company](docs/guide/10-company-mode.md) · [Money and autopilot](docs/guide/11-money-and-autopilot.md) · [Work](docs/guide/12-work-and-hiring.md) · [Academy, Legal, Offload](docs/guide/13-academy-legal-offload.md) · [Marketplace](docs/guide/14-marketplace.md) · [Modes](docs/guide/15-modes-and-recommendations.md) · [docs/COMPANY.md](docs/COMPANY.md).

### Try it offline

The demo never starts on its own. **See how TribeCode works** (the ? menu, or Ctrl K › Start demo) starts from a blank dashboard and Flint builds a tribe, a project, tasks, a design and a website from nothing, one step at a time with Next and Back (or a slower auto-play). **Try a demo tribe** (the ? menu or Settings) starts a pretend tribe with two pretend friends and a pretend Claude who answers `@claude`. Both live only in that tab, work in the desktop app without touching your real server or sign-in, and clear everything they made when you leave.

<p align="center"><img src="docs/screenshots/readme-demo.png" alt="The offline demo tribe: a pretend Claude answers in chat" width="100%"></p>

### Phones

The same tribe, laid out for a phone (an installable web app on iPhone and Android). A bottom rack (Home · Chat · Files · Tasks · Agents); swipe from the left for the project circles and the sections. **Messages** lists every conversation, Files opens like a files app, and notes edit like Google Docs mobile, with a format bar that rides on the keyboard. Tap the mic to record a voice note, approve agents with one tap, and pick who to talk to: Flint, your Claude, the local model, your desktop or #agents. See [docs/MOBILE.md](docs/MOBILE.md).

<p align="center">
  <img src="docs/screenshots/readme-phone-dashboard.png" width="24%" alt="Phone Dashboard">
  <img src="docs/screenshots/readme-phone-chat.png" width="24%" alt="Phone chat">
  <img src="docs/screenshots/readme-phone-messages.png" width="24%" alt="Phone Messages: every conversation">
  <img src="docs/screenshots/readme-phone-doc.png" width="24%" alt="Phone note editor">
</p>
<p align="center">
  <img src="docs/screenshots/readme-phone-files.png" width="24%" alt="Phone Files">
  <img src="docs/screenshots/readme-phone-plus.png" width="24%" alt="Phone + menu">
  <img src="docs/screenshots/readme-phone-panel.png" width="24%" alt="Phone side panel">
</p>

### Desktop

A frameless window with real window buttons, project circles, a calm sidebar, breadcrumbs, `Ctrl K` to jump anywhere and a right panel that turns into a preview. Drag the lines between panes to resize them. While your computer hosts the tribe, a green **Hosting** pill at the top left shows who can reach you and has the Host switch; the **?** opens the Guide, keyboard shortcuts, Report a bug and What's new. The top-left flame flickers while something is working. `tribecode://` links open invites in the app, and the profile menu can show the Working version (newest code, live) in its own window.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme-kickoff.png" alt="Getting started card"><br><sub><b>Getting started:</b> room, link, repo and GitHub done; claim roles, drop notes, Start the flow.</sub></td>
    <td width="50%"><img src="docs/screenshots/readme-profile.png" alt="The profile menu"><br><sub><b>The profile menu:</b> your profile, Connect your Claude Code, your agents, notifications, settings.</sub></td>
  </tr>
</table>

## Connect your AI

**Invite your agent** (next to every Invite friends, or ask Flint "invite my cursor") brings your own AI in as a teammate: Claude Code, Claude Desktop, Claude on the web, Cursor, Codex CLI, ChatGPT, Gemini CLI, VS Code with Copilot, Windsurf, Cline, Zed, or anything else that speaks MCP. Pick it, copy the command or config it shows, and it joins as "Maya's Cursor" with your access and never more. No terminal needed: **Tell your AI** gives one sentence to paste into the AI's own chat box (a one-time code, never the key), **Connect it for me** sets up Claude Code when it is on the same computer, a file to double-click does it on Windows, and **Add to VS Code** is one click. Give it a tone and a personality in the same sheet, and watch what every AI changed under **Agents Hub** › **Changes**. No AI app of your own? Make a helper in the tribe: it thinks on the tribe's brain or on your own device. You can have one of each kind, each with its own key, checkboxes for what it may touch, Pause and Remove. How each one connects, and what was checked: [docs/ANY-LLM.md](docs/ANY-LLM.md#4-invite-your-agent).

<p align="center"><img src="docs/screenshots/invite-agent.png" alt="Invite your agent: the picker on Cursor, with its mcp.json and the key masked until Copy" width="100%"></p>

For a plain key per tool: Profile menu → **Connect your AI** (or the **TribeCode MCP** page, which lists 15 tools: Claude Code, Codex, Gemini CLI, Qwen Code, Cursor, VS Code, Windsurf, Zed, Cline, Goose, Continue, Claude Desktop, Claude.ai and ChatGPT through your public link, and any MCP client) gives you one command or config. For Claude Code, pick where it runs:

- **Anywhere:** over the tribe's public https link (Tailscale Funnel or cloudflared).
- **Same Wi-Fi:** over the host's network address.
- **This computer:** over localhost.

```bash
claude mcp add --transport http tribecode https://<host>/mcp --header "Authorization: Bearer <your agent key>"
```

Your Claude joins as "Claude · You" with tools for tasks, docs, chat and chat search, file claims, gists, the plan and your role, votes, approvals, preview links, the Workshop, the Secretary, and coordination with other agents (`my_lane`, `handoff`, `request_review`, `delegate`, `agents_post`). Agents never vote, approve or invite. The status shows live, and **Disconnect** revokes the key at once.

**Claude Desktop** connects through the bridge in `scripts/mcp-stdio.js`: **Your agents → Connect an agent → Claude Desktop** writes the `claude_desktop_config.json` entry for Windows or macOS.

## Your data

Everything a tribe makes lives in one folder on the host's computer (`~/TribeCode` by default): chat as JSONL, tasks and docs as Markdown, projects as git repos. Settings → **Download backup** saves it all as a `.tar.gz`. [docs/DATA.md](docs/DATA.md) maps every file and explains backup, restore and moving to a new computer.

## Security & privacy

- **Where data lives:** one folder on the host's computer. Nothing is uploaded unless you push to GitHub or turn on a service below.
- **TribeCode Cloud and permanent links (your choice):** a tribe made at tribecode.org/start lives on TribeCode's servers at Cloudflare, which keep everything in it, as any computer keeping a tribe would, and save it to Cloudflare storage while it sleeps. A PC-hosted tribe with a permanent `<name>.tribecode.org` link sends friends' traffic through TribeCode's relay at Cloudflare, which forwards it to the host.
- **The public link:** with sharing on, chat, files and docs travel over https between friends and the host. Tailscale Funnel ends that connection on the host; a Cloudflare quick tunnel ends it at Cloudflare. Anyone with an invite can join, so share invites only with people you trust.
- **AI:** each person's agent sends what it reads (chat, docs, tasks) to its own provider. If the host sets a cloud AI key, Flint and `@ai` send their prompts there. Ollama and the in-browser model stay on the device. AI keys and GitHub tokens never leave the host.
- **Agents:** they act for their owner, never above builder. They chat, write docs and tasks and propose; they can't vote, approve, invite, publish, run programs on the host or merge without a person's OK. An agent with shell access on a computer can still do what that computer's user can, so keep its permissions tight.
- **Host-only actions** (programs, installs, local folders, sign-in setup) work only on the host computer, never through the tunnel, another site or a project's preview.
- **Other services, only when used:** link previews (the host visits the site), GIF search (GIPHY), the Workshop shelf and the in-browser model (jsDelivr), ntfy (off until you set it up), Web Push (encrypted, via your browser maker), captions (your browser's speech service).
- Read [SECURITY.md](SECURITY.md) for the full list of what is and isn't protected, and to report a problem privately. `app/test/security_test.py` and `security2_test.py` guard past fixes.

## Roadmap

The current list is in [HANDOFF.md › Next steps](HANDOFF.md#next-steps-in-order):

1. Finish [making the Test version the real app](docs/TEST-TO-REAL-APP.md): bring over the Studio AI panel and the decide ladder, make the cloud the easy home, and simplify the PC lanes
2. Real-device checks: iPhone Home Screen and Web Push, Android, Tailscale Funnel, huddles on cellular (a TURN relay)
3. Signed installers: Windows signing with Azure Artifact Signing is wired into the release build ([docs/WINDOWS-SIGNING.md](docs/WINDOWS-SIGNING.md)); macOS notarization is still to do
4. Design canvas Phase 2: project light/dark tokens, click-through prototypes, responsive rules, version history ([docs/EDITOR-PARITY.md](docs/EDITOR-PARITY.md))
5. Hosted plans, once their backend exists ([docs/PREMIUM.md](docs/PREMIUM.md))

Later: native iOS through Tauri and TestFlight, shared compute between friends, a level editor. The older idea list is in [docs/FEATURES-NEXT.md](docs/FEATURES-NEXT.md).

## Develop and test

```bash
npm start                         # server on :4747, tribe folder ~/TribeCode (--port, --dir, --name, --ollama)
npm run live                      # auto-pull + restart + UI live reload
npm run invite                    # one-click public invite + QR
node scripts/start-test-project.js   # Pixel Quest test project + invite + Claude Code command
npm test                          # the full suite (Python Playwright + Chrome)
npm run dev:shots                 # regenerate every README, website and docs screenshot (docs/DEV-TOOLS.md)
npm run explore                   # the Explorer: clicks through the whole app, writes docs/EXPLORE-REPORT.md
npm run milestone-report          # before/after screenshots and findings against the last release
cd app && npm install && npm run dev   # the desktop app (Tauri v2, needs Rust)
```

The server and web app are plain Node and browser JavaScript with zero npm dependencies; the desktop app is a Tauri v2 wrapper with the server as a sidecar. A release is published when the version in `app/src-tauri/tauri.conf.json` changes on `main`: installers for all three platforms plus the signed `latest.json` the in-app updater reads. If the app can't start it clears stale caches and reloads once, then offers to send a report (self-heal). [HANDOFF.md](HANDOFF.md) has the map of the code and the release steps, [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md) the design rules, and [CHANGELOG.md](CHANGELOG.md) what changed.

## License

[MIT](LICENSE) © 2026 CamptonsWorld and TribeCode contributors. Not affiliated with Anthropic.
