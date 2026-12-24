// The chat's living catalog (Campton, 2026-12-06): every picture and link shared in a chat, with what Flint knows about
// it. Links are read in the background with the safe link reader (server/embeds.js: public addresses only, small caps),
// pictures keep their caption and the line around them. When an AI is on, Flint writes one honest line per item ("what
// it is, why it was shared"); without one, the page title and description stand in. Flint reads the catalog before it
// answers, so it understands what people shared, and everyone can browse it in the app (app/ui/catalog.js).
//   catalog.added(channel, msg)            after every chat message (server/index.js postChat)
//   catalog.note(channel)                  a few lines for Flint's prompt
//   GET /api/catalog?ch=<channel>          -> { items: [{ id, kind, url?, file?, title, note, site, by, at, msg }] }
// Private channels (DMs) are never catalogued.
'use strict';
const URL_RE = /\bhttps?:\/\/[^\s<>"'`)\]]+/gi;
const MAX = 400;

module.exports = function catalog({ store, embeds, llm = null, describe = () => false, nameOf = id => id, log = () => {} }) {
  const file = ch => `catalog/${String(ch).replace(/[^\w-]/g, '_')}.json`;
  const load = ch => { try { const d = store.readJSON(file(ch), null); return Array.isArray(d && d.items) ? d.items : []; } catch { return []; } };
  const save = (ch, items) => { try { require('node:fs').mkdirSync(require('node:path').dirname(store.p(file(ch))), { recursive: true }); store.writeJSON(file(ch), { items: items.slice(-MAX) }); } catch (e) { log('catalog: ' + e.message); } };
  const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const priv = ch => /^dm-/.test(String(ch));
  const queue = []; let busy = false;

  function itemsOf(ch, msg) {
    if (!msg || msg.deleted || msg.enc || msg.by === 'tribecode') return [];
    const out = [], text = String(msg.text || '');
    const urls = [...new Set((text.match(URL_RE) || []).map(u => u.replace(/[.,;:!?]+$/, '')))].slice(0, 6);
    urls.forEach((u, i) => out.push({ id: `${msg.id}:l${i}`, kind: 'link', url: u, title: '', note: '', site: (() => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } })(), by: msg.by, at: msg.at, msg: msg.id, ctx: clip(text, 200) }));
    const pics = msg.media && msg.media.kind === 'image' ? [msg.media] : Array.isArray(msg.images) ? msg.images : [];
    pics.slice(0, 8).forEach((p, i) => p && p.file && out.push({ id: `${msg.id}:i${i}`, kind: 'image', file: p.file, title: clip(text, 80) || 'Picture', note: '', site: '', by: msg.by, at: msg.at, msg: msg.id, ctx: clip(text, 200) }));
    return out;
  }
  function added(ch, msg) {
    if (priv(ch)) return;
    const fresh = itemsOf(ch, msg); if (!fresh.length) return;
    const items = load(ch), have = new Set(items.map(x => x.id));
    for (const it of fresh) if (!have.has(it.id)) { items.push(it); queue.push({ ch, id: it.id }); }
    save(ch, items); pump();
  }
  // Read links one at a time in the background, so a burst of links never slows the chat.
  async function pump() {
    if (busy) return; busy = true;
    try {
      while (queue.length) {
        const { ch, id } = queue.shift(); const items = load(ch), it = items.find(x => x.id === id); if (!it) continue;
        if (it.kind === 'image') { if (!it.note) look(ch, it); continue; }
        if (it.title) continue;
        let p = null; try { p = embeds && embeds.enabled() ? await embeds.preview(it.url) : null; } catch {}
        if (p && p.kind !== 'blocked' && p.kind !== 'none') { it.title = clip(p.title, 120); it.site = clip(p.site || it.site, 60); it.desc = clip(p.description, 300); it.image = p.image && /^https?:/.test(p.image) ? p.image : ''; }
        if (!it.title) it.title = it.site || it.url;
        it.note = it.desc || ''; it.read = true;
        if (llm) {   // one honest line when an AI is on; never a guess beyond what the page and the message say
          try {
            const r = await llm.stream({ system: 'You catalogue links shared in a group chat. In one plain sentence of at most 25 words, say what the page is and why it was probably shared. Use only the facts given. If they are too thin, say what little is known. No exclamation marks.',
              prompt: `Link: ${it.url}\nTitle: ${it.title}\nSite: ${it.site}\nDescription: ${it.desc || '(none)'}\nShared by ${nameOf(it.by)} with: "${it.ctx}"`, maxTokens: 80, temperature: 0.2, timeoutMs: 20_000 });
            const t = clip(r && r.text, 220); if (t) { it.note = t; it.by_ai = true; }
          } catch {}
        }
        const now = load(ch), j = now.findIndex(x => x.id === id); if (j >= 0) { now[j] = it; save(ch, now); }
      }
    } finally { busy = false; }
  }
  // A picture: the host's Claude looks at the file itself (it runs in this folder), quietly, and writes one line.
  function look(ch, it) {
    let abs = ''; try { abs = store.p('chat', 'media', it.file); } catch { return; }
    describe({ system: 'You catalogue pictures shared in a group chat of friends building an app. Be truthful: describe only what you can see. No exclamation marks.',
      prompt: `Open the picture file at ${abs} with your Read tool and look at it. Then reply with ONE plain sentence of at most 30 words: what it shows and why it was probably shared. Shared by ${nameOf(it.by)}${it.ctx ? ` with: "${it.ctx}"` : ''}. Reply with the sentence only.`,
      onText: t => { const now = load(ch), j = now.findIndex(x => x.id === it.id); if (j < 0) return; now[j].note = clip(String(t).replace(/^["']|["']$/g, ''), 240); now[j].by_ai = true; save(ch, now); } });
  }
  // Catch up on older messages the first time a chat's catalog is opened.
  function backfill(ch) {
    if (priv(ch)) return;
    const items = load(ch);
    let msgs = []; try { msgs = store.readJSONL(`chat/${ch}.jsonl`, 600) || []; } catch {}
    const have = new Set(items.map(x => x.id)); let n = 0;
    for (const m of msgs) for (const it of itemsOf(ch, m)) if (!have.has(it.id)) { items.push(it); have.add(it.id); n++; queue.push({ ch, id: it.id }); }
    if (n) { items.sort((a, b) => String(a.at).localeCompare(String(b.at))); save(ch, items); pump(); }
  }
  function note(ch) {
    if (priv(ch)) return '';
    return load(ch).slice(-10).map(x => `- ${x.kind === 'image' ? 'Picture' : 'Link'} from ${nameOf(x.by)}: ${x.kind === 'link' ? `${x.title || x.url} (${x.url})` : x.title}${x.note ? ` — ${x.note}` : ''}`).join('\n');
  }
  const seen = new Set();
  let retryAt = 0;
  function list(ch) {
    if (!seen.has(ch)) { seen.add(ch); backfill(ch); }
    if (Date.now() - retryAt > 60_000) { retryAt = Date.now(); for (const x of load(ch)) if (x.kind === 'image' && !x.note) queue.push({ ch, id: x.id }); pump(); }   // pictures the host's Claude hasn't seen yet
    return load(ch).slice().reverse().map(({ ctx, desc, ...x }) => ({ ...x, byName: nameOf(x.by) })); }
  return { added, note, list, pump };
};
