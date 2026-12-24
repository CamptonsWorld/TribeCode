// GitHub sign-in broker (docs/GITHUB-CONNECT.md): "Connect GitHub" becomes one click on github.com, with no code to
// type and no "requested from <your city, your IP>" page (GitHub shows that only for the device flow).
//
// GitHub's web sign-in needs a client secret and one fixed callback address. Every tribe lives at its own address
// (<name>.tribecode.org, a Tailscale name, localhost), so the relay holds the secret and the callback for all of them:
//
//   tribe server  POST /api/github/web     makes a flow id and a one-time P-256 key pair, and sends the browser to
//   broker        GET  /gh/start?r&k&f     r = the tribe's /api/github/web/done, k = the tribe's public key, f = flow id
//                                          -> github.com/login/oauth/authorize (PKCE S256, state signed with GH_STATE_KEY)
//   broker        GET  /gh/callback        swaps the code for a token, SEALS it to k (ECDH P-256 + AES-GCM), and sends the
//                                          browser to r?f=<flow>&gh=<sealed>. Only that tribe server can open it.
//   tribe server  GET  /api/github/web/done  opens it with its private key and saves the sign-in as before.
//   broker        POST /gh/refresh {refresh_token}  GitHub App tokens expire after 8 hours: a new pair, same secret.
//   broker        GET  /gh/health          { ok, clientId, app }  so a tribe uses the broker only once it is really there.
//
// Sign-in (docs/SIGN-IN-PLAIN.md part B): the same app can say WHO someone is on GitHub, so "Continue with GitHub"
// works on a tribe with no setup. The tribe never sees a GitHub token for this:
//   broker        GET  /gh/id/start?r&f      r = the tribe's /api/oauth/github/done, f = the tribe's flow id -> github.com
//   broker        GET  /gh/callback          reads the person's GitHub id, name and picture, drops the token, and sends
//                                            the browser to r?f=<flow>&t=<ticket>. A ticket is that identity encrypted
//                                            with a key only this broker has (from GH_STATE_KEY): 2 minutes, one flow id.
//   broker        POST /gh/id/redeem {ticket, f}  the tribe server asks, over TLS: { id, login, name, avatar_url, r }.
// A browser cannot make or change a ticket, and the tribe takes the identity from the broker, not from the browser.
//
// The broker keeps nothing: no tokens, no list of tribes.
//
// It asks first. Before a sign-in goes to a tribe on the internet, a page names the tribe's address and waits for Continue
// (POST /gh/go). What that button sends is signed here, lasts ten minutes and works only in the browser that saw the page,
// so it can't be part of a link. No page for this computer's own address, nor for a tribe that TribeCode Cloud runs: the
// farm proves that to the relay when it connects (index.js, TribeRelay.auth), and the broker asks the relay again on the way
// back. Every sign-in also ends in the browser it began in: GitHub's answer counts only with the cookie this broker left
// when it sent the browser off.
// Settings (wrangler secrets / vars): GH_CLIENT_ID, GH_CLIENT_SECRET, GH_STATE_KEY (any long random string),
// GH_SCOPE (OAuth Apps only; default "repo"), GH_CALLBACK (default <this origin>/gh/callback), GH_WEB (tests only).

const enc = new TextEncoder(), dec = new TextDecoder();
const b64u = buf => { let s = ''; const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = s => Uint8Array.from(atob(String(s || '').replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s || '').length + 3) % 4)), c => c.charCodeAt(0));
const FLOW = /^[A-Za-z0-9_-]{16,64}$/, KEY = /^[A-Za-z0-9_-]{86,88}$/, NAME = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
const rnd = n => b64u(crypto.getRandomValues(new Uint8Array(n)));
const MAX_AGE = 15 * 60_000, ASK_AGE = 10 * 60_000;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const noStore = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };

export const isApp = id => /^Iv/.test(String(id || ''));   // a GitHub App's client id: its permissions are set on the app, not by scope
const web = env => String(env.GH_WEB || 'https://github.com').replace(/\/+$/, '');

async function hmac(env, text) {
  const k = await crypto.subtle.importKey('raw', enc.encode(String(env.GH_STATE_KEY || '')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(text)));
}
async function challenge(verifier) { return b64u(await crypto.subtle.digest('SHA-256', enc.encode(verifier))); }

// What the browser carries for the broker is signed, so it comes back as it was.
const sign = async (env, what, o) => { const body = b64u(enc.encode(JSON.stringify(o))); return `${body}.${await hmac(env, `${what}:${body}`)}`; };
async function signed(env, what, text) {
  const [body, sig] = String(text || '').split('.');
  if (!body || !sig || sig !== await hmac(env, `${what}:${body}`)) return null;
  try { return JSON.parse(dec.decode(unb64u(body))); } catch { return null; }
}
// The cookie that ties a sign-in to one browser, a separate one for each (n: its random part). __Host-: only this very
// address can set it, not another name on the same domain.
const mark = async (env, n) => `__Host-gh-${n.slice(0, 10)}=${await hmac(env, 'browser:' + n)}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE / 1000}`;
const unmark = n => `__Host-gh-${n.slice(0, 10)}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`;
const marked = async (env, req, n) => String(req.headers.get('cookie') || '').split(/;\s*/).includes((await mark(env, n)).split(';')[0]);

// where a tribe may ask for the sign-in to be sent: https anywhere, http only on this computer
export function returnOk(r, id = false) {
  let u; try { u = new URL(r); } catch { return null; }
  if (String(r).length > 400 || u.username || u.password || u.hash) return null;
  const loop = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(u.hostname) || u.hostname.endsWith('.localhost');
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && loop)) return null;
  if (!(id ? /\/api\/oauth\/github\/done$/ : /\/api\/github\/web\/done$/).test(u.pathname)) return null;
  return { url: u, loop };
}
// Does TribeCode Cloud run the tribe at this address, right now? Anyone can have a name on <ROOT_DOMAIN> for a tribe on their
// own computer, so the name alone says nothing: the relay knows who is behind it.
async function ours(env, u) {
  const root = '.' + String(env.ROOT_DOMAIN || '').toLowerCase(), name = root.length > 1 && u.hostname.endsWith(root) ? u.hostname.slice(0, -root.length) : '';
  if (!env.TRIBE || !NAME.test(name) || u.port || u.protocol !== 'https:') return false;
  try { return (await (await env.TRIBE.get(env.TRIBE.idFromName(name)).fetch(new Request('https://relay/_relay/status', { headers: { 'x-relay-name': name } }))).json()).cloud === true; } catch { return false; }
}

// seal: ECDH(P-256) with a fresh key, SHA-256 of the shared bits as an AES-GCM key. Out: pub(65) | iv(12) | ciphertext.
export async function seal(pubB64u, obj) {
  const peer = await crypto.subtle.importKey('raw', unb64u(pubB64u), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const mine = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, mine.privateKey, 256);
  const key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', bits), 'AES-GCM', false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))));
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', mine.publicKey));
  const out = new Uint8Array(pub.length + 12 + ct.length); out.set(pub, 0); out.set(iv, pub.length); out.set(ct, pub.length + 12);
  return b64u(out);
}

// ---------- sign-in tickets (docs/SIGN-IN-PLAIN.md): AES-GCM under a key derived from GH_STATE_KEY ----------
const TICKET_AGE = 2 * 60_000;
async function ticketKey(env) {
  const k = await crypto.subtle.importKey('raw', enc.encode(String(env.GH_STATE_KEY || '')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.importKey('raw', await crypto.subtle.sign('HMAC', k, enc.encode('id-ticket-key-v1')), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function mintTicket(env, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await ticketKey(env), enc.encode(JSON.stringify(obj))));
  const out = new Uint8Array(12 + ct.length); out.set(iv, 0); out.set(ct, 12);
  return b64u(out);
}
export async function openTicket(env, ticket) {
  try {
    const buf = unb64u(ticket); if (buf.length < 12 + 17 || buf.length > 4096) return null;
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.subarray(0, 12) }, await ticketKey(env), buf.subarray(12));
    return JSON.parse(dec.decode(pt));
  } catch { return null; }
}
const api = env => String(env.GH_API || 'https://api.github.com').replace(/\/+$/, '');

function page(title, body, status = 200) {
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · TribeCode</title>`
    + `<body style="font:16px system-ui;background:#12151A;color:#E6E9EE;display:grid;place-items:center;min-height:90vh;margin:0;padding:24px;text-align:center"><div style="max-width:30em">${body}</div>`,
  { status, headers: { 'Content-Type': 'text/html; charset=utf-8', ...noStore } });
}
const back = (s, extra) => new Response(null, { status: 302, headers: { Location: `${s.r}${s.r.includes('?') ? '&' : '?'}f=${encodeURIComponent(s.f)}&${extra}`, 'Set-Cookie': unmark(s.n), ...noStore } });

// w, here and below: { r, f } where the answer goes, k the tribe's key (Connect GitHub), m: 'id' (sign-in), c: 1 (in the cloud).
async function toGitHub(env, w, callback) {
  const n = rnd(18), app = isApp(env.GH_CLIENT_ID), a = new URL(web(env) + '/login/oauth/authorize');
  for (const [k, v] of Object.entries({ client_id: env.GH_CLIENT_ID, redirect_uri: callback, state: await sign(env, 'state', { ...w, n, t: Date.now() }),
    code_challenge: await challenge(await hmac(env, 'pkce:' + n)), code_challenge_method: 'S256', ...(app ? {} : { scope: w.m === 'id' ? 'read:user' : env.GH_SCOPE || 'repo' }) })) a.searchParams.set(k, v);   // sign-in asks only who you are
  return new Response(null, { status: 302, headers: { Location: a.href, 'Set-Cookie': await mark(env, n), ...noStore } });
}

// The page that asks. It can't be shown inside another page, and its button sleeps for a moment whenever the page comes to
// the front, so a click meant for a window that was on top of it does nothing.
async function ask(env, w, host) {
  const n = rnd(18), js = rnd(18), id = w.m === 'id';
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${id ? 'Sign in with GitHub' : 'Connect GitHub'} · TribeCode</title>`
    + `<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;padding:24px;background:#12151A;color:#E6E9EE;font:16px/1.5 system-ui,sans-serif}main{width:100%;max-width:26em}`
    + `h1{font-size:22px;line-height:1.3;margin:0 0 16px}p{margin:0 0 16px}.at{padding:12px 16px;border:1px solid #3A414C;border-radius:12px;background:#1B1F26;font:600 17px/1.4 ui-monospace,monospace;overflow-wrap:anywhere}.dim{color:#A9B1BC}`
    + `button{width:100%;min-height:48px;margin-top:8px;border:0;border-radius:12px;background:#B4511A;color:#fff;font:600 16px system-ui,sans-serif;cursor:pointer}button:disabled{opacity:.55;cursor:default}button:focus-visible{outline:3px solid #F26B1D;outline-offset:3px}</style>`
    + `<main><h1>${id ? 'Sign in to this tribe with GitHub?' : 'Connect GitHub to this tribe?'}</h1><p class="at">${esc(host)}</p>`
    + `<p>${id ? 'The tribe sees your GitHub name and picture. It can’t touch your code.' : 'The tribe gets your GitHub sign-in, so it can save code as you.'}</p>`
    + `<p class="dim">Continue only if you just pressed ${id ? 'Continue with GitHub' : 'Connect GitHub'} at this address. If you got here any other way, close this page.</p>`
    + `<form method="post" action="/gh/go"><input type="hidden" name="c" value="${await sign(env, 'ask', { ...w, n, t: Date.now() })}"><button>Continue to GitHub</button></form></main>`
    + `<script nonce="${js}">var b=document.querySelector('button'),t,nap=function(){b.disabled=true;clearTimeout(t);t=setTimeout(function(){b.disabled=false},700)};nap();addEventListener('focus',nap);addEventListener('pageshow',nap);document.forms[0].addEventListener('submit',function(){clearTimeout(t);setTimeout(function(){b.disabled=true})})</script></html>`,
  { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'same-origin', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
    'Content-Security-Policy': `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${js}'; base-uri 'none'; frame-ancestors 'none'`, 'Set-Cookie': await mark(env, n) } });
}

export async function ghAuth(req, env) {
  const url = new URL(req.url), p = url.pathname;
  const ready = !!(env.GH_CLIENT_ID && env.GH_CLIENT_SECRET && String(env.GH_STATE_KEY || '').length >= 16);
  if (p === '/gh/health') return Response.json({ ok: ready, clientId: ready ? env.GH_CLIENT_ID : null, app: isApp(env.GH_CLIENT_ID), signin: ready }, { headers: { ...noStore, 'Access-Control-Allow-Origin': '*' } });
  if (!ready) return page('GitHub sign-in', '<p>GitHub sign-in isn’t set up on this relay yet. Go back and use the code instead.</p>', 503);
  const callback = env.GH_CALLBACK || `${url.origin}/gh/callback`;

  if ((p === '/gh/start' || p === '/gh/id/start') && req.method === 'GET') {
    const id = p === '/gh/id/start';   // sign-in: who you are, no token for the tribe
    const r = url.searchParams.get('r') || '', k = id ? '' : url.searchParams.get('k') || '', f = url.searchParams.get('f') || '';
    const ok = returnOk(r, id);
    if (!ok || (!id && !KEY.test(k)) || !FLOW.test(f)) return page('GitHub sign-in', `<p>That sign-in link isn’t complete. Go back to your tribe and ${id ? 'try again' : 'press Connect GitHub again'}.</p>`, 400);
    const w = id ? { r, f, m: 'id' } : { r, k, f };
    if (ok.loop) return toGitHub(env, w, callback);
    if (await ours(env, ok.url)) return toGitHub(env, { ...w, c: 1 }, callback);
    return ask(env, w, ok.url.host);
  }
  if (p === '/gh/go' && req.method === 'POST') {   // someone pressed Continue on that page
    const text = Number(req.headers.get('content-length') || 0) > 8192 ? '' : await req.text(), from = req.headers.get('origin');
    const s = await signed(env, 'ask', new URLSearchParams(text).get('c'));
    if (!s || Date.now() - s.t > ASK_AGE || !returnOk(s.r, s.m === 'id') || (from && from !== url.origin) || !(await marked(env, req, s.n))) return page('GitHub sign-in', '<p>That page is too old, or this browser doesn’t keep cookies. Go back to your tribe and try again.</p>', 400);
    return toGitHub(env, { r: s.r, f: s.f, k: s.k, m: s.m }, callback);
  }

  if (p === '/gh/callback' && req.method === 'GET') {
    const s = await signed(env, 'state', url.searchParams.get('state')), to = s && returnOk(s.r, s.m === 'id');
    if (!s) return page('GitHub sign-in', '<p>That sign-in came back changed or too late. Go back to your tribe and try again.</p>', 400);
    if (Date.now() - s.t > MAX_AGE || !to) return page('GitHub sign-in', '<p>That sign-in took too long. Go back to your tribe and try again.</p>', 400);
    if (!(await marked(env, req, s.n)) || (s.c && !(await ours(env, to.url)))) return page('GitHub sign-in', '<p>That sign-in began in another browser, or this one doesn’t keep cookies. Go back to your tribe and try again here.</p>', 400);
    if (url.searchParams.get('error')) return back(s, 'err=' + (url.searchParams.get('error') === 'access_denied' ? 'denied' : 'error'));
    const code = url.searchParams.get('code'); if (!code) return back(s, 'err=error');
    const res = await fetch(web(env) + '/login/oauth/access_token', { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'TribeCode relay' },
      body: new URLSearchParams({ client_id: env.GH_CLIENT_ID, client_secret: env.GH_CLIENT_SECRET, code, redirect_uri: callback, code_verifier: await hmac(env, 'pkce:' + s.n) }) });
    const t = await res.json().catch(() => ({}));
    if (!t.access_token) return back(s, 'err=error');
    if (s.m === 'id') {   // sign-in: read who it is, drop the token, hand the browser a ticket only this broker can open
      const gh = { Accept: 'application/vnd.github+json', 'User-Agent': 'TribeCode relay' };
      const me = await fetch(api(env) + '/user', { headers: { ...gh, Authorization: 'Bearer ' + t.access_token } }).then(x => (x.ok ? x.json() : null)).catch(() => null);
      // best effort: the token was only needed for that one question
      await fetch(`${api(env)}/applications/${env.GH_CLIENT_ID}/token`, { method: 'DELETE', headers: { ...gh, 'Content-Type': 'application/json', Authorization: 'Basic ' + btoa(env.GH_CLIENT_ID + ':' + env.GH_CLIENT_SECRET) }, body: JSON.stringify({ access_token: t.access_token }) }).catch(() => null);
      if (!me || me.id == null || !/^[0-9]{1,20}$/.test(String(me.id))) return back(s, 'err=error');
      const u = { id: String(me.id), login: String(me.login || '').slice(0, 60), name: String(me.name || '').slice(0, 80), avatar_url: String(me.avatar_url || '').slice(0, 300) };
      return back(s, 't=' + await mintTicket(env, { f: s.f, r: s.r, t: Date.now(), u }));
    }
    const keep = { access_token: t.access_token, refresh_token: t.refresh_token || null, expires_in: Number(t.expires_in) || null, refresh_token_expires_in: Number(t.refresh_token_expires_in) || null, scope: t.scope || '' };
    return back(s, 'gh=' + await seal(s.k, keep));
  }

  if (p === '/gh/id/redeem' && req.method === 'POST') {   // a tribe server asks who a ticket is for
    const b = await req.json().catch(() => ({})), x = await openTicket(env, String(b.ticket || ''));
    if (!x || !x.u || x.f !== String(b.f || '') || !FLOW.test(x.f) || Date.now() - x.t > TICKET_AGE || !returnOk(x.r, true)) return Response.json({ error: 'that sign-in is not valid any more' }, { status: 400, headers: noStore });
    return Response.json({ ...x.u, r: x.r }, { headers: noStore });
  }
  if (p === '/gh/refresh' && req.method === 'POST') {
    const b = await req.json().catch(() => ({})), rt = String(b.refresh_token || '');
    if (!/^[\w-]{20,400}$/.test(rt)) return Response.json({ error: 'bad refresh token' }, { status: 400, headers: noStore });
    const res = await fetch(web(env) + '/login/oauth/access_token', { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'TribeCode relay' },
      body: new URLSearchParams({ client_id: env.GH_CLIENT_ID, client_secret: env.GH_CLIENT_SECRET, grant_type: 'refresh_token', refresh_token: rt }) });
    const t = await res.json().catch(() => ({}));
    if (!t.access_token) return Response.json({ error: t.error || 'refresh failed' }, { status: 400, headers: noStore });
    return Response.json({ access_token: t.access_token, refresh_token: t.refresh_token || null, expires_in: Number(t.expires_in) || null, refresh_token_expires_in: Number(t.refresh_token_expires_in) || null }, { headers: noStore });
  }
  return new Response('not found', { status: 404 });
}
