"""Changes: what every AI helper changed, on the Agents page (app/ui/aichanges.js, server/aichanges.js; wave 7 of
docs/AI-HELPERS-AND-OVERSIGHT.md).

An AI helper saves a file that goes straight in, then one that waits for an OK. The Changes view lists both, newest
first, with the state in plain words, the helper, the project and the files. The helpers are listed on the left, All
first, with how many changes wait. Picking the helper shows whose it is, awake or asleep, and this week's totals.
The chips narrow the list. After a first look, a new save shows under "New since you last looked". J and K step
through the rows and Enter opens the differences in the Versions sheet. 390px wide: it fits, with 36px targets.
Screenshots: docs/screenshots/ai-changes-1400.png, ai-changes-390.png.
Usage: python3 app/test/e2e_ai_changes.py   (TRIBE_PORT_OFFSET to run beside other suites)
"""
import json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 6890 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"
SHOTS = ROOT / "docs" / "screenshots"
PID = ""


def call(path, token=None, body=None, method=None):
    h = {"Content-Type": "application/json", **({"X-Project": PID} if PID else {}), **({"Authorization": "Bearer " + token} if token else {})}
    req = urllib.request.Request(BASE + path, method=method or ("POST" if body is not None else "GET"), data=json.dumps(body).encode() if body is not None else None, headers=h)
    with urllib.request.urlopen(req, timeout=30) as r: return json.loads(r.read().decode() or "{}")


def tool(key, name, args): return call("/mcp", key, {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": name, "arguments": args}})


def main():
    global PID
    tmp = Path(tempfile.mkdtemp(prefix="tribe-aichg-", dir="/tmp")); home = tmp / "home"; (home / "Game").mkdir(parents=True)
    (home / "Game" / "index.html").write_text("<h1>Game</h1>\n")
    env = {**os.environ, "HOME": str(home), "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_NO_REVEAL": "1", "TRIBE_CLAUDE_BIN": str(tmp / "none"), "TRIBE_LIVING_SQUASH_MS": "1", "NO_PROXY": "127.0.0.1,localhost"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], stdout=open(tmp / "server.log", "w"), stderr=subprocess.STDOUT, env=env)
    errors = []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(BASE + "/api/health"); break
            except Exception: time.sleep(0.1)
        host = call("/api/bootstrap", body={"name": "Maya"})["token"]
        PID = call("/api/projects", host, {"name": "Game"})["project"]["id"]
        call(f"/api/projects/{PID}/folder", host, {"path": "~/Game", "gitInit": True}, "PUT")
        inv = call("/api/invite-agent", host, {"kind": "cursor", "preset": "own"}); key = inv["token"]
        ag = [a for a in inv["agents"] if a["agentKind"] == "cursor"][0]
        call("/mcp", key, {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-06-18"}})
        tool(key, "code_write", {"path": "notes.txt", "text": "hello from the AI\n", "message": "Add the notes"})
        call(f"/api/projects/{PID}/living", host, {"rule": "nobody"}, "PUT")
        tool(key, "code_write", {"path": "notes.txt", "text": "hello again\nline two\n", "message": "Longer notes"})
        for _ in range(50):
            if len(call("/api/ai-changes", host)["changes"]) == 2: break
            time.sleep(0.2)
        seed = "try { localStorage.setItem('tribecode.settings.v1', JSON.stringify({name: 'Maya', onboarded: true, tour: {done: true}, server: {url: %s, token: %s}})) } catch (e) {}" % (json.dumps(BASE), json.dumps(host))
        ready = "window.TribeClient && TribeClient.connected() && window.TribeCoord && window.TribeAIChanges && window.TribeVersions"
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            pg = b.new_context(viewport={"width": 1400, "height": 900}).new_page(); pg.on("pageerror", lambda e: errors.append(str(e))); pg.add_init_script(seed)
            pg.goto(BASE + "/?skipIntro=1"); pg.wait_for_function(ready, timeout=20000); pg.wait_for_timeout(900)
            pg.evaluate("TribeCoord.open('changes')"); pg.wait_for_selector("#coord-body .aich .aich-row", timeout=15000)

            # ---------- the list ----------
            rows = pg.evaluate("[...document.querySelectorAll('.aich-row')].map(r => ({ s: r.dataset.aichState, pill: r.querySelector('.aich-pill').textContent, t: r.querySelector('b').textContent, sub: r.querySelector('small').textContent }))")
            assert [r["s"] for r in rows] == ["waiting", "in"], rows
            assert rows[0]["pill"] == "Waiting for an OK" and rows[1]["pill"] == "Went in", rows
            assert ag["name"] in rows[0]["sub"] and "(Maya's)" in rows[0]["sub"] and "Game" in rows[0]["sub"] and "1 file" in rows[0]["sub"], rows[0]
            assert pg.locator(".aich-mark").count() == 0, "first look: nothing is marked new"
            who = pg.evaluate("[...document.querySelectorAll('.aich-ai')].map(b => b.innerText.replace(/\\s+/g, ' ').trim())")
            assert who[0].startswith("All AI helpers") and who[0].endswith("1") and ag["name"] in who[1] and "Yours" in who[1], who
            words = pg.inner_text(".aich").lower()
            for w in ("repo", "merge", "sync", " host", "branch", "commit"): assert w not in words, w
            SHOTS.mkdir(parents=True, exist_ok=True); pg.screenshot(path=str(SHOTS / "ai-changes-1400.png"))

            # ---------- one helper, and the chips ----------
            pg.click(f".aich-ai[data-aich-ai='{ag['id']}']"); pg.wait_for_selector(".aich-head [data-aich-awake]", timeout=5000)
            head = pg.inner_text(".aich-head")
            assert ag["name"] in head and "Your AI helper" in head and "This week: 1 went in, 1 waiting, 0 sent back" in head, head
            assert pg.get_attribute(".aich-head [data-aich-awake]", "data-aich-awake") in ("awake", "asleep")
            pg.click(".aich-chip[data-aich-show='in']"); assert pg.locator(".aich-row").count() == 1 and pg.get_attribute(".aich-row", "data-aich-state") == "in"
            pg.click(".aich-chip[data-aich-show='back']"); assert pg.locator(".aich-row").count() == 0 and "Nothing matches" in pg.inner_text(".aich-body")
            pg.click(".aich-chip[data-aich-show='all']"); pg.click(".aich-ai[data-aich-ai='']")

            # ---------- new since you last looked ----------
            pg.wait_for_timeout(2000)   # the first look is recorded
            tool(key, "code_write", {"path": "notes.txt", "text": "hello again\nline two\nline three\n", "message": "Even longer notes"})
            time.sleep(0.5); pg.click("[data-aich-refresh]")
            pg.wait_for_selector(".aich-mark[data-aich-mark='new']", timeout=10000)
            order = pg.evaluate("[...document.querySelectorAll('.aich-list > li')].map(li => li.dataset.aichMark || li.querySelector('.aich-row').dataset.aichState)")
            assert order == ["new", "waiting", "old", "in"], order

            # ---------- J, K and Enter ----------
            pg.focus(".aich-chip[data-aich-show='all']"); pg.keyboard.press("j")
            assert pg.evaluate("document.activeElement.dataset.aichI") == "0"
            pg.keyboard.press("j"); assert pg.evaluate("document.activeElement.dataset.aichI") == "1"
            pg.keyboard.press("j"); assert pg.evaluate("document.activeElement.dataset.aichI") == "1", "stops at the end"
            pg.keyboard.press("k"); assert pg.evaluate("document.activeElement.dataset.aichI") == "0"
            pg.keyboard.press("Enter"); pg.wait_for_function("TribeVersions.isOpen()", timeout=10000)
            pg.wait_for_function("/notes\\.txt/.test(document.querySelector('.vr-scrim, .vr-sheet, #vr-sheet') ? document.body.innerText : '')", timeout=10000)
            pg.evaluate("TribeVersions.close()")
            pg.click(".aich-row[data-aich-state='in']"); pg.wait_for_function("TribeVersions.isOpen()", timeout=10000); pg.evaluate("TribeVersions.close()")

            # ---------- a phone ----------
            ph = b.new_context(viewport={"width": 390, "height": 844}).new_page(); ph.on("pageerror", lambda e: errors.append(str(e))); ph.add_init_script(seed)
            ph.goto(BASE + "/?skipIntro=1"); ph.wait_for_function(ready, timeout=20000); ph.wait_for_timeout(900)
            ph.evaluate("TribeCoord.open('changes')"); ph.wait_for_selector("#coord-body .aich .aich-row", timeout=15000)
            fit = ph.evaluate("(() => { const c = document.querySelector('.aich').getBoundingClientRect(); return c.right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.aich-row, .aich-chip, .aich-ai')].every(x => x.getBoundingClientRect().height >= 36); })()")
            assert fit, "fits a phone, with 36px targets"
            ph.screenshot(path=str(SHOTS / "ai-changes-390.png"))
            b.close()
        assert not errors, errors
        print("e2e_ai_changes: OK")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
