#!/usr/bin/env python3
"""The lesson "Your AI in the tribe" in the real app (docs/AI-HELPERS-AND-OVERSIGHT.md, wave 9).

1. The lesson is in the app with its six steps, and it starts from the Learn list and from Flint with no AI.
2. Every step's Show me opens a real place: the invite sheet, the helper sheet, AI helpers, Changes, Suggested changes.
3. The card fits a phone.

Screenshots: docs/screenshots/your-ai-lesson-1400.png, your-ai-lesson-390.png.
"""
import json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 4771
BASE = f"http://127.0.0.1:{PORT}"
SHOTS = ROOT / "docs" / "screenshots"
STEPS = ["bring", "persona", "make", "can", "changes", "yes"]
CLOSE = "document.querySelectorAll('.ssn-veil, #cr-list .ui-x').forEach(x => x.click && x.matches('.ui-x') && x.click()); try { TribeFlintLessons.unring && TribeFlintLessons.unring(); } catch (e) {}; document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));"


def api(path, method="GET", body=None, token=None):
    h = {"Content-Type": "application/json"}
    if token: h["Authorization"] = "Bearer " + token
    req = urllib.request.Request(BASE + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers=h)
    with urllib.request.urlopen(req, timeout=15) as r: return json.loads(r.read() or b"{}")


def main():
    tmp = Path(tempfile.mkdtemp(prefix="your-ai-"))
    env = {**os.environ, "TRIBE_NO_DOWNLOAD": "1", "TRIBE_TEST": "1", "TRIBE_NO_GH": "1"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"],
                           stdout=open(tmp / "server.log", "w"), stderr=subprocess.STDOUT, env=env)
    errs = []
    try:
        for _ in range(80):
            try: urllib.request.urlopen(BASE + "/api/health", timeout=1); break
            except Exception: time.sleep(0.25)
        htok = api("/bootstrap", "POST", {"name": "Camp"})["token"]
        seed = "try { if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify(%s)); } catch (e) {}" % json.dumps({"name": "Camp", "onboarded": True, "tour": {"done": True}, "server": {"url": BASE, "token": htok}})
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            ctx = b.new_context(viewport={"width": 1400, "height": 900}); ctx.add_init_script(seed)
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(BASE + "/"); pg.wait_for_function("!!(window.TribeClient && TribeClient.connected() && window.TribeLessons && window.TribeInviteAgent && window.TribeAIChanges)", timeout=30000)
            pg.evaluate("TribeQuick.load()"); pg.wait_for_function("!!TribeLessons.get('your-ai')")

            # 1. the lesson and its steps
            assert pg.evaluate("TribeLessons.steps('your-ai').map(s => s.id)") == STEPS
            assert pg.evaluate("TribeLessons.get('your-ai').title") == "Your AI in the tribe"

            # 2. every step's Show me opens a real place
            for sid in STEPS:
                assert pg.evaluate("id => TribeLessons.show('your-ai', id)", sid) is True, f"Show me rang nothing for {sid}"
                if sid == "bring": assert pg.locator("#ic-body").count() == 1, "the invite sheet is open"
                if sid == "make": assert pg.locator(".ssn-helper").count() >= 1, "the helper sheet is open"
                if sid == "changes":
                    try: pg.wait_for_selector(".aich-who", timeout=6000)
                    except Exception: print("DEBUG view", pg.evaluate("[document.body.dataset.view, TribeCoord.tab(), (document.querySelector('#coord-root')||{}).innerText && document.querySelector('#coord-root').innerText.slice(0,300)]")); raise
                    SHOTS.mkdir(parents=True, exist_ok=True)
                pg.evaluate(CLOSE); pg.evaluate("document.querySelectorAll('.ssn-veil').forEach(v => v.remove()); (document.querySelector('[data-ic-close], #ic-close, .ui-sheet .ui-x') || { click() {} }).click()")
                pg.wait_for_timeout(250)

            # 3. Flint starts it with no AI, and the card shows the first step
            before = pg.evaluate("TribeFlint.thread().length")
            pg.evaluate("TribeFlint.ask('teach me about ai helpers')")
            pg.wait_for_function("n => TribeFlint.thread().length >= n + 2", arg=before, timeout=15000)
            pg.wait_for_function("(() => { const s = TribeLessons.state(); return !!s && (s.track || s.id) === 'your-ai'; })()", timeout=10000)
            pg.wait_for_selector("#les-card"); card = pg.inner_text("#les-card")
            assert "Bring your AI in" in card and "No terminal" in card, card
            pg.screenshot(path=str(SHOTS / "your-ai-lesson-1400.png"))
            pg.evaluate("TribeLessons.stop()")

            # 4. a phone
            ph = ctx.new_page(); ph.set_viewport_size({"width": 390, "height": 844}); ph.on("pageerror", lambda e: errs.append(str(e)))
            ph.goto(BASE + "/"); ph.wait_for_function("!!(window.TribeClient && TribeClient.connected() && window.TribeLessons)", timeout=30000)
            ph.evaluate("TribeQuick.load()"); ph.wait_for_function("!!TribeLessons.get('your-ai')")
            ph.evaluate("TribeLessons.start('your-ai')"); ph.wait_for_selector("#les-card")
            fit = ph.evaluate("(() => { const c = document.querySelector('#les-card').getBoundingClientRect(); return c.left >= -1 && c.right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; })()")
            assert fit, "the lesson card fits a phone"
            ph.screenshot(path=str(SHOTS / "your-ai-lesson-390.png"))
            assert not errs, errs
            b.close()
        print("e2e_your_ai_lesson: OK (six steps, every Show me opens its place, Flint starts it, 390px)")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
