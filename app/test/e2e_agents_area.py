"""The agents area (docs/AGENTS-AREA.md): one page per agent, what needs you always in sight, handing out several jobs
at once, and Changes you can approve, send back and undo.

Maya runs a tribe with three agents (one is Sam's). One change waits for an OK, one question waits too. On a computer
and on a phone: the strip says how many things need her, a row opens the agent's page in place, every link on it lands
somewhere, a pasted list is handed out by the rule, a change is approved, sent back with a note, and undone.
Screenshots: docs/screenshots/agents-area-1400.png, agents-area-page-1400.png, agents-area-390.png, agents-area-page-390.png.
Usage: python3 app/test/e2e_agents_area.py   (TRIBE_PORT_OFFSET to run beside other suites)
"""
import json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 7210 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"
SHOTS = ROOT / "docs" / "screenshots"
PID = ""


def call(path, token=None, body=None, method=None):
    h = {"Content-Type": "application/json", **({"X-Project": PID} if PID else {}), **({"Authorization": "Bearer " + token} if token else {})}
    req = urllib.request.Request(BASE + path, method=method or ("POST" if body is not None else "GET"), data=json.dumps(body).encode() if body is not None else None, headers=h)
    with urllib.request.urlopen(req, timeout=30) as r: return json.loads(r.read().decode() or "{}")


def tool(key, name, args=None): return call("/mcp", key, {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": name, "arguments": args or {}}})


def agent(token, kind):
    inv = call("/api/invite-agent", token, {"kind": kind, "preset": "own"})
    call("/mcp", inv["token"], {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-06-18"}})
    return inv["token"], [a for a in inv["agents"] if a.get("agentKind") == kind][0]["id"]


def until(fn, what, t=10):
    end = time.time() + t
    while time.time() < end:
        r = fn()
        if r: return r
        time.sleep(0.2)
    raise AssertionError("never happened: " + what)


def main():
    global PID
    tmp = Path(tempfile.mkdtemp(prefix="tribe-agarea-", dir="/tmp")); home = tmp / "home"; (home / "Game").mkdir(parents=True)
    (home / "Game" / "index.html").write_text("<h1>Game</h1>\n")
    env = {**os.environ, "HOME": str(home), "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_NO_REVEAL": "1", "TRIBE_CLAUDE_BIN": str(tmp / "none"), "TRIBE_LIVING_SQUASH_MS": "1", "NO_PROXY": "127.0.0.1,localhost"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], stdout=open(tmp / "server.log", "w"), stderr=subprocess.STDOUT, env=env)
    errors = []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(BASE + "/api/health"); break
            except Exception: time.sleep(0.1)
        host = call("/api/bootstrap", body={"name": "Maya"})["token"]
        PID = call("/api/projects", host, {"name": "Sky Garden"})["project"]["id"]
        call(f"/api/projects/{PID}/folder", host, {"path": "~/Game", "gitInit": True}, "PUT")
        code = call("/api/invites", host, {"hours": 5, "maxUses": 5, "role": "builder"})["invite"]["code"]
        sam = call("/api/join", None, {"code": code, "name": "Sam"})["token"]
        (ck, claude), (xk, cursor), (gk, codex) = agent(host, "claude"), agent(host, "cursor"), agent(sam, "codex")
        call(f"/api/projects/{PID}/versions", host, {})
        call("/api/tasks", host, {"title": "Rain that waters the plants"})
        call(f"/api/agents/fleet/{claude}/task", host, {"title": "Build the title screen"})
        tool(ck, "claim_file", {"path": "title.js"})
        tool(ck, "code_write", {"path": "title.js", "text": "title\n", "message": "Add the title screen"})
        call(f"/api/projects/{PID}/living", host, {"rule": "nobody"}, "PUT")
        tool(gk, "code_write", {"path": "rain.js", "text": "rain\n"})
        tool(gk, "request_approval", {"title": "Remove the old save format", "details": "Old saves are moved.", "risk": "high"})
        changes = lambda: call("/api/ai-changes", host)["changes"]
        until(lambda: len(changes()) == 2, "both changes")
        tasks = lambda: call("/api/tasks", host)["tasks"]
        seed = "try { localStorage.setItem('tribecode.settings.v1', JSON.stringify({name: 'Maya', onboarded: true, tour: {done: true}, server: {url: %s, token: %s}})) } catch (e) {}" % (json.dumps(BASE), json.dumps(host))
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])

            def page(**o):
                pg = b.new_context(**o).new_page(); pg.set_default_timeout(10000); pg.add_init_script(seed)
                pg.on("pageerror", lambda e: "sandboxed" not in str(e) and errors.append(str(e)))
                pg.goto(BASE + "/?skipIntro=1"); pg.wait_for_function("window.TribeClient && TribeClient.connected() && window.TribeCoord && window.TribeAgentView", timeout=20000)
                if pg.evaluate("TribeClient.project()") != PID: pg.evaluate("p => TribeProjects.switchTo(p)", PID)
                pg.wait_for_function("p => TribeClient.project() === p", arg=PID); pg.wait_for_timeout(700)
                pg.evaluate("TribeShell.go('agents')"); pg.wait_for_selector("#ao-lead", state="attached"); return pg

            def small(pg, sel):   # nothing you press is under 36px high
                return pg.evaluate("s => [...document.querySelectorAll(s)].filter(e => e.offsetParent && !e.classList.contains('linkish')).map(e => [e.innerText || e.getAttribute('aria-label'), Math.round(e.getBoundingClientRect().height)]).filter(x => x[1] < 36)", sel)
            text = lambda pg, sel: pg.inner_text(sel)
            row = lambda i: f"#fl-agents [data-fl-agent='{i}'] .fl-lhead"

            # ---------- a computer: what needs you, in place ----------
            pg = page(viewport={"width": 1400, "height": 900}); pg.wait_for_selector("#ao-work .ad-need")
            pg.wait_for_function("document.querySelectorAll('#ao-work .ad-need').length === 2")
            pg.wait_for_function("document.querySelector('#ao-work').innerText.includes('Wants to change rain.js')")   # a change its agent said nothing about is told by its file
            assert "Remove the old save format" in text(pg, "#ao-work"), text(pg, "#ao-work")
            assert "2" in text(pg, "#ofl-need-n"), "the tab counts them"
            lead = text(pg, "#ao-lead"); assert "1 agent working" in lead and "2 ready" in lead, lead   # connected is not the same as working
            assert not pg.locator("#ofl-now").is_visible(), "the list is on screen, so no strip"
            pg.click("#ofl-fold"); pg.wait_for_selector("#ofl-now:visible"); assert "2 things need you" in text(pg, "#ofl-now")
            pg.click("#ofl-now"); pg.wait_for_selector("#ao-work .ad-need:visible")
            SHOTS.mkdir(parents=True, exist_ok=True); pg.wait_for_timeout(500); pg.screenshot(path=str(SHOTS / "agents-area-1400.png"))

            # ---------- one page per agent ----------
            pg.click(row(claude)); pg.wait_for_selector("#ao-agent .agv #agv-made .agv-list")
            t = text(pg, "#ao-agent")
            for w in ("Claude", "Working", "Doing now", "title.js", "Up next", "Build the title screen", "What it changed", "Add the title screen", "Lately", "Talk", "About it"): assert w in t, (w, t)
            for w in ("code write", "merge", "commit", "repo", "sync", "undefined", "null"): assert w not in t.lower(), (w, t)
            assert pg.evaluate("document.activeElement.tagName") == "H2", "the page takes the focus, so a screen reader starts at its name"
            assert not small(pg, "#ao-agent button"), small(pg, "#ao-agent button")
            pg.wait_for_timeout(400); pg.screenshot(path=str(SHOTS / "agents-area-page-1400.png"))
            pg.fill("[data-agv-in='job']", "Add a start button"); pg.press("[data-agv-in='job']", "Enter")
            pg.wait_for_function("document.querySelectorAll('#agv-next .agv-q li').length === 2")
            assert pg.input_value("[data-agv-in='job']") == "", "the box is empty for the next one"
            job = [x for x in tasks() if x["title"] == "Add a start button"][0]; assert job["assignee"] == claude, job
            pg.fill("[data-agv-in='msg']", "half a sentence")   # typing survives a live repaint
            pg.click(f"#agv-next .agv-x[data-id='{job['id']}']"); pg.wait_for_function("document.querySelectorAll('#agv-next .agv-q li').length === 1")
            assert pg.input_value("[data-agv-in='msg']") == "half a sentence"
            assert not [x for x in tasks() if x["id"] == job["id"]][0].get("assignee"), "taken back: on the board again"
            pg.fill("[data-agv-in='msg']", "Nice title"); pg.press("[data-agv-in='msg']", "Enter")
            pg.wait_for_function("[...document.querySelectorAll('#agv-talk .agv-msgs p')].some(p => p.textContent === 'Nice title')")
            pg.click("#ao-agent [data-agv='pause']"); pg.wait_for_selector("#ao-agent [data-agv='resume']"); assert "Paused" in text(pg, "#ao-agent .agv-st")
            pg.click("#ao-agent [data-agv='resume']"); pg.wait_for_selector("#ao-agent [data-agv='pause']")
            pg.press("#ao-agent h2", "Escape"); pg.wait_for_selector("#ao-work:visible"); assert not pg.locator("#ao-agent").is_visible()
            assert pg.evaluate("!!document.activeElement.closest('[data-fl-agent]')"), "back on the row you came from"

            # ---------- a job and a change open where their details live ----------
            pg.click(row(claude)); pg.click("#agv-next .agv-q [data-agv='task']"); pg.wait_for_selector("#tk-drawer:visible"); assert "Build the title screen" in pg.evaluate("document.querySelector('#tk-drawer').innerText + [...document.querySelectorAll('#tk-drawer input, #tk-drawer textarea')].map(x => x.value).join(' ')")
            pg.evaluate("TribeShell.go('agents')"); pg.wait_for_selector("#ao-agent #agv-made .agv-list")   # back where you were
            pg.click("#agv-made [data-agv='change']"); pg.wait_for_selector("#vr .vr-detail h4"); assert "Add the title screen" in text(pg, "#vr .vr-detail"); pg.keyboard.press("Escape"); pg.wait_for_selector("#vr", state="detached")

            # ---------- answer an agent on its page: a note goes back with the change ----------
            pg.click("#ao-agent .agv-back"); pg.click(row(codex)); pg.wait_for_selector("#agv-need .agv-ask:has-text('rain.js')")
            assert pg.locator("#agv-need .agv-ask").count() == 2, "each thing once: the change and the question"
            pg.click("#agv-need .agv-ask:has-text('rain.js') [data-agv='note']"); pg.fill(".agv-note input", "Softer rain, please"); pg.press(".agv-note input", "Enter")
            c = until(lambda: next((x for x in changes() if x["state"] == "back"), None), "sent back"); assert c["note"] == "Softer rain, please", c
            pg.wait_for_function("document.querySelectorAll('#agv-need .agv-ask').length === 1")
            pg.click("#ao-agent .agv-back")
            pg.wait_for_function("document.querySelector('#ao-work').innerText.includes('Remove the old save format') && document.querySelectorAll('#ao-work .ad-need').length === 1")

            # ---------- hand out a pasted list ----------
            pg.click("#ad-hand"); pg.wait_for_selector("#hand-text"); assert pg.locator("#hand-give").is_disabled()
            pg.fill("#hand-text", "- Make the menu bigger\n- Cursor: fix the sky colors\n- Add a sound when you win")
            pg.click(".hand-chip:has-text('Rain that waters')")
            plan = pg.evaluate("[...document.querySelectorAll('.hand-rows li')].map(l => [l.querySelector('span').textContent, l.querySelector('select').value])")
            assert [x[0] for x in plan] == ["Make the menu bigger", "Fix the sky colors", "Add a sound when you win", "Rain that waters the plants"], plan
            assert plan[1][1] == cursor and {x[1] for x in plan} <= {claude, cursor, codex}, plan
            pg.select_option(".hand-rows li:nth-child(3) select", claude); assert "4" in text(pg, "#hand-give")
            pg.click("#hand-give"); pg.wait_for_selector("#hand-sheet", state="detached")
            by = {x["title"]: x.get("assignee") for x in tasks()}
            assert by["Fix the sky colors"] == cursor and by["Add a sound when you win"] == claude and by["Rain that waters the plants"] == plan[3][1], by
            assert len([x for x in tasks() if x["title"] == "Rain that waters the plants"]) == 1, "the board's own task was given, not copied"

            # ---------- Changes: approve and undo beside the row ----------
            tool(xk, "code_write", {"path": "sky.css", "text": "sky\n", "message": "Softer sky"}); until(lambda: any(x["title"] == "Softer sky" for x in changes()), "a new change")
            # the page draws itself anew while agents work: a click counts while it fetches, and when it is drawn under your press;
            # what you are on with the keyboard keeps the focus
            more = "#ad-more [data-ad-open='changes']"; pg.wait_for_selector(more)
            pg.evaluate("() => { const C = TribeClient, api = C.api; C.api = (p, ...a) => p === '/coord/agents' ? new Promise(r => setTimeout(r, 6000)).then(() => api(p, ...a)) : api(p, ...a); window.__quick = () => { C.api = api; }; TribeCoord.refresh(); }")
            pg.click(more); pg.wait_for_selector("[data-aich]", timeout=5000); pg.evaluate("__quick()")
            pg.evaluate("TribeCoord.open('agents')"); pg.wait_for_selector(more); pg.wait_for_timeout(600)
            pg.focus(more); pg.evaluate("TribeAgentsDash.repaint()"); pg.wait_for_timeout(500); assert pg.evaluate("s => document.activeElement === document.querySelector(s)", more), "drawn anew, and still on it"
            r = pg.locator(more).bounding_box(); pg.mouse.move(r["x"] + 30, r["y"] + r["height"] / 2); pg.mouse.down()
            pg.evaluate("TribeAgentsDash.repaint()"); pg.wait_for_timeout(500); pg.mouse.up(); pg.wait_for_selector("[data-aich]", timeout=3000)
            sel = "li:has(.aich-row:has-text('Softer sky'))"
            pg.click(f"{sel} [data-aich-do='approve']"); pg.wait_for_selector(f"{sel} .aich-pill[data-s='in']")
            pg.wait_for_function("document.activeElement.matches('.aich-row')")   # the button is gone, and J goes on from this place
            until(lambda: (home / "Game" / "sky.css").exists(), "it went in")
            pg.click(f"{sel} [data-aich-do='undo']"); pg.wait_for_selector("li:has(.aich-row:has-text('Softer sky')) .aich-pill[data-s='undone']")
            until(lambda: not (home / "Game" / "sky.css").exists(), "undone"); assert (home / "Game" / "title.js").exists(), "the rest stays"

            # ---------- a new ask comes in while you press, and the page waits with its drawing: the answer goes to the ask you see ----------
            pg.evaluate("TribeCoord.open('agents')"); pg.click(row(codex)); pg.wait_for_selector("#agv-need .agv-ask:has-text('Remove the old save format')")
            pg.evaluate("""() => { const C = TribeClient, api = C.api, calm = TribeUI.calm; TribeUI.calm = () => {}; window.__go = () => { C.api = api; TribeUI.calm = calm; };
              C.api = async (p, ...a) => { const r = await api(p, ...a); if (String(p).startsWith('/ai-changes?agent=') && JSON.stringify(r).includes('snow.js')) setTimeout(() => { window.__came = true; }, 50); return r; }; }""")
            tool(gk, "code_write", {"path": "snow.js", "text": "snow\n"}); pg.wait_for_function("window.__came")
            assert pg.locator("#agv-need .agv-ask").count() == 1; pg.evaluate("__go(); document.querySelector(\"#agv-need [data-agv='no']\").click()")
            pg.wait_for_function("[...document.querySelectorAll('#agv-need .agv-ask')].map(x => x.innerText.includes('snow.js')).join() === 'true'")
            assert [x["state"] for x in changes() if x["agentName"] == "Sam's Codex"][0] == "waiting", changes()[:2]

            # ---------- beside a chat the same page opens in the right panel ----------
            pg.evaluate("TribeShell.go('chat')"); pg.wait_for_selector("#view-chat:not(.hidden)"); pg.evaluate("i => TribeAgentView.open(i)", claude)
            pg.wait_for_selector("#preview-body .agv #agv-set"); assert pg.locator("#preview-body .agv-back").count() == 0

            # ---------- a phone ----------
            ph = page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True); ph.wait_for_selector("#ofl-now:visible")
            ph.wait_for_function("document.querySelector('#ofl-now').innerText.includes('1 thing needs you')")
            assert ph.evaluate("(() => { const a = document.querySelector('#ofl-now').getBoundingClientRect(); return a.height >= 40 && a.left >= 0 && a.right <= 390; })()")
            ph.wait_for_timeout(400); ph.screenshot(path=str(SHOTS / "agents-area-390.png"))
            ph.tap("#ofl-now"); ph.wait_for_selector("#ao-work .ad-need:visible"); ph.tap(row(claude)); ph.wait_for_selector("#ao-agent #agv-set")
            wide = ph.evaluate("[...document.querySelectorAll('#ao-agent *')].filter(e => e.offsetParent && (e.getBoundingClientRect().right > 391 || e.getBoundingClientRect().left < -1)).map(e => e.className)"); assert not wide, wide
            assert ph.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"); ph.wait_for_timeout(400); ph.screenshot(path=str(SHOTS / "agents-area-page-390.png"))
            ph.tap("#ao-agent [data-agv='timeline']"); ph.wait_for_selector("#person-panel:visible"); ph.wait_for_selector("#ofl-scrim", state="detached")   # one sheet at a time
            ph.evaluate("TribePeople.close()"); ph.tap("#ofl-now"); ph.wait_for_selector("#ad-hand:visible"); ph.tap("#ad-hand"); ph.fill("#hand-text", "One more thing")
            ph.wait_for_selector("#hand-give:not([disabled])")   # it comes with the list of agents, which may still be on its way
            assert ph.evaluate("(() => { const r = document.querySelector('#hand-give').getBoundingClientRect(); return r.bottom <= innerHeight && r.height >= 44; })()"), "Give is always in reach"
            ph.tap("#hand-give"); until(lambda: any(x["title"] == "One more thing" and x.get("assignee") for x in tasks()), "given from the phone")

            # ---------- after a reload the page can be open before the tribe has said which project this is: it was left empty ----------
            pg.evaluate("""() => { const C = TribeClient, project = C.project, api = C.api; let said = false; C.project = () => (said ? project() : null);
              C.api = (path, o) => { if (path === '/coord/agents') said = true; return api(path, o); }; TribeApp.show('home'); TribeShell.go('agents'); }""")
            pg.wait_for_selector("#ao-lead", state="attached", timeout=6000)
            b.close()
        assert not errors, "\n".join(errors)
        print("E2E agents area test passed")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
