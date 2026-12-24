# Helping out with TribeCode

Thanks for being here. You don't have to write code to help, and an AI can write it for you if you do.

## Without code

- **Tell us what went wrong or what's missing.** In the app: **?** › **Send feedback** or **Something's wrong**. On GitHub: [open an issue](https://github.com/CamptonsWorld/TribeCode/issues/new/choose). Say what you did, what you expected and what happened. A picture helps.
- **Found a security problem?** Please don't open a public issue. [SECURITY.md](SECURITY.md) says how to report it privately.
- **Share something you made.** A skill, a template, art or a starter project: save it to your **Tribe library** in the Workshop, then **Donate to community**. It needs a license that lets others use it.
- **Fix our words.** The Guide in the app is plain Markdown in [`docs/guide`](docs/guide), the quick guides are in [`templates/quickguides.json`](templates/quickguides.json), and the app's translations are in `app/ui/i18n.js` and `app/ui/i18n-more.js`. Every page on GitHub has a pencil button that makes the change and the pull request for you.

## With code

You need [Node](https://nodejs.org) 20 or newer and git. There is nothing to install and no build step.

```bash
git clone https://github.com/CamptonsWorld/TribeCode && cd TribeCode
npm run dev:seed        # a made-up tribe with people, chat and tasks, in a throwaway folder on port 4952
npm start               # or your own tribe, at http://localhost:4747
```

After a change in `app/ui`, reload the page (`npm run live` starts the server and reloads it for you). After a change in `server`, stop it and start it again.

**Where things are:** [HANDOFF.md](HANDOFF.md) is the tour, [docs/CODE-MAP.md](docs/CODE-MAP.md) has every file in one line, and [docs/DEV-TOOLS.md](docs/DEV-TOOLS.md) has the tools.

### What we stick to

- **No packages.** The server is plain Node and the app is plain browser JavaScript and CSS. One script and one stylesheet per feature.
- **Works with no AI.** Every feature does its job for free and offline first. AI makes it better, and its changes can be undone like anyone else's.
- **People decide.** An agent never votes, approves, invites, publishes or merges without a person's OK.
- **One way to do each thing.** Look for the feature that already does nearly what you want, and extend it.
- **Plain words.** Write what a friend who doesn't code would understand. The app says "agent" for someone's AI, and never "repo", "sync" or "host" where a plainer word fits.
- **Flat and calm.** Colors, sizes and motion come from the tokens in `app/ui/styles.css` and `app/ui/motion.css`: no shadows, glows, blur or gradients. [docs/DESIGN-PHILOSOPHY.md](docs/DESIGN-PHILOSOPHY.md) is one page and has a checklist at the end.
- **Say what a file is for** in a comment on its first line. The code map is made from it.

### Test it

```bash
node scripts/dev/test-batch.js --only chat,invite   # the tests whose file names have these words
npm run dev:doctor                                  # is this computer ready to run them?
```

Most tests drive a real browser: they need Python, `pip install playwright` and Google Chrome. A new feature gets a test in `app/test` and a place in the `test` line of `package.json`. Tests may redraw pictures in `docs/screenshots`; only keep the ones you meant to change.

### Files that follow other files

Change the one on the left, then run the command and commit both.

| You changed | Run |
|---|---|
| A Guide page in `docs/guide` or a website template | `node scripts/dev/app-bundle.js` |
| `templates/quickguides.json` | that, then `node scripts/dev/site-quick.js` and `node scripts/dev/site-facts.js` |
| How many templates, add-ons or lessons there are | `node scripts/dev/site-facts.js` |
| A color, size or timing token | `node scripts/dev/design-tokens.js` |
| The website designer, App Creator or Motion Studio | `node scripts/dev/ai-guides.js` |
| An agent tool | `node scripts/dev/ai-tools-doc.js` |
| A font of the app, in `scripts/fonts` | `python3 scripts/app-fonts.py` |
| A doc, added, moved or retired | its line in `docs/docs-map.json`, then `node scripts/dev/docs-index.js` |
| A code file, added or renamed | `node scripts/dev/code-map.js` |
| A setting the server reads | its line in [docs/CONFIGURATION.md](docs/CONFIGURATION.md) |
| A file the app loads | its name in `SHELL` in `app/ui/sw.js`, and raise the number in `CACHE` |

### Send it

1. Make a branch and keep it to one thing. Small changes get in faster.
2. Open a pull request into `main`. Say what changes for the person using it, and add a picture if it shows.
3. The checks take a few minutes. Campton reads pull requests from outside and merges them.

The website and TribeCode Cloud follow `main` within minutes of a merge. The desktop app follows at the next release.

**Working with an AI agent?** Point it at [AGENTS.md](AGENTS.md), the same rules written for it.

## License

TribeCode is [MIT](LICENSE). By sending a change you agree it is yours to give and that it goes out under the same license. Anything made by someone else needs a license that allows it, and a line in [NOTICE](NOTICE).
