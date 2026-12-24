"""Connect GitHub with the web sign-in (docs/GITHUB-CONNECT.md: app/ui/github.js, server/github-auth.js,
relay/src/ghauth.mjs). GitHub (fakegithub.js) and the relay's broker (ghbroker.js) are local stand-ins.
In Settings > GitHub, Connect GitHub shows no code: a "Approve TribeCode on the GitHub tab" line, and a new tab goes
tribe -> broker -> GitHub -> broker -> tribe, says "GitHub is linked", and the settings row turns into @web-user by
itself, also with the offline worker (sw.js) in charge. When GitHub no longer knows the sign-in, a notification says so, and a tap on it opens that row, which says why
and offers Connect GitHub again. No page errors.
Usage: python app/test/e2e_gh_web_signin.py"""
import json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OFF = int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
PORT, GH_PORT, BR_PORT = 7780 + OFF, 7781 + OFF, 7782 + OFF
BASE, GH, BR = f"http://127.0.0.1:{PORT}", f"http://127.0.0.1:{GH_PORT}", f"http://127.0.0.1:{BR_PORT}"
errors = []


def wait(url):
    for _ in range(200):
        try: urllib.request.urlopen(url, timeout=2); return
        except Exception: time.sleep(0.15)
    raise SystemExit("did not start: " + url)


def main():
    tmp = tempfile.mkdtemp(prefix="ghweb-e2e-")
    env = {**os.environ, "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_NO_REVEAL": "1", "NO_PROXY": "127.0.0.1,localhost", "HOME": tmp,
           "TRIBE_GITHUB_API": GH, "TRIBE_GITHUB_WEB": GH, "TRIBE_GITHUB_CLIENT_ID": "Iv23liTestApp0001", "TRIBE_GITHUB_BROKER": BR}
    procs = [subprocess.Popen(["node", str(ROOT / "app/test/fakegithub.js"), str(GH_PORT)], stdout=subprocess.DEVNULL),
             subprocess.Popen(["node", str(ROOT / "app/test/ghbroker.js"), str(BR_PORT), GH], stdout=subprocess.DEVNULL)]
    wait(BR + "/gh/health")
    def tribe():
        procs.append(subprocess.Popen(["node", str(ROOT / "server/index.js"), "--port", str(PORT), "--dir", tmp + "/tribe", "--ollama", "http://localhost:9"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
    def github(**say):
        urllib.request.urlopen(urllib.request.Request(GH + "/_fake/web", method="POST", data=json.dumps(say).encode(), headers={"Content-Type": "application/json"})).read()
    tribe()
    try:
        wait(BASE + "/api/health"); time.sleep(0.5); github(expires=60)   # a sign-in that has to be renewed at the next start
        r = urllib.request.Request(BASE + "/api/bootstrap", method="POST", data=json.dumps({"name": "Camp"}).encode(), headers={"Content-Type": "application/json"})
        camp = json.loads(urllib.request.urlopen(r).read())["token"]
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            ctx = b.new_context(viewport={"width": 1280, "height": 860})
            ctx.add_init_script("try { localStorage.setItem('tribecode.helpers.v1', JSON.stringify({flint:1,brain:1,ai:1})); localStorage.setItem('tribecode.settings.v1', JSON.stringify({name: 'Camp', onboarded: true, tour: {done: true}, server: {url: '%s', token: '%s'}})) } catch (e) {}" % (BASE, camp))
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(BASE + "/?skipIntro=1", wait_until="domcontentloaded", timeout=90000)
            pg.wait_for_function("window.TribeClient && TribeClient.connected() && window.TribeSettings && window.TribeGitHub", timeout=30000)
            pg.evaluate("TribeSettings.open('projects', 'set-github')"); pg.wait_for_selector("#set-github [data-gh='start']", timeout=15000)
            pg.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.controller", timeout=60000)   # the offline worker is in charge, as from anybody's second visit on
            with ctx.expect_page() as pop:
                pg.click("#set-github [data-gh='start']")
            tab = pop.value
            pg.wait_for_selector("#set-github .gh-webwait", timeout=10000)
            assert pg.locator("#set-github #gh-code").count() == 0, "no code to type"
            tab.wait_for_load_state("domcontentloaded")
            tab.wait_for_function("document.body && document.body.innerText.includes('GitHub is linked')", timeout=20000)
            pg.wait_for_function("(document.querySelector('#set-github #gh-login') || {}).textContent === '@web-user'", timeout=20000)

            # GitHub no longer knows it (taken back there, or a copy of it was renewed somewhere else)
            pg.evaluate("TribeSettings.close()"); github(forget=True)
            procs[-1].terminate(); procs[-1].wait(); tribe(); wait(BASE + "/api/health")
            row = ".nf-item[data-view='github']"
            pg.wait_for_function(f"document.querySelector(\"{row}\")", timeout=40000)
            pg.evaluate("TribeNotify.openInbox()"); pg.wait_for_selector(row, timeout=10000)
            assert "GitHub ended your sign-in" in pg.inner_text(row) and "press Revoke next to TribeCode" in pg.inner_text(row), pg.inner_text(row)
            pg.click(row + " .nf-title span"); pg.wait_for_selector("#set-github .gh-note", timeout=10000)
            assert pg.inner_text("#set-github .gh-note") == "GitHub ended the sign-in of @web-user. Connect GitHub again."
            assert pg.is_visible("#set-github [data-gh='start']") and pg.locator("#gh-login").count() == 0
            b.close()
        assert not errors, errors
        print("e2e_gh_web_signin: passed")
    finally:
        for p in procs: p.terminate()


if __name__ == "__main__":
    main()
