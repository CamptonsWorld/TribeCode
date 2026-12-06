# Session panel and the bar above Messages: a calmer design (study plan)

Campton, 2026-12-06: "Make the session panel way more user intuitive with collapsible windows and more obvious sections,
and with a simple and advanced mode. Tuck it away, but also include the best of it into the main way TribeCode works.
Make the top of the messages channel less intrusive and glitchy."

## What was wrong
- **The bar above Messages** was a row of five or six pill buttons (Preview, Full screen, Download, How it works, a
  solid orange Session panel). It wrapped onto two lines on narrow windows, so the chat jumped. It looked louder than
  the channel header under it.
- **The Session panel** was one long scroll of ten headings with the same weight. The link, requests, people, helpers,
  the project brain, notes and summaries all competed. Nothing said what needs you now.

## The design
### The bar (one slim row, fixed height, never wraps)
- Left: your helper (`Talk to Nova`) or `Bring your AI helper`. This is the one thing a guest should do.
- Right, quiet ghost buttons: **App** (one menu: See it here, Full screen in a new tab, Download a copy), a **?** for How
  it works, and for the host **Session** with a small count of what waits for you.
- Fixed 44px height and `nowrap`, so the chat never moves. Redraws only when something it shows changes.

### The panel
- **Hero card**: the link, Copy, and "2 guests · ends Tue 12:15". One hero per screen (DESIGN-SYSTEM section clarity).
- **Simple | Advanced** switch at the top. Remembered on this device.
- **Collapsible sections** (`<details>`): each summary shows an icon, a clear title, a count and a one-line hint, so a
  closed section still tells you its state ("Nothing waiting", "Dani, Jen").
  - Simple: Waiting for you (with Push a change through), People, AI helpers, The app.
  - Advanced adds: Recommended next, Project brain, Sum up the chat, Notes for every AI, role pickers, All privileges,
    Copy my own link.
- Open and closed sections are remembered. Waiting for you opens by itself when something waits.

### The best of it in the main TribeCode
- **Download a copy** (one HTML file that opens offline) joins the preview's More menu in every tribe, not only in
  sessions.
- The App menu is the same pattern as the preview's own buttons, so nothing new to learn.

## Rules kept
Tokens only, 1px borders, no shadows or gradients, Inter everywhere, tap targets at least 36px, motion through
`--dur-*`/`--ease-*` and off with reduced motion. Plain words: no "host" on guest screens.

## Test
`app/test/session_panel_test.js`: the bar is one row at 44px, the App menu has the three actions, the panel has the
hero, Simple hides the advanced sections, Advanced shows them, the choice and open sections survive a reopen, and the
preview More menu in a normal tribe has Download a copy. Desktop 1400x900 and phone 390x844.
