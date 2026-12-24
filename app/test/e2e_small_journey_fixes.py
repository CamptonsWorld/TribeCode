"""Small journey fixes (docs/SMALL-JOURNEY-FIXES.md: app/ui/welcome.js, app/ui/firstmake.js, app/ui/offline.js).
The app is served as plain files, with no tribe, the way a first visitor on the website gets it.
1. Skip on the welcome's first card closes the welcome, and it does not come back on reload. Next still walks to the
   last card with its four choices. On a 390px phone Skip is big enough to tap.
2. A first sketch of "a snake game": the dashboard's idea cards have no platformer tip and no cozy card, and the
   tasks made from the sentence are game tasks, never an app's list lines. "A cozy platformer" still gets its
   platformer and cozy cards. An app's and a website's tasks are as before.
No page errors.
Usage: python app/test/e2e_small_journey_fixes.py"""
import functools, http.server, json, os, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 7793 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
BASE = f"http://127.0.0.1:{PORT}"
errors = []


def fresh(b, **kw):
    ctx = b.new_context(**({"viewport": {"width": 1280, "height": 860}} | kw))
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
    return pg


def sketch(b, idea):
    """A first visitor skips the welcome, types one sentence, has it made, and goes back to the dashboard, where Today unfolds
    the cards (a project with something to run starts with its preview). Returns the idea cards' titles."""
    pg = fresh(b)
    pg.goto(BASE + "/?welcome=1", wait_until="domcontentloaded"); pg.wait_for_selector("#wl", timeout=30000)
    pg.click("#wl-skip"); pg.wait_for_selector("#wl", state="detached", timeout=5000)
    pg.wait_for_selector("#hub-idea", state="visible", timeout=15000)
    pg.fill("#hub-idea", idea); pg.keyboard.press("Enter")
    pg.wait_for_selector("#fpv .fpv-acts", timeout=60000); pg.click("#fpv-back"); pg.wait_for_selector("#fpv", state="detached")
    pg.evaluate("TribeApp.show('home')")
    if not pg.locator("#pj-insp").is_visible(): pg.click("#pj-home-slot [data-ph=today]", timeout=15000)
    pg.wait_for_selector("#pj-insp .sx-body b", timeout=30000)
    titles = pg.locator("#pj-insp .sx-body b").all_inner_texts()
    tasks = pg.evaluate("i => TribeFirstMake.tasks(TribeFirstMake.brief(i), 'app')", idea)   # the dashboard passes 'app' for anything that is not a website
    pg.context.close()
    return titles, tasks


def main():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=str(ROOT / "app" / "ui")))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])

            # ---------- 1. Skip leaves, from the first card, and stays gone ----------
            pg = fresh(b)
            pg.goto(BASE + "/?welcome=1", wait_until="domcontentloaded"); pg.wait_for_selector("#wl", timeout=30000)
            assert pg.get_attribute("#wl", "data-step") == "0"
            pg.click("#wl-skip")
            pg.wait_for_selector("#wl", state="detached", timeout=5000)
            assert "welcome" not in pg.evaluate("location.search"), "the address is cleaned"
            pg.reload(wait_until="domcontentloaded"); pg.wait_for_selector("#hub-idea", state="visible", timeout=30000); pg.wait_for_timeout(1500)
            assert pg.locator("#wl").count() == 0, "the welcome does not come back"
            pg.context.close()

            # Next still walks to the last card and its four choices; Esc leaves from there
            pg = fresh(b)
            pg.goto(BASE + "/?welcome=1", wait_until="domcontentloaded"); pg.wait_for_selector("#wl", timeout=30000)
            for _ in range(5): pg.click("#wl-next")
            assert pg.get_attribute("#wl", "data-step") == "5"
            assert pg.locator("#wl .wl-opt[data-go]").count() >= 3, "the last card keeps its choices"
            pg.keyboard.press("Escape"); pg.wait_for_selector("#wl", state="detached", timeout=5000)
            pg.context.close()

            # a phone: Skip is big enough to tap, and one tap leaves
            ph = fresh(b, viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
            ph.goto(BASE + "/?welcome=1", wait_until="domcontentloaded"); ph.wait_for_selector("#wl", timeout=30000)
            box = ph.locator("#wl-skip").bounding_box(); assert box["height"] >= 44 and box["width"] >= 44, box
            assert ph.evaluate("document.documentElement.scrollWidth") <= 391
            ph.tap("#wl-skip"); ph.wait_for_selector("#wl", state="detached", timeout=5000)
            ph.context.close()

            # ---------- 2. a game's next things are game things ----------
            titles, tasks = sketch(b, "a snake game for my group")
            joined = " | ".join(titles)
            assert "Add a title screen" in joined, joined
            assert not any(w in joined for w in ["Coyote", "Checkpoints", "cozy", "Stardew"]), "no platformer or cozy card for a snake game: " + joined
            assert tasks[:3] == ["Play it once and note what feels off", "Decide what makes the score go up", "Add a title screen with the controls"], tasks
            assert not any("member" in t.lower() or "sample" in t.lower() for t in tasks), "no app list lines for a game: %s" % tasks

            titles, tasks = sketch(b, "a cozy platformer about a fox")
            joined = " | ".join(titles)
            assert "Coyote time and jump buffering" in joined and "Campfire cozy" in joined and "Bright arcade" not in joined, joined

            # an app and a website keep their own lists
            pg = fresh(b); pg.goto(BASE + "/", wait_until="domcontentloaded"); pg.wait_for_function("window.TribeFirstMake", timeout=30000)
            T = lambda idea, kind="": pg.evaluate("([i, k]) => TribeFirstMake.tasks(TribeFirstMake.brief(i), k)", [idea, kind])
            assert "Let members log a run" in T("a habit tracker for my running club", "app")
            assert T("a game tracker app for my club", "app")[0] == "Let members add a member", "the word app wins over the word game"
            assert "Write your own headline" in T("a website for my game studio")
            assert T("snake with a leaderboard, a game")[0] == "Decide what the leaderboard ranks"
            pg.context.close()
            b.close()
        assert not errors, errors
        print("e2e_small_journey_fixes: OK (Skip leaves and stays gone, Next still reaches the last card, a phone, a snake game's cards and tasks, a cozy platformer, an app and a website unchanged)")
    finally:
        httpd.shutdown()


if __name__ == "__main__":
    main()
