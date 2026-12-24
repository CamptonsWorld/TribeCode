"""Works the real desktop app with a real mouse and says what it saw: drive.py <app> [--native]. Test builds with probe.js only."""
import base64, glob, http.server, itertools, json, os, queue, shutil, subprocess, sys, threading, time
from pathlib import Path
import hands as H
APP, NATIVE = sys.argv[1], "--native" in sys.argv; TAG = os.environ.get("TAG", "") + ("native" if NATIVE else "ours")
OUT = Path(os.environ.get("OUT", "out")); OUT.mkdir(exist_ok=True); FACTS, T0 = [], time.time()
todo, done, opened, logs, ids = queue.Queue(), {}, [], [], itertools.count(1)
def fact(name, value): FACTS.append((name, value)); print(f"[{time.time() - T0:5.0f}s] {TAG} | {name}: {value if isinstance(value, str) else json.dumps(value, ensure_ascii=False)}", flush=True)

class S(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def reply(self, body, kind="application/json"):
        self.send_response(200)
        for k, v in {"Content-Type": kind, "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Private-Network": "true", "Access-Control-Allow-Headers": "*", "Cache-Control": "no-store", "Content-Length": str(len(body))}.items(): self.send_header(k, v)
        self.end_headers(); self.wfile.write(body)
    def do_OPTIONS(self): self.reply(b"")
    def do_GET(self):
        if self.path.startswith("/next"):
            try: c = todo.get(timeout=10)
            except queue.Empty: c = {}
            try: return self.reply(json.dumps(c).encode())
            except OSError: return todo.put(c) if c else None
        if self.path.startswith("/opened"): opened.append((self.path, (self.headers.get("User-Agent") or "")[-60:])); return self.reply(b"<h1>opened in the browser</h1>", "text/html")
        self.reply(b"")
    def do_POST(self):
        d = self.rfile.read(int(self.headers.get("Content-Length") or 0)); self.reply(b"{}")
        if self.path == "/done": r = json.loads(d); done[r["id"]] = r
        elif self.path == "/log": logs.append(json.loads(d)); print("   page:", logs[-1][:300], flush=True)

class Srv(http.server.ThreadingHTTPServer):
    daemon_threads = True
    def server_bind(self): self.socket.setsockopt(__import__("socket").SOL_SOCKET, __import__("socket").SO_REUSEADDR, 1); self.socket.bind(self.server_address); self.server_name, self.server_port = "robot", self.server_address[1]   # no look-up of names: a Mac asks about the local network for that
srv = Srv(("127.0.0.1", 4997), S); threading.Thread(target=srv.serve_forever, daemon=True).start()

def js(code, t=30):
    i = next(ids); todo.put({"id": i, "code": code}); end = time.time() + t
    while time.time() < end:
        if i in done:
            r = done.pop(i)
            if "error" in r: raise RuntimeError(r["error"])
            return r.get("value")
        time.sleep(.03)
    raise TimeoutError("the page didn't answer: " + code[:90])
def until(code, t=40, what=""):
    end, last = time.time() + t, None
    while time.time() < end:
        try:
            last = js("return " + code, 8)
            if last: return last
        except Exception as e: last = e
        time.sleep(.3)
    raise AssertionError(f"timed out: {what or code[:80]} ({last})")
shots = itertools.count(1)
def picture(name):
    try: f = OUT / f"{TAG}-{next(shots):02d}-{name}.jpg"; H.picture(f)
    except Exception as e: print("   no picture:", e, flush=True)
ONLY = [x for x in os.environ.get("ONLY", "").split(",") if x]
def step(name):
    def deco(fn):
        if ONLY and name != "the page" and not any(o in name for o in ONLY): return
        try: r = fn(); r is not None and fact(name, r)
        except Exception as e: fact(name, f"FAILED {type(e).__name__}: {e}"); picture("failed-" + name.replace(" ", "-")[:30])
    return deco

env = {**os.environ, **({"TC_NATIVE_DROPS": "1"} if NATIVE else {})}
class Mac:   # opened as a person opens it, so that the Mac asks in the app's own name
    def __init__(s):
        subprocess.run(["open", "-n", APP, *(["--env", "TC_NATIVE_DROPS=1"] if NATIVE else [])], check=True); time.sleep(2)
        s.pid = int(next(x for x in subprocess.run(["pgrep", "-f", APP.split("/")[-1] + "/Contents/MacOS/"], capture_output=True, text=True).stdout.split()))
    def terminate(s): subprocess.run(["kill", str(s.pid)], capture_output=True)
    def wait(s, t): time.sleep(2)
    def kill(s): subprocess.run(["kill", "-9", str(s.pid)], capture_output=True)
if H.MAC and APP.endswith(".app"): proc = Mac()
else: proc = subprocess.Popen([APP], env=env)
until("!!window.TribeClient && !!window.TribeUI && document.readyState === 'complete' && !document.querySelector('#boot:not([hidden])')", 90, "the app comes up"); time.sleep(4)
def front():
    if H.MAC: subprocess.run(["osascript", "-e", f'tell application "System Events" to set frontmost of (first process whose unix id is {proc.pid}) to true'], capture_output=True, timeout=20)
front(); picture("started")
if js("return !localStorage.getItem('tribecode.intro.v1')"):   # somebody who has been here before: no first-start screens
    js("TribeStore.set({ name: 'Sam', color: '#36C2AE', onboarded: true, tour: { done: true } }); localStorage.setItem('tribecode.intro.v1', '{\"home\":1}'); localStorage.setItem('tribecode.personalized', '1'); localStorage.setItem('tribecode.firstrun.done', '1'); setTimeout(() => location.reload(), 60); return 1"); time.sleep(2); until("!!window.TribeClient && !!window.TribeUI && document.readyState === 'complete'", 60, "back after a reload"); time.sleep(3); picture("ready")

# ---- where the page is on the screen: two places of the mouse, seen from inside
K = {}
def find_page():
    js("window.__m = null; if (!window.__mm) { window.__mm = 1; addEventListener('mousemove', e => { window.__m = [e.clientX, e.clientY]; }, true); } return 1")
    pts = []
    for x, y in ((700, 420), (780, 500)):
        H.mouse("move", x - 9, y - 9); time.sleep(.15); H.mouse("move", x, y); time.sleep(.5); m = js("return window.__m")
        if not m: raise AssertionError("the page doesn't hear the mouse")
        pts.append((x, y, *m))
    (x1, y1, a1, b1), (x2, y2, a2, b2) = pts; k = (x2 - x1) / (a2 - a1); K.update(k=k, ox=x1 - a1 * k, oy=y1 - b1 * k); return f"scale {k:.2f}, page begins at {K['ox']:.0f},{K['oy']:.0f}"
at = lambda p: (K["ox"] + p[0] * K["k"], K["oy"] + p[1] * K["k"])
def press(css):
    p = js(f"const e = document.querySelector({json.dumps(css)}); if (!e) return null; e.scrollIntoView({{ block: 'center' }}); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]"); assert p, "not there: " + css; H.click(*at(p))
def button(code):   # a button of ours, pressed with the real mouse
    js("document.querySelectorAll('#zz-b').forEach(x => x.remove()); const b = document.createElement('button'); b.id = 'zz-b'; b.textContent = 'press'; b.style.cssText = 'position:fixed;left:560px;top:300px;z-index:2147483647;width:180px;height:70px;background:#fff;color:#000'; b.onclick = async () => { window.__r = undefined; try { window.__r = await (async () => { " + code + " })(); } catch (e) { window.__r = 'threw ' + e; } }; document.body.append(b); return 1"); time.sleep(.2); press("#zz-b"); time.sleep(.3)

@step("the window's size")
def _(): picture("size"); return js("return { window: [screenX, screenY, outerWidth, outerHeight], screen: [screen.width, screen.height], room: [screen.availLeft || 0, screen.availTop || 0, screen.availWidth, screen.availHeight], dpr: devicePixelRatio, sideways: document.documentElement.scrollWidth > innerWidth }")
if os.environ.get("SIZE_ONLY"): proc.terminate(); os._exit(0)
@step("the page")
def _(): return find_page()
@step("the web view")
def _(): return js("return { ua: navigator.userAgent, at: location.origin, secure: isSecureContext, mediaDevices: !!navigator.mediaDevices, screen: !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia), calls: typeof RTCPeerConnection, speech: typeof (window.SpeechRecognition || window.webkitSpeechRecognition), recorder: typeof MediaRecorder === 'function' ? ['audio/webm;codecs=opus', 'audio/mp4'].filter(t => MediaRecorder.isTypeSupported(t)) : 'none', crypto: !!(window.crypto && crypto.subtle), clipboard: !!navigator.clipboard, gpu: !!navigator.gpu, worker: 'serviceWorker' in navigator, full: document.fullscreenEnabled || !!document.webkitFullscreenEnabled, inner: [innerWidth, innerHeight], dpr: devicePixelRatio, size: [screen.width, screen.height], confirm: String(confirm).slice(0, 60) }")

if not NATIVE:
    @step("window.open from a button")
    def _():
        n = len(opened); button("window.open('http://127.0.0.1:4997/opened?by=button', '_blank', 'noopener'); return 'pressed'")
        for _ in range(60):
            if len(opened) > n: break
            time.sleep(.5)
        picture("window-open"); return [opened[n:] or "NOTHING OPENED", js("return location.href")]
    if H.WIN: subprocess.run(["taskkill", "/F", "/IM", "msedge.exe"], capture_output=True); subprocess.run(["taskkill", "/F", "/IM", "chrome.exe"], capture_output=True); subprocess.run(["taskkill", "/F", "/IM", "firefox.exe"], capture_output=True)
    front(); time.sleep(1.5)
    @step("download")
    def _():
        button("const l = document.createElement('a'); l.href = URL.createObjectURL(new Blob(['a,b\\n1,2'], { type: 'text/csv' })); l.download = 'costs-probe.csv'; document.body.append(l); l.click(); return 'pressed'"); time.sleep(4); picture("download")
        d = os.environ.get("DOWNLOADS") or str(Path.home() / "Downloads"); return [glob.glob(d + "/costs-probe*") or "NOT IN DOWNLOADS " + d, js("return [...document.querySelectorAll('.toast, #toast, [class*=toast]')].map(x => x.innerText).filter(Boolean).join(' / ')")]
    @step("print")
    def _():
        js("document.querySelectorAll('#zz-b').forEach(x => x.remove()); setTimeout(() => TribeUI.print('<!doctype html><html><head><title>Our plan</title><style>@page{margin:16mm}</style></head><body style=\"font:16px Arial\"><h1>Our plan for the party</h1>' + '<p>One line of the plan, long enough to see where the paper ends on the right side of it.</p>'.repeat(60) + '</body></html>').then(() => { window.__p = 'print came back'; }, e => { window.__p = 'print threw ' + (e && e.message || e); }), 100); return 1"); w = H.windows()
        for _ in range(12):
            time.sleep(1); v = H.windows()
            if len(v) > len(w): break
        time.sleep(2); picture("print"); fact("windows while it prints", H.windows())
        if os.environ.get("PDF"):   # Linux: into a file
            import re; g = re.search(r"Position: (\d+),(\d+)", next(w for w in H.windows() if w.startswith("Print"))); x, y = int(g[1]), int(g[2]); H.click(x + 81, y + 86); time.sleep(1.2); picture("print-to-file"); H.click(x + 582, y + 487); time.sleep(4); fact("files", [str(f) for f in Path.home().rglob("*.pdf")])
        if H.MAC: fact("the Mac asked", H.answer())
        H.key("esc"); time.sleep(2); H.cancel_print() and time.sleep(1.5); picture("print-closed")
        try: return js("return String(window.__p)", 10)
        except TimeoutError: return "the page is still held by the print window"

@step("first game")
def _():
    js("document.querySelectorAll('#zz-b').forEach(x => x.remove()); return 1")
    if js("return !!document.querySelector('#hub-idea')"):
        js("const i = document.querySelector('#hub-idea'); i.value = 'A snake game with lava'; i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#hub-idea-go').click(); return 1"); until("!!document.querySelector('#fpv .fpv-acts')", 60, "the first version"); time.sleep(2.5); picture("first-game"); js("const x = document.querySelector('#fpv [data-fpv=close], #fpv .fpv-x, #fpv [aria-label=Close]'); if (x) x.click(); return 1"); time.sleep(1)
    return js("return (TribeProjects.list() || []).map(p => p.name).join()")

LOG = """window.__ev = []; window.__drop = null; if (!window.__evs) { window.__evs = 1; for (const t of ['dragstart','dragenter','dragover','dragleave','drop','dragend']) addEventListener(t, e => { const l = window.__ev, d = e.dataTransfer, k = t + (e.isTrusted ? '' : ' (made)') + (d && t !== 'dragend' ? ' [' + [...d.types].join() + ']' : ''), q = l.find(x => x[0] === k); if (q) q[1]++; else l.push([k, 1]); if (t === 'drop' && d) window.__drop = { files: [...d.files].map(f => f.name + ' ' + f.size), items: [...d.items].map(i => { const n = i.webkitGetAsEntry && i.webkitGetAsEntry(); return i.kind + (n ? ' ' + n.name + (n.isDirectory ? '/' : '') : ''); }) }; }, true); } return 1"""
@step("a card on the Work board")
def _():
    js("for (const t of ['First card', 'Second card']) await TribeClient.api('/tasks', { method: 'POST', body: { title: t, status: 'backlog' } }); TribeApp.show('tasks'); return 1"); time.sleep(2)
    js("const b = [...document.querySelectorAll('button')].find(b => /^Board$/.test(b.textContent.trim())); if (b) b.click(); return 1"); time.sleep(1.2); js(LOG)
    p = js("const t = [...document.querySelectorAll('#board .task')].find(t => /First card/.test(t.textContent)), c = document.querySelector('#board [data-col=doing], #board [data-sec=doing]'); if (!t || !c) return null; t.scrollIntoView({ block: 'center' }); const r = t.getBoundingClientRect(), q = c.getBoundingClientRect(); return [[r.left + 60, r.top + 22], [q.left + q.width / 2, q.top + Math.min(70, q.height / 2)]]"); assert p, "no board"
    was = js("const m = document.querySelector('#main'); return [Math.round(m.scrollTop), m.scrollHeight - m.clientHeight]")
    H.drag(*at(p[0]), *at(p[1]), before_up=lambda: picture("card-in-the-air")); time.sleep(.8); picture("card-after"); fact("the page's place before and after the card moved", [was, js("const m = document.querySelector('#main'); return [Math.round(m.scrollTop), m.scrollHeight - m.clientHeight]")])
    return [js("return (await TribeClient.api('/tasks')).tasks.find(t => t.title === 'First card').status") + " (was backlog)", js("return window.__ev")]
if not NATIVE:
    @step("dropped files, asked by hand")
    def _():
        d = OUT / "outside"; shutil.rmtree(d, ignore_errors=True); (d / "my site").mkdir(parents=True); (d / "notes.txt").write_text("hello"); (d / "my site" / "index.html").write_text("<h1>hi</h1>"); (d / "empty one").mkdir()
        js("""window.__kept = null; window.addEventListener('drop', e => { const d = e.dataTransfer; window.__kept = { files: [...d.files], entries: [...d.items].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()), handles: [...d.items].map(i => i.getAsFileSystemHandle ? i.getAsFileSystemHandle().catch(String) : null) }; }, true); return 1""")
        x, y = at(js("return [innerWidth - 260, innerHeight - 220]")); q = H.files_window(int(x), int(y), [str((d / n).resolve()) for n in ("notes.txt", "my site", "empty one")])
        try: H.drag(x + 70, y + 35, *at(js("return [innerWidth * .5, innerHeight * .55]"))); time.sleep(3)
        finally: q.terminate()
        fact("the app's own words so far", js("return await window.__TAURI__.core.invoke('dropped_paths')"))
        fact("what was kept", js("return window.__kept && { files: window.__kept.files.map(f => f.name + ' ' + f.size + ' ' + f.type), entries: window.__kept.entries.map(e => e && e.fullPath) }"))
        ask = """const T = window.__TAURI__, v = window.chrome.webview, wait = ms => new Promise(r => setTimeout(r, ms)), said = () => T.core.invoke('dropped_paths');
            const k = window.__kept, dir = k.entries.find(e => e && e.isDirectory && /site/.test(e.name)), inside = await new Promise((r, n) => dir.createReader().readEntries(l => l[0].file(r, n), n)).catch(e => String(e));
            const J = JSON.stringify({ cmd: 'dropped', callback: 0, error: 0, payload: {}, __TAURI_INVOKE_KEY__: '' }), f = n => k.files.filter(f => n.test(f.name)), out = [];
            const go = async (what, send) => { await said(); let r = 'sent'; try { send(); } catch (e) { r = 'threw ' + e; } await wait(1200); out.push([what, r, await said()]); };
            await go('a plain message', () => v.postMessage('hello')); await go('an object', () => v.postMessage({ a: 1 }));
            await go('text with a file', () => v.postMessageWithAdditionalObjects('dropped', f(/notes/))); await go('text with a folder', () => v.postMessageWithAdditionalObjects('dropped', f(/site/)));
            await go('text with an empty folder', () => v.postMessageWithAdditionalObjects('dropped', f(/empty/))); await go('text with a file from inside the folder', () => v.postMessageWithAdditionalObjects('dropped', [inside]));
            await go('json text with all of them', () => v.postMessageWithAdditionalObjects(J, k.files)); await go('an object with a file', () => v.postMessageWithAdditionalObjects({ dropped: 1 }, f(/notes/))); return out;"""
        for r in js(ask, 40): fact("asked for", r)
        return "done"
@step("a file and a folder from outside")
def _():
    d = OUT / "outside"; shutil.rmtree(d, ignore_errors=True); (d / "my site").mkdir(parents=True); (d / "notes.txt").write_text("hello from outside"); (d / "my site" / "index.html").write_text("<h1>hi</h1>"); (d / "my site" / "style.css").write_text("h1{color:red}")
    js(LOG); x, y = at(js("return [innerWidth - 260, innerHeight - 220]")); q = H.files_window(int(x), int(y), [str((d / "notes.txt").resolve()), str((d / "my site").resolve())])
    try: H.drag(x + 70, y + 35, *at(js("return [innerWidth * .5, innerHeight * .55]")), before_up=lambda: picture("files-in-the-air")); time.sleep(2.5); picture("files-after")
    finally: q.terminate()
    return [js("return { drop: window.__drop, events: window.__ev, app: document.querySelector('#dz-sheet') ? document.querySelector('#dz-sheet').innerText.slice(0, 260) : 'no sheet', says: [...document.querySelectorAll('[class*=toast]')].map(x => x.innerText).filter(Boolean).join(' / '), at: location.href }")]
if not NATIVE:
    @step("Delete this tribe asks first")
    def _():
        js("const x = document.querySelector('#dz-sheet [data-dz=close]'); if (x) x.click(); return 1"); n = js("return (TribeProjects.list() || []).length")
        if js("return !!document.querySelector('#demo-pill')"): js("document.querySelector('#demo-pill').click(); return 1"); until("!!document.querySelector('#od-del')", 8, "the tribe's menu"); js("document.querySelector('#od-del').click(); return 1")
        else: js("TribeUI.sure('Delete “{name}”?', { name: 'this', yes: 'Delete' }).then(v => { window.__sure = v; }); return 1")   # the tribe already runs on this computer
        until("!!document.querySelector('.ui-ask')", 8, "the question"); time.sleep(.8); picture("question"); a = js("return document.querySelector('.ui-ask').innerText.replace(/\\n+/g, ' | ')"); k = js("return (TribeProjects.list() || []).length")
        press(".ui-ask [data-ask='no']"); time.sleep(.6); c = js("return [(TribeProjects.list() || []).length, !!document.querySelector('.ui-ask')]"); return {"asks": a, "projects": n, "while it asks": k, "after Cancel": c}
if not NATIVE:
    if H.MAC: js("const x = document.querySelector('.ui-ask [data-ask=no]'); if (x) x.click(); return 1")
    @step("a tribe on the same Wi-Fi (plain http to this computer's own network address)")
    def _():
        import socket; u = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try: u.connect(("192.0.2.1", 9)); ip = u.getsockname()[0]
        except OSError: ip = socket.gethostbyname(socket.gethostname())
        s2 = Srv((ip, 4998), S); threading.Thread(target=s2.serve_forever, daemon=True).start()
        r = js(f"try {{ const t = Date.now(), r = await Promise.race([fetch('http://{ip}:4998/opened?by=wifi'), new Promise((_, no) => setTimeout(no, 15000, new Error('no answer in 15 s')))]); return 'answered ' + r.status + ' in ' + (Date.now() - t) + ' ms'; }} catch (e) {{ return 'NOT REACHED: ' + e; }}", 25); picture("wifi"); return [ip, r]
    @step("microphone")
    def _():
        button("if (!navigator.mediaDevices) return 'no mediaDevices'; return await Promise.race([navigator.mediaDevices.getUserMedia({ audio: true }).then(s => { window.__s = s; return 'got ' + s.getAudioTracks().map(t => t.label).join(); }, e => e.name + ': ' + e.message), new Promise(r => setTimeout(r, 9000, 'still asking'))])"); time.sleep(3); picture("microphone"); r = until("window.__r", 15, "an answer about the microphone")
        if r == "still asking": H.key("enter"); time.sleep(1.5); picture("microphone-after-enter")
        return r
    @step("a call inside the page")
    def _(): return js("""if (!window.RTCPeerConnection) return 'no calls here'; const a = new RTCPeerConnection(), b = new RTCPeerConnection(); a.onicecandidate = e => e.candidate && b.addIceCandidate(e.candidate).catch(() => {}); b.onicecandidate = e => e.candidate && a.addIceCandidate(e.candidate).catch(() => {});
        const got = new Promise(r => { b.ondatachannel = e => { e.channel.onmessage = m => r('connected, heard ' + m.data); }; }); const c = a.createDataChannel('x'); c.onopen = () => c.send('hello'); await a.setLocalDescription(await a.createOffer()); await b.setRemoteDescription(a.localDescription); await b.setLocalDescription(await b.createAnswer()); await a.setRemoteDescription(b.localDescription); return Promise.race([got, new Promise(r => setTimeout(r, 12000, 'not connected: ' + a.iceConnectionState))]);""", 20)
    if H.MAC:
        @step("after pressing Allow")
        def _():
            a = H.answer(); time.sleep(2); picture("allowed"); a += H.answer(); time.sleep(1)
            r = js("""const a = new RTCPeerConnection(), b = new RTCPeerConnection(); a.onicecandidate = e => e.candidate && b.addIceCandidate(e.candidate).catch(() => {}); b.onicecandidate = e => e.candidate && a.addIceCandidate(e.candidate).catch(() => {});
                const got = new Promise(r => { b.ondatachannel = e => { e.channel.onmessage = m => r('connected, heard ' + m.data); }; }); const c = a.createDataChannel('x'); c.onopen = () => c.send('hello'); await a.setLocalDescription(await a.createOffer()); await b.setRemoteDescription(a.localDescription); await b.setLocalDescription(await b.createAnswer()); await a.setRemoteDescription(b.localDescription); return Promise.race([got, new Promise(r => setTimeout(r, 12000, 'not connected: ' + a.iceConnectionState))]);""", 20)
            m = js("return Promise.race([navigator.mediaDevices.getUserMedia({ audio: true }).then(s => 'got ' + s.getAudioTracks().map(t => t.label).join(), e => e.name + ': ' + e.message), new Promise(r => setTimeout(r, 9000, 'still asking'))])", 20); picture("allowed-mic"); return {"answered": a, "a call": r, "microphone": m, "what is on the screen": H.windows()}
if not NATIVE or os.environ.get("HOSTED"):
    @step("the tribe on this computer")
    def _():
        js("const x = document.querySelector('.ui-ask [data-ask=no]'); if (x) x.click(); document.querySelectorAll('#zz-b').forEach(x => x.remove()); TribeApp.show('home'); return 1"); t = time.time(); until("!!document.querySelector('#sc-online') || !!(TribeClient.connected() && window.TribeOffline && !TribeOffline.active() && TribeClient.state().tribe)", 25, "the way online"); js("const b = document.querySelector('#sc-online'); if (b) b.click(); return 1")
        try: until("!!(TribeClient.connected() && window.TribeOffline && !TribeOffline.active() && TribeClient.state().tribe)", 100, "the tribe runs here")
        except AssertionError: fact("why the tribe did not start here", js("const i = window.__TAURI__.core.invoke; document.querySelectorAll('details').forEach(d => { d.open = true; }); return { log: await i('host_log').catch(String), status: await i('host_status').catch(String), diag: await i('host_diag').catch(String), says: [...document.querySelectorAll('details')].filter(d => /support/i.test(d.innerText)).map(d => d.innerText).join(' | '), folder: (JSON.parse(localStorage.getItem('tribecode.settings.v1') || '{}')).folder }", 20)); raise
        finally: picture("hosted")
        s = round(time.time() - t); time.sleep(6); H.answer(); until("!!(window.TribeClient && TribeClient.connected() && TribeClient.state().me && window.TribeProjects && TribeProjects.list().length)", 60, "settled"); picture("settled"); return [f"{s} s", js("return [TribeClient.base(), TribeClient.state().me.role, TribeProjects.list().map(p => p.name).join()]")]
    @step("a folder on the + becomes a project in its own place")
    def _():
        d = (OUT / "outside" / "corner shop").resolve(); shutil.rmtree(d, ignore_errors=True); d.mkdir(parents=True); (d / "index.html").write_text("<h1>shop</h1>"); (d / "README.md").write_text("# Corner shop")
        js(LOG); x, y = at(js("return [innerWidth - 260, innerHeight - 260]")); q = H.files_window(int(x), int(y), [str(d)])
        try: H.drag(x + 70, y + 35, *at(js("const r = document.querySelector('#pj-plus').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]")), before_up=lambda: picture("folder-in-the-air")); time.sleep(3); picture("folder-dropped")
        finally: q.terminate()
        got = js("const i = document.querySelector('#np-input'); return { path: i ? i.value : 'no field', hint: (document.querySelector('#np-hint') || {}).textContent, drop: window.__drop, events: window.__ev, status: (document.querySelector('#np-status') || {}).innerText, says: [...document.querySelectorAll('[class*=toast]')].map(x => x.innerText).filter(Boolean).join(' / ') }"); n = js("return TribeProjects.list().length")
        try: until("TribeProjects.list().some(p => /corner shop/i.test(p.name))", 25, "the project")
        except AssertionError as e: got["project"] = str(e)
        time.sleep(2); picture("folder-project"); got["on disk"] = str(d) in next((p.read_text(encoding="utf-8") for p in [Path.home() / "TribeCode" / ".tribe" / "projects.json"] if p.exists()), "no file").replace("\\\\", "\\"); js("const b = document.querySelector('#np-later'); if (b) b.click(); return 1"); time.sleep(1.5); got["projects"] = js("return (await TribeClient.api('/projects')).projects.map(p => [p.name, p.repo && (p.repo.path || p.repo), p.folder && (p.folder.path || p.folder)])"); return got
    @step("Make it the project's folder")
    def _():
        js("document.querySelectorAll('.modal:not(.hidden) [data-close]').forEach(b => b.click()); TribeApp.show('home'); return 1"); time.sleep(1); d = (OUT / "outside" / "book club").resolve(); shutil.rmtree(d, ignore_errors=True); d.mkdir(parents=True); (d / "notes.md").write_text("# Books")
        js(LOG); x, y = at(js("return [innerWidth - 260, innerHeight - 320]")); q = H.files_window(int(x), int(y), [str(d)])
        try: H.drag(x + 70, y + 35, *at(js("return [innerWidth * .45, innerHeight * .5]"))); time.sleep(3); picture("folder-sheet"); had = js("return { sheet: (document.querySelector('#dz-sheet') || {}).innerText || 'no sheet', drop: window.__drop, events: window.__ev, layers: [...document.querySelectorAll('.modal:not(.hidden), dialog[open], .ui-card')].map(x => x.innerText.slice(0, 80)) }"); js("const b = document.querySelector('#dz-sheet [data-dz-choice=home]'); if (b) b.click(); return !!b"); time.sleep(3); picture("folder-home")
        finally: q.terminate()
        return had, js("return { chosen: (document.querySelector('#lr-chosen') || {}).textContent || 'nothing', sheet: (document.querySelector('#lr-folder') || {}).innerText || 'no sheet' }")
fact("what the page complained about", logs[:12]); proc.terminate()
try: proc.wait(10)
except Exception: proc.kill()
(OUT / f"{TAG}.json").write_text(json.dumps(FACTS, ensure_ascii=False, indent=1), encoding="utf-8"); os._exit(0)
