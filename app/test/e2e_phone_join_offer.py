"""After joining on a phone: one sheet for the Home Screen and the tribe's notifications (docs/PHONE-JOIN-OFFER.md).
 - Android Chrome: join -> /m/<key>/ -> the sheet names the tribe, has the browser's Install button and a Turn on row;
   Turn on subscribes (stubbed push) and shows On; a reload does not show the sheet again
 - iPhone Safari: the sheet points at Share, and notifications say they come after Add to Home Screen (no button);
   the Home Screen app shows no sheet, only the one notifications card, named after the tribe
 - Instagram's browser on iPhone: open in Safari first, nothing else
 - the in-app join on a phone (TribeApp.joinLink on the tribe's own address) opens the device link too
Screenshots: docs/screenshots/phone-join-android.png, phone-join-iphone.png, phone-join-homescreen.png, phone-join-inapp.png
Usage: python3 app/test/e2e_phone_join_offer.py"""
import os; os.environ.setdefault("TRIBE_FEATURES_OFF", "look")   # written for the classic look (docs/BATCH-TESTING.md)
import json, os, subprocess, sys, tempfile, time, urllib.request, urllib.error
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 6190 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"
SHOTS = ROOT / "docs" / "screenshots"
CHROME = "/usr/bin/google-chrome" if Path("/usr/bin/google-chrome").exists() else None
ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Mobile Safari/537.36"
IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1"
INSTA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0 (iPhone16,2; iOS 18_5; en_US)"
PHONE = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, color_scheme="dark")
# A browser that has not been asked about notifications yet (headless Chrome answers "denied").
NOTIF = """(() => { const N = function () {}; N.permission = 'default'; N.requestPermission = async () => (N.permission = 'granted');
  Object.defineProperty(window, 'Notification', { configurable: true, value: N }); })();"""
errors = []

def api(path, method="GET", body=None, token=None):
    h = {"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})}
    r = urllib.request.Request(BASE + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers=h)
    try:
        with urllib.request.urlopen(r, timeout=20) as x: return x.status, json.loads(x.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")

def phone_ctx(b, ua, standalone=False):
    ctx = b.new_context(user_agent=ua, **PHONE)
    ctx.add_init_script(NOTIF)
    if standalone: ctx.add_init_script("Object.defineProperty(navigator, 'standalone', { get: () => true })")
    return ctx

def join(page, code, name):
    page.goto(f"{BASE}/join/{code}")
    page.wait_for_selector("#form:not(.hidden)")
    page.fill("#name", name); page.click("#go")
    page.wait_for_url("**/m/*/", timeout=15000)
    return page.url.rstrip("/").split("/m/")[1]

def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-pjo-", dir="/tmp"))
    env = {**os.environ, "HOME": str(tmp), "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "NO_PROXY": "127.0.0.1,localhost"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--name", "Campfire Crew", "--ollama", "http://localhost:9"],
                           stdout=open(tmp / "log", "w"), stderr=subprocess.STDOUT, env=env)
    try:
        for _ in range(80):
            try:
                if api("/health")[0] == 200: break
            except Exception: pass
            time.sleep(0.25)
        with sync_playwright() as p:
            b = p.chromium.launch(**({"executable_path": CHROME} if CHROME else {}), args=["--no-proxy-server"])
            host = b.new_context(viewport={"width": 1280, "height": 820})
            host.add_init_script("try { if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify({name: 'Milo', onboarded: true, tour: {done: true}})) } catch (e) {}")
            hp = host.new_page(); hp.on("pageerror", lambda e: errors.append("host " + str(e)))
            hp.goto(BASE + "/?skipIntro=1"); hp.wait_for_function("window.TribeClient && TribeClient.connected()", timeout=20000)
            tok = hp.evaluate("TribeStore.get().server.token")
            st, inv = api("/invites", "POST", {"maxUses": 20}, tok); assert st == 200, inv
            code = inv["invite"]["code"]

            # ---- Android Chrome ----
            ctx = phone_ctx(b, ANDROID); pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append("android " + str(e)))
            join(pg, code, "Maya")
            pg.wait_for_selector("#install-sheet", timeout=15000)
            pg.wait_for_function("window.TribeNotify && TribeClient.connected()", timeout=15000)
            assert pg.locator("#ins-push-on").count() == 1, "Android: Turn on in the sheet"
            pg.evaluate("TribeNotify.enableWebPush = async () => { window.__pushOn = (window.__pushOn || 0) + 1; return true; }; 0")
            pg.evaluate("const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__prompted = 1; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); dispatchEvent(e)")
            pg.wait_for_selector("#install-sheet #ins-install:not(.hidden)")
            # the tribe's name arrives with the connection; the open sheet picks it up
            pg.wait_for_function("document.querySelector('#install-sheet .ins-head b').textContent.includes('Campfire Crew')", timeout=8000)
            head = pg.inner_text("#install-sheet .ins-head b"); assert head == "Keep Campfire Crew on your phone", head
            assert "Notifications from Campfire Crew" in pg.inner_text("#ins-push")
            pg.wait_for_timeout(400); pg.screenshot(path=str(SHOTS / "phone-join-android.png"))
            # installing keeps the sheet open while notifications are still on offer
            pg.click("#ins-install"); pg.wait_for_function("window.__prompted === 1")
            pg.wait_for_selector("#install-sheet #ins-install.hidden", state="attached")
            pg.click("#ins-push-on"); pg.wait_for_selector("#ins-push-state")
            assert pg.inner_text("#ins-push-state").strip().lower() == "on" and pg.evaluate("window.__pushOn") == 1
            pg.click("#ins-later"); assert pg.locator("#install-sheet").count() == 0
            assert pg.evaluate("!!localStorage.getItem('tribecode.phoneOffer.v1')")
            # not nagging: a new session on the same phone shows nothing
            pg.evaluate("sessionStorage.clear()"); pg.reload(); pg.wait_for_function("window.TribeClient && TribeClient.connected()", timeout=15000)
            pg.wait_for_timeout(1500); assert pg.locator("#install-sheet").count() == 0, "shown once per phone"
            ctx.close()

            # ---- iPhone Safari ----
            ctx = phone_ctx(b, IPHONE); pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append("iphone " + str(e)))
            key = join(pg, code, "Kai")
            pg.wait_for_selector("#install-sheet.ins-bottom", timeout=15000)
            pg.wait_for_function("TribeClient.connected() && TribeClient.state().tribe", timeout=15000)
            pg.wait_for_function("document.querySelector('#install-sheet .ins-head b').textContent.includes('Campfire Crew')", timeout=8000)
            assert pg.locator("#ins-push.ins-push-ios").count() == 1 and pg.locator("#ins-push-on").count() == 0, "iPhone: no button before Home Screen"
            assert "Home Screen" in pg.inner_text("#ins-push") and "Add to Home Screen" in pg.inner_text(".ins-steps")
            pg.wait_for_timeout(400); pg.screenshot(path=str(SHOTS / "phone-join-iphone.png"))
            pg.click("#ins-later"); ctx.close()

            # the Home Screen app: no sheet, one notifications card named after the tribe
            ctx = phone_ctx(b, IPHONE, standalone=True); pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append("homescreen " + str(e)))
            pg.goto(f"{BASE}/m/{key}/")
            pg.wait_for_selector("#push-offer", timeout=15000)
            assert pg.locator("#install-sheet").count() == 0
            assert "Campfire Crew" in pg.inner_text("#push-offer"), pg.inner_text("#push-offer")
            pg.wait_for_timeout(300); pg.screenshot(path=str(SHOTS / "phone-join-homescreen.png"))
            pg.click("#po-later"); pg.reload(); pg.wait_for_timeout(2500)
            assert pg.locator("#push-offer").count() == 0, "the card shows once"
            ctx.close()

            # ---- Instagram's browser: open in Safari first ----
            ctx = phone_ctx(b, INSTA); pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append("instagram " + str(e)))
            join(pg, code, "Ana")
            pg.wait_for_selector("#install-sheet #ins-inapp", timeout=15000)
            pg.wait_for_function("document.querySelector('#install-sheet .ins-head b').textContent.includes('Campfire Crew')", timeout=8000)
            assert "Instagram" in pg.inner_text("#ins-inapp") and "Safari" in pg.inner_text("#ins-inapp")
            assert pg.locator("#ins-push").count() == 0 and pg.locator(".ins-steps").count() == 0
            pg.wait_for_timeout(400); pg.screenshot(path=str(SHOTS / "phone-join-inapp.png"))
            ctx.close()

            # ---- the in-app join on a phone opens the device link too ----
            ctx = phone_ctx(b, ANDROID); pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append("inapp-join " + str(e)))
            pg.goto(BASE + "/?skipIntro=1"); pg.wait_for_function("window.TribeApp && TribeApp.joinLink && window.TribeWeb", timeout=20000)
            pg.evaluate(f"TribeApp.joinLink('{BASE}/join/{code}')")
            pg.wait_for_selector("#jn-name"); pg.fill("#jn-name", "Zed"); pg.click("#jn-go")
            pg.wait_for_url("**/m/*/", timeout=15000)
            pg.wait_for_selector("#install-sheet", timeout=15000)
            ctx.close()
            b.close()
    finally:
        srv.terminate()
    if errors: print("page errors:", *errors, sep="\n  "); sys.exit(1)
    print("e2e_phone_join_offer: ok")

if __name__ == "__main__":
    main()
