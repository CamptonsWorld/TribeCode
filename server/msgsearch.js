// Message search on a tribe's computer: the index and its rules are app/ui/both/msgsearch.js, which a tribe that lives in a
// browser runs too (app/ui/soloserver.js). Here it reads the chat files.
'use strict';
const fs = require('node:fs');
const make = require('../app/ui/both/msgsearch.js');

module.exports = ({ store, ...o }) => {
  const file = ch => store.p('chat', ch + '.jsonl');
  return make({
    stamp: ch => { try { const s = fs.statSync(file(ch)); return s.size + ':' + s.mtimeMs; } catch { return ''; } },
    * messages(ch) {   // one line at a time: a long chat is never in memory twice
      let text = ''; try { text = fs.readFileSync(file(ch), 'utf8'); } catch {}
      for (const l of text.split('\n')) { if (!l) continue; let m; try { m = JSON.parse(l); } catch { continue; } yield m; }
    },
    ...o,
  });
};
