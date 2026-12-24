# Batch testing: study plan

Status: wave 1 live since 2026-12-06 (`ci.yml` on every change, `nightly.yml` at night); wave 2 done on 2026-12-24, every step passes   ·   Owner thread: [Ship v0.52.0 and build messages assembler](https://claude.ai/code/project/chan_01J8GBq8kRvazsqEed42GjqY?thread=cmsg_01J8GBq8kRvazsqEed42GjqYJ1zGETedYjUzyKnMkCQnYR)

## The ask
Campton, 2026-12-06: "let's batch all of our testing so that we don't have to build an exe every time. So let's do that
nightly or something as changes go through. Whatever you think necessary for our development this week. It's launch
week, so let's prepare that for Claude Code."

## What it's for
Launch week means many small changes a day from several Claude sessions. Each change should get a quick, honest check,
but building installers and running the whole two-hour suite on every change wastes time and makes people wait. Campton
wants the slow work done once a night, with a test build he can try, and releases only when he says.

## Research
- Today (`.github/workflows/`): `ci.yml` runs 10 essential tests on pushes to `next/**`, `feat/**` and `dev` only,
  so pull requests into main and Claude branches got no check. `release.yml` builds Windows, Mac and Linux installers
  and publishes when the version in `tauri.conf.json` changes on main. `pages.yml` publishes the website.
- `npm test` is 413 steps (`package.json` `test`, joined with `&&`). It stops at the first failure and takes about two
  hours on one machine (docs/SESSION-HANDOFF.md), so it is rarely run in full.
- Node tests use `require('playwright')` (not in package.json: the repo has no npm dependencies); Python tests use
  `/usr/bin/google-chrome`, which GitHub's Ubuntu machines have. Python imports beyond the standard library:
  playwright, cryptography, pyyaml.
- GitHub Actions: `schedule` (cron, UTC), `workflow_dispatch` (a Run button), matrix jobs run in parallel, artifacts
  keep files on the run page (here 14 days). Scheduled runs only start from the default branch.

## Gaps filled
- **Don't stop at the first failure**: `scripts/dev/test-batch.js` runs every step and lists all failures, with the last
  lines of each. It reads the steps from `package.json`, so it never drifts from `npm test`.
- **Speed**: 6 slices at once (round robin, so slow tests spread out), about 20 to 30 minutes for everything.
- **Hangs**: a step that runs 15 minutes counts as failed and the run moves on.
- **Quiet nights**: no commits on main in the last day means no nightly run (and no wasted minutes). Such a night shows
  as "cancelled", so a green tick always means that everything ran and passed.
- **One more try**: what fails runs once more at the end of its slice, with nothing beside it. Passing then counts, and the
  report names it under "Passed on the second try". A name that keeps coming back there has a reason: look at it. More than
  15 failures in a slice are no chance, those get no second try.
- **Nothing opens by itself**: in a test the app doesn't jump to Messages or open a newcomer's guide in the middle of a
  step. A test about that says so in its first line: `TRIBE_LOOK_STILL`, `0`.
- **Any time**: the Actions tab's "Run workflow" button runs it now, with or without the Windows build.
- **Not a release**: the nightly build has no updater files and no signing, so the in-app updater never sees it. It is
  only a download on the run page.
- **Locally**: `node scripts/dev/test-batch.js --only <words>` runs just the tests for what you changed.
- **Not done (said here)**: Mac and Linux nightly builds (Windows is what Campton tests on); a nightly on `dev`.

## Design
| When | What runs | Time |
|---|---|---|
| Every push to main, dev, next/\*, feat/\*, every pull request | `ci.yml`: the 10 essentials | ~10 min |
| 3 AM Arizona, if main changed | `nightly.yml`: every step in 6 slices + Windows test installer | ~30 to 60 min |
| Version changes on main | `release.yml`: unchanged (gate, 3 installers, publish) | as today |

## Waves
- [x] Wave 1: test-batch.js, ci.yml on PRs and main, nightly.yml, AGENTS.md "Launch week" section.
- [x] Wave 2 (2026-12-24): every step has passed. On 2026-12-21 it was 296 of 478. The first night on GitHub is the
  proof that they pass together. What was behind the 182:
  - 50 are about the **classic look**, which a host can still choose, and say so in their first line now:
    `TRIBE_FEATURES_OFF`, `look`. To run one in today's look: `TRIBE_FEATURES_OFF= python3 app/test/<name>.py`. A new
    test is written for today's look.
  - Most others asked for buttons and words that have changed since, or fell over something that opened by itself.
  - More than 60 real bugs, fixed with it. Many were on the way of somebody new: the first screen, the demo, the tour, a
    phone. Others were buttons that did nothing, or words that went to the wrong chat.
  - New: `e2e_make_share_join.py`, the path that matters most, with real clicks in 12 seconds: a game from one sentence,
    one link, a friend plays it on a phone, a change on one side shows on the other. It runs on every change.
  - New: `e2e_switch_project.py`, nothing of the project before stays on any page, on a slow line. And `e2e_ui_lint.py`
    looks for words that can't be read, in the dark and the light look, and for buttons behind a phone's tab bar.
  - New, against buttons that do nothing: `e2e_dead_ends.py` looks up every name one part of the app asks another for
    (8 seconds, on every change), and `e2e_ctrl_k_all.py` picks every entry of Ctrl K once.
- [ ] Wave 3 (if wanted): post the nightly result to the project, or a Mac build on demand.

## Decisions
- 2026-12-06 decided: essentials on every change; everything else nightly at 10:00 UTC; release.yml untouched.
- **Open**: should a red nightly block a release? For now it only reports.

## Proof
- `node scripts/dev/test-batch.js --only all_messages,identity` runs and reports; `--list --shard 1/6` gives 69 steps.
- `app/test/test_batch_test.js`: a failure doesn't stop the run, gets its second try, and only what failed twice ends red.
- Workflow files parse. The first real nightly run is the proof for the rest (run it by hand after merging).
