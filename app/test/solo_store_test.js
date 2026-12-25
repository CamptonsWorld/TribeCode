// A tribe that lives in the browser: app/ui/solostore.js, without a browser. Nothing you do gets lost in two tabs or in a full
// browser. The tabs here hear of each other late and in the order Chrome uses: what a tab wrote itself counts for it until the
// browser has taken it down, and only then it hears what the others wrote. Rules: docs/COPIES.md, "A tribe in your browser".
'use strict';
const assert = require('node:assert/strict');
const Store = require('../ui/solostore.js'), M = require('../ui/merge.js');

let seed = 11; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return Math.floor(seed / 65536) % n; };
let n = 0; const ok = what => { n++; console.log(`ok ${n} - ${what}`); };
const KEY = 'tribe', tribe = (more = {}) => ({ on: true, mode: 'solo', id: 'd-1', current: 'p', seq: 0, projects: [{ id: 'p', name: 'One' }], tasks: { p: [] }, docs: { p: [] }, chat: { p: [] }, ...more });

function browser({ quota = 5e6, big = 1e9 } = {}) {
  const disk = new Map(), blobs = new Map(), tabs = [];
  const size = m => { let s = 0; for (const [k, v] of m) s += k.length + v.length; return s; };
  let due = [], clock = 0;
  const b = { disk, blobs, tabs, later: (fn, ms) => due.push([clock + ms, fn]), tick() { if (!due.length) return false; due.sort((x, y) => x[0] - y[0]); const [at, fn] = due.shift(); clock = Math.max(clock, at); fn(); return true; },
    blob: { put: async (k, v) => { let s = v.length; for (const x of blobs.values()) s += x.length; if (s > big) return false; blobs.set(k, v); return true; }, get: async k => (b.away ? undefined : blobs.has(k) ? blobs.get(k) : null) },
    async open(first, more) {
      const cache = new Map(disk), mine = new Map(), t = { out: [], heard: [], told: 0 };
      const write = (k, v) => {
        const next = new Map(cache); if (v === null) next.delete(k); else next.set(k, v); if (v !== null && size(next) > quota) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
        if (v === null) cache.delete(k); else cache.set(k, v); mine.set(k, (mine.get(k) || 0) + 1); t.out.push([k, v]);
      };
      t.keep = Store({ key: KEY, store: { getItem: k => (cache.has(k) ? cache.get(k) : null), setItem: (k, v) => write(k, String(v)), removeItem: k => write(k, null) }, blobs: b.blob, merge: () => M, later: b.later, full: () => { t.told++; }, ...more });
      t.hear = () => { const [k, v, own] = t.heard.shift(); if (own) { mine.set(k, mine.get(k) - 1); return; } if (!mine.get(k)) { if (v === null) cache.delete(k); else cache.set(k, v); } t.keep.hear(k === KEY ? v : null); };
      if (first) { t.keep.start(); t.db = first; t.keep.save(t.db); } else t.db = t.keep.open();
      t.ready = async () => { if (!t.db) return false; return (await t.keep.fresh(t.db)); };
      t.save = () => t.keep.save(t.db); tabs.push(t); await t.ready(); return t;
    },
    take(t) { const [k, v] = t.out.shift(); if (v === null) disk.delete(k); else disk.set(k, v); for (const u of tabs) u.heard.push([k, v, u === t]); },
    async close(t) { while (t.heard.length) t.hear(); await t.ready(); t.keep.leave(t.db); while (t.out.length) b.take(t); tabs.splice(tabs.indexOf(t), 1); },
    async calm() { for (let i = 0; i < 200; i++) { for (const t of tabs) { while (t.out.length) b.take(t); } for (const t of tabs) { while (t.heard.length) t.hear(); await t.ready(); } await new Promise(r => setImmediate(r)); if (!tabs.some(t => t.out.length || t.heard.length) && !b.tick()) return; } throw new Error('the tabs never agree'); },
  };
  return b;
}
const titles = d => d.tasks.p.map(t => t.title).sort();

(async () => {
  {
    const b = browser(), one = await b.open(tribe()); await b.calm(); const two = await b.open();
    one.db.tasks.p.push({ id: 't1', title: 'in the first tab' }); one.save(); await b.calm();
    assert.deepEqual(titles(two.db), ['in the first tab'], 'the other tab has it'); assert.equal(two.keep.news(), true); assert.equal(two.keep.news(), false, 'told once');
    const held = two.db.tasks.p[0]; two.db.tasks.p.push({ id: 't2', title: 'in the second tab' }); held.title = 'renamed there'; two.save(); await b.calm();
    assert.deepEqual(titles(one.db), ['in the second tab', 'renamed there']); assert.deepEqual(titles((await b.open()).db), titles(one.db));
    one.db.tasks.p.splice(0, 1); one.save(); await b.calm(); assert.deepEqual(titles(two.db), ['in the second tab'], 'what one tab takes out is gone in the other');
    one.db.projects.push({ id: 'q', name: 'Two' }); one.db.current = 'q'; one.save(); await b.calm(); assert.equal(two.db.current, 'p', 'each tab has its own project open');
    ok('two tabs: each has what the other one did, and nothing is wiped out');
  }
  {
    const b = browser(), one = await b.open(tribe()); await b.calm(); const two = await b.open(); await b.calm();
    const page = { slug: 'notes', title: 'Notes', body: 'one\ntwo\nthree' }; one.db.docs.p.push(page); one.save(); await b.calm();
    one.db.docs.p[0].body = 'ONE\ntwo\nthree'; one.save(); two.db.docs.p[0].body = 'one\ntwo\nTHREE'; two.save();   // the same moment: neither has heard of the other
    await b.calm(); assert.equal(one.db.docs.p[0].body, 'ONE\ntwo\nTHREE'); assert.equal(two.db.docs.p[0].body, 'ONE\ntwo\nTHREE'); assert.equal((await b.open()).db.docs.p[0].body, 'ONE\ntwo\nTHREE');
    assert.ok(!('id' in one.db.docs.p[0]), 'a page is still known by its address'); assert.equal(one.db.docs.p[0], page, 'and is still the same thing for whoever holds on to it');
    ok('the same page in the same moment: both changes are in it');
  }
  {
    let back = 0, gone = 0, done = 0;
    for (let round = 0; round < 300; round++) {
      const b = browser(); await b.open(tribe()); await b.calm(); while (b.tabs.length < 2 + rnd(2)) await b.open();
      const want = new Set(), out = new Set(), lines = new Set(); let i = 0;
      for (let step = 0; step < 60; step++) {
        const t = b.tabs[rnd(b.tabs.length)], k = rnd(12);
        if (k < 3) { await t.ready(); const title = `r${round} ${i++}`; t.db.tasks.p.push({ id: 't' + title, title }); t.save(); want.add(title); done++; }
        else if (k === 3) { await t.ready(); const l = t.db.tasks.p, x = l[rnd(l.length || 1)]; if (x) { l.splice(l.indexOf(x), 1); t.save(); out.add(x.title); } }
        else if (k === 4) { await t.ready(); let d = t.db.docs.p[0]; if (!d) { d = { slug: 'a', title: 'A', body: 'start' }; t.db.docs.p.push(d); } const w = `line ${round} ${i++}`; d.body += '\n' + w; lines.add(w); t.save(); }
        else if (k === 5 && b.tabs.length > 1) { await b.close(t); await b.calm(); await b.open(); }   // a new tab takes its time: by then the others know
        else if (k < 9) { if (t.out.length) b.take(t); else b.tick(); }
        else if (t.heard.length) { t.hear(); if (rnd(2)) await t.ready(); }
      }
      await b.calm(); const end = await b.open(), have = new Set(titles(end.db));
      for (const w of want) if (!out.has(w)) assert.ok(have.has(w), `round ${round}: "${w}" is lost`); else if (have.has(w)) back++; else gone++;
      const text = ((end.db.docs.p[0] || {}).body || '').split('\n'); for (const l of lines) assert.ok(text.includes(l), `round ${round}: the line "${l}" is lost`);
      for (const t of b.tabs) assert.deepEqual(titles(t.db), titles(end.db), `round ${round}: all tabs agree`);
    }
    assert.ok(back <= gone / 10, `${back} of ${gone} came back`);
    ok(`300 rounds with two or three tabs that write, close and hear of each other late: all ${done} tasks and every line of the page are there (${gone} were taken out, ${back} came back)`);
  }
  {
    const b = browser({ quota: 5e6 }), one = await b.open(tribe()); await b.calm(); const long = i => `Page ${i}\n` + 'word '.repeat(80000);
    for (let i = 0; i < 40; i++) { one.db.docs.p.push({ slug: 'l' + i, title: 'L' + i, body: long(i) }); one.save(); await new Promise(r => setImmediate(r)); }
    one.db.tasks.p.push({ id: 't9', title: 'after sixteen million letters' }); one.save(); await b.calm();
    assert.equal(one.told, 0); assert.ok(b.disk.get(KEY).length < 3.2e6); assert.ok(one.db.docs.p.every((d, i) => d.body === long(i)), 'in memory every text is in full');
    const two = await b.open(); assert.equal(two.db.docs.p.length, 40); assert.ok(two.db.docs.p.every((d, i) => d.body === long(i)), 'and after a new start too'); assert.deepEqual(titles(two.db), ['after sixteen million letters']);
    two.db.docs.p[3].body += '\nmore'; two.save(); one.db.docs.p[4].body += '\nother'; one.save(); await b.calm(); const end = await b.open();
    assert.ok(end.db.docs.p[3].body.endsWith('\nmore') && end.db.docs.p[4].body.endsWith('\nother') && end.db.docs.p[5].body === long(5));
    b.away = true; const three = await b.open(); assert.match(three.db.docs.p[7].body, /can’t be read right now/); three.db.tasks.p.push({ id: 't10', title: 'while they can’t be read' }); three.save(); await b.calm(); await b.close(three); b.away = false;
    const four = await b.open(); assert.equal(four.db.docs.p[7].body, long(7), 'a text that can’t be read for a while isn’t lost'); assert.ok(titles(four.db).includes('while they can’t be read'));
    ok('a full browser: long texts go to the big store, and everything is there after a new start');
  }
  {
    const b = browser({ quota: 1e5, big: 0 }), one = await b.open(tribe()); one.db.docs.p.push({ slug: 'x', title: 'X', body: 'y'.repeat(2e5) }); one.save(); await b.calm();
    assert.equal(one.told, 1); ok('no room anywhere: it is said');
  }
  {
    const b = browser({ quota: 4e5 }), aside = 'waits'; b.disk.set(aside, JSON.stringify({ ...tribe({ id: 'd-2' }), on: false, docs: { p: [{ slug: 'old', title: 'Old', body: 'z'.repeat(3.8e5) }] } }));
    const one = await b.open(tribe(), { aside: () => [aside] }); for (let i = 0; i < 300; i++) one.db.tasks.p.push({ id: 'k' + i, title: 'small thing number ' + i + ' '.repeat(100) }); one.save(); await b.calm(); await new Promise(r => setTimeout(r, 20)); await b.calm();
    assert.equal(one.told, 0); assert.equal((await b.open()).db.tasks.p.length, 300); const w = JSON.parse(b.disk.get(aside)); await one.keep.wake(w); assert.equal(w.docs.p[0].body, 'z'.repeat(3.8e5));
    ok('a tribe that waits on this device makes room too, and keeps its words');
  }
  {
    const b = browser(), one = await b.open(tribe()); await b.calm(); const two = await b.open();
    one.keep.clear(); one.db = null; await b.calm(); two.db.tasks.p.push({ id: 't', title: 'too late' });
    assert.equal(two.save(), false); assert.equal(await two.ready(), false); assert.ok(!b.disk.has(KEY), 'a tribe that was closed in one tab isn’t written again by the other');
    one.keep.start(); one.db = tribe({ id: 'd-3' }); one.save(); await b.calm(); assert.equal(two.save(), false); assert.equal(JSON.parse(b.disk.get(KEY)).id, 'd-3');
    ok('closed, moved or changed for another one in one tab: the other tab knows');
  }
  console.log('ok solo_store_test');
})().catch(e => { console.error(e); process.exit(1); });
