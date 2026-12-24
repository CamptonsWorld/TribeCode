"""A friend's first minutes in a tribe, on a phone and on a computer (docs/FIRST-VISIT.md), at an address that isn't
localhost, as a friend has.

- The join page: from the first tap in the form it fetches the app, so after Join nothing of it is fetched again. Not with
  Data Saver on. The app opens with the tribe's look, never the classic one first.
- One welcome at a time: the newcomer's guide alone; the "You're in" card on a computer waits until the guide is closed;
  a tap beside the guide closes it for good, also after the line dropped and after a reload. On a slow line it waits for
  somebody who is writing already, until the message is sent. Flint's daily hello
  ("Nothing new since yesterday.") begins the day after somebody joined, so the first messages stay in the clear.
- Until the tribe has answered, the chat says Loading and the status Connecting: never "Offline", "Just you here so far" or
  "Start a tribe server to chat", which are for somebody with no tribe. With the tribe's computer off it says so instead.
- A line that drops the question about the look changes nothing on screen.
- Flint's word table (1.3 MB) is fetched when somebody turns to Flint, not before.
- Mentions on a phone: one in the chat on screen counts as read; a message elsewhere puts a dot on Chat; a mention elsewhere
  is counted on More, whose first row is the inbox, opened up; a tap there opens the channel it came from, and the count goes.
No page errors.
Usage: python3 app/test/e2e_first_visit.py"""
import os; os.environ.setdefault("TRIBE_LOOK_STILL", "0")   # about what opens by itself (docs/BATCH-TESTING.md)
import json, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 7540 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
SRV, WEB = f"http://127.0.0.1:{PORT}", f"http://friend.test:{PORT}"
CHROME = "/usr/bin/google-chrome"
IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
errors = []

# what a visitor sees, ten times a second: which welcomes are up together, and which look and screen
WATCH = """(() => {
  const seen = window.__seen = { together: [], looks: [], views: [], words: [] }, add = (k, v) => { if (v && seen[k][seen[k].length - 1] !== v) seen[k].push(v); };
  setInterval(() => {
    if (!document.body || /^\\/join/.test(location.pathname)) return;
    const up = [...document.querySelectorAll('.ssn-guide,#jw-card,#sci,#fr-hi,#flg-bubble,#install-sheet,[class*="install-"],.ios-hint')].filter(e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 40 && r.height > 20 && c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity > 0; });
    add('together', up.map(e => e.id || e.className).join(' + ')); add('looks', document.documentElement.classList.contains('session-tribe') ? 'tribe' : 'classic'); add('views', document.body.dataset.view);
    const text = q => { const e = document.querySelector(q); return e && e.getClientRects().length ? e.innerText : ''; }, said = text('#view-chat'), pill = text('#health-pill');
    for (const w of ['Start a tribe server', 'Just you here so far', 'Offline', 'Loading…', 'Earlier messages show when your tribe is back']) if ((said + ' ' + pill).includes(w) && !seen.words.includes(w)) seen.words.push(w);
  }, 100);
  const ask = window.fetch; window.fetch = (u, o) => /\\/api\\/me$/.test(String((u && u.url) || u)) ? new Promise(r => setTimeout(r, 900)).then(() => ask(u, o)) : ask(u, o);   // a slow answer to the first question
})();"""
# a slow answer to "which look does this tribe have?", the question before the welcome
LATE = "(() => { const ask = window.fetch; window.fetch = (u, o) => /\\/api\\/testlink$/.test(String((u && u.url) || u)) ? new Promise(r => setTimeout(r, 2500)).then(() => ask(u, o)).then(a => { window.__late = true; return a; }) : ask(u, o); })()"
# the page a day later
TOMORROW = "(() => { const D = Date, by = 864e5; window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [D.now() + by])); } static now() { return D.now() + by; } }; })()"
CLEAR = "(() => { const m = [...document.querySelectorAll('#chat-list .msg')].find(e => e.textContent.includes('snake game')), r = m.getBoundingClientRect(); return m.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); })()"
SHELL = "performance.getEntriesByType('resource').filter(e => /\\/shell-\\d+\\.[0-9a-f]{12}\\.(js|css)$/.test(e.name)).map(e => [new URL(e.name).pathname, e.transferSize])"
FETCHED = "performance.getEntriesByType('resource').some(e => /flintwords\\.bin/.test(e.name))"
BADGES = "Object.fromEntries([...document.querySelectorAll('#ssn-tabs [data-st]')].map(b => { const n = b.querySelector('.ssn-n'); return [b.dataset.st, n.hidden ? '' : n.textContent || 'dot']; }))"


def api(path, body=None, token=None):
    req = urllib.request.Request(SRV + "/api" + path, method="GET" if body is None else "POST", data=None if body is None else json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    with urllib.request.urlopen(req, timeout=15) as r: return json.loads(r.read() or b"{}")


def until(page, fn, what, timeout=10):
    end = time.time() + timeout
    while time.time() < end:
        got = fn()
        if got: return got
        page.wait_for_timeout(50)
    raise AssertionError(f"timed out: {what}")


def join(page, code, name):
    page.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
    page.goto(f"{WEB}/join/{code}"); page.wait_for_selector("#name", state="visible", timeout=30000)
    return page


def main():
    tmp = tempfile.mkdtemp(prefix="first-visit-")
    env = {**os.environ, "HOME": tmp, "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_RELAY": "off", "NO_PROXY": "127.0.0.1,localhost"}
    srv = subprocess.Popen(["node", str(ROOT / "server/index.js"), "--port", str(PORT), "--dir", tmp + "/tribe", "--ollama", "http://localhost:9"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(100):
            try: api("/health"); break
            except Exception: time.sleep(0.15)
        host = api("/bootstrap", {"name": "Maya", "tribe": "Lantern"})["token"]
        api("/chat/general", {"text": "Welcome! We are making a snake game."}, host)
        code, design = api("/invites", {}, host)["invite"]["code"], api("/channels", {"name": "design"}, host)["channel"]["id"]
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME if Path(CHROME).exists() else None, args=["--no-proxy-server", "--disable-blink-features=AutomationControlled", "--host-resolver-rules=MAP friend.test 127.0.0.1", f"--unsafely-treat-insecure-origin-as-secure={WEB}"])

            # ---------------- a phone: the app is there when Join is tapped ----------------
            ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=IPHONE, locale="en-US"); ctx.add_init_script(WATCH)
            pg = join(ctx.new_page(), code, "Jen")
            pg.wait_for_timeout(400); assert pg.evaluate(SHELL) == [], "nothing of the app before somebody means to join"
            pg.fill("#name", "Jen")
            want = re.findall(r"/shell-\d+\.[0-9a-f]{12}\.(?:js|css)", pg.content()); assert len(want) >= 4, "the join page lists the app's files"
            until(pg, lambda: {f for f, _ in pg.evaluate(SHELL)} >= set(want), "the app is fetched while the name is typed", 20)
            pg.click("#go"); pg.wait_for_function("/^\\/m\\//.test(location.pathname)", timeout=30000)
            pg.wait_for_function("window.TribeClient && TribeClient.connected()", timeout=30000)
            got = pg.evaluate(SHELL); assert {f for f, _ in got} == set(want) and all(n == 0 for _, n in got), f"after Join nothing of it is fetched again: {got}"

            # ---------------- one welcome, and it stays closed ----------------
            pg.wait_for_selector(".ssn-guide", timeout=15000); pg.wait_for_timeout(3500)
            pg.touchscreen.tap(8, 8); pg.wait_for_selector(".ssn-guide", state="detached", timeout=5000); pg.wait_for_timeout(4000)
            seen = pg.evaluate("window.__seen")
            assert seen["looks"] == ["tribe"], f"the classic look never shows: {seen['looks']}"
            assert seen["views"] == ["chat"], f"a tribe opens on its chat: {seen['views']}"
            assert len(seen["together"]) == 1 and "ssn-guide" in seen["together"][0] and "+" not in seen["together"][0], f"one welcome, the guide: {seen['together']}"
            assert pg.evaluate(CLEAR), "Maya's welcome message is in the clear"
            assert seen["words"] == ["Loading…"], f"nothing untrue before the tribe has answered: {seen['words']}"
            # the line drops, and the first question after it (which look does this tribe have?) gets lost
            lost = []
            ctx.route("**/api/testlink", lambda r: (lost.append(1), r.abort())); pg.evaluate("TribeSession.check()")
            until(pg, lambda: lost, "the question is asked again"); pg.wait_for_timeout(600)
            assert pg.evaluate("document.documentElement.classList.contains('session-tribe') && !!document.querySelector('#ssn-tabs')"), "the look stays when the question gets lost"
            n = len(lost); until(pg, lambda: len(lost) > n, "and it is asked again by itself", 8); ctx.unroute("**/api/testlink")
            ctx.set_offline(True); pg.wait_for_timeout(300); ctx.set_offline(False)
            pg.wait_for_function("TribeClient.connected()", timeout=30000); pg.wait_for_timeout(1500)
            assert pg.locator(".ssn-guide").count() == 0, "closed is closed, also after the line dropped"
            pg.reload(); pg.wait_for_function("window.TribeClient && TribeClient.connected()", timeout=30000); pg.wait_for_timeout(2500)
            assert pg.locator(".ssn-guide").count() == 0 and pg.evaluate("window.__seen.looks") == ["tribe"], "and after a reload"

            # ---------------- mentions ----------------
            badges = lambda: pg.evaluate(BADGES); none = {"chat": "", "board": "", "app": "", "helper": "", "more": ""}
            pg.wait_for_function("TribeApp.view() === 'chat'"); pg.bring_to_front()
            api("/chat/general", {"text": "@Jen can you see this?"}, host); pg.wait_for_selector("text=can you see this?")
            until(pg, lambda: badges() == none, "a mention in the chat on screen counts as read")
            pg.locator("#ssn-tabs [data-st=board]").tap(); pg.wait_for_function("TribeApp.view() !== 'chat'")
            api("/chat/general", {"text": "Just chatting"}, host)
            until(pg, lambda: badges() == {**none, "chat": "dot"}, "a message while another screen is up: a dot on Chat")
            api("/chat/" + design, {"text": "@Jen which color do you like?"}, host)
            until(pg, lambda: badges() == {**none, "chat": "dot", "more": "1"}, "a mention: counted on More")
            pg.locator("#ssn-tabs [data-st=more]").tap(); first = pg.locator(".ssn-mi").first; first.wait_for(timeout=5000)
            assert first.get_attribute("data-m") == "inbox" and first.locator(".ssn-n").inner_text() == "1", "the inbox comes first, with the count"
            pg.wait_for_timeout(300); pg.screenshot(path=str(ROOT / "docs/screenshots/first-visit-more.png"))
            first.tap(); mention = pg.locator(".nf-item.unread", has_text="which color"); mention.wait_for(timeout=5000)
            mention.tap(); pg.wait_for_function(f"TribeApp.view() === 'chat' && TribeDM.current() === {json.dumps(design)}", timeout=10000)
            until(pg, lambda: badges() == none, "read, so the count and the dot are gone")
            assert pg.locator("text=which color do you like?").first.is_visible(), "the mention is on screen"
            pg.close(); pg = ctx.new_page(); pg.add_init_script(TOMORROW); pg.goto(WEB + "/"); pg.wait_for_selector("#flg-bubble", timeout=20000)   # Flint's hello, from the next day on
            assert pg.locator(".ssn-guide").count() == 0; ctx.close()

            # ---------------- Data Saver: nothing early ----------------
            ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, user_agent=IPHONE)
            ctx.add_init_script("Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: true, addEventListener() {} } });")
            pg = join(ctx.new_page(), code, "Noor"); pg.fill("#name", "Noor"); pg.wait_for_timeout(1200); assert pg.evaluate(SHELL) == [], "Data Saver: nothing is fetched early"
            # ... and a slow line: Noor writes her first message before the welcome is due. It doesn't take her words, it waits until they're sent
            ctx.add_init_script(LATE); pg.click("#go"); pg.wait_for_function("/^\\/m\\//.test(location.pathname)", timeout=30000)
            pg.locator("#chat-input").tap(); pg.keyboard.type("Hi all, "); pg.wait_for_function("window.__late", timeout=30000); pg.wait_for_timeout(1500); pg.keyboard.type("I am in")
            assert pg.locator(".ssn-guide").count() == 0 and pg.input_value("#chat-input") == "Hi all, I am in", pg.input_value("#chat-input")
            pg.locator("#m2-send").tap(); pg.wait_for_selector(".ssn-guide", timeout=8000); ctx.close()
            assert any(m["text"] == "Hi all, I am in" for m in api("/chat/general", token=host)["messages"]), "and it arrived"

            # ---------------- a computer: the guide, then the card ----------------
            ctx = b.new_context(viewport={"width": 1280, "height": 800}, locale="en-US"); ctx.add_init_script(WATCH)
            pg = join(ctx.new_page(), code, "Sam"); pg.fill("#name", "Sam"); pg.click("#go")
            pg.wait_for_selector(".ssn-guide", timeout=30000); pg.wait_for_timeout(3000); assert pg.locator("#jw-card").count() == 0, "the card waits for the guide"
            pg.locator(".ssn-guide [data-g=skip]").first.click(); pg.wait_for_selector("#jw-card", timeout=5000)
            pg.wait_for_timeout(700); together = pg.evaluate("window.__seen.together"); assert len(together) == 2 and not any("+" in x for x in together), f"one after the other: {together}"
            # Flint's word table
            pg.wait_for_timeout(1500); assert not pg.evaluate(FETCHED), "Flint's word table: 1.3 MB nobody asked for yet"
            pg.keyboard.press("Control+k"); until(pg, lambda: pg.evaluate(FETCHED), "it comes with the first search")
            assert pg.evaluate("window.__seen.words") == ["Loading…"], f"nothing untrue on a computer either: {pg.evaluate('window.__seen.words')}"

            # ---------------- the tribe's computer is off: the app still opens, and says what is going on ----------------
            pg.evaluate("navigator.serviceWorker.ready"); pg.wait_for_timeout(4500)   # the page has told the offline worker what to keep (offlinechat.js keepFiles)
            srv.terminate(); srv.wait(); pg.reload(); pg.wait_for_selector("#chat-offline", timeout=20000)
            assert pg.locator("#chat-list .msg", has_text="snake game").is_visible(), "the last messages are still there"
            said = pg.evaluate("window.__seen.words"); assert "Start a tribe server" not in said and "Just you here so far" not in said, said
            ctx.close(); b.close()
        assert not errors, errors
        print("e2e_first_visit: passed")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
