"""Two tabs of one browser, each in a project of its own (app/ui/tribe.js, lastProject).

The browser remembers one open project for a tribe, and the tab that opened one last used to decide for both: after a break in
the line (a sleeping laptop, another Wi-Fi) the first tab stood in the second one's project, and what you wrote went there.
- The line breaks and comes back: each tab is where it was, on the screen too, and what it adds lands in its own project.
- A reload: the same. A new tab opens the project that was opened last.
- Its project was deleted while the line was down: the tab goes Home, as it does when it sees that happen.
No page errors.
Usage: python3 app/test/e2e_tabs_apart.py"""
import json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 7583 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
BASE = f"http://localhost:{PORT}"
errors = []


def main():
    tmp = tempfile.mkdtemp(prefix="tabs-apart-"); srv = None
    env = {**os.environ, "HOME": tmp, "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_RELAY": "off"}

    def api(path, body=None, token=None, project=None, method=None):
        head = {"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {}), **({"X-Project": project} if project else {})}
        req = urllib.request.Request(BASE + "/api" + path, method=method or ("GET" if body is None else "POST"), data=None if body is None else json.dumps(body).encode(), headers=head)
        with urllib.request.urlopen(req, timeout=15) as r: return json.loads(r.read() or b"{}")

    def tribe_on():
        s = subprocess.Popen(["node", str(ROOT / "server/index.js"), "--port", str(PORT), "--dir", tmp + "/tribe", "--ollama", "http://localhost:9"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            try: api("/health"); return s
            except Exception: time.sleep(0.1)
        raise AssertionError("the tribe didn't start")

    try:
        srv = tribe_on(); me = api("/bootstrap", {"name": "Maya"})["token"]
        kite, boat = [api("/projects", {"name": n}, me)["project"]["id"] for n in ("Kite", "Boat")]
        for p, title in ((kite, "Fold the kite"), (boat, "Paint the boat")): api("/tasks", {"title": title}, me, p)
        tasks = lambda p: sorted(t["title"] for t in api("/tasks", None, me, p)["tasks"])
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"]); ctx = b.new_context(viewport={"width": 1300, "height": 850}); ctx.set_default_timeout(15000)
            first = ctx.new_page(); first.goto(BASE + "/robots.txt")
            first.evaluate("s => { localStorage.setItem('tribecode.settings.v1', s); localStorage.setItem('tribecode.intro.v1', 'seen'); }", json.dumps({"name": "Maya", "onboarded": True, "server": {"url": BASE, "token": me}, "checklist": {"setup": True}, "tour": {"done": True}})); first.close()

            def there(t): t.wait_for_function("window.TribeClient && TribeClient.connected() && TribeClient.state().me && window.TribeProjects && TribeProjects.loaded()")

            def tab():
                t = ctx.new_page(); t.on("pageerror", lambda e: errors.append(str(e))); t.goto(BASE + "/?skipIntro=1"); there(t); return t

            def work(t): t.evaluate("TribeApp.show('tasks')"); t.wait_for_selector("#board [data-title]")
            seen = lambda t: (t.evaluate("TribeClient.project()"), t.evaluate("[...document.querySelectorAll('#board [data-title]')].map(x => x.innerText.trim())"))
            def stands(t, project, title, what):
                try: t.wait_for_function("([p, w]) => TribeClient.project() === p && JSON.stringify([...document.querySelectorAll('#board [data-title]')].map(x => x.innerText.trim())) === JSON.stringify([w])", arg=[project, title], timeout=6000)
                except Exception: raise AssertionError(f"{what}: {seen(t)}")

            def pause(meanwhile=lambda: None):
                """the line breaks, and the tribe is back a moment later"""
                nonlocal srv
                for t in (one, two): t.evaluate("window.__back = 0; TribeClient.on('hello', () => window.__back++)")
                ctx.set_offline(True); srv.terminate(); srv.wait(); srv = tribe_on(); meanwhile(); ctx.set_offline(False)
                for t in (one, two): t.wait_for_function("window.__back", timeout=30000)

            one, two = tab(), tab()
            for t, p, title in ((one, kite, "Fold the kite"), (two, boat, "Paint the boat")): t.evaluate("p => TribeProjects.switchTo(p, 'tasks')", p); work(t); stands(t, p, title, "before anything happens")

            pause(); stands(one, kite, "Fold the kite", "the first tab after the break"); stands(two, boat, "Paint the boat", "the second tab after the break")
            one.evaluate("TribeClient.api('/chat/general', { method: 'POST', body: { text: 'The wind is good' } })")
            wrote = lambda p: [m["text"] for m in api("/chat/general", None, me, p)["messages"] if m.get("by") != "system"]
            assert "The wind is good" in wrote(kite) and "The wind is good" not in wrote(boat), ("what you write goes to the project you see", wrote(kite), wrote(boat))

            two.evaluate("TribeProjects.switchTo(%r, 'home')" % kite); two.evaluate("TribeProjects.switchTo(%r, 'tasks')" % boat); work(two)   # the second tab opened one last
            one.reload(); there(one); work(one); stands(one, kite, "Fold the kite", "the first tab after a reload")
            two.evaluate("TribeProjects.switchTo(%r, 'home')" % kite); two.evaluate("TribeProjects.switchTo(%r, 'tasks')" % boat); work(two)
            three = tab(); assert three.evaluate("TribeClient.project()") == boat, "a new tab opens what was opened last"; three.close()

            pause(lambda: api("/projects/" + boat, {"confirm": "Boat"}, me, method="DELETE"))
            two.wait_for_function("document.body.dataset.view === 'hub' && TribeClient.project() !== %r" % boat); stands(one, kite, "Fold the kite", "the tab whose project is still there")
            assert not errors, errors; b.close()
        print("ok e2e_tabs_apart")
    finally:
        if srv: srv.kill()


if __name__ == "__main__":
    main()
