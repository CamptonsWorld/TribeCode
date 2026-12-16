"""Log in on the website (docs/SIGN-IN-PLAIN.md, USER-JOURNEY item 9).

Every page of the site links to Log in. The page asks "Which tribe?": a name that exists goes to that tribe's own
sign-in page (<name>.tribecode.org/signin.html) and is remembered on this device; a name that does not exist says
so; a pasted tribecode.org link or another tribe's link is understood; a link that is not a web address is refused;
when the name check cannot be reached the person is still sent on. It reads in another language, and fits a phone.

Usage: python app/test/e2e_site_login.py
"""
import functools, http.server, json, os, sys, threading, urllib.parse
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 5663 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
CPORT = 5664 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
BASE = f"http://127.0.0.1:{PORT}/"
NAV_PAGES = ["index.html", "create.html", "docs.html", "flint.html", "learn.html", "mission.html", "pricing.html", "proof.html", "toolbox.html", "login.html"]
TAKEN = {"campfire-crew", "ucps"}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


class Check(http.server.BaseHTTPRequestHandler):   # the cloud's name check (server/farm.js GET /api/check)
    def log_message(self, *a): pass
    def do_GET(self):
        u = urllib.parse.urlparse(self.path); n = (urllib.parse.parse_qs(u.query).get("name") or [""])[0]
        body = json.dumps({"name": n, "free": n not in TAKEN}).encode()
        self.send_response(200 if u.path == "/api/check" else 404)
        self.send_header("Content-Type", "application/json"); self.send_header("Access-Control-Allow-Origin", "*"); self.end_headers(); self.wfile.write(body)


def main():
    st = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=str(ROOT / "site")))
    ck = http.server.ThreadingHTTPServer(("127.0.0.1", CPORT), Check)
    for s in (st, ck): threading.Thread(target=s.serve_forever, daemon=True).start()
    errs, went = [], []
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            ctx = b.new_context(viewport={"width": 1280, "height": 900}, locale="en-US", reduced_motion="reduce")
            ctx.add_init_script("try { localStorage.setItem('tribecode.cloud.start', 'http://127.0.0.1:%d'); } catch (e) {}" % CPORT)

            def outside(route):   # a tribe's own address: note where the person was sent, show a blank page
                u = route.request.url
                if u.startswith(BASE) or u.startswith("http://127.0.0.1:%d" % CPORT): return route.continue_()
                if route.request.is_navigation_request(): went.append(u); return route.fulfill(status=200, content_type="text/html", body="<title>tribe</title>")
                return route.abort()
            ctx.route("**/*", outside)
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))

            # 1. every page with the top bar links to Log in (top bar, phone menu or footer)
            for page in NAV_PAGES:
                pg.goto(BASE + page)
                n = pg.locator("a[href='login.html']").count()
                assert n >= 2, "%s links to Log in %d times" % (page, n)
                assert pg.locator(".nav__end a.nav__login").count() == 1, page

            # 2. the page: a name that exists goes to that tribe's own sign-in page
            pg.goto(BASE + "login.html"); pg.wait_for_function("!!window.TribeSiteLogin")
            assert pg.inner_text("h1") == "Which tribe?" and pg.locator("#lg-recent").is_hidden()
            pg.fill("#lg-name", "Campfire Crew"); assert pg.inner_text("#lg-link") == "campfire-crew.tribecode.org"
            pg.click("#lg-go"); pg.wait_for_url("https://campfire-crew.tribecode.org/signin.html")
            assert went[-1] == "https://campfire-crew.tribecode.org/signin.html", went

            # 3. it is remembered on this device, and can be forgotten
            pg.goto(BASE + "login.html"); pg.wait_for_selector("#lg-recent:not([hidden]) .lg-tribe")
            assert pg.inner_text(".lg-tribe") == "campfire-crew.tribecode.org" and pg.get_attribute(".lg-tribe", "href") == "https://campfire-crew.tribecode.org/signin.html"
            pg.click(".lg-forget"); assert pg.locator("#lg-recent").is_hidden()

            # 4. a name nobody has: said here, nothing remembered, nowhere sent
            n = len(went); pg.fill("#lg-name", "nope"); pg.click("#lg-go"); pg.wait_for_selector("#lg-err:not([hidden])")
            assert "No tribe is called nope" in pg.inner_text("#lg-err") and len(went) == n and pg.evaluate("TribeSiteLogin.saved().length") == 0
            pg.fill("#lg-name", "   "); pg.click("#lg-go"); assert "Type the name of your tribe" in pg.inner_text("#lg-err")

            # 5. links: tribecode.org/t/<name>, <name>.tribecode.org, another tribe's own address; not a web address is refused
            parse = lambda s: pg.evaluate("s => TribeSiteLogin.parse(s)", s)
            assert parse("tribecode.org/t/campfire-crew") == {"name": "campfire-crew"} and parse("https://ucps.tribecode.org/join/abc123") == {"name": "ucps"}
            assert parse("https://my-tribe.example.com/join/abc") == {"url": "https://my-tribe.example.com/signin.html", "host": "my-tribe.example.com"}
            assert parse("localhost:5173") == {"url": "http://localhost:5173/signin.html", "host": "localhost:5173"}
            for bad in ["javascript:alert(1)", "https://user:pw@evil.example/", "https://auth.tribecode.org/x", "https://tribecode.org/pricing.html", "start"]:
                r = parse(bad); assert r is None or ("url" not in r and r.get("name") not in ("auth", "start")), (bad, r)
            pg.fill("#lg-name", "https://my-tribe.example.com/join/abc"); assert pg.inner_text("#lg-link") == "my-tribe.example.com"
            pg.click("#lg-go"); pg.wait_for_url("https://my-tribe.example.com/signin.html")

            # 6. the name check cannot be reached: the person is still sent to the tribe, which answers for itself
            pg.goto(BASE + "login.html"); pg.wait_for_function("!!window.TribeSiteLogin")
            pg.evaluate("localStorage.setItem('tribecode.cloud.start', 'http://127.0.0.1:9')")
            pg.fill("#lg-name", "quiet-tribe"); pg.click("#lg-go"); pg.wait_for_url("https://quiet-tribe.tribecode.org/signin.html", timeout=15000)

            # 7. another language, and ?tribe= fills the box
            pg.goto(BASE + "login.html?tribe=ucps"); pg.wait_for_function("window.TribeLang && TribeLang.ready"); pg.evaluate("TribeLang.set('de')")
            pg.wait_for_function("document.querySelector('h1').innerText === 'Welcher Tribe?'")
            assert pg.input_value("#lg-name") == "ucps" and pg.inner_text("#lg-go") == "Zu meinem Tribe"
            ctx.close()

            # 8. a phone: the button is full width and tall enough, no sideways scroll
            ph = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True); pp = ph.new_page(); pp.on("pageerror", lambda e: errs.append(str(e)))
            pp.goto(BASE + "login.html"); pp.wait_for_function("!!window.TribeSiteLogin")
            assert pp.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "no sideways scroll at 390px"
            assert pp.evaluate("document.getElementById('lg-go').getBoundingClientRect().height >= 44 && document.getElementById('lg-name').getBoundingClientRect().height >= 44")
            ph.close(); b.close()
        assert not errs, "page errors: %s" % errs[:3]
        print("e2e_site_login: OK (the link on %d pages, a real name, remembered and forgotten, a wrong name, pasted links, a check that is down, German, a phone)" % len(NAV_PAGES))
    finally:
        st.shutdown(); ck.shutdown()


if __name__ == "__main__":
    try: main()
    except AssertionError as e:
        print("e2e_site_login: FAIL:", e); sys.exit(1)
