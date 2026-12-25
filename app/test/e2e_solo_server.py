"""The tribe everybody starts with lives in the browser, and it does what a tribe on a computer does (app/ui/soloserver.js and
app/ui/both/*.js, docs/COPIES.md "A tribe in your browser").

Votes, search in the chat, reminders, meetings, bugs and most of the Work board used to answer "This needs the tribe online".
1. A vote typed in the chat: one tap decides it, a line says how it went, and the decision is on the Work board.
2. Search finds a message and jumps to it. A bug becomes a task, and is fixed when the task is done.
3. An idea you propose becomes a milestone with its tasks; ideas, prompts and what you saved from the chat are there after a reload.
4. @flint in the chat does what he is asked, and answers there.
5. The project's context file opens as text, and the Code page says where code lives.
6. The clock: a reminder, a message for later, the end of a vote and a meeting come once and on time, also with two tabs open.
7. In the evening in Phoenix, when London is in the next day already, today is today: for Flint, for a task and for a reminder.
Usage: python app/test/e2e_solo_server.py"""
import functools, os, threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright
from e2e_solo_tabs import API, SKIP, UP, Site, until

ROOT = Path(__file__).resolve().parents[2]
PORT = 5583 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"
SAY = "async t => { const n = TribeFlint.thread().length; await TribeFlint.ask(t); for (let i = 0; i < 150; i++) { const l = TribeFlint.thread(), m = l[l.length - 1]; if (l.length > n + 1 && !m.streaming && m.text) return m.text; await new Promise(r => setTimeout(r, 60)); } return 'no answer'; }"
errors = []


def api(pg, path, method="GET", body=None):
    r = pg.evaluate(API, [path, method, body]); assert "error" not in r, (path, r); return r


def tab(c, solo=False):
    pg = c.new_page(); pg.set_default_timeout(12000); pg.on("pageerror", lambda e: errors.append(str(e))); pg.goto(BASE + "/?skipIntro=1"); pg.wait_for_function("window.TribeOffline && window.TribeTasks")
    if solo: pg.evaluate("TribeOffline.start('solo')")
    pg.wait_for_function(UP); return pg


chat = lambda pg: api(pg, "/chat/general?limit=200")["messages"]
soon = lambda pg, ms: pg.evaluate("ms => new Date(Date.now() + ms).toISOString()", ms)


def board(pg, lane, words):
    pg.evaluate("TribeApp.show('tasks')"); pg.click(f"#ln-chips [data-lane={lane}]"); until(pg, f"document.querySelector('#view-tasks, [data-view=tasks], main').innerText.includes({words!r})", f"{words} is on the Work board")


def daily(c):
    pg = tab(c, True)
    # 1
    pg.evaluate("TribeApp.show('chat')"); pg.fill("#chat-input", "/vote Blue or green? | Blue | Green"); pg.press("#chat-input", "Enter"); pg.click("#chat-list [data-vt-opt=o1]")
    until(pg, "document.querySelector('#chat-list').innerText.includes('1 Blue · 0 Green')", "a line says how the vote went"); board(pg, "decision", "Blue or green?")
    print("ok  1. a vote typed in the chat: one tap decides it, and the decision is on the Work board", flush=True)
    # 2
    for i in range(30): api(pg, "/chat/general", "POST", {"text": "the lantern needs a softer glow" if i == 3 else f"line {i}"})
    pg.evaluate("TribeMsgSearch.open({ q: 'lantern glow' })"); pg.click("#ms-view .ms-row"); pg.wait_for_selector("#chat-list .msg.ms-found:has-text('softer glow')")
    bug = api(pg, "/bugs", "POST", {"title": "The map closes by itself"})["bug"]["id"]; task = api(pg, f"/bugs/{bug}/task", "POST", {})["task"]["id"]; api(pg, f"/tasks/{task}", "PATCH", {"status": "done"})
    until(pg, f"(async () => (await TribeClient.api('/bugs')).bugs.find(b => b.id === '{bug}').status === 'resolved')()", "the bug is fixed when its task is done")
    print("ok  2. search finds a message and jumps to it; a bug is fixed when its task is done", flush=True)
    # 3
    api(pg, "/proposals", "POST", {"title": "A night market", "body": "- [ ] draw the stalls\n- [ ] light them"}); m = api(pg, "/milestones")["milestones"][0]; tasks = {t["id"]: t["title"] for t in api(pg, "/tasks")["tasks"]}
    assert m["title"] == "A night market" and [tasks[t] for t in m["tasks"]] == ["draw the stalls", "light them"], m
    api(pg, "/lanes/items", "POST", {"lane": "prompt", "title": "Paint like fog", "text": "soft edges"}); line = next(x for x in chat(pg) if "softer glow" in x["text"]); api(pg, "/lanes/save", "POST", {"channel": "general", "msgId": line["id"], "lane": "idea", "title": "Softer lantern"})
    pg.reload(); pg.wait_for_function(UP); board(pg, "prompt", "Paint like fog"); board(pg, "idea", "Softer lantern")
    print("ok  3. an idea becomes a milestone with its tasks, and the Work board is still there after a reload", flush=True)
    # 4
    api(pg, "/chat/general", "POST", {"text": "@flint add a task to draw the map"}); until(pg, "(async () => (await TribeClient.api('/chat/general')).messages.some(m => m.by === 'flint' && /draw the map/i.test(m.text)))()", "Flint answers in the chat", 12)
    assert "draw the map" in [t["title"].lower() for t in api(pg, "/tasks")["tasks"]]; print("ok  4. @flint in the chat does what he is asked", flush=True)
    # 5
    pg.evaluate("document.querySelector('#ctx-btn').click()"); until(pg, "document.querySelector('#ctx-body') && /Open tasks/.test(document.querySelector('#ctx-body h2:nth-of-type(2)')?.textContent) && document.querySelector('#ctx-body').innerText.includes('draw the stalls')", "the project's context file is drawn as text")
    pg.evaluate("document.querySelector('#ctx-btn').click()"); pg.evaluate("TribeApp.show('repo')"); pg.wait_for_selector("#view-repo[data-code=away] .repo-strip .nx-card", state="visible"); assert not pg.locator("#pj-repo-ws").is_visible()
    pg.evaluate("() => { TribeCoord.open(); }"); pg.wait_for_timeout(300); assert api(pg, "/coord/ownership") == {"owners": [], "lanes": [], "warnings": []} and api(pg, "/ai-changes")["changes"] == []
    print("ok  5. the context file is a file, and the Code page says where code lives", flush=True); c.close()


def clock(c):
    c.clock.install(time="2026-11-10T14:30:00Z"); one = tab(c, True); two = tab(c)
    api(one, "/sched/remind", "POST", {"at": soon(one, 120000), "text": "Stretch"}); api(one, "/sched", "POST", {"ch": "general", "at": soon(one, 180000), "text": "Good evening all"})
    api(one, "/chat/general/vote", "POST", {"question": "Pizza or pasta?", "options": ["Pizza", "Pasta"], "minutes": 5}); api(one, "/meetings", "POST", {"title": "Weekly", "start": soon(one, 14 * 60000), "duration": 30})
    inbox = lambda pg: [str(i.get("title")) + " " + str(i.get("body")) for i in api(pg, "/notify/inbox")["items"]]
    told = lambda pg, words: len([x for x in inbox(pg) if words in x]); said = lambda pg, words: len([m for m in chat(pg) if m["text"] == words])
    vote = lambda pg: next(m["vote"]["status"] for m in chat(pg) if m.get("vote"))
    def on(sec):
        c.clock.run_for(sec * 1000); one.wait_for_timeout(700)
    on(60); assert (told(one, "Stretch"), said(one, "Good evening all"), vote(one), told(one, "Weekly")) == (0, 0, "open", 0), "nothing comes early"
    on(75); assert (told(one, "Stretch"), said(one, "Good evening all")) == (1, 0), inbox(one)
    on(60); assert (told(one, "Stretch"), said(one, "Good evening all")) == (1, 1), chat(one)[-3:]
    on(120); assert vote(one) == "closed", "the vote ends at its time"
    ended = lambda pg: len([m for m in chat(pg) if not m.get("vote") and "Pizza or pasta" in m["text"]]); assert ended(one) == 1, chat(one)[-4:]
    on(300); on(60); assert (told(one, "Stretch"), said(one, "Good evening all"), told(one, "Weekly"), ended(one)) == (1, 1, 1, 1), inbox(one)
    assert inbox(two) == inbox(one) and [m["id"] for m in chat(two)] == [m["id"] for m in chat(one)], "both tabs have the same"
    print("ok  6. a reminder, a message for later, a vote's end and a meeting come once and on time, with two tabs open", flush=True); c.close()


def evening(c):
    c.clock.install(time="2026-11-11T02:30:00Z")   # Tuesday the 10th, half past seven in the evening
    pg = tab(c, True); assert pg.evaluate("TribeUI.today()") == "2026-11-10"
    pg.evaluate(SAY, "add a task to buy cups today"); assert [t["due"] for t in api(pg, "/tasks")["tasks"] if t["title"].lower() == "buy cups"] == ["2026-11-10"], api(pg, "/tasks")
    say = pg.evaluate(SAY, "what's due today?"); assert "buy cups" in say.lower(), say
    say = pg.evaluate(SAY, "remind me tomorrow at 9 to call Mum"); r = api(pg, "/sched")["reminders"]; assert [(x["text"].lower(), x["at"]) for x in r] == [("call mum", "2026-11-11T16:00:00.000Z")], (say, r)
    api(pg, "/chat/general", "POST", {"text": "/decide No shadows"}); assert [d["id"][:10] for d in api(pg, "/lanes")["lanes"]["decisions"]] == ["2026-11-10"]
    print("ok  7. in the evening in Phoenix today is today", flush=True); c.close()


def main():
    web = ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Site, directory=str(ROOT / "app" / "ui"))); threading.Thread(target=web.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
        def browser(**k): c = b.new_context(viewport={"width": 1440, "height": 900}, **k); c.add_init_script(SKIP); return c
        daily(browser()); clock(browser()); evening(browser(timezone_id="America/Phoenix")); b.close()
    assert not errors, errors
    print("ALL SOLO SERVER CHECKS PASSED")


if __name__ == "__main__": main()
