# Flint core

A small game engine made for playing and building with friends, offered in TribeCode as a starter. "Flint core" is the
engine; Flint is still the helper you talk to. Written 2026-12-24.

## What it adds

In a game or 3D project, **I'm the engineer** offers **Flint core**. **Make the starter** then copies
`templates/starter-flint`: a 3D meadow where players collect gems and reach a light. The whole engine comes along in the
project's `flint/` folder, about 400 KB with nothing to install. Projects that pick something else get what they got before.

| Piece | Where |
|---|---|
| The pick, and which starter and kit it brings | `server/setup.js` (`ENGINES`, `PICKED`, `stackOf`) |
| The build kit "Flint game" and the rules agents get | `templates/buildkit.json` (`flint-game`), `server/buildkit.js` (`chosen`, `how`) |
| The game | `templates/starter-flint`: `game.json`, `prefabs/`, `levels/`, `rules/`, `AGENTS.md`, `LANES.json` |
| The engine | `templates/starter-flint/flint` (`src/` runs in the page, `node/` holds the tools) |
| The test | `app/test/flint_core_starter_live_test.js` |

Until a starter is made, the build kit follows the pick. After that it follows the starter that is there.

## Making a game

Run these in the project's folder. Node 20 or newer is all it takes.

    node flint/node/cli.mjs guide          every part, model, colour, sound and rule word on one page
    node flint/node/cli.mjs check --play   check the game and let the tester play it to the end
    node flint/node/cli.mjs look           draw a picture of it without a screen
    node flint/node/cli.mjs serve          play it with friends; a saved file changes the game while they play
    node flint/node/cli.mjs history        what changed; `undo` takes the last change back
    node flint/node/cli.mjs pins           notes that players left
    node flint/node/cli.mjs build          one HTML file to share, about 150 KB
    node flint/node/cli.mjs mcp            the same as tools for an AI agent

A file with a mistake is refused, and the game goes on as it was.

## Playing together

- The ordinary preview shows the folder: one player, or two on one keyboard.
- For everyone in one world, the host runs `node flint/node/cli.mjs serve --port 5190` in the project and sets the preview's
  port to 5190. The preview link then brings everybody into the same room. TribeCode's preview already carries the WebSocket.
- A tribe in TribeCode Cloud can't do that: it doesn't run a project's programs and its preview has no port. It gets the
  ordinary preview.
- A published play link has no room, so it is for one player, or two on one keyboard.

## How it works

- **Exact simulation.** `src/sim.js` moves the game on 60 times a second. Only button presses travel; every player computes the
  same game and the room compares the copies. So a rule may only remember things in `w.vars` or on a thing, and take chance
  only from `w.rand` and `w.pick`.
- **The room.** `src/room.js` keeps the clock and the players. `node/serve.mjs` hosts it over WebSocket.
- **The picture.** Its own WebGL2 renderer, `src/draw.js` and `src/gl.js`.

## Safety

- Rules in `rules/*.js` are ordinary code. In the page the preview's sandbox holds them. `serve` and `check` also run them on the
  computer that starts them, like any project script. The check catches mistakes, not bad intent, so read a stranger's
  rules before you run them.
- `serve` listens on this computer only unless it is given a `--host`. It prints two links. Share the first; the second has a
  key that can change the game, and so its rules.
- Names and notes from players are untrusted text. The build kit and `AGENTS.md` tell agents so.
- A project's name and gist are made safe for HTML and JSON when a starter is filled in (`esc` in `server/setup.js`).

## Limits

The engine draws its own shapes and can't load `.glb` models yet. Up to four players by default (`players.max` in `game.json`).

## Next

1. A "Play together" button that starts the room and sets the preview's port.
2. A room on TribeCode's relay, so published links are multiplayer. `src/room.js` doesn't need Node.
3. Players' notes on the Work board's Bugs lane, and the lanes in `LANES.json` shown in the project ([GAME-STUDIO.md](GAME-STUDIO.md)).
4. `.glb` models.

## Updating the engine

Don't edit `templates/starter-flint/flint/` here: the next update would remove the change. Its source is kept in the owner's
engine repo (this copy: commit `c85643e`), whose `tribecode-starter` command writes the whole `templates/starter-flint` folder.
Leave out the `.gitignore` it writes, then run the test above.
