"""Another project, on a slow line: the page you are on lets go of the project before at once, so nobody ticks off or approves
something in the wrong one. (It used to show the one before until every answer was in, up to 3 seconds.)

1. The Work board, the first time: once a card can be seen it stays where it is. (The Overview came a second later and pushed
   the tasks a screen and a half down, from under the mouse.)
2. Work board, Files, Bugs, Proposals, Calendar, Code, Requests and Agents: with every answer 0.4 seconds late, a click on the
   other project. From a quarter of a second on no word of the one before is on the page, and the new one's words come.
3. On a phone: "Up next" on the Dashboard and the Work board follows too. (It kept the other project's task, with Take it.)
   Words you are typing under it stay when a friend adds a task. (They were wiped.)
No page errors.
Usage: python3 app/test/e2e_switch_project.py [page ...]"""
import json, os, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 7620 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
CHROME = "/usr/bin/google-chrome"
LATE, GRACE = 400, 250   # ms: how late each answer is; how long the page may still show the project before
PAGES = [a for a in sys.argv[1:] if not a.startswith("-")] or ["tasks", "docs", "bugs", "board", "calendar", "repo", "requests", "agents"]
errors = []

# Each frame: are words of the project before on the page (WRONG, from GRACE after the switch on), and of the new one (RIGHT)?
WATCH = """([old, now, grace]) => {
  const at = window.__sw = { from: 0, wrong: [], right: 0, stop: false }, main = document.querySelector('#main');
  if (!window.__swOn) { window.__swOn = 1; TribeClient.on('project', () => { window.__sw.from = performance.now(); }); }
  const seen = w => { const t = document.createTreeWalker(main, NodeFilter.SHOW_TEXT); let n; while ((n = t.nextNode())) { const e = n.parentElement;
    if (n.data.includes(w) && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden') return `${e.closest('[id]').id}: ${n.data.trim().slice(0, 40)}`; } return ''; };
  const frame = () => { if (at.stop) return; const ms = at.from ? performance.now() - at.from : 0;
    if (ms > grace) { const w = seen(old); if (w && at.wrong.length < 3) at.wrong.push(`${Math.round(ms)} ms, ${w}`); }
    if (ms && !at.right && seen(now)) at.right = Math.round(ms);
    requestAnimationFrame(frame); }; frame(); }"""
# Each frame: where is the first card of the board, once it can be seen?
STILL = """() => { const tops = window.__tops = []; const frame = () => { const c = document.querySelector('#board [data-col=backlog] .task');
  if (c && c.getClientRects().length && getComputedStyle(c).visibility !== 'hidden') { const y = Math.round(c.getBoundingClientRect().top); if (Math.abs(y - (tops[tops.length - 1] ?? 1e6)) > 2) tops.push(y); }
  requestAnimationFrame(frame); }; frame(); }"""


def main():
    tmp = tempfile.mkdtemp(prefix="switch-project-")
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
        host = api("/bootstrap", {"name": "Maya", "tribe": "Lantern"})["token"]; ids = {}
        for word in ("Alphaword", "Betaword"):   # each project has its own word everywhere
            pid = ids[word] = api("/projects", {"name": word[:-4] + "land"}, host)["project"]["id"]
            folder = Path(tmp, word); folder.mkdir(); (folder / "index.html").write_text(f"<title>{word}</title><h1>{word}</h1>")
            api(f"/projects/{pid}/folder", {"path": str(folder), "gitInit": True}, host, pid, "PUT")
            api("/tasks", {"title": f"{word} task", "due": time.strftime("%Y-%m-%d")}, host, pid); api("/docs", {"title": f"{word} page", "body": f"# {word} page"}, host, pid)
            api("/lanes/items", {"lane": "bug", "title": f"{word} bug"}, host, pid); api("/lanes/items", {"lane": "idea", "title": f"{word} idea"}, host, pid)
            api("/proposals", {"title": f"{word} proposal", "body": word}, host, pid); api("/vision", {"text": f"{word} vision"}, host, pid, "PUT")

        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME if Path(CHROME).exists() else None, args=["--no-proxy-server"])

            def opened(name, **how):
                ctx = b.new_context(locale="en-US", **how); page = ctx.new_page(); page.set_default_timeout(20000); page.on("pageerror", lambda e: "sandboxed" in str(e) or errors.append(f"{name}: {e}"))
                page.add_init_script("localStorage.getItem('tribecode.settings.v1') || localStorage.setItem('tribecode.settings.v1', JSON.stringify({name: 'Maya', onboarded: true, tour: {done: true}, server: {url: location.origin, token: '%s'}}))" % host)
                page.goto(f"http://localhost:{PORT}/?skipIntro=1"); page.wait_for_function("window.TribeClient && TribeClient.connected() && TribeClient.project()"); page.wait_for_timeout(1200)   # past the app's own first page
                page.evaluate("id => TribeProjects.switchTo(id)", ids["Alphaword"]); page.wait_for_function("id => TribeClient.project() === id", arg=ids["Alphaword"])
                line = ctx.new_cdp_session(page); line.send("Network.enable")
                return page, lambda ms: line.send("Network.emulateNetworkConditions", {"offline": False, "latency": ms, "downloadThroughput": -1, "uploadThroughput": -1})

            def switch(page, slow, where, pick):
                old, new = ("Alphaword", "Betaword") if page.evaluate("TribeClient.project()") == ids["Alphaword"] else ("Betaword", "Alphaword")
                page.wait_for_function("w => document.querySelector('#main').innerText.includes(w)", arg=old)
                page.evaluate(WATCH, [old, new, GRACE]); slow(LATE); pick(ids[new])
                page.wait_for_function("() => window.__sw.right", timeout=15000); page.wait_for_timeout(300)
                got = page.evaluate("() => { const s = window.__sw; s.stop = true; return s; }"); slow(0)
                assert not got["wrong"], f"{where}: the project before is still on the page: {got['wrong']}"
                print(f"  {where}: right after {got['right'] / 1000:.1f} s")

            # ---------------- a computer ----------------
            pc, slow = opened("computer", viewport={"width": 1440, "height": 900})
            slow(LATE); pc.evaluate(STILL); pc.click('[data-nav="tasks"]:visible'); pc.wait_for_selector("#lanes-dash .ln-card"); pc.wait_for_timeout(600); slow(0)
            tops = pc.evaluate("window.__tops"); assert len(tops) == 1, f"the first card moves after it can be seen: {tops}"
            print("ok: the Work board stands still once you can see it")
            for view in PAGES:
                pc.evaluate("v => TribeShell.go(v)", view)
                switch(pc, slow, view, lambda pid: pc.click(f'#pj-rail [data-pj-open="{pid}"]'))
            print("ok: the page you are on follows the project at once")

            # ---------------- a phone ----------------
            phone, slow = opened("phone", viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
            for view in ("home", "tasks"):
                phone.evaluate("v => TribeApp.show(v)", view); phone.wait_for_selector(f"#m2-sugg-{view} .m2-si")
                switch(phone, slow, f"phone {view}", lambda pid: phone.evaluate("id => { TribeProjects.switchTo(id); }", pid))
            print("ok: a phone's Up next follows too")
            phone.evaluate("TribeApp.show('home')"); phone.locator("#m2-sugg-home [data-sugg-form] input").press_sequentially("Bring snacks")
            with phone.expect_response(lambda r: r.url.endswith("/api/coord/plan")): api("/tasks", {"title": "A friend's task"}, host, phone.evaluate("TribeClient.project()"))
            phone.wait_for_timeout(200)   # and the list is drawn again
            assert phone.input_value("#m2-sugg-home [data-sugg-form] input") == "Bring snacks", "what you were typing is gone"
            print("ok: a friend's new task doesn't wipe what you are typing")
            b.close()
        assert not errors, errors
        print("e2e_switch_project: OK")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
