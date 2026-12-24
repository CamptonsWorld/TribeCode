"""The app asks before anything is thrown away, in a window of its own: TribeUI.sure, TribeUI.ask and TribeUI.copy (app/ui/uikit.js).

  1. No screen uses the browser's confirm(), prompt() or alert(). In the desktop app confirm() answers later, so
     "if (!confirm(...)) return" went on before anybody had said a word, and the Mac app shows none of the three.
  2. "Delete this tribe", with a confirm() that behaves like the desktop app's: Cancel and Esc keep the tribe, Delete deletes it.
  3. While a question is open, nothing behind it hears a key or a tap; Enter alone throws nothing away. Computer and phone.
  4. A question with a line to fill in: typing goes over the old name, Esc is no answer.
  5. A new cloud tribe's first visitor is asked for the setup code and a name (app/ui/tribe.js).
Usage: python app/test/e2e_questions.py
"""
import json, os, re, subprocess, tempfile, time, urllib.request
import e2e_easy_start as ES
from playwright.sync_api import sync_playwright

UI, PORT = ES.UI, 7310 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
BASE = f"http://localhost:{PORT}"
LATER = "for (const k of ['confirm', 'alert']) window[k] = async () => { throw new Error('dialog.message not allowed'); }; window.prompt = () => null;"
OWN_WORDS = {"flint.js", "flintnlu.js", "flintmem.js"}   # "copy a prompt (for my ai)" in what Flint understands, and a sample script
SURE = "TribeUI.sure('Clear everything on “Ideas”? It goes for everyone.', { yes: 'Clear the board' })"
ASK = "TribeUI.ask('Rename the board', { value: 'Ideas', yes: 'Rename' })"


def rule():
    bad = []
    for f in sorted(UI.rglob("*.js")):
        if f.name.endswith(".min.js") or f.name in OWN_WORDS: continue
        text = f.read_text(encoding="utf-8"); own = set(re.findall(r"function (confirm|prompt|alert)\(", text))
        for n, line in enumerate(text.split("\n"), 1):
            for m in re.finditer(r"(?<![\w.$'-])(?:window\.)?(confirm|prompt|alert)\(", line.split("//")[0]):
                if m[1] not in own: bad.append(f"{f.relative_to(UI)}:{n} {line.strip()[:110]}")
    assert not bad, "ask with TribeUI.sure or TribeUI.ask (app/ui/uikit.js), the desktop app can't show these:\n  " + "\n  ".join(bad)


def delete_tribe(p):
    web = ES.static_server(); b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
    pg = b.new_page(viewport={"width": 1280, "height": 820}); errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); pg.add_init_script(LATER)
    pg.goto(f"http://localhost:{ES.WEB}/"); pg.wait_for_selector("#hub-idea", timeout=20000); time.sleep(0.6)
    ES.idea(pg, "An app that tracks our habits"); assert pg.evaluate("TribeOffline.solo()"), "a tribe kept in this browser"
    there = "[TribeOffline.solo(), (TribeProjects.list() || []).length]"; was = pg.evaluate(there); assert was[1], was

    def press_delete():
        if not pg.query_selector("#od-del"): pg.evaluate("document.querySelector('#demo-pill').click()"); pg.wait_for_selector("#od-del", state="attached")
        pg.evaluate("document.querySelector('#od-del').click()"); pg.wait_for_selector(".ui-ask"); return pg.inner_text(".ui-ask")
    words = press_delete(); assert re.search(r"Delete “.+” from this (device|computer)\?", words) and "gone for good" in words, words
    pg.wait_for_timeout(600); assert pg.evaluate(there) == was, "nothing goes before there is an answer"
    pg.click(".ui-ask [data-ask='no']"); pg.wait_for_timeout(300); assert pg.evaluate(there) == was, "Cancel keeps it"
    press_delete(); pg.keyboard.press("Escape"); pg.wait_for_selector(".ui-ask", state="detached"); pg.wait_for_timeout(300); assert pg.evaluate(there) == was, "Esc keeps it"
    press_delete(); pg.click(".ui-ask [data-ask='yes']"); pg.wait_for_selector("#hub-idea", timeout=20000)
    ES.until(pg, f"!!window.TribeProjects && !!window.TribeOffline && ({there})[1] === 0", 20, "Delete deletes it")
    assert not errs, errs; b.close(); web.shutdown()


def keys_and_taps(p, host):
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
    for phone in (False, True):
        cx = b.new_context(viewport={"width": 390 if phone else 1440, "height": 844 if phone else 900}, has_touch=phone, is_mobile=phone); cx.add_init_script(LATER)
        cx.add_init_script("try { localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Maya', onboarded: true, tour: { done: true }, server: { url: '%s', token: '%s' } })); } catch {}" % (BASE, host))
        pg = cx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); pg.goto(BASE + "/?skipIntro=1")
        pg.wait_for_function("window.TribeClient && TribeClient.connected() && TribeClient.state().me", timeout=20000); pg.wait_for_timeout(700)
        pg.evaluate("""() => { const x = document.createElement('button'); x.id = 'below'; x.style.cssText = 'position:fixed;left:10px;top:10px;z-index:99999;width:120px;height:50px'; x.onclick = () => { window.__below = 1; }; document.body.appendChild(x); window.__heard = [];
            for (const t of ['keydown', 'pointerdown', 'mousedown', 'click']) document.addEventListener(t, () => window.__heard.push(t), true); }""")
        press, who = (pg.tap if phone else pg.click), "on a phone" if phone else "on a computer"

        def ask(code): pg.evaluate("code => { window.__a = 'open'; (0, eval)(code).then(v => { window.__a = v; }); }", code); pg.wait_for_selector(".ui-ask")
        def answer(): pg.wait_for_selector(".ui-ask", state="detached"); pg.wait_for_timeout(60); return pg.evaluate("window.__a")
        def said(what, want): got = answer(); assert got == want and type(got) is type(want), (who, what, got)
        ask(SURE); press(".ui-ask [data-ask='yes']"); said("yes", True)
        ask(SURE); press(".ui-ask [data-ask='no']"); said("Cancel", False)
        ask(SURE); pg.keyboard.press("Enter"); said("Enter alone throws nothing away", False)
        ask(SURE); (pg.touchscreen.tap if phone else pg.mouse.click)(60, 30); said("a tap beside it", False); assert not pg.evaluate("window.__below"), (who, "that tap pressed the button behind")
        ask(ASK); pg.keyboard.type("Big plans"); pg.keyboard.press("Enter"); said("a new name", "Big plans")
        ask(ASK); pg.keyboard.press("Escape"); said("Esc", None)
        pg.evaluate("window.__heard = []"); ask(ASK); pg.keyboard.press("Control+k"); pg.keyboard.type("?"); press(".ui-ask h3"); pg.wait_for_timeout(150)
        assert pg.evaluate("window.__heard") == [] and pg.locator(".ui-ask").count() == 1 and not pg.is_visible("#pal-input"), (who, "the app behind it heard", pg.evaluate("window.__heard")); press(".ui-ask [data-ask='no']"); answer()
        r = pg.evaluate("(() => { TribeUI.sure('Delete “{name}” for everyone?', { name: 'What? <b>now</b>', yes: 'Delete' }); const d = document.querySelector('.ui-ask'); return [d.querySelector('h3').textContent, d.querySelectorAll('b').length, d.scrollWidth <= d.clientWidth + 1]; })()")
        assert r == ["Delete “What? <b>now</b>” for everyone?", 0, True], (who, "a name is only a name", r); pg.keyboard.press("Escape"); pg.wait_for_selector(".ui-ask", state="detached")
        assert not errs, errs; cx.close()
    b.close()


def new_cloud(p):
    # from another address than localhost, as a cloud tribe is visited: on its own computer the server knows a name already
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server", "--host-resolver-rules=MAP cloud.test 127.0.0.1"]); pg = b.new_page(viewport={"width": 1280, "height": 820}); pg.add_init_script(LATER)
    pg.goto(f"http://cloud.test:{PORT}/?skipIntro=1"); pg.wait_for_selector(".ui-ask input", timeout=30000); assert "setup code" in pg.inner_text(".ui-ask") and "TRIBE_SETUP_CODE" in pg.inner_text(".ui-ask"), pg.inner_text(".ui-ask")
    pg.fill(".ui-ask input", "let-me-in"); pg.click(".ui-ask [data-ask='yes']"); pg.wait_for_function("(document.querySelector('.ui-ask h3') || {}).textContent === 'What’s your name?'", timeout=10000)
    pg.fill(".ui-ask input", "Maya"); pg.keyboard.press("Enter"); ES.until(pg, "!!(window.TribeClient && TribeClient.connected() && TribeClient.state().me && TribeClient.state().me.name === 'Maya')", 25, "the first visitor is the host")
    b.close()


def main():
    rule()
    for cloud in (False, True):
        tmp = tempfile.mkdtemp(prefix="questions-", dir="/tmp"); env = {**os.environ, "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "HOME": tmp, **({"TRIBE_CLOUD": "1", "TRIBE_SETUP_CODE": "let-me-in"} if cloud else {})}
        srv = subprocess.Popen(["node", str(ES.ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", tmp + "/tribe", "--ollama", "http://127.0.0.1:9"], stdout=open(tmp + "/log", "w"), stderr=subprocess.STDOUT, env=env)
        try:
            for _ in range(100):
                try: urllib.request.urlopen(BASE + "/api/health", timeout=2); break
                except Exception: time.sleep(0.1)
            with sync_playwright() as p:
                if cloud: new_cloud(p); continue
                r = urllib.request.Request(BASE + "/api/bootstrap", method="POST", data=json.dumps({"name": "Maya", "color": "#F26B1D"}).encode(), headers={"Content-Type": "application/json"})
                keys_and_taps(p, json.loads(urllib.request.urlopen(r, timeout=20).read())["token"]); delete_tribe(p)
        finally: srv.terminate(); srv.wait(10)
    print("e2e_questions: OK (the app's own question window everywhere; no answer throws nothing away; keys and taps stay inside; a new cloud tribe's setup code)")


if __name__ == "__main__":
    main()
