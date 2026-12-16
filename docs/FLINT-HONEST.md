# Flint says "I don't know": study plan

Status: built   ·   Owner thread: TribeCode project, "Build the user journey fixes"

## The ask

Campton, 2026-12-16, asked to understand "the limits of Flint if he isn't already rounded out and programmed", then
said of the list in docs/USER-JOURNEY.md: "Do everything you suggest next." This is item 4: a confidence line, the ways
to get a brain, a glossary he knows by heart, and "Ask your AI" hand-off.

## What it's for

Flint is the one helper every person has, and most people meet him with no AI behind him. He can be limited and still
be trusted, as long as he never makes something up. A wrong answer said with confidence costs more than "I don't know".

## What was wrong (walked on main, 2026-12-16, no AI set up)

| Asked | Got |
|---|---|
| how do I connect GitHub? | the experience-modes table |
| what is a pull request? | "How do I add pull to refresh?" |
| fix the bug in my code | "Did you mean this? new task: fix the jump bug" (a sample phrase) |
| why is the sky blue? | "One of these? how do i invite a friend · make the title blue · …" |
| what is quantum computing? | a section about the tribe's computer |

The honest pieces already existed: the "This one needs an AI" card (`app/ui/aiboost.js`) and the Guide answers. The
wrong answers came from four loose spots before them.

## What changed

1. **A glossary he reads from** (`docs/guide/19-words-you-will-meet.md`, `20-more-words.md`): GitHub, repository,
   commit, push and pull, pull request, branch, merge and conflict; deploying, host and server, tunnel, terminal, MCP,
   model and agent, API key and token, open source. Each is one short section headed with the question, says the word
   in one breath and then what TribeCode calls it. They are Guide pages, so people can read them too, and Flint's two
   searches (the Guide in the browser, `server/flintkb.js` on the tribe's computer) find them with no new code.
   Guide page 5's first section is now "Connect GitHub once", with the one-click steps the app has today.
2. **The Guide search needs most of the question** (`app/ui/flint.js` `guideSearch`): at least 60% of the question's
   own words must be on the page, and a section whose heading asks the same thing wins a tie.
3. **The docs answer needs half of the question** (`app/ui/flintlocal.js` `kbAnswer`): half of the real words, up
   from a third.
4. **No guessing at a nearby command** (`flintlocal.js`): an ask that needs an AI (code, long writing, pictures)
   goes to the honest card before "Did you mean". A question the docs could not answer, with no command close to it,
   is not turned into chips.
5. **"I don't know that one by heart, and I won't guess"** (`flint.js` `dontKnow`): for a question with no answer.
   Buttons: Give Flint a brain, Connect your AI, Search the Guide. No "Add it as a task".
6. **Ask your AI**: when the person's own AI helper is in the tribe, the first button is "Ask <its name>". It posts
   the question to #general with its @name, which is where a linked AI listens, and says it answers when it is awake.

## What he still can't do with no AI

Read or reason about the person's code, write freely, or answer "why" beyond the Guide. He now says so at the moment
it matters. His held-out score for understanding commands (docs/FLINT-CAPABILITY.md) is unchanged by this work.

## Tests

`app/test/e2e_flint_honest.py`: the five rows above, the glossary words, a typo of a known command still working, and
the hand-off with an AI helper in the tribe. Unchanged and passing: `flint_eval_test` (2370/2396), `flint_nlu_test`,
`flintkb_test`, `flint_meaning_test`, `flint_local_test`, `e2e_flint_unify`, `e2e_flint_pane`, `e2e_help_next`,
`e2e_guide` (every Guide page under 480 words, so the glossary is two pages).

## DESIGN-PHILOSOPHY §14

Plain words, no jargon left unexplained. No new screens or styles. Works with no AI, which is the point. Test and plan
included.
