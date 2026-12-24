"""The chat is there the moment TribeCode opens, and no message gets lost while it loads (app/ui/chatkeep.js, docs/COPIES.md).

- A message that arrives while a chat's list is still on its way stays on screen: in the main chat, a private chat, a channel
  and the Messages window. One that is deleted meanwhile doesn't come back.
- Opened again, the last messages are there before the tribe's list is, with the names and which are yours. Then the tribe's
  own list takes their place, with what was written since.
- With the tribe's computer off they stay. Each project shows its own; one that was never open here says so instead.
- What a device keeps: the last 60 messages of a main chat, never a private one or one that was deleted.
- Another sign-in on the same device sees nothing of it. When the tribe takes somebody out, what was kept goes.
No page errors.
Usage: python3 app/test/e2e_chat_at_once.py"""
import json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 7566 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
SRV, WEB = f"http://127.0.0.1:{PORT}", f"http://friend.test:{PORT}"
CHROME = "/usr/bin/google-chrome"
errors = []

# A list of messages is made by the tribe right away and reaches the page when the test says so, as on a slow line.
SLOW = """(() => {
  const ask = window.fetch, held = [], heard = []; window.__slow = sessionStorage.getItem('slow') || ''; window.__heard = heard;
  window.__waiting = () => held.length > 0; window.__arrive = () => { window.__slow = ''; sessionStorage.removeItem('slow'); held.splice(0).forEach(go => go()); };
  window.fetch = async (u, o) => {
    const r = await ask(u, o), path = new URL(String((u && u.url) || u), location.href).pathname;
    if (!window.__slow || path !== '/api/chat/' + window.__slow || (o && o.method && o.method !== 'GET')) return r;
    const body = await r.text(); await new Promise(go => held.push(go)); return new Response(body, { status: r.status, headers: { 'Content-Type': 'application/json' } });
  };
  const listen = () => { if (!window.TribeClient) return setTimeout(listen, 5); TribeClient.on('ws', m => { if (m.type === 'chat' || m.type === 'chat-update') heard.push(m.type + ' ' + m.message.id); }); }; listen();
})();"""
SAYS = "q => [...document.querySelectorAll(q)].filter(e => e.getClientRects().length).map(e => [e.querySelector('.nm') ? e.querySelector('.nm').firstChild.textContent : '', (e.querySelector('p') || e).innerText.trim().split('\\n')[0], e.classList.contains('mine')])"


def api(path, body=None, token=None, project=None, method=None):
    req = urllib.request.Request(SRV + "/api" + path, method=method or ("GET" if body is None else "POST"), data=None if body is None else json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {}), **({"X-Project": project} if project else {})})
    with urllib.request.urlopen(req, timeout=15) as r: return json.loads(r.read() or b"{}")


def signed_in(name, token): return json.dumps({"name": name, "onboarded": True, "theme": "dark", "server": {"url": WEB, "token": token}, "checklist": {"setup": True}, "tour": {"done": True}})


def main():
    tmp = tempfile.mkdtemp(prefix="chat-at-once-")
    env = {**os.environ, "HOME": tmp, "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_RELAY": "off", "NO_PROXY": "127.0.0.1,localhost"}
    srv = subprocess.Popen(["node", str(ROOT / "server/index.js"), "--port", str(PORT), "--dir", tmp + "/tribe", "--ollama", "http://localhost:9"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(100):
            try: api("/health"); break
            except Exception: time.sleep(0.15)
        maya = api("/bootstrap", {"name": "Maya", "tribe": "Lantern"})["token"]
        jen, sam = (api("/join", {"code": api("/invites", {}, maya)["invite"]["code"], "name": n}) for n in ("Jen", "Sam"))
        jen, jid, sam, sid = jen["token"], jen["member"]["id"], sam["token"], sam["member"]["id"]
        mid = next(m["id"] for m in api("/members", None, maya)["members"] if m["name"] == "Maya"); dm = "dm-" + "-".join(sorted([mid, jid]))
        lantern = api("/projects", None, maya)["projects"][0]["id"]; snake, bakery = (api("/projects", {"name": n}, maya)["project"]["id"] for n in ("Snake", "Bakery"))
        news = api("/channels", {"name": "news"}, maya, lantern)["channel"]["id"]
        say = lambda text, who=maya, ch="general", project=lantern: api(f"/chat/{ch}/send", {"text": text}, who, project)["message"]
        for ch in ("general", dm, news): say("first", ch=ch)
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME if Path(CHROME).exists() else None, args=["--no-proxy-server", "--host-resolver-rules=MAP friend.test 127.0.0.1", f"--unsafely-treat-insecure-origin-as-secure={WEB}"])
            ctx = b.new_context(viewport={"width": 1280, "height": 820}); ctx.add_init_script(SLOW)
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
            def opened(name="Jen", token=jen, slow=""):
                pg.goto(WEB + "/manifest.webmanifest")   # the tribe's address without the app: who is signed in here, and is the line slow
                pg.evaluate("([me, slow]) => { localStorage.setItem('tribecode.settings.v1', me); localStorage.setItem('tribecode.intro.v1', 'seen'); sessionStorage.setItem('slow', slow); }", [signed_in(name, token), slow])
                pg.goto(WEB + "/?skipIntro=1"); pg.wait_for_function("window.TribeClient && TribeClient.connected()", timeout=20000); pg.evaluate("TribeApp.view() !== 'chat' && TribeApp.show('chat')")
                if slow: pg.wait_for_function("window.__waiting()", timeout=15000)
            says = lambda q="#chat-list .msg:not(.sys)": [(n, t, own) for n, t, own in pg.evaluate(SAYS, q)]
            texts = lambda q="#chat-list .msg:not(.sys)": [t for _, t, _ in says(q)]
            opened(); pg.wait_for_function("document.querySelector('#chat-list .msg.dx') && !document.querySelector('#chat-list.from-cache')")

            # ---------------- a message that arrives while a list is on its way ----------------
            def meanwhile(what, ch, open_it, q):
                pg.evaluate("ch => { window.__slow = ch; }", ch); pg.evaluate(open_it); pg.wait_for_function("window.__waiting()", timeout=15000)
                new = say("meanwhile", ch=ch); gone = say("taken back", ch=ch); api(f"/chat/{ch}/msg/{gone['id']}", None, maya, lantern, "DELETE")
                pg.wait_for_function("ids => window.__heard.includes('chat ' + ids[0]) && window.__heard.includes('chat-update ' + ids[1])", arg=[new["id"], gone["id"]], timeout=10000)
                pg.evaluate("window.__arrive()"); pg.wait_for_timeout(400)
                got = texts(q); assert got[:2] == ["first", "meanwhile"] and "taken back" not in got, f"{what}: {got}"
            meanwhile("the main chat", "general", "void TribeApp.reloadChat()", "#chat-list .msg:not(.sys)")
            meanwhile("a private chat", dm, f"void TribeDM.open('{mid}')", "#dm-list .msg"); pg.evaluate("TribeDM.back()")
            meanwhile("a channel", news, f"void TribeDM.openChannel('{news}')", "#dm-list .msg"); pg.evaluate("TribeDM.back()")

            # ---------------- opened again: the last messages are there before the tribe's list is ----------------
            say("Can it have two players?", jen); pg.wait_for_function("document.querySelector('#chat-list').innerText.includes('two players')")
            last = says(); pg.goto(WEB + "/manifest.webmanifest"); say("I like that"); opened(slow="general")
            now = says(); assert now == last and ("Maya", "first", False) in now and ("Jen", "Can it have two players?", True) in now, f"the last messages, names and all: {now}"
            assert pg.locator("#chat-list.from-cache").count() == 1, "faded, until the tribe's own list is there"
            pg.evaluate("window.__arrive()"); pg.wait_for_function("document.querySelector('#chat-list').innerText.includes('I like that') && !document.querySelector('#chat-list.from-cache')", timeout=8000)

            # ---------------- what a device keeps ----------------
            kept = lambda: pg.evaluate("Object.entries(localStorage).filter(([k]) => k.startsWith('tribecode.chatcache:')).map(([k, v]) => v).join('\\n')")
            say("only for you, Jen", ch=dm); oops = say("oops"); pg.wait_for_function("document.querySelector('#chat-list').innerText.includes('oops')")
            api(f"/chat/general/msg/{oops['id']}", None, maya, lantern, "DELETE"); pg.wait_for_function("!document.querySelector('#chat-list').innerText.includes('oops')")
            assert "I like that" in kept() and "only for you" not in kept() and "oops" not in kept(), kept()
            for i in range(70): say(f"line {i}", project=snake)
            pg.evaluate(f"void TribeProjects.switchTo('{snake}', 'chat')"); pg.wait_for_function("document.querySelector('#chat-list').innerText.includes('line 69')", timeout=10000)
            assert pg.evaluate(f"JSON.parse(localStorage.getItem('tribecode.chatcache:' + TribeClient.base() + ':{snake}')).messages.length") == 60, "the last 60"

            # ---------------- another sign-in on the same device ----------------
            pg.evaluate(f"void TribeProjects.switchTo('{lantern}', 'chat')"); pg.wait_for_function("document.querySelector('#chat-list').innerText.includes('I like that')", timeout=10000)
            opened("Sam", sam, slow="general"); assert pg.locator("#chat-list .msg").count() == 0, "somebody else's sign-in sees nothing of what was kept"
            pg.evaluate("window.__arrive()"); pg.wait_for_function("document.querySelector('#chat-list').innerText.includes('I like that')", timeout=8000); assert "I like that" in kept()
            pg.goto(WEB + "/manifest.webmanifest"); api("/team/remove", {"member": sid}, maya); pg.goto(WEB + "/?skipIntro=1")   # taken out while the page was closed
            pg.wait_for_selector("#so-note", timeout=20000); assert pg.locator("#chat-list .msg").count() == 0, "no longer in the tribe: what was kept goes"
            assert "line 69" in kept() and "I like that" not in kept(), "and only what was theirs"

            # ---------------- the tribe's computer is off ----------------
            opened(); pg.wait_for_function("document.querySelector('#chat-list .msg.dx') && !document.querySelector('#chat-list.from-cache')", timeout=20000)
            pg.evaluate("navigator.serviceWorker.ready"); pg.wait_for_timeout(4500); last = says()   # the offline worker has what it needs to open the app
            srv.terminate(); srv.wait(); pg.reload(); pg.wait_for_selector("#chat-offline", timeout=20000)
            assert says() == last and "I like that" in texts(), f"the tribe's computer is off, the last messages stay: {says()}"
            pg.evaluate(f"void TribeProjects.switchTo('{snake}', 'chat')"); pg.wait_for_function("document.querySelector('#chat-list').innerText.includes('line 69')", timeout=8000)
            assert texts()[-1] == "line 69" and "I like that" not in texts(), "each project shows its own"
            pg.evaluate(f"void TribeProjects.switchTo('{bakery}', 'chat')"); pg.wait_for_function("document.querySelector('#chat-list').innerText.includes('Earlier messages show when your tribe is back')", timeout=8000)
            assert texts() == [], "a project that was never open here borrows no messages"
            ctx.close(); b.close()
        assert not errors, errors
        print("e2e_chat_at_once: passed")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
