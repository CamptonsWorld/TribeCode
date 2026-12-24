"""What your AI can do here (docs/AI-CAN.md, USER-JOURNEY item 5).

The card for your own agent: six plain rows that follow its switches (website is off on the default choice), the
"It never" line, and an awake or asleep line. "Try this" fills the message box. The Agent profile sheet and Flint's
"what can my AI do" answer both open it. After the AI calls in it reads Awake, and Flint says so. Someone else's
helper shows the general list. No sideways scroll at 390px.

Usage: python app/test/e2e_ai_can.py
"""
import os; os.environ.setdefault("TRIBE_LOOK_STILL", "0")   # about what opens by itself (docs/BATCH-TESTING.md)
import json, os, shutil, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 5655 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
BASE = f"http://127.0.0.1:{PORT}"


def api(path, method="GET", body=None, token=None):
    h = {"Content-Type": "application/json"}
    if token: h["Authorization"] = "Bearer " + token
    req = urllib.request.Request(BASE + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers=h)
    with urllib.request.urlopen(req, timeout=15) as r: return json.loads(r.read() or b"{}")


def mcp(token, method, params=None):
    req = urllib.request.Request(BASE + "/mcp", method="POST", data=json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}}).encode(),
                                 headers={"Content-Type": "application/json", "Accept": "application/json, text/event-stream", "Authorization": "Bearer " + token})
    with urllib.request.urlopen(req, timeout=15) as r: return r.read()


def seed(ctx, name, token):
    ctx.add_init_script("try { if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify(%s)); } catch (e) {}"
                        % json.dumps({"name": name, "onboarded": True, "tour": {"done": True}, "server": {"url": BASE, "token": token}}))


def ready(pg):
    pg.goto(BASE + "/"); pg.wait_for_function("!!(window.TribeClient && TribeClient.connected() && window.TribeAiCan && document.body.dataset.view === 'chat')", timeout=30000)


def ask(pg, q):
    before = pg.evaluate("TribeFlint.thread().length")
    pg.evaluate("q => TribeFlint.ask(q)", q)
    pg.wait_for_function("n => TribeFlint.thread().length >= n + 2 && TribeFlint.thread().slice(-1)[0].role !== 'me'", arg=before, timeout=20000)
    return pg.evaluate("TribeFlint.thread().slice(-1)[0]")


def main():
    tmp = Path(tempfile.mkdtemp(prefix="ai-can-"))
    env = {**os.environ, "TRIBE_NO_DOWNLOAD": "1", "TRIBE_TEST": "1"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"],
                           stdout=open(tmp / "server.log", "w"), stderr=subprocess.STDOUT, env=env)
    errs = []
    try:
        for _ in range(80):
            try: urllib.request.urlopen(BASE + "/api/health", timeout=1); break
            except Exception: time.sleep(0.25)
        host = api("/bootstrap", "POST", {"name": "Camp"}); htok = host["token"]
        made = api("/invite-agent", "POST", {"kind": "claude"}, token=htok); akey = made["token"]
        api("/invite-agent", "PUT", {"id": made["agent"]["id"], "preset": "build"}, token=htok)   # what the invite sheet sends: website stays with you
        mine = [a for a in api("/invite-agent", token=htok)["agents"] if a["id"] == made["agent"]["id"]][0]
        aid, aname = mine["id"], mine["name"]
        assert "website" not in mine["scopes"] and "files" in mine["scopes"], mine["scopes"]

        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            ctx = b.new_context(viewport={"width": 1400, "height": 900}); seed(ctx, "Camp", htok)
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e))); ready(pg)

            # 1. the card for your own helper, before it has ever connected
            assert pg.evaluate("TribeAiCan.awake(null)") == "new"
            assert pg.evaluate("TribeAiCan.awake({online: true})") == "awake" and pg.evaluate("TribeAiCan.awake({online: true, paused: true})") == "paused"
            assert pg.evaluate("TribeAiCan.awake({online: false, since: '2026-01-01T00:00:00Z'})") == "asleep"
            pg.evaluate("id => TribeAiCan.open(id)", aid); pg.wait_for_selector("#aic")
            assert pg.inner_text("#aic-t") == f"What {aname} can do here", pg.inner_text("#aic-t")
            rows = pg.evaluate("[...document.querySelectorAll('#aic [data-aic-row]')].map(r => [r.dataset.aicRow, r.classList.contains('is-off'), r.querySelector('b').textContent])")
            assert [r[0] for r in rows] == ["chat", "tasks", "docs", "files", "website", "approvals"], rows
            assert [r[2] for r in rows] == ["Talk", "Plan", "Write", "Build", "Design", "Ask first"], rows
            assert [r[0] for r in rows if r[1]] == ["website"], "only the switched-off row is greyed: %r" % rows
            assert pg.locator("#aic [data-aic-row=website] .aic-off").inner_text().lower() == "off"
            assert pg.locator("#aic [data-aic-row=website] [data-aic-try]").count() == 0, "no Try this on a row that is off"
            assert "Not connected yet" in pg.inner_text("#aic-state"), pg.inner_text("#aic-state")
            assert "never reads private messages" in pg.inner_text("#aic-never") and "never above your own role" in pg.inner_text("#aic-who")
            assert pg.locator("#aic [data-aic=change]").count() == 1
            assert pg.evaluate("(() => { const s = getComputedStyle(document.getElementById('aic')); return s.boxShadow === 'none' && s.backgroundImage === 'none'; })()"), "flat matte"

            # 2. Try this fills the message box and sends nothing
            pg.click("#aic [data-aic-try=tasks]"); pg.wait_for_selector("#aic", state="detached")
            pg.wait_for_function("document.getElementById('chat-input') && document.getElementById('chat-input').value.startsWith('@')")
            v = pg.input_value("#chat-input"); assert v.startswith("@camp-s-claude ") or v.startswith("@" + aname.lower().replace("'", "-").replace(" ", "-")), v
            assert "open tasks" in v, v
            assert not [m for m in api("/chat/general", token=htok)["messages"] if "open tasks" in (m.get("text") or "")], "nothing is sent for you"
            pg.fill("#chat-input", "")

            # 3. the AI calls in: asleep/new becomes awake, and Flint says so
            mcp(akey, "initialize", {"protocolVersion": "2025-03-26", "capabilities": {}, "clientInfo": {"name": "claude-code", "version": "1"}})
            mcp(akey, "tools/list")
            pg.wait_for_function("id => (TribeClient.state().members || []).some(m => m.id === id && m.online)", arg=aid, timeout=20000)
            pg.evaluate("id => TribeAiCan.open(id)", aid); pg.wait_for_selector("#aic .aic-state.is-awake")
            assert "Awake" in pg.inner_text("#aic-state"); pg.keyboard.press("Escape"); pg.wait_for_selector("#aic", state="detached")
            a = ask(pg, "is my AI awake?"); assert "is awake and listening" in a["text"], a
            a = ask(pg, "what can my AI do once it is connected?"); assert "acts as you" in a["text"], a
            pg.locator("#flint button, .flint-acts button", has_text="See what it can do").last.click(); pg.wait_for_selector("#aic")
            assert aname in pg.inner_text("#aic-t")
            # Change what it may do hands over to the invite sheet
            pg.click("#aic [data-aic=change]"); pg.wait_for_selector("#aic", state="detached")
            pg.wait_for_function("!!document.querySelector('[id^=ic-]')", timeout=10000)   # the invite sheet's own parts (inviteagent.js)
            pg.evaluate("window.TribeInvite && TribeInvite.close && TribeInvite.close()")

            # 4. the Agent profile sheet has the button
            pg.evaluate("window.TribeInviteAgent && TribeInviteAgent.close && TribeInviteAgent.close()")
            pg.evaluate("id => TribeAgentProf.open(id)", aid); pg.wait_for_selector("#ap-sheet [data-ap=can]")
            pg.click("#ap-sheet [data-ap=can]"); pg.wait_for_selector("#aic"); assert pg.locator("#ap-sheet").count() == 0
            pg.click("#aic header [data-aic=close]"); pg.wait_for_selector("#aic", state="detached")

            # 5. someone else's helper: the general list, no switches shown, no Change button
            code = api("/invites", "POST", {"maxUses": 1}, token=htok)["invite"]["code"]
            maya = api("/join", "POST", {"code": code, "name": "Maya"})
            c2 = b.new_context(viewport={"width": 390, "height": 844}); seed(c2, "Maya", maya["token"])
            ph = c2.new_page(); ph.on("pageerror", lambda e: errs.append(str(e))); ready(ph)
            ph.evaluate("id => TribeAiCan.open(id)", aid); ph.wait_for_selector("#aic.sheet")
            assert ph.locator("#aic .is-off").count() == 0 and ph.locator("#aic [data-aic=change]").count() == 0
            assert "Camp picks which of these are on" in ph.inner_text("#aic-who"), ph.inner_text("#aic-who")
            assert ph.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "no sideways scroll at 390px"
            assert ph.evaluate("[...document.querySelectorAll('#aic .aic-try, #aic .aic-acts .btn')].every(x => x.getBoundingClientRect().height >= 44)"), "44px touch targets"
            b.close()
        assert not errs, errs
        print("e2e_ai_can: OK (six rows follow the switches, never line, awake or asleep, Try this, profile button, Flint, someone else's agent, 390px)")
    finally:
        srv.terminate()
        try: srv.wait(timeout=5)
        except Exception: srv.kill()
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
