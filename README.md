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

1. **Create a project.** One click gives you a room, an invite link, the chat and a private GitHub repo.
2. **Send the link.** A friend taps it, types a name and is in. No accounts.
3. **Talk, propose, vote.** Ideas become proposals, and approved ones land on the Work board as tasks.
4. **Bring your AI.** Each person's AI helper joins as its own member, claims files and reports back in a few short lines.
5. **Tap yes.** Nothing risky happens until a person approves it.
6. **Preview and release.** See the app on any screen, then release a milestone to GitHub.

Each step, with pictures: [the full tour](docs/FEATURES.md#how-it-flows).

## Features

- **Messages and decisions.** One chat, calls, proposals and votes, and a card for every change an AI wants to make.
- **Dashboard and Home.** What changed, what is waiting for you, and every project on one page.
- **Files and the doc editor.** The project's files, with who is working on what.
- **Work board.** Tasks, milestones, bugs and a plan that ticks itself off.
- **Agents.** Every AI helper in the tribe, what each may do, and a **Changes** view of what each one did.
- **Flint, the built-in helper.** Answers and does everyday things with no AI at all, and can run on a small brain on your own device.
- **Design Studio.** A website designer, App Creator and Motion Studio, each usable by hand or by your AI.
- **Preview.** The thing you are building, in the side panel, a browser tab or a friend's phone.
- **Phones.** Join, chat, vote, approve and build from a phone.
- **Company mode.** Roles, a daily plan and a Secretary for running the business around the app.

Every part in full, with pictures, plus the roadmap: **[docs/FEATURES.md](docs/FEATURES.md)**. Every doc by topic: [docs/DOCS-INDEX.md](docs/DOCS-INDEX.md).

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
