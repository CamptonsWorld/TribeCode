# The whole journey, from the site to a linked AI: study plan

Status: done. Campton picked the whole list, and all of it was released by v0.55.0 (2026-12-17); what follows is how things were before   ·   Owner thread: TribeCode project, "Map the TribeCode user journey and gaps"

## The ask

Campton, 2026-12-16:

> Catch me up on Tribe Code from the instant someone touches the site to logging in to connecting their AI to
> downloading the product to keeping their projects tidy to keeping a local copy, understanding GitHub, understanding
> the full-fledged capabilities of their own AI when linked in, and then understanding the limits of Flint if he isn't
> already rounded out and programmed. Suggest missing holes and features and let me know before building.

## How this was checked

On main at v0.54.0 (after PR 96), 2026-12-16:

- The website and the browser app were served the way Pages serves them (`site/` plus `app/ui` at `/app`) and walked
  in a real browser as a new person with nothing saved.
- A real tribe server was started (`node server/index.js`), a host made, and the same walk done inside a tribe:
  Messages, Flint's pane, Set up an agent, What Flint thinks with, Sharing and backup.
- Flint was asked eight plain questions with no AI set up.
- The tribe's tool list for a linked AI was read from the live server (`/mcp`, `tools/list`).
- The docs and code behind each step were read. The desktop installer itself was not run (no Windows here); the
  desktop notes come from the code, the release files and PR 95.

Each step below has three parts: **Works**, **Confusing or broken**, **Missing**.

## 1. Landing on the site

**Works**
- The headline says what it is in one line. Two clear buttons: Download and Open in your browser. The download button
  names the visitor's system and points straight at the v0.54.0 file.
- Flint offers a tour. "Open in your browser" goes to Flint's welcome, then a Home with one box: "What do you want to
  make?". Typing a sentence makes a first sketch at once, saved in that browser, with no sign-up.

**Confusing or broken**
- A browser visitor has no button for a real tribe. TribeCode Cloud (`tribecode.org/start`) is the easiest way to get
  one without installing anything, and the home page never links to it. It is only named in the Docs and Proof pages.
- In the browser with no tribe, **Connect your AI** and **Invite** both open a box titled "Join a tribe" that says
  "To host your own tribe, open the TribeCode desktop app". The person asked to connect an AI and got told to
  install something, with no word about the cloud.
- In the welcome, **Skip** on the first card does not leave. It jumps to the last card ("How do you want to see
  Lantern Run?") and needs a second Skip.
- The first sketch's "Do this next" list is off topic. A snake game got "Let members add a member", "Replace the
  sample members with your own" and "Coyote time and jump buffering" (a platformer tip).

**Missing**
- A "Start a free tribe in the cloud" button on the home page and in the no-tribe box.
- One line on the home page that says the three places a tribe can live: this browser, your computer, the cloud.

## 2. Signing in

**Works**
- Nobody needs an account. A person is a key on their device (the Tribe ID), an invite link lets them in, and the
  key can be saved and moved. Accounts, Discord, GitHub, Google, email links, passkeys and two-step sign-in all exist
  for hosts who turn them on.

**Confusing or broken**
- **The desktop Log in is broken in the released app.** v0.54.0, the first signed Windows installer, went out
  without PR 95. If the tribe isn't running, every way to log in fails. The fix is on main and needs a release.
- There are four words for "who you are" (guest, Tribe ID, account, sign in with a provider) and no one screen that
  says which one a person has right now and what it gets them.
- An account belongs to one tribe, not to TribeCode. A person who expects "log in to TribeCode" on the website finds
  no Log in there, and in the browser with no tribe the first screen has none either.
- Discord, GitHub and Google sign-in need the host to make a developer app and paste an id and a secret. That is a
  lot for a new host, so most tribes will never have it.

**Missing**
- A Log in on the site that asks "which tribe?" and sends the person to `<name>.tribecode.org`.
- TribeCode's own sign-in app for cloud tribes, so "Continue with GitHub" works there with no setup (the relay already
  does this for Connect GitHub).
- A "Who am I here?" line in the profile menu: guest on this device, or signed in as, and how to keep it.

## 3. Connecting their own AI

**Works**
- This is the strongest step. "Set up an agent" asks which AI the person already uses (twelve named tools, a model
  on this computer, a free one, or none), then walks four steps: the AI, its name and picture, what it may do, and one
  command to copy. The AI joins "with your access and never more".
- For cloud AIs (ChatGPT, Claude on the web) on a home tribe it says plainly that the tribe needs a public address
  first and gives the button.
- "I don't have one" leads to three honest free options.

**Confusing or broken**
- From the browser with no tribe it dead-ends (step 1 above).
- The command is for a terminal. "What's a terminal?" is there but small, and it is the hardest moment for a beginner.
- The AI only answers while the person's own tool is open ("while a session is running"). The sheet says so in one
  small line. A person will expect their AI to be there all the time, like Flint.

**Missing**
- A test at the end: "Say hello to your AI" with a green tick when it answers, and a plain reason when it doesn't.
- A clear "your AI is asleep, open Claude Code to wake it" state beside its name.

## 4. Downloading the desktop app

**Works**
- Windows is signed as of v0.54.0 (publisher Campton Wilkins). Linux has three formats. The app updates itself.
- The web and desktop apps are the same app; the desktop adds hosting a tribe, picking folders, tray and start-up.

**Confusing or broken**
- Mac: only Apple Silicon, and unsigned, so macOS warns the person off. There is no Intel Mac file. The site
  doesn't say either thing before the download.
- The Windows file is about 105 MB with no size shown.
- The site doesn't say why to download at all. A person in the browser doesn't know what they are missing.
- After install, the fix in PR 95 is needed for Log in (step 2).

**Missing**
- A short "Browser or desktop?" block near the buttons (three lines from docs/WEB-AND-DESKTOP.md).
- A "what happens next" note on download: open it, name your tribe, send the link.
- Mac signing (needs an Apple Developer account, already on the open list).

## 5. Keeping projects tidy

**Works**
- Each project is its own room with its own chat, files, tasks and history. The host can rename and delete. Delete
  is safe: the tribe's data goes to a trash folder and the code folder is never touched. Chat channels can be archived.
- Home now shows your tasks across projects (PR 93) and Ctrl K jumps anywhere.

**Confusing or broken**
- A deleted project can't be brought back from inside the app. The trash folder is there, with no screen for it.
- The project circles on the left can't be reordered or grouped. With ten projects it is a long strip of icons.
- A new tribe starts with "My Tribe" as both the tribe and the first project, which blurs the two ideas.

**Missing**
- **Archive** a project (off the rail, kept, easy to bring back), and a **Recently deleted** list with Restore.
- Drag to reorder, and pin favourites to the top.
- A "Tidy up" from Flint: projects nobody opened in 30 days, empty ones, tasks done long ago, with one-tap archive.

## 6. Keeping a local copy

**Works**
- There are many copies, and they are careful: each browser keeps a copy and works offline; a tribe on a computer
  gets a folder on its Desktop with a one-file copy of the tribe; a project can live in a real folder that VS Code
  can also edit; Settings has Download backup; designs are written out as real files.
- Flint answered "how do I keep a copy on my computer?" correctly with the backup steps.

**Confusing or broken**
- Five different things are all "a copy" (browser copy, Desktop tribe folder, project folder, backup file, GitHub).
  Nothing shows them together, so a person can't tell if they are safe.
- In the browser, a person can't pick a folder. A friend who joined from a link has no obvious "give me the files".
- A browser-only project ("saved in this browser") is lost if the browser's data is cleared. The page says where it
  is saved but not that risk.
- In the app, **Free cloud** still walks the old Render route (a deploy, an address and a setup code to paste). The
  new TribeCode Cloud is not offered from inside the app yet (open item 3 in the handoff).

**Missing**
- One **"Where is my stuff?"** sheet: every copy, where it is, when it was last saved, and one button each
  (Open folder, Download, Back up now).
- **Download this project as a zip** for anyone in the browser.
- A nudge on a browser-only project after real work: "This lives only in this browser. Keep it: cloud, computer or
  download."
- "Put my tribe in the cloud" using TribeCode Cloud, replacing the Render steps.

## 7. Understanding GitHub

**Works**
- The app hides the jargon well: Send my changes, Get the latest, backed up, saved versions. Every save is a version
  with the person's name. Connect GitHub is one click through the relay and asks for only the repos it needs. Friends
  who link GitHub are added to the tribe's repos at once.
- The Guide has a page "Your code, versions and GitHub".

**Confusing or broken**
- Flint can't explain it. Asked "how do I connect GitHub?" with no AI, he answered with the experience-modes table.
  Asked "what is a pull request?", he answered about pull to refresh on phones.
- Hiding the words helps a beginner start and then leaves them stuck the first time they open github.com and see
  commit, branch and pull request with no bridge back to the app's words.

**Missing**
- A two-minute lesson, "GitHub in plain words", that maps each app word to the GitHub word (saved version = commit,
  Send my changes = push, Get the latest = pull, ask to merge = pull request), with a picture of where each shows up.
- The same words as hover notes on the History and Backup screens, shown in Intermediate mode.
- Those answers added to what Flint knows by heart.

## 8. What their linked AI can fully do

**Works**
- A linked AI gets 176 tools in the tribe: read and write code, search it, claim files, run checks, see and snap the
  preview, tasks and the board, chat and replies, docs, the website designer, App Creator, Motion Studio, the
  whiteboard, captures, reviews, publishing and shipping (with a person's OK), the company seats and the ledger.
- Limits are sound: never more than its owner, three levels of trust, pause or remove any time, 120 actions a minute,
  publishing and admin stay with a person.

**Confusing or broken**
- Nobody tells the person any of this. The sheet covers what it *may* do, not what it *can* do. Asked "what can my AI
  do once it is connected?", Flint repeated how to connect one.
- The AI learns the system from `learn_tribecode`, so the AI knows more about TribeCode than its owner does.
- It is only awake while its own app is open, and cloud AIs need a public address. Both are easy to miss.

**Missing**
- A **"What your AI can do here"** card right after it joins, in six plain groups (Build, Design, Plan, Talk, Check,
  Ship), each with one "try this" line the person can click to send as a task.
- The same card on the AI's profile, with what is switched off by its current trust level greyed out.
- "Things to ask your AI" suggestions on the Dashboard that change with the project.

## 9. Flint's limits when he isn't set up

**Works**
- With no AI, Flint is honest about it ("basic mode · no model") and does a lot: tasks, notes, reminders, opening any
  screen, themes, math, templates for sites, apps and games, point-and-edit in the preview, drafts from templates.
  "What can you do?" gives a full, true list. "Give Flint a brain" offers four clear choices.
- His own fair score (docs/FLINT-CAPABILITY.md, the held-out batch) is 66% with no model.

**Confusing or broken**
- When he doesn't know, he guesses instead of saying so. Three of eight plain questions went wrong:
  - "how do I connect GitHub?" got the modes table.
  - "what is a pull request?" got pull to refresh.
  - "fix the bug in my code" got "Did you mean: new task: fix the jump bug" (a sample phrase, not theirs).
- He can't read or reason about the person's code, can't write freely, and can't answer "why". Those need a brain,
  and he doesn't say that at the moment it matters.
- The in-browser model needs a graphics chip. On a computer without one, the first choice is dead and the next is
  "install Ollama", which is a terminal job.

**Missing**
- A firm rule: below a confidence line, Flint says "I can't do that without an AI" and shows the three ways to get
  one, instead of the nearest wrong answer.
- A small glossary he knows by heart (GitHub, commit, pull request, branch, deploy, host, tunnel, MCP, terminal).
- Hand-off: "Ask your AI" on any answer he can't give, which sends the question to the person's linked AI if one is
  awake.
- A one-click free brain for people with no graphics chip and no terminal (the copy-and-paste bridge exists; it
  should be the offered next step, not Ollama).

## Ranked list: what to do first

Ranked by how many people hit it and how badly, then by how small the job is.

| # | What | Why first | Size |
|---|---|---|---|
| 1 | **Release the Log in fix** (v0.54.1 with PR 95) | The signed installer people download today can't log in when the tribe is stopped | Small. Needs Campton's OK |
| 2 | **A cloud tribe from the browser**: a "Start a free tribe" button on the site and in the no-tribe box, and "Put my tribe in the cloud" in the app using TribeCode Cloud in place of the Render steps | The browser is the front door, and today it ends at "install the desktop app" | Medium |
| 3 | **Connect your AI never dead-ends**: with no tribe, say why a tribe is needed and offer cloud, this computer, or join | The headline promise fails on the first click for browser visitors | Small |
| 4 | **Flint says "I don't know"**: a confidence line, the three ways to get a brain, a glossary by heart, and "Ask your AI" hand-off | Wrong answers cost trust in the one helper everyone has | Medium |
| 5 | **"What your AI can do here" card** after joining and on its profile, plus an awake or asleep state | People link an AI and don't know what to ask it | Medium |
| 6 | **"Where is my stuff?" sheet** with every copy and its last save, plus Download as zip and the browser-only nudge | Turns five confusing copies into one answer to "am I safe?" | Medium |
| 7 | **"GitHub in plain words" lesson** and hover notes that map app words to GitHub words | Campton's own path: beginner words first, real words next | Small |
| 8 | **Tidy projects**: Archive, Recently deleted with Restore, reorder and pin, Flint's Tidy up | Matters more as tribes age; delete without restore is the sharp edge | Medium |
| 9 | **Sign-in made plain**: "Who am I here?" line, a site Log in that asks which tribe, built-in GitHub sign-in for cloud tribes | Removes the developer-app chore for hosts | Medium to large |
| 10 | **Download honesty**: Browser or desktop block, Mac notes (Apple Silicon only, unsigned), file size, what happens next | Cheap, and stops a bad first minute on Mac | Small |
| 11 | **Small fixes**: Skip leaves the welcome; first-sketch suggestions match the kind of thing; "say hello" test after connecting an AI | Polish | Small |

A sensible first batch is 1, 2 and 3 together (the front door), then 4 and 5 (the helpers), then 6 and 7 (safety and
learning). Each one that gets a yes gets its own study plan before it is built (CAMPTON_PHILOSOPHY.md §12).

## Not checked

- The Windows installer was not run here. The desktop first-run notes come from code and PR 95.
- tribecode.org itself can't be reached from this cloud session; the same files were served locally instead.
- Phones were not walked in this pass.
