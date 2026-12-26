# Security

## Reporting a problem

Please report security issues privately through GitHub's **Report a vulnerability** button on the repository's
Security tab (github.com/CamptonsWorld/TribeCode/security/advisories/new). If that isn't available to you, open an issue
that says only "security report, please contact me" and we'll reach out. Please don't post details or exploit code in
public issues, chat or Discussions. We aim to answer within a week.

## Supported versions

TribeCode is young and moves fast. Security fixes go into the latest release only. The desktop app updates itself
("Restart to update"), so staying current is the best protection.

## What TribeCode protects

- **Where your data lives.** Everything a tribe makes (chat, docs, tasks, files, project repos) is plain files in one
  folder on the host's computer (`~/TribeCode` by default). Two things you can choose change that: a tribe made in
  **TribeCode Cloud** (tribecode.org/start) keeps that folder on TribeCode's servers at Cloudflare and saves it to
  Cloudflare storage (R2) while it sleeps, so whoever runs TribeCode Cloud could read it, as with any computer that keeps
  a tribe. A **permanent `<name>.tribecode.org` link** for a tribe on your own computer sends friends' traffic through
  TribeCode's relay at Cloudflare, which forwards it to your computer over https and keeps no copy, except of what you publish with a
  play link: that is kept there until you unpublish it, so the link works while your computer is off
  (docs/PLAY-LINKS.md). It is the first way
  TribeCode tries when you turn on sharing beyond your home; Tailscale and a Cloudflare quick link come after it
  (docs/CLOUD-TRIBES.md, docs/ONE-LINK-TRIBE.md).
- **Who gets in.** Joining needs an invite link. Invites expire and have a use limit; guest passes stop working after
  their time (and so do the guest's connected agents). Sign-in keys, device links and agent keys are random and stored
  only as SHA-256 hashes. Roles (host, admin, mod, builder, spectator) decide who can do what, and people invited to one
  project only see that project.
- **The host's computer.** Things that touch the host's computer (running programs, installing packages, local folders,
  Open Space, special connections, sign-in setup) are host-only and only work from the host computer itself: requests
  through a public tunnel, from another site, from a sandboxed preview or from another program's page on localhost are
  refused.
- **Private messages.** The text of a message between two people is encrypted on their own devices. The computer that keeps
  the tribe stores only locked text, and agents can't read it. Who wrote to whom, pictures and files, channels, and chats
  with an agent are not locked this way: they are plain files on that computer.
- **Secrets.** AI keys, the GIPHY key and GitHub tokens live in `.tribe/secrets/` (file mode 0600 where the OS supports
  it). They are never sent to a browser, over the WebSocket, to agents, or into a backup. Sign-in client secrets
  (`.tribe/oauth.json`) are left out of backups too. A friend's "Connect GitHub" uses their own token: the host's GitHub
  account is only used for the host and admins, after the host approves it for that project, and to add members to the
  tribe's code.
- **Devices.** Device links (phones, the Home Screen app) turn off after 90 days unused, can be given an end date, and show
  when they were last used in Settings › Account & sign-in, where you can revoke them.
- **The desktop app.** Its page runs under a Content Security Policy (no inline or injected scripts), and only its own
  bundled page can call into the app.
- **Previews and uploads.** The app preview runs in a sandbox with its own opaque origin, behind short-lived signed links,
  so code in a project can't read your TribeCode session. Uploaded files are served with `nosniff` and a sandbox policy;
  SVGs and unknown types download instead of rendering.
- **Cloud tribes.** In TribeCode Cloud many tribes share one machine, so they are kept apart: a project's scripts never run
  there, nobody can point a tribe at a folder or a port of that machine, each tribe's server is a user of its own that
  can't open another tribe's folder, and only TribeCode Cloud itself can open the storage behind it or answer for a cloud
  tribe's address. How, and what it isn't: [docs/CLOUD-TRIBES.md](docs/CLOUD-TRIBES.md#kept-apart).
- **Link previews.** The host's server fetches previews with SSRF protection: public addresses only (no localhost, home
  network, Tailscale or cloud metadata addresses), checked again on every redirect.
- **Agents.** Connected agents (Claude Code, Codex, Gemini CLI, Cursor, any MCP client) act for their owner and never above
  builder. Through TribeCode they can chat, write docs and tasks, claim files and propose. They can't vote, approve,
  invite, change roles, publish the website, run programs on the host, or merge into main without a person approving.
  Only the host's integrator agent runs the repo's checks.

## What it doesn't protect (know this before you share a link)

- **The public link is public.** With sharing on, anyone who has the address can reach your tribe's sign-in and join
  pages. Your invite links are the keys: share them only with people you trust, and revoke ones you don't need. With a
  permanent `<name>.tribecode.org` link the https connection ends at TribeCode's relay, a Cloudflare Worker, before it is
  passed on to your computer. With a Cloudflare quick tunnel it ends at Cloudflare. Whoever runs that step can see the
  traffic. With Tailscale Funnel it ends on your computer.
- **Friends are trusted with what you give them.** A builder can read and write everything in the projects they're in.
  Code friends and their agents write is real code: running it (tests, the integrator's checks, `npm install` with
  scripts, a dev server) runs it on that computer. Review before you run or merge. TribeCode Cloud never runs it.
- **Agents can be tricked.** An agent that reads a web page, a doc or a chat message can be steered by text hidden in it
  (prompt injection). TribeCode keeps risky actions behind a person's approval, but an agent with shell access on a
  computer can do anything that computer's user can, outside TribeCode. Keep your agent's own permissions tight,
  especially on the host computer.
- **AI providers see what you send them.** Each person's agent sends what it reads (chat, docs, tasks) to that agent's
  provider. If the host sets a cloud AI key, Flint, `@ai` and summaries send their prompt to that provider. Ollama on the
  host and the in-browser model keep it on the device.
- **GitHub keeps its own list of people.** When a member connects GitHub, the owner's GitHub sign-in adds them to the
  tribe's code there (Settings › Projects and backup › Team code lists where). When they leave the tribe or are removed,
  TribeCode takes them off again, only where it added them, and deletes their saved GitHub sign-in. Someone added by hand,
  or whom GitHub won't let it take off, is on the owner's list at the top of Members ("Still on your code"). What they
  copied to their own computer stays with them.
- **Other services you turn on.** Signing in with GitHub goes through TribeCode's sign-in page at `auth.tribecode.org`. It
  names the tribe's address and waits for you before it sends you to GitHub (not for a tribe on this computer or in
  TribeCode Cloud), hands the answer to that tribe and keeps nothing. Read the address before you press Continue. Flint in
  Telegram reads and writes in the group you add it to. A tribe started from an idea on World of Ideas can show that page
  its progress as counts only, with a switch to turn it off.
  Link previews make the host's server visit the linked site. GIF search goes to GIPHY.
  The Workshop's community shelf comes from GitHub through jsDelivr. The in-browser AI model, the 3D viewer, MP4 export and
  speech to text download pinned code from jsDelivr when you first use them; it is checked against a SHA-384 hash before it runs (a changed file
  is refused), and the AI model's code runs in a worker that can't see your sign-in key. ntfy notifications (off until you set them up) go through the ntfy
  server you pick. Web Push goes through your browser maker's push service, encrypted. Live captions and voice-note
  transcripts use your browser's speech recognition, which in Chrome and Edge runs on Google's or Microsoft's servers.
  Huddle audio flows peer to peer, using Google's public STUN servers to find a route.
- **Media links are short-lived.** Pictures, voice notes, screenshots and downloads load through signed links that open
  only that one file, read-only, for about an hour, and stop working when that device is signed out. They never carry your
  sign-in key. Still, anyone who has a copied link can open that one file until it expires.
- **The host's computer is the tribe.** Anyone with access to the host's account or tribe folder has the whole tribe.
  Backups contain all chat, files and project history: keep them as private as the folder itself.

## Check it yourself

`npm run prove` runs TribeCode's promises as tests on your own computer: it starts the real server in a throwaway folder
with no test switches, uses it, and reports what it found (no tracking, plain files, keys in no log and no file, works with
no AI, no outside code packages). The tests are short and live in `app/test/prove/`. The same list, with everything
TribeCode talks to and when, is at [tribecode.org/proof.html](https://tribecode.org/proof.html).

By itself the host contacts one thing: GitHub, to look for a newer TribeCode version (at most every six hours). The
website is asked whether it is up only once the tribe has a public address, which means after sharing was turned on. A
copy run from source also fetches Flint's small word model once from Hugging Face; the installed app ships it. Opening the Marketplace's "Trending on GitHub" list
fetches the day's list from GitHub, at most once a day.

## For developers

`app/test/security_test.py`, `app/test/security2_test.py`, `app/test/security3_test.py` and `app/test/security4_test.py` are the regression tests for past
security fixes; all run in `npm test`. The cloudflared download is checked against the SHA-256 Cloudflare publishes for the
release before it is kept or run. Media links: `server/media.js` and `app/ui/media.js`. Pinned CDN code:
`app/ui/brainworker.js` and `app/ui/viewers.js` (when a version changes, update its SHA-384 there). The server and web app have zero npm dependencies. The desktop app is a Tauri v2 wrapper; its updates are
signed and checked against the public key built into the app.
