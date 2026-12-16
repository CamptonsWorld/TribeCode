"""Desktop Home and an easy start (docs/DESKTOP-HOME-EASY-START.md).

1. A tribe whose only project is still the blank first one (every new desktop tribe) shows your personal parts on Home:
   the start card (compact, on top), Your tasks, Messages with a friend's DM, Your helper's room. Right now steps aside.
2. Home's sidebar has a Messages row with the unread DM count; it opens the Messages window.
3. The bottom-left block is one tidy row: your name and one short word ("Online") on one line, no underline.
4. The desktop app (simulated: http://tauri.localhost under the app's CSP, Tauri stubs) starts its tribe by itself on
   first launch, once Make it yours is done, and Home opens with Messages.
Usage: python app/test/e2e_home_easy.py [--shots]
"""
import json, os, random, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e_demo_desktop as dd

ROOT = Path(__file__).resolve().parents[2]
PORT = 8150 + random.randint(0, 30) + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
BASE = f"http://localhost:{PORT}"
SHOTS = ROOT / "docs" / "screenshots"
TAKE = "--shots" in sys.argv
CHROME = os.environ.get("TRIBE_CHROME", "/usr/bin/google-chrome")
ARGS = ["--no-proxy-server", "--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights,IsolateSandboxedIframes"]


def api(path, method="GET", body=None, token=None, base=BASE):
    req = urllib.request.Request(base + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    try:
        with urllib.request.urlopen(req, timeout=10) as r: return r.status, json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"null")


def up(port):
    for _ in range(80):
        try:
            urllib.request.urlopen(f"http://localhost:{port}/api/health", timeout=1); return
        except Exception: time.sleep(0.25)
    raise AssertionError("server did not start")


def main():
    tmp = Path(tempfile.mkdtemp(prefix="home-easy-"))
    env = {**os.environ, "HOME": str(tmp), "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "NO_PROXY": "127.0.0.1,localhost"}
    env.pop("TRIBE_TEST_TRIBE", None); env.pop("TRIBE_FEATURES_OFF", None)
    procs, errors = [], []
    procs.append(subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"],
                                  stdout=open(tmp / "server.log", "w"), stderr=subprocess.STDOUT, env=env))
    try:
        up(PORT)
        s, boot = api("/bootstrap", "POST", {"name": "Camp"}); assert s == 200, boot

        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME if Path(CHROME).exists() else None, args=ARGS)
            for vw, vh in ((390, 844), (1400, 900)):   # phones first: the friend joins in the desktop pass
                ctx = b.new_context(viewport={"width": vw, "height": vh})
                seed = json.dumps({"name": "Camp", "onboarded": True, "server": {"url": BASE, "token": boot["token"]}})
                ctx.add_init_script(f"if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', {json.dumps(seed)});")
                pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(f"{vw}: {e}"))
                pg.goto(BASE + "/?skipIntro=1&newcomer=1")
                try: pg.wait_for_function("window.TribeHub && window.TribeHomePlus && TribeClient.connected() && TribeNewcomer.blank()", timeout=20000)
                except Exception: print(pg.evaluate("({c: TribeClient.connected(), l: TribeProjects.loaded && TribeProjects.loaded(), list: (TribeProjects.list()||[]).map(p => [p.name, p.untouched])})")); raise
                pg.wait_for_timeout(800)
                pg.evaluate("TribeHub.open('home')")
                # 1. the personal parts under the compact start card
                pg.wait_for_selector("#hub-hero.hub-compact", timeout=8000)
                pg.wait_for_selector("#hub-msgs-slot .hh-row, #hub-msgs-slot li", timeout=10000)
                pg.wait_for_selector("#hp-tasks", timeout=8000)
                pg.wait_for_selector("#hp-room", timeout=8000)
                assert pg.locator("#dash-root").count() == 0, "Right now steps aside while the start card is the hero"
                assert pg.locator("#hub-hero .he-steps").count() == 0, "the compact card keeps only the sentence"
                if TAKE: pg.screenshot(path=str(SHOTS / f"home-easy-{vw}.png"))
                if vw == 1400:
                    # a friend joins and sends a DM: it shows in Home's Messages and on the Messages row
                    s, inv = api("/invites", "POST", {}, boot["token"]); assert s == 200, inv
                    s, jen = api("/join", "POST", {"code": inv["invite"]["code"], "name": "Jen"}); assert s == 200, jen
                    s, mem = api("/members", token=boot["token"])
                    ids = {m["name"]: m["id"] for m in mem["members"]}
                    dm = "dm-" + "-".join(sorted([ids["Camp"], ids["Jen"]]))
                    s, r = api(f"/chat/{dm}", "POST", {"text": "hey Camp, want to make a game?"}, jen["token"]); assert s == 200, r
                    pg.reload(); pg.wait_for_function("window.TribeHub && TribeClient.connected()", timeout=20000); pg.wait_for_timeout(800)
                    pg.evaluate("TribeHub.open('home')")
                    pg.wait_for_function("/Jen/.test((document.querySelector('#hub-msgs-slot') || {}).textContent || '')", timeout=10000)
                    # 2. the Messages row with the DM count, opening the Messages window
                    pg.wait_for_selector("#nest-messages-all", timeout=5000)
                    pg.wait_for_function("(document.querySelector('#nn-messages-all') || {}).textContent === '1'", timeout=10000)
                    # 3. the bottom-left block: one short word on one line, no underline
                    pg.wait_for_function("(document.querySelector('#ub-st') || {}).textContent === 'Online'", timeout=10000)
                    st = pg.evaluate("(() => { const e = document.querySelector('#ub-st'), cs = getComputedStyle(e); return { ws: cs.whiteSpace, td: cs.textDecorationLine, h: e.getBoundingClientRect().height, title: e.title }; })()")
                    assert st["ws"] == "nowrap" and st["td"] == "none" and st["h"] < 20, st
                    assert "friends" in st["title"].lower() or "computer" in st["title"].lower(), st
                    pg.click("#nest-messages-all")
                    pg.wait_for_function("window.TribeMessages && TribeMessages.isOpen()", timeout=5000)
                ctx.close()

            # 4. the desktop app starts its tribe by itself on first launch
            stub = """
              Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
              window.__TAURI_INTERNALS__ = {}; window.__started = 0;
              window.__TAURI__ = { core: { invoke: async (c, a) => {
                  if (c === 'host_start') { await fetch('http://tauri.localhost/__start?port=' + a.port); window.__started++; return 'http://localhost:' + a.port; }
                  if (c === 'host_log') return []; if (c === 'host_status') return window.__started ? 4747 : null; return null; } },
                app: { getVersion: async () => '%s' }, path: { homeDir: async () => '/home/x' },
                window: { getCurrentWindow: () => ({ close: async () => {}, minimize: async () => {}, toggleMaximize: async () => {} }) },
                event: { listen: async () => () => {} }, shell: { open: async () => {} } };
            """ % dd.VERSION

            def route(r, *_):
                if "/__start" in r.request.url:
                    port = int(r.request.url.split("port=")[1])
                    try: urllib.request.urlopen(f"http://localhost:{port}/api/health", timeout=1)
                    except Exception:
                        procs.append(subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(port), "--dir", str(tmp / "desk-tribe"), "--ui", str(dd.UI), "--ollama", "http://localhost:9"],
                                                      stdout=open(tmp / "desk.log", "a"), stderr=subprocess.STDOUT, env=env)); up(port)
                    return r.fulfill(status=200, body="ok")
                return dd.serve(r)

            ctx = b.new_context(viewport={"width": 1400, "height": 900}); ctx.add_init_script(stub); ctx.route("http://tauri.localhost/**", route)
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(f"desktop: {e}"))
            pg.goto("http://tauri.localhost/")
            dd.until(pg, "!!document.querySelector('#pz-skip')", 30, "Make it yours comes first")
            assert not pg.evaluate("window.__started"), "nothing starts before you pick your name"
            pg.evaluate("document.querySelector('#pz-skip').click()")
            dd.until(pg, "!!(window.TribeClient && TribeClient.connected() && (TribeClient.state().me || {}).role === 'host')", 60, "the tribe starts by itself")
            s = pg.evaluate("JSON.parse(localStorage.getItem('tribecode.settings.v1'))")
            assert s["hosting"] and s["tribeHere"], "the next launch starts it again"
            dd.until(pg, "!!document.querySelector('#hub-msgs-slot')", 20, "Home opens with Messages")
            ctx.close(); b.close()
        assert not errors, errors
        print("e2e_home_easy: OK (Home shows Messages, DMs, tasks and helper from day one; Messages row; tidy status; the desktop starts its tribe by itself)")
    finally:
        for pr in procs: pr.kill()


if __name__ == "__main__":
    main()
