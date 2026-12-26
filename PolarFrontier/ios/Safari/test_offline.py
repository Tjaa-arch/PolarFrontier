"""Verify the packaged site over loopback, then shut down its server and play."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
from threading import Thread

from playwright.sync_api import sync_playwright

DEFAULT = Path(__file__).resolve().parents[3] / "test-output/ios/site"


class Static(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def tap(page, key):
    page.wait_for_function("key=>hits.some(h=>h.id===key)", arg=key)
    page.touchscreen.tap(*page.evaluate("""key=>{
        const b=hits.find(h=>h.id===key), r=canvas.getBoundingClientRect();
        return [r.left+(b.x+b.w/2)*scale,r.top+(b.y+b.h/2)*scale];
    }""", key))


def test(site, webkit):
    assert (site / 'sw.js').is_file(), "Run python3 ios/Safari/build.py first"
    with sync_playwright() as pw:
        engine = pw.webkit if webkit else pw.chromium
        path = engine.executable_path if webkit else shutil.which("chromium")
        browser = engine.launch(executable_path=path, headless=True)
        context = browser.new_context(viewport={"width": 844, "height": 390},
                                      has_touch=True, is_mobile=True, device_scale_factor=2)
        errors = []
        context.on('page', lambda p: p.on('pageerror', lambda error: errors.append(str(error))))
        with ThreadingHTTPServer(('127.0.0.1', 0), partial(Static, directory=site.parent)) as server:
            Thread(target=server.serve_forever, daemon=True).start()
            root = f"http://127.0.0.1:{server.server_port}/{site.name}/"
            page = context.new_page()
            page.goto(root)
            page.wait_for_function("window.gameBack && ready && !!navigator.serviceWorker.controller", timeout=45000)
            assert not page.evaluate("!!bridge")
            scopes = page.evaluate("async()=> (await navigator.serviceWorker.getRegistrations()).map(r=>r.scope)")
            assert scopes == [root]
            urls = page.evaluate("""async()=>{
              const keys=await caches.keys();
              const cache=await caches.open(keys.find(k=>k.startsWith('polar-frontier:')));
              return (await cache.keys()).map(req=>req.url);
            }""")
            expected = {root + p.relative_to(site).as_posix() for p in site.rglob("*")
                        if p.is_file() and p.name != "sw.js"}
            assert set(urls) == expected, set(urls) ^ expected
            print(f"OK · {len(urls)} cached URLs within {site.name}/")
            tap(page, "act-tank")
            tap(page, "pause")
            page.wait_for_function("modal==='pause'")
            before = page.evaluate("game.s.stock")
            page.close()
            server.shutdown()
        # The HTTP server and its listening socket have stopped for both
        # engines. Playwright's WebKit network emulation also blocks SW responses.
        if not webkit:
            context.set_offline(True)
        page = context.new_page()
        assert page.goto(root + "index.html?from=home").status == 200
        page.wait_for_function("window.gameBack && ready")
        assert page.evaluate("view()[0].queue[0]==='tank' && modal==='pause'")
        assert page.evaluate("game.s.stock") == before
        tap(page, "resume")
        for i, area in enumerate((2, 4, 1)):
            tap(page, "setup")
            tap(page, "race" + str(i))
            tap(page, "mapArea")
            tap(page, "startSolo")
            page.wait_for_function("a=>!modal && game.s.area===a", arg=area)
            assert page.evaluate("zoneReady")
            assert page.evaluate("game.s.races[0]") == i
        print("OK · no server, new page, saved production, all 3 factions and all 3 maps")
        assert page.goto(root).status == 200
        page.wait_for_function("window.gameBack && ready")
        assert not errors, errors
        print("OK · root path and manifest start URL both work offline")
        browser.close()


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("site", nargs="?", type=Path, default=DEFAULT)
    cli.add_argument("--webkit", action="store_true")
    args = cli.parse_args()
    test(args.site.resolve(), args.webkit)
