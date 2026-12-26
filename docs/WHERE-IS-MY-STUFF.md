# "Where is my stuff?": study plan

Status: built   ·   Owner thread: TribeCode project, "Build the user journey fixes"

## The ask

Campton, 2026-12-16, after reading docs/USER-JOURNEY.md: "Do everything you suggest next. For me. With updates along
the way". This plan is item 6 of that list: one "Where is my stuff?" sheet with every copy and its last save,
Download this project as a zip, and a nudge on a project that lives only in a browser.

## What it's for

One answer to "am I safe?". TribeCode keeps careful copies, and there are five kinds of them: the browser's copy,
the tribe's folder, a folder you picked, a backup file and GitHub. Each has its own screen. Nobody could see them
together, so nobody could tell whether losing one thing would lose the work.

## What was there

- A tribe only in this browser (`offline.js` solo): "Sharing and backup" offers a folder (`browserfolder.js`), GitHub
  and a move to a host. `TribeBrowserFolder.zip(pid)` already makes a zip of its files.
- In a tribe: the tribe's folder (`/api/tribe/folder`), the Desktop folder on the host's computer
  (`/api/tribe/desktop`), a friend's "Save on this computer" (`tribecopy.js`), the per-project GitHub backup
  (`/api/projects/:id/sync`), versions with a zip per version (`/api/projects/:id/versions/:sha/zip`, and a tar of
  the latest), and the host's whole-tribe backup (`/api/backup`).
- A friend in the browser had no plain "give me the files" button.

## What this adds

One new pair, `app/ui/mystuff.js` and `mystuff.css` (`window.TribeMyStuff`). Nothing on the server changes.

- `open()`: a sheet titled "Where is my stuff?".
  - A verdict on top: "Your work is in N places", or in amber "This lives only in this browser. Keep a copy
    somewhere else too."
  - One row per copy: where it is, what is true there, when it was last saved, and one button.
    - Only in this browser: This browser · A folder on this computer · GitHub · A download · A tribe.
    - In a tribe: The tribe (this computer, a cloud server or a friend's computer) · This browser's copy · A folder
      on this computer (the Desktop folder for the host, "Save on this computer" for a friend on the desktop app) ·
      GitHub · A download.
  - The buttons call what already exists (choose a folder, Connect GitHub, Open the folder, Save on this computer,
    the host's backup). The sheet is a map, not a second way to do each thing.
  - Projects that wait on this device, because you logged out or joined another tribe since: one row each, with
    **Bring it into this tribe** and **Open it** (2026-12-24, `e2e_own_tribes.py`).
  - A tribe that moves from this device takes everything with it (2026-12-24, `moveover.js`, `e2e_move_all.py`): files,
    the chat's pictures and voice notes, whiteboards, notes, comments, money entries, archived projects, and the Work board,
    votes, dates and reminders (2026-12-25, `both/moving.js`, `e2e_move_work.py`). This device keeps
    it all until it has arrived. What a tribe refuses is named under "Still on this device" and waits here.
- `zip()`: Download as a zip for everyone.
  - Only in this browser: the existing zip.
  - In a tribe: built in the browser from what the member can already read: README, the plan, tasks, every doc, and
    the project's real files (the tar of the latest version) when it has a folder. It remembers when you last
    downloaded.
- `nudge()`: a project that lives only in this browser, with real work in it (5 or more tasks and docs) and no folder,
  GitHub copy or recent download, gets one note: "This project lives only in this browser." with a button to the
  sheet. At most once a week.
- Ways in: "Where is my stuff?" under the status card in Where your tribe lives, a button in Sharing and backup, and
  Flint ("where is my stuff", "is my work backed up", "download this project as a zip").

## What it leaves alone

Every copy keeps its own screen and rules. Secrets are never in a download (the zip is built from the same reads the
member's browser already makes).

## Risks

- A zip is only as new as its download. The row says when it was made and that later work is not in it.
- The tar of the latest version holds saved versions only. Unsaved changes in a folder are not in the zip; the row
  for the tribe shows the last saved version so that is visible.

## Check

`app/test/e2e_my_stuff.py`: the sheet in a tribe (rows, verdict, last saved, the zip holds the README, tasks and a
doc and is a real zip), Flint opens it, the status card link opens it; only in this browser: the amber verdict, the
zip, the nudge once; 390px.
