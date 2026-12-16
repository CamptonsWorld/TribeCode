"""Flint with no AI says what he knows and says so when he doesn't (docs/FLINT-HONEST.md).

The plain words (pull request, terminal, MCP) are answered from the Guide's two "Words you'll meet" pages, Connect GitHub
from its own section, a question he has no answer for gets "I don't know that one by heart" with the ways to get an
answer (never "add it as a task", never a guess at a nearby command), an ask for code gets the honest AI card, and with
the person's own AI helper in the tribe the question can be handed to it in #general.

Usage: python app/test/e2e_flint_honest.py
"""
import json, os, random, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 8160 + random.randint(0, 30)
BASE = f"http://localhost:{PORT}"


def api(path, method="GET", body=None, token=None):
    req = urllib.request.Request(BASE + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    try:
        with urllib.request.urlopen(req, timeout=10) as r: return r.status, json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"null")


def main():
    tmp = Path(tempfile.mkdtemp(prefix="flint-honest-"))
    env = {**os.environ, "HOME": str(tmp), "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "NO_PROXY": "127.0.0.1,localhost"}
    env.pop("TRIBE_TEST_TRIBE", None); env.pop("TRIBE_FEATURES_OFF", None)
    log = open(tmp / "server.log", "w+")
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], stdout=log, stderr=subprocess.STDOUT, env=env)
    errors = []
    try:
        for _ in range(80):
            try:
                if api("/health")[0] == 200: break
            except Exception: pass
            time.sleep(0.25)
        s, boot = api("/bootstrap", "POST", {"name": "Camp"}); assert s == 200, boot
        tok = boot["token"]
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])

            def page():
                ctx = b.new_context(viewport={"width": 1400, "height": 900})
                seed = json.dumps({"name": "Camp", "onboarded": True, "server": {"url": BASE, "token": tok}})
                ctx.add_init_script(f"if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', {json.dumps(seed)});")
                pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
                pg.goto(BASE + "/?skipIntro=1")
                pg.wait_for_function("document.documentElement.classList.contains('session-tribe')", timeout=15000)
                pg.wait_for_selector("#flint .fl-bar .fl-in", state="visible", timeout=10000)
                return ctx, pg

            def ask(pg, q):
                before = pg.evaluate("document.querySelector('#flint').innerText.length")
                pg.fill("#flint .fl-bar .fl-in", q); pg.press("#flint .fl-bar .fl-in", "Enter")
                pg.wait_for_function(f"document.querySelector('#flint').innerText.length > {before} + {len(q)} + 20", timeout=15000)
                pg.wait_for_timeout(700)
                return pg.evaluate("document.querySelector('#flint').innerText")[before:]

            ctx, pg = page()
            # 1. the plain words, each from its own section of the Guide
            for q, want in (("what is a pull request?", "polite question"), ("what is a terminal?", "type commands"), ("what is MCP?", "the plug that lets an AI"),
                            ("how do I connect GitHub?", "Connect GitHub once")):
                a = ask(pg, q); assert want in a, (q, a[:300])
            a = ask(pg, "what is a pull request?"); assert "refresh" not in a.lower(), "not pull to refresh"

            # 2. no answer: he says so, with the ways to get one
            for q in ("why is the sky blue?", "what is quantum computing?"):
                a = ask(pg, q)
                assert "I don’t know that one by heart" in a, (q, a[:300])
                assert "Give Flint a brain" in a and "Connect your AI" in a and "Search the Guide" in a, a[:300]
                assert "Add it as a task" not in a and "Did you mean" not in a and "One of these" not in a, a[:300]

            # 3. an ask for code: the honest card, not a sample command
            a = ask(pg, "fix the bug in my code")
            assert "This one needs an AI" in a and "Did you mean" not in a and "jump bug" not in a, a[:300]

            # 4. a typo of something he does know still works
            a = ask(pg, "how do i invte a frend"); assert "invite" in a.lower() and "don’t know" not in a, a[:200]
            ctx.close()

            # 5. with the person's own AI helper in the tribe: hand the question over in #general
            s, r = api("/invite-agent", "POST", {"kind": "claude"}, tok); assert s == 200, r
            ctx, pg = page()
            pg.wait_for_function("TribeClient.state().members.some(m => m.role === 'agent')", timeout=10000)
            name = pg.evaluate("TribeClient.state().members.find(m => m.role === 'agent').name")
            a = ask(pg, "why is the sky blue?")
            assert f"Ask {name}" in a and "Connect your AI" not in a, a[:300]
            pg.locator("#flint button", has_text=f"Ask {name}").last.click()
            pg.wait_for_function("document.querySelector('#flint').innerText.includes('in #general')", timeout=8000)
            s, chat = api("/chat/general", token=tok)
            msgs = chat.get("messages", chat) if isinstance(chat, dict) else chat
            assert any(f"@{name} why is the sky blue?" in (m.get("text") or "") for m in msgs), [m.get("text") for m in msgs][-3:]
            ctx.close(); b.close()
        assert not errors, errors
        print("e2e_flint_honest: OK (plain words from the Guide, I don't know with ways forward, the AI card for code, hand-off to your AI)")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
