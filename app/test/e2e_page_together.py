"""Two people in one page while the tribe's computer goes off and on (app/ui/docs.js, coedit.js, awaywork.js; docs/COPIES.md).

- Both type without a pause while a line drops, the tribe starts again, and stays off for a while: every word is there, once,
  in its own line, for both of them.
- You typed with the tribe off, and somebody changed other lines meanwhile: both are in the page, and you just type on while
  that happens. The same line: both are kept, and what you type on goes into the tribe's page.
- A write from outside (another app, an AI helper) above and below: your words and your caret stay in their line.
- A window that can't join the others (no live session): the same, and nobody is asked to choose.
- You may only read now: what you wrote with the tribe off stays on this device as a page of its own.
No page errors.
Usage: python3 app/test/e2e_page_together.py"""
import json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 7586 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
WEB = f"http://friend.test:{PORT}"
CHROME = "/usr/bin/google-chrome"
errors = []


def main():
    tmp = tempfile.mkdtemp(prefix="page-together-"); srv = None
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
        slugs = {t: api("/docs", {"title": t, "body": "top\nJen:\nmiddle\nMaya:\nbottom"}, maya)["doc"]["slug"] for t in ("One", "Two", "Three", "Four", "Five")}
        body = lambda t: api("/docs/" + slugs[t], None, maya)["doc"]["body"]
        pages = lambda: {d["title"]: d["slug"] for d in api("/docs", None, maya)["docs"]}
        nums = lambda a, b: "".join(f" {i}" for i in range(a, b + 1))

        def meanwhile(title, change):   # Maya changes a page on another device, while nobody here can see the tribe
            s = tribe_on(PORT + 1); d = api("/docs/" + slugs[title], None, maya, port=PORT + 1)["doc"]
            api("/docs/" + slugs[title], {"body": change(d["body"]), "baseVersion": d["version"]}, maya, "PUT", port=PORT + 1); off(s)

        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME if Path(CHROME).exists() else None, args=["--no-proxy-server", "--host-resolver-rules=MAP friend.test 127.0.0.1", f"--unsafely-treat-insecure-origin-as-secure={WEB}"])

            def window(who, token):
                ctx = b.new_context(viewport={"width": 1280, "height": 820}); ctx.set_default_timeout(15000); pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(who + ": " + str(e)))
                pg.goto(WEB + "/manifest.webmanifest"); pg.evaluate("me => { localStorage.setItem('tribecode.settings.v1', me); localStorage.setItem('tribecode.intro.v1', 'seen'); localStorage.setItem('tribecode.session.guide:' + location.origin, '1'); }",
                                                                    json.dumps({"name": who, "onboarded": True, "theme": "dark", "server": {"url": WEB, "token": token}, "checklist": {"setup": True}, "tour": {"done": True}}))
                pg.goto(WEB + "/?skipIntro=1"); pg.wait_for_function("window.TribeClient && TribeClient.connected()", timeout=40000); return ctx, pg
            def open_(pg, title, live=True):   # the caret goes to the end of this person's line
                pg.evaluate("TribeApp.show('docs')"); pg.wait_for_timeout(500); pg.evaluate("s => TribeDocs.open(s)", slugs[title]); pg.wait_for_function("s => TribeDocs.current() && TribeDocs.current().slug === s", arg=slugs[title])
                if live: pg.wait_for_function("TribeDocs.live()")
                pg.evaluate("TribeDocs.setMode('write')"); pg.wait_for_timeout(300)
            def at_end_of(pg, line): pg.evaluate("l => { const ta = document.querySelector('#doc-body'), v = ta.value.split('\\n'), i = v.findIndex(x => x.startsWith(l)), at = v.slice(0, i + 1).join('\\n').length; ta.focus(); ta.setSelectionRange(at, at); }", line)
            text = lambda pg: pg.evaluate("document.querySelector('#doc-body').value")
            gone = lambda pg: pg.wait_for_function("!TribeClient.connected()", timeout=10000)
            def settled(pg): pg.wait_for_function("TribeClient.connected() && !TribeClient.outbox().length && !Object.keys(localStorage).some(k => k.startsWith('tribecode.unsent'))", timeout=40000)
            def comes_to(title, want, *windows):
                for _ in range(60):
                    if body(title) == want and all(text(w) == want for w in windows): return
                    time.sleep(0.25)
                raise AssertionError(f"wanted {want!r}\nthe tribe has {body(title)!r}\n" + "\n".join(f"on a screen: {text(w)!r}" for w in windows))

            c1, one = window("Jen", jen); c2, two = window("Maya", maya)
            one.wait_for_function("all => all.every(s => Object.keys(localStorage).some(k => k.startsWith('tribecode.copy:') && k.endsWith('/docs/' + s)))", arg=list(slugs.values()), timeout=30000)

            # ---------------- both type without a pause, whatever happens ----------------
            for pg, line in ((one, "Jen:"), (two, "Maya:")): open_(pg, "One"); at_end_of(pg, line)
            n = 0
            def both(k, pause=0.05):
                nonlocal n
                for _ in range(k): n += 1; one.keyboard.type(f" {n}"); two.keyboard.type(f" {n}"); time.sleep(pause)
            whole = lambda: f"top\nJen:{nums(1, n)}\nmiddle\nMaya:{nums(1, n)}\nbottom"
            both(10); c1.set_offline(True); one.evaluate("TribeClient.connect()"); both(20); c1.set_offline(False); one.evaluate("dispatchEvent(new Event('online'))"); both(10); comes_to("One", whole(), one, two)
            off(srv); srv = tribe_on(); both(30); comes_to("One", whole(), one, two)
            off(srv); gone(one); both(20); srv = tribe_on(); both(40); comes_to("One", whole(), one, two)

            # ---------------- a write from outside, above and below, while she types ----------------
            d = api("/docs/" + slugs["One"], None, maya)["doc"]; both(6); api("/docs/" + slugs["One"], {"body": d["body"].replace("top", "TOP\nnew").replace("bottom", "BOTTOM\nlast"), "baseVersion": d["version"]}, maya, "PUT"); both(6)
            comes_to("One", whole().replace("top", "TOP\nnew").replace("bottom", "BOTTOM\nlast"), one, two); assert set(pages()) == set(slugs), pages()

            # ---------------- typed with the tribe off, somebody changed other lines, and typing goes on while it comes back ----------------
            off(srv); gone(one); open_(one, "Two", live=False); at_end_of(one, "Jen:")
            for i in range(1, 21): one.keyboard.type(f" {i}"); time.sleep(0.03)
            one.wait_for_function("TribeClient.outbox().length === 1"); meanwhile("Two", lambda t: t.replace("top", "TOP").replace("Maya:", "Maya: hello").replace("bottom", "bottom\nlast")); srv = tribe_on()
            for i in range(21, 101): one.keyboard.type(f" {i}"); time.sleep(0.03)
            settled(one); comes_to("Two", f"TOP\nJen:{nums(1, 100)}\nmiddle\nMaya: hello\nbottom\nlast", one); assert set(pages()) == set(slugs), pages()

            # ---------------- the same with the page open all the time, and in the same line ----------------
            open_(one, "Three"); off(srv); gone(one); at_end_of(one, "Jen:"); one.keyboard.type(" mine"); meanwhile("Three", lambda t: t.replace("Jen:", "Jen: theirs")); srv = tribe_on(); settled(one)
            one.wait_for_function("TribeDocs.live() && document.querySelector('#doc-body').value.includes('theirs')"); one.keyboard.type(" and on"); comes_to("Three", "top\nJen: theirs and on\nmiddle\nMaya:\nbottom", one)
            now = pages(); assert set(now) == set(slugs) | {"Three (Jen’s version)"}, now; assert api("/docs/" + now["Three (Jen’s version)"], None, maya)["doc"]["body"] == "top\nJen: mine\nmiddle\nMaya:\nbottom"

            # ---------------- no live session ----------------
            one.evaluate("TribeDocs.setLive(false)"); open_(one, "Four", live=False); open_(two, "Four"); at_end_of(one, "Jen:"); at_end_of(two, "Maya:")
            for i in range(1, 41): one.keyboard.type(f" {i}"); two.keyboard.type(f" {i}"); time.sleep(0.12 if i % 10 else 1.2)   # with pauses: that is when it saves
            comes_to("Four", f"top\nJen:{nums(1, 40)}\nmiddle\nMaya:{nums(1, 40)}\nbottom", one, two); assert len(pages()) == 6, pages()
            one.evaluate("TribeDocs.setLive(true)"); one.wait_for_function("TribeDocs.live()")

            # ---------------- she may only read now ----------------
            open_(one, "Five"); off(srv); gone(one); at_end_of(one, "Jen:"); one.keyboard.type(" not lost")
            s = tribe_on(PORT + 1); api("/team/role", {"member": jid, "role": "spectator"}, maya, port=PORT + 1); off(s); srv = tribe_on(); one.reload(); one.wait_for_function("window.TribeClient && TribeClient.connected()", timeout=40000); settled(one)
            assert body("Five") == "top\nJen:\nmiddle\nMaya:\nbottom"; kept = one.evaluate("JSON.parse(localStorage.getItem('tribecode.localDocs') || '[]')"); assert [(k["title"], k["body"]) for k in kept] == [("Five (Jen’s version)", "top\nJen: not lost\nmiddle\nMaya:\nbottom")], kept
            one.evaluate("TribeApp.show('docs')"); one.wait_for_selector("#view-docs .aw-left"); assert "Only on this device: 1 page" in one.inner_text("#view-docs .aw-left")
            c1.close(); c2.close(); b.close()
        assert not errors, errors
        print("e2e_page_together: passed")
    finally:
        if srv: srv.terminate()


if __name__ == "__main__":
    main()
