// The code editor's keys, the pure part (feat/editor-keys, docs/EDITOR-UPGRADE.md). The everyday moves people's hands
// already know from VS Code, Sublime, Zed and JetBrains, on a plain <textarea>: no editor library, no dependency.
// Shared by the browser (window.TribeCodeEdit, wired in app/ui/codefiles.js) and app/test/codeedit_core_test.js.
//
// Every move takes the text and the selection and returns one edit, or null to let the browser do its normal thing:
//   { from, to, insert, sel: [start, end] }   replace text[from..to) with `insert`, then select sel (positions in the new text)
// One replaced range per move means the caller can apply it with execCommand('insertText'), so Ctrl Z still undoes it.
//
//   detectIndent(text) -> '\t' | '  ' | '    '      the file's own indent (like VS Code's "detect indentation")
//   commentFor(path) -> { line } | { open, close } | null
//   indent · outdent · newline · pair · backspace · toggleComment · moveLines · duplicateLines · deleteLines
//   selectLine · selectNext · home · lineCol
// Ideas (not code) from CodeJar (MIT, Anton Medvedev) and indent-textarea / text-field-edit (MIT, Federico Brigante):
// keep indentation on Enter, outdent with Shift Tab, and edit through insertText so undo keeps working. NOTICE credits them.
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.TribeCodeEdit = api; })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const OPEN = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`' };
  const CLOSE = new Set([')', ']', '}']);
  const QUOTES = new Set(['"', "'", '`']);
  const WORD = /[\w$]/;
  const MARKUP = new Set(['html', 'htm', 'xml', 'svg', 'vue', 'jsx', 'tsx', 'md']);

  const lineStart = (t, p) => t.lastIndexOf('\n', p - 1) + 1;
  const lineEnd = (t, p) => { const i = t.indexOf('\n', p); return i < 0 ? t.length : i; };
  const leadWs = s => (/^[ \t]*/.exec(s) || [''])[0];
  const edit = (from, to, insert, a, b) => ({ from, to, insert, sel: [a, b === undefined ? a : b] });
  // the whole lines a selection touches (a selection that ends at the very start of a line does not take that line)
  function block(t, s, e) {
    const a = lineStart(t, s); let z = e;
    if (e > s && t[e - 1] === '\n') z = e - 1;
    return [a, lineEnd(t, Math.max(z, a))];
  }

  function detectIndent(text) {
    let tabs = 0, spaces = 0; const sizes = {};
    for (const l of String(text || '').split('\n').slice(0, 2000)) {
      if (!l.trim()) continue;
      if (l[0] === '\t') tabs++;
      else if (l[0] === ' ') { spaces++; const n = leadWs(l).length; if (n === 2 || n === 4) sizes[n] = (sizes[n] || 0) + 1; }
    }
    if (tabs > spaces) return '\t';
    return (sizes[4] || 0) > (sizes[2] || 0) * 1.5 ? '    ' : '  ';
  }

  const LINE = { '//': 'js mjs cjs jsx ts tsx rs go c h cc cpp hpp cs java kt kts swift dart scala php gd glsl wgsl zig json5 jsonc', '#': 'py sh bash zsh rb yml yaml toml ini cfg conf r pl ps1 dockerfile makefile gitignore env', '--': 'sql lua hs elm', ';': 'lisp clj el asm', '%': 'tex erl' };
  const BLOCK = { css: ['/* ', ' */'], scss: ['/* ', ' */'], less: ['/* ', ' */'], html: ['<!-- ', ' -->'], htm: ['<!-- ', ' -->'], xml: ['<!-- ', ' -->'], svg: ['<!-- ', ' -->'], vue: ['<!-- ', ' -->'], md: ['<!-- ', ' -->'], markdown: ['<!-- ', ' -->'] };
  function commentFor(path) {
    const name = String(path || '').split('/').pop().toLowerCase();
    const i = name.lastIndexOf('.'), ext = i > 0 ? name.slice(i + 1) : name.replace(/^\./, '');
    for (const [tok, list] of Object.entries(LINE)) if (list.split(' ').includes(ext)) return { line: tok };
    if (BLOCK[ext]) return { open: BLOCK[ext][0], close: BLOCK[ext][1] };
    return null;
  }

  // Tab: an indent at the caret, or every touched line when the selection spans lines
  function indent(t, s, e, unit) {
    unit = unit || '  ';
    if (s === e || t.slice(s, e).indexOf('\n') < 0) {
      if (unit === '\t') return edit(s, e, '\t', s + 1);
      const col = s - lineStart(t, s), n = unit.length - (col % unit.length);   // to the next tab stop
      return edit(s, e, ' '.repeat(n), s + n);
    }
    const [a, z] = block(t, s, e), lines = t.slice(a, z).split('\n');
    const out = lines.map(l => (l.trim() ? unit + l : l)).join('\n');
    const first = lines[0].trim() ? unit.length : 0;
    return edit(a, z, out, s + first, e + (out.length - (z - a)));
  }
  // Shift Tab: take one indent off every touched line
  function outdent(t, s, e, unit) {
    unit = unit || '  ';
    const [a, z] = block(t, s, e), lines = t.slice(a, z).split('\n');
    let firstCut = 0;
    const out = lines.map((l, i) => {
      let cut = 0;
      if (l[0] === '\t') cut = 1; else { while (cut < unit.length && l[cut] === ' ') cut++; }
      if (!i) firstCut = cut;
      return l.slice(cut);
    }).join('\n');
    if (out.length === z - a) return null;
    const ns = Math.max(a, s - firstCut);
    return edit(a, z, out, ns, s === e ? ns : Math.max(ns, e - ((z - a) - out.length)));
  }
  // Enter: keep the line's indent; one more after an opener; a closer right after the caret goes on its own line
  function newline(t, s, e, unit, lang) {
    unit = unit || '  ';
    const ls = lineStart(t, s), line = t.slice(ls, s), ws = leadWs(line);
    const before = line.replace(/\s+$/, ''), last = before.slice(-1), next = t[e] || '';
    const tag = MARKUP.has(lang) && /<[a-z][\w-]*(\s[^<>]*)?>$/i.test(before) && !/^<(br|hr|img|input|meta|link|area|base|col|embed|source|track|wbr)\b/i.test(before.slice(before.lastIndexOf('<')));
    const opens = (last !== '' && '([{'.includes(last)) || (lang === 'py' && last === ':') || tag;
    if (opens && (OPEN[last] === next || (last === '>' && t.slice(e, e + 2) === '</'))) {
      const ins = '\n' + ws + unit + '\n' + ws;
      return edit(s, e, ins, s + 1 + ws.length + unit.length);
    }
    const ins = '\n' + ws + (opens ? unit : '');
    return edit(s, e, ins, s + ins.length);
  }
  // typing a bracket or quote: wrap a selection, step over a closer that is already there, or add the pair
  function pair(t, s, e, ch) {
    const next = t[e] || '', prev = s > 0 ? t[s - 1] : '';
    if (s !== e && OPEN[ch]) return edit(s, e, ch + t.slice(s, e) + OPEN[ch], s + 1, e + 1);
    if ((CLOSE.has(ch) || QUOTES.has(ch)) && s === e && next === ch) return edit(s, s, '', s + 1);   // type over
    if (!OPEN[ch]) return null;
    if (QUOTES.has(ch) && (WORD.test(prev) || WORD.test(next) || prev === ch)) return null;            // it's / don't / """
    if (next && !/[\s)\]};:,.]/.test(next)) return null;                                                 // only before space or a closer
    return edit(s, e, ch + OPEN[ch], s + 1);
  }
  // Backspace: an empty pair goes together; in the indent, a whole indent goes
  function backspace(t, s, e, unit) {
    if (s !== e || s === 0) return null;
    const prev = t[s - 1], next = t[s];
    if (OPEN[prev] && OPEN[prev] === next) return edit(s - 1, s + 1, '', s - 1);
    unit = unit || '  ';
    const ls = lineStart(t, s), before = t.slice(ls, s);
    if (unit !== '\t' && before.length && /^ +$/.test(before)) {
      const n = before.length % unit.length || unit.length;
      if (n > 1) return edit(s - n, s, '', s - n);
    }
    return null;
  }
  // Ctrl /: comment the touched lines, or uncomment them when they all are
  function toggleComment(t, s, e, path) {
    const c = commentFor(path); if (!c) return null;
    const [a, z] = block(t, s, e), seg = t.slice(a, z), lines = seg.split('\n');
    if (c.open) {
      const trimmed = seg.trim(), lead = leadWs(seg);
      if (trimmed.startsWith(c.open.trim()) && trimmed.endsWith(c.close.trim())) {
        const inner = trimmed.slice(c.open.trim().length, trimmed.length - c.close.trim().length).replace(/^ /, '').replace(/ $/, '');
        const out = lead + inner + seg.slice(lead.length + trimmed.length);
        return edit(a, z, out, a, a + out.length);
      }
      const out = lead + c.open + seg.slice(lead.length) + c.close;
      return edit(a, z, out, a, a + out.length);
    }
    const tok = c.line, used = lines.filter(l => l.trim());
    if (!used.length) return null;
    const all = used.every(l => l.trim().startsWith(tok));
    const minWs = Math.min(...used.map(l => leadWs(l).length));
    let shift0 = 0;
    const out = lines.map((l, i) => {
      if (!l.trim()) return l;
      if (all) { const k = l.indexOf(tok), cut = tok.length + (l[k + tok.length] === ' ' ? 1 : 0); if (!i) shift0 = -Math.min(cut, Math.max(0, s - a - k)); return l.slice(0, k) + l.slice(k + cut); }
      if (!i && (s - a > minWs || (s === e && s - a === minWs))) shift0 = tok.length + 1;
      return l.slice(0, minWs) + tok + ' ' + l.slice(minWs);
    }).join('\n');
    const diff = out.length - seg.length;
    return edit(a, z, out, Math.max(a, s + shift0), s === e ? Math.max(a, s + shift0) : e + diff);
  }
  // Alt ↑ / Alt ↓: move the touched lines up or down one line
  function moveLines(t, s, e, dir) {
    const [a, z] = block(t, s, e), seg = t.slice(a, z);
    if (dir < 0) {
      if (a === 0) return null;
      const pa = lineStart(t, a - 1), prev = t.slice(pa, a - 1);
      return edit(pa, z, seg + '\n' + prev, s - (a - pa), e - (a - pa));
    }
    if (z >= t.length) return null;
    const ne = lineEnd(t, z + 1), nextL = t.slice(z + 1, ne), d = nextL.length + 1;
    return edit(a, ne, nextL + '\n' + seg, s + d, e + d);
  }
  // Shift Alt ↓ / ↑: copy the touched lines below (or above, keeping the caret on the upper copy)
  function duplicateLines(t, s, e, dir) {
    const [a, z] = block(t, s, e), seg = t.slice(a, z);
    if (dir < 0) return edit(z, z, '\n' + seg, s, e);
    const d = seg.length + 1;
    return edit(z, z, '\n' + seg, s + d, e + d);
  }
  // Ctrl Shift K: delete the touched lines
  function deleteLines(t, s, e) {
    const [a, z] = block(t, s, e);
    if (z < t.length) return edit(a, z + 1, '', a);
    const from = a > 0 ? a - 1 : a, ns = from === a ? a : lineStart(t, from);
    return edit(from, z, '', Math.min(ns + (s - a), from));
  }
  // Ctrl L: select the whole line (again: the next one too)
  function selectLine(t, s, e) {
    const a = lineStart(t, s), z = lineEnd(t, e);
    return [a, Math.min(t.length, z + 1)];
  }
  // Ctrl D: the word at the caret, then each next match of the selection (wraps around)
  function selectNext(t, s, e) {
    if (s === e) {
      let a = s, z = s;
      while (a > 0 && WORD.test(t[a - 1])) a--;
      while (z < t.length && WORD.test(t[z])) z++;
      return a === z ? null : [a, z];
    }
    const q = t.slice(s, e);
    let i = t.indexOf(q, e); if (i < 0) i = t.indexOf(q);
    return i < 0 || i === s ? null : [i, i + q.length];
  }
  // Home: the first non-space character, then the line start (toggles, like every editor)
  function home(t, s) {
    const a = lineStart(t, s), first = a + leadWs(t.slice(a, lineEnd(t, s))).length;
    return s === first ? a : first;
  }
  function lineCol(t, p) {
    const before = t.slice(0, p); const ln = before.split('\n').length;
    return { ln, col: p - lineStart(t, p) + 1, lines: t.split('\n').length };
  }

  return { detectIndent, commentFor, indent, outdent, newline, pair, backspace, toggleComment, moveLines, duplicateLines, deleteLines, selectLine, selectNext, home, lineCol, version: 1 };
});
