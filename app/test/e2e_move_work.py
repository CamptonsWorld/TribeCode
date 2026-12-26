"""End-to-end: the Work board, votes, dates and reminders come along too, when a tribe moves and in a saved copy
(app/ui/both/moving.js, server/soloimport.js, server/tribecopy.js, app/ui/soloserver.js, app/ui/tribecopy.js).

A tribe that is only in this browser gets one of everything it can hold beside tasks, pages and chat (e2e_move_all has the
files): bugs with a picture, prompts, principles, a plan update, a flag, a decision, ideas and a milestone, a vote that ended
and one that is open, answers, a reaction, a pinned message, a meeting, dates, a reminder, a message for later, a check-in,
something an agent was asked for, a page under a page. Then:
  1. it moves to this computer: all of it is there, under the same names, and what belongs together still does
  2. the first try breaks off half way through: the second one adds nothing twice
  3. a saved copy of it, opened by the same person in another browser and in a tribe on a computer: the same again, with new
     names, because it may stand beside the original
  4. somebody else opens that file: what was written keeps the name of who wrote it, and nothing in it is theirs to do
  5. a tribe on a computer, saved in a file: the same, and what a friend wrote or was working on carries their name
  6. an odd or hostile file: what isn't right is left out, and the rest arrives

Usage: python app/test/e2e_move_work.py"""
import json, os, subprocess, sys, tempfile, time
from pathlib import Path
from playwright.sync_api import sync_playwright
from e2e_move_all import BASE, HAVE, PNG, PORT, ROOT, UP, alone, api, errors, move

WORK = "async png => { " + HAVE + """
  const chat = (text, more) => A('/chat/general', 'POST', { text, ...more }).then(r => r.message), later = ms => new Date(Date.now() + ms).toISOString(), DAY = 864e5, P = '/projects/' + pid;
  const lamp = await chat('the lamp flickers'), answer = await chat('it does that at night', { replyTo: lamp.id });
  await A('/chat/general/react', 'POST', { id: lamp.id, emoji: '🔥' }); await A('/chat/general/pin', 'POST', { id: answer.id }); await A('/chat/general/msg/' + answer.id, 'PATCH', { text: 'it does that every night' });
  const task = (await A('/tasks', 'POST', { title: 'buy a new lamp', body: `As said in [chat:general/${lamp.id}]` })).task;
  const bug = (await A('/bugs', 'POST', { title: 'The lamp flickers', body: 'Look at the shadow', severity: 'high', repro: 'Walk past it' })).bug.id;
  await A(`/bugs/${bug}/attach`, 'POST', { name: 'lamp.png', data: 'data:image/png;base64,' + png }); await A(`/bugs/${bug}/task`, 'POST', {});
  const gone = (await A('/bugs', 'POST', { title: 'No sound' })).bug.id; await A('/bugs/' + gone, 'PATCH', { status: 'resolved' });
  const night = (await A('/lanes/items', 'POST', { lane: 'prompt', title: 'Night walk', text: 'Write a walk at night', tags: ['story'] })).item.id; await A(`/lanes/items/${night}/use`, 'POST', {});
  const slow = (await A('/lanes/items', 'POST', { lane: 'plan', title: 'Start slower', text: 'The first level has no enemies.' })).item.id; await A(`/lanes/items/${slow}/accept`, 'POST', { note: 'yes' });
  await A('/lanes/principles', 'PUT', { text: 'Small and kind.' }); await A('/lanes/flag', 'POST', { key: 'prompt:' + night, reason: 'too dark?' }); await A('/lanes/save', 'POST', { channel: 'general', msgId: lamp.id, lane: 'ask', title: 'Who knows lamps?' });
  await chat('/decide No shadows on the first level');
  const blue = await chat('/vote Blue or green? | Blue | Green'); await A(`/chat/general/vote/${blue.id}/cast`, 'POST', { option: 'o1' }); await chat('/vote More levels? | Yes | Later | 24h');
  await A('/proposals', 'POST', { title: 'Two players', body: '- [ ] draw the second hero' }); const moon = (await A('/proposals', 'POST', { title: 'A moon' })).proposal.id; await A(`/proposals/${moon}/comment`, 'POST', { text: 'a big one' });
  await A('/meetings', 'POST', { title: 'Weekly look', start: later(2 * DAY), duration: 30, repeat: 'weekly', agenda: 'What did we make?' }); await A('/calendar', 'POST', { title: 'Show it to Mum', start: later(3 * DAY), notes: 'bring cake' });
  await A('/sched/remind', 'POST', { at: later(5 * 36e5), text: 'charge the speaker' }); await A('/sched/remind', 'POST', { at: later(6 * 36e5), text: '', msg: { ch: 'general', id: lamp.id } }); await A('/sched', 'POST', { ch: 'general', at: later(7 * 36e5), text: 'Good evening' });
  const run = (await A('/rituals/run', 'POST', { kind: 'standup' })).run; await A(`/rituals/runs/${run.id}/answer`, 'POST', { answers: { done: 'the lamp', next: 'the moon' } });
  await A('/coord/asks', 'POST', { text: 'Draw a moon, please' }); await A(P + '/suggest/propose', 'POST', { title: 'Add an owl', why: 'Everybody likes owls' }); await A(P + '/suggest/feedback', 'POST', { id: 'pr-owl2', provider: 'ai', kind: 'idea', verdict: 'notlike', title: 'Add a bat' });
  const guide = (await A('/docs', 'POST', { title: 'Guide', body: 'All about the game' })).doc.slug, page = (await A('/docs', 'POST', { title: 'Lamps', body: 'All about lamps' })).doc.slug; await A(`/docs/${page}/meta`, 'PATCH', { parent: guide });
  const tools = (await A(P + '/studios')).studios.slice(0, 2).map(x => x.id); await A(P + '/studios', 'PUT', { pinned: tools }); await A(P + '/sense', 'PUT', { kind: 'bot' });
  const other = (await A('/projects', 'POST', { name: 'Side quest' })).project.id; await A('/bugs', 'POST', { title: 'A bug over there' }, other); await A('/calendar', 'POST', { title: 'Over there', start: later(4 * DAY) }, other); await A('/pins', 'POST', { surface: 'preview', target: { href: '/' }, text: 'too small' }, other);
  await A('/projects/' + other, 'PATCH', { archived: true }); return tools; }"""

SOON = [time.strftime("%Y-%m-%d", time.gmtime(time.time() + d * 86400)) for d in (-1, 20)]


def look(get, pid, me):
    """What a project has, with every link followed to what it leads to, so that the names of things don't matter."""
    chat = get("/chat/general?limit=500")["messages"]; tasks = get("/tasks")["tasks"]; bugs = get("/bugs")["bugs"]; lanes = get("/lanes"); ideas = get("/proposals")["proposals"]; docs = get("/docs")["docs"]
    of = {**{x["id"]: x["title"] for x in [*tasks, *bugs, *ideas]}, **{m["id"]: m["text"] for m in chat}, **{f"[chat:general/{m['id']}]": f"[{m['text']}]" for m in chat}}
    who = lambda x: "me" if x == me else x
    def words(t):
        for k, v in of.items(): t = t.replace(k, v) if k.startswith("[chat") else t
        return t
    def vote(v): return v and (v["kind"], v["q"], [o["label"] for o in v["options"]], v["status"], v.get("result"), v.get("deadline"), sorted((v.get("ballots") or {}).values()), v.get("final"))
    L = lanes["lanes"]; card = lambda x: (x["title"], x.get("text"), x.get("why"), x.get("tags"), x.get("used"), x.get("status"), of.get((x.get("link") or {}).get("msgId")))
    sched = get("/sched"); runs = get("/rituals")["runs"]; sugg = get(f"/projects/{pid}/suggest")
    return {
        "chat": [(who(m["by"]), words(m["text"]), of.get((m.get("replyTo") or {}).get("id")), who((m.get("replyTo") or {}).get("by")), m.get("reactions") and {k: [who(x) for x in v] for k, v in m["reactions"].items()}, bool(m.get("edited")), m["at"], vote(m.get("vote"))) for m in chat if not (m["by"] == "tribecode" and m["text"].startswith(("Moved **", "Camp started ")))],
        "pinned": [m["text"] for m in get("/chat/general/pins")["pins"]],
        "tasks": sorted((t["title"], t["status"], words(t["body"]), t["created"]) for t in tasks),
        "bugs": sorted((b["title"], b["status"], b["severity"], b.get("repro"), of.get(b.get("task")), [(a["name"], a["type"]) for a in b.get("attachments") or []], b["created"]) for b in bugs),
        "board": {k: sorted(map(card, L[k])) for k in ("prompts", "plan", "asks")}, "principles": lanes["principles"]["text"], "flags": sorted((k.split(":")[0], f["reason"], f["title"], f.get("resolved")) for k, f in lanes["flags"].items()),
        "decisions": sorted((d["title"], d["how"], d["at"], of.get((d.get("link") or {}).get("msgId")), json.dumps(d.get("counts"))) for d in L["decisions"]),
        "ideas": sorted((p["title"], p["status"], p.get("milestone"), sorted(p["votes"].values()), [of.get(t) for t in p.get("tasks") or []]) for p in ideas), "milestones": [(m["version"], m["title"], m["status"], of.get(m.get("proposal")), [of.get(t) for t in m["tasks"]]) for m in get("/milestones")["milestones"]],
        "dates": sorted((e["title"], e["start"], e.get("end"), e.get("repeat"), e.get("notes"), e.get("kind"), e.get("agenda"), who(e.get("by"))) for e in get("/calendar?from=" + SOON[0] + "&to=" + SOON[1])["events"]),
        "reminders": sorted((r["text"], r["at"], (r.get("msg") or {}).get("preview")) for r in sched["reminders"]), "later": [(x["text"], x["at"]) for x in sched["items"]],
        "check-ins": [(r["kind"], r["day"], [(who(k), a.get("done"), a.get("next")) for k, a in r["answers"].items()], next((d["title"] for d in docs if d["slug"] == r["doc"]), None)) for r in runs],
        "asked": [(h["title"], h["status"]) for h in get("/coord/asks")["asks"]], "suggested": [(p["title"], p["why"]) for p in sugg["proposed"]], "no": sorted(sugg["dismissed"]),
        "pages": sorted((d["title"], next((x["title"] for x in docs if x["slug"] == d.get("parent")), None), d["created"]) for d in docs),
        "tools": get(f"/projects/{pid}/studios")["pinned"], "kind": get(f"/projects/{pid}/sense")["kind"],
    }


def same(a, b, but=()):
    off = [f"{k}:\n  was  {json.dumps(a[k], ensure_ascii=False)[:1500]}\n  now  {json.dumps(b[k], ensure_ascii=False)[:1500]}" for k in a if k not in but and json.dumps(a[k]) != json.dumps(b[k])]
    assert not off, "\n".join(off)


def in_browser(pg, pid=None):
    pid = pid or pg.evaluate("TribeOffline.state().current")
    def get(path):
        r = pg.evaluate("([p, pid]) => fetch(TribeClient.base() + '/api' + p, { headers: { 'X-Project': pid } }).then(async r => [r.status, await r.json()])", [path, pid]); assert r[0] == 200, (path, r); return r[1]
    return get, pid


def on_computer(tok, pid):
    def get(path):
        r = api(path, tok, pid); assert "error" not in r, (path, r); return r
    return get, pid


def saved(pg):
    """What "Save on this computer" downloads."""
    with pg.expect_download(timeout=20000) as d: pg.evaluate("void TribeCopy.save()")
    pg.wait_for_selector("#tcp-saved"); return Path(d.value.path()).read_text(encoding="utf-8")


def opened(pg, text):
    r = pg.evaluate("t => TribeCopy.open(new File([t], 'camp.tribe')).then(r => r && r.projects)", text); assert r, pg.evaluate("document.body.innerText")[-300:]; return r


def visit(b, tok):
    ctx = b.new_context(viewport={"width": 1280, "height": 820}); ctx.add_init_script("try{localStorage.setItem('tribecode.settings.v1',JSON.stringify({name:'',color:'#38C6B1',onboarded:true,server:{url:'%s',token:'%s'},hosting:false,tour:{done:true}}))}catch{}" % (BASE, tok))
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)[:200])); pg.goto(BASE + "/?freshopen=1&skipIntro=1"); pg.wait_for_function("!!(window.TribeCopy && TribeClient.connected() && TribeClient.state().me && window.TribeProjects && TribeProjects.loaded() && document.body.dataset.view)", timeout=20000); return pg


NOTHING = "async () => 0"; WITHOUT = ("tools", "kind"); ONCE = ("reminders", "later")   # a saved copy has no pictures in it, and the tools you pinned are yours. What rings, rings once


def bare(x): return {**x, "bugs": [[*b[:5], [], b[6]] for b in x["bugs"]]}


def moves(b):
    pg, tools = alone(b, "Camp", WORK); get, pid = in_browser(pg); was = look(get, pid, "me"); assert len(tools) == 2 and was["tools"] == tools and was["kind"] == "bot", was
    if "-v" in sys.argv: print(json.dumps(was, ensure_ascii=False, indent=1)[:9000])
    text = saved(pg); names = {x["id"] for path, k in (("/tasks", "tasks"), ("/bugs", "bugs"), ("/proposals", "proposals")) for x in get(path)[k]}
    pg.route("**/api/bugs/*/attach**", lambda r: r.abort()); r = move(pg, "computer({ noReload: true })"); assert not r["ok"] and "still safe on this device" in r["error"], r
    pg.unroute("**/api/bugs/*/attach**"); r = move(pg, "computer({ noReload: true })"); assert r["ok"] and r["left"] == [] and len(r["projects"]) == 2, r
    tok, pid = r["token"], r["projects"][0]["id"]; get, _ = on_computer(tok, pid); me = get("/me")["member"]["id"]; same(was, look(get, pid, me))
    assert names == {x["id"] for path, k in (("/tasks", "tasks"), ("/bugs", "bugs"), ("/proposals", "proposals")) for x in get(path)[k]}, "under the same names"
    shelf = get("/projects/_shelf")["archived"]; assert [p["name"] for p in shelf] == ["Side quest"], shelf
    side = on_computer(tok, r["projects"][1]["id"])[0]; assert [x["title"] for x in side("/bugs")["bugs"]] == ["A bug over there"] and [e["title"] for e in side("/calendar?from=" + SOON[0] + "&to=" + SOON[1])["events"]] == ["Over there"] and [c["text"] for p in side("/pins")["pins"] for c in p["thread"]] == ["too small"], (side("/pins"), json.loads(text)["projects"][1].get("pins"))
    pg.context.close(); return tok, pid, me, was, text


def copies(b, tok, home, me, was, text):
    """The same person opens the file: in another browser, and in the tribe on this computer, beside the original."""
    old = {t["id"] for t in json.loads(text)["projects"][0]["tasks"]}; assert old
    pg, _ = alone(b, "Camp", NOTHING); r = opened(pg, text); get, pid = in_browser(pg, r[0]["id"]); same(bare(was), look(get, pid, "me"), WITHOUT); assert not old & {t["id"] for t in get("/tasks")["tasks"]}, "a copy has names of its own"
    r = opened(pg, text); get, pid = in_browser(pg, r[0]["id"]); now = look(get, pid, "me"); same(bare(was), now, WITHOUT + ONCE); assert now["reminders"] == [] == now["later"], "opened again, beside the first: what rings, rings once"
    pg.context.close(); pg = visit(b, tok); first = on_computer(tok, home)[0]; mine = look(first, home, me); r = opened(pg, text); get, pid = on_computer(tok, r[0]["id"]); same(bare(was), look(get, pid, me), (*WITHOUT, "check-ins")); same(mine, look(first, home, me)); pg.context.close()   # the original stays as it was; a tribe on a computer has one check-in a day
    r = api("/import/solo", tok, method="POST", body={"draftId": "d-keep000001", "keep": True, "projects": json.loads(text)["projects"][:1]}); get, pid = on_computer(tok, r["projects"][0]["id"])
    same(bare(was), look(get, pid, me), (*WITHOUT, *ONCE, "check-ins")); same(mine, look(first, home, me)); assert not old & {t["id"] for t in get("/tasks")["tasks"]}, "a name that another project has already stays with that project"


def stranger(b, was, text):
    pg, _ = alone(b, "Noor", NOTHING); r = opened(pg, text); get, pid = in_browser(pg, r[0]["id"]); now = look(get, pid, "me")
    said = [m[1] for m in now["chat"] if m[0] != "tribecode" or m[1].startswith("**Camp:**")]; assert "**Camp:** the lamp flickers" in said and not [m for m in now["chat"] if m[0] == "me"], now["chat"]
    assert now["reminders"] == [] and now["later"] == [] and not any(m[4] for m in now["chat"]) and not [t for t in get("/tasks")["tasks"] if t.get("assignee") == "me"], "nothing in it is Noor's to do"
    votes = [m[7] for m in now["chat"] if m[7]]; assert [(v[1], v[6]) for v in votes] == [("Blue or green?", []), ("More levels?", [])], votes
    assert all("Reported by Camp." in x["body"] for x in get("/bugs")["bugs"]) and all("Suggested by Camp." in p["body"] for p in get("/proposals")["proposals"]) and {x["byName"] for k in ("prompts", "plan") for x in get("/lanes")["lanes"][k]} == {"Camp"}
    pick = lambda x: json.loads(json.dumps({"dates": [d[0] for d in x["dates"]], "ideas": [i[:2] for i in x["ideas"]], **{k: x[k] for k in ("pages", "board", "decisions", "principles", "milestones", "asked", "suggested")}}).replace("**Camp:** ", ""))
    same(pick(was), pick(now)); assert not any(i[3] for i in now["ideas"]), now["ideas"]; pg.context.close()


def friends(b, tok, pid, me):
    """A tribe on a computer with two people in it, saved by one of them."""
    noor = api("/join", method="POST", body={"code": api("/invites", tok, method="POST", body={})["invite"]["code"], "name": "Noor"})["token"]; nid = api("/me", noor)["member"]["id"]; api(f"/projects/{pid}/members", tok, method="POST", body={"member": nid})
    P = lambda path, body, t=noor, method="POST": (lambda r: r if "error" not in r else (_ for _ in ()).throw(AssertionError((path, r))))(api(path, t, pid, method, body))
    first = P("/chat/general", {"text": "I like the dark"})["message"]["id"]; P("/chat/general/send", {"text": "me too", "replyTo": first}, tok); P("/chat/general/react", {"id": first, "emoji": "👍"}, tok); P("/chat/general/react", {"id": first, "emoji": "🔥"})
    task = P("/tasks", {"title": "draw the dark"})["task"]["id"]; P("/tasks/" + task, {"status": "doing", "assignee": nid}, method="PATCH"); P("/bugs", {"title": "Too dark", "severity": "low"}); P("/proposals", {"title": "A night shop"})
    P("/lanes/items", {"lane": "prompt", "title": "Noor's prompt", "text": "x"}); P("/chat/general", {"text": "/decide The shop opens at night"}, tok); P("/calendar", {"title": "Noor plays", "start": time.strftime("%Y-%m-%dT%H:00:00.000Z", time.gmtime(time.time() + 3 * 86400))})
    P("/sched/remind", {"at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + 7200)), "text": "a secret of Noor"})
    get, _ = on_computer(tok, pid); was = look(get, pid, me); pg = visit(b, tok); text = saved(pg); pg.context.close(); assert "a secret of Noor" not in text and nid not in text, "her reminder is hers, and nobody's id is in it"
    pg, _ = alone(b, "Camp", NOTHING); r = opened(pg, text); i = next(n for n, p in enumerate(json.loads(text)["projects"]) if p["key"] == pid); get, new = in_browser(pg, r[i]["id"]); now = look(get, new, "me")
    lines = {m[1]: m for m in now["chat"]}; assert lines["**Noor:** I like the dark"][4] == {"👍": ["me"]} and lines["me too"][2] == "**Noor:** I like the dark", list(lines.items())[-6:]
    t = next(t for t in get("/tasks")["tasks"] if t["title"] == "draw the dark"); assert t["status"] == "doing" and not t.get("assignee") and "Noor had this task." in t["body"], t
    assert "Reported by Noor." in next(x["body"] for x in get("/bugs")["bugs"] if x["title"] == "Too dark") and "Suggested by Noor." in next(p["body"] for p in get("/proposals")["proposals"] if p["title"] == "A night shop") and next(x["byName"] for x in get("/lanes")["lanes"]["prompts"] if x["title"] == "Noor's prompt") == "Noor"
    assert now["reminders"] == was["reminders"] and [d[0] for d in now["dates"]] == [d[0] for d in was["dates"]] and "Noor plays" in [d[0] for d in now["dates"]] and "The shop opens at night" in [d[0] for d in now["decisions"]]; pg.context.close()


def odd(b, tok):
    """Whatever a file holds: no part of it may keep the rest from arriving, and nothing gets in that TribeCode doesn't know."""
    bad = [None, 7, "x", [], {}, {"id": "../../etc", "title": "<img src=x onerror=alert(1)>", "at": "never"}, {"id": "__proto__", "title": "p"}, {"id": "ok-1234567", "title": "x" * 9000, "status": "god", "by": {"a": 1}, "lane": "prompt", "tags": "no", "start": "soon", "name": "../../../x", "body": 5}]
    lists = {k: bad for k in ("items", "principles", "flags", "iterations", "decisions", "learn", "dismissed", "applied", "proposed", "muted")}
    p = {"name": "Odd", "tasks": [*bad, {"id": "t-1234567", "title": "fine"}], "docs": bad, "chat": [*bad, {"id": "m-1234567", "by": "me", "text": "hello", "vote": {"q": "x", "options": bad, "ballots": bad}, "reactions": [1, "<b>", "👍"], "replyTo": 5, "meeting": "x"}], "pinned": bad, "pins": bad, "ideas": bad, "milestones": bad,
        "work": {"bugs": [*bad, {"id": "b-1234567", "title": "A real bug", "status": "new"}], "lanes": lists, "suggest": lists, "site": lists, "plan": bad, "sched": bad, "rituals": bad, "asks": bad, "constructor": bad, "shell": bad}}
    def right(now): assert "A real bug" in [x[0] for x in now["bugs"]] and [t[0] for t in now["tasks"]] == ["<img src=x onerror=alert(1)>", "fine", "p", "x" * 200] and next(m for m in now["chat"] if m[1] == "hello")[4] == {"👍": ["me"]} and all(x[1] in ("new", "resolved") for x in now["bugs"]) and all(len(x[0]) <= 200 for k in ("bugs", "ideas", "tasks") for x in now[k]), now
    rings = api("/sched", tok); body = {"draftId": "d-odd0000001", "projects": [p]}; r = api("/import/solo", tok, method="POST", body=body); assert r.get("ok"), r; get, pid = on_computer(tok, r["projects"][0]["id"]); me = get("/me")["member"]["id"]; now = look(get, pid, me); right(now); assert api("/sched", tok) == rings
    assert api("/import/solo", tok, method="POST", body=body)["again"] is True and now == look(get, pid, me), "sent again: nothing new"
    pg, _ = alone(b, "Camp", NOTHING); r = opened(pg, json.dumps({"format": "tribecode-tribe", "projects": [None, 5, p]})); get, pid = in_browser(pg, r[0]["id"]); now = look(get, pid, "me"); right(now); assert now["reminders"] == [] == now["later"]; pg.context.close()


def main():
    tmp = tempfile.mkdtemp(prefix="tribe-move-work-"); env = {**os.environ, "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", tmp + "/tribe", "--ollama", "http://localhost:9"], stdout=open(tmp + "/log", "w"), stderr=subprocess.STDOUT, env=env)
    try:
        for _ in range(80):
            try: api("/health"); break
            except Exception: time.sleep(0.2)
        with sync_playwright() as p:
            b = p.chromium.launch(channel="chrome", args=["--no-proxy-server"])
            tok, pid, me, was, text = moves(b); print("a move brings the Work board, votes, dates and reminders, once, also after a break half way", flush=True)
            copies(b, tok, pid, me, was, text); print("a saved copy has all of it too, in a browser and on a computer, and can stand beside the original", flush=True)
            stranger(b, was, text); print("somebody else's file: their words have their name, and nothing in it is yours to do", flush=True)
            friends(b, tok, pid, me); print("a friend's words, tasks and bugs in your copy have the friend's name; what is private to them stays", flush=True)
            odd(b, tok); print("an odd file: what isn't right is left out, the rest arrives", flush=True)
            b.close()
        assert not errors, errors; log = Path(tmp + "/log").read_text(encoding="utf-8", errors="replace"); assert "moving " not in log, "a part broke off"
    except AssertionError: print(Path(tmp + "/log").read_text(encoding="utf-8", errors="replace")[-3000:]); raise
    finally: srv.terminate()
    print("PASS e2e_move_work")


if __name__ == "__main__": main()
