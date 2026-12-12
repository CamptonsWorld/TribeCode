// GitHub sign-in broker (docs/GITHUB-WEB-SIGNIN.md): "Connect GitHub" becomes one click on github.com, with no code to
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
// The broker keeps nothing: no tokens, no list of tribes. A tribe on an address outside <ROOT_DOMAIN> and this computer
// gets one "Continue to GitHub for <address>?" page first, so a link someone else made can't quietly send your sign-in
// to their server.
// Settings (wrangler secrets / vars): GH_CLIENT_ID, GH_CLIENT_SECRET, GH_STATE_KEY (any long random string),
// GH_SCOPE (OAuth Apps only; default "repo"), GH_CALLBACK (default <this origin>/gh/callback), GH_WEB (tests only).

const enc = new TextEncoder(), dec = new TextDecoder();
const b64u = buf => { let s = ''; const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = s => Uint8Array.from(atob(String(s || '').replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s || '').length + 3) % 4)), c => c.charCodeAt(0));
const FLOW = /^[A-Za-z0-9_-]{16,64}$/, KEY = /^[A-Za-z0-9_-]{86,88}$/;
const MAX_AGE = 15 * 60_000;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const noStore = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };

export const isApp = id => /^Iv/.test(String(id || ''));   // a GitHub App's client id: its permissions are set on the app, not by scope
const web = env => String(env.GH_WEB || 'https://github.com').replace(/\/+$/, '');

async function hmac(env, text) {
  const k = await crypto.subtle.importKey('raw', enc.encode(String(env.GH_STATE_KEY || '')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(text)));
}
async function challenge(verifier) { return b64u(await crypto.subtle.digest('SHA-256', enc.encode(verifier))); }

// where a tribe may ask for the sign-in to be sent: https anywhere, http only on this computer
export function returnOk(r) {
  let u; try { u = new URL(r); } catch { return null; }
  if (String(r).length > 400 || u.username || u.password || u.hash) return null;
  const loop = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(u.hostname) || u.hostname.endsWith('.localhost');
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && loop)) return null;
  if (!/\/api\/github\/web\/done$/.test(u.pathname)) return null;
  return { url: u, loop };
}
const trusted = (u, loop, env) => loop || (env.ROOT_DOMAIN && (u.hostname === env.ROOT_DOMAIN || u.hostname.endsWith('.' + env.ROOT_DOMAIN)));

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

function page(title, body, status = 200) {
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · TribeCode</title>`
    + `<body style="font:16px system-ui;background:#12151A;color:#E6E9EE;display:grid;place-items:center;min-height:90vh;margin:0;padding:24px;text-align:center"><div style="max-width:30em">${body}</div>`,
  { status, headers: { 'Content-Type': 'text/html; charset=utf-8', ...noStore } });
}
const back = (r, f, extra) => Response.redirect(`${r}${r.includes('?') ? '&' : '?'}f=${encodeURIComponent(f)}&${extra}`, 302);

export async function ghAuth(req, env) {
  const url = new URL(req.url), p = url.pathname;
  const ready = !!(env.GH_CLIENT_ID && env.GH_CLIENT_SECRET && String(env.GH_STATE_KEY || '').length >= 16);
  if (p === '/gh/health') return Response.json({ ok: ready, clientId: ready ? env.GH_CLIENT_ID : null, app: isApp(env.GH_CLIENT_ID) }, { headers: { ...noStore, 'Access-Control-Allow-Origin': '*' } });
  if (!ready) return page('GitHub sign-in', '<p>GitHub sign-in isn’t set up on this relay yet. Go back and use the code instead.</p>', 503);
  const callback = env.GH_CALLBACK || `${url.origin}/gh/callback`;

  if (p === '/gh/start' && req.method === 'GET') {
    const r = url.searchParams.get('r') || '', k = url.searchParams.get('k') || '', f = url.searchParams.get('f') || '';
    const ok = returnOk(r);
    if (!ok || !KEY.test(k) || !FLOW.test(f)) return page('GitHub sign-in', '<p>That sign-in link isn’t complete. Go back to your tribe and press Connect GitHub again.</p>', 400);
    if (!trusted(ok.url, ok.loop, env) && url.searchParams.get('go') !== '1') {
      const next = new URL(url); next.searchParams.set('go', '1');
      return page('Connect GitHub', `<p style="font-size:20px;margin:0 0 8px">Connect GitHub to your tribe at</p><p style="font:600 18px ui-monospace,monospace;margin:0 0 16px;word-break:break-all">${esc(ok.url.host)}</p>`
        + `<p style="color:#A9B1BC">Continue only if that is the tribe you just opened.</p><p><a href="${esc(next.href)}" style="display:inline-block;padding:12px 20px;border:1px solid #3A414C;border-radius:10px;color:#E6E9EE;text-decoration:none">Continue to GitHub</a></p>`);
    }
    const n = b64u(crypto.getRandomValues(new Uint8Array(18)));
    const body = b64u(enc.encode(JSON.stringify({ r, k, f, n, t: Date.now() })));
    const state = `${body}.${await hmac(env, 'state:' + body)}`;
    const a = new URL(web(env) + '/login/oauth/authorize');
    a.searchParams.set('client_id', env.GH_CLIENT_ID); a.searchParams.set('redirect_uri', callback); a.searchParams.set('state', state);
    a.searchParams.set('code_challenge', await challenge(await hmac(env, 'pkce:' + n))); a.searchParams.set('code_challenge_method', 'S256');
    if (!isApp(env.GH_CLIENT_ID)) a.searchParams.set('scope', env.GH_SCOPE || 'repo');
    return new Response(null, { status: 302, headers: { Location: a.href, ...noStore } });
  }

  if (p === '/gh/callback' && req.method === 'GET') {
    const [body, sig] = String(url.searchParams.get('state') || '').split('.');
    if (!body || !sig || sig !== await hmac(env, 'state:' + body)) return page('GitHub sign-in', '<p>That sign-in came back changed or too late. Go back to your tribe and try again.</p>', 400);
    let s; try { s = JSON.parse(dec.decode(unb64u(body))); } catch { s = null; }
    if (!s || Date.now() - s.t > MAX_AGE || !returnOk(s.r)) return page('GitHub sign-in', '<p>That sign-in took too long. Go back to your tribe and try again.</p>', 400);
    if (url.searchParams.get('error')) return back(s.r, s.f, 'err=' + (url.searchParams.get('error') === 'access_denied' ? 'denied' : 'error'));
    const code = url.searchParams.get('code'); if (!code) return back(s.r, s.f, 'err=error');
    const res = await fetch(web(env) + '/login/oauth/access_token', { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'TribeCode relay' },
      body: new URLSearchParams({ client_id: env.GH_CLIENT_ID, client_secret: env.GH_CLIENT_SECRET, code, redirect_uri: callback, code_verifier: await hmac(env, 'pkce:' + s.n) }) });
    const t = await res.json().catch(() => ({}));
    if (!t.access_token) return back(s.r, s.f, 'err=error');
    const keep = { access_token: t.access_token, refresh_token: t.refresh_token || null, expires_in: Number(t.expires_in) || null, refresh_token_expires_in: Number(t.refresh_token_expires_in) || null, scope: t.scope || '' };
    return back(s.r, s.f, 'gh=' + await seal(s.k, keep));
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
