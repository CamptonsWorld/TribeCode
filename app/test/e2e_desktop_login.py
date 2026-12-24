"""Log in on the desktop app when your tribe isn't running (fix/desktop-login).

After the app's data was cleared, or with the settings of a project that was kept on this device and is gone (server
https://offline-demo.tribecode.invalid), nothing ran on localhost and every way in failed quietly. Now the tribe on this
computer starts by itself. With Host switched off nothing starts: Log in says why, and "Sign in on this computer" starts
the tribe in its folder and signs the host back in.

Reuses the desktop simulation from e2e_demo_desktop.py (http://tauri.localhost/ under the app's CSP, Tauri stubs); the
stubbed host_start really starts the tribe server, as the sidecar does.
Usage: python app/test/e2e_desktop_login.py
"""
import json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
import e2e_demo_desktop as dd

CHROME = os.environ.get("TRIBE_CHROME", "/usr/bin/google-chrome")
FIRST = "localStorage.setItem('tribecode.personalized', '1'); localStorage.setItem('tribecode.flint.tour', 'done'); localStorage.setItem('tribecode.firstrun.done', '1');"
# what the PC had: the settings of a project kept on this device, without the project, hosting off
LEFTOVER = """if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1');
  localStorage.setItem('tribecode.settings.v1', JSON.stringify({ onboarded: true, name: 'Campw', server: { url: 'https://offline-demo.tribecode.invalid', token: 'offline-demo' }, hosting: false, hostOff: false, tour: { done: true } }));
  localStorage.setItem('tribecode.accounts.v1', JSON.stringify({ accounts: [{ id: 'dev:https://offline-demo.tribecode.invalid:me', kind: 'device', tribes: ['x'], name: 'Campw', member: 'me', server: { url: 'https://offline-demo.tribecode.invalid', token: 'offline-demo' } }], current: 'dev:https://offline-demo.tribecode.invalid:me', mode: 'signedin' })); }"""


def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-dlogin-"))
    env = {**os.environ, "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "NO_PROXY": "127.0.0.1,localhost"}
    procs, errors = [], []

    def start(port, tribe):
        procs.append(subprocess.Popen(["node", str(dd.ROOT / "server" / "index.js"), "--port", str(port), "--dir", str(tribe), "--name", "Camp Tribe", "--ui", str(dd.UI), "--ollama", "http://localhost:9"],
                                      stdout=open(tmp / "log", "a"), stderr=subprocess.STDOUT, env=env))
        for _ in range(80):
            try: urllib.request.urlopen(f"http://localhost:{port}/api/health", timeout=1); return
            except Exception: time.sleep(0.25)
        raise AssertionError("the tribe server did not start")

    def stop_all():
        for p in procs: p.kill()
        for p in procs: p.wait()
        procs.clear()

    try:
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME if Path(CHROME).exists() else None, args=["--no-proxy-server", "--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights,IsolateSandboxedIframes"])
            for n, (case, seed) in enumerate((("a cleared app", ""), ("the leftover of a device-only project", LEFTOVER), ("Host switched off", LEFTOVER.replace("hostOff: false", "hostOff: true")))):
                tribe = tmp / f"tribe-{n}"
                # a tribe made on this computer before, with Campton as its host, not running now
                start(4747, tribe)
                req = urllib.request.Request("http://localhost:4747/api/bootstrap", data=json.dumps({"name": "Campton", "tribe": "Camp Tribe"}).encode(), headers={"Content-Type": "application/json"})
                urllib.request.urlopen(req).read(); stop_all(); time.sleep(0.5)
                stub = """
                  Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
                  window.__TAURI_INTERNALS__ = {}; window.__started = 0;
                  window.__TAURI__ = { core: { invoke: async (c, a) => {
                      if (c === 'host_start') { await fetch('http://tauri.localhost/__start?port=' + a.port); window.__started++; return 'http://localhost:' + a.port; }
                      if (c === 'host_log') return []; if (c === 'host_status') return window.__started ? 4747 : null; return null; } },
                    app: { getVersion: async () => '%s' }, path: { homeDir: async () => '/home/x' },
                    window: { getCurrentWindow: () => ({ close: async () => {}, minimize: async () => {}, toggleMaximize: async () => {} }) },
                    event: { listen: async () => () => {} }, shell: { open: async () => {} } };
                  try { %s %s } catch (e) {}
                """ % (dd.VERSION, seed, FIRST)

                def route(r, *_):
                    if "/__start" in r.request.url:
                        port = int(r.request.url.split("port=")[1])
                        try: urllib.request.urlopen(f"http://localhost:{port}/api/health", timeout=1)
                        except Exception: start(port, tribe)
                        return r.fulfill(status=200, body="ok")
                    return dd.serve(r)

                ctx = b.new_context(viewport={"width": 1440, "height": 900}); ctx.add_init_script(stub); ctx.route("http://tauri.localhost/**", route)
                pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(f"{case}: {e}"))
                pg.goto("http://tauri.localhost/?skipIntro=1")
                dd.until(pg, "!!(window.TribeAccounts && window.TribeApp && TribeApp.view())", 30, "the app is up")
                pg.wait_for_timeout(1500)
                if "hostOff: true" in seed:
                    assert not pg.evaluate("TribeClient.connected()") and not pg.evaluate("__started"), f"{case}: nothing runs"

                    # Log in says why there is no password or provider sign-in
                    pg.evaluate("TribeAccounts.login()")
                    dd.until(pg, "!!document.querySelector('#ac-down')", 10, f"{case}: Log in explains the tribe isn't running")
                    assert "isn't running" in pg.evaluate("document.querySelector('#ac-down').textContent")

                    # Sign in on this computer starts the tribe and signs the host back in
                    pg.evaluate("document.querySelector(\"#ac-login [data-ac='host']\").click()")
                # otherwise (desktop-home-easy) the tribe starts by itself and the host is back in, no Log in needed
                dd.until(pg, "!!(window.TribeClient && TribeClient.connected() && (TribeClient.state().me || {}).role === 'host')", 60, f"{case}: signed back in as the host")
                st = pg.evaluate("({ name: TribeClient.state().me.name, tribe: TribeClient.state().tribe.name, base: TribeClient.base(), mode: TribeAccounts.mode(), s: JSON.parse(localStorage.getItem('tribecode.settings.v1')) })")
                assert st["name"] == "Campton" and st["tribe"] == "Camp Tribe" and st["base"] == "http://localhost:4747" and st["mode"] == "signedin", st
                assert st["s"]["hosting"] and st["s"]["tribeHere"], "the next launch starts the tribe by itself"
                ctx.close(); stop_all()
            b.close()
        assert not errors, errors
        print("e2e_desktop_login: OK (a cleared app and one with an old leftover start their tribe by themselves; with Host switched off Log in explains, and Sign in on this computer starts the tribe and signs the host back in)")
    finally:
        stop_all()


if __name__ == "__main__":
    main()
