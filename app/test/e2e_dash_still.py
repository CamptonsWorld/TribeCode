"""The dashboard stands still.

1. It opens the way this device last saw it, before the tribe has answered, and hardly moves while the answers come in on a
   slow line. The search box and the menu on the left stay where they are, "Sharing and backup" keeps its size.
   (First came an old layout, then everything moved down; the card was six times too tall until its link had come.)
2. A friend adds a task: it is there at once, and what didn't change is not drawn again.
   (The lower half of the page went away and came back.)
3. A project with something to run, opened for the first time: its place is there at once and it starts once. What a friend does
   doesn't start it again. (For three seconds you looked at the page of a project without an app, then that folded away.)
4. For somebody who only watches, the page rests. (It was drawn again 30 times a second, also behind the chat.)
5. The next person to sign in on this device doesn't see what was kept for the one before.
No page errors.
Usage: python3 app/test/e2e_dash_still.py"""
import json, os, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 7680 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
CHROME = "/usr/bin/google-chrome"
LATE, WORD = 400, "Draw the fox"   # ms: how late each answer is
errors = []

# Every frame: is the project's page there, had the tribe answered by then, and where are the things that must not move?
WATCH = """() => { const at = window.__at = { word: 0, tribe: 0, card: 0, search: [], menu: [], moved: [], cards: 0, stage: 0, starts: 0 };
  const seen = n => !!(n && n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden'), since = () => Math.round(performance.now() - (at.from || 0));
  const spot = (list, q, side) => { const n = document.querySelector(q); if (!seen(n)) return; const v = Math.round(n.getBoundingClientRect()[side]); if (Math.abs(v - (list[list.length - 1] ?? 1e6)) > 1) list.push(v); };
  new PerformanceObserver(l => l.getEntries().forEach(e => e.hadRecentInput || at.moved.push([+e.value.toFixed(4), Math.round(e.startTime), ...e.sources.slice(0, 3).map(s => s.node && (s.node.id || s.node.className || s.node.nodeName))]))).observe({ type: 'layout-shift', buffered: true });
  document.addEventListener('load', e => { if (e.target.nodeName === 'IFRAME' && e.target.src && e.target.closest('#pj-home-slot')) at.starts++; }, true);
  const frame = () => { const page = document.querySelector('#pj-overview'), C = window.TribeClient, card = document.querySelector('#pj-overview .share-card');
    if (!at.tribe && C && C.connected() && C.state().me) at.tribe = since();
    if (!at.word && page && page.innerText.includes('""" + WORD + """')) at.word = since();
    if (seen(card)) at.card = Math.max(at.card, Math.round(card.getBoundingClientRect().height));
    if (at.from && page.dataset.ovPid === at.pid) { if (seen(document.querySelector('#pj-overview .pj-title2'))) at.cards++; if (!at.stage && seen(document.querySelector('#pj-home-slot .ph-stage'))) at.stage = since(); }
    spot(at.search, '#tour-search', 'left'); spot(at.menu, '#nest', 'top'); requestAnimationFrame(frame); }; frame(); }"""
# How often does the page change by itself in two seconds, and where?
RESTS = """async () => { let n = 0; const at = {}, o = new MutationObserver(l => l.forEach(m => { const e = m.target.nodeType === 3 ? m.target.parentNode || document.body : m.target, k = e.id || String(e.className); n++; at[k] = (at[k] || 0) + 1; }));
  o.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true }); await new Promise(ok => setTimeout(ok, 2000)); o.disconnect(); return [n, Object.entries(at).sort((a, b) => b[1] - a[1]).slice(0, 8)]; }"""


def main():
    tmp = tempfile.mkdtemp(prefix="dash-still-")
    env = {**os.environ, "HOME": tmp, "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_RELAY": "off", "NO_PROXY": "127.0.0.1,localhost"}
    env.pop("TRIBE_FEATURES_OFF", None)
    srv = subprocess.Popen(["node", str(ROOT / "server/index.js"), "--port", str(PORT), "--dir", tmp + "/tribe", "--ollama", "http://localhost:9"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    def api(path, body=None, token=None, pid=None, method=None):
        head = {"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {}), **({"X-Project": pid} if pid else {})}
        req = urllib.request.Request(f"http://127.0.0.1:{PORT}/api{path}", method=method or ("GET" if body is None else "POST"), data=None if body is None else json.dumps(body).encode(), headers=head)
        return json.loads(urllib.request.urlopen(req, timeout=20).read() or b"{}")

    try:
        for _ in range(100):
            try: urllib.request.urlopen(f"http://127.0.0.1:{PORT}/api/health", timeout=5); break
            except Exception: time.sleep(0.15)
        maya = api("/bootstrap", {"name": "Maya", "tribe": "Lantern"})["token"]
        sam, kim = (api("/join", {"code": api("/invites", {}, maya)["invite"]["code"], "name": n}) for n in ("Sam", "Kim"))
        api("/team/role", {"member": kim["member"]["id"], "role": "spectator"}, maya)
        plan, game = (api("/projects", {"name": n}, maya)["project"]["id"] for n in ("Fox Plan", "Fox Run"))
        folder = Path(tmp, "fox"); folder.mkdir(); (folder / "index.html").write_text("<title>Fox</title><h1>Run, fox</h1>")
        api(f"/projects/{game}/folder", {"path": str(folder), "gitInit": True}, maya, game, "PUT"); api("/tasks", {"title": WORD}, maya, plan)

        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME if Path(CHROME).exists() else None, args=["--no-proxy-server"])

            def person(name, token):
                page = b.new_context(locale="en-US", viewport={"width": 1440, "height": 2000}).new_page(); page.set_default_timeout(20000)
                page.on("pageerror", lambda e: "sandboxed" in str(e) or errors.append(f"{name}: {e}"))
                page.add_init_script("localStorage.getItem('tribecode.settings.v1') || localStorage.setItem('tribecode.settings.v1', JSON.stringify({name: '%s', onboarded: true, tour: {done: true}, server: {url: location.origin, token: '%s'}}))" % (name, token))
                page.goto(f"http://localhost:{PORT}/?skipIntro=1#home"); page.wait_for_function("window.TribeClient && TribeClient.connected() && TribeClient.state().me")
                page.evaluate("id => TribeProjects.switchTo(id, 'home')", plan); page.wait_for_function("w => document.querySelector('#pj-overview').innerText.includes(w)", arg=WORD)
                return page

            pg = person("Maya", maya); pg.wait_for_function("id => localStorage.getItem('tribecode.ovcache:' + id)", arg=plan); pg.wait_for_timeout(3000); pg.evaluate("TribeDashStill.keep()")   # what came after three seconds too
            line = pg.context.new_cdp_session(pg); line.send("Network.enable"); slow = lambda ms: line.send("Network.emulateNetworkConditions", {"offline": False, "latency": ms, "downloadThroughput": -1, "uploadThroughput": -1})
            tall = round(pg.locator("#pj-overview .share-card").bounding_box()["height"]); pg.add_init_script("(" + WATCH + ")()")
            shift = lambda: (pg.evaluate("__at.moved.reduce((a, x) => a + x[0], 0)"), pg.evaluate("__at.moved.sort((a, b) => b[0] - a[0]).slice(0, 4)"))

            # ---------------- 1. it opens the way you left it ----------------
            slow(LATE); pg.reload(); pg.wait_for_function("window.__at && __at.tribe"); pg.wait_for_timeout(5000); slow(0); at = pg.evaluate("__at"); moved, what = shift()
            assert at["word"] and at["word"] < at["tribe"], ("the page waits for the tribe", at)
            assert moved < 0.05, ("the page moves while it fills", moved, what)
            assert len(at["search"]) == 1 and len(at["menu"]) == 1, ("the search box or the menu moves", at["search"], at["menu"])
            assert at["card"] <= tall * 1.5, ("Sharing and backup is too tall at first", at["card"], tall)
            print(f"ok: the page as you left it after {at['word'] / 1000:.1f} s, the tribe's answer after {at['tribe'] / 1000:.1f} s; it moved {moved:.3f}")

            # ---------------- 2. a friend does something ----------------
            pg.wait_for_timeout(1000); pg.evaluate("() => { window.__same = [...document.querySelectorAll('.pj-overview [id$=-slot] > *')]; __at.moved.length = 0; }")
            api("/tasks", {"title": "Draw the wolf"}, sam["token"], plan); pg.wait_for_function("document.querySelector('#pj-overview').innerText.includes('Draw the wolf')"); pg.wait_for_timeout(1500)
            every, new = pg.evaluate("[__same.length, __same.filter(n => !n.isConnected).map(n => n.id || n.className)]"); kept = every - len(new); moved, what = shift()
            assert every >= 4 and set(new) <= {"fd"}, ("drawn again though nothing in it changed", new, every)   # Flint's card says what Sam did
            assert moved < 0.05, ("the page moves when a friend adds a task", moved, what)
            print(f"ok: a friend's task is there, {kept} of {every} other parts stayed as they were; it moved {moved:.3f}")

            # ---------------- 3. a project with something to run ----------------
            slow(LATE); pg.evaluate("id => { __at.moved.length = 0; __at.from = performance.now(); __at.pid = id; TribeProjects.switchTo(id, 'home'); }", game); pg.wait_for_function("__at.starts"); pg.wait_for_timeout(4000); slow(0)
            at = pg.evaluate("__at"); moved, what = shift(); assert not at["cards"] and at["stage"], ("first the page of a project without an app", at["cards"], at["stage"])
            assert at["starts"] == 1 and moved < 0.05, ("the app starts more than once, or the page moves", at["starts"], moved, what)
            api("/tasks", {"title": "Draw the lynx"}, sam["token"], game); pg.wait_for_timeout(2000); assert pg.evaluate("__at.starts") == 1, "a friend's task starts the app again"
            print(f"ok: the app's place after {at['stage'] / 1000:.1f} s, and it starts once")

            # ---------------- 4. somebody who only watches ----------------
            kp = person("Kim", kim["token"]); kp.wait_for_timeout(5000); n, where = kp.evaluate(RESTS); assert n < 60, ("the page doesn't rest", n, where)
            kp.evaluate("TribeApp.show('chat')"); kp.wait_for_timeout(2500); m, where = kp.evaluate(RESTS); assert m < 60, ("nor behind the chat", m, where)
            print(f"ok: for somebody who watches the page rests ({n} and {m} changes in 2 s)")

            # ---------------- 5. somebody else on this device ----------------
            pg.evaluate("id => TribeProjects.switchTo(id, 'home')", plan); pg.wait_for_timeout(500)
            pg.evaluate("t => { const s = JSON.parse(localStorage.getItem('tribecode.settings.v1')); s.name = 'Sam'; s.server.token = t; localStorage.setItem('tribecode.settings.v1', JSON.stringify(s)); }", sam["token"])
            slow(LATE); pg.reload(); pg.wait_for_function("window.__at && __at.tribe && __at.word"); at = pg.evaluate("__at"); slow(0)
            assert at["word"] >= at["tribe"], ("Sam sees what was kept for Maya", at); print("ok: what was kept is for who was signed in")
            b.close()
        assert not errors, errors
        print("e2e_dash_still: OK")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
