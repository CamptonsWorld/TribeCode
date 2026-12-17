# Why the app seemed to jump between versions (Dec 17 2026)

Campton saw TribeCode "glitching, jumping and jumbling between different versions of the app". Four causes, and what each got:

| Cause | What you saw | Fix |
|---|---|---|
| The Test look came on late | Every launch painted the classic screen, then switched to the new look a moment later (once the tribe said hello). Two different-looking apps in one second. | `app/ui/selfheal.js` (the first script) puts `html.session-tribe` on before anything paints, from the answer `session.js` saved last time for that tribe (`tribecode.lookStart:<base>`). `session.js` still corrects it on hello. Test: `app/test/e2e_look_noflash.py` (fails before, passes after). |
| Three places, three versions | The desktop app was v0.54.1, the browser (tribecode.org) follows main, and TribeCode Cloud tribes ran relay code from before PRs 120 and 121. Moving between them changed the app under you. | Release v0.55.0 (desktop catches up to main) and run the Relay workflow on main (Cloud catches up). |
| Clicking a tribe pulled you to Messages | A tribe clicked on Home right after launch was pulled over to Messages. | Already fixed by PR 91 (on main, ships in v0.55.0). |
| Old cached files | A cached old script beside a new page. | Already handled: `app/ui/sw.js` is network first for all app code and drops the old version's files when the page version or build changes. `CACHE` bumped for this release. |

Cloud keeps up by itself (Campton chose this on 2026-12-17): every merge that changes something the Cloud image holds (server, app/ui, templates, docs/guide, the relay) starts the Relay workflow on main. `automerge.yml` asks for it after its own merges (they start no push workflows), and `relay.yml` also runs on a person's push to main. The relay tests run first and Cloud updates only if they pass. A deploy on main is never cancelled halfway, and a Docker Hub refusal gets two more tries five minutes apart.
