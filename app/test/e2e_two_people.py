"""Two people at work on the same thing in the same minute, and one person with a computer and a phone, in the browser: what each
of them types stays, on both screens, and the cursor stays where it was (docs/COPIES.md "Two people change the same thing",
TribeCopies.follow, TribeHub.scratch; the server's side is app/test/two_people_test.js).

1. Your notes: a note from the computer shows on the phone. Both have it open and type: every word is on both.
2. The tribe's computer goes off while you write, the app is closed: the note is there when the tribe is back, on the phone too.
3. The Launch kit: Maya writes one headline, Sam another, at the same time. Nobody's words or cursor jump.
4. Motion Studio: Maya gives it a name while Sam changes its size.
5. A website made from a template: two fields, two people.
Usage: python app/test/e2e_two_people.py"""
import json, os, subprocess, tempfile, time, urllib.request, urllib.error
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 5480 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"
errors = []


def api(path, method="GET", body=None, token=None, project=None):
    h = {"Content-Type": "application/json"}
    if token: h["Authorization"] = "Bearer " + token
    if project: h["X-Project"] = project
    r = urllib.request.Request(BASE + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers=h)
    with urllib.request.urlopen(r, timeout=30) as x: return json.loads(x.read() or b"{}")


def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-two-", dir="/tmp"))
    env = {**os.environ, "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "NO_PROXY": "127.0.0.1,localhost", "HOME": str(tmp)}

    def start():
        s = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], stdout=open(tmp / "log", "a"), stderr=subprocess.STDOUT, env=env)
        for _ in range(100):
            try: api("/health"); return s
            except Exception: time.sleep(0.15)
        raise AssertionError("the tribe did not start: " + (tmp / "log").read_text()[-800:])

    srv = start()
    try:
        maya = api("/bootstrap", "POST", {"name": "Maya"})["token"]
        sam = api("/join", "POST", {"code": api("/invites", "POST", {}, token=maya)["invite"]["code"], "name": "Sam"})["token"]
        p = api("/projects", "POST", {"name": "Leaf"}, token=maya); pid = (p.get("project") or p)["id"]
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])

            def ctx(name, token, w=1280, h=860, **kw):
                c = b.new_context(viewport={"width": w, "height": h}, **kw)
                c.add_init_script(f"try {{ localStorage.setItem('tribecode.settings.v1', JSON.stringify({{name: '{name}', onboarded: true, tour: {{done: true}}, server: {{url: '{BASE}', token: '{token}'}}}})); localStorage.setItem('tribecode.project:{BASE}', '{pid}'); localStorage.setItem('tribecode.help.seen', '1'); }} catch {{}}")
                return c

            def win(c, who):
                pg = c.new_page(); pg.set_default_timeout(15000); pg.on("pageerror", lambda e: errors.append(f"{who}: {e}"))
                pg.goto(BASE + "/?skipIntro=1"); pg.wait_for_function("window.TribeClient && TribeClient.connected() && TribeClient.state().me && window.TribeHub"); return pg

            def until(pg, js, what, t=8):
                end = time.time() + t
                while time.time() < end:
                    if pg.evaluate(js): return
                    pg.wait_for_timeout(60)
                raise AssertionError(what + ": " + js)

            # ---- 1: your notes on two devices ----
            mc, sc = ctx("Maya", maya), ctx("Sam", sam); phc = ctx("Maya", maya, 390, 844, has_touch=True, is_mobile=True)
            pc, ph = win(mc, "computer"), win(phc, "phone")
            ph.evaluate("TribeHub.open('docs')"); pc.evaluate("TribeHub.startNote()"); pc.wait_for_selector("#note-title")
            pc.keyboard.type("Shopping"); pc.keyboard.press("Enter"); pc.keyboard.type("milk")
            until(ph, "[...document.querySelectorAll('#hub-docs .dc-card')].some(x => /Shopping/.test(x.textContent))", "the note is on the phone too")
            nid = pc.evaluate("TribeHub.scratch.notes()[0].id"); ph.evaluate(f"TribeHub.openNote('{nid}')"); ph.wait_for_selector("#note-text")
            until(ph, "document.querySelector('#note-text').value === 'milk'", "with what is in it")
            text = "document.querySelector('#note-title').value + ' / ' + document.querySelector('#note-text').value"
            ph.click("#note-title"); ph.keyboard.press("End"); ph.keyboard.type(" for Sat")      # both type, a few keys each, without a pause
            pc.keyboard.press("Enter"); pc.keyboard.type("bread and"); ph.keyboard.type("ur"); pc.keyboard.type(" but"); ph.keyboard.type("day"); pc.keyboard.type("ter")
            want = "Shopping for Saturday / milk\nbread and butter"
            for pg, who in ((pc, "computer"), (ph, "phone")): until(pg, f"{text} === {json.dumps(want)}", f"every word is on the {who}: {pg.evaluate(text)!r}")
            assert ph.evaluate("document.activeElement.id") == "note-title" and ph.evaluate("document.activeElement.selectionStart") == len("Shopping for Saturday"), "the cursor stays"
            pc.keyboard.type(", eggs"); ph.keyboard.type("!")
            want = "Shopping for Saturday! / milk\nbread and butter, eggs"
            for pg, who in ((pc, "computer"), (ph, "phone")): until(pg, f"{text} === {json.dumps(want)}", f"and goes on from there on the {who}: {pg.evaluate(text)!r}")
            print("ok 1 - a note open on a computer and a phone: every word is on both")

            # ---- 2: the tribe's computer goes off, and the app is closed ----
            srv.terminate(); srv.wait(10); until(pc, "!TribeClient.connected()", "the line is gone")
            pc.keyboard.press("Enter"); pc.keyboard.type("flour"); until(pc, "/Waits to send/.test(document.querySelector('#note-status').textContent)", "the note says that it waits"); pc.close()
            srv = start(); pc = win(mc, "computer")
            got = "TribeHub.scratch.notes().map(n => n.text).join('|')"; want = "Shopping for Saturday!\nmilk\nbread and butter, eggs\nflour"
            until(pc, f"{got} === {json.dumps(want)}", "the line written while it was off is there"); until(pc, "!TribeHub.scratch.waits()", "and the tribe has it"); assert api("/scratch", token=maya)["notes"][0]["text"] == want
            until(ph, "TribeClient.connected()", "the phone is back", 30); until(ph, f"{text} === {json.dumps('Shopping for Saturday! / milk' + chr(10) + 'bread and butter, eggs' + chr(10) + 'flour')}", "and on the phone")
            until(pc, "!Object.keys(localStorage).some(k => k.startsWith('tribecode.scratch.copy'))", "nothing is left waiting")
            phc.close(); print("ok 2 - written while the tribe was off, with the app closed after it: not lost")

            # ---- 3: the Launch kit ----
            sp = win(sc, "sam")
            for pg in (pc, sp): pg.evaluate(f"TribeLaunchKit.open('{pid}', 'shots')"); pg.wait_for_selector("#lch-cap")
            sp.click("[data-lch-sel='2']"); caps = "TribeLaunchKit.state().kit.slides.map(s => s.caption)"
            for pg in (pc, sp): pg.click("#lch-cap"); pg.keyboard.press("Control+A")
            for x, y in zip(["Grow ", "your ", "own ", "garden"], ["Play ", "with ", "friends ", "today"]): pc.keyboard.type(x, delay=25); sp.keyboard.type(y, delay=25); pc.wait_for_timeout(260)
            pc.click("#lch-sub"); pc.keyboard.press("Control+A"); pc.keyboard.type("One leaf at a time")
            for pg, who in ((pc, "Maya"), (sp, "Sam")): until(pg, f"{caps}[0] === 'Grow your own garden' && {caps}[2] === 'Play with friends today' && TribeLaunchKit.state().kit.slides[0].sub === 'One leaf at a time'", f"{who} has both headlines: {pg.evaluate(caps)}")
            assert sp.evaluate("document.activeElement.id + ':' + document.activeElement.value + ':' + document.activeElement.selectionStart") == "lch-cap:Play with friends today:23", "Sam's cursor stayed: " + sp.evaluate("document.activeElement.outerHTML.slice(0, 200)")
            kit = api(f"/projects/{pid}/launchkit", token=sam)["kit"]; assert [s["caption"] for s in kit["slides"]][0::2] == ["Grow your own garden", "Play with friends today"]
            # another tab for a moment, in the middle of a new picture: it is there once
            pc.click("#lch-add"); pc.wait_for_selector("[data-lch-sel='3']"); pc.click("#lch-cap"); pc.keyboard.press("Control+A"); pc.keyboard.type("Bring")
            pc.evaluate("(Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }), document.dispatchEvent(new Event('visibilitychange')), delete document.visibilityState)")
            pc.wait_for_timeout(300); pc.keyboard.type(" your friends")
            for pg, who in ((pc, "Maya"), (sp, "Sam")): until(pg, f"{caps}.length === 4 && {caps}[3] === 'Bring your friends'", f"{who} has the new picture once: {pg.evaluate(caps)}")
            for pg in (pc, sp): pg.evaluate("TribeLaunchKit.close()"); pg.wait_for_selector("#lch", state="detached")
            print("ok 3 - two people in the Launch kit: both headlines, and nobody's cursor jumps")

            # ---- 4: Motion Studio ----
            pc.evaluate(f"TribeMotionStudio.open({{ pid: '{pid}', template: 'ui-reel', autoplay: false }})"); until(pc, "TribeMotionStudio.state().key && TribeMotionStudio.state().saved", "saved in the project"); key = pc.evaluate("TribeMotionStudio.state().key")
            sp.evaluate(f"TribeMotionStudio.open({{ pid: '{pid}', key: '{key}', autoplay: false }})"); sp.wait_for_selector("#mos-name")
            pc.click("#mos-name"); pc.keyboard.press("Control+A"); pc.keyboard.type("Leaf opens", delay=20); sp.select_option("#mos-aspect", "9:16"); pc.keyboard.type(" slowly", delay=20); pc.keyboard.press("Enter")
            doc = "TribeMotionStudio.state().doc.name + ' ' + TribeMotionStudio.state().doc.aspect"
            for pg, who in ((pc, "Maya"), (sp, "Sam")): until(pg, f"{doc} === 'Leaf opens slowly 9:16'", f"{who} has the name and the size: {pg.evaluate(doc)!r}")
            assert sp.input_value("#mos-name") == "Leaf opens slowly" and pc.input_value("#mos-aspect") == "9:16"
            for pg in (pc, sp): pg.evaluate("TribeMotionStudio.close()")
            print("ok 4 - Motion Studio: a name from one, a size from the other")

            # ---- 5: a website made from a template ----
            api(f"/projects/{pid}/setup/repo", "POST", {}, token=maya); tpl = api("/site-library", token=maya)["templates"][0]["id"]
            made = api(f"/projects/{pid}/site-library", "POST", {"template": tpl, "name": "Leaf"}, token=maya); d = made["dir"]
            for pg in (pc, sp): pg.evaluate(f"TribeSiteLib.edit({{ pid: '{pid}', dir: '{d}', level: 'easy' }})"); pg.wait_for_selector("#slx-form [data-path]")
            f1, f2 = pc.evaluate("[...document.querySelectorAll('#slx-form input[type=text][data-path], #slx-form textarea[data-path]')].filter(x => x.offsetParent && !/\\./.test(x.dataset.path)).slice(0, 2).map(x => '#' + x.id)")
            for pg, f in ((pc, f1), (sp, f2)): pg.click(f); pg.keyboard.press("Control+A")
            for x, y in zip(["Leaf ", "and ", "friends"], ["Made ", "for ", "two"]): pc.keyboard.type(x, delay=20); sp.keyboard.type(y, delay=20); pc.wait_for_timeout(420)
            for pg, who in ((pc, "Maya"), (sp, "Sam")): until(pg, f"document.querySelector('{f1}').value === 'Leaf and friends' && document.querySelector('{f2}').value === 'Made for two'", f"{who} sees both: " + pg.evaluate(f"document.querySelector('{f1}').value + ' / ' + document.querySelector('{f2}').value"))
            assert sp.evaluate("document.activeElement.id") == f2[1:], "Sam's field keeps the cursor"
            print("ok 5 - a website made from a template: two fields, two people")

            # ---- 6: the vision: it changes while Maya writes in it ----
            pc.evaluate("TribeSiteLib.close()"); was = "# Leaf\n\nGrow things together."; put = lambda text, **o: api("/vision", "PUT", {"text": text, **o}, token=maya, project=pid)
            put(was); pc.evaluate("TribeApp.show('board')"); until(pc, f"document.querySelector('#vision-text').textContent === {json.dumps(was)}", "the vision is on the page")
            pc.click("[data-vision-edit]"); pc.keyboard.press("Control+End"); pc.keyboard.press("Enter"); pc.keyboard.type("Free for "); put("# Leaf, a garden\n\nGrow things together.", was=was); pc.wait_for_timeout(700); pc.keyboard.type("everyone.")
            pc.click("[data-vision-edit]"); want = "# Leaf, a garden\n\nGrow things together.\nFree for everyone."
            until(pc, f"document.querySelector('#vision-text').textContent === {json.dumps(want)}", "both are on the page: " + pc.evaluate("document.querySelector('#vision-text').textContent")); assert api("/vision", token=maya, project=pid)["text"].strip() == want
            print("ok 6 - the vision: what another device changed is there, and what was being written")
            b.close()
        assert not errors, errors
        print("PASS two people")
    finally:
        srv.terminate()


if __name__ == "__main__": main()
