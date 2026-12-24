# Desktop Home and an easy start: study plan

Status: built, released in v0.54.1 · Owner thread: TribeCode project, "Simplify desktop Home and tribe startup"

## The ask

Campton, 2026-12-16:

> I think we're still missing messages and DMs from the home board on the desktop app in window version. And I think
> that the bottom left alignment of profile picture and text and just you on this computer is maligned and kind of
> bloated and doesn't make sense for the average user. And then how a tribe is online doesn't really make sense for the
> beginner as well. It should be easy startup with as little hassle as possible. And every feature that makes sense in
> the person's main own dashboard, like messages and other things like that.

## What we found (desktop simulation, `app/test/e2e_demo_desktop.py` setup, 1400x900)

1. **Messages and DMs vanish from Home on the desktop.** Home shows its personal parts (Right now, Your tasks,
   Messages with DMs, Your helper's room, your tribes) only once the tribe has a real project (`hubOn` in `hub.js`).
   The desktop app always makes one blank first project ("My Tribe"), so until you build something Home is only the
   big "Make your first project" card. The browser at tribecode.org usually has a project already, so it looked fine
   there. The Home sidebar has no Messages row either: your DMs live behind a small people icon in the bottom-left bar.
2. **The bottom-left block** shows your name, then "Just you · on this computer" wrapped onto two lines, with a dotted
   underline and a second dot next to the avatar's own dot. Three ideas in a 200px corner.
3. **"Is my tribe online?"** A beginner meets "Just you · on this computer", "Online · friends can join",
   "Offline · saved here", a grey ring on the logo and a "Start hosting" suggestion before they have done anything.
4. **First launch on the desktop** starts nothing: you pick a name, then a welcome card, then "Make your first project"
   with Start building or Join with a link. Your tribe only exists after you press Start (the feat/setup-local rule).

## Design

### Part 1: Home and the bottom-left block

- **Home has your personal parts from day one.** As soon as you are in a tribe (you have a key), Home shows Right now,
  Your tasks, Messages (DMs and @mentions first), Your helper's room and your tribes, project or not. While the first
  project is still blank, the "Make your first project" card sits on top as the one hero, and Right now steps aside
  (it would be a second hero saying the same thing). Offline, Messages shows what this device last saw.
- **A Messages row on Home's sidebar**, right under Home: it opens the Messages window (friends, DMs, calls,
  `msgwin.js`), with the unread count. The bottom-left people icon stays for inside a tribe.
- **The bottom-left block is one tidy row**: avatar, your name, and one short status word under it on one line. No
  underline, no second dot (the avatar's dot already says it). The long sentence is the tooltip, and a click still
  opens "Where your tribe lives".
- **Short status words** (`TribeStatus.describe()` gets a `short` field; other places keep their longer labels):

  | state | short word |
  |---|---|
  | running here, nobody else yet / online, friends can join | Online |
  | friends connected | 2 friends here |
  | no tribe yet, or a project kept on this device | Private |
  | connecting, cloud waking | Connecting… / Waking up… |
  | the tribe's computer is off | Offline (· 3 waiting) |
  | through the GitHub copy | Via GitHub |
  | demo | Demo |

### Part 2 (Campton chose it 2026-12-16): start the tribe by itself

The desktop app starts your tribe on this computer right after you pick your name, so Home opens ready (Messages,
tasks, helper, invite link) with no Start building step. Friends still reach it only with an invite link. This reverses
the feat/setup-local rule ("nothing starts until you press Start"). Host switched off in Settings stays off. If the
start fails, the start card's Start building is still there and says what went wrong. (`autoStartFirst` in `app.js`,
after `TribePersonalize.then`.)

The start takes a while the first time. What somebody makes or opens in those seconds stays: a first project moves
into the new tribe once it runs, and joining a friend's tribe meanwhile stops the start (2026-12-24, before that the
project was gone; `e2e_first_start.py`).

## Gaps filled

- **No AI:** nothing here needs one.
- **Phones:** Home's order is unchanged on phones; the userbar on phones keeps its place in the side panel.
- **Reduced motion:** no new motion.
- **One way:** the Messages row opens the existing Messages window; no second inbox.

## Proof

- `app/test/e2e_home_easy.py`: a tribe with only the blank first project shows Messages (with a DM), Your tasks and
  Your helper's room under the start card; Right now steps aside; the Home sidebar has Messages and it opens the
  Messages window; the bottom-left status is one line, a short word, no underline; the simulated desktop app starts
  its tribe by itself once Make it yours is done.
- `e2e_desktop_login`: a cleared app now starts its tribe by itself (no Log in needed), and so does one
  with a leftover address of a device-only tribe; with Host switched off, Log in says so and starts it. `e2e_hub`: Home's rows now include Messages.
- Tests that read the old status words updated (`e2e_online_modes`, `e2e_local_first`, `e2e_polish_wave`).
- Screenshots `docs/screenshots/home-easy-*.png` at 1400x900 and 390x844.

## Decisions

- 2026-12-16 (Claude, reading the ask): "missing messages and DMs" = Home on a tribe whose only project is still blank,
  which is every new desktop tribe. Kept the start card, added the rest under it.
- 2026-12-16 Campton chose "Yes, start it by itself" for the desktop's first launch.
- 2026-12-16 (Claude): Windows may ask once to allow TribeCode on the network when the tribe first starts (the server
  listens beyond this computer). Listening on this computer only until sharing is on stays an open item
  (docs/OVERHAUL-PLAN.md Stage 0).
- 2026-12-16 (Claude): "Private" for a tribe nobody else can reach yet, "Online" once it runs. Campton may prefer
  other words.
