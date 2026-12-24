// Code from the internet, checked before it runs. A few big helpers aren't shipped with the app: 3D models (viewers.js),
// MP4 video (motionstudio.js), speech to text (voicenote.js). They come from jsDelivr, at a fixed version, the first time
// somebody needs one. A browser can't check an import() by itself, so each file is fetched, its SHA-384 is compared with
// that of the file in the npm package (jsDelivr serves it byte for byte), and only then is it run, from a blob: address.
// The desktop app's window lets no other script from outside run. A changed file never runs.
//   const lib = await TribeChecked.load({ url, sri });      // a module
//   const buf = await TribeChecked.bytes({ url, sri });     // the bytes alone, as for a .wasm file
//     An error carries .integrity = true when the file was not the one we know.
//   A newer version: npm pack <package>@<version>, unpack it, then openssl dgst -sha384 -binary <file> | base64
// brainworker.js does the same for the local brain; it is a worker and can't reach this file.
(function () {
  'use strict';
  async function bytes({ url, sri }) {
    const file = url.split('/').pop();
    if (!(window.crypto && crypto.subtle)) throw new Error('This page has no https address, so the app can’t check what it downloads.');
    const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error(`HTTP ${r.status} for ${file}`);
    const buf = await r.arrayBuffer(), got = 'sha384-' + btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-384', buf))));
    if (got !== sri) throw Object.assign(new Error(`${file} failed its integrity check, so it was not run`), { integrity: true });
    return buf;
  }
  const blobOf = code => URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  // A module may ask for its own address to find the files beside it. A blob: address is no use for that: it gets the real one.
  const text = async file => new TextDecoder().decode(await bytes(file)).replaceAll('import.meta.url', JSON.stringify(file.url));
  async function load(file) { const u = blobOf(await text(file)); try { return await import(u); } finally { URL.revokeObjectURL(u); } }
  window.TribeChecked = { bytes, text, load, blobOf };
})();
