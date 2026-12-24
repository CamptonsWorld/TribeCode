# Small journey fixes

Item 11 of [USER-JOURNEY.md](USER-JOURNEY.md), the last one. Study plan first, per CAMPTON_PHILOSOPHY.md §12.

## 1. Skip leaves the welcome

**Problem.** In the first-visit welcome (`app/ui/welcome.js`), Skip on any card but the last jumped to the last card
("How do you want to see it?") and needed a second Skip to leave. A person who presses Skip has said they do not
want the welcome.

**Fix.** Skip closes the welcome from any card, the same as Esc already does. The last card is still reached with
Next, and its four choices are unchanged. Nothing else about the welcome changes.

## 2. A game's next things are game things

**Problem.** After a first sketch, the suggested next things come from two places, and both could miss for a game:

- `TribeFirstMake.tasks` (`app/ui/firstmake.js`), used by Flint's "Do this next" and by the dashboard's suggested
  tasks. It knew websites and apps. A game was treated as an app, so a sentence that also named a subject got an
  app's list lines: "Let members add a member", "Replace the sample members with your own". A game has no sample
  list to replace.
- The project's idea cards in browser-only mode (`senseMock` in `app/ui/offline.js`). Every game got the same five
  cards, among them "Coyote time and jump buffering" and "Checkpoints" (platformer tips) and a cozy palette, even
  for a snake game. The server (`server/sense.js`) already picks these by what the words say.

**Fix.**

- `tasks()` knows a game: the sentence says game (or platformer, arcade, puzzle and the like) and does not say app,
  tracker or website. A game keeps the tasks for features it named (a leaderboard), then gets three that fit any
  game: play it once and note what feels off, decide what makes the score go up, add a title screen with the
  controls. "Show it to your friends" stays. The subject's app lines are left out.
- `senseMock` picks a game's cards the way the server does: platformer cards only for a platformer, cozy cards only
  for a cozy game, and the general game cards (a title screen, some juice, a pause menu, the arcade palette) for
  any game.

## 3. "Say hello" after connecting an AI

Already built by the agents work: the invite sheet checks that a connected agent answers. Nothing to do here.

## Tests

- `app/test/e2e_small_journey_fixes.py`: Skip on the first card closes the welcome and it does not come back on
  reload; Next still walks to the last card; a snake game's idea cards in browser-only mode have no platformer
  or cozy card, and a cozy platformer still gets them.
- `app/test/firstmake_test.js`: a game's tasks (a snake game, a quiz game for a class, a game with a leaderboard),
  and an app's and a website's tasks unchanged.
- `app/test/e2e_welcome.py` and `app/test/e2e_tribe_flow.py` pressed Skip to reach the last card; they now use Next
  or the last card directly.
