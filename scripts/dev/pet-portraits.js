#!/usr/bin/env node
// Pixel portraits for the built-in desk pets (docs/DESK-PET-PLAN.md). Runs the app's own tokenless generator
// (app/ui/pixelportrait.js) in a headless browser on the inspiration pictures in design/inspiration/pets/ and writes
//   app/ui/assets/pets/<name>-256.png, -64.png, -sheet.png (the 8 idle frames, 96px each), <name>.json, <name>-look.md
//   app/ui/pixelportrait-data.js  (window.TribePortraitData: the same portraits, for the app)
// Usage: node scripts/dev/pet-portraits.js [--out <folder for copies>]
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..'), UI = path.join(ROOT, 'app', 'ui'), OUT = path.join(UI, 'assets', 'pets'), SRC = path.join(ROOT, 'design', 'inspiration', 'pets');
// crop: the square of the picture to use, as shares of its width (x, y of the corner, then the side). eyes: where they are on
// the 48x48 grid, set by hand here because the guess is not sure enough on painted faces (in the app you tap them).
const PETS = [
  { id: 'nova', name: 'Nova', file: 'nova.jpg', crop: [0.02, 0.115, 0.96], colors: 14, eyes: [[21, 18, 3, 2], [28, 18, 3, 2]], from: 'her inspiration picture',
    motifs: ['Hair: long and wavy, magenta to crimson, parted in the middle.', 'Backdrop: a dark navy circuit board with blue traces.', 'The mark is a gold star.', 'Name colour: pink.'] },
  { id: 'lumina', name: 'Lumina', file: 'lumina.jpg', crop: [0.14, 0.1, 0.72], colors: 14, balance: 0.6, eyes: [[18, 12, 3, 2], [28, 12, 3, 2]], from: 'her inspiration picture',
    motifs: ['Hair: silver-white and wispy, blown to one side.', 'Cloak: woven moss green.', 'The mark is a golden ember. A thin spiral curls beside her.', 'Backdrop: a moonlit forest with ruined arches.'] },
];
(async () => {
  const { chromium } = require('playwright');
  const copy = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : '';
  const b = await chromium.launch(), page = await b.newPage();
  await page.setContent('<!doctype html><title>portraits</title>');
  await page.addScriptTag({ path: path.join(UI, 'pixelportrait.js') });
  fs.mkdirSync(OUT, { recursive: true }); if (copy) fs.mkdirSync(copy, { recursive: true });
  const data = {};
  for (const pet of PETS) {
    const url = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(SRC, pet.file)).toString('base64');
    const r = await page.evaluate(async ({ url, pet }) => {
      const img = new Image(); img.src = url; await img.decode();
      const w = img.naturalWidth, T = window.TribePortrait;
      const p = T.fromImage(img, { name: pet.name, colors: pet.colors, balance: pet.balance || 0, crop: { x: pet.crop[0] * w, y: pet.crop[1] * w, w: pet.crop[2] * w, h: pet.crop[2] * w }, ...(pet.eyes ? { eyes: pet.eyes } : {}), ...(pet.spark ? { spark: pet.spark } : {}) });
      return { p, big: T.png(p, 256), small: T.png(p, 64), sheet: T.sheet(p, 96).url, look: T.look(p, { from: pet.from, motifs: pet.motifs }), text: T.encode(p) };
    }, { url, pet });
    const save = (name, body) => { fs.writeFileSync(path.join(OUT, name), body); if (copy) fs.writeFileSync(path.join(copy, name), body); };
    const bin = u => Buffer.from(u.split(',')[1], 'base64');
    save(`${pet.id}-256.png`, bin(r.big)); save(`${pet.id}-64.png`, bin(r.small)); save(`${pet.id}-sheet.png`, bin(r.sheet));
    save(`${pet.id}.json`, JSON.stringify(r.p) + '\n'); save(`${pet.id}-look.md`, `# ${pet.name}\n\n${r.look}`);
    data[pet.id] = r.p;
    console.log(`${pet.name}: ${r.p.palette.length} colours, eyes ${JSON.stringify(r.p.eyes)}, spark ${JSON.stringify(r.p.spark)}`);
  }
  fs.writeFileSync(path.join(UI, 'pixelportrait-data.js'), `// Made by scripts/dev/pet-portraits.js from design/inspiration/pets/. Do not edit by hand.\nwindow.TribePortraitData = ${JSON.stringify(data)};\n`);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
