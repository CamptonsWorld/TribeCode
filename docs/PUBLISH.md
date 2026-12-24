# Publish for real

One Publish sheet (`app/ui/publish.js`). Under the play link it now holds **Where it goes** (`app/ui/publishreal.js`),
which looks at the project, runs a check list, and offers the places that fit.

| Row | What the person gets | Needs |
| --- | --- | --- |
| Download it | A zip of the finished page | nothing |
| A link that stays up | `https://<login>.github.io/<name>/`, updated on every publish | their own GitHub sign-in |
| itch.io | A zip laid out the way itch wants it + three steps | an itch.io account (they upload) |
| Install on phones | Manifest, icons, offline copy, QR | the link that stays up |
| Android app | An APK built in their GitHub account, download link + QR | the link that stays up |
| iPhone app | A prepared build file | a Mac runner + paid Apple developer account |
| Computer app | Windows, Mac (Apple chip) and Linux installers built in their GitHub account, unsigned | the link that stays up |

A tribe that lives on a phone alone gets the same sheet: see "From a phone alone" below.

The play link itself: with a `tribecode.org` link the relay keeps the published copy, so it stays online with the
computer off, and **Remix this** works for people outside the tribe (`docs/PLAY-LINKS.md`).

## What it reads (pass 4)

Publish no longer needs a code folder. It reads, in this order: the design picked under **What goes online?** (shown
when the project has both a designed website and a designed phone app), else the project's web folder, else the
designed website (`site/`), else the designed app (`app-web/`). Those two folders are written by
`server/designfiles.js` a moment after every save (`docs/ONLINE-MODES.md`); Publish finishes any write still waiting
before it reads. The phone app keeps its own record and link, so it never replaces the website's page. The play link
uses the same fallback.

## How it works

- `app/ui/pubcore.js` is shared by the server and the browser (same pattern as `secsum.js`). It senses the kind
  (site, game, app), runs the check list, finishes the bundle (title, description, phone setting, icon, and when asked
  the installable files), builds the itch layout, writes the wrapper files, and talks to GitHub.
- `server/publishreal.js` serves `/api/publish/real` (status, zip, pages, wrapper, build) and remembers the choice per
  project in `.tribe/publish-real.json`. No token is ever stored there.
- The check list reuses the existing safety check: anything it blocks also blocks every row here.
- Finishing never changes the project's own files. The installable files exist only in what goes out.

## GitHub Pages

- The page gets its **own small GitHub project** `<login>/<name>` (public, branch `main`, page served from the top).
  This keeps it apart from the project's code and lets build files run.
- Every publish replaces the whole tree (Git Data API: blobs, tree, commit, ref). A marker file `.tribecode.json`
  says the project is ours; a same-named project without it is never touched (the sheet asks for another name).
- Pages is turned on through the API. If the sign-in is not allowed to, the sheet shows the two-click settings step.
- The token is the member's own (`server/github-auth.js`). It is used for that member's request only, never logged,
  never broadcast, never returned by any route. Spectators and agents cannot publish.

## Installable (PWA)

Added to the output when "Make it installable" is on (default for games and apps): `manifest.webmanifest`,
`sw.js` (offline copy, cache name carries the version), `icon.svg`, `icons/icon-192.png`, `icons/icon-512.png`.
Icons come from the project's own icon when there is one, else from the name and color.

## Android app

Turning it on adds to the person's GitHub project:

- `.github/workflows/tribecode-android.yml`: runs on each publish and by hand.
- `android/`: a tiny Gradle project written by TribeCode (`settings.gradle`, `build.gradle`, `app/build.gradle`,
  `app/src/main/AndroidManifest.xml`, `res/values/strings.xml`, the 512 icon, `app.json`). It has no code of its own:
  the one activity is `LauncherActivity` from Google's android-browser-helper (Apache-2.0), which opens the live link
  as a Trusted Web Activity.
- `android/assetlinks.template.json`, `android/README.md`.

The build: JDK 17, Gradle 8.11.1 (`gradle/actions/setup-gradle`), Android plugin 8.9.1, made for Android 16 (API 36),
runs on Android 7 and newer. `gradle assembleRelease` (and `bundleRelease` with the person's own key), then
`gh release create` with `app.apk` and `assetlinks.json` (and `app.aab`).

The manifest also names `ManageDataLauncherActivity`, the helper's page for "Site settings". The helper switches that page
on at every start, and an app that doesn't name it builds and then closes itself.

The app's id comes from the person's GitHub name and the project's name (`io.github.kim.starhopper`). Android and Java
refuse an id with a part that starts with a digit or is a Java word, and `.app` at the end breaks the Mac build, so
`pkgId` writes those another way. An id that is already saved stays: it is what Google Play knows the app by.

**Why not Bubblewrap.** Google's own tool stops at the first build to ask for a licence, and a build on GitHub has nobody
to answer. So TribeCode writes the project out itself, with the versions Bubblewrap uses.

Signing: with no secrets the build makes a throwaway test key (fine for installing by hand). For Google Play the
person adds `ANDROID_KEYSTORE_BASE64` and `ANDROID_KEYSTORE_PASSWORD` (key alias `app`) as secrets in **their** GitHub
project. Secrets reach the steps only through `env`. **TribeCode never holds, sees or stores a signing key.**

Address bar: Android hides it only when `https://<login>.github.io/.well-known/assetlinks.json` lists the app's
fingerprint. That file belongs in the person's `<login>.github.io` project, not in the page's project, so until they
add it the app shows a slim address bar. Each release carries the ready `assetlinks.json`.

Play listing in plain words: a Play developer account, `app.aab` from the release, a name, a description, two
screenshots and an icon. See `docs/APP-STORE.md`.

Sources:

- the versions and the manifest: Bubblewrap 1.28.1 (`npm pack @bubblewrap/core`, `template_project/`), read 2026-12-24
- Trusted Web Activity guide: https://developer.chrome.com/docs/android/trusted-web-activity/integration-guide
- Android plugin and Gradle versions that fit together: https://developer.android.com/build/releases/about-agp
- `setup-gradle` puts Gradle on the PATH: https://community.gradle.org/github-actions/docs/setup-gradle

## Computer app

Turning it on adds:

- `.github/workflows/tribecode-desktop.yml`: one job makes the release, then Windows, Mac (Apple chip) and Linux
  jobs build and attach their installers (`.exe`, `.dmg`, `.deb`/`.rpm`/`.AppImage`).
- `desktop/src-tauri/`: a tiny Tauri v2 project (MIT / Apache-2.0): `tauri.conf.json` with `build.frontendDist` set
  to the live link, `Cargo.toml`, `build.rs`, `src/main.rs`. `desktop/app-icon.png` is turned into every icon size by
  `tauri icon` during the build. `desktop/README.md` says how to open an unsigned app.

It is a window onto the live page: it needs a connection and always shows the newest publish. **The builds are not
signed.** Windows shows "Windows protected your PC" (More info, Run anyway); a Mac needs Open Anyway in System
Settings. Removing those warnings needs the person's own Windows certificate and Apple developer account; TribeCode
never holds them. No Intel Mac build yet.

**Names.** People read the project's real name in the window and in the menu, in any language. File names are plain
letters, because the tools need that: Linux packages take nothing else, and the tool that makes a Windows `.msi` stops at
a Japanese or Russian name, so Windows gets the `.exe` installer only.

Sources: the Tauri config (`frontendDist` may be a link): https://v2.tauri.app/reference/config/ and its GitHub guide:
https://v2.tauri.app/distribute/pipelines/github/

## From a phone alone

A tribe that lives only on a phone (`offline.js` solo mode) has no computer to answer `/api/publish/real`, so
`app/ui/publishphone.js` answers the same paths in the browser with the same `pubcore.js`. Same sheet, same rows.

- Files: the project's files on the phone (Files > Code), text files only.
- Download and itch.io: the zip is made on the phone.
- A link that stays up: sent from the phone straight to GitHub with the token from `ghphone.js`. The token stays
  on the phone and goes only to `api.github.com`. To make a new project the token needs all-projects access with
  Administration, Contents, Pages and Workflows set to Read and write; the sheet says so when GitHub refuses.
- A small secrets check (`pubcore.secrets`) stands in for the computer's fuller safety check.
- No play link: that needs the tribe on a computer, and the sheet says so.

## iPhone app

Honest: Apple needs a Mac and a paid Apple developer account. The sheet says so and points at Install on phones,
which works on iPhone today. "Add the prepared iPhone build" adds `.github/workflows/tribecode-ios.yml` (Capacitor,
MIT). It stops with a clear message until the person adds `IOS_CERT_P12_BASE64`, `IOS_CERT_PASSWORD`,
`IOS_PROFILE_BASE64`, `IOS_TEAM_ID` (and optionally the App Store Connect key) as secrets.

## For other features

- `TribePublish.status(projectId)` → `{ kind, checks, dest, next, github, canSend, … }`; `next` is one of
  `build | fix | publish | pages | app | share` (labels in `TribePublishReal.NEXT`).
- `TribePublish.open(projectId?, focus?)` with focus `zip | pages | itch | install | android | ios | desktop`.
- Flint: "publish my site", "put my game on itch", "make an Android app from this" (`publish.to`).
- Academy: Build track, lessons 7 to 9.

## When Google and Apple raise the bar

Google Play asks for a newer Android every 31 August, Apple for a newer Xcode every April (dates:
[DEV-TOOLS.md](DEV-TOOLS.md); `doctor` warns two months ahead). TribeCode writes these files new on every publish, so
people get a raise with their next publish.

1. Raise `ANDROID`, `DESKTOP` or the iPhone build in `app/ui/pubcore.js`. For Android take the whole set that Google's
   newest Bubblewrap uses, and look at its manifest too.
2. Build and open the apps for real. A build that passes proves little: on 2026-12-24 the raised Android app built, and
   closed itself when it was opened.

   ```
   node scripts/dev/try-app-builds.js write <empty folder>
   ```

   Push that folder as the branch `try/app-builds`. GitHub builds each app, installs it, opens it and puts a picture of
   it in the log; a job is red when the app closed itself. Delete the branch afterwards. It has no secrets and can't
   release anything.

## Proven, and not proven

`app/test/e2e_publish_real.py` and `app/test/security9_test.py` talk to a stand-in for GitHub. The apps were built and
opened on GitHub's machines on 2026-12-24, with an everyday name and a Japanese one: Windows, a Mac,
Linux and an Android 16 phone (an emulator). The iPhone app was built with Xcode 26 and opened in Apple's simulator,
with the everyday name, and its signing steps ran with a stand-in certificate.

Not proven yet:

- a real GitHub Pages publish and the minute it takes to go live;
- Google Play and the App Store taking an app, and a build with a person's own signing key;
- a real itch.io upload, a real phone, a real fine-grained token from a phone.
