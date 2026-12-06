# Messages window, Tribe ID and flat emoji: study plan

Status: building wave 1 (branch `feat/dm-window`, local commits, not released)   ·   Follows [`DESIGN-PHILOSOPHY.md`](DESIGN-PHILOSOPHY.md)

## The ask

Campton, 2026-12-06, in full:

> Make the tribe icon look less pressed in and more visible. Make the emojis more flat and matte rather than stylized
> the way that they are, and upgrade the fitting of them a little bit better. And move the friends icon from the top
> right to the bottom left, where it'll open not only friends but a DM messages window. With our stylization, make sure
> our stylization across tribe code is in a designphilosophy.md that you reference through any change, and as well for
> this. So complete feature set of direct messaging and all of our call features in a sleek looking window for everyone
> to be able to use to not only message other people with the tribe ID or lens ID, whatever we go with. They're
> cryptographic, locally stored, but also future able to put online in many ways, because this is a peer-to-peer
> situation. So think about that. Do a Fable deep research, assessment, plan, and build out. Allow people to message
> their agents directly, talking to them through any means necessary with whatever brain they choose, whether it's
> ChatGPT or whatever, or their Claude subscription, or whatever bakes in more easily, so that we can have an overlay
> instead of referencing browser logins or things like that. Make sure we're clever in all ways, and upgrade our firm
> environment with complete considerations and a Fable pass.

## What it's for

A person in a tribe wants one place for people: who their friends are, the private chats with them, a call one tap
away, and the same for their own AI helper. Today those are spread over the top bar (People), the chat header
(switcher, call), the profile card and the session sheet. The Messages window puts them in one sleek window that opens
from the bottom-left strip where "you" already live, and gives every person an ID they own, so a friendship is not
tied to one computer's member list.

## Assessment of today (what exists, read from the code)

| Area | Today | Gap |
|---|---|---|
| Direct messages | `app/ui/dm.js` + `server/dm.js`: 1:1 channels `dm-<a>-<b>`, typing, unread, shown in place of #general in the chat view. Reactions, replies, pins, voice notes, pictures through `chatx.js`. | No window of its own. A DM takes over the main chat. |
| Private messages | `app/ui/e2ee.js`: each device makes a P-256 key in the browser (not extractable, IndexedDB); messages are sealed per device (ECDH, HKDF, AES-GCM). The server stores only ciphertext. A 10-group safety number. | Keys are per device and per tribe. They encrypt, they do not say *who* someone is across tribes. |
| Friends | `peoplepanel.js`: the People button (top right) opens a side panel, tabs "This tribe" and "Friends". Friends are starred member ids in `.tribe/friends.json`. | No ID to share. A friend exists only inside one tribe. |
| Calls | `huddle.js` (WebRTC mesh, up to 6) + `call.js` (stage, video, screen share, reactions, polls) + `captions.js`. `TribeCall.callPerson(id, { video })` rings one person privately. | Reachable from the chat header only. |
| Agents | `/api/pets`: one helper each, with a brain: the tribe's AI, a transferred brain (copy a prompt into your own ChatGPT or Claude, paste the profile back; `TribeSession.helper()`), or your own key kept on your device (`pet-think`). Its DM answers its owner. `agentyoke.js` covers a connected agent (MCP). | The brain choice lives in the session sheet. Nothing lists "your AIs" next to your people. |
| Identity | Member ids and bearer tokens per tribe. Ed25519 is used once, for signed work feeds (`server/workfeed.js`). "Lens ID" does not exist in either codebase yet. | No personal cryptographic ID. |
| Tribe icon | `rail.css`: the tribe you are in drops to the canvas color with an inset border and its face shrinks from 44 to 36px ("pressed in", by design). | Reads as sunk and dim. |
| Emoji | System emoji everywhere (Segoe UI Emoji on Windows, Apple, Noto). Faces use `62cqmin` of the tile. | Different and glossy per device; a dim tint behind faces. |

## Research

**Bringing your own ChatGPT or Claude without keys**

- OpenAI: "Sign in with ChatGPT" lets Plus and Pro subscribers spend plan usage in third-party apps (scope
  `chatgpt.tokens.use.direct`), announced 2026-09-29 with 16 partners. The docs aim it at open-source and locally run
  apps; others apply through a form. Weekly per-app caps; no image generation or file search on plan-funded calls.
  Source: [WorkOS write-up](https://workos.com/blog/sign-in-with-chatgpt-plan-usage-scope).
  TribeCode is open-source and runs locally, so it likely qualifies, but it needs Campton to register a client.
- Anthropic: since 2026-02-20 the terms bar third-party apps from routing requests through Free, Pro or Max
  credentials, enforced from 2026-04-04. The Claude Code CLI itself (including `claude -p`) on the person's own
  machine is the allowed path. Source: [status summary, 2026-06](https://zenn.dev/ryoushin/articles/addd79c36e4e19).
  This matches our own rule (`CAMPTON_PHILOSOPHY.md` §7.1.2): never handle Claude tokens.
- What that means for us, in order of ease:
  1. **Transferred brain** (built): copy one prompt into your own ChatGPT or Claude app, paste the profile back. No
     key, no sign-in, works for any chat AI. The helper then thinks on the tribe's computer.
  2. **The tribe computer's Claude Code** (built, `scripts/claude-helper.js`): `claude -p` on the host's own machine,
     with the host's own subscription, used the way Anthropic allows.
  3. **Your agent joins** (built): Claude Code, Codex, Cursor or the ChatGPT app connect over MCP with your access.
  4. **Your own key** (built): stays in your browser; the browser asks OpenAI or Anthropic directly.
  5. **Sign in with ChatGPT** (later): a real one-tap "My ChatGPT" once Campton registers TribeCode with OpenAI.

**A personal cryptographic ID**

- Ed25519 is the common denominator for local-first identity: `did:key` (the `z6Mk…` form), iroh endpoint IDs,
  libp2p peer IDs, SSH keys and Matrix device keys are all Ed25519 public keys. Nostr uses secp256k1, so an Ed25519
  ID is not a Nostr key; a Nostr bridge would need a second key signed by the first.
- WebCrypto has Ed25519 in every engine: Firefox 129 (2024-08), Safari 17.0, Chrome 137 (2025-05).
  Source: [IPFS blog](https://blog.ipfs.tech/2025-08-ed25519/). Node has had it for years (`node:crypto`).
- iroh shows the shape of "put it online later": the key is the address ("dial by public key"), relays on public
  servers help two devices find each other and carry data when a direct path fails, and traffic stays end-to-end
  encrypted. Source: [iroh docs](https://docs.iroh.computer/what-is-iroh). Tailscale Funnel (already used for tribe
  links) gives a tribe computer a stable public address without any of this.

**Flat emoji sets**

| Set | Licence | Notes |
|---|---|---|
| Twemoji (jdecked fork, 17.0) | Graphics CC-BY 4.0, code MIT | The flattest: solid shapes, no gradients. Exists as one color font ("Twemoji Mozilla", COLR, about 0.5 MB woff2). |
| Fluent Emoji Flat | MIT | Flat, a little more detail. Only as separate SVG files (thousands), no ready font. |
| OpenMoji | CC BY-SA 4.0 | Outlined style, share-alike. Does not match our look. |
| Noto Color Emoji | OFL | Not flat (gradients). |

Chosen: **Twemoji as a font**. One lazy file gives flat emoji everywhere at once (messages, the composer, the picker,
faces) with no change to any markup, and browsers only download it when an emoji is on screen. CC-BY needs a credit,
which goes in `NOTICE`. If Campton prefers a no-credit licence, Fluent Flat is the alternative and needs a font built
from its SVGs.

## Gaps filled

- **Which ID.** "Tribe ID" for now: one per person per device, made on first use. If Lens gets the same scheme later
  it can be the same key, so the format carries no product name inside it (see Design).
- **Where the key lives.** In the browser's IndexedDB on the person's device. The private half never goes to the
  tribe's computer, a backup, an export or a URL. Only the public half is published to the tribe.
- **A device that can't make one** (an old browser, or a plain `http://` address on Wi-Fi, where browsers switch
  WebCrypto off): the window says so in one line and everything else still works. No fallback to weaker crypto.
- **A new device** gets a new ID today. Moving an ID to another device (a backup phrase or a QR hand-off) is wave 2.
  Until then the window says "This ID lives on this device".
- **Adding a friend by ID.** If they are in this tribe they are starred at once. If not, the ID is kept on this
  device as "Saved, not reachable yet", which is honest and is exactly the list a relay will use later.
- **Signed messages.** Each direct message carries a signature from the sender's ID. The tribe's computer checks it
  on the way in and each reader's device checks it again. An unsigned message still works (older apps, devices
  without a key); it just has no "Signed" mark. Nothing breaks.
- **What a signature does not do.** It proves which ID wrote a message. It does not hide the message (sealing does
  that, `e2ee.js`) and it does not prove the ID belongs to the person you think (compare IDs in person, like the
  safety number).
- **Calls from the window** use the same private 1:1 call as the chat header. No second call path.
- **Agents.** Your helper sits at the top of the window's list. Its brain is one choice of four, with the tier it
  runs in said plainly. No AI at all: the helper row offers to make one, and the rest of the window is unaffected.
- **Phones.** The window is a full-screen sheet: list first, a thread slides over it, back arrow returns.
- **Unread** is the existing DM count, shown on the bottom-left button.
- **Reduced motion.** The window appears without the grow.
- **Privacy.** IDs are public by nature; they are shown shortened and copied in full only on a tap. No ID, key or
  token goes in a URL. The QR holds only the public ID.

## Design

### Tribe ID

```
private key   Ed25519, made by WebCrypto in the browser, kept in IndexedDB ("tribecode-id")
public key    32 bytes
Tribe ID      "tc:" + did:key multibase  =  "tc:z" + base58btc(0xED 0x01 + public key)     e.g. tc:z6MkhaXg…2doK
              (replace "tc:" with "did:key:" and it is a standard did:key)
short form    tc:z6Mk…2doK   (first 4 and last 4 of the key part) for lists
```

- **Publish** (`POST /api/identity { id, at, sig }`): the device signs `tribecode-id-v1|<member id>|<at>` and the
  tribe's computer checks the signature against the key inside the ID before it links the ID to the member
  (`.tribe/identities.json`, public keys only).
- **Look up** (`GET /api/identity` for everyone you can see; `GET /api/identity/find?id=`).
- **Sign a direct message**: `sig = { k: <Tribe ID>, h: sha256(payload), s: Ed25519("tribecode-dm-v1|<channel>|<cid>|<h>") }`
  where the payload is the ciphertext for a private message and the text otherwise. The server keeps `sig` only when
  it verifies and the ID is the sender's.
- **Later, online** (not built): the same key signs a small "where to reach me" record (the tribe links a person is
  in, or a relay address). A relay or directory only stores signed records and ciphertext addressed to an ID, so it
  needs no trust. Candidate carriers, in order of fit: our own tiny relay next to the Tailscale Funnel link; iroh
  (the ID is already a valid iroh key); a Nostr bridge. The contacts kept on the device ("not reachable yet") are
  the queue for that.

### The Messages window

- **Where:** the People button moves from the top right into the bottom-left strip, between the name and the bell
  (desktop). On phones it stays in the top bar, because the strip is inside the side panel there.
- **Desktop:** a 920x620 window on a flat scrim, 1px border, raised one step, growing from the button. Left column
  (300px): search, tabs Chats and Friends, the list. Right: the thread.
- **Chats tab:** Your AI helper first, then conversations by latest message, then everyone else in the tribe.
- **Friends tab:** Your ID card (short ID, Copy, Show QR), Add a friend by ID, starred friends, saved IDs.
- **Thread:** header with face, name, the honest privacy line, and Call, Video, Share screen, Captions, plus
  "Open in the full chat" for voice notes, files and search. Messages are drawn by `chatx.js` (one renderer), so
  reactions, replies and edits work as in the chat. A composer with emoji. Pictures, voice notes and files stay in the
  full chat for now (one tap from the header).
- **Helper thread:** the same thread, plus a "Brain" button: The tribe's AI · My ChatGPT · My Claude · My own key.
- **Phone:** full screen, list then thread.

### Tribe icon

The tribe you are in steps up (raised surface, clear 1px border) and keeps its face at full size. Emoji faces sit on
a clearer tint of the project color with a 1px border of the same hue.

### Emoji

`emojiflat.css`: the "Tribe Emoji" font face, limited to characters that are emoji by default (plus hearts and a few
weather signs), first in the font stacks. Fitting rules for the picker, reaction chips, faces and big emoji-only
messages.

## Waves

1. **This pass (built):** DESIGN-PHILOSOPHY.md; tribe icon; flat emoji font; People button moved; Messages window
   (chats, friends, thread, calls, helper with brain choice); Tribe ID (make, publish, show, copy, QR, add by ID,
   signed DMs, saved IDs); tests.
2. **Carry the ID:** move an ID to another device (QR hand-off or a backup phrase); show "Signed" history per friend;
   voice notes and files inside the window; group DMs.
3. **Reach beyond one tribe:** signed "where to reach me" records; friend requests across tribes over the tribe
   links; a small relay; the saved-ID queue drains.
4. **My ChatGPT in one tap:** Sign in with ChatGPT once TribeCode is registered; keep the transferred brain as the
   no-setup path.
5. **Lens:** the same ID scheme in Lens, so one person is one ID across Campton's products.

## Decisions

- 2026-12-06 **decided:** Ed25519, did:key form, prefix `tc:`. Private key stays in the browser.
- 2026-12-06 **decided:** Twemoji as a font, CC-BY 4.0 credited in NOTICE.
- 2026-12-06 **decided:** on phones the People button stays in the top bar. (It is hidden there while Chat is open, as before; the chat's own switcher lists DMs. **open:** give phones a Messages entry in the bottom rack.)
- 2026-12-06 **decided:** "selected" uses the themed `--raised` token (lighter than the rail in every theme), with `--edge-pop` as the 1px border.
- 2026-12-06 **decided:** no Claude subscription sign-in inside TribeCode (Anthropic's terms and our own rule).
- **open:** the name, "Tribe ID" or "Lens ID". The format works for either.
- **open:** register TribeCode for Sign in with ChatGPT (needs Campton's OpenAI developer account).
- **open:** whether the key should be exportable by default (today: yes, so wave 2 can move it; it is never sent).
- **open:** Twemoji (credit required) or a Fluent Flat font we build ourselves (MIT).

## Proof

See the bottom of this file after each wave.

### Wave 1 (2026-12-06)

- `app/test/msgwin_test.js`: desktop and phone; the button is in the bottom-left strip and gone from the top right;
  the window lists chats and friends; two people get Tribe IDs; add by ID stars the friend; a DM sent from the window
  arrives signed and verified and reads on both sides; call buttons are there; the helper row and brain choices; the
  emoji font face is declared and the tribe tile is raised, not sunk.
- `app/test/identity_test.js`: the server accepts a real proof, refuses a forged one, refuses a signature from
  another ID, and never stores a private key.
- Not checked on a real device: iPhone Safari drawing the color font (it falls back to Apple's emoji if it does
  not), real calls from the window, a real ChatGPT or Claude writing the transfer block.
