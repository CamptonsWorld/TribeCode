// The Test/UCPS behaviours, one switch each, per tribe (docs/TEST-TO-REAL-APP.md step 2).
// They used to hang on one server-wide switch, TRIBE_TEST_TRIBE ("this whole server is a session tribe"). Now each is a
// feature a tribe can have on its own, kept in <tribe>/.tribe/features.json as { on: { <id>: true|false } }.
//   - A session tribe (TRIBE_TEST_TRIBE=1: the UCPS link, the Test app, the cloud farm's session tribes) has every one on,
//     whatever the file says, so those keep working exactly as before.
//   - Any other tribe follows the file, and a feature it doesn't mention follows its default (on: true below). Step 3
//     turns the defaults on a few at a time, with a test each; a host can still turn any one off for their tribe.
// One process serves one tribe (server/index.js, and the farm starts one per tribe), so this module is set up once with
// the tribe's folder and other modules ask it with on(id).
// Public: init(dir), on(id), session(), list(), set(id, on), FEATURES.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const FEATURES = [
  { id: 'errorLog', label: 'Keep a short error log in the tribe folder', row: 10, on: true },
  { id: 'brain', label: 'A living brain (BRAIN.md) that the host\'s Claude keeps current', row: 5, on: true },
  { id: 'sessionMd', label: 'SESSION.md: what people asked for, in their words, for every AI', row: 5, on: true },
  { id: 'hostHelper', label: 'Flint answers as the host\'s own Claude when it is on', row: 4, on: true },
  // requestCards: a change request becomes a card with Claude's plan, and a friend can ask from the preview. The meeting rules
  // that came with it (only the host decides at once; a request closes in 30 minutes) stay with session tribes, because
  // every other tribe already has its own rule for who decides (server/groupstyle.js).
  { id: 'requestCards', label: 'Change requests as cards with Claude\'s plan', row: 7, on: true },
  { id: 'aiHelper', label: 'Everyone can bring their own AI helper', row: 3, on: true },
  { id: 'friendTools', label: 'Friends on a link can use the Work board, tasks, widgets and motion', row: 6, on: true },
  { id: 'look', label: 'The Test look: opens on Messages, tabs at the bottom on phones, the newcomer guide, your helper and the host panel', row: 1, on: true },
  { id: 'friendRoles', label: 'The host can make a friend a mod or admin', row: 8, on: true },
];
const IDS = new Set(FEATURES.map(f => f.id));
const DEFAULTS = Object.fromEntries(FEATURES.map(f => [f.id, !!f.on]));
// TRIBE_FEATURES_OFF=look,brain starts those off where the tribe's file doesn't say (a server that wants the classic look,
// and the tests of the classic screens). The file, which the host's own switches write, still wins.
for (const id of String(process.env.TRIBE_FEATURES_OFF || '').split(',').map(s => s.trim())) if (id in DEFAULTS) DEFAULTS[id] = false;

let file = null, db = { on: {} };
function load() {
  if (!file) return;
  try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); db = { on: j && j.on && typeof j.on === 'object' ? j.on : {} }; } catch { db = { on: {} }; }
}
function init(dir) { file = dir ? path.join(dir, '.tribe', 'features.json') : null; load(); return api; }
const session = () => !!process.env.TRIBE_TEST_TRIBE;
function on(id) {
  if (!IDS.has(id)) throw new Error(`unknown feature ${id}`);
  if (session()) return true;
  return typeof db.on[id] === 'boolean' ? db.on[id] : DEFAULTS[id];
}
function set(id, value) {
  if (!IDS.has(id)) throw Object.assign(new Error('unknown feature'), { status: 400 });
  db.on[id] = !!value;
  if (file) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(db, null, 2)); }
  return on(id);
}
const list = () => FEATURES.map(f => ({ id: f.id, label: f.label, on: on(f.id), forced: session() }));

const api = { init, on, session, list, set, FEATURES, DEFAULTS, _reset: () => { file = null; db = { on: {} }; } };
module.exports = api;
