"""End-to-end: a tribe of your own is never lost when you go somewhere else (offline.js aside(), accounts.js, app.js, mystuff.js).

A project that is only in this browser:
  1. Log out: it steps aside with its pictures, stands under "Recent on this device" and opens again with one click
  2. one more project while you are signed out: both stay, and each opens again
  3. "Also forget this device's tribes" names it before it deletes it
The desktop app (its program is played by a stand-in, e2e_easy_start.py; the servers behind it are real):
  4. a friend's link arrives over the first preview and says how to come back; the tribe on this computer opens again from
     Switch account, and with Sign in on this computer
  5. a project that is only on this device waits while you are in the friend's tribe; "Where is my stuff?" brings it in,
     with its code. Leave that tribe, and your own opens again by itself

Usage: python app/test/e2e_own_tribes.py"""
import base64, json, os, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e_easy_start as es

OFF = int(os.environ.get("TRIBE_PORT_OFFSET", "0")); PORTS = [5902 + OFF, 5903 + OFF]; OWN = f"http://localhost:{PORTS[0]}"; MAYA = f"http://localhost:{PORTS[1]}"
AWAY = f"http://friend.test:{PORTS[1]}"   # a friend's computer is never localhost
FLAGS = ["--no-proxy-server", "--host-resolver-rules=MAP friend.test 127.0.0.1", "--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights,IsolateSandboxedIframes"]
PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="


def api(method, path, body=None, tok=None):
    r = urllib.request.Request(MAYA + "/api" + path, method=method, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + tok} if tok else {})})
    return json.loads(urllib.request.urlopen(r, timeout=20).read() or b"{}")


names = lambda pg: sorted(pg.evaluate("(TribeProjects.list() || []).map(p => p.name)"))
waits = lambda pg: sorted(n["name"] for d in pg.evaluate("TribeOffline.aside()") for n in d["projects"])
tribe = lambda pg: pg.evaluate("(TribeClient.state().tribe || {}).name")
UP = "document.readyState === 'complete' && window.TribeClient && TribeClient.connected() && TribeClient.state().me && window.TribeAccounts && TribeProjects.loaded()"


def make(pg, words):
    pg.wait_for_selector("#hub-idea", timeout=20000); pg.fill("#hub-idea", words); pg.click("#hub-idea-go"); pg.wait_for_selector("#fpv .fpv-acts", timeout=40000)
    es.until(pg, "TribeOffline.solo()", 10, "made on this device")


def away(pg, js, until):
    """Press something that opens the page again, and wait for the new page."""
    pg.evaluate("window.__old = 1"); js(); es.until(pg, "!window.__old && " + until, 40, until)


def switch(pg, words):   # the corner menu's own list
    pg.evaluate("TribeAccounts.close()"); pg.evaluate("TribeAccounts.login({ add: true })")
    away(pg, lambda: pg.click(f".ac-sheet .ac-row:has-text(\"{words}\")"), UP)


def browser(b):
    pg = b.new_page(viewport={"width": 1280, "height": 820}); es.watch(pg, "web"); pg.goto(f"http://localhost:{es.WEB}/")
    make(pg, "A snake game for our group"); one = names(pg)
    f = pg.evaluate("""async b64 => { const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); const r = await fetch('/api/uploads', { method: 'POST', headers: { 'Content-Type': 'image/png', 'X-Filename': 'cat.png', 'X-File-Name': 'cat.png' }, body: new Blob([u], { type: 'image/png' }) }); return (await r.json()).file; }""", PNG)
    pg.evaluate("id => TribeClient.api('/chat/' + (TribeClient.state().projects || TribeProjects.list())[0].channel, { method: 'POST', body: { text: 'Look /api/uploads/' + id + '/raw' } })", f["id"])
    # 1. log out and back
    out = lambda: (pg.evaluate("TribeAccounts.confirmLogout()"), pg.click("#ac-lo-go"))
    away(pg, out, "document.readyState === 'complete' && window.TribeAccounts && TribeAccounts.mode() === 'signedout'"); time.sleep(0.6)
    assert waits(pg) == one and not pg.evaluate("TribeOffline.active()"), ("Log out threw the project away", waits(pg))
    pg.evaluate("TribeAccounts.login()"); row = pg.inner_text(".ac-sheet .ac-row"); assert one[0] in row and "only on this device" in row, row
    away(pg, lambda: pg.click(".ac-sheet .ac-row"), UP)
    assert names(pg) == one and waits(pg) == [] and pg.evaluate("TribeOffline.solo()"), (names(pg), waits(pg))
    assert pg.evaluate("id => fetch('/api/uploads/' + id + '/raw').then(r => r.ok)", f["id"]), "its picture came back too"
    # 2. one more while signed out
    away(pg, out, "document.readyState === 'complete' && window.TribeAccounts && TribeAccounts.mode() === 'signedout'"); pg.wait_for_selector(".ac-sheet .ac-row", timeout=10000)   # the window opens by itself after "Log out"
    pg.evaluate("TribeAccounts.close()"); make(pg, "A website for my friend's bakery"); two = names(pg)
    assert two != one and waits(pg) == one, ("the first one makes room for the second and stays", two, waits(pg))
    pg.reload(); es.until(pg, UP, 30, "again"); assert names(pg) == two and waits(pg) == one
    switch(pg, one[0]); assert names(pg) == one and waits(pg) == two, (names(pg), waits(pg))
    assert pg.evaluate("id => fetch('/api/uploads/' + id + '/raw').then(r => r.ok)", f["id"]), "and still has its picture"
    switch(pg, two[0]); assert names(pg) == two and waits(pg) == one, (names(pg), waits(pg))
    # 3. forget this device
    pg.evaluate("TribeAccounts.confirmLogout()"); said = pg.inner_text("#ac-logout"); assert one[0] in said and two[0] in said and "for good" in said, said
    pg.check("#ac-forget"); away(pg, lambda: pg.click("#ac-lo-go"), "document.readyState === 'complete' && window.TribeAccounts && TribeAccounts.mode() === 'signedout'")
    assert waits(pg) == [] and not pg.evaluate("Object.keys(localStorage).some(k => /offlineDemo|tribecode.solo/.test(k))"); pg.close()


def app(b, start):
    ctx = b.new_context(viewport={"width": 1280, "height": 820}); ctx.add_init_script(es.STUB.replace("if (c === 'host_start') {", "if (c === 'host_start') { " + start)); ctx.route("http://tauri.localhost/**", es.serve)
    pg = ctx.new_page(); es.watch(pg, "app"); pg.goto("http://tauri.localhost/?screenintro=0"); return pg


def join(pg, link):
    pg.evaluate("l => { TribeApp.joinLink(l); }", link); pg.wait_for_selector("#jn-go", timeout=15000); time.sleep(0.3)
    assert pg.evaluate("(() => { const r = document.querySelector('#jn-go').getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).id; })()") == "jn-go", "the question lies on top of what is open"
    said = pg.inner_text("#jn-from"); away(pg, lambda: pg.click("#jn-go"), UP); assert tribe(pg) == "Maya's Tribe", tribe(pg); return said


def desktop(b, link):
    # 4. a tribe on this computer
    pg = app(b, f"return '{OWN}';"); es.until(pg, UP, 40, "the tribe on this computer")
    pg.fill("#hub-idea", "A snake game for our group"); pg.click("#hub-idea-go"); pg.wait_for_selector("#fpv .fpv-acts", timeout=40000); mine, own = names(pg), tribe(pg)
    said = join(pg, link); assert own in said and "Switch account" in said, said
    pg.reload(); es.until(pg, UP, 30, "the next launch"); assert tribe(pg) == "Maya's Tribe"
    switch(pg, own); assert tribe(pg) == own and names(pg) == mine and pg.evaluate("TribeClient.state().me.role") == "host", (tribe(pg), names(pg))
    switch(pg, "Maya's Tribe"); assert tribe(pg) == "Maya's Tribe", "and back to the friend's"
    pg.evaluate("TribeAccounts.login()"); away(pg, lambda: pg.click('.ac-sheet [data-ac="host"]'), UP); assert tribe(pg) == own and names(pg) == mine, ("Sign in on this computer", tribe(pg), names(pg))
    switch(pg, "Maya's Tribe"); assert tribe(pg) == "Maya's Tribe", "the friend's key was kept"; pg.context.close()
    # 5. a project that is only on this device (the program doesn't start here)
    pg = app(b, "throw new Error('os error 5');"); make(pg, "A game with a snake"); mine = names(pg)
    said = join(pg, link); assert mine[0] in said, said
    assert waits(pg) == mine, waits(pg)
    pg.evaluate("TribeMyStuff.open()"); pg.wait_for_selector('#stuff [data-stuff^="bring:"]', timeout=15000); row = pg.inner_text('#stuff [data-stuff-row="aside"]'); assert mine[0] in row and "Maya's Tribe" in row, row
    pg.click('#stuff [data-stuff^="bring:"]'); es.until(pg, f"(TribeProjects.list() || []).some(p => p.name === {json.dumps(mine[0])}) && !TribeOffline.aside().length", 30, "it is in the friend's tribe")
    pid = pg.evaluate("n => TribeProjects.list().find(p => p.name === n).id", mine[0]); es.until(pg, f"TribeClient.project() === '{pid}'", 15, "and open")
    es.until(pg, "TribeClient.api('/code/tree').then(r => JSON.stringify(r).includes('index.html')).catch(() => false)", 15, "with its code")
    # left, or taken off it, with one more of your own on this device
    away(pg, lambda: pg.evaluate("TribeStore.set({ server: { url: '', token: '' } }); location.reload()"), "document.readyState === 'complete' && window.TribeAccounts && document.querySelector('#hub-idea')")
    make(pg, "An app that tracks our habits"); mine = names(pg); join(pg, link); assert waits(pg) == mine
    away(pg, lambda: pg.evaluate("TribeStore.set({ server: { url: '', token: '' } }); location.reload()"), UP)
    assert names(pg) == mine and waits(pg) == [] and pg.evaluate("TribeOffline.solo()"), ("in no tribe any more: your own opens again", names(pg), waits(pg)); pg.context.close()


def main():
    tmp = Path(tempfile.mkdtemp(prefix="own-tribes-")); env = {**os.environ, "HOME": str(tmp), "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_RELAY": "off", "NO_PROXY": "127.0.0.1,localhost"}
    srv = [subprocess.Popen(["node", str(es.ROOT / "server" / "index.js"), "--port", str(p), "--dir", str(tmp / str(p)), "--ui", str(es.UI), "--ollama", "http://localhost:9"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=env) for p in PORTS]
    es.static_server()
    try:
        for u in (OWN, MAYA):
            for _ in range(120):
                try: urllib.request.urlopen(u + "/api/health", timeout=1); break
                except Exception: time.sleep(0.2)
        host = api("POST", "/bootstrap", {"name": "Maya", "tribe": "Maya's Tribe"})["token"]; code = api("POST", "/invites", {"role": "builder"}, host)["invite"]["code"]
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=FLAGS)
            browser(b); desktop(b, f"{AWAY}/join/{code}"); b.close()
        assert not es.errors, es.errors
        print("e2e_own_tribes: PASS")
    finally:
        for s in srv: s.terminate()


if __name__ == "__main__":
    main()
