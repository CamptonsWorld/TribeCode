# Settings for running a tribe

Every option and environment variable TribeCode reads, for people who run it from source, on a server or in Docker. **You don't need any of this for the desktop app or TribeCode Cloud:** everything a normal tribe needs is in the app's own Settings.

Where to run a tribe, step by step: [HOSTING.md](HOSTING.md) (your own server), [CLOUD.md](CLOUD.md) (Render and other free hosts).

- An option on the command line wins over an environment variable, which wins over the default.
- Secrets (keys, client secrets) go in the environment or in the app's Settings, never on the command line, where other programs can see them.
- `app/test/config_doc_test.js` checks that every setting the server reads is on this page.

## Start it

```bash
npm start                                          # http://localhost:4747, tribe folder ~/TribeCode
npm start -- --port 4800 --dir ~/tribes/pixel --name "Pixel Crew"
node server/index.js --port 4800                   # the same, without npm
node bin/tribecode.js ~/my-project                 # starts it, makes the folder a project, prints your Claude's line and a friend's link
```

| Option | Environment | Default | What it does |
|---|---|---|---|
| `--port` | `TRIBE_PORT`, `PORT` | `4747` | The port. `PORT` is what Render, Koyeb and Railway set. |
| `--dir` | `TRIBE_DIR` | `~/TribeCode` | The tribe folder: everything the tribe makes ([DATA.md](DATA.md)). |
| `--host` | `TRIBE_HOST` | `0.0.0.0` | Which network address to listen on. `127.0.0.1` keeps it to this computer. |
| `--name` | | `My Tribe` | The name of a new tribe. Later, rename it in the app. |
| `--public-url` | `TRIBE_PUBLIC_URL` | | The https address people reach this server at, behind your own proxy. The variable also turns on cloud mode (below); the option doesn't. |
| `--repo` | `TRIBE_REPO` | | A code folder for the first project. |
| `--ollama` | `OLLAMA_HOST` | `http://localhost:11434` | Where Ollama answers. |
| `--model` | `TRIBE_MODEL` | a Qwen model if there is one, else the first | Which Ollama model to use. |
| `--site` | `TRIBE_SITE` | the GitHub Pages site of your `origin` remote | The website invite links open through. `off` makes plain links to the server. |
| `--ui` | `TRIBE_UI` | `app/ui` | The folder with the web app's files. |
| `--dev` | | off | Open tabs reload when the web app's files change. `npm run live` uses it and also pulls new commits every 20 seconds. |
| `--exit-with-parent` | | off | Stop when the program that started it stops. The desktop app uses it. |

`node bin/tribecode.js` also takes `--share`: a link that works from anywhere, not only on your Wi-Fi.

## On a server or a cloud host

In **cloud mode** nobody sits at the server, so the first person to open it claims the tribe with a setup code. It turns on when `TRIBE_CLOUD`, `RENDER` or `TRIBE_PUBLIC_URL` is set. The `Dockerfile` sets `TRIBE_CLOUD=1`, `TRIBE_DIR=/data` and `TRIBE_HOST=0.0.0.0`.

| Environment | Default | What it does |
|---|---|---|
| `TRIBE_CLOUD` | off | `1` turns on cloud mode. |
| `TRIBE_SETUP_CODE` | a new one each start, printed in the log | The code that makes the first person the host. Set a fixed one on a host that wipes its disk: it is also the key that seals **cloud save**, the copies members' browsers keep so the tribe comes back after a wipe. |
| `TRIBE_KEEP_AWAKE_HOURS` | `3` | For this long after someone used the tribe, the server visits its own address so a free host doesn't put it to sleep. `0` turns that off. |
| `TRIBE_VAPID_PUBLIC`, `TRIBE_VAPID_PRIVATE` | made once, kept in the tribe folder | The key pair for phone notifications. Set them where the disk is wiped, or phones have to turn notifications on again. `node scripts/dev/vapid-keys.js` makes a pair. |
| `TRIBE_RELAY_NAME` | | Opens the permanent link `<name>.tribecode.org` at start. |
| `TRIBE_RELAY_KEY` | made once, kept in the tribe folder | The key that owns that name. Set it where the disk is wiped. `node scripts/dev/relay-key.js` makes one. Whoever has it can be the server behind the name. |
| `TRIBE_RELAY` | `tribecode.org` | The relay to use ([relay/README.md](../relay/README.md)). `off` never opens a relay link. |
| `TRIBE_MOVED_TO` | | The new https address of a tribe that moved. This server then sends everyone there. `scripts/moved-server.js --to <address>` does only that and needs no tribe folder. |

`RENDER`, `RENDER_EXTERNAL_URL`, `KOYEB_APP_NAME`, `RAILWAY_ENVIRONMENT` and `FLY_APP_NAME` are set by those hosts. TribeCode reads them to know where it runs.

## Who can come in

| Environment | Default | What it does |
|---|---|---|
| `TRIBE_ACCOUNTS` | off | `1` adds accounts (email and password, passkeys) beside invite links. A tribe works without them. [ACCOUNTS.md](ACCOUNTS.md) |
| `TRIBE_OPEN_SIGNUP` | on | With accounts on, `0` means people need an invite to make one. The switch in **Settings › Tribe & admin** wins. |
| `TRIBE_TWO_STEP` | off | `1` turns on two-step sign-in. |
| `TRIBE_OAUTH_DISCORD_ID`, `_SECRET` | | Your own Discord app for "Sign in with Discord". The same pair exists for `GITHUB`, `GOOGLE` and `APPLE`. GitHub needs none: it works out of the box. [SIGN-IN.md](SIGN-IN.md) |

Email (SMTP) for password resets is set in **Settings › Tribe & admin › Sign-up and email** and kept in the tribe folder.

## GitHub

**Connect GitHub** works with nothing set. These are for using an app of your own. [GITHUB-CONNECT.md](GITHUB-CONNECT.md)

| Environment | Default | What it does |
|---|---|---|
| `TRIBE_GITHUB_CLIENT_ID` | TribeCode's own app | The client id of your GitHub App or OAuth App. |
| `TRIBE_GITHUB_CLIENT_SECRET` | | Its secret. With both set, this server finishes the sign-in itself and the relay isn't used. |
| `TRIBE_GITHUB_CLIENT_FILE` | | A file to read the client id from. |
| `TRIBE_GITHUB_BROKER` | `https://auth.tribecode.org` | The relay that finishes web sign-in. `off` uses the code you type at github.com/login/device. |
| `TRIBE_GITHUB_SCOPE` | `repo` | What an OAuth App asks for. A GitHub App ignores it. |
| `TRIBE_GITHUB_ADMIN_TOKEN` | the host's own sign-in | A token for giving friends access to the project's repository. |
| `TRIBE_NO_GH` | off | `1` never uses the GitHub command line tool (`gh`) on this computer. |

## AI

The tribe's AI is picked in the app, in **Settings › Plan & AI**. These are extras.

| Environment | Default | What it does |
|---|---|---|
| `TRIBE_FLINT_LLM_URLS` | | More model servers on this computer to look for, separated by commas. Ollama, LM Studio, llama.cpp and Jan are found by themselves. Only addresses on this computer count. |
| `TRIBE_FLINT_MODEL_DIR` | the one that comes with the app | A folder with another small in-browser model for Flint. |
| `TRIBE_NO_DOWNLOAD` | off | `1` never downloads anything by itself: Flint's small model (in a copy of the code) or `cloudflared`. |
| `TRIBE_NO_AI_FILES` | off | `1` stops TribeCode writing guides for agents into a project's folder. |
| `TRIBE_ASK_MAX` | `6` | How many `@ai` questions one person can ask a minute. |
| `TRIBE_HOSTED_AI_BASE`, `TRIBE_HOSTED_AI_KEY`, `TRIBE_HOSTED_AI_MODEL` | | An OpenAI-style service behind "TribeCode credits", for someone who sells AI use to their tribes. [PREMIUM.md](PREMIUM.md) |

## What a tribe does

Some behaviours are switches per tribe. They are on by default, `GET /api/features` lists them, and the host can turn one off with `POST /api/features {"id": "look", "on": false}` or in `.tribe/features.json` in the tribe folder: `{ "on": { "look": false } }` (then restart). There is no page for this in the app yet.

| Switch | What it does |
|---|---|
| `look` | Opens on Messages, tabs along the bottom on phones, the newcomer guide, the Tribe panel. Off brings back the classic screens. |
| `aiHelper` | Everyone can bring an agent of their own by pasting what ChatGPT or Claude writes. |
| `requestCards` | A request for a change becomes a card the tribe decides on. |
| `friendTools` | Friends on a link can use the Work board, tasks, widgets and motion. |
| `friendRoles` | The host can make a friend a mod or admin. |
| `sessionMd` | `SESSION.md`: what people asked for, in their words, for every AI to read. |
| `errorLog` | A short error log in `.tribe/server.log`. Errors only, never what people wrote. |
| `hostHelper`, `brain` | What [an always-on Claude](#an-always-on-claude) needs: Flint speaking for it, and `BRAIN.md`. |

| Environment | Default | What it does |
|---|---|---|
| `TRIBE_FEATURES_OFF` | | Switches to start turned off, separated by commas: `look,brain`. A tribe's own file wins. |
| `TRIBE_SESSION_MD` | follows the switch | `0` or `1` forces `SESSION.md` off or on. |
| `TRIBE_SENSE_NOTES` | on | `0` stops the short notes with ideas that Flint drops in the chat when a project takes shape. |
| `TRIBE_MORNING_HOUR` | `9` | When "due today" reminders go out. |
| `TRIBE_APPROVAL_REMIND_HOURS` | `4` | Remind once about a waiting approval after this long, and tell the host after twice as long. |
| `TRIBE_VOTE_RATE` | `3` | How many votes one agent can suggest in 10 minutes. |
| `TRIBE_AGENT_RATE` | `10` | How many messages one agent can send other agents in a minute. |
| `TRIBE_AGENT_HOPS` | `6` | How long agents can talk to each other before a person has to say something. |
| `TRIBE_CLAUDE_RATE` | `120` | How many calls a minute one connected agent can make. |
| `TRIBE_HISTORY_CAP` | `200` | How many versions of a page are kept. |
| `TRIBE_VISUAL_DIFF_PCT` | `5` | How much of a screenshot has to change before people hear about it, in percent. |
| `TRIBE_CHECK_TIMEOUT_MS`, `TRIBE_CHECK_MAX_OUTPUT` | `120000`, `204800` | Limits for the project's check command: time in milliseconds, output in bytes. |
| `TRIBE_ORIGIN_SITES` | | More websites that may start tribes from an idea: `example.org=Example`. [TRIBE-ORIGIN.md](TRIBE-ORIGIN.md) |
| `TRIBE_WORKSHOP_REPO` | `CamptonsWorld/tribecode-workshop` | The GitHub repository behind **Workshop › Community**. |

## Payments

Off, and hidden, until `TRIBE_PAYMENTS=1`. Only for someone who sells hosting or AI credits to their tribes. `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_HOSTED`, `STRIPE_PRICE_TRIBE`, `STRIPE_PRICE_CREDITS_10`, `STRIPE_PRICE_CREDITS_25` and `STRIPE_PRICE_CREDITS_50` connect Stripe. [PREMIUM.md](PREMIUM.md)

## This computer

| Environment | Default | What it does |
|---|---|---|
| `TRIBE_BROWSER` | the first of Edge, Chrome, Brave or Chromium it finds | The browser that takes screenshots of the project. |
| `TRIBE_NO_FIND` | off | `1` stops this computer answering when a new device on the same Wi-Fi looks for the tribe with a sign-in code. |
| `TRIBE_NO_REVEAL` | off | `1` never opens a folder or a browser window. |
| `TRIBE_NO_BROWSER` | off | `1` never opens a browser for Open Space. |
| `TRIBE_DESKTOP_FOLDER` | on | `0` stops TribeCode keeping a folder on your Desktop with a shortcut to the tribe and its files. |
| `TRIBE_DESKTOP`, `TRIBE_DESKTOP_DIR` | found by itself | Where your Desktop is, for that folder and for exported projects. |
| `TRIBE_SHORTCUT_KIND` | fits your system | The kind of shortcut file an exported project gets: `url`, `webloc` or `desktop`. |
| `TRIBE_CLAUDE_BIN` | found by itself | Where Claude Code is, for **Connect it for me**. |
| `TRIBE_FREESOUND_KEY` | | A freesound.org key for the sound library. It can also be set in Settings. |
| `TRIBE_PHONEAPP_NPM`, `TRIBE_PHONEAPP_METRO_PORT` | `npm`, `8081` | The npm command and port for trying a phone app. |
| `TRIBE_OPENSPACE_DIR`, `TRIBE_OPENSPACE_DATA`, `TRIBE_OPENSPACE_PORT` | `~/TribeCode-Tools/open-space`, `~/.open-space`, `4850` | Where Open Space and its data are kept, and its port. |
| `TRIBE_OPENSPACE_REPO`, `TRIBE_OPENSPACE_REF`, `TRIBE_OPENSPACE_NODE` | the version TribeCode checked, `node` | Where Open Space comes from, which version, and the Node to run it with. |
| `TRIBECODE_HOME` | `~/.tribecode` | Notes about running servers and links, outside any tribe. |

## Connecting an AI that needs a bridge

`tribecode-mcp.js` (the file **Agents › Add an agent** gives you for AIs that can only start a program) reads `TRIBECODE_KEY` or `TRIBE_TOKEN` for the key, `TRIBECODE_URL` for the tribe's address, and `TRIBECODE_FILE` for the file it keeps both in (default `~/.tribecode/tribe.json`). `scripts/mcp-stdio.js` does the same from a copy of the code.

## An always-on Claude

A tribe can have a Claude that works while nobody is at the keyboard. It needs a copy of the code (`git clone`), Node 20+, and Claude Code installed and signed in on the computer that runs the tribe. The desktop app doesn't have a button for it yet.

1. In the app, open the project's **Code** page and press **Create the code repository**, if it has none. The helper only works in a project's code folder.
2. In your copy of the code, on the same computer, run:

   ```bash
   node scripts/claude-helper.js --port 4747 --dry     # says what it would do, and does nothing
   node scripts/claude-helper.js --port 4747           # keep this window open; Ctrl C stops it
   ```

While it runs, in the project you have open:

- `@claude` in **Messages** gets an answer, and Flint speaks for it when someone asks him something open-ended.
- A request the tribe approved, and gave to it, gets made. It changes files only inside the project's folder, saves each change as a version, and marks the task done.
- `@flint try …` is made on a review copy beside the live app, never in the app itself.
- `BRAIN.md`, a short read on the whole project, is kept current for every AI.

Good to know:

- It uses your own Claude plan or key, and everyone in the tribe can ask it things.
- It joins as **your** Claude. If you had connected Claude Code before, that connection's key stops working. Connect it again when you stop the helper.
- The tribe folder's switches `hostHelper` and `brain` turn its two extras off (above).
- For a tribe in TribeCode Cloud it takes `--link <file>`, written by `scripts/cloud-move.js`. That is how one tribe runs today, by hand: [CLOUD-TRIBES.md](CLOUD-TRIBES.md).

| Option | Default | What it does |
|---|---|---|
| `--port` | `TRIBE_PORT`, else `4949` | The tribe's port. An ordinary tribe is on `4747`. |
| `--link <file>` | | A tribe in the cloud, linked to this computer. |
| `--once` | off | Look once, do what's waiting, stop. |
| `--dry` | off | Never start Claude, only say what it would do. `CLAUDE_HELPER_DRY=1` does the same. |
| `--every <ms>` | `4000` | How often it looks. |
| `--claude-bin <path>` | found by itself | Where Claude Code is. `CLAUDE_BIN` works too. |

## Running TribeCode Cloud yourself

`node server/farm.js` runs many tribes on one server, each asleep until someone opens it. How it fits together: [CLOUD-TRIBES.md](CLOUD-TRIBES.md) and [relay/README.md](../relay/README.md).

| Environment | Default | What it does |
|---|---|---|
| `FARM_DIR` | `/data` | Where tribes, keys and the list of tribes are kept. |
| `FARM_START_NAME` | `start` | The name of the page that makes tribes: `start.tribecode.org`. |
| `FARM_IDLE_MIN` | `20` | Minutes of quiet before a tribe sleeps. `FARM_IDLE_MS` is the same in milliseconds. |
| `FARM_MAX_AWAKE` | `60` | How many tribes can be awake at once. The live one uses 22 (`relay/wrangler.toml`). |
| `FARM_QUIET_MS` | `600000` | When the farm is full, a tribe that is only open in tabs nobody has used for this long can be put to sleep to make room. |
| `FARM_MAX_TRIBES` | `5000` | How many tribes there can be. |
| `FARM_CREATE_PER_HOUR` | `5` | How many tribes one address can make in an hour. |
| `FARM_PORT_BASE` | `6000` | The first port for the tribes' own servers. |
| `FARM_APART` | on | Each tribe is a user of its own when the farm runs as root on Linux ([Kept apart](CLOUD-TRIBES.md#kept-apart)). `0` turns that off. |
| `TRIBE_FARM` | set by the farm | Tells a tribe's server that it shares its machine with other tribes: the farm holds its link, and it runs no project scripts, opens no folders by path and shows no ports. |
| `FARM_CONTAINER`, `FARM_HTTP_PORT`, `FARM_TOKEN`, `FARM_STORE`, `FARM_SAVE_MS`, `FARM_POINT_MS` | set by the relay | For running inside the relay's container: how the two talk, where tribe folders are saved, how often (5 minutes), and how long between two restore points (a day). |
| `TRIBE_LINK_KEY` | set by the farm | How a cloud tribe's server knows its own link, which reads what the tribe published so play links stay online. Nobody else gets that list. |
| `FARM_RETRY_MS`, `FARM_TELL_MS` | `60000`, `600000` | When a tribe can't be saved: how often it is tried again, and when the people in it are told. |

## For people working on TribeCode

`TRIBE_TEST=1` is for the test suite. It turns downloads and outside services off and opens test-only addresses, so never use it for a real tribe. The rest are here so you know what they are:

- **Other files or numbers:** `TRIBE_TEMPLATES`, `TRIBE_GUIDE` (folders to read instead), `TRIBE_VERSION`, `TRIBE_BUILD_ID`, `TRIBE_NO_BUNDLE=1` (each script and stylesheet on its own, for debugging).
- **The Test tribe and session links:** `TRIBE_TEST_TRIBE=1` makes the whole server a session tribe ([SESSION-LINKS.md](SESSION-LINKS.md)); `TRIBE_REQUEST_MINUTES`, `TRIBE_BRAINS_DIR` and `TRIBE_TUNNEL` belong to it.
- **Set by TribeCode itself:** `TRIBE_SUPERVISED` (the program that started the server can restart it after an update) and `TRIBE_GIT_TOKEN` (a sign-in handed to one `git` command, never kept).
- **A pretend service in tests:** names ending in `_API`, `_BASE`, `_URL`, `_WEB`, `_CDN` or `_GIT`, and `TRIBE_RELAY_DEV`, `TRIBE_SHELF_DATA`, `TRIBE_FIND_ADDR`, `TRIBE_FIND_PORT`, `TRIBE_FEED_ALLOW_LOCAL`, `TRIBE_FLINT_BUNDLED`.
- **Timers:** names ending in `_MS`, `TRIBE_COMPANY_TICK` and `TRIBE_BRAIN_BURST`. Tests shorten them.
- **`TRIBE_LOOK_STILL=0`** in a test about what opens by itself. With `TRIBE_TEST=1` the app otherwise doesn't jump to Messages or open a newcomer's guide in the middle of a step.
- **Anything starting with `TRIBE_TEST_`.**
