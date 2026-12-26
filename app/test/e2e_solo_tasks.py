"""A task in a tribe that lives in your browser: the first tribe everybody has (app/ui/offline.js, app/ui/taskcore.js).

It took a task's title, text and place, and nothing else: the kind and the date you gave it as you added it were gone, a step
you wrote on its checklist vanished with the Enter key, and so did a label.
1. Added with a kind and a date; opened; two steps, one ticked; a label; who does it. All of it stays, also after a reload.
2. "Take it": it is yours and in progress. "Hand back": it is open again.
3. Deleted by mistake: Undo brings back all of it.
4. A saved copy, opened in another browser, has all of it too. (Moving it to a tribe on a computer: e2e_move_all.py.)
Usage: python app/test/e2e_solo_tasks.py"""
import functools, json, os, threading, time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 5560 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"
errors = []


class Site(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def main():
    web = ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Site, directory=str(ROOT / "app" / "ui"))); threading.Thread(target=web.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])

        def browser():
            c = b.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
            c.add_init_script("try { localStorage.setItem('tribecode.personalized', '1'); localStorage.setItem('tribecode.flint.tour', 'done'); localStorage.setItem('tribecode.firstrun.done', '1'); } catch (e) {}")
            pg = c.new_page(); pg.set_default_timeout(12000); pg.on("pageerror", lambda e: errors.append(str(e))); pg.goto(BASE + "/?skipIntro=1"); pg.wait_for_function("window.TribeOffline && window.TribeTasks && window.TribeCopy")
            pg.evaluate("TribeOffline.start('solo')"); pg.wait_for_function("TribeOffline.solo() && TribeClient.connected() && TribeProjects.loaded()"); return pg

        def until(pg, js, what, t=8):
            end = time.time() + t
            while time.time() < end:
                if pg.evaluate(js): return
                pg.wait_for_timeout(60)
            raise AssertionError(f"{what}: {js}")

        pg = browser(); pg.evaluate("TribeApp.show('tasks')")
        task = lambda p=pg, title="Paint the door": p.evaluate("title => { const t = TribeTasks.all().find(t => t.title === title); return t ? { type: t.type, due: t.due, doer: t.doer, labels: t.labels, steps: (t.subtasks || []).map(s => (s.done ? 'x ' : '') + s.t), body: t.body, status: t.status, mine: t.assignee === (TribeClient.state().me || {}).id, id: t.id } : null; }", title)

        # ---- 1: added, opened, filled in ----
        pg.click("#tk-add"); pg.click(".tk-top [data-type='design']"); pg.fill("#tk-add-due", "2027-01-05"); pg.fill("#tk-add", "Paint the door"); pg.press("#tk-add", "Enter")
        until(pg, "TribeTasks.all().some(t => t.title === 'Paint the door')", "it is on the board"); pg.wait_for_timeout(300); t = task(); assert (t["type"], t["due"]) == ("design", "2027-01-05"), f"its kind and its date stay: {t}"
        pg.evaluate("id => TribeTasks.open(id)", t["id"]); pg.click("#tkd-sub"); pg.keyboard.type("Sand it"); pg.keyboard.press("Enter"); pg.keyboard.type("Hang it back"); pg.keyboard.press("Enter")
        until(pg, "document.querySelectorAll('.tkd-subs li').length === 2", "both steps are on the page"); pg.check("[data-sub='0']"); pg.click("#tkd-label"); pg.keyboard.type("Outside"); pg.keyboard.press("Enter")
        until(pg, "document.querySelector('.tkd-labels .tk-lab')", "the label is on the page"); pg.fill("#tkd-notes", "Blue.") if pg.is_visible("#tkd-notes") else None; pg.click(".tkd-head .tkd-k"); pg.wait_for_timeout(300)
        want = {"type": "design", "due": "2027-01-05", "labels": ["outside"], "steps": ["x Sand it", "Hang it back"], "body": "Blue."}
        has = lambda t: {k: t.get(k) for k in want}; assert has(task()) == want, task()
        pg.reload(); pg.wait_for_function("window.TribeTasks && TribeClient.connected() && TribeProjects.loaded()"); pg.evaluate("TribeApp.show('tasks')"); until(pg, "TribeTasks.all().some(t => t.title === 'Paint the door')", "still there after a reload"); assert has(task()) == want, task()
        print("ok 1 - its kind, its date, its steps, its label and its text stay")

        # ---- 2: Take it ----
        pg.evaluate("id => TribeTasks.open(id)", task()["id"]); pg.click(".tkd-next [data-step='take']"); pg.click("[data-how='me']"); until(pg, "TribeTasks.all().some(t => t.title === 'Paint the door' && t.status === 'doing')", "taken: it is in progress"); t = task(); assert t["mine"] and has(t) == want, t
        assert pg.inner_text(".tk-row .tki-chip").strip() == "You · by hand" and not pg.is_visible("#tk-mode") and "saved on this device" in pg.inner_text("#tasks-sub"), "the card says how; and nothing here is about sharing work with others"
        pg.click(".tk-row [data-qa='handback']"); pg.fill("#tki-back [name='reason']", "No paint left"); pg.click("#tki-back [type='submit']"); until(pg, "TribeTasks.all().some(t => t.title === 'Paint the door' && t.status === 'backlog' && !t.assignee && t.handedBack.reason === 'No paint left')", "handed back: open again"); assert has(task()) == want, task()
        print("ok 2 - Take it: yours, in progress; and Hand back")

        # ---- 3: deleted and brought back ----
        pg.evaluate("id => TribeTasks.open(id)", task()["id"]); pg.click("[data-del]"); until(pg, "!TribeTasks.all().some(t => t.title === 'Paint the door')", "it is gone"); pg.get_by_text("Undo", exact=True).last.click(); until(pg, "TribeTasks.all().some(t => t.title === 'Paint the door' && (t.subtasks || []).length)", "it is back"); assert has(task()) == want, task()
        print("ok 3 - Undo brings back all of it")

        # ---- 4: a saved copy in another browser ----
        with pg.expect_download() as d: pg.evaluate("TribeCopy.saveFile()")
        text = Path(d.value.path()).read_text(encoding="utf8"); two = browser(); two.evaluate("text => { TribeCopy.open(new File([text], 'mine.tribe', { type: 'application/json' })); }", text)
        ask = two.locator("[data-ask='yes'], [data-tcp='open'], [data-tcp='bring']").first
        end = time.time() + 12
        while time.time() < end and not two.evaluate("Object.values(TribeOffline.state().tasks).some(l => l.some(t => t.title === 'Paint the door'))"):
            if ask.count() and ask.is_visible(): ask.click()
            two.wait_for_timeout(150)
        got = two.evaluate("(() => { const t = Object.values(TribeOffline.state().tasks).flat().find(t => t.title === 'Paint the door'); return t ? { type: t.type, due: t.due, labels: t.labels, steps: (t.subtasks || []).map(s => (s.done ? 'x ' : '') + s.t), body: t.body } : null; })()"); assert got == want, f"the copy has all of it: {got}"
        print("ok 4 - a saved copy has all of it"); b.close()
    web.shutdown(); assert not errors, errors
    print("PASS solo tasks")


if __name__ == "__main__": main()
