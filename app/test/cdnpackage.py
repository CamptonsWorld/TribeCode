"""For a test of something the app takes from jsDelivr: the real files, at the version the app asks for. When the CDN can be
reached the page loads them from there by itself; otherwise the same files come from the npm registry (jsDelivr serves an
npm package byte for byte) and are served in the CDN's place.

  folder, how = cdnpackage.get("mediabunny", "1.62.1", "dist/bundles/mediabunny.min.mjs")     # how: cdn, cache, npm, unreachable
  cdnpackage.serve(ctx, "mediabunny", "1.62.1", folder)                                       # nothing to do when how is cdn
"""
import subprocess, tarfile, tempfile, urllib.request
from pathlib import Path


def url(name, version): return f"https://cdn.jsdelivr.net/npm/{name}@{version}/"


def get(name, version, probe, only=(), cache=None):
    """probe: one file of the package. only: the folders to unpack (all of them when empty)."""
    cache = Path(cache or tempfile.gettempdir()); pkg = cache / f"{name.replace('/', '-').strip('@')}-{version}" / "package"
    if (pkg / probe).exists(): return pkg, "cache"
    try:
        with urllib.request.urlopen(url(name, version) + probe, timeout=6) as r: r.read(64)
        return None, "cdn"
    except Exception: pass
    try:
        out = subprocess.run(["npm", "pack", f"{name}@{version}", "--silent"], cwd=cache, capture_output=True, text=True, timeout=240)
        tgz = cache / (out.stdout.strip().splitlines() or [""])[-1]
        if tgz.is_file():
            want = tuple(f"package/{x.strip('/')}/" for x in only) or ("package/",)
            with tarfile.open(tgz) as t:
                t.extractall(pkg.parent, filter="data", members=[m for m in t.getmembers() if m.name.startswith(want) and ".." not in m.name])
            tgz.unlink()
            if (pkg / probe).exists(): return pkg, "npm"
    except Exception: pass
    return None, "unreachable"


def serve(ctx, name, version, folder):
    if not folder: return
    base, root = url(name, version), Path(folder).resolve()

    def answer(route):
        f = (root / route.request.url.split(base, 1)[1].split("?")[0]).resolve()
        if not str(f).startswith(str(root)) or not f.is_file(): return route.fulfill(status=404, body="nope")
        kind = "application/wasm" if f.suffix == ".wasm" else "text/javascript; charset=utf-8" if f.suffix in (".js", ".mjs") else "application/octet-stream"
        route.fulfill(status=200, body=f.read_bytes(), headers={"Content-Type": kind, "Access-Control-Allow-Origin": "*"})
    ctx.route(base + "**", answer)
