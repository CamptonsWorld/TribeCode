#!/usr/bin/env node
// Gather every conversation the host can read into one Markdown file (docs/MESSAGES-ASSEMBLER.md).
//
//   node scripts/all-messages.js "<app folder or tribe folder>" [--out "<file>"] [--me <member id>]
//
// Reads the chat files directly (works with the server off, read-only). Keeps every channel, and the direct messages
// the host is in (with friends, and with the host's own AI helpers). Leaves out everyone else's direct messages.
// Never reads tokens or keys. Plain Node, no dependencies.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

function readJSON(f, d) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } }
function readJSONL(f) {
  let t = ''; try { t = fs.readFileSync(f, 'utf8'); } catch { return []; }
  const out = [];
  for (const l of t.split(/\r?\n/)) { if (!l.trim()) continue; try { const m = JSON.parse(l); if (m && typeof m === 'object') out.push(m); } catch {} }
  return out;
}

// The tribe folder: the folder itself if it has chat/, else <app>\.tribecode-session.
function tribeDir(dir) {
  for (const d of [dir, path.join(dir, '.tribecode-session')]) if (fs.existsSync(path.join(d, 'chat')) && fs.existsSync(path.join(d, '.tribe'))) return d;
  return null;
}

function assemble(dir, opts = {}) {
  const T = tribeDir(dir); if (!T) throw new Error(`No tribe found in ${dir}`);
  const membersRaw = readJSON(path.join(T, '.tribe', 'members.json'), []);
  const members = Array.isArray(membersRaw) ? membersRaw : Array.isArray(membersRaw.members) ? membersRaw.members : Object.values(membersRaw || {});
  const byId = new Map(members.filter(m => m && m.id).map(m => [m.id, m]));
  const host = readJSON(path.join(T, 'host.json'), {}) || {};
  const me = opts.me || host.hostId || (members.find(m => m.role === 'host') || {}).id;
  if (!me || !byId.has(me)) throw new Error('Could not tell whose tribe this is (pass --me <member id>)');
  const nameOf = id => id === 'tribecode' || id === 'flint' ? 'Flint' : (byId.get(id) || {}).name || 'Someone who left';

  // Channel names: each project's #general, then created channels.
  const projects = readJSON(path.join(T, '.tribe', 'projects.json'), []) || [];
  const reg = readJSON(path.join(T, '.tribe', 'channels.json'), {}) || {};
  const label = new Map(); const order = [];
  const multi = Array.isArray(projects) && projects.length > 1;
  for (const p of Array.isArray(projects) ? projects : []) { const f = p.channel || 'general'; if (!label.has(f)) { label.set(f, '#general' + (multi ? ` (${p.name})` : '')); order.push(f); } }
  for (const c of Array.isArray(reg.list) ? reg.list : []) { if (!c || !c.id || label.has(c.id)) continue; const p = (Array.isArray(projects) ? projects : []).find(x => x.id === c.project); label.set(c.id, '#' + (c.name || c.id) + (c.archived ? ' (archived)' : '') + (multi && p ? ` (${p.name})` : '')); order.push(c.id); }

  // A DM file's two members, matched against real ids (ids can contain '-'), as in server/dm.js.
  const ids = [...byId.keys()];
  const pair = ch => { for (const a of ids) { if (!ch.startsWith(`dm-${a}-`)) continue; const b = ch.slice(4 + a.length); if (b !== a && byId.has(b) && 'dm-' + [a, b].sort().join('-') === ch) return [a, b]; } return null; };
  const mine = p => {
    if (!p || !p.includes(me)) return false;
    const other = byId.get(p[0] === me ? p[1] : p[0]);
    return !(other.role === 'agent' && other.owner !== me);
  };

  const files = fs.readdirSync(path.join(T, 'chat')).filter(f => f.endsWith('.jsonl')).map(f => f.slice(0, -6));
  const channels = [], dms = []; let leftOut = 0;
  for (const f of files) {
    if (f.startsWith('dm-')) { const p = pair(f); if (mine(p)) dms.push({ f, other: p[0] === me ? p[1] : p[0] }); else leftOut++; continue; }
    if (!label.has(f)) { label.set(f, '#' + f); order.push(f); }
    channels.push(f);
  }
  channels.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  dms.sort((a, b) => nameOf(a.other).localeCompare(nameOf(b.other)));

  const pad = n => String(n).padStart(2, '0');
  const day = d => d.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const time = d => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const quote = s => String(s).split(/\r?\n/).map(l => l.replace(/^(#{1,6}\s|>)/, '\\$1')).join('  \n');   // keep a message's own # or > from turning into a heading or quote

  let total = 0;
  function section(title, msgs) {
    msgs = msgs.filter(m => m.at && (m.text || m.images || m.media || m.enc)).sort((a, b) => String(a.at).localeCompare(String(b.at)));
    const out = [`## ${title}`, ''];
    if (!msgs.length) return out.concat(['_No messages yet._', '']);
    let lastDay = '';
    for (const m of msgs) {
      const d = new Date(m.at); const dk = isNaN(d) ? '' : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      if (dk && dk !== lastDay) { out.push(`### ${day(d)}`, ''); lastDay = dk; }
      const who = byId.get(m.by); const ai = m.ai || (who && who.role === 'agent');
      let head = `**${nameOf(m.by)}**${ai ? ' (AI)' : ''} · ${isNaN(d) ? m.at : time(d)}`;
      if (m.via) head += ` · ${clip(m.via, 80)}`;
      out.push(head);
      if (m.replyTo && m.replyTo.by) out.push(`> Replying to ${nameOf(m.replyTo.by)}: ${clip(m.replyTo.text, 120)}`, '');
      if (m.enc && !m.text) out.push('_(a private message, sealed; it can\'t be read on this computer)_');
      else if (m.text) out.push(quote(m.text));
      const pics = [].concat(Array.isArray(m.images) ? m.images : [], m.media ? [m.media] : []).filter(x => x && x.file);
      for (const p of pics) out.push(`- ${p.kind === 'image' || /^image\//.test(p.mime || '') ? 'Picture' : 'File'}: chat/media/${path.basename(String(p.file))}`);
      out.push('');
      total++;
    }
    return out;
  }

  const body = [];
  for (const f of channels) body.push(...section(label.get(f), readJSONL(path.join(T, 'chat', f + '.jsonl'))));
  for (const d of dms) body.push(...section(`Private: you and ${nameOf(d.other)}`, readJSONL(path.join(T, 'chat', d.f + '.jsonl'))));

  const now = opts.now || new Date();
  const name = (Array.isArray(projects) && projects[0] && projects[0].name) || path.basename(path.dirname(T)) || 'tribe';
  const head = [
    `# All messages: ${name}`, '',
    `Gathered ${day(now)} at ${time(now)} for ${nameOf(me)}. ${total} message${total === 1 ? '' : 's'} in ${channels.length} channel${channels.length === 1 ? '' : 's'} and ${dms.length} private conversation${dms.length === 1 ? '' : 's'}.`, '',
    '**What\'s in here**', '',
    '- Every channel, and the private messages you are in (with friends and with your own AI helpers).',
    `- Other people's private messages are left out${leftOut ? ` (${leftOut} conversation${leftOut === 1 ? '' : 's'})` : ''}.`,
    '- Not here: messages a friend wrote while their device was offline. They wait on that friend\'s device for the old link and never reached this computer. Call captions and meeting notes are not included either.',
    `- Pictures and files are listed by name. They are in ${opts.outDir ? path.relative(opts.outDir, path.join(T, 'chat', 'media')) || '.' : path.join(T, 'chat', 'media')}.`, '',
    '---', '',
  ];
  return { text: head.concat(body).join('\n').replace(/\n{3,}/g, '\n\n'), total, channels: channels.length, dms: dms.length, leftOut };
}

module.exports = { assemble };

if (require.main === module) {
  const a = process.argv.slice(2);
  const flag = k => { const i = a.indexOf(k); if (i < 0) return null; const v = a[i + 1]; a.splice(i, 2); return v; };
  const out = flag('--out'), me = flag('--me');
  const dir = a[0];
  if (!dir) { console.log('Usage: node scripts/all-messages.js "<app or tribe folder>" [--out "<file>"] [--me <member id>]'); process.exit(1); }
  try {
    const file = path.resolve(out || path.join(dir, 'All messages.md'));
    const r = assemble(path.resolve(dir), { me, outDir: path.dirname(file) });
    fs.writeFileSync(file, r.text);
    const n = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
    console.log(`  Saved ${n(r.total, 'message')} from ${n(r.channels, 'channel')} and ${n(r.dms, 'private conversation')}.`);
    if (r.leftOut) console.log(`  Left out ${r.leftOut} private conversation${r.leftOut === 1 ? '' : 's'} between other people.`);
    console.log(`  File: ${file}`);
  } catch (e) { console.log('  ' + e.message); process.exit(1); }
}
