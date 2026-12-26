"""Run the actual game in three separate browser contexts connected through
the production Java TCP implementation. No emulator or remote services.
Usage: ANDROID_HOME=... python3 tests/lan_game.py ../PolarFrontier.apk
"""
import os
from pathlib import Path
import sys
import subprocess
import tempfile
import shutil
import zipfile
from playwright.sync_api import sync_playwright
import network

PROJECT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT / "android" / "tests"))
import lan

class TCPRoom(network.Room):
    def __init__(self,pages,errors,classes):
        super().__init__(pages,errors)
        self.devices=[lan.Device(classes) for _ in pages]
        self.shots=os.environ.get("PF_SHOTS")
        self.ip=None

    def pump(self):
        # Only adapt the JS bridge calls. The Java instances exchange every
        # command, room change and state update through actual sockets.
        for i,page in enumerate(self.pages):
            for msg in page.evaluate("outbox.splice(0)"):
                kind=msg["type"]
                device=self.devices[i]
                if kind=="send":
                    device.send(msg["to"],msg["data"])
                elif kind=="join":
                    device.call("join "+msg["ip"])
                else:
                    device.call(kind)
                    if kind=="lock":
                        self.locked=True
        for i,device in enumerate(self.devices):
            events=device.call("poll")
            if not events:
                continue
            for event in events:
                if event["type"]=="host":
                    self.ip=event["ip"]
            self.pages[i].evaluate("events => inbox.push(...events)",events)
        assert not self.errors,self.errors

    def capture(self,i,name):
        if self.shots:
            folder=Path(self.shots)
            folder.mkdir(exist_ok=True,parents=True)
            self.pages[i].screenshot(path=folder/(name+".png"))

    def start(self):
        host=self.pages[0]
        for i,page in enumerate(self.pages):
            network.tap(page,"lan")
            network.tap(page,"lanRace"+str(i))
        self.capture(0,"network")
        network.tap(host,"host")
        self.until(lambda:host.evaluate("!!lan.ip"),"open private IP")
        for i,guest in enumerate(self.pages[1:],1):
            network.tap(guest,"join")
            for char in self.ip:
                network.tap(guest,"key"+char)
            assert guest.evaluate("lan.ip")==self.ip
            self.capture(i,"enter-ip")
            network.tap(guest,"connect")
            self.until(lambda:host.evaluate("lan.slots.length")==i+1,"join")
            self.tick(2)
            assert guest.evaluate("lan.slots.length")==i+1
        self.until(lambda:host.evaluate("lan.ready()"),"all players picked a race")
        self.capture(0,"room"+str(len(self.pages)))
        network.tap(host,"startLan")
        self.until(lambda:all(p.evaluate("game.s.players")==len(self.pages) for p in self.pages),"TCP start")
        assert self.locked
        self.tick(2)
        for i,page in enumerate(self.pages):
            assert page.evaluate("[me,view()[0].team]")==[i,i]
            assert page.evaluate("game.s.races")==list(range(len(self.pages)))
            self.capture(i,"map"+str(len(self.pages))+"-team"+str(i))

    def balance(self):
        # The host fires with a 16-point Hawk. Every guest must see 24 points
        # absorbed by a Nimbus, plus the actual new Bastion and Ray stats.
        host=self.pages[0]
        host.evaluate("""() => {
            const unit=(t,k)=>game.side(t).find(e=>e.kind===k);
            const hawk=unit(0,'wing'), nimbus=unit(1,'wing');
            game.shoot(hawk,nimbus);
        }""")
        state="""() => {
            const unit=(t,k)=>game.side(t).find(e=>e.kind===k);
            const s=unit(1,'scout'), b=unit(2,'tank'), w=unit(1,'wing');
            return [s.shield,game.attackPower(s),b.hp,game.maxHP(b),w.shield,w.hp];
        }"""
        self.until(lambda:all(p.evaluate(state)==[20,9,345,345,34,142] for p in self.pages),
                   "Hawk plasma, Ray and Bastion replicated")
        print("OK TCP plasma damage and 1.6 unit stats agree for all players")

    def expansion(self):
        # Stage a second blue HQ and a red spy and guns. Run all commands on
        # the guest, with the host authoritative for vision, damage and time.
        host,red,violet=self.pages
        base,spy,gun,second,near,ally,far,worker=host.evaluate("""() => {
            const h=game.spawn('hq',0,point(602,537));
            const s=game.spawn('spy',1,point(745,658));
            const g=game.spawn('nova',1,point(1228,557));
            const g2=game.spawn('nova',1,point(1040,610));
            // Vertical distances in the ground plane are scaled by 1/YS.
            // The first two take lethal damage even through a Lumen shield.
            const near=game.spawn('drone',0,point(602,606));
            const ally=game.spawn('drone',1,point(602,468));
            const far=game.spawn('drone',0,point(602,638));
            const worker=game.spawn('drone',0,point(875,658));
            game.refresh();game.set(s,'hold');
            return [h,s,g,g2,near,ally,far,worker].map(e=>e.id);
        }""")
        self.until(lambda:all(p.evaluate("id=>!!game.get(id)",spy) for p in self.pages),"spy arrives")
        red.evaluate("id=>{select([game.get(id)]);draw()}",spy)
        network.tap(red,"act-cloak")
        self.until(lambda:red.evaluate("id=>game.get(id).cloaked",spy)
                   and violet.evaluate("id=>!game.get(id)",spy),"cloak per peer")
        assert host.evaluate("id=>!game.visible(game.get(id),0)",spy)
        assert red.evaluate("id=>game.visible(game.get(id),1)",base)
        assert host.evaluate("""([b,s])=>dist(game.get(b),game.get(s))>NOVA_RADIUS""",[base,spy])

        def target(actor,button,victim):
            red.evaluate("([a,b])=>{select([game.get(a)]);centerOn(game.get(b));draw()}",[actor,victim])
            network.tap(red,button)
            red.touchscreen.tap(*red.evaluate("""id=>{
                const p=screenPos(game.get(id));return [p.x*scale,p.y*scale];
            }""",victim))

        def strike(cannon):
            target(cannon,"act-target",base)
            self.until(lambda:all(p.evaluate("id=>game.s.strikes[0]?.from===id",cannon)
                                  for p in self.pages),"Nova warning")
            if cannon==gun:
                self.capture(1,"lan-strike")
            host.evaluate("for(let i=0;i<75;i++)game.step()")
            self.until(lambda:all(p.evaluate("!game.s.strikes.length") for p in self.pages),"Nova impact")

        strike(gun)
        for page in self.pages:
            assert page.evaluate("""([b,near,ally,far])=>{
                const h=game.get(b);
                return h?.hp===900 && game.bases(0).length===2 &&
                    !game.s.removed.length && !game.s.result &&
                    !game.get(near) && !game.get(ally) && game.get(far)?.hp===80;
            }""",[base,near,ally,far])
        assert red.evaluate("id=>game.get(id)?.cloaked && game.get(id).hp>0",spy)
        strike(second)
        assert all(p.evaluate("""([b,f])=>!game.get(b) && game.get(f)?.hp===80 &&
                     game.bases(0).length===1 && !game.s.removed.length && !game.s.result""",
                     [base,far]) for p in self.pages)
        assert host.evaluate("id=>game.get(id)?.hp>0",spy)
        print("OK TCP Nova leaves 900 HQ HP, kills nearby drones of both sides and destroys HQ on second hit")

        # A guest can temporarily switch the owner of a visible worker. Its
        # original technology and the previous owner must reach both guests.
        target(spy,"act-hypno",worker)
        self.until(lambda:all(p.evaluate("""([s,w])=>{
                const d=game.get(w);
                return d?.team===1 && d.race===0 && d.hypnosis?.team===0 &&
                    d.hypnosis.at>game.s.time && game.get(s)?.cloaked===false;
            }""",[spy,worker]) for p in self.pages),"guest hypnosis")
        # Accelerate only this timer to avoid an unrelated assault mid-test.
        host.evaluate("id=>game.get(id).hypnosis.at=game.s.time+.2",worker)
        self.until(lambda:all(p.evaluate("""id=>{
            const d=game.get(id);
            return d?.team===0 && d.race===0 && !d.hypnosis;
        }""",worker) for p in self.pages),"worker returns")
        network.tap(red,"home")
        print("OK TCP spy hidden from enemies, hypnosis and ownership return in all snapshots")

    def close(self):
        for device in self.devices:
            device.finish()


def run(browser,archive,classes):
    errors=[]
    pages=[network.device(browser,archive,errors,i) for i in range(3)]
    tap=network.tap
    for page in pages:
        tap(page,"act-tank")
    for count in [3,2]:
        room=TCPRoom(pages[:count],errors,classes)
        try:
            room.start()
            room.orders()
            # A guest cannot issue orders to the host's factory.
            pages[1].evaluate("""lan.send(0,{op:'order',order:{cmd:'cancel',
                              ids:[game.side(0).find(e=>e.kind==='factory').id]}})""")
            room.tick(3)
            assert pages[0].evaluate("game.side(0).find(b=>b.kind==='factory').queue[0]==='scout'")
            if count==3:
                room.balance()
                room.expansion()
                # Losing the host's HQ must keep the other two players connected.
                room.defeat(0,1)
                assert pages[0].evaluate("spectating() && !game.s.result")
                room.capture(0,"spectate")
                tap(pages[1],"pause")
                room.defeat(1,2)
                room.finish(2)
            else:
                tap(pages[1],"pause")
                tap(pages[1],"leave")
                tap(pages[1],"confirmLeave")
                room.until(lambda:pages[0].evaluate("modal==='win'"),"guest quit")
                tap(pages[0],"returnSolo")
                for page in pages[:2]:
                    network.check_solo(page)
            print("OK",count,"game instances using separate JVMs over TCP")
        finally:
            room.close()
    assert not errors,errors

if __name__=="__main__":
    with tempfile.TemporaryDirectory(dir=PROJECT.parent) as classes:
        subprocess.run(lan.JAVA+["-encoding","UTF-8","-cp",lan.SDK/"platforms/android-35/android.jar",
                        "-d",classes,lan.ROOT/"src/ru/polarfrontier/rts/PolarLAN.java",
                        lan.ROOT/"tests/LanProcess.java"],check=True)
        with sync_playwright() as p, zipfile.ZipFile(sys.argv[1]) as archive:
            browser=p.chromium.launch(executable_path=shutil.which("chromium"),headless=True)
            try:
                run(browser,archive,classes)
            finally:
                browser.close()
