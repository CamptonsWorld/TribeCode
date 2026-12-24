"""Tidy projects (docs/TIDY-PROJECTS.md, USER-JOURNEY item 8).

In a tribe: Tidy up lists your projects with how busy each is, and Flint suggests the empty one; Archive takes a
project off the list and keeps everything, Undo and Bring back return it; a deleted project shows in Recently
deleted, its task does not leak into the first project, and Restore brings the task back; the last project stays;
a friend and an agent are refused; the project menu, the delete box, Ctrl K and Flint all lead there. Only in
this browser: the same archive, delete and restore. No sideways scroll and 44px buttons at 390px.

Usage: python app/test/e2e_tidy_projects.py
"""
import os; os.environ.setdefault("TRIBE_LOOK_STILL", "0")   # about what opens by itself (docs/BATCH-TESTING.md)
import functools, http.server, json, os, shutil, subprocess, sys, tempfile, threading, time, urllib.error, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 5661 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
SPORT = 5662 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
BASE = f"http://127.0.0.1:{PORT}"
STATIC = f"http://127.0.0.1:{SPORT}"


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def api(path, method="GET", body=None, token=None, project=None):
    h = {"Content-Type": "application/json"}
    if token: h["Authorization"] = "Bearer " + token
    if project: h["X-Project"] = project
    req = urllib.request.Request(BASE + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers=h)
    with urllib.request.urlopen(req, timeout=15) as r: return json.loads(r.read() or b"{}")


def refused(path, method, body, token):
    try: api(path, method, body, token=token)
    except urllib.error.HTTPError as e: return e.code
    return 200


def seed(ctx, name, token, url=BASE):
    ctx.add_init_script("try { if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify(%s)); } catch (e) {}"
                        % json.dumps({"name": name, "onboarded": True, "tour": {"done": True}, "server": {"url": url, "token": token}}))


def ready(pg):
    pg.goto(BASE + "/"); pg.wait_for_function("!!(window.TribeClient && TribeClient.connected() && window.TribeTidy && window.TribeProjects && TribeProjects.loaded() && document.body.dataset.view === 'chat')", timeout=30000)


def names(pg, sec):
    return pg.evaluate("s => [...document.querySelectorAll('#tidy-' + s + ' .tidy-row b')].map(b => b.textContent)", sec)


def listed(pg):
    return pg.evaluate("TribeProjects.list().map(p => p.name)")


def titles(token, project=None):
    return [t["title"] for t in api("/tasks", token=token, project=project)["tasks"]]


def ask(pg, q):
    before = pg.evaluate("TribeFlint.thread().length")
    pg.evaluate("q => TribeFlint.ask(q)", q)
    pg.wait_for_function("n => TribeFlint.thread().length >= n + 2 && TribeFlint.thread().slice(-1)[0].role !== 'me'", arg=before, timeout=20000)
    return pg.evaluate("TribeFlint.thread().slice(-1)[0]")


def main():
    tmp = Path(tempfile.mkdtemp(prefix="tidy-"))
    env = {**os.environ, "TRIBE_NO_DOWNLOAD": "1", "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_NO_REVEAL": "1"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"],
                           stdout=open(tmp / "server.log", "w"), stderr=subprocess.STDOUT, env=env)
    st = http.server.ThreadingHTTPServer(("127.0.0.1", SPORT), functools.partial(Quiet, directory=str(ROOT / "app" / "ui")))
    threading.Thread(target=st.serve_forever, daemon=True).start()
    errs = []
    try:
        for _ in range(80):
            try: urllib.request.urlopen(BASE + "/api/health", timeout=1); break
            except Exception: time.sleep(0.25)
        host = api("/bootstrap", "POST", {"name": "Camp"}); htok = host["token"]
        api("/tasks", "POST", {"title": "Plan the week"}, token=htok)
        game = api("/projects", "POST", {"name": "Game"}, token=htok)["project"]["id"]
        api("/tasks", "POST", {"title": "Only in Game"}, token=htok, project=game)
        api("/docs", "POST", {"title": "Game notes", "body": "Jump, then dash."}, token=htok, project=game)
        old = api("/projects", "POST", {"name": "Old idea"}, token=htok)["project"]["id"]
        # "Old idea" was made two days ago and nothing was ever put in it
        pj = tmp / "tribe" / ".tribe" / "projects.json"
        if not pj.exists(): pj = next((tmp / "tribe").rglob("projects.json"))
        data = json.loads(pj.read_text()); [x.update(created="2026-01-01T00:00:00.000Z") for x in data if x["id"] == old]; pj.write_text(json.dumps(data))
        srv.terminate(); srv.wait(timeout=10)
        srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"],
                               stdout=open(tmp / "server.log", "a"), stderr=subprocess.STDOUT, env=env)
        for _ in range(80):
            try: urllib.request.urlopen(BASE + "/api/health", timeout=1); break
            except Exception: time.sleep(0.25)

        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            ctx = b.new_context(viewport={"width": 1400, "height": 900}); seed(ctx, "Camp", htok)
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e))); ready(pg)

            # 1. the sheet: your projects with how busy each is, Flint suggests the empty one, nothing put away yet
            pg.evaluate("TribeTidy.open()"); pg.wait_for_selector("#tidy #tidy-yours")
            assert names(pg, "yours") == ["My Tribe", "Game", "Old idea"], names(pg, "yours")
            row = pg.inner_text("#tidy-yours [data-tidy-row='%s']" % game)
            assert "1 open task" in row and "1 doc" in row and "last touched today" in row, row
            assert names(pg, "flint") == ["Old idea"] and "Empty" in pg.inner_text("#tidy-flint"), pg.inner_text("#tidy")
            assert pg.locator("#tidy-none").count() == 1 and pg.locator("#tidy-archived, #tidy-deleted").count() == 0
            assert "drag a project" in pg.inner_text(".tidy-tip") and "right-click" in pg.inner_text(".tidy-tip")
            assert pg.get_attribute("#tidy", "role") == "dialog" and pg.get_attribute("#tidy", "aria-modal") == "true"

            # 2. archive Flint's suggestion: off the list, everything kept, and it sits under Archived with who and when
            pg.click("#tidy-flint [data-tidy='archive']"); pg.wait_for_selector("#tidy-archived")
            assert names(pg, "archived") == ["Old idea"] and "Archived today by Camp" in pg.inner_text("#tidy-archived"), pg.inner_text("#tidy-archived")
            assert listed(pg) == ["My Tribe", "Game"], listed(pg)
            assert pg.locator("#tidy-flint").count() == 0
            assert "Old idea is archived" in pg.inner_text("#toasts, .toast, body"), "the toast says it is kept"
            # Bring back
            pg.click("#tidy-archived [data-tidy='unarchive']"); pg.wait_for_function("TribeProjects.list().length === 3")
            pg.wait_for_selector("#tidy-archived", state="detached")
            # archive again through the API name the project menu uses, then Undo is the same call
            assert pg.evaluate("id => TribeTidy.archive(id)", old) is True
            pg.wait_for_function("TribeProjects.list().length === 2")

            # 3. delete Game: it is in Recently deleted, its task does not leak into the first project, Restore brings it back whole
            pg.keyboard.press("Escape"); pg.wait_for_selector("#tidy", state="detached")
            pg.evaluate("id => TribeShell.deleteProject(id)", game); pg.wait_for_selector("#ps-confirm")
            assert pg.locator("#ps-archive").count() == 1 and "Tidy up can restore it" in pg.inner_text("#invite-body")
            pg.fill("#ps-confirm", "Game"); pg.click("#ps-del-go"); pg.wait_for_function("TribeProjects.list().length === 1")
            assert titles(htok) == ["Plan the week"], "a deleted project's task must not show in the first project: %s" % titles(htok)
            assert [d["title"] for d in api("/docs", token=htok)["docs"]] == [], "nor its doc"
            pg.evaluate("TribeTidy.open()"); pg.wait_for_selector("#tidy-deleted")
            assert names(pg, "deleted") == ["Game"] and "Deleted today by Camp" in pg.inner_text("#tidy-deleted")
            # the last visible project stays: no Archive button, and the server says no
            assert pg.locator("#tidy-yours [data-tidy='archive']").count() == 0 and "only project" in pg.inner_text("#tidy-yours")
            first = api("/projects", token=htok)["projects"][0]["id"]
            assert refused("/projects/" + first, "PATCH", {"archived": True}, htok) == 409
            pg.click("#tidy-deleted [data-tidy='restore']"); pg.wait_for_function("TribeProjects.list().length === 2")
            pg.wait_for_selector("#tidy-deleted", state="detached")
            assert listed(pg) == ["My Tribe", "Game"], listed(pg)
            assert titles(htok, game) == ["Only in Game"] and [d["title"] for d in api("/docs", token=htok, project=game)["docs"]] == ["Game notes"], "restored whole"
            assert titles(htok) == ["Plan the week"]
            pg.keyboard.press("Escape"); pg.wait_for_selector("#tidy", state="detached")

            # 4. who may: a friend who did not make the project and an agent are refused, and see no deleted list
            code = api("/invites", "POST", {"maxUses": 1}, token=htok)["invite"]["code"]
            ftok = api("/join", "POST", {"code": code, "name": "Maya"})["token"]
            assert refused("/projects/" + game, "PATCH", {"archived": True}, ftok) in (403, 404)
            made = api("/invite-agent", "POST", {"kind": "claude"}, token=htok)
            assert refused("/projects/" + game, "PATCH", {"archived": True}, made["token"]) in (403, 404)
            api("/projects/" + game, "DELETE", {"confirm": "Game"}, token=htok)
            key = api("/projects/_shelf", token=htok)["deleted"][0]["key"]
            assert api("/projects/_shelf", token=ftok)["deleted"] == [] and refused("/projects/_shelf/restore", "POST", {"key": key}, ftok) == 403
            assert refused("/projects/_shelf/restore", "POST", {"key": key}, made["token"]) == 403
            assert refused("/projects/_shelf/restore", "POST", {"key": "nope-1"}, htok) == 404
            api("/projects/_shelf/restore", "POST", {"key": key}, token=htok)
            pg.wait_for_function("TribeProjects.list().length === 2")

            # 5. the ways in: Flint, the delete box's "Archive instead", Ctrl K
            m = ask(pg, "tidy up my projects"); assert "Tidy up" in m["text"], m
            pg.locator("#flint button, .flint-acts button", has_text="Tidy up").last.click(); pg.wait_for_selector("#tidy #tidy-yours")
            pg.keyboard.press("Escape"); pg.wait_for_selector("#tidy", state="detached")
            m = ask(pg, "i deleted a project by mistake"); assert "restored" in m["text"], m
            m = ask(pg, "archive this project"); assert "keeps everything" in m["text"], m
            assert pg.locator("#flint button, .flint-acts button", has_text="Archive this project").count() >= 1, "Flint offers the button; a person presses it"
            assert pg.evaluate("TribeProjects.list().length") == 2, "Flint archives nothing by itself"
            assert pg.evaluate("(window.TribePaletteActions || []).flatMap(f => f()).some(a => a.label === 'Tidy up projects')")
            pg.evaluate("id => TribeShell.deleteProject(id)", game); pg.wait_for_selector("#ps-archive"); pg.click("#ps-archive")
            pg.wait_for_function("TribeProjects.list().length === 1")
            assert [x["name"] for x in api("/projects/_shelf", token=htok)["archived"]] == ["Old idea", "Game"] or sorted(x["name"] for x in api("/projects/_shelf", token=htok)["archived"]) == ["Game", "Old idea"]
            assert titles(htok, game) == ["Only in Game"], "an archived project keeps its tasks"
            ctx.close()

            # 6. a phone: a bottom sheet, 44px buttons, no sideways scroll
            ph = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True); seed(ph, "Camp", htok)
            pp = ph.new_page(); pp.on("pageerror", lambda e: errs.append(str(e))); ready(pp)
            pp.evaluate("TribeTidy.open()"); pp.wait_for_selector("#tidy.sheet #tidy-archived")
            assert pp.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "no sideways scroll at 390px"
            small = pp.evaluate("[...document.querySelectorAll('#tidy .btn')].filter(b => b.getBoundingClientRect().height < 44).map(b => b.textContent)")
            assert not small, "44px targets: %s" % small
            assert "press and hold" in pp.inner_text(".tidy-tip")
            pp.click("#tidy-archived [data-tidy-row='%s'] [data-tidy='unarchive']" % game); pp.wait_for_function("TribeProjects.list().length === 2")
            ph.close()

            # 7. only in this browser: the same archive, delete and restore
            sc = b.new_context(viewport={"width": 1280, "height": 860}); sp = sc.new_page(); sp.on("pageerror", lambda e: errs.append(str(e)))
            sp.goto(STATIC + "/index.html"); sp.wait_for_function("!!(window.TribeOffline && window.TribeTidy)", timeout=30000)
            sp.evaluate("TribeOffline.start('solo')"); sp.wait_for_function("!!(window.TribeProjects && TribeProjects.list().length === 1)", timeout=20000)
            sid = sp.evaluate("TribeClient.api('/projects', { method: 'POST', body: { name: 'Side quest' } }).then(r => r.project.id)")
            sp.evaluate("id => TribeClient.api('/tasks?project=' + id, { method: 'POST', body: { title: 'Find the key' } }).catch(() => null)", sid)
            sp.wait_for_function("TribeProjects.list().length === 2")
            sp.evaluate("TribeTidy.open()"); sp.wait_for_selector("#tidy #tidy-yours")
            assert sp.locator("#tidy-yours [data-tidy='archive']").count() == 1, "the first browser project stays; the other can be archived"
            sp.click("#tidy-yours [data-tidy='archive']"); sp.wait_for_selector("#tidy-archived")
            assert sp.evaluate("TribeProjects.list().length") == 1
            sp.click("#tidy-archived [data-tidy='unarchive']"); sp.wait_for_function("TribeProjects.list().length === 2")
            sp.evaluate("id => TribeClient.api('/projects/' + id, { method: 'DELETE', body: { confirm: 'Side quest' } })", sid)
            sp.wait_for_function("TribeProjects.list().length === 1"); sp.wait_for_selector("#tidy-deleted [data-tidy='restore']")
            sp.click("#tidy-deleted [data-tidy='restore']"); sp.wait_for_function("TribeProjects.list().length === 2")
            sc.close(); b.close()
        assert not errs, "page errors: %s" % errs[:3]
        print("e2e_tidy_projects: OK (the sheet, Flint's suggestion, archive and bring back, delete then restore whole, no leak into the first project, the last project stays, a friend and an agent refused, Flint and the delete box, a phone, only-in-this-browser)")
    finally:
        srv.terminate(); st.shutdown(); shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    try: main()
    except AssertionError as e:
        print("e2e_tidy_projects: FAIL:", e); sys.exit(1)
