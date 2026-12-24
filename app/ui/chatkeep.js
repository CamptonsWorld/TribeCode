// The chat is there the moment TribeCode opens, and loses nothing on the way (docs/COPIES.md, "The chat").
//
//   load(ch, limit)  the messages of a chat, as the tribe has them. A list is a picture of the moment the tribe made it: a
//                    message that arrives while it is still travelling (a slow line, the page just opening) isn't in it, and
//                    drawing the list took that message off the screen until the next visit. What was heard meanwhile is put
//                    in here, so everything that draws a chat asks for it this way (app.js, dm.js, msgwin.js, sidechat.js).
//   keep(messages)   the last 60 messages of the open project's main chat stay on this device. Private chats never do.
//   kept()           ...and come back at once: before the tribe has answered, and while its computer is off. Only for the
//                    sign-in that saw them.
//   forget()         the tribe ended this device's sign-in, or somebody left it: what was kept goes
//   people(), me()   who wrote them and which are yours, as the last hello said (tribe.js), until this one has
// Public: window.TribeChatKeep = { load, keep, kept, forget, room, people, who(id), me }
(function () {
  'use strict';
  const C = window.TribeClient; if (!C || !C.on) return;
  const MAX = 60, PFX = () => `tribecode.chatcache:${C.base()}:`, demo = () => !!(window.TribeOffline && window.TribeOffline.active());

  // ---------- nothing gets lost while a list is on its way ----------
  const heard = []; let count = 0;
  async function load(ch, limit) {
    const from = count, project = C.project(), { messages } = await C.api(`/chat/${ch}?limit=${limit}`);
    for (const h of heard) if (h.n > from && h.ch === ch && (ch !== 'general' || h.project === project)) put(messages, h.message, h.fresh);
    return messages;
  }
  // a changed message takes the place of the old one, a new one goes to the end
  function put(list, message, fresh) {
    const i = list.findIndex(x => x.id === message.id);
    if (i >= 0) list[i] = message; else if (fresh) list.push(message);
  }
  C.on('ws', m => {
    if (!m || !m.message || (m.type !== 'chat' && m.type !== 'chat-update')) return;
    const fresh = m.type === 'chat';
    heard.push({ n: ++count, ch: m.channel, project: C.project(), message: m.message, fresh }); if (heard.length > 200) heard.shift();
    if (m.channel === 'general' && mine && mine.room === room()) { put(mine.messages, m.message, fresh); keep(mine.messages); }
  });

  // ---------- the last messages, kept on this device ----------
  let mine = null;   // what is kept of the open project
  const get = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
  const room = () => C.lastProject() || '', mark = C.signMark;   // another sign-in on this device never sees them
  function keep(messages) {
    if (demo()) return;
    mine = { room: room(), messages: messages.slice(-MAX) };
    try { localStorage.setItem(PFX() + mine.room, JSON.stringify({ of: mark(), messages: mine.messages })); } catch {}
  }
  function kept() {
    if (demo() || !C.hasToken()) return null;
    try { const k = JSON.parse(get(PFX() + room()) || 'null'); return k && k.of === mark() && Array.isArray(k.messages) && k.messages.length ? k.messages : null; } catch { return null; }
  }
  const last = () => ((C.state().members || []).length ? null : C.last()) || {}, people = () => last().members || [];
  function forget() {
    const of = mark(); mine = null;
    for (const k of Object.keys(localStorage)) if (k.startsWith(PFX()) || k === 'tribecode.last:' + C.base()) try { if ((JSON.parse(get(k)) || {}).of === of) localStorage.removeItem(k); } catch {}
  }
  addEventListener('tribe-signed-out', forget);

  window.TribeChatKeep = { load, keep, kept, forget, room, people, who: id => people().find(p => p.id === id), me: () => (last().me || {}).id };
})();
