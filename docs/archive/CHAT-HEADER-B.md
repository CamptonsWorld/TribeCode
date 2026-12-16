# Chat header, option B (session tribes such as UCPS)

Asked by ORION, 2026-12-15, from the "Chat header and profile bar mock-up" (options A, B, C; B picked).

## Before

Messages had two header rows: a floating row (`.ssn-bar`) with the app's name, `?` and Session, then a boxed channel
header with an emoji tile, the channel, "N members · N online" and nine tools, Invite outlined in the middle.

## After (computers, 821px and wider)

- The top of the sidebar is the tribe: an accent tile, the app's name and a chevron (one menu: see it here, full screen,
  download a copy, how this works), and for the host or an admin the Session button (grid icon, with the count of
  requests waiting). A guest's "Bring your AI helper" or "Talk to <helper>" sits under it. It is the same `.ssn-bar`
  element, moved into `#tour-side` with `.ssn-side` (`app/ui/session.js` `bar()`), so its clicks and tests stay one.
- The chat header is one edge-to-edge row: `# channel ▾`, its topic (or who is here) on the same line, the tools, and
  Invite as the one filled button, last. No emoji tile, no box (`app/ui/session.css`, scoped to `html.ssn-side-on`).
- Your helper's private chat keeps its own row above that chat. Phones are unchanged (tabs at the bottom, More).

## The profile bar

The bottom-left bar shows your real picture (photo, maker face, icon or emoji: the same one as in messages and the
member list) with the status dot. It used to show your initial: `profilemenu.js` `paint()` wrote the initial every 3 s,
which wiped the picture, and `TribeProfiles.fill()` then saw its own mark and skipped redrawing.

Tests: `app/test/session_panel_test.js` (the bar in the sidebar, the menu, the picture after a repaint).
