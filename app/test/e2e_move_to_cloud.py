"""Move it to the cloud (app/ui/tribecopy.js move, docs/SCAN-FIXES.md section 2). A tribe that runs on a computer moves
with one button: a new cloud tribe, every project in it with its code, picture, designs, docs, tasks and chat, then the
old place shows everyone the new address. Runs against two real servers and a stand-in for start.tribecode.org.
  - every Free cloud button of a running tribe opens this sheet, and none of them makes an empty tribe
  - only the host can move it; a friend can save a copy or start a cloud tribe of their own
  - a private key in the folder stays, and the sheet names it
  - it stops half way (the new place refuses the second project), the page is reloaded, and it goes on in the same new
    tribe with nothing twice
  - more than one request can hold: 320 tasks and 70 docs arrive whole
  - bugs with their pictures, decisions, your reminders and archived projects come along; a friend's task says it was theirs
  - a friend who is there sees the new address by itself, joins with it, and the host can take the notice down
  - 390 px
Usage: python app/test/e2e_move_to_cloud.py [--shots]   (--shots writes docs/screenshots/cloud-move*.png)
"""
import base64, http.server, json, os, subprocess, sys, tempfile, threading, time, urllib.error, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OFF = int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
A = f"http://localhost:{6340 + OFF}"                # the tribe on Camp's computer
BPORT = 6341 + OFF; B = f"http://127.0.0.1:{BPORT}"   # the tribe TribeCode Cloud makes
FARM = f"http://127.0.0.1:{6342 + OFF}"             # a stand-in for start.tribecode.org (server/farm.js /api/create)
HOME = "lantern-crew.tribecode.org"
SHOTS = "--shots" in sys.argv
SHOT_DIR = ROOT / "docs" / "screenshots"
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")
SECRET = "-----BEGIN PRIVATE KEY----- lantern"


def api(base, path, method="GET", body=None, token=None, project=None, raw=False):
    req = urllib.request.Request(base + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {}), **({"X-Project": project} if project else {})})
    try:
        with urllib.request.urlopen(req, timeout=30) as r: d = r.read(); return d if raw else json.loads(d or b"{}")
    except urllib.error.HTTPError as e: return {"status": e.code, **json.loads(e.read() or b"{}")}


class Farm(http.server.BaseHTTPRequestHandler):
    """Answers like the farm: makes the tribe (on B), hands back its sign-in link."""
    seen = []
    def log_message(self, *a): pass
    def _send(self, status, o=None):
        self.send_response(status)
        for k, v in (("Access-Control-Allow-Origin", "*"), ("Access-Control-Allow-Headers", "Content-Type"), ("Access-Control-Allow-Methods", "GET, POST, OPTIONS"), ("Content-Type", "application/json")): self.send_header(k, v)
        self.end_headers()
        if o is not None: self.wfile.write(json.dumps(o).encode())
    def do_OPTIONS(self): self._send(204)
    def do_POST(self):
        b = json.loads(self.rfile.read(int(self.headers.get("content-length") or 0)) or b"{}"); Farm.seen.append(b)
        if len(Farm.seen) > 1: return self._send(409, {"error": "lantern-crew.tribecode.org is taken. Try another name.", "taken": True})
        boot = api(B, "/api/bootstrap", "POST", {"name": b["name"], "tribe": b["tribe"], "setupCode": "lamp"})
        dev = api(B, "/api/device-link", "POST", {"label": "First device"}, boot["token"])
        self._send(200, {"name": "lantern-crew", "url": B, "share": f"https://tribecode.org/t/lantern-crew", "signin": B + dev["path"]})


def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-mv-", dir="/tmp")); errors = []
    env = {**os.environ, "HOME": str(tmp), "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_RELAY": "off", "NO_PROXY": "127.0.0.1,localhost"}
    def serve(base, d, e={}): return subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", base.rsplit(":", 1)[1], "--dir", str(tmp / d), "--ollama", "http://localhost:9"], stdout=open(tmp / (d + ".log"), "w"), stderr=subprocess.STDOUT, env={**env, **e})
    sa, sb = serve(A, "old"), serve(B, "new", {"TRIBE_CLOUD": "1", "TRIBE_FARM": "1", "TRIBE_PUBLIC_URL": "https://" + HOME, "TRIBE_SETUP_CODE": "lamp"})
    farm = http.server.ThreadingHTTPServer(("127.0.0.1", 6342 + OFF), Farm); threading.Thread(target=farm.serve_forever, daemon=True).start()
    try:
        for base in (A, B):
            for _ in range(100):
                try: api(base, "/api/health"); break
                except Exception: time.sleep(0.2)

        # ---------- the tribe on Camp's computer: a game with a picture and a private key, a full board, a website, a friend ----------
        camp = api(A, "/api/bootstrap", "POST", {"name": "Camp", "tribe": "Lantern Crew"})["token"]
        api(A, "/api/import/solo", "POST", {"draftId": "seed-lantern", "tribe": {"name": "Lantern Crew"}, "projects": [
            {"name": "Lantern Run", "emoji": "🏮", "vision": "Light the way home.", "tasks": [{"title": f"Lantern {i}", "status": "done" if i % 3 == 0 else "backlog"} for i in range(320)], "docs": [{"title": f"Level {i}", "body": f"Notes for level {i}"} for i in range(70)], "chat": []}]}, camp)
        run = api(A, "/api/projects", token=camp)["projects"][0]["id"]
        assert api(A, f"/api/projects/{run}/flint/build", "POST", {"ask": "", "starter": "snake", "name": "Lantern Run"}, camp, run).get("built")
        code = tmp / "old" / "workspaces" / run
        (code / "lantern.png").write_bytes(PNG); (code / "server.key").write_text(SECRET); (code / "notes.txt").write_text("written by hand\n")
        api(A, f"/api/projects/{run}", "PATCH", {"image": "data:image/png;base64," + base64.b64encode(PNG).decode()}, camp)
        api(A, f"/api/projects/{run}/site-config", "PUT", {"config": {"name": "Lantern Run", "tagline": "A night walk"}, "force": True}, camp, run)
        api(A, "/api/chat/general", "POST", {"text": "meet at the pier"}, camp, run)
        room = api(A, "/api/projects", "POST", {"name": "Map Room"}, camp)["project"]["id"]
        api(A, "/api/tasks", "POST", {"title": "Draw the harbour"}, camp, room)
        code_of = api(A, "/api/invites", "POST", {}, camp)["invite"]["code"]; maya = api(A, "/api/join", "POST", {"name": "Maya", "code": code_of})["token"]
        bug = api(A, "/api/bugs", "POST", {"title": "The lamp flickers"}, camp, run)["bug"]["id"]; api(A, f"/api/bugs/{bug}/attach", "POST", {"name": "lamp.png", "data": "data:image/png;base64," + base64.b64encode(PNG).decode()}, camp, run)
        api(A, "/api/chat/general", "POST", {"text": "/decide No shadows"}, camp, run); api(A, "/api/sched/remind", "POST", {"at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + 86400)), "text": "charge the lamp"}, camp, run)
        mid = api(A, "/api/me", token=maya)["member"]["id"]; api(A, f"/api/projects/{room}/members", "POST", {"member": mid}, camp); t = api(A, "/api/tasks", token=camp, project=room)["tasks"][0]["id"]; assert "status" not in api(A, f"/api/tasks/{t}", "PATCH", {"assignee": mid}, camp, room)
        cellar = api(A, "/api/projects", "POST", {"name": "Old Cellar"}, camp)["project"]["id"]; api(A, "/api/tasks", "POST", {"title": "find the key"}, camp, cellar); api(A, f"/api/projects/{cellar}", "PATCH", {"archived": True}, camp)

        for _ in range(60):   # the designer writes the website's files, and saves them, a moment after the change
            if (code / "site" / "index.html").exists() and (code / "TRIBE_CONTEXT.md").exists(): break
            time.sleep(0.25)
        # the copy with code is for the host alone, and the key is named, never sent
        assert api(A, f"/api/tribe/copy?one={run}&code=1", token=maya)["status"] == 403
        whole = api(A, f"/api/tribe/copy?one={run}&code=1", token=camp)["projects"][0]
        assert whole["code"]["left"] == ["server.key"] and SECRET not in json.dumps(whole) and "b64" in whole["code"]["files"]["lantern.png"], whole["code"]["left"]
        assert "code" not in api(A, f"/api/tribe/copy?one={run}", token=camp)["projects"][0], "a saved copy has no code in it"
        files = sorted(whole["code"]["files"]); assert {"index.html", "README.md", "lantern.png", "notes.txt", "site/index.html"} <= set(files), files

        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server", f"--host-resolver-rules=MAP {HOME} 127.0.0.1"])
            def page(tok, name, phone=False):
                cx = b.new_context(viewport={"width": 390, "height": 844} if phone else {"width": 1440, "height": 900}, is_mobile=phone, has_touch=phone, device_scale_factor=2 if SHOTS else 1)
                s = json.dumps({"name": name, "color": "#38C6B1", "onboarded": True, "server": {"url": A, "token": tok}, "hosting": False, "tour": {"done": True}})
                cx.add_init_script(f"try{{localStorage.setItem('tribecode.session.guide:'+location.origin,'1');if(location.origin==='{A}'){{localStorage.getItem('tribecode.settings.v1')||localStorage.setItem('tribecode.settings.v1',{json.dumps(s)});localStorage.setItem('tribecode.cloud.start','{FARM}')}}}}catch(e){{}}")
                pg = cx.new_page(); pg.set_default_timeout(20000)
                pg.on("pageerror", lambda e: errors.append(f"{name}: {e}")); pg.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append(f"{name}: {m.text}"))
                pg.goto(A + "/?skipIntro=1"); pg.wait_for_function("window.TribeCopy && TribeClient.connected()"); return pg
            cp = page(camp, "Camp")

            # ---------- 1. every Free cloud button leads here ----------
            def lands(what):
                cp.wait_for_selector("#tcp-move #tcm-go"); cp.keyboard.press("Escape"); cp.wait_for_selector("#tcp-move", state="detached")
                assert not Farm.seen, f"{what} made a tribe"
            cp.evaluate("TribeAgentsOffice.where()"); cp.wait_for_selector("#ao-where-sheet [data-ao-opt='cloud']")
            assert "Move it there" in cp.inner_text("#ao-where-sheet [data-ao-opt='cloud']") and cp.locator("#ao-where-sheet [data-ao-go='move']").count() == 0, "one button, not two"
            cp.click("#ao-where-sheet [data-ao-go='cloud']"); lands("Where your tribe runs")
            cp.evaluate("TribePhoneHost.cloud()"); lands("the phone chooser")
            cp.evaluate("TribeLocalSetup.choose('cloud')"); lands("Sharing and backup")
            print("ok  1. every Free cloud button of a running tribe opens Move it to the cloud")

            # ---------- 2. a friend can't move it ----------
            mp = page(maya, "Maya"); mp.evaluate("TribeCopy.move()"); mp.wait_for_selector("#tcm-who")
            assert "Camp runs this tribe" in mp.inner_text("#tcm-who") and mp.locator("#tcm-go").count() == 0
            mp.click("#tcp-move [data-tcp='m-own']"); mp.wait_for_selector("#ph-cloud #ph-cname"); assert "Start a tribe in the cloud" in mp.inner_text("#ph-cloud"); mp.keyboard.press("Escape")
            mp.wait_for_selector("#ph-cloud", state="detached"); assert mp.locator("#tcp-moved").count() == 0
            print("ok  2. a friend can save a copy or start their own, and not move the tribe")

            # ---------- 3. it stops half way, the page is reloaded, and it goes on where it stopped ----------
            stop = {"on": True}
            def second(route):   # the new place takes the first project and refuses the second
                if stop["on"] and "Map Room" in (route.request.post_data or ""): return route.fulfill(status=500, content_type="application/json", headers={"Access-Control-Allow-Origin": "*"}, body='{"error":"The disk is full there."}')
                route.continue_()
            cp.context.route(B + "/api/import/solo", second)
            cp.evaluate("TribeCopy.move()"); cp.wait_for_selector("#tcm-go"); text = cp.inner_text("#tcp-move")
            for w in ("code, designs, docs, tasks, chat, bugs, ideas and dates", "stay here", "Nothing here is deleted", "tribecode.org/t/lantern-crew"): assert w in text, f"the sheet says {w!r}: {text}"
            assert cp.input_value("#tcm-cname") == "Lantern Crew" and cp.locator("#tcp-move .btn.primary").count() == 1
            if SHOTS: time.sleep(0.4); cp.screenshot(path=str(SHOT_DIR / "cloud-move.png"))
            cp.click("#tcm-go"); cp.wait_for_selector("#tcm-err:not(.hidden)", timeout=60000)
            assert "disk is full" in cp.inner_text("#tcm-err") and cp.inner_text("#tcm-go") == "Try again" and len(Farm.seen) == 1, (cp.inner_text("#tcm-err"), Farm.seen)
            assert Farm.seen[0] == {"tribe": "Lantern Crew", "name": "Camp"}, Farm.seen
            assert not api(A, "/api/tribe/folder", token=camp)["movedTo"], "nobody is sent there before everything is"
            stop["on"] = False; cp.reload(); cp.wait_for_function("window.TribeCopy && TribeClient.connected()")
            cp.evaluate("TribeCopy.move()"); cp.click("#tcm-go"); cp.wait_for_selector("#tcm-link", timeout=60000)
            assert len(Farm.seen) == 1, "it went on with the tribe it had made"
            came = cp.inner_text("#tcm-came")
            for w in (f"{len(files)} files", "1 design", "70 docs", "320 tasks", "Stayed here: 1 file (server.key)", "Map Room"): assert w in came, f"the receipt says {w!r}: {came}"
            link = cp.input_value("#tcm-link"); assert link == "https://tribecode.org/t/lantern-crew", link   # the address the sheet showed
            if SHOTS: time.sleep(0.4); cp.screenshot(path=str(SHOT_DIR / "cloud-move-done.png"))
            print("ok  3. stopped half way and reloaded, it went on in the same new tribe:", " | ".join(came.split("\n")))

            # ---------- 4. what is there now, asked from the new tribe itself ----------
            tok = cp.evaluate(f"JSON.parse(localStorage.getItem('tribecode.moved:' + TribeClient.base())).token")
            there = api(B, "/api/projects", token=tok)["projects"]; assert [x["name"] for x in there] == ["Lantern Run", "Map Room"], [x["name"] for x in there]
            new = there[0]["id"]; assert there[0].get("image") and there[0].get("emoji") == "🏮", there[0]
            tasks = api(B, "/api/tasks", token=tok, project=new)["tasks"]; assert [t["title"] for t in tasks] == [f"Lantern {i}" for i in range(320)], "every task, in the board's order"
            assert sum(t["status"] == "done" for t in tasks) == 107
            docs = api(B, "/api/docs", token=tok, project=new); assert len(docs.get("docs") or docs) == 70
            assert "Light the way home." in json.dumps(api(B, "/api/vision", token=tok, project=new))
            chat = [m["text"] for m in api(B, "/api/chat/general", token=tok, project=new)["messages"]]
            assert chat.count("meet at the pier") == 1 and sum("started the tribe" in t for t in chat) == 1 and sum("70 docs and" in t for t in chat) == 1, chat   # Moved … 320 tasks, 70 docs and 4 messages
            assert (api(B, f"/api/projects/{new}/site-config", token=tok, project=new).get("config") or {}).get("tagline") == "A night walk"
            got = tmp / "new" / "workspaces" / new
            for f in files: assert (got / f).exists() and (f in ("TRIBE_CONTEXT.md", "AGENTS.md") or (got / f).read_bytes() == (code / f).read_bytes()), f"{f} is the same file"   # those two each tribe writes for itself
            assert not (got / "server.key").exists() and SECRET not in subprocess.run(["grep", "-r", SECRET, str(tmp / "new")], capture_output=True, text=True).stdout
            assert (code / "index.html").exists() and len(api(A, "/api/tasks", token=camp, project=run)["tasks"]) == 320, "nothing is deleted here"
            bugs = api(B, "/api/bugs", token=tok, project=new)["bugs"]; assert [(x["title"], [f["name"] for f in x.get("attachments") or []]) for x in bugs] == [("The lamp flickers", ["lamp.png"])] and api(B, f"/api/bugs/{bugs[0]['id']}/files/lamp.png", token=tok, project=new, raw=True) == PNG, bugs
            assert [d["title"] for d in api(B, "/api/lanes", token=tok, project=new)["lanes"]["decisions"]] == ["No shadows"] and [r["text"] for r in api(B, "/api/sched", token=tok, project=new)["reminders"]] == ["charge the lamp"]
            t = api(B, "/api/tasks", token=tok, project=there[1]["id"])["tasks"][0]; assert not t.get("assignee") and "Maya had this task." in t["body"], t
            old = api(B, "/api/projects/_shelf", token=tok)["archived"]; assert [x["name"] for x in old] == ["Old Cellar"] and [x["title"] for x in api(B, "/api/tasks", token=tok, project=old[0]["id"])["tasks"]] == ["find the key"], old
            print("ok  4. every file, 320 tasks, 70 docs, the website, the picture, the chat, a bug with its picture, a decision, a reminder and an archived project are there once; the key is not")

            # ---------- 5. a friend who is here sees where it went, and gets in with that address ----------
            mp.wait_for_selector("#tcp-moved"); assert mp.get_attribute("#tcp-moved a", "href") == link and mp.locator("#tcp-moved [data-tcp='untell']").count() == 0
            jc = b.new_context(); jp = jc.new_page(); jp.goto(f"http://{HOME}:{BPORT}/?door=1"); jp.wait_for_selector("text=Join Lantern Crew"); jc.close()   # where the relay sends that address

            # ---------- 6. the host opens it, signed in ----------
            cp.click("#tcm-go"); cp.wait_for_url(B + "/**", timeout=30000); cp.wait_for_function("window.TribeClient && TribeClient.connected()", timeout=30000)
            assert cp.evaluate("TribeClient.state().me.role") == "host"
            cp.goto(f"http://{HOME}:{BPORT}/?skipIntro=1"); cp.evaluate("t => localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Camp', onboarded: true, server: { url: '', token: t }, tour: { done: true } }))", tok); cp.reload()
            cp.wait_for_function("window.TribeCopy && TribeClient.connected() && TribeCopy.inCloud()"); cp.evaluate("TribeAgentsOffice.where()"); cp.wait_for_selector("#ao-where-sheet [data-ao-opt='cloud']")
            assert "Runs here now" in cp.inner_text("#ao-where-sheet [data-ao-opt='cloud']") and cp.evaluate("TribeCopy.move()") is None, "a cloud tribe isn't asked to move to the cloud"
            print("ok  5. a friend sees the new address and joins with it; the host opens it signed in, and it says Runs here now")

            # ---------- 7. the host takes the notice down ----------
            cp.goto(A + "/?skipIntro=1"); cp.wait_for_selector("#tcp-moved [data-tcp='untell']", timeout=20000)
            cp.click("#tcp-moved [data-tcp='untell']"); cp.wait_for_selector("#tcp-moved", state="detached"); mp.wait_for_selector("#tcp-moved", state="detached")
            assert not api(A, "/api/tribe/folder", token=maya)["movedTo"]
            print("ok  6. the host can take the notice down, and it goes for everyone")

            # ---------- 8. on a phone ----------
            ph = page(camp, "Camp", phone=True); ph.evaluate("TribeCopy.move()"); ph.wait_for_selector("#tcm-go"); time.sleep(0.5)
            for sel in ("#tcm-cname", "#tcm-go"):
                bb = ph.locator(sel).bounding_box(); assert bb and bb["height"] >= 36 and bb["x"] >= 0 and bb["x"] + bb["width"] <= 391, (sel, bb)
            assert not ph.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth + 1"), "no sideways scroll at 390 px"
            ph.click("#tcp-move [data-tcp='m-hand']"); ph.wait_for_selector("#tcp-hand .tcp-step"); assert ph.locator("#tcp-hand .tcp-step").count() == 4
            print("ok  7. fits a phone, with the steps for a server of your own one tap away")
            b.close()
        assert not errors, errors
        print("e2e_move_to_cloud: OK")
    finally:
        sa.terminate(); sb.terminate(); farm.shutdown()


if __name__ == "__main__":
    main()
