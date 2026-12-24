"""End-to-end: the desktop app's very first launch, while its own tribe is still starting (app.js autoStartFirst).

That start can take up to a minute, and nobody waits for it. What somebody opens meanwhile stays:
  1. their first idea, made on this device: it plays; the tribe that comes up later doesn't take its place, and stops again
  2. a friend's link: they stay in the friend's tribe, now and at the next launch
  3. a sentence they are typing when the tribe opens keeps its words and the cursor, and is made in that tribe
  4. "Start building" pressed in the second it opens: made in that tribe, and no second, empty project
The desktop program is played by a stand-in (e2e_easy_start.py); the servers behind it are real.

Usage: python app/test/e2e_first_start.py"""
import json, os, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e_easy_start as es

OFF = int(os.environ.get("TRIBE_PORT_OFFSET", "0")); PORTS = [5896 + OFF + i for i in range(5)]
URL = [f"http://localhost:{p}" for p in PORTS]
FLAGS = ["--no-proxy-server", "--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights,IsolateSandboxedIframes"]


def api(base, method, path, body=None, tok=None):
    r = urllib.request.Request(base + "/api" + path, method=method, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + tok} if tok else {})})
    return json.loads(urllib.request.urlopen(r, timeout=20).read() or b"{}")


def launch(b, own, ms):
    """The app's first launch: its own program answers after ms, at the address own."""
    stub = es.STUB.replace("if (c === 'host_start') {", "if (c === 'host_start') { await new Promise(r => setTimeout(r, %d)); return '%s';" % (ms, own))
    assert "return '%s'" % own in stub
    ctx = b.new_context(viewport={"width": 1280, "height": 820}); ctx.add_init_script(stub); ctx.route("http://tauri.localhost/**", es.serve)
    pg = ctx.new_page(); es.watch(pg, own); pg.goto("http://tauri.localhost/?screenintro=0"); pg.wait_for_selector("#hub-idea", timeout=30000)
    return pg


cmds = lambda pg: pg.evaluate("window.__inv.map(x => x[0]).filter(x => /^host_(start|stop)$/.test(x))")
names = lambda pg: pg.evaluate("(TribeProjects.list() || []).map(p => p.name)")
server = lambda pg: pg.evaluate("JSON.parse(localStorage.getItem('tribecode.settings.v1')).server.url")


def main():
    tmp = Path(tempfile.mkdtemp(prefix="first-start-")); env = {**os.environ, "HOME": str(tmp), "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_RELAY": "off", "NO_PROXY": "127.0.0.1,localhost"}
    srv = [subprocess.Popen(["node", str(es.ROOT / "server" / "index.js"), "--port", str(p), "--dir", str(tmp / str(p)), "--ui", str(es.UI), "--ollama", "http://localhost:9"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=env) for p in PORTS]
    try:
        for u in URL:
            for _ in range(120):
                try: urllib.request.urlopen(u + "/api/health", timeout=1); break
                except Exception: time.sleep(0.2)
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=FLAGS)

            # 1. an idea, while the tribe needs three more seconds
            pg = launch(b, URL[0], 3000); es.until(pg, "window.__inv.some(x => x[0] === 'host_start')", 15, "the tribe starts by itself")
            pg.fill("#hub-idea", "A snake game for our group"); pg.click("#hub-idea-go"); pg.wait_for_selector("#fpv .fpv-acts", timeout=40000); assert pg.evaluate("TribeOffline.solo()") and names(pg) == ["Snake Game"], names(pg)
            # and it plays: the desktop window lets no page in a frame run its scripts unless the app brings them (framerun.js), and the first game stayed an empty box
            for _ in range(75):
                try: said = pg.query_selector("#fpv-frame").content_frame().evaluate("document.body.innerText")
                except Exception: said = ""   # the frame is on its way in
                if "Play Game" in said: break
                time.sleep(0.2)
            else: raise AssertionError("the game in the first version is empty")
            es.until(pg, "window.__inv.at(-1)[0] === 'host_stop'", 15, "the tribe that came up late stops again"); time.sleep(0.8)
            assert pg.evaluate("TribeOffline.solo()") and names(pg) == ["Snake Game"], ("the first project was replaced by an empty tribe", names(pg), server(pg))
            assert pg.is_visible("#fpv .fpv-acts"), "and the first version is still on the screen"
            pg.reload(); es.until(pg, "TribeClient.connected() && (TribeProjects.list() || []).length > 0", 30, "the next launch"); time.sleep(1.2)
            assert pg.evaluate("TribeOffline.solo()") and names(pg) == ["Snake Game"], ("gone at the next launch", names(pg)); pg.context.close()

            # 2. a friend's link, while the tribe needs three more seconds
            host = api(URL[2], "POST", "/bootstrap", {"name": "Maya", "tribe": "Maya's Tribe"})["token"]; code = api(URL[2], "POST", "/invites", {"role": "builder"}, host)["invite"]["code"]
            pg = launch(b, URL[1], 3000); es.until(pg, "window.__inv.some(x => x[0] === 'host_start')", 15, "the tribe starts by itself")
            pg.evaluate("l => { TribeApp.joinLink(l); }", f"{URL[2]}/join/{code}"); pg.wait_for_selector("#jn-go", timeout=15000); pg.fill("#jn-name", "Sam"); pg.click("#jn-go")
            es.until(pg, "TribeClient.connected() && /^Maya/.test(TribeClient.state().tribe.name)", 20, "in the friend's tribe")
            es.until(pg, "window.__inv.at(-1)[0] === 'host_stop'", 15, "their own tribe stops again"); time.sleep(0.8)
            assert server(pg) == URL[2] and pg.evaluate("/^Maya/.test(TribeClient.state().tribe.name)"), ("thrown out of the friend's tribe", server(pg)); pg.context.close()

            # 3. half a sentence when the tribe opens
            pg = launch(b, URL[3], 1500); pg.click("#hub-idea"); pg.keyboard.type("An app that tra", delay=30)
            es.until(pg, "TribeClient.connected() && !TribeOffline.solo() && TribeProjects.loaded()", 25, "the tribe is open"); time.sleep(1)
            assert pg.evaluate("[document.querySelector('#hub-idea').value, document.activeElement.id]") == ["An app that tra", "hub-idea"], pg.evaluate("[(document.querySelector('#hub-idea') || {}).value, document.activeElement.id]")
            pg.keyboard.type("cks our habits"); pg.click("#hub-idea-go"); pg.wait_for_selector("#fpv .fpv-acts", timeout=40000)
            assert server(pg) == URL[3] and not pg.evaluate("TribeOffline.solo()") and len(names(pg)) == 1, (server(pg), names(pg)); pg.context.close()

            # 4. Start building, in the second in which it opens (its sign-in takes 1.5 s here)
            pg = launch(b, URL[4], 200)
            pg.context.route(URL[4] + "/api/bootstrap", lambda route: (time.sleep(1.5), route.continue_()))
            pg.fill("#hub-idea", "A website for my friend's bakery"); es.until(pg, f"JSON.parse(localStorage.getItem('tribecode.settings.v1')).server.url === '{URL[4]}'", 15, "it answers"); pg.click("#hub-idea-go")
            pg.wait_for_selector("#fpv .fpv-acts", timeout=40000)
            assert server(pg) == URL[4] and not pg.evaluate("TribeOffline.solo()") and len(names(pg)) == 1, ("made in the tribe that was opening", server(pg), names(pg)); pg.context.close()
            b.close()
        assert not es.errors, es.errors
        print("e2e_first_start: PASS")
    finally:
        for s in srv: s.terminate()


if __name__ == "__main__":
    main()
