"""A browser visitor can always get to a real tribe (docs/CLOUD-FRONT-DOOR.md).

The website's first screen links to TribeCode Cloud. In the browser app with no tribe, Invite opens "Start or join a
tribe" with three ways (a free cloud tribe, the desktop app, an invite link), and Connect your AI opens the same box
saying why a tribe comes first, instead of a bare "Join a tribe".

Usage: python app/test/e2e_cloud_front_door.py
"""
import functools, http.server, os, shutil, sys, tempfile, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 5640 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
START = "https://tribecode.org/start"


class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def main():
    # the same shape Pages serves: the website at /, the app at /app/
    tmp = Path(tempfile.mkdtemp(prefix="front-door-"))
    shutil.copytree(ROOT / "site", tmp / "s"); shutil.copytree(ROOT / "app" / "ui", tmp / "s" / "app", dirs_exist_ok=True)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Q, directory=str(tmp / "s")))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}/"
    errs = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
        ctx = b.new_context(viewport={"width": 1400, "height": 900})
        ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
        pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))

        # 1. the website's first screen
        pg.goto(base); pg.wait_for_selector("[data-cloud-start]")
        a = pg.locator("[data-cloud-start]")
        assert a.get_attribute("href") == START, a.get_attribute("href")
        assert "Start a free tribe in the cloud" in a.inner_text()
        box = a.bounding_box(); assert box and box["y"] < 900, "the cloud link is on the first screen"
        ph = ctx.new_page(); ph.set_viewport_size({"width": 390, "height": 844}); ph.goto(base); ph.wait_for_selector("[data-cloud-start]")
        assert ph.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "no sideways scroll at 390px"
        ph.close()

        # 2. the browser app with no tribe
        ctx.add_init_script("if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify({name: 'Guest', onboarded: true}))")
        app = ctx.new_page(); app.on("pageerror", lambda e: errs.append(str(e)))
        app.goto(base + "app/?skipIntro=1"); app.wait_for_function("!!(window.TribeApp && TribeApp.connectClaude && TribeApp.openInvite)", timeout=20000)

        def box_text(): return app.inner_text("#invite-modal:not(.hidden) #invite-body")

        app.evaluate("TribeApp.openInvite()"); app.wait_for_selector("#invite-modal:not(.hidden) #jh-cloud")
        t = box_text()
        assert "Start or join a tribe" in t and "In the cloud" in t and "On this computer" in t, t
        assert app.get_attribute("#jh-cloud", "href") == START
        assert "releases" in app.get_attribute("#jh-desktop", "href")
        assert app.is_visible("#join-link") and app.is_visible("#join-go"), "joining with a link is still here"
        assert "npm start" not in t, "no developer words in the box"
        app.keyboard.press("Escape")

        app.evaluate("TribeApp.connectClaude()"); app.wait_for_selector("#invite-modal:not(.hidden) #jh-cloud")
        t = box_text()
        assert "Your AI needs a tribe to join" in t and "Start a tribe first" in t, t
        assert app.get_attribute("#jh-cloud", "href") == START
        app.keyboard.press("Escape")

        # 3. the box fits a phone
        app.set_viewport_size({"width": 390, "height": 844})
        app.evaluate("TribeApp.connectClaude()"); app.wait_for_selector("#invite-modal:not(.hidden) #jh-cloud")
        fits = app.evaluate("""() => { const c = document.querySelector('#invite-body').getBoundingClientRect(); return c.left >= 0 && c.right <= innerWidth + 1 && [...document.querySelectorAll('#invite-body .btn')].every(b => { const r = b.getBoundingClientRect(); return r.right <= innerWidth + 1; }); }""")
        assert fits, "the box and its buttons fit at 390px"
        b.close()
    srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)
    assert not errs, errs
    print("e2e_cloud_front_door: passed")


if __name__ == "__main__":
    main()
