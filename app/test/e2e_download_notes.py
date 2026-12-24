"""Download notes on the site (docs/DOWNLOAD-NOTES.md: site/index.html #dl-notes, site/main.js, site/styles.css).
The site is served on its own; GitHub's release answer is a stand-in. Under the platform links: "Browser or desktop?"
(three lines), "Before you download" (Windows, macOS with Apple Silicon only and Open Anyway and a link to Apple's own
steps, Linux, the size range), "What happens next" (three steps). Each platform link shows its file's size from the
release; with GitHub down the size range still stands. A Mac visitor, and only a Mac visitor, gets a line under the
hero buttons that links to the notes, and their own system is marked. German. A 390px phone with no sideways scroll
and a tall enough link. No page errors.
Usage: python app/test/e2e_download_notes.py"""
import functools, http.server, json, os, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 7791 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
BASE = f"http://127.0.0.1:{PORT}/"
WIN_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"
MAC_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"
V = "v9.9.9"
SIZES = {"TribeCode_9.9.9_x64-setup.exe": 104_400_000, "TribeCode_9.9.9_aarch64.dmg": 122_300_000, "TribeCode_9.9.9_amd64.AppImage": 202_100_000, "TribeCode_9.9.9_amd64.deb": 129_000_000}
RELEASE = {"tag_name": V, "published_at": "2026-12-16T12:00:00Z",
           "assets": [{"name": n, "size": z, "browser_download_url": f"https://github.com/CamptonsWorld/TribeCode/releases/download/{V}/{n}"} for n, z in SIZES.items()]}
errors = []


def route(ctx, up=True):
    def handle(r):
        url = r.request.url
        if url.startswith(BASE): return r.continue_()
        if up and url.startswith("https://api.github.com/repos/CamptonsWorld/TribeCode"):
            path = url.split("/repos/CamptonsWorld/TribeCode", 1)[1].split("?")[0]
            body = {"": {"stargazers_count": 12, "forks_count": 3}, "/releases/latest": RELEASE}.get(path)
            if body is not None:
                return r.fulfill(status=200, body=json.dumps(body), headers={"Content-Type": "application/json", "Access-Control-Allow-Origin": "*"})
        return r.abort()
    ctx.route("**/*", handle)


def page(b, ua, up=True, **kw):
    ctx = b.new_context(user_agent=ua, **({"viewport": {"width": 1440, "height": 900}} | kw)); route(ctx, up)
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE); pg.wait_for_load_state("load")
    return pg


def main():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=str(ROOT / "site")))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])

            # ---------- Windows: the block, its three columns, sizes on the links ----------
            pg = page(b, WIN_UA)
            n = pg.locator("#dl-notes")
            assert n.locator("h3").all_inner_texts() == ["Browser or desktop?", "Before you download", "What happens next"]
            cols = n.locator(".dln__col")
            assert cols.nth(0).locator("li").count() == 3 and cols.nth(2).locator("ol li").count() == 3
            first = cols.nth(0).inner_text()
            assert "Nothing to install" in first and "on your own computer" in first and "The same in both" in first, first
            mac = n.locator("[data-note=mac]").inner_text()
            assert "Apple Silicon only" in mac and "Intel Mac" in mac and "Open Anyway" in mac, mac
            assert n.locator("[data-note=mac] a").get_attribute("href").startswith("https://support.apple.com/")
            assert "between 100 and 200 MB" in n.locator(".dln__size").inner_text()
            assert cols.nth(2).locator("ol li").all_inner_texts() == ["Open the file you downloaded.", "Name your tribe.", "Send the link to your friends."]
            pg.wait_for_function("/104 MB/.test(document.querySelector('.plats [data-os=windows]').textContent)", timeout=8000)
            sizes = {a.get_attribute("data-os"): a.locator("span.mono").inner_text().split("·")[-1].strip() for a in pg.locator(".plats [data-os]").all()}
            assert sizes == {"windows": "104 MB", "mac": "122 MB", "linux": "202 MB", "deb": "129 MB"}, sizes
            assert n.locator("li.is-mine").count() == 1 and n.locator("[data-note=windows].is-mine").count() == 1, "the visitor's own system is marked"
            assert not pg.is_visible("[data-mac-note]"), "no Mac line for a Windows visitor"
            # the three columns sit side by side under the whole card
            xs = pg.evaluate("[...document.querySelectorAll('#dl-notes .dln__col')].map(e => Math.round(e.getBoundingClientRect().left))")
            assert xs[0] < xs[1] < xs[2], xs
            if os.environ.get("TRIBE_SHOTS"): n.scroll_into_view_if_needed(); pg.wait_for_timeout(900); pg.locator("#download .get__card").screenshot(path="/tmp/dln-desktop.png")
            pg.context.close()

            # ---------- a Mac visitor: told before the hero button downloads ----------
            pg = page(b, MAC_UA)
            line = pg.locator(".hero [data-mac-note]"); line.wait_for(state="visible", timeout=8000)
            assert "Apple Silicon only" in line.inner_text() and line.locator("a").get_attribute("href") == "#dl-notes"
            assert pg.locator("#dl-notes [data-note=mac].is-mine").count() == 1
            line.locator("a").click()   # the page scrolls there smoothly
            pg.wait_for_function("(() => { const r = document.querySelector('#dl-notes').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 })()", timeout=10000)
            if os.environ.get("TRIBE_SHOTS"): pg.evaluate("scrollTo(0, 0)"); pg.wait_for_timeout(500); pg.screenshot(path="/tmp/dln-mac-hero.png")
            pg.context.close()

            # ---------- GitHub is down: no sizes on the links, the size range still stands ----------
            pg = page(b, WIN_UA, up=False); pg.wait_for_timeout(1200)
            assert "MB" not in pg.locator(".plats").inner_text(), "no sizes on the links without GitHub"
            assert "between 100 and 200 MB" in pg.locator("#dl-notes .dln__size").inner_text()
            pg.context.close()

            # ---------- German ----------
            pg = page(b, WIN_UA)
            pg.wait_for_function("window.TribeLang && TribeLang.ready"); pg.evaluate("TribeLang.set('de')")
            pg.wait_for_function("document.querySelector('#dl-notes h3').textContent.trim() === 'Browser oder Desktop?'", timeout=8000)
            de = pg.locator("#dl-notes").inner_text()
            assert "Vor dem Download" in de and "Nur Apple Silicon" in de and "Wie es weitergeht" in de and "Each file" not in de, de[:300]
            pg.wait_for_function("/104 MB/.test(document.querySelector('.plats [data-os=windows]').textContent)", timeout=8000)
            pg.context.close()

            # ---------- a 390px phone ----------
            pg = page(b, "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1", viewport={"width": 390, "height": 800}, is_mobile=True, has_touch=True)
            pg.locator("#dl-notes").scroll_into_view_if_needed(); pg.wait_for_timeout(600)
            sw, iw = pg.evaluate("[document.documentElement.scrollWidth, innerWidth]"); assert sw <= iw, f"sideways scroll: {sw} > {iw}"
            xs = pg.evaluate("[...document.querySelectorAll('#dl-notes .dln__col')].map(e => Math.round(e.getBoundingClientRect().left))")
            assert xs[0] == xs[1] == xs[2], "one column on a phone: %s" % xs
            assert pg.locator("#dl-notes [data-note=mac] a").bounding_box()["height"] >= 44
            assert not pg.is_visible("[data-mac-note]"), "a phone is not a Mac"
            if os.environ.get("TRIBE_SHOTS"): pg.locator("#dl-notes").screenshot(path="/tmp/dln-phone.png")
            pg.context.close()
            b.close()
        assert not errors, errors
        print("e2e_download_notes: OK (three columns, the Mac notes, sizes from the release, GitHub down, a Mac visitor's hero line, the visitor's system marked, German, a phone)")
    finally:
        httpd.shutdown()


if __name__ == "__main__":
    main()
