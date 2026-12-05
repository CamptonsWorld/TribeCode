# TribeCode Guest

A throwaway, lightweight, one-link test environment for TribeCode session links. It runs apart from the main TribeCode,
in its own Desktop folder, and changes reach it in reviewed batches rather than on the fly.

Campton asked for it on 2026-12-05, after the UCPS Theater session: "a separate test, throwaway, tribe code, guest,
lightweight, one-timer link testing environment... keep everything clean on the desktop, even separated as a project called
tribe code guest." Session links themselves are documented in [SESSION-LINKS.md](SESSION-LINKS.md).

## The folder

```
Desktop\TribeCode Guest\
  code\                      a checkout of this repo on the branch being tested (never the Dev or Release copy)
  <Project>\                 the app the session builds, e.g. "UCPS Theater" (index.html and its files)
    SESSION.md               meeting notes and requests, read by every AI
    BRAIN.md                 the living brain: where the project stands, rewritten by the host's Claude
    .tribecode-session\      the tribe: members, chat, keys, logs (git ignores it; never share it)
  Brains\                    each guest's transferred brain, "<person> - <helper>.md"
  Host Window.lnk            the host window (<session>/#host as a Chrome app window, its own profile)
  Start session.cmd          node code\scripts\session-link.js start "<Project>" --code <code> --days 30 --claude --detach
```

`session-link.js start` picks up `Brains` next to the project folder by itself, so the start line stays short.
Moving the running UCPS session into this layout needs one server restart, which changes the quick-tunnel link: do it
only at a time the host picks.

## Batches

Each batch lands on a branch, gets phone and computer screenshots side by side, and merges only after the host approves.

| Wave | What | Restart? | Status |
| --- | --- | --- | --- |
| 1 | Phone like Discord: labelled bottom tabs (Chat, Board, App, Helper or Panel, More), one header (channel and call), the rest under More, everyone opens on Messages, no test strip | No | Built |
| 4 | Remembered sign-in (HttpOnly cookie, tested on a phone with cleared storage); one "Get the app" banner after your first message; Get the app under More | No | Built |
| 2 | Living brain: chat feeds one assessment, rewritten headlessly by the host's Claude (12 new messages, 20 minutes, or Refresh now); BRAIN.md; every helper thinks with it | Yes | Built |
| 3 | Pixel pals: automatic pixel picture from the pasted profile; each helper's Card from its .md with an animated sprite | No | Built |
| 5 | This folder and doc; session-link.js finds Brains on its own | Yes (move) | Built, move pending |

## Open questions for the host

- Sprite style: the idle bob for now. Walk or wave frames later?
- Should guests see the living brain, or only the host and admins (now)?
- The "Not private" badge in a helper's private chat: hide it?

## Tests

`app/test/session_phone_test.js` (phone tabs, More, sign-in kept, app banner, pixel card),
`app/test/session_brain_live_test.js` (the living brain, plans, push-through, brain files),
`app/test/session_ui_test.js`, `app/test/session_guest_live_test.js`.
