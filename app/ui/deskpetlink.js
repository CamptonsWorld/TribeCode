// Reach the desk pet from the app (docs/DESK-PET-PLAN.md wave 2): a Ctrl K entry, "Open my desk pet", and "Take it to
// the desktop" on your AI helper's sheet in a session, which fills the pet's name, words and pixel portrait from the
// helper before opening it. The pet keeps everything on this device (localStorage 'tribe.deskpet.v1', deskpet.js).
// Public: window.TribeDeskPetLink = { open(), take({ name, about, picture }), seed(pet) }
(function () {
  'use strict';
  const KEY = 'tribe.deskpet.v1';
  const tauri = () => window.__TAURI__ || null;

  // Merge the helper into the pet's saved state, leaving its chats, brain and look alone.
  function seed(pet) {
    let d = null; try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
    if (!d || d.v !== 1) d = { v: 1 };
    d.pet = { ...(d.pet || {}) };
    if (pet.name) d.pet.name = String(pet.name).slice(0, 24);
    if (pet.about != null) d.pet.about = String(pet.about).slice(0, 400);
    if (pet.portrait && pet.portrait.px) d.pet.portrait = pet.portrait;
    try { localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch { return false; }
  }

  // A picture (data URL or same-origin URL) becomes a 48px pixel portrait; nothing on failure.
  function portraitFrom(src, name) {
    const T = window.TribePortrait; if (!T || !src) return Promise.resolve(null);
    return new Promise(res => {
      const img = new Image(); img.decoding = 'async';
      img.onload = () => { try { res(T.fromImage(img, { name })); } catch { res(null); } };
      img.onerror = () => res(null);
      img.src = src;
    });
  }

  async function open() {
    const W = tauri() && tauri().webviewWindow;
    if (W) {
      try {
        const old = await W.WebviewWindow.getByLabel('deskpet-chat');
        if (old) { await old.show(); await old.setFocus(); return 'window'; }
        new W.WebviewWindow('deskpet-chat', { url: 'deskpet.html', title: 'Desk pet', width: 420, height: 660, minWidth: 340, minHeight: 460 });
        return 'window';
      } catch {}
    }
    const w = window.open('deskpet.html', 'tribe-deskpet', 'popup,width=420,height=660');
    if (!w) { location.href = 'deskpet.html'; return 'page'; }
    return 'popup';
  }

  async function take(h) {
    const name = String((h && h.name) || '').trim() || 'Nova';
    const data = window.TribePortraitData || {};
    const own = data[name.toLowerCase()] || null;   // Nova and Lumina have hand-made portraits
    const portrait = own || (await portraitFrom(h && h.picture, name));
    const ok = seed({ name, about: (h && h.about) || '', portrait });
    const toast = window.TribeApp && window.TribeApp.toast;
    if (!ok) { if (toast) toast('This device is out of room for the desk pet.', 'err'); return false; }
    await open();
    if (toast) toast(`${name} is on your desktop. It keeps its chats on this device.`);
    return true;
  }

  (window.TribePaletteActions = window.TribePaletteActions || []).push(() => [
    { kind: 'Action', label: 'Open my desk pet', keys: 'desk pet desktop helper companion pixel nova lumina take my helper', run: () => open() },
  ]);
  window.TribeDeskPetLink = { open, take, seed };
})();
