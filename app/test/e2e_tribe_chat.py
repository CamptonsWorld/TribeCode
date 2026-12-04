"""End-to-end: tribe chat (docs/TRIBE-CHAT.md, wave 1): app/ui/chatrail.js, voiceroom.js, userbar.js, speech.js.

Two people (Milo, Maya) in one tribe, fake camera + mic, a fake speech recognizer.
 - Friends (People) sits in the user bar at the bottom left, not in the top bar beside Report a bug and Help.
 - The sidebar tree under Messages: Text channels (+ New channel, hover Invite / Settings), Voice channels, Direct
   messages; a created channel shows up for the other person; clicking a channel opens it; sections collapse.
 - Voice: one click on General joins; both see each other under the channel with a live timer; the voice bar
   (Voice connected · General / tribe) shows; mute and deafen from the user bar reach the other person; mute picked
   before joining is applied on join; Disconnect leaves.
 - The voice channel page: empty state with Join voice; tiles for everyone; the chat beside the stage reaches the other
   person, closes with x and comes back with a badge count.
 - Camera: turning it on from the voice bar opens the page at once with your video playing, and the other person
   gets your video tile.
 - Captions: CC turns them on for both; a spoken line shows on both stages with the speaker's name; a recognizer that
   can't reach its service says so in plain words instead of showing nothing.
 - Screen share picker: three kinds, quality, sound; Share passes the choice to getDisplayMedia.
 - 390px phone: no sideways scroll, People stays in the top bar.
Usage: python app/test/e2e_tribe_chat.py [--shots]
"""
import http.server, json, os, subprocess, sys, tempfile, threading, time, urllib.request, urllib.error
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OFF = int(os.environ.get('TRIBE_PORT_OFFSET', '0'))
PORT = 5290 + OFF
BASE = f"http://localhost:{PORT}"
CFP = 5390 + OFF   # a fake Cloudflare Realtime TURN API
seen = []


class FakeCF(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        n = int(self.headers.get('Content-Length') or 0); body = json.loads(self.rfile.read(n) or b'{}')
        seen.append((self.path, self.headers.get('Authorization'), body))
        if self.headers.get('Authorization') != 'Bearer good-token-1234567890':
            self.send_response(401); self.end_headers(); return
        out = json.dumps({"iceServers": [{"urls": ["stun:stun.cloudflare.com:3478"]}, {"urls": ["turn:turn.cloudflare.com:3478?transport=udp", "turns:turn.cloudflare.com:5349?transport=tcp"], "username": "u-short", "credential": "c-short"}]}).encode()
        self.send_response(201); self.send_header('Content-Type', 'application/json'); self.end_headers(); self.wfile.write(out)
SHOTS = "--shots" in sys.argv
SHOT_DIR = Path(os.environ.get('TRIBE_SHOT_DIR', str(ROOT / 'docs' / 'screenshots' / 'tribe-chat')))
errors = []

FAKE = """(() => {
  const inst = [];
  class FakeSR {
    constructor() { this.running = false; inst.push(this); }
    start() { if (this.running) throw new Error('already started'); this.running = true; setTimeout(() => { this.onstart && this.onstart(); this.onaudiostart && this.onaudiostart(); if (window.__srFail) { this.onerror && this.onerror({ error: window.__srFail }); this._end(); } }, 0); }
    stop() { this._end(); } abort() { this._end(); }
    _end() { if (!this.running) return; this.running = false; setTimeout(() => this.onend && this.onend(), 0); }
  }
  const res = (t, f) => { const r = [{ transcript: t, confidence: .9 }]; r.isFinal = f; return r; };
  window.SpeechRecognition = window.webkitSpeechRecognition = FakeSR;
  window.__fakeSpeech = { active: () => inst.some(i => i.running), end() { inst.filter(i => i.running).forEach(i => i._end()); }, say(t) { const l = inst.filter(i => i.running); l.forEach(i => i.onresult && i.onresult({ resultIndex: 0, results: [res(t, true)] })); return l.length; } };
  const real = navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia && navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices);
  if (navigator.mediaDevices) navigator.mediaDevices.getDisplayMedia = async o => { window.__shareOpts = o; const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d'); g.fillStyle = '#38C6B1'; g.fillRect(0, 0, 640, 360); return c.captureStream(5); };
})();"""


def api(path, method="GET", body=None, token=None):
    h = {"Content-Type": "application/json"}
    if token: h["Authorization"] = "Bearer " + token
    req = urllib.request.Request(BASE + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


def ok(r, what=""):
    assert r[0] == 200, f"{what}: {r}"
    return r[1]


def shot(page, name):
    if SHOTS:
        SHOT_DIR.mkdir(parents=True, exist_ok=True); page.screenshot(path=str(SHOT_DIR / f"{name}.png"))


def login(b, name, token, viewport=None, mobile=False):
    ctx = b.new_context(viewport=viewport or {"width": 1280, "height": 720}, is_mobile=mobile, has_touch=mobile, permissions=["camera", "microphone"])
    ctx.add_init_script(f"try {{ localStorage.setItem('tribecode.settings.v1', JSON.stringify({{name:'{name}', onboarded:true, theme:'dark', server:{{url:'{BASE}', token:'{token}'}}, checklist:{{setup:true}}, tour:{{done:true}}}})); }} catch (e) {{}}")
    ctx.add_init_script(FAKE)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"{name} pageerror: {e}"))
    page.goto(BASE + "/?skipIntro=1")
    page.wait_for_function("(document.querySelector('#sync-status') || {}).textContent?.includes('connected')", timeout=20000)
    page.evaluate("TribeApp.view() !== 'chat' && TribeApp.show('chat')")
    page.wait_for_selector(".crl-tree [data-crl-voice]", timeout=10000)
    return page


def until(page, js, what, timeout=8000):
    try: page.wait_for_function(js, timeout=timeout)
    except Exception: raise AssertionError(f"timed out: {what}")


def main():
    tmp = tempfile.mkdtemp(prefix="tribe-chat-", dir="/tmp")
    cf = http.server.ThreadingHTTPServer(("127.0.0.1", CFP), FakeCF); threading.Thread(target=cf.serve_forever, daemon=True).start()
    env = {**os.environ, "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_TEST_CF_API": f"http://127.0.0.1:{CFP}/v1/turn/keys"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", tmp, "--ollama", "http://localhost:9", "--name", "Pixel Crew"],
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT, env=env)
    try:
        for _ in range(100):
            try:
                if api("/health")[0] == 200: break
            except Exception: time.sleep(0.1)
        milo = ok(api("/bootstrap", "POST", {"name": "Milo", "color": "#F26B1D"}), "bootstrap")["token"]
        inv = ok(api("/invites", "POST", {"hours": 1, "maxUses": 3}, token=milo))["invite"]
        maya = ok(api("/join", "POST", {"code": inv["code"], "name": "Maya", "color": "#6C7CFF"}))["token"]

        # ---- the Cloudflare relay (server/calls.js): owner only, token never leaves the tribe's computer ----
        assert api("/calls/config", "PUT", {"cloudflare": {"keyId": "key-abcdef12", "token": "good-token-1234567890"}}, token=maya)[0] == 403
        assert ok(api("/calls/relay-test", "POST", {}, token=milo))["ok"] is False, "nothing to test yet"
        ok(api("/calls/config", "PUT", {"cloudflare": {"keyId": "key-abcdef12", "token": "bad-token-1234567890xx"}}, token=milo))
        t = ok(api("/calls/relay-test", "POST", {}, token=milo)); assert t["ok"] is False and "did not accept" in t["error"], t
        ok(api("/calls/config", "PUT", {"cloudflare": {"keyId": "key-abcdef12", "token": "good-token-1234567890"}}, token=milo))
        assert ok(api("/calls/relay-test", "POST", {}, token=milo)) == {"ok": True, "servers": 2}
        cfgm = ok(api("/calls/config", token=maya)); assert cfgm["cloudflare"] == {"keyId": "", "token": True}, cfgm
        assert "good-token" not in json.dumps(ok(api("/calls/config", token=milo))), "the token never goes to a browser"
        sec = list(Path(tmp).rglob("cloudflare-turn.json")); assert sec and oct(sec[0].stat().st_mode)[-3:] == "600" and ".tribe/secrets" in str(sec[0]), sec
        ice = ok(api("/calls/ice", token=maya)); urls = [u for x in ice["iceServers"] for u in x["urls"]]
        assert ice["relay"] is True and any(u.startswith("turns:") for u in urls) and any(x.get("username") == "u-short" for x in ice["iceServers"]), ice
        n = len(seen); ok(api("/calls/ice", token=milo)); assert len(seen) == n, "credentials are cached, not fetched per call"
        assert seen[-1][0] == "/v1/turn/keys/key-abcdef12/credentials/generate-ice-servers" and seen[-1][2] == {"ttl": 86400}, seen[-1]
        with sync_playwright() as p:
            b = p.chromium.launch(args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"])
            a = login(b, "Milo", milo); c = login(b, "Maya", maya)

            # ---- Friends sits in the user bar, away from Report a bug and Help ----
            until(a, "!!document.querySelector('#ub-acts #ppl-btn')", "Friends is in the user bar")
            assert not a.evaluate("!!document.querySelector('.titlebar #ppl-btn')"), "Friends left the top bar"
            r = a.evaluate("(() => { const p = document.querySelector('#ppl-btn').getBoundingClientRect(), g = document.querySelector('#bug-top').getBoundingClientRect(); return { px: p.left, py: p.top, gy: g.top }; })()")
            assert r["px"] < 400 and r["py"] > 600 and r["gy"] < 60, r
            a.click("#ppl-btn"); until(a, "!document.querySelector('#ppl-panel').hidden", "People opens from the user bar"); a.keyboard.press("Escape")
            a.evaluate("document.querySelector('#ppl-close') && !document.querySelector('#ppl-panel').hidden && document.querySelector('#ppl-close').click()")

            # ---- the tree ----
            secs = a.evaluate("[...document.querySelectorAll('.crl-tree .crl-h')].map(e => e.textContent.trim())")
            assert secs[:3] == ["Text channels", "Voice channels", "Direct messages"], secs
            assert a.evaluate("[...document.querySelectorAll('.crl-tree [data-stream]')].map(e => e.dataset.stream)")[:1] == ["general"]
            shot(a, "01-tree")
            ok(api("/channels", "POST", {"name": "art"}, token=milo))
            a.evaluate("TribeChannels.load()"); c.evaluate("TribeChannels.load()")
            until(c, "[...document.querySelectorAll('.crl-tree [data-stream]')].some(e => e.textContent.includes('art'))", "a new channel shows for Maya")
            c.locator(".crl-tree [data-stream^='ch:']").first.click()
            until(c, "TribeDM.current() !== 'general'", "clicking a channel opens it")
            c.locator(".crl-tree [data-stream='general']").click(); until(c, "TribeDM.current() === 'general'", "back to general")
            c.click("[data-crl-toggle='text']"); assert c.locator(".crl-tree [data-stream='general']").count() == 0, "Text channels collapses"
            c.click("[data-crl-toggle='text']"); assert c.locator(".crl-tree [data-stream='general']").count() == 1
            assert a.locator("[data-crl-add='text']").count() == 1, "the owner gets + New channel"

            # ---- the voice page before anyone joins: Milo picks mute first ----
            a.click("#ub-mute"); assert a.get_attribute("#ub-mute", "aria-pressed") == "true", "mute before a call"
            c.evaluate("TribeVoiceRoom.open()"); until(c, "document.body.classList.contains('voice-room-open')", "the voice page opens")
            assert "No one is in voice yet" in c.inner_text("#voice-room"), "empty state"
            shot(c, "02-voice-empty")
            c.evaluate("TribeVoiceRoom.close()")

            # ---- Milo joins with one click ----
            a.click(".crl-tree [data-crl-voice]")
            until(a, "TribeHuddle.inCall() && document.querySelector('#voice-bar')", "Milo is in voice with the voice bar")
            assert "Voice connected" in a.inner_text("#voice-bar") and "General / " in a.inner_text("#voice-bar")
            until(a, "TribeHuddle.me().muted === true", "mute picked before joining is applied")
            until(c, "[...document.querySelectorAll('[data-crl-vm]')].some(e => e.textContent.includes('Milo'))", "Maya sees Milo under General")
            until(c, "/^\\d+:\\d\\d$/.test((document.querySelector('[data-crl-time]') || {}).textContent || '')", "a live timer beside General")
            until(c, "!!document.querySelector('[data-crl-vm] .off')", "Maya sees Milo muted")
            a.click("#ub-mute"); until(c, "!document.querySelector('[data-crl-vm] .off')", "unmute reaches Maya")
            shot(a, "03-in-voice")

            # ---- Maya joins from the page ----
            c.evaluate("TribeVoiceRoom.open()"); c.wait_for_selector("#voice-room .vx-join")
            c.locator("#voice-room .vx-join").first.click()
            until(c, "TribeHuddle.inCall() && document.querySelectorAll('#voice-room .vx-tile').length >= 2", "Maya's stage has both tiles")
            until(a, "document.querySelectorAll('[data-crl-vm]').length === 2", "both under General for Milo")
            # deafen from the user bar
            c.click("#ub-deaf"); until(a, "[...document.querySelectorAll('[data-crl-vm]')].some(e => e.textContent.includes('Maya') && e.querySelector('.off'))", "Milo sees Maya deafened")
            c.click("#ub-deaf"); until(c, "TribeHuddle.me().deaf === false", "undeafen")

            # ---- chat beside the stage ----
            a.evaluate("TribeVoiceRoom.open()"); a.wait_for_selector("#vx-in")
            assert "Welcome to General!" in a.inner_text("#voice-room .vx-chat")
            a.fill("#vx-in", "can you hear me?"); a.press("#vx-in", "Enter")
            until(c, "document.querySelector('#voice-room .vx-chat').textContent.includes('can you hear me?')", "chat beside the stage reaches Maya")
            c.click("[data-vx='chat-x']"); assert not c.evaluate("document.querySelector('#voice-room').classList.contains('chat-on')"), "x closes the chat"
            a.fill("#vx-in", "second line"); a.press("#vx-in", "Enter")
            until(c, "!document.querySelector('#voice-room .vx-badge').hidden", "a badge while the chat is closed")
            c.click("[data-vx='chat']"); until(c, "document.querySelector('#voice-room .vx-chat').textContent.includes('second line')", "chat comes back")

            # ---- camera: on from the voice bar, shows at once ----
            a.evaluate("TribeVoiceRoom.close()")
            a.click("#voice-bar [data-vb='cam']")
            until(a, "document.body.classList.contains('voice-room-open')", "camera on opens the voice page")
            until(a, "(() => { const v = document.querySelector('#voice-room .vx-tile.has-video video'); return !!v && !!v.srcObject && v.videoWidth > 0; })()", "your camera plays on your tile", 12000)
            until(c, "!!document.querySelector('#voice-room .vx-tile.has-video video')", "Maya gets Milo's camera tile", 15000)
            shot(a, "04-camera")
            a.click("[data-vx='cam']"); until(a, "!TribeHuddle.me().video", "camera off")

            # ---- captions ----
            a.click("[data-vx='cc']")
            until(c, "!document.querySelector('#voice-room .vx-cc').hidden", "captions show on Maya's stage too")
            until(a, "window.__fakeSpeech.active()", "Milo's mic is captioned")
            a.evaluate("window.__fakeSpeech.say('the build is green')")
            until(c, "document.querySelector('#voice-room .vx-cc').textContent.includes('the build is green')", "a spoken line reaches Maya's captions")
            assert "Milo" in c.inner_text("#voice-room .vx-cc")
            shot(c, "05-captions")
            # a recognizer that can't reach its service (the desktop app's WebView2) says so
            c.evaluate("window.__srFail = 'network'")
            until(c, "window.__fakeSpeech.active()", "Maya's mic is captioned too")
            c.evaluate("window.__fakeSpeech.end()")
            until(c, "document.querySelector('#voice-room .vx-cc').textContent.includes('can’t reach its service')", "plain words when captions can't work here", 20000)
            a.click("[data-vx='cc']"); until(a, "document.querySelector('#voice-room .vx-cc').hidden", "captions off")

            # ---- screen share picker ----
            a.click("[data-vx='share']"); a.wait_for_selector("#vx-share")
            assert a.locator("#vx-share .vx-sh-opt").count() == 3 and a.locator("#vx-share [data-q]").count() == 3
            a.click("#vx-share [data-surface='monitor']"); a.click("#vx-share [data-q='text']")
            shot(a, "06-share-picker")
            a.click("#vx-share [data-sh='go']")
            until(a, "TribeHuddle.me().sharing", "sharing")
            o = a.evaluate("window.__shareOpts")
            assert o["video"]["displaySurface"] == "monitor" and o["video"]["frameRate"]["max"] == 5, o
            until(c, "!!document.querySelector('#voice-room .vx-tile.screen')", "Maya sees the screen tile", 15000)
            a.click("[data-vx='share']"); until(a, "!TribeHuddle.me().sharing", "share stops")

            # ---- more menu, disconnect ----
            a.click("[data-vx='more']"); assert a.locator(".vx-pop button").count() == 3; a.keyboard.press("Escape")
            a.click("#voice-bar [data-vb='leave']")
            until(a, "!TribeHuddle.inCall() && !document.querySelector('#voice-bar')", "Disconnect leaves")
            until(c, "document.querySelectorAll('[data-crl-vm]').length === 1", "Maya sees Milo leave")
            c.click("[data-vx='leave']"); until(c, "document.querySelector('#voice-room').textContent.includes('No one is in voice yet')", "empty again")

            # ---- phone ----
            pctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
            pctx.add_init_script(f"try {{ localStorage.setItem('tribecode.settings.v1', JSON.stringify({{name:'Maya', onboarded:true, theme:'dark', server:{{url:'{BASE}', token:'{maya}'}}, checklist:{{setup:true}}, tour:{{done:true}}}})); }} catch (e) {{}}")
            ph = pctx.new_page(); ph.on("pageerror", lambda e: errors.append(f"phone pageerror: {e}"))
            ph.goto(BASE + "/?skipIntro=1"); ph.wait_for_timeout(2500)
            ph.evaluate("TribeVoiceRoom.open()"); ph.wait_for_timeout(500)
            sw = ph.evaluate("document.documentElement.scrollWidth")
            assert sw <= 391, f"no sideways scroll on a phone: {sw}"
            assert not ph.evaluate("!!document.querySelector('#ub-acts #ppl-btn')"), "phones keep People in the top bar"
            b.close()
        assert not errors, "\n".join(errors)
        print("e2e_tribe_chat: OK (Cloudflare relay, friends in the user bar, channel tree, voice join/timer/mute/deafen, voice bar, voice page + chat, camera, captions + plain failure, share picker, disconnect, phone 390)")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
