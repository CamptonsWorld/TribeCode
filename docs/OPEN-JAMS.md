# Open game jams between tribes

Study plan, written with the build as `CAMPTON_PHILOSOPHY.md` §12 asks. Status: built.

## What a person hits today

A jam (theme, timer, voting) stayed inside one tribe. Two friend groups could not compete, a school club could not take in
another school, and a finished game was seen only by the people who already knew about it.

## What this adds

- **Start a jam** asks **Who can enter**: only this tribe, or any tribe. An open jam gets a page at `<tribe>.tribecode.org/jam`:
  the theme, the rules, the time left and every game with **Play**. Anyone can look. It lets nobody into the tribe.
- **Enter another tribe's jam** (Jam board, or Search): paste the link. Everyone in the tribe then sees the countdown, and
  **Join the jam** and **Submit this project** work as always.
- **Start a tribe and enter** on the page makes a free cloud tribe that is already in the jam.
- When time is up **each tribe is one vote**: the game most of its people picked, never its own. Only tribes with a game in
  the jam vote. Nobody sees the count until it is over, and the order on the page changes at each visit while voting is open.
- The tribe that runs it can end it early, take a tribe out, or call it off.

## Choices

- **No list of all jams.** A list would need somebody to look after it (names, spam, children). The link is the invitation.
- **One vote for each tribe, not each person.** The relay can check that a tribe is who it says; it can't check people. Someone
  could still make tribes to vote with, but each needs a published game in the jam, and the host can take it out.
- **A tie inside a tribe** goes to the game that got there first.
- **Five games from one tribe, 300 in a jam.** A jam is at most 72 hours, plus 72 for votes.
- **Words from another tribe are plain text** in chat and on the board, and they are not put in the files agents read
  (`VISION.md` gets the link to the rules, not the rules).
- The tribe's address name and the names of the people who publish are on the page. Both are on play links already.

## How it works

- The jam lives in the relay object of the tribe that runs it (`relay/src/jam.mjs`), so the page needs no computer to be on and wakes no cloud tribe. `/jam.json` is the same for programs.
- Each tribe tells the relay its own part over its signed-in link (`GET /api/jam/shelf`, `server/relaylink.js`): the jam it
  runs, and which of its play links are in whose jam, with its vote. One frame replaces the last, so a lost one mends itself.
- The tribe's own relay object passes that on under the tribe's name, with titles from the play links it keeps. So a tribe
  can only enter what it published. A game that is unpublished leaves the page until the jam is over; after that its card stays and Play says it is not published.
- A game that arrives up to 3 minutes late still counts, because its files may be on their way.
- Tribes read `jam.json` once a minute while a jam is on, and when somebody looks (`server/jam.js`).

## Left for later

- Prizes, judges, teams made of two tribes, a list of jams.

## Test

`app/test/open_jam_live_test.js`: three tribes (one made in the cloud from the page), a tribe that lies, voting, the end with
every computer off, and the board on a computer and a phone. `app/test/e2e_jam.py`: jams inside one tribe.
