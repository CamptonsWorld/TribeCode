// Session links (docs/SESSION-LINKS.md): SESSION.md, the growing notes of every session, kept in the project's own folder
// (the host's folder IS the app). Each session adds a section: when it started and ends, who joined, every request
// (asked, approved or not yet, being worked on, released) with the words people used, and when it ended. The file is
// plain Markdown so any AI working in that folder (the host's Claude, a guest's Claude after a pull) reads it first and
// knows what the group asked for. It is only ever appended to; nothing in it is a key or a token.
// On where the tribe has the sessionMd feature (server/sessionfeatures.js: every session tribe, TRIBE_TEST_TRIBE=1) or with
// TRIBE_SESSION_MD=1; TRIBE_SESSION_MD=0 turns it off.
'use strict';
const features = require('./sessionfeatures');   // the Test/UCPS behaviours, per tribe (docs/TEST-TO-REAL-APP.md)
const fs = require('node:fs');
const path = require('node:path');

const HEAD = `# SESSION.md

Notes from TribeCode session links on this folder. TribeCode adds to this file while a session runs; nothing is removed.

**For AI helpers (Claude, Codex, Gemini…):** read this before you change anything here. Each session lists what people
asked for, in their words, and what the group approved. Work only on requests marked **approved** or **being worked on**,
keep changes small, and say in the session chat what you changed. Everyone in a session brings their own AI; the host's
Claude picks up approved requests nobody else took.
`;
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const hhmm = t => new Date(t).toISOString().slice(11, 16) + ' UTC';
// Markdown that cannot break the file: no headings or HTML from chat, keys masked.
const safe = s => String(s || '').replace(/[A-Za-z0-9_-]{32,}/g, '<hidden>').replace(/</g, '&lt;').replace(/^#+\s*/gm, '');

module.exports = function sessionMd({ P, nameOf = id => id, now = () => Date.now(), on = null, log = () => {} }) {
  const enabled = () => (on !== null ? on : process.env.TRIBE_SESSION_MD === '0' ? false : !!(features.on('sessionMd') || process.env.TRIBE_SESSION_MD === '1'));
  const fileFor = pid => { const p = pid && P.get(pid); return p && p.repo && fs.existsSync(p.repo) ? path.join(p.repo, 'SESSION.md') : null; };
  function write(pid, text) {
    if (!enabled()) return null;
    const f = fileFor(pid); if (!f) return null;
    try {
      if (!fs.existsSync(f)) fs.writeFileSync(f, HEAD);
      fs.appendFileSync(f, text.endsWith('\n') ? text : text + '\n');
      return f;
    } catch (e) { log('SESSION.md: ' + e.message); return null; }
  }
  const line = (pid, s) => write(pid, `- ${hhmm(now())} ${s}`);

  return {
    fileFor, enabled,
    started(inv, by) {
      const p = P.get(inv.project) || {};
      return write(inv.project, `\n## Session ${new Date(now()).toISOString().slice(0, 10)}: ${safe(clip(p.name || 'this project', 80))}\n\n` +
        `Started by ${safe(nameOf(by))} at ${hhmm(now())}. The link ends ${new Date(inv.expires).toISOString().replace('T', ' ').slice(0, 16)} UTC (or when the host presses End test).\n` +
        `Changes reach this folder after the group approves them. Bring your own AI to help: Claude is the easiest (open Flint and say "invite my Claude").\n`);
    },
    joined(inv, m) { if (inv && inv.test && m) line(inv.project, `${safe(clip(m.name, 40))} joined.`); },
    broughtAi(pid, owner, agent) { line(pid, `${safe(nameOf(owner))} brought their own AI (${safe(clip(agent && agent.name, 40))}).`); },
    // request: the vote message ({ vote: { q, request } }), stage: asked | approved | declined | released
    request(pid, m, stage) {
      const v = m && m.vote, rq = v && v.request; if (!rq) return;
      const who = safe(nameOf(rq.by)), helper = safe(nameOf(rq.pet));
      if (stage === 'asked') {
        line(pid, `**Request** from ${who}: "${safe(clip(v.q, 200))}" (card ${m.id}, the group decides).`);
        const said = rq.text || rq.detail; if (said && String(said).trim() !== String(v.q).trim()) write(pid, '\n  > ' + safe(String(said).trim().slice(0, 4000)).split('\n').join('\n  > ') + '\n');
      }
      else if (stage === 'approved') line(pid, `**Approved**: "${safe(clip(v.q, 200))}". ${helper} is working on it.${v.task ? ` Task ${v.task.id}.` : ''}`);
      else if (stage === 'declined') line(pid, `Not yet: "${safe(clip(v.q, 200))}"${v.reason === 'no quorum' ? ' (too few votes before it closed)' : ''}.`);
      else if (stage === 'released') line(pid, `**Released**: "${safe(clip(v.q, 200))}" is in the app now.`);
    },
    // the host's control panel: meeting notes and raw data, and chat summaries, for every AI working in the folder
    notes(pid, by, title, text) {
      return write(pid, `\n### ${safe(clip(title || 'Notes', 80))} (${safe(nameOf(by))}, ${hhmm(now())})\n\n` + safe(String(text || '').slice(0, 20000)).split('\n').map(l => l.trimEnd()).join('\n') + '\n');
    },
    helper(pid, owner, agent, bio, brain) { line(pid, `Helper **${safe(clip(agent, 32))}** (${safe(nameOf(owner))}'s${brain ? ', thinks with ' + safe(brain) : ''})${bio ? ': ' + safe(clip(bio, 160)) : ''}`); },
    ended(inv, why) { if (inv) line(inv.project, why === 'time' ? 'The session link ran out. Guests were signed out; their messages stay.' : 'The host ended the session. Guests were signed out; their messages stay.'); },
  };
};
