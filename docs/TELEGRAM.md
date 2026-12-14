# Flint in Telegram: study plan and wave 0

## The ask

ORION, 2026-12-14: add Flint to the UCPS leadership Telegram chat, and make TribeCode easy to use from Telegram and the
other chat apps people already use. The full plan (every chat app compared, how it spreads, the holes, decisions) is the
doc "TribeCode in Telegram and every chat" in the UCPS project. This file covers what is built.

## What it's for

Jen relays messages between the UCPS Telegram group and the tribe by hand. With Flint in the group, anyone there writes
@flint and gets an answer from what the tribe knows, and the question and the answer show up in the tribe.

## Research (checked 2026-12-14)

- Bots in groups have privacy mode on by default: they see commands, replies to them and service messages only. To hear
  "@flint" the bot needs privacy mode off (BotFather `/setprivacy`, Disable, then add it again) or to be a group admin.
  `/flint …` and replies to the bot work either way. `getMe` reports `can_read_all_group_messages`.
- `https://t.me/<bot>?startgroup=<code>` lets a person pick a group; Telegram then sends `/start@<bot> <code>` there.
- Long polling (`getUpdates`) needs no public address, so it runs on a laptop. A group allows about 20 bot messages a minute.
- Bots can now talk to bots (Bot API 10.0) and the docs warn about loops.
- Sources: [bot features](https://core.telegram.org/bots/features), [Bot API changelog](https://core.telegram.org/bots/api-changelog).

## Design (wave 0, built)

`server/telegram.js`, `app/ui/telegram.js`, Settings › Tribe & admin › Telegram (host and admins).

1. The host pastes the BotFather token. The server checks it with `getMe` and keeps it in `.tribe/secrets/telegram.json`
   (never in a backup, never sent to a browser). It registers the `/flint` command.
2. **Add to a group** opens the `startgroup` link. The group's `/start@bot <code>` links it. A group the bot was added to
   another way shows in a list with **Link this group**.
3. **Mentions only** (default): a message with @flint, @<bot>, `/flint` or a reply to the bot is posted in the chosen
   channel as "<name> (Telegram)" (a builder of that project only, who can't sign in), and goes to Flint
   (`flintChat.onPost`). Flint's answer goes back to the group as a reply, with an **Open tribe** button when the tribe has
   an https address. A reply in the tribe to a Telegram message goes back to the group too.
4. **Mirror the chat**: everything in the group is posted in the channel, and everything in the channel goes to the
   group as "Name: text". The group is told when it is turned on or off.
5. Bots are ignored (no loops). Removing the bot from the group unlinks it and says so in the tribe.

## The bot's picture

`assets/brand/flint-avatar.png` (640×640, Flint's still frame on the canvas color) is the picture for a Flint bot: in BotFather send `/setuserpic`, pick the bot, and send this file.

## Waves

- Wave 0 (this): the above.
- Wave 1: Open tribe as a Telegram Mini App, signed in with Telegram's signed identity; link a Telegram person to their
  tribe account in one tap.
- Wave 2: a hub bot on the tribecode.org relay (Guest Mode, "start a tribe for this chat", managed branded bots). Needs
  the cloud farm on a VPS.
- Wave 3: ChatGPT app and Claude connector directory listings. Wave 4: Discord and Slack adapters.

## Proof

`node app/test/telegram_live_test.js`: a fake Telegram on this computer; token checks, the group link, @flint, /flint and
replies, private talk staying private, bots ignored, tribe replies going back, Mirror from the Settings screen, unlink.
