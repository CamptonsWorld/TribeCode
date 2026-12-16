"""A copy on your own computer, and your own line on GitHub, for every member (app/ui/mycopy.js, server/mycopy.js;
wave 6 of docs/AI-HELPERS-AND-OVERSIGHT.md). GitHub is a stand-in (fakegithub.js).

A member who did not set the backup up opens the Backup on GitHub card and sees A copy on your computer: Open in
GitHub Desktop, and the one line for a terminal with Copy. Under Your own line she is asked to connect her own GitHub
first; that opens the connect sheet. Once linked, Start my own line makes people/<name> on the tribe's project with
her own sign-in, and the card shows Ask to bring it in. 390px wide: it fits and the buttons are 36px tall.
Screenshots: docs/screenshots/mycopy-1400.png, mycopy-390.png.
Usage: python3 app/test/e2e_mycopy.py   (TRIBE_PORT_OFFSET to run beside other suites)
"""
import json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OFF = int(os.environ.get("TRIBE_PORT_OFFSET", "0")); PORT = 6870 + OFF; GH_PORT = 6880 + OFF
BASE = f"http://localhost:{PORT}"; GH = f"http://127.0.0.1:{GH_PORT}"
SHOTS = ROOT / "docs" / "screenshots"


def call(path, token=None, body=None, method=None, base=None):
    h = {"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})}
    req = urllib.request.Request((base or BASE) + path, method=method or ("POST" if body is not None else "GET"), data=json.dumps(body).encode() if body is not None else None, headers=h)
    with urllib.request.urlopen(req, timeout=30) as r: return json.loads(r.read().decode() or "{}")


def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-mycopy-", dir="/tmp"))
    fake = subprocess.Popen(["node", str(ROOT / "app" / "test" / "fakegithub.js"), str(GH_PORT)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    env = {**os.environ, "HOME": str(tmp), "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_CLAUDE_BIN": str(tmp / "none"), "TRIBE_GITHUB_API": GH, "TRIBE_GITHUB_GIT": str(tmp / "gh"), "NO_PROXY": "127.0.0.1,localhost"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], stdout=open(tmp / "server.log", "w"), stderr=subprocess.STDOUT, env=env)
    errors = []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(BASE + "/api/health"); break
            except Exception: time.sleep(0.1)
        host = call("/api/bootstrap", body={"name": "Camp"})["token"]
        pid = call("/api/projects", host)["projects"][0]["id"]
        code = call("/api/invites", host, {})["invite"]["code"]; dani = call("/api/join", body={"code": code, "name": "Dani Lee"})["token"]
        call("/api/github/token", host, {"token": "ghp_CamptonsWorld_" + "x" * 24})
        (tmp / "gh" / "CamptonsWorld").mkdir(parents=True); subprocess.run(["git", "init", "-q", "--bare", "-b", "main", str(tmp / "gh" / "CamptonsWorld" / "Game.git")], check=True)
        call(f"/api/projects/{pid}/sync", host, {"kind": "github", "repo": "CamptonsWorld/Game", "branch": "main"}, "PUT")
        call("/_fake/inject", body={"line": "main", "path": "index.html", "text": "<h1>Game</h1>", "login": "CamptonsWorld"}, base=GH)
        seed = "try { localStorage.setItem('tribecode.settings.v1', JSON.stringify({name: 'Dani Lee', onboarded: true, tour: {done: true}, server: {url: %s, token: %s}})) } catch (e) {}" % (json.dumps(BASE), json.dumps(dani))
        card = "(async () => { const o = document.querySelector('#myc-card'); if (o) o.remove(); const d = document.createElement('div'); d.id = 'myc-card'; document.body.prepend(d); d.style.cssText = 'position:fixed;top:0;left:0;width:' + Math.min(460, innerWidth) + 'px;max-height:100vh;overflow:auto;z-index:99999;background:var(--canvas);padding:12px;box-sizing:border-box'; await TribeGitHubConnect.backup(d, { pid: '%s' }); })()" % pid
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            ctx = b.new_context(viewport={"width": 1400, "height": 900}, permissions=["clipboard-read", "clipboard-write"])
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e))); pg.add_init_script(seed)
            pg.goto(BASE + "/?skipIntro=1"); pg.wait_for_function("window.TribeClient && TribeClient.connected() && window.TribeGitHubConnect && window.TribeMyCopy", timeout=20000)
            pg.evaluate("window.open = () => null")

            # ---------- a member sees how to get a copy ----------
            pg.evaluate(card); pg.wait_for_selector("#myc-card .myc", state="attached", timeout=10000)
            assert not pg.evaluate("document.querySelector('#myc-card .myc').open"), "folded shut until asked for"
            assert pg.text_content("#myc-card .myc-sum") == "Get a copy on your computer"
            pg.click("#myc-card .myc-sum")
            assert pg.get_attribute("#myc-card [data-myc='desktop']", "href") == "x-github-client://openRepo/https://github.com/CamptonsWorld/Game"
            assert pg.text_content("#myc-card [data-myc-text='clone']") == "git clone https://github.com/CamptonsWorld/Game.git"
            pg.evaluate("document.querySelector('#myc-card .myc-term').open = true"); pg.click("#myc-card [data-myc-copy='clone']")
            assert pg.evaluate("navigator.clipboard.readText()") == "git clone https://github.com/CamptonsWorld/Game.git"
            assert pg.text_content("#myc-card [data-myc-copy='clone']") == "Copied"
            words = pg.inner_text("#myc-card .myc")
            for w in ("repo", "merge", "sync", " host", "pull request"): assert w not in words.lower(), w
            # no GitHub link of her own yet: she is asked to connect first
            assert pg.get_attribute("#myc-card [data-myc-line]", "data-myc-line") == "link" and "people/dani-lee" in pg.text_content("#myc-card [data-myc-line]")
            pg.click("#myc-card [data-myc='link']"); pg.wait_for_selector("#ghc-sheet", timeout=10000)
            pg.keyboard.press("Escape")

            # ---------- with her own link: Start my own line ----------
            call("/api/github/token", dani, {"token": "ghp_DaniDownloads_" + "y" * 24})
            pg.evaluate(card); pg.wait_for_selector("#myc-card [data-myc='line']", state="attached", timeout=10000); pg.click("#myc-card .myc-sum")
            pg.evaluate("document.querySelector('#myc-card .myc').scrollIntoView({ block: 'center' })")
            SHOTS.mkdir(parents=True, exist_ok=True); pg.screenshot(path=str(SHOTS / "mycopy-1400.png"))
            pg.click("#myc-card [data-myc='line']"); pg.wait_for_selector("#myc-card [data-myc-line='on']", timeout=10000)
            assert "Your line is on GitHub" in pg.text_content("#myc-card [data-myc-msg]")
            assert pg.get_attribute("#myc-card [data-myc='ask']", "href") == "https://github.com/CamptonsWorld/Game/compare/main...people/dani-lee?expand=1"
            assert pg.text_content("#myc-card [data-myc-text='checkout']") == "git fetch origin && git switch people/dani-lee"
            st = call("/_fake/state", base=GH)
            assert st["refs"]["people/dani-lee"] == st["refs"]["main"] and any(w["line"] == "people/dani-lee" and w["login"] == "DaniDownloads" for w in st["writes"]), st["writes"]

            # ---------- a phone ----------
            ph = b.new_context(viewport={"width": 390, "height": 844}).new_page(); ph.on("pageerror", lambda e: errors.append(str(e))); ph.add_init_script(seed)
            ph.goto(BASE + "/?skipIntro=1"); ph.wait_for_function("window.TribeClient && TribeClient.connected() && window.TribeGitHubConnect && window.TribeMyCopy", timeout=20000)
            ph.evaluate(card); ph.wait_for_selector("#myc-card [data-myc-line='on']", state="attached", timeout=10000); ph.evaluate("document.querySelector('#myc-card .myc').open = true")
            fit = ph.evaluate("(() => { const c = document.querySelector('#myc-card .myc').getBoundingClientRect(); return c.right <= innerWidth + 1 && document.querySelector('#myc-card').scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('#myc-card .myc .btn')].every(x => x.getBoundingClientRect().height >= 36); })()")
            assert fit, "fits a phone, with 36px buttons"
            ph.evaluate("document.querySelector('#myc-card .myc').scrollIntoView({ block: 'start' })"); ph.screenshot(path=str(SHOTS / "mycopy-390.png"))
            b.close()
        assert not errors, errors
        print("e2e_mycopy: OK")
    finally:
        srv.terminate(); fake.terminate()


if __name__ == "__main__":
    main()
