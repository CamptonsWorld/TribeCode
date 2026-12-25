// How a tribe that lives in this browser is written down (docs/COPIES.md, "A tribe in your browser"). offline.js uses it.
// localStorage holds such a tribe as one text. Two things used to lose work there without a word:
//   * Two tabs. Each has the tribe in memory, and the last one to write wiped out what the other had done. Now a tab takes in
//     what another one wrote before it answers and before it writes, put together like the work of two people (merge.js).
//   * A full browser. localStorage takes about five million letters for everything TribeCode keeps, and whatever came after that
//     was gone at the next visit. Now long texts wait in the browser's big store (IndexedDB) under a name, and the tribe has
//     { $long: name } in their place. When there is no room anywhere, full() says so.
// The tribe in memory always has every text in full; only what is written down has names in it.
//
//   const keep = TribeSoloStore({ key, store, blobs: { put, get }, merge, room, aside, full, sorry })
//   keep.open()      -> the tribe that is open in this browser, or null
//   keep.fresh(d)    -> true: d has everything any tab did · false: d isn't the open tribe any more · or a promise of one of the two
//   keep.save(d)     writes it down · false: it isn't the open tribe any more
//   keep.news()      -> true once, after something from another tab came in
//   keep.start()     another tribe is about to be the open one     keep.clear()  none is     keep.moved()  its text went to another key
//   keep.hear(text)  the browser told of somebody else's write (its storage event)     keep.leave(d)  this tab closes
//   keep.text(d)     a tribe as text, to set it aside              keep.wake(d)  its long texts come back: a promise, or null
//   keep.wants(name) -> true while a text with this name is in use
'use strict';
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.TribeSoloStore = make(); })(typeof self !== 'undefined' ? self : this, () => {
  const LONG = 1500;       // a text this long may wait in the big store
  const ROOM = 3e6;        // when the whole is longer than this, the long ones go there
  const PATIENCE = 8000;   // the big store answers within this, or its text comes at the next start
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const parse = t => { try { return JSON.parse(t || 'null'); } catch { return null; } };
  const word = n => Math.random().toString(36).slice(2, 2 + n);
  const idOf = x => x.id || x.slug;
  const within = (p, ms) => { let t; return Promise.race([p, new Promise(r => { t = setTimeout(r, ms, null); })]).finally(() => clearTimeout(t)); };
  // everything somebody writes in lines: pages, what a task says, notes, the vision. Each as [which one, the thing it is in, its field]
  const words = d => [...['docs', 'tasks'].flatMap(k => Object.entries(d[k] || {}).flatMap(([p, l]) => l.map(x => [`${k} ${p} ${idOf(x)}`, x, 'body']))), ...(d.scratch || []).map(x => ['note ' + x.id, x, 'text']), ...Object.keys(d.vision || {}).map(p => ['vision ' + p, d.vision, p])];
  const OWN = ['current', 'seq'];   // each tab has its own project open
  // the same tribe, whatever order its parts were put in
  const same = (a, b, top) => {
    if (a === b) return true; if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    const on = (o, k) => o[k] !== undefined && !(top && (k === '$tabs' || OWN.includes(k))), x = Object.keys(a).filter(k => on(a, k)), y = Object.keys(b).filter(k => on(b, k));
    return x.length === y.length && x.every(k => same(a[k], b[k]));
  };

  return function TribeSoloStore({ key, store, blobs, merge, room = () => {}, aside = () => [], full = () => {}, later = (fn, ms) => setTimeout(fn, ms), sorry = () => 'This text can’t be read right now. Close TribeCode and open it again.' }) {
    const REV = key + '.rev';   // changes with every write, so a tab sees in a moment that there is nothing new
    const read = k => { try { return store.getItem(k); } catch { return null; } };
    const put = (k, t) => { try { store.setItem(k, t); return true; } catch { return false; } };
    // d.$tabs says how often each tab had written when this was written. So a tab can tell what the other one had seen: two tabs
    // may write in the same moment, and then what is missing in the other one's text was not taken out by it.
    const tab = 't' + word(5); let turn = 0, tabs = {};
    let rev = null, bases = [];   // what this tab read or wrote lately, newest first: { tabs, text, names }. One of them is what the other tab started from
    let heard = [];               // what others wrote and this tab hasn't put in yet: { tabs, text }. It may be gone from under the key already
    let byName = new Map(), byText = new Map(), waiting = null, moving = false, came = false, now = null;
    let owed = false, tries = 0;  // owed: this tab has something that isn't under the key

    const know = (n, t) => { byName.set(n, t); byText.set(t, n); };
    const forget = () => { const on = n => bases.some(b => b.names.has(n)), l = [...byName].filter(([n]) => on(n)); byName = new Map(l); byText = new Map(l.map(([n, t]) => [t, n])); };
    const based = b => { bases.unshift(b); let n = 0, size = 0; while (n < bases.length && n < 16 && (n < 3 || size < 1e7)) size += bases[n++].text.length; bases.length = n; };
    const stamp = () => { rev = word(10); put(REV, rev); };
    const saw = (a, b) => Object.keys(a).every(t => (b[t] || 0) >= a[t]);
    const tabsOf = t => { const i = String(t || '').lastIndexOf('"$tabs":{'); return i < 0 ? {} : parse(t.slice(i + 8, t.indexOf('}', i) + 1)) || {}; };
    const both = (a, b) => { const o = { ...a }; for (const t of Object.keys(b)) o[t] = Math.max(o[t] || 0, b[t]); return o; };

    // The tribe as text, long texts by their name when they have one. used gets those names, loose the long texts without one.
    function text(d, used, loose) {
      if (!byText.size && !loose) return JSON.stringify(d);
      return JSON.stringify(d, (k, v) => {
        if (typeof v !== 'string') return v;
        const n = byText.get(v); if (n) { if (used) used.add(n); return { $long: n }; }
        if (loose && v.length >= LONG) loose.add(v);
        return v;
      });
    }
    // Every { $long: name } gets its words, in place. names gets all of them, miss those whose words aren't here yet
    function fill(o, names = new Set(), miss = new Set()) {
      if (o && typeof o === 'object') for (const k of Object.keys(o)) {
        const v = o[k]; if (!v || typeof v !== 'object') continue;
        if (typeof v.$long !== 'string') { fill(v, names, miss); continue; }
        names.add(v.$long); if (byName.has(v.$long)) o[k] = byName.get(v.$long); else miss.add(v.$long);
      }
      return { names, miss };
    }
    // Words that can't be read keep their name, so they are still there next time.
    async function fetch(names) {
      await Promise.all([...names].map(async n => {
        let t = null; try { t = await within(blobs.get(n), PATIENCE); } catch {}
        know(n, typeof t === 'string' ? t : `${sorry()} (${n})`);
      }));
    }
    const hold = p => { const q = p.finally(() => { if (waiting === q) waiting = null; }); return waiting = q; };
    function wake(d) { const { miss } = fill(d); return miss.size ? hold(fetch(miss).then(() => { fill(d); })) : null; }

    function fresh(d) {
      if (waiting) return waiting.then(() => fresh(d));
      const r = read(REV); if (r === rev && !heard.length) return true;
      const raw = read(key), theirs = parse(raw); if (!theirs || !theirs.on || theirs.id !== d.id) return false;
      const under = tabsOf(raw), l = heard.filter(h => !saw(h.tabs, under)); if (!bases[0] || raw !== bases[0].text) l.push({ tabs: under, text: raw });
      let whole = !l.length;   // what is under the key now is all there is
      for (const h of l) { const r = take(d, h); if (r.miss) return hold(fetch(r.miss)).then(() => fresh(d)); if (h.text === raw) whole = r.same; }
      heard = []; rev = r; forget();
      owed = !whole; if (whole) tries = 0;
      else later(() => { if (owed && now === d) save(d); }, tries++ ? Math.random() * 50 * Math.min(tries, 10) : 0);   // that tab hadn't heard of this one: what is here goes in again. By chance a little later each time, so two tabs don't do it forever
      return true;
    }
    // Puts what another tab wrote into d. -> { miss }: long texts have to be read first · { same }: d has nothing that this one doesn't
    function take(d, h) {
      const theirs = parse(h.text); if (!theirs || theirs.id !== d.id) return {};
      const { names, miss } = fill(theirs); if (miss.size) return { miss };
      const from = bases.find(b => saw(b.tabs, h.tabs)), was = from ? parse(from.text) : {}, mine = parse(JSON.stringify(d)), M = merge(); fill(was);
      const two = [tag(mine, 1), tag(theirs, 1)]; if (!saw(tabs, h.tabs) && tab > (Object.keys(h.tabs).pop() || '')) two.reverse();   // in the same moment: both tabs come to the same result
      const next = M ? M.keep(tag(was, 1), ...two) : theirs;
      if (M) {   // the same line changed in both tabs: both lines stay
        const [w, a, b] = [was, ...two].map(x => new Map(words(x).map(([k, o, f]) => [k, o[f]])));
        for (const [k, o, f] of words(next)) { const x = a.get(k), y = b.get(k); if (typeof x === 'string' && typeof y === 'string' && x !== y && x !== w.get(k) && y !== w.get(k)) o[f] = M.keep(w.get(k) || '', x, y, 'both'); }
      }
      tag(next); tag(theirs);
      for (const k of OWN) if (k in d) next[k] = d[k];
      next.$tabs = tabs = both(h.tabs, tabs); into(d, next); came = true;
      based({ tabs: h.tabs, text: h.text, names }); return { same: same(theirs, d, true) };
    }
    // pages have an address instead of an id
    function tag(d, on) { for (const l of Object.values(d.docs || {})) for (const x of l) { if (on) x.id = x.slug; else delete x.id; } return d; }
    // b goes into a, thing by thing: whoever holds on to a task or a list of this tribe still holds the right one
    function into(a, b) {
      if (Array.isArray(a)) {
        const had = new Map(a.filter(x => isObj(x) && idOf(x)).map(x => [idOf(x), x])), next = b.map(x => { const o = isObj(x) && idOf(x) && had.get(idOf(x)); return o ? into(o, x) : x; });
        a.length = 0; for (const x of next) a.push(x); return a;
      }
      for (const k of Object.keys(a)) if (!(k in b)) delete a[k];
      for (const [k, v] of Object.entries(b)) { const o = a[k]; a[k] = (isObj(o) && isObj(v)) || (Array.isArray(o) && Array.isArray(v)) ? into(o, v) : v; }
      return a;
    }

    function save(d) {
      now = d; const f = fresh(d);
      if (f !== true) { if (f) f.then(ok => { if (ok && now === d) save(d); }); return !!f; }
      const mine = both(tabs, {}); delete mine[tab]; mine[tab] = ++turn;   // the newest last, and tabs of long ago go
      const old = Object.keys(mine); for (const t of old.slice(0, Math.max(0, old.length - 40))) delete mine[t];
      d.$tabs = tabs = mine;
      const names = new Set(), t = text(d, names); let ok = put(key, t);
      if (!ok) { room(); ok = put(key, t); }
      if (ok) { owed = false; based({ tabs, text: t, names }); stamp(); forget(); }
      if (ok && t.length <= ROOM) return true;
      const loose = new Set(); text(d, null, loose); move(d, loose, ok); return true;
    }
    // Long texts go to the big store first; only then the small one can say where they are.
    async function move(d, loose, ok) {
      if (moving) return; moving = true;
      let n = 0; try { n = await shelve(loose); if (!n && !ok) for (const k of aside()) n += await slim(k); } finally { moving = false; }
      if (now !== d) return;
      if (n) save(d); else if (!ok) full();
    }
    async function shelve(texts) {
      let n = 0;
      for (const t of texts) { const name = `txt-${Date.now().toString(36)}-${word(10)}`; let there = false; try { there = await blobs.put(name, t); } catch {} if (there) { know(name, t); n++; } }
      return n;
    }
    // a tribe that waits on this device makes room the same way
    async function slim(k) {
      const raw = read(k), d = parse(raw), loose = new Set(); if (!d) return 0;
      text(d, null, loose); const n = await shelve(loose), t = text(d);
      return t.length < raw.length && read(k) === raw && put(k, t) ? n || 1 : 0;
    }

    return {
      save, fresh, text, wake,
      open() {
        rev = read(REV); const raw = read(key), d = now = parse(raw); came = false; heard = [];
        tabs = tabsOf(raw); const { names } = fill(parse(raw)); bases = raw ? [{ tabs, text: raw, names }] : []; if (d) wake(d); return d;
      },
      start() { rev = read(REV); bases = []; heard = []; tabs = {}; now = null; came = false; byName.clear(); byText.clear(); },
      clear() { for (const k of [key, REV, key + '.clock']) try { store.removeItem(k); } catch {} rev = null; bases = []; heard = []; now = null; came = false; byName.clear(); byText.clear(); },   // no REV: the other tabs look, and find none
      moved() { if (read(key) === null) this.clear(); else { stamp(); now = null; came = false; } },
      news() { const n = came; came = false; return n; },
      hear(t) {   // of texts that follow one another only the last one counts
        rev = ''; const h = { tabs: tabsOf(t), text: t }; if (!t || saw(h.tabs, tabs)) return;
        heard = [...heard.filter(x => !saw(x.tabs, h.tabs)), h];
      },
      leave(d) { if ((owed || heard.length) && now === d) save(d); },
      wants: n => byName.has(n),
    };
  };
});
