// Review copies (docs/REVIEW-COPIES.md): a safe copy of the tribe's app at its own link, played side by side with the
// live one, that goes live only when every member gives it a thumbs-up.
//
// A review copy is a creation (server/living.js "makes", mine/<key>/<slug>): it never touches main or the working files,
// and its preview is its own files at its own signed link (server/preview.js). This module adds the review on top:
//   ready     its maker (or the maker's AI helper) puts it up for review: it is shared with the tribe, a chat line and a
//             notification go to everyone who decides.
//   vote      each person who can see the project (not spectators, not AI helpers, not guests whose pass ran out) gives a
//             thumbs-up or a "not yet" with a note. A vote is for the exact version they looked at: any change to the copy
//             after that clears it, so nobody approves something they never saw.
//   promote   the moment the last person says yes, the copy is merged into the live app as one version ("Everyone said yes:
//             Jen, Dani, Campton"). Unanimity is stronger than any rule, so the project's main-version rule is not asked
//             again. Live files changed since the copy was made are kept unless the copy changed the same lines; then
//             nothing changes and the copy says it needs its maker to bring in the latest first.
//   refresh   its maker brings the live app's latest into the copy (a merge on the copy's own line, never the live files).
//   withdraw  its maker takes it back out of review (the copy stays, shared or not as before).
//
// HTTP (members who can see the project):
//   GET  /api/projects/:pid/reviews                          { copies: [...], deciders: [...], me }
//   POST /api/projects/:pid/reviews                          { title, id? } -> a new copy of the live app (or an existing creation by id)
//   POST /api/projects/:pid/reviews/:key/:slug/ready         { note? } its maker
//   POST /api/projects/:pid/reviews/:key/:slug/vote          { vote: 'up' | 'down', note? } a person who decides
//   POST /api/projects/:pid/reviews/:key/:slug/promote       anyone who decides, once everyone said yes (after a conflict was fixed)
//   POST /api/projects/:pid/reviews/:key/:slug/refresh       its maker
//   POST /api/projects/:pid/reviews/:key/:slug/withdraw      its maker
// The review lives on the creation's own record (.tribe/living/makes-<pid>.json, field `review`).
'use strict';
const { run } = require('./gitutil');

const fail = (status, msg) => Object.assign(new Error(msg), { status });
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

module.exports = function reviews({ P, versions, living, getMembers, postChat = () => {}, bus = null, broadcast = () => {}, sync = () => null, perms = null, log = () => {} }) {
  const L = () => living();
  const member = id => getMembers().find(m => m.id === id) || null;
  const first = n => String(n || '').split(/\s+/)[0] || 'someone';
  const inP = (pid, fn) => (P.inProject ? P.inProject(pid, fn) : fn());
  const tell = pid => { try { broadcast({ type: 'reviews', project: pid }); broadcast({ type: 'living', project: pid }); } catch {} };
  const say = (pid, text) => { try { inP(pid, () => postChat('general', 'tribecode', text)); } catch (e) { log('reviews chat: ' + e.message); } };

  // ---------- who decides: every person in the project ----------
  const live = m => !!m && !m.removed && !(m.guestUntil && Date.parse(m.guestUntil) <= Date.now());
  const decides = (m, pid) => live(m) && m.role !== 'agent' && m.role !== 'spectator' && (!P.canSee || P.canSee(m, pid));
  const deciders = pid => getMembers().filter(m => decides(m, pid));

  // ---------- git ----------
  const where = pid => versions.where(pid, { plain: true });
  async function git(w, args, { env = {} } = {}) {
    for (let i = 0; ; i++) {
      const r = await run('git', [...w.pre, ...args], { cwd: w.dir, timeout: 60_000, env: { GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', ...env } });
      if (!r.code || i >= 30 || !/index\.lock.*exists|Unable to create .*\.lock/i.test(r.err)) return r;
      await new Promise(res => setTimeout(res, 100));
    }
  }
  async function must(w, args, o) { const r = await git(w, args, o); if (r.code) throw fail(422, (r.err || r.out || 'git failed').split('\n')[0]); return r.out; }
  const tipOf = async (w, id) => { const r = await git(w, ['rev-parse', '--verify', '--quiet', `refs/heads/${id}^{commit}`]); return r.code ? null : r.out; };
  const headOf = async w => { const r = await git(w, ['rev-parse', '--verify', '--quiet', 'HEAD^{commit}']); return r.code ? null : r.out; };
  const clean = s => String(s || '').replace(/[<>\n\r]/g, '').slice(0, 80);
  const as = me => { const n = clean((me && me.name) || 'TribeCode'); const e = `${n.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'tribe'}@users.noreply.tribecode`; return { args: ['-c', `user.name=${n}`, '-c', `user.email=${e}`], env: { GIT_AUTHOR_NAME: n, GIT_AUTHOR_EMAIL: e, GIT_COMMITTER_NAME: n, GIT_COMMITTER_EMAIL: e } }; };
  async function changes(w, tip) {
    const head = (await headOf(w)) || EMPTY_TREE, mb = (await git(w, ['merge-base', head, tip])).out || EMPTY_TREE;
    const ns = await git(w, ['diff', '--numstat', '--no-renames', mb, tip, '--', '.', ':(exclude).tribe', ':(exclude).tribe/**']);
    const files = ns.out.split('\n').filter(Boolean).map(l => { const [a, d, ...p] = l.split('\t'); return { path: p.join('\t'), add: Number(a) || 0, del: Number(d) || 0 }; });
    const behind = Number((await git(w, ['rev-list', '--count', `${tip}..${head}`])).out) || 0;   // live versions the copy doesn't have yet
    return { files, behind };
  }

  // ---------- the view ----------
  async function list(pid, me) {
    const w = where(pid), out = [], WEEK = 7 * 86400_000;
    for (const r of L().makesList(pid)) {
      if (!r.review || !(r.shared || L().ownsMake(r, me))) continue;
      const rv = r.review;
      if (rv.status === 'promoted') { if (Date.now() - Date.parse(rv.promotedAt || 0) < WEEK) out.push(done(pid, r, me)); continue; }   // live now: shown for a week
      const tip = w ? await tipOf(w, r.id) : null; if (!tip) continue;
      out.push(await view(pid, r, tip, me, w));
    }
    return { copies: out.sort((a, b) => String(b.last || '').localeCompare(String(a.last || ''))), deciders: deciders(pid).map(m => ({ id: m.id, name: m.name, color: m.color })), me: me ? me.id : '' };
  }
  async function view(pid, r, tip, me, w) {
    const rv = r.review || {}, need = deciders(pid);
    const votes = Object.fromEntries(Object.entries(rv.votes || {}).filter(([, v]) => v && v.sha === tip));   // a change clears earlier votes
    const ch = w ? await changes(w, tip).catch(() => ({ files: [], behind: 0 })) : { files: [], behind: 0 };
    const ups = need.filter(m => votes[m.id] && votes[m.id].v === 'up');
    return { id: r.id, title: r.title, by: r.by, byName: r.byName, mine: L().ownsMake(r, me), status: rv.status || 'editing', note: rv.note || '', at: rv.at || r.at, last: r.last, tip: tip.slice(0, 12),
      files: ch.files, behind: ch.behind, conflict: rv.conflict || null, promotedAt: rv.promotedAt || null,
      votes: need.map(m => ({ id: m.id, name: m.name, color: m.color, vote: votes[m.id] ? votes[m.id].v : null, note: votes[m.id] ? votes[m.id].note || '' : '', at: votes[m.id] ? votes[m.id].at : null })),
      ups: ups.length, need: need.length, everyone: need.length > 0 && ups.length === need.length,
      canVote: !!me && decides(me, pid) && rv.status === 'open', canPromote: !!me && decides(me, pid) && rv.status !== 'promoted' && need.length > 0 && ups.length === need.length };
  }
  // a copy that went live: who said yes, and when (its line is kept aside, so there is nothing left to compare)
  function done(pid, r, me) {
    const rv = r.review, votes = rv.votes || {}, at = rv.promotedSha || '';
    const who = Object.entries(votes).filter(([, v]) => v && v.v === 'up' && v.sha === rv.lastSha).map(([id]) => member(id)).filter(Boolean);
    const vs = (who.length ? who : deciders(pid)).map(m => ({ id: m.id, name: m.name, color: m.color, vote: 'up', note: '', at: null }));
    return { id: r.id, title: r.title, by: r.by, byName: r.byName, mine: L().ownsMake(r, me), status: 'promoted', note: rv.note || '', at: rv.at || r.at, last: rv.promotedAt, tip: at.slice(0, 12),
      files: [], behind: 0, conflict: null, promotedAt: rv.promotedAt, votes: vs, ups: vs.length, need: vs.length, everyone: true, canVote: false, canPromote: false };
  }
  async function one(pid, id, me) {
    const r = L().makeOf(pid, id, me); const w = where(pid); const tip = w ? await tipOf(w, id) : null;
    if (!tip) throw fail(404, 'That copy is gone.');
    return { r, w, tip };
  }

  // ---------- actions ----------
  async function create(pid, me, { title, id } = {}) {
    if (!me) throw fail(401, 'not a member');
    let r;
    if (id) { r = L().makeOf(pid, String(id), me); if (!L().ownsMake(r, me)) throw fail(403, 'Only its maker puts a creation up for review.'); }
    else r = await L().serial(pid, () => L().makeCreate(pid, me, { title: title || 'Review copy', from: 'main' }));
    r = L().makePatch(pid, r.id, { review: { ...(r.review || {}), status: (r.review && r.review.status === 'open') ? 'open' : 'editing', at: new Date().toISOString(), votes: (r.review && r.review.votes) || {} } });
    tell(pid);
    return r;
  }
  async function ready(pid, me, id, note) {
    const { r, tip } = await one(pid, id, me); if (!L().ownsMake(r, me)) throw fail(403, 'Only its maker puts it up for review.');
    const n = String(note || '').replace(/\s+/g, ' ').trim().slice(0, 300);
    L().makePatch(pid, id, { shared: true, review: { ...(r.review || {}), status: 'open', at: new Date().toISOString(), note: n, readySha: tip, votes: (r.review && r.review.votes) || {}, conflict: null } });
    const who = me.role === 'agent' && me.owner ? `${first(me.name)} (${first((member(me.owner) || {}).name)}’s AI)` : first(me.name);
    say(pid, `${who} put “${r.title}” up for review${n ? `: ${n}` : ''}. Play it beside the live app and give it a thumbs-up (More › Review copies). It goes live when everyone says yes.`);
    const to = deciders(pid).map(m => m.id).filter(x => x !== me.id && x !== me.owner);
    if (bus && to.length) try { bus.notify({ type: 'review', to, from: me.id, title: `${who} asks everyone to review “${r.title}”`.slice(0, 160), body: n || 'Play it beside the live app, then thumbs-up or not yet.', view: 'reviews', ref: id }); } catch {}
    tell(pid);
    return view(pid, L().makeOf(pid, id, me), tip, me, where(pid));
  }
  async function vote(pid, me, id, v, note) {
    if (!me || me.role === 'agent') throw fail(403, 'People decide. AI helpers say what they think in the chat.');
    if (!decides(me, pid)) throw fail(403, me.role === 'spectator' ? 'Spectators watch along, so they don’t vote.' : 'You can’t vote on this project.');
    if (v !== 'up' && v !== 'down') throw fail(400, 'vote: up or down');
    const { r, w, tip } = await one(pid, id, me);
    const rv = r.review || {}; if (rv.status !== 'open') throw fail(409, rv.status === 'promoted' ? 'It is live already.' : 'It isn’t up for review yet.');
    const votes = { ...(rv.votes || {}), [me.id]: { v, note: String(note || '').replace(/\s+/g, ' ').trim().slice(0, 300), at: new Date().toISOString(), sha: tip } };
    L().makePatch(pid, id, { review: { ...rv, votes } });
    if (v === 'down') say(pid, `${first(me.name)} says not yet on “${r.title}”${votes[me.id].note ? `: ${votes[me.id].note}` : '.'}`);
    tell(pid);
    let out = await view(pid, L().makeOf(pid, id, me), tip, me, w);
    if (out.everyone) { const p = await promote(pid, me, id, { auto: true }).catch(e => ({ error: e.message })); out = { ...(await view(pid, L().makeOf(pid, id, me), tip, me, w).catch(() => out)), promoted: p }; }
    return out;
  }
  function promote(pid, me, id, { auto = false } = {}) {
    return L().serial(pid, async () => {
      const { r, w, tip } = await one(pid, id, me);
      const rv = r.review || {}; if (rv.status === 'promoted') return { promoted: true, already: true };
      const v = await view(pid, r, tip, me, w);
      if (!v.everyone) throw fail(409, `Waiting for ${v.votes.filter(x => x.vote !== 'up').map(x => first(x.name)).join(', ')}.`);
      if (!auto && !decides(me, pid)) throw fail(403, 'Only people in the project do this.');
      if (!v.files.length) throw fail(409, 'This copy has nothing the live app doesn’t already have.');
      await L().savedNow(pid, null, []);   // loose live files become a version first, so the merge never touches unsaved work
      const names = v.votes.map(x => first(x.name)), id0 = as({ name: 'TribeCode' });
      const msg = `${r.title}: everyone said yes (${names.join(', ')})\n\nReviewed copy ${r.id} by ${clean(r.byName)}, promoted to the live app.\nTribe-By: review\nTribe-Changes: ${v.files.length}\n${v.files.slice(0, 20).map(f => `Tribe-What: ${f.path}`).join('\n')}\n`;
      const head = await headOf(w);
      const m = head ? await git(w, [...id0.args, 'merge', '--no-ff', '--no-edit', '-m', msg, tip], { env: id0.env }) : await git(w, ['reset', '-q', '--hard', tip]);
      if (m.code) {
        const files = (await git(w, ['diff', '--name-only', '--diff-filter=U'])).out.split('\n').filter(Boolean);
        await git(w, ['merge', '--abort']);
        L().makePatch(pid, id, { review: { ...rv, conflict: { files: files.slice(0, 40), at: new Date().toISOString() } } });
        say(pid, `Everyone said yes to “${r.title}”, but the live app changed the same lines since (${files.slice(0, 3).join(', ') || 'some files'}). Nothing changed yet: ${first(r.byName)} brings in the latest, then it goes live.`);
        tell(pid);
        return { promoted: false, conflict: { files } };
      }
      const sha = (await git(w, ['rev-parse', 'HEAD'])).out;
      // the copy's line is kept aside (recoverable) and leaves the Studio's tabs; the record stays as the review's history
      await git(w, ['update-ref', `refs/tribe/promoted/${id.replace(/\//g, '-')}-${Date.now().toString(36)}`, tip]);
      await git(w, ['update-ref', '-d', `refs/heads/${id}`]);
      L().makePatch(pid, id, { review: { ...rv, status: 'promoted', promotedAt: new Date().toISOString(), promotedSha: sha, lastSha: tip, conflict: null } });
      say(pid, `Everyone said yes (${names.join(', ')}): “${r.title}” is live now.`);
      if (perms && perms.audit) try { perms.audit(me, 'review-promoted', null, { project: pid, projectName: (P.get(pid) || {}).name, title: r.title }); } catch {}
      try { broadcast({ type: 'versions', project: pid }); } catch {}
      const sy = sync();
      try { const st = sy && sy.load(pid).settings; if (st && st.repo && st.mode === 'auto' && !st.paused) setTimeout(() => sy.ship(pid, me, { why: 'review' }).catch(e => log(`review backup ${pid}: ${e.message}`)), 0); } catch {}
      tell(pid);
      return { promoted: true, sha };
    });
  }
  // bring the live app's latest into the copy: a merge on the copy's own line (git merge-tree, no working files touched)
  function refresh(pid, me, id) {
    return L().serial(pid, async () => {
      const { r, w, tip } = await one(pid, id, me); if (!L().ownsMake(r, me)) throw fail(403, 'Only its maker brings in the latest.');
      const head = await headOf(w); if (!head) return { same: true };
      if (!Number((await git(w, ['rev-list', '--count', `${tip}..${head}`])).out)) return { same: true };
      const mt = await git(w, ['merge-tree', '--write-tree', '--name-only', '--no-messages', tip, head]);
      if (mt.code) {
        const lines = mt.out.split('\n').filter(Boolean); const files = lines.slice(1);
        if (mt.code === 1 && files.length) throw fail(409, `The live app and this copy changed the same lines in ${files.slice(0, 3).join(', ')}. Change the copy so it agrees, then try again.`);
        throw fail(422, (mt.err || 'This computer’s git is too old to bring the latest in (it needs git 2.38 or newer).').split('\n')[0]);
      }
      const tree = mt.out.split('\n')[0], id0 = as(me);
      const c = await must(w, ['commit-tree', tree, '-p', tip, '-p', head, '-m', `${clean(me.name)} brought the live app’s latest into ${clean(r.title)}\n\nTribe-By: review\n`], { env: id0.env });
      await must(w, ['update-ref', `refs/heads/${id}`, c, tip]);
      L().makePatch(pid, id, { review: { ...(r.review || {}), conflict: null } });
      tell(pid);
      return { refreshed: true };
    });
  }
  async function withdraw(pid, me, id) {
    const { r } = await one(pid, id, me); if (!L().ownsMake(r, me)) throw fail(403, 'Only its maker takes it out of review.');
    L().makePatch(pid, id, { review: { ...(r.review || {}), status: 'editing', votes: {} } });
    tell(pid);
    return { withdrawn: true };
  }

  async function route(req, res, { m, b, c, parts, me, readBody, send, fail: f }) {
    if (c !== 'reviews') return null;
    if (!me) return f(res, 401, 'not a member of this tribe');
    const p = P.get(b); if (!p || !P.canSee(me, b)) return f(res, 404, 'project not found');
    if (!L()) return f(res, 503, 'This tribe has no history yet.');
    const k = parts[3], sl = parts[4], op = parts[5];
    try {
      if (!k && m === 'GET') return send(res, 200, await list(b, me));
      const body = m === 'GET' ? {} : await readBody(req).catch(() => ({}));
      if (!k && m === 'POST') return send(res, 200, await create(b, me, body));
      if (!/^[a-z0-9-]{1,80}$/.test(k || '') || !/^[a-z0-9-]{1,40}$/.test(sl || '') || m !== 'POST') return f(res, 404, 'not found');
      const id = `mine/${k}/${sl}`;
      if (op === 'ready') return send(res, 200, await ready(b, me, id, body.note));
      if (op === 'vote') return send(res, 200, await vote(b, me, id, body.vote, body.note));
      if (op === 'promote') return send(res, 200, await promote(b, me, id));
      if (op === 'refresh') return send(res, 200, await refresh(b, me, id));
      if (op === 'withdraw') return send(res, 200, await withdraw(b, me, id));
      return f(res, 404, 'not found');
    } catch (e) { return f(res, e.status || 500, e.message); }
  }

  // AI helpers (MCP): make a review copy, put it up for review, see where the votes stand. They never vote.
  const pidNow = () => P.current() || P.defaultId();
  const text = t => ({ content: [{ type: 'text', text: typeof t === 'string' ? t : JSON.stringify(t, null, 2) }] });
  const bad = t => ({ content: [{ type: 'text', text: t }], isError: true });
  const S = (props, required = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
  const wrap = fn => async (a, me) => { try { if (!L()) return bad('This tribe has no history yet.'); return text(await fn(a || {}, me)); } catch (e) { return bad(e.message); } };
  const ID = { type: 'string', description: 'The copy\'s id, like mine/lumina-dani-ai/bigger-stage (from review_list).' };
  const mcpTools = {
    review_list: { description: 'Review copies in this project: each one\'s changed files and who has given it a thumbs-up. A copy goes live when every person says yes.',
      inputSchema: S({}), run: wrap((a, me) => list(pidNow(), me)) },
    review_start: { description: 'Make a review copy: a safe copy of the live app at its own link. Change it with creation_write (id from the answer), then review_ready. It never touches the live app.',
      inputSchema: S({ title: { type: 'string' } }, ['title']), run: wrap((a, me) => create(pidNow(), me, { title: a.title })) },
    review_ready: { description: 'Put your review copy up for review: everyone is asked to play it beside the live app and give a thumbs-up. It goes live when everyone says yes.',
      inputSchema: S({ id: ID, note: { type: 'string', description: 'One line on what changed and why.' } }, ['id']), run: wrap((a, me) => ready(pidNow(), me, String(a.id), a.note)) },
  };

  return { route, list, create, ready, vote, promote, refresh, withdraw, deciders, mcpTools };
};
