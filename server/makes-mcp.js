// Your own creations for AI helpers and MCP clients (super wave 6b, docs/TRIBE-AGENTS-SEAMLESS.md): the same tabs people
// get in the Design Studio. A creation lives on mine/<key>/<slug> (server/living.js), never main. Share it with the
// tribe, then ask to add it to the main app; the project's rule decides, as for every change.
'use strict';
module.exports = function makesMcp({ living, P }) {
  const text = t => ({ content: [{ type: 'text', text: typeof t === 'string' ? t : JSON.stringify(t, null, 2) }] });
  const fail = t => ({ content: [{ type: 'text', text: t }], isError: true });
  const S = (props, required = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
  const pid = () => P.current() || P.defaultId();
  const L = () => living();
  const wrap = fn => async (a, me) => { try { if (!L()) return fail('This tribe has no history yet.'); return text(await fn(a || {}, me)); } catch (e) { return fail(e.message); } };
  const ID = { type: 'string', description: 'The creation\'s id, like mine/scout-maya-ai/space-race (from my_creations).' };
  return {
    my_creations: { description: 'Your own creations in this project (tabs beside the tribe\'s app in the Design Studio), and the ones others shared with the tribe.',
      inputSchema: S({}), run: wrap((a, me) => L().makesState(pid(), me)) },
    creation_start: { description: 'Start a creation of your own: from "main" (a copy of the tribe\'s app to try a big idea) or "blank" (a fresh page). It never changes the main app.',
      inputSchema: S({ title: { type: 'string' }, from: { type: 'string', enum: ['main', 'blank'] } }, ['title']), run: wrap((a, me) => L().serial(pid(), () => L().makeCreate(pid(), me, a))) },
    creation_write: { description: 'Write one file in your creation (path relative to the project, text = the whole file; omit text to remove the file). Only the maker writes.',
      inputSchema: S({ id: ID, path: { type: 'string' }, text: { type: 'string' } }, ['id', 'path']), run: wrap((a, me) => L().makeWrite(pid(), me, String(a.id), a.path, a.text == null ? null : String(a.text))) },
    creation_share: { description: 'Share your creation with the tribe (shared: true) so they can open and play it, or keep it to yourself again (false).',
      inputSchema: S({ id: ID, shared: { type: 'boolean' } }, ['id']), run: wrap((a, me) => { const r = L().makeOf(pid(), String(a.id), me); if (!L().ownsMake(r, me)) throw new Error('Only its maker shares it.'); return L().makePatch(pid(), r.id, { shared: a.shared !== false }); }) },
    creation_ask_add: { description: 'Ask to add your creation\'s new and changed files to the main app. It becomes a change waiting for an OK; nothing is deleted from main.',
      inputSchema: S({ id: ID, message: { type: 'string' } }, ['id']), run: wrap((a, me) => L().makeAsk(pid(), me, String(a.id), a.message)) },
  };
};
