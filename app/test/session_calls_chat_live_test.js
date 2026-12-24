// Guest milestone (docs/SESSION-LINKS.md): calls and chat in a session tribe, with the host and two guests on live sockets.
//   chat: a guest's message reaches the other guest and the host live, replies come back, and history keeps both;
//   calls: three join one by one and everyone sees the roster grow; mute/hand state reaches the others; WebRTC signals
//   go only between people in the call; one leaves by the button, one by closing the tab (a dropped socket), the host
//   leaves last; a guest who reconnects and rejoins within a minute is the same huddle (one "started a huddle").
// Usage: node app/test/session_calls_chat_live_test.js   (Node 20 re-runs itself with --experimental-websocket)
'use strict';
if (typeof WebSocket === 'undefined' && !process.execArgv.includes('--experimental-websocket')) {
  const r = require('node:child_process').spawnSync(process.execPath, ['--experimental-websocket', '--no-warnings', __filename], { stdio: 'inherit' });
  process.exit(r.status == null ? 1 : r.status);
}
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'); const fs = require('node:fs'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const api = (B, tok) => async (p, method = 'GET', body) => { const r = await fetch(B + '/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, ...j }; };
const waitFor = async (fn, n = 40) => { for (let i = 0; i < n; i++) { const v = await fn(); if (v) return v; await sleep(250); } return null; };
function socket(B, tok) {
  const s = new WebSocket(B.replace('http', 'ws') + '/ws?token=' + encodeURIComponent(tok)), got = [];
  s.onmessage = e => { try { got.push(JSON.parse(e.data)); } catch {} };
  return new Promise((res, rej) => { s.onopen = () => res({ s, got, send: m => s.send(JSON.stringify(m)), close: () => s.close(), mark: () => got.length }); s.onerror = rej; });
}
// the latest roster a socket has seen since `from`
const roster = (sock, from = 0) => { const h = sock.got.slice(from).filter(m => m.type === 'huddle').pop(); return h ? (h.members || []) : null; };
const ids = list => (list || []).map(m => m.id).sort().join(',');

(async () => {
  const dir = fs.mkdtempSync(path.join(require('./tmpbase'), 'calls-'));
  const app = path.join(dir, 'UCPS Theater'); fs.mkdirSync(app);
  fs.writeFileSync(path.join(app, 'index.html'), '<!doctype html><title>UCPS Theater</title><h1>Hi</h1>' + ' '.repeat(300));
  const PORT = 7980 + Math.floor(Math.random() * 15), B = `http://localhost:${PORT}`;
  const srv = spawn(process.execPath, [ROOT + '/server/index.js', '--port', String(PORT), '--dir', path.join(dir, 'tribe'), '--ollama', 'http://localhost:9'],
    { env: { ...process.env, HOME: dir, USERPROFILE: dir, TRIBE_TEST: '1', TRIBE_NO_DOWNLOAD: '1', TRIBE_TEST_TRIBE: '1', TRIBE_SESSION_MD: '1', TRIBE_TEST_LIVE: '0', TRIBE_TESTLINK_SWEEP_MS: '600000' }, stdio: process.env.TL_DEBUG ? 'inherit' : 'ignore' });
  const socks = [];
  const open = async tok => { const s = await socket(B, tok); socks.push(s); return s; };
  try {
    for (let i = 0; i < 160; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch {} await sleep(150); }
    const t = await api(B)('/host/test-tribe', 'POST', { name: 'Campton', from: { folder: app }, code: 'ucps', days: 30, decide: 'everyone', online: false });
    assert.equal(t.status, 200, JSON.stringify(t));
    const host = api(B, t.token), hostId = (await host('/me')).id || (t.member && t.member.id);
    const jd = await api(B)('/join', 'POST', { code: 'ucps', name: 'Dani' }); assert.equal(jd.status, 200, JSON.stringify(jd));
    const je = await api(B)('/join', 'POST', { code: 'ucps', name: 'Eli' }); assert.equal(je.status, 200, JSON.stringify(je));
    const dani = api(B, jd.token), eli = api(B, je.token), daniId = jd.member.id, eliId = je.member.id;
    assert.ok(hostId, 'the host has an id');
    let hs = await open(t.token), ds = await open(jd.token), es = await open(je.token);
    await sleep(300);

    // 1. chat: live to everyone, replies come back, history keeps it, and an empty message is refused
    const before = { h: hs.mark(), e: es.mark() };
    assert.equal((await dani('/chat/general', 'POST', { text: 'Curtain up at 7?' })).status, 200);
    const seen = (sock, from, by, re) => waitFor(() => sock.got.slice(from).find(m => m.type === 'chat' && m.channel === 'general' && m.message && m.message.by === by && re.test(m.message.text || '')));
    assert.ok(await seen(es, before.e, daniId, /Curtain up at 7/), 'Eli sees Dani\'s message live');
    assert.ok(await seen(hs, before.h, daniId, /Curtain up at 7/), 'the host sees it live');
    const d0 = ds.mark();
    assert.equal((await eli('/chat/general', 'POST', { text: 'Yes, 7 sharp' })).status, 200);
    assert.ok(await seen(ds, d0, eliId, /7 sharp/), 'Dani sees Eli\'s reply live');
    const hist = (await host('/chat/general?limit=60')).messages || [];
    const iD = hist.findIndex(m => m.by === daniId && /Curtain up/.test(m.text || '')), iE = hist.findIndex(m => m.by === eliId && /7 sharp/.test(m.text || ''));
    assert.ok(iD >= 0 && iE > iD, 'history keeps both, in order');
    assert.notEqual((await dani('/chat/general', 'POST', { text: '' })).status, 200, 'an empty message is refused');

    // 2. calls: join one by one, everyone sees the roster grow
    let m0 = { h: hs.mark(), e: es.mark() };
    ds.send({ type: 'huddle-join', muted: true });
    assert.ok(await waitFor(() => ids(roster(es, m0.e)) === daniId), 'Eli sees Dani in the call');
    assert.ok(await waitFor(() => ids(roster(hs, m0.h)) === daniId), 'the host sees Dani in the call');
    es.send({ type: 'huddle-join', muted: true });
    hs.send({ type: 'huddle-join', muted: false });
    const three = [daniId, eliId, hostId].sort().join(',');
    for (const [who, sock] of [['Dani', ds], ['Eli', es], ['the host', hs]]) assert.ok(await waitFor(() => ids(roster(sock)) === three), who + ' sees all three in the call');
    const startedCount = async () => ((await host('/chat/general?limit=80')).messages || []).filter(m => m.by === 'tribecode' && /started a huddle/.test(m.text || '')).length;
    assert.equal(await startedCount(), 1, 'one "started a huddle"');

    // 3. state: Eli unmutes and raises a hand; the others see it
    m0 = { d: ds.mark(), h: hs.mark() };
    es.send({ type: 'huddle-state', muted: false, hand: true });
    const eliIn = (sock, from) => (roster(sock, from) || []).find(x => x.id === eliId);
    assert.ok(await waitFor(() => { const e = eliIn(ds, m0.d); return e && e.muted === false && e.hand; }), 'Dani sees Eli unmuted with a hand up');
    assert.ok(await waitFor(() => { const e = eliIn(hs, m0.h); return e && e.muted === false && e.hand; }), 'the host sees it too');

    // 4. WebRTC signals go to the person asked for, from the right sender
    const e1 = es.mark();
    ds.send({ type: 'rtc', to: eliId, data: { kind: 'offer', sdp: 'v=0-test' } });
    const sig = await waitFor(() => es.got.slice(e1).find(m => m.type === 'rtc'));
    assert.ok(sig, 'Eli gets Dani\'s offer'); assert.equal(sig.from, daniId); assert.equal(sig.data.sdp, 'v=0-test');
    await sleep(300); assert.equal(hs.got.filter(m => m.type === 'rtc').length, 0, 'the host does not get a signal meant for Eli');

    // 5. Eli leaves with the button: the others see two
    m0 = { d: ds.mark(), h: hs.mark() };
    es.send({ type: 'huddle-leave' });
    const two = [daniId, hostId].sort().join(',');
    assert.ok(await waitFor(() => ids(roster(ds, m0.d)) === two), 'Dani sees Eli leave');
    assert.ok(await waitFor(() => ids(roster(hs, m0.h)) === two), 'the host sees Eli leave');
    // someone out of the call can't signal into it, and nobody can signal them
    const d2 = ds.mark();
    es.send({ type: 'rtc', to: daniId, data: { kind: 'offer' } }); ds.send({ type: 'rtc', to: eliId, data: { kind: 'offer' } });
    await sleep(400);
    assert.equal(ds.got.slice(d2).filter(m => m.type === 'rtc').length, 0, 'no signals from someone who left');
    assert.equal(es.got.slice(e1).filter(m => m.type === 'rtc').length, 1, 'no signals to someone who left');

    // 6. Dani closes the tab (socket drops): the host sees only themself, and Eli (still in chat) sees it too
    m0 = { h: hs.mark(), e: es.mark() };
    ds.close();
    assert.ok(await waitFor(() => ids(roster(hs, m0.h)) === hostId), 'a dropped tab leaves the call');
    assert.ok(await waitFor(() => ids(roster(es, m0.e)) === hostId), 'Eli sees it too');

    // 7. the host leaves: the call is over for everyone
    m0 = { e: es.mark() };
    hs.send({ type: 'huddle-leave' });
    assert.ok(await waitFor(() => { const r = roster(es, m0.e); return r && r.length === 0; }), 'the call is empty');

    // 8. Dani reconnects and starts it again within a minute: the same huddle, no second announcement
    ds = await open(jd.token); await sleep(200);
    m0 = { e: es.mark() };
    ds.send({ type: 'huddle-join', muted: true });
    assert.ok(await waitFor(() => ids(roster(es, m0.e)) === daniId), 'Dani is back in the call after reconnecting');
    await sleep(400);
    assert.equal(await startedCount(), 1, 'a rejoin within a minute is the same huddle');
    // and chat still works for the reconnected guest
    const e3 = es.mark();
    assert.equal((await dani('/chat/general', 'POST', { text: 'Back again' })).status, 200);
    assert.ok(await seen(es, e3, daniId, /Back again/), 'chat after reconnecting');
    ds.send({ type: 'huddle-leave' });
    assert.ok(await waitFor(() => { const r = roster(es); return r && r.length === 0; }), 'everyone left');
    console.log('session_calls_chat_live_test: passed');
  } finally { for (const s of socks) try { s.close(); } catch {} srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
