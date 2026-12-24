"""Where is my stuff? (docs/WHERE-IS-MY-STUFF.md, USER-JOURNEY item 6).

In a tribe: one sheet lists every copy (the tribe with its folder, GitHub, a download) and says how many places the
work is in; Download as a zip gives a real zip with the README, the tasks and every doc, and the verdict then counts
it; Flint and the status card both open the sheet; a friend sees whose computer the tribe is on. A project's real
files come out of the latest version's tar (untar, with a long path). Only in this browser: the amber verdict, the
zip, and one note after real work, once. No sideways scroll at 390px.

Usage: python app/test/e2e_my_stuff.py
"""
import os; os.environ.setdefault("TRIBE_LOOK_STILL", "0")   # about what opens by itself (docs/BATCH-TESTING.md)
import base64, functools, http.server, io, json, os, shutil, subprocess, sys, tarfile, tempfile, threading, time, urllib.request, zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 5657 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
SPORT = 5658 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
BASE = f"http://127.0.0.1:{PORT}"
STATIC = f"http://127.0.0.1:{SPORT}"


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def api(path, method="GET", body=None, token=None):
    h = {"Content-Type": "application/json"}
    if token: h["Authorization"] = "Bearer " + token
    req = urllib.request.Request(BASE + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers=h)
    with urllib.request.urlopen(req, timeout=15) as r: return json.loads(r.read() or b"{}")


def seed(ctx, name, token, url=BASE):
    ctx.add_init_script("try { if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify(%s)); } catch (e) {}"
                        % json.dumps({"name": name, "onboarded": True, "tour": {"done": True}, "server": {"url": url, "token": token}}))


def ready(pg):
    pg.goto(BASE + "/"); pg.wait_for_function("!!(window.TribeClient && TribeClient.connected() && window.TribeMyStuff && document.body.dataset.view === 'chat')", timeout=30000)


def rows(pg):
    return pg.evaluate("[...document.querySelectorAll('#stuff [data-stuff-row]')].map(r => [r.dataset.stuffRow, r.classList.contains('is-missing'), r.innerText])")


def ask(pg, q):
    before = pg.evaluate("TribeFlint.thread().length")
    pg.evaluate("q => TribeFlint.ask(q)", q)
    pg.wait_for_function("n => TribeFlint.thread().length >= n + 2 && TribeFlint.thread().slice(-1)[0].role !== 'me'", arg=before, timeout=20000)
    return pg.evaluate("TribeFlint.thread().slice(-1)[0]")


def main():
    tmp = Path(tempfile.mkdtemp(prefix="my-stuff-"))
    env = {**os.environ, "TRIBE_NO_DOWNLOAD": "1", "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_NO_REVEAL": "1", "TRIBE_DESKTOP_DIR": str(tmp / "desk")}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"],
                           stdout=open(tmp / "server.log", "w"), stderr=subprocess.STDOUT, env=env)
    st = http.server.ThreadingHTTPServer(("127.0.0.1", SPORT), functools.partial(Quiet, directory=str(ROOT / "app" / "ui")))
    threading.Thread(target=st.serve_forever, daemon=True).start()
    errs = []
    try:
        for _ in range(80):
            try: urllib.request.urlopen(BASE + "/api/health", timeout=1); break
            except Exception: time.sleep(0.25)
        host = api("/bootstrap", "POST", {"name": "Camp"}); htok = host["token"]
        api("/tasks", "POST", {"title": "Draw the map"}, token=htok); api("/tasks", "POST", {"title": "Write the intro"}, token=htok)
        api("/docs", "POST", {"title": "Plan", "body": "# Plan\n\nShip the demo on Friday."}, token=htok)

        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            ctx = b.new_context(viewport={"width": 1400, "height": 900}, accept_downloads=True); seed(ctx, "Camp", htok)
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e))); ready(pg)

            # 1. in a tribe, on the computer that runs it
            pg.evaluate("TribeMyStuff.open()"); pg.wait_for_selector("#stuff #stuff-verdict")
            r = rows(pg); ids = [x[0] for x in r]
            assert ids == ["tribe", "github", "zip"], ids
            assert "On this computer, in the folder " in r[0][2] and str(tmp / "tribe") in r[0][2] and "Open the folder" in r[0][2], r[0]
            assert r[1][1] and "Connect GitHub" in r[1][2], r[1]
            assert "Download as a zip" in r[2][2] and "Download the whole tribe" in r[2][2], r[2]
            assert "one place: the tribe" in pg.inner_text("#stuff-verdict") and pg.get_attribute("#stuff-verdict", "class").endswith("is-warn")
            assert pg.evaluate("(() => { const s = getComputedStyle(document.getElementById('stuff')); return s.boxShadow === 'none' && s.backgroundImage === 'none'; })()"), "flat matte"

            # 2. Download as a zip: a real zip with the README, the tasks and the doc; then it counts as a second place
            with pg.expect_download() as dl: pg.click("#stuff [data-stuff=zip]")
            z = zipfile.ZipFile(dl.value.path()); names = sorted(z.namelist())
            assert names == ["README.md", "TASKS.md", "docs/plan.md"], names
            assert "Draw the map" in z.read("TASKS.md").decode() and "Ship the demo on Friday." in z.read("docs/plan.md").decode()
            assert dl.value.suggested_filename.endswith(".zip")
            pg.wait_for_function("document.querySelector('#stuff-verdict') && document.querySelector('#stuff-verdict').dataset.n === '2'")
            assert "2 places" in pg.inner_text("#stuff-verdict") and "is-ok" in pg.get_attribute("#stuff-verdict", "class")
            assert "Saved just now" in [x for x in rows(pg) if x[0] == "zip"][0][2]
            pg.keyboard.press("Escape"); pg.wait_for_selector("#stuff", state="detached")

            # 3. a project's real files come out of the latest version's tar, long paths too
            buf = io.BytesIO(); long = "src/" + "deep/" * 30 + "file.txt"
            with tarfile.open(fileobj=buf, mode="w", format=tarfile.PAX_FORMAT) as t:
                for n, body in (("index.html", b"<h1>hi</h1>"), (long, b"long"), ("img/dot.bin", bytes([0, 255, 7]))):
                    ti = tarfile.TarInfo(n); ti.size = len(body); t.addfile(ti, io.BytesIO(body))
            got = pg.evaluate("b64 => TribeMyStuff.untar(Uint8Array.from(atob(b64), c => c.charCodeAt(0))).map(([n, d]) => [n, [...d]])", base64.b64encode(buf.getvalue()).decode())
            assert [g[0] for g in got] == ["index.html", long, "img/dot.bin"], [g[0][:40] for g in got]
            assert bytes(got[0][1]) == b"<h1>hi</h1>" and got[2][1] == [0, 255, 7]

            # 4. Flint answers and opens it; the status card has the link
            a = ask(pg, "where is my stuff?"); assert "2 places" in a["text"], a
            pg.locator("#flint button, .flint-acts button", has_text="Where is my stuff?").last.click(); pg.wait_for_selector("#stuff #stuff-verdict")
            pg.click("#stuff header [data-stuff=close]"); pg.wait_for_selector("#stuff", state="detached")
            a = ask(pg, "download this project as a zip"); assert "One zip" in a["text"], a
            assert "Where is my stuff?" in pg.evaluate("TribeStatus.panel()")
            pg.evaluate("TribeStatus.act('stuff')"); pg.wait_for_selector("#stuff #stuff-verdict"); pg.keyboard.press("Escape")

            # 5. a friend, on a phone: whose computer it is on, this phone's copy, and the same download
            code = api("/invites", "POST", {"maxUses": 1}, token=htok)["invite"]["code"]
            maya = api("/join", "POST", {"code": code, "name": "Maya"})
            c2 = b.new_context(viewport={"width": 390, "height": 844}, accept_downloads=True); seed(c2, "Maya", maya["token"])
            ph = c2.new_page(); ph.on("pageerror", lambda e: errs.append(str(e))); ready(ph)
            ph.evaluate("TribeMyStuff.open()"); ph.wait_for_selector("#stuff.sheet #stuff-verdict")
            r = rows(ph); assert [x[0] for x in r] == ["tribe", "here", "github", "zip"], r
            assert "Open the folder" not in r[0][2] and "Download the whole tribe" not in r[3][2], "host-only buttons stay with the host"
            assert r[1][2].startswith("This phone"), r[1]
            with ph.expect_download() as dl: ph.click("#stuff [data-stuff=zip]")
            assert "docs/plan.md" in zipfile.ZipFile(dl.value.path()).namelist()
            assert ph.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "no sideways scroll at 390px"
            assert ph.evaluate("[...document.querySelectorAll('#stuff .stuff-acts .btn, #stuff .stuff-foot .btn')].every(x => x.getBoundingClientRect().height >= 44)"), "44px touch targets"
            c2.close()

            # 6. only in this browser: amber verdict, the zip, and one note after real work
            c3 = b.new_context(viewport={"width": 1400, "height": 900}, accept_downloads=True); seed(c3, "Rae", "", url="")
            so = c3.new_page(); so.on("pageerror", lambda e: errs.append(str(e)))
            so.goto(STATIC + "/?skipIntro=1"); so.wait_for_function("!!(window.TribeOffline && window.TribeMyStuff)", timeout=20000)
            so.evaluate("TribeOffline.start('solo')"); so.wait_for_function("TribeOffline.solo() && TribeClient.connected()", timeout=15000)
            assert so.evaluate("TribeMyStuff.nudge(true)") is False, "no note before there is real work"
            for i in range(5): so.evaluate("t => TribeClient.api('/tasks', { method: 'POST', body: { title: t } })", f"Task {i}")
            so.evaluate("TribeMyStuff.open()"); so.wait_for_selector("#stuff #stuff-verdict")
            r = rows(so); ids = [x[0] for x in r]
            assert ids[0] == "here" and ids[-2:] == ["zip", "tribe"] and "github" in ids, ids
            assert "lives only in this browser" in so.inner_text("#stuff-verdict") and "is-warn" in so.get_attribute("#stuff-verdict", "class")
            assert "lost if this browser" in r[0][2], r[0]
            so.keyboard.press("Escape"); so.wait_for_selector("#stuff", state="detached")
            assert so.evaluate("TribeMyStuff.nudge()") is True and "lives only in this browser" in so.inner_text(".toast")
            assert so.evaluate("TribeMyStuff.nudge()") is False, "at most once a week"
            so.click(".toast .toast-act"); so.wait_for_selector("#stuff #stuff-verdict")
            with so.expect_download() as dl: so.click("#stuff [data-stuff=zip]")
            assert "TASKS.md" in zipfile.ZipFile(dl.value.path()).namelist()
            so.wait_for_function("document.querySelector('#stuff-verdict') && document.querySelector('#stuff-verdict').dataset.n === '2'")
            assert so.evaluate("TribeMyStuff.nudge(true)") is False, "a fresh download is a copy: no note"
            b.close()
        assert not errs, errs
        print("e2e_my_stuff: OK (every copy on one sheet, the verdict, a real zip, untar, Flint, the status card, a friend on a phone, only-in-this-browser note)")
    finally:
        srv.terminate(); st.shutdown()
        try: srv.wait(timeout=5)
        except Exception: srv.kill()
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
