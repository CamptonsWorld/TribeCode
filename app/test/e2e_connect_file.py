#!/usr/bin/env python3
"""Wave 3 of docs/AI-HELPERS-AND-OVERSIGHT.md: a file to double-click, and one click for VS Code.

1. On Windows, Claude Code's page of the invite sheet offers "A file to double-click". The download is a .cmd file
   with a one-time code and no key; the sheet then waits for Claude Code. Off Windows the card is not shown.
2. VS Code's page offers "Add to VS Code": VS Code's own install link with only the address in it, and the box for
   the approval code right under it (once, not twice).
3. Cursor gets no link (its own docs could not be read), and both cards fit a phone.

Screenshots: docs/screenshots/connect-file-1400.png, connect-file-390.png.
"""
import json, os, re, subprocess, tempfile, time, urllib.parse, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 4763
BASE = f"http://127.0.0.1:{PORT}"
SHOTS = ROOT / "docs" / "screenshots"
WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"
MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"
SEED = "try { if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify({name: 'Maya', onboarded: true, tour: {done: true}})) } catch (e) {}"


def sheet(pg, kind):
    pg.evaluate("localStorage.removeItem('tribecode.inviteclaude.kind')")
    pg.evaluate("TribeInviteAgent.open({ kind: '%s', fresh: true })" % kind)
    pg.wait_for_selector("#ic-body #ic-easy", timeout=10000)


def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-cf-", dir="/tmp"))
    env = {**os.environ, "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_CLAUDE_BIN": str(tmp / "not-here"), "NO_PROXY": "127.0.0.1,localhost"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], stdout=open(tmp / "server.log", "w"), stderr=subprocess.STDOUT, env=env)
    errors = []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(BASE + "/api/health"); break
            except Exception: time.sleep(0.1)
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            ctx = b.new_context(viewport={"width": 1400, "height": 900}, user_agent=WIN, accept_downloads=True)
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e))); pg.add_init_script(SEED)
            pg.goto(BASE + "/?skipIntro=1"); pg.wait_for_function("window.TribeClient && TribeClient.connected() && window.TribeInviteAgent", timeout=20000)

            # ---------- 1. the file ----------
            sheet(pg, "code")
            card = pg.text_content("#ic-file-card")
            assert "A file to double-click" in card and "Windows asks if you are sure" in card and "not your key" in card, card
            assert pg.evaluate("document.querySelector('#ic-file').getBoundingClientRect().height") >= 36
            pg.evaluate("document.querySelector('#ic-file-card').scrollIntoView({ block: 'center' })")
            SHOTS.mkdir(parents=True, exist_ok=True); pg.screenshot(path=str(SHOTS / "connect-file-1400.png"))
            with pg.expect_download(timeout=15000) as dl: pg.click("#ic-file")
            d = dl.value; assert d.suggested_filename == "Connect Claude Code.cmd", d.suggested_filename
            text = Path(d.path()).read_text()
            m = re.search(r"/join-ai/([A-Z2-9]{3}-[A-Z2-9]{3})\"", text); assert m and "Bearer" not in text, text
            pg.wait_for_function("(document.querySelector('#ic-status') || {}).textContent && /Waiting for .* to use the code/.test(document.querySelector('#ic-status').textContent)", timeout=10000)
            assert pg.locator("#ic-tell-text").count() == 0, "the file must not show a sentence nobody asked for"
            # what the file does when double-clicked: swap the code, once
            req = urllib.request.Request(BASE + "/join-ai/" + m.group(1), method="POST", data=b"")
            out = urllib.request.urlopen(req, timeout=30).read().decode()
            assert any(l.startswith("claude mcp add --scope user") for l in out.split("\n")), out[:300]
            key = re.search(r"Bearer ([A-Za-z0-9_-]{16,})", out).group(1)   # Claude Code calling in for the first time
            hello = urllib.request.Request(BASE + "/mcp", method="POST", data=json.dumps({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-06-18"}}).encode(), headers={"Content-Type": "application/json", "Authorization": "Bearer " + key})
            urllib.request.urlopen(hello, timeout=30).read()
            look = urllib.request.Request(BASE + "/mcp", method="POST", data=json.dumps({"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "tribe_overview", "arguments": {}}}).encode(), headers={"Content-Type": "application/json", "Authorization": "Bearer " + key})
            urllib.request.urlopen(look, timeout=30).read()
            pg.wait_for_function("/joined/.test((document.querySelector('#ic-status') || {}).textContent || '')", timeout=20000)

            # ---------- 2. VS Code ----------
            sheet(pg, "vscode")
            pg.wait_for_selector("#ic-body #ic-link", timeout=10000)
            href = pg.get_attribute("#ic-link", "href"); assert href.startswith("vscode:mcp/install?"), href
            cfg = json.loads(urllib.parse.unquote(href.split("?", 1)[1]))
            assert cfg == {"name": "tribecode", "type": "http", "url": cfg["url"]} and cfg["url"].endswith("/mcp") and "token" not in href.lower() and "bearer" not in href.lower(), cfg
            assert pg.text_content("#ic-link").strip() == "Add to VS Code" and "No key to paste" in pg.text_content("#ic-link-card")
            assert pg.locator("#ic-body #ic-approve").count() == 1 and pg.locator("#ic-link-card #ic-code").count() == 1
            assert pg.locator("#ic-file-card").count() == 0
            order = pg.evaluate("(() => { const y = s => document.querySelector(s).getBoundingClientRect().top; return y('#ic-link') < y('#ic-tell') && y('#ic-tell') < y('#ic-body .ic-byhand'); })()")
            assert order, "one click, then Tell your AI, then by hand"

            # ---------- 3. Cursor has no link; off Windows there is no file ----------
            sheet(pg, "cursor"); assert pg.locator("#ic-link").count() == 0 and pg.locator("#ic-tell").count() == 1
            tok = pg.evaluate("TribeStore.get().server.token")
            SEED2 = "try { localStorage.setItem('tribecode.settings.v1', JSON.stringify({name: 'Maya', onboarded: true, tour: {done: true}, server: {url: %s, token: %s}})) } catch (e) {}" % (json.dumps(BASE), json.dumps(tok))
            mac = b.new_context(viewport={"width": 1400, "height": 900}, user_agent=MAC).new_page(); mac.on("pageerror", lambda e: errors.append(str(e))); mac.add_init_script(SEED2)
            mac.goto(BASE + "/?skipIntro=1"); mac.wait_for_function("window.TribeClient && TribeClient.connected() && window.TribeInviteAgent", timeout=20000)
            sheet(mac, "code"); assert mac.locator("#ic-file-card").count() == 0 and mac.locator("#ic-tell").count() == 1

            # ---------- a phone ----------
            ph = b.new_context(viewport={"width": 390, "height": 844}, user_agent=WIN).new_page(); ph.on("pageerror", lambda e: errors.append(str(e))); ph.add_init_script(SEED2)
            ph.goto(BASE + "/?skipIntro=1"); ph.wait_for_function("window.TribeClient && TribeClient.connected() && window.TribeInviteAgent", timeout=20000)
            sheet(ph, "vscode"); ph.wait_for_selector("#ic-body #ic-link", timeout=10000)
            fit = ph.evaluate("(() => { const c = document.querySelector('#ic-link-card').getBoundingClientRect(); return c.right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1 && document.querySelector('#ic-link').getBoundingClientRect().height >= 36; })()")
            assert fit, "the one-click card fits a phone"
            ph.evaluate("document.querySelector('#ic-link-card').scrollIntoView({ block: 'center' })"); ph.screenshot(path=str(SHOTS / "connect-file-390.png"))
            sheet(ph, "code")
            assert ph.evaluate("(() => { const c = document.querySelector('#ic-file-card').getBoundingClientRect(); return c.right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; })()"), "the file card fits a phone"
            assert not errors, errors
            b.close()
        print("e2e_connect_file: OK")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
