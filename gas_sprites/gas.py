"""Газовые станции трёх фракций. Рисуются теми же инструментами, что и остальные здания.

python gas_sprites/gas.py  ->  gas0..2.png, l_gas0..2.png, c_gas0..2.png рядом с этим файлом.
"""
from math import cos, sin, pi
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'PolarFrontier' / 'art'))
import sprites as u  # noqa: E402
import lumen as n    # noqa: E402
import chitin as h   # noqa: E402

W, H = 78, 80
GAS = ['#04301f', '#08603a', '#0f9a4c', '#1cd564', '#55fb8b', '#a9ffc0', '#edfff0', '#ffffff']
ORB = [GAS[i] for i in (0, 0, 1, 2, 3, 4, 5, 7)]  # Глубже и насыщеннее, как железы Хитаров.


def puff(d, x, y, r):
    for dx, dy, k, c in ((0, 0, 1, 2), (-.1, -.12, .84, 3), (-.22, -.28, .55, 4), (-.34, -.42, .25, 5)):
        k *= r
        d.ellipse((x+dx*r-k, y+dy*r-k, x+dx*r+k, y+dy*r+k), GAS[c])


def plume(d, puffs):
    for x, y, r in puffs:          # One dark contour behind the whole cloud.
        d.ellipse((x-r-.7, y-r-.7, x+r+.7, y+r+.7), GAS[0])
    for p in puffs:
        puff(d, *p)


def union():
    u.begin(W, H)
    x = 39
    u.panel(2, 48, 75, 67, 7, u.iron, 9, 6)
    u.panel(6, 41, 71, 60, 8, u.steel, 9, 6)
    u.octagon(u.iron[1], 13, 43, 64, 57, 7, 4)
    plume(u.d, [(42, 5, 2.6), (37, 7.5, 3.4), (40, 12.5, 2.6)])
    # Feed pipes from the glass tanks to the stack.
    for s in (-1, 1):
        for col, w in ((u.K, 6), (u.iron[3], 4), (u.iron[5], 1.6)):
            k = 1 if w < 2 else 0
            u.d.line(((x+s*21, 24-k), (x+s*21, 19-k), (x+s*18, 17-k), (x+s*6, 17-k)), col, width=w, joint='curve')
        u.panel(x+s*12-2, 14, x+s*12+2, 19, 1, u.armor, 1)
    # Reactor drum and the tapered flue.
    u.drum(x, 42, 16, 8, 9, u.steel)
    u.drum(x, 37, 12, 6, 6, u.paint)
    u.poly(u.K, x-6, 17, x+6, 17, x+10, 38, x-10, 38)
    u.poly(u.iron[1], x-5, 17, x+5, 17, x+9, 37, x-9, 37)
    u.poly(u.iron[3], x-5, 17, x-1, 17, x-2, 37, x-9, 37)
    u.poly(u.iron[5], x-4, 17, x-3, 17, x-5, 37, x-7, 37)
    u.line(u.iron[0], x+5, 18, x+8, 37)
    for y, r in ((24, 7), (31, 8)):
        u.rect(u.K, x-r-1, y-1, x+r+1, y+3)
        u.rect(u.armor[3], x-r, y, x+r, y+2)
        u.line(u.armor[6], x-r, y, x+r, y)
    u.drum(x, 16, 7, 3, 3, u.armor)
    u.ell(u.K, x, 16, 5, 2)
    u.ell(GAS[2], x, 16.4, 4, 1.4)
    u.ell(GAS[4], x, 16.6, 2, .7)
    # Twin storage tanks.
    for s in (-1, 1):
        t = x+s*23
        u.panel(t-9, 43, t+9, 50, 6, u.iron, 3)
        u.rect(u.K, t-7, 25, t+7, 46)
        u.rect(GAS[1], t-6, 26, t+6, 45)
        u.rect(GAS[2], t-5, 30, t+4, 45)
        u.rect(GAS[3], t-5, 31, t+2, 45)
        u.ell(GAS[4], t, 30, 5.5, 1.6)
        u.line(GAS[5], t-4, 33, t-4, 43)
        u.line(GAS[6], t-4, 34, t-4, 37)
        for a, b in ((1, 41), (3, 37), (0, 35)):
            u.dot(GAS[5], t+a, b)
        u.panel(t-8, 44, t+8, 47, 3, u.armor, 2)
        u.panel(t-8, 21, t+8, 26, 3, u.armor, 3, 2)
        u.panel(t-4, 18, t+4, 22, 2, u.paint, 2)
    # Front wall: gate with the crest, hazard trim and armoured corner modules.
    u.panel(22, 50, 55, 62, 9, u.steel, 5, 3)
    u.panel(25, 48, 52, 57, 4, u.paint, 4, 3)
    u.crest(x, 50)
    u.rect(u.K, 30, 61, 47, 72)
    for y in range(63, 73, 2):
        u.line(u.iron[2], 31, y, 46, y)
    u.d.rectangle((31, 61, 46, 62), GAS[3])
    u.line(GAS[5], 31, 61, 45, 61)
    for a in (23, 48):
        u.stripe(a, 66, 2)
    for a in (3, 54):
        u.panel(a, 56, a+20, 69, 6, u.iron, 4)
        u.panel(a+1, 51, a+19, 64, 7, u.armor, 4, 3)
        u.panel(a+4, 53, a+16, 60, 6, u.paint, 3, 2)
        u.vent(a+6, 55, 7, 2)
        u.lampbar(a+6, 63, 8)
        u.stripe(a+4, 69, 3)
        u.beacon(a+2, 59)
        u.beacon(a+18, 59)
    return u.finish()


def blade(x, s, pts, width, m):
    """A curved gilded arch with a team-coloured inlay. pts run from foot to tip."""
    def side(k):
        out = []
        for i, (a, b) in enumerate(pts):
            w = width*(1-i/(len(pts)-.6))**.7*k
            out.append((x+s*(a+w), b))
        return out

    def body(a, b):
        return side(a)+side(b)[::-1]
    shape = body(1, -1)
    n.d.line(shape+[shape[0]], n.K, width=3)
    n.p(n.G[2], *shape)
    n.p(n.G[4] if s < 0 else n.G[3], *body(1, .5))
    n.p(m[2] if s < 0 else m[1], *body(.5, -.45))
    n.p(m[4] if s < 0 else m[3], *body(.5, .1))
    n.l(n.G[5], *side(-1))
    n.l(n.G[6] if s < 0 else n.G[5], *side(1))


def lumen():
    n.canvas(W, H)
    x = 39
    M = n.M
    n.base(x, 56, 36, 15)
    for s in (-1, 1):
        blade(x, s, [(27, 52), (27, 40), (24, 27), (18, 15), (12, 7)], 6, M)
    n.facet_floor(x, 50, 27, 11, 7, M)
    n.facet_floor(x, 48, 25, 10, 2, n.G)
    n.facet_floor(x, 47, 23, 9, 2, n.S)
    # The gas pool is a slow vortex.
    n.o(n.K, x, 46, 19, 7.4)
    for i, (w, hh) in enumerate([(18, 6.6), (16, 5.6), (12.5, 4.2), (8, 2.6), (3.5, 1.1)]):
        n.o(GAS[i+1], x+(i % 2), 46, w, hh)
    for r, a0 in ((15, 20), (11, 190), (15, 200)):
        n.l(GAS[5], *[(x+r*cos(a0*pi/180+k*.3), 46+r*.36*sin(a0*pi/180+k*.3)) for k in range(5)])
    # Rising wisp and the suspended crystal.
    n.l(GAS[3], (x, 45), (x+3, 41), (x-2, 37), (x+1, 32))
    n.l(GAS[5], (x-1, 44), (x+2, 41), (x-2, 37))
    n.d.ellipse((x-14, 16, x+14, 24), None, n.K)
    n.d.ellipse((x-13, 17, x+13, 23), None, GAS[3])
    cy = 19
    ring = [(0, -14), (9, -8), (10, 4), (0, 14), (-10, 4), (-9, -8)]
    hexa = [(x+a, cy+b) for a, b in ring]
    A, B, C = (x-5, cy-3), (x+6, cy-3), (x, cy+6)
    n.d.line(hexa+[hexa[0]], n.K, width=3)
    for col, tri in ((4, (hexa[0], hexa[5], A)), (5, (hexa[0], A, B)), (3, (hexa[0], B, hexa[1])),
                     (4, (hexa[5], hexa[4], A)), (3, (A, hexa[4], C)), (4, (A, B, C)),
                     (2, (B, hexa[1], hexa[2])), (2, (B, hexa[2], C)), (2, (hexa[4], hexa[3], C)),
                     (1, (hexa[3], hexa[2], C))):
        n.p(GAS[col], *tri)
    n.l(GAS[6], hexa[4], hexa[5], hexa[0])
    n.l(GAS[6], hexa[0], A, C)
    n.l(GAS[5], A, B, C)
    n.d.arc((x-13, 17, x+13, 23), 20, 160, GAS[5])
    for s in (-1, 1):
        n.diamond(x+s*33.5, 27, 3, 6, GAS)
        n.diamond(x+s*31, 17, 2, 3, GAS)
        blade(x, s, [(24, 66), (26, 55), (23, 43), (17, 33), (13, 28)], 7, M)
        # Buttresses anchoring the arches to the outer ring.
        n.panel_pair(x+s*32, 65, 5, 20, 2, s, M)
        n.foil(x+s*24, 72, s, 8, 20, -1, n.G)
        n.foil(x+s*24, 71, s, 6, 15, -1, M)
        n.diamond(x+s*24, 65, 2, 4, GAS)
    for w, hh, m in ((11, 11, n.G), (9, 9, M), (5, 6, n.D)):
        n.diamond(x, 64, w, hh, m)
    n.diamond(x, 63, 3, 5, GAS)
    return n.done()


def hive():
    h.begin(W, H)
    x = 39
    skin = h.skin
    h.roots(x, 58, 34, 16)
    for d in (-1, 1):
        h.spur((x+18*d, 41), (x+27*d, 28), (x+20*d, 15), 4.5)
        h.spur((x+25*d, 48), (x+33*d, 41), (x+33*d, 31), 3)
    h.cap(x, 47, 27, 19, h.ONYX)
    # Living chimney: ribbed green flesh with a glowing throat.
    plume(h.draw, [(45, 5, 3), (35, 6.5, 2.2), (39, 11, 4.6), (44, 15, 3.2), (37, 19, 3.4)])
    h.face([(x-9, 25), (x+9, 25), (x+15, 44), (x-15, 44)], h.INK)
    h.face([(x-8, 25), (x+8, 25), (x+14, 43), (x-14, 43)], GAS[1])
    for i, c in enumerate((3, 2, 3, 2, 2)):
        a = -7+i*3.3
        h.path([(x+a, 26), (x+a*1.15, 34), (x+a*1.7, 43)], GAS[c], 2)
        h.path([(x+a-.6, 27), (x+a*1.15-.6, 34)], GAS[c+1])
    h.oval(x, 25, 10.5, 4.6, h.INK)
    h.oval(x, 25, 9.5, 3.8, GAS[3])
    h.oval(x, 24.6, 9, 3, GAS[4])
    h.oval(x, 25.4, 7.4, 2.5, GAS[0])
    h.oval(x, 26.2, 5, 1.4, GAS[3])
    h.oval(x-.5, 26.4, 2.6, .7, GAS[5])
    h.path([(x, 26), (x-1, 22)], GAS[4], 2)
    for d in (-1, 1):
        for i in range(3):
            h.cap(x+d*(20+i*4), 42+6*i, 8, 9, h.BRONZE, -d*.5)
            h.pearl(x+d*(24+i*3), 42+6*i, 3, 4, ORB)
        h.armor(x+17*d, 41, 11, 9, skin, d*4)
        h.armor(x+22*d, 51, 11, 9, skin, d*3)
        h.armor(x+25*d, 60, 9, 8, h.BRONZE, d*2)
        h.pearl(x+25*d, 60, 2.6, 2.6, ORB)
        h.spur((x+11*d, 45), (x+17*d, 32), (x+12*d, 19), 4)
    h.cap(x, 54, 15, 14, h.ONYX)
    h.armor(x, 62, 13, 9, h.BRONZE)
    h.armor(x, 56, 14, 10, skin)
    h.armor(x, 48, 12, 9, h.BRONZE)
    h.armor(x, 46, 10, 8, skin)
    for d in (-1, 1):
        h.armor(x+12*d, 61, 7, 8, skin, -d*3)
        h.pearl(x+8*d, 53, 2.2, 2.6, ORB)
        h.spur((x+15*d, 64), (x+17*d, 70), (x+11*d, 76), 3)
    h.pearl(x, 55, 4, 5, ORB)
    h.pearl(x, 45, 2, 2, ORB)
    return h.finish()


if __name__ == '__main__':
    for team in (0, 1, 2):
        u.palette(team)
        n.M = n.TEAMS[team]
        h.skin = h.TEAM[team]
        for prefix, draw in (('', union), ('l_', lumen), ('c_', hive)):
            draw().save(HERE / f'{prefix}gas{team}.png')
