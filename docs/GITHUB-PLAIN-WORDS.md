# GitHub in plain words: study plan

Status: built   ·   Owner thread: TribeCode project, "Build the user journey fixes"

## The ask

Campton, 2026-12-16, after reading docs/USER-JOURNEY.md: "Do everything you suggest next. For me. With updates along
the way". This plan is item 7 of that list: a two-minute lesson that maps each app word to the GitHub word, and the
same words as hover notes on the History and Backup screens.

## What it's for

TribeCode hides GitHub's jargon on purpose: saved versions, Send my changes, Get the latest. That gets a beginner
started. It also leaves them stuck the first time they open github.com and see commit, push, pull request and branch
with no bridge back to the words they know. The bridge is small: six pairs of words.

## What was there

- The Guide page "Your code, versions and GitHub", and since item 4 two glossary pages Flint reads by heart
  (docs/FLINT-HONEST.md).
- Lessons (`app/ui/lessons.js`, tracks in `templates/quickguides.json`): five tracks, each step with a "Show me" that
  opens the real place. The app, Flint and the website's Learn page all read the same file.
- History (`versions.js`), Backup on GitHub (`ghconnect.js`) and Suggested changes (`changes.js`) use only the plain
  words.

## What this adds

- A sixth lesson, **GitHub in plain words** (`github-words`), six steps, about two minutes. Each step is one pair
  and "Show me" opens the place where it happens:

  | In TribeCode | On GitHub | Show me opens |
  |---|---|---|
  | Your project | repository (repo) | the project's home |
  | A saved version | commit | History |
  | Sending your changes | push | Backup on GitHub |
  | Getting the latest | pull | Backup on GitHub |
  | The main version | the main branch | History |
  | A change waiting for an OK | pull request (PR); saying yes is a merge | Suggested changes |

  Flint starts it for "teach me github", "github lesson" or "explain github to me". The website's Learn page lists it
  with the other lessons, in all seven languages.
- `app/ui/ghwords.js` + `ghwords.css` (`window.TribeGhWords`): a small quiet tag, for example "GitHub: commit", with
  the full sentence as its hover note. Pressing it starts the lesson on that step. It sits on History (commit),
  Backup on GitHub (push, pull) and Suggested changes (pull request). It shows in Intermediate and Advanced mode and
  is hidden in Beginner mode (`data-mode-min`), so a beginner's screen does not change.
- The lessons test let no step say "repo" or "merge" (plain words only). This one lesson is the exception, because
  those words are what it teaches.
- Guide: the words page links to LIVING.md, the same rules an AI helper reads (docs/ai/LIVING.md).

## What it leaves alone

No label in the app changes. Nothing on the server changes.

## Check

`app/test/e2e_github_words.py`: the lesson is in the app with six steps and each "Show me" has a place to open; Flint
starts it; the tags show on History in Intermediate mode with their hover notes, are hidden in Beginner mode, and
pressing one starts the lesson on its step; 390px. `e2e_lessons.py` knows the sixth lesson.
