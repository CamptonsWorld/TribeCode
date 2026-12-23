# TribeCode session handoff

Updated 2026-12-23. For any agent or Claude session picking up TribeCode work. Read `AGENTS.md` and `HANDOFF.md` first; this page covers what those don't: what the owner wants every time, how releases are done, and how two sessions avoid stepping on each other.

**Where things stand** is in the newest dated handoff, [HANDOFF-2026-12-23.md](HANDOFF-2026-12-23.md): what is released, what is on main, the plan in progress and the known problems. The older notes that used to be here are in [archive/SESSION-HANDOFF-2026-12-15.md](archive/SESSION-HANDOFF-2026-12-15.md).

Things that are true until the owner says otherwise:

- **Two-step sign-in and payments are built but off.** They turn on with `TRIBE_TWO_STEP=1` and `TRIBE_PAYMENTS=1` (or the host-only settings in `docs/ACCOUNTS.md` and `docs/PREMIUM.md`).
- **Premium and trial prompts are hidden while payments are off.** Everything asks `TribePremium.offered()` (`app/ui/premium.js`). Don't add a prompt that skips it.
- **Claims carry their evidence.** Every claim on the website and in the README is listed with its test in `docs/CLAIMS.md`. A claim only proven on simulated phones or mocked services keeps its beta tag until the owner runs `docs/REAL-DEVICE-CHECK.md`.
- **Retired website templates stay out of `SHELL`** in `app/ui/sw.js` (`site_variety_test` checks).
- **Automated browsers get a different start** from people: add `?newcomer=1` or `?freshopen=1` to the address, or start Chrome with `--disable-blink-features=AutomationControlled`.

## What the owner wants (standing instructions)

- **Build and release.** No large audit passes or long audit documents. Short reports.
- **Keep the design.** Flat matte, tokens only, stroke icons from `icons.js`, no emoji in chrome. Recommend design changes in words; don't restyle unasked.
- **Works with no AI, better with one.** Every feature works free and offline first. AI output becomes the same undoable edits Flint makes.
- **Plain language for users.** No "repo", "ship", "sync", "host" or "real tribe" in primary UI text.
- **One way to do each thing.** Before adding a feature, check whether it should extend an existing one. Most of this week's bugs came from two features doing the same job.
- **Testing:** targeted tests plus a smoke set for normal releases (`node scripts/dev/test-batch.js --only <words>`). The full suite takes hours on one machine; it runs every night on GitHub instead (`docs/BATCH-TESTING.md`).

## Two sessions, one repo

Several Claude sessions work on this repo at the same time. On 2026-11-13 two of them released a v0.32.0 with different contents, which cost a 17-conflict merge. So:

1. **Always** `git fetch origin main` and merge it before you push. Never force-push.
2. If `main` moved, your batch takes the next version number; don't reuse one.
3. Work goes in a pull request from a branch into `main` (never into `dev`, which is stale). A `claude/*` or `pc/*` branch merges itself when its checks pass; any other name waits for a person. Let one session cut releases.
4. After merging another session's work, regenerate Flint's eval (`node scripts/dev/flint-eval-cases.js`) and run `flint_eval_test`; overlapping Flint rules are the most common silent regression.

## How a release is done

1. Everything for the release is already on `main`, each change through its own pull request (`automerge.yml`, `docs/MERGE-FLOW.md`).
2. Merge conflicts in `app/ui/sw.js` (the `SHELL` list) and `package.json` (the `test` line) are unions: keep both sides' entries, with `CACHE` set above both.
3. Run the tests for what changed, then the smoke set: `bundle_test`, `ui_smoke`, `e2e_truth`, `e2e_no_stale`, the security tests (`security_test`, `security2`–`8`), `flint_eval_test`, `flint_nlu_test`.
4. Refresh the thumbnails: `npm run dev:thumbs` (`scripts/dev/live-thumbs.py`) re-renders every thumbnail the Workshop and the website show from the real templates, starters and app screens, and puts back the ones that did not really change. Look at what `git status` lists, then commit it. `python3 scripts/dev/live-thumbs.py --check` (in `npm test`) fails when a thumbnail's source item is gone or the website points at a missing picture; `--sheet out.png --ref <last release>` makes a before/after contact sheet. Other makers' screenshots are only used where their terms allow it: `templates/studio-shots.json`, `docs/SCREENSHOT-PERMISSIONS.md`.
5. Add a `## vX.Y.Z` entry to `CHANGELOG.md` with a `**Phones**` line. Update the "Latest" line in `docs/CONTEXT.md`.
6. `node scripts/dev/release.js X.Y.Z --skip-tests` (it also stamps a fresh build id, see `docs/UPDATES.md`, and remakes the files that follow others: the Guide inside the app, the website's numbers, the AI guides, the docs index and the code map), commit, and open the release PR into `main`. Campton merges it; automerge skips any PR that changes the version.
7. The Release workflow publishes when the version changes on `main`. Watch it. The Mac build sometimes gets no machine from GitHub; the release still publishes, and "rerun failed jobs" attaches the Mac installer later.

Commit messages end with a `Co-Authored-By` line for the model and a `Claude-Session` line with the session link.

## Rules of the machine (cloud sandbox)

- Two to four cores. Run a few tests at a time at most, each with its own `TRIBE_PORT_OFFSET`. Under load, timing-sensitive tests fail; rerun alone before judging.
- A background command is stopped a few minutes after the session stops responding. Stay active while a long run is going.
- Git reaches GitHub. Most other sites are blocked from the shell, including huggingface.co, so real models can't be downloaded here.
- Never switch the branch of a worktree that a test run is using.

## Known gaps and things only a real device can confirm

- **Untested with the real thing:** the claude.ai connector sign-in, other agents' setups (from documentation only), passkeys on real devices, the desktop folder picker and desktop drag and drop, real Dropbox-style folder sync, Flint's local brain download and any local language model (tested with stand-ins).
- **Flint's weakest areas** with no model: search by meaning, "did you mean", paraphrased commands (`docs/FLINT-CAPABILITY.md`).
- **Payments:** needs the owner's Stripe setup (`docs/PREMIUM.md`). The Tribe plan's weekly credit refill and sales tax are not built.
- **Email sign-in links** need the host's own mail server.
- **Phone push notifications** need Apple and Google developer accounts.
- **Screenshots** are 62 MB of the repo; 294 of them exist only because tests rewrite them. Deleting them needs edits to 34 tests; the owner hasn't decided.
- **"Blocked background service" (fixed 2026-12-04, fix/host-blocked):** on CAMPTOP nothing was blocked (Defender clean, Smart App Control off, the installed `tribecode-server.exe` v0.51.1 starts fine by hand). The desktop window showing the Working version (:4848) tried to start the bundled server, Tauri refuses `host_start` from a remote page, and every launch failure read as antivirus. Now a served page uses its own server, launch failures retry once, and "blocked" shows only when Windows itself refused. The installer and the server inside it are signed since v0.54.0 (`docs/WINDOWS-SIGNING.md`); that was not the cause here. Test: `app/test/e2e_host_blocked.py`.
- **Open decisions for the owner:** whether cancelling a plan gets a grace period; whether passkeys stay visible while two-step is off; deleting the test-only screenshots.

## Where to look

- `HANDOFF.md`: what TribeCode is, how to run and test it, and the code map.
- `docs/CONTEXT.md`: one line per release.
- `CHANGELOG.md`: what each release contains, in user terms.
- `docs/LAUNCH.md` and `docs/ONE-PAGER.md`: what must be true before launch.
- `docs/APP-AUDIT-2026-11-13.md`, `docs/archive/PASS3-AUDIT.md`, `docs/archive/PASS4-POLISH.md`: holes found and fixed, and features suggested.
- `docs/REAL-DEVICE-CHECK.md` and `docs/CLAIMS.md`: what still needs real hardware.
- Feature docs: `APP-CREATOR.md`, `MOTION-STUDIO.md`, `LAUNCH-KIT.md`, `SITE-CREATOR.md`, `LESSONS.md`, `ROLES-AND-PERMISSIONS.md`, `PUBLISH.md`, `HOMESCREEN-PATH.md`, `SUGGESTIONS.md`, `ASSETS.md`, `ANY-LLM.md` (agents), `ACCOUNTS.md`, `PREMIUM.md`, `LIGHT-HOSTING.md` (folders and sync), `WEBSITE.md`, `COMPANY.md`, `WORK-BOARD-PLAN.md`, `FLINT-TIERS.md`, `FLINT-RESEARCH.md`, `MOBILE-COMPLETE.md`.
