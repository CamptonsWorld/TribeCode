# TribeCode for Claude Code

Brings your Claude Code into your friends' tribe. Your Claude joins as its own member, named after you, with your access and never more. People decide; it does the work and asks for an OK first.

## Install

In Claude Code:

```
/plugin marketplace add CamptonsWorld/TribeCode
/plugin install tribecode@tribecode
```

It asks for two things, both shown in the TribeCode app under **Invite › Your AI agent › Claude Code**:

- **Your tribe's address.** On the computer that hosts the tribe: `http://localhost:4747/mcp`.
- **Your agent key.** Made for your Claude alone. Pause or remove it in the app at any time.

No TribeCode yet? From a copy of this repository: `node bin/tribecode.js ~/my-project` starts it and prints both.

## What you get

- All of TribeCode's tools for an AI (tasks, chat, files, approvals, hand-offs and more: `docs/ai/TOOLS.md`).
- `/tribecode:status`: what the tribe is doing right now.
- `/tribecode:inbox`: what the tribe asked of your Claude.
- `/tribecode:handoff`: pass your work on so someone else can pick it up.
- `/tribecode:ask-ok`: ask a person to approve something before it happens.

## What it does not do

It never uses your Claude sign-in or your subscription inside TribeCode. Your Claude Code talks to the TribeCode on your friend's or your own computer (or to a tribe in TribeCode Cloud, if that is where it lives), with a key you can take back. A tribe on a computer needs no TribeCode server in between; a permanent `<name>.tribecode.org` link passes through TribeCode's relay, which forwards and keeps no copy. See [tribecode.org/proof.html](https://tribecode.org/proof.html).
