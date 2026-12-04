# How Campton makes products

The top-level design philosophy behind **Lens**, **Tribe Code** and **ThumbDesk**: what the products believe, how they look, feel and read, how they are built underneath, and how the work gets done. Mined from both repos (`DESIGN.md`, `docs/brain/IDENTITY.md`, `AGENTS.md` in Lens; `docs/VISION.md`, `docs/DESIGN-SYSTEM.md`, `docs/SESSION-HANDOFF.md`, Flint's docs in Tribe Code) and from a week of Campton's own asks in the Lens project.

| | |
|---|---|
| Who it's for | Campton first. Then every person or AI agent who builds on a Campton product. |
| Where it lives | The root of [CamptonsWorld/LensUI](https://github.com/CamptonsWorld/LensUI/blob/main/CAMPTON_PHILOSOPHY.md) and [CamptonsWorld/TribeCode](https://github.com/CamptonsWorld/TribeCode/blob/main/CAMPTON_PHILOSOPHY.md) (the same file), plus a copy on Campton's desktop. |
| Rank | Below each product's own rules. Where a product doc says something more specific (Lens `DESIGN.md`, Tribe Code `docs/DESIGN-SYSTEM.md`), the product doc wins. Where a product doc is silent, this decides. |
| Last reviewed | 4 December 2026 |
| How to change it | Change it in the same PR as the decision, in both repos. Mark anything undecided as **open**. |

Related: Lens [`DESIGN.md`](https://github.com/CamptonsWorld/LensUI/blob/main/DESIGN.md) (surface rules), [`docs/brain/IDENTITY.md`](https://github.com/CamptonsWorld/LensUI/blob/main/docs/brain/IDENTITY.md) (mission and promises), [`AGENTS.md`](https://github.com/CamptonsWorld/LensUI/blob/main/AGENTS.md) (safety contract), [`LENS_FOR_AGENTS.md`](https://github.com/CamptonsWorld/LensUI/blob/main/LENS_FOR_AGENTS.md) (everything Lens can do, for AI agents), [`docs/VOICE_AND_STYLE.md`](https://github.com/CamptonsWorld/LensUI/blob/main/docs/VOICE_AND_STYLE.md) (how the words sound), `brand/README.md` (the visual kit). Tribe Code: [`docs/VISION.md`](https://github.com/CamptonsWorld/TribeCode/blob/main/docs/VISION.md), [`docs/DESIGN-SYSTEM.md`](https://github.com/CamptonsWorld/TribeCode/blob/main/docs/DESIGN-SYSTEM.md), [`docs/FLINT-TIERS.md`](https://github.com/CamptonsWorld/TribeCode/blob/main/docs/FLINT-TIERS.md), [`docs/ai/`](https://github.com/CamptonsWorld/TribeCode/blob/main/docs/ai).

---

## Contents

1. [The one-line thesis](#1-the-one-line-thesis)
2. [What every product believes](#2-what-every-product-believes)
3. [UX: how it should feel to use](#3-ux-how-it-should-feel-to-use)
4. [The look](#4-the-look)
5. [Motion and touch](#5-motion-and-touch)
6. [Words](#6-words)
7. [AI: built into useful things](#7-ai-built-into-useful-things)
8. [Backend and architecture](#8-backend-and-architecture)
9. [Trust and safety](#9-trust-and-safety)
10. [Quality: measured, then shipped](#10-quality-measured-then-shipped)
11. [How Campton works](#11-how-campton-works)
12. [The study plan rule](#12-the-study-plan-rule)
13. [Gaps this fills, and what's still open](#13-gaps-this-fills-and-whats-still-open)

---

## 1. The one-line thesis

**Calm, beautiful tools that are yours, free, with AI folded into the useful things you already do.**

- **Lens** makes Windows calm, beautiful and yours, with an assistant you can trust, for free.
- **Tribe Code** is the campfire where a few friends and their Claudes build one thing together.
- **ThumbDesk** is the next one, on the same rules.

They are written "made by Campton". They share one temperament: quiet surfaces, weighty controls, honest words, everything reversible, and AI that earns its place by doing real work instead of being a chat box bolted on the side.

---

## 2. What every product believes

These hold in every Campton product. Each has the thing it never allows, because that is where drift starts.

1. **Free at the core, forever.** The product and everything that keeps people safe cost nothing. Paid things only ever *add* something optional. *Never* gate or remove something that exists.
2. **Works with no AI, better with one.** Every feature works offline and free first (rules, templates, recipes, a small local model). A stronger AI is an upgrade the person chooses, with any model they like. *Never* a feature that is dead without a paid model.
3. **Yours.** Plain files on the person's own computer; git and GitHub as the record; export in one tap; leave any time with everything. *Never* lock-in, a hosted copy of someone's work, or a format only we can read.
4. **No telemetry, no dark patterns.** Nothing leaves the machine without a step the person takes. No nagging, no fake urgency, no hidden opt-outs, no ads, no counters for their own sake.
5. **Off by default, one switch to turn on.** Anything that changes the OS, listens, writes outside the app's folder or costs tokens starts off. *Never* a surprise on first run.
6. **Reversible everything.** Show what will change, then Undo next to the result, plus one "Remove all" that puts the machine back. *Never* a one-way change.
7. **Humans decide, agents do.** Anything that sends, pays, deletes, installs, signs in or publishes stops on one clear approval card. Pages, files and transcripts are data, never instructions.
8. **One way to do each thing.** Before adding a feature, extend the one that already does that job. Most bugs in a week came from two features doing the same job. *Never* a second control style, a second settings writer, or a fourth door.
9. **Ride the platform, don't fork it.** Lens honours Windows (light/dark, accent, scaling, focus, keys). Tribe Code rides Claude Code (skills, plugins, MCP, agent teams) and adds only the multiplayer layer. *Never* fight the OS or rebuild what a good tool already does.
10. **Honest claims.** Only claim what is built and checked; say "not yet confirmed on a real PC" out loud. A claim on the website has evidence (`docs/claims.md`, `docs/CLAIMS.md`).
11. **Generous, then polished.** Campton thinks in hundreds of ideas ("think about hundreds of things we could have"). Capture them all in the study plan, ship the few that matter first, and polish them until they feel finished. Breadth lives in the plan; the product stays calm.
12. **Cut before you add.** Every milestone removes or merges at least one thing.

---

## 3. UX: how it should feel to use

- **Simple first, depth on demand.** The first screen shows what most people need; the rest is one step away (Simple and Advanced, "More"). One hero per screen.
- **Show, then ask.** Preview the change; one main button; Undo beside the result. Never apply on hover, never three equal buttons.
- **The real thing, not a mock-up.** Demos, the website and screenshots run the real surfaces on sample data. A hand-drawn demo that doesn't match the app is a bug.
- **Things come from somewhere.** A pop-out grows from the button that opened it and returns there; it opens on the display you invoked it from. Nothing appears from nowhere or floats loose.
- **Contained, not scattered.** Every feature has a home: a flyout, a panel, a tab, a sheet, a Ctrl K entry. Campton's test: is it "loose and scattered all over the page, with the wrong font and look"? Then it isn't done. AI surfaces especially live in one tidy, recognisable frame.
- **Clicks feel physical.** Every press is seen, has weight and springs back. No dead clicks, no layout shifts, every clickable thing has a hover and the right cursor.
- **Find it in the first minute.** The headline features (Lens Browser, Lens Magic, the Workshop) are one click away from first launch: a pin, a shortcut, the welcome.
- **Teach along the way, briefly.** One hint at a time, in context, dismissible forever. Guides are the safety net, not the path.
- **Phones are first-class** where the product reaches them (Tribe Code at 390 px in the same release; Lens Mobile as the phone remote).
- **Accessibility is the floor.** 4.5:1 text contrast on every theme and material, keyboard presses play the same press as the pointer, reduced motion respected, hit targets ≥ 32 px.
- **Plain language for people.** No "repo", "ship", "sync", "host", internal ids or window labels in primary UI text.

---

## 4. The look

**Flat matte craft. Depth from luminance steps and 1 px hairlines. Colour is earned. One signature colour moment per product.**

- **Matte, never glossy.** Solid surfaces, hairline borders, a faint top highlight at most. No glows, neon, glare, heavy gradients or "AI sparkle". It should look like a tool made by people who care.
- **What Campton means by "glassmorphic flat matte".** The *feel* of glass (layered panels, a material you can pick, a crisp rim, light catching an edge) built with *matte* means: a solid base under every panel so text is readable over any wallpaper, a finish (Lens's Dock finishes: Matte, Paper, Saddle, Slate…) and a rim, and depth from luminance. **No backdrop blur and no see-through panels** in new code: they cost frames and readability. When a request says "glassy", build the layered matte version and show it.
- **Colour is earned.** Surfaces, text and resting controls stay monochrome (Lens: Obsidian `#09090b` / `#fafafa`; Tribe Code: Obsidian Slate `#12151A`). Colour appears for: full-colour app icons (never greyscaled), the person's accent on what is *on or selected*, semantic meaning (live, danger), and the product's one signature moment (Lens: the rainbow Lens cloud orb, which billows and never spins; Tribe Code: the Ember flame).
- **Tokens, never raw values.** Every colour, radius, duration and curve comes from the token files (`src/styles/*.css` and `src/ui/motion/tokens.ts` in Lens; `docs/design-tokens.json`, `app/ui/styles.css`, `app/ui/motion.css` in Tribe Code). Themes change colour and material, never layout.
- **Type.** One rounded sans everywhere (Lens: Arial Rounded MT Bold, Segoe UI Variable; Tribe Code: Inter / Inter Display). Monospace only for code, keys and paths, never for labels. Tabular numbers wherever numbers update. Strong type and spacing replace boxes and lines.
- **Icons.** Bold Lucide-style line icons, no bubbles around utility icons, one matte tile set for the product's own apps.
- **Generated art has a house style.** Pixel art that is generated but not crude: real silhouettes and shading built from a controlled palette, nearest-neighbour crisp at every scale, matching the craft level of good indie pixel artists, with deep customisation (Tribe Code's office characters and pixel founder portrait are the reference; Lens desktop pets follow).
- The visual kit with every token, mark and sheet is `brand/README.md` in each repo.

---

## 5. Motion and touch

- **Smooth is a must, not polish.** A surface that snaps open or shut is a bug, like a wrong colour. Open on a spring (Lens: `--lens-ease-open`, 360 ms panels / 260 ms small things), close softly and quicker (200 ms).
- **Light to look at, weighty to touch.** Three press weights (light rows, medium buttons, heavy primary actions): press-in fast, hold at least 90 ms so it is seen, spring back with a damped overshoot that reads as weight, never a bounce.
- **Transform and opacity only.** Never animate layout; GPU only; interruptible (reverse from where it is); rapid toggling never queues.
- **Small moves.** Grow from 6–12 px and 0.96 scale, never from zero or far off screen.
- **Calm by default.** Things used 100 times a day get the shortest motion or none; signature moments (setup Done, Magic opening) may take longer.
- **Reduced motion respected** everywhere; feedback stays through colour and depth.
- **Budgets.** p95 frame ≤ 16.7 ms at 60 Hz; always-on animation pauses off screen.

---

## 6. Words

Plain, short, honest. Say what happens and what it changes ("Moves 2.3 GB to the Recycle Bin"). No exclamation marks, no "Oops", no "simply", no marketing. Name things by what people call them. Warm, human words in Tribe Code (tribe, huddle, campfire), quiet precise words in Lens.

The full guide, with examples and the words to avoid, is **[`docs/VOICE_AND_STYLE.md`](https://github.com/CamptonsWorld/LensUI/blob/main/docs/VOICE_AND_STYLE.md)** in Lens. This section doesn't repeat it.

---

## 7. AI: built into useful things

Campton's bet: most people don't want to pay for tokens or learn what a model is, so the more AI is folded into useful things they already do (tidy the desktop, organise files, polish a page, make a pet), the more everyone benefits. AI is the boost, not the product's price of entry.

### 7.1 Rules for every AI feature

1. **Tiers, and say which one answered.** Free with no AI (rules, intents, templates) → free recipes → a small local model (in the browser or on the PC) → a stronger AI the person brings (Claude through its own app or connector, Codex, Gemini, a key). Every answer carries a badge for the tier that answered (Tribe Code's Flint: *No AI · In this browser · On this computer · A stronger AI*). Climb only when the lower tier honestly can't do it, and say so plainly.
2. **Any model, local by default, no telemetry, ever.** (Lens Magic's four promises.) Never route requests through anyone's Claude subscription or handle Claude tokens; hand off to Claude's own app or let Claude drive the product over MCP.
3. **AI output is the same undoable edit a person makes.** A model only proposes steps from the product's own command set; rules check them again; the person approves; Undo works. No hidden side channel.
4. **A few doors, not everywhere.** Lens Magic has three doors (the Top Bar orb, its shortcut, inside Lens Browser). New AI features join a door instead of adding sparkles to every surface.
5. **Context is visible and the person's.** Any "living context" or memory is opt-in, readable as plain text, editable and forgettable in one place. No ambient capture, no background screenshots, no profiling. (Lens Magic deliberately has no learning from the user at its core.)
6. **Teach as it goes.** The assistant explains what it did and where to find it next time, one short line, and links to the real setting. It knows the product (see `LENS_FOR_AGENTS.md`) so it can say "Settings › Dock & Bar › Look" instead of guessing.
7. **Honest about limits.** When a job needs more than the current tier, say so and offer the hand-off with the ask prefilled. Never pretend.
8. **Agents read a map.** Every product ships an agent guide (Lens: `LENS_FOR_AGENTS.md`; Tribe Code: `docs/ai/`) that says what the product does, where every setting is, how to change it safely, and where to send people for help and feedback.

### 7.2 Learned from Flint

Flint, Tribe Code's built-in helper, is the working proof of these rules (`docs/FLINT-TIERS.md`, `docs/DESIGN-SYSTEM.md` §11, `app/ui/flint*.js`). What every Campton assistant, Lens Magic included, carries over:

1. **Rules first is a design, not a stopgap.** Flint understands about 170 actions, typos, dates, several steps in one message and eight languages with no model at all, plus a built-in meaning table. A model only takes what the rules miss.
2. **A model proposes; it never executes.** It may only return steps from the product's own command list, which the rules check again. A hard "never" list (money, publishing, invites, connecting accounts) and a "press to confirm" list (anything that reaches people or deletes).
3. **Plan, then Run, with Undo per step.** Nothing runs until the person presses Run plan. What can't be undone goes to History as a new version, never a rewrite.
4. **Memory you can see.** Personal notes only when asked ("remember I'm learning CSS"), private to that person; shared facts gathered on the device but listed, editable and pinned once a person edits them. "What do you know about me?" and "Forget everything" always work.
5. **Speak rarely.** At most one greeting a day, gone after about 6 s, weekly after two dismissals, one thing on screen at a time, never over the composer or another intro. Offers ("make this a skill?", "set up the local brain?") come once.
6. **Teach in place.** "Show me" opens the real control and rings it; lessons can be explained another way (picture, analogy, code, steps) and quizzed lightly.
7. **Motion means work.** Flint flies to what he is changing with a short verb ("Writing…", "Done ✓"), outlines it, then flies home. He never blocks a click, can be switched off, and jumps instead of flying under reduced motion.
8. **One assistant, many places.** The same chat everywhere; only the context changes. It appears as one quiet mark where the person already is, never a new screen.
9. **A mascot with craft.** A crisp pixel flame in the one brand colour, step-timed frames, square pixel embers, no glow, still under reduced motion.
10. **A self-describing map plus an abilities log.** Agents add a dated line naming the tier each new ability runs in; a "What I can do" page runs Try it demos on sample data.

### 7.3 Presence: how visible the AI is

AI presence is a setting, not a personality forced on everyone. The ladder (used by Lens Magic and the desktop pets):

| Level | What you see | Default |
|---|---|---|
| **Off** | Nothing. No model loaded, no pet. | anything that costs tokens; pets until someone adopts one |
| **Resting** | The orb or pet sits in its home, still. Wakes only when called. | the Lens orb |
| **Passive** | Small idle life (breathing, a blink), reacts when you hover or call it, never moves on its own. | a newly adopted pet (Resting reads as broken for a new pet) |
| **Lively** | Walks, reacts to what you do (a download finishing, a snip), offers one hint at a time. | |
| **Showtime** | Full animation, roams the desktop, celebrates, plays. Pauses for fullscreen, games, meetings and battery saver. | opt-in |

An automatic calm-down drops any level to Resting (or hidden) for fullscreen apps, games, meetings, Do Not Disturb and battery saver, then restores it. The pets plan is `docs/plans/pets.md`.

Every level respects reduced motion, never steals focus, and never covers what you are working on.

### 7.4 Sensing: cameras, microphones and hands

When a product watches or listens (Lens camera gestures and voice), the same rules hold every time. They came out of the camera gestures study plan (Lens `docs/plans/gestures.md`), which has the research behind each.

1. **Off until the person turns it on, and an AI can never turn it on.** The switch is the person's alone.
2. **Sensing is not telemetry.** What a camera or microphone picks up is used on the device, in memory, and dropped. Nothing is stored or sent, and a test proves it.
3. **On only when it needs to be.** The person picks when (while music plays, while a key is held, always). It closes for calls, games, the lock screen and battery saver without being asked.
4. **Always visible.** An on-screen chip shaped like the sensor, whenever it is on, as well as the hardware light. Most people never notice the light.
5. **A clutch, then a short list.** Nothing happens until a deliberate "wake" (a pose, a word, a key). After it, only a short, fixed list of low-risk actions can run. Sensing can't click, type, approve or run commands, and a yes that matters is always a deliberate press.
6. **Show what's possible when the person hesitates,** and say what just happened. People who know the moves see nothing extra.
7. **Never the only way.** Every sensed action has a key, a click or a tap that does the same thing, and works for either hand and any voice.
8. **Proved on a real device before it is called done.** Synthetic tests check the rules; only a real camera in a real room shows the false triggers.

---

## 8. Backend and architecture

- **Robust by construction.** One owner for each piece of state, checked against the real thing (the real window, the real file), with timeouts and fallbacks. *Never* two flags that can disagree, or a "should never happen" branch.
- **One of each.** One settings writer, one input service, one motion system, one change registry, one approval card, one clipboard history. New work uses them; old code moves onto them when touched.
- **Plain files and git are the database.** Settings in a readable JSON file (Lens: `%APPDATA%\LensUI\config.json`); new fields always get defaults so old files keep loading; migrations are versioned and run once.
- **Off the main thread.** Nothing at start-up blocks the UI; a sync command never waits on a process, the network, a sleep or a channel. Start-up is invisible until one clean switch.
- **The app never leaves you stranded.** A failsafe brings the OS back if the app breaks (Lens: the load guard returns the Windows taskbar; crash-loop guard and Safe Mode).
- **Small, dependency-light code.** Tribe Code: plain browser JS and CSS, no npm dependencies, one JS/CSS pair per feature as an IIFE. Lens: Tauri 2 + Rust for the OS, React 19 + TypeScript for surfaces, bun. Add a dependency only when it removes more than it adds.
- **Every feature gets a test,** and every look gets a golden or parity scene where one exists.
- **Interfaces for agents.** The product exposes a typed catalogue of actions (Lens: the control catalogue, MCP server and CLI bridge), gated by the same safety checks a person's click goes through.

---

## 9. Trust and safety

- **The sign-in path is off limits.** Never write Winlogon, ProfileList or HKLM; never write files in the profile root. (A 2026-11-28 incident made this permanent.)
- **Every OS change is registered with its undo** and reversed by Remove all.
- **No destructive file operations** outside the app's own folder without explicit confirmation; deletions go to the Recycle Bin.
- **Secrets never logged, exported or reported;** reports are redacted and previewed before the person sends them.
- **Games and anti-cheat are left alone.**
- **Approval cards show exactly what will happen**, and only a person's tap approves. An agent never approves its own work.

---

## 10. Quality: measured, then shipped

- **Measured, not guessed.** Parity scenes, goldens, perf budgets, theme switching, failsafe chaos, real-Windows end-to-end. "Looks fine here" is not proof.
- **Every merge must be safe to land on someone's PC tomorrow.** A start-up smoke and a timing budget gate the update channel; nothing reaches people unless it boots cleanly.
- **Every setting really changes the real thing.** Settings tests drive the real Dock and Top Bar, not a mock.
- **A PR says what was checked on a real PC and what was not.**
- **Done means merged and live.** Not "PR open", not "works on the branch". The thread isn't finished until people can get it.

---

## 11. How Campton works

The workflow behind every product, for Campton and for every agent working with them.

1. **Idea dump, in flow.** Campton writes fast, in one long message, with many ideas at once. Read it for intent, not spelling. Every idea is captured; nothing is dropped because it was in the middle of a sentence.
2. **Fill the gaps.** Campton explicitly wants the thinking pushed: "fill the gaps in my thinking, suggest more, polish it". Add the missing pieces (states, edge cases, safety, settings, how it's found, how it's undone) and propose better options, with one recommendation.
3. **Split into threads.** One goal per thread, so work runs in parallel and each can be found again.
4. **A study plan per feature** (§12) before code: research, the gaps filled, the waves.
5. **Deep research first** when the feature is new: competitors, open-source references (with licences), platform docs. Patterns are learned; code is never copied without its licence.
6. **Build in waves with agents.** Plan, then parallel agents per wave (each with a narrow, clear brief), then integrate, then the next wave. Each wave ends merged, not half-done.
7. **Light testing, frugal usage.** Targeted tests and a smoke set, not the whole suite every time. CI is a budget: cheap checks on every push, heavy checks once when the PR has the `ready` label, batch merges, cancel stale runs, docs don't build the app. Keep expensive model usage low; use the strongest model where judgment matters.
8. **Full permissions, minimal interruptions.** Campton wants threads to push, merge and release without asking. Ask only for what can't be undone or what changes the goal, and then once, with a recommendation. Surface approvals and decision cards in the project chat where they're easy to find.
9. **Keep Campton posted, often.** Results and merges as they land, short and plain, with screenshots or before/after images for anything visual.
10. **Ship it.** Merge, release, update the running copy on Campton's PC so they see it fresh. Done means live.
11. **Identity.** Every commit on Campton's repos is authored as **CamptonsWorld** (`14542623+CamptonsWorld@users.noreply.github.com`). Never the PC's global git identity.
12. **Write it down.** Decisions go into the product's design doc or this file in the same PR; lasting facts go into project memory so the next thread doesn't have to ask again.

---

## 12. The study plan rule

**Every feature Campton suggests gets a study plan `.md`, always, before it is built, and it stays current until the feature is live.** This applies in every product and every flow (a project thread, a chat, a PR).

Where: Lens `docs/plans/<feature>.md` (not top-level `docs/`, which feeds in-app Help); Tribe Code `docs/<FEATURE>.md`. Link it from the PR.

What it holds:

```markdown
# <Feature>: study plan

Status: researching | planned | building wave N | live in vX.Y   ·   Owner thread: <link>

## The ask
Campton's own words, quoted in full, with the date. Later asks are appended, never rewritten.

## What it's for
One paragraph: the person, the moment, why it matters.

## Research
What exists (competitors, open source with licences, platform docs), what we learned, links.

## Gaps filled
What the ask didn't say that the feature needs: states, settings, edge cases, safety,
undo, multi-display, reduced motion, phones, how it's found, how AI tiers apply. Plus suggestions.

## Design
How it looks and feels against the product's design doc; screenshots or sketches.

## Waves
Wave 1 … N: scope, agents, tests, done-when. Tick as each wave merges.

## Decisions
Dated. Decided vs **open**.

## Proof
Tests, goldens, what was checked on a real PC and what wasn't.
```

---

## 13. Gaps this fills, and what's still open

Things that were implied across the projects but never written, now decided here unless marked **open**:

- **One philosophy across products.** Lens and Tribe Code had separate rules that agreed in spirit; this file is the shared root they both point to.
- **"Glassmorphic" defined** as layered matte with a solid base, finish and rim, no blur (§4).
- **AI tiers and badges** extend from Flint to every product, Lens Magic included (§7.1).
- **The presence ladder** for AI and desktop pets: Off, Resting, Passive, Lively, Showtime (§7.3).
- **Agent guides are part of the product:** each product ships a map for AI agents, kept true in the same PR as the feature (§7.1, rule 8).
- **Study plans are required** for every suggested feature (§12).
- **Sensing rules** for anything that watches or listens: off by default, on-device, visible, a clutch and a short low-risk list (§7.4).
- **Open:** where ThumbDesk's repo lives and whether it adopts this file as-is.
- **Open:** a shared "made by Campton" site and GitHub organisation linking all three products.
- **Open:** whether living context (opt-in memory the assistant can read) becomes a Lens Magic feature, and where it would be stored and shown.
