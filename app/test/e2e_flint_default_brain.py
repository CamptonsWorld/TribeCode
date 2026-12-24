"""Flint's default brain (app/ui/brainpick.js, app/ui/flint.js; wave 4 of docs/AI-HELPERS-AND-OVERSIGHT.md).

With nothing picked and no brain in the tribe, on a device that can run the built-in model, Flint asks once: what it
is, how big, that it stays on the device. Give me a brain downloads it (a stand-in worker here, never the internet),
Flint says he is ready, and his next answer comes from the built-in model and says so. From then on, with nothing
picked, the built-in model is used by itself. Not now is remembered, and he does not ask again. He does not ask where
the device can't run it, and never an automated browser unless ?brainoffer=1.
Usage: python3 app/test/e2e_flint_default_brain.py   (TRIBE_PORT_OFFSET to run beside other suites)
"""
import json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 6810 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"
SEED = "try { if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify(%s)) } catch (e) {}"
# a graphics chip that answers, and a worker that plays the built-in model: ready at once, then one sentence
GPU = "Object.defineProperty(navigator, 'gpu', { configurable: true, value: { requestAdapter: async () => ({ features: new Set(), limits: {} }) } });"
WORKER = """(() => { const Real = window.Worker; window.Worker = function (url, o) { if (!/brainworker/.test(String(url))) return new Real(url, o);
  const w = { onmessage: null, onerror: null, terminate() {}, postMessage(m) { setTimeout(() => { const say = d => w.onmessage && w.onmessage({ data: d });
    if (m.type === 'load') { window.__brainLoads = (window.__brainLoads || 0) + 1; say({ type: 'progress', p: 0.5, text: 'half' }); say({ type: 'ready' }); }
    if (m.type === 'chat') { say({ type: 'delta', id: m.id, text: 'A stand-in answer.' }); say({ type: 'done', id: m.id }); } }, 30); } }; return w; }; })();"""
BRAIN = "() => window.TribeClient && TribeClient.connected() && window.TribeFlint && window.TribeBrain"
texts = "TribeFlint.thread().filter(m => m.who === 'flint').map(m => m.text)"
offers = "TribeFlint.thread().filter(m => /think on this device instead/.test(m.text || '')).length"


def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-fdb-", dir="/tmp"))
    env = {**os.environ, "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "NO_PROXY": "127.0.0.1,localhost"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], stdout=open(tmp / "server.log", "w"), stderr=subprocess.STDOUT, env=env)
    errors = []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(BASE + "/api/health"); break
            except Exception: time.sleep(0.1)
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])

            def page(scripts, query="", settings=None):
                pg = b.new_context(viewport={"width": 1400, "height": 900}).new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
                pg.add_init_script(SEED % json.dumps(settings or {"name": "Maya", "onboarded": True, "tour": {"done": True}}))
                for s in scripts: pg.add_init_script(s)
                pg.goto(BASE + "/?skipIntro=1" + query); pg.wait_for_function(BRAIN, timeout=20000); pg.wait_for_timeout(1500)
                return pg

            # ---------- he asks once ----------
            pg = page([GPU, WORKER], "&brainoffer=1")
            pg.wait_for_function(offers + " === 1", timeout=10000)
            tok = pg.evaluate("TribeStore.get().server.token"); keep = {"name": "Maya", "onboarded": True, "tour": {"done": True}, "server": {"url": BASE, "token": tok}}
            m = pg.evaluate("TribeFlint.thread().filter(m => /think on this device instead/.test(m.text || ''))[0]")
            assert "basic mode" in m["text"] and "one-time download of about 500 MB" in m["text"] and "nothing you ask leaves this device" in m["text"], m["text"]
            assert [a["label"] for a in m["acts"]] == ["Give me a brain", "Not now"], m["acts"]
            assert pg.evaluate("TribeBrain.picked()") == "" and pg.evaluate("TribeBrain.choice()") == "host", "nothing is picked for the person yet"
            assert pg.evaluate("window.__brainLoads || 0") == 0, "nothing is downloaded before a yes"

            # ---------- yes ----------
            pg.evaluate("[...document.querySelectorAll('.fl-acts button')].find(x => x.textContent.trim() === 'Give me a brain').click()")
            pg.wait_for_function(texts + ".some(t => /Ready. I think on this device now/.test(t))", timeout=10000)
            assert pg.evaluate("TribeBrain.choice()") == "browser" and pg.evaluate("window.__brainLoads") == 1
            assert pg.evaluate("localStorage.getItem('tribecode.flint.brain.have')") == "1"
            assert pg.evaluate("TribeFlint.status().browser") is True, "Flint's status says built in"
            pg.evaluate("TribeFlint.ask('why is the sky blue on a clear day')")
            pg.wait_for_function("TribeFlint.thread().some(m => m.text === 'A stand-in answer.' && /in your browser/.test(m.via || ''))", timeout=10000)
            pg.reload(); pg.wait_for_function(BRAIN, timeout=20000); pg.wait_for_timeout(1500)
            assert pg.evaluate(offers) == 1, "he does not ask again"

            # ---------- with nothing picked, a device that has the model uses it ----------
            pg.evaluate("localStorage.removeItem('tribecode.flint.brain'); localStorage.removeItem('tribecode.flint.brain.asked')")
            pg.reload(); pg.wait_for_function(BRAIN, timeout=20000); pg.wait_for_timeout(1500)
            assert pg.evaluate("TribeBrain.picked()") == "" and pg.evaluate("TribeBrain.choice()") == "browser", "the built-in model by itself"
            assert pg.evaluate(offers) == 1, "and no second offer"

            # ---------- not now ----------
            p2 = page([GPU, WORKER], "&brainoffer=1", keep)
            p2.wait_for_function(offers + " === 1", timeout=10000)
            p2.evaluate("[...document.querySelectorAll('.fl-acts button')].find(x => x.textContent.trim() === 'Not now').click()")
            p2.wait_for_function(texts + ".some(t => /under Flint's brain whenever you want it/.test(t))", timeout=10000)
            assert p2.evaluate("window.__brainLoads || 0") == 0 and p2.evaluate("TribeBrain.choice()") == "host"
            p2.reload(); p2.wait_for_function(BRAIN, timeout=20000); p2.wait_for_timeout(1500)
            assert p2.evaluate(offers) == 1, "Not now is remembered"

            # ---------- where it can't run, and an automated browser ----------
            p3 = page([WORKER], "&brainoffer=1", keep)
            assert p3.evaluate(offers) == 0, "no offer on a device with no graphics chip"
            p4 = page([GPU, WORKER], "", keep)
            assert p4.evaluate(offers) == 0, "no offer to an automated browser"
            b.close()
        assert not errors, errors
        print("e2e_flint_default_brain: OK")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
