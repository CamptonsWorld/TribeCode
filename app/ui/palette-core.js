// The Ctrl K palette's matching, the pure part (feat/editor-keys, docs/EDITOR-UPGRADE.md). Shared by the browser
// (window.TribePaletteCore, used by app/ui/palette.js) and app/test/palette_core_test.js.
//   rank(q, label, keys) -> { score, hits } | null   score: higher is better (the palette's old scale, 0..100);
//                                                     hits: the label's matched character positions, for <mark>
//   highlight(label, hits, esc) -> HTML
//   recent: remember(list, id, max) -> new list, boost(list, id) -> 0..12
// How it ranks, best first (the order VS Code, Sublime and fzy agree on): the label starts with the query; the query hits
// the starts of the label's words ("nt" → New task); the label holds the query; every word of the query is somewhere
// ("task new"); the item's extra words hold it; then a loose in-order match, scored like fzy (MIT, John Hawthorn):
// consecutive letters and word starts count more, gaps count less. Ideas only, no code taken.
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.TribePaletteCore = api; })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const isStart = (s, i) => i === 0 || /[\s\-_/.:·(]/.test(s[i - 1]) || (s[i - 1] === s[i - 1].toLowerCase() && s[i] !== s[i].toLowerCase());

  // the in-order match with the most consecutive and word-start letters (greedy from each possible first letter)
  function loose(q, s) {
    const low = s.toLowerCase();
    let best = null;
    for (let start = low.indexOf(q[0]); start >= 0 && start < low.length; start = low.indexOf(q[0], start + 1)) {
      const hits = [start]; let pts = isStart(s, start) ? 3 : 1, j = start + 1;
      for (let i = 1; i < q.length; i++) {
        // prefer the next letter right away, then at a word start, then anywhere
        let at = low[j] === q[i] ? j : -1;
        if (at < 0) { for (let k = j; k < low.length; k++) if (low[k] === q[i] && isStart(s, k)) { at = k; break; } }
        if (at < 0) at = low.indexOf(q[i], j);
        if (at < 0) { hits.length = 0; break; }
        pts += at === j ? 3 : isStart(s, at) ? 2 : 0.5;
        pts -= Math.min(2, (at - j) * 0.1);
        hits.push(at); j = at + 1;
      }
      if (hits.length === q.length && (!best || pts > best.pts)) best = { pts, hits: hits.slice() };
    }
    return best;
  }

  function rank(q, label, keys) {
    q = String(q || '').trim().toLowerCase();
    label = String(label || ''); const low = label.toLowerCase(), hay = (low + ' ' + String(keys || '').toLowerCase());
    if (!q) return { score: 0, hits: [] };
    const span = (a, n) => Array.from({ length: n }, (_, i) => a + i);
    if (low.startsWith(q)) return { score: 100 - label.length / 100, hits: span(0, q.length) };
    if (!q.includes(' ')) {   // initials: "nt" → New task, "rab" → Report a bug
      const starts = []; for (let i = 0; i < label.length; i++) if (isStart(label, i) && /\w/.test(label[i])) starts.push(i);
      if (q.length >= 2 && q.length <= starts.length) {
        let k = 0; const hits = [];
        for (const i of starts) if (k < q.length && low[i] === q[k]) { hits.push(i); k++; }
        if (k === q.length) return { score: 80 - label.length / 100, hits };
      }
    }
    const at = low.indexOf(q);
    if (at >= 0) return { score: (isStart(label, at) ? 70 : 60) - at / 10, hits: span(at, q.length) };
    const words = q.split(/\s+/).filter(Boolean);
    if (words.length > 1 && words.every(w => hay.includes(w))) {
      const hits = []; words.forEach(w => { const i = low.indexOf(w); if (i >= 0) hits.push(...span(i, w.length)); });
      return { score: 50, hits: hits.sort((a, b) => a - b) };
    }
    if (hay.includes(q)) return { score: 40, hits: [] };
    const m = loose(q.replace(/\s+/g, ''), label);
    if (m) return { score: Math.max(12, Math.min(35, 12 + m.pts * 1.5 - label.length / 20)), hits: m.hits };
    const mk = loose(q.replace(/\s+/g, ''), hay);
    if (mk) return { score: Math.max(2, Math.min(10, 2 + mk.pts / 2)), hits: [] };
    return null;
  }

  function highlight(label, hits, esc) {
    label = String(label || ''); if (!hits || !hits.length) return esc(label);
    const on = new Set(hits); let out = '', open = false;
    for (let i = 0; i < label.length; i++) {
      if (on.has(i) && !open) { out += '<mark>'; open = true; }
      if (!on.has(i) && open) { out += '</mark>'; open = false; }
      out += esc(label[i]);
    }
    return out + (open ? '</mark>' : '');
  }

  function remember(list, id, max) { return [id, ...(list || []).filter(x => x !== id)].slice(0, max || 8); }
  function boost(list, id) { const i = (list || []).indexOf(id); return i < 0 ? 0 : 12 - i * 1.5; }

  return { rank, highlight, remember, boost, version: 1 };
});
