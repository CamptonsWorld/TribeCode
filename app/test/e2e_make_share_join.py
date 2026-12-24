"""The path that matters most, with real clicks and nothing prepared: make something, share it, a friend joins on a phone and sees it.

1. On a computer, TribeCode's first screen: a name. One sentence on Home ("A snake game for our group") makes a game that shows right away.
2. Invite a friend, Share this tribe: the game comes along, and there is one link to copy.
3. On a phone, at an address that isn't localhost: the link, a name, Join. After the welcome, App shows the game, and it plays.
4. "Make it purple" on the computer makes it purple on the phone, with no reload. A message from the phone is in the chat on the computer.
No AI, no account, nothing installed. No page errors.
Usage: python3 app/test/e2e_make_share_join.py [--shots DIR]"""
import os; os.environ.setdefault("TRIBE_LOOK_STILL", "0")   # about what opens by itself (docs/BATCH-TESTING.md)
import os, re, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 7580 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
CHROME = "/usr/bin/google-chrome"
IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
SHOTS = sys.argv[sys.argv.index("--shots") + 1] if "--shots" in sys.argv else None
SNAKE = "() => [...document.querySelectorAll('.snake-snakebody-alive')].map(e => e.style.left + ' ' + e.style.top).join()"
COLOR = "() => { const s = document.querySelector('.snake-snakebody-alive'); return s && getComputedStyle(s).backgroundColor; }"
TEAL, PURPLE = "rgb(56, 198, 177)", "rgb(139, 92, 246)"
errors = []


def shot(pg, name):
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, f"make-share-join-{name}.png"))

def until(page, fn, what, timeout=15):
    end = time.time() + timeout
    while time.time() < end:
        try:
            if fn(): return
        except Exception: pass   # the game's page is just loading again
        page.wait_for_timeout(50)
    raise AssertionError(f"timed out: {what}")

def opened(browser, name, **how):
    page = browser.new_context(locale="en-US", **how).new_page(); page.set_default_timeout(20000)
    page.on("pageerror", lambda e: errors.append(f"{name}: {e}")); return page


def main():
    tmp = tempfile.mkdtemp(prefix="make-share-join-")
    env = {**os.environ, "HOME": tmp, "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_RELAY": "off", "NO_PROXY": "127.0.0.1,localhost"}
    env.pop("TRIBE_FEATURES_OFF", None)
    srv = subprocess.Popen(["node", str(ROOT / "server/index.js"), "--port", str(PORT), "--dir", tmp + "/tribe", "--ollama", "http://localhost:9"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(100):
            try: urllib.request.urlopen(f"http://127.0.0.1:{PORT}/api/health", timeout=5); break
            except Exception: time.sleep(0.15)
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME if Path(CHROME).exists() else None, args=["--no-proxy-server", "--disable-blink-features=AutomationControlled", "--host-resolver-rules=MAP friend.test 127.0.0.1",
                                  f"--unsafely-treat-insecure-origin-as-secure=http://friend.test:{PORT}", "--disable-features=IsolateSandboxedIframes"])   # webdriver hidden: the screens a new person gets. The last one: taps inside the game's frame land at 2x

            # ---------------- make: a name, one sentence, a game ----------------
            maya = opened(b, "Maya", viewport={"width": 1440, "height": 900}, permissions=["clipboard-read", "clipboard-write"])
            maya.goto(f"http://localhost:{PORT}/")
            maya.locator("#pz-name").fill("Maya")
            for _ in range(3): maya.click("#pz-next")
            maya.click("#sci [data-sci=skip]")
            maya.wait_for_function("(all => all.length && all.every(e => e.textContent.includes('Maya')))([...document.querySelectorAll('.flg-hi')].filter(e => e.offsetParent))")   # Flint says the name you just gave, not the computer's
            maya.fill("#hub-idea", "A snake game for our group"); maya.click("#hub-idea-go")
            maya.wait_for_selector("#fpv .fpv-acts", timeout=40000)
            maya.locator("#fpv iframe").first.content_frame.locator("text=Play Game").wait_for(); shot(maya, "1-made")
            assert maya.evaluate("TribeDashboard.coach(true)") is False, "no tip about the flame while the first preview lies over it: it covered Keep editing"

            # ---------------- share: one button, one link ----------------
            maya.click("#fpv [data-fpv=invite]"); maya.click("#io-where"); maya.click("#tl-copy")
            link = maya.evaluate("navigator.clipboard.readText()"); shot(maya, "2-shared")
            assert re.fullmatch(rf"http://[^/]+:{PORT}/t/maya-s-tribe", link), f"one short link: {link}"

            # ---------------- join: the link, a name, the game ----------------
            jen = opened(b, "Jen", viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=IPHONE)
            jen.goto(re.sub(r"//[^/:]+", "//friend.test", link)); jen.fill("#name", "Jen"); jen.locator("#go").tap()
            jen.locator(".ssn-veil [data-g=skip]").tap(timeout=30000)
            jen.wait_for_selector("#chat-list >> text=Jen joined"); jen.locator("#ssn-tabs [data-st=app]").tap()
            game = jen.frame_locator("#pvw-iframe"); inside = lambda js: game.locator("body").evaluate(js, timeout=2000)
            game.locator("text=Play Game").tap(); before = inside(SNAKE)
            game.locator(".snake-gamepad button", has_text="▼").tap()
            until(jen, lambda: inside(SNAKE) != before, "the snake moves on the phone"); shot(jen, "3-plays")

            # ---------------- together: a change arrives, a message arrives ----------------
            assert inside(COLOR) == TEAL, inside(COLOR)
            maya.locator("[data-close]:visible", has_text="Done").click(); maya.click("text=Preview game")
            maya.locator("#pvf .fl-chip", has_text="Make it purple").click()
            until(jen, lambda: inside(COLOR) == PURPLE, "purple on the computer is purple on the phone"); shot(jen, "4-purple")
            jen.locator("#ssn-tabs [data-st=chat]").tap(); jen.fill("#chat-input", "I love it"); jen.locator("#m2-send").tap()
            maya.click(".pvw-back"); maya.wait_for_selector("#chat-list .msg >> text=I love it"); shot(maya, "5-heard")
            b.close()
        assert not errors, errors
        print("OK: a game made from one sentence, shared with one link, played on a friend's phone, changed together")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
