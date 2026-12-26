"""No click gets lost when a part is drawn anew under your finger (app/ui/uikit.js, "Every other part").
The tribe is live: a friend's change can draw a list anew between the press and the release of your click. The browser then
tells nobody. The button's new copy gets the click, once, and only when it is the same button of the same thing.
Needs Python playwright and Chrome.
Run: python3 app/test/e2e_click_kept.py"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

UI = Path(__file__).resolve().parents[1] / "ui"
PAGE = """<!doctype html><meta charset="utf-8"><style>body{margin:0;font:16px sans-serif}#list div{height:40px}button,a,label{display:inline-block;height:30px;min-width:90px}</style>
<main class="main" id="main"><div id="list"></div></main>"""
DRAW = """window.got = []; const list = document.querySelector('#list');
window.draw = (kind, items) => { list.innerHTML = items.map((x, i) => ({
  place: `<div data-i="${i}">${x} <button data-done="${i}">Done</button></div>`,
  ids: `<div data-id="${x}"><button data-take>Take it</button> ${x}</div>`,
  words: `<div><span>${x} <button>×</button></span></div>`,
  check: `<div data-id="${x}"><label><input type="checkbox"> ${x}</label></div>`,
  form: `<div><form onsubmit="event.preventDefault(); got.push('sent')"><button type="submit">Send</button></form></div>`,
  link: `<div><a href="#/${x}">${x}</a></div>` })[kind]).join(''); };
list.addEventListener('click', e => { const b = e.target.closest('button'), d = e.target.closest('[data-id]'); if (b && !b.form) got.push(d ? d.dataset.id : b.parentNode.textContent.trim()); });
list.addEventListener('change', e => got.push(e.target.checked + ' ' + e.target.closest('[data-id]').dataset.id));
addEventListener('hashchange', () => got.push(location.hash));"""


def main():
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"]); ctx = b.new_context(viewport={"width": 500, "height": 300}, has_touch=True)
        pg = ctx.new_page(); pg.route("http://kept.test/", lambda r: r.fulfill(content_type="text/html", body=PAGE)); pg.goto("http://kept.test/"); pg.add_script_tag(path=str(UI / "uikit.js")); pg.evaluate(DRAW); touch = ctx.new_cdp_session(pg)

        def click(kind, before, after, hold=60, finger=False, where="button, a, label"):
            """press on the first one, draw the list anew, release; what the app heard"""
            pg.evaluate("([k, l]) => { got.length = 0; draw(k, l); }", [kind, before]); r = pg.locator("#list").locator(where).first.bounding_box(); x, y = r["x"] + r["width"] / 2, r["y"] + r["height"] / 2
            if finger: touch.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
            else: pg.mouse.move(x, y); pg.mouse.down()
            if after is not None: pg.evaluate("([k, l]) => draw(k, l)", [kind, after])
            pg.wait_for_timeout(hold)
            if finger: touch.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            else: pg.mouse.up()
            pg.wait_for_timeout(500 if finger else 60); return pg.evaluate("got")

        for finger in (False, True):
            how = "with a finger" if finger else "with the mouse"
            assert click("ids", ["ada", "bo"], None, finger=finger) == ["ada"], ("nothing was drawn: one click", how)
            assert click("ids", ["ada", "bo"], ["ada", "bo", "cy"], finger=finger) == ["ada"], ("drawn anew: still one click", how)
        assert click("ids", ["ada", "bo"], ["bo", "cy"]) == [], "somebody else's button came to this place: no click"
        assert click("words", ["one", "two"], ["one", "two", "three"]) == ["one ×"], "a button without a name of its own: by its words"
        assert click("words", ["one", "two"], ["two"]) == [], "the next one slid in under the pointer: no click"
        assert click("place", ["map", "menu"], ["map", "menu", "sound"]) == ["map Done"], "a button that knows only its place in the list: its row is the same one"
        assert click("place", ["map", "menu"], ["logo", "map", "menu"]) == [], "a new row came in above, and the first place is somebody else's now: no click"
        assert click("check", ["ada"], ["ada", "bo"]) == ["true ada"], "a tick box"
        assert click("form", ["x"], ["x"]) == ["sent"], "a form is sent, once"
        assert click("link", ["there"], ["there"]) == ["#/there"], "a link leads there"
        assert click("ids", ["ada"], ["ada"], hold=900) == [], "a long hold is not a click"
        # a part that waits for you (TribeUI.calm): you are in an empty field when it is drawn anew, and your words still land in it
        pg.evaluate("list.innerHTML = '<input id=\"a\">'; document.querySelector('#a').focus(); TribeUI.calm(list, () => { list.innerHTML = '<input id=\"a\"><p>news</p>'; })")
        pg.keyboard.type("We launch on Friday"); assert pg.input_value("#a") == "We launch on Friday", "the field lost the keyboard"
        # with the keyboard on a button when its part is drawn anew: still on it, also when its number changed or it moved. A button
        # that looks the same in another row belongs to somebody else: never there, or the next Enter would answer for the wrong one
        def after(before, now, on):
            return pg.evaluate("""([a, b, on]) => { list.innerHTML = a; list.querySelector(on).focus(); TribeUI.calm(list, () => { list.innerHTML = b; });
                const n = document.activeElement; return n === document.body ? '' : (n.closest('[data-id]') || n).dataset.id || n.dataset.open || n.textContent; }""", [before, now, on])
        row = lambda *ids: "".join(f'<li data-id="{i}"><b>{i}</b> <button data-do="yes">Approve</button><button data-do="no">Deny</button></li>' for i in ids)
        assert after('<button data-open="changes">Changes</button>', '<h3>Needs you</h3><button data-open="changes">Changes <i>1</i></button>', "button") == "changes", "its number changed"
        assert after(row("sky", "rain"), row("menu", "sky", "rain"), "[data-id=rain] [data-do=yes]") == "rain", "the same button of the same thing"
        assert after(row("sky", "rain"), row("sky"), "[data-id=rain] [data-do=yes]") == "", "the thing is gone, and nobody else's button is yours"
        assert after(row("sky"), row("menu"), "[data-do=yes]") == "", "another thing came to this place"
        places = lambda *names: "".join(f'<li data-i="{i}">{n} <button data-done="{i}">Done</button></li>' for i, n in enumerate(names))
        assert after(places("map", "menu"), places("map", "menu", "sound"), "[data-done='1']") == "Done", "its place, and the same words there"
        assert after(places("map", "menu"), places("logo", "map", "menu"), "[data-done='1']") == "", "another row stands at its place now"
        two = '<p><button data-do="yes">Approve</button></p>' * 2; assert after(two, two, "p + p button") == "", "nobody can tell these two apart"
        col = lambda n, inner: f'<div data-col="{n}">{inner}</div>'; card = '<button data-id="t-1">Draw the map</button>'
        assert after(col("todo", card) + col("doing", ""), col("todo", "") + col("doing", card), "[data-id=t-1]") == "t-1", "a card that moved to another column"
        assert after("<p><button>More</button> of one</p>", "<p><button>More</button> of one</p><p><button>More</button> of two</p>", "button") == "More", "a button without a name of its own: by its words"
        b.close()
    print("ok e2e_click_kept")


if __name__ == "__main__":
    main()
