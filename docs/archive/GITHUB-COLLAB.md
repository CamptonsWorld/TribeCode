# Instant GitHub collaboration

Link GitHub once and you are on the tribe's code at once. No invite emails, no waiting.

## How it works

- The **owner** links GitHub in the tribe (Settings › GitHub) and lists the **team code** repos (Settings › GitHub ›
  Team code, saved as `collabRepos` in `.tribe/github.json`). Every project's GitHub backup repo counts too.
- When a **member** links GitHub (the short code approved on github.com, the device flow with TribeCode's OAuth App
  `config/github-client-id`), `server/ghcollab.js` uses the owner's sign-in to add them to each repo
  (`PUT /repos/{repo}/collaborators/{login}`, `push` by default), then accepts the invitation with the member's own new
  sign-in (`PATCH /user/repository_invitations/{id}`). So they are in before the sheet closes.
- The owner's sign-in is, in order: the host's GitHub link in the tribe, `TRIBE_GITHUB_ADMIN_TOKEN`, the GitHub CLI login
  on the host computer. With none, nothing happens and the member's status says "The tribe owner has not linked GitHub yet".
- A sweep at start (and when the owner saves the list) adds everyone who linked GitHub earlier. Agents and spectators are
  never added. `collabAuto: false` in `.tribe/github.json` turns it off.

## The one reminder

A person who hasn't linked GitHub sees one calm card after opening the tribe (`app/ui/ghnudge.js`): what linking does,
the sign-in right there, "No GitHub account? Make one free" (github.com/signup) and Skip. Showing it tells the host
(`POST /api/github/nudge`), so it never comes back, on any device. It needs a GitHub client id. Automated browsers see it
only with `?ghnudge=1`.

## API

- `GET /api/github` has `nudge: true` while the reminder is due.
- `GET /api/github/collab` → `{ repos, teamRepos, auto, permission, owner: { ready, via }, me, members? }` (members: owner only).
- `PUT /api/github/collab` `{ repos?, auto? }` owner only, then a sweep. `POST /api/github/collab`: sweep now.
- `POST /api/github/nudge`: the reminder was shown.

Tests: `app/test/ghcollab_live_test.js`, `app/test/e2e_gh_nudge.py` (both against `app/test/fakegithub.js`).
