# Reply threads and links to a message

Study plan, written before the build as `CAMPTON_PHILOSOPHY.md` §12 asks. Status: built.
Numbers 6 and 7 of `docs/FEATURES-NEXT.md`.

## What a person hits today

- A reply shows a quote of what it answers. To follow one question through a busy chat you jump from quote to quote, and
  the question itself never shows that it was answered.
- "Look at this message" can't be said with a link. A quote of something old answered "That message is further back than
  what is loaded" and stopped there.

## What this adds

1. **"3 replies" under a message that was answered.** It opens **Replies**: the first message, everything that answers it
   (and answers to those), and a box to reply. The chat stays where it was. On a phone it is a sheet.
   The replies stay in the chat as well: nothing is hidden, so nobody misses an answer because it was in a thread.
2. **Copy link** in a message's menu, for channels. The link opens the tribe at that message and highlights it. Pasted in
   this tribe's own chat it opens in place, not in a new tab.
3. Pressing a quote of an older message loads the chat back to it instead of giving up.

Not there on purpose: private conversations have no **Copy link** (nobody else could open it), and no thread has its own
unread count (one more thing to clear).

## How it works

- `GET /api/chat/<channel>/thread/<id>` (`server/chatx.js`): walks up from the message to the first one, then collects
  every answer below it in one pass over the channel, 500 at most. Same access rules as reading the channel.
- `app/ui/threads.js` + `threads.css`: the count (from the messages on screen, set in chatx's `regroup`), the panel, and
  the links. Messages are drawn by chatx, so reactions, menus and edits work inside the panel.
- The link is `<the tribe's address>/#/msg/<project>/<channel>/<id>`. Opening it goes through `TribeMsgSearch.jump`,
  which already knows how to switch project and channel and load older messages. Someone who isn't in the tribe sees the
  page they would see on any link to it.

## Test

`app/test/e2e_threads.py`: the count, the panel, replying in it, a reply arriving while it is open, a reply to a reply,
a link copied and opened by a friend, an old message, a project the friend can't see, phone size.
