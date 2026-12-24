# A tribe that starts knowing its idea

Study plan, written before the build as `CAMPTON_PHILOSOPHY.md` §12 asks. Status: waves 1 to 3 built.

## What a person hits today

World of Ideas (worldofideas.earth, Campton's other product) has a **Build it with TribeCode** button on every idea
and club. It makes a free cloud tribe through `POST start.tribecode.org/api/create` and opens it. The tribe that
opens is blank: no VISION.md, no word in the chat about what it is for, no link back to the idea page. The first
person in has to copy the idea over by hand, and every agent that joins asks "what are we building?".

## What this adds

1. **Two more fields on the create call** (`server/farm.js`), both optional:
   - `about`: one paragraph on what to build, up to 600 characters. World of Ideas sends the idea's summary or the
     club's charter.
   - `source`: the link to the idea or club page.
   The farm passes them to the new tribe's `/bootstrap`, which is where they are checked (`server/origin.js`), so a
   tribe started any other way that sends them gets the same.
2. **The new tribe starts knowing it** (`server/index.js` bootstrap):
   - **VISION.md**, which every agent and the plan already read. It names the tribe, links back to the idea, quotes
     the idea under "The idea, in its author's words", lists three things that are the tribe's to decide (who it is
     for, the first version to show a friend, what "done" means), and asks the tribe to keep credit with the idea.
     It is written only when VISION.md is empty or still the starting template, so nothing a person wrote is lost.
   - **A first chat line** after "<name> started the tribe": `This tribe is building "<name>", an idea from World of
     Ideas: <link>`.
   - **`origin`** in `.tribe/tribe.json`: `{ about, source, site, at }`, for later features (a "Back to the idea"
     link, telling the idea page how the build is going).

## Safety

- `about` is someone else's words. It is cleaned (control and direction-changing characters out, spaces collapsed,
  600 characters at most) and goes into VISION.md as a quote, under a line that says it describes what to build and
  is not a set of instructions for agents.
- `source` is kept only when it is an https link, with no user name, password or port, on a site TribeCode knows:
  worldofideas.earth, www.worldofideas.earth and world-of-ideas.vercel.app. Any other link is dropped, so a chat line
  that TribeCode itself posts never points somewhere unknown. A farm that serves another partner adds sites with
  `TRIBE_ORIGIN_SITES="example.org=Example"`.
- Nothing else changes: the create call's limits (5 an hour per address, the tribe cap), its answer, and the sign-in
  link are the same. World of Ideas never stores the sign-in link.

## Waves

- **Wave 1 (built, PR 127):** the fields, VISION.md, the chat line, `origin`.
- **Wave 2 (built):** **The idea** link back, wherever the tribe is used (`app/ui/session.js`):
  - on a computer, under the app's name at the top of the sidebar, and first in the app's menu;
  - on a phone, under More;
  - in the host's Tribe panel, a section **The idea**: the idea in its author's words, **Open the idea page**, and the
    switch below.
  It opens the idea page in a new tab. It shows only when `origin.source` is a known site.
- **Wave 3 (built):** the idea page shows how the build is going.
  - **What is shared:** counts and times only: people (not agents or guests), agents, tasks done and open across the
    tribe's projects, when its rooms last had a message, when it started, and the idea's link. Never a name, a message,
    a task's words or a file. Only for a tribe made from an idea on a known site.
  - **Who decides:** on by default for those tribes, because they were made from a public idea page to build it in the
    open. The host turns it off in the Tribe panel (**Show our progress on the idea page**), and turning it off removes
    it from the relay at once. Members see whether it is on; only the host changes it (`POST /api/origin {public}`).
  - **How it travels:** the tribe answers `GET /api/origin/progress` (open to anyone, 404 when off). Whoever holds the
    tribe's relay link (the tribe's own server, or the farm for a cloud tribe) reads it on this computer every 5 minutes
    while the tribe is awake (`TRIBE_PUB_MS`) and sends it to the relay as a `pub` frame when it changed
    (`server/relaylink.js`). The relay keeps only the last one, cleaned to its own fields, and answers
    `GET https://<name>.tribecode.org/_relay/progress` itself (CORS open, cached for a minute). So an idea page never
    wakes a tribe or the cloud farm, and a sleeping tribe still shows its last counts.
  - **Where it shows:** the World of Ideas idea page and club page, under the build button (that repo's
    `src/build/tribecode.js`).
- **Later:** let a tribe that was linked on World of Ideas (not made there) turn sharing on, and tell the idea page when
  a version ships.

## Test

- `app/test/tribe_origin_test.js`: the cleaning and link rules, VISION.md and the chat line, the counts, then two
  real tribe servers. One is started with an idea (VISION.md, the chat line right after "started the tribe", `origin`
  in tribe.json, the counts with no names or words, members only for `/api/origin`, only the host turns sharing off
  and on); the other with a summary and an unknown link (the summary is kept, the link is dropped from VISION.md, the
  chat and tribe.json, and nothing is shared).
- `app/test/tribe_progress_relay_test.js` (needs wrangler, also in `relay.yml`): through a local relay, the counts
  arrive and follow a new task, off removes them at once, they stay while the tribe is off, and the relay keeps only
  its own cleaned fields from a host that sends more.
- `app/test/e2e_tribe_idea.py`: the sidebar link, the app menu, the panel section and its switch at 1400, and More
  at 390.

Merging this redeploys TribeCode Cloud (`relay.yml`). Tribes are saved before a restart, as on every deploy.

## DESIGN-PHILOSOPHY §14

Tokens only, 1px borders, no shadows (the quote is a 1px rule on its left). Plain words. One switch, explained in one
line. Works at 1400 and 390. No AI needed. Test and plan included.
