# Tidy projects

Study plan for item 8 of `docs/USER-JOURNEY.md` ("Keeping projects tidy"). Written before the build, as
`CAMPTON_PHILOSOPHY.md` §12 asks.

## What a member hits today

- The only way to get a project out of the way is **Delete**, behind a type-the-name box.
- A deleted project's chat, docs and tasks move to a folder (`.tribe/trash`) that only someone with the files can
  reach. The app has no Restore.
- A bug found while reading: a deleted project's tasks and docs showed up inside the **first project**, because
  records whose project is unknown are treated as the first project's.
- Pin to the top and drag to reorder already exist (right-click a project; drag it in the rail), but nothing says so.
- Flint has no answer for "tidy up".

## What this adds

1. **Archive.** A project leaves every list and keeps everything: chat, tasks, docs, history, website, members. Anyone
   who may delete it may archive it. "Bring back" returns it as it was.
2. **Recently deleted.** Every deleted project is listed with who deleted it and when, and one **Restore** button.
   Restore brings back its place in the list and all of its work.
3. **Tidy up**, one sheet (`app/ui/tidy.js`):
   - *Flint's suggestions*: projects that are empty, or that nobody touched in 30 days. Each has one Archive button.
     Flint only suggests. Nothing is archived without a click.
   - *Your projects*: each with how busy it is and when it was last touched.
   - *Archived* and *Recently deleted*, with Bring back and Restore.
   - One line that says how to pin and reorder.
4. **Ways in**: right-click a project (Archive, Tidy up), the delete box ("Archive instead"), Ctrl K ("Tidy up
   projects"), and Flint ("tidy up", "archive this project", "restore a deleted project").
5. **The leak fix.** A project in the trash keeps its own tasks and docs. They no longer appear in the first project.

## Rules kept

- Delete still asks for the project's name. Archive does not, because nothing is lost.
- The last visible project cannot be archived or deleted.
- An AI helper cannot archive, delete or restore a project.
- The code folder on the computer is never touched by any of these.
- Nothing is removed for good from the app. Emptying the trash stays a job done in the tribe's folder.

## How it is built

| Part | Where |
| --- | --- |
| `archived` on a project (uses the existing fold-away `hidden` flag, plus who and when) | `server/projects.js` `update` |
| Trash keeps the project's line (`.project.json`), `trashed()`, `restore(key)` | `server/projects.js` |
| Leak fix: ids in the trash stay their own (`gone`) | `server/projects.js` `projectOfMeta` |
| `GET /api/projects/_shelf`, `POST /api/projects/_shelf/restore`, `PATCH /api/projects/:id { archived }` | `server/rooms.js` |
| The same three for a project that lives in the browser | `app/ui/offline.js` |
| The sheet | `app/ui/tidy.js`, `app/ui/tidy.css` |
| Menu entries, "Archive instead" | `app/ui/shell.js` |
| Flint | `app/ui/flintnlu.js`, `app/ui/flintlocal.js`, `app/ui/flint.js` |

## Test

`app/test/e2e_tidy_projects.py`: archive from the sheet, the project leaves the list and comes back whole; delete,
see it in Recently deleted, its task does not leak into the first project, Restore brings the task back; the last
project cannot be archived; a helper is refused; Flint opens the sheet; the sheet fits a 390px phone with 44px buttons.

## Not in this step

- Emptying the trash from the app.
- Archiving on a timer. Flint suggests; a person decides.
