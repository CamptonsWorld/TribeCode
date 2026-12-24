"""Inviting from Messages (review 2026-12-04: "how can I invite someone?"): app/ui/chatx.js + bubbles.css.
  - The channel header has a labelled Invite button; it opens the one invite sheet (inviteone.js).
  - Just you in the tribe: a line under the header says so, with Invite someone; it opens the same sheet.
  - 390px phone: the header's Invite keeps its icon, nothing scrolls sideways.
Usage: python app/test/e2e_messages_invite.py [--shots DIR]"""
import os; os.environ.setdefault("TRIBE_FEATURES_OFF", "look")   # written for the classic look (docs/BATCH-TESTING.md)
import os, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 5672 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"
SHOTS = Path(sys.argv[sys.argv.index('--shots') + 1]) if '--shots' in sys.argv else None
SEED = "if(!localStorage.getItem('tribecode.settings.v1'))localStorage.setItem('tribecode.settings.v1',JSON.stringify({name:'Camp',onboarded:true,tour:{done:true}}))"
errors = []
def shot(pg, name):
    if SHOTS: time.sleep(0.3); SHOTS.mkdir(parents=True, exist_ok=True); pg.screenshot(path=str(SHOTS / f'msginvite-{name}.png'))
def sheet_open(pg): return pg.evaluate("!!(window.TribeInvite && TribeInvite.isOpen && TribeInvite.isOpen()) || !document.querySelector('#invite-modal').classList.contains('hidden')")
def close_sheet(pg):
    pg.keyboard.press("Escape"); time.sleep(0.3)
    pg.evaluate("window.TribeInvite && TribeInvite.isOpen() && TribeInvite.close(); document.querySelector('#invite-modal').classList.add('hidden')"); time.sleep(0.3)

def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-msginv-", dir="/tmp"))
    env = {**os.environ, "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], stdout=open(tmp / "log", "a"), stderr=subprocess.STDOUT, env=env)
    for _ in range(80):
        try: urllib.request.urlopen(BASE + "/api/health", timeout=1); break
        except Exception: time.sleep(0.25)
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            state = None   # the phone is the same person (the desktop's sign-in carries over)
            for vw, vh, tag in [(1440, 900, "1440"), (390, 844, "390")]:
                ctx = b.new_context(viewport={"width": vw, "height": vh}, is_mobile=vw < 500, has_touch=vw < 500, **({"storage_state": state} if state else {})); ctx.add_init_script(SEED)
                pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
                pg.goto(BASE + "/?skipIntro=1"); pg.wait_for_function("window.TribeClient && TribeClient.connected()", timeout=20000)
                pg.evaluate("TribeApp.show('chat')"); pg.wait_for_selector("#chat-head [data-cb-inv]", state="visible", timeout=10000)
                assert pg.locator("#chat-alone").is_visible(), "no 'Just you here so far' line"
                assert "Just you here so far" in pg.inner_text("#chat-alone")
                assert pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), "sideways scroll"
                if vw > 500: assert pg.inner_text("#chat-head [data-cb-inv]").strip() == "Invite"
                shot(pg, tag)
                pg.click("#chat-head [data-cb-inv]"); time.sleep(0.6); assert sheet_open(pg), "header Invite opened nothing"; close_sheet(pg)
                pg.click("#chat-alone [data-cb-inv]"); time.sleep(0.6); assert sheet_open(pg), "Invite someone opened nothing"; close_sheet(pg)
                print(f"ok  {tag}: header Invite and the 'Just you' line both open the invite sheet")
                state = ctx.storage_state(); ctx.close()
            b.close()
        assert not errors, errors
        print("PASS e2e_messages_invite")
    finally:
        srv.terminate(); subprocess.run(["rm", "-rf", str(tmp)])

if __name__ == "__main__":
    main()
