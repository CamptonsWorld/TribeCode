"""The tribe that lives in your browser, the first one everybody has, never loses what you did (app/ui/solostore.js, offline.js).

It was open in two tabs, and the last tab to write wiped out what you had done in the other one. And once the browser's small
store was full, everything after that was gone at the next visit, without a word.
1. What you add in one tab is there in the other one by itself, and so are the words you type into a page both have open.
2. Both tabs write at the same time, forty times each: all of it is there, also after a reload.
3. Five million letters and a picture: all there after a new start, and the tribe goes on taking what you add.
4. No room anywhere: it says so, and "Save a copy" gives you a file.
5. A demo runs in front of it, or another tab has it open, and you start one more: the first one waits in Switch account.
Usage: python app/test/e2e_solo_tabs.py"""
import functools, os, threading, time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 5580 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"
UP = "window.TribeClient && TribeClient.connected() && window.TribeProjects && TribeProjects.loaded() && window.TribeTasks"
SKIP = "try { localStorage.setItem('tribecode.personalized', '1'); localStorage.setItem('tribecode.flint.tour', 'done'); localStorage.setItem('tribecode.firstrun.done', '1'); } catch (e) {}"
API = """async ([p, m, b]) => { const r = await fetch('/api' + p, { method: m, headers: { 'Content-Type': 'application/json' }, ...(b == null ? {} : { body: JSON.stringify(b) }) }); return r.json(); }"""
errors = []


class Site(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


api = lambda pg, path, method="GET", body=None: pg.evaluate(API, [path, method, body])
titles = lambda pg: sorted(t["title"] for t in api(pg, "/tasks")["tasks"])


def until(pg, js, what, t=8):
    end = time.time() + t
    while time.time() < end:
        try:
            if pg.evaluate(js): return
        except Exception as e:
            if "context was destroyed" not in str(e) and "navigat" not in str(e): raise
        pg.wait_for_timeout(60)
    raise AssertionError(f"{what}: {js}")


def tab(c, solo=False, query=""):
    pg = c.new_page(); pg.set_default_timeout(12000); pg.on("pageerror", lambda e: errors.append(str(e))); pg.goto(BASE + "/?skipIntro=1" + query); pg.wait_for_function("window.TribeOffline && window.TribeTasks")
    if solo: pg.evaluate("TribeOffline.start('solo')")
    pg.wait_for_function(UP); return pg


def main():
    web = ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Site, directory=str(ROOT / "app" / "ui"))); threading.Thread(target=web.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])

        def browser():
            c = b.new_context(viewport={"width": 1280, "height": 860}, accept_downloads=True); c.add_init_script(SKIP); return c

        # ---- 1: two tabs ----
        c = browser(); one = tab(c, True); two = tab(c); two.evaluate("TribeApp.show('tasks')"); one.evaluate("TribeApp.show('tasks')")
        one.click("#tk-add"); one.fill("#tk-add", "Written in the first tab"); one.press("#tk-add", "Enter")
        until(two, "document.body.innerText.includes('Written in the first tab')", "the other tab shows it by itself")
        two.click("#tk-add"); two.fill("#tk-add", "Written in the second tab"); two.press("#tk-add", "Enter")
        until(one, "document.body.innerText.includes('Written in the second tab')", "and the other way round")
        d = api(one, "/docs", "POST", {"title": "Plan", "body": "first line\n\nmiddle\n\nlast line"})["doc"]
        for pg in (one, two):
            pg.evaluate("TribeApp.show('docs')"); pg.wait_for_timeout(300); pg.evaluate("s => TribeDocs.open(s)", d["slug"]); until(pg, f"TribeDocs.current() && TribeDocs.current().slug === '{d['slug']}' && TribeDocs.live()", "the page is open"); pg.evaluate("TribeDocs.setMode('write')"); pg.wait_for_timeout(200)
        edit = lambda pg, at: pg.evaluate("at => { const t = document.querySelector('#doc-body'); t.focus(); const i = at === 'top' ? t.value.indexOf('first line') + 10 : t.value.length; t.setSelectionRange(i, i); }", at)
        edit(one, "top"); one.keyboard.type(" from one", delay=20); edit(two, "end"); two.keyboard.type(" from two", delay=20)
        for pg in (one, two): until(pg, "(v => v.includes('first line from one') && v.includes('last line from two'))(document.querySelector('#doc-body').value)", "both tabs have the words of both")
        one.wait_for_timeout(700); body = api(two, f"/docs/{d['slug']}")["doc"]["body"]; assert body == "first line from one\n\nmiddle\n\nlast line from two", repr(body)
        print("ok 1 - two tabs: what you do in one is in the other, also inside one page")

        # ---- 2: at the same time ----
        for pg, w in ((one, "one"), (two, "two")): pg.evaluate("""w => { window.__done = false; (async () => { for (let i = 0; i < 40; i++) { await fetch('/api/tasks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: `${w} ${i}` }) }); if (i % 7 === 0) await new Promise(r => setTimeout(r, Math.random() * 12)); } window.__done = true; })(); }""", w)
        for pg in (one, two): until(pg, "window.__done", "written", 20)
        want = sorted([f"{w} {i}" for w in ("one", "two") for i in range(40)] + ["Written in the first tab", "Written in the second tab"])
        until(one, "TribeTasks.all().length === 82", "all of it is in the first tab"); until(two, "TribeTasks.all().length === 82", "and in the second")
        assert titles(one) == want and titles(two) == want; one.close(); two.reload(); two.wait_for_function(UP); assert titles(two) == want, ("after a reload", len(titles(two))); c.close()
        print("ok 2 - both tabs at the same time, 40 things each: nothing is lost")

        # ---- 3: more than the browser's small store holds ----
        c = browser(); pg = tab(c, True); text = "word " * 79000
        f = pg.evaluate("""async () => { const u = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), c => c.charCodeAt(0)); return (await (await fetch('/api/uploads', { method: 'POST', headers: { 'Content-Type': 'image/png', 'X-File-Name': 'cat.png' }, body: new Blob([u], { type: 'image/png' }) })).json()).file; }""")
        for i in range(16): api(pg, "/docs", "POST", {"title": f"Long {i}", "body": f"{i} {text}"})
        api(pg, "/tasks", "POST", {"title": "Written when it is full"}); pg.wait_for_timeout(500); pg.reload(); pg.wait_for_function(UP)
        assert titles(pg) == ["Written when it is full"]; docs = api(pg, "/docs")["docs"]; assert len(docs) == 16, len(docs)
        for i in (0, 9, 15): assert api(pg, f"/docs/long-{i}")["doc"]["body"].strip() == f"{i} {text}".strip(), f"page {i} has all its words"
        assert pg.evaluate("async id => (await (await fetch('/api/uploads/' + id + '/raw')).blob()).size", f["id"]) == 70 and not pg.locator("#od-full").count()
        assert pg.evaluate("localStorage.getItem('tribecode.offlineDemo.v1').length") < 3_100_000
        print("ok 3 - six million letters and a picture are all there after a new start")

        # ---- 4: no room anywhere ----
        c.close(); c = browser(); c.add_init_script("IDBFactory.prototype.open = () => { throw new Error('no big store') };"); pg = tab(c, True)
        for i in range(16): api(pg, "/docs", "POST", {"title": f"Long {i}", "body": f"{i} {text}"})
        pg.wait_for_selector("#od-full"); assert "no room left" in pg.inner_text("#od-full")
        with pg.expect_download() as got: pg.click("#od-full [data-full]")
        assert got.value.suggested_filename.endswith(".tribe"); assert len(api(pg, "/docs")["docs"]) == 16; c.close()
        print("ok 4 - no room anywhere: it says so, and saves a copy")

        # ---- 5: one more tribe ----
        c = browser(); pg = tab(c, True); api(pg, "/tasks", "POST", {"title": "In my first tribe"}); demo = tab(c, query="&demo=showcase"); until(demo, "TribeOffline.ephemeral()", "a demo in the second tab")
        demo.evaluate("TribeOffline.start('solo', { name: 'Second game' })"); until(demo, "window.TribeOffline && TribeOffline.solo() && " + UP + " && TribeProjects.list()[0].name === 'Second game'", "one more of my own")
        waits = demo.evaluate("TribeOffline.aside().map(d => d.projects[0].tasks)"); assert waits == [1], f"the first tribe waits, with its task: {waits}"
        until(pg, "window.TribeProjects && TribeProjects.loaded() && (TribeProjects.list()[0] || {}).name === 'Second game'", "the first tab shows the tribe that is open now", 15)
        demo.evaluate("TribeOffline.open(TribeOffline.aside()[0].id)"); demo.reload(); demo.wait_for_function(UP); assert titles(demo) == ["In my first tribe"]
        print("ok 5 - one more tribe, from a demo or with the first one open in another tab: both stay"); b.close()
    assert not errors, errors
    print("ALL SOLO TABS CHECKS PASSED")


if __name__ == "__main__": main()
