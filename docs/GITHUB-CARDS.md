# GitHub links as cards

Study plan, written before the build as `CAMPTON_PHILOSOPHY.md` §12 asks. Status: built.
Number 12 of `docs/FEATURES-NEXT.md`.

## What a person hits today

A GitHub link in chat gets the same preview as any page: a long title with the repository in it and a picture GitHub
drew. It doesn't say the one thing people ask about a pull request: is it in yet?

## What this adds

- **Pull request:** its repository and number, the title, **Open / Draft / Merged / Closed**, who made it, how many files
  and lines.
- **Issue:** the same, with the number of comments.
- **Repository:** name, description, language, stars.

Any other GitHub page (a file, a commit, a release) keeps the plain preview.

## Choices

- **No sign-in is used.** The host reads GitHub's public API, so a private repository shows only its link. Using the
  host's own sign-in would show private titles to everyone in the chat.
- The host fetches it, so friends' browsers never talk to GitHub. **Settings › Workspace › Chat** turns it off with the other previews.
- GitHub allows 60 of these an hour for one address. Each answer is kept 5 minutes, and when GitHub says "too many" the
  plain preview is shown for 10 minutes instead. A card is never an error.
- The state is a word, not only a color. No buttons on the card: pressing it opens GitHub.

## How it works

`server/ghcards.js` reads the link and shapes the answer; `server/embeds.js` serves it as `kind: 'github'` from
`GET /api/embeds?url=`; `githubCard` in `app/ui/chatrich.js` draws it.

## Test

`app/test/ghcards_test.js` (which links count, what each state becomes, what happens when GitHub refuses) and
`app/test/e2e_github_cards.py` (the cards in a chat, at phone size too).
