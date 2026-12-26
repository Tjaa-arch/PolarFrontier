"""Play through version 1.4 actions with touch events and a controlled clock."""
import os
import shutil
import sys
import zipfile
from pathlib import Path

from playwright.sync_api import sync_playwright
from network import device, tap


out = Path(os.environ.get("PF_SHOTS", Path(__file__).resolve().parents[2] / "test-output"))
out.mkdir(parents=True, exist_ok=True)
archive = zipfile.ZipFile(sys.argv[1]) if len(sys.argv)>1 else None
errors = []
with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=shutil.which("chromium"), headless=True)
    page = device(browser, archive, errors, 0)
    js = page.evaluate

    def press(button):
        tap(page, button)
        assert not errors, errors

    def shot(name):
        page.screenshot(path=out / (name+".png"))

    def field(expr):
        p = js("""() => {
          const a=screenPos(""" + expr + """);
          return [a.x*scale,a.y*scale];
        }""")
        assert 0<=p[0]<800 and 42<p[1]<270, (expr,p)
        page.touchscreen.tap(*p)
        assert not errors, errors

    def run(seconds):
        js("""seconds=>{
          for(let i=0;i<Math.round(seconds/STEP);i++)game.step();
          game.events.length=0;elapsed+=seconds;draw();
        }""",seconds)

    press("setup")
    press("race1")
    press("opponent")
    shot("pick")
    press("startSolo")
    assert js("game.s.races[0]===1 && game.s.races[1]===2")
    # Keep the test focused on the player's commands.
    js("game.think=()=>{}")
    press("act-hangar")
    shot("hangar-lumen")
    press("act-spy")
    run(9.12)
    js("""window.agent=game.side(0).find(e=>e.kind==='spy');
          centerOn(agent);draw()""")
    field("agent")
    press("act-cloak")
    run(5)
    assert js("agent.cloaked && agent.energy>79 && agent.energy<81")
    shot("stealth")
    press("act-uncloak")
    run(7)
    assert js("!agent.cloaked && agent.energy===100")
    press("home")
    press("act-rally")
    field("ore[3]")
    assert js("view()[0].rally.node===3")
    press("act-drone")
    run(4.12)
    assert js("game.side(0).slice(-1)[0].mine===3")
    press("act-build")
    press("act-nova")
    assert js("mode==='build' && !!banner")
    shot("funds")
    js("game.s.stock[0]=[2000,550];banner=null;draw()")

    def site(kind):
        js("""kind=>{
          for(let y=780;y>500;y-=10)for(let x=470;x>220;x-=10){
            const p=point(x,y);
            if(!game.location(0,kind,p)&&[[-3,-3],[-3,3],[3,3],[3,-3]].every(
                ([u,v])=>!game.location(0,kind,point(x+u,y+v)))){
              window.pad=p;centerOn(p);draw();return;
            }
          }
          throw Error('Missing construction site');
        }""",kind)
        field("pad")
        assert js("!mode && game.all.some(e=>!e.team&&e.kind==='"+kind+"'&&e.build)")

    press("act-hq")
    site("hq")
    run(24)
    assert js("game.bases(0).length===2")
    press("home")
    assert js("view()[0]===game.bases(0)[1]")
    shot("second")
    press("act-nova")
    site("nova")
    run(55)
    js("window.gun=game.side(0).find(e=>e.kind==='nova');centerOn(gun);draw()")
    field("gun")
    assert js("view()[0]===gun && !gun.build")
    # Position the trained spy for a reconnaissance run near an enemy factory.
    js("""window.victim=game.side(1).find(e=>e.kind==='factory');
          Object.assign(agent,{x:victim.x-130,y:victim.y+24,cloaked:true});
          game.set(agent,'idle');centerOn(victim);draw()""")
    press("act-target")
    field("victim")
    assert js("game.s.strikes.length===1 && game.s.strikes[0].id===victim.id")
    run(1.64)
    shot("warning")
    run(1.48)
    shot("strike")
    assert js("game.get(victim.id)?.hp===20 && !game.s.strikes.length && gun.cooldown>56 && agent.cloaked")
    assert not errors, errors
    browser.close()
print("OK touch controls: race, spy, cloak, recharge, rally, second HQ, Nova targeting and impact")
