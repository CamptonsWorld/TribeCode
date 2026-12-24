"""End-to-end: a picture or a file in a doc opens for everybody (md.js link(), dropzone.js, media.js).

The host works at localhost, a friend at the tribe's other address. The host drops a picture and a file into a doc: the text
keeps plain links, no key of anybody's, and the friend sees the picture and opens the file. Links that hold a signature from
last week, the address of an old tunnel or no address at all (a voice note's) open too. An address of somebody else's website
stays as it is, and a link on a page that has been open for long is signed again when it is pressed.

Usage: python app/test/e2e_doc_files.py"""
import base64, json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 5909 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"; AWAY = f"http://friend.test:{PORT}"
PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
DROP = """png => { const dt = new DataTransfer(), el = document.querySelector('#doc-body'), r = el.getBoundingClientRect();
  dt.items.add(new File([Uint8Array.from(atob(png), c => c.charCodeAt(0))], 'lamp.png', { type: 'image/png' })); dt.items.add(new File(['oil and wick'], 'parts.txt', { type: 'text/plain' }));
  for (const t of ['dragenter', 'dragover', 'drop']) el.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.x + 20, clientY: r.y + 20 })); }"""


def api(path, tok=None, method="GET", body=None):
    h = {"Content-Type": "application/octet-stream" if isinstance(body, bytes) else "application/json", **({"Authorization": "Bearer " + tok} if tok else {})}
    with urllib.request.urlopen(urllib.request.Request(BASE + "/api" + path, method=method, headers=h, data=body if body is None or isinstance(body, bytes) else json.dumps(body).encode()), timeout=20) as r: return json.loads(r.read() or b"{}")


def person(b, at, tok):
    ctx = b.new_context(viewport={"width": 1280, "height": 820})
    ctx.add_init_script("try{localStorage.setItem('tribecode.intro.v1','{\"home\":1}');localStorage.setItem('tribecode.settings.v1',JSON.stringify({name:'x',onboarded:true,tour:{done:true},server:{url:'%s',token:'%s'}}))}catch{}" % (at, tok))
    pg = ctx.new_page(); pg.goto(at + "/?skipIntro=1"); pg.wait_for_function("!!(window.TribeClient && TribeClient.connected() && TribeClient.state().me && window.TribeDocs && window.TribeDropZone && document.body.dataset.view)", timeout=20000)
    return pg


def read(pg, slug):
    pg.evaluate("s => { TribeApp.show('docs'); return TribeDocs.open(s); }", slug); pg.wait_for_selector("[data-mode=read]", timeout=15000); pg.click("[data-mode=read]"); pg.wait_for_selector("#doc-read a", timeout=15000)


def opens(pg, name):
    with pg.context.expect_page() as p: pg.click(f"#doc-read a:text-is('{name}')")
    p.value.wait_for_load_state(); r = p.value.inner_text("body").strip(); p.value.close(); return r


def main():
    tmp = tempfile.mkdtemp(prefix="tribe-doc-files-"); env = {**os.environ, "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", tmp + "/tribe", "--ollama", "http://localhost:9"], stdout=open(tmp + "/log", "w"), stderr=subprocess.STDOUT, env=env)
    try:
        for _ in range(80):
            try: api("/health"); break
            except Exception: time.sleep(0.2)
        tok = api("/bootstrap", method="POST", body={"name": "Camp", "tribe": "Lamp Makers"})["token"]; noor = api("/join", method="POST", body={"code": api("/invites", tok, "POST", {})["invite"]["code"], "name": "Noor"})["token"]
        voice = api("/uploads?name=note.txt&scope=project", tok, "POST", b"hello from the shed")["file"]["id"]
        slug = api("/docs", tok, "POST", {"title": "Lamps", "body": f"[last week]({BASE}/api/uploads/{voice}/raw?mt=mt1.camp.1.abc.def)\n\n[old tunnel](https://old-tunnel.example/api/uploads/{voice}/raw)\n\n[listen](/api/uploads/{voice}/raw)\n\n[their site](https://example.com/api/uploads/readme/raw)\n\n[not a file](/api/me)\n"})["doc"]["slug"]
        with sync_playwright() as p:
            b = p.chromium.launch(channel="chrome", args=["--no-proxy-server", "--host-resolver-rules=MAP friend.test 127.0.0.1"])
            host = person(b, BASE, tok); host.evaluate("s => { TribeApp.show('docs'); return TribeDocs.open(s); }", slug); host.wait_for_selector("#doc-body", timeout=15000); host.wait_for_timeout(300)
            host.evaluate(DROP, PNG); host.wait_for_function("(v => v.includes('![lamp.png](') && v.includes('[parts.txt]('))(document.querySelector('#doc-body').value || '')", timeout=15000)
            host.evaluate("TribeDocs.saveNow()"); text = ""
            for _ in range(40):
                text = api("/docs/" + slug, tok)["doc"]["body"]
                if "parts.txt" in text: break
                host.wait_for_timeout(200)
            mine = [l for l in text.split("\n") if "lamp.png" in l or "parts.txt" in l]; assert len(mine) == 2 and all("/api/uploads/" in l and "mt=" not in l and "token=" not in l for l in mine), ("a doc holds nobody's key", mine)
            for who, pg in (("host", host), ("friend", person(b, AWAY, noor))):
                read(pg, slug); pg.wait_for_function("(i => i && i.complete && i.naturalWidth > 0)(document.querySelector('#doc-read img.md-img'))", timeout=15000)
                assert opens(pg, "parts.txt") == "oil and wick", who
                for name in ("last week", "old tunnel", "listen"): assert opens(pg, name) == "hello from the shed", (who, name)
                assert pg.get_attribute("#doc-read a:text-is('their site')", "href") == "https://example.com/api/uploads/readme/raw" and "[not a file](/api/me)" in pg.inner_text("#doc-read"), who
                pg.evaluate("document.querySelectorAll('#doc-read a').forEach(a => a.href = a.href.replace(/mt=mt1[^&]*/, 'mt=mt1.x.1.y.z'))"); assert opens(pg, "listen") == "hello from the shed", "signed again when it is pressed"
                print(who, "sees the picture and opens every file", flush=True)
            b.close()
    finally: srv.terminate()
    print("PASS e2e_doc_files")


if __name__ == "__main__": main()
