"""Nothing you do gets lost while the tribe's computer is off (app/ui/awaywork.js, docs/COPIES.md).

- The dashboard, the Work board and Files show what this device last saw, also after a fresh start and also when you never
  opened them here.
- A task or a page you add, change or delete then waits, marked "Waits to send", and stays through a fresh start. Once the
  tribe is back it arrives, once, and the mark goes.
- A page somebody else changed meanwhile: changes in different places are put together. In the same place both are kept.
- What the tribe says no to stays on this device, and one line offers to add it later.
- Two windows of the app show the same, and everything arrives once.
- Leaving a page right after typing, on a slow line: the last words still arrive. Putting the app away on a dead line too.
- The tribe goes off in the middle of a page: a look at the chat and back leaves it as it was, and it outlives a crash.
- It comes back while you type in a cell of a sheet: you just go on.
- Another sign-in on the same device sees nothing of it.
No page errors.
Usage: python3 app/test/e2e_away_work.py"""
import json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 7567 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
WEB = f"http://friend.test:{PORT}"
CHROME = "/usr/bin/google-chrome"
RAW = ["Failed to fetch", "NetworkError", "undefined", "[object Object]"]
errors = []
# a slow line for what the page sends (a pause before each piece goes out)
LAG = "(() => { const send = WebSocket.prototype.send; WebSocket.prototype.send = function (d) { window.__lag ? setTimeout(() => { try { send.call(this, d); } catch {} }, window.__lag) : send.call(this, d); }; })();"


def main():
    tmp = tempfile.mkdtemp(prefix="away-work-"); srv = None
    env = {**os.environ, "HOME": tmp, "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_RELAY": "off", "NO_PROXY": "127.0.0.1,localhost"}

    def api(path, body=None, token=None, method=None, port=PORT):
        req = urllib.request.Request(f"http://127.0.0.1:{port}/api{path}", method=method or ("GET" if body is None else "POST"), data=None if body is None else json.dumps(body).encode(),
                                     headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
        with urllib.request.urlopen(req, timeout=15) as r: return json.loads(r.read() or b"{}")

    def tribe_on(port=PORT):
        s = subprocess.Popen(["node", str(ROOT / "server/index.js"), "--port", str(port), "--dir", tmp + "/tribe", "--ollama", "http://localhost:9"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            try: api("/health", port=port); return s
            except Exception: time.sleep(0.15)
        raise AssertionError("the tribe didn't start")

    def off(s): s.terminate(); s.wait()

    try:
        srv = tribe_on()
        maya = api("/bootstrap", {"name": "Maya", "tribe": "Lantern"})["token"]
        j = api("/join", {"code": api("/invites", {}, maya)["invite"]["code"], "name": "Jen"}); jen, jid = j["token"], j["member"]["id"]
        name = api("/projects", None, maya)["projects"][0]["name"]
        food = api("/tasks", {"title": "Draw the food"}, maya)["task"]["id"]; idea = api("/tasks", {"title": "Old idea"}, maya)["task"]["id"]
        page = lambda title, body: api("/docs", {"title": title, "body": body}, maya)["doc"]["slug"]
        rules, story, notes = page("Rules", "Eat, grow.\nDo not hit the wall.\nHave fun."), page("Story", "Once upon a time."), page("Notes", "Start")
        def once(pairs):   # by title, each only once
            names = [t for t, _ in pairs]; assert len(names) == len(set(names)), f"something arrived twice: {sorted(names)}"
            return dict(pairs)
        tasks = lambda: once([(t["title"], t) for t in api("/tasks", None, maya)["tasks"]])
        docs = lambda: once([(d["title"], api("/docs/" + d["slug"], None, maya)["doc"]["body"].strip()) for d in api("/docs", None, maya)["docs"]])

        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME if Path(CHROME).exists() else None, args=["--no-proxy-server", "--host-resolver-rules=MAP friend.test 127.0.0.1", f"--unsafely-treat-insecure-origin-as-secure={WEB}"])
            ctx = b.new_context(viewport={"width": 1280, "height": 820}); ctx.add_init_script(LAG); ctx.set_default_timeout(12000)
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))

            def signed_in(who, token): pg.evaluate("me => { localStorage.setItem('tribecode.settings.v1', me); localStorage.setItem('tribecode.intro.v1', 'seen'); localStorage.setItem('tribecode.session.guide:' + location.origin, '1'); }",
                                                   json.dumps({"name": who, "onboarded": True, "theme": "dark", "server": {"url": WEB, "token": token}, "checklist": {"setup": True}, "tour": {"done": True}}))
            def show(view): pg.evaluate("v => TribeApp.show(v)", view); pg.wait_for_timeout(700)
            def board(): show("tasks"); pg.click('#ln-chips [data-lane="task"]'); pg.wait_for_selector("#board .tk-row")
            rows = lambda: pg.evaluate("[...document.querySelectorAll('#board .tk-row')].map(r => [r.querySelector('[data-title]').innerText, r.dataset.st, !!r.querySelector('.aw-wait')])")
            cards = lambda: pg.evaluate("TribeDocs.list().map(d => d.title)")
            online = lambda: pg.wait_for_function("window.TribeClient && TribeClient.connected()", timeout=40000)
            sent = lambda: pg.wait_for_function("TribeClient.connected() && !TribeClient.outbox().length && !Object.keys(localStorage).some(k => k.startsWith('tribecode.unsent'))", timeout=20000)
            def write(slug, text):   # like a person: open it, click to edit, put the text there
                show("docs"); pg.evaluate("s => TribeDocs.open(s)", slug); pg.wait_for_function("s => TribeDocs.current() && TribeDocs.current().slug === s", arg=slug)
                pg.evaluate("TribeDocs.setMode('write')"); pg.fill("#doc-body", text)

            pg.goto(WEB + "/manifest.webmanifest"); signed_in("Jen", jen); pg.goto(WEB + "/?skipIntro=1"); online()
            pg.evaluate("navigator.serviceWorker.ready")
            # Jen opens neither the Work board nor Files: this device gets them by itself a moment after the start
            pg.wait_for_function("all => all.every(s => Object.keys(localStorage).some(k => k.startsWith('tribecode.copy:') && k.endsWith('/docs/' + s)))", arg=[rules, story, notes], timeout=30000)

            # ---------------- the tribe's computer goes off ----------------
            off(srv); pg.wait_for_function("!TribeClient.connected()", timeout=10000)
            for view, says in (("home", name), ("tasks", "Draw the food"), ("docs", "Rules")):
                show(view); pg.wait_for_timeout(1800 if view == "home" else 0); text = pg.inner_text("#view-" + view)
                assert says in text, f"{view} shows what this device last saw: {text[:300]}"
                assert not [w for w in RAW if w in text], f"{view}: {text[:400]}"

            # ---------------- tasks: added, changed, deleted ----------------
            show("tasks"); pg.fill("#ln-qa-in", "Made while away"); pg.press("#ln-qa-in", "Enter"); board(); pg.wait_for_function("document.querySelector('#board').innerText.includes('Made while away')")
            pg.click(f'#board .tk-row[data-id="{food}"] [data-qa="done"]'); pg.click(f'#board .tk-row[data-id="{idea}"] [data-qa="more"]'); pg.click('[data-m="delete"]')
            want = {("Made while away", "backlog", True), ("Draw the food", "done", True)}
            pg.wait_for_function("document.querySelectorAll('#board .tk-row .aw-wait').length === 2"); assert {tuple(r) for r in rows()} == want, rows()

            # ---------------- pages: a new one, and two that were there ----------------
            write(rules, "Eat, grow and jump.\nDo not hit the wall.\nHave fun."); write(story, "Once upon a night.")
            pg.evaluate("TribeDocs.create('Written while away', 'A whole page of text.')"); pg.wait_for_function("TribeDocs.list().length === 4")
            assert cards()[0] == "Written while away", cards()

            # ---------------- a fresh start, still off ----------------
            pg.reload(); pg.wait_for_function("window.TribeClient && TribeClient.state().stoodIn", timeout=20000); board()
            assert {tuple(r) for r in rows()} == want, f"still there after a fresh start: {rows()}"
            show("docs"); assert set(cards()) == {"Written while away", "Rules", "Story", "Notes"}, cards()
            pg.evaluate("s => TribeDocs.open(s)", rules); pg.wait_for_function("TribeDocs.current() && TribeDocs.current().body.startsWith('Eat, grow and jump.')")

            # ---------------- somebody else on the same device ----------------
            signed_in("Maya", maya); pg.reload(); pg.wait_for_timeout(5500); show("tasks"); seen = pg.inner_text("body")
            assert "Made while away" not in seen and "Draw the food" not in seen and pg.evaluate("TribeTasks.all().length") == 0, "another sign-in sees nothing of it"
            signed_in("Jen", jen)

            # ---------------- a second window ----------------
            pg.reload(); pg.wait_for_function("window.TribeClient && TribeClient.state().stoodIn", timeout=20000); two = ctx.new_page(); two.on("pageerror", lambda e: errors.append(str(e)))
            two.goto(WEB + "/?skipIntro=1"); two.wait_for_function("window.TribeClient && TribeClient.state().stoodIn", timeout=20000); board()
            pg.evaluate("TribeTasks.create('From the other window')"); two.wait_for_function("(TribeTasks.load(), TribeTasks.all().some(t => t.title === 'From the other window'))")
            two.evaluate("TribeTasks.patch(TribeTasks.all().find(t => t.title === 'From the other window').id, { status: 'doing' })")
            pg.wait_for_function("[...document.querySelectorAll('#board .tk-row')].some(r => r.innerText.includes('From the other window') && r.dataset.st === 'doing')")

            # ---------------- meanwhile Maya changes two of the same pages, and the tribe comes back ----------------
            srv = tribe_on(PORT + 1)
            for slug, text in ((rules, "Eat, grow.\nDo not hit the wall.\nHave a lot of fun."), (story, "Once upon a morning.")):
                api("/docs/" + slug, {"body": text, "baseVersion": api("/docs/" + slug, None, maya, port=PORT + 1)["doc"]["version"]}, maya, "PUT", port=PORT + 1)
            api("/bugs", {"title": "The snake turns too late"}, maya, port=PORT + 1)
            off(srv); srv = tribe_on(); online(); pg.wait_for_function("(((TribeLanes.data() || {}).lanes || {}).bugs || []).some(b => b.title === 'The snake turns too late')", timeout=8000)   # what else changed meanwhile
            sent(); two.wait_for_function("TribeClient.connected() && !TribeClient.outbox().length", timeout=40000)
            got = tasks(); assert {t: v["status"] for t, v in got.items()} == {"Draw the food": "done", "Made while away": "backlog", "From the other window": "doing"}, {k: v["status"] for k, v in got.items()}
            assert got["Made while away"]["by"] == jid, got; two.close()
            now = docs(); assert set(now) == {"Rules", "Story", "Notes", "Written while away", "Story (Jen’s version)"}, sorted(now)
            assert now["Rules"] == "Eat, grow and jump.\nDo not hit the wall.\nHave a lot of fun.", "changes in different places are put together: " + now["Rules"]
            assert now["Story"] == "Once upon a morning." and now["Story (Jen’s version)"] == "Once upon a night." and now["Written while away"] == "A whole page of text.", now
            board(); pg.wait_for_function("!document.querySelector('#board .aw-wait')", timeout=8000)
            assert sorted(r[0] for r in rows()) == ["Draw the food", "From the other window", "Made while away"], rows()

            # ---------------- the tribe says no: it stays here, and can be added later ----------------
            off(srv); pg.wait_for_function("!TribeClient.connected()", timeout=10000); pg.evaluate("TribeTasks.create('Not allowed yet')"); pg.wait_for_function("TribeClient.outbox().length === 1")
            srv = tribe_on(PORT + 1); api("/team/role", {"member": jid, "role": "spectator"}, maya, port=PORT + 1); off(srv); srv = tribe_on(); online(); sent()
            assert "Not allowed yet" not in tasks(); show("tasks"); pg.wait_for_selector("#view-tasks .aw-left"); assert "Only on this device: 1 task" in pg.inner_text("#view-tasks .aw-left")
            api("/team/role", {"member": jid, "role": "builder"}, maya); pg.reload(); online(); pg.wait_for_selector("#view-tasks .aw-left", state="attached"); show("tasks")
            assert pg.evaluate("document.querySelector('#view-tasks .aw-left').getBoundingClientRect().bottom < document.querySelector('#view-tasks h1').getBoundingClientRect().top"), "the line is the first thing on the Work board, also when that is opened later"
            pg.click('#view-tasks [data-aw="add"]'); sent()
            assert "Not allowed yet" in tasks(); pg.wait_for_selector("#view-tasks .aw-left", state="detached")

            # ---------------- a slow line: leave the page right after typing ----------------
            show("docs"); pg.evaluate("s => TribeDocs.open(s)", notes); pg.wait_for_function("TribeDocs.live && TribeDocs.live()", timeout=8000); pg.evaluate("TribeDocs.setMode('write')")
            pg.click("#doc-body"); pg.keyboard.press("Control+End"); pg.evaluate("window.__lag = 500"); pg.keyboard.type(", and every last word", delay=30)
            pg.evaluate("TribeDocs.shelf()"); pg.wait_for_timeout(2500); assert docs()["Notes"] == "Start, and every last word", docs()["Notes"]

            # ---------------- a dead line nobody has noticed yet, and the app is put away and never comes back ----------------
            pg.evaluate("window.__lag = 0"); pg.evaluate("s => TribeDocs.open(s)", notes); pg.wait_for_function("TribeDocs.live && TribeDocs.live()", timeout=8000); pg.evaluate("TribeDocs.setMode('write')")
            pg.click("#doc-body"); pg.keyboard.press("Control+End"); pg.evaluate("window.__lag = 1e6"); pg.keyboard.type(" and one more", delay=30)
            pg.evaluate("(Object.defineProperty(document, 'visibilityState', { get: () => 'hidden' }), document.dispatchEvent(new Event('visibilitychange')))"); pg.close()
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e))); pg.goto(WEB + "/?skipIntro=1"); online(); sent()
            assert docs()["Notes"] == "Start, and every last word and one more", docs()["Notes"]

            # ---------------- the tribe goes off in the middle of a page: a look at the chat and back, and then this one crashes ----------------
            costs = api("/docs", {"title": "Costs", "kind": "sheet", "body": "| Name | Amount |\n| --- | --- |\n| Sound | 3 |\n"}, maya)["doc"]["slug"]
            pg.wait_for_timeout(1500); show("docs"); pg.evaluate("s => TribeDocs.open(s)", costs); pg.wait_for_selector("td[data-r='1'][data-c='1']")
            pg.evaluate("s => TribeDocs.open(s)", notes); pg.wait_for_function("TribeDocs.live && TribeDocs.live()", timeout=8000); pg.evaluate("TribeDocs.setMode('write')")
            off(srv); pg.wait_for_function("!TribeClient.connected()", timeout=10000); pg.click("#doc-body"); pg.keyboard.press("Control+End"); pg.keyboard.type(", in the dark")
            here = lambda: pg.evaluate("document.querySelector('#doc-body').value"); whole = "Start, and every last word and one more, in the dark"
            show("chat"); show("docs"); assert here() == whole, "after a look at the chat: " + here()
            pg.evaluate("s => TribeDocs.open(s)", notes); pg.wait_for_timeout(1200); assert here() == whole, "tapped once more: " + here()
            try: pg.goto("chrome://crash", timeout=5000)
            except Exception: pass
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e))); pg.goto(WEB + "/?skipIntro=1"); pg.wait_for_function("window.TribeClient && TribeClient.state().stoodIn", timeout=20000)
            show("docs"); pg.evaluate("s => TribeDocs.open(s)", notes); pg.wait_for_function("TribeDocs.current()"); assert here() == whole, "after a crash: " + here()
            assert pg.inner_text("#dl-save") == "Waits to send", pg.inner_text("#dl-save")

            # ---------------- it comes back while you type in a sheet ----------------
            pg.evaluate("s => TribeDocs.open(s)", costs); pg.click("td[data-r='1'][data-c='1']"); pg.keyboard.type("4"); srv = tribe_on(); online(); sent(); pg.wait_for_timeout(1500)
            pg.keyboard.type("2"); pg.keyboard.press("Enter"); pg.wait_for_timeout(1500); now = docs()
            assert now["Notes"] == whole and "| Sound | 42 |" in now["Costs"], (now["Notes"], now["Costs"])
            ctx.close(); b.close()
        assert not errors, errors
        print("e2e_away_work: passed")
    finally:
        if srv: srv.terminate()


if __name__ == "__main__":
    main()
