# Play links that stay online, and "Remix this" for anyone

Study plan, written before the build as `CAMPTON_PHILOSOPHY.md` §12 asks. Status: waves 1 and 2 built.

## What a person hits today

- You publish a game and send the play link. The link is answered by the tribe's own computer (`server/publish.js`), so
  it dies when that computer sleeps. For a cloud tribe every visit wakes the whole tribe to hand out a few files.
- A stranger plays it, likes it and presses **Remix this**. That opened the tribe's own app, where they are not a
  member. The best moment to bring somebody new in ended at a join screen.

## What this does

1. **The relay keeps the published copy.** When something is published and the tribe has its `tribecode.org` link, the
   tribe hands the published files to the relay, which stores them and answers `/play/<slug>/` itself. The link works
   with the computer off, and no visit wakes a cloud tribe.
2. **Remix this opens a page that works for anyone** (`/play/<slug>/__tribe/remix`): **Start my own copy** makes a free
   cloud tribe with the files already in a project; **I'm in this tribe** makes the copy inside the tribe, as before.

A person does nothing for either. There is no new switch: publishing already means "anyone with the link".

## What is kept, and when it goes

- Only what was published: the files of the snapshot (the safety check has already run), the title, the line about it,
  the maker's name as shown in the tribe, the share picture. Nothing else of the tribe.
- **Unpublish** removes it at once, or as soon as the tribe is next connected. So does turning the tribe's link off.
- A new version replaces the old one. While it is on its way, visitors are sent to the tribe itself if it is online, so
  the person who pressed **Update** never sees the old one.
- Limits: 25 MB for one file, 100 MB for one tribe (`PLAY_TRIBE_MB`), 5 GB for everybody (`PLAY_TOTAL_MB`), so it stays
  inside the storage Cloudflare gives for free. Something that does not fit works as before: from the tribe, while it is online.
- **Taking one down from outside** (abuse): put any file at `play/<tribe>/off` in the `tribecode-tribes` bucket. Within a
  minute nothing of that tribe is served by the relay, and what it kept is deleted the next time the tribe connects.

## How it works

- `server/playshelf.js` lists what is published (`GET /api/publish/shelf`, this computer only): each entry with the
  extra head tags and the badge, and its files as path, sha256, size and type. `GET /api/publish/shelf/<sha256>` gives one file.
- `server/relaylink.js` (the tribe's own server, or the farm for a cloud tribe) reads that list after it connects, after
  a request that publishes, and every `TRIBE_PUB_MS`, and sends it when it changed. Frames on the host socket:
  `pnew` (something just changed: send visitors to the tribe until the list comes), `play {list}`, then for each file the relay lacks `pget {h, q}` answered by `pfile {h, q, b}` … `pfile {h, q, end}` (q is the request's number), then
  `kept {slugs}`. An older relay or an older tribe ignores the frames it does not know.
- `relay/src/play.mjs`: checks every field, asks for one file at a time, checks its sha256, stores it in R2 as
  `play/<tribe>/<sha256>`, then writes the list in the tribe's Durable Object and deletes files nothing uses any more.
  Pages are served with the same `Content-Security-Policy: sandbox …` (no `allow-same-origin`) as from the tribe, so
  published code can't read the tribe's storage or its API. Sound and video answer Range requests.
- `GET /_relay/play/<slug>` says `{ kept, version }`; the Publish sheet uses it to say "stays online".
- Starting a copy: `https://start.tribecode.org/?remix=<tribe>/<slug>`. The farm passes the pair to the new tribe's
  `/bootstrap`, which reads `__tribe/files.json` and `__tribe/raw/<path>` from that play link and makes the project.

## Safety

- Remix copies only when the maker allows it. With it off, `files.json`, `raw/` and the page answer 404.
- The new tribe takes files only from `https://<tribe>.<the relay's own domain>`, follows no redirects, and keeps the
  limits of publishing (2,000 files, 60 MB). Names that climb out of the folder, dotfiles and key files are dropped.
- The files are a stranger's. `AGENTS.md`, `CLAUDE.md` and `GEMINI.md` are left out, so a published game can't give
  orders to the new tribe's agents.

## Later

- Open a play link inside a tribe you already have ("Bring it into my tribe").
- A counter of plays and remixes for the maker (waits for the opt-in counts).

## Test

`app/test/play_links_live_test.js` (relay in `wrangler dev`, a real tribe and a real farm): kept with the computer off,
update, unpublish, link off, remix by a stranger, remix off, what a hostile play link can't do. `app/test/e2e_publish.py`: the badge and the page.
