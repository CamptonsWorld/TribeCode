# Fixes from the scan of 2026-12-23

The scan found nine known problems ([HANDOFF-2026-12-23.md](HANDOFF-2026-12-23.md#known-problems-found-on-2026-12-23)).
Number 1 was fixed the same day (#130). Campton's word on the rest: park the money part, do the others. This page is the
study plan for numbers 2 to 5, written before each one was built (CAMPTON_PHILOSOPHY.md §12).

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
