# Windows code signing: study plan

Status: live, every Windows installer since v0.54.0 is signed   ·   Owner thread: [Sign Windows installers with Azure](https://claude.ai/code/project/chan_01J8GBq8kRvazsqEed42GjqY?thread=cmsg_01J8GBq8kRvazsqEed42GjqY26uW9bCCmvcfCp4WrA13As)

## The ask

Campton, 2026-12-15: "i have azure signing and id check passed should we use for triibecode"

## What it's for

Someone downloads TribeCode for Windows and opens the installer. Today it is unsigned, so Windows shows the blue
"Windows protected your PC" (SmartScreen) screen and some antivirus tools treat the background server as suspicious.
A signed installer names the publisher, keeps that screen away once reputation builds, and lets people check that the
file really came from us. Code signing has been an open launch item since `HANDOFF.md` and `docs/OVERHAUL-PLAN.md` §0.

## Research

- **Azure Artifact Signing** (renamed from Trusted Signing, generally available since January 2026). Microsoft holds
  the certificate; we never handle a key file. Needs an Artifact Signing account, a certificate profile (Public Trust,
  which needs the identity check Campton has passed), and an identity with the role
  **Artifact Signing Certificate Profile Signer**.
  [Azure action README](https://github.com/Azure/artifact-signing-action),
  [Microsoft announcement](https://techcommunity.microsoft.com/blog/microsoft-security-blog/simplifying-code-signing-for-windows-apps-artifact-signing-ga/4482789).
- **Tauri's own hook.** Tauri v2 has `bundle.windows.signCommand`: it runs our command on each Windows file it signs
  while bundling. Tauri's docs show it with `artifact-signing-cli` (MIT, `cargo install artifact-signing-cli`):
  `artifact-signing-cli -e <endpoint> -a <account> -c <profile> -d TribeCode %1`, with `AZURE_CLIENT_ID`,
  `AZURE_CLIENT_SECRET` and `AZURE_TENANT_ID` in the environment.
  [Tauri Windows signing](https://v2.tauri.app/distribute/sign/windows/),
  [artifact-signing-cli](https://github.com/Levminer/trusted-signing-cli).
- **Why the hook, not the Azure action after the build.** Our auto-updater signs each installer with its own key
  (`.sig` files and `latest.json`). If we Authenticode-signed the installer after Tauri finished, the file would change
  and the updater signature would no longer match, so updates would fail. Signing inside the Tauri build happens
  before the updater signature is made, so both stay valid.
- Login: the Azure action prefers OpenID Connect (no stored secret), but the Tauri hook route uses a client secret.
  A client secret is the simplest for a beginner and works today. OIDC is a later upgrade (see Decisions).

## Gaps filled

- **Off until set up.** With no Azure secrets the build behaves exactly as now (unsigned), like the updater key step.
  Forks and PR builds never need the secrets.
- **Proof in the build.** When signing is on, a check after the Windows build reads the signature on every `.exe` in
  the bundle folder and fails the build if any is not valid, so an unsigned release cannot slip out looking signed.
- **Secrets stay secret.** Values live only in GitHub Secrets; GitHub masks them in logs. Nothing goes in the repo,
  chat, or a URL.
- **Client secret expiry.** Azure client secrets expire (default 6 months, max 24). When it expires the release build
  fails at the signing check with a clear message; the fix is a new secret pasted into the same GitHub Secret.
- **SmartScreen reputation** is earned per publisher over time. The first signed releases may still show a softer
  prompt for a while; that is normal and fades with downloads.
- **Mac** needs an Apple Developer ID and notarisation: separate, not in this plan.
- **Download page** (`site/`) should drop the "first open shows a warning" note once a signed release is out.

## Design

No app screens change. The only visible change for people is the installer's publisher line and no SmartScreen block.

## Waves

- **Wave 1 (PR 81, shipped in v0.54.0):** release workflow installs `artifact-signing-cli` on the Windows runner, sets `signCommand` when
  the six secrets exist, passes the Azure login to the Tauri build, and checks the signatures. Test
  `app/test/release_signing_test.js` keeps those pieces in place. Done when merged and Campton has added the secrets.
- **Wave 2 (next release, needs Campton's OK):** the first signed release. Check the installer on a real PC
  (right-click, Properties, Digital Signatures), then update the download page and `HANDOFF.md`.
- **Wave 3 (later):** switch to OpenID Connect so no client secret needs renewing; Mac signing.

## Decisions

- 2026-12-15: sign through Tauri's `signCommand` (keeps updater signatures valid). Decided.
- 2026-12-15: log in with an app registration and client secret, kept in GitHub Secrets. Decided; OIDC is **open**.
- 2026-12-15: all six values go in GitHub Secrets (not Variables), so there is one place to look. Decided.

## Proof

- 2026-12-15 first runs: (1) the client secret held the Secret ID, not the Value (AADSTS7000215); a new secret fixed it.
  (2) Signing the server sidecar failed with 0x800700C1: the SEA build copies node.exe, which is already signed, and
  injecting the blob breaks that signature. `scripts/build-sidecar.js` now runs `signtool remove /s` first, as Node's
  SEA guide says.

- `node app/test/release_signing_test.js` checks the workflow wiring.
- Not yet checked: a real signed build. That happens on the next release, which needs Campton's OK.

## Setup for Campton (one time)

You need six values. Find them in the [Azure portal](https://portal.azure.com), then paste each into GitHub at
**github.com/CamptonsWorld/tribecode → Settings → Secrets and variables → Actions → New repository secret**.
Never paste them into a chat.

| GitHub secret name | Where to find it in Azure |
|---|---|
| `AZURE_SIGNING_ENDPOINT` | Your Artifact Signing account → Overview → **Account URI** (looks like `https://eus.codesigning.azure.net/`) |
| `AZURE_SIGNING_ACCOUNT` | The Artifact Signing account's **name** |
| `AZURE_SIGNING_PROFILE` | The account → Objects → Certificate profiles → the profile's **name** |
| `AZURE_TENANT_ID` | Microsoft Entra ID → App registrations → your app → **Directory (tenant) ID** |
| `AZURE_CLIENT_ID` | Same app page → **Application (client) ID** |
| `AZURE_CLIENT_SECRET` | Same app → Certificates & secrets → New client secret → copy the **Value** (shown once) |

If you have no app registration yet: Microsoft Entra ID → App registrations → New registration → name it
`tribecode-signing` → Register. Then give it permission to sign: open the Artifact Signing account → Access control
(IAM) → Add role assignment → **Artifact Signing Certificate Profile Signer** → Members → select `tribecode-signing` →
Review + assign.
