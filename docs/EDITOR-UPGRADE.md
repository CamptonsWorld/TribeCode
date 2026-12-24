# Editor upgrade: study plan

Status: wave 1 released in v0.53.0; the later waves are ideas   ·   Owner thread: TribeCode project, "Upgrade TribeCode from top editors" (2026-12-08)

## The ask

Campton, 2026-12-08:

> Also scan Premiere editors that we use out there in the world, and then get the best of the free MIT licensed GitHub repo options. Use the best of the features, performance, consistency, button presses, UI, UX, and upgrade overall tribe code in every aspect without changing the look too much. But I trust your suggestions.

Read as "premier editors": the code editors and collaborative coding tools people use every day (VS Code, Cursor, Zed, Windsurf, Sublime Text, JetBrains IDEs), plus Figma for the design side. TribeCode has no video editing surface, so Adobe Premiere was not the target. If it was meant, say so and this plan gets a section for it.

## What it's for

Anyone who opens a file in TribeCode's Code view, or presses Ctrl K, has years of muscle memory from those editors. Every key that does nothing (or the wrong thing) is a small "this isn't a real tool" moment. The aim is that the hands already know TribeCode: the same keys, the same small helpers, nothing lost by accident, with the look unchanged.

## Research

### What the best editors do that people notice

| Editor | What people praise it for | What TribeCode takes |
|---|---|---|
| VS Code (MIT, Code-OSS) | The keys everyone knows: Tab/Shift Tab, Ctrl /, Alt ↑↓ move line, Shift Alt ↑↓ copy line, Ctrl Shift K delete line, Ctrl D next match, Ctrl L line; auto-closing brackets with type-over; "detect indentation"; a status bar (Ln, Col, spaces, language); Ctrl Shift P command palette with `>`; recently used commands on top; matched letters highlighted | All of these (wave 1) |
| Cursor / Windsurf | VS Code's keys plus inline AI edits (Ctrl K in the editor), accept/reject per hunk | TribeCode already has the diff preview and per-hunk apply in the AI bridge (`aibridge.js`); the editor keeps Ctrl K for the palette, since it is the app-wide key |
| Zed (GPL-3 / Apache-2 parts) | Speed: sub-second start, input latency under ~2 ms, big files with no hitching; multiplayer editing built in | Ideas only (licence): keep the editor a plain textarea (no layout work per key), one replaced range per key, no re-render while typing. Multiplayer already lives in docs (`ot.js`) |
| Sublime Text | Goto Anything, fast fuzzy matching with initials | Initials and loose matching in the palette |
| JetBrains | Smart Home, unsaved-change safety | Smart Home; never lose an edit |
| Figma | Single-key tools, Ctrl K style quick actions | Already covered by the design canvas (docs/EDITOR-PARITY.md) |

Sources checked 2026-12-08: dev.to comparisons of Cursor, Windsurf and Zed in 2026 (Zed: under half a second to start, under 2 ms input latency; Cursor: Tab completion, Cmd K inline edits; Windsurf: Cascade agent), the VS Code default keybindings, and each project's licence file in its repository.

### Open source with licences (checked in each repository on 2026-12-08)

| Project | Licence | Used for |
|---|---|---|
| [CodeJar](https://github.com/antonmedv/codejar) (Anton Medvedev) | MIT | Idea: keep indentation on Enter, an extra indent after an opener, a closer on its own line |
| [indent-textarea](https://github.com/fregante/indent-textarea), [text-field-edit](https://github.com/fregante/text-field-edit) (Federico Brigante) | MIT | Idea: edit a textarea through `execCommand('insertText')` so the browser's own undo keeps working |
| [fzy](https://github.com/jhawthorn/fzy) (John Hawthorn) | MIT | Idea: score a fuzzy match by consecutive letters and word starts |
| [command-score](https://github.com/superhuman/command-score) (Superhuman), [cmdk](https://github.com/pacocoursey/cmdk) (Paco Coursey) | MIT | Idea: prefix, then word-start, then substring, then loose, in that order |
| [tinykeys](https://github.com/jamiebuilds/tinykeys) (Jamie Kyle) | MIT | Checked; not needed (the bindings are a few `if`s) |
| [VS Code](https://github.com/microsoft/vscode) | MIT | The key map, as the reference |
| [Zed](https://github.com/zed-industries/zed) | GPL-3 (editor), Apache-2 (parts) | Ideas only; no code |
| [fuzzysort](https://github.com/farzher/fuzzysort) | MIT | Checked; fzy's idea is enough |

No code was copied from any of them: TribeCode keeps zero npm dependencies and writes its own small versions. NOTICE lists them under "Ideas from" anyway.

## Gaps filled

What the ask didn't say but the editor needed:

- **Undo must survive.** Every key change goes through `insertText`, so Ctrl Z and Ctrl Y work as in a normal text box (falls back to `setRangeText` if a browser refuses).
- **No lost edits.** Closing the file, opening another one, Esc, or leaving the page with unsaved changes now asks first. Before, Esc in the editor showed the "Drop your changes?" question and then the view's own Esc closed the file anyway, losing the draft. Fixed.
- **Keys must not fight.** The editor's keys stop there: Ctrl / in the editor comments a line instead of also opening Help's shortcut list. Ctrl Shift K stays the Tribe context drawer everywhere else; inside the editor it deletes the line, as in VS Code.
- **The file's own indent.** Tabs, 2 or 4 spaces are read from the file, not forced to 2.
- **Quotes in words.** `it's` and `don't` don't get a second quote.
- **Phones.** The gutter hides under 820px; the keys are for keyboards and do nothing on touch.
- **Reduced motion.** The only motion is the focus border colour (`--dur-quick`), which motion.css already switches off.
- **Discoverability.** Hovering the editor lists its keys; the palette's placeholder says `>` is for commands; Ctrl Shift P opens it.
- **AI tiers.** None needed: all of this is rules, no model.

## Design

The look is unchanged apart from two quiet additions that match the file viewer: line numbers to the left of the editor (the viewer already had them, same font, colour and divider), and a faint status line under it: `Ln 12, Col 4 · Spaces: 2 · JavaScript · ● Not saved`. In the palette, matched letters get the same soft `<mark>` the message search already uses. Tokens only, flat matte, no new colours.

## Waves

**Wave 1: the keys and the palette (this PR)**
- `app/ui/codeedit-core.js` (pure, tested in node): indent, outdent, Enter, pairs, Backspace, comments for 50+ file kinds, move/copy/delete lines, select word/next match/line, smart Home, Ln/Col, indent detection.
- `app/ui/codefiles.js`: the wiring, gutter, status line, unsaved guard. `app/ui/repo.js`: Ctrl Shift K yields to the editor.
- `app/ui/palette-core.js` + `app/ui/palette.js`: initials, every word in any order, loose matching, matched letters marked, recent rows first, `>` for commands only, Ctrl Shift P, PageUp/PageDown.
- Tests: `codeedit_core_test.js` (67 checks), `palette_core_test.js` (18), `e2e_code_edit.py` (real key presses, undo, the unsaved guard), `e2e_palette_match.py`.
- Done when: CI green and Campton has tried Edit on a file and Ctrl K on his PC.

**Wave 2: suggested next (not built)**
- Find and replace in the editor (Ctrl F / Ctrl H), with match count; Ctrl G go to line.
- Quick open a file by name from anywhere (Ctrl P), using the same matcher over the repo tree.
- Light syntax colour while editing (an overlay under a transparent textarea, the viewer's tokenizer), only for files under ~2,000 lines to keep typing instant.
- One shortcut list (Help's Ctrl /) that reads the editor's keys from `TribeCodeEdit` so it never drifts.

**Wave 3: suggested later**
- Multi-cursor (Ctrl D adding carets) would need a real editor surface; weigh against keeping zero dependencies.

## Decisions

- 2026-12-08: "Premiere" read as premier editors (code and design tools), not Adobe Premiere. **Open** if Campton meant video.
- 2026-12-08: no editor library (CodeMirror, Monaco). Both are MIT and excellent but large; a textarea with these keys covers what people reach for in a quick edit, keeps zero dependencies and stays instant.
- 2026-12-08: in the editor, VS Code's keys win over app-wide ones (Ctrl Shift K, Ctrl /), like any editor with focus. Everywhere else the app's keys are unchanged.

## Proof

- `node app/test/codeedit_core_test.js`, `node app/test/palette_core_test.js`: pass.
- `python3 app/test/e2e_code_edit.py`, `e2e_palette_match.py`, `e2e_files_code.py`, `e2e_explorer_fixes.py`: pass in the cloud sandbox (Chrome, Linux).
- `app-bundle --check`, `stamp-ui --check`, `bundle_test`, `design-tokens --check`, `pwa-audit`: pass.
- Not yet checked on a real Windows PC (WebView2) or a Mac (WebKit). Both support `insertText` with undo; worth a quick try.
