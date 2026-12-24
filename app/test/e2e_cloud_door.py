"""The way in at a tribe's own address (docs/SCAN-FIXES.md section 3): tribecode.org/t/<name>, the link a cloud tribe tells
people to send, leads to https://<name>.tribecode.org/?door=1. One server set up the way the farm starts a tribe
(server/farm.js), seen from outside: every request says it came through a proxy.
  - a newcomer gets the join page there and at the bare address, types a name and is in; no pretend tour
  - a friend sent a link to a message lands on that message after joining
  - people who are in the tribe go straight to the app
  - the link turned off, or given a name of its own: a page that says whose tribe it is, and the code is not given away
  - Flint's welcome tour stays on the website's own address
  - the link pasted where the app asks for an invite: on the website it opens, in the installed app it joins there
  - 390 px
Usage: python app/test/e2e_cloud_door.py
"""
import json, os, re, subprocess, sys, tempfile, time, urllib.error, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OFF = int(os.environ.get("TRIBE_PORT_OFFSET") or 0)
PORT = 6345 + OFF
AT, SITE = f"http://lantern-crew.tribecode.org:{PORT}", f"http://tribecode.org:{PORT}"
OUTSIDE = {"x-forwarded-for": "203.0.113.9"}


def api(path, method="GET", body=None, token=None, headers=None):
    req = urllib.request.Request(f"http://127.0.0.1:{PORT}/api{path}", method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {}), **(headers or {})})
    try:
        with urllib.request.urlopen(req, timeout=20) as r: return json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e: return {"status": e.code, **json.loads(e.read() or b"{}")}


class Stay(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a): return None


def goes(path, headers=None):   # where the server sends this address
    try:
        with urllib.request.build_opener(Stay).open(urllib.request.Request(f"http://127.0.0.1:{PORT}{path}", headers={**OUTSIDE, **(headers or {})}), timeout=20) as r: return r.status
    except urllib.error.HTTPError as e: return e.headers.get("Location")


def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-door-")); errors = []
    env = {**os.environ, "HOME": str(tmp), "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_RELAY": "off", "TRIBE_CLOUD": "1", "TRIBE_FARM": "1",
           "TRIBE_PUBLIC_URL": "https://lantern-crew.tribecode.org", "TRIBE_SETUP_CODE": "door-test"}
    srv = subprocess.Popen(["node", str(ROOT / "server/index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], env=env, stdout=open(tmp / "log", "w"), stderr=subprocess.STDOUT)
    try:
        for _ in range(80):
            try: api("/health"); break
            except Exception: time.sleep(0.25)
        assert goes("/?door=1") == "/", "a tribe nobody has claimed yet opens the app, where its host claims it"
        camp = api("/bootstrap", "POST", {"name": "Camp", "tribe": "Lantern Crew", "setupCode": "door-test"})["token"]
        # no tribe link yet: nobody is let in by the name alone
        assert goes("/?door=1") == "/join/closed" and api("/health", headers=OUTSIDE)["door"] is False
        assert "door" not in api("/health", token=camp, headers=OUTSIDE), "only for people who aren't in"
        link = api("/tribe-link", token=camp); code = link["code"]; assert link["slug"] == "lantern-crew", link
        assert goes("/?door=1") == f"/join/{code}" and api("/health", headers=OUTSIDE)["door"] is True
        assert code not in json.dumps(api("/health", headers=OUTSIDE)), "the health answer never has the code"
        pid = api("/projects", token=camp)["projects"][0]["id"]
        for i in range(30): api("/chat/general", "POST", {"text": f"note {i}"}, camp)
        msg = api("/chat/general", "POST", {"text": "the lanterns are on the pier"}, camp); mid = (msg.get("message") or msg)["id"]
        api("/chat/general", "POST", {"text": "see you there"}, camp)

        with sync_playwright() as p:
            b = p.chromium.launch(args=["--no-proxy-server", "--disable-blink-features=AutomationControlled", "--host-resolver-rules=MAP tribecode.org 127.0.0.1, MAP *.tribecode.org 127.0.0.1"])   # not an automated browser: the first-visit screens show
            def page(w=1440, h=900):
                cx = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 500, has_touch=w < 500)
                cx.route("**/*", lambda r: r.continue_(headers={**r.request.headers, **OUTSIDE}))
                pg = cx.new_page(); pg.set_default_timeout(20000); pg.on("pageerror", lambda e: errors.append(str(e)))
                return pg
            def joins(pg, name):
                pg.wait_for_selector("#form:not(.hidden) #name"); assert "Join Lantern Crew" in pg.inner_text("#title"), pg.inner_text("#title")
                assert pg.input_value("#name") == "", "nobody joins as Me"
                pg.fill("#name", name); pg.click("#go")
                pg.wait_for_function("!!(window.TribeClient && TribeClient.connected() && TribeClient.state().me)")   # in, and the tribe has answered

            # ---------- 1. a newcomer opens the link they were sent ----------
            maya = page(); maya.goto(AT + "/?door=1"); joins(maya, "Maya")
            assert maya.evaluate("TribeClient.state().tribe.name") == "Lantern Crew" and maya.locator("#wl").count() == 0
            assert [m["name"] for m in api("/members", token=camp)["members"] if m["role"] != "agent"] == ["Camp", "Maya"]
            print("ok  1. a newcomer opens the link, types a name and is in the tribe")

            # ---------- 2. the bare address, and a link to a message ----------
            sam = page(); sam.goto(f"{AT}/#/msg/{pid}/general/{mid}"); sam.wait_for_url(re.compile(r"/join/")); joins(sam, "Sam")
            sam.wait_for_function("id => { const e = document.querySelector(`.msg[data-id=\"${id}\"]`), r = e && e.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom <= innerHeight; }", arg=mid)
            print("ok  2. at the bare address too, and a link to a message opens that message once they are in")

            # ---------- 3. people who are in go straight to the app ----------
            seen = []; maya.on("framenavigated", lambda f: f == maya.main_frame and seen.append(f.url))
            maya.goto(AT + "/?door=1"); maya.wait_for_function("window.TribeClient && TribeClient.connected()")
            assert not any("/join/" in u for u in seen) and maya.evaluate("TribeClient.state().me.name") == "Maya", seen
            print("ok  3. a member goes straight to the app")

            # ---------- 4. the host closes it ----------
            api("/tribe-link", "PUT", {"slug": "the-old-pier"}, camp)
            assert goes("/?door=1") == "/join/closed" and api("/health", headers=OUTSIDE)["door"] is False, "a link with a name of its own is only for people who were sent it"
            assert goes("/t/the-old-pier") == f"/join/{code}", "and it works for them"
            api("/tribe-link", "PUT", {"slug": "lantern-crew"}, camp); assert goes("/?door=1") == f"/join/{code}"
            api("/tribe-link", "PUT", {"on": False}, camp); assert goes("/?door=1") == "/join/closed" and api("/invites/lantern-crew")["status"] == 404
            ph = page(390, 844); ph.goto(AT + "/"); ph.wait_for_url(re.compile(r"/join/closed")); ph.wait_for_selector("#again:not(.hidden)")
            text = ph.inner_text("#card"); assert "Lantern Crew" in text and "You need an invite" in text and "Read this invite" not in text, text
            assert ph.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            ph.click("#again"); ph.wait_for_url(re.compile(r"/signin\.html")); ph.wait_for_function("document.querySelector('#title').textContent === 'Welcome back to Lantern Crew'")
            maya.goto(AT + "/join/closed"); maya.wait_for_function("window.TribeClient && TribeClient.connected()")   # she is in it: the app
            api("/tribe-link", "PUT", {"on": True}, camp)
            print("ok  4. link off or renamed: a page says whose tribe it is, the code stays secret, and members can sign in")

            # ---------- 5. the tour stays on the website ----------
            web = page(); web.context.route(SITE + "/api/**", lambda r: r.fulfill(status=404, body="no server behind the website"))
            web.goto(SITE + "/"); web.wait_for_selector("#wl"); assert "This tour is pretend" in web.inner_text("#wl")
            print("ok  5. Flint's welcome tour is on the website's own address only")

            # ---------- 6. the link pasted where the app asks for an invite ----------
            reads = lambda v: web.evaluate("v => TribeApp.parseInvite(v)", v)
            cloud = {"server": "https://lantern-crew.tribecode.org", "code": "lantern-crew", "at": "https://tribecode.org/t/lantern-crew"}
            assert reads("https://tribecode.org/t/lantern-crew") == cloud and reads(" tribecode.org/t/Lantern-Crew/ ") == cloud, "typed the way the app shows it"
            assert reads("http://192.168.1.4:4848/t/crew") == {"server": "http://192.168.1.4:4848", "code": "crew", "at": "http://192.168.1.4:4848/t/crew"}
            assert not reads("https://tribecode.org/start") and not reads("lantern-crew") and not reads("192.168.1.4/t/crew")
            for _ in range(5): web.click("#wl-next")
            web.click(".wl-inv summary"); web.fill("#wl-link", AT + "/t/lantern-crew"); web.click("#wl-join")
            web.wait_for_url(re.compile(r"lantern-crew\.tribecode\.org.*/join/")); joins(web, "Priya")
            app = page(); app.goto(f"http://tauri.localhost:{PORT}/?skipIntro=1"); app.wait_for_function("window.TribeApp && TribeApp.joinLink")   # where the installed app's page lives
            app.evaluate("v => TribeApp.joinLink(v)", AT + "/t/lantern-crew"); app.wait_for_selector("text=Join Lantern Crew"); app.fill("#jn-name", "Nia"); app.click("#jn-go")
            app.wait_for_function("at => TribeStore.get().server && TribeStore.get().server.url === at && TribeClient.connected()", arg=AT)
            api("/tribe-link", "PUT", {"on": False}, camp); assert api("/invites/lantern-crew")["status"] == 404 and api("/join", "POST", {"code": "lantern-crew", "name": "Eve"})["status"] == 410
            assert sorted(m["name"] for m in api("/members", token=camp)["members"] if m["role"] != "agent") == ["Camp", "Maya", "Nia", "Priya", "Sam"]
            print("ok  6. pasted as an invite, the link opens on the website and joins in the installed app; not once it is off")
            b.close()
        assert not errors, errors
        print("e2e_cloud_door: OK")
    except Exception:
        print((tmp / "log").read_text()[-1500:]); raise
    finally: srv.terminate()


if __name__ == "__main__":
    main()
