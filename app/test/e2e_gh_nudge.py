"""The one "Link your GitHub" reminder (feat/gh-nudge: app/ui/ghnudge.js, server/ghcollab.js, docs/GITHUB-CONNECT.md).
GitHub is a stand-in (app/test/fakegithub.js): nothing reaches the real GitHub.
  A. Dani joins a tribe whose owner linked GitHub and listed a team repo. On opening the tribe she sees one card with
     the sign-in right there, a "Make one free" sign-up link and Skip. Linking (a token here; the code flow is
     e2e_github_tap.py) adds her to the repo and accepts the invite at once: the card says "you're in".
  B. Reloading never shows it again. Sam skips it; it never comes back for him either, and Skip closes it.
  D. A new tribe with no code on GitHub: the reminder is never due. With code, it waits behind an open first screen
     (Make it yours) and comes once that closes. A person who came by a sign-in link isn't asked for their name again.
  C. The owner sees Settings > GitHub > Team code with the repo and who is on it. Phone 390: a bottom sheet. No page errors.
Usage: python app/test/e2e_gh_nudge.py"""
import os; os.environ.setdefault("TRIBE_LOOK_STILL", "0")   # about what opens by itself (docs/BATCH-TESTING.md)
import json, os, subprocess, sys, tempfile, time, urllib.request, urllib.error
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OFF = int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
PORT = 7760 + OFF; GH_PORT = 7761 + OFF
BASE = f"http://127.0.0.1:{PORT}"; GH = f"http://127.0.0.1:{GH_PORT}"
errors = []


def api(path, method="GET", body=None, token=None, base=BASE + "/api"):
    h = {"Content-Type": "application/json"}
    if token: h["Authorization"] = "Bearer " + token
    r = urllib.request.Request(base + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers=h)
    try:
        with urllib.request.urlopen(r, timeout=30) as x: return x.status, json.loads(x.read().decode() or "{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read().decode() or "{}")


def wait(url):
    for _ in range(200):
        try: urllib.request.urlopen(url, timeout=2); return
        except Exception: time.sleep(0.15)
    raise SystemExit("did not start: " + url)


def main():
    tmp = tempfile.mkdtemp(prefix="ghnudge-")
    env = {**os.environ, "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_NO_REVEAL": "1", "NO_PROXY": "127.0.0.1,localhost", "HOME": tmp,
           "TRIBE_GITHUB_API": GH, "TRIBE_GITHUB_CLIENT_ID": "Ov23liTestClient1"}
    fake = subprocess.Popen(["node", str(ROOT / "app/test/fakegithub.js"), str(GH_PORT)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    srv = subprocess.Popen(["node", str(ROOT / "server/index.js"), "--port", str(PORT), "--dir", tmp + "/tribe", "--ollama", "http://localhost:9"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        wait(BASE + "/api/health"); time.sleep(0.5)
        camp = api("/bootstrap", "POST", {"name": "Camp"})[1]["token"]
        assert api("/github", token=camp)[1]["github"]["nudge"] is False, "nothing on GitHub yet: nobody is asked"
        assert api("/github/token", "POST", {"token": "ghp_CamptonsWorld_" + "x" * 24}, token=camp)[0] == 200
        assert api("/github/collab", "PUT", {"repos": ["CamptonsWorld/UCPS-Theater"]}, token=camp)[0] == 200
        def join(name): return api("/join", "POST", {"code": api("/invites", "POST", {"hours": 1, "maxUses": 1}, token=camp)[1]["invite"]["code"], "name": name})[1]["token"]
        dani, sam, kit = join("Dani"), join("Sam"), join("Kit")

        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            def page(tok, name, w=1280, h=860, q="?skipIntro=1&ghnudge=1"):
                ctx = b.new_context(viewport={"width": w, "height": h})
                ctx.add_init_script("try { localStorage.setItem('tribecode.helpers.v1', JSON.stringify({flint:1,brain:1,ai:1})); localStorage.setItem('tribecode.settings.v1', JSON.stringify({name: '%s', onboarded: true, tour: {done: true}, server: {url: '%s', token: '%s'}})) } catch (e) {}" % (name, BASE, tok))
                pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
                pg.goto(BASE + "/" + q, wait_until="domcontentloaded", timeout=90000)
                pg.wait_for_function("window.TribeClient && TribeClient.connected() && window.TribeGhNudge", timeout=30000)
                return pg

            def newcomer(pg):   # the four-page guide comes first; its last page can be left without bringing an agent
                pg.wait_for_selector(".ssn-guide", timeout=20000); pg.wait_for_timeout(4000)
                assert pg.locator("#ghn").count() == 0, "never on top of the guide"
                for _ in range(3): pg.click(".ssn-guide [data-g='next']")
                last = pg.locator(".ssn-guide .ssn-acts button"); w = pg.viewport_size["width"]
                assert last.all_inner_texts() == ["Back", "Not now", "Bring my agent"], last.all_inner_texts()
                assert all(x["x"] >= 0 and x["x"] + x["width"] <= w for x in [last.nth(i).bounding_box() for i in range(3)]), "all three fit"
                pg.click(".ssn-guide [data-g='skip']"); pg.wait_for_selector(".ssn-veil", state="detached", timeout=5000)

            # ---------- A. shown once, link right there, on the code at once ----------
            pg = page(dani, "Dani")
            newcomer(pg); pg.wait_for_selector("#ghn", timeout=25000)
            t = pg.inner_text("#ghn")
            assert "Link your GitHub" in t and "right away" in t and "Skip" in t, t
            assert pg.get_attribute("#ghn a[href='https://github.com/signup']", "target") == "_blank", "sign-up link"
            pg.wait_for_selector("#ghn [data-gh='start']", timeout=10000)
            assert api("/github", token=dani)[1]["github"]["nudge"] is False, "shown: never again"
            urllib.request.urlopen(urllib.request.Request(GH + "/_fake/web", method="POST", data=json.dumps({"slowAccept": 1200}).encode()))   # invited at once, on the code a second later: the card doesn't ask for what is done for them
            pg.click("#ghn .gh-paste summary"); pg.fill("#ghn #gh-tok", "ghp_DaniDownloads_" + "y" * 24); pg.click("#ghn [data-gh='token']")
            pg.wait_for_selector("#ghn .ghn-done:not([hidden]) .ghn-repos li", timeout=20000)
            li = pg.inner_text("#ghn .ghn-repos")
            assert "CamptonsWorld/UCPS-Theater" in li and "you're in" in li, li
            st = json.loads(urllib.request.urlopen(GH + "/_fake/state").read())
            assert any(c["login"] == "DaniDownloads" and c["repo"] == "CamptonsWorld/UCPS-Theater" for c in st["collabs"]), st["collabs"]
            pg.click("#ghn [data-ghn='close']"); assert pg.locator("#ghn").count() == 0

            # ---------- B. never again; Skip closes it for good ----------
            pg.reload(); pg.wait_for_function("window.TribeClient && TribeClient.connected()", timeout=30000); pg.wait_for_timeout(5000)
            assert pg.locator("#ghn").count() == 0, "linked: no reminder"
            ps = page(sam, "Sam", 390, 844); newcomer(ps); ps.wait_for_selector("#ghn", timeout=25000)
            box = ps.locator("#ghn").bounding_box(); assert box["x"] <= 1 and abs(box["x"] + box["width"] - 390) <= 1, ("a bottom sheet on a phone", box)
            ps.click("#ghn .ghn-acts [data-ghn='skip']"); assert ps.locator("#ghn").count() == 0
            ps.reload(); ps.wait_for_function("window.TribeClient && TribeClient.connected()", timeout=30000); ps.wait_for_timeout(5000)
            assert ps.locator("#ghn").count() == 0, "skipped: never again"

            # ---------- C. the owner's Team code ----------
            pc = page(camp, "Camp", q="?skipIntro=1")
            pc.evaluate("TribeSettings.open('projects', 'set-ghteam')"); pc.wait_for_selector("#set-ghteam .ghn-team", timeout=15000)
            assert pc.input_value("#ghn-repos") == "CamptonsWorld/UCPS-Theater"
            pc.wait_for_function("document.querySelector('#set-ghteam').innerText.includes('@DaniDownloads')", timeout=10000)
            assert "on the code" in pc.inner_text("#set-ghteam")

            # ---------- D. one thing at a time ----------
            pk = page(kit, "Kit"); newcomer(pk); pk.evaluate("TribePersonalize.open(0)"); pk.wait_for_selector("#pz")
            pk.wait_for_timeout(7000); assert pk.locator("#ghn").count() == 0, "waits behind the first screen"
            assert api("/github", token=kit)[1]["github"]["nudge"] is True, "not used up while waiting"
            pk.click("#pz-skip"); pk.wait_for_selector("#ghn", timeout=15000)
            link = api("/device-link", "POST", {"label": "Laptop"}, token=camp)[1]["path"]
            pm = b.new_context(viewport={"width": 1280, "height": 860}).new_page(); pm.on("pageerror", lambda e: errors.append(str(e)))
            pm.goto(BASE + link, wait_until="domcontentloaded"); pm.wait_for_function("window.TribeClient && TribeClient.connected() && window.TribePersonalize", timeout=30000)
            assert pm.evaluate("localStorage.getItem('tribecode.personalized')") == "link", "a sign-in link: the name is known"
            b.close()
        assert not errors, errors
        print("e2e_gh_nudge: passed")
    finally:
        srv.terminate(); fake.terminate()


if __name__ == "__main__":
    main()
