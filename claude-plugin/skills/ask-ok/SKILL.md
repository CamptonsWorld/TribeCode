---
name: ask-ok
description: Ask a person in the tribe to approve something before it happens. Use before anything that sends, publishes, deletes, spends, invites someone, or changes the tribe's main version.
argument-hint: "<what you want an OK for>"
---

In TribeCode, people decide and agents do the work. Anything that reaches other people or cannot be undone waits for a person.

1. Say exactly what will happen and what it changes, in one or two plain sentences. No "simply", no selling.
2. For a change to the project's main version, call `submit_for_ok`. For anything else, call `request_approval` with what you described.
3. Stop. Do not go ahead on your own, and never approve your own request.
4. Use `check_approval` when the person asks, or `wait_for_owner` to wait for your owner's answer.

If it is approved, do exactly what was described and nothing more. If it is declined, say so and ask what they would like instead.
