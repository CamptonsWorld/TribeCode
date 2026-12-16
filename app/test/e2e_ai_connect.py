"""Connecting an AI with no terminal, in the invite sheet (app/ui/inviteagent.js, server/aiconnect.js; wave 2 of
docs/AI-HELPERS-AND-OVERSIGHT.md).

Claude Code on the tribe's own computer: the sheet says so and offers Connect it for me. One press and the tribe has
run Claude Code's own "mcp add" (a stand-in program records it), the helper is made with the name and choice picked
before, no key is shown anywhere, and when the helper calls in the sheet says it joined.
Tell your AI: Get the sentence shows one line with a one-time code and no key; an AI that posts the code gets its
setup and joins. Codex gets Tell your AI too, without Connect it for me. The steps to do it by hand are still there.
390px wide: nothing runs off the side and the buttons are 36px tall.
Screenshots: docs/screenshots/ai-connect-1400.png, ai-connect-390.png.
Usage: python3 app/test/e2e_ai_connect.py   (TRIBE_PORT_OFFSET to run beside other suites)
"""
import json, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 6790 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"
SHOTS = ROOT / "docs" / "screenshots"


def post(path, token=None, body=None):
    h = {"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})}
    req = urllib.request.Request(BASE + path, method="POST", data=json.dumps(body or {}).encode(), headers=h)
    with urllib.request.urlopen(req, timeout=30) as r: return r.read().decode()


def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-aic-", dir="/tmp"))
    seen = tmp / "claude-args.json"; fake = tmp / "claude.js"
    fake.write_text("const fs = require('fs'); const f = %s; const all = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : []; all.push(process.argv.slice(2)); fs.writeFileSync(f, JSON.stringify(all));" % json.dumps(str(seen)))
    env = {**os.environ, "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_CLAUDE_BIN": str(fake), "NO_PROXY": "127.0.0.1,localhost"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], stdout=open(tmp / "server.log", "w"), stderr=subprocess.STDOUT, env=env)
    errors = []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(BASE + "/api/health"); break
            except Exception: time.sleep(0.1)
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            ctx = b.new_context(viewport={"width": 1400, "height": 900}, permissions=["clipboard-read", "clipboard-write"])
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.add_init_script("try { if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify({name: 'Maya', onboarded: true, tour: {done: true}})) } catch (e) {}")
            pg.goto(BASE + "/?skipIntro=1"); pg.wait_for_function("window.TribeClient && TribeClient.connected() && window.TribeInviteAgent", timeout=20000)
            pg.evaluate("localStorage.removeItem('tribecode.inviteclaude.kind')")
            pg.evaluate("TribeInviteAgent.open({ kind: 'code' })")
            pg.wait_for_selector("#ic-body #ic-easy", timeout=10000)
            if pg.locator("#ic-body .ic-kinds [data-ic-kind='code']").count() and not pg.locator("#ic-body #ic-forme").count():
                pg.evaluate("document.querySelector(\"#ic-body .ic-kinds [data-ic-kind='code']\").click()")
            pg.wait_for_selector("#ic-body #ic-forme", timeout=10000)

            # ---------- the two ways sit above the steps, and the steps are still there ----------
            card = pg.text_content("#ic-forme-card")
            assert "Claude Code is on this computer" in card and "Nothing to type" in card, card
            assert pg.text_content("#ic-forme").strip() == "Connect it for me"
            assert "No terminal" in pg.text_content("#ic-tell-card") and pg.text_content("#ic-tell").strip() == "Get the sentence"
            assert pg.locator("#ic-body .ic-byhand").count() == 1 and pg.locator("#ic-body [data-ic-text='code']").count() == 1, "doing it by hand is still offered"
            order = pg.evaluate("(() => { const y = s => document.querySelector(s).getBoundingClientRect().top; return y('#ic-forme') < y('#ic-tell') && y('#ic-tell') < y('#ic-body .ic-byhand') && y('#ic-body .ic-byhand') < y('#ic-body .ic-steps'); })()")
            assert order, "Connect it for me, then Tell your AI, then by hand"
            SHOTS.mkdir(parents=True, exist_ok=True); pg.evaluate("document.querySelector('#ic-easy').scrollIntoView({ block: 'center' })"); pg.screenshot(path=str(SHOTS / "ai-connect-1400.png"))

            # ---------- Connect it for me ----------
            pg.click("#ic-forme"); pg.wait_for_selector("#ic-body .ic-easy-done", timeout=15000)
            assert "Added to Claude Code" in pg.text_content("#ic-body .ic-easy-done")
            runs = json.loads(seen.read_text()); add = [a for a in runs if a[1] == "add"][0]
            assert add[:7] == ["mcp", "add", "--scope", "user", "--transport", "http", "tribecode"] and add[7] == f"http://localhost:{PORT}/mcp", add
            key = add[-1].replace("Authorization: Bearer ", "")
            assert key not in pg.content(), "the key is not on the page"
            assert "Waiting for your Claude" in pg.text_content("#ic-status"), pg.text_content("#ic-status")
            # the helper calls in, as Claude Code would the next time it starts
            post("/mcp", key, {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-06-18"}})
            post("/mcp", key, {"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "tribe_overview", "arguments": {}}})
            pg.wait_for_function("document.querySelector('#ic-status') && /joined/.test(document.querySelector('#ic-status').textContent)", timeout=15000)
            assert "Maya's Claude" in pg.text_content("#ic-status")

            # ---------- Tell your AI, for a tool with no Connect it for me ----------
            pg.evaluate("TribeInviteAgent.close()"); pg.evaluate("TribeInviteAgent.open({ kind: 'codex' })")
            pg.wait_for_selector("#ic-body #ic-tell", timeout=10000)
            assert pg.locator("#ic-body #ic-forme").count() == 0, "only Claude Code is set up for you"
            pg.click("#ic-tell"); pg.wait_for_selector("#ic-tell-text", timeout=10000)
            sentence = pg.text_content("#ic-tell-text"); m = re.search(r"/join-ai/([A-Z2-9]{3}-[A-Z2-9]{3})$", sentence)
            assert m and sentence.startswith("Join my TribeCode tribe.") and "Bearer" not in sentence, sentence
            assert "works once, for 10 minutes" in pg.text_content("#ic-tell-card")
            assert "to use the code" in pg.text_content("#ic-status"), pg.text_content("#ic-status")
            assert pg.evaluate("navigator.clipboard.readText()") == sentence, "the sentence is copied at once"
            out = post("/join-ai/" + m.group(1))
            assert "Maya's Codex" in out and "[mcp_servers.tribecode]" in out, out[:300]
            k2 = re.search(r"Bearer ([\w-]{16,})", out).group(1)
            post("/mcp", k2, {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-06-18"}})
            post("/mcp", k2, {"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "tribe_overview", "arguments": {}}})
            pg.wait_for_function("document.querySelector('#ic-status') && /Maya's Codex.*joined/.test(document.querySelector('#ic-status').textContent)", timeout=15000)

            # ---------- a phone ----------
            ph = b.new_context(viewport={"width": 390, "height": 844}).new_page(); ph.on("pageerror", lambda e: errors.append(str(e)))
            tok = pg.evaluate("TribeStore.get().server.token")
            ph.add_init_script("try { localStorage.setItem('tribecode.settings.v1', JSON.stringify({name: 'Maya', onboarded: true, tour: {done: true}, server: {url: %s, token: %s}})) } catch (e) {}" % (json.dumps(BASE), json.dumps(tok)))
            ph.goto(BASE + "/?skipIntro=1"); ph.wait_for_function("window.TribeClient && TribeClient.connected() && window.TribeInviteAgent", timeout=20000)
            ph.evaluate("TribeInviteAgent.open({ kind: 'gemini', fresh: true })"); ph.wait_for_selector("#ic-body #ic-tell", timeout=10000)
            ph.click("#ic-tell"); ph.wait_for_selector("#ic-tell-text", timeout=10000)
            fit = ph.evaluate("(() => { const c = document.querySelector('#ic-tell-card').getBoundingClientRect(); return c.right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1 && document.querySelector('#ic-tell-copy').getBoundingClientRect().height >= 36; })()")
            assert fit, "fits a phone, with 36px buttons"
            ph.evaluate("document.querySelector('#ic-tell-card').scrollIntoView({ block: 'center' })"); ph.screenshot(path=str(SHOTS / "ai-connect-390.png"))
            b.close()
        assert not errors, errors
        print("e2e_ai_connect: OK")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
