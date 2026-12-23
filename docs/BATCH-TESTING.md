# Batch testing: study plan

Status: wave 1 live since 2026-12-06 (`ci.yml` on every change, `nightly.yml` at night); wave 2 is open, the full suite has not passed at night yet   ·   Owner thread: [Ship v0.52.0 and build messages assembler](https://claude.ai/code/project/chan_01J8GBq8kRvazsqEed42GjqY?thread=cmsg_01J8GBq8kRvazsqEed42GjqYJ1zGETedYjUzyKnMkCQnYR)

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
- **Quiet nights**: no commits on main in the last day means no nightly run (and no wasted minutes).
- **Any time**: the Actions tab's "Run workflow" button runs it now, with or without the Windows build.
- **Not a release**: the nightly build has no updater files and no signing, so the in-app updater never sees it. It is
  only a download on the run page.
- **Locally**: `node scripts/dev/test-batch.js --only <words>` runs just the tests for what you changed.
- **Not done (said here)**: Mac and Linux nightly builds (Windows is what Campton tests on); a nightly on `dev`.

## Design
| When | What runs | Time |
|---|---|---|
| Every push to main, dev, next/\*, feat/\*, every pull request | `ci.yml`: the 10 essentials | ~10 min |
| 3 AM Arizona, if main changed | `nightly.yml`: all 413 steps in 6 slices + Windows test installer | ~30 to 60 min |
| Version changes on main | `release.yml`: unchanged (gate, 3 installers, publish) | as today |

## Waves
- [x] Wave 1: test-batch.js, ci.yml on PRs and main, nightly.yml, AGENTS.md "Launch week" section.
- [ ] Wave 2: fix whatever the nightly shows failing. On 2026-12-21 that was 182 of 478, mostly tests that still expect the
  classic look: give those `TRIBE_FEATURES_OFF=look`. A night when main did not change is skipped and still shows green.
- [ ] Wave 3 (if wanted): post the nightly result to the project, or a Mac build on demand.

## Decisions
- 2026-12-06 decided: essentials on every change; everything else nightly at 10:00 UTC; release.yml untouched.
- **Open**: should a red nightly block a release? For now it only reports.

## Proof
- `node scripts/dev/test-batch.js --only all_messages,identity` runs and reports; `--list --shard 1/6` gives 69 steps.
- Workflow files parse. The first real nightly run is the proof for the rest (run it by hand after merging).
