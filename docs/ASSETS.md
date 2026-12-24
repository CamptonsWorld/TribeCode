# Assets, inspiration and site templates

*Also on this page, further down: [The design library](#the-design-library).*

What Flint, the agents and people can pull into a project, and where it comes from. Added in v0.25.

## The asset library (`templates/assets.json`, `server/assets.js`, Files › Assets)

Only permissive licenses: CC0, MIT, ISC, Apache-2.0, OFL-1.1, and CC-BY-4.0 with credit. GPL, share-alike (CC-BY-SA),
non-commercial and unlicensed material is left out. Every file added to a project goes to `assets/` and gets a line in
`assets/CREDITS.md` (what, from where, by whom, license, link).

| Kind | Source | How it's added | License |
|---|---|---|---|
| Sound effects | TribeCode's own synth (jump, coin, hit, explosion, power-up, laser, click, select, blip, hurt, pickup, door) | made on the spot as .wav; a seed gives a variation | CC0 |
| Pixel sprites | TribeCode pixel kit (16 sprites, SVG) | built in | CC0 |
| Motion | TribeCode motion presets (one CSS file, reduced motion built in) | built in | CC0 |
| Icons | Lucide, Tabler, Phosphor, Heroicons | single SVG files from pinned npm packages on jsDelivr | ISC / MIT |
| Pixel icons | Pixelarticons, HackerNoon pixel icons | same | MIT |
| Emoji | Twemoji | same | CC-BY-4.0 (graphics) |
| Fonts | Fontsource (Google Fonts, self-hosted) | woff2 + a fonts.css | OFL-1.1 |
| 3D models, rigged and animated | Khronos glTF sample models (Fox with Survey/Walk/Run, Rigged Figure, Rigged Simple, Box Animated, Animated Morph Cube, Lantern, Avocado, Boom Box, Water Bottle, Barramundi Fish, Corset) | .glb from GitHub raw | per model: CC0 or CC-BY-4.0 |
| Textures, HDRIs, models | Poly Haven API (1k sizes) | API, with includes for glTF | CC0 ("Powered by Poly Haven") |

Browse-and-drop sources (download, then drop the files in Files): Kenney (CC0), Quaternius incl. the Universal
Animation Library (CC0), KayKit (CC0), OpenGameArt with the CC0 filter, ambientCG (CC0), Freesound with the CC0 filter.

Libraries listed for agents to install (MIT/Apache): ZzFX, Howler, Tone.js, three.js, model-viewer, Rive runtimes,
Motion, Anime.js, lottie-web, tsParticles, AOS, pixelfx, Pico CSS, daisyUI, Flowbite, Open Props, NES.css.

Left out on purpose: Mixamo (not an open license), GSAP (own "no charge" license), LottieFiles free animations (Lottie
Simple License), Sonniss bundles (royalty-free, not open), LPC sprites (CC-BY-SA/GPL), OpenMoji (CC-BY-SA), Khronos
samples with custom licenses (Duck, BrainStem, Sponza).

Safety: downloads only from an allowlist (cdn.jsdelivr.net, data.jsdelivr.com, raw.githubusercontent.com,
api.polyhaven.com, dl.polyhaven.org), only the file types a kind needs, size caps per file and per request, cleaned
file names, never executed. Agents use the MCP tools `find_assets` and `add_assets`. Flint: "add a jump sound",
"get me a coin sprite", "find a 3D fox".

## The inspiration board (`server/inspo.js`, `app/ui/inspo.js`, on the dashboard)

Drop pictures, paste Pinterest boards and pins, Dribbble/Behance shots, any page or gallery, Google Fonts links, or a
font name. Pages are read through the same SSRF-safe fetcher as chat link previews. Colors are measured in the browser
(canvas + k-means); the palette roles (background, surface, text, accent, accent 2) are picked by rules that keep text
at 12:1 and accents at 3:1 on the background. Fonts map to the website's font pairs and a Fontsource family.
"Dress it up" sets the website's brand kit and writes `design/inspiration.css` (and updates `design/palette.css`).
No AI needed. Flint: "use this for inspiration <link>", "dress it up".

## Site templates (`server/sitetemplates.js`)

The host or project lead saves any project's website as a template (name, tagline and color become `{{name}}`,
`{{tagline}}`, `{{color}}`). New projects start from it in the setup guide ("Make the starter" → pick a template) or
from the Website view. Nothing is ever overwritten.

## Editing the website in the preview (`server/preview.js`, `app/ui/preview.js`)

Edit in the preview bar: double-click text to change it, or click anything and tell Flint what to change. "Change it
to …" and "remove this" need no AI; with an AI, Flint returns small find/replace edits for the page and its CSS that
must match exactly once, and edits that add scripts, event handlers, iframes or outside imports are refused.

## Skills to read

Anthropic's public skills repository (github.com/anthropics/skills) is Apache-2.0 for most skills; the document
skills (docx, pdf, pptx, xlsx) are source-available, not open source, so they're not copied. Community lists worth
reading for agent skills: VoltAgent/awesome-agent-skills, travisvn/awesome-claude-skills,
ComposioHQ/awesome-claude-skills (check each skill's own license before adding it to the shelf).

---

## The design library

One place to find everything that makes a project look and sound like itself, with the licence and source of each item. Open it from Files › Assets (Design library), from Flint ("open the design library", "show me the icons in the library", "play a click sound"), or from the Library buttons in the website designer (Style › Brand kit), App Creator (Look) and Motion Studio (Edit). Code: `app/ui/assetlib.js`, `app/ui/assetlib-data.js`, `app/ui/assetlib.css`.

### What is in it

| Kind | Count | Where it lives | Licence |
|---|---|---|---|
| Colour palettes | 56 (+24 from the shelf's four colour packs) | `assetlib-data.js` | CC0, made for TribeCode |
| UI sounds | 52 | `assetlib-data.js`, drawn with WebAudio, no files | CC0, made for TribeCode |
| Icons | 153 | website designer (a Lucide subset, ISC) and App Creator (drawn for TribeCode) | ISC / CC0 |
| Font pairs | 68 | `fontlib.js`: 10 pairs of the OFL fonts TribeCode ships, plus 58 OFL pairs loaded from Google Fonts when online (system fonts offline). The site editor, App Creator, the Launch kit and the library share the one list; each tile shows a preview line | OFL-1.1 |
| Pictures | 51 | website designer and App Creator illustrations | CC0 |
| Motion feels | 54 | Motion Studio | CC0 |
| Moving backgrounds | 55 | `app/ui/sitefx/` (eight are ports of ThreeUI Community by Meng To, MIT) | MIT |
| App Creator parts | 61 | `appcreator-core.js` + `appcreator-parts.js` | CC0 |
| App Creator ready-made screens | 51 | `appcreator-data.js`, `appcreator-more.js`, `appcreator-parts.js` | CC0 |
| Website sections | 63 | the website designer's section layouts | CC0 |

Only CC0, MIT, ISC, Apache-2.0, BSD, OFL-1.1 and CC-BY-4.0 (with credit) are accepted, also for shelf packs. Files that come from outside (3D models, music, big icon sets) stay in the Assets panel (`assets.js`), which links here.

### How choices are applied

Colours and fonts go into the project's brand kit (`brandkit.js`, `GET|PUT /api/projects/:id/brand`). The website designer, App Creator, Motion Studio and the Launch kit already read the brand kit, so one pick changes the look everywhere. The buttons inside App Creator and Motion Studio also apply the palette to the open design straight away.

### Shelf packs

An add-on shelf item of kind `asset-pack` with a `lib` list (`[{ kind, id, name, tags, license, source, palette? }]`) installs into the library on this device (`TribeAssetLib.installPack`). The four colour packs: pastel, dark mode, earth tones, brights.

### Suggestions

The library registers a `library` provider with the tribe's suggestions: a brand colour close to a named palette offers that whole palette, and a newly installed pack offers a look at what came with it.

### App Creator tap sounds

`theme.sound` (`click`, `tap`, `tick`, `pop`, `bubble`, `typing`) plays a short sound on every tap in the prototype and in the exported web app. Flint: "play a click sound on tap", "no tap sounds".

### Fonts, the Launch kit and translated reasons (feat/asset-libs2)

- **Fonts**: `app/ui/fontlib.js` holds every pair with its mood (calm, bold, playful, serious, elegant, tech, retro, hand). Bundled families load from `assets/site-fonts`; the others add one Google Fonts css2 link (`TribeFontLib.load`). A site's CSS starts with an `@import` of that link, so exports work online and fall back to system fonts offline. The desktop app allows `fonts.googleapis.com` styles and `fonts.gstatic.com` fonts for this. Flint: "use a calmer font", "use a bolder font", "switch the font to playfair".
- **Launch kit**: the Library button in its header opens the shared picker. Colours and fonts go to the brand kit (screenshots, icons, paywalls redraw), and an icon becomes the app icon's symbol (`site:` and `app:` icons draw on the canvas).
- **Why lines**: every suggestion's "why" sentence, the "It came from" line and the learning line go through `TribeI18n.t`, with rows and patterns in `i18n-more.js`.

*Brought in from `ASSET-LIBRARY.md` on 2026-12-16. The page as it was is kept in [archive/ASSET-LIBRARY.md](archive/ASSET-LIBRARY.md).*
