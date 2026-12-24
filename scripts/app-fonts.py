#!/usr/bin/env python3
"""Makes the app's typeface files (app/ui/assets/fonts/*.woff2, and the @font-face lines of app/ui/fonts.css) from the full
Inter fonts in scripts/fonts/. Each weight becomes two files: "latin" holds the letters and signs most pages show (about
45 KB), "more" holds every other letter Inter has (Greek, Cyrillic, Vietnamese, ... about 150 KB). fonts.css says which
characters are in which file, so a page only fetches what it shows (docs/FIRST-VISIT.md).
Run only when the typeface or the sets below change:  python3 scripts/app-fonts.py
Needs fontTools and Brotli (pip install fonttools brotli)."""
import re
from pathlib import Path
from fontTools import subset

ROOT = Path(__file__).resolve().parents[1]
SRC, OUT, CSS = ROOT / 'scripts/fonts', ROOT / 'app/ui/assets/fonts', ROOT / 'app/ui/fonts.css'
FACES = [('Inter-Regular', 'Inter', 400), ('Inter-Medium', 'Inter', 500), ('Inter-SemiBold', 'Inter', 600), ('Inter-Bold', 'Inter', 700), ('InterDisplay-ExtraBold', 'Inter Display', 800)]
# English and western European letters, punctuation and arrows, then the signs the app's own words use (keys, stars, bullets)
LATIN = ('0000-00FF 0131 0152-0153 02BB-02BC 02C6 02DA 02DC 2000-206F 20AC 2122 2190-2199 2212 2215 2318 2713 FEFF FFFD '
         '21A9 21BA-21BB 21E4-21E5 21EA 2304 232B 2387 25B6 25C6 25CB 25CF 2600 2605-2606 26A0 2717 2764 27F5 2B06')


def codes(text):
    out = set()
    for part in text.split():
        a, _, b = part.partition('-')
        out.update(range(int(a, 16), int(b or a, 16) + 1))
    return out


def ranges(chars):
    """{0x41, 0x42, 0x43, 0x50} -> 'U+41-43, U+50'"""
    out = []
    for c in sorted(chars):
        if out and out[-1][1] == c - 1:
            out[-1][1] = c
        else:
            out.append([c, c])
    return ', '.join(f'U+{a:X}' if a == b else f'U+{a:X}-{b:X}' for a, b in out)


def cut(src, chars, to):
    o = subset.Options()
    o.flavor, o.layout_features, o.name_IDs, o.notdef_outline = 'woff2', ['*'], ['*'], True   # every feature stays: the app uses tabular figures and two alternate letters
    font = subset.load_font(str(src), o)
    s = subset.Subsetter(o)
    s.populate(unicodes=chars)
    s.subset(font)
    subset.save_font(font, str(to), o)
    return round(to.stat().st_size / 1000)


latin, lines = codes(LATIN), []
for name, family, weight in FACES:
    src = SRC / f'{name}.otf'
    have = set(subset.load_font(str(src), subset.Options()).getBestCmap())
    for part, chars in (('latin', have & latin), ('more', have - latin)):
        size = cut(src, chars, OUT / f'{name}-{part}.woff2')
        lines.append(f"@font-face {{ font-family: '{family}'; font-weight: {weight}; font-display: swap; src: url('assets/fonts/{name}-{part}.woff2') format('woff2'); unicode-range: {ranges(chars)}; }}")
        print(f'{name}-{part}.woff2: {len(chars)} characters, {size} KB')
css = CSS.read_text(encoding='utf-8')
start, end = '/* faces: made by scripts/app-fonts.py */', '/* end of faces */'
CSS.write_text(css[:css.index(start)] + '\n'.join([start, *lines, end]) + css[css.index(end) + len(end):], encoding='utf-8')
