"""Touch tests for 1.4. Run python3 tests/mobile14.py [path/to/game.apk]."""
from contextlib import nullcontext
import shutil
import sys
from zipfile import ZipFile

from playwright.sync_api import sync_playwright
from network import device, tap


archive = ZipFile(sys.argv[1]) if len(sys.argv) > 1 else nullcontext()
errors = []
with sync_playwright() as runner, archive as apk:
    browser = runner.chromium.launch(executable_path=shutil.which("chromium"), headless=True)
    page = device(browser, apk, errors, 0)
    js = page.evaluate

    def press(button):
        tap(page, button)
        assert not errors, (button, errors)

    def step(seconds):
        js("""s=>{
            for(let i=0;i<Math.round(s/STEP);i++)game.step();
            game.events.length=0; elapsed+=s; draw()
        }""", seconds)
        assert not errors, errors

    def focus(name):
        js("name=>{const u=window[name]; select([u]); centerOn(u); banner=null; draw()}", name)

    def touch(name):
        x, y = js("""name=>{
            const p=screenPos(window[name]); return [p.x*scale,p.y*scale]
        }""", name)
        assert 0 < x < 800 and 40 < y < 270, (name, x, y)
        page.touchscreen.tap(x, y)
        assert not errors, errors

    def check_map(area, level, race):
        assert js("zoneReady")
        assert js("[game.s.area,game.s.level,game.s.races[0],zoneName]") == [
            area, level, race, "zone2x" + str(area)]
        assert js("W*H===game.s.area*1600*960 && zoneImage.naturalWidth===W && zoneImage.naturalHeight===H")

    assert js("[game.s.area,game.s.level]") == [1, 1]
    for race, area, level in [(1, 2, 2), (2, 4, 3), (0, 1, 3)]:
        press("setup")
        press("race" + str(race))
        press("mapArea")
        if race:
            press("difficulty")
        assert js("[setup.area,setup.level]") == [area, level]
        press("startSolo")
        check_map(area, level, race)
        press("home")
        press("pause")
        page.reload()
        page.wait_for_function("window.gameBack && ready", polling=50, timeout=10000)
        check_map(area, level, race)
        assert js("modal==='pause' && view()[0]===game.hq(0)")
        press("resume")

        # Place one support unit beside a damaged, completed HQ. No enemy AI.
        js("""game.s.tacticsAt=game.s.ai=game.s.raid=1e6;
              game.s.stock[0]=[5000,2000];
              window.hq=game.hq(0); hq.hp=900;
              window.fac=game.side(0).find(e=>e.kind==='factory');
              window.medic=game.s.races[0]?game.spawn('healer',0,point(hq.x+80,hq.y)):
                        game.side(0).find(e=>e.kind==='drone');
              game.set(medic,'idle'); Object.assign(medic,{x:hq.x+80,y:hq.y})""")
        focus("medic")
        press("act-blood" if race == 2 else "act-fix")
        if race != 1:
            touch("hq")
        if race == 0:
            assert js("medic.repair && medic.patient===hq.id")
        elif race == 2:
            assert js("hq.hp===995 && medic.hp===145")
        else:
            assert js("medic.energy===40 && medic.fieldUntil>game.s.time")
        step(.6)
        assert js("hq.hp>900")
        if race == 2:
            js("window.spy=game.spawn('spy',0,point(hq.x+85,hq.y+60))")
            focus("spy")
            press("act-burrow")
            assert js("spy.buried")
            press("act-burrow")
            assert js("!spy.buried")
        print("OK solo map, save, HQ repair", area, level, race, flush=True)

    press("act-fix")  # Disable the drone before checking the Union's second repair unit.
    assert js("!medic.repair")
    focus("fac")
    press("act-hangar")
    press("act-healer")
    assert js("fac.queue[0]==='healer'")
    step(18)
    js("""window.robo=game.side(0).find(e=>e.kind==='healer');
          game.set(robo,'idle'); Object.assign(robo,{x:hq.x,y:hq.y+54});
          hq.hp=900""")
    assert js("robo.race===0")
    focus("robo")
    press("act-fix")
    step(1)
    assert js("hq.hp>900")
    js("""window.targets=['drone','scout','wing'].map((k,i)=>
            game.spawn(k,1,point(robo.x+65,robo.y+i*18)))""")
    focus("robo")
    press("act-fear")
    assert js("targets.every(e=>e.fearUntil>game.s.time)")
    print("OK Robozilla production, repairs and fear", flush=True)

    # Keep the target beyond ordinary gun range throughout the charged shot.
    js("""window.titan=game.spawn('cruiser',0,point(710,600),0,0);
          game.set(titan,'hold'); titan.energy=100; titan.cooldown=30;
          window.hidden=game.spawn('spy',1,point(710,730),0,1); hidden.cloaked=true;
          window.under=game.spawn('spy',1,point(710,450),0,2); under.buried=true;
          window.victim=game.spawn('factory',1,point(932,600)); game.refresh()""")
    focus("titan")
    assert js("!game.visible(hidden) && !game.visible(under)")
    press("act-radar")
    assert js("game.visible(hidden) && game.visible(under)")
    step(1)
    assert js("Math.abs(titan.energy-95)<.01")
    press("act-radar")
    assert js("!game.visible(hidden) && !game.visible(under)")
    step(1.4)
    assert js("titan.energy===100 && game.visible(victim)")
    initial = js("victim.hp")
    press("act-cannon")
    touch("victim")
    step(2.92)
    assert js("victim.hp") == initial
    step(.12)
    assert js("victim.hp") == initial - 600
    assert not errors, errors
    print("OK Titan detection, recharge and delayed cannon shot")
    browser.close()
