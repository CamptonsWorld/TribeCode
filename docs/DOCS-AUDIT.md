# Docs, lessons and the README: the check (2026-12-16)

Status: done for this pass   ·   Part of [AI-HELPERS-AND-OVERSIGHT.md](AI-HELPERS-AND-OVERSIGHT.md) (wave 9)   ·   Asked by Campton: "a complete analysis of our educational, README, and doc aspects, and coalesce it at the end".

*Since then (2026-12-23):* a second pass checked the README, the feature tour, the Guide (42 pages now), the quick guides (71 now) and the older docs against the running app, v0.55.0. Four pages were missing and are written: [CONTRIBUTING.md](../CONTRIBUTING.md), [CONFIGURATION.md](CONFIGURATION.md), [CODE-MAP.md](CODE-MAP.md) and [relay/README.md](../relay/README.md). About 45 older docs had a Settings path, a file name or a status that was no longer true. What follows is the first pass, as it was.

## What was looked at

| What | How much |
| --- | --- |
| Docs (`*.md` at the top, `docs/`, `docs/ai/`, the archive) | 199 files, about 361,748 words |
| The Guide people read in the app (`docs/guide/`) | 38 pages, about 14,674 words |
| Quick guides, the one-screen answers (`templates/quickguides.json`) | 65 cards in 10 groups |
| Lessons (the same file, `tracks`) | 7 lessons, 56 steps |
| README.md | about 5,187 words in 30 sections |

Each doc was sorted by what it is (its title and first lines), what points at it (code, tests, other docs), and what its own status line says. It was not possible to read all 361,748 words line by line against the code, so a "keep" means "nothing found wrong", not "every sentence checked".

## What was found

1. **The index was kept by hand and had fallen behind.** More than a hundred rows said only "see the doc", and two links in it pointed at files that had moved.
2. **The same thing is explained in two to four docs, twelve times over** (the list is below). This matters more than tidiness: Flint answers "how do I…" from a list of 36 help docs (`server/flintkb.js`), and five of the groups hold docs on that list (cloud, phones, sign-in, GitHub, the library), so when two of them disagree he may answer from the older one.
3. **Eighteen finished reviews and one-off reports** had no code, test or script pointing at them and sat in the main folder beside the current docs.
4. **Three names for one thing.** The sidebar says **Agents**, the quick guides say **Agents**, the invite sheet says **your AI** and **An agent**, the Guide page is "Agents and the Office". A newcomer meets all four on day one.
5. **What people are taught about connecting an AI was a wave behind.** The quick guide and the learning page still said "copy the one line", with no word of the no-terminal ways, personality, or the Changes view.
6. **Eight Guide pages are full.** The test allows 480 words a page; `03`, `04`, `05`, `07`, `08`, `16`, `p-app-production` and `p-website-practice` are at 470 or more. New features get one cramped line or none.
7. **The README is a feature tour.** It is about 5,187 words. Most of it repeats the Guide and goes stale with every release; the parts only a README can do (what it is, how to get it, how to build it) are a fifth of it.
8. **A few docs describe an older app** and say so only in small print: `FEATURES-NEXT.md` (written at v0.4), `EXPLORE-REPORT.md` (made against v0.5.0), `TEST-REPORT.md` (made 2026-11-07), `CLAIMS.md` (its own status says recheck for v0.53), `USER-JOURNEY.md` (its status says nothing is built; six of its fixes are).
9. **One lesson test fails on main today**, before this work: `app/test/e2e_lessons.py` stops at "Show me rang nothing for: guide ask-flint". It is not in the essentials that run on every change, so nothing flagged it.

## What was done about it, in the same pull request

- **The index is made by a script.** `docs/docs-map.json` puts every doc under one of thirteen topics with one line and a status. `node scripts/dev/docs-index.js` writes `docs/DOCS-INDEX.md` from it. A doc nobody sorted still shows, under "New, not sorted yet", so the page cannot silently miss one. `app/test/docs_index_test.js` checks that the map names no doc that is gone.
- **Eighteen reports moved to `docs/archive/`**, and the twelve docs that linked to them now link to the new place. Nothing was deleted.
- **A new lesson, "Your AI in the tribe"**: six steps, about three minutes, in the app, on the website and in seven languages. Ask Flint "teach me about agents".
- **Brought up to date:** the quick guides "Bring your own AI" and "See what the agents are doing"; the Guide pages "Use agents: Basics" and "In practice"; the README's Connect your AI part; the map of the code in `HANDOFF.md`; the table of lessons in `LESSONS.md`; `ANY-LLM.md`.

## What was brought together, in a second pull request (2026-12-16)

Nothing was deleted. Each page that moved is kept whole in `docs/archive/`, and the doc it joined says so under its heading. Every pointer in the code, the tests and the other docs now names the new home.

| Was | Now part of |
| --- | --- |
| GITHUB-COLLAB, GITHUB-WEB-SIGNIN | [GITHUB-CONNECT.md](GITHUB-CONNECT.md) |
| GITHUB-MAILBOX-RESEARCH | [GITHUB-MAILBOX.md](GITHUB-MAILBOX.md), as its background |
| CLOUD-HOME-PC-LINK | [CLOUD-TRIBES.md](CLOUD-TRIBES.md) |
| ONLINE-AND-SHARING, WHERE-IT-LIVES | [ONLINE-MODES.md](ONLINE-MODES.md) |
| MOBILE-TRIBES, PHONE-HOSTING | [MOBILE.md](MOBILE.md) |
| SIGN-IN-ANOTHER-DEVICE | [SIGN-IN.md](SIGN-IN.md) |
| WORK-BOARD-DASHBOARD, WORK-BACKEND | [WORK-BOARD-PLAN.md](WORK-BOARD-PLAN.md) |
| ASSET-LIBRARY | [ASSETS.md](ASSETS.md) |
| AUTH-PLAN (an old plan, replaced) | the archive, with a line in [ACCOUNTS.md](ACCOUNTS.md) |
| SEAMLESS-PLAN (an old plan, replaced) | the archive, with a line in [TRIBE-AGENTS-SEAMLESS.md](TRIBE-AGENTS-SEAMLESS.md) |

That is 22 docs becoming 8, with 14 pages in the archive.

**Left apart, and why:**

- `SESSION-HANDOFF.md` stays beside `HANDOFF.md`. `AGENTS.md` sends every AI to it by name and other sessions write to it, so moving it would break their notes.
- `OPEN-SPACE.md` and `OFFICE-SPACE.md` are two different features, not one thing said twice. The audit's first read was wrong.
- `I18N-REPORT-NOTES.md` is read by `scripts/dev/i18n-audit.js`, which builds the report from it.
- `GITHUB-AND-FOLDERS.md`, `CLOUD.md` and `MOBILE-COMPLETE.md` stay as they are: the first two are help pages Flint answers from, written for people, and the third is a build record of its own.

**The README is under half its old length** (about 2,300 words, from 5,100). It keeps what TribeCode is, Get it, what a tribe looks like, a short How it flows, a ten-line feature list, Connect your AI, Your data, Security, Develop and test, and the License. The full tour, with every picture and the roadmap, is now [FEATURES.md](FEATURES.md). The README as it was: [archive/README-2026-12-16.md](archive/README-2026-12-16.md). It did not reach a third: the Security and Connect your AI sections carry claims the website and `CLAIMS.md` lean on, so they were left whole.

## What waits for Campton's nod

**One name: done.** Campton chose "agent" (2026-12-16). Every place a person reads the two-word name now says "agent": the app, the website, the Guide, the lessons and the server's own messages, about 1,600 places. Flint still understands "ai helper" when someone types it. A second pass did the word "helper" on its own where it means a person's own AI ("Your agent", "Make an agent here", "Bring my agent"), and the seven translations, which now use each language's word for agent (agente, agent, Agent, エージェント, 智能体, 에이전트). The translations were changed by rule and read through, not checked by native speakers. Flint stays "the built-in helper", and the background helpers (Secretary, shared compute) keep their name.

**Two full Guide pages split: done** (2026-12-16). `03` keeps "Invite your agent" and gains the Windows file, the VS Code click and Changes; its second half is the new page "No AI of your own?". `08` is now "Agents" with a line on Changes; "The Office and the Workshop" is its own page. The old page names still open the same pages.

## Every doc

Verdicts: **keep** (nothing found wrong), **update** (a part is behind; the note says which, and whether it was done here), **merge** (says what another doc says; proposed, not done), **archived** (moved to `docs/archive/` here).

Counted: 145 keep, 8 update, 28 merge, 18 archived.

### Start here

| Doc | Words | Status | Verdict | Note |
| --- | --- | --- | --- | --- |
| README.md | 2,339 | current | **done** | Shortened from 5,187 words; the full tour is now FEATURES.md |
| FEATURES.md | 3,149 | current | keep | The full tour: how it flows, every feature, the roadmap |
| HANDOFF.md | 5,667 | current | **update** | the map of the code gets the agent files here; merge SESSION-HANDOFF into it |
| AGENTS.md | 683 | current | keep |  |
| CLAUDE.md | 1 | current | keep | one line that points at AGENTS.md |
| CAMPTON_PHILOSOPHY.md | 4,371 | current | keep |  |
| CHANGELOG.md | 33,385 | current | keep |  |
| SECURITY.md | 1,376 | current | keep |  |
| HANDOFF-2026-12-15.md | 744 | current | keep | the latest dated handoff |
| HANDOFF-2026-12-06.md | 837 | built | keep | superseded, but AGENTS.md names it |
| SESSION-HANDOFF.md | 1,669 | current | **merge** | into HANDOFF.md: two handoffs say how releases are done |
| CONTEXT.md | 6,866 | current | keep |  |
| VISION.md | 1,772 | current | keep |  |
| DOCS-INDEX.md | 3,646 | made by a script | **update** | was kept by hand and a month behind; now made by a script |
| DOCS-AUDIT.md | 4,483 | report | keep | this audit |
| TEST-TO-REAL-APP.md | 1,384 | being built | keep |  |
| OVERHAUL-PLAN.md | 7,864 | being built | keep | stage 0 mostly done, stages 1 to 6 wait for Campton |
| ONE-PAGER.md | 541 | current | keep |  |
| FEATURES-NEXT.md | 1,828 | report | keep | written at v0.4; check what is still wanted |

### Design, words and brand

| Doc | Words | Status | Verdict | Note |
| --- | --- | --- | --- | --- |
| DESIGN-PHILOSOPHY.md | 2,312 | current | keep |  |
| DESIGN-SYSTEM.md | 3,031 | current | keep |  |
| BRAND.md | 612 | current | keep |  |
| NAVIGATION.md | 1,304 | current | keep |  |
| I18N-GLOSSARY.md | 1,163 | current | keep |  |
| I18N-REPORT.md | 3,446 | made by a script | keep |  |
| I18N-REPORT-NOTES.md | 2,237 | report | **merge** | into I18N-REPORT.md's notes; it has no title |
| AD-PLAYBOOK.md | 712 | current | keep |  |
| SCREENSHOT-PERMISSIONS.md | 1,228 | current | keep |  |
| archive/ART-CONTINUITY.md | 592 | report | **archived** |  |
| UI-CLEANUP.md | 1,903 | report | keep | code still points at it |
| SETTINGS-AUDIT.md | 2,134 | report | keep | code still points at it |
| archive/WIDGETS-AUDIT.md | 1,891 | report | **archived** |  |
| UX-SWEEP-P13.md | 843 | report | keep |  |
| POLISH-AUDIT.md | 1,188 | report | keep |  |

### Agents

| Doc | Words | Status | Verdict | Note |
| --- | --- | --- | --- | --- |
| ai/LIVING.md | 2,039 | current | keep | the one page for an AI; start here |
| ai/README.md | 556 | current | keep |  |
| ai/AGENTS.md | 1,441 | current | keep |  |
| ai/TOOLS.md | 4,863 | made by a script | keep |  |
| ai/WEBSITE.md | 4,448 | made by a script | keep |  |
| ai/APP.md | 3,312 | made by a script | keep |  |
| ai/MOTION.md | 1,267 | made by a script | keep |  |
| ANY-LLM.md | 4,220 | current | **update** | gets the no-terminal ways here |
| AI-HELPERS-AND-OVERSIGHT.md | 3,724 | being built | keep | waves 1 to 9 built; open items listed in it |
| AI-HELPERS-RESEARCH.md | 722 | report | keep |  |
| AI-CAN.md | 629 | built | keep |  |
| TAKE-IT.md | 641 | built | keep |  |
| CLAUDE-HOOKS.md | 1,626 | current | keep |  |
| TRIBE-AGENTS-SEAMLESS.md | 5,707 | being built | keep | waves 1 to 3 shipped |
| archive/SEAMLESS-PLAN.md | 3,217 | archived | **done** | An old plan, replaced; kept in the archive |
| OPEN-SPACE.md | 292 | current | **merge** | with OFFICE-SPACE.md: two docs for one office |
| OFFICE-SPACE.md | 3,073 | current | **merge** | with OPEN-SPACE.md |
| SHARED-COMPUTE.md | 275 | current | keep |  |

### Flint, the built-in helper

| Doc | Words | Status | Verdict | Note |
| --- | --- | --- | --- | --- |
| FLINT-TIERS.md | 5,411 | current | keep |  |
| FLINT-CAPABILITY.md | 1,181 | made by a script | keep |  |
| FLINT-MEANING.md | 911 | current | keep |  |
| FLINT-HONEST.md | 671 | built | keep |  |
| FLINT-CAMERA.md | 1,523 | built | keep |  |
| FLINT-RESEARCH.md | 2,670 | report | keep |  |
| FLINT-APP-KNOWLEDGE.md | 983 | report | keep |  |
| FLINT-CREATORS.md | 1,891 | being built | keep | a plan, nothing built |
| HOME-AND-FLINT-PANE.md | 1,749 | being built | keep |  |
| TELEGRAM.md | 594 | being built | keep | wave 0 built |
| archive/GROK-SCOPE.md | 1,151 | report | **archived** |  |
| SOLO.md | 834 | current | keep |  |
| VOICE-VIDEO.md | 1,412 | current | keep |  |
| DESK-PET-PLAN.md | 3,000 | being built | keep | wave 1 live |

### Where a tribe lives: this computer, the cloud, links

| Doc | Words | Status | Verdict | Note |
| --- | --- | --- | --- | --- |
| HOSTING.md | 941 | current | keep |  |
| CLOUD.md | 945 | current | **merge** | CLOUD, CLOUD-TRIBES and CLOUD-HOME-PC-LINK into one cloud doc |
| CLOUD-TRIBES.md | 1,365 | current | **merge** | see CLOUD.md |
| archive/CLOUD-HOME-PC-LINK.md | 900 | archived | **done** | Now part of CLOUD-TRIBES.md |
| CLOUD-FRONT-DOOR.md | 755 | built | keep |  |
| ONE-LINK-TRIBE.md | 3,392 | being built | keep |  |
| LIGHT-HOSTING.md | 2,196 | current | keep |  |
| ONLINE-MODES.md | 1,759 | current | **merge** | ONLINE-MODES, ONLINE-AND-SHARING and WHERE-IT-LIVES explain the same three places |
| archive/ONLINE-AND-SHARING.md | 817 | archived | **done** | Now part of ONLINE-MODES.md |
| archive/WHERE-IT-LIVES.md | 1,040 | archived | **done** | Now part of ONLINE-MODES.md |
| WHERE-IS-MY-STUFF.md | 696 | built | keep |  |
| DATA.md | 1,204 | current | keep |  |
| COPIES.md | 1,180 | current | keep |  |
| SESSION-LINKS.md | 2,760 | current | keep |  |
| TEST-LINK.md | 1,874 | current | keep |  |
| TRIBECODE-GUEST.md | 492 | current | keep |  |
| UPDATES.md | 2,063 | current | keep |  |
| WEB-AND-DESKTOP.md | 360 | current | keep |  |
| WINDOWS-SIGNING.md | 982 | being built | keep |  |
| DESKTOP-HOME-EASY-START.md | 994 | being built | keep |  |
| DEMO-TRIBE.md | 1,078 | current | keep |  |

### GitHub and versions

| Doc | Words | Status | Verdict | Note |
| --- | --- | --- | --- | --- |
| LIVING-REPO.md | 1,882 | current | keep |  |
| GITHUB-CONNECT.md | 1,219 | current | **merge** | GITHUB-CONNECT, GITHUB-AND-FOLDERS, GITHUB-COLLAB and GITHUB-WEB-SIGNIN into one GitHub doc |
| GITHUB-AND-FOLDERS.md | 1,065 | current | **merge** | see GITHUB-CONNECT.md |
| archive/GITHUB-COLLAB.md | 312 | archived | **done** | Now part of GITHUB-CONNECT.md |
| archive/GITHUB-WEB-SIGNIN.md | 611 | archived | **done** | Now part of GITHUB-CONNECT.md |
| GITHUB-MAILBOX.md | 612 | current | keep |  |
| archive/GITHUB-MAILBOX-RESEARCH.md | 1,478 | archived | **done** | Now part of GITHUB-MAILBOX.md |
| GITHUB-PLAIN-WORDS.md | 529 | built | keep |  |
| REVIEW-COPIES.md | 910 | built | keep |  |
| REQUESTS-RESEARCH.md | 784 | report | keep |  |
| PATH-AUDIT.md | 1,419 | report | keep |  |
| MERGE-FLOW.md | 470 | current | keep | how pull requests merge themselves |
| BATCH-TESTING.md | 650 | current | keep | how tests run in launch week |

### Signing in, people and roles

| Doc | Words | Status | Verdict | Note |
| --- | --- | --- | --- | --- |
| ACCOUNTS.md | 3,352 | current | keep |  |
| SIGN-IN.md | 1,040 | current | **merge** | SIGN-IN, SIGN-IN-ANOTHER-DEVICE and AUTH-PLAN into one sign-in doc |
| archive/SIGN-IN-ANOTHER-DEVICE.md | 1,155 | archived | **done** | Now part of SIGN-IN.md |
| archive/AUTH-PLAN.md | 609 | archived | **done** | An old plan, replaced; kept in the archive |
| SIGNUP-FLOWS.md | 2,560 | current | keep |  |
| TRIBE-ID-SAVED.md | 1,510 | being built | keep |  |
| ROLES-AND-PERMISSIONS.md | 3,356 | current | keep |  |
| NOTIFICATIONS.md | 1,024 | current | keep |  |
| archive/PRESENCE-SIDEBAR.md | 455 | built | **archived** |  |
| TRIBE-TYPE-RESEARCH.md | 586 | report | keep |  |
| archive/FIRST-RUN-WAYFINDING.md | 331 | built | **archived** |  |
| archive/SIMPLICITY-PASS-PEOPLE.md | 1,652 | report | **archived** |  |

### Messages, work and planning

| Doc | Words | Status | Verdict | Note |
| --- | --- | --- | --- | --- |
| PROJECTS.md | 1,486 | current | keep |  |
| DM-WINDOW-PLAN.md | 2,705 | built | keep |  |
| MESSAGES-ASSEMBLER.md | 771 | built | keep |  |
| archive/CHAT-HEADER-B.md | 291 | built | **archived** |  |
| SESSION-PANEL-PLAN.md | 499 | built | keep |  |
| CHAT-SENSING.md | 1,117 | current | keep |  |
| archive/CHAT-SENSING-RESEARCH.md | 895 | report | **archived** |  |
| SUGGESTIONS.md | 1,269 | current | keep |  |
| WORK-BOARD-PLAN.md | 1,994 | current | **merge** | WORK-BOARD-PLAN, WORK-BOARD-DASHBOARD and WORK-BACKEND into one work doc |
| archive/WORK-BOARD-DASHBOARD.md | 323 | archived | **done** | Now part of WORK-BOARD-PLAN.md |
| archive/WORK-BACKEND.md | 2,780 | archived | **done** | Now part of WORK-BOARD-PLAN.md |
| BOARD-RESEARCH.md | 712 | report | keep |  |
| COMPANY.md | 1,773 | current | keep |  |
| archive/SIMPLICITY-PASS-WORK.md | 1,290 | report | **archived** |  |
| LINK-READER.md | 1,535 | built | keep |  |
| CRAFTS.md | 592 | current | keep |  |
| EXPORT.md | 346 | current | keep |  |

### Making things: websites, apps, designs, games, motion

| Doc | Words | Status | Verdict | Note |
| --- | --- | --- | --- | --- |
| WEBSITE.md | 2,989 | current | keep |  |
| WEBSITE-GENERATOR.md | 1,829 | current | keep |  |
| SITE-CREATOR.md | 2,318 | current | keep |  |
| SITE-TEMPLATES.md | 3,006 | current | keep |  |
| SITE-3D.md | 604 | current | keep |  |
| archive/SITE-EDITOR-ASSESSMENT.md | 1,932 | report | **archived** |  |
| OPENPAGE-PORT.md | 1,319 | report | keep |  |
| APP-CREATOR.md | 2,189 | current | keep |  |
| APP-BUILDING.md | 5,429 | current | keep |  |
| EDITOR-PARITY.md | 3,671 | current | keep |  |
| EDITOR-UPGRADE.md | 1,365 | being built | keep |  |
| archive/CREATORS-VS-RIVALS.md | 1,257 | report | **archived** |  |
| MOTION-STUDIO.md | 1,301 | current | keep |  |
| GAME-STUDIO.md | 5,312 | being built | keep | research and plan |
| STUDIO-SCOPING.md | 8,038 | report | keep |  |
| ASSETS.md | 717 | current | **merge** | with ASSET-LIBRARY.md: two docs for one library |
| archive/ASSET-LIBRARY.md | 653 | archived | **done** | Now part of ASSETS.md |
| VIEWERS.md | 642 | current | keep |  |
| STARTERS.md | 1,611 | current | keep |  |
| BUILD-KIT.md | 284 | current | keep |  |
| archive/LIVE-PREVIEW.md | 710 | built | **archived** |  |
| PUBLISH.md | 1,666 | current | keep |  |
| SHARE-CLIPS.md | 876 | current | keep |  |
| WORKSHOP.md | 1,854 | current | keep |  |
| MARKETPLACE.md | 458 | current | keep |  |
| TRENDING.md | 360 | current | keep |  |
| archive/PASS3-AUDIT.md | 1,291 | report | **archived** |  |
| archive/PASS4-POLISH.md | 932 | report | **archived** |  |

### Phones

| Doc | Words | Status | Verdict | Note |
| --- | --- | --- | --- | --- |
| MOBILE.md | 1,183 | current | **merge** | MOBILE, MOBILE-COMPLETE, MOBILE-TRIBES and PHONE-HOSTING into one phones doc |
| MOBILE-COMPLETE.md | 1,215 | current | **merge** | see MOBILE.md |
| archive/MOBILE-TRIBES.md | 658 | archived | **done** | Now part of MOBILE.md |
| archive/PHONE-HOSTING.md | 588 | archived | **done** | Now part of MOBILE.md |
| PHONE-APP-MODE.md | 526 | current | keep |  |
| PHONE-JOIN-OFFER.md | 696 | built | keep |  |
| PHONE-REPORT.md | 204 | made by a script | keep |  |
| HOMESCREEN-PATH.md | 1,090 | current | keep |  |
| BROWSER-APP.md | 1,437 | current | keep |  |
| APP-STORE.md | 3,898 | being built | keep | first pieces built |
| LAUNCH-KIT.md | 1,033 | current | keep |  |
| REAL-DEVICE-CHECK.md | 651 | current | keep |  |

### Learning and help

| Doc | Words | Status | Verdict | Note |
| --- | --- | --- | --- | --- |
| LESSONS.md | 979 | current | **update** | its table of tracks gets the two new lessons here |
| LEARN-ASSESSMENT.md | 1,417 | report | keep |  |
| HELP-NEXT.md | 550 | current | keep |  |
| USER-JOURNEY.md | 3,001 | report | **update** | its status still says nothing is built; items 2 to 7 are |

### Testing, tools and releases

| Doc | Words | Status | Verdict | Note |
| --- | --- | --- | --- | --- |
| DEV-TOOLS.md | 1,960 | current | keep |  |
| EXPLORER.md | 2,050 | current | keep |  |
| EXPLORE-REPORT.md | 2,967 | made by a script | keep |  |
| TEST-REPORT.md | 417 | made by a script | **update** | made on 2026-11-07; run it again or drop it |
| TRUTH-TEST.md | 86 | made by a script | keep |  |
| COMMS-SMOKE.md | 1,621 | current | keep |  |
| CLAIMS.md | 3,990 | current | **update** | its own status says recheck for v0.53 |
| LOOPS-REPORT.md | 1,222 | report | keep |  |
| NIGHTLY-UPGRADE.md | 586 | current | keep |  |
| LAUNCH.md | 1,398 | current | keep |  |
| BETA-KIT.md | 761 | current | keep |  |
| PREMIUM.md | 1,571 | current | keep |  |
| REVIEWS.md | 263 | current | keep |  |

### Reviews and reports, by date

| Doc | Words | Status | Verdict | Note |
| --- | --- | --- | --- | --- |
| archive/RESEARCH-2026-11.md | 1,649 | report | **archived** |  |
| REVIEW-2026-11-11.md | 1,249 | report | keep | code still points at it |
| REVIEW-2026-11-12.md | 1,407 | report | keep | code still points at it |
| APP-AUDIT-2026-11-13.md | 5,150 | report | keep | code still points at it |
| archive/CLEANUP-REPORT.md | 638 | report | **archived** |  |
| archive/REPO-CLEANUP.md | 1,342 | report | **archived** |  |
| archive/board-tab-icons.md | 121 | built | **archived** |  |
| milestones/2026-11-07-explorer.md | 1,438 | report | keep | its pictures sit beside it |
| archive/README.md | 148 | current | keep |  |
| archive/EASY-EVERYTHING.md | 744 | report | keep |  |
| archive/FEATURE-ASSESSMENT-SHIP-FLOW.md | 843 | report | keep |  |
| archive/FEATURE_SPEC.md | 1,748 | report | keep |  |
| archive/NEXT-PHASE.md | 1,221 | report | keep |  |
| archive/PHONE-APPS.md | 744 | report | keep |  |

## The Guide, page by page

Words are counted the plain way; the Guide's own test counts a few more and stops a page at 480.

| Page | Title | Words | Verdict | Note |
| --- | --- | --- | --- | --- |
| 01-start-here.md | Start here | 430 | keep |  |
| 02-projects-and-invites.md | Make a project and invite friends | 403 | keep |  |
| 03-connect-claude-code.md | Invite your agent | 477 | **update** | titled "Invite your agent" but named connect-claude-code; full, so the no-terminal ways have one line each. Split into "Bring your AI" and "By hand" |
| 04-working-together.md | Working together | 471 | keep |  |
| 05-repos-versions-pushing.md | Your code, versions and GitHub | 473 | keep | got "Get a copy on your computer" in wave 6 |
| 06-phones.md | Phones | 389 | keep |  |
| 07-hosting.md | The tribe's computer and sharing | 470 | keep |  |
| 08-agents-and-office.md | Agents and the Office | 479 | **update** | full; Changes has only its name in the list of tabs. Split the Office out |
| 09-troubleshooting.md | Troubleshooting | 465 | keep |  |
| 10-company-mode.md | Run it as a company | 439 | keep |  |
| 11-money-and-autopilot.md | Money and autopilot | 327 | keep |  |
| 12-work-and-hiring.md | Work: gigs, hiring, time and compute | 309 | keep |  |
| 13-academy-legal-offload.md | Academy, Legal and Offload | 291 | keep |  |
| 14-marketplace.md | The Marketplace | 217 | keep |  |
| 15-modes-and-recommendations.md | Your experience: modes and the Next step | 301 | keep |  |
| 16-launch-kit.md | The Launch kit | 478 | keep | full |
| 17-motion-studio.md | Motion graphics | 402 | keep |  |
| 18-on-your-phone.md | Put it on your phone | 461 | keep |  |
| 19-words-you-will-meet.md | Words you'll meet: code and GitHub | 445 | keep | got the GitHub words from the other thread |
| 20-more-words.md | Words you'll meet: AI and the internet | 430 | keep |  |
| p-ai-basics.md | Use agents: Basics | 429 | **update** | done here: the connect step says Tell your AI and no terminal |
| p-ai-practice.md | Use agents: In practice | 390 | **update** | done here: review points at Changes |
| p-ai-production.md | Use agents: Production | 380 | keep |  |
| p-app-basics.md | Make an app: Basics | 430 | keep |  |
| p-app-practice.md | Make an app: In practice | 355 | keep |  |
| p-app-production.md | Make an app: Production | 472 | keep |  |
| p-company-basics.md | Run it as a company: Basics | 248 | keep |  |
| p-company-practice.md | Run it as a company: In practice | 272 | keep |  |
| p-company-production.md | Run it as a company: Production | 363 | keep |  |
| p-friends-basics.md | Work with friends: Basics | 253 | keep |  |
| p-friends-practice.md | Work with friends: In practice | 278 | keep |  |
| p-friends-production.md | Work with friends: Production | 344 | keep |  |
| p-game-basics.md | Make a game: Basics | 274 | keep |  |
| p-game-practice.md | Make a game: In practice | 390 | keep |  |
| p-game-production.md | Make a game: Production | 464 | keep |  |
| p-website-basics.md | Make a website: Basics | 284 | keep |  |
| p-website-practice.md | Make a website: In practice | 474 | keep |  |
| p-website-production.md | Make a website: Production | 417 | keep |  |

## Quick guides and lessons

- 65 quick guides in 10 groups (Start, Friends, agents, Make things, Put it online, Stay safe, Talk, Plan the work, Make it yours, Fix a problem). Two were behind and are updated here. The group "Agents" has four cards; "Make things" has seventeen, eight of them about the website designer.
- 7 lessons: Your first website (9), Your first phone app (8), Build it together (5), Take it online (6), Power tools (16), GitHub in plain words (6), Your AI in the tribe (6).
- Nothing teaches GitHub for a member on their own computer yet (wave 6: Get a copy, Start my own line, Ask to bring it in). It has a Guide paragraph and no quick guide. Worth one card.
