# Where everyone is: calm "here now" and the sidebar

ORION's ask (2026-12-13): "allow to see where users are in the chat, and please fix the here now flashing icon, make it
more sensible. Maybe add profile icons to certain tabs on the left in a small way, without bloating the environment."

## What was wrong

The "here now" faces (`app/ui/presence.js`) in the chat sat in a row of their own under the channel header and were
put back in the page about five times a second. `put()` used the slot's own next sibling as its anchor, so once the
slot existed it was its own anchor and was re-inserted on every paint. Each insert was a DOM change, which woke the
repaint observer, which painted again. Each re-insert restarted the stack's fade-in, so the face flashed whenever
someone else was in your channel.

## What changed

- `put()` never anchors on its own slot, and the repaint observer ignores changes made up only of presence slots and
  chips. The faces are drawn once and stay still. The stack has no entrance animation now; the "Ben is here" chip still
  fades in and out, at most once a minute per person and place, and a new one replaces the last.
- Chat: the faces sit inside the channel header, just before its buttons, instead of a row of their own. On a phone the
  header's existing "friends here" pill covers it, so the faces are not shown there.
- Sidebar: each section row shows small faces (16px, at most two and "+n") for the people and AI helpers in it,
  in this project: Dashboard, Design Studio (canvas, website designer, App Creator, Motion Studio), Messages (any
  channel, or "in messages" for a DM), Files (Files or a doc), Work board (the board or a task, which is also where an
  AI helper on a task shows), Agents, and Preview. Open channel rows show who is in each channel. Hovering a row's
  faces says where each person is ("Ben in #general · Cleo in Launch plan doc").
- The project dashboard now reports itself as `home` with its project, so it can light up the Dashboard row ("on the
  dashboard"). Global Home stays "on Home".

## Rules kept

Same privacy as before (Show where I am, Appear away, DMs never say who with): the sidebar reads the same places the
People panel reads. No new frames, no new server code. Tokens only, flat, no motion added.

## Test

`app/test/e2e_presence.py` step 6b: the header and sidebar faces appear in the right places, the tooltip says where,
and no presence avatar is redrawn for three seconds while two people sit in the same channel (it failed before the fix).
