"""What the tribe makes shows in Preview, for the friends who join too (server/preview.js, app/ui/preview.js).

A website from the website designer or an app from App Creator lives in no code repository, so Preview used to say
"What should it be?" to everyone, and a friend's first screen was that empty card. Checks, in one tribe:
  the start page   a sentence makes a website; a friend joins from the link on a phone and taps App: there it is
  the friend       full screen opens it in its own tab; when the host changes it, the friend's screen follows by itself; a
                   comment on the page, and a copy to download that needs no internet
  the host         Preview opens on the Website side; its share link works without signing in; Select is off, and asking
                   Flint for an edit points at the designer instead of starting a second website; a timer still works
  an app as well   Preview opens on the App side with the app; the website stays one tap away; a page in the code comes first
  New project      a website made there (its code folder has no page) shows as well
  nothing made     still "What should it be?"; the first thing made appears by itself, but not over half-typed words
Usage: python app/test/e2e_preview_made.py [--shots DIR]
"""
import os; os.environ.setdefault("TRIBE_LOOK_STILL", "0")   # about what opens by itself (docs/BATCH-TESTING.md)
import json, os, pathlib, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
PORT = 5505 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
BASE = f"http://localhost:{PORT}"
SHOTS = sys.argv[sys.argv.index("--shots") + 1] if "--shots" in sys.argv else None
IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
errors = []

def watch(pg, tag): pg.on("pageerror", lambda e: errors.append(f"{tag}: {e}"))
def shot(pg, name):
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, f"made-{name}.png"))

def shown(pg):
    """the words on the page inside Preview, '' while there is none"""
    fr = pg.query_selector("#pvw-iframe"); f = fr and fr.content_frame()
    try: return f.evaluate("document.body ? document.body.innerText : ''") if f else ""
    except Exception: return ""

def until(pg, fn, what, secs=15):
    end = time.time() + secs
    while time.time() < end:
        v = fn()
        if v: return v
        pg.wait_for_timeout(100)
    raise AssertionError("waited too long for " + what)

def main():
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="tribe-made-"))
    env = {**os.environ, "HOME": str(tmp), "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_RELAY": "off", "NO_PROXY": "127.0.0.1,localhost"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], stdout=open(tmp / "log", "w"), stderr=subprocess.STDOUT, env=env)
    try:
        for _ in range(80):
            try: urllib.request.urlopen(BASE + "/api/health", timeout=1); break
            except Exception: time.sleep(0.25)
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            pg = b.new_page(viewport={"width": 1440, "height": 900}); watch(pg, "host")
            pg.goto(BASE + "/?skipIntro=1"); pg.wait_for_function("window.TribeFirstLook && window.TribePreview && TribeClient.connected()", timeout=20000); pg.wait_for_timeout(800)
            api = lambda path, method="GET", body=None: pg.evaluate("([p, m, b]) => TribeClient.api(p, { method: m, body: b || undefined })", [path, method, body])
            headline = lambda pid, words: pg.evaluate("""async ([pid, words]) => { const u = '/projects/' + pid + '/site-config', r = await TribeClient.api(u);
                const h = r.config.pages[0].blocks.find(x => x.type === 'hero'); h.props.title = words; await TribeClient.api(u, { method: 'PUT', body: { config: r.config, base: r.rev } }); }""", [pid, words])
            pid = pg.evaluate("TribeClient.project()")

            # ---------- the start page: one sentence, then a friend joins on a phone ----------
            pg.evaluate("TribeShell.go('home')"); pg.wait_for_timeout(400)
            pg.evaluate("([pid]) => TribeFirstLook.start({ pid, idea: \"A website for my friend's bakery\", name: 'Bakery' })", [pid])
            pg.wait_for_selector("#fpv .fpv-acts", timeout=40000); assert pg.evaluate("TribeFirstLook.state().kind") == "site"
            pg.click('#fpv [data-fpv="close"]')
            assert not [x for x in api("/projects")["projects"] if x["id"] == pid][0]["hasRepo"], "this project has no code folder"
            code = api("/invites", "POST", {"role": "builder"})["invite"]["code"]
            phone = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, user_agent=IPHONE)
            fr = phone.new_page(); watch(fr, "friend"); fr.goto(f"{BASE}/join/{code}"); fr.wait_for_load_state("load")
            fr.fill("#name", "Noor"); fr.click("#go"); fr.wait_for_url("**/m/*/**", timeout=20000)
            fr.wait_for_selector(".ssn-veil [data-g=skip]", timeout=15000); fr.click(".ssn-veil [data-g=skip]")
            fr.click("#ssn-tabs [data-st=app]"); until(fr, lambda: "My friend's bakery" in shown(fr), "the friend's App tab to show the website")
            assert not fr.evaluate("document.querySelector('#pvw').classList.contains('is-empty')")
            shot(fr, "390-friend")

            # full screen, from the phone's More menu: the website in its own tab
            fr.click("#ssn-tabs [data-st=more]"); fr.wait_for_selector(".ssn-more [data-m=full]")
            with fr.expect_popup() as pop: fr.click(".ssn-more [data-m=full]")
            tab = pop.value; tab.wait_for_url("**/preview/**", timeout=10000); tab.wait_for_load_state("load")
            assert "My friend's bakery" in tab.inner_text("body"), tab.inner_text("body")[:200]
            shot(tab, "390-full-screen")

            # the host changes it: the friend's Preview and the full-screen tab follow, nobody reloads
            headline(pid, "Fresh bread by seven")
            until(tab, lambda: "Fresh bread by seven" in tab.inner_text("body"), "the full-screen tab to follow")
            fr.evaluate("TribePreview.open()"); until(fr, lambda: "Fresh bread by seven" in shown(fr), "the friend's Preview to follow")
            headline(pid, "Fresh bread by six"); until(fr, lambda: "Fresh bread by six" in shown(fr), "the friend's Preview to follow while it is open")
            tab.close()

            # the friend comments on the page, and downloads a copy that needs no internet
            fr.click("#pvw .pin-cbtn"); fr.wait_for_timeout(400); box = fr.locator("#pvw-frame").bounding_box(); fr.touchscreen.tap(box["x"] + 60, box["y"] + 300)
            fr.fill(".pin-form textarea", "Love this"); fr.click(".pin-form .primary")
            until(pg, lambda: any(x["thread"][0]["text"] == "Love this" for x in api("/pins")["pins"]), "the friend's comment")
            with fr.expect_download() as dl: fr.evaluate("TribeSession.saveCopy()")
            copy = pathlib.Path(dl.value.path()).read_text(); assert "Fresh bread by six" in copy and "url('fonts/" not in copy and "data:font/woff2" in copy, copy[:600]

            # ---------- the host's own Preview: the Website side, a link that works, edits in the designer ----------
            pg.evaluate("TribePreview.open()"); until(pg, lambda: "Fresh bread by six" in shown(pg), "the host's Preview")
            assert pg.evaluate("TribePreview.source()") == "site" and "website designer" in pg.inner_text("#pvw-meta")
            assert pg.is_disabled(".pvw-edit") and pg.is_visible('.pvw-design[data-act="design"]'), "changed in the designer, so Design, not Select"
            pg.click('#pvw [data-act="share"]'); link = until(pg, lambda: pg.get_attribute("#pvw", "data-share"), "the share link")
            page = urllib.request.urlopen(link.replace(link.split("/preview/")[0], BASE), timeout=10).read().decode()
            assert "/preview/" in link and "localhost" not in link and "Fresh bread by six" in page, ("the link opens the website with no sign-in", link)
            pg.evaluate("TribePreviewFlint.ask('make the headline say Hello')"); pg.wait_for_timeout(600)
            said = pg.inner_text("#pvf .flm-thread"); assert said.count("website designer") >= 2, ("the first line and the answer both say where it changes", said)
            assert pg.locator("#pvf .flm-chips .fl-chip").all_inner_texts() == ["Invite a friend", "Publish it"], "next steps, not edits"
            pg.evaluate("TribePreviewFlint.ask('set a timer for 10 minutes')"); until(pg, lambda: "10 minutes" in pg.inner_text("#pvf .flm-thread").split("set a timer for 10 minutes")[-1], "Flint's everyday commands to work here too")
            assert api(f"/projects/{pid}/website")["website"]["gen"]["draft"] is None and "Fresh bread by six" in shown(pg), "no second website in front of it"
            shot(pg, "1440-website")
            pg.locator("#pvf button:has-text('Open the designer')").last.click(); pg.wait_for_function("document.body.classList.contains('wdz-open')", timeout=8000); pg.evaluate("TribeSiteDesigner.close()"); pg.wait_for_timeout(400)

            # ---------- an app as well: the App side runs it, the website is one tap away ----------
            pg.evaluate("TribePreview.close()")
            pg.evaluate("pid => TribeClient.api('/projects/' + pid + '/app-config', { method: 'PUT', body: { config: TribeAppCore.normalize(TribeAppCore.template('habits')), base: 0 } })", pid)
            until(pg, lambda: api("/preview")["preview"]["made"] == "app", "the app to be ready")
            pg.evaluate("TribePreview.open()"); until(pg, lambda: "habits" in shown(pg).lower(), "the app in Preview")
            assert pg.evaluate("TribePreview.source()") == "app" and "App Creator" in pg.inner_text("#pvw-meta") and pg.is_disabled(".pvw-edit")
            assert pg.locator("#pvf button:has-text('Open App Creator')").count() == 1, pg.inner_text("#pvf")
            # "turn on edit mode" goes where it is changed: App Creator here, the designer for the website below
            pg.evaluate("void TribeFlint.ask('turn on edit mode')"); pg.wait_for_function("!!document.querySelector('#apc') && !document.querySelector('#pvw')", timeout=8000)
            pg.evaluate("TribeAppCreator.close()"); pg.wait_for_timeout(400); pg.evaluate("TribePreview.open()"); until(pg, lambda: "habits" in shown(pg).lower(), "the app in Preview again")
            shot(pg, "1440-app"); pg.click('#pvw [data-src="site"]'); until(pg, lambda: "Fresh bread by six" in shown(pg), "the website, one tap away")
            pg.evaluate("void TribeFlint.ask('turn on edit mode')"); pg.wait_for_function("document.body.classList.contains('wdz-open') && !document.querySelector('#pvw')", timeout=8000)
            pg.evaluate("TribeSiteDesigner.close()"); pg.wait_for_timeout(400); pg.evaluate("TribePreview.open()"); until(pg, lambda: "Fresh bread by six" in shown(pg), "the website in Preview again")

            # ---------- the code's first page comes before what was made, also in a Preview that is already open ----------
            pg.click('#pvw [data-src="app"]'); until(pg, lambda: "habits" in shown(pg).lower(), "the app again")
            api(f"/projects/{pid}/flint/build", "POST", {"starter": "snake", "ask": "a snake game", "name": "Snake Night"})
            until(pg, lambda: "of the code" in pg.inner_text("#pvw-meta") and "habits" not in shown(pg).lower(), "the game in the code to take over")
            assert not pg.is_disabled(".pvw-edit"), "a page in the code can be selected again"
            for _ in range(2): until(fr, lambda: "Fresh bread by six" in shown(fr), "the friend, still on the Website side, to keep the website"); fr.wait_for_timeout(700)
            assert fr.evaluate("TribePreview.source()") == "site"
            headline(pid, "Fresh bread by five"); until(fr, lambda: "Fresh bread by five" in shown(fr), "the friend's website to follow a change, beside the code too")
            pg.evaluate("TribePreview.close()"); pg.wait_for_timeout(300)

            # ---------- New project: a website whose code folder has no page yet ----------
            pg.evaluate("TribeProjects.gallery()"); pg.wait_for_selector("#np-idea", timeout=10000); pg.fill("#np-idea", "A portfolio for my photography"); pg.click("#np-idea-go")
            pg.wait_for_selector("#fpv .fpv-acts", timeout=40000); p2 = pg.evaluate("TribeFirstLook.state().pid"); pg.click('#fpv [data-fpv="close"]'); pg.wait_for_timeout(800)
            st = api("/preview")["preview"]; assert st["project"] == p2 and st["hasRepo"] and not st["hasIndex"] and st["made"] == "site", st
            pg.evaluate("TribePreview.open()"); until(pg, lambda: "photography" in shown(pg).lower(), "the new project's website")
            headline(p2, "Light and shadow"); until(pg, lambda: "Light and shadow" in shown(pg), "the new project's website to follow a change")
            pg.click('#pvw [data-src="app"]'); pg.wait_for_selector("#pvw .pvw-build")   # the App side is honest: nothing to run, and the way to the website
            assert "What should it be?" in pg.inner_text("#pvw-frame") and pg.is_visible('#pvw-frame [data-act="tosite"]')
            pg.evaluate("TribePreview.close()"); pg.wait_for_timeout(300)

            # ---------- nothing made yet: the empty card, until there is something ----------
            blank = lambda name: (lambda r: (r.get("project") or r)["id"])(api("/projects", "POST", {"name": name}))
            made = lambda to, name: pg.evaluate("([pid, name]) => TribeClient.api('/projects/' + pid + '/site-config', { method: 'PUT', body: { config: TribeSiteCfg.fromTemplate(TribeSiteCfg.TEMPLATES[0], { name }), base: 0 } })", [to, name])
            for name, words in [("Fern Books", ""), ("Moss Radio", "A radio for moss")]:
                q = blank(name); pg.evaluate("p => TribeProjects.switchTo(p, 'home')", q); pg.wait_for_function("p => TribeClient.project() === p", arg=q); pg.wait_for_timeout(500)
                pg.evaluate("TribePreview.open()"); pg.wait_for_selector("#pvw-bprompt", timeout=10000); assert "What should it be?" in pg.inner_text("#pvw-frame")
                if words: pg.fill("#pvw-bprompt", words)
                made(q, name)
                if words: pg.wait_for_selector('#pvw-frame [data-act="tosite"]', timeout=10000); pg.wait_for_timeout(1500); assert pg.input_value("#pvw-bprompt") == words, "half-typed words stay, and the website is offered under them"
                else: until(pg, lambda: pg.evaluate("TribePreview.source()") == "site" and shown(pg), "the first website to appear by itself")
                pg.evaluate("TribePreview.close()"); pg.wait_for_timeout(300)
            b.close()
    finally:
        srv.terminate()
    assert not errors, errors[:6]
    print("e2e_preview_made: ok (friend sees it, full screen, live, share link, designer not page edits, app, code first, New project, empty until made)")

if __name__ == "__main__":
    main()
