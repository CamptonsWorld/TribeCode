// Two people changed the same thing: what both started from, what each of them made of it, and the two put together.
// One file for the browser and the server. It loads and keeps nothing. Where it is used: docs/COPIES.md.
//
//   TribeMerge.lines(was, mine, theirs, picks?) -> { text, clashes: [{ key, line, was, mine, theirs }] }
//     Text, line by line, the way git does it. Places only one of them changed are put together. A place both changed in
//     different ways is a clash: it keeps theirs until picks says { [key]: 'mine' | 'theirs' | 'both' }. line: where it
//     stands in the new text, counted from 1. both: theirs, and mine under it.
//   TribeMerge.data(was, mine, theirs, picks?) -> { value, conflicts: [{ key, label, both, mine, theirs, part, path }] }
//     A design (a website, an app): objects key by key, lists of things with an id by id, and a question where both changed
//     the same thing.
//   TribeMerge.keep(was, mine, theirs, clash?) -> what to keep
//     Anything that saves itself while you work on it: a kit, a list, a text. It never asks. Everything only one of them
//     changed is kept, down to one field of one thing in a list and one line of a text. Where both changed the very same
//     bit, mine stands ('mine': whoever saves last), or theirs with mine after it ('both': no line of a text is lost).
//   TribeMerge.over(now, set, was?) -> the record with a change laid over it
//     For records that take a change field by field ({ status }, { body }): the fields that came with `was` (what the change
//     started from) are put together with what others made of them, the rest is simply the new value.
'use strict';
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.TribeMerge = make(); })(typeof self !== 'undefined' ? self : this, () => {
  // ---------- lines ----------
  const split = s => String(s == null ? '' : s).replace(/\r\n?/g, '\n').split('\n');
  // hunks(a, b) -> [[from, to, lines]]: the lines from..to of a became `lines`. Long texts are cut at the lines that stand
  // once in both, so two small changes far apart stay two small changes.
  function hunks(a, b, at = 0, out = []) {
    let s = 0, e = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++; while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
    const A = a.slice(s, a.length - e), B = b.slice(s, b.length - e), n = A.length, m = B.length; at += s;
    if (!n && !m) return out;
    if (!n || !m) { out.push([at, at + n, B]); return out; }
    if (n * m > 250000) {
      let x = 0, y = 0; const k = anchors(A, B); if (!k.length) { out.push([at, at + n, B]); return out; }
      for (const [i, j] of [...k, [n, m]]) { hunks(A.slice(x, i), B.slice(y, j), at + x, out); x = i + 1; y = j + 1; }
      return out;
    }
    const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    for (let i = 0, j = 0; i < n || j < m;) {
      if (i < n && j < m && A[i] === B[j]) { i++; j++; continue; }
      const i0 = i, j0 = j;
      while ((i < n || j < m) && !(i < n && j < m && A[i] === B[j])) { if (j >= m || (i < n && L[i + 1][j] >= L[i][j + 1])) i++; else j++; }
      out.push([at + i0, at + i, B.slice(j0, j)]);
    }
    return out;
  }
  // the longest run of lines that stand once in both, in the same order: [[index in a, index in b]]
  function anchors(a, b) {
    const once = l => { const c = new Map(); l.forEach((x, i) => c.set(x, c.has(x) ? -1 : i)); return c; }, ca = once(a), cb = once(b);
    const p = []; ca.forEach((i, x) => { const j = cb.get(x); if (i >= 0 && j >= 0) p.push([i, j, null]); }); p.sort((x, y) => x[0] - y[0]);
    const top = []; for (const q of p) { let lo = 0, hi = top.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (top[mid][1] < q[1]) lo = mid + 1; else hi = mid; } q[2] = lo ? top[lo - 1] : null; top[lo] = q; }
    const out = []; for (let q = top[top.length - 1]; q; q = q[2]) out.unshift([q[0], q[1]]); return out;
  }
  // weave(B, M, T, meet, near): lists of strings. B is what both started from, M and T what each made of it. What one of them
  // changed is taken from there. Where both did, meet(was, mine, theirs, at) says what goes in. near: two changes with no
  // untouched line between them meet too, as they do for git.
  function weave(B, M, T, meet, near) {
    const hm = hunks(B, M), ht = hunks(B, T), out = [];
    const before = (a, b) => a[1] < b[0] || (!near && a[1] === b[0] && !(a[0] === a[1] && b[0] === b[1]));
    const made = (l, from, to) => { const r = []; let x = from; for (const [f, t, ins] of l) { r.push(...B.slice(x, f), ...ins); x = t; } return r.concat(B.slice(x, to)); };
    let i = 0, j = 0, pos = 0;
    while (i < hm.length || j < ht.length) {
      const a = hm[i], b = ht[j], only = !b || (a && before(a, b)) ? a : !a || before(b, a) ? b : null;
      if (only) { out.push(...B.slice(pos, only[0]), ...only[2]); pos = only[1]; if (only === a) i++; else j++; continue; }
      const from = Math.min(a[0], b[0]), i0 = i++, j0 = j++; let to = Math.max(a[1], b[1]);
      const meets = h => h && (near ? h[0] <= to : h[0] < to);
      for (;;) { if (meets(hm[i])) to = Math.max(to, hm[i++][1]); else if (meets(ht[j])) to = Math.max(to, ht[j++][1]); else break; }
      out.push(...B.slice(pos, from)); pos = to;
      out.push(...meet(B.slice(from, to), made(hm.slice(i0, i), from, to), made(ht.slice(j0, j), from, to), out.length));
    }
    return out.concat(B.slice(pos));
  }
  // m and t without what both have at the start (s lines) and at the end (e lines)
  function apart(m, t) {
    let s = 0, e = 0; while (s < m.length && s < t.length && m[s] === t[s]) s++; while (e < m.length - s && e < t.length - s && m[m.length - 1 - e] === t[t.length - 1 - e]) e++;
    return { s, e, M: m.slice(s, m.length - e), T: t.slice(s, t.length - e) };
  }
  function lines(was, mine, theirs, picks) {
    const clashes = [];
    const text = weave(split(was), split(mine), split(theirs), (w, m, t, at) => {
      const { s, e, M, T } = apart(m, t), mid = [];
      if (M.length || T.length) {
        const key = 'c' + (clashes.length + 1), pick = (picks || {})[key] || 'theirs';
        clashes.push({ key, line: at + s + 1, was: w.join('\n'), mine: M.join('\n'), theirs: T.join('\n') });
        mid.push(...(pick === 'mine' ? [] : T), ...(pick === 'theirs' ? [] : M));
      }
      return [...m.slice(0, s), ...mid, ...m.slice(m.length - e)];
    }, true).join('\n');
    return { text, clashes };
  }
  // ---------- records ----------
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const idList = a => Array.isArray(a) && a.length > 0 && a.every(x => isObj(x) && x.id != null);
  const nameOf = (o, fallback) => {
    if (!isObj(o)) return fallback;
    const pr = isObj(o.props) ? o.props : {}, words = x => (typeof x === 'string' && x.trim() ? x.trim() : '');
    const n = words(o.name) || words(o.title) || words(o.label) || words(o.heading) || words(pr.title) || words(pr.heading) || words(pr.name) || words(pr.text) || words(o.text) || o.type || o.kind || o.id;
    const kind = o.type && n !== o.type ? `${String(o.type).replace(/[-_]/g, ' ')}: ` : '';
    return (kind + String(n || fallback)).slice(0, 70);
  };
  // decisions: { [key]: 'mine' | 'theirs' | 'both' }. Without one, a conflict keeps theirs for now.
  function data(b, m, t, decisions) {
    const conflicts = [], dec = decisions || {};
    // part: the block the conflict is in ({ type, mine, theirs }: both sides of it), so the sheet can name it in plain words
    const add = (key, label, both, mv, tv, part) => { if (!conflicts.some(c => c.key === key)) conflicts.push({ key, label, both, mine: mv, theirs: tv, part: part || null, path: key.split('#')[0] }); };
    function walk(b, m, t, path, block) {
      if (same(m, t)) return m;
      if (same(m, b)) return t;
      if (same(t, b)) return m;
      if (isObj(m) && isObj(t)) {
        const out = {}, bb = isObj(b) ? b : {};
        const keys = Array.from(new Set([...Object.keys(t), ...Object.keys(m)]));
        for (const k of keys) { const v = walk(bb[k], m[k], t[k], path + '/' + k, block); if (v !== undefined) out[k] = v; }
        return out;
      }
      if ((idList(m) || (Array.isArray(m) && !m.length)) && (idList(t) || (Array.isArray(t) && !t.length)) && (b == null || idList(b) || (Array.isArray(b) && !b.length))) return list(b || [], m, t, path);
      const key = block ? block.key : path, label = block ? block.label : path.split('/').filter(Boolean).slice(-1)[0] || 'the design';
      const d = dec[key];
      if (d === 'mine' || d === 'both') return m;
      if (d !== 'theirs') add(key, label, false, m, t, block && block.part);
      return t;
    }
    // a list of blocks: kept in their order, with mine's new blocks put after the block they followed in mine
    function list(b, m, t, path) {
      const bi = new Map(b.map(x => [String(x.id), x])), mi = new Map(m.map(x => [String(x.id), x])), ti = new Map(t.map(x => [String(x.id), x]));
      const out = [];
      for (const x of t) {
        const id = String(x.id), key = path + '#' + id, label = nameOf(x, id), part = { type: x.type, mine: mi.get(id), theirs: x };
        if (!mi.has(id)) {
          if (!bi.has(id)) { out.push(x); continue; }                       // new on their side
          if (same(bi.get(id), x)) continue;                                  // I removed it and they left it alone
          const d = dec[key]; if (d === 'mine') continue; if (!d) add(key, label, false, undefined, x, part);   // I removed it, they changed it
          out.push(x); continue;
        }
        const mv = mi.get(id), bv = bi.get(id);
        if (bv && !same(mv, x) && !same(mv, bv) && !same(x, bv)) {           // both changed this block
          const d = dec[key];
          if (d === 'mine') { out.push(mv); continue; }
          if (d === 'theirs') { out.push(x); continue; }
          if (d === 'both') { out.push(x); out.push({ ...mv, id: copyId(id, ti, mi) }); continue; }
          const inner = []; const v = walkInner(bv, mv, x, key, label, inner, part);
          if (!inner.length) { out.push(v); continue; }                      // different parts of it: both kept
          add(key, label, true, mv, x, part); out.push(x); continue;
        }
        out.push(walk(bv, mv, x, key, { key, label, part }));
      }
      // blocks only on my side: new ones go in; ones they removed come back only if I changed them
      m.forEach((x, i) => {
        const id = String(x.id); if (ti.has(id)) return;
        const key = path + '#' + id, label = nameOf(x, id);
        if (bi.has(id)) {
          if (same(bi.get(id), x)) return;                                    // they removed it; I hadn't touched it
          const d = dec[key]; if (d === 'theirs') return; if (!d) { add(key, label, false, x, undefined, { type: x.type, mine: x, theirs: undefined }); return; }
        }
        let at = out.length;
        for (let j = i - 1; j >= 0; j--) { const p = out.findIndex(o => String(o.id) === String(m[j].id)); if (p >= 0) { at = p + 1; break; } }
        if (i === 0) at = 0;
        out.splice(at, 0, x);
      });
      return out;
    }
    function walkInner(b, m, t, key, label, inner, part) {   // the same block changed on both sides: did they touch the same field?
      const saved = conflicts.length, v = walk(b, m, t, key, { key, label, part });
      if (conflicts.length > saved) {   // a smaller block inside asks for itself; a field of this very block asks here
        const got = conflicts.splice(saved);
        got.forEach(c => (c.key === key ? inner.push(c) : conflicts.push(c)));
      }
      return v;
    }
    const value = walk(b, m, t, '', null);
    return { value, conflicts };
  }
  // ---------- anything that saves itself ----------
  function keep(b, m, t, clash = 'mine') {
    if (same(m, t) || same(b, t)) return m;
    if (same(b, m)) return t;
    if (isObj(m) && isObj(t)) {
      const w = isObj(b) ? b : {}, out = {};
      for (const k of new Set([...Object.keys(t), ...Object.keys(m)])) { const v = keep(w[k], m[k], t[k], clash); if (v !== undefined) out[k] = v; }
      return out;
    }
    if (Array.isArray(m) && Array.isArray(t)) return items(Array.isArray(b) ? b : [], m, t, clash);
    if (typeof m === 'string' && typeof t === 'string' && (clash === 'both' || /\n/.test(m + t + b))) {
      return weave(split(b), split(m), split(t), (w, x, y) => { const { s, e, M, T } = apart(x, y); return [...x.slice(0, s), ...(clash === 'both' ? T : []), ...M, ...x.slice(x.length - e)]; }).join('\n');
    }
    return m;
  }
  // A list. Things with an id are followed by it, wherever they stand. Others are followed by what they say.
  function items(b, m, t, clash) {
    if ([b, m, t].every(l => l.every(x => isObj(x) && x.id != null) && new Set(l.map(x => String(x.id))).size === l.length)) {
      const ids = l => l.map(x => String(x.id)), map = l => new Map(l.map(x => [String(x.id), x])), B = map(b), M = map(m), T = map(t);
      const order = weave(ids(b), ids(m), ids(t), (w, x, y) => [...x.filter(i => !w.includes(i) || y.includes(i)), ...y.filter(i => !w.includes(i) && !x.includes(i))]);
      m.forEach((x, n) => { const i = String(x.id); if (!order.includes(i) && !same(x, B.get(i))) order.splice(n ? order.indexOf(String(m[n - 1].id)) + 1 || order.length : 0, 0, i); });   // taken out by them, and changed here
      return [...new Set(order)].map(i => (M.has(i) && T.has(i) ? keep(B.get(i), M.get(i), T.get(i), clash) : M.get(i) || T.get(i)));
    }
    const str = l => l.map(x => JSON.stringify(x) || 'null');
    return weave(str(b), str(m), str(t), (w, x, y) => {
      if (clash === 'both' && (w.length !== x.length || w.length !== y.length || w.every(q => q[0] === '"'))) return [...y.filter(v => !w.includes(v) || x.includes(v)), ...x.filter(v => !w.includes(v) && !y.includes(v))];   // without what I took out, with what I put in
      if (w.length === x.length && w.length === y.length) return w.map((q, i) => JSON.stringify(keep(JSON.parse(q), JSON.parse(x[i]), JSON.parse(y[i]), clash)));
      return w.length ? x : [...y, ...x.filter(v => !y.includes(v))];   // both added something at the same place
    }).map(x => JSON.parse(x));
  }
  function over(now, set, was) {
    const out = { ...now, ...set }, from = isObj(was) ? was : {};
    for (const k of Object.keys(from)) if (set[k] !== undefined) out[k] = keep(from[k], set[k], now[k] === undefined ? (Array.isArray(set[k]) ? [] : '') : now[k], 'both');
    return out;
  }
  const copyId = (id, a, b) => { let n = 2, v = id + '-' + n; while (a.has(v) || b.has(v)) v = id + '-' + (++n); return v; };

  return { lines, data, keep, over, hunks };
});
