# Messages assembler: study plan

Status: building wave 1   ·   Owner thread: [Ship v0.52.0 and build messages assembler](https://claude.ai/code/project/chan_01J8GBq8kRvazsqEed42GjqY?thread=cmsg_01J8GBq8kRvazsqEed42GjqYJ1zGETedYjUzyKnMkCQnYR)

## The ask
Campton, 2026-12-06: "The next one is a messages assembler: a script plus a .bat that writes UCPS Session\All messages.md
and leaves out other people's DMs."

From the handoff (docs/HANDOFF-2026-12-06.md, open item 3): "a script + bat that gathers all channels into
`UCPS Session\All messages.md` (exclude others' DMs). Offline messages queued on friends' devices at an old tunnel
origin can't be fetched by the host; say so."

## What it's for
Campton runs a test tribe for friends (the UCPS session) on his own PC. After a session he wants every conversation in
one plain file he can read, search, paste into an AI or keep, without opening the app or clicking through channels.
It is the host's own record, so it holds what the host is allowed to read and nothing more.

## Research
- Chat lives on the host as plain files: `<tribe>/chat/<channel>.jsonl`, one JSON message per line
  (`id, at, by, text`, plus optional `replyTo, images, media, ai, via, enc, cid`).
- Channel names: `#general` per project from `.tribe/projects.json` (`channel` field); created channels from
  `.tribe/channels.json` (`list[].id → name, project, archived`).
- People: `.tribe/members.json` (`id, name, role, owner`); AI helpers have `role: agent` and an `owner`.
- DMs: `chat/dm-<idA>-<idB>.jsonl`, ids sorted. Member ids can hold `-`, so the pair must be matched against real
  member ids (same as `server/dm.js` `pair()`). A DM with an AI helper is its owner's private line.
- Private (end-to-end sealed) DMs store only sealed copies (`enc`); the host can't read the words.
- Who "I" am: `host.json` `hostId` in the session folder, else the member with `role: host`.
- The session's tribe folder is `<app>\.tribecode-session` (scripts/session-link.js).
- Messages a friend typed while their device was offline wait in that browser's outbox for the old tunnel address. The
  host never received them, so no file on this PC has them.
- Prior art inside TribeCode: copies and exports already leave out other people's DMs (DESIGN-PHILOSOPHY §13); the
  catalog skips DMs. Slack and Discord exports likewise only include DMs the exporter is in.

## Gaps filled
- **Whose DMs**: kept are DMs where the host is one of the two, and DMs between the host and their own AI helpers.
  Left out: any DM the host isn't in, including a friend's chat with their own helper, and a host's helper's DM with
  someone else. The file says how many conversations were left out, never who was in them.
- **Sealed messages** appear as one line "(a private message, sealed; it can't be read on this computer)".
- **Works with the server off**: reads the files directly, no token, no network. Safe to run while the server is on
  (read-only).
- **Pictures and files**: listed by name with a relative path to `chat/media`, not embedded.
- **Replies** show a one-line quote of what they answer. AI messages say which helper and which brain answered (`via`).
- **Times** in the PC's local time zone, grouped by day.
- **Secrets**: no tokens, keys or link codes are read or written. Only chat files, names and channel names.
- **Not included (said in the file)**: offline messages still on friends' devices, call captions and meeting notes,
  and messages removed by the retention clean-up.
- **No AI** involved. Phones: not applicable (a file on the host's PC).
- **Overwrites** `All messages.md` each run; it is a copy, so nothing is lost.

## Design
- `scripts/all-messages.js <app folder or tribe folder> [--out <file>] [--me <member id>]`: plain Node, no deps.
- `UCPS Session\Gather all messages.bat`: runs it from the test copy and opens nothing; prints where the file is.
- The file: a title, one short "what's in here" block, then one section per channel (`## #general`), then
  "## Private: you and Jen". Each day gets a small heading; each message is `**Name** · 2:14 PM` and the text.

## Waves
- [x] Wave 1: script, .bat, test `app/test/all_messages_test.js` (+ `package.json` line), run on Campton's session.
- [ ] Wave 2 (only if asked): a "Save all messages" button for the host in the Session panel, same rules.

## Decisions
- 2026-12-06 decided: host-only DMs; sealed DMs shown as a placeholder line; read files directly (works offline).
- **Open**: should the file include call captions and meeting notes? Left out for now.

## Proof
- `node app/test/all_messages_test.js`: channels, replies, pictures, own DMs kept, others' DMs and a friend's
  helper DM left out, sealed message placeholder, member ids containing `-`.
- Run on Campton's PC against the live UCPS session folder (files only, read-only).
