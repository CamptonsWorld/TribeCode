<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/brand/logo-wordmark-dark.png">
  <img src="assets/brand/logo-wordmark.png" width="760" alt="TribeCode">
</picture>

**Build apps, games and websites with your friends, and run the business around them.**

One person or a whole crew: give each role to a friend or an agent, and keep the decisions human.

TribeCode is a free, open-source app for a few friends building one thing at the same time. The tribe lives in one shared place: a free spot in TribeCode Cloud, or a computer someone in the group already has. Everyone else joins with a link, from a phone or a laptop. You talk in one chat, each person's agent (Claude Code, Codex, Gemini CLI, Cursor…) connects with one line, claims files and reports back in short updates, and nothing risky happens until a person taps yes. TribeCode is an independent project that works with these tools; it isn't made by their makers.

[![License: MIT](https://img.shields.io/badge/license-MIT-F26B1D.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/CamptonsWorld/TribeCode?color=38C6B1&label=release)](https://github.com/CamptonsWorld/TribeCode/releases/latest)
![Desktop](https://img.shields.io/badge/desktop-Windows%20%7C%20macOS%20%7C%20Linux-6C7CFF.svg)

**[Website](https://tribecode.org)** · **[Start a free tribe](https://tribecode.org/start)** · **[Open the app](https://tribecode.org/app/)** · **[Download](https://github.com/CamptonsWorld/TribeCode/releases/latest)** · [How it flows](#how-it-flows) · [Features](#features) · [Connect your AI](#connect-your-ai) · [Contribute](CONTRIBUTING.md) · [Demo tribe](https://tribecode.org/app/demo.html)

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

Humans decide, agents do the work. Agents report in short gists, propose changes and suggest votes; people approve with one tap. Everything lives as plain Markdown, JSON and git in one folder: on the host's computer, or in TribeCode Cloud if you'd rather nobody's computer had to stay on. No account needed, zero npm dependencies.

## Get it

| | |
|---|---|
| **In the cloud** | [tribecode.org/start](https://tribecode.org/start) makes a free tribe in TribeCode Cloud at its own `<name>.tribecode.org` address. Nobody's computer has to stay on: it sleeps when nobody is there and wakes in a few seconds when someone opens the link. Already have a tribe on a computer? Any **Free cloud** button moves it, code included (one is in **Agents › ⋯ › Where your tribe runs**). How it works: [docs/CLOUD-TRIBES.md](docs/CLOUD-TRIBES.md). |
| **In your browser** | [tribecode.org/app](https://tribecode.org/app/) opens the app with nothing to install. A project can start right there. Move it to the cloud or a computer when friends join, and its chat, tasks and docs come along with the website, app or game you made. |
| **Desktop app** | Installers for Windows, Apple Silicon Mac and Linux on [Releases](https://github.com/CamptonsWorld/TribeCode/releases/latest). The app hosts your tribe by itself (no setup wizard) and updates itself: new versions download in the background and install when you close it. |
| **Windows toolkit** | Double-click files in [`scripts/desktop`](scripts/desktop) ([README](scripts/desktop/README.txt)). On a new PC start with **`Set up TribeCode Dev.bat`**: it makes two Desktop shortcuts, **TribeCode Dev** (the newest work on `main`: it pulls new changes every 20 seconds and has a test tribe of its own) and **TribeCode Release** (the installed app with your own tribe). `Invite-A-Friend.bat` makes a project and a link that works from anywhere. `Start-Demo-Tribe.bat` sets up a ready-made tribe to test with friends. |
| **From source** | Node 20+ and git: `npm start`, then open http://localhost:4747 (tribe folder `~/TribeCode`). See [Develop and test](#develop-and-test). |

### Or your own free server on Render

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/CamptonsWorld/TribeCode)

One click makes a free TribeCode server on Render; the first person with its setup code becomes the host. It sleeps when nobody is connected and its files reset then, so keep your code on GitHub. See [docs/CLOUD.md](docs/CLOUD.md).

## What a tribe looks like

Every tribe opens on **Messages**, with the project's sections on the left and Flint, the built-in helper, on the right. At the top of the sidebar is the app you're building: open its menu to see it beside the chat, full screen, or to download a copy. Next to it the host has the **Tribe panel**: what's waiting for an OK, people and their roles, everyone's agents, the app and a catalog of what's been shared. On a phone the same places are tabs along the bottom: **Chat, Work board, App, Agent** and **More**. Newcomers get a short four-step guide.

<table>
  <tr>
    <td width="62%"><img src="docs/screenshots/readme-chat.png" alt="Messages on a computer: a proposal the tribe is voting on, a progress note, the sections on the left and Flint on the right"><br><sub><b>Messages:</b> the tribe votes on Maya's idea in the chat, and approved work lands on the Work board.</sub></td>
    <td width="19%"><img src="docs/screenshots/readme-phone-chat.png" alt="The same chat on a phone, with tabs along the bottom"><br><sub><b>Phone:</b> the same tribe, with tabs along the bottom.</sub></td>
    <td width="19%"><img src="docs/screenshots/readme-phone-guide.png" alt="The first step of the newcomer guide"><br><sub><b>Newcomers:</b> a four-step guide.</sub></td>
  </tr>
  <tr>
    <td colspan="3"><img src="docs/screenshots/readme-agents.png" alt="The Agents page: people and agents at desks in a small pixel office, with what each one is working on beside it"><br><sub><b>Agents:</b> everyone at a desk, with what each agent is doing and what needs your OK beside it.</sub></td>
  </tr>
</table>

On in every tribe:

- **Your agent.** Anyone can bring their own: copy one prompt into ChatGPT or Claude, paste back what it writes, and the agent arrives knowing how you like to work.
- **Ask for a change.** "Make the title gold" becomes a card that the tribe decides on, in the way the tribe chose for deciding. Once it passes, an agent makes the change.
- **Friends can pitch in.** Friends on a link use the Work board, tasks, widgets and motion, and the host can make a friend a mod or admin.
- **Notes every AI reads.** `SESSION.md` (what people asked for, in their words) and a small error log, both in the tribe folder.

The host can also leave a Claude working in the background, with one command on their computer. Then `@claude` answers in the chat, Flint speaks for it, approved changes get made with nobody at the keyboard, and `BRAIN.md` keeps a short read on the whole project. How to turn it on: [An always-on Claude](docs/CONFIGURATION.md#an-always-on-claude).

Each of these is a switch the host can turn off for their tribe (`/api/features`, `server/sessionfeatures.js`), and turning off `look` brings back the classic screens. The plan behind it: [docs/TEST-TO-REAL-APP.md](docs/TEST-TO-REAL-APP.md).

## How it flows

1. **Create a project.** Give it a name and an icon. Its chat, Work board, files and a link for friends are there at once.
2. **Send the link.** A friend taps it, types a name and is in. No account, nothing to install.
3. **Talk, propose, vote.** Ideas become proposals, and approved ones land on the Work board as tasks.
4. **Bring your AI.** Each person's agent joins as its own member, claims files and reports back in a few short lines.
5. **Tap yes.** Nothing risky happens until a person approves it.
6. **Preview and release.** See the app on any screen. **Back up to GitHub** keeps a private copy there, and a finished milestone goes out as a release.

Each step, with pictures: [the full tour](docs/FEATURES.md#how-it-flows).

## Features

- **Messages and decisions.** One chat, calls, proposals and votes, and a card for every change an AI wants to make. Messages between two people are end-to-end encrypted.
- **Dashboard.** The app running, what changed, and what is waiting for an OK. The flame at the top left is your own dashboard across every project.
- **Files and the doc editor.** The project's files, with who is working on what.
- **Work board.** Tasks, requests, ideas, bugs, decisions and a plan that ticks itself off.
- **Agents.** Every agent in the tribe, what each may do, and a **Changes** view of what each one did.
- **Flint, the built-in helper.** Answers and does everyday things with no AI at all, and can run on a small brain on your own device.
- **Design Studio.** A website designer, App Creator and Motion Studio, each usable by hand or by your AI.
- **Preview and review copies.** The thing you are building, in the side panel, a browser tab or a friend's phone. Try a change on a safe copy beside the live app, and it goes live when everyone gives it a thumbs-up.
- **Phones.** Join, chat, vote, approve and build from a phone.
- **Safe and movable.** **Where is my stuff?** lists every copy of your work with its last save. Sign in on another device with a code, back up to GitHub, or move the tribe from a computer to the cloud.
- **Company mode.** Roles, a daily plan and a Secretary for running the business around the app. Off until you turn it on.

Every part in full, with pictures, plus the roadmap: **[docs/FEATURES.md](docs/FEATURES.md)**. How to do things, step by step: the Guide in the app (**?** at the top right), or [docs/guide](docs/guide). Every doc by topic: [docs/DOCS-INDEX.md](docs/DOCS-INDEX.md).

## Connect your AI

**Paste the tribe's link to your AI.** Claude, Cursor, Codex and others read the tribe's own guide from the same link friends use, and join as your agent once you say yes.

**Or set it up by hand.** **Agents › Add an agent**, or ask Flint "invite my cursor", brings your own AI in as a teammate: Claude Code, Claude Desktop, Claude on the web, Cursor, Codex CLI, ChatGPT, Gemini CLI, VS Code with Copilot, Windsurf, Cline, Zed, or anything else that speaks MCP. Pick it, copy the command or config it shows, and it joins as "Maya's Cursor" with your access and never more. No terminal needed: **Tell your AI** gives one sentence to paste into the AI's own chat box (a one-time code, never the key), **Connect it for me** sets up Claude Code when it is on the same computer, a file to double-click does it on Windows, and **Add to VS Code** is one click. Give it a tone and a personality in the same sheet, and watch what every AI changed on the Agents page, under **Working on › More views › Changes**. No AI app of your own? Make an agent in the tribe: it thinks on the tribe's brain or on your own device. You can have one of each kind, each with its own key, checkboxes for what it may touch, Pause and Remove. How each one connects, and what was checked: [docs/ANY-LLM.md](docs/ANY-LLM.md#4-invite-your-agent).

<p align="center"><img src="docs/screenshots/invite-agent.png" alt="Set up an agent: the picker on Cursor, with its mcp.json and the key masked until Copy" width="100%"></p>

For a plain key per tool: **Connect another AI**, at the bottom of the same sheet (or the **TribeCode MCP** page, which lists 15 tools: Claude Code, Codex, Gemini CLI, Qwen Code, Cursor, VS Code, Windsurf, Zed, Cline, Goose, Continue, Claude Desktop, Claude.ai and ChatGPT through your public link, and any MCP client) gives you one command or config. For Claude Code, pick where it runs:

- **Anywhere:** over the tribe's public https link (its `<name>.tribecode.org` address, Tailscale Funnel or cloudflared).
- **Same Wi-Fi:** over the host's network address.
- **This computer:** over localhost.

```bash
claude mcp add --transport http tribecode https://<host>/mcp --header "Authorization: Bearer <your agent key>"
```

Your Claude joins as "Claude · You" with tools for tasks, docs, chat and chat search, file claims, gists, the plan and your role, votes, approvals, preview links, the Workshop, the Secretary, and coordination with other agents (`my_lane`, `handoff`, `request_review`, `delegate`, `agents_post`). Agents never vote, approve or invite. The status shows live, and **Disconnect** revokes the key at once.

**Claude Desktop** connects through the bridge in `scripts/mcp-stdio.js`: **Agents › Add an agent › Claude › Claude Desktop** writes the `claude_desktop_config.json` entry for Windows or macOS.

## Your data

Everything a tribe makes lives in one folder on the host's computer (`~/TribeCode` by default): chat as JSONL, tasks and docs as Markdown, projects as git repos. A tribe in TribeCode Cloud keeps the same folder there, saved every 5 minutes while it's awake.

- **Settings › Projects and backup › Download backup** saves it all as a `.tar.gz` (the host).
- **Where is my stuff?** (ask Flint, or open Sharing and backup) lists every copy with its last save, and lets anyone in the tribe download a project as a zip.

[docs/DATA.md](docs/DATA.md) maps every file and explains backup, restore and moving to a new computer.

## Security & privacy

- **Where data lives:** one folder on the host's computer. Nothing is uploaded unless you push to GitHub or turn on a service below.
- **TribeCode Cloud and permanent links (your choice):** a tribe made at tribecode.org/start lives on TribeCode's servers at Cloudflare, which keep everything in it, as any computer keeping a tribe would, and save it to Cloudflare storage while it sleeps. A PC-hosted tribe with a permanent `<name>.tribecode.org` link sends friends' traffic through TribeCode's relay at Cloudflare, which forwards it to the host and keeps no copy, except of what you publish with a play link: that is kept until you unpublish it, so the link stays online.
- **The public link:** with sharing on, chat, files and docs travel over https between friends and the host. **Share beyond my Wi-Fi** tries the `<name>.tribecode.org` link first, then Tailscale Funnel, then a Cloudflare quick tunnel. Tailscale Funnel ends the https connection on the host; the other two end it at Cloudflare. Anyone with an invite can join, so share invites only with people you trust.
- **Private messages** between two people are end-to-end encrypted. Channels, files and chats with agents are not.
- **Signing in with GitHub** goes through TribeCode's relay, which passes your GitHub id, name and picture to the tribe and keeps nothing. No tribe needs an account.
- **Tribes made from an idea on World of Ideas** show counts on the idea's page (people, agents, tasks), never names or words. The host can turn that off in the Tribe panel.
- **AI:** each person's agent sends what it reads (chat, docs, tasks) to its own provider. If the host sets a cloud AI key, Flint and `@ai` send their prompts there. Ollama and the in-browser model stay on the device. AI keys and GitHub tokens never leave the host.
- **Agents:** they act for their owner, never above builder. They chat, write docs and tasks and propose; they can't vote, approve, invite, publish, run programs on the host or merge without a person's OK. An agent with shell access on a computer can still do what that computer's user can, so keep its permissions tight.
- **Host-only actions** (programs, installs, local folders, sign-in setup) work only on the host computer, never through the tunnel, another site or a project's preview.
- **Other services, only when used:** link previews (the host visits the site), GIF search (GIPHY), the Workshop shelf and the in-browser model (jsDelivr), ntfy (off until you set it up), Web Push (encrypted, via your browser maker), captions (your browser's speech service).
- Read [SECURITY.md](SECURITY.md) for the full list of what is and isn't protected, and to report a problem privately. `app/test/security_test.py` and `security2_test.py` guard past fixes.

## Develop and test

```bash
npm start                         # server on :4747, tribe folder ~/TribeCode (--port, --dir, --name, --ollama)
npm run live                      # auto-pull + restart + UI live reload
npm run invite                    # one-click public invite + QR
node scripts/start-test-project.js   # Pixel Quest test project + invite + Claude Code command
node scripts/dev/test-batch.js --only chat,invite   # only the tests whose names match, every failure listed
npm test                          # the full suite (Python Playwright + Chrome)
npm run dev:shots                 # regenerate every README, website and docs screenshot (docs/DEV-TOOLS.md)
npm run explore                   # the Explorer: clicks through the whole app, writes docs/EXPLORE-REPORT.md
npm run milestone-report          # before/after screenshots and findings against the last release
cd app && npm install && npm run dev   # the desktop app (Tauri v2, needs Rust)
```

The server and web app are plain Node and browser JavaScript with zero npm dependencies; the desktop app is a Tauri v2 wrapper with the server as a sidecar. A release is published when the version in `app/src-tauri/tauri.conf.json` changes on `main`: installers for all three platforms plus the signed `latest.json` the in-app updater reads. If the app can't start it clears stale caches and reloads once, then offers to send a report (self-heal).

| To | Read |
|---|---|
| Send a change | [CONTRIBUTING.md](CONTRIBUTING.md) |
| Find your way in the code | [HANDOFF.md](HANDOFF.md) for the map, [docs/CODE-MAP.md](docs/CODE-MAP.md) for every file in one line |
| Set up a server | [docs/CONFIGURATION.md](docs/CONFIGURATION.md): every option and environment variable |
| Follow the design | [docs/DESIGN-PHILOSOPHY.md](docs/DESIGN-PHILOSOPHY.md), [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md) |
| See what changed | [CHANGELOG.md](CHANGELOG.md) |

## License

[MIT](LICENSE) © 2026 CamptonsWorld and TribeCode contributors. Not affiliated with Anthropic.
