# Merge and upload flow: study plan

Status: wave 1 live since 2026-12-06; wave 2 is only if wanted   ·   Owner thread: [Ship v0.52.0 and build messages assembler](https://claude.ai/code/project/chan_01J8GBq8kRvazsqEed42GjqY?thread=cmsg_01J8GBq8kRvazsqEed42GjqYJ1zGETedYjUzyKnMkCQnYR)

## The ask
Campton, 2026-12-06: "Merge all that you recommend and streamline our merging process / upload process."

## What it's for
In launch week, several Claude sessions open pull requests all day. Each one waited for Campton to say "merge", and
work from his PC needed a sign-in dance before it reached GitHub. He wants changes to flow on their own once they are
checked, and to step in only for releases.

## Research
- Before: every PR waited for a person. `main` has no branch protection and GitHub's own auto-merge is off, so the
  native "merge when checks pass" button needs settings Campton would have to change.
- A workflow triggered by `workflow_run` (CI completed) can merge with the repository's token. Merges made with that
  token don't start other push workflows, except that it may start a workflow by `workflow_dispatch`, so it asks Pages
  to publish when the site changed. `release.yml` is excluded on purpose.
- PC uploads: Git on Campton's PC was signed in as orionopenwow, which can't write to the repo (403). Git Credential
  Manager keeps one sign-in for github.com; `git credential reject` forgets it.

## Gaps filled
- **Releases stay manual**: a PR that changes `app/src-tauri/tauri.conf.json` or `release.yml` is never auto-merged.
- **Opt out**: label a PR `hold`, or open it as a draft.
- **Only our branches**: `claude/*` (Claude sessions) and `pc/*` (uploads from Campton's PC). Anything else waits.
- **Stale runs**: a CI result for an older commit never merges a newer one (`sha` is pinned).
- **The PC upload signs in only when needed**: it tries the push first, and only on "denied" signs out and asks for
  CamptonsWorld. Then it opens the page to make the pull request.

## Design
| Step | Who | What happens |
|---|---|---|
| Open a PR from `claude/*` | a Claude session | CI runs the essentials (~10 min) |
| CI passes | Auto-merge workflow | merged into main; Pages publishes if the site changed |
| Nightly, 3 AM Arizona | Nightly workflow | whole suite + Windows test installer |
| "release" | Campton says it in chat | a session bumps the version in a PR; Campton OKs; Claude merges; release.yml builds |

## Waves
- [x] Wave 1: `automerge.yml`, the PC's `Back up to GitHub.bat` signs in only when needed, AGENTS.md line.
- [ ] Wave 2 (if wanted): turn on branch protection with the CI check required, then switch to GitHub's own auto-merge.

## Decisions
- 2026-12-06 decided: auto-merge for checked, non-release PRs from claude/* and pc/*; releases need Campton.

## Proof
- Workflow file parses. The first PR after this merges proves it (watch Actions > Auto-merge).
