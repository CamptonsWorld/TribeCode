# Live preview and tribe-first setup (feat/live-preview)

Study plan and handoff for Campton's asks of 2026-12-04, all on branch `claude/project-thread-qmyngi`.

## What Campton asked

1. "The preview for TribeCode should be a live preview." The Website card on a project's Dashboard was a static mock.
2. "Have the initial app / site setup and where it is be AFTER the user creates the instant tribe effortlessly."
3. "These too": the tiles in the All / Docs / Sheets gallery should be live.
4. "Remove this and just bundle it with TribeCode download anyway": the "Give Flint a local brain" prompt.
5. "This shouldn't be so red": the Flint side panel's pink bars.
6. From the review video: the Design Studio should open on what was made from the vision, and "Tarot Card Reader" should
   not turn into a plumber site. Items 1 (cut "What kind of group?") and 3 (cut the footer links) of the review list ride along
   because they touch the same lines of `tribenew.js`.

## What was built

| Ask | Where | How |
| --- | --- | --- |
| Live preview | `app/ui/dashband.js`, `dashband.css` | The band is always live: a sandboxed iframe of the running app, the designer's site (rendered in place) or the App Creator app, scaled to fit (1280px desktop, 390x800 phone). The cached picture shows until the frame loads, then fades out. A redraw of the same thing carries the live frame over (no flash). "Live ·" in the foot strip says so. A click opens it. |
| Gallery tiles | `filesview.js` (`thumb.site`), `filegrid.js`, `hub.js` | A site tile renders the site itself (designer config exported to HTML, or the built site's preview URL); the mock is only the fallback. |
| Tribe first | `app/ui/tribenew.js`, `tribenew.css` | A new tribe's first step is only its name and icon (no vision box, no group-type chips, no footer links, no More options). Create makes it at once in the recommended place. Then step 4, "What are you making?", takes the vision sentence and shows where the tribe lives, with Skip. Then the invite step. The kind of group moved to How we decide (`TribeGroupStyle`). Choosing a place stays available: `TribeNew.open({ name, where })`. |
| Flint bundled | `server/flintmodel.js`, `scripts/fetch-flint-model.js`, `scripts/build-sidecar.js`, `app/ui/flintmodel.js`, `flintsetup.js` | `build-sidecar.js` fetches potion-base-8M into `app/ui/flint-model/` (git-ignored) before the app is built, so the installed app ships it. The server serves it from there (`bundled: true`), and the browser installs it quietly from its own host. A git checkout fetches it once in the background. No banner, no Getting started row, no chat re-offer; Settings › Plan & AI keeps the card. |
| Calm Flint panel | `flintdash.css` | No coloured left bars: 1px neutral borders, muted emoji, quiet "Do this" button. |
| Studio on what was made | `designflow.js`, `designflow.css`, `dashband.js` (`mountStudio`) | In a project the Design Studio shows the live band above "Make something new". |
| Vision, not plumber | `firstlook.js`, `firstmake.js` | An unsure business sentence picks the plain landing page, and a sentence with no known domain gets honest placeholder copy built from its own words (`GENERIC`). |

## Tests

New: `app/test/e2e_flint_bundled.py` (in `npm test`). Updated for the new flow: e2e_vision_create, e2e_real_tribe,
e2e_setup_flow2, e2e_tribe_flow, e2e_create_join_flow, e2e_tribe_type, e2e_flint_setup, e2e_dash_preview,
e2e_living_preview, and the tests that opened More options (they now use `TribeNew.open({ name, where })`).

Run in the cloud on 2026-12-04: create_join_flow, real_tribe, setup_flow2, tribe_type, tribe_folder, design_flow,
flint_local_model, flint_bundled, flint_setup, flint_dashboard, audit_fixes, files_local, github_setup, cloud_home,
signup, signup_nudge and invite_one pass; firstlook_test and firstmake_test pass.

Failing the same way on main before this change (not caused by it): e2e_tribe_flow (#share-card stays hidden after
the invite sheet), e2e_dash_layout (1440 panel side by side), e2e_dash_preview (the ⋯ button is not visible),
e2e_living_preview (device tribe tabs), e2e_polish_wave, e2e_setup_local, e2e_fleet, e2e_fresh_open,
e2e_vision_create (#pj-bio). e2e_studios and e2e_idea_preview don't launch Chrome in the cloud. They need a PC run.

## Still open

- The 30 MB model is fetched at build time from huggingface.co; a release build needs that host reachable (it retries,
  and the build carries on without the model, falling back to the old download from Settings).
- A tribe made on a phone keeps the 8 MB model as a manual download from Settings.
