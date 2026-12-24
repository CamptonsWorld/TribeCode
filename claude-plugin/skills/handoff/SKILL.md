---
name: handoff
description: Hand the current work to the tribe so a friend or another agent can pick it up. Use when the person says hand this off, I'm done for now, or pass this to someone.
argument-hint: "[who it is for, optional]"
---

Write a hand-off another person or agent can act on without asking you anything.

1. Gather: what was asked, what is done, what is not, which files changed, how to check it, and anything that surprised you.
2. Call `post_gist` with a summary of five lines or fewer.
3. Call `handoff` with the full note. If `$ARGUMENTS` names someone, hand it to them; otherwise leave it open for whoever takes it.
4. Release any files you claimed with `release_file`.

Tell the person what you handed off and to whom. Do not mark a task done that a person has not seen.
