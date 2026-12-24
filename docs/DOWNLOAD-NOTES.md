# Download notes on the site

Item 10 of [USER-JOURNEY.md](USER-JOURNEY.md) (step 4, downloading the desktop app). Study plan first, per
CAMPTON_PHILOSOPHY.md §12.

## The problem

The site has a Download button and four platform links, and nothing else about the download:

- A Mac visitor is not told the file is for Apple Silicon only, or that macOS will stop the app the first time
  because Apple has not checked it. Both are found out after the download, in the worst possible minute.
- A size shows on the platform links only once GitHub has answered. The files are between 104 MB (Windows) and
  202 MB (the AppImage).
- The site never says why to download at all. A person already in the browser does not know what they would gain.
- Nothing says what to do after the download.

## What this adds

One block under the platform links in the Download section (`site/index.html`, `#dl-notes`), three short columns:

1. **Browser or desktop?** Three lines taken from [WEB-AND-DESKTOP.md](WEB-AND-DESKTOP.md): what the browser does
   with nothing installed, what the desktop app adds (a tribe kept on your own computer, project folders on your
   disk, updates by itself), and what is the same in both.
2. **Before you download.** One line per system. Windows: 10 or 11, signed. macOS: Apple Silicon only, use the
   browser on an Intel Mac, macOS stops it the first time and the way through is System Settings > Privacy &
   Security > Open Anyway, with a link to Apple's own steps. Linux: 64-bit, three formats. And the size range.
   The visitor's own system is marked.
3. **What happens next.** Open the file, name your tribe, send the link.

Two smaller things:

- The platform links already show each file's size once GitHub's release answer arrives (`site/main.js`). The new
  static line "Each file is between 100 and 200 MB" covers the moment before that, and when GitHub does not answer.
- A Mac visitor gets one extra line under the hero buttons that says both Mac facts and links to the notes, because
  the hero button starts the download directly.

Every new string is in the seven site languages (`site/lang/*.json`).

## Rules kept

- Honest before helpful: the Mac line says what is true today. It goes away when the Mac app is signed by Apple
  (needs an Apple Developer account, on the open list).
- No new page, no new script file. Plain HTML, a few lines in `site/main.js` and `site/styles.css`.
- Flat matte, tokens only, 44px targets, fits 390px.

## Not done here

- Signing the Mac app, and an Intel Mac file.
- To check on a real Mac: which first-run message an Apple Silicon Mac shows for this file. If it is the "damaged"
  one instead of the "could not verify" one, set `bundle.macOS.signingIdentity` to `"-"` in
  `app/src-tauri/tauri.conf.json` (ad-hoc signing) so Open Anyway is offered.

## Test

`app/test/e2e_download_notes.py`: the block and its three columns; sizes on the platform links from a pretend
release; the size range when GitHub is down; the Mac line in the hero for a Mac visitor only; the visitor's system
marked; German; 390px with no sideways scroll.
