"""A helper's personality, in the invite sheet (app/ui/aisetup.js, server/agentprof.js; wave 5 of
docs/AI-HELPERS-AND-OVERSIGHT.md).

Before the AI is made: its profile has a Personality row with four tones and a box for your own words. Pick Teacher,
write a line, connect it, and both are saved with the new helper. Open the sheet again: the saved tone is lit and the
words are in the box. Pick another tone there and it saves at once; press the lit tone and it is cleared.
The helper's first instructions carry it. 390px wide: nothing runs off the side and the tone buttons are 36px tall.
Screenshots: docs/screenshots/helper-persona-1400.png, helper-persona-390.png.
Usage: python3 app/test/e2e_helper_persona.py   (TRIBE_PORT_OFFSET to run beside other suites)
"""
import json, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 6830 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"
SHOTS = ROOT / "docs" / "screenshots"


def call(path, token=None, body=None, method=None):
    h = {"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})}
    req = urllib.request.Request(BASE + path, method=method or ("POST" if body is not None else "GET"), data=json.dumps(body).encode() if body is not None else None, headers=h)
    with urllib.request.urlopen(req, timeout=30) as r: return r.read().decode()


def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-persona-", dir="/tmp"))
    env = {**os.environ, "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_CLAUDE_BIN": str(tmp / "none"), "NO_PROXY": "127.0.0.1,localhost"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], stdout=open(tmp / "server.log", "w"), stderr=subprocess.STDOUT, env=env)
    errors = []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(BASE + "/api/health"); break
            except Exception: time.sleep(0.1)
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            ctx = b.new_context(viewport={"width": 1400, "height": 900}, permissions=["clipboard-read", "clipboard-write"])
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.add_init_script("try { if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify({name: 'Maya', onboarded: true, tour: {done: true}})) } catch (e) {}")
            pg.goto(BASE + "/?skipIntro=1"); pg.wait_for_function("window.TribeClient && TribeClient.connected() && window.TribeInviteAgent", timeout=20000)
            tok = pg.evaluate("TribeStore.get().server.token")
            pg.evaluate("TribeInviteAgent.open({ kind: 'cursor', fresh: true })")
            pg.wait_for_selector("#ic-prof .ais-persona", timeout=10000)

            # ---------- before it is made ----------
            tones = pg.evaluate("[...document.querySelectorAll('#ic-prof [data-ais-tone]')].map(x => x.textContent.trim())")
            assert tones == ["Calm", "Playful", "Blunt", "Teacher"], tones
            assert "never changes what it may do" in pg.text_content("#ic-prof .ais-hownote")
            pg.click("#ic-prof [data-ais-tone='teacher']")
            assert pg.get_attribute("#ic-prof [data-ais-tone='teacher']", "aria-checked") == "true"
            pg.fill("#ic-prof [data-ais-persona]", "Call me Captain. Keep answers under five lines.")
            SHOTS.mkdir(parents=True, exist_ok=True); pg.evaluate("document.querySelector('#ic-prof .ais-persona').scrollIntoView({ block: 'center' })"); pg.screenshot(path=str(SHOTS / "helper-persona-1400.png"))

            # ---------- connect it: the personality goes with the new helper ----------
            pg.click("#ic-tell"); pg.wait_for_selector("#ic-tell-text", timeout=10000)
            code = re.search(r"/join-ai/([A-Z2-9]{3}-[A-Z2-9]{3})$", pg.text_content("#ic-tell-text")).group(1)
            out = call("/join-ai/" + code, body={}); key = re.search(r"Bearer ([\w-]{16,})", out).group(1)
            pr = {}
            for _ in range(80):
                ags = [a for a in json.loads(call("/api/agentprofile", tok))["agents"] if a.get("mine")]
                if ags: ag = ags[0]; pr = json.loads(call("/api/agentprofile/" + ag["id"], tok))["profile"]
                if pr.get("persona"): break
                time.sleep(0.1)
            assert pr["tone"] == "teacher" and pr["persona"] == "Call me Captain. Keep answers under five lines.", pr
            init = call("/mcp", key, {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-06-18"}})
            assert "How your person wants you to be here: A patient teacher." in init and "Call me Captain." in init, init[:400]

            # ---------- open it again: saved, and it changes at once ----------
            pg.evaluate("TribeInviteAgent.close()"); pg.evaluate("TribeInviteAgent.open({ kind: 'cursor' })")
            pg.wait_for_selector("#ic-body [data-ic-prof] .ais-persona", timeout=10000)
            pg.wait_for_function("document.querySelector('#ic-body [data-ic-prof] [data-ais-persona]').value.includes('Captain')", timeout=10000)
            assert pg.get_attribute("#ic-body [data-ic-prof] [data-ais-tone='teacher']", "aria-checked") == "true"
            pg.click("#ic-body [data-ic-prof] [data-ais-tone='blunt']")
            for _ in range(40):
                pr = json.loads(call("/api/agentprofile/" + ag["id"], tok))["profile"]
                if pr["tone"] == "blunt": break
                time.sleep(0.1)
            assert pr["tone"] == "blunt" and pr["persona"].startswith("Call me Captain"), pr
            pg.click("#ic-body [data-ic-prof] [data-ais-tone='blunt']")
            for _ in range(40):
                pr = json.loads(call("/api/agentprofile/" + ag["id"], tok))["profile"]
                if pr["tone"] == "": break
                time.sleep(0.1)
            assert pr["tone"] == "", "pressing the lit tone clears it"

            # ---------- a phone ----------
            ph = b.new_context(viewport={"width": 390, "height": 844}).new_page(); ph.on("pageerror", lambda e: errors.append(str(e)))
            ph.add_init_script("try { localStorage.setItem('tribecode.settings.v1', JSON.stringify({name: 'Maya', onboarded: true, tour: {done: true}, server: {url: %s, token: %s}})) } catch (e) {}" % (json.dumps(BASE), json.dumps(tok)))
            ph.goto(BASE + "/?skipIntro=1"); ph.wait_for_function("window.TribeClient && TribeClient.connected() && window.TribeInviteAgent", timeout=20000)
            ph.evaluate("TribeInviteAgent.open({ kind: 'gemini', fresh: true })"); ph.wait_for_selector("#ic-prof .ais-persona", timeout=10000)
            ph.click("#ic-prof [data-ais-tone='playful']")
            fit = ph.evaluate("(() => { const c = document.querySelector('#ic-prof .ais-persona').getBoundingClientRect(); return c.right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('#ic-prof .ais-tone')].every(x => x.getBoundingClientRect().height >= 36); })()")
            assert fit, "fits a phone, with 36px tone buttons"
            ph.evaluate("document.querySelector('#ic-prof .ais-persona').scrollIntoView({ block: 'center' })"); ph.screenshot(path=str(SHOTS / "helper-persona-390.png"))
            b.close()
        assert not errors, errors
        print("e2e_helper_persona: OK")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
