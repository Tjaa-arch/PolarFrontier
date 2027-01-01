"""Interface skins for the three factions, drawn with the same brushes as their buildings.

ui_btn<race>.png    six 36x36 button cells: plain, cyan, red, gold, lime, pressed
ui_frame<race>.png  120x120 nine-slice frame for windows, transparent inside
ui_top<race>.png    96x56 repeating strip of the upper bar
ui_low<race>.png    96x108 repeating strip of the lower bar
Sizes are in world units. One unit is three pixels, as in all other sprites.
"""
from PIL import Image

import chitin as h
import lumen as n
import sprites as u
from hires import SCALE, surface

ART = u.ART
# Button body (top, middle, bottom) and its glowing accent.
TINTS = [
    [('#2c4258', '#1a2b40', '#101c2e'), ('#14506a', '#0e3550', '#0a2338'), ('#6b2f38', '#46222d', '#28151f'),
     ('#66491a', '#443114', '#281c0e'), ('#1d5b41', '#123c30', '#0b2420'), ('#3f7594', '#2b5874', '#1d4059')],
    [('#1d3a66', '#122647', '#0b1730'), ('#0b5b6e', '#083c52', '#062639'), ('#6d2740', '#471a31', '#290f20'),
     ('#6b4a1c', '#473016', '#2a1c10'), ('#17604c', '#0e4038', '#092826'), ('#2f78a8', '#1f5684', '#153c61')],
    [('#46304a', '#2d1f33', '#1b1323'), ('#1f5560', '#173a46', '#10242f'), ('#732c2b', '#4b1d21', '#2b1218'),
     ('#70461c', '#4a2d16', '#2c1b11'), ('#3f5f1d', '#2a4118', '#1a2913'), ('#7a5470', '#573a52', '#3c283b')]]
GLOW = ['#7d97ad', '#58eeff', '#ff7165', '#ffca65', '#70f7a4', '#edf7ff']


def shades(d, box, colors, cut):
    """Vertical three-tone fill with clipped corners. It survives stretching in both directions."""
    x, y, r, b = box
    steps = 9
    for i in range(steps):
        t = i/(steps-1)*2
        a, z = (colors[0], colors[1]) if t < 1 else (colors[1], colors[2])
        k = t % 1 if t < 2 else 1
        col = '#'+''.join(f'{round(int(a[j:j+2], 16)*(1-k)+int(z[j:j+2], 16)*k):02x}' for j in (1, 3, 5))
        y0, y1 = y+(b-y)*i/steps, y+(b-y)*(i+1)/steps
        inset = max(0, cut-min(y0-y, b-y1))
        d.polygon(((x+inset, y0), (r-inset, y0), (r-max(0, cut-min(y1-y, b-y1)), y1), (x+max(0, cut-min(y1-y, b-y1)), y1)), col)


def octo(d, x, y, r, b, c, col):
    d.polygon((x+c, y, r-c, y, r, y+c, r, b-c, r-c, b, x+c, b, x, b-c, x, y+c), col)


def union_button(d, tint, glow):
    octo(d, 0, 0, 35, 35, 5, u.K)
    octo(d, 1, 1, 34, 34, 4.4, u.steel[1])
    octo(d, 1, 1, 34, 33, 4.4, u.steel[3])
    d.line((6, 1, 29, 1), u.steel[6], width=.8)
    d.line((1, 6, 1, 28), u.steel[5], width=.8)
    octo(d, 3, 3, 32, 32, 3.6, u.K)
    shades(d, (4, 4, 31, 31), tint, 3)
    # Lit corner brackets and rivets in the casting.
    for x, y, a, b in ((4, 4, 1, 1), (31, 4, -1, 1), (4, 31, 1, -1), (31, 31, -1, -1)):
        d.line((x+a*6, y, x+a*3, y, x, y+b*3, x, y+b*6), glow, width=.8)
    for x in (9, 26):
        d.ellipse((x-.4, 1.6, x+.4, 2.4), u.steel[0])


def lumen_button(d, tint, glow):
    octo(d, 0, 0, 35, 35, 6, n.K)
    octo(d, .8, .8, 34.2, 34.2, 5.6, n.G[2])
    d.line((6, 1, 29, 1), n.G[6], width=.8)
    d.line((1, 29, 1, 6.5, 6.5, 1), n.G[5], width=.8)
    octo(d, 2, 2, 33, 33, 5, n.K)
    octo(d, 2.6, 2.6, 32.4, 32.4, 4.6, n.M[2])
    octo(d, 3.6, 3.6, 31.4, 31.4, 4.2, n.K)
    shades(d, (4, 4, 31, 31), tint, 4)
    # Gilded facets cover the corners, a cut gem sits in two of them.
    for x, y, a, b in ((1, 1, 1, 1), (34, 1, -1, 1), (1, 34, 1, -1), (34, 34, -1, -1)):
        d.polygon((x+a*4.6, y+b*.4, x+a*8.6, y+b*.4, x+a*.4, y+b*8.6, x+a*.4, y+b*4.6), n.G[4 if b > 0 else 2])
        d.line((x+a*8.6, y+b*.4, x+a*.4, y+b*8.6), n.G[6 if b > 0 else 3], width=.5)
    for x, y in ((4.2, 4.2), (30.8, 30.8)):
        d.polygon((x, y-2.6, x+2, y, x, y+2.6, x-2, y), n.K)
        d.polygon((x, y-1.9, x+1.4, y, x, y+1.9, x-1.4, y), glow)
        d.line((x-.6, y-.5, x, y-1.2), '#ffffff', width=.4)


def hive_button(d, tint, glow):
    octo(d, 0, 0, 35, 35, 7, h.INK)
    octo(d, 1, 1, 34, 34, 6.4, h.BRONZE[1])
    octo(d, 1, 1, 34, 32.6, 6.4, h.BRONZE[3])
    d.line((7, 1.2, 28, 1.2), h.BRONZE[6], width=.9)
    d.line((1.2, 27, 1.2, 7), h.BRONZE[5], width=.9)
    octo(d, 3, 3, 32, 32, 5.2, h.INK)
    shades(d, (4, 4, 31, 31), tint, 4.6)
    # Hooked claws grip the corners.
    for x, y, a, b in ((1, 1, 1, 1), (34, 1, -1, 1), (1, 34, 1, -1), (34, 34, -1, -1)):
        d.polygon((x+a*.5, y+b*10, x+a*.5, y+b*5, x+a*5, y+b*.5, x+a*10, y+b*.5, x+a*5.4, y+b*2.6, x+a*2.6, y+b*5.4), h.INK)
        d.polygon((x+a*.9, y+b*9, x+a*.9, y+b*5, x+a*5, y+b*.9, x+a*9, y+b*.9, x+a*5.2, y+b*2.2, x+a*2.2, y+b*5.2), h.HORN[4 if b > 0 else 3])
        d.line((x+a*1.2, y+b*6, x+a*5, y+b*1.4), h.HORN[6], width=.5)
    for x, y in ((31, 5), (5, 31)):
        d.ellipse((x-1.9, y-1.9, x+1.9, y+1.9), h.INK)
        d.ellipse((x-1.3, y-1.3, x+1.3, y+1.3), glow)
        d.ellipse((x-.8, y-.8, x-.3, y-.3), '#ffffff')


def buttons(race):
    sheet = Image.new('RGBA', (36*6*SCALE, 36*SCALE))
    for i in range(6):
        im, d = surface(36, 36)
        (union_button, lumen_button, hive_button)[race](d, TINTS[race][i], GLOW[i])
        sheet.paste(im, (i*36*SCALE, 0))
    return sheet


# ---- Window frames. The window edge runs 10 units inside the picture. ----
def union_frame():
    u.begin(120, 120)
    lo, hi = 7, 112
    for a, b, r, t in ((lo, lo, hi, lo+5), (lo, hi-5, hi, hi), (lo, lo, lo+5, hi), (hi-5, lo, hi, hi)):
        u.rect(u.K, a-1, b-1, r+1, t+1)
        u.rect(u.steel[2], a, b, r, t)
    u.line(u.steel[6], lo, lo, hi, lo)
    u.line(u.steel[4], lo, lo+1, hi, lo+1)
    u.line(u.steel[5], lo, lo, lo, hi)
    u.line(u.steel[1], lo, lo+5, hi, lo+5)
    u.line(u.steel[4], lo, hi-5, hi, hi-5)
    u.line(u.steel[0], lo, hi, hi, hi)
    u.line(u.paint[3], lo+3, lo, lo+3, hi)
    u.line(u.paint[3], hi-3, lo, hi-3, hi)
    u.line(u.paint[4], lo, lo+3, hi, lo+3)
    for x in (48, 71):        # Bolts once per repeating section.
        u.dot(u.K, x, lo+4)
        u.dot(u.steel[5], x, hi-3)
    for x in (2, 97):
        for y in (2, 95):
            u.panel(x, y, x+20, y+15, 5, u.iron, 5, 4)
            u.panel(x+1, y, x+19, y+12, 4, u.armor, 5, 4)
            u.panel(x+4, y+3, x+16, y+9, 2, u.paint, 3, 2)
            u.beacon(x+(2 if x < 50 else 18), y+8)
            u.stripe(x+4, y+15, 3)
    return u.finish()


def lumen_frame():
    n.canvas(120, 120)
    lo, hi = 8, 111
    for k, col in ((5, n.K), (3.6, n.G[2]), (2.2, n.K), (1.3, n.M[2])):
        n.d.line((lo+1.5, lo+1.5, hi-1.5, lo+1.5, hi-1.5, hi-1.5, lo+1.5, hi-1.5, lo+1.5, lo+1.5), col, width=k)
    n.l(n.G[6], (lo, lo), (hi, lo))
    n.l(n.G[5], (lo, lo), (lo, hi))
    n.l(n.G[4], (lo, hi), (hi, hi), (hi, lo))
    for s in (-1, 1):
        x = 60+s*49
        # Folded blades reach along the sides from a gem in each corner.
        n.foil(x+s*1, 34, s, 4, 24, 0, n.M)
        n.foil(x+s*1, 109, s, 4, 24, 0, n.M)
        for y, b in ((11, 1), (108, -1)):
            n.p(n.K, (x-s*25, y-3), (x-s*6, y-7), (x-s*6, y+7), (x-s*12, y+3))
            n.p(n.G[4], (x-s*23, y-2), (x-s*6, y-6), (x-s*6, y))
            n.p(n.G[2], (x-s*23, y-2), (x-s*6, y), (x-s*6, y+5), (x-s*12, y+2))
            n.l(n.G[6], (x-s*23, y-2), (x-s*6, y-6))
            n.diamond(x, y, 9, 9, n.G)
            n.diamond(x, y, 7, 7, n.M)
            n.diamond(x, y-1, 4, 5, n.C)
    return n.done()


def hive_frame():
    h.begin(120, 120)
    lo, hi = 9, 110
    d = h.draw
    for k, col in ((7, h.INK), (5, h.BRONZE[1]), (3.4, h.BRONZE[3])):
        d.line((lo, lo, hi, lo, hi, hi, lo, hi, lo, lo), col, width=k)
    d.line((lo, lo-1, hi, lo-1), h.BRONZE[5], width=1.2)
    d.line((lo-1, lo, lo-1, hi), h.BRONZE[5], width=1.2)
    d.line((lo, hi-1, hi, hi-1), h.BRONZE[4], width=1)
    d.line((hi-1, lo, hi-1, hi), h.BRONZE[4], width=1)
    for i in range(36, 85, 8):    # Segments of the shell lip.
        for p in ((i, lo-3, i+1, lo+3), (i, hi-3, i+1, hi+3), (lo-3, i, lo+3, i+1), (hi-3, i, hi+3, i+1)):
            d.line(p, h.INK, width=.9)
    for sx in (-1, 1):
        x = 60+sx*49
        for y, b in ((11, 1), (108, -1)):
            h.spur((x-sx*6, y-b*1), (x-sx*17, y-b*6), (x-sx*27, y+b*1), 3)
            h.spur((x-sx*1, y+b*6), (x+sx*6, y+b*16), (x-sx*1, y+b*26), 3)
            h.cap(x-sx*1, y, 9, 8, h.BRONZE)
            h.armor(x-sx*1, y-1, 8, 7, h.skin, sx*1.5)
            h.pearl(x-sx*1, y+1, 3, 3)
    return h.finish()


# ---- Repeating bars ----
def strip(race, height, low):
    """A quiet body, because text sits on it, and a decorated lip facing the battlefield."""
    im, d = surface(96, height)
    dark = [('#22344a', '#15243a', '#0d1829'), ('#152f5a', '#0e2044', '#09142d'), ('#3a283f', '#261a2d', '#17101d')][race]
    shades(d, (-1, -1, 97, height+1), dark if low else dark, 0)
    lip = 0 if low else height-6
    if race == 0:
        for x in (0, 48):
            d.line((x, 0, x, height), '#0b1626', width=.8)
            d.line((x+1, 0, x+1, height), '#304860', width=.6)
            for y in (9, height-11):
                d.ellipse((x+4, y, x+5, y+1), '#44607a')
                d.ellipse((x+43, y, x+44, y+1), '#44607a')
        d.rectangle((0, lip, 96, lip+5), u.K)
        d.rectangle((0, lip+1, 96, lip+4), u.steel[2])
        d.line((0, lip+1, 96, lip+1), u.steel[5], width=.8)
        d.line((0, lip+4, 96, lip+4), u.steel[0], width=.8)
        u.d, u.img = d, im
        u.stripe(5, lip+1, 3)
        u.lampbar(54, lip+2, 9)
    elif race == 1:
        for x in range(-96, 97, 48):
            d.polygon((x, height, x+48, 0, x+96, height), '#1a3b6e' if x % 96 else '#173462')
            d.line((x, height, x+48, 0, x+96, height), '#2a558d', width=.5)
        shade = Image.new('RGBA', im.size, '#0a1730')
        shade.putalpha(120)
        im.alpha_composite(shade)
        d = surface(1, 1)[1].__class__(im)
        d.rectangle((0, lip, 96, lip+5), n.K)
        d.rectangle((0, lip+1, 96, lip+4), n.M[1])
        d.line((0, lip+1, 96, lip+1), n.G[5], width=.9)
        d.line((0, lip+4, 96, lip+4), n.G[2], width=.9)
        n.d, n.im = d, im
        for x in (24, 72):
            n.diamond(x, lip+2, 5, 4, n.G)
            n.diamond(x, lip+2, 3, 2, n.C)
    else:
        for x in (-16, 16, 48, 80):
            d.polygon((x, -2, x+16, height*.45, x+32, -2), '#35243b')
            d.line((x, 0, x+16, height*.45, x+32, 0), '#4b3350', width=.7)
            d.polygon((x-16, height*.4, x, height+4, x+16, height*.4), '#2c1e33')
            d.line((x-16, height*.4, x, height, x+16, height*.4), '#41304a', width=.7)
        d.rectangle((0, lip, 96, lip+5), h.INK)
        d.rectangle((0, lip+1, 96, lip+4), h.BRONZE[2])
        d.line((0, lip+1, 96, lip+1), h.BRONZE[5], width=.9)
        for x in range(0, 96, 12):
            d.line((x, lip+1, x+1, lip+5), h.INK, width=.8)
        for x in (6, 30, 54, 78):   # Teeth grow into the panel.
            y, s = (lip+5, 1) if low else (lip, -1)
            d.polygon((x-3, y, x+3, y, x+.6, y+5*s), h.INK)
            d.polygon((x-2, y, x+2, y, x+.4, y+3.8*s), h.HORN[4])
            d.line((x-1.4, y, x, y+3*s), h.HORN[6], width=.5)
        h.draw, h.surf = d, im
        for x in (18, 66):
            h.pearl(x, lip+2.5, 2, 1.8)
    return im


if __name__ == '__main__':
    u.palette(0)
    n.M = n.TEAMS[0]
    h.skin = h.TEAM[0]
    for race, frame in enumerate((union_frame, lumen_frame, hive_frame)):
        buttons(race).save(ART/f'ui_btn{race}.png')
        frame().save(ART/f'ui_frame{race}.png')
        strip(race, 56, False).save(ART/f'ui_top{race}.png')
        strip(race, 108, True).save(ART/f'ui_low{race}.png')
