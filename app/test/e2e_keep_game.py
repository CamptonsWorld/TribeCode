"""A game made before the tribe is shared is kept (docs/SCAN-FIXES.md). On the website, with nothing behind the page:
1. "A snake game for our group" is saved: no "Shown here only" note, and after a reload it is on the dashboard, in
   Preview and in Files > Code.
2. Keep editing opens it beside Flint. "Make it faster" and "make it purple" change its settings with no AI, Undo puts
   one back, and a bigger job says plainly what it needs. An edit in Files > Code shows in Preview.
3. It is in every copy: the folder or zip, Download a copy, a saved .tribe file (as the starter and its settings, never
   code) and a friend's link, where it plays read-only and Make my own copy gives the friend the game.
4. A new idea asks before it replaces a changed game, and then takes its place; a website instead leaves no game behind.
5. The tribe moves to a computer with the game in it: served there, on the dashboard there. A host from before this
   change gets the same files another way; a host that fails says so, everything stays in the browser, and Try again
   brings it over once.
Usage: python app/test/e2e_keep_game.py [--shots DIR]
"""
import functools, http.server, json, os, subprocess, sys, tempfile, threading, time, urllib.request, urllib.error
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
UI = ROOT / "app" / "ui"
OFF = int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
WEB, PORT = 5790 + OFF, 5791 + OFF
SITE, SRV = f"http://localhost:{WEB}", f"http://localhost:{PORT}"
SHOTS = sys.argv[sys.argv.index("--shots") + 1] if "--shots" in sys.argv else None
errors = []


def shot(pg, name):
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, f"keepgame-{name}.png"))

def until(pg, js, timeout=20, what=""):
    end = time.time() + timeout
    while time.time() < end:
        try:
            v = pg.evaluate(js)
            if v: return v
        except Exception: pass
        time.sleep(0.15)
    raise AssertionError(f"timed out: {what or js}")

def web(b, w=1280, h=820, at="/"):
    pg = b.new_context(viewport={"width": w, "height": h}, accept_downloads=True).new_page(); pg.set_default_timeout(15000)
    pg.on("pageerror", lambda e: errors.append(str(e)[:300])); pg.goto(SITE + at); return pg

def idea(pg, text):
    pg.wait_for_selector("#hub-idea"); time.sleep(0.4); pg.fill("#hub-idea", text); pg.click("#hub-idea-go")
    until(pg, "!!document.querySelector('#fpv .fpv-acts')", 40, "the first version shows"); time.sleep(0.4)
    return pg.evaluate("(() => { const s = TribeFirstLook.state(); return { pid: s.pid, kind: s.kind, tpl: s.tpl, saved: s.saved }; })()")

FILES = "Object.keys(TribePhoneLocal.code(TribeClient.project()).files).sort()"
CFG = "(((TribePhoneLocal.code(TribeClient.project()).files['config.js'] || {}).text || '').match(/%s:\\s*\"?([^\",]+)/) || [])[1]"
def cfg(pg, k): return pg.evaluate(CFG % k)
def ask(pg, text): i = pg.locator("#pvf .fl-in").first; i.click(); i.fill(text); pg.keyboard.press("Enter")
def flint(pg): return pg.inner_text("#pvf .flm-thread")

def req(path, method="GET", body=None, token=None, project=None):
    h = {"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {}), **({"X-Project": project} if project else {})}
    try: return json.loads(urllib.request.urlopen(urllib.request.Request(SRV + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers=h), timeout=20).read())
    except urllib.error.HTTPError as e: return {"status": e.code, **json.loads(e.read() or b"{}")}


def kept(b):
    pg = web(b); st = idea(pg, "A snake game for our group")
    # 1. saved, and still there after a reload
    assert (st["kind"], st["tpl"], st["saved"]) == ("game", "snake", True), st
    assert "Shown here only" not in pg.inner_text("#fpv") and pg.query_selector("#od-needs, #nx-nudge") is None, "it is saved, nothing asked for"
    shot(pg, "first"); pid = st["pid"]
    pg.click('#fpv [data-fpv="close"]'); time.sleep(0.4); pg.reload()
    until(pg, "!!(window.TribeClient && TribeClient.connected() && window.TribePhoneLocal)", 25, "back after a reload"); pg.evaluate("TribeApp.show('home')")
    until(pg, "/snake/.test((document.querySelector('#pj-overview .ph-frame') || {}).srcdoc || '')", 20, "the game is on the dashboard"); shot(pg, "dashboard")
    b1 = pg.evaluate("TribeClient.api('/dash/band').then(r => r.band)"); assert b1["pick"] == "app" and b1["has"]["app"], b1
    names = pg.evaluate("TribeClient.api('/code/tree').then(r => r.entries.map(e => e.name))"); assert {"index.html", "snake.js", "config.js", "LICENSE"} <= set(names), names

    # 2. Keep editing: the game beside Flint, changed by asking
    pg.evaluate("TribeFirstLook.open(TribeClient.project())"); pg.click('#fpv [data-fpv="edit"]')
    until(pg, "/snake/.test((document.querySelector('#pvw-iframe') || {}).srcdoc || '')", 15, "Keep editing opens the game in Preview"); time.sleep(0.5)
    assert pg.evaluate("!!document.querySelector('.pvw') && document.body.classList.contains('pvw-focus')"), "Preview stays open"
    until(pg, "[...document.querySelectorAll('#pvf .fl-chip')].some(c => c.textContent.trim() === 'Make it faster')", 8, "Flint offers what it can do here")
    assert cfg(pg, "stepMs") == "75"; pg.click("#pvf .fl-chip >> text=Make it faster")
    until(pg, "/stepMs: 55/.test(document.querySelector('#pvw-iframe').srcdoc)", 8, "it is faster, and the page shows it"); assert "75 → 55" in flint(pg), flint(pg)
    ask(pg, "make it purple"); until(pg, "/snake: \"#8B5CF6\"/.test(document.querySelector('#pvw-iframe').srcdoc)", 8, "purple")
    pg.locator("#pvf button", has_text="Undo").last.click(); until(pg, "/snake: \"#38C6B1\"/.test(document.querySelector('#pvw-iframe').srcdoc)", 8, "Undo puts the color back")
    ask(pg, "Add a second snake for two players"); until(pg, "/works once your tribe is online/.test(document.querySelector('#pvf .flm-thread').innerText)", 8, "a bigger job says what it needs")
    assert "needs the tribe online" not in flint(pg) and "none could be reached" not in flint(pg), flint(pg)
    shot(pg, "flint")
    html = pg.evaluate("TribeClient.api('/code/file?path=index.html').then(r => r.text)")
    pg.evaluate("t => TribeClient.api('/code/file', { method: 'PUT', body: { path: 'index.html', text: t } })", html.replace("</title>", " of ours</title>"))
    until(pg, "/ of ours<\\/title>/.test(document.querySelector('#pvw-iframe').srcdoc)", 8, "an edit in Files > Code shows in Preview")

    # 3. every copy has it
    zipped = pg.evaluate("p => Object.keys(TribeBrowserFolder.files(p))", pid); assert {"snake.js", "index.html", "README.md"} <= set(zipped), zipped
    with pg.expect_download() as d: pg.evaluate("TribeSession.saveCopy()")
    one = Path(d.value.path()).read_text(); assert "stepMs: 55" in one and " of ours</title>" in one and "<script src=" not in one, one[:300]
    with pg.expect_download() as d: pg.evaluate("TribeCopy.saveFile()")
    copy = json.loads(Path(d.value.path()).read_text()); g = copy["projects"][0]["designs"]["game"]
    assert g["starter"] == "snake" and g["values"]["stepMs"] == 55 and "function" not in json.dumps(copy), "the starter and its settings, never code"
    assert "Code you wrote or changed yourself is not in this file" in pg.inner_text("#tcp-saved"), "and it says what it leaves out"
    pg.evaluate("document.querySelector('#tcp-saved .ui-x, #tcp-saved [aria-label=Close]').click()")
    pg.evaluate("p => TribeCopy.showFriend(p)", pid); link = until(pg, "(document.querySelector('#tcp-link') || {}).value", 8, "a link for a friend")
    fr = web(b, at="/#copy=" + link.split("#copy=")[1])
    until(fr, "/stepMs: 55/.test((document.querySelector('#tcp-game') || {}).srcdoc || '')", 15, "the friend plays it, read-only"); shot(fr, "friend")
    fr.click('[data-tcp="mine"]'); until(fr, "TribeOffline.solo() && TribePhoneLocal.code(TribeClient.project()).files['snake.js'] && !document.querySelector('#tcp-view')", 25, "Make my own copy brings the game"); assert cfg(fr, "stepMs") == "55"
    # a repository brought in from GitHub later (ghphone.js) leaves the game beside it
    fr.evaluate("TribePhoneLocal.takeRepo({ 'index.html': { text: '<h1>From GitHub</h1>', sha: 'a1' }, 'main.js': { text: '1', sha: 'a2' } })")
    names = fr.evaluate(FILES); own = [n for n in names if n.endswith("/snake.js")]
    assert "main.js" in names and len(own) == 1 and own[0].startswith("builds/") and fr.evaluate("TribePhoneLocal.code(TribeClient.project()).files['index.html'].text") == "<h1>From GitHub</h1>", names
    assert fr.evaluate("TribePhoneLocal.madeGame(TribeClient.project()).then(g => g && g.values.stepMs)") == 55, "still the same game"
    # someone else's file can only name a built-in starter and plain settings
    assert pg.evaluate("TribeCopy.check({ format: 'tribecode-tribe', projects: [{ name: 'X', designs: { game: { starter: '../../x', values: {} } } }] }).projects[0].designs.game") is None
    v = pg.evaluate("TribeCopy.check({ format: 'tribecode-tribe', projects: [{ name: 'X', designs: { game: { starter: 'snake', values: { stepMs: 40, bg: { a: 1 }, 'x y': 1 } } } }] }).projects[0].designs.game"); assert v["values"] == {"stepMs": 40}, v

    # 4. a new idea asks first, then takes its place; a website instead leaves no game behind
    pg.evaluate("document.querySelector('#tcp-show .ui-x, #tcp-show [aria-label=Close]').click()"); pg.wait_for_selector("#tcp-show", state="detached")
    pg.evaluate("TribePreview.close(); TribeFirstLook.open(TribeClient.project())"); pg.click('#fpv [data-fpv="change"]'); pg.fill("#fpv-change-in", "A breakout game in green"); pg.click("#fpv-change button[type=submit]")
    pg.wait_for_selector("#fpv-keep:not([hidden])"); assert "snake.js" in pg.evaluate(FILES), "nothing is replaced before the answer"
    pg.click('#fpv [data-fpv="keep-replace"]'); until(pg, "TribeFirstLook.state() && TribeFirstLook.state().tpl === 'breakout'", 15, "the new game")
    names = pg.evaluate(FILES); assert "game.js" in names and "snake.js" not in names and names.count("index.html") == 1, names
    pg.click('#fpv [data-as="site"]'); until(pg, "TribeFirstLook.state() && TribeFirstLook.state().kind === 'site' && TribeFirstLook.state().saved", 20, "a website instead")
    until(pg, f"!{FILES}.length", 5, "no game left behind"); b2 = pg.evaluate("TribeClient.api('/dash/band').then(r => r.band)"); assert b2["pick"] == "site" and not b2["has"]["app"], b2
    pg.context.close(); fr.context.close()


def moves(b):
    tmp = tempfile.mkdtemp(prefix="keep-game-"); env = {**os.environ, "HOME": tmp, "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_RELAY": "off"}
    sp = subprocess.Popen(["node", "server/index.js", "--port", str(PORT), "--dir", os.path.join(tmp, "t"), "--ollama", "http://localhost:9"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    try:
        for _ in range(100):
            try: urllib.request.urlopen(SRV + "/api/health"); break
            except Exception: time.sleep(0.15)
        tok = req("/bootstrap", "POST", {"name": "Rae", "tribe": "Arcade"})["token"]
        move = "([s, t]) => TribeLocalSetup.host.importTo(s, t, { noReload: true, step() {} }).then(r => ({ id: r.projects[0].id }), e => ({ error: e.message }))"
        def there(p, what):
            names = [x["path"] for x in req("/code/tree", token=tok, project=p)["entries"]]; assert {"index.html", "snake.js", "config.js"} <= set(names) and "builds" not in names, (what, names)
            assert "stepMs: 55" in req("/code/file?path=config.js", token=tok, project=p)["text"], what
            page = req("/preview/token", "POST", {}, tok, p); assert b"snake.js" in urllib.request.urlopen(SRV + page["path"]).read(), what
            band = req("/dash/band", token=tok, project=p)["band"]; assert band["pick"] == "app", (what, band)
        for what, answers in (("a host of today", []), ("a host from before", [404]), ("a host that fails once", [500])):
            pg = web(b); st = idea(pg, "A snake game for our group"); assert st["saved"], st
            pg.evaluate("TribeClient.api('/projects/' + TribeClient.project() + '/flint/starter-config', { method: 'POST', body: { starter: 'snake', values: { stepMs: 55 } } })")
            if answers == [404]: pg.route("**/flint/bring", lambda r: r.fulfill(status=404, content_type="application/json", body='{"error":"no such route"}'))
            if answers == [500]:
                pg.route("**/flint/bring", lambda r: r.fulfill(status=500, content_type="application/json", body='{"error":"the disk is full"}'))
                n = len(req("/projects", token=tok)["projects"]); r = pg.evaluate(move, [SRV, tok])
                assert "still safe on this device" in r.get("error", ""), r; assert "snake.js" in pg.evaluate(FILES) and pg.evaluate("TribeOffline.solo()"), "everything is still in the browser"
                pg.unroute("**/flint/bring"); r = pg.evaluate(move, [SRV, tok]); assert len(req("/projects", token=tok)["projects"]) == n + 1, "Try again makes no second project"
            else: r = pg.evaluate(move, [SRV, tok])
            assert "id" in r, (what, r); there(r["id"], what); pg.context.close()
    finally: sp.terminate()


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self): self.send_header("Cache-Control", "no-store"); super().end_headers()

def main():
    threading.Thread(target=http.server.ThreadingHTTPServer(("127.0.0.1", WEB), functools.partial(H, directory=str(UI))).serve_forever, daemon=True).start()
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
        kept(b); print("kept ok"); moves(b); print("moves ok"); b.close()
    assert not errors, errors
    print("e2e_keep_game: ok")

if __name__ == "__main__": main()
