"""What the installed app's window can't do like a browser, and the way it goes instead (app/src-tauri/src/window.rs builds that window).

  1. Printing (TribeUI.print, app/ui/uikit.js): a document and a set of slides as the printer gets them, looked at in Chrome's
     own PDF. No second window and no frame: the desktop app opens none, and on a Mac it prints none. The picture is there,
     nothing of the app is on the paper, no script of the page runs, and afterwards the app is as it was.
  2. A call where the web view can't make one (the app on Linux has no WebRTC): one question, and the person's own browser
     opens on their tribe, signed in as them. Never mind opens nothing. In a browser it says what would help.
  3. A folder dropped on the app: the page gets the files, the app looks up where the folder lies (src/drops.rs, played here
     the way Windows and a Mac answer), and the project works in the folder itself. A browser never asks.
  4. The app's own files: a Mac refuses the microphone by itself unless the app says what it is for.
Usage: python app/test/e2e_desktop_window.py
"""
import json, os, plistlib, re, struct, subprocess, tempfile, time, urllib.request, zlib
from pathlib import Path
import e2e_dropzone as DZ
import e2e_easy_start as ES
from playwright.sync_api import sync_playwright

PORT = 7330 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"
SHELL = ES.ROOT / "app" / "src-tauri"
WINDOW = """window.__open = []; window.open = u => { window.__open.push(String(u)); return null; };
  window.print = () => { const l = document.querySelector('.ui-print'); window.__printed = { title: document.title, pics: [...l.shadowRoot.querySelectorAll('img')].map(i => i.naturalWidth) }; };"""
NO_CALLS = "delete window.RTCPeerConnection; delete window.webkitRTCPeerConnection;"


def api(path, method="GET", body=None, token=None, raw=None):
    r = urllib.request.Request(BASE + "/api" + path, method=method, data=raw if raw is not None else None if body is None else json.dumps(body).encode(),
                               headers={"Content-Type": "application/octet-stream" if raw is not None else "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    return json.loads(urllib.request.urlopen(r, timeout=20).read())

def png(w, h):   # a plain teal picture
    row = b"\0" + b"\x2f\xa0\x90" * w; part = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    return b"\x89PNG\r\n\x1a\n" + part(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + part(b"IDAT", zlib.compress(row * h)) + part(b"IEND", b"")

def signed_in(cx, token): cx.add_init_script("try { localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Maya', onboarded: true, tour: { done: true }, hosting: true, tribeHere: true, server: { url: '%s', token: '%s' } })); } catch {}" % (BASE, token))
def ready(pg): ES.until(pg, "!!(window.TribeClient && TribeClient.connected() && TribeClient.state().me && window.TribeDocs && window.TribeHuddle)", 30, "signed in")

def desktop(b, token, extra=""):   # the app's window, with the tribe running on this computer
    cx = b.new_context(viewport={"width": 1440, "height": 900}); cx.add_init_script(ES.STUB); cx.add_init_script("{ const c = window.__TAURI__.core, was = c.invoke; c.invoke = async (k, a) => k === 'host_start' ? '%s' : was(k, a); }" % BASE + WINDOW + extra); signed_in(cx, token); cx.route("http://tauri.localhost/**", ES.serve)
    pg = cx.new_page(); pg.__dict__["errs"] = []; pg.on("pageerror", lambda e: pg.__dict__["errs"].append(str(e))); pg.goto("http://tauri.localhost/?screenintro=0"); ready(pg); pg.wait_for_timeout(600); return pg


def printing(b, token):
    pic = api("/uploads?scope=project&name=cake.png", "POST", token=token, raw=png(1400, 300))["file"]["id"]
    lines = "\n\n".join(f"Line {i} of the plan, long enough to reach over the whole width of the paper and a little further than that." for i in range(1, 90))
    doc = api("/docs", "POST", {"title": "Party plan", "body": f"# Party plan\n\n![cake](/api/uploads/{pic}/raw)\n\n| What | Who |\n| --- | --- |\n| Cake | Lee |\n\n{lines}\n"}, token)["doc"]
    pg = desktop(b, token); name = pg.title()
    pg.evaluate("slug => { TribeApp.show('docs'); TribeDocs.open(slug); }", doc["slug"]); pg.click("#dx-more"); pg.get_by_text("Export: Word, PDF, Google Docs").click(); pg.click("#ex-pop >> text=Print or save as PDF")
    ES.until(pg, "!!window.__printed", 12, "the printer is asked"); got = pg.evaluate("window.__printed")
    assert got["title"] == "Party plan", ("the name a saved PDF gets", got); assert got["pics"] == [1400], ("the picture was there before it printed", got); assert not pg.evaluate("window.__open"), "no second window"
    paper = pg.pdf(); pages = len(re.findall(rb"/Type\s*/Page\b", paper)); assert pages >= 3, ("every page of it", pages)
    pg.emulate_media(media="print")
    see = pg.evaluate("""() => { const l = document.querySelector('.ui-print'), s = l.shadowRoot, shown = [...document.body.children].filter(x => getComputedStyle(x).display !== 'none' && !/^(SCRIPT|STYLE)$/.test(x.tagName)).map(x => x.className || x.tagName), i = s.querySelector('img').getBoundingClientRect();
        return { shown, text: s.querySelector('body').innerText.slice(0, 10), wide: i.right <= innerWidth && i.width > 300, line: getComputedStyle(s.querySelector('td')).borderTopStyle, grain: getComputedStyle(document.body, '::before').display, back: getComputedStyle(document.body).backgroundColor, scripts: s.querySelectorAll('script').length }; }""")
    assert see == {"shown": ["ui-print"], "text": "Party plan", "wide": True, "line": "solid", "grain": "none", "back": "rgb(255, 255, 255)", "scripts": 0}, see
    pg.emulate_media(media="null"); assert pg.evaluate("getComputedStyle(document.querySelector('.ui-print')).display") == "none" and pg.is_visible("#dx-more"), "on the screen nothing of it shows"
    # slides: one a page, in the slide's own size, in their colours; what a page brings along as a script stays dead
    deck = "<!-- theme: ember -->\n\n# One\n\n---\n\n## Two\n\n- a\n\n---\n\n## Three\n"
    pg.evaluate("body => { window.__printed = null; TribeUI.print(TribeDeck.html(TribeDeck.parse(body), 'Our game').replace('</body>', '<script>window.__ran = 1</' + 'script><img hidden src=x onerror=\"window.__ran = 2\"></body>')); }", deck)
    ES.until(pg, "!!window.__printed", 12, "the printer is asked"); paper = pg.pdf(prefer_css_page_size=True)
    boxes = re.findall(rb"/MediaBox\s*\[([^\]]+)\]", paper); assert len(re.findall(rb"/Type\s*/Page\b", paper)) == 3 and all([round(float(x)) for x in m.split()] == [0, 0, 720, 405] for m in boxes), ("three slides, three pages of their size", boxes)
    pg.emulate_media(media="print"); assert pg.evaluate("[...document.querySelector('.ui-print').shadowRoot.querySelectorAll('.sd')].map(x => getComputedStyle(x).display + ' ' + getComputedStyle(x).backgroundColor + ' ' + getComputedStyle(x).printColorAdjust)") == ["flex rgb(242, 107, 29) exact"] * 3; pg.emulate_media(media="null")
    assert pg.evaluate("document.querySelectorAll('.ui-print').length") == 1 and pg.title() == "Our game" and not pg.evaluate("window.__ran"), "one page at a time, and no script of it runs"
    # the print window is gone once the app hears a key or a press again: then the page goes too, and the app has its name back
    pg.wait_for_timeout(600); pg.keyboard.press("Shift"); ES.until(pg, "!document.querySelector('.ui-print') && !document.documentElement.classList.contains('ui-paper')", 9, "the page goes away afterwards"); assert pg.title() == name, (pg.title(), name)
    assert not pg.__dict__["errs"], pg.__dict__["errs"]; pg.context.close()


def calls(b, token):
    pg = desktop(b, token, NO_CALLS); me = pg.evaluate("TribeClient.state().me.id"); pg.evaluate("TribeApp.show('chat')")
    def call(): pg.click(".cb-btn[data-cb='huddle']"); pg.get_by_text("Start now", exact=True).click(); pg.wait_for_selector(".ui-ask"); return pg.inner_text(".ui-ask")
    words = call(); assert "Make the call in your browser?" in words and "signed in as you" in words, words
    pg.click(".ui-ask [data-ask='no']"); pg.wait_for_timeout(400); assert not pg.evaluate("window.__open") and not pg.evaluate("TribeHuddle.inCall()"), "never mind"
    pg.evaluate("() => { TribeHuddle.share(); }"); pg.wait_for_selector(".ui-ask"); pg.keyboard.press("Escape"); pg.wait_for_timeout(500); assert pg.locator(".ui-ask").count() == 0, "a shared screen asks once"
    call(); pg.click(".ui-ask [data-ask='yes']"); ES.until(pg, "window.__open.length > 0", 8, "the browser opens"); link = pg.evaluate("window.__open")
    assert len(link) == 1 and re.fullmatch(re.escape(BASE) + r"/#si=[\w-]{32,64}", link[0]), link
    cx = b.new_context(viewport={"width": 1280, "height": 820}); own = cx.new_page(); own.goto(link[0]); ready(own); assert own.evaluate("TribeClient.state().me.id") == me and own.evaluate("!!window.RTCPeerConnection") and "si=" not in own.url, own.url
    assert not pg.__dict__["errs"], pg.__dict__["errs"]; cx.close(); pg.context.close()
    # in a browser: no question, only what would help
    for url, extra, say in ((BASE, NO_CALLS, "This browser can’t make calls"), (f"http://tribe.test:{PORT}", "", "Calls need a secure link")):
        cx = b.new_context(); cx.add_init_script(extra or "0"); signed_in(cx, token); q = cx.new_page(); q.goto(url + "/?skipIntro=1"); ready(q); q.evaluate("TribeHuddle.join()"); q.get_by_text(say).first.wait_for(timeout=5000); assert not q.locator(".ui-ask").count(); cx.close()


def folders(b, token, home):
    # a Mac: the command knows what was dragged last. Windows: the page hands the files to its web view, and the app answers
    mac = "{ const c = window.__TAURI__.core, was = c.invoke; c.invoke = async (k, a) => k === 'dropped_paths' ? [window.__lies] : was(k, a); }"
    windows = "window.chrome = Object.assign(window.chrome || {}, { webview: { postMessageWithAdditionalObjects: (m, files) => { if (typeof m !== 'string') return; window.__asked = [m, files.length]; window.__answer({ payload: [window.__lies] }); } } }); window.__TAURI__.event.once = async (name, fn) => { if (name === 'dropped') window.__answer = fn; return () => {}; };"
    for name, how in (("corner-shop", mac), ("book-club", windows)):
        lies = Path(home) / name; lies.mkdir(); (lies / "README.md").write_text("# " + name); (lies / "index.html").write_text("<h1>hi</h1>")
        pg = desktop(b, token, how); pg.evaluate("([fx, lies]) => { window.__lies = lies; window.__fx = fx; }", [{name: {"README.md": "# " + name, "index.html": "<h1>hi</h1>"}}, str(lies)]); DZ.setup(pg); pg.evaluate("Object.assign(__FX, __fx)")
        if how is mac:   # on the +
            pg.evaluate("n => __dropTree('#pj-plus', n)", name); ES.until(pg, "!!document.querySelector('#np-later')", 20, "the question about git")
            assert pg.evaluate("parseFloat(getComputedStyle(document.querySelector('#invite-body')).paddingLeft)") >= 16, "the question has room around its words"
        else:   # anywhere, and then the choice
            pg.evaluate("n => __dropTree(document.body, n, 700, 400)", name); pg.click("#dz-sheet [data-dz-choice=newproj]")
            ES.until(pg, "(document.querySelector('#np-input') || {}).value === window.__lies", 9, "the new project is that folder"); pg.click("#np-create")
        ES.until(pg, f"TribeProjects.list().some(p => p.name === '{name}')", 20, "the project"); at = next(p for p in api("/projects", token=token)["projects"] if p["name"] == name); assert at["hasFolder"] and not at["workspace"] and str(lies) in (Path(home) / "tribe" / ".tribe" / "projects.json").read_text(), ("in its own place, no copy", at)
        assert not pg.__dict__["errs"], pg.__dict__["errs"]; pg.context.close()
    # "Make it the project's folder" opens the picker on it; a tribe that runs on another computer can't work in a folder here
    pg = desktop(b, token, mac + "window.__TAURI__.dialog = { open: async () => null };"); pg.evaluate("lies => { window.__lies = lies; }", str(lies)); DZ.setup(pg)
    pg.evaluate("__dropTree(document.body, 'weather-py', 700, 400)"); pg.evaluate("TribeHome.folder = o => { window.__home = o; }"); pg.click("#dz-sheet [data-dz-choice=home]"); ES.until(pg, "!!window.__home", 5, "the picker"); assert pg.evaluate("window.__home.path") == str(lies)
    assert pg.evaluate("TribeDropZone.realPaths([])") == [str(lies)]; pg.evaluate("TribeClient.base = () => 'https://friends.example.com'"); assert pg.evaluate("TribeDropZone.realPaths([])") == []; pg.context.close()


def invite_link(b):   # tribecode://invite opens the app for the very first time: a tribe starts here at once, not after half a minute
    cx = b.new_context(viewport={"width": 1440, "height": 900}); cx.add_init_script(ES.STUB); cx.add_init_script(WINDOW + "localStorage.removeItem('tribecode.personalized'); window.__TAURI__.deepLink = { getCurrent: async () => ['tribecode://invite'], onOpenUrl: async () => {} };"); cx.route("http://tauri.localhost/**", ES.serve)
    pg = cx.new_page(); pg.goto("http://tauri.localhost/?screenintro=0"); ES.until(pg, "window.__inv.some(x => x[0] === 'host_start')", 12, "a tribe starts for the link"); cx.close()


def own_files():
    says = plistlib.loads((SHELL / "Info.plist").read_bytes())
    for k in ("NSMicrophoneUsageDescription", "NSCameraUsageDescription", "NSSpeechRecognitionUsageDescription"): assert says.get(k, "").strip(), ("without it a Mac refuses, and nobody is asked", k)
    assert "core:webview:allow-print" in json.loads((SHELL / "capabilities" / "default.json").read_text(encoding="utf-8"))["permissions"], "the Mac app prints through Tauri"
    main = (SHELL / "src" / "main.rs").read_text(encoding="utf-8"); assert "window::make_it_ourselves(&mut context)" in main and "window::open(app)?" in main, "the window comes from src/window.rs"


def main():
    own_files()
    tmp = tempfile.mkdtemp(prefix="deskwindow-", dir="/tmp"); env = {**os.environ, "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "HOME": tmp}
    srv = subprocess.Popen(["node", str(ES.ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", tmp + "/tribe", "--ollama", "http://127.0.0.1:9"], stdout=open(tmp + "/log", "w"), stderr=subprocess.STDOUT, env=env)
    try:
        for _ in range(100):
            try: urllib.request.urlopen(BASE + "/api/health", timeout=2); break
            except Exception: time.sleep(0.1)
        token = api("/bootstrap", "POST", {"name": "Maya", "color": "#F26B1D"})["token"]
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server", "--host-resolver-rules=MAP tribe.test 127.0.0.1", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
                                                                                  "--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights"])
            printing(b, token); calls(b, token); folders(b, token, tmp); invite_link(b); b.close()
    finally: srv.terminate(); srv.wait(10)
    print("e2e_desktop_window: OK (documents and slides print clean, without a second window; a call goes on in the person's own browser; a dropped folder becomes a project in its own place; an invite link starts a tribe here; the Mac is told what the microphone is for)")


if __name__ == "__main__":
    main()
