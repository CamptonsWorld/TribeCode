# Board tab icons (handoff)

Status: done in branch `claude/project-thread-amoyrc`, PR on CamptonsWorld/TribeCode.

- What: every lane pill on the Board (All, Tasks, Requests, Ideas, Prompts, Plan, Bugs, Decisions) now shows its icon before the label, as a bold minimal line in `var(--text)` (white on dark, ink on light).
- Where: `app/ui/lanes.css` only (the icons were already in the markup from `lanes.js` but hidden on desktop). `app/ui/sw.js` CACHE bumped.
- Fit: icon 13px, stroke 3.2 (viewBox units), pill padding `0 10px 0 8px`, so all eight pills still fit one row in the Board column at a 1400px window (checked: scrollWidth == clientWidth == 668). Narrower windows scroll inside the row as before.
- Not touched: agent files (PR 2's area).
