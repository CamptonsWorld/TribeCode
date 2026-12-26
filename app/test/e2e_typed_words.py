"""Words you are typing stay while friends and agents change the page (TribeUI.typed, docs/COPIES.md "Two people change the
same thing"). A page that follows the tribe draws itself again whenever something happens: half a friend's ID, half a search,
half a question for the Secretary or half a GitHub token was gone then, and your cursor with it.

In every place below: half a word goes into each field, a friend and an agent do all they can do, and every word, the field you
are in and your cursor are still there. The word is finished, you click somewhere else, all of it happens again: it is still
there. No page errors.
Usage: python app/test/e2e_typed_words.py"""
import json, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 5520 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"
# everything a tribe can say to an open page, without the few that carry the thing itself (the friend below really does those)
SAYS = sorted({t for f in (ROOT / "server").glob("*.js") for t in re.findall(r"broadcast\w*\(\s*\{ ?type: '([a-z0-9-]+)'", f.read_text(encoding="utf8"))}
              - set("addresses approval beta-note bug chat chat-reload claims dev-reload doc doc-removed event-removed huddle milestones pin-view presence project project-removed proposal task task-removed tribe visual-removed wbd wbd-cursor wbd-reset cnv-cursor".split()))
PLACES = [
    ("Friends", "TribeMessages.open({ tab: 'friends' })", ["#mw-addi"]),
    ("Files", "TribeHub.open('docs')", ["#hub-dq"]),
    ("Your code", "TribeHub.open('repos')", ["#hc-q", "#su-gh-pat"]),
    ("Design Studio", "TribeHub.open('design')", ["#hd-q"]),
    ("the prompt list", "TribeApp.show('tasks'); TribeLanes.lane('prompt')", ["#ln-add-t", "#ln-add-x"]),
    ("the map of who works where", "TribeApp.show('coord'); TribeCoord.open('ownership')", ["#lane-area"]),
    ("the Secretary", "TribeSecretary.open()", ["#sy-q", "#sy-rq-q"]),
    ("an open task", "TribeApp.show('tasks'); setTimeout(() => TribeTasks.open(TASK), 400)", ["#tkd-label", "#tkd-sub"]),
    ("a review copy", "TribeReview.open(); setTimeout(() => document.querySelector('[data-rv=new]').click(), 500)", [".rv-new input"]),
]
errors = []


def api(path, method="GET", body=None, token=None):
    r = urllib.request.Request(BASE + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    with urllib.request.urlopen(r, timeout=30) as x: return json.loads(x.read() or b"{}")


def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-words-", dir="/tmp"))
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], stdout=open(tmp / "log", "w"), stderr=subprocess.STDOUT,
                           env={**os.environ, "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "NO_PROXY": "127.0.0.1,localhost", "HOME": str(tmp)})
    try:
        for _ in range(100):
            try: api("/health"); break
            except Exception: time.sleep(0.15)
        maya = api("/bootstrap", "POST", {"name": "Maya"})["token"]
        sam = api("/join", "POST", {"code": api("/invites", "POST", {}, maya)["invite"]["code"], "name": "Sam"})["token"]; agent = api("/agents", "POST", {"kind": "claude-code", "label": "Claude Code"}, sam)["token"]
        pid = api("/projects", token=maya)["current"]; task = api("/tasks", "POST", {"title": "Paint the door"}, maya)["task"]["id"]; api("/docs", "POST", {"title": "Rules", "body": "One\n\nTwo"}, maya)
        n = [0]

        def busy():   # what a friend and an agent do in a minute
            n[0] += 1; i = n[0]
            api("/chat/general/send", "POST", {"text": f"news {i}"}, sam); api("/tasks", "POST", {"title": f"Task {i}"}, sam); api("/tasks", "POST", {"title": f"Agent task {i}"}, agent)
            api(f"/tasks/{task}", "PATCH", {"title": f"Paint the door {i}", "status": ("doing", "review")[i % 2]}, sam); api("/docs", "POST", {"title": f"Page {i}", "body": "x"}, sam)
            api("/bugs", "POST", {"title": f"Bug {i}", "body": "x"}, sam); api("/me", "PATCH", {"status": f"busy {i}"}, sam); api("/chat/general/vote", "POST", {"pitch": {"title": f"Vote {i}", "body": "yes?"}}, sam)

        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"]); c = b.new_context(viewport={"width": 1440, "height": 900})
            c.add_init_script("{ const W = window.WebSocket; window.WebSocket = class extends W { constructor(...a) { super(...a); window.__line = this; } }; }")
            c.add_init_script(f"try {{ localStorage.setItem('tribecode.settings.v1', JSON.stringify({{ name: 'Maya', onboarded: true, tour: {{ done: true }}, server: {{ url: '{BASE}', token: '{maya}' }} }})); }} catch {{}}")
            pg = c.new_page(); pg.set_default_timeout(12000); pg.on("pageerror", lambda e: errors.append(str(e)))

            def storm(at):
                k = pg.evaluate("() => { window.__drawn = 0; new MutationObserver(l => { window.__drawn += l.length; }).observe(document.body, { subtree: true, childList: true }); return 1; }") and n[0]
                busy(); pg.evaluate("([types, project]) => types.forEach(type => window.__line.onmessage({ data: JSON.stringify({ type, project }) }))", [SAYS, pid]); pg.wait_for_function("k => TribeTasks.all().filter(t => /^(Agent task|Task) /.test(t.title)).length >= 2 * k || !TribeTasks.ready()", arg=k + 1); pg.wait_for_timeout(700)
                assert pg.evaluate("window.__drawn") > 0, f"{at}: nothing was drawn, so nothing is proven"

            def there(at, words, on):   # every field has its words; the one you are in still is the one, with the cursor at the end
                got = pg.evaluate("fields => fields.map(f => { const x = document.querySelector(f); return x ? x.value : null; })", list(words)); assert got == list(words.values()), f"{at}: your words are gone: {got}, not {list(words.values())}"
                if on: assert pg.evaluate("f => { const x = document.querySelector(f); return document.activeElement === x && x.selectionStart === x.value.length; }", on), f"{at}: your cursor left {on}: " + pg.evaluate("document.activeElement.outerHTML.slice(0, 120)")

            for at, way, fields in PLACES:
                pg.goto(BASE + "/?skipIntro=1"); pg.wait_for_function("window.TribeClient && TribeClient.connected() && TribeClient.state().me && TribeProjects.loaded() && window.TribeReview")
                pg.evaluate("way => { (0, eval)(way); }", way.replace("TASK", json.dumps(task))); words = {}
                for k, f in enumerate(fields): pg.wait_for_selector(f, state="visible"); pg.wait_for_timeout(250 if not k else 0); pg.click(f); pg.keyboard.type(f"words {k} half a wor"); words[f] = f"words {k} half a wor"
                last = fields[-1]; storm(at); there(at, words, last); pg.keyboard.type("d"); words[last] += "d"; there(at, words, last)
                pg.evaluate("document.activeElement.blur()"); storm(at); there(at + ", with the cursor elsewhere", words, None); print(f"ok - {at}: {len(fields)} field{'s' if len(fields) > 1 else ''}", flush=True)
            b.close()
        assert not errors, errors
        print("PASS typed words")
    finally:
        srv.terminate()


if __name__ == "__main__": main()
