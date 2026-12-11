# Notes for AI coding agents working on TribeCode

Read these before you change code:

- `CAMPTON_PHILOSOPHY.md`: how Campton makes products across Lens, Tribe Code and ThumbDesk (beliefs, look, AI tiers, architecture, workflow). The same file lives in the Lens repo. Every feature Campton suggests gets a study plan `.md` in `docs/` before it is built (its §12).
- `docs/HANDOFF-2026-12-06.md`: the latest handoff (where the code is, the UCPS session, what shipped, open items).
- `HANDOFF.md`: what TribeCode is, how to run, test and ship, and a map of the code.
- `docs/SESSION-HANDOFF.md`: the current state, work in flight, how releases are done, and how two sessions share this repo.
- `docs/DESIGN-PHILOSOPHY.md`: TribeCode's look, feel, words and rules on one page. Read it and follow it on every change, and run its check (§14) before you finish.
- `docs/DESIGN-SYSTEM.md`: the exact design values behind it. `docs/design-tokens.json` is the same system in machine-readable form (colors with dark and light values, radii, fonts, motion, and the core rules).

Building UI:

- Plain browser JS and CSS, no npm dependencies, no frameworks. One JS/CSS pair per feature in `app/ui`, each JS file an IIFE that exposes `window.TribeX`.
- Use `var(--token)` from the tokens file. Never hardcode a palette hex or a raw duration.
- Flat matte: 1px borders, depth from luminance steps only. No glows, shadows, blur or gradients.
- Motion: `--dur-*` and `--ease-*` from `app/ui/motion.css`, named properties only, and respect `prefers-reduced-motion`. Wrap section changes in `TribeMotion.swap(fn)`.
- Add new shell files to `SHELL` in `app/ui/sw.js` and bump `const CACHE`.
- The server joins `index.html`'s neighbouring `<script src>` and stylesheet tags into a few bundles (`server/shellbundle.js`, docs/ONE-LINK-TRIBE.md). Keep new tags next to the others (comments between are fine). A script that reads its own address (`document.currentScript`, `script[src*=…]`) goes in `KEEP` there. `?bundle=0` or `TRIBE_NO_BUNDLE=1` shows the page unbundled.
- Every feature gets a Playwright test in `app/test/` and a line in `package.json` `test`.

Changing the website designer, App Creator or Motion Studio (a section, layout, part, kit, look, step or MCP tool): run `node scripts/dev/ai-guides.js` so the guides for AI agents in `docs/ai/` follow, and keep `app/ui/aiguide-core.js` (the steps' examples and the design rules) true.

After changing a token in `app/ui/styles.css` or `app/ui/motion.css`, run `node scripts/dev/design-tokens.js`.

Launch week testing (docs/BATCH-TESTING.md):

- Don't bump the version for each change. A release happens only when Campton says "release"; changes batch up on main.
- Run only the tests for what you changed: `node scripts/dev/test-batch.js --only <words>` (all failures listed, no stop at the first).
- Every push to main, dev and every pull request runs the essentials (`ci.yml`). Keep them green.
- The whole suite and a Windows test installer run at 3 AM Arizona time when main changed (`nightly.yml`). Check last night's run (Actions > Nightly) before you start, and fix what it shows failing first.
- Pull requests from `claude/*` branches merge themselves once CI passes (`automerge.yml`, docs/MERGE-FLOW.md), unless they're drafts, labelled `hold`, or change the version. A version bump always waits for Campton's OK.
