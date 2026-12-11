var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.js
var MAX_BODY = 8 << 20;
var WAIT_MS = 3e4;
var NAME = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
var RESERVED = /* @__PURE__ */ new Set(["www", "api", "relay", "app", "admin", "mail", "status", "docs", "help", "about", "tribecode", "flint", "j", "t", "s", "m"]);
var HOP = /* @__PURE__ */ new Set(["connection", "keep-alive", "transfer-encoding", "upgrade", "te", "trailer", "proxy-authorization", "proxy-authenticate", "host", "content-length"]);
var b64 = /* @__PURE__ */ __name((buf) => {
  let s = "";
  const u = new Uint8Array(buf);
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
  return btoa(s);
}, "b64");
var unb64 = /* @__PURE__ */ __name((s) => Uint8Array.from(atob(s || ""), (c) => c.charCodeAt(0)), "unb64");
var b64url = /* @__PURE__ */ __name((s) => unb64(String(s || "").replace(/-/g, "+").replace(/_/g, "/") + "===".slice((String(s || "").length + 3) % 4)), "b64url");
function tribeName(url, env, headers) {
  const host = url.hostname.toLowerCase(), root = String(env.ROOT_DOMAIN || "").toLowerCase();
  if (env.DEV === "1" && headers.get("x-relay-tribe")) return headers.get("x-relay-tribe").toLowerCase();
  if (root && host.endsWith("." + root)) {
    const n = host.slice(0, -root.length - 1);
    return n.includes(".") ? "" : n;
  }
  return "";
}
__name(tribeName, "tribeName");
function asleep(req, name) {
  const html = /text\/html/.test(req.headers.get("accept") || "");
  const line = "This tribe\u2019s computer is off or asleep right now. Anything you saved on this device is safe, and it will catch up when the tribe is back.";
  if (!html) return Response.json({ error: "tribe offline", offline: true, tribe: name }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "15" } });
  return new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${name} \xB7 TribeCode</title><body style="font:16px system-ui;background:#12151A;color:#E6E9EE;display:grid;place-items:center;min-height:90vh;margin:0;padding:24px;text-align:center"><div><p style="font-size:20px;margin:0 0 8px">${name}</p><p style="max-width:28em;color:#A9B1BC">${line}</p><p><a style="color:#E6E9EE" href="">Try again</a></p></div>`,
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "15" } }
  );
}
__name(asleep, "asleep");
var src_default = {
  async fetch(req, env) {
    const url = new URL(req.url), name = tribeName(url, env, req.headers);
    if (!name) {
      if (url.pathname === "/health") return Response.json({ ok: true, relay: "tribecode" });
      return new Response("TribeCode relay. Open your tribe at https://<name>." + (env.ROOT_DOMAIN || "tribecode.org"), { status: 404 });
    }
    if (!NAME.test(name) || RESERVED.has(name)) return new Response("not a tribe name", { status: 404 });
    const stub = env.TRIBE.get(env.TRIBE.idFromName(name));
    const fwd = new Request(req);
    fwd.headers.set("x-relay-name", name);
    return stub.fetch(fwd);
  }
};
var TribeRelay = class {
  static {
    __name(this, "TribeRelay");
  }
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.waiting = /* @__PURE__ */ new Map();
    this.seq = 0;
  }
  host() {
    return this.state.getWebSockets("host").find((ws) => {
      const a = ws.deserializeAttachment() || {};
      return a.authed && ws.readyState === 1;
    }) || null;
  }
  send(ws, o) {
    try {
      ws.send(JSON.stringify(o));
      return true;
    } catch {
      return false;
    }
  }
  async fetch(req) {
    const url = new URL(req.url), name = req.headers.get("x-relay-name") || "";
    const upgrade = (req.headers.get("upgrade") || "").toLowerCase() === "websocket";
    if (url.pathname === "/_relay/host") {
      if (!upgrade) return new Response("websocket only", { status: 426 });
      const pair = new WebSocketPair(), nonce = b64(crypto.getRandomValues(new Uint8Array(24)));
      this.state.acceptWebSocket(pair[1], ["host"]);
      pair[1].serializeAttachment({ role: "host", nonce, name, authed: false });
      this.send(pair[1], { t: "hello", nonce, name });
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    if (url.pathname === "/_relay/status") {
      const key = await this.state.storage.get("key");
      return Response.json({ name, claimed: !!key, online: !!this.host() }, { headers: { "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" } });
    }
    const host = this.host();
    if (upgrade) {
      if (!host) return new Response("tribe offline", { status: 503 });
      const pair = new WebSocketPair(), id2 = "w" + (++this.seq).toString(36) + Date.now().toString(36);
      this.state.acceptWebSocket(pair[1], ["f:" + id2]);
      pair[1].serializeAttachment({ role: "friend", id: id2 });
      this.send(host, { t: "open", id: id2, u: url.pathname + url.search, h: this.headersOf(req) });
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    if (!host) return asleep(req, name);
    const len = Number(req.headers.get("content-length") || 0);
    if (len > MAX_BODY) return new Response("too large", { status: 413 });
    const body = req.body ? new Uint8Array(await req.arrayBuffer()) : null;
    if (body && body.length > MAX_BODY) return new Response("too large", { status: 413 });
    const id = "r" + (++this.seq).toString(36) + Date.now().toString(36);
    const head = new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        resolve(null);
      }, WAIT_MS);
      this.waiting.set(id, { resolve, timer, writer: null });
    });
    if (!this.send(host, { t: "req", id, m: req.method, u: url.pathname + url.search, h: this.headersOf(req), b: body && body.length ? b64(body) : "" })) {
      this.waiting.delete(id);
      return asleep(req, name);
    }
    const res = await head;
    return res || asleep(req, name);
  }
  headersOf(req) {
    const h = {};
    for (const [k, v] of req.headers) if (!HOP.has(k) && !k.startsWith("x-relay-") && !k.startsWith("cf-") && k !== "x-forwarded-for" && k !== "x-real-ip") h[k] = v;
    h["x-forwarded-for"] = req.headers.get("cf-connecting-ip") || "0.0.0.0";
    h["x-forwarded-proto"] = "https";
    h["x-forwarded-host"] = new URL(req.url).host;
    return h;
  }
  async webSocketMessage(ws, raw) {
    const a = ws.deserializeAttachment() || {};
    if (a.role === "friend") {
      const host = this.host();
      if (host) this.send(host, { t: "msg", id: a.id, d: typeof raw === "string" ? raw : b64(raw), bin: typeof raw !== "string" });
      else ws.close(1013, "tribe offline");
      return;
    }
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (!a.authed) return this.auth(ws, a, m);
    if (m.t === "head") {
      const w = this.waiting.get(m.id);
      if (!w) return;
      clearTimeout(w.timer);
      const { readable, writable } = new TransformStream();
      w.writer = writable.getWriter();
      const headers = new Headers();
      for (const [k, v] of Object.entries(m.h || {})) if (!HOP.has(k.toLowerCase())) {
        try {
          Array.isArray(v) ? v.forEach((x) => headers.append(k, x)) : headers.set(k, v);
        } catch {
        }
      }
      const nobody = m.s === 204 || m.s === 304 || m.s < 200;
      w.resolve(new Response(nobody ? null : readable, { status: m.s, headers, encodeBody: "manual" }));
      if (nobody) {
        this.waiting.delete(m.id);
        try {
          w.writer.close();
        } catch {
        }
      }
      return;
    }
    if (m.t === "chunk") {
      const w = this.waiting.get(m.id);
      if (w && w.writer) w.writer.write(unb64(m.b)).catch(() => this.cancel(ws, m.id));
      return;
    }
    if (m.t === "end") {
      const w = this.waiting.get(m.id);
      if (w) {
        this.waiting.delete(m.id);
        if (w.writer) w.writer.close().catch(() => {
        });
        else {
          clearTimeout(w.timer);
          w.resolve(null);
        }
      }
      return;
    }
    if (m.t === "msg") {
      const f = this.state.getWebSockets("f:" + m.id)[0];
      if (f) {
        try {
          f.send(m.bin ? unb64(m.d) : m.d);
        } catch {
        }
      }
      return;
    }
    if (m.t === "close") {
      const f = this.state.getWebSockets("f:" + m.id)[0];
      if (f) {
        try {
          f.close(m.code || 1e3, "closed by the tribe");
        } catch {
        }
      }
      return;
    }
  }
  cancel(ws, id) {
    this.waiting.delete(id);
    this.send(ws, { t: "cancel", id });
  }
  async auth(ws, a, m) {
    if (m.t !== "auth" || typeof m.key !== "string" || typeof m.sig !== "string") return ws.close(4001, "auth first");
    let ok = false;
    try {
      const key = await crypto.subtle.importKey("raw", b64url(m.key), { name: "Ed25519" }, false, ["verify"]);
      ok = await crypto.subtle.verify({ name: "Ed25519" }, key, b64url(m.sig), new TextEncoder().encode(`tribecode-relay:${a.name}:${a.nonce}`));
    } catch {
    }
    if (!ok) return ws.close(4003, "bad signature");
    const stored = await this.state.storage.get("key");
    if (stored && stored !== m.key) return ws.close(4009, "this name belongs to another tribe");
    if (!stored) await this.state.storage.put({ key: m.key, claimed: (/* @__PURE__ */ new Date()).toISOString() });
    for (const old of this.state.getWebSockets("host")) if (old !== ws && (old.deserializeAttachment() || {}).authed) {
      try {
        old.close(4010, "replaced by a newer connection");
      } catch {
      }
    }
    ws.serializeAttachment({ ...a, authed: true });
    const root = this.env.ROOT_DOMAIN || "tribecode.org";
    this.send(ws, { t: "ready", name: a.name, url: `https://${a.name}.${root}` });
  }
  async webSocketClose(ws, code) {
    const a = ws.deserializeAttachment() || {};
    if (a.role === "friend") {
      const host = this.host();
      if (host) this.send(host, { t: "close", id: a.id, code });
      return;
    }
    if (a.role === "host" && a.authed && !this.host()) {
      for (const f of this.state.getWebSockets()) {
        const fa = f.deserializeAttachment() || {};
        if (fa.role === "friend") {
          try {
            f.close(1012, "the tribe went offline");
          } catch {
          }
        }
      }
      for (const [id, w] of this.waiting) {
        clearTimeout(w.timer);
        if (w.writer) w.writer.abort().catch(() => {
        });
        else w.resolve(null);
        this.waiting.delete(id);
      }
    }
  }
  webSocketError(ws) {
    return this.webSocketClose(ws, 1011);
  }
};

// ../../../../tmp/wr/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../../../../tmp/wr/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-blVuXf/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = src_default;

// ../../../../tmp/wr/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-blVuXf/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  TribeRelay,
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default,
  tribeName
};
//# sourceMappingURL=index.js.map
