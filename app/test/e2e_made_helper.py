"""A helper made here, thinking on this device (app/ui/session.js, server/flintchat.js; wave 5 of
docs/AI-HELPERS-AND-OVERSIGHT.md).

The invite sheet offers "Make a helper here". Start fresh, name it, and "Where it thinks" has The tribe's brain and
This device. Picking This device says a one-time download starts on save, and saving starts it (a stand-in here).
Asked in chat, the helper's question goes to its person's browser, the built-in model answers there, and the reply is
posted as the helper with "Built in, on this device". The personality its person picked is in what the model is told.
When the device does not have the model, the browser passes and the helper says so in plain words. With two devices
open, the one that has the model answers and the other stands back.
390px wide: the choice fits and the buttons are 36px tall.
Screenshots: docs/screenshots/made-helper-1400.png, made-helper-390.png.
Usage: python3 app/test/e2e_made_helper.py   (TRIBE_PORT_OFFSET to run beside other suites)
"""
import json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 6850 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"
SHOTS = ROOT / "docs" / "screenshots"
STUB = """Object.assign(window.TribeBrain, { have: () => !!window.__have, gpu: async () => ({ ok: true, size: 'about 500 MB', label: 'Qwen3' }),
  loadBrowser: async () => { window.__loaded = true; return {}; },
  askBrowser: async (msgs) => { window.__asked = msgs; return { text: 'Four.', via: 'stand-in' }; } })"""


def call(path, token=None, body=None, method=None):
    h = {"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})}
    req = urllib.request.Request(BASE + path, method=method or ("POST" if body is not None else "GET"), data=json.dumps(body).encode() if body is not None else None, headers=h)
    with urllib.request.urlopen(req, timeout=30) as r: return json.loads(r.read().decode() or "{}")


def chat(tok):
    r = call("/api/chat/general", tok); return r.get("messages", r if isinstance(r, list) else [])


def wait_reply(tok, pet, test, secs=20):
    for _ in range(secs * 5):
        for m in chat(tok):
            if m.get("by") == pet and test(m): return m
        time.sleep(0.2)
    raise AssertionError("no reply from the helper: " + json.dumps([m.get("text") for m in chat(tok)][-4:]))


def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-made-", dir="/tmp"))
    env = {**os.environ, "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_CLAUDE_BIN": str(tmp / "none"), "NO_PROXY": "127.0.0.1,localhost"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], stdout=open(tmp / "server.log", "w"), stderr=subprocess.STDOUT, env=env)
    errors = []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(BASE + "/api/health"); break
            except Exception: time.sleep(0.1)
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            pg = b.new_context(viewport={"width": 1400, "height": 900}).new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.add_init_script("try { if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify({name: 'Maya', onboarded: true, tour: {done: true}})) } catch (e) {}")
            pg.goto(BASE + "/?skipIntro=1"); pg.wait_for_function("window.TribeClient && TribeClient.connected() && window.TribeInviteAgent && window.TribeSession && window.TribeBrain", timeout=20000)
            pg.evaluate(STUB); tok = pg.evaluate("TribeStore.get().server.token")

            # ---------- found from the invite sheet ----------
            pg.evaluate("TribeInviteAgent.open({ kind: 'cursor', fresh: true })"); pg.wait_for_selector("#ic-body [data-ic-make]", timeout=10000)
            assert "No AI app of your own?" in pg.text_content("#ic-body .ic-make")
            pg.evaluate("document.querySelector('#ic-body [data-ic-make]').click()")
            pg.wait_for_selector(".ssn-helper [data-f='fresh']", timeout=10000)
            pg.click(".ssn-helper [data-f='fresh']"); pg.click(".ssn-helper [data-h='next']")
            pg.wait_for_selector(".ssn-helper .ssn-think [data-t='browser']", timeout=10000)
            pg.fill(".ssn-helper input[name='n']", "Sky")

            # ---------- where it thinks ----------
            assert pg.get_attribute(".ssn-think [data-t='host']", "aria-pressed") == "true", "the tribe's brain is the usual choice"
            pg.click(".ssn-think [data-t='browser']")
            assert pg.get_attribute(".ssn-think [data-t='browser']", "aria-pressed") == "true"
            assert pg.input_value(".ssn-helper input[name='n']") == "Sky", "the name typed so far is kept"
            assert "one-time download of about 500 MB starts when you save" in pg.text_content(".ssn-helper").replace("A one", "one")
            assert "Awake while you have TribeCode open here" in pg.text_content(".ssn-think")
            SHOTS.mkdir(parents=True, exist_ok=True); pg.screenshot(path=str(SHOTS / "made-helper-1400.png"))
            pg.click(".ssn-helper [type='submit']")
            pg.wait_for_function("window.__loaded === true", timeout=15000)
            pet = None
            for _ in range(50):
                pet = pg.evaluate("(TribeClient.state().members || []).find(m => m.pet && m.name === 'Sky') || null")
                if pet and pet.get("brain") == "browser": break
                time.sleep(0.2)
            assert pet and pet.get("brain") == "browser", pet

            # ---------- it thinks on this device ----------
            call("/api/agentprofile/" + pet["id"], tok, {"tone": "teacher", "persona": "Call me Captain."}, "PATCH")
            pg.evaluate("window.__have = true")
            call("/api/chat/general", tok, {"text": "@sky what is 2+2?"})
            m = wait_reply(tok, pet["id"], lambda m: m.get("text", "").endswith("Four."))
            assert m.get("via") == "Built in, on this device", m
            told = pg.evaluate("window.__asked")
            assert told[0]["role"] == "system" and "You are Sky" in told[0]["content"] and "A patient teacher." in told[0]["content"] and "Call me Captain." in told[0]["content"], told[0]["content"][:400]
            assert "what is 2+2?" in told[1]["content"]

            # ---------- no model on this device: it passes, and says so ----------
            pg.evaluate("window.__have = false; window.__asked = null")
            time.sleep(2)   # the helper answers one question at a time in a channel (server/flintchat.js CH_GAP)
            call("/api/chat/general", tok, {"text": "@sky and 3+3?"})
            m2 = wait_reply(tok, pet["id"], lambda m: "not on this device yet" in m.get("text", ""))
            assert "Give me a brain" in m2["text"] and pg.evaluate("window.__asked") is None, m2

            # ---------- a phone ----------
            ph = b.new_context(viewport={"width": 390, "height": 844}).new_page(); ph.on("pageerror", lambda e: errors.append(str(e)))
            ph.add_init_script("try { localStorage.setItem('tribecode.settings.v1', JSON.stringify({name: 'Maya', onboarded: true, tour: {done: true}, server: {url: %s, token: %s}})) } catch (e) {}" % (json.dumps(BASE), json.dumps(tok)))
            ph.goto(BASE + "/?skipIntro=1"); ph.wait_for_function("window.TribeClient && TribeClient.connected() && window.TribeSession && window.TribeBrain && (TribeClient.state().members || []).some(m => m.pet)", timeout=20000)
            ph.evaluate(STUB); ph.evaluate("TribeSession.helper()"); ph.wait_for_selector(".ssn-helper .ssn-think [data-t='browser']", timeout=10000)
            assert ph.get_attribute(".ssn-think [data-t='browser']", "aria-pressed") == "true", "it remembers where it thinks"
            fit = ph.evaluate("(() => { const c = document.querySelector('.ssn-think').getBoundingClientRect(); return c.right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.ssn-think button')].every(x => x.getBoundingClientRect().height >= 36); })()")
            assert fit, "fits a phone, with 36px buttons"
            ph.evaluate("document.querySelector('.ssn-think').scrollIntoView({ block: 'center' })"); ph.screenshot(path=str(SHOTS / "made-helper-390.png"))

            # ---------- two devices open: the one with the model answers, the other stands back ----------
            pg.evaluate("window.__have = true; TribeBrain.askBrowser = async () => { await new Promise(r => setTimeout(r, 4000)); return { text: 'Six, from the computer.' }; }")
            time.sleep(2); call("/api/chat/general", tok, {"text": "@sky and 3+3 again?"})
            m3 = wait_reply(tok, pet["id"], lambda m: "Six, from the computer." in m.get("text", ""))
            assert m3.get("via") == "Built in, on this device", m3
            assert len([m for m in chat(tok) if m.get("by") == pet["id"] and "not on this device yet" in m.get("text", "")]) == 1, "the phone's pass did not answer for it"
            b.close()
        assert not errors, errors
        print("e2e_made_helper: OK")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
