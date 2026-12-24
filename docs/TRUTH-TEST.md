# Truth test

Run: 2026-12-23 18:59 · `python app/test/e2e_truth.py`

Does every screen reach a real backend, without errors, and is chat light?

- Server calls made by the UI: **819** (0 answered 4xx/5xx; expected 401/403/404/409 are allowed)
- Chat send → on screen: **48 ms** (budget 1500)
- One message over the WebSocket: **168 bytes** (budget 4096)
- DOM nodes one message adds: **16** (budget 60)
- Chat history response: **255 bytes**

- Visited 54 destinations; 54 made at least one server call.

## Problems

None.
