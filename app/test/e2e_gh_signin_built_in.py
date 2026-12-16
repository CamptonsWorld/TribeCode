"""GitHub sign-in with no setup, clicked through (docs/SIGN-IN-PLAIN.md part B: server/oauth.js, relay/src/ghauth.mjs,
app/ui/oauth.js). GitHub (fakegithub.js) and the relay's broker (ghbroker.js) are local stand-ins; the tribe's host set
nothing up. An invite page shows "Continue with GitHub"; a friend clicks it, goes tribe -> broker -> GitHub -> broker ->
tribe and lands in the tribe, with no GitHub token in any address. On a new device the sign-in page signs the same friend back in. The
host's Settings > Account says "On · built in" and one switch turns it off, which takes the button off the invite
page. A phone-sized invite page keeps the button 44px tall. No page errors.
Usage: python app/test/e2e_gh_signin_built_in.py"""
import json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OFF = int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
PORT, GH_PORT, BR_PORT = 7786 + OFF, 7787 + OFF, 7788 + OFF
BASE, GH, BR = f"http://127.0.0.1:{PORT}", f"http://127.0.0.1:{GH_PORT}", f"http://127.0.0.1:{BR_PORT}"
errors = []


def wait(url):
    for _ in range(200):
        try: urllib.request.urlopen(url, timeout=2); return
        except Exception: time.sleep(0.15)
    raise SystemExit("did not start: " + url)


def api(path, method="GET", body=None, token=None, base=None):
    r = urllib.request.Request((base or BASE + "/api") + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                               headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    return json.loads(urllib.request.urlopen(r).read() or b"{}")


def wait_for(fn, what, timeout=20):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try: v = fn()
        except Exception: v = None   # mid-navigation
        if v: return v
        time.sleep(0.2)
    raise AssertionError("timed out: " + what)


TOKEN = "() => { try { return (JSON.parse(localStorage.getItem('tribecode.settings.v1') || '{}').server || {}).token || '' } catch (e) { return '' } }"


def through_github(page, what):
    """Click Continue with GitHub and land back in the tribe signed in, by way of the broker and GitHub. (An address on
    this computer needs no "is this your tribe?" page from the broker; gh_signin_broker_test.js covers that page.)"""
    seen = []
    page.on("request", lambda r: seen.append(r.url))
    page.locator('.oa-btn[data-oa="github"]').click()
    wait_for(lambda: page.evaluate("location.origin") == BASE and page.evaluate(TOKEN), what)
    hops = [u for u in seen if u.startswith(BR + "/gh/id/start") or u.startswith(GH + "/login/oauth/authorize") or u.startswith(BR + "/gh/callback") or u.startswith(BASE + "/api/oauth/github/done")]
    assert len(hops) == 4, "tribe -> broker -> GitHub -> broker -> tribe: " + json.dumps(hops)[:400]
    assert all("ghu_" not in u and "access_token" not in u for u in seen), "no GitHub token in any address"
    return page.evaluate(TOKEN)


def main():
    tmp = tempfile.mkdtemp(prefix="ghbuilt-e2e-")
    env = {**os.environ, "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_NO_REVEAL": "1", "NO_PROXY": "127.0.0.1,localhost", "HOME": tmp,
           "TRIBE_GITHUB_API": GH, "TRIBE_GITHUB_WEB": GH, "TRIBE_GITHUB_CLIENT_ID": "Iv23liTestApp0001", "TRIBE_GITHUB_BROKER": BR}
    procs = [subprocess.Popen(["node", str(ROOT / "app/test/fakegithub.js"), str(GH_PORT)], stdout=subprocess.DEVNULL),
             subprocess.Popen(["node", str(ROOT / "app/test/ghbroker.js"), str(BR_PORT), GH], stdout=subprocess.DEVNULL)]
    wait(BR + "/gh/health")
    procs.append(subprocess.Popen(["node", str(ROOT / "server/index.js"), "--port", str(PORT), "--dir", tmp + "/tribe", "--ollama", "http://localhost:9"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
    try:
        wait(BASE + "/api/health"); time.sleep(0.5)
        camp = api("/bootstrap", "POST", {"name": "Camp"})["token"]
        api("/_fake/web", "POST", {"login": "nelly"}, base=GH)
        code = api("/invites", "POST", {"maxUses": 3}, token=camp)["invite"]["code"]
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])

            # a friend joins from the invite page with GitHub; the host set nothing up
            fctx = b.new_context(viewport={"width": 1280, "height": 860})
            friend = fctx.new_page(); friend.on("pageerror", lambda e: errors.append("friend: " + str(e)))
            friend.goto(f"{BASE}/join/{code}")
            friend.wait_for_selector('.oa-btn[data-oa="github"]', timeout=15000)
            assert "Continue with GitHub" in friend.locator('.oa-btn[data-oa="github"]').inner_text()
            ftoken = through_github(friend, "the friend lands in the tribe")
            me = api("/me", token=ftoken)
            who = (me.get("user") or me)
            assert "nelly" in json.dumps(who).lower(), "the friend joined as their GitHub name: " + json.dumps(who)[:200]
            members = api("/members", token=camp); n_before = len(members.get("members") or members)

            # a new device: the sign-in page signs the same person back in, no second member
            sctx = b.new_context(viewport={"width": 1280, "height": 860})
            s = sctx.new_page(); s.on("pageerror", lambda e: errors.append("sign-in: " + str(e)))
            s.goto(BASE + "/signin.html")
            s.wait_for_selector('.oa-btn[data-oa="github"]', timeout=15000)
            stoken = through_github(s, "signed back in on a new device")
            me2 = api("/me", token=stoken); who2 = (me2.get("user") or me2)
            assert who2.get("id") == who.get("id"), "the same member, not a new one"
            members = api("/members", token=camp); assert len(members.get("members") or members) == n_before, "no second member"

            # GitHub never gave this tribe a token, and the broker took its own back
            st = api("/_fake/state", base=GH)
            assert len(st.get("revoked") or []) >= 2, "the broker took both sign-in tokens back"

            # the host: Settings > Account says "On · built in", and one switch turns it off
            hctx = b.new_context(viewport={"width": 1280, "height": 860})
            hctx.add_init_script("try { localStorage.setItem('tribecode.settings.v1', JSON.stringify({name: 'Camp', onboarded: true, tour: {done: true}, server: {url: '%s', token: '%s'}})) } catch (e) {}" % (BASE, camp))
            host = hctx.new_page(); host.on("pageerror", lambda e: errors.append("host: " + str(e)))
            host.goto(BASE + "/?skipIntro=1", wait_until="domcontentloaded", timeout=90000)
            host.wait_for_function("window.TribeClient && TribeClient.connected() && window.TribeSettings", timeout=30000)
            host.evaluate("TribeSettings.open('account')")
            host.wait_for_selector('#set-oauth .oa-prov[data-p="github"] .oa-st.on', timeout=15000)
            assert "built in" in host.locator('#set-oauth .oa-prov[data-p="github"] .oa-st').inner_text().lower()
            host.locator('#set-oauth .oa-prov[data-p="github"] summary').click()
            sw = host.locator('#set-oauth .oa-prov[data-p="github"] [data-act="builtin"]'); sw.wait_for(timeout=5000)
            assert sw.get_attribute("aria-checked") == "true"
            if os.environ.get("TRIBE_SHOTS"): host.wait_for_timeout(400); host.screenshot(path="/tmp/gh-built-in-host.png")
            sw.click()
            host.wait_for_selector('#set-oauth .oa-prov[data-p="github"] .oa-st:not(.on)', timeout=10000)
            assert api("/oauth/providers")["providers"] == [], "off for everyone"
            off = fctx.new_page(); off.goto(f"{BASE}/join/{code}"); off.wait_for_timeout(1500)
            assert off.locator('.oa-btn[data-oa="github"]').count() == 0, "no GitHub button once the host turned it off"
            host.locator('#set-oauth .oa-prov[data-p="github"] summary').click() if not host.locator('#set-oauth .oa-prov[data-p="github"] [data-act="builtin"]').is_visible() else None
            host.locator('#set-oauth .oa-prov[data-p="github"] [data-act="builtin"]').click()
            host.wait_for_selector('#set-oauth .oa-prov[data-p="github"] .oa-st.on', timeout=10000)

            # a phone: the button is there and tall enough to tap
            pctx = b.new_context(viewport={"width": 390, "height": 780}, is_mobile=True, has_touch=True)
            phone = pctx.new_page(); phone.on("pageerror", lambda e: errors.append("phone: " + str(e)))
            phone.goto(f"{BASE}/join/{code}")
            phone.wait_for_selector('.oa-btn[data-oa="github"]', timeout=15000)
            box = phone.locator('.oa-btn[data-oa="github"]').bounding_box()
            assert box["height"] >= 44 and box["x"] >= 0 and box["x"] + box["width"] <= 390, box
            if os.environ.get("TRIBE_SHOTS"): phone.screenshot(path="/tmp/gh-built-in-phone.png")
            b.close()
        assert not errors, errors
        print("e2e_gh_signin_built_in: OK (join with GitHub and no setup, by way of the broker, sign back in on a new device, tokens taken back, the host's switch, a phone)")
    finally:
        for p in procs: p.terminate()


if __name__ == "__main__":
    main()
