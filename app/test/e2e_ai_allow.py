"""The question before words first go to a cloud AI (app/ui/aiconsent.js): "Send this to ...?".

Tapped the way a person taps, at the place where the button is, on a computer and on a phone: "Allow on this device"
allows it and doesn't ask again, "Not now" doesn't allow it and asks again next time. Nothing may lie over the buttons:
in v0.55.0 another feature's style (aican.css, the same class name) put the question's own dark layer on top, so every
tap meant "Not now" and no cloud AI could be used.

Usage: python app/test/e2e_ai_allow.py
"""
import json, os, shutil, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 6391 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
BASE = f"http://localhost:{PORT}"
ASK = """() => { window.__answer = null; TribeAIConsent.ensure({ online: true, cloud: true, provider: 'openai', via: 'a-model' }).then(ok => { window.__answer = ok; }); }"""


def ask(pg):
    """Something wants to use the tribe's cloud AI. True when the question shows, False when it was already allowed."""
    pg.evaluate(ASK); pg.wait_for_function("window.__answer !== null || !!document.querySelector('#ai-consent')")
    return pg.locator("#ai-consent").count() == 1


def tap(pg, sel, phone):
    pg.wait_for_timeout(400)   # it slides in
    box = pg.locator(sel).bounding_box(); x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    under = pg.evaluate("([s, x, y]) => { const e = document.elementFromPoint(x, y); return e && e.closest(s) ? '' : (e ? e.className : 'nothing'); }", [sel, x, y])
    assert not under, f"'{under}' lies over {sel}"
    (pg.touchscreen.tap if phone else pg.mouse.click)(x, y)
    pg.wait_for_function("window.__answer !== null"); assert pg.locator("#ai-consent").count() == 0, "the question closes"
    return pg.evaluate("window.__answer")


def main():
    tmp = tempfile.mkdtemp(prefix="ai-allow-"); keep = None
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", tmp, "--name", "Campfire Crew", "--ollama", "http://localhost:9"], stdout=subprocess.DEVNULL)
    try:
        for _ in range(80):
            try: urllib.request.urlopen(BASE + "/api/health", timeout=2); break
            except Exception: time.sleep(0.1)
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            for phone in (False, True):
                ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, storage_state=keep) if phone else b.new_context(viewport={"width": 1280, "height": 800})
                ctx.add_init_script("if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Milo', onboarded: true }))")
                pg = ctx.new_page(); pg.goto(BASE + "/?skipIntro=1")
                pg.wait_for_function("window.TribeClient && TribeClient.connected() && window.TribeAIConsent", timeout=20000)
                pg.evaluate("localStorage.removeItem('tribecode.aiconsent.v1')")
                assert ask(pg), "it asks before anything is sent"
                assert "Send this to OpenAI?" in pg.inner_text("#ai-consent")
                assert tap(pg, "#ai-consent .btn[data-aic='no']", phone) is False, "Not now sends nothing"
                assert ask(pg), "Not now is not remembered as a yes"
                assert tap(pg, "#aic-yes", phone) is True, "Allow on this device allows it"
                assert not ask(pg) and pg.evaluate("window.__answer") is True, "asked once per service"
                assert pg.evaluate("TribeAIConsent.list().map(x => x.provider)") == ["openai"]
                keep = ctx.storage_state(); ctx.close()   # the phone uses the same key: a new device would need an invite
                print("ok:", "phone" if phone else "computer")
            b.close()
    finally:
        srv.terminate(); shutil.rmtree(tmp, ignore_errors=True)
    print("The question before a cloud AI is used: passed")


if __name__ == "__main__":
    main()
