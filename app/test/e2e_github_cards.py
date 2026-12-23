"""GitHub links in chat as cards (docs/GITHUB-CARDS.md: server/ghcards.js, app/ui/chatrich.js), against a fake GitHub.

A pull request (merged, and a draft), an issue and a repository each show what they are; a title is text, never markup;
a private repository shows only its link; turning previews off turns the cards off; no sideways scroll on a phone.
Usage: python app/test/e2e_github_cards.py   (SHOTS_DIR=<dir> keeps two screenshots)
"""
import http.server, json, os, subprocess, tempfile, threading, time, urllib.parse, urllib.request, urllib.error
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OFF = int(os.environ.get("TRIBE_PORT_OFFSET", "0")); PORT = 6975 + OFF; FAKE = 6976 + OFF; BASE = f"http://localhost:{PORT}"
SHOTS = os.environ.get("SHOTS_DIR"); errors = []; asked = []
GH = {
    "/repos/camp/quest/pulls/12": {"title": "Make the lava <img src=x onerror=window.bad=1> glow", "state": "closed", "merged_at": "2026-12-01T10:00:00Z", "user": {"login": "maya"}, "changed_files": 4, "additions": 1210, "deletions": 3},
    "/repos/camp/quest/pulls/13": {"title": "Second level", "state": "open", "draft": True, "user": {"login": "camp"}, "changed_files": 1, "additions": 8, "deletions": 0},
    "/repos/camp/quest/issues/7": {"title": "The jump feels heavy", "state": "open", "user": {"login": "leo"}, "comments": 5},
    "/repos/camp/quest": {"full_name": "camp/quest", "description": "A tiny platformer made by a tribe.", "language": "JavaScript", "stargazers_count": 1, "archived": False},
}


class Fake(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def do_GET(self):
        asked.append((self.path, self.headers.get("Authorization"))); d = GH.get(self.path)
        self.send_response(200 if d else 404); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(json.dumps(d or {"message": "Not Found"}).encode())


def api(path, method="GET", body=None, token=None):
    req = urllib.request.Request(BASE + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    try:
        with urllib.request.urlopen(req, timeout=10) as r: return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")


def main():
    fake = http.server.ThreadingHTTPServer(("127.0.0.1", FAKE), Fake); threading.Thread(target=fake.serve_forever, daemon=True).start()
    tmp = Path(tempfile.mkdtemp(prefix="tribe-gh-", dir="/tmp"))
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], stdout=open(tmp / "log", "a"), stderr=subprocess.STDOUT,
                           env={**os.environ, "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_GITHUB_API": f"http://127.0.0.1:{FAKE}", "TRIBE_TEST_EMBED_ALLOW": f"127.0.0.1:{FAKE}"})
    try:
        for _ in range(100):
            try: urllib.request.urlopen(BASE + "/api/health", timeout=1); break
            except Exception: time.sleep(0.1)
        camp = api("/bootstrap", "POST", {"name": "Camp"})[1]["token"]
        say = lambda text: api("/chat/general/send", "POST", {"text": text}, camp)[1]["message"]["id"]
        look = lambda u: api("/embeds?url=" + urllib.parse.quote(u, safe=""), token=camp)[1]
        g = look("https://github.com/camp/quest/pull/12/files")["preview"]; assert g["kind"] == "github" and g["gh"]["state"] == "merged", g
        assert look("https://github.com/camp/secret")["preview"].get("gh") is None
        assert all(a is None for _, a in asked), "GitHub is asked without anyone's sign-in"

        ids = {k: say(t) for k, t in {"merged": "It is in! https://github.com/camp/quest/pull/12", "draft": "https://github.com/camp/quest/pull/13", "issue": "Can someone look at https://github.com/camp/quest/issues/7", "repo": "https://github.com/camp/quest"}.items()}
        want = {"merged": ["camp/quest · Pull request #12", "Make the lava <img", "Merged", "by maya", "4 files", "+1,210 −3"], "draft": ["Pull request #13", "Second level", "Draft", "1 file", "+8 −0"],
                "issue": ["Issue #7", "The jump feels heavy", "Open", "by leo", "5 comments"], "repo": ["GitHub", "camp/quest", "A tiny platformer", "JavaScript", "1 star"]}
        with sync_playwright() as p:
            br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            def page(w, h, theme):
                pg = br.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if SHOTS else 1, locale="en-US").new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
                pg.add_init_script(f"try {{ localStorage.setItem('tribecode.settings.v1', JSON.stringify({{name:'Camp', onboarded:true, theme:'{theme}', server:{{url:'{BASE}', token:'{camp}'}}, checklist:{{setup:true}}, tour:{{done:true}}}})); localStorage.setItem('tribecode.lang','en'); }} catch (e) {{}}")
                pg.goto(BASE); pg.wait_for_function("window.TribeClient && TribeClient.connected() && TribeClient.state().me", timeout=20000); pg.evaluate("TribeApp.show('chat')"); return pg
            for w, h, theme in ((1300, 820, "dark"), (390, 844, "light")):
                pg = page(w, h, theme)
                for k, mid in ids.items():
                    card = pg.wait_for_selector(f'#chat-list .msg[data-id="{mid}"] .emb-gh', timeout=10000); t = card.inner_text()
                    for x in want[k]: assert x in t, (k, x, t)
                assert not pg.evaluate("window.bad"), "a title is text"
                assert pg.evaluate("document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.emb-gh')].every(c => c.scrollWidth <= c.clientWidth)"), "no sideways scroll"
                if SHOTS: pg.wait_for_timeout(500); pg.screenshot(path=f"{SHOTS}/gh-{w}.png")
            assert api("/embeds/settings", "PATCH", {"previews": False}, camp)[0] == 200 and look("https://github.com/camp/quest") == {"off": True}
            br.close()
        assert not errors, errors
        print("e2e_github_cards: OK")
    finally:
        srv.terminate(); fake.shutdown()


if __name__ == "__main__": main()
