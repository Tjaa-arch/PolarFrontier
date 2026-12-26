"""Exercise Queen and Druid sensors, plus the player-facing view of a duel."""
from pathlib import Path
import os
import sys
import shutil
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
from network import device, tap

out=Path(os.environ.get('PF_SHOTS',Path(__file__).resolve().parents[2]/'test-output'))
out.mkdir(parents=True,exist_ok=True)
errors=[]
with sync_playwright() as pw, ZipFile(sys.argv[1]) as apk:
    browser=pw.chromium.launch(executable_path=shutil.which("chromium"),headless=True)
    page=device(browser,apk,errors,0,pixel_ratio=2)
    js=page.evaluate
    def shot(name):
        js("draw()")
        page.screenshot(path=out/(name+".png"))
        assert not errors,errors
    def press(name):
        tap(page,'act-'+name)
        assert not errors,errors
    def step(seconds):
        js("""seconds=>{
          for(let i=0;i<Math.round(seconds/STEP);i++) game.step();
          game.events.length=0;elapsed+=seconds;banner=null;draw()
        }""",seconds)
    tap(page,'setup')
    tap(page,'race2')
    tap(page,'mapArea')
    tap(page,'mapArea')
    tap(page,'difficulty')
    tap(page,'difficulty')
    shot('selection14')
    tap(page,'startSolo')
    assert js('zoneReady')
    js("""game.think=()=>{};cam.zoom=1.64;centerOn(point(330,1616));draw()""")
    shot('chitar14')
    # Stage the Queen and her own live bees on the edge of a lake.
    js("""window.queen=game.spawn('cruiser',0,point(762,1488),7,2);
        game.set(queen,'hold');queen.cooldown=100;
        for(let i=0;i<15;i++){
          const bee=game.spawn('escort',0,queen,7,2);bee.parent=queen.id;bee.cooldown=100;
          const a=bee.id*2.4,r=43+bee.id%4*9;
          bee.x+=r*Math.cos(a);bee.y+=r*YS*Math.sin(a);
        }
        window.agentSpy=game.spawn('spy',1,point(541,1519),4,2);
        game.burrow([agentSpy],true);cam.zoom=.86;centerOn(point(740,1488));select([queen]);draw()""")
    step(.08)
    assert js('!game.visible(agentSpy)')
    press('sense')
    step(.32)
    assert js('game.detection(queen)===270 && game.visible(agentSpy)')
    shot('swarm14')
    js("game.fleet(queen).slice(0,10).forEach(e=>e.hp=0)")
    step(.04)
    assert js('game.detection(queen)===110 && !game.visible(agentSpy)')
    step(11.68)
    assert js('!game.detection(queen)')
    press('sense')
    assert js('!game.detection(queen)')
    step(24)
    press('sense')
    assert js('game.detection(queen)===270')
    js("""window.druid=game.spawn('healer',0,point(444,1574),7,1);
          queen.senseUntil=0;select([druid]);centerOn(druid);draw()""")
    press('radar')
    assert js('game.visible(agentSpy) && game.detection(druid)===260')
    press('fix')
    assert js('!druid.fieldUntil')
    press('radar')
    press('fix')
    assert js('!game.visible(agentSpy) && druid.fieldUntil>game.s.time')
    # A full-strength Titan against a full swarm at distance 220.
    js("""newGame(3,[0,2],4);game.think=()=>{};
          window.ship=game.spawn('cruiser',0,point(660,1488),7);
          window.otherQueen=game.spawn('cruiser',1,point(880,1488),4);
          for(let i=0;i<15;i++){
            const bee=game.spawn('escort',1,otherQueen,4,2);bee.parent=otherQueen.id;
            const a=bee.id*2.4,r=43+bee.id%4*9;
            bee.x+=r*Math.cos(a);bee.y+=r*YS*Math.sin(a);
          }
          game.command([otherQueen],'focus',ship,ship.id);
          cam.zoom=1.08;centerOn(point(784,1485));select([ship]);draw()""")
    def target():
        page.touchscreen.tap(*js("()=>{const p=screenPos({x:otherQueen.x,y:otherQueen.y-17});return [p.x*scale,p.y*scale]}"))
    press('cannon')
    target()
    assert js('ship.charge?.id===otherQueen.id')
    step(2.6)
    shot('charge14')
    step(.48)
    shot('duel14')
    target()
    assert js('ship.target===otherQueen.id && ship.order==="focus"')
    step(10)
    assert js('ship.hp>0 && otherQueen.hp<=0')
    js("""cam.zoom=1.58;centerOn(point(349,1612));select([game.side(0).find(u=>u.kind==='factory')]);draw()""")
    shot('union14')
    press('hangar')
    shot('hangar14')
    assert not errors,errors
    print('OK. Timed Queen sense, shrinking radius, Druid detection, casting lock, aimed Titan victory.')
    browser.close()

