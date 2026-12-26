"""Exercise 1.3 powers and research in a mobile Chromium viewport using APK assets."""
from pathlib import Path
import os
import shutil
import sys
import zipfile
from playwright.sync_api import sync_playwright
from network import device, tap

out = Path(os.getenv('PF_SHOTS',Path(__file__).resolve().parents[2]/'test-output'))
out.mkdir(exist_ok=True,parents=True)
errors=[]
with sync_playwright() as runner, zipfile.ZipFile(sys.argv[1]) as apk:
    browser=runner.chromium.launch(executable_path=shutil.which('chromium'),headless=True)
    page=device(browser,apk,errors,0)
    js=page.evaluate
    def press(key):
        tap(page,key)
        assert not errors,errors

    def step(seconds):
        js("""s=>{
          for(let i=0;i<Math.round(s/STEP);i++)game.step();
          game.events.length=0;elapsed+=s;draw()
        }""",seconds)
        assert not errors,errors

    def capture(key):
        page.screenshot(path=out/(key+".png"))

    def focus(obj):
        js("select(["+obj+"]);centerOn("+obj+");banner=null;draw()")

    def touch(obj):
        point=js("()=>{const p=screenPos("+obj+");return [p.x*scale,p.y*scale]}")
        assert 40<point[1]<270,point
        page.touchscreen.tap(*point)
        assert not errors,errors

    for i in [1,2,0]:
        press("setup")
        press("race"+str(i))
        press("startSolo")
        js("""game.s.stock[0]=[6000,3000];game.s.ai=game.s.raid=1e5;
              window.fac=view()[0];window.h=game.hq(0);draw()""")
        press("act-hangar")
        capture("fleet"+str(i))
        press("act-cruiser")
        assert js("fac.queue[0]==='cruiser'")
        if i:
            press("act-hangar")
            press("act-healer")
        step(42)
        js("""window.ship=game.side(0).find(u=>u.kind==='cruiser');
              window.heal=game.side(0).find(u=>u.kind==='healer')""")
        assert js("ship.race===me+"+str(i))
        focus("ship")
        if i==1:
            for n in range(10):
                press("act-escort")
            assert js("ship.queue.length===10")
            capture("queue10")
            step(31)
            assert js("game.fleet(ship).length===10")
        if i==2:
            step(35)
            assert js("game.fleet(ship).length===15")
        js("cam.zoom=1.30;centerOn(ship);draw()")
        capture("flight"+str(i))
        press("home")
        press("act-tech")
        capture("research")
        press("tech-airD")
        assert js("h.study.key==='airD'")
        step(15)
        assert js("game.s.tech[me].airD===1")
        if i:
            js("""Object.assign(heal,{x:318,y:644});Object.assign(ship,{x:410,y:647,hp:200});
                 game.set(ship,'hold');game.set(heal,'idle')""")
            focus("heal")
            if i==1:
                press("act-fix")
                step(.6)
                assert js("heal.energy===40 && ship.hp>200")
                capture("field")
            else:
                press("act-blood")
                touch("ship")
                assert js("heal.hp===145 && ship.hp===295")
                step(.15)
                capture("donor")
        else:
            js("""window.worker=game.side(0).find(u=>u.kind==='drone');
                  game.set(worker,'idle');ship.hp=1250;
                  Object.assign(worker,{x:ship.x-30,y:ship.y+23})""")
            focus("worker")
            press("act-fix")
            step(.24)
            assert js("worker.repair && ship.hp>1250")
            capture("autorepair")
            press("act-fix")

        js("""cam.zoom=1.06;
              window.caster=game.spawn(game.s.races[0]?'spy':'drone',0,point(772,636));
              window.other=game.spawn('drone',1,point(860,636),1,game.s.races[0]===2?0:2);
              game.set(caster,'hold')""")
        focus('caster')
        press('act-'+['convert','hypno','infect'][i])
        capture("target"+str(i))
        touch("other")
        if i==2:
            assert js("other.infection.team===me")
            step(6.08)
        assert js("other.team===me")
        touch("other")
        assert js("view()[0]===other")
        capture("capture"+str(i))
        if i==1:
            js("caster.skillCD=0;Object.assign(caster,{x:372,y:750})")
            focus('caster')
            press('act-illusion')
            touch('h')
            assert js("game.all.some(e=>e.illusion&&e.kind==='hq') && game.bases(0).length===1")
            step(.42)
            capture("illusion")
        print("OK touch powers and aircraft for race",i)
    assert not errors,errors
    browser.close()
