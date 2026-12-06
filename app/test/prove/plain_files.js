// PROMISE: Your files are yours. Plain files in one folder on your computer, in formats any program reads.
// A tribe is made and used. Then every file in its folder is opened with nothing but Node's file reader: each one must be
// readable text, every .json must parse, every .jsonl line must parse, and the words that were typed must be findable in
// the folder with a plain search. No database, no format only TribeCode can read.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { startServer, walk } = require('./lib.js');

(async () => {
  const s = await startServer();
  try {
    const boot = await s.api()('/bootstrap', 'POST', { name: 'Prover' });
    const api = s.api(boot.token);
    await api('/chat/general', 'POST', { text: 'a sentence only the proof would write: marmalade lighthouse' });
    await api('/tasks', 'POST', { title: 'Paint the marmalade lighthouse' });
    const files = walk(s.tribe);
    assert.ok(files.length > 5, 'the tribe is a folder of files');
    let foundChat = false, foundTask = false;
    for (const f of files) {
      const buf = fs.readFileSync(path.join(s.tribe, f));
      const text = buf.toString('utf8');
      assert.ok(!text.includes('�') && !buf.includes(0), f + ' is plain text');
      if (f.endsWith('.json')) JSON.parse(text);
      if (f.endsWith('.jsonl')) for (const line of text.split('\n').filter(Boolean)) JSON.parse(line);
      if (/^chat\//.test(f) && text.includes('marmalade lighthouse')) foundChat = true;
      if (/^tasks\//.test(f) && text.includes('Paint the marmalade lighthouse')) foundTask = true;
    }
    assert.ok(foundChat, 'the message is in a plain file under chat/');
    assert.ok(foundTask, 'the task is in a plain file under tasks/');
    // and you can take all of your own things with you in one go
    const mine = await api('/me/export');
    assert.equal(mine.status, 200); assert.ok(mine.files && Object.keys(mine.files).length, 'one request gives you your own data');
    console.log(`ok: ${files.length} files, all plain text, all readable without TribeCode`);
  } finally { await s.stop(); }
})().catch(e => { console.error(e.message || e); process.exit(1); });
