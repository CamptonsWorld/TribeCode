// Flint in a Telegram group (docs/TELEGRAM.md, wave 0). The host makes a bot with @BotFather, pastes its token in
// Settings › Tribe & admin › Telegram, and taps "Add to a group". From then on:
//   - "@flint …", "/flint …", "@<bot> …" or a reply to the bot in that group reaches the tribe's chosen channel as the
//     person who wrote it ("Jen (Telegram)"), and Flint's answer goes back to the group as a reply;
//   - a reply in the tribe to a message that came from Telegram goes back to the group too;
//   - Mirror (the host turns it on, and the group is told): every message in the group lands in the channel, and every
//     message in the channel goes to the group.
// Nothing needs a public address: the server asks Telegram for new messages (long polling), so it works on a laptop.
// The token lives in .tribe/secrets/telegram.json (never in a backup, never sent to a browser). Bots are ignored, so two
// bots can't talk each other into a loop.
//   GET    /api/telegram                  (host, admin) -> state
//   PUT    /api/telegram { token }        save a token ('' turns it off); checked with getMe first
//   PATCH  /api/telegram { mode?, channel?, chat?, unlink?, person? }   mode: 'mentions' | 'mirror'; chat: a pending group's id
//   POST   /api/telegram/test             Flint says hello in the group
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');

const API = () => (process.env.TRIBE_TELEGRAM_API || 'https://api.telegram.org').replace(/\/+$/, '');
const MAX = 4000, GAP = 1100;
const clip = (s, n) => { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const code = () => crypto.randomBytes(12).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 14) || 'link' + Date.now();

module.exports = function telegram({ store, P, chans, getMembers, nameOf, addPerson, postChat, flint, publicUrl = () => '', tribeName = () => 'your tribe', fetchImpl = (...a) => fetch(...a), log = () => {} }) {
  const SECRET = '.tribe/secrets/telegram.json', FILE = '.tribe/telegram.json';
  let cfg = Object.assign({ mode: 'mentions', people: {}, pending: [] }, store.readJSON(FILE, {}) || {});
  let token = (store.readJSON(SECRET, {}) || {}).token || '';
  if (!cfg.code) cfg.code = code();
  const save = () => store.writeJSON(FILE, cfg);
  const keep = v => { try { fs.mkdirSync(store.p('.tribe/secrets'), { recursive: true, mode: 0o700 }); } catch {} store.writeJSON(SECRET, v); };
  const status = { ok: null, error: '', at: null };
  const toTg = new Map(), fromTg = new Map();   // tribe message id -> Telegram message id, and back (recent ones)
  const remember = (tribeId, tgId) => { toTg.set(tribeId, tgId); fromTg.set(tgId, tribeId); if (toTg.size > 3000) { const k = toTg.keys().next().value; fromTg.delete(toTg.get(k)); toTg.delete(k); } };

  async function call(method, body, tok = token, signal) {
    const r = await fetchImpl(`${API()}/bot${tok}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}), signal });
    let j = {}; try { j = await r.json(); } catch {}
    if (!j.ok) throw Object.assign(new Error(j.description || `Telegram said ${r.status}`), { status: j.error_code || r.status });
    return j.result;
  }

  // ---------- sending, one message at a time (Telegram allows about 20 a minute in a group) ----------
  const queue = []; let sending = false;
  function send(text, extra = {}) {
    if (!token || !cfg.chat) return Promise.resolve(null);
    return new Promise(resolve => { queue.push({ text: clip(text, MAX), extra, resolve }); pump(); });
  }
  async function pump() {
    if (sending) return; sending = true;
    while (queue.length) {
      const j = queue.shift();
      try { j.resolve(await call('sendMessage', { chat_id: cfg.chat.id, text: j.text, ...j.extra })); }
      catch (e) {
        if (e.status === 429) { queue.unshift(j); await new Promise(r => setTimeout(r, 5000)); continue; }
        if (j.extra.reply_parameters) { try { const { reply_parameters, ...rest } = j.extra; j.resolve(await call('sendMessage', { chat_id: cfg.chat.id, text: j.text, ...rest })); continue; } catch {} }
        log('telegram send: ' + clip(e.message, 120)); j.resolve(null);
      }
      await new Promise(r => setTimeout(r, process.env.TRIBE_TEST ? 50 : GAP));
    }
    sending = false;
  }
  const openButton = () => { const u = String(publicUrl() || ''); return /^https:\/\//.test(u) ? { reply_markup: { inline_keyboard: [[{ text: 'Open tribe', url: u }]] } } : {}; };

  // ---------- where messages land in the tribe ----------
  const projectId = () => (cfg.project && P.get(cfg.project) ? cfg.project : P.current() || P.defaultId());
  const channel = () => { const pid = projectId(); if (cfg.channel && cfg.channel !== 'general' && chans.isCustom(cfg.channel) && !chans.archived(cfg.channel)) return cfg.channel; return P.channelOf(pid); };
  const channelName = () => { const ch = channel(); return chans.isCustom(ch) ? '#' + ((chans.byId(ch) || {}).name || 'channel') : '#general'; };

  function personFor(u) {
    const key = String(u.id), ms = getMembers();
    let m = cfg.people[key] && ms.find(x => x.id === cfg.people[key] && !x.removed);
    if (m) return m;
    const name = clip([u.first_name, u.last_name].filter(Boolean).join(' ').trim() || u.username || 'Someone', 20) + ' (Telegram)';
    m = addPerson({ name, project: projectId(), extra: { via: 'telegram', telegram: { id: u.id, ...(u.username ? { username: clip(u.username, 40) } : {}) } } });
    cfg.people[key] = m.id; save();
    return m;
  }

  // ---------- what arrives from Telegram ----------
  function onUpdate(u) {
    const mc = u.my_chat_member;
    if (mc && mc.chat && mc.chat.type !== 'private') {
      const st = mc.new_chat_member && mc.new_chat_member.status, here = st === 'member' || st === 'administrator';
      if (here) { if (!cfg.pending.some(g => g.id === mc.chat.id)) cfg.pending.unshift({ id: mc.chat.id, title: clip(mc.chat.title || 'Group', 80) }); cfg.pending = cfg.pending.slice(0, 8); if (cfg.chat && cfg.chat.id === mc.chat.id) cfg.chat.admin = st === 'administrator'; }
      else { cfg.pending = cfg.pending.filter(g => g.id !== mc.chat.id); if (cfg.chat && cfg.chat.id === mc.chat.id) { cfg.chat = null; postChat(channel(), 'tribecode', 'Flint was removed from the Telegram group, so the link is off.'); } }
      save(); return;
    }
    const msg = u.message; if (!msg || !msg.chat || !msg.from) return;
    if (msg.chat.type === 'private') {
      if (!msg.from.is_bot) call('sendMessage', { chat_id: msg.chat.id, text: `I'm Flint, the helper of ${tribeName()} on TribeCode. I answer in the group my tribe is linked to: write @flint there.` }).catch(() => {});
      return;
    }
    const text = String(msg.text || msg.caption || '');
    const bot = cfg.bot && cfg.bot.username ? cfg.bot.username : '';
    const start = text.match(/^\/start(?:@(\w+))?\s+(\S+)/);
    if (start && (!start[1] || start[1].toLowerCase() === bot.toLowerCase())) {
      if (start[2] !== cfg.code) return;
      link({ id: msg.chat.id, title: clip(msg.chat.title || 'Group', 80) });
      return;
    }
    if (!cfg.chat || msg.chat.id !== cfg.chat.id) return;
    if (msg.from.is_bot) return;   // no bot-to-bot loops
    const toBot = msg.reply_to_message && msg.reply_to_message.from && cfg.bot && msg.reply_to_message.from.id === cfg.bot.id;
    const cmd = text.match(/^\/flint(?:@\w+)?(?:\s+([\s\S]*))?$/i);
    const named = /(^|[\s(])@flint\b/i.test(text) || (bot && new RegExp(`(^|[\\s(])@${bot}\\b`, 'i').test(text));
    const asked = !!(cmd || named || toBot);
    if (!asked && cfg.mode !== 'mirror') return;   // mentions only: the rest of the group stays private
    let body = cmd ? `@flint ${cmd[1] || ''}`.trim() : text;
    if (bot) body = body.replace(new RegExp(`@${bot}\\b`, 'ig'), '@flint');
    if (asked && !/(^|[\s(])@flint\b/i.test(body)) body = `@flint ${body}`;
    if (!body.trim()) body = msg.photo ? '[sent a photo]' : msg.document ? `[sent a file: ${clip(msg.document.file_name || 'file', 60)}]` : msg.sticker ? `[sent a sticker ${msg.sticker.emoji || ''}]`.replace(' ]', ']') : msg.voice ? '[sent a voice note]' : '';
    if (!body.trim()) return;
    const person = personFor(msg.from), ch = channel();
    const replyTo = msg.reply_to_message && fromTg.get(msg.reply_to_message.message_id);
    const extra = { via: 'telegram', tg: msg.message_id, ...(replyTo ? { replyTo: { id: replyTo, by: 'flint', text: clip(msg.reply_to_message.text || '', 120) } } : {}) };
    const posted = postChat(ch, person.id, clip(body, 4000), extra);
    if (!posted) return;
    remember(posted.id, msg.message_id);
    if (/(^|[\s(])@flint\b/i.test(body)) { call('sendChatAction', { chat_id: cfg.chat.id, action: 'typing' }).catch(() => {}); try { flint(ch, person, body, posted); } catch (e) { log('telegram flint: ' + clip(e.message, 120)); } }
  }

  // ---------- what goes to Telegram ----------
  function onChat(ch, by, text, msg) {
    if (!token || !cfg.chat || !msg || ch !== channel() || msg.via === 'telegram' || msg.enc || by === 'tribecode') return;
    const tgReply = msg.replyTo && toTg.get(msg.replyTo.id);
    if (!tgReply && cfg.mode !== 'mirror') return;
    let words = String(text || '').trim();
    if (!words) words = msg.media ? `[${msg.media.kind === 'image' ? 'a picture' : msg.media.kind === 'voice' ? 'a voice note' : 'a file'} in the tribe]` : msg.images && msg.images.length ? '[pictures in the tribe]' : '';
    if (!words) return;
    const out = by === 'flint' ? words : `${nameOf(by)}: ${words}`;
    send(out, { ...(tgReply ? { reply_parameters: { message_id: tgReply, allow_sending_without_reply: true } } : {}), ...(by === 'flint' ? openButton() : {}) })
      .then(r => { if (r && r.message_id) remember(msg.id, r.message_id); });
  }

  // ---------- linking ----------
  function link(chat) {
    cfg.chat = { id: chat.id, title: chat.title, at: new Date().toISOString() };
    cfg.pending = cfg.pending.filter(g => g.id !== chat.id);
    if (!cfg.project) cfg.project = projectId();
    save();
    postChat(channel(), 'tribecode', `Flint is now in the Telegram group "${chat.title}". Anyone there can write @flint to ask him something, and it shows up here.`);
    send(`Hi, I'm Flint, the helper of ${tribeName()}. Write @flint or /flint and a question, or reply to me, and I'll answer here. ${cfg.mode === 'mirror' ? 'This group is mirrored: what is said here also shows in the tribe, and the tribe\'s replies show here.' : 'I only see messages that ask me. The rest of this chat stays here.'}`, openButton());
  }

  // ---------- long polling ----------
  let ctl = null, running = false, wait = 2000;
  async function loop() {
    if (running) return; running = true;
    while (token) {
      ctl = new AbortController();
      try {
        const ups = await call('getUpdates', { offset: cfg.offset || 0, timeout: process.env.TRIBE_TEST ? 1 : 25, allowed_updates: ['message', 'my_chat_member'] }, token, ctl.signal);
        status.ok = true; status.error = ''; status.at = new Date().toISOString(); wait = 2000;
        for (const u of ups || []) { cfg.offset = u.update_id + 1; try { onUpdate(u); } catch (e) { log('telegram update: ' + clip(e.message, 160)); } }
        if (ups && ups.length) save();
      } catch (e) {
        if (!token) break;
        status.ok = false; status.error = clip(e.message, 200); status.at = new Date().toISOString();
        if (e.status === 401 || e.status === 404) { log('telegram: the bot token was refused. Paste a new one in Settings.'); break; }
        await new Promise(r => setTimeout(r, wait)); wait = Math.min(wait * 2, 60_000);
      }
    }
    running = false;
  }
  function stop() { try { ctl && ctl.abort(); } catch {} }

  async function setToken(t) {
    t = String(t || '').trim();
    if (!t) { token = ''; stop(); keep({}); cfg.bot = null; cfg.chat = null; cfg.offset = 0; save(); return; }
    if (!/^\d{5,15}:[A-Za-z0-9_-]{30,64}$/.test(t)) throw Object.assign(new Error('That doesn\'t look like a bot token. BotFather gives one like 123456789:AA…'), { status: 400 });
    let me;
    try { me = await call('getMe', {}, t); } catch (e) { throw Object.assign(new Error(`Telegram didn't accept that token: ${e.message}`), { status: 400 }); }
    try { await call('setMyCommands', { commands: [{ command: 'flint', description: 'Ask Flint something' }] }, t); } catch {}
    if (cfg.bot && cfg.bot.id !== me.id) { cfg.chat = null; cfg.pending = []; cfg.offset = 0; }
    stop(); token = t; keep({ token: t });
    cfg.bot = { id: me.id, username: me.username, name: me.first_name, readsAll: !!me.can_read_all_group_messages };
    save(); setTimeout(loop, 50);
  }

  function state() {
    const ms = getMembers(), pid = projectId();
    return {
      on: !!token, bot: cfg.bot || null, chat: cfg.chat || null, pending: cfg.pending, mode: cfg.mode, channel: channel(), channelName: channelName(),
      channels: [{ id: P.channelOf(pid), name: 'general' }, ...((chans.listFor(pid) || []).filter(c => chans.isCustom(c.id) && !c.archived).map(c => ({ id: c.id, name: c.name })))],
      addLink: cfg.bot && cfg.bot.username ? `https://t.me/${cfg.bot.username}?startgroup=${cfg.code}` : '',
      status, people: Object.entries(cfg.people).map(([tg, mid]) => ({ tg, member: mid, name: nameOf(mid) })).filter(p => ms.some(m => m.id === p.member)),
    };
  }

  async function route(req, res, { m, b, me, readBody, send: reply, fail }) {
    if (!me) return fail(res, 401, 'not a member of this tribe');
    if (me.role !== 'host' && me.role !== 'admin') return fail(res, 403, 'Only the host or an admin can set up Telegram.');
    try {
      if (!b && m === 'GET') return reply(res, 200, state());
      if (!b && m === 'PUT') { const body = await readBody(req); await setToken(body.token); return reply(res, 200, state()); }
      if (!b && m === 'PATCH') {
        const body = await readBody(req);
        if (body.mode === 'mentions' || body.mode === 'mirror') {
          const was = cfg.mode; cfg.mode = body.mode; save();
          if (was !== cfg.mode && cfg.chat) send(cfg.mode === 'mirror' ? `Heads up: ${nameOf(me.id)} turned on mirroring. From now on what is said in this group also shows in the tribe's ${channelName()} channel, and the tribe's messages there show here.` : `${nameOf(me.id)} turned mirroring off. I only see messages that ask me again.`);
        }
        if (body.channel) { const ch = String(body.channel); if (ch === P.channelOf(projectId())) cfg.channel = 'general'; else if (chans.isCustom(ch) && chans.projectOf(ch) === projectId()) cfg.channel = ch; else return fail(res, 400, 'Pick a channel from this project.'); save(); }
        if (body.chat != null) { const g = cfg.pending.find(x => String(x.id) === String(body.chat)); if (!g) return fail(res, 404, 'Add the bot to that group first.'); link(g); }
        if (body.unlink && cfg.chat) { const t = cfg.chat.title; await send('Flint is leaving this chat for now. Bye.'); cfg.chat = null; save(); postChat(channel(), 'tribecode', `The Telegram group "${t}" is no longer linked.`); }
        if (body.person && body.person.tg) { const mid = String(body.person.member || ''); if (!getMembers().some(x => x.id === mid)) return fail(res, 404, 'No such member.'); cfg.people[String(body.person.tg)] = mid; save(); }
        return reply(res, 200, state());
      }
      if (b === 'test' && m === 'POST') { if (!cfg.chat) return fail(res, 409, 'Link a group first.'); const r = await send(`Flint here. ${tribeName()} can hear this group.`); return r ? reply(res, 200, { ok: true }) : fail(res, 502, status.error || 'Telegram did not take the message.'); }
    } catch (e) { return fail(res, e.status && e.status < 500 ? e.status : 500, e.message); }
    return fail(res, 404, 'not found');
  }

  if (token) setTimeout(loop, 500);
  return { route, onChat, state, stop, _onUpdate: onUpdate };
};
