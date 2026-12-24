"""A tribe made for an idea links back to it (docs/TRIBE-ORIGIN.md waves 2 and 3, app/ui/session.js):
on a computer "The idea" sits under the app's name in the sidebar and in the app's menu; on a phone it is under More;
the host's Tribe panel quotes the idea, links to it, and has the switch that shows or hides the tribe's progress on the
idea page (counts only). Turning it off makes /api/origin/progress answer 404. Works at 1400 and 390.
Screenshots: TRIBE_SHOTS=<folder> saves them."""
import json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 5290 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"
IDEA = "https://worldofideas.earth/i/4c78f7e6-98f1-db51-1416-01497e283d33"
ABOUT = "A tool library for our street: borrow a drill instead of buying one, and lend yours too."
SHOTS = os.environ.get("TRIBE_SHOTS", "")
CHROME = "/usr/bin/google-chrome" if Path("/usr/bin/google-chrome").exists() else None
errors = []

def api(path, method="GET", body=None, token=None):
    h = {"Content-Type": "application/json"}
    if token: h["Authorization"] = "Bearer " + token
    r = urllib.request.Request(BASE + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers=h)
    try:
        with urllib.request.urlopen(r) as x: return x.status, json.loads(x.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")

def shot(page, name):
    if SHOTS: Path(SHOTS).mkdir(parents=True, exist_ok=True); page.screenshot(path=str(Path(SHOTS) / name))

def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-idea-", dir="/tmp"))
    env = {**os.environ, "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "NO_PROXY": "127.0.0.1,localhost"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], stdout=open(tmp / "log", "w"), stderr=subprocess.STDOUT, env=env)
    try:
        for _ in range(80):
            try:
                if api("/health")[0] == 200: break
            except Exception: pass
            time.sleep(0.25)
        st, boot = api("/bootstrap", "POST", {"name": "Maya", "tribe": "Tool library", "about": ABOUT, "source": IDEA})
        assert st == 200 and boot["tribe"]["origin"]["source"] == IDEA, boot
        host = boot["token"]
        init = "try { localStorage.setItem('tribecode.settings.v1', JSON.stringify({name: 'Maya', onboarded: true, tour: {done: true}, server: {url: '%s', token: '%s'}})) } catch (e) {}" % (BASE, host)
        with sync_playwright() as p:
            b = p.chromium.launch(**({"executable_path": CHROME} if CHROME else {}), args=["--no-proxy-server"])
            # a computer: the sidebar link, the app menu, the panel and its switch
            c = b.new_context(viewport={"width": 1400, "height": 900}); pg = c.new_page(); pg.on("pageerror", lambda e: errors.append("desk " + str(e)))
            c.route("https://worldofideas.earth/**", lambda r: r.fulfill(status=200, content_type="text/html", body="<title>The idea</title>"))   # the idea page, without the network
            pg.add_init_script(init)
            pg.goto(BASE + "/?skipIntro=1"); pg.wait_for_function("window.TribeClient && TribeClient.connected()", timeout=15000)
            link = pg.locator(".ssn-bar.ssn-side a.ssn-idea"); link.wait_for(state="visible", timeout=15000)
            assert link.get_attribute("href") == IDEA and link.get_attribute("target") == "_blank" and "noopener" in (link.get_attribute("rel") or ""), link.evaluate("e => e.outerHTML")
            assert "The idea" in link.inner_text()
            pg.click(".ssn-bar [data-sb='app']"); item = pg.locator(".ssn-amenu [data-am='idea']"); item.wait_for(state="visible")
            assert "World of Ideas" in item.inner_text(), item.inner_text()
            with c.expect_page() as popup: item.click()
            popup.value.wait_for_load_state(); assert popup.value.url == IDEA, popup.value.url
            popup.value.close()
            shot(pg, "tribe-idea-sidebar-desktop.png")
            pg.click(".ssn-bar [data-sb='panel']")
            sec = pg.locator(".ssn-panel details[data-sec='idea']"); sec.wait_for(state="visible", timeout=10000)
            assert sec.get_attribute("open") is not None, "open by default"
            assert ABOUT in sec.locator(".ssn-idea-q").inner_text()
            assert sec.locator("a.btn", has_text="Open the idea page").get_attribute("href") == IDEA
            sw = sec.locator("[data-c='ideapub']"); assert sw.get_attribute("aria-checked") == "true"
            assert "1 person" in sec.inner_text() and "0 of 0 tasks done" in sec.inner_text(), sec.inner_text()
            sec.scroll_into_view_if_needed(); shot(pg, "tribe-idea-panel-desktop.png")
            assert api("/origin/progress")[0] == 200
            sw.click(); pg.wait_for_function("document.querySelector(\".ssn-panel [data-c='ideapub']\").getAttribute('aria-checked') === 'false'", timeout=8000)
            assert api("/origin/progress")[0] == 404, "off: nothing for the idea page"
            assert "It shows now" not in sec.inner_text()
            pg.click(".ssn-panel [data-c='ideapub']"); pg.wait_for_function("document.querySelector(\".ssn-panel [data-c='ideapub']\").getAttribute('aria-checked') === 'true'", timeout=8000)
            assert api("/origin/progress")[0] == 200, "on again"
            c.close()
            # a phone: under More
            ph = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True); m = ph.new_page(); m.on("pageerror", lambda e: errors.append("phone " + str(e)))
            m.add_init_script(init)
            m.goto(BASE + "/?skipIntro=1"); m.wait_for_function("window.TribeClient && TribeClient.connected()", timeout=15000)
            m.locator("#ssn-tabs [data-st='more']").wait_for(state="visible", timeout=15000)
            m.wait_for_function("(() => { try { return !!document.querySelector('.ssn-bar a.ssn-idea'); } catch (e) { return false; } })()", timeout=10000)   # the origin has loaded
            m.click("#ssn-tabs [data-st='more']")
            row = m.locator(".ssn-more [data-m='idea']"); row.wait_for(state="visible")
            assert "The idea" in row.inner_text()
            w = m.evaluate("document.documentElement.scrollWidth"); assert w <= 390, f"fits at 390 ({w})"
            shot(m, "tribe-idea-more-phone.png")
            b.close()
        if errors: raise AssertionError("errors:\n" + "\n".join(errors))
        print("e2e_tribe_idea: OK")
    finally:
        srv.terminate()

if __name__ == "__main__":
    main()
