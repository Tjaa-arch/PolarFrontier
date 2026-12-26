"""Run local offline assets through Playwright, with touch events like WebView."""
import os
import mimetypes
import zipfile
import sys
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1] / "web"
out = Path(os.getenv("PF_SHOTS", root.parents[1] / "test-output"))
out.mkdir(exist_ok=True)
errors = []

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which("chromium"),headless=True)
    page=browser.new_page(viewport={"width":800, "height":360},device_scale_factor=1.5,
                          is_mobile=True, has_touch=True)
    page.on("pageerror",lambda error: errors.append(str(error)))
    origin="https://appassets.androidplatform.net/"
    archive=zipfile.ZipFile(sys.argv[1]) if len(sys.argv)>1 else None
    def asset(route):
        url=route.request.url
        if not url.startswith(origin):
            return route.abort()
        name=url[len(origin):]
        if archive is not None:
            route.fulfill(body=archive.read("assets/"+name),content_type=mimetypes.guess_type(name)[0])
        else:
            route.fulfill(path=root / name)
    page.route("**/*",asset)
    page.goto(origin+"index.html")
    page.wait_for_function("window.gameBack && ready")
    js=page.evaluate
    def shot(name):
        page.screenshot(path=out/(name+".png"))
    def tap(button):
        x,y=js("id=>{const b=hits.find(r=>r.id===id);if(!b)throw Error(id);return [(b.x+b.w/2)*scale,(b.y+b.h/2)*scale]}",button)
        page.touchscreen.tap(x,y)
    def ground(x,y):
        sx,sy=js("p=>{const r=screenPos(p);return [r.x*scale,r.y*scale]}",{"x":x,"y":y})
        page.touchscreen.tap(sx,sy)
    page.wait_for_timeout(1300)
    shot("start")
    assert js("!game.s.engaged && game.s.time===0")
    tap("act-tank")
    assert js("view()[0].queue[0]==='tank'")
    tap("act-wing")
    shot("queue")
    tap("cancelOrder")
    assert js("view()[0].queue.length===1")
    tap("act-rally")
    ground(490,650)
    assert js("view()[0].rally.x>480")
    tap("home")
    shot("home")
    tap("act-build")
    shot("build")
    tap("act-tower")
    ground(280,690)
    assert js("mode==='place'")
    shot("occupied")
    ground(353,757)
    assert js("!mode && game.all.some(e=>e.kind==='tower'&&!e.team&&e.build)")
    tap("army")
    assert js("selected.length===4")
    shot("army")
    tap("act-hold")
    assert js("view().every(b=>b.order==='hold')")
    tap("act-target")
    assert js("view().every(b=>b.goal.x>1200)")
    tap("speed")
    assert js("speed===2")
    tap("pause")
    shot("pause")
    t=js("game.s.time")
    tap("help")
    tap("next")
    tap("next")
    shot("how")
    tap("next")
    assert js("game.s.time") == t
    for _ in range(9):
        tap("next")
    assert js("modal==='help' && helpPage===12")
    shot("plasma-help")
    tap("next")
    assert js("!modal")
    page.wait_for_timeout(100)
    page.evaluate("window.dispatchEvent(new Event('blur'))")
    assert js("modal==='pause'")
    t=js("game.s.time")
    page.reload()
    page.wait_for_function("window.gameBack && ready")
    assert js("modal==='pause' && speed===2") and js("game.s.time")==t
    tap("resume")
    assert js("view().every(b=>b.goal.x>1200)")
    tap("pause")
    tap("new")
    shot("races")
    tap("difficulty")
    tap("difficulty")
    tap("difficulty")
    tap("startSolo")
    assert js("game.s.level===0 && game.s.time===0 && !modal")
    tap("objective")
    assert js("cam.x>1000")
    shot("enemy")
    tap("home")
    for w,h in [(640,360),(960,540),(667,375),(1280,580)]:
        page.set_viewport_size({"width":w,"height":h})
        page.wait_for_timeout(120)
        shot("viewport"+str(w))
    # Select the two rovers with a long press and selection box.
    tap("home")
    def position(x,y):
        return js("p=>{const r=screenPos(p);return [r.x*scale,r.y*scale]}",{"x":x,"y":y})
    page.mouse.move(*position(426,672))
    page.mouse.down()
    page.wait_for_timeout(430)
    page.mouse.move(*position(503,723),steps=5)
    page.mouse.up()
    assert js("view().length===2 && view().every(e=>e.kind==='scout')")
    # Ordinary drag pans, and spreading two fingers zooms.
    x0=js("cam.x")
    page.mouse.move(677,258)
    page.mouse.down()
    page.mouse.move(513,237,steps=5)
    page.mouse.up()
    assert js("cam.x")>x0
    client=page.context.new_cdp_session(page)
    old=js("cam.zoom")
    for kind,offset in [("touchStart",90),("touchMove",125),("touchMove",150),("touchEnd",0)]:
        touches=[{"x":645+sign*offset,"y":285,"id":i} for i,sign in enumerate((-1,1))] if offset else []
        client.send("Input.dispatchTouchEvent",{"type":kind,"touchPoints":touches})
    assert js("cam.zoom")>old*1.35
    # Resolve a battle in accelerated steps to inspect combat graphics and defeat.
    js("newGame(1)")
    js("for(let i=0;i<25*67;i++)game.step();game.s.engaged=true;centerOn({x:541,y:598});game.events.length=0")
    page.wait_for_timeout(80)
    shot("skirmish")
    js("for(let i=0;i<25*400 && !game.s.result;i++)game.step()")
    page.wait_for_function("modal==='lose'")
    shot("lost")
    tap("retry")
    assert js("!modal&&!game.s.result&&!game.s.time")
    browser.close()
    if archive is not None:
        archive.close()
assert not errors,errors
print("Touch, production, rally, construction, assault, pause, help, save + restore, difficulty and screen sizing passed.")
