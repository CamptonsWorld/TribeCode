"""Reply threads and links to a message (docs/REPLY-THREADS.md: server/chatx.js, app/ui/threads.js).

Camp (host) and Maya in their own browsers. The server walks a chain from any message in it and keeps a project's
channel to its people; "2 replies" shows under the first message; the panel has the whole chain, takes a reply, and
follows one that arrives; Copy link opens the message for Maya, also when it is 250 messages back, and in place when
pressed in the chat; a private conversation has no Copy link; on a phone the panel is a sheet with no sideways scroll.
Usage: python app/test/e2e_threads.py   (SHOTS_DIR=<dir> keeps two screenshots)
"""
import json, os, subprocess, tempfile, time, urllib.request, urllib.error
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 6970 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"
SHOTS = os.environ.get("SHOTS_DIR"); errors = []


def api(path, method="GET", body=None, token=None):
    req = urllib.request.Request(BASE + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    try:
        with urllib.request.urlopen(req, timeout=10) as r: return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")


def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-th-", dir="/tmp"))
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], stdout=open(tmp / "log", "a"), stderr=subprocess.STDOUT,
                           env={**os.environ, "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1"})
    try:
        for _ in range(100):
            try: urllib.request.urlopen(BASE + "/api/health", timeout=1); break
            except Exception: time.sleep(0.1)
        b = api("/bootstrap", "POST", {"name": "Camp"})[1]; camp, campId = b["token"], b["member"]["id"]
        code = api("/invites", "POST", {}, camp)[1]["invite"]["code"]
        j = api("/join", "POST", {"code": code, "name": "Maya"})[1]; maya, mayaId = j["token"], j["member"]["id"]
        say = lambda tok, text, to=None, ch="general": api(f"/chat/{ch}/send", "POST", {"text": text, **({"replyTo": to} if to else {})}, tok)[1]["message"]["id"]
        say(camp, "kickoff")
        chf = [f for f in (tmp / "tribe" / "chat").glob("*.jsonl") if b"kickoff" in f.read_bytes()][0]
        old = [{"id": "oldtarget01", "at": "2026-01-05T10:00:00.000Z", "by": campId, "text": "The lighthouse plan"}] + [{"id": f"filler{n:04d}", "at": f"2026-01-06T{10 + n // 60:02d}:{n % 60:02d}:00.000Z", "by": mayaId, "text": f"filler {n}"} for n in range(250)]
        chf.write_text("".join(json.dumps(m, separators=(",", ":")) + "\n" for m in old) + chf.read_text())
        q = say(camp, "What color is the lava?"); a1 = say(maya, "Orange", q); say(camp, "Lunch?"); a2 = say(camp, "Like the logo", a1)

        # the server: the same chain from any message in it
        for m in (q, a1, a2):
            st, t = api(f"/chat/general/thread/{m}", token=maya); assert st == 200 and t["root"]["id"] == q and [x["id"] for x in t["replies"]] == [a1, a2], (st, t)
        assert api("/chat/general/thread/nope", token=maya)[0] == 404 and api(f"/chat/general/thread/{q}")[0] == 401

        with sync_playwright() as p:
            br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            def page(name, tok, w=1300, h=820):
                pg = br.new_context(viewport={"width": w, "height": h}).new_page(); pg.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
                pg.add_init_script(f"try {{ if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify({{name:'{name}', onboarded:true, theme:'dark', server:{{url:'{BASE}', token:'{tok}'}}, checklist:{{setup:true}}, tour:{{done:true}}}})); localStorage.setItem('tribecode.lang','en'); }} catch (e) {{}}")
                return pg
            ready = "window.TribeClient && TribeClient.connected() && TribeClient.state().me && window.TribeThreads"
            c = page("Camp", camp); c.goto(BASE); c.wait_for_function(ready, timeout=20000); c.evaluate("TribeApp.show('chat')")
            chip = f'#chat-list .msg[data-id="{q}"] .thr-chip'
            c.wait_for_selector(chip); assert c.inner_text(chip).strip() == "2 replies"; assert c.locator("#chat-list .thr-chip").count() == 1, "only the first message has the count"
            c.click(chip); c.wait_for_selector(f'#thr-list .msg[data-id="{a2}"]')
            assert c.locator("#thr-list .msg").count() == 3 and "Lunch" not in c.inner_text("#thr-list")
            c.fill("#th-input", "Orange it is"); c.press("#th-input", "Enter"); c.wait_for_function("document.querySelector('#thr-list').innerText.includes('Orange it is')")
            c.wait_for_function("s => document.querySelector(s).innerText.trim() === '3 replies'", arg=chip)
            assert c.locator("#chat-list .msg", has_text="Orange it is").count() == 1, "the answer is in the chat too"
            say(maya, "Agreed", a2); c.wait_for_function("document.querySelector('#thr-list').innerText.includes('Agreed')")
            if SHOTS: c.wait_for_timeout(400); c.screenshot(path=SHOTS + "/thread-desktop.png")
            c.keyboard.press("Escape"); assert not c.query_selector("#thread-panel")

            # Copy link
            menu = lambda pg, mid: pg.evaluate("id => { const m = document.querySelector(`.chat:not(.hidden) .msg[data-id='${id}']`); m.querySelector('.msg-more').click(); return [...document.querySelectorAll('#msg-menu [data-act]')].map(b => b.dataset.act); }", mid)
            acts = menu(c, q); assert "th-link" in acts and "th-open" in acts, acts
            pid = c.evaluate("TribeClient.project()")
            link = c.evaluate("id => TribeThreads.link({ id }, 'general')", "oldtarget01"); assert link.endswith(f"/#/msg/{pid}/general/oldtarget01") and "localhost" not in link.split("#")[0] or link.startswith(BASE), link
            m = page("Maya", maya); m.goto(BASE + "/" + link[link.index("#"):]); m.wait_for_function(ready, timeout=20000)
            m.wait_for_selector('#chat-list .msg[data-id="oldtarget01"]', timeout=15000)   # 250 messages back: loaded, and in view
            m.wait_for_function("(() => { const r = document.querySelector('#chat-list .msg[data-id=oldtarget01]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()", timeout=8000)
            assert "#/msg/" not in m.url
            # pressed in the chat: opens in place, whatever address it was copied from
            say(camp, f"see https://campfire.example/#/msg/{pid}/general/{q}"); a = m.wait_for_selector('.msg a[href*="#/msg/"]'); n = len(m.context.pages); a.evaluate("a => a.click()")
            m.wait_for_function("id => { const r = document.querySelector(`#chat-list .msg[data-id='${id}']`).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }", arg=q, timeout=8000); assert len(m.context.pages) == n
            # a project Maya isn't in: said plainly, nothing opens
            m.evaluate("() => { location.hash = '#/msg/not-mine/general/abcdef123'; }"); m.wait_for_function("document.body.innerText.includes('a project you are not in')")
            # a private conversation: replies yes, a link no
            dm = c.evaluate("id => TribeDM.channelWith(id)", mayaId); d1 = say(maya, "psst", ch=dm); c.keyboard.press("Escape"); c.evaluate("id => TribeDM.open(id)", mayaId); c.wait_for_selector(f'#dm-list .msg[data-id="{d1}"]')
            assert "th-link" not in menu(c, d1)

            ph = page("Maya", maya, 390, 844); ph.goto(BASE); ph.wait_for_function(ready, timeout=20000); ph.evaluate("TribeApp.show('chat')"); ph.wait_for_selector(chip); ph.evaluate("s => document.querySelector(s).click()", chip); ph.wait_for_selector(f'#thr-list .msg[data-id="{a2}"]')
            box = ph.locator("#thread-panel").bounding_box(); assert box["x"] == 0 and box["width"] == 390 and abs(box["y"] + box["height"] - 844) < 2, box
            assert ph.evaluate("(() => { const l = document.querySelector('#thr-list'); return l.scrollWidth <= l.clientWidth && document.documentElement.scrollWidth <= 390; })()"), "no sideways scroll"
            if SHOTS: ph.wait_for_timeout(400); ph.screenshot(path=SHOTS + "/thread-phone.png")
            br.close()
        assert not errors, errors
        print("ok e2e_threads")
    finally: srv.terminate()


main()
