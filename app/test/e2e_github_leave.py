"""Whoever leaves the tribe comes off its code on GitHub (docs/SCAN-FIXES.md section 5): what people see. The server's side is
app/test/ghcollab_leave_test.js. GitHub is a stand-in (app/test/fakegithub.js): nothing reaches the real GitHub.
  1. Members > Remove from the tribe names the repos they come off, only the ones TribeCode put them on; then they are off
  2. someone the owner had added by hand: the owner gets a notice that opens Members, with "Still on your code" on top,
     Take them off and They can stay; an admin who isn't the owner sees no such list; it is in Settings > GitHub too
  3. GitHub is away: the list says so, and Try again works once it is back
  4. leaving on your own, on a phone: the window says what goes, and it goes. The list fits a phone, and speaks Spanish
  5. the activity log says who came off what
Usage: python app/test/e2e_github_leave.py
"""
import json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OFF = int(os.environ.get("TRIBE_PORT_OFFSET") or 0)
PORT, GH_PORT = 6372 + OFF, 6373 + OFF
B, GH = f"http://127.0.0.1:{PORT}", f"http://127.0.0.1:{GH_PORT}"
SHOTS = os.environ.get("SHOTS")


def ask(url, method="GET", body=None, token=None):
    req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    with urllib.request.urlopen(req, timeout=20) as r: return json.loads(r.read() or b"{}")


api = lambda path, method="GET", body=None, token=None: ask(B + "/api" + path, method, body, token)
fake = lambda path, body: ask(GH + "/_fake/" + path, "POST", body)
on = lambda login: sorted(c["repo"] for c in ask(GH + "/_fake/state")["collabs"] if c["login"] == login)


def until(what, fn, secs=12):
    end = time.time() + secs
    while time.time() < end:
        v = fn()
        if v: return v
        time.sleep(0.1)
    raise AssertionError("never happened: " + what)


def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-ghleave-")); errors = []
    env = {**os.environ, "HOME": str(tmp), "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_RELAY": "off", "TRIBE_GITHUB_API": GH, "TRIBE_GITHUB_CLIENT_ID": "Ov23liTestClient1"}
    gh = subprocess.Popen(["node", str(ROOT / "app/test/fakegithub.js"), str(GH_PORT)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    srv = subprocess.Popen(["node", str(ROOT / "server/index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], env=env, stdout=open(tmp / "log", "w"), stderr=subprocess.STDOUT)
    try:
        for _ in range(80):
            try: api("/health"); break
            except Exception: time.sleep(0.25)
        camp = api("/bootstrap", "POST", {"name": "Camp", "tribe": "Lantern Crew"})["token"]
        api("/github/token", "POST", {"token": "ghp_camp_" + "x" * 24}, camp)
        api("/github/collab", "PUT", {"repos": ["camp/skate", "camp/tools"]}, camp)
        fake("collab", {"repo": "camp/skate", "login": "samskates"})   # the owner had added Sam on GitHub, long ago
        who = {}
        for name, login in (("Maya", "mayacodes"), ("Sam", "samskates"), ("Kim", "kimbuilds"), ("Ana", "anapaints"), ("Lou", "")):
            r = api("/join", "POST", {"name": name, "code": api("/invites", "POST", {}, camp)["invite"]["code"]}); who[name] = (r["token"], r["member"]["id"])
            if login:
                api("/github/token", "POST", {"token": f"ghp_{login}_" + "y" * 24}, r["token"])
                until(name + " is on the code", lambda: on(login) == ["camp/skate", "camp/tools"])
        api("/team/role", "POST", {"member": who["Lou"][1], "role": "admin"}, camp)

        with sync_playwright() as p:
            b = p.chromium.launch(args=["--no-proxy-server"])
            def page(tok, name, phone=False, lang="en"):
                cx = b.new_context(viewport={"width": 390, "height": 844} if phone else {"width": 1440, "height": 900}, is_mobile=phone, has_touch=phone, device_scale_factor=2 if SHOTS else 1)
                s = json.dumps({"name": name, "color": "#38C6B1", "onboarded": True, "server": {"url": "", "token": tok}, "tour": {"done": True}})
                cx.add_init_script(f"localStorage.setItem('tribecode.settings.v1', {json.dumps(s)}); localStorage.setItem('tribecode.session.guide:' + location.origin, '1'); localStorage.setItem('tribecode.lang', '{lang}')")
                pg = cx.new_page(); pg.set_default_timeout(20000); pg.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
                pg.goto(B + "/?skipIntro=1"); pg.wait_for_function("window.TribeMembers && TribeClient.connected()"); return pg
            def shot(pg, name):
                if SHOTS: pg.wait_for_timeout(350); pg.screenshot(path=f"{SHOTS}/{name}.png")
            def remove(pg, name):   # Members > the person > Remove from the tribe; -> what the window says
                pg.evaluate("TribeMembers.open('people')"); row = pg.locator("#mb-body .mb-row", has_text=name); row.wait_for()
                if not row.locator("[data-mb='remove']").count(): row.locator(".mb-main").click()
                row.locator("[data-mb='remove']").click(); pg.wait_for_selector("#bk-remove-go")
                pg.wait_for_function("document.querySelector('.bk-lines').innerText.includes('GitHub')"); return pg.inner_text(".bk-lines")
            cp = page(camp, "Camp")

            # ---------- 1. removing someone takes them off the code ----------
            t = remove(cp, "Maya"); assert not cp.is_visible("#bk-type"), "their name is only asked for to remove their messages"; assert "They also come off your code on GitHub: camp/skate, camp/tools" in t, t
            shot(cp, "remove-sheet"); cp.click("#bk-remove-go"); until("Maya is off", lambda: on("mayacodes") == [])
            assert cp.locator(".ghl").count() == 0, "nothing left to decide"
            print("ok  1. the window names the repos, and she is off them")

            # ---------- 2. added by hand: the owner decides ----------
            t = remove(cp, "Sam"); assert "GitHub: camp/tools" in t and "camp/skate" not in t, t   # only what TribeCode did
            cp.click("#bk-remove-go"); cp.wait_for_selector("#mb-body .ghl"); t = cp.inner_text(".ghl")
            assert "Still on your code" in t and "Sam" in t and "@samskates" in t and "camp/skate" in t and "camp/tools" not in t and "may not have added them" in t, t
            assert cp.get_attribute(".ghl a", "href") == "https://github.com/camp/skate/settings/access"
            shot(cp, "still-on-your-code"); assert on("samskates") == ["camp/skate"]
            lou = page(who["Lou"][0], "Lou"); lou.evaluate("TribeMembers.open('people')"); lou.wait_for_selector("#mb-body .mb-row"); lou.wait_for_timeout(800)
            assert lou.locator(".ghl").count() == 0, "an admin removes people, but the GitHub sign-in is the owner's"
            assert [i["view"] for i in api("/notify/inbox", token=camp)["items"] if i["title"] == "Sam may still be on your code on GitHub"] == ["members"]
            cp.evaluate("TribeMembers.close()"); cp.evaluate("TribeSettings.open('projects', 'set-ghteam')"); cp.wait_for_selector("#set-ghteam .ghl"); cp.locator("#set-ghteam").scroll_into_view_if_needed(); shot(cp, "settings-team-code")
            cp.evaluate("TribeSettings.close()"); cp.evaluate("TribeMembers.open('people')"); cp.wait_for_selector("#mb-body .ghl")
            cp.click("#mb-body [data-ghl='off']"); cp.wait_for_selector("#mb-body .ghl", state="detached"); until("Sam is off", lambda: on("samskates") == [])
            print("ok  2. someone added by hand stays until the owner says so")

            # ---------- 3. GitHub is away ----------
            fake("web", {"down": True}); remove(cp, "Kim"); cp.click("#bk-remove-go"); cp.wait_for_selector("#mb-body .ghl"); t = cp.inner_text(".ghl")
            assert "GitHub didn’t answer. TribeCode keeps trying." in t and "Try again" in t and "Take them off" not in t, t
            cp.click("#mb-body [data-ghl='off']"); cp.wait_for_function("(document.querySelector('.toast, #toast') || {}).innerText"); cp.wait_for_selector("#mb-body [data-ghl='off']:not([disabled])")
            assert on("kimbuilds") == ["camp/skate", "camp/tools"]
            ph = page(camp, "Camp", phone=True); ph.evaluate("TribeMembers.open('people')"); ph.wait_for_selector("#mb-body .ghl"); shot(ph, "still-on-your-code-phone")
            bx = [ph.locator("#mb-body .ghl .btn").nth(i).bounding_box() for i in range(2)]; assert all(x["x"] >= 0 and x["x"] + x["width"] <= 390 and x["height"] >= 40 for x in bx), bx
            assert ph.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            es = page(camp, "Camp", lang="es"); es.evaluate("TribeMembers.open('people')"); es.wait_for_selector("#mb-body .ghl"); t = es.inner_text(".ghl"); assert "Kim" in t and "Still on" not in t and "Try again" not in t and "GitHub didn" not in t, t
            shot(es, "still-on-your-code-es")
            fake("web", {"down": False}); until("Kim is off", lambda: on("kimbuilds") == []); cp.wait_for_selector("#mb-body .ghl", state="detached")
            print("ok  3. GitHub away: it says so, and tries again; it fits a phone")

            # ---------- 4. leaving on your own ----------
            ap = page(who["Ana"][0], "Ana", phone=True); ap.evaluate("void TribeMembers.leaveTribe()"); ap.wait_for_selector("#mb-confirm"); t = ap.inner_text("#mb-confirm")
            assert "You also come off the code on GitHub: camp/skate, camp/tools" in t and "Your saved GitHub sign-in is deleted from this tribe." in t, t
            shot(ap, "leave-phone"); ap.click("#mb-confirm [data-cf='yes']"); ap.wait_for_selector("#mb-gone"); until("Ana is off", lambda: on("anapaints") == [])
            assert not (tmp / "tribe/.tribe/secrets" / (who["Ana"][1] + ".json")).exists(), "her saved sign-in is gone"
            assert "GitHub" not in lou.evaluate("(async () => { void TribeMembers.leaveTribe(); await new Promise(r => setTimeout(r, 1200)); return document.querySelector('#mb-confirm').innerText; })()"), "no GitHub, no word about it"
            print("ok  4. leaving on your own says it too, and does it")

            # ---------- 5. the log ----------
            cp.evaluate("TribeMembers.open('activity')"); cp.wait_for_selector("#mb-body .mb-log li[data-kind='removed']"); t = cp.inner_text("#mb-body .mb-log")
            assert "Maya was taken off camp/skate on GitHub" in t and "Sam was taken off camp/skate on GitHub" in t, t
            print("ok  5. the activity log has it")
            b.close()
        assert not errors, errors
        print("e2e_github_leave: all checks passed")
    finally:
        srv.terminate(); gh.terminate()


if __name__ == "__main__": main()
