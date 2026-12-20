# A tribe that starts knowing its idea

Study plan, written before the build as `CAMPTON_PHILOSOPHY.md` §12 asks. Status: built (this pull request).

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

- **Wave 1 (this change):** the fields, VISION.md, the chat line, `origin`.
- **Wave 2:** a "Back to the idea" link in the tribe's top bar when `origin.source` is set.
- **Wave 3:** the tribe tells the idea page how the build is going (a public status the idea page can read), once
  World of Ideas has a place to show it.

## Test

`app/test/tribe_origin_test.js`: the cleaning and link rules, VISION.md and the chat line, then two real tribe
servers. One is started with an idea (VISION.md, the chat line right after "started the tribe", `origin` in
tribe.json); the other with a summary and an unknown link (the summary is kept, the link is dropped from VISION.md,
the chat and tribe.json).

Merging this redeploys TribeCode Cloud (`relay.yml`). Tribes are saved before a restart, as on every deploy.

## DESIGN-PHILOSOPHY §14

No UI changes. Plain words in VISION.md and the chat line. No AI needed. Test and plan included.
