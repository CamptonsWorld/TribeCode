"""Flint's local model ships with TribeCode (feat/live-preview: server/flintmodel.js, app/ui/flintmodel.js, flintsetup.js).

The install carries the model in app/ui/flint-model (scripts/build-sidecar.js runs scripts/fetch-flint-model.js), so:
 - GET /api/flint/model says it is hosted and bundled
 - a member's browser takes it from its own host by itself, with no button pressed
 - nobody is offered a download: no Home banner after making a tribe, no Getting started row, no re-offer in chat
The fixture model (app/test/fixtures/flint-model) stands in for the real one and is removed afterwards.
Usage: python app/test/e2e_flint_bundled.py
"""
import json, os, shutil, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OFF = int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
PORT = 6961 + OFF; BASE = f"http://localhost:{PORT}"
DEST = ROOT / "app" / "ui" / "flint-model"
FILES = ("model.safetensors", "tokenizer.json", "config.json")


def api(path, token=None):
    h = {"Authorization": "Bearer " + token} if token else {}
    with urllib.request.urlopen(urllib.request.Request(BASE + "/api" + path, headers=h), timeout=20) as r: return json.loads(r.read() or b"{}")


def main():
    had = [f for f in FILES if (DEST / f).exists()]
    if had: print("e2e_flint_bundled: skipped, a real model is in app/ui/flint-model"); return
    for f in FILES: shutil.copy(ROOT / "app" / "test" / "fixtures" / "flint-model" / f, DEST / f)
    tmp = tempfile.mkdtemp(prefix="tribe-bundled-", dir="/tmp"); errors = []
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", tmp, "--ollama", "http://localhost:9"], stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT,
                           env={**os.environ, "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_FLINT_BUNDLED": "1", "NO_PROXY": "127.0.0.1,localhost"})
    try:
        for _ in range(160):
            try: api("/health"); break
            except Exception: time.sleep(0.25)
        req = urllib.request.Request(BASE + "/api/bootstrap", method="POST", data=json.dumps({"name": "Milo"}).encode(), headers={"Content-Type": "application/json"})
        tok = json.loads(urllib.request.urlopen(req, timeout=20).read())["token"]
        info = api("/flint/model", tok)
        assert info["hosted"] and info["bundled"] and info["base"] == "/api/flint/model/file/", info
        print("ok  the host says the model came with TribeCode")
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            ctx = b.new_context(viewport={"width": 1280, "height": 860})
            ctx.add_init_script("try{if(!sessionStorage.getItem('t')){sessionStorage.setItem('t','1');localStorage.setItem('tribecode.settings.v1',JSON.stringify({name:'Milo',color:'#F26B1D',onboarded:true,theme:'dark',tour:{done:true},server:{url:%s,token:%s}}))}}catch(e){}" % (json.dumps(BASE), json.dumps(tok)))
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(BASE + "/?skipIntro=1#/hub")
            pg.wait_for_function("window.TribeFlintModel && TribeFlintModel.status().ready", timeout=45000)
            st = pg.evaluate("TribeFlintModel.status()"); assert st["installed"] and st["installed"]["dim"] == 64, st
            assert pg.locator("#fmd, .fmd").count() == 0, "no download sheet opened"
            print("ok  the browser took the model from its own host by itself:", st["installed"]["name"])
            pg.evaluate("dispatchEvent(new CustomEvent('tribe-project-created', { detail: { name: 'X' } }))"); pg.wait_for_timeout(600)
            assert pg.locator("#fs-step").count() == 0 and "Download now" not in pg.inner_text("body"), "no banner offering a download"
            assert pg.evaluate("TribeFlintSetup.stepRow()") == "" and pg.evaluate("TribeFlintSetup.missed({ say(){}, act(){} })") is False, "no step row, no re-offer"
            print("ok  nobody is offered a download (no banner, no Getting started row, no re-offer in chat)")
            b.close()
        assert not errors, errors
        print("e2e_flint_bundled: OK")
    finally:
        srv.terminate()
        for f in FILES:
            try: (DEST / f).unlink()
            except FileNotFoundError: pass


if __name__ == "__main__":
    main()
