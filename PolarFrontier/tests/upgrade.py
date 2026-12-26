"""Exercise a 1.1–1.5 -> 1.6 save upgrade using the web assets of both APKs."""
import shutil
import sys
import zipfile

from playwright.sync_api import sync_playwright
from network import device, tap


class InstalledAssets:
    def read(self, name):
        return self.archive.read(name)


with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=shutil.which("chromium"), headless=True)
    errors = []
    assets = InstalledAssets()
    with zipfile.ZipFile(sys.argv[1]) as previous, zipfile.ZipFile(sys.argv[2]) as current:
        assets.archive = previous
        page = device(browser, assets, errors, 0)
        tap(page, "act-tank")
        page.clock.fast_forward(170)
        tap(page, "pause")
        js = page.evaluate
        # Versions with HQ guards use the 1.5 roster. Include captured
        # units so conversion must follow their origin, not their owner.
        check_roster=js("typeof GUARD!=='undefined' && !game.s.balanceVersion")
        if check_roster:
            ids=js("""() => {
                const add=(k,r,x)=>game.spawn(k,0,point(x,740),0,r);
                const tank=add('tank',2,500), full=add('tank',2,540);
                const buff=add('tank',2,585), fake=add('tank',2,632);
                const ray=add('scout',1,676), empty=add('scout',1,710);
                tank.hp/=2;
                buff.buff='health';buff.hp=game.maxHP(buff)/2;
                fake.illusion=true;fake.until=game.s.time+30;fake.hp=game.maxHP(fake);
                ray.shield/=2;empty.shield=0;
                save();
                return [tank,full,buff,fake,ray,empty].map(b=>b.id);
            }""")
        before = js("JSON.parse(localStorage.getItem(KEY)).state")
        assert before["engaged"] and not any(b.get("guard") for b in before["bodies"])
        assets.archive = current
        page.reload()
        page.wait_for_function("window.gameBack && ready", polling=50, timeout=10000)
        assert js("modal==='pause' && view()[0].queue[0]==='tank'")
        assert js("game.s.stock")==before["stock"]
        assert js("game.s.time")==before["time"]
        assert js("game.s.area===1 && W===1600 && H===960")
        if "tech" in before:
            assert js("game.s.tech")==before["tech"]
        assert js("game.s.races[0]===0 && game.s.tech.length===2 && game.all.find(b=>b.kind==='tank').shield===64")
        if check_roster:
            for attempt in range(2):
                assert js("""ids=>ids.map(id=>{
                    const b=game.get(id);
                    return [b.hp,game.maxHP(b),b.shield||0];
                })""",ids)==[[172.5,345,0],[345,345,0],[345,690,0],[111,111,0],[118,118,10],[118,118,0]]
                if not attempt:
                    js("save()")
                    page.reload()
                    page.wait_for_function("window.gameBack && ready",polling=50,timeout=10000)
            print("OK 1.5 shields and HP migrated once for damaged, full, buffed and illusory units")
        tap(page, "resume")
        tap(page, "act-hangar")
        tap(page, "act-spy")
        assert js("view()[0].queue.join()==='tank,spy'")
        assert not errors, errors
        print("OK earlier game resumed in 1.6 on 1× map, match clock, resources and queue preserved")
    browser.close()
