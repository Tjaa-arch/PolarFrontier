"""Verify the WebGL atlas, pause switch, persistence and WebGL-free fallback."""
import os
from pathlib import Path
import sys
import shutil
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
from network import device, tap

out=Path(os.environ.get("PF_SHOTS",Path(__file__).resolve().parents[2]/"test-output"))
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as runner, ZipFile(sys.argv[1]) as archive:
    for disabled in (False,True):
        options=['--disable-webgl'] if disabled else ['--enable-unsafe-swiftshader']
        browser=runner.chromium.launch(executable_path=shutil.which("chromium"),headless=True,args=options)
        errors=[]
        page=device(browser,archive,errors,0,pixel_ratio=2)
        js=page.evaluate
        js("""newGame(2,[1,2],4); game.think=()=>{}; game.s.time=132;
             const flying=game.spawn('cruiser',0,point(725,1485),7);
             cam.zoom=.94;centerOn(flying);select([flying]);draw();""")
        assert js("zoneReady")
        js("draw()")
        assert js("shaders.active") == (not disabled)
        assert js("game.s.area===4 && view()[0].kind==='cruiser'")
        page.screenshot(path=out/('without-webgl.png' if disabled else 'shaders.png'))
        if not disabled:
            js("draw()")
            before=js("canvas.toDataURL()")
            js("shaders.toggle();draw()")
            assert before!=js("canvas.toDataURL()")
            js("shaders.toggle();draw()")
            tap(page,'pause')
            tap(page,'shaders')
            assert not js("shaders.active")
            page.screenshot(path=out/'pause-shaders.png')
            page.reload()
            page.wait_for_function("window.gameBack && ready",polling=50,timeout=10000)
            assert not js('shaders.active')
            if js("!modal"):
                tap(page,'pause')
            tap(page,'shaders')
            assert js("shaders.active")
        assert not errors,errors
        print("OK",js("shaders.label()"),"WebGL disabled:",disabled)
        browser.close()
