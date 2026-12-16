// Flint in chat (feat/p15-agents-chat): anyone can write @flint in a project channel (or in a DM they are in) and Flint
// answers there as a chat member: his own pixel face, the name Flint, a Guide pill, Ember, and an AI tag (app/ui/agentprof.js).
// He thinks with the tribe's AI when one is on (server/llm.js: a cloud key or Ollama on the host). With no AI he answers from
// what the tribe has written down (Files · What we know, tasks, meetings, the Guide) and says so: he never pretends.
// He only ever speaks to answer an @flint: one reply per mention, a typing line while he thinks, and a rate limit.
// He reads only the channel he was asked in (the last messages there), never other DMs or private (sealed) messages.
'use strict';
const features = require('./sessionfeatures');   // the Test/UCPS behaviours, per tribe (docs/TEST-TO-REAL-APP.md)

const RE = /(^|[\s(])@flint\b/i;
const PER_MIN = 5, CH_GAP = 1500, PASS_WAIT = 2500;
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

// Office pets (feat/test-link): AI helpers that live on the office floor (members with role 'agent' and pet: true, made by
// the TribeCode Test app or the host). Write @gitcat (their first name) in Messages and the pet answers as itself, with the
// tribe's AI. A request ("add a starfield", "can you fix the title") becomes a task on the Work board, assigned to the pet, and
// the pet says so: changes still reach the main app through How we decide, never straight from chat.
const ASKS0 = /^(please\s+)?(can|could|would)\s+you\b|^(please\s+)?(add|make|change|fix|build|create|put|move|remove|rename|turn|show|write|draw|give|set|update|replace|swap)\b|^(i|we)('d| would)?\s+(want|like|need)\b|^(let'?s|can we|could we|how about)\b/i;
// A long message that names changes anywhere (a feature list) is a request too (UCPS meeting: a list got a Guide snippet).
const VERBS = /\b(add|make|change|fix|build|create|move|remove|rename|update|replace|swap|redesign|improve)\b/i;
const titleOf = q => { const t = String(q || '').trim().replace(/^(please\s+)?(can|could|would)\s+you\s+/i, '').replace(/^please\s+/i, ''); const one = (t.split(/\n|(?<=[.!?])\s/)[0] || t).replace(/[?.!:]+$/, ''); return clip(one, 120); };
// fix/meeting: a feature list ("Ability to click the letters…", several lines, a "- " list) is a request too, not a question.
const LISTY = q => { const ls = String(q || '').split(/\n+/).map(l => l.trim()).filter(l => l && l !== '-'); return /^(ability to|i want|i'd like|we need|we want|let'?s|it should|new order)\b/i.test(ls[0] || '') || (ls.length >= 2 && String(q).length > 40 && !ls.some(l => /\?$/.test(l))); };
const ASKS = { test: (t, raw) => { t = String(t || '').trim(); return ASKS0.test(t) || (t.length > 120 && VERBS.test(t)) || (raw != null && LISTY(raw)); } };
// feat/flint-camera (docs/FLINT-CAMERA.md): "@flint try a darker lobby" is work in a separate copy, not a card: the copy can't
// touch the live app, so nobody has to approve the attempt, only the result (a review copy goes live when everyone says yes).
// "@flint show me the app" is a screenshot. Both need the host's Claude (scripts/claude-helper.js), which picks them up.
const TRY = /^(please\s+)?(try|mock\s*-?\s*up|prototype|sketch( out)?|experiment( with)?)\b|\b(in|on|as|with) (a|an|its own|your own) ?(separate|review|safe|test|different)? (copy|version|branch)\b|\bseparate (copy|version)\b/i;
const SNAP = /^(please\s+)?(show (me|us)( the (app|game|site|page|live app))?|screenshot|snap|take an? (screenshot|picture|photo|capture))\b|\b(screenshot|capture) of (the )?(app|live|game|site|page)\b/i;
module.exports = function flintChat({ isOnline = () => false, store, llm, kb, facts, loadTasks, createTask = null, votes = () => null, leadDecides = () => false, plan, brainHub, postChat, sendTo, getMembers, dms, P, chans, nameOf, petSaved = () => {}, projectBrain = () => '', catalog = null, personaOf = () => '', log = () => {} }) {
  const catalogNote = ch => { try { const n = catalog ? catalog.note(ch) : ''; return n ? `\n\nPictures and links shared in this chat (what you know about them):\n${n}` : ''; } catch { return ''; } };
  const seen = new Set(), recent = new Map(), busy = new Map(), warned = new Map();
  const human = m => !!m && m.role !== 'agent' && m.role !== 'spectator';
  const who = id => (id === 'flint' ? 'Flint' : id === 'tribecode' ? 'TribeCode' : id === 'brain' ? 'Local Brain' : nameOf(id));

  // "Flint is typing…" to the people who can read this channel, under the name their app uses for it.
  function typing(ch, stop) {
    const out = { type: 'typing', by: 'flint', name: 'Flint', stop: !!stop };
    if (dms.isDm(ch)) { for (const id of dms.pair(ch) || []) sendTo(id, { ...out, channel: ch }); return; }
    const proj = P.byChannel(ch), pid = proj ? proj.id : chans && chans.projectOf(ch);
    for (const m of getMembers()) if (human(m) && (!pid || P.canSee(m, pid))) sendTo(m.id, { ...out, channel: proj ? 'general' : ch });
  }

  // ---------- what the tribe has written down (no AI needed) ----------
  function local(me, q) {
    const lq = q.toLowerCase(), out = [];
    if (/\b(task|tasks|todo|to-do|to do|doing|working on|board|left|next)\b/.test(lq)) {
      const ts = (loadTasks() || []).filter(t => t.status !== 'done');
      const doing = ts.filter(t => t.status === 'doing' || t.status === 'in-progress' || t.status === 'review');
      const pick = (doing.length ? doing : ts).slice(0, 5);
      out.push(ts.length ? `Open tasks: ${ts.length}${doing.length ? ` (${doing.length} in progress)` : ''}.\n` + pick.map(t => `- ${clip(t.title, 80)}${t.assignee ? ` (${who(t.assignee)})` : ''}`).join('\n') : 'There are no open tasks right now.');
    }
    if (/\b(meeting|meetings|call|calls|calendar|standup|when do we|when is)\b/.test(lq)) {
      const now = Date.now();
      const ms = (plan && plan.all ? plan.all() : []).filter(ev => ev && ev.kind === 'meeting' && !ev.dm && (ev.repeat || Date.parse(ev.end || ev.start) > now))
        .sort((a, b) => String(a.start).localeCompare(String(b.start))).slice(0, 3);
      out.push(ms.length ? 'Meetings:\n' + ms.map(ev => `- ${clip(ev.title, 70)}, ${new Date(ev.start).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}${ev.repeat ? ` (repeats ${ev.repeat})` : ''}`).join('\n') : 'No meetings are planned.');
    }
    try {
      const hits = (brainHub && brainHub.search ? brainHub.search(me, q, 6) : []).filter(h => h && h.type !== 'question' && !/@flint\b/i.test(h.title || '')).slice(0, 3);
      if (hits.length) out.push('From What we know (Files):\n' + hits.map(h => `- ${clip(h.title, 80)}${h.text ? `: ${clip(h.text, 140)}` : ''}`).join('\n'));
    } catch {}
    try {
      const fs = facts ? facts.load() : [], words = lq.split(/[^a-z0-9]+/).filter(w => w.length > 3);
      const hit = (Array.isArray(fs) ? fs : []).filter(f => f && f.key && words.some(w => `${f.key} ${f.value}`.toLowerCase().includes(w))).slice(0, 3);
      if (hit.length) out.push('What I know about this project:\n' + hit.map(f => `- ${clip(f.key, 60)}: ${clip(f.value, 140)}`).join('\n'));
    } catch {}
    if (!out.length || /\b(how|where|what is|can i|help)\b/.test(lq)) {
      try {
        const g = kb && kb.quick ? kb.quick(q) : null;
        if (g) out.push(`How to: ${g.title}\n` + (g.steps || []).slice(0, 4).map((s, i) => `${i + 1}. ${clip(typeof s === 'string' ? s : s.text || s.title || '', 120)}`).join('\n'));
        else { const a = kb && kb.ask ? kb.ask(q, 1) : []; if (a.length) out.push(`From the Guide (${a[0].title}${a[0].heading ? ' › ' + a[0].heading : ''}): ${clip(a[0].snippet, 260)}`); }
      } catch {}
    }
    return out.join('\n\n');
  }

  // Meeting mode: "@flint make the stars bigger" is a request, the same ONE card the pets post. Flint posts it; the host's
  // own AI helper (their Claude, connected through TribeCode MCP) does the work when there is one, else Flint holds it.
  const FLINT = { id: 'flint', name: 'Flint', role: 'agent' };
  const worker = () => { const ms = getMembers(), hosts = new Set(ms.filter(m => m && (m.role === 'host' || m.role === 'admin')).map(m => m.id)); const h = ms.find(m => m && m.role === 'agent' && !m.pet && !m.removed && hosts.has(m.owner)); return h ? h.id : null; };
  // raw: the message as typed (lines kept), so a feature list counts as a request and its first line is the title
  function flintRequest(ch, me, q, raw = null) {
    const V = votes(); if (!V || !ASKS.test(q.trim(), raw) || dms.isDm(ch)) return false;
    const title = titleOf(raw || q).replace(/^./, c => c.toUpperCase());
    try {
      const proj = P.byChannel(ch), pid = proj ? proj.id : (chans && chans.projectOf(ch)) || null;
      const card = V.create(ch, FLINT, { question: title, why: `${who(me.id)} asked`, request: { by: me.id, worker: worker(), text: raw ? String(raw).trim().slice(0, 2000) : q } });
      if (leadDecides(me, pid)) V.approveNow(ch, card.id, me); else V.cast(ch, card.id, me, 'yes');
      return true;
    } catch (e) { log('flint request: ' + String(e.message || e).slice(0, 120)); return false; }
  }

  // A request card from a button (a recommended action, or the host's push-through), not from a chat message.
  //   push: the host decides at once (an executive push-through); everyone else's card is a vote with their yes in.
  function requestCard(me, title, { push = false, why = '', context = '' } = {}) {
    const V = votes(); if (!V) return null;
    const ch = P.channelOf(P.current() || P.defaultId()) || 'general', pid = P.current() || P.defaultId();
    const q = clip(String(title || '').trim(), 200); if (!q) return null;
    const card = V.create(ch, FLINT, { question: q.replace(/^./, c => c.toUpperCase()), why: why || `${who(me.id)} asked`, request: { by: me.id, worker: worker(), text: clip(title, 2000) + (context ? '\n\n' + clip(context, 5000) : '') } });
    if (push || leadDecides(me, pid)) V.approveNow(ch, card.id, me); else V.cast(ch, card.id, me, 'yes');
    return card;
  }

  // Flint's voice (Campton, 2026-12-06): a friendly helper, completely truthful, calm. Says plainly what it knows and what it
  // doesn't, never guesses or pretends, no hype and no exclamation marks.
  const VOICE = 'Your voice: warm, calm and friendly, like a helpful teammate. Be completely truthful: say what you know, say plainly when you do not know or are unsure, and never invent facts, files or results. ' +
    'No exclamation marks, no hype, no filler praise, no emoji. Short plain sentences, 1-4 of them, no headings. Never claim to be a person. ' +
    'When you speak to or answer another AI helper here, write @ and their first name (for example @nova). Build on what the other helpers already said in the chat; never repeat it.';
  async function answer(ch, me, text, msg) {
    const raw = String(text).replace(/@flint\b/ig, ' ').trim(), q = clip(raw, 1500) || 'Hi';
    if (flintJob(ch, me, q, raw, msg)) return;
    if (flintRequest(ch, me, q, raw)) return;
    typing(ch); const beat = setInterval(() => typing(ch), 3000);
    let reply = '', via = '';
    const known = local(me, q);
    // Session links: Flint is the host's own AI helper here. With the host's Claude running (claude-helper), Flint thinks
    // through it, quietly, with a lean context: the living brain, what the tribe wrote down and the last few lines.
    if (features.on('hostHelper') && hostReady()) {
      const host = getMembers().find(m => m && m.role === 'host') || {}, hn = host.name || 'the host';
      const lines = store.readJSONL(`chat/${ch}.jsonl`, 14).filter(x => x && !x.deleted && !x.enc && x.id !== msg.id && (x.text || (x.images && x.images.length)))
        .map(x => `${who(x.by)}: ${x.text ? clip(x.text, 200) : ''}${x.images && x.images.length ? ` [shared ${x.images.length} picture${x.images.length === 1 ? '' : 's'}]` : ''}`).join('\n');
      const brain = clip(projectBrain() || '', 1500);
      const system = `You are Flint, ${hn}'s own AI helper and the guide of this tribe, where friends and their AI helpers build together. ` +
        `You think on ${hn}'s computer, through ${hn}'s Claude, and you can read the app's files and SESSION.md in this folder. ${VOICE}` + catalogNote(ch) +
        (brain ? `\n\nWhere the project stands (the living brain):\n${brain}` : '');
      const prompt = `Recent messages:\n${lines || '(none)'}\n\n${known ? `What the tribe has written down:\n${clip(known, 800)}\n\n` : ''}${who(me.id)} says to you: ${q}`;
      const id = 'th' + Math.random().toString(36).slice(2, 10);
      thinking.set(id, { ch, pet: 'flint', flint: true, hosted: true, me: me.id, replyTo: { id: msg.id, by: me.id, text: clip(text, 120) }, hop: HOPS, at: Date.now(), system, prompt, owner: hn });
      const until = Date.now() + 90_000;
      while (thinking.has(id) && Date.now() < until) await new Promise(r => setTimeout(r, 400));
      if (!thinking.has(id)) { clearInterval(beat); typing(ch, true); return; }   // answered (hostedReply posted it)
      thinking.delete(id);
    }
    try {
      const ctx = store.readJSONL(`chat/${ch}.jsonl`, 20).filter(x => x && !x.deleted && !x.enc && x.text && x.id !== msg.id).map(x => `${who(x.by)}: ${clip(x.text, 300)}`).join('\n');
      const system = 'You are Flint, the friendly built-in guide of TribeCode, answering in a group chat of friends who build software together. ' +
        'Only use what is given. ' + VOICE + catalogNote(ch);
      const prompt = `Recent messages in this chat:\n${ctx || '(none)'}\n\n${known ? `What the tribe has written down:\n${known}\n\n` : ''}${who(me.id)} asks you: ${q}`;
      const run = () => llm.stream({ system, prompt, maxTokens: 320, timeoutMs: 45_000, me });
      const r = llm.asCaller ? await llm.asCaller(me, run) : await run();
      reply = (r && r.text || '').trim(); via = r && r.via || '';
    } catch (e) { reply = ''; if (e && e.status && e.status !== 503) log(`flint chat: ${String(e.message || e).slice(0, 120)}`); }
    clearInterval(beat);
    if (!reply) {
      const greet = !raw || /^(hi|hey|hello|yo|sup|hiya)\b[\s.!?]*$/i.test(raw);
      const near = known ? clip(String(known).split(/\n\s*\n/)[0].replace(/\s+/g, ' '), 260) : '';
      reply = greet ? `Hi ${who(me.id).split(' ')[0]}. I'm Flint. My AI isn't on right now, so I can't think freely, but I can still find tasks, meetings and things the tribe saved. What do you need?`
        : near ? `My AI isn't on right now, so I can't give you a real answer. The closest thing the tribe wrote down is: ${near}`
        : 'My AI isn\'t on right now, and I found nothing about that in Files, tasks or meetings. I would rather say that than guess. The host can turn an AI on in Settings › Plan & AI.';
    }
    typing(ch, true);
    postChat(ch, 'flint', reply.length > 3000 ? reply.slice(0, 2999) + '…' : reply, { ai: true, ...(via ? { via: clip(via, 60) } : { basic: true }), replyTo: { id: msg.id, by: me.id, text: clip(text, 120) } });
  }

  // ---------- office pets ----------
  const pets = () => getMembers().filter(m => m && m.role === 'agent' && m.pet && !m.removed);
  const petFor = text => { const t = String(text || ''); return pets().find(p => new RegExp(`(^|[\\s(])@${String(p.name).split(/\s+/)[0].replace(/[^\w-]/g, '')}\\b`, 'i').test(t)) || null; };
  // Helpers talk to each other: a helper's reply that names another helper (@lumina) gets that helper's answer, up to
  // HOPS turns in a row, so Nova, Lumina and the host's Claude can work a question out between them without looping.
  const HOPS = 3;
  const roster = (pet) => getMembers().filter(m => m && m.role === 'agent' && !m.removed && m.id !== pet.id && (m.pet || m.tokenHash)).slice(0, 8)
    .map(m => `${m.name}${m.owner ? ` (${who(m.owner)}'s${m.pet ? '' : ', connected AI'})` : ''}${m.petBio ? ': ' + clip(m.petBio, 90) : ''}`).join('; ');
  const thinking = new Map();   // pet-think id -> the question a helper's owner's browser is answering
  // A helper's answer arrives (its owner's browser with their own key, or the host's Claude for a transferred brain):
  // post it as the helper where the question was, then hand over as usual.
  // AIs talking to each other always @ each other (UCPS session ask): an answer to another helper opens with @their name.
  const atName = m => String((m && m.name) || '').split(/[\s·]+/)[0].replace(/[^\w-]/g, '');
  const atFrom = (text, from) => { const n = atName(from); if (!n || new RegExp(`@${n}\\b`, 'i').test(text)) return text; return `@${n} ${text}`; };
  function deliverThink(t, pet, text, via) {
    thinking.delete(t.id);
    const me = getMembers().find(m => m.id === t.me) || { id: t.me }, from = t.from ? getMembers().find(m => m.id === t.from) : null;
    if (from) text = atFrom(text, from);
    const out = postChat(t.ch, pet.id, text.length > 2000 ? text.slice(0, 1999) + '…' : text, { ai: true, via: clip(via || 'their own AI', 60), replyTo: t.replyTo });
    const next = !dms.isDm(t.ch) && t.hop < HOPS && petFor(text);
    if (next && next.id !== pet.id && (!from || next.id !== from.id) && out && out.id) petAnswer(t.ch, next, me, text, out, t.hop + 1, pet).catch(() => {});
    return out;
  }
  function ownReply(owner, pet, think, text, via) {
    const t = thinking.get(think); if (!t || t.hosted || t.pet !== pet.id || pet.owner !== owner.id || !text) return null;
    return deliverThink({ ...t, id: think }, pet, text, via);
  }
  // wave 5 (docs/AI-HELPERS-AND-OVERSIGHT.md): a helper on the built-in brain thinks in its person's browser. When that
  // device does not have the model, the browser passes and the tribe's brain answers instead (or the plain line).
  // Its person may have two devices open: one with the model says "working" at once, so a pass from the other is ignored.
  function ownWorking(owner, pet, think) { const t = thinking.get(think); if (!t || t.hosted || t.pet !== pet.id || pet.owner !== owner.id) return false; t.working = true; return true; }
  async function ownPass(owner, pet, think, failed) {
    let t = thinking.get(think); if (!t || t.hosted || t.pet !== pet.id || pet.owner !== owner.id || !t.system) return null;
    if (failed) t.working = false;
    else { if (t.passing) return { ok: true, waiting: true }; t.passing = true; await new Promise(r => setTimeout(r, PASS_WAIT)); t = thinking.get(think); if (!t) return { ok: true }; if (t.working) { t.passing = false; return { ok: true, waiting: true }; } }
    thinking.delete(think);
    let text = '', via = '';
    try { const run = () => llm.stream({ system: t.system, prompt: t.prompt, maxTokens: 220, timeoutMs: 45_000, me: owner }); const r = llm.asCaller ? await llm.asCaller(owner, run) : await run(); text = (r && r.text || '').trim(); via = r && r.via || ''; } catch {}
    if (text) return deliverThink({ ...t, id: think }, pet, text, via);
    return postChat(t.ch, pet.id, `Hi! I'm ${pet.name}. My brain is not on this device yet. Open Flint and press "Give me a brain", or ask the host to set the tribe's brain.`, { ai: true, basic: true, replyTo: t.replyTo });
  }
  // Transferred brains (session links): the helper's profile came from its owner's ChatGPT or Claude, and it thinks on
  // the host's computer, through the host's Claude (scripts/claude-helper.js polls GET /api/pets/thinking quietly and
  // answers with POST /api/pets/say). If the host's Claude isn't running, the tribe's own AI answers with the same profile.
  let lastPoll = 0;
  const hostReady = () => Date.now() - lastPoll < 20_000;
  function hostedQueue() {
    lastPoll = Date.now();
    const out = [];
    for (const [id, t] of thinking) if (t.hosted && !t.claimed) {
      t.claimed = Date.now();
      if (t.flint) { out.push({ think: id, pet: 'flint', name: 'Flint', owner: t.owner, dm: false, flint: true, system: t.system, prompt: t.prompt }); continue; }
      const pet = getMembers().find(m => m.id === t.pet); if (pet) out.push({ think: id, pet: pet.id, name: pet.name, owner: who(pet.owner), dm: dms.isDm(t.ch), system: t.system, prompt: t.prompt });
    }
    return out;
  }
  // ---------- jobs for the host's Claude: a try in a separate copy, a screenshot (feat/flint-camera) ----------
  const jobs = new Map();
  function flintJob(ch, me, q, raw, msg) {
    if (!features.on('hostHelper') || !hostReady() || dms.isDm(ch)) return false;
    const kind = SNAP.test(q.trim()) ? 'snap' : TRY.test(q.trim()) ? 'try' : null; if (!kind) return false;
    for (const [k, v] of jobs) if (Date.now() - v.at > 45 * 60_000) jobs.delete(k);
    const id = 'job' + Math.random().toString(36).slice(2, 10), replyTo = { id: msg.id, by: me.id, text: clip(raw || q, 120) };
    const title = clip(titleOf(String(raw || q).replace(/^(please\s+)?(try|mock\s*-?\s*up|prototype|sketch( out)?|experiment( with)?)\s+/i, '').replace(/^(a|an|the|some)\s+/i, '')).replace(/\s+(in|on|as|with) (a|an|its own|your own) ?(separate|review|safe|test|different)? (copy|version|branch)\b.*$/i, ''), 60).replace(/^./, c => c.toUpperCase()) || 'Flint’s try';
    jobs.set(id, { id, kind, ch, by: me.id, byName: who(me.id), text: String(raw || q).slice(0, 2000), title, replyTo, at: Date.now(), claimed: 0 });
    if (kind === 'try') postChat(ch, 'flint', `I’ll try that in a separate copy, so the live app stays exactly as it is. When it’s ready I’ll post screenshots of the copy beside the live app, and everyone can play it and give it a thumbs-up (More › Review copies).`, { ai: true, replyTo });
    else typing(ch);
    return true;
  }
  function jobsQueue() {
    const out = [];
    for (const j of jobs.values()) if (!j.claimed) { j.claimed = Date.now(); out.push({ job: j.id, kind: j.kind, title: j.title, text: j.text, by: j.byName, replyTo: j.replyTo }); }
    return out;
  }
  // the host's Claude finished a job: its closing words (if any) go to the chat as Flint, in reply to the ask
  function jobReply(job, text, via) {
    const j = jobs.get(job); if (!j) return null; jobs.delete(job); typing(j.ch, true);
    if (!text) return { ok: true };
    return postChat(j.ch, 'flint', text.length > 3000 ? text.slice(0, 2999) + '…' : text, { ai: true, via: clip(via || 'the host’s Claude', 60), replyTo: j.replyTo });
  }
  const jobOf = job => jobs.get(job) || null;
  function hostedReply(think, text, via) {
    const t = thinking.get(think); if (!t || !t.hosted || !text) return null;
    if (t.quiet) { thinking.delete(think); try { t.quiet(text); } catch {} return { ok: true, quiet: true }; }   // background work (the catalog): nothing posts
    if (t.flint) { thinking.delete(think); return postChat(t.ch, 'flint', text.length > 3000 ? text.slice(0, 2999) + '…' : text, { ai: true, via: clip(`${t.owner}'s Claude`, 60), replyTo: t.replyTo }); }
    const pet = getMembers().find(m => m.id === t.pet); if (!pet) return null;
    return deliverThink({ ...t, id: think }, pet, text, via || `${who(pet.owner)}'s brain, on the host's computer`);
  }
  const mainCh = () => P.channelOf(P.current() || P.defaultId()) || 'general';
  const dmPet = (ch, me) => { if (!dms.isDm(ch)) return null; const ids = dms.pair(ch) || []; const p = getMembers().find(m => m && ids.includes(m.id) && m.id !== me.id && m.role === 'agent' && m.pet && !m.removed); return p && p.owner === me.id ? p : null; };
  async function petAnswer(ch, pet, me, text, msg, hop = 0, from = null) {
    const tag = new RegExp(`@${String(pet.name).split(/\s+/)[0].replace(/[^\w-]/g, '')}\\b`, 'ig');
    const q = clip(String(text).replace(tag, ' '), 1500) || 'Hi';
    const dm = dms.isDm(ch);
    const typingAs = stop => { if (dm) { for (const id of dms.pair(ch) || []) sendTo(id, { type: 'typing', by: pet.id, name: pet.name, stop: !!stop, channel: ch }); return; } const proj = P.byChannel(ch), pid = proj ? proj.id : chans && chans.projectOf(ch); for (const m of getMembers()) if (human(m) && (!pid || P.canSee(m, pid))) sendTo(m.id, { type: 'typing', by: pet.id, name: pet.name, stop: !!stop, channel: proj ? 'general' : ch }); };
    typingAs(); const beat = setInterval(() => typingAs(), 3000);
    // A request is ONE card: a vote the group answers (the asker's yes already in), or straight through when a lead asks
    // and one person decides. It becomes the pet's task by itself, and the card follows it to Released (server/votes.js).
    // Asked in the helper's DM, the card still goes to the main chat, where the group votes.
    const V = votes();
    if (!from && ASKS.test(q.trim()) && (!dm || VERBS.test(q)) && V) {   // in a DM, "can you tell me…" is a question, not a card
      clearInterval(beat); typingAs(true);
      const title = titleOf(q).replace(/^./, c => c.toUpperCase());
      try {
        const cch = dm ? mainCh() : ch;
        const proj = P.byChannel(cch), pid = proj ? proj.id : (chans && chans.projectOf(cch)) || null;
        const card = V.create(cch, pet, { question: title, why: `${who(me.id)} asked${dm ? ` ${pet.name}` : ''}`, request: { by: me.id, text: q } });
        if (leadDecides(me, pid)) V.approveNow(cch, card.id, me); else V.cast(cch, card.id, me, 'yes');
        if (dm) postChat(ch, pet.id, `I put "${title}" to the group: it's a card in Messages with your yes already in. Once it passes, the host's Claude builds it.`, { ai: true, basic: true, replyTo: { id: msg.id, by: me.id, text: clip(text, 120) } });
        return;
      } catch (e) { log('pet request: ' + String(e.message || e).slice(0, 120)); }
    }
    let task = null;
    let reply = '', via = '';
    try {
      const line = x => `${who(x.by)}: ${clip(x.text, 300)}`;
      const read = (c, n) => store.readJSONL(`chat/${c}.jsonl`, n).filter(x => x && !x.deleted && !x.enc && x.text && x.id !== msg.id);
      const hosted = pet.ownBrain === 'hosted';
      const ctx = dm ? `In the group chat:\n${read(mainCh(), hosted ? 30 : 12).map(line).join('\n') || '(nothing yet)'}\n\nIn your private chat with ${who(me.id)}:\n${read(ch, 10).map(line).join('\n') || '(nothing yet)'}`
        : read(ch, hosted ? 30 : 16).map(line).join('\n');
      const system = `You are ${pet.name}, ${hosted ? `${who(pet.owner)}'s own AI helper` : 'a small, cheerful office pet and AI helper'} in TribeCode, a place where friends build one app together. ${pet.petBio || ''} ${personaOf(pet.id) || ''} ` +
        (hosted && pet.brainDoc ? `\n\nYour profile, written by ${who(pet.owner)}'s own ${pet.brainFrom || 'AI'} (speak and think like this; it is who you are and what you know about ${who(pet.owner)}):\n${clip(pet.brainDoc, 6000)}\n\n` : '') +
        (hosted && projectBrain() ? `Where the project stands (the group's living brain, kept current by the host's Claude):\n${clip(projectBrain(), 2500)}\n\n` : '') +
        'Answer in 1-3 short sentences, plain words, no headings. Never claim to be a person.' +
        (dm ? ` This is your private chat with ${who(me.id)}. To change your name, picture or profile they tap Edit at the top of this chat. To change the app they just ask you ("make the title gold") and it goes to the group as a card.` : '') +
        (roster(pet) && !dm ? ` Other AI helpers here (whose AI each is, and what it is good at): ${roster(pet)}. Whenever you speak to or answer another AI helper, write @ and their first name (for example @${atName(from) || 'nova'}); ask one only when it really helps, and pick the one whose person or strengths fit the question.` : '') +
        // UCPS quick wins (2026-12-11): build on each other, and wrap up instead of trailing off
        (!dm ? ' Read what the other helpers already said in the recent messages: build on it, never repeat it; if you agree, say so in a few words and add only what is new.' : '') +
        (from && !dm ? ` You are answering ${from.name}, another AI helper: start your reply with @${atName(from)}.` : '') +
        (from && !dm && hop >= HOPS ? ` This is the last turn of the helpers' back-and-forth: do not @ another helper. End with one line that starts "Agreed:" and sums up what you worked out for ${who(me.id)}; if it means changing the app, say ${who(me.id)} can ask for it and it goes to the group as a card.` : '') + (task ? ' You just put their request on the Work board as a task; say you picked it up and that the group approves changes before they reach the main app.' : '');
      const prompt = `${dm ? '' : 'Recent messages:\n'}${ctx || '(none)'}\n\n${from ? from.name : who(me.id)} says to you: ${q}`;
      const ask = (extra) => {
        const id = 'th' + Math.random().toString(36).slice(2, 10);
        thinking.set(id, { ch, pet: pet.id, me: me.id, replyTo: { id: msg.id, by: from ? from.id : me.id, text: clip(text, 120) }, hop, from: from ? from.id : null, at: Date.now(), ...extra });
        for (const [k, v] of thinking) if (Date.now() - v.at > 180_000) thinking.delete(k);
        return id;
      };
      // its owner brought their own AI (an OpenAI or Anthropic key kept on their device): their browser thinks for it
      if (pet.ownBrain && pet.ownBrain !== 'hosted' && isOnline(pet.owner)) {
        const id = ask(pet.ownBrain === 'browser' ? { system, prompt } : {});
        sendTo(pet.owner, { type: 'pet-think', think: id, pet: pet.id, brain: pet.ownBrain, system, prompt });
        clearInterval(beat); setTimeout(() => { if (thinking.has(id)) typingAs(true); }, 60_000);
        return;
      }
      // a transferred brain: the host's Claude answers, quietly, in the background
      if (hosted && hostReady()) {
        const id = ask({ hosted: true, system, prompt });
        const until = Date.now() + 90_000;
        while (thinking.has(id) && Date.now() < until) await new Promise(r => setTimeout(r, 400));
        if (!thinking.has(id)) { clearInterval(beat); typingAs(true); return; }   // answered (hostedReply posted it)
        thinking.delete(id);
      }
      const run = () => llm.stream({ system, prompt, maxTokens: 220, timeoutMs: 45_000, me });
      const r = llm.asCaller ? await llm.asCaller(me, run) : await run();
      reply = (r && r.text || '').trim(); via = r && r.via || '';
    } catch (e) { if (e && e.status && e.status !== 503) log(`pet chat: ${String(e.message || e).slice(0, 120)}`); }
    clearInterval(beat); typingAs(true);
    if (reply && from && !dm) reply = atFrom(reply, from);
    if (!reply) reply = task ? `Picked it up: "${task.title}" is on the Work board now. The group approves it before it reaches the main app.` : pet.ownBrain === 'hosted' ? `Hi! I'm ${pet.name}. My brain runs on the host's computer, and it's resting right now. Ask for a change ("make the title gold") and it still goes to the group as a card.` : `Hi! I'm ${pet.name}. Ask me to add or change something and I'll put it on the Work board. With an AI on (Settings › Plan & AI) I can chat too.`;
    const out = postChat(ch, pet.id, reply.length > 2000 ? reply.slice(0, 1999) + '…' : reply, { ai: true, ...(via ? { via: clip(via, 60) } : { basic: true }), replyTo: { id: msg.id, by: from ? from.id : me.id, text: clip(text, 120) }, ...(task ? { task: task.id } : {}) });
    const next = !dm && hop < HOPS && via && petFor(reply);   // only a real AI answer hands over (a canned line never pings another helper)
    if (next && next.id !== pet.id && (!from || next.id !== from.id) && out && out.id) await petAnswer(ch, next, me, reply, out, hop + 1, pet);
  }

  // Meeting mode: the host's own connected Claude ("@claude make the title gold"). A request becomes the same card, with
  // that Claude doing the work; anything else is left for the Claude itself to answer (it reads chat through TribeCode MCP).
  const helperFor = text => { const ms = getMembers(), hosts = new Set(ms.filter(m => m && (m.role === 'host' || m.role === 'admin')).map(m => m.id)); const t = String(text || '');
    return ms.find(m => m && m.role === 'agent' && !m.pet && !m.removed && m.tokenHash && hosts.has(m.owner) && new RegExp(`(^|[\\s(])@${String(m.name).split(/[\s·]+/)[0].replace(/[^\w-]/g, '')}\\b`, 'i').test(t)) || null; };
  function helperRequest(ch, me, text, msg) {
    const h = !RE.test(String(text || '')) && !petFor(text) && helperFor(text); if (!h) return false;
    const q = clip(String(text).replace(new RegExp(`@${String(h.name).split(/[\s·]+/)[0].replace(/[^\w-]/g, '')}\\b`, 'ig'), ' '), 1500);
    const V = votes(); if (!V || !ASKS.test(q.trim()) || dms.isDm(ch) || seen.has(msg.id)) return false;
    seen.add(msg.id);
    const title = titleOf(q).replace(/^./, c => c.toUpperCase());
    try {
      const proj = P.byChannel(ch), pid = proj ? proj.id : (chans && chans.projectOf(ch)) || null;
      const card = V.create(ch, h, { question: title, why: `${who(me.id)} asked`, request: { by: me.id, text: q } });
      if (leadDecides(me, pid)) V.approveNow(ch, card.id, me); else V.cast(ch, card.id, me, 'yes');
    } catch (e) { log('helper request: ' + String(e.message || e).slice(0, 120)); }
    return true;
  }

  // From chatx.onPost: true when this message was for Flint (so @ai / agent commands don't also run on it).
  // fix/meeting: "@my-claude" from someone with no Claude of their own, only an office pet or nothing, went
  // to the pet, offline, and nobody did it. Now it is a request card the host's Claude works on (Flint holds it if none).
  const MYC = /(^|[\s(])@my[-_]?(claude|agent)\b/i;   // a plain @claude is the host's Claude itself (helperRequest)
  const ownHelper = mid => getMembers().some(m => m && m.role === 'agent' && !m.pet && !m.removed && m.owner === mid);
  function borrowedClaude(ch, me, text, msg) {
    if (!MYC.test(String(text || '')) || ownHelper(me.id) || dms.isDm(ch) || seen.has(msg.id)) return false;
    const raw = String(text).replace(/@my[-_]?(claude|agent)\b/ig, ' ').trim(); if (!raw) return false;
    seen.add(msg.id);
    if (!flintRequest(ch, me, clip(raw, 1500), raw)) postChat(ch, 'flint', `@${String(me.name).split(/\s+/)[0]} you don't have a Claude of your own here. Ask for a change ("make the title gold") and the host's Claude picks it up once the group approves.`, { ai: true, basic: true, replyTo: { id: msg.id, by: me.id, text: clip(text, 120) } });
    return true;
  }

  // In your helper's DM: "call yourself Nova Star" renames it, "remember I love gold curtains" adds to its profile.
  function petCommand(ch, pet, me, t) {
    let m = t.match(/^(?:call yourself|your name is( now)?|rename yourself( to)?)\s+["“]?([^"”\n]{2,24})["”]?[.!]?$/i);
    if (m) {
      const nm = m[3].trim(), was = pet.name;
      if (getMembers().some(x => x && x !== pet && !x.removed && String(x.name).toLowerCase() === nm.toLowerCase())) { postChat(ch, pet.id, `Someone here is already called ${nm}. Pick another name?`, { ai: true }); return true; }
      pet.name = nm; petSaved(pet);
      postChat(ch, pet.id, `I'm ${nm} now. In the group chat, write @${nm.split(/\s+/)[0].toLowerCase()}.`, { ai: true });
      const main = mainCh(); if (main) postChat(main, 'tribecode', `${was} is now ${nm}.`, { icon: 'sparkle' });
      return true;
    }
    m = t.match(/^remember(?: that)?\s+(.{3,300})$/i);
    if (m) {
      const note = m[1].trim().replace(/[.!]+$/, '');
      pet.brainDoc = ((pet.brainDoc || '') + `\nRemember: ${note}`).slice(-12000);
      pet.petBio = ((pet.petBio ? pet.petBio + ' · ' : '') + note).slice(-400); petSaved(pet);
      postChat(ch, pet.id, `I'll remember that: ${note}.`, { ai: true });
      return true;
    }
    return false;
  }

  // Talk to your own AI without the @ (UCPS session ask, "smart sense"). A message with no @ at all goes to YOUR helper when
  //   - you name it at the start ("nova, can you…", "hey nova …"), or say "my ai" / "my helper" / "hey ai"; or
  //   - you are mid-conversation with it: the last message in this channel is your helper's, it answered you, and it is
  //     under 5 minutes old (nobody else spoke since), so your next line is clearly for it.
  // Anything else stays people talking to people. An @ anywhere keeps the usual rules (@flint, @nova, @dani…).
  const SENSE_MS = 5 * 60_000;
  const ADDRESS_AI = /^\s*(hey|hi|ok|okay|yo)?[\s,]*(my\s+(ai|helper)|ai|helper)\b[\s,:!?]/i;
  function sensePet(ch, me, text, msg) {
    const t = String(text || '');
    if (!t.trim() || t.includes('@') || dms.isDm(ch)) return null;
    const mine = pets().filter(p => p.owner === me.id && !p.office);
    if (mine.length !== 1) return null;   // none, or more than one: no guessing which
    const pet = mine[0], n = atName(pet);
    if (n && new RegExp(`^\\s*((hey|hi|ok|okay|yo)[\\s,]+)?${n}\\b[\\s,:!?]`, 'i').test(t + ' ')) return pet;
    if (/\bmy\s+(ai|helper)\b/i.test(t) || ADDRESS_AI.test(t + ' ')) return pet;
    const last = store.readJSONL(`chat/${ch}.jsonl`, 4).filter(x => x && !x.deleted && !x.enc);
    const i = last.findIndex(x => msg && x.id === msg.id), prev = i > 0 ? last[i - 1] : null;   // the line right before this one
    if (prev && prev.by === pet.id && prev.replyTo && prev.replyTo.by === me.id && Date.now() - Date.parse(prev.at || prev.ts || 0) < SENSE_MS) return pet;
    return null;
  }

  function onPost(ch, me, text, msg) {
    if (!msg || msg.enc || !human(me)) return false;
    if (borrowedClaude(ch, me, text, msg)) return true;
    if (helperRequest(ch, me, text, msg)) return true;
    const pet = dmPet(ch, me) || (!RE.test(String(text || '')) && (petFor(text) || sensePet(ch, me, text, msg)));   // in your helper's DM, it answers everything
    if (!RE.test(String(text || '')) && !pet) return false;
    if (seen.has(msg.id)) return true; seen.add(msg.id); if (seen.size > 4000) seen.delete(seen.values().next().value);
    if (dms.isDm(ch) && !dms.canRead(ch, me)) return true;
    const now = Date.now(), list = (recent.get(me.id) || []).filter(t => now - t < 60_000);
    if (list.length >= PER_MIN || now - (busy.get(ch) || 0) < CH_GAP) {
      if (now - (warned.get(me.id) || 0) > 60_000) { warned.set(me.id, now); postChat(ch, 'flint', `@${String(me.name).split(/\s+/)[0]} that's a lot of questions at once. Ask me again in a minute.`, { ai: true, basic: true }); }
      return true;
    }
    list.push(now); recent.set(me.id, list); busy.set(ch, now);
    if (pet && dmPet(ch, me) && petCommand(ch, pet, me, String(text || '').trim())) return true;
    // sensed (no @): drop the "hey nova," / "my ai," opener so "nova, make the title gold" still reads as a request
    const said = pet && !dmPet(ch, me) && !String(text || '').includes('@')
      ? String(text || '').replace(new RegExp(`^\\s*((hey|hi|ok|okay|yo)[\\s,]+)?(${atName(pet) || '\\0'}|my\\s+(ai|helper)|ai|helper)\\b[\\s,:!?]*`, 'i'), '') || text : text;
    if (pet) { petAnswer(ch, pet, me, said, msg).catch(e => log('pet chat failed: ' + String(e && e.message || e).slice(0, 120))); return true; }
    answer(ch, me, text, msg).catch(e => { log('flint chat failed: ' + String(e && e.message || e).slice(0, 120)); typing(ch, true); });
    return true;
  }
  // Background understanding through the host's Claude (session links): a quiet question whose answer goes to onText, not
  // the chat. Used by the catalog to look at shared pictures. Returns false when the host's Claude isn't running.
  function describe({ system, prompt, onText }) {
    if (!hostReady()) return false;
    const id = 'tq' + Math.random().toString(36).slice(2, 10);
    thinking.set(id, { ch: '', pet: 'flint', flint: true, hosted: true, quiet: onText, at: Date.now(), system, prompt, owner: 'host' });
    setTimeout(() => thinking.delete(id), 180_000);
    return true;
  }
  return { onPost, local, pets, ownReply, ownPass, ownWorking, hostedQueue, hostedReply, hostReady, requestCard, describe, jobsQueue, jobReply, jobOf, TRY, SNAP };
};
