// The messages assembler (docs/MESSAGES-ASSEMBLER.md): every channel and the host's own private messages in one
// Markdown file; other people's private messages (and a friend's chat with their own helper) left out.
// Usage: node app/test/all_messages_test.js
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..');
const { assemble } = require(path.join(ROOT, 'scripts', 'all-messages.js'));

const app = fs.mkdtempSync(path.join(os.tmpdir(), 'allmsgs-'));
const T = path.join(app, '.tribecode-session');
fs.mkdirSync(path.join(T, '.tribe'), { recursive: true }); fs.mkdirSync(path.join(T, 'chat', 'media'), { recursive: true });
const W = (f, v) => fs.writeFileSync(path.join(T, f), typeof v === 'string' ? v : JSON.stringify(v));
const L = (f, ms) => W(f, ms.map(m => JSON.stringify(m)).join('\n') + '\n');

W('.tribe/members.json', [
  { id: 'campton-4TgX', name: 'Campton', role: 'host' },
  { id: 'agent-campton-sYRu', name: 'Claude', role: 'agent', owner: 'campton-4TgX' },
  { id: 'jen-C5Cn', name: 'Jen', role: 'builder' },
  { id: 'zippy-Kw6x', name: 'Zippy', role: 'builder' },
  { id: 'nova-ED06', name: 'Nova', role: 'agent', owner: 'jen-C5Cn' },
]);
W('host.json', { port: 1, hostId: 'campton-4TgX', hostToken: 'SECRET-TOKEN-xyz' });
W('.tribe/projects.json', [{ id: 'my-tribe', name: 'UCPS Theater', channel: 'general' }]);
W('.tribe/channels.json', { list: [{ id: 'c-abc12345', project: 'my-tribe', name: 'props' }] });
L('chat/general.jsonl', [
  { id: '1', at: '2026-12-06T18:00:00Z', by: 'campton-4TgX', text: 'Curtain up at seven' },
  { id: '2', at: '2026-12-06T18:01:00Z', by: 'jen-C5Cn', text: '# not a heading', replyTo: { id: '1', by: 'campton-4TgX', text: 'Curtain up at seven' } },
  { id: '3', at: '2026-12-06T18:02:00Z', by: 'nova-ED06', ai: true, via: "Jen's brain, on the host's computer", text: 'Hello all', images: [{ file: 'a.jpg', mime: 'image/jpeg', kind: 'image' }] },
]);
L('chat/c-abc12345.jsonl', [{ id: '4', at: '2026-12-06T19:00:00Z', by: 'zippy-Kw6x', text: 'We need a ladder' }]);
L('chat/dm-campton-4TgX-jen-C5Cn.jsonl', [
  { id: '5', at: '2026-12-06T19:10:00Z', by: 'jen-C5Cn', text: 'Can you send the script?' },
  { id: '6', at: '2026-12-06T19:11:00Z', by: 'campton-4TgX', enc: { v: 1 } },
]);
L('chat/' + 'dm-' + ['agent-campton-sYRu', 'campton-4TgX'].sort().join('-') + '.jsonl', [{ id: '7', at: '2026-12-06T19:20:00Z', by: 'agent-campton-sYRu', ai: true, text: 'Saved your notes' }]);
L('chat/' + 'dm-' + ['jen-C5Cn', 'zippy-Kw6x'].sort().join('-') + '.jsonl', [{ id: '8', at: '2026-12-06T19:30:00Z', by: 'zippy-Kw6x', text: 'SECRET between friends' }]);
L('chat/' + 'dm-' + ['jen-C5Cn', 'nova-ED06'].sort().join('-') + '.jsonl', [{ id: '9', at: '2026-12-06T19:40:00Z', by: 'jen-C5Cn', text: 'SECRET to my helper' }]);
L('chat/' + 'dm-' + ['agent-campton-sYRu', 'zippy-Kw6x'].sort().join('-') + '.jsonl', [{ id: '10', at: '2026-12-06T19:50:00Z', by: 'zippy-Kw6x', text: 'SECRET to your helper' }]);

const r = assemble(app);
const t = r.text;
assert.equal(r.channels, 2); assert.equal(r.dms, 2); assert.equal(r.leftOut, 3); assert.equal(r.total, 7);
assert.match(t, /^# All messages: UCPS Theater/);
assert.match(t, /## #general\n/); assert.match(t, /## #props\n/);
assert.ok(t.indexOf('## #general') < t.indexOf('## #props'), 'general first');
assert.match(t, /## Private: you and Claude/); assert.match(t, /## Private: you and Jen/);
assert.match(t, /Curtain up at seven/); assert.match(t, /We need a ladder/); assert.match(t, /Can you send the script\?/); assert.match(t, /Saved your notes/);
assert.match(t, /> Replying to Campton: Curtain up at seven/);
assert.match(t, /\\# not a heading/);
assert.match(t, /\*\*Nova\*\* \(AI\) · .* · Jen's brain/);
assert.match(t, /Picture: chat\/media\/a\.jpg/);
assert.match(t, /a private message, sealed/);
assert.doesNotMatch(t, /SECRET/);
assert.match(t, /Other people's private messages are left out \(3 conversations\)/);
assert.match(t, /offline/);

// the command line writes the file next to the app folder by default, or where --out says
const out = path.join(app, 'out', 'All messages.md'); fs.mkdirSync(path.dirname(out));
const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'all-messages.js'), app, '--out', out], { encoding: 'utf8' });
assert.equal(run.status, 0, run.stdout + run.stderr);
assert.match(run.stdout, /Saved 7 messages/); assert.match(run.stdout, /Left out 3/);
assert.equal(fs.readFileSync(out, 'utf8').includes('SECRET'), false);
// no host found: a plain message, not a crash
const bad = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'all-messages.js'), os.tmpdir()], { encoding: 'utf8' });
assert.equal(bad.status, 1); assert.match(bad.stdout, /No tribe found/);

fs.rmSync(app, { recursive: true, force: true });
console.log('all_messages_test: ok');
