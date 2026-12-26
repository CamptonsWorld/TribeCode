// The approval board on a tribe's computer: what a proposal goes through is app/ui/both/board.js, which a tribe that lives in a
// browser runs too (app/ui/soloserver.js). Here it gets VISION.md as a file, the notification hub, and git: a released
// milestone is tagged in the project's repository and the tag is pushed.
'use strict';
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const make = require('../app/ui/both/board.js');

const git = (args, cwd) => new Promise((res, rej) => execFile('git', args, { cwd, timeout: 60_000, windowsHide: true }, (e, out, err) => (e ? rej(new Error((err || e.message).trim())) : res(out.trim()))));

module.exports = ({ repo, ...o }) => {
  const repoPath = () => (typeof repo === 'function' ? repo() : repo);   // the current project's repo (server/projects.js)
  async function tag(version, title) {
    const rp = repoPath(); if (!rp || !fs.existsSync(path.join(rp, '.git'))) return null;
    await git(['tag', '-a', version, '-m', `${version}: ${title}`], rp);
    try { await git(['push', 'origin', version], rp); return { tagged: true, pushed: true }; }
    catch (e) { return { tagged: true, note: 'Tagged locally; push failed: ' + e.message.split('\n')[0] }; }
  }
  return make({ bus: require('./bus'), hasRepo: () => !!repoPath(), tag, writeVision: text => fs.writeFileSync(o.store.p('VISION.md'), text), ...o });
};
