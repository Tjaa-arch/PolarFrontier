"""Polar Frontier 1.3 · capital ships, support units and short-range aircraft.

Run python3 -B art/fleet.py to draw eight views of each unit for each owner.
The larger canvas allows us to check for clipping before packing the strips.
"""
from math import cos, sin, pi
from PIL import Image
import sprites as s
import chitin as c
import lumen as l
from sprites import edge, plate, solid, iron, steel, sensor, brass
from chitin import INK, ONYX, BRONZE, HORN, ALGAE
from lumen import rail, kite, D, G, C, S

FRAME = {"cruiser": 80, "healer": 40, "escort": 24}
CENTER = 48


def battleship():
    """Union heavy gunship with armoured side blisters and four railguns."""
    armor, team, lens = s.armor, s.paint, s.lamp
    sides = [-1, 1] if s.dx >= 0 else [1, -1]
    # Each pontoon has its own engine bell and cooled gun rail.
    def sponson(d):
        def shape(*p):
            return [(x, y*d) for x, y in p[::d]]
        solid(iron, 1, 4, shape((-25, 9), (15, 9), (14, 17), (-18, 21), (-24, 18)))
        plate(steel, -23, d*14, 3, 11, 9, 5, 1, 2)
        plate(iron, -28, d*14, 4, 5, 8, 4)
        edge(lens[2], (-31, d*11, 5), (-31, d*17, 5))
        edge(lens[4], (-31, d*12, 6), (-31, d*16, 6))
        plate(team, -18, d*16, 6, 13, 10, 4, 1, 2)
        plate(steel, -7, d*16, 5, 10, 10, 5, 1, 2)
        for x in (-21, -19, -17, -15, -8, -6):
            edge(iron[1], (x, d*14, 10), (x, d*18, 10))
        edge(team[5], (-22, d*20, 10), (-15, d*20, 10))
        plate(iron, 6, d*15, 6, 17, 10, 4, 1, 3)
        plate(team, 5, d*15, 9, 11, 9, 3, 1, 2)
        for y in (13, 17):
            plate(iron, 15, d*y, 7, 16, 3, 3)
            edge(steel[6], (9, d*y, 10), (21, d*y, 10))
            plate(steel, 22, d*y, 7, 4, 3, 3)
            edge(lens[2], (24, d*y, 8), (24, d*y, 10))
            sensor(24, d*y, 10, lens[4])
        edge(armor[5], (2, d*15, 12), (6, d*15, 12))
        for x in (-9, -2, 6):
            sensor(x, d*21, 7, brass[5])

    def keel():
        solid(iron, 0, 6, [(-26, -6), (-22, -11), (14, -11), (30, -5),
                            (30, 5), (14, 11), (-22, 11), (-26, 6)])
        plate(armor, -6, 0, 6, 39, 21, 5, 1, 4)
        plate(team, 10, 0, 6, 20, 20, 5, 1, 4)
        plate(steel, 23, 0, 3, 15, 14, 6, 1, 3)
        plate(team, 20, 0, 8, 13, 11, 4, 1, 3)
        for d in (-1, 1):
            edge(steel[5], (22, 0, 12), (18, d*4, 12))
            edge(iron[1], (25, 0, 12), (21, d*4, 12))
            plate(iron, 29, d*4, 4, 11, 4, 4)
            plate(armor, 29, d*4, 7, 6, 4, 3)
            edge(team[3], (26, d*4, 10), (31, d*4, 10))
            sensor(35, d*4, 7, lens[4])
            # Diffractive exhaust grid.
            plate(iron, -27, d*4, 4, 8, 7, 5, 1, 2)
            for z in (5, 7):
                edge(lens[3], (-31, d*2, z), (-31, d*6, z))
            for x in (-23, -21, -19, -17):
                edge(iron[1], (x, d*2, 11), (x, d*6, 11))
            edge(team[3], (-18, d*8, 11), (10, d*8, 11))

    def bridge():
        plate(iron, -5, 0, 10, 24, 15, 3, 1, 3)
        plate(team, -4, 0, 13, 20, 14, 4, 1, 3)
        plate(armor, -5, 0, 17, 12, 10, 3, 1, 2)
        plate(iron, -1, 0, 19, 7, 11, 3, 1, 2)
        for d in (-1, 1):
            edge(lens[3], (3, 0, 21), (2, d*4, 21))
            sensor(2, d*3, 21, lens[4])
            edge(iron[0], (-11, d*5, 16), (-16, d*6, 23))
            sensor(-16, d*6, 23, brass[5])
            edge(steel[4], (-11, d*6, 17), (-16, d*6, 22))
            edge(brass[4], (6, d*4, 15), (11, d*4, 13))
            # Angled armored fins on the engine housing.
            s.facet(team[1], (-23, d*10, 10), (-27, d*10, 17),
                    (-23, d*10, 17), (-12, d*10, 10))
            edge(team[6], (-27, d*10, 17), (-23, d*10, 17))
            edge(team[4], (-23, d*10, 17), (-12, d*10, 10))
        edge(team[4], (-2, -3, 22), (-2, 3, 22))
        for x in (-9, -7, -5):
            edge(iron[2], (x, -2, 20), (x, 2, 20))
        edge(lens[4], (-1, -2, 22), (-1, 2, 22))

    sponson(sides[0])
    keel()
    sponson(sides[1])
    bridge()


def carrier():
    """Lumen mothership · two gold-edged launch lanes and a prism reactor."""
    team = l.M

    def hull(d):
        kite(D, (-21, 0, 1), (0, 27*d, 3), 10, 3)
        kite(team, (-26, 0, 3), (4, 27*d, 5), 7, 3)
        kite(G, (-17, 17*d, 3), (22, 20*d, 3), 8, 3, .35)
        kite(team, (-18, 17*d, 5), (25, 19*d, 4), 7, 4, .39)
        kite(S, (-14, 22*d, 7), (17, 22*d, 6), 3, 2, .3)
        kite(G, (-7, 23*d, 8), (28, 19*d, 5), 2, 1)
        rail(C[4], (-15, d*21, 6), (-7, d*25, 6), (7, d*24, 6))
        # Dark runway. The paired blue-green rails run to the launch point.
        kite(D, (-20, 14*d, 9), (26, 16*d, 6), 5, 1, .32)
        for y in (12, 16):
            rail(C[3], (-12, y*d, 10), (8, d*(y+1), 9), (17, d*(y+1), 8))
            rail(C[5], (-9, y*d, 10), (4, d*(y+1), 9))
        for x in (0, 5, 10):
            rail(G[5], (x, d*13, 10), (x+2, d*15, 10), (x, d*17, 10))
        kite(team, (-27, d*16, 11), (0, d*13, 10), 6, 2, .46)
        kite(G, (-23, d*16, 13), (-4, d*14, 12), 3, 2)
        l.gem(-15, d*15, 15, 2, 3)
        rail(C[6], (-26, d*16, 9), (-19, d*13, 8))

    hull(l.fins()[0])
    kite(G, (-31, 0, 1), (34, 0, 2), 14.5, 5, .44)
    kite(S, (-31, 0, 4), (32, 0, 4), 13, 4, .44)
    kite(team, (-29, 0, 6), (30, 0, 6), 11, 6, .44)
    hull(l.fins()[1])
    for d in (-1, 1):
        kite(G, (-30, 7*d, 11), (14, 5*d, 10), 3, 2)
        kite(S, (-26, 7*d, 12), (11, 5*d, 11), 2, 3)
        rail(C[4], (-28, d*7, 10), (-8, d*9, 11), (6, d*7, 11))
        rail(G[6], (9, d*5, 12), (18, d*4, 11), (30, 0, 7))
    kite(D, (-17, 0, 11), (20, 0, 11), 7, 4)
    kite(team, (-16, 0, 13), (17, 0, 13), 6, 2)
    x, y = l.project(-3, 0, 15)
    l.diamond(x, y, 10, 8, G)
    l.diamond(x, y, 8, 7, D)
    l.shard(x, y+4, 5, 17)
    for d in (-1, 1):
        kite(team, (-18, 6*d, 18), (5, d*8, 12), 4, 2, .6)
        rail(G[6], (-18, d*6, 18), (-9, d*8, 16), (5, d*8, 12))
    l.gem(16, 0, 12, 2, 3)


def druid():
    """Druid with a central living gem and a ring of articulated petals."""
    for d in l.fins():
        kite(l.M, (-11, d*5, 1), (3, 0, 5), 4, 2)
        kite(G, (-13, d*9, 7), (1, 0, 5), 3, 3)
        kite(l.M, (-13, d*9, 9), (1, 0, 7), 2, 2)
        kite(G, (-6, d*12, 9), (10, d*5, 5), 3, 2)
        kite(l.M, (-5, d*12, 10), (8, d*5, 7), 2, 2)
        rail(C[5], (-12, d*8, 8), (-4, d*13, 9), (6, d*11, 7), (10, d*5, 5))
        l.gem(7, 10*d, 7, 1, 2)
    kite(S, (-9, 0, 6), (11, 0, 4), 6, 4)
    kite(l.M, (-7, 0, 8), (7, 0, 7), 5, 3)
    x, y = l.project(0, 0, 11)
    l.diamond(x, y, 6, 7, G)
    l.diamond(x, y, 5, 6, D)
    l.diamond(x, y, 4, 5, C)
    for width, color in [(3, C[0]), (1, C[6])]:
        l.d.line([(x, y-3), (x, y+2)], color, width)
        l.d.line([(x-2, y-1), (x+2, y-1)], color, width)


def interceptor():
    """Lumen short-range dart, swept wings and plasma blade."""
    for d in l.fins():
        kite(l.M, (-6, 7*d, 3), (4, d, 2), 2.7, 1.5)
        rail(C[4], (-6, d*7, 3), (0, d*6, 2))
        rail(G[5], (-5, d*6, 4), (5, d, 3))
    kite(S, (-8, 0, 3), (9, 0, 3), 2.8, 2)
    kite(l.M, (-7, 0, 4), (6, 0, 4), 2.5, 2)
    rail(C[6], (1, 0, 5), (8, 0, 3))
    l.gem(0, 0, 6, 1, 1)


def queen(q):
    """Chitar queen, wing veins feeding the brood chambers in her abdomen."""
    team = c.skin
    for d in (-1, 1):
        # Tucked feet and waxy, ribbed hindwings.
        for x in (-5, 1, 7):
            q.claw((x, 3*d, 4), (x-4, d*12, 1), (x+2, d*14, -3), 2, BRONZE)
        q.claw((-3, d*5, 7), (-13, d*15, 7), (-23, d*20, 10), 5, team)
        q.line(HORN[5], (-5, d*6, 8), (-15, d*16, 9), (-23, d*20, 10))

        # Outer membrane and branching vein pattern.
        wing = [(6, d*4, 8), (13, d*16, 10), (10, d*26, 12),
                (0, d*33, 14), (-12, d*34, 13), (-7, d*26, 11),
                (-13, d*28, 10), (-10, d*18, 9), (-16, d*18, 9), (-3, d*7, 8)]
        q.line(INK, *wing, wing[0], width=3)
        q.pole(team[2], *wing)
        q.pole(team[4], (5, d*6, 8), (12, d*16, 10), (9, d*25, 12),
               (-10, d*33, 13), (-5, d*24, 11), (-12, d*26, 10), (-6, d*15, 9))
        q.pole(team[5], (5, d*6, 8), (9, d*17, 10), (-8, d*31, 13), (2, d*18, 10))
        q.pole(team[3], (-1, d*9, 8), (-1, d*20, 10), (-12, d*17, 9))
        q.line(ONYX[1], *wing[:5], width=3)
        q.line(BRONZE[4], *wing[:5], width=2)
        q.line(HORN[6], *wing[:5])
        q.line(team[7], (5, d*6, 8), (6, d*18, 10), (-10, d*33, 13))
        q.line(team[6], (6, d*18, 10), (0, d*20, 10), (-11, d*26, 10))
        q.line(team[6], (6, d*18, 10), (-6, d*14, 9), (-14, d*17, 9))
        q.line(team[6], (3, d*21, 11), (-5, d*24, 11))
        q.plate(8, d*21, 11, 3, 4, 1.4, BRONZE)
        q.light(8, d*21, 12, 1.7)

    def abdomen():
        q.claw((-18, 0, 4), (-27, 0, 5), (-34, 0, 11), 3.5)
        for x, width, pal in [(-23, 4, ONYX), (-20, 6, HORN), (-17, 8, ONYX),
                              (-14, 9, BRONZE), (-11, 10, ONYX), (-9, 10, team)]:
            q.plate(x, 0, 7, 5, width, .75*width, pal)
        for d in (-1, 1):
            q.claw((-9, d*7, 9), (-15, d*10, 10), (-23, d*6, 8), 1.5, HORN)
            q.light(-10, d*5, 12, 2)
        q.light(-14, 0, 14, 2.4)

    def body():
        q.plate(3, 0, 7, 11, 10, 8, ONYX)
        q.plate(2, 0, 9, 10, 9, 7, team)
        for d in (-1, 1):
            q.claw((6, d*6, 11), (1, d*9, 12), (-8, d*8, 12), 2.5, HORN)
        q.plate(2, 0, 14, 6, 6.5, 4, BRONZE)
        q.plate(2, 0, 15, 5, 5.5, 3, team)
        q.light(2, 0, 18, 2.6)

    def crown():
        for d in (-1, 1):
            q.claw((13, d*6, 5), (20, d*10, 6), (28, d*4, 4), 2.7)
            q.claw((14, d*5, 10), (19, d*8, 15), (24, d*11, 18), 1.3, BRONZE)
            q.light(24, d*11, 18, 1)
        q.plate(14, 0, 7, 8, 8, 6, BRONZE)
        q.plate(15, 0, 9, 6.3, 7.2, 5, team)
        q.claw((14, 0, 12), (16, 0, 18), (19, 0, 23), 2)
        for d in (-1, 1):
            q.claw((14, d*3, 11), (13, d*5, 15), (12, d*7, 18), 1.8)
            q.light(19, d*4, 11, 1.8)
        q.sight(21, 7, 2)

    q.order([(-12, 0, abdomen), (2, 0, body), (14, 0, crown)])


def nurse(q):
    """Nurse beetle with siphon claws and a luminous reservoir."""
    for d in (-1, 1):
        q.leg(d, -4, 9, -4, 1.1)
        q.leg(d, -1, 11, 0, 1.1)
        q.leg(d, 4, 9, 4, 1.05)
        q.claw((3, d*5, 4), (10, d*8, 5), (13, d*3, 4), 1.7, c.skin)
        q.line(ALGAE[5], (4, d*5, 5), (10, d*8, 5), (13, d*3, 4))
    q.plate(-1, 0, 6, 9, 8, 5, c.skin)
    q.plate(6, 0, 5, 5, 4, 3, BRONZE)
    q.sight(10, 6, 2)
    for d in (-1, 1):
        q.claw((-2, d*5, 7), (-7, d*7, 8), (-11, d*4, 11), 1.8, BRONZE)
        q.plate(-1, d*7, 7, 4, 2.6, 2.8, c.skin)
    q.plate(-2, 0, 9, 7, 6, 5, c.skin)
    x, y = q.pos(-2, 0, 13)
    c.pearl(x, y, 4, 4, ALGAE)
    for r, color in [(3, ALGAE[1]), (1, ALGAE[7])]:
        c.path([(x-2, y), (x+2, y)], color, r)
        c.path([(x, y-2), (x, y+2)], color, r)


def bee(q):
    """Worker in the queen's combat brood."""
    for d in (-1, 1):
        q.claw((1, d, 2), (2, d*6, 3), (-3, d*8, 4), 2.1, c.skin)
        q.line(c.skin[6], (1, d, 2), (2, 6*d, 3), (-3, d*8, 4))
    q.claw((-2, 0, 2), (-5, 0, 3), (-8, 0, 3), 1, BRONZE)
    for x, pal in ((-4, HORN), (-2, ONYX), (0, HORN), (3, c.skin)):
        q.plate(x, 0, 3, 2, 2.8, 2.25, pal)
    q.light(5, 0, 4, .9)


class Brood(c.Creature):
    def pos(self, *xyz):
        x, y = super().pos(*xyz)
        return x + CENTER - 24, y + CENTER - 24


def draw_frame(prefix, fn, direction, size):
    """Same camera as the existing units, with extra space for flight decks."""
    dim = CENTER * 2
    offset = {80: 8, 40: 5, 24: 2}[size]
    if prefix == 'c_':
        c.begin(dim, dim)
        fn(Brood(direction, offset))
        return c.finish()
    module, attr = (l, 'project') if prefix else (s, 'at')
    original = getattr(module, attr)

    def project(*xyz):
        x, y = original(*xyz)
        return x + CENTER - 24, y

    setattr(module, attr, project)
    try:
        if prefix:
            l.canvas(dim, dim)
            l.cs = round(cos(direction*pi/4), 6)
            l.sn = round(sin(direction*pi/4), 6)
            l.mid = CENTER + offset
            fn()
            return l.done()
        s.begin(dim, dim)
        s.view(direction, CENTER + offset)
        fn()
        return s.finish()
    finally:
        setattr(module, attr, original)


def strip(prefix, fn, size):
    from hires import SCALE
    frames = Image.new("RGBA", (size*8*SCALE, size*SCALE))
    margin = CENTER - size//2
    for i in range(8):
        image = draw_frame(prefix, fn, i, size)
        x, y, u, v = image.getbbox()
        assert min(x, y) > margin*SCALE and max(u, v) < (CENTER+size//2)*SCALE, (fn.__name__, i, (x, y, u, v))
        frames.paste(image.crop(tuple(v*SCALE for v in (margin, margin, margin+size, margin+size))), (i*size*SCALE, 0))
    return frames


def render_all():
    for team in range(3):
        s.palette(team)
        l.M = l.TEAMS[team]
        c.skin = c.TEAM[team]
        for prefix, models in [('', [battleship]), ('l_', [carrier, druid, interceptor]),
                               ('c_', [queen, nurse, bee])]:
            for (kind, size), fn in zip(FRAME.items(), models):
                strip(prefix, fn, size).save(s.ART / f'{prefix}{kind}{team}.png')


if __name__ == "__main__":
    render_all()
