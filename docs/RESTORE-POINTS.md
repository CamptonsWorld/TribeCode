# Restore points for cloud tribes

Study plan, written with the build as `CAMPTON_PHILOSOPHY.md` §12 asks. Status: built.

## What a person hits today

A tribe on TribeCode Cloud is one archive in the store, and every save goes over the one before. If somebody deletes the
wrong project, or an agent makes a mess of the board, five minutes later the store has the mess too. On your own computer
you can put a folder back; in the cloud there was no way back.

## What this adds

**Settings › Tribe & admin › Backups › Restore points**, for the host of a cloud tribe: how the tribe was at the end of each of
the last 7 days it was used. **Go back** asks once, then the tribe is as it was then. How it was just before becomes a
restore point too, so going back can be undone. The chat says who did it.

## Choices

- **A day, not every save.** The first save of a day copies the archive from before it. That is the state people remember
  ("yesterday, before we…"), and it costs one copy a day for each tribe in use, none for a sleeping one.
- **7 points, 500 MB for each tribe** at most; the newest always stays. The copy happens inside the store, so nothing is
  uploaded twice.
- **People and sign-ins do not go back** (`KEEP` in `server/goback.js`): someone removed since stays out, someone who joined
  since stays in, credits and keys stay as they are. Each project's own people list does go back, and the question says so.
- **Only the host**, since it undoes everyone's work.
- **Messages someone deleted come back** if they were there then. Code that is also on GitHub is still newer there, and
  a sync brings it back; Versions is the tool for one project's code.
- Not on a tribe on your own computer: **Download backup** is there, and the disk is yours.

## How it works

- The store (`FarmStore` in `relay/src/index.js`): `POST points/<name>/` copies `tribes/<name>.tar.gz` to
  `points/<name>/<when it was saved>.tar.gz` and drops the oldest, `GET points/<name>/` lists them. Nothing can write or
  delete one point. Only the farm may ask.
- The farm (`points` in `server/farm.js`): `daily()` before a save, never in its way when it fails. `back()`: the point is
  fetched and unpacked to one side first, then the tribe sleeps, is saved and kept as a point, and the folders are swapped.
  Anything that fails before the swap changes nothing; after it, the old folder is put back. Nobody wakes the tribe meanwhile.
- `server/goback.js` copies the people files over, as the tribe's own user, because a tribe's folder can hold shortcuts that
  lead out of it and the farm may read everything.
- The tribe's server asks the farm over the pipe it was started with. The farm uses the name it started it as, so a tribe
  can only ask about itself.
- `.tribe/wentback.json` counts the times (`era`). The seal on the copies people's devices keep (`server/cloudsave.js`)
  has it in its key, or the first device to open the tribe would put back everything that was undone. `hello` carries
  it, so a page that was open loads again.

## Test

`app/test/farm_points_test.js` (the whole way, in a browser, with a pretend store), `farm_hold_test.js` (what the store keeps
and refuses), `farm_r2_live_test.js` (a copy of an archive over 100 MB in Cloudflare's own store software).
