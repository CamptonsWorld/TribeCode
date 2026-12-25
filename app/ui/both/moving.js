// What a project takes along when it moves or is saved in a file, beside its tasks, pages and chat: bugs and decisions, the
// rest of the Work board, ideas, dates, reminders, check-ins and what agents were asked for. Each part packs its own things and
// takes them in again: pack(me) and bring(was, me, h) in lanes.js, plan.js and so on. This file goes round them, and lends
// them a hand (h) with what all of them need.
//   pack(parts, me, { own })     -> { bugs: [...], lanes: {...} }   only what has something in it; own: also what is yours alone
//   bring(parts, me, work, h)    -> { bugs: 2, lanes: 5 }           how many things each part took
//   hand(seed, keep, taken)      -> h, see below
//   beside(m, me, nameOf)        -> what a message has beside its words and its files: what it answers, a vote, your reactions
//   around(m, me, h, vote)       -> the same, taken in
//   ask(x, me, h)                -> something an agent was asked for
// What comes in is data from somewhere else (a file somebody sent, another tribe). A part takes the fields it knows, checked and
// cut to length, and drops the rest. What is there already under the same name stays as it is and still counts: a move that broke
// off is simply asked for again.
// On a tribe's computer: server/soloimport.js and server/tribecopy.js. In a browser: app/ui/soloserver.js.
(function (root, make) { const api = make(); if (typeof module === 'object' && module.exports) module.exports = api; else (root.TribeBoth = root.TribeBoth || {}).moving = api; })(typeof self !== 'undefined' ? self : this, function () {
'use strict';
const PARTS = ['bugs', 'lanes', 'suggest', 'site', 'plan', 'sched', 'rituals', 'asks'], YOURS = ['sched'];
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const clip = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
const count = v => (Array.isArray(v) ? v.length : obj(v) ? Object.values(v).reduce((n, x) => n + (Array.isArray(x) ? x.length : obj(x) ? Object.keys(x).length : x ? 1 : 0), 0) : 0);

// 53 bits of a text, as eleven letters and digits
function short(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).padStart(11, '0');
}

// seed: this one time, for this project. keep: it moves, so everything keeps its name. taken(id): another project here has
// something of that name; it stays as it is, whoever sends this.
function hand(seed, keep = false, taken = () => false) {
  const given = new Map(), make = (old, n) => ((/^[a-z]{1,2}-/.exec(old) || [''])[0]) + short(`${seed}/${old}${n ? '/' + n : ''}`);
  const name = old => { let to = keep ? old : make(old, 0); for (let n = 1; taken(to); n++) to = make(old, n); return to; };
  const h = {
    // The name a thing gets here ('' for none). A copy may be opened beside the original, or twice, so there it is a new one: the
    // kind stays ("t-", "b-"), and the same old name always gives the same new one. So a bug finds its task and a decision its
    // message, also when they come in different parts.
    id: old => { if (typeof old !== 'string' || !/^[\w-]{3,64}$/.test(old)) return ''; if (!given.has(old)) given.set(old, name(old)); return given.get(old); },
    at: v => { const t = Date.parse(v), now = Date.now(); return new Date(t > 0 && t < now ? t : now).toISOString(); },   // when something was: never later than now
    when: v => { const t = Date.parse(v); return t > 0 && t < 253402300800000 ? new Date(t).toISOString() : null; },   // when something will be
    text: (v, n) => String(v == null ? '' : v).slice(0, n).replace(/\[chat:[\w-]+\/([\w-]+)\]/g, (all, id) => (h.id(id) ? `[chat:general/${h.id(id)}]` : all)),   // with its links to messages
    list: (v, n) => (Array.isArray(v) ? v : []).filter(obj).slice(-n),
    entries: (v, n) => Object.entries(obj(v) || {}).filter(([k]) => !(k in {})).slice(-n),   // no name that means something to JavaScript itself
    one: (v, list, other) => (list.includes(v) ? v : other),
    num: (v, max) => Math.max(0, Math.min(Math.round(Number(v) || 0), max)),
  };
  return h;
}

function pack(parts, me, { own = false } = {}) {
  const out = {};
  for (const k of PARTS) { const p = parts[k]; if (!p || (YOURS.includes(k) && !own)) continue; const v = p.pack(me); if (count(v)) out[k] = v; }
  return out;
}
function bring(parts, me, work, h, log = () => {}) {
  const got = {};
  for (const k of PARTS) if (parts[k] && obj(work) && work[k]) try { got[k] = parts[k].bring(work[k], me, h) || 0; } catch (e) { log(`moving ${k}: ${e.stack || e}`); got[k] = 0; }
  return got;
}

// What somebody else wrote has their name in it: the people of a tribe don't move with it. vote: only your own ballot goes.
function beside(m, me, nameOf) {
  const out = m.id ? { id: m.id } : {}, by = x => (x === me.id ? 'me' : x === 'flint' || x === 'tribecode' ? x : ''), to = obj(m.replyTo), from = obj(m.fwd), v = obj(m.vote);
  if (to) out.replyTo = { id: to.id, by: by(to.by), text: by(to.by) ? to.text : `${nameOf(to.by)}: ${to.text}` };
  if (from) out.fwd = { by: by(from.by), from: from.from, at: from.at };
  for (const k of ['edited', 'voteResult', 'ritual', 'meeting']) if (m[k]) out[k] = m[k];
  const mine = Object.entries(obj(m.reactions) || {}).filter(([, l]) => Array.isArray(l) && l.includes(me.id)).map(([e]) => e); if (mine.length) out.reactions = mine;
  if (v) { const { eligible, seen, request, closedBy, ballots, ...rest } = v; out.vote = { ...rest, ballots: obj(ballots) && ballots[me.id] ? { me: ballots[me.id] } : {} }; }
  return out;
}

const EMOJI = /^[\p{Extended_Pictographic}\p{Emoji_Component}\u200d\ufe0f]{1,16}$/u;
// vote(v, me, h): votes.js bring
function around(m, me, h, vote) {
  const out = {}, by = x => (x === 'me' ? me.id : x === 'flint' ? x : 'tribecode'), to = obj(m.replyTo), from = obj(m.fwd), mt = obj(m.meeting), v = obj(m.vote) && vote ? vote(m.vote, me, h) : null;
  if (to && h.id(to.id)) out.replyTo = { id: h.id(to.id), by: by(to.by), text: clip((to.byName ? `${clip(to.byName, 32)}: ` : '') + clip(to.text, 160), 160) };
  if (from) out.fwd = { by: by(from.by), from: clip(from.from, 60), at: h.at(from.at) };
  if (m.edited) out.edited = h.at(m.edited);
  for (const k of ['voteResult', 'ritual']) if (m[k] && h.id(m[k])) out[k] = h.id(m[k]);
  if (mt && h.id(mt.id)) out.meeting = { id: h.id(mt.id), title: clip(mt.title, 160), start: h.when(mt.start) };
  const mine = (Array.isArray(m.reactions) ? m.reactions : []).filter(e => typeof e === 'string' && EMOJI.test(e)).slice(0, 20);
  if (mine.length) out.reactions = Object.fromEntries(mine.map(e => [e, [me.id]]));
  if (v) out.vote = v;
  return out;
}

function ask(x, me, h) {
  const title = clip(x.title, 160), status = h.one(x.status, ['open', 'taken', 'done'], 'open'); if (!title || !h.id(x.id)) return null;
  return { id: h.id(x.id), ask: true, title, context: h.text(x.context, 6000) || title, from: me.id, to: null, task: x.task ? h.id(x.task) || null : null, status, created: h.at(x.created),
    ...(status === 'open' ? {} : { takenBy: me.id, takenAt: h.at(x.takenAt) }), ...(status === 'done' ? { doneAt: h.at(x.doneAt) } : {}) };
}

return { pack, bring, hand, beside, around, ask, count, obj };
});
