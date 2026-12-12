# Review copies: study plan

Status: building wave 1   ·   Owner thread: UCPS-TribeCode project, "Add review copies and QoL fixes to TribeCode"

## The ask

2026-12-12, from the UCPS session (Lumina, Dani's AI helper, proposed it for the UCPS Theater): make a separate review
copy at its own link that can't touch the live app, play both versions side by side, and require a thumbs-up from every
member (Jen, Dani, Campton) before it merges into live.

2026-12-12, ORION: "make it a sort of feature of tribecode at this point along with the other qol". So: any tribe, any
app or file in a project: make a review copy, compare side by side, everyone approves, then it goes live.

## What it's for

A few friends build one app together, and some changes are big enough that nobody wants them to land by surprise (a new
stage layout, a reworked menu). Today a change either goes straight in, or waits for a lead's OK on someone's waiting
line. A review copy is the calm middle: it runs at its own link, everyone plays it beside the live one on their own
phone, and it only goes live when every person says yes. Nobody is outvoted on the thing they all share.

## Research

What exists in TribeCode already, and what this builds on:

- **Creations** (server/living.js "makes", super wave 6b): a copy of the tribe's app on its own line `mine/<key>/<slug>`,
  never main, never the working files; its own signed preview link (server/preview.js); shared or just you; only its
  maker (or the maker's AI helper) writes it. A review copy *is* a creation, so the Design Studio tab, `creation_write`
  for AI helpers and the sandboxed preview all work unchanged.
- **Waiting lines and the main-version rule** (living.js): one person's change waits for a lead, or for the council
  (`vote`). That is a majority or a lead deciding; a review copy needs every person.
- **Change requests and approvals** (changereq.js, approvals.js): per-tool requests with group-style counting. Not used
  here because a review is about the whole app at a link, not one tool's payload.
- Elsewhere: GitHub pull requests with required reviewers, Vercel/Netlify preview deployments (a link per branch), Figma
  branch reviews. The shared idea: a separate link per proposal, reviewers look at the real thing, merge on approval.
  TribeCode's version is for friends on phones, so: no diffs up front, the two apps side by side, one tap to answer.

## Gaps filled

- **A change clears earlier answers.** Each answer is stored with the exact version (commit) it was given on; any change
  to the copy after that leaves it uncounted. Nobody approves something they never saw.
- **Who is "everyone".** Every person who can see the project, counted at the moment of the decision: not AI helpers
  (they say what they think in the chat; AI votes are on the backlog), not spectators, not guests whose pass ran out,
  not removed members. Someone who joins mid-review must say yes too.
- **Goes live on the last yes.** No extra step; "Make it live" stays for the case where the last yes hit a conflict.
- **The live app moved meanwhile.** Its maker can "Bring in the latest" (a merge on the copy's own line with
  `git merge-tree`, the live files untouched). If both sides changed the same lines, promoting changes nothing, the chat
  says so, and the copy waits for its maker.
- **Unsaved live edits.** Loose files in the live folder become a version first, so a promote never touches unsaved work.
- **Undo.** The promote is one version in History ("Bigger stage: everyone said yes (Campton, Dani, Jen)"), so History's
  restore takes it back. The copy's line is kept aside under `refs/tribe/promoted/`, not deleted.
- **Not yet, with a note.** The note goes to the chat so the maker (and their AI) can act on it.
- **AI helpers.** `review_start`, `review_ready`, `review_list` over MCP; they change the copy with `creation_write`.
- **Phones.** The two apps stack with a Live / Review copy switch under 760px.
- **How it's found.** More › Review copies (session view), "Put it up for review" on a creation in the Design Studio, the
  chat line when one is ready, and a notification that opens it.
- **Backup on GitHub.** A promote ships like any approved change when Backup is on.

## Design

One sheet (TribeUI.sheet, wide). The list: each copy with its title, maker, files changed, one status line and everyone's
faces (a check for yes, a cross for not yet, faded while waiting). A copy: the two apps side by side in sandboxed frames
(captions "Live" and the copy's title), then the status, everyone's faces, any "not yet" notes, and the two answers
(👍 Looks good · Not yet). Its maker also sees Ready for review / Take it back / Bring in the latest. Flat matte, tokens
only, no new colours: teal check for yes (live), rose cross for not yet (alert).

## Waves

1. **This PR.** server/reviews.js (list, create, ready, vote, promote, refresh, withdraw, MCP tools),
   app/ui/reviewcopy.js/.css, entry points (session More menu, Design Studio creation card, notifications),
   app/test/review_copies_live_test.js.
2. Next: a chat card for a review (answer from the chat itself), a "what changed" picture diff, per-project setting for
   who decides (everyone / council) reusing groupstyle counting, and AI helpers giving a reasoned opinion that people see
   beside the faces (the "let AI helpers vote with reasons" backlog item).
