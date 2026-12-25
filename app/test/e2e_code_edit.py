"""Edit and lock code in the app (v0.23): a builder edits a file in the Code view and saves (a commit on the checked-out
branch, with their name); a 🔒 lock by someone else blocks saving with their name (423) until they unlock; spectators,
secrets and paths outside the repo are refused. The UI: Edit → type → Ctrl+S → saved and committed. A friend in the same
file: it follows her changes, saving puts both together, and the same line changed by both is asked about."""
import json, os, subprocess, tempfile, time, urllib.request, urllib.error
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 5350 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"
errors = []

def api(path, method="GET", body=None, token=None, project=None):
    h = {"Content-Type": "application/json"}
    if token: h["Authorization"] = "Bearer " + token
    if project: h["X-Project"] = project
    r = urllib.request.Request(BASE + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers=h)
    try:
        with urllib.request.urlopen(r, timeout=30) as x: return x.status, json.loads(x.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")
def ok(r, w=""): assert r[0] == 200, f"{w}: {r}"; return r[1]

def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-ce-", dir="/tmp"))
    env = {**os.environ, "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "NO_PROXY": "127.0.0.1,localhost"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], stdout=open(tmp / "log", "w"), stderr=subprocess.STDOUT, env=env)
    try:
        for _ in range(80):
            try:
                if api("/health")[0] == 200: break
            except Exception: pass
            time.sleep(0.25)
        host = ok(api("/bootstrap", "POST", {"name": "Camp"}))["token"]
        inv = ok(api("/invites", "POST", {}, token=host))["invite"]; maya = ok(api("/join", "POST", {"code": inv["code"], "name": "Maya"}))["token"]
        inv2 = ok(api("/invites", "POST", {"role": "spectator"}, token=host))["invite"]; sam = ok(api("/join", "POST", {"code": inv2["code"], "name": "Sam"}))["token"]
        p = ok(api("/projects", "POST", {"name": "Pixel Garden"}, token=host)); pid = (p.get("project") or p)["id"]
        ok(api("/vision", "PUT", {"text": "# Pixel Garden\n\nA cozy game."}, token=host, project=pid))
        ok(api(f"/projects/{pid}/setup/repo", "POST", {}, token=host))
        ok(api(f"/projects/{pid}/setup/starter", "POST", {}, token=host))
        repo = Path(ok(api("/code", token=host, project=pid))["name"] and str(tmp / "tribe" / "workspaces" / pid))
        # save = write + commit with the member's name
        r = ok(api("/code/file", "PUT", {"path": "src/hello.js", "text": "console.log('hi');\n", "message": "Say hi"}, token=maya, project=pid), "maya saves")
        assert r["committed"] and (repo / "src" / "hello.js").read_text() == "console.log('hi');\n"
        lg = ok(api("/code/log?path=src/hello.js", token=host, project=pid))["commits"]
        assert lg and "Say hi" in lg[0]["subject"] and "Maya" in lg[0]["author"], lg
        # Maya locks it; Camp can't save over it; unlock frees it
        ok(api("/code/lock", "POST", {"path": "src/hello.js"}, token=maya, project=pid))
        st, e = api("/code/file", "PUT", {"path": "src/hello.js", "text": "x"}, token=host, project=pid)
        assert st == 423 and "Maya" in e.get("error", json.dumps(e)), (st, e)
        assert api("/code/lock", "POST", {"path": "src/hello.js"}, token=host, project=pid)[0] == 423
        ok(api("/code/lock?path=src/hello.js", "DELETE", token=maya, project=pid))
        ok(api("/code/file", "PUT", {"path": "src/hello.js", "text": "console.log('hello');\n"}, token=host, project=pid))
        # refused
        assert api("/code/file", "PUT", {"path": "a.js", "text": "x"}, token=sam, project=pid)[0] == 403
        assert api("/code/file", "PUT", {"path": ".env", "text": "x"}, token=host, project=pid)[0] == 403
        assert api("/code/file", "PUT", {"path": "../escape.js", "text": "x"}, token=host, project=pid)[0] == 400
        assert not (tmp / "tribe" / "workspaces" / "escape.js").exists()
        # UI: Edit -> type -> Ctrl+S
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            pg = b.new_page(viewport={"width": 1400, "height": 900}); pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.add_init_script(f"try {{ localStorage.setItem('tribecode.settings.v1', JSON.stringify({{name: 'Camp', onboarded: true, tour: {{done: true}}, server: {{url: '{BASE}', token: '{host}'}}}})); localStorage.setItem('tribecode.helpers.v1', JSON.stringify({{flint: true, brain: true, ai: true}})) }} catch (e) {{}}")
            pg.goto(BASE + "/?skipIntro=1"); pg.wait_for_function("window.TribeClient && TribeClient.connected() && window.TribeCodeFiles", timeout=15000)
            pg.evaluate(f"TribeProjects.switchTo ? TribeProjects.switchTo('{pid}') : TribeClient.setProject('{pid}')"); time.sleep(1)
            pg.evaluate("TribeApp.show('docs'); TribeCodeFiles.set('code')")
            pg.wait_for_selector("#cf-tree .cf-row", timeout=15000)
            pg.click("#cf-tree .cf-row[data-path='index.html']")
            pg.wait_for_selector("#cf-edit", timeout=10000); pg.click("#cf-edit")
            pg.wait_for_selector("#cf-ed"); pg.click("#cf-ed"); pg.keyboard.press("Control+End"); pg.keyboard.type("\n<!-- edited in TribeCode -->")
            # feat/editor-keys: line numbers, the status line, and the keys people know from VS Code (docs/EDITOR-UPGRADE.md)
            val = lambda: pg.eval_on_selector("#cf-ed", "t => t.value")
            assert pg.inner_text("#cf-ed-gut").startswith("1\n2"), "line numbers"
            assert "Not saved" in pg.inner_text("#cf-ed-st") and "Ln " in pg.inner_text("#cf-ed-st"), pg.inner_text("#cf-ed-st")
            pg.keyboard.type("\n<div>"); pg.keyboard.press("Enter"); pg.keyboard.type("x = f(1")
            assert val().endswith("<div>\n  x = f(1)"), repr(val()[-40:])          # Enter indents after a tag; ( closes itself
            pg.keyboard.type(")"); assert val().endswith("x = f(1)"), repr(val()[-20:])   # ...and ) types over it
            if os.environ.get("TRIBE_SHOTS") == "1": pg.screenshot(path=str(tmp / "editor.png"))
            pg.keyboard.press("Control+/"); assert val().endswith("<!-- x = f(1) -->"), repr(val()[-30:])
            pg.keyboard.press("Control+z"); assert val().endswith("  x = f(1)"), repr(val()[-30:])   # undo still works
            pg.keyboard.press("Alt+ArrowUp"); assert val().endswith("  x = f(1)\n<div>"), repr(val()[-30:])
            pg.keyboard.press("Control+Shift+K"); pg.keyboard.press("Control+Shift+K")
            assert val().endswith("<!-- edited in TribeCode -->"), repr(val()[-40:])
            # closing with unsaved changes asks first (dismissed: the edit stays)
            pg.click("#cf-close"); assert "Drop your changes to index.html?" in pg.inner_text(".ui-ask"); pg.click(".ui-ask [data-ask='no']"); pg.wait_for_selector(".ui-ask", state="detached"); assert pg.query_selector("#cf-ed"), "kept the draft"
            pg.click("#cf-ed"); pg.keyboard.press("Control+s")
            pg.wait_for_selector("#cf-edit", timeout=10000)
            assert "edited in TribeCode" in (repo / "index.html").read_text()

            # two people in one file: the open file follows the tribe, and nobody's lines get lost
            disk = lambda: (repo / "index.html").read_text(); body = lambda: pg.inner_text("#cf-fbody")
            def by_maya(old, new):
                was = disk(); assert was.count(old) == 1, (old, was); ok(api("/code/file", "PUT", {"path": "index.html", "text": was.replace(old, new), "was": was}, token=maya, project=pid), "maya saves")
            line = next(l for l in disk().split("\n") if "<title>" in l); by_maya(line, line + "\n<!-- one by Maya -->")
            pg.wait_for_function("document.querySelector('#cf-fbody').textContent.includes('one by Maya')", timeout=8000)   # you read it: it shows her line by itself
            pg.click("#cf-edit"); pg.click("#cf-ed"); pg.keyboard.press("Control+End"); pg.keyboard.type("\n<!-- first ")
            by_maya("<!-- one by Maya -->", "<!-- two by Maya -->"); pg.wait_for_selector("#cf-ed-news", timeout=8000)
            assert "Maya changed this file just now. Saving puts both together." in pg.inner_text("#cf-ed-news")
            pg.keyboard.type("half, "); ok(api("/code/lock", "POST", {"path": "index.html"}, token=maya, project=pid)); pg.wait_for_function("document.querySelector('#cf-ed-save').disabled && document.querySelector('#cf-ed-above').textContent.includes('has locked')")
            pg.keyboard.type("second half -->"); ok(api("/code/lock?path=index.html", "DELETE", token=maya, project=pid)); pg.wait_for_function("!document.querySelector('#cf-ed-save').disabled")
            assert val().endswith("\n<!-- first half, second half -->"), "the caret stays where you write, whatever happens around it: " + repr(val()[-60:])
            pg.keyboard.press("Control+s"); pg.wait_for_selector("#cf-edit", timeout=10000); pg.wait_for_function("document.body.textContent.includes('Saved, together with what Maya changed.')")
            assert "two by Maya" in disk() and "first half, second half" in disk() and "two by Maya" in body(), "both are in: " + disk()
            # the same line: you are asked, and nothing is saved before you pick
            def clash(mine, hers):
                pg.click("#cf-edit"); pg.evaluate("([a, b]) => { const t = document.querySelector('#cf-ed'); t.value = t.value.replace(a, b); t.oninput(); t.focus(); }", ["two by Maya", mine]); by_maya("two by Maya", hers)
                pg.keyboard.press("Control+s"); pg.wait_for_selector("#cp-choose .cp-row", timeout=8000); return pg.inner_text("#cp-choose")
            said = clash("mine", "hers"); assert "Two people changed this" in said and "Maya changed it too." in said and "<!-- mine -->" in said and "<!-- hers -->" in said, said
            if os.environ.get("TRIBE_SHOTS") == "1": pg.screenshot(path=str(tmp / "two.png")); print(tmp / "two.png")
            pg.click("#cp-later"); pg.wait_for_selector("#cp-choose", state="detached"); assert "<!-- mine -->" in val() and "mine" not in disk(), "decide later: your text stays, nothing is saved"
            pg.click("#cf-ed"); pg.keyboard.press("Control+s"); pg.click("#cp-choose [data-pick='both']"); pg.wait_for_selector("#cf-edit", timeout=10000)
            assert "<!-- hers -->\n<!-- mine -->" in disk(), disk()
            b.close()
        assert not [e for e in errors if "ResizeObserver" not in e], errors
        print("ok e2e_code_edit")
    finally:
        srv.terminate()

if __name__ == "__main__":
    main()
