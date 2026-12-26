"""Exercise per-HQ Nova defenses on touchscreens. Run python3 tests/guard.py [game.apk]."""
from contextlib import nullcontext
import os
from pathlib import Path
import shutil
import sys
from zipfile import ZipFile

from playwright.sync_api import sync_playwright
from network import Room, device, tap


def advance(page, seconds):
    page.evaluate("""seconds=>{
        for(let i=0;i<Math.round(seconds/STEP);i++)game.step();
        game.events.length=0;elapsed+=seconds;banner=null;draw();
    }""", seconds)


def fire_at_base(page, team):
    tap(page, 'act-counter')
    assert page.evaluate("mode==='strike'")
    coords = page.evaluate("""t=>{
        const q=game.hq(t);centerOn(q);draw();
        const p=screenPos(q);return [p.x*scale,p.y*scale];
    }""", team)
    page.touchscreen.tap(*coords)
    assert page.evaluate("!mode")


def solo(page):
    js = page.evaluate
    out = Path(os.environ.get('PF_SHOTS', Path(__file__).resolve().parents[2] / 'test-output'))
    out.mkdir(parents=True, exist_ok=True)

    def shot(name):
        page.screenshot(path=out / ('guard-' + name + '.png'))

    for race, effect in [(1, 'absorb'), (2, 'reflect'), (0, 'intercept')]:
        tap(page, 'setup')
        tap(page, 'race' + str(race))
        tap(page, 'startSolo')
        assert js("zoneReady")
        js("""game.think=()=>{};game.novaRoll=()=>.1;
              game.s.stock[0]=[5000,5000];window.base=game.hq(0)""")
        tap(page, 'home')
        assert js("view()[0]===base && !base.guard")
        tap(page, 'act-tech')
        shot('menu-' + effect)
        tap(page, 'tech-guard')
        assert js("base.study?.key==='guard' && !base.guard")
        assert js("game.s.stock[0]") == [4780, 4920]
        advance(page, 29.96)
        assert js("!base.guard")
        advance(page, .08)
        assert js("base.guard && !base.study")
        js("cam.zoom=1.32;centerOn(point(base.x+35,base.y-15));draw()")
        if race == 1:
            advance(page, 45)
            assert js("Math.abs(base.guardEnergy-50)<.2")
            shot('charging')
            advance(page, 45)
            assert js("base.guardEnergy===100")
            shot('charged')

        # Keep a vulnerable drone in the blast radius and a cloaked spotter outside it.
        assert js("""()=>{
            window.neighbor=game.spawn('drone',0,point(base.x+70,base.y));
            window.gun=game.spawn('nova',1,basePoint(1,185,812));
            game.spawn('spy',1,basePoint(0,425,682)).cloaked=true;
            game.refresh();
            return !game.launch(gun,base);
        }""")
        advance(page, 3.44)
        assert js("!game.s.strikes.length")
        shot(effect)
        if race == 1:
            assert js("1260<=base.hp && base.hp<=1350 && base.guardEnergy<1")
            assert js("!game.get(neighbor.id)")
        elif race == 2:
            assert js("base.hp===1710 && 500<=gun.hp && gun.hp<=600")
            assert js("!game.get(neighbor.id)")
        else:
            assert js("base.hp===1800 && neighbor.hp===80 && base.capturedNova")
            assert js("!game.side(0).some(b=>b.kind==='nova')")
            advance(page, 2)
            shot('loaded')
            tap(page, 'act-counter')
            tap(page, 'act-close')
            assert js("!mode && base.capturedNova")
            js("game.spawn('spy',0,basePoint(1,425,682)).cloaked=true")
            fire_at_base(page, 1)
            assert js("!base.capturedNova && game.s.strikes[0]?.from===base.id")
            assert js("!hits.some(h=>h.id==='act-counter')")
            advance(page, 3.12)
            assert js("game.hq(1).hp===900 && !game.s.strikes.length")
        print('OK HQ defense via touch', effect, flush=True)


def guest_counter(host, guest, errors):
    room = Room([host, guest], errors)
    room.start()
    for key in ['home', 'act-tech', 'tech-guard']:
        tap(guest, key)
    room.until(lambda: host.evaluate("game.hq(1).study?.key==='guard'"), 'guest order')
    advance(host, 30)
    room.until(lambda: guest.evaluate("game.hq(1).guard"), 'guest trap installed')
    # Resolve only on the host and check both copies of the match.
    assert host.evaluate("""()=>{
        game.novaRoll=()=>.1;
        const gun=game.spawn('nova',0,basePoint(0,185,812));
        for(const t of [0,1])game.spawn('spy',1-t,basePoint(t,425,682)).cloaked=true;
        game.refresh();
        return !game.launch(gun,game.hq(1));
    }""")
    advance(host, 3.2)
    room.until(lambda: guest.evaluate("game.hq(1).capturedNova"), 'guest stores strike')
    fire_at_base(guest, 0)
    room.until(lambda: host.evaluate("game.s.strikes[0]?.from===game.hq(1).id"), 'guest counter')
    advance(host, 3.2)
    room.until(lambda: guest.evaluate("game.hq(0).hp===900"), 'counter impact')
    for page in room.pages:
        assert page.evaluate("""!game.hq(1).capturedNova && game.hq(1).hp===1800 &&
            game.hq(0).hp===900 && !game.s.strikes.length""")
    print('OK host and guest agree on trap, capture and single-use return strike')


if __name__ == '__main__':
    archive = ZipFile(sys.argv[1]) if len(sys.argv) > 1 else nullcontext()
    errors = []
    with sync_playwright() as runner, archive as apk:
        browser = runner.chromium.launch(executable_path=shutil.which('chromium'), headless=True)
        try:
            host = device(browser, apk, errors, 0, pixel_ratio=2)
            solo(host)
            guest = device(browser, apk, errors, 1)
            guest_counter(host, guest, errors)
            assert not errors, errors
        finally:
            browser.close()
