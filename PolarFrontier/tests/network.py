"""Exercise the multiplayer UI and simulation with a local, in-memory Android bridge.

Run python tests/network.py [path/to/game.apk] with Playwright and Chromium.
The app's LAN messages pass unmodified between isolated WebViews. This checks
the game protocol, not Android's actual Wi-Fi or TCP implementation.
"""
import mimetypes
from pathlib import Path
import shutil
import sys
import zipfile

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1] / "web"
ORIGIN = "https://appassets.androidplatform.net/"
IP = "192.168.1.100"
BRIDGE = """
window.inbox = [];
window.outbox = [];
window.PolarLAN = {
  host() { outbox.push({type:'host'}); },
  join(ip) { outbox.push({type:'join',ip}); },
  lock() { outbox.push({type:'lock'}); },
  send(to,data) { outbox.push({type:'send',to,data}); },
  close() { outbox.push({type:'close'}); },
  poll() { return JSON.stringify(inbox.splice(0)); }
};
"""
BUTTON = """id => {
  const b = hits.find(h => h.id === id);
  if (!b) throw Error(id + ' missing in ' + modal + ': ' + hits.map(h=>h.id));
  return [(b.x+b.w/2)*scale, (b.y+b.h/2)*scale];
}"""


def tap(page, button):
    page.touchscreen.tap(*page.evaluate(BUTTON, button))


def device(browser, archive, errors, i, pixel_ratio=1):
    def asset(route):
        url = route.request.url
        if not url.startswith(ORIGIN):
            return route.abort()
        name = url[len(ORIGIN):]
        if archive is None:
            route.fulfill(path=ROOT / name)
        else:
            route.fulfill(body=archive.read("assets/" + name),
                          content_type=mimetypes.guess_type(name)[0])

    page = browser.new_page(viewport={"width": 800, "height": 360}, is_mobile=True,
                            has_touch=True, device_scale_factor=pixel_ratio)
    page.on("pageerror", lambda exc: errors.append((i, str(exc))))
    page.route("**/*", asset)
    page.add_init_script(BRIDGE)
    page.clock.install(time=1800000000)
    page.goto(ORIGIN + "index.html")
    page.wait_for_function("window.gameBack && ready", timeout=10000)
    page.clock.pause_at(1800000060)
    return page


class Room:
    """Route Android callbacks and clock ticks deterministically, with no sockets."""

    def __init__(self, pages, errors):
        self.pages = pages
        self.errors = errors
        self.online = set()
        self.locked = False

    def emit(self, recipient, event):
        self.pages[recipient].evaluate("e => inbox.push(e)", event)

    def disconnect(self, actor):
        if actor not in self.online:
            return
        self.online.remove(actor)
        if actor == 0:
            for guest in self.online:
                self.emit(guest, {"type": "error", "message": "Связь потеряна"})
            self.online.clear()
        elif 0 in self.online:
            self.emit(0, {"type": "left", "id": actor})

    def pump(self):
        for i, page in enumerate(self.pages):
            for m in page.evaluate("outbox.splice(0)"):
                kind = m["type"]
                if kind == "host":
                    assert i == 0
                    self.online.add(0)
                    self.locked = False
                    self.emit(0, {"type": "host", "ip": IP})
                elif kind == "join":
                    assert 0 in self.online and not self.locked and m["ip"] == IP
                    self.online.add(i)
                    self.emit(0, {"type": "join", "id": i})
                    self.emit(i, {"type": "joined", "id": i})
                elif kind == "lock":
                    assert i == 0
                    self.locked = True
                elif kind == "close":
                    self.disconnect(i)
                elif kind == "send" and i in self.online:
                    assert isinstance(m["data"], str)
                    to = m["to"]
                    assert (i == 0 and to in (-1, 1, 2)) or (i and to == 0)
                    recipients = self.online - {0} if to == -1 else self.online & {to}
                    for target in recipients:
                        self.emit(target, {"type": "data", "id": i, "data": m["data"]})
        assert not self.errors, self.errors

    def tick(self, n=1):
        self.pump()
        for _ in range(n):
            # Host simulation first, then all guests see its newest snapshot.
            self.pages[0].clock.fast_forward(100)
            self.pump()
            for page in self.pages[1:]:
                page.clock.fast_forward(100)
            self.pump()

    def until(self, condition, label):
        for _ in range(40):
            if condition():
                return
            self.tick()
        state = [page.evaluate("[modal, game.s.time, game.s.players, game.s.removed, "
                               "game.s.result, hits.map(b=>b.id)]") for page in self.pages]
        raise AssertionError((label, state))

    def start(self):
        host = self.pages[0]
        for page in self.pages:
            tap(page, "lan")
        tap(host, "host")
        self.tick(2)
        for guest in self.pages[1:]:
            tap(guest, "join")
            guest.evaluate("ip => { lan.ip=ip; draw(); }", IP)
            tap(guest, "connect")
            self.tick(3)
        target = 4 if len(self.pages)==3 else 2
        for _ in range(3):
            if host.evaluate("lan.area")==target:
                break
            tap(host, "lanArea")
            self.tick(2)
        self.until(lambda: all(p.evaluate("lan.area") == target for p in self.pages), "shared lobby map")
        tap(host, "startLan")
        self.until(lambda: all(p.evaluate("game.s.players") == len(self.pages)
                               for p in self.pages), "start game")
        assert self.locked
        for i, page in enumerate(self.pages):
            assert page.evaluate("[game.s.area, W*H, ore.length, mapSize]")==[target,1600*960*target,59 if target==4 else 36,len(self.pages)]
            assert page.evaluate("zoneReady")
            assert page.evaluate("[me, view()[0]?.team, view()[0]?.kind]") == [i, i, "factory"]
            assert page.evaluate("game.s.winner===-1 && !game.s.result")

    def orders(self):
        """Use a different order per color so a swapped player index is visible."""
        kinds = ["scout", "tank", "wing"][:len(self.pages)]
        # The TCP room picks Chitars for team 3, the simulated room defaults
        # to Union. A Hornet costs 70/30 and a Hawk costs 95/45.
        third = [310, 65] if self.pages[0].evaluate("game.s.races[2]===2") else [285, 50]
        expected = [[315, 95], [260, 65], third][:len(kinds)]
        for page, kind in zip(self.pages, kinds):
            tap(page, "act-" + kind)
        self.tick(5)
        for page in self.pages:
            assert page.evaluate("game.all.filter(b=>b.kind==='factory').map(b=>b.queue[0])") == kinds
            assert page.evaluate("game.s.stock") == expected

        # Send the last guest into battle and give everyone else a hold order.
        for i, page in enumerate(self.pages):
            tap(page, "army")
            assert page.evaluate("view().length===4 && view().every(e=>e.team===me)")
            tap(page, "act-target" if i == len(kinds)-1 else "act-hold")
        self.tick(6)
        positions = """game.side(game.s.players-1).filter(isArmy).map(e=>[e.x,e.y])"""
        start = self.pages[0].evaluate(positions)
        self.tick(6)
        end = self.pages[0].evaluate(positions)
        assert any(abs(a[0]-b[0])+abs(a[1]-b[1]) > 5 for a,b in zip(start,end))
        for page in self.pages:
            assert page.evaluate("""game.all.filter(isArmy).every(e=>
                e.order===(e.team===game.s.players-1?'advance':'hold'))""")
            others = page.evaluate(positions)
            assert len(others) == len(end)
            # The newest broadcast can be a few simulation ticks behind.
            assert all(abs(a-b) < 16 for u,v in zip(end,others) for a,b in zip(u,v)), (end, others)

    def defeat(self, victim, victor):
        # The host still resolves the actual shot and HQ destruction in game.step().
        self.pages[0].evaluate("""([victim,victor])=>{
            const h=game.hq(victim);
            h.hp=1;
            const tank=game.spawn('tank',victor,{x:h.x+68,y:h.y});
            game.set(tank,'focus',h,h.id);
        }""", [victim, victor])
        self.until(lambda: all(p.evaluate("t=>!game.hq(t)", victim) for p in self.pages),
                   f"defeat team {victim}")

    def finish(self, winner):
        self.until(lambda: all(p.evaluate("hits.some(b=>b.id==='returnSolo')")
                               for p in self.pages), "show results")
        for i, page in enumerate(self.pages):
            assert page.evaluate("[game.s.winner,game.s.result]") == [
                winner, "win" if i == winner else "lose"]
            tap(page, "returnSolo")
            check_solo(page)


def check_solo(page):
    # A queued solo tank survives the entire LAN session and map change.
    assert page.evaluate("""!game.s.players && me===0 && mapSize===2 && area===game.s.area && W===MAPS[area].w &&
        game.side(0).some(e=>e.kind==='factory' && e.queue[0]==='tank')""")


def run(browser, archive):
    errors = []
    pages = [device(browser, archive, errors, i) for i in range(3)]
    for i,page in enumerate(pages):
        tap(page, "setup")
        for _ in range(i):
            tap(page, "mapArea")
        tap(page, "startSolo")
        assert page.evaluate("area") == 2**i
        tap(page, "act-tank")

    room = Room(pages, errors)
    room.start()
    room.orders()
    room.defeat(1, 2)
    for page in pages:
        assert page.evaluate("game.s.winner===-1 && !game.s.result && !game.side(1).length")
    assert pages[1].evaluate("!view().length && !hits.some(b=>b.id==='act-target')")
    room.defeat(0, 2)
    room.finish(2)
    assert [p.evaluate("area") for p in pages]==[1,2,4]
    print("3 players: individual orders, resources, movement, spectator, result, solo restore passed.")

    for page in pages[:2]:
        if page.evaluate("modal==='pause'"):
            tap(page, "resume")
    room = Room(pages[:2], errors)
    room.start()
    room.orders()
    host, guest = room.pages
    tap(guest, "pause")
    before = host.evaluate("game.s.time")
    room.tick(4)
    assert host.evaluate("game.s.time") > before
    tap(guest, "leave")
    tap(guest, "confirmLeave")
    check_solo(guest)
    room.until(lambda: host.evaluate("hits.some(b=>b.id==='returnSolo')"), "guest disconnect")
    assert host.evaluate("game.s.winner===0 && game.s.result==='win'")
    tap(host, "returnSolo")
    check_solo(host)
    assert not errors, errors
    print("2 players: orders, live pause menu, guest departure, victory, solo restore passed.")


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"), headless=True)
        try:
            if len(sys.argv) > 1:
                with zipfile.ZipFile(sys.argv[1]) as apk:
                    run(browser, apk)
            else:
                run(browser, None)
        finally:
            browser.close()
