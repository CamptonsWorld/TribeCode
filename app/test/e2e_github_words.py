"""GitHub in plain words (docs/GITHUB-PLAIN-WORDS.md, USER-JOURNEY item 7).

The sixth lesson maps each app word to GitHub's word in six steps, and every "Show me" opens a real place. Flint
starts it. History and Suggested changes carry a small "GitHub: commit" / "GitHub: pull request" tag with the full
sentence as its hover note: shown in Intermediate mode, hidden in Beginner mode, and pressing it starts the lesson on
that step. No sideways scroll at 390px.

Usage: python app/test/e2e_github_words.py
"""
import os; os.environ.setdefault("TRIBE_LOOK_STILL", "0")   # about what opens by itself (docs/BATCH-TESTING.md)
import json, os, shutil, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 5661 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
BASE = f"http://127.0.0.1:{PORT}"
PAIRS = {"repo": "repository", "commit": "commit", "push": "push", "pull": "pull", "branch": "main branch", "pr": "pull request"}


def api(path, method="GET", body=None, token=None):
    h = {"Content-Type": "application/json"}
    if token: h["Authorization"] = "Bearer " + token
    req = urllib.request.Request(BASE + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers=h)
    with urllib.request.urlopen(req, timeout=15) as r: return json.loads(r.read() or b"{}")


def main():
    tmp = Path(tempfile.mkdtemp(prefix="gh-words-"))
    env = {**os.environ, "TRIBE_NO_DOWNLOAD": "1", "TRIBE_TEST": "1", "TRIBE_NO_GH": "1"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"],
                           stdout=open(tmp / "server.log", "w"), stderr=subprocess.STDOUT, env=env)
    errs = []
    try:
        for _ in range(80):
            try: urllib.request.urlopen(BASE + "/api/health", timeout=1); break
            except Exception: time.sleep(0.25)
        htok = api("/bootstrap", "POST", {"name": "Camp"})["token"]
        # the one file the app, Flint and the website read
        t = [x for x in json.loads((ROOT / "templates" / "quickguides.json").read_text(encoding="utf8"))["tracks"] if x["id"] == "github-words"][0]
        assert [s["id"] for s in t["steps"]] == list(PAIRS), [s["id"] for s in t["steps"]]
        for s in t["steps"]: assert PAIRS[s["id"]].split()[-1] in (s["title"] + " " + s["text"]).lower(), s["id"]
        site = json.loads((ROOT / "site" / "quick-guides.json").read_text(encoding="utf8"))
        assert "GitHub in plain words" in [x["title"] for x in site["tracks"]]
        for lang in ("es", "pt", "fr", "de", "ja", "zh", "ko"):
            d = json.loads((ROOT / "site" / "lang" / f"{lang}.json").read_text(encoding="utf8"))
            assert t["title"] in d and t["intro"] in d and all(s["title"] in d and s["text"] in d for s in t["steps"]), lang

        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            ctx = b.new_context(viewport={"width": 1400, "height": 900})
            ctx.add_init_script("try { if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify(%s)); } catch (e) {}"
                                % json.dumps({"name": "Camp", "onboarded": True, "tour": {"done": True}, "server": {"url": BASE, "token": htok}}))
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(BASE + "/"); pg.wait_for_function("!!(window.TribeClient && TribeClient.connected() && window.TribeGhWords && window.TribeLessons && document.body.dataset.view === 'chat')", timeout=30000)
            pg.evaluate("TribeQuick.load()"); pg.wait_for_function("!!TribeLessons.get('github-words')")

            # 1. the lesson: six steps, the same pairs as the tags
            assert pg.evaluate("TribeLessons.steps('github-words').map(s => s.id)") == list(PAIRS)
            assert pg.evaluate("Object.fromEntries(Object.entries(TribeGhWords.WORDS).map(([k, v]) => [k, v.there]))") == PAIRS
            assert pg.evaluate("TribeGhWords.tag('nope')") == ""

            # 2. History, Intermediate mode: the tag, its hover note, and one press starts the lesson on that step
            pg.evaluate("TribeMode.set('intermediate')"); pg.wait_for_function("document.body.dataset.mode === 'intermediate'")
            pg.evaluate("TribeVersions.open()"); pg.wait_for_selector("#vr .ghw[data-ghw=commit]", state="visible")
            tag = pg.locator("#vr .ghw[data-ghw=commit]")
            assert tag.inner_text() == "GitHub: commit" and "saved version is called a commit" in tag.get_attribute("title")
            assert pg.evaluate("(() => { const s = getComputedStyle(document.querySelector('#vr .ghw')); return s.boxShadow === 'none' && s.backgroundImage === 'none'; })()"), "flat matte"
            tag.click(); pg.wait_for_selector("#les-card")
            st = pg.evaluate("TribeLessons.state()"); assert st and st.get("track", st.get("id")) == "github-words", st
            assert "A saved version is a commit" in pg.inner_text("#les-card"), pg.inner_text("#les-card")
            pg.evaluate("TribeLessons.stop()")

            # 3. Beginner mode: the same screen, no tag
            pg.evaluate("TribeMode.set('beginner')"); pg.wait_for_function("document.body.dataset.mode === 'beginner'")
            assert not pg.locator("#vr .ghw").first.is_visible(), "a beginner's History does not change"
            pg.evaluate("TribeMode.set('intermediate')"); pg.wait_for_function("document.body.dataset.mode === 'intermediate'")
            pg.evaluate("(document.getElementById('vr-x') || {click() {}}).click()")

            # 4. Suggested changes carries the pull request tag
            pg.evaluate("TribeChanges.sheet()"); pg.wait_for_selector("#cr-list .ghw[data-ghw=pr]", state="visible")
            assert "pull request" in pg.locator("#cr-list .ghw").get_attribute("title")
            pg.keyboard.press("Escape")

            # 5. every step's Show me has a real place to open
            for sid in PAIRS:
                assert pg.evaluate("id => TribeLessons.show('github-words', id)", sid) is True, f"Show me rang nothing for {sid}"
                pg.evaluate("window.TribeFlintLessons && TribeFlintLessons.unring && TribeFlintLessons.unring()")
                pg.evaluate("document.querySelectorAll('#ghc-sheet .ui-x, #cr-list .ui-x, #vr-x').forEach(x => x.click())")

            # 6. Flint starts it with no AI
            before = pg.evaluate("TribeFlint.thread().length")
            pg.evaluate("TribeFlint.ask('teach me github')")
            pg.wait_for_function("n => TribeFlint.thread().length >= n + 2", arg=before, timeout=15000)
            pg.wait_for_function("(() => { const s = TribeLessons.state(); return !!s && (s.track || s.id) === 'github-words'; })()", timeout=10000)
            pg.evaluate("TribeLessons.stop()")

            # 7. a phone
            ph = ctx.new_page(); ph.set_viewport_size({"width": 390, "height": 844}); ph.on("pageerror", lambda e: errs.append(str(e)))
            ph.goto(BASE + "/"); ph.wait_for_function("!!(window.TribeClient && TribeClient.connected() && window.TribeVersions)", timeout=30000)
            ph.evaluate("TribeVersions.open()"); ph.wait_for_selector("#vr .ghw[data-ghw=commit]", state="visible")
            assert ph.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "no sideways scroll at 390px"
            b.close()
        assert not errs, errs
        print("e2e_github_words: OK (six pairs in the lesson, the site and seven languages; tags on History and Changes, hidden for beginners; Show me; Flint; 390px)")
    finally:
        srv.terminate()
        try: srv.wait(timeout=5)
        except Exception: srv.kill()
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
