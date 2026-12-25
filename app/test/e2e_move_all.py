"""End-to-end: everything you made alone comes along when your tribe moves (app/ui/moveover.js, server/soloimport.js).

A tribe that is only in this browser gets one of everything: a file, pictures, a voice note and a file in the chat, a doc with
a picture and a comment, a pin, an idea, two whiteboards, a sketch, notes, a money entry, a date, cards on the dashboard, a
phrase for Flint, a comment on the website, a profile and an archived project. Then:
  1. the connection breaks half way: the app says so, and this device still has it all
  2. Try again goes on where it stopped: the tribe on this computer has everything, once, and links to a file still open
  3. a tribe refuses one file: everything else is there, the file is named, and the project waits on this device until
     "Where is my stuff?" brings the rest
  4. a tribe with an older TribeCode: chat files land in Files, and what it can't take is named and stays here
  5. the call behind it: only who moved a project brings its files, only files a message names, only real pictures

Usage: python app/test/e2e_move_all.py"""
import base64, json, os, subprocess, sys, tempfile, time, urllib.error, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 5907 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"
PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
UP = "!!(window.TribeOffline && TribeClient.connected() && TribeClient.state().me && window.TribeProjects && TribeProjects.loaded() && document.body.dataset.view)"
HAVE = """const C = TribeClient, pid = TribeOffline.state().current, A = (p, method, body, project) => fetch(C.base() + '/api' + p, { method: method || 'GET', headers: { 'Content-Type': 'application/json', 'X-Project': project || pid }, ...(body ? { body: JSON.stringify(body) } : {}) }).then(async r => { const d = await r.json(); if (!r.ok) throw new Error(p + ' ' + d.error); return d; });
  const up = (name, scope, body, project) => fetch(C.base() + `/api/uploads?name=${encodeURIComponent(name)}&scope=${scope}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Project': project || pid }, body }).then(r => r.json()).then(d => d.file.id), picture = new Blob([Uint8Array.from(atob(png), c => c.charCodeAt(0))], { type: 'image/png' });"""
EVERYTHING = "async png => { " + HAVE + """
  const lantern = await up('lantern.png', 'project', picture), wall = await up('wall.png', 'project', picture); await up('my-list.txt', 'me', new Blob(['milk']));
  await A('/docs', 'POST', { title: 'Look', body: `![lantern](${C.base()}/api/uploads/${lantern}/raw)` });
  const look = (await A('/docs')).docs.find(d => d.title === 'Look').slug; await A(`/docs/${look}/comments`, 'POST', { body: 'make it warmer', quote: 'Look' });
  await A('/chat/general/image', 'POST', { data: png, mime: 'image/png', text: 'the first lantern' }); await A('/chat/general/image', 'POST', { data: png, mime: 'image/png', text: '' });
  await A('/chat/general/images', 'POST', { items: [{ data: png, mime: 'image/png' }, { data: png, mime: 'image/png' }], text: 'two of them' });
  await A('/chat/general/file', 'POST', { data: btoa('level one'), mime: 'text/plain', name: 'level.txt', text: '' });
  await A('/chat/general/voice', 'POST', { data: btoa('voice'), mime: 'audio/webm;codecs=opus', dur: 4, transcript: 'we need more lamps' });
  const owl = (await A('/tasks', 'POST', { title: 'paint the owl', assignee: 'me', type: 'design', due: '2027-01-05' })).task.id; await A('/tasks/' + owl, 'PATCH', { labels: ['night'], subtasks: [{ t: 'eyes', done: true }, { t: 'wings', done: false }], doer: 'me' }); await A('/pins', 'POST', { surface: 'preview', target: { href: '/' }, text: 'too dark here' }); await A('/proposals', 'POST', { title: 'Two players', body: 'why not' });
  await A('/scratch', 'PUT', { notes: [{ text: 'remember the owl' }] }); await A('/profile', 'PATCH', { bio: 'I paint lamps' }); await A('/flint/learned', 'POST', { say: 'lamp time', means: 'open the whiteboard' });
  await A('/whiteboard'); await A('/whiteboard/main/ops', 'POST', { ops: [{ id: 'sticky1', t: 'sticky', v: 1, x: 1, y: 1, w: 99, h: 99, text: 'board words' }, { id: 'image1', t: 'image', src: wall, v: 1, x: 1, y: 1, w: 50, h: 50 }] });
  const second = (await A('/whiteboard', 'POST', { name: 'Second board' })).board.id; await A(`/whiteboard/${second}/ops`, 'POST', { ops: [{ id: 'text1', t: 'text', v: 1, x: 1, y: 1, w: 99, h: 20, text: 'more words' }] });
  await A('/canvas'); await A('/canvas/main/ops', 'POST', { ops: [{ id: 'box1', t: 'rect', v: 1, x: 1, y: 1, w: 99, h: 99, name: 'a box' }] });
  await A(`/projects/${pid}/ledger`, 'POST', { kind: 'cost', amount: 12.5, label: 'Paint', category: 'tools', at: '2026-11-03' }); await A('/calendar', 'POST', { title: 'Playtest', start: '2027-01-05T18:00:00.000Z', duration: 60 });
  await A(`/projects/${pid}/site-comments`, 'POST', { page: 'home', block: 'b1', blockType: 'hero', label: 'Hero', text: 'bigger words', x: 0.5, y: 0.5 });
  await A(`/projects/${pid}/widgets`, 'PUT', { widgets: [{ id: 'w-list', kind: 'card', key: 'checklist', title: 'Shopping' }] }); const act = o => A('/widgets/act', 'POST', { scope: pid, wid: 'w-list', ...o });
  await act({ op: 'toggle', item: (await act({ op: 'add', text: 'oil' })).data.items[0].id }); await act({ op: 'add', text: 'wick' });
  const old = (await A('/projects', 'POST', { name: 'Old Garden' })).project.id; await up('garden.txt', 'project', new Blob(['roses']), old); await A('/tasks', 'POST', { title: 'water the plants' }, old); await A('/projects/' + old, 'PATCH', { archived: true });
  return lantern; }"""
SMALL = "async png => { " + HAVE + """
  await up('big.txt', 'project', new Blob(['too big for them'])); const pic = await up('cat.png', 'project', picture); await A('/docs', 'POST', { title: 'Cats', body: `![cat](${C.base()}/api/uploads/${pic}/raw)` });
  const cats = (await A('/docs')).docs.find(d => d.title === 'Cats').slug; await A(`/docs/${cats}/comments`, 'POST', { body: 'one more cat', quote: 'Cats' });
  await A('/chat/general/image', 'POST', { data: png, mime: 'image/png', text: 'a cat' }); await A('/scratch', 'PUT', { notes: [{ text: 'feed them' }] });
  await A('/bugs', 'POST', { title: 'No purring' }); await A('/calendar', 'POST', { title: 'Cat day', start: '2027-01-06T18:00:00.000Z' }); await A('/sched/remind', 'POST', { at: new Date(Date.now() + 864e5).toISOString(), text: 'buy cat food' }); }"""


def api(path, tok=None, project=None, method="GET", body=None, raw=False):
    h = {"Content-Type": "application/octet-stream" if isinstance(body, bytes) else "application/json", **({"Authorization": "Bearer " + tok} if tok else {}), **({"X-Project": project} if project else {})}
    try:
        with urllib.request.urlopen(urllib.request.Request(BASE + "/api" + path, method=method, headers=h, data=body if body is None or isinstance(body, bytes) else json.dumps(body).encode()), timeout=20) as r: d = r.read()
    except urllib.error.HTTPError as e: d = e.read(); return e.code if raw else json.loads(d or b"{}")
    return d if raw else json.loads(d or b"{}")


def alone(b, name, script):
    """A browser with a tribe of its own that nobody else has."""
    ctx = b.new_context(viewport={"width": 1280, "height": 820}); ctx.add_init_script("try{localStorage.getItem('tribecode.settings.v1')||localStorage.setItem('tribecode.settings.v1',JSON.stringify({name:'%s',color:'#38C6B1',onboarded:true,server:{url:'',token:''},hosting:false,tour:{done:true}}))}catch{}" % name)
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)[:200]))
    pg.goto(BASE + "/?freshopen=1&skipIntro=1"); pg.wait_for_function("!!(window.TribeLocalSetup && window.TribeMoveOver && window.TribeApp && document.body.dataset.view)", timeout=20000)
    pg.evaluate("TribeOffline.start('solo')"); pg.wait_for_function(UP + " && TribeOffline.solo()", timeout=20000)
    return pg, pg.evaluate(script, PNG)


move = lambda pg, how: pg.evaluate(f"TribeLocalSetup.host.{how}.then(d => ({{ ok: true, token: d.token, left: d.left, projects: d.projects }}), e => ({{ ok: false, error: e.message }}))")
waits = lambda pg: [p["name"] for d in pg.evaluate("TribeOffline.aside()") for p in d["projects"]]
errors = []


def there(tok, pid, names):
    """What the tribe has of the chat's pictures, voice notes and files: (words, kind, bytes)."""
    out = []
    for m in api("/chat/general", tok, pid)["messages"]:
        for x in m.get("images") or ([m["media"]] if m.get("media") else []): d = api(f"/chat/general/media/{x['file']}", tok, pid, raw=True); out.append((m.get("text") or "", x["kind"], len(d) if isinstance(d, bytes) else d))
    files = [f for f in api("/uploads", tok, pid)["project"]]; assert sorted(f["name"] for f in files) == sorted(names), (names, [f["name"] for f in files])
    return out


def whole(b):
    pg, lantern = alone(b, "Camp", EVERYTHING); say = "{ noReload: true, step: t => (window.__said = window.__said || []).push(t) }"
    # 1. the line breaks once the files are over
    pg.route("**/api/whiteboard**", lambda r: r.abort()); r = move(pg, f"computer({say})")
    assert not r["ok"] and "still safe on this device" in r["error"], r
    have = pg.evaluate("(() => { const d = TribeOffline.state(); return [TribeOffline.solo(), d.uploads.length, d.shelf.archived.length, Object.keys(d.whiteboard[d.current]).length, d.scratch.length] })()"); assert have == [True, 4, 1, 2, 1], have
    # 2. again
    pg.unroute("**/api/whiteboard**"); r = move(pg, f"computer({say})"); assert r["ok"] and r["left"] == [] and len(r["projects"]) == 2, r
    said = pg.evaluate("window.__said"); assert "Bringing your files over… 1 of 10" in said and "Done. Opening it…" in said, said
    assert waits(pg) == [] and not pg.evaluate("TribeOffline.active()") and not pg.evaluate("Object.keys(localStorage).some(k => /offlineDemo|solo|moved/.test(k))"), "nothing is left behind to clean up"
    tok, pid = r["token"], r["projects"][0]["id"]; get = lambda path: api(path, tok, pid)
    n = len(PNG) * 3 // 4 - 2; assert there(tok, pid, ["lantern.png", "wall.png"]) == [("the first lantern", "image", n), ("", "image", n), ("two of them", "image", n), ("two of them", "image", n), ("", "file", 9), ("we need more lamps", "voice", 5)]
    assert [f["name"] for f in get("/uploads")["mine"]] == ["my-list.txt"]
    look = next(d["slug"] for d in get("/docs")["docs"] if d["title"] == "Look"); assert lantern in get(f"/docs/{look}")["doc"]["body"] and len(api(f"/uploads/{lantern}/raw", tok, pid, raw=True)) == n, "the picture in the doc still opens"
    assert [t["body"] for t in get(f"/docs/{look}/comments")["threads"]] == ["make it warmer"] and [c["text"] for p in get("/pins")["pins"] for c in p["thread"]] == ["too dark here"]
    ideas = get("/proposals")["proposals"]; assert [(p["title"], p["status"]) for p in ideas] == [("Two players", "approved")], ideas
    tasks = get("/tasks")["tasks"]; assert [t["title"] for t in tasks].count("paint the owl") == 1 and next(t for t in tasks if t["title"] == "paint the owl")["assignee"], tasks
    owl = next(t for t in tasks if t["title"] == "paint the owl"); assert (owl.get("type"), owl.get("due"), owl.get("labels"), owl.get("subtasks"), owl.get("doer")) == ("design", "2027-01-05", ["night"], [{"t": "eyes", "done": True}, {"t": "wings", "done": False}], "me"), f"with its kind, date, label and steps: {owl}"
    boards = {x["name"]: get(f"/whiteboard/{x['id']}")["board"]["elements"] for x in get("/whiteboard")["boards"]}; assert sorted(boards) == ["Second board", "Team board"] and boards["Second board"]["text1"]["text"] == "more words"
    wall = boards["Team board"]["image1"]["src"]; assert boards["Team board"]["sticky1"]["text"] == "board words" and len(api(f"/uploads/{wall}/raw", tok, pid, raw=True)) == n, "with the picture on it"
    assert [x["count"] for x in get("/canvas")["files"]] == [1] and [x["text"] for x in get("/scratch")["notes"]] == ["remember the owl"] and get("/profile")["profile"]["bio"] == "I paint lamps"
    w = get(f"/projects/{pid}/widgets"); assert [(i["text"], i["done"]) for i in w["data"]["w-list"]["items"]] == [("oil", True), ("wick", False)], w
    assert [(e["label"], e["amount"], e["at"][:10]) for e in get(f"/projects/{pid}/ledger")["entries"]] == [("Paint", 12.5, "2026-11-03")] and [e["title"] for e in get("/calendar?from=2027-01-01&to=2027-02-01")["events"]] == ["Playtest"]
    assert [x["say"] for x in get("/flint/learned")["items"]] == ["lamp time"] and [c["text"] for c in get(f"/projects/{pid}/site-comments")["comments"]] == ["bigger words"]
    old = r["projects"][1]["id"]; assert [p["name"] for p in get("/projects")["projects"]] == ["My first project"] and [p["name"] for p in get("/projects/_shelf")["archived"]] == ["Old Garden"]
    assert [t["title"] for t in api("/tasks", tok, old)["tasks"]] == ["water the plants"] and [f["name"] for f in api("/uploads", tok, old)["project"]] == ["garden.txt"], "archived there too, with what is in it"
    pg.context.close(); return tok


def refused(b, tok):
    pg, _ = alone(b, "Camp", SMALL); pg.route("**/api/uploads?name=big**", lambda r: r.fulfill(status=413, content_type="application/json", body='{"error":"files up to 1 MB"}'))
    r = move(pg, f"importTo({json.dumps(BASE)}, {json.dumps(tok)}, {{ noReload: true, step() {{}} }})"); assert r["ok"] and r["left"] == ["big.txt"], r
    pid = r["projects"][0]["id"]; assert len(there(tok, pid, ["cat.png"])) == 1 and waits(pg) == ["My first project"], "the rest is there, and all of it still here"
    pg.unroute("**/api/uploads?name=big**"); pg.reload(); pg.wait_for_function(UP, timeout=20000)
    pg.wait_for_selector("#mvo-left", timeout=10000); t = pg.inner_text("#mvo-left"); assert "Still on this device" in t and "big.txt" in t, t
    pg.click("#mvo-left [data-mvo=stuff]"); pg.wait_for_selector("#stuff"); pg.click("#stuff button:has-text('Bring it into this tribe')")
    for _ in range(60):
        if not waits(pg): break
        pg.wait_for_timeout(250)
    assert waits(pg) == [] and len(there(tok, pid, ["cat.png", "big.txt"])) == 1, "the missing one followed, nothing twice"
    pg.context.close()


def older(b, tok):
    """An older TribeCode answers without projects[].media and work."""
    pg, _ = alone(b, "Camp", SMALL)
    def solo(route): d = route.fetch(); j = d.json(); [p.pop(k, None) for p in j["projects"] for k in ("media", "work")]; route.fulfill(response=d, body=json.dumps(j))
    pg.route("**/api/import/solo", solo); r = move(pg, f"importTo({json.dumps(BASE)}, {json.dumps(tok)}, {{ noReload: true, step() {{}} }})")
    assert r["ok"] and r["left"] == ["My first project: Bugs", "My first project: Reminders", "Cats: Comments", "Cats: Pictures"] and waits(pg) == ["My first project"], (r, waits(pg))
    assert "Cat day" in [e["title"] for e in api("/calendar?from=2027-01-01&to=2027-02-01", tok, r["projects"][0]["id"])["events"]], "a date is put in one by one"
    names = [f["name"] for f in api("/uploads", tok, r["projects"][0]["id"])["project"]]; assert sorted(names) == ["big.txt", "cat.png", "picture.png"], names
    pg.context.close()


def who(tok):
    noor = api("/join", method="POST", body={"code": api("/invites", tok, method="POST", body={})["invite"]["code"], "name": "Noor"})["token"]; png = base64.b64decode(PNG)
    pid = api("/import/solo", tok, method="POST", body={"draftId": "d-who000001", "projects": [{"name": "Owls", "chat": [{"by": "me", "media": {"file": "dabcdefgh12.png", "mime": "image/png", "size": len(png)}}, {"by": "me", "text": "x", "media": {"file": "../../secret.png"}}]}]})["projects"][0]["id"]
    api(f"/projects/{pid}/members", tok, method="POST", body={"member": api("/me", noor).get("member", {}).get("id")})
    bring = lambda t, file, body: api(f"/import/media?draftId=d-who000001&project={pid}&file={file}", t, method="POST", body=body, raw=True)
    assert bring(noor, "dabcdefgh12.png", png) in (403, 404) and bring(tok, "dzzzzzzzz12.png", png) == 404 and bring(tok, "..%2F..%2Fsecret.png", png) == 404 and bring(tok, "dabcdefgh12.png", b"not a picture") == 415
    assert json.loads(bring(tok, "dabcdefgh12.png", png))["ok"] and there(tok, pid, []) == [("", "image", len(png))]
    mine = api("/uploads?name=owl.png&scope=me&was=u-owl0000001", tok, method="POST", body=png)["file"]; theirs = api("/uploads?name=owl.png&scope=me&was=u-owl0000001", noor, method="POST", body=b"another owl")["file"]
    assert mine["was"] == "u-owl0000001" and "was" not in theirs and api("/uploads/u-owl0000001/raw", tok, raw=True) == png and api("/uploads/u-owl0000001/raw", noor, raw=True) == 404, "nobody takes over somebody else's link"


def main():
    tmp = tempfile.mkdtemp(prefix="tribe-move-all-")
    env = {**os.environ, "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", tmp + "/tribe", "--ollama", "http://localhost:9"], stdout=open(tmp + "/log", "w"), stderr=subprocess.STDOUT, env=env)
    try:
        for _ in range(80):
            try: api("/health"); break
            except Exception: time.sleep(0.2)
        with sync_playwright() as p:
            b = p.chromium.launch(channel="chrome", args=["--no-proxy-server"])
            tok = whole(b); print("everything arrives once, also after a break half way", flush=True)
            refused(b, tok); print("a refused file is named, waits here and follows later", flush=True)
            older(b, tok); print("an older TribeCode: files arrive, the rest is named and stays here", flush=True)
            b.close()
        who(tok); print("only their own files, only what a message names", flush=True)
        assert not errors, errors
    finally: srv.terminate()
    print("PASS e2e_move_all")


if __name__ == "__main__": main()
