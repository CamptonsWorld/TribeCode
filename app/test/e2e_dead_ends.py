"""Whatever one part of the app asks another part for is really there.

The app's files find each other by name: window.TribeDM.openChannel(id). Most of them ask first whether the name is
there, so a name nobody ever made is passed over in silence. That way "Ask Flint" in the office did nothing, and a
picture pasted into a private chat went to General (2026-12-24). This opens the app once and looks up every name of
that kind in app/ui: in the page, and for a part that loads later, whether anything makes it at all.
A part that is only planned can be asked for with `typeof window.TribeX.y === 'function'`: those are left alone.
Usage: python app/test/e2e_dead_ends.py"""
import json, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
UI = ROOT / "app" / "ui"
PORT = 6240 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
BASE = f"http://127.0.0.1:{PORT}"

WIN = r"(?:window|globalThis|self|root|W)"
PART = rf"{WIN}\.(Tribe[A-Z]\w*)"
NAMES = """() => { const out = {}; for (const k of Object.getOwnPropertyNames(window)) if (/^Tribe[A-Z]/.test(k) && window[k] != null) {
  const names = new Set(); for (let o = window[k]; o && o !== Object.prototype; o = Object.getPrototypeOf(o)) Object.getOwnPropertyNames(o).forEach(n => names.add(n)); out[k] = [...names]; } return out; }"""


def plain(js):
    """The code without its comments, line by line as it was."""
    js = re.sub(r"/\*.*?\*/", lambda m: "\n" * m.group().count("\n"), js, flags=re.S)
    return re.sub(r"(?m)(^|[\s;{}(),])//.*$", r"\1", js)


def asked(js):
    """Every (part, name, line) the code asks for: window.TribeX.y, and X.y or X().y where X stands for window.TribeX."""
    out = []
    for m in re.finditer(rf"\b{PART}\s*(?:\?\.|\.)\s*(\w+)", js): out.append((m[1], m[2], m.start()))
    for pattern, call in ((rf"\b(\w+)\s*=\s*\(\)\s*=>\s*{PART}\s*[,;]", r"\(\)"), (rf"\b(?:const|let|var)\s+(\w+)\s*=\s*{PART}\s*[,;]", "")):
        for a in re.finditer(pattern, js):
            if len(re.findall(rf"\b{a[1]}\s*=[^=>]|[(,]\s*{a[1]}\s*(?:[,)][^;]*?=>|=>)", js)) != 1: continue   # the same letter also stands for something else in this file
            for m in re.finditer(rf"(?<![\w.$'\"]){a[1]}{call}\s*(?:\?\.|\.)\s*(\w+)", js): out.append((a[2], m[1], m.start()))
    planned = set(re.findall(r"typeof\s+[\w.()?]+\.(\w+)\s*===?\s*['\"]function", js))
    return [(part, name, js.count("\n", 0, at) + 1) for part, name, at in out if name not in planned]


def dead_ends(files, page):
    """What the files ask for that is neither in the page nor made by any of them."""
    every = "\n".join(files.values()); out = []
    for file, js in files.items():
        for part, name, line in asked(js):
            if part in page: there = name in page[part] or re.search(rf"\b{part}\.{name}\s*=[^=]", every)
            else: there = re.search(rf"\.{part}\s*=[^=]", every)   # it loads later: enough that somebody makes it
            if not there: out.append(f"{file}:{line} asks for {part}.{name}")
    return sorted(set(out))


def main():
    # the check itself: it finds a name nobody made, by its full name and by a letter that stands for it, and leaves the rest alone
    trap = {"a.js": plain("const D = () => window.TribeDM, N = 1;\nif (window.TribeDM && window.TribeDM.nope) window.TribeDM.open('x');\nD().gone(); D().open('y'); // window.TribeDM.comment\n"
                          "if (typeof D().planned === 'function') D().planned();\nwindow.TribeLater.soon(); window.TribeGhost.boo();"), "b.js": "window.TribeLater = { soon() {} };"}
    assert dead_ends(trap, {"TribeDM": ["open"]}) == ["a.js:2 asks for TribeDM.nope", "a.js:3 asks for TribeDM.gone", "a.js:5 asks for TribeGhost.boo"], dead_ends(trap, {"TribeDM": ["open"]})

    files = {str(f.relative_to(UI)): plain(f.read_text(encoding="utf-8")) for f in sorted(UI.rglob("*.js")) if "starters" not in f.parts and not f.name.endswith(".min.js")}
    tmp = tempfile.mkdtemp(prefix="tribe-deadends-")
    env = {**os.environ, "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_NO_DOWNLOAD": "1"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", tmp, "--ollama", "http://localhost:9"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=env)
    try:
        for _ in range(80):
            try: urllib.request.urlopen(BASE + "/api/health", timeout=2); break
            except Exception: time.sleep(0.25)
        token = json.loads(urllib.request.urlopen(urllib.request.Request(BASE + "/api/bootstrap", method="POST", data=b'{"name":"Camp"}', headers={"Content-Type": "application/json"}), timeout=20).read())["token"]
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            pg = b.new_page(viewport={"width": 1440, "height": 900})
            pg.add_init_script("try { localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Camp', onboarded: true, server: { url: '%s', token: '%s' } })) } catch {}" % (BASE, token))
            pg.goto(BASE + "/?skipIntro=1"); pg.wait_for_function("window.TribeClient && TribeClient.connected() && !!TribeClient.state().me", timeout=30000)
            page = pg.evaluate(NAMES); b.close()
        asks = sum(len(asked(js)) for js in files.values())
        assert len(page) > 250 and asks > 5000, f"the check looked at too little: {len(page)} parts in the page, {asks} questions in {len(files)} files"
        found = dead_ends(files, page)
        assert not found, f"{len(found)} questions nobody answers:\n  " + "\n  ".join(found)
        print(f"e2e_dead_ends: passed ({asks} questions in {len(files)} files, {len(page)} parts of the app)")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
