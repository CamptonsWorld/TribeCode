// Going back to a restore point (docs/RESTORE-POINTS.md): the last step, run by server/farm.js as the tribe's own user,
// never as the farm, because a tribe's folder can hold shortcuts (symlinks) that lead out of it.
// The folder from the restore point is in place and the newest one is inside it as .before. People and their sign-ins
// stay as they are today: somebody who was removed since doesn't get back in, somebody who joined since isn't put out.
// Usage: node server/goback.js <tribe folder> <the restore point's time, ms> <member id of who asked>
'use strict';
const fs = require('node:fs'), path = require('node:path');

const KEEP = ['members.json', 'former-members.json', 'invites.json', 'friend-invites.json', 'devices.json', 'device-keys.json', 'identities.json',
  'accounts.json', 'auth.json', 'auth3.json', 'oauth.json', 'claude-oauth.json', 'github.json', 'github-collab.json', 'secrets', 'applink-secret', 'preview-secret', 'vapid.json',
  'perms.json', 'moderation.json', 'privacy.json', 'deletions.json', 'usersettings', 'profiles.json', 'profiles-private.json',
  'tribelink.json', 'relay.json', 'premium.json', 'stripe.json'];

function finish(dir, to, by) {
  const before = path.join(dir, '.before'), was = path.join(before, '.tribe'), now = path.join(dir, '.tribe');
  if (!fs.existsSync(path.join(was, 'members.json'))) throw new Error('the newest copy has no people in it');
  for (const f of KEEP) {
    fs.rmSync(path.join(now, f), { recursive: true, force: true });
    if (fs.lstatSync(path.join(was, f), { throwIfNoEntry: false })) fs.cpSync(path.join(was, f), path.join(now, f), { recursive: true, verbatimSymlinks: true });
  }
  let last = {}; try { last = JSON.parse(fs.readFileSync(path.join(was, 'wentback.json'), 'utf8')) || {}; } catch {}
  fs.writeFileSync(path.join(now, 'wentback.json'), JSON.stringify({ era: (Number(last.era) || 0) + 1, at: Date.now(), to: Number(to), by: String(by || ''), said: false }));
}

if (require.main === module) { try { finish(process.argv[2], process.argv[3], process.argv[4]); } catch (e) { console.error(e.message); process.exit(1); } }
module.exports = { KEEP, finish };
