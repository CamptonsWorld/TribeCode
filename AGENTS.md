# Notes for AI coding agents working on TribeCode

Read these before you change code:

- `CAMPTON_PHILOSOPHY.md`: how Campton makes products across Lens, Tribe Code and ThumbDesk (beliefs, look, AI tiers, architecture, workflow). The same file lives in the Lens repo. Every feature Campton suggests gets a study plan `.md` in `docs/` before it is built (its §12).
- `docs/HANDOFF-2026-12-23.md`: the latest handoff (where the code is, what shipped since v0.54, the plan in progress, known problems, things that mislead). The one before it is `docs/HANDOFF-2026-12-15.md`.
- `docs/TEST-TO-REAL-APP.md`: the plan being worked through now (the Test/UCPS version becomes the real app), with what each step did.
- `HANDOFF.md`: what TribeCode is, how to run, test and ship, and a map of the code. `docs/CODE-MAP.md` has every file in one line, `docs/CONFIGURATION.md` every setting the server reads.
- `docs/SESSION-HANDOFF.md`: how releases are done, how two sessions share this repo, and what the owner wants every time.
- `docs/DESIGN-PHILOSOPHY.md`: TribeCode's look, feel, words and rules on one page. Read it and follow it on every change, and run its check (§14) before you finish.
- `docs/DESIGN-SYSTEM.md`: the exact design values behind it. `docs/design-tokens.json` is the same system in machine-readable form (colors with dark and light values, radii, fonts, motion, and the core rules).

Building UI:

- Plain browser JS and CSS, no npm dependencies, no frameworks. One JS/CSS pair per feature in `app/ui`, each JS file an IIFE that exposes `window.TribeX`.
- Use `var(--token)` from the tokens file. Never hardcode a palette hex or a raw duration.
- Flat matte: 1px borders, depth from luminance steps only. No glows, shadows, blur or gradients.
- Motion: `--dur-*` and `--ease-*` from `app/ui/motion.css`, named properties only, and respect `prefers-reduced-motion`. Wrap section changes in `TribeMotion.swap(fn)`.
- The installed app's window is stricter than a browser: `confirm()`, `prompt()` and `alert()` don't work there (use `TribeUI.sure`, `TribeUI.ask`), a page in a frame needs `TribeFrameRun.wrap(html)` to run its scripts, code from a CDN goes through `TribeChecked.load({ url, sri })`, and printing goes through `TribeUI.print(html)`.
- Add new shell files to `SHELL` in `app/ui/sw.js` and bump `const CACHE`.
- The server joins `index.html`'s neighbouring `<script src>` and stylesheet tags into a few bundles (`server/shellbundle.js`, docs/ONE-LINK-TRIBE.md). Keep new tags next to the others (comments between are fine). A script that reads its own address (`document.currentScript`, `script[src*=…]`) goes in `KEEP` there. `?bundle=0` or `TRIBE_NO_BUNDLE=1` shows the page unbundled.
- Every feature gets a Playwright test in `app/test/` and a line in `package.json` `test`.
- Every tribe has the Test look by default (opens on Messages, the bar and Tribe panel in `app/ui/session.js`, phone tabs, the newcomer guide), plus the other behaviours in `server/sessionfeatures.js`. Ask `feature(id)` on the server for one of those; keep `isSession()` for what only a session tribe (`TRIBE_TEST_TRIBE=1`, the UCPS link) does. A test of the classic screens starts its server with `TRIBE_FEATURES_OFF=look`.

Changing the website designer, App Creator or Motion Studio (a section, layout, part, kit, look, step or MCP tool): run `node scripts/dev/ai-guides.js` so the guides for AI agents in `docs/ai/` follow, and keep `app/ui/aiguide-core.js` (the steps' examples and the design rules) true.

After adding, moving or retiring a doc: give it a line in `docs/docs-map.json` and run `node scripts/dev/docs-index.js` (it writes `docs/DOCS-INDEX.md`; a doc with no line still shows, under "New, not sorted yet").

After adding or renaming a code file: say what it is for in a comment on its first line and run `node scripts/dev/code-map.js`. After adding a setting the server reads (`process.env.TRIBE_…`): give it a line in `docs/CONFIGURATION.md` (`config_doc_test.js` checks both ways). A screen that changes also changes its Guide page (`docs/guide/`), its quick guide (`templates/quickguides.json`) and the README if they name it; `CONTRIBUTING.md` has the table of which script makes what.

After changing a token in `app/ui/styles.css` or `app/ui/motion.css`, run `node scripts/dev/design-tokens.js`.

Launch week testing (docs/BATCH-TESTING.md):

- Don't bump the version for each change. A release happens only when Campton says "release"; changes batch up on main.
- Run only the tests for what you changed: `node scripts/dev/test-batch.js --only <words>` (all failures listed, no stop at the first).
- Work goes in a pull request into `main` from a `claude/*` branch (not into `dev`, which is stale; see the handoff). Every push to main and every pull request runs the essentials (`ci.yml`). Keep them green. Python Playwright tests in CI launch the system Chrome (`executable_path=/usr/bin/google-chrome`).
- The whole suite and a Windows test installer run at 3 AM Arizona time when main changed (`nightly.yml`). Check last night's run (Actions > Nightly) before you start, and fix what it shows failing first.
- Pull requests from `claude/*` branches merge themselves once CI passes (`automerge.yml`, docs/MERGE-FLOW.md), unless they're drafts, labelled `hold`, change the version, or touch `.github/workflows/release.yml` (merging that starts a release run). A version bump always waits for Campton's OK: 4 version files plus a CHANGELOG section with a **Phones** line (`node scripts/dev/release.js X.Y.Z --skip-tests`).
