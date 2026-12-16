# "What your AI can do here": study plan

Status: built   ·   Owner thread: TribeCode project, "Build the user journey fixes"

## The ask

Campton, 2026-12-16, after reading docs/USER-JOURNEY.md: "Do everything you suggest next. For me. With updates along
the way". This plan is item 5 of that list: a "What your AI can do here" card after the AI joins and on its profile,
and a plain awake or asleep state.

## What it's for

A person who links their AI should know, in one look, what it can now do for them and whether it is listening. Today
a linked AI has 176 tools and the app never says so in plain words. The only description is about limits (the three
choices in the invite sheet). People also can't tell why their AI is quiet: it only works while its own app is open.

## What was there

- `server/inviteagent.js`: six switches (`chat, docs, tasks, files, website, approvals`) and three presets. `GET
  /api/invite-agent` lists the caller's own helpers with `scopes`, `online`, `paused`, `joined`.
- Every member row an app already has (`TribeClient.state().members`) carries `online`, `since` (last seen),
  `paused`, `ownerName` and `agentKind` for an AI.
- The Agent profile sheet (`app/ui/agentprof.js`): name, picture, bio, where it speaks. Nothing on what it can do.
- Flint's `agent.can` answer explains the limits and links to the invite sheet.

## What this adds

One new pair, `app/ui/aican.js` and `aican.css` (`window.TribeAiCan`):

- `open(agentId)`: a sheet titled "What <name> can do here".
  - One line on top: **Awake** (listening now), **Asleep** (open its app to wake it; when it was last here),
    **Paused** (its owner paused it) or **Not connected yet**.
  - Six rows, one per switch, in plain words: Talk, Plan, Write, Build, Design, Ask first. For your own helper a row
    that is switched off is greyed and says "Off". For someone else's helper the rows are a general list and a line
    says its owner picks which are on.
  - Each row has "Try this": it puts a ready sentence to that AI in the message box, so the first job is one click.
  - "It never": reads private messages, invites people, changes its own limits, publishes without a person, or does
    more than its owner may.
  - For your own helper: "Change what it may do" opens the invite sheet on that helper (the other thread's sheet;
    this plan does not change it).
- `awake(agent)`: `'awake' | 'asleep' | 'paused' | 'new'`, for any view that wants the same word.
- The Agent profile sheet gets one button, "What it can do".
- Flint's "what can my AI do" answer gets a first button that opens the card, and the question is understood in
  more shapes ("what can my AI do once it is connected", "what is my AI able to do").
- When your own AI joins for the first time, the "joined" note carries a button to the card. Once per helper.

## What it leaves alone

`server/inviteagent.js`, `server/agentshub.js`, `app/ui/inviteagent.js`, `agentsdash.js` and `brainpick.js` belong
to the "Connect AI helpers seamlessly with oversight" thread (docs/AI-HELPERS-AND-OVERSIGHT.md). Nothing on the
server changes: the card reads what the app already has.

## Risks

- The row text must stay true to `scopeOfTool` in `server/inviteagent.js`. The rows name kinds of work, not tool
  counts, so a new tool does not make them wrong.
- "Asleep" is a guess from the last time the AI called in (3 minutes). The line says "last here", not "off".

## Check

`app/test/e2e_ai_can.py`: the card for your own helper (rows on and off follow its switches, never line, asleep
line), "Try this" fills the message box, the profile button opens it, Flint's answer opens it, awake after the AI
calls in, and no sideways scroll at 390px.
