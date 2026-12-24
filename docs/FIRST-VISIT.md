# A friend's first visit

Somebody taps an invite link, often on a phone and often on a mobile line. This page is about the minutes after that: how
long it takes, what comes up on the screen, and how they hear that somebody wrote to them. It is the study plan for step 7
of the scan of 2026-12-23 and says what was built (CAMPTON_PHILOSOPHY.md §12).

## What was wrong

| On a phone | Before | Now |
|---|---|---|
| The join page | 2.55 MB | 0.25 MB |
| The app, the first time | 31.2 MB, 880 requests | 4.9 MB, 250 requests |
| Opening the tribe again | 5.5 MB | 0.13 MB |
| On a slow line, from **Join** to the chat | 44 s | 14 s |

"A slow line" is 1.6 Mbit/s with 150 ms of delay, about a weak 4G signal, with eight seconds to type a name. The numbers
come from Chrome on one computer, not from a real phone. On a computer the app was 12 MB the first time, and is 4.9 MB now.

- **Everything came twice, and unpacked.** A phone opens the tribe at a link of its own (`/m/<key>/`). That link sent each
  file unpacked and in full, at every opening. Then the offline worker fetched all of the app's code once more.
- **Fonts and words nobody needed yet.** The app's five fonts were 2.9 MB, and Flint's word table is 1.3 MB.
- **Nothing happened while somebody typed their name.** The app began to load after **Join**.
- **Welcomes on top of each other.** The page didn't know which look the tribe has until the tribe answered. On a slow line
  that takes seconds, so the welcome of the classic look came up first and the newcomer's guide on top of it.
- **Wrong words in the first seconds.** Until the tribe had answered, a friend read "Offline · saved here", "Just you here so
  far" and "Start a tribe server to chat". Those are for somebody with no tribe. With the tribe's computer off they stayed.
- **Flint's hello over the first message.** Seconds after the guide, a card said "Good evening, Jen. Nothing new since
  yesterday." to somebody who had joined a minute ago, on top of what the friend had written.
- **Mentions were easy to miss.** The bell is hidden on a phone. A tap on a mention opened whichever chat was last on
  screen, not the one it came from.

## What changed

**It loads faster**

- A phone's own link sends its files like any other page: packed, with a tag, so the next time the answer is "unchanged"
  (`sendFile` in `server/index.js`, used by `server/devices.js`).
- The join page fetches the app from the first tap in the form, with a thin line after **Join** if it isn't all there yet
  (`app` in `app/ui/join.html`). The server lists the files on the page (`early()` in `server/shellbundle.js`). With Data
  Saver on, nothing is fetched early.
- The offline worker no longer fetches what the page saves by itself (`worker()` in `server/shellbundle.js`).
- The Guide, which the app reads at every opening, is packed and answers "unchanged" too (`server/guide.js`).
- Each font comes in two parts: the letters of western Europe (about 45 KB a weight), and the rest only when a page shows
  one of them. `python3 scripts/app-fonts.py` makes them from the full fonts in `scripts/fonts/`.
- Flint's word table comes when somebody turns to Flint or presses Ctrl K. On the host's own computer it still comes by
  itself ([FLINT-MEANING.md](FLINT-MEANING.md)).

**One welcome at a time**

- The page from the tribe's server says which look the tribe has (`<meta name="tribe-look">`), so the right one is there
  from the first moment. A first launch opens on the chat, without passing by Home.
- The newcomer's guide comes alone. The "You're in" card on a computer waits until it is closed. A tap beside the guide
  closes it for good; it used to come back whenever the line dropped.
- Flint's daily hello begins the day after somebody joined (`app/ui/flintgreet.js`).
- Until the tribe has answered, the status says "Connecting…" and the chat "Loading…". With its computer off, the chat says
  that earlier messages show when the tribe is back (`chatWaits` in `app/ui/app.js`, `opening` in `app/ui/tribestatus.js`).
- When the line drops the question about the look, the page keeps the look it has and asks again.
- When a new version arrives, the page loads again by itself once nobody is typing or in a call (`whenQuiet` in
  `app/ui/selfheal.js`). The offline worker used to do it in the middle of a sentence.

**Mentions on a phone**

- **More** in the tab bar counts what waits in the inbox, and **Inbox** is the first row behind it. A dot on **Chat** says
  that somebody wrote while another screen was up.
- A tap on a mention or a private message opens the chat it came from, also in another project.
- What you see in the chat on screen counts as read at once, on every device.

## What is left

The app's own scripts are 3.1 MB packed, 2.4 MB of it in one bundle. Splitting them so that a screen brings its own code
would help most, and is a project of its own. The emoji font is the next biggest, 0.5 MB.

The desktop app's page doesn't come from the tribe's server, so it goes by the look the tribe had the last time.

A phone keeps the last 60 messages of the chat, but shows them only once the tribe answers. Showing them right away would
help most when the tribe's computer is off.

## Tests

- `app/test/first_visit_live_test.js`: what each address sends and how much, with limits, so it can't grow back unnoticed.
- `app/test/e2e_first_visit.py`: a friend's first minutes on a phone and on a computer, in a browser.
- `app/test/e2e_look_noflash.py` and `app/test/e2e_tribe_jump.py`: the look and the screen at the first launch.

![More on a phone, with one mention waiting](screenshots/first-visit-more.png)
