"""The Code page (app/ui/repo.js, server/repo.js, server/drift.js) and the way back to the Work board (app/ui/shell.js).

A project whose code has a copy on (a pretend) GitHub. The page shows the branch open in TribeCode beside the one on
GitHub and says what is new on each side; every branch keeps its whole name, and origin/HEAD is not listed as a branch.
From Code, the "Work board" row opens the Work board (it opened Code again, 2026-12-24). A branch opened in another
program shows as soon as the page opens. A branch GitHub doesn't have, an older version, no GitHub, no code: each says so.
Usage: python app/test/e2e_code_page.py"""
import json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 6250 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
BASE = f"http://127.0.0.1:{PORT}"
LONG = "milo/a-long-branch-name-that-used-to-be-cut-to-two-letters"


def main():
    tmp = tempfile.mkdtemp(prefix="tribe-code-"); work = tempfile.mkdtemp(prefix="code-src-")
    bare, repo = os.path.join(work, "github.com", "milo", "lantern.io.git"), os.path.join(work, "lantern")   # a dot in the name, as GitHub Pages sites have
    env = {**os.environ, "GIT_AUTHOR_NAME": "Milo", "GIT_AUTHOR_EMAIL": "milo@x", "GIT_COMMITTER_NAME": "Milo", "GIT_COMMITTER_EMAIL": "milo@x"}
    git = lambda *a, cwd=repo: subprocess.run(["git", *a], cwd=cwd, env=env, check=True, capture_output=True, text=True).stdout.strip()

    def commit(name, text, msg):
        Path(repo, name).write_text(text); git("add", "-A"); git("commit", "-q", "-m", msg)
    seed = os.path.join(work, "seed"); os.makedirs(os.path.dirname(bare))
    git("init", "-q", "--bare", "-b", "main", bare, cwd=work); git("init", "-q", "-b", "main", seed, cwd=work)
    Path(seed, "README.md").write_text("# Lantern\n"); git("add", "-A", cwd=seed); git("commit", "-q", "-m", "Light the first lantern", cwd=seed)
    git("push", "-q", bare, "main", cwd=seed); git("checkout", "-q", "-b", "zed/night", cwd=seed)
    Path(seed, "night.js").write_text("1\n"); git("add", "-A", cwd=seed); git("commit", "-q", "-m", "Night level", cwd=seed); git("push", "-q", bare, "zed/night", cwd=seed)
    git("clone", "-q", bare, repo, cwd=work)
    commit("map.js", "1\n", "A map to walk on")   # one saved change GitHub doesn't have
    git("branch", LONG)

    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", tmp, "--ollama", "http://localhost:9"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                           env={**env, "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_REPO_POLL_MS": "600000"})   # no rounds of its own: what shows is what opening the page asked for

    def api(path, method="GET", body=None, token=None, project=None):
        h = {"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {}), **({"X-Project": project} if project else {})}
        return json.loads(urllib.request.urlopen(urllib.request.Request(BASE + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers=h), timeout=30).read())
    errors = []
    try:
        for _ in range(80):
            try: api("/health"); break
            except Exception: time.sleep(0.25)
        token = api("/bootstrap", "POST", {"name": "Milo"})["token"]
        lan = api("/projects", "POST", {"path": repo}, token)["project"]["id"]; bare_pj = api("/projects", "POST", {"name": "Sketches"}, token)["project"]["id"]
        for t in ("Build the night level", "Menu music"): api("/tasks", "POST", {"title": t}, token, lan)
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])

            def opened(**kw):
                pg = b.new_context(**kw).new_page()
                pg.on("pageerror", lambda e: "sandboxed" not in str(e) and errors.append(str(e)))
                pg.add_init_script("try { localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Milo', onboarded: true, server: { url: '%s', token: '%s' } })) } catch {}" % (BASE, token))
                pg.goto(BASE + "/?skipIntro=1"); pg.wait_for_function("window.TribeClient && TribeClient.connected() && !!TribeClient.state().me && window.TribeProjects && TribeProjects.loaded()", timeout=30000)
                pg.evaluate("id => TribeProjects.switchTo(id, 'home')", lan); pg.wait_for_function("id => TribeClient.project() === id", arg=lan)
                return pg
            pg = opened(viewport={"width": 1400, "height": 900})
            says = lambda sel, text: pg.wait_for_function("([s, t]) => { const e = document.querySelector(s); return !!e && e.offsetParent !== null && e.innerText.includes(t); }", arg=[sel, text], timeout=15000)
            again = lambda: (pg.evaluate("TribeApp.show('home')"), pg.evaluate("TribeApp.show('repo')"))

            # ---- 1. both branches, side by side, and what is new
            pg.click("#pin-repo [data-pnav='repo']"); says("#rp-here", "main"); says("#rp-there", "main"); says("#rp-say", "1 saved change to send")
            assert pg.locator("#repo-sub a").get_attribute("href") == "https://github.com/milo/lantern.io", "a repository with a dot in its name is on GitHub too"
            assert pg.locator("a.rp-side").get_attribute("href") == "https://github.com/milo/lantern.io/tree/main"
            says("#br-list", LONG)
            names = pg.locator("#br-list .br-main b").all_inner_texts()
            assert names[0] == "main" and set(names) == {"main", LONG, "zed/night"}, f"every branch once, and nothing called origin: {names}"
            cut = pg.evaluate("[...document.querySelectorAll('#br-list .br-main b, #repo-strip .rp-br span')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible').map(e => e.textContent)")
            assert not cut, f"names cut off: {cut}"
            assert "Only in TribeCode" in pg.locator(f"[data-br='{LONG}']").inner_text() and "Only in TribeCode" not in pg.locator("[data-br='zed/night']").inner_text()
            assert pg.locator("#cr-card").is_hidden() and pg.locator("#int-card").is_hidden(), "a box with nothing in it stays away"
            assert pg.locator("#view-tabs").is_hidden() and pg.inner_text("#view-repo h1").strip() == "Code", "Code is a page of its own, without the Work board's tabs"

            # ---- 2. and back: the Work board row opens the Work board, every time, also on the tab it was left on
            for _ in range(2):
                pg.click("#nest-ws-tasks"); pg.wait_for_selector("#view-tasks:not(.hidden)", timeout=5000)
                assert pg.locator("#view-repo").is_hidden() and "on" in pg.get_attribute("#nest-ws-tasks", "class")
                pg.click("#pin-repo [data-pnav='repo']"); pg.wait_for_selector("#view-repo:not(.hidden)")
            pg.click("#nest-ws-tasks"); pg.click("#wt-calendar"); pg.wait_for_selector("#view-calendar:not(.hidden)")
            pg.click("#pin-repo [data-pnav='repo']"); pg.click("#nest-ws-tasks"); pg.wait_for_selector("#view-calendar:not(.hidden)", timeout=5000)
            pg.click("#nest-overview"); pg.wait_for_function("document.body.dataset.view === 'home'")
            pg.evaluate("localStorage.setItem('tribecode.tab.tasks', 'repo')")   # as an older version left it behind
            pg.click("#nest-ws-tasks"); pg.wait_for_selector("#view-tasks:not(.hidden)", timeout=5000)
            tab = pg.context.new_page(); tab.goto(BASE + "/?skipIntro=1#/tasks/repo"); tab.wait_for_selector("#view-repo:not(.hidden) #rp-here", timeout=15000); tab.close()   # its address still works, in a new tab

            # ---- 3. another branch opened in another program, one GitHub doesn't have, an older version
            pg.click("#pin-repo [data-pnav='repo']"); says("#rp-here", "main")
            git("checkout", "-q", LONG); again(); says("#rp-here", LONG); says("#rp-there", "Not there yet")
            ship = api("/ship", token=token, project=lan); assert ship["count"] == 1, f"only what the branch adds counts as new: {ship['count']}"
            git("checkout", "-q", "--detach", "HEAD~1"); again(); says("#rp-here", "An older version"); says("#rp-there", "Not there yet")
            ship = api("/ship", token=token, project=lan); assert not ship["canShip"] and "Open a branch" in ship["blocker"], ship["blocker"]

            # ---- 4. something newer on GitHub: Update now brings it in
            git("checkout", "-q", "main"); git("reset", "-q", "--hard", "origin/main")
            git("checkout", "-q", "main", cwd=seed); Path(seed, "menu.js").write_text("1\n"); git("add", "-A", cwd=seed); git("commit", "-q", "-m", "A start menu", cwd=seed); git("push", "-q", bare, "main", cwd=seed)
            again(); pg.click("#repo-refresh"); says("#rp-say", "1 new change to get"); says("#repo-strip", "A start menu")
            pg.click("#ap-sync-now"); says("#rp-say", "Both are the same"); assert Path(repo, "menu.js").exists()

            # ---- 5. a phone: nothing sticks out, and the way back works there too
            ph = opened(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
            ph.evaluate("TribeApp.show('repo')"); ph.wait_for_selector("#rp-there"); ph.wait_for_timeout(300)
            wide = ph.evaluate("[...document.querySelectorAll('#view-repo *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.id || e.className)")
            assert not wide, f"sticks out on a phone: {wide[:5]}"
            small = ph.evaluate("[...document.querySelectorAll('#view-repo .rp-acts .btn, #br-list .br-act > *')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 36).map(e => e.id || e.className)")
            assert not small, f"too small to tap: {small}"

            # ---- 6. no GitHub, and no code at all: the project before goes at once
            git("remote", "remove", "origin"); pg.click("#repo-refresh"); says("#repo-strip", "Not connected")
            pg.evaluate("id => TribeProjects.switchTo(id, 'repo')", bare_pj); says("#repo-strip", "No code here yet")
            assert pg.locator("#br-card").is_hidden() and pg.locator("#ship-card").is_hidden() and "lantern" not in pg.inner_text("#view-repo").lower()

            # ---- 7. a project opened for the first time: its code is still being read, and the finished reading comes in before
            # the page has all its answers. The older answer won, and the page stayed on "Reading the code…" (2026-12-24)
            new = os.path.join(work, "new"); git("clone", "-q", bare, new, cwd=work); newest = api("/projects", "POST", {"path": new}, token)["project"]["id"]
            pg.evaluate("() => { const told = new Promise(ok => TribeClient.on('repo', ok)), f = window.fetch; window.fetch = async (...a) => { if (/\\/changes$/.test(String(a[0]))) await told; return f(...a); }; }")
            pg.evaluate("id => { TribeProjects.switchTo(id, 'repo'); }", newest); says("#rp-here", "main"); says("#rp-say", "Both are the same")
            b.close()
        assert not errors, errors
        print("e2e_code_page: passed")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
