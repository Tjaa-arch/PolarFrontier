"""Crystals with depletion stages, the crystal icon and the animated gas geyser.

Everything is painted on the coarse pixel grid of the author's gas art (gas_geyser.png,
gas_icon.png in the project root) and saved at two screen pixels per cell.
"""
from math import cos, sin, pi, radians
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve()
ART = HERE.parents[1] / 'web' / 'art'
ROOT = HERE.parents[2]
CELL = 2


def ramp(text):
    return np.array([[int(c[i:i+2], 16) for i in (0, 2, 4)] for c in text.split()], float)


INK = ramp('060d1c')[0]
ROCK = ramp('141d2e 223043 32445a 46596f 5f7690 7f97b3 a3b9d0 cfdfec')
ICE = ramp('052a52 08467f 0a6cae 0e96d2 1fc3ef 58e4ff 9ff5ff e2fdff ffffff')
GAS = ramp('0a4a38 11704c 1d9560 27b96c 33db7d 4dff97 9cffc2')


class Grid:
    def __init__(self, w, h, seed=7):
        self.w, self.h = w, h
        self.rgb = np.zeros((h, w, 3))
        self.a = np.zeros((h, w), bool)
        self.y, self.x = np.mgrid[0:h, 0:w].astype(float)
        self.rng = np.random.default_rng(seed)
        self.noise = self.cloud(1)*.45+self.cloud(3)*.55

    def cloud(self, size):
        small = self.rng.random((self.h//size+3, self.w//size+3))
        im = Image.fromarray((small*255).astype('uint8'))
        big = im.resize((im.width*size, im.height*size), Image.Resampling.BICUBIC)
        return np.asarray(big, float)[:self.h, :self.w]/255-.5

    def put(self, mask, colors):
        self.rgb[mask] = colors[mask] if colors.ndim == 3 else colors
        self.a |= mask

    def outline(self, mask):
        edge = np.zeros_like(mask)
        edge[1:] |= mask[:-1]
        edge[:-1] |= mask[1:]
        edge[:, 1:] |= mask[:, :-1]
        edge[:, :-1] |= mask[:, 1:]
        self.put(edge & ~mask, INK)

    def image(self):
        out = np.dstack([self.rgb, self.a*255]).round().clip(0, 255).astype('uint8')
        im = Image.fromarray(out, 'RGBA')
        return im.resize((self.w*CELL, self.h*CELL), Image.Resampling.NEAREST)


def inside(g, pts):
    mask = np.zeros((g.h, g.w), bool)
    j = len(pts)-1
    for i in range(len(pts)):
        (xi, yi), (xj, yj) = pts[i], pts[j]
        if yi != yj:
            mask ^= ((yi > g.y) != (yj > g.y)) & (g.x < (xj-xi)*(g.y-yi)/(yj-yi)+xi)
        j = i
    return mask


def tones(pal, t):
    return pal[np.clip(np.round(t), 0, len(pal)-1).astype(int)]


def boulder(g, x, y, w, h, seed):
    """A chipped block: pale top, grey left face, dark right face, like the geyser's ring."""
    r = np.random.default_rng(seed)

    def q(a, b):
        return x+w*(a+r.uniform(-.09, .09)), y+h*(b+r.uniform(-.08, .08))
    A, B, C, D = q(-.92, -.35), q(-.32, -.95), q(.55, -.88), q(.96, -.3)
    M = q(r.uniform(-.1, .25), -.08)
    E, F, G, H = q(1, .4), q(.58, .92), q(-.5, .95), q(-1, .35)
    N = (M[0]-.05*w, y+h*.97)
    body = inside(g, [A, B, C, D, E, F, N, G, H])
    top, right = inside(g, [A, B, C, D, M]), inside(g, [M, D, E, F, N])
    down = (g.y-y+h)/(2*h)
    t = 3.4-1.5*down+1.6*g.noise
    t = np.where(right, 2.3-1.3*down+1.5*g.noise, t)
    t = np.where(top, 5.1+1.5*g.noise-(g.x-x)/w*.5, t)
    g.outline(body)
    g.put(body, tones(ROCK, t))
    # Worn bright arris between the top and both faces, and the near corner.
    for (a, b), lift in (((A, M), 6.2), ((M, D), 5.4), ((M, N), 3.9)):
        n = int(max(abs(a[0]-b[0]), abs(a[1]-b[1])))+1
        for i in range(n+1 if lift > 4 else n//2):
            px, py = round(a[0]+(b[0]-a[0])*i/n), round(a[1]+(b[1]-a[1])*i/n)
            if 0 <= px < g.w and 0 <= py < g.h and body[py, px]:
                g.rgb[py, px] = ROCK[int(np.clip(lift+g.noise[py, px]*2, 0, 7))]


def crystal(g, x, y, angle, length, width, seed):
    """Six-sided prism growing from (x, y). Three long faces and three tip facets are visible."""
    a = radians(angle)
    dx, dy = sin(a), -cos(a)
    along = (g.x-x)*dx+(g.y-y)*dy
    across = (g.x-x)*-dy+(g.y-y)*dx
    u = across/width
    r = np.random.default_rng(seed)
    ridge, tip = r.uniform(-.42, -.25), r.uniform(-.1, .2)
    second = r.uniform(.3, .45)
    shoulder = length-width*(1.35+r.uniform(0, .35))
    peak = np.where(u < tip, (u+1)/(tip+1), (1-u)/(1-tip))
    body = (abs(u) <= 1) & (along >= -1) & (along <= shoulder+(length-shoulder)*peak)
    head = along > shoulder+width*.55*np.where(u < ridge, (u+1)/(ridge+1), np.where(u > second, (1-u)/(1-second), 1))*.5
    left, right = u < ridge, u > second
    light = -sin(a)*.5     # Left-leaning crystals turn their broad face to the light.
    depth = along/max(length, 1)
    t = np.where(left, 5.0, np.where(right, 2.2, 3.9))+light+1.5*(depth-.45)
    t = np.where(head, np.where(left, 7.1, np.where(right, 4.0, 6.0))+light, t)
    # Growth striations along the axis and inner reflections across it.
    stripes = r.uniform(-.55, .55, 24)
    t += stripes[np.clip(((u+1)*9).astype(int), 0, 23)]*np.where(head, .5, 1)
    for _ in range(3):
        k, s = r.uniform(.12, .8)*length, r.choice([-1, 1])*r.uniform(.5, 1.1)
        band = abs(along-k-across*s) < r.uniform(.5, 1.1)
        t += np.where(band & ~head, 1.5, 0)
    t += g.noise*1.1
    t -= np.clip(3-along, 0, 3)*.5   # Shadow where the crystal leaves the rock.
    g.outline(body)
    g.put(body, tones(ICE, t))
    for pos, lift in ((ridge, 7.2), (second, 5.2), (-.93, 6.6)):
        edge = body & (abs(across-pos*width) < .5) & (along > 2)
        g.put(edge, tones(ICE, lift+g.noise*3+1.2*(depth-.5)))
    spark = body & (abs(along-length+1.6) < .9)
    g.put(spark, ICE[8])


def star(g, x, y, r):
    for i in range(-r, r+1):
        for a, b in ((x+i, y), (x, y+i)):
            if 0 <= a < g.w and 0 <= b < g.h:
                g.rgb[b, a] = ICE[8 if abs(i) < r else 5]
                g.a[b, a] = True


# x, base y, lean, length, half-width, then the length left at stages 1, 2 and 3.
CLUSTER = [
    (29, 44, -19, 31, 5.0, 26, 9, 0), (50, 44, 21, 32, 5.2, 14, 7, 4), (39, 45, 1, 40, 6.6, 34, 24, 9),
    (20, 47, -36, 24, 4.0, 8, 4, 0), (58, 47, 38, 22, 4.0, 19, 6, 0),
    (31, 50, -12, 24, 4.4, 20, 15, 5), (47, 50, 14, 25, 4.6, 21, 8, 12),
    (23, 52, -30, 14, 3.2, 12, 4, 3), (55, 52, 30, 15, 3.3, 5, 10, 0), (39, 54, 4, 15, 3.6, 13, 9, 6)]


def cluster(stage):
    g = Grid(78, 64, 11)
    for b in ((18, 46, 7, 6, 1), (60, 45, 7, 6, 2), (39, 43, 9, 6, 3), (28, 43, 6, 5, 4), (50, 43, 6, 5, 5)):
        boulder(g, *b)
    bed = ((g.x-39)/27)**2+((g.y-51)/6.5)**2 < 1
    g.put(bed & ~g.a | (bed & (g.y > 48)), tones(ROCK, .9+g.noise*2))
    for i, (x, y, lean, full, w, *rest) in enumerate(CLUSTER):
        size = ([full]+rest+[0])[stage]
        if size:
            # A mined crystal keeps its thickness but is cut low.
            crystal(g, x, y, lean, size, w*(1 if size > 11 else .82), 40+i)
    for b in ((11, 50, 6, 5, 6), (67, 50, 6, 5, 7), (20, 54, 7, 5.5, 8), (58, 55, 7, 5.5, 9),
              (30, 57, 6, 5, 10), (48, 58, 7, 5, 11), (39, 59, 5, 4, 12), (13, 56, 4, 3, 13), (66, 56, 4, 3, 14)):
        boulder(g, *b)
    for x, y, lean, size, w, until in ((26, 58, -25, 7, 2, 3), (53, 60, 28, 7, 2, 2), (16, 54, -40, 7, 2, 1), (63, 53, 35, 7, 2, 4)):
        if stage < until:
            crystal(g, x, y, lean, size, w, int(x))
    return g.image()


def icon():
    g = Grid(52, 62, 5)
    crystal(g, 17, 50, -27, 31, 6, 3)
    crystal(g, 34, 51, 24, 31, 6, 9)
    crystal(g, 26, 56, 1, 51, 9.4, 15)
    crystal(g, 17, 57, -18, 19, 4.6, 21)
    crystal(g, 36, 57, 17, 20, 4.8, 5)
    star(g, 45, 10, 3)
    star(g, 6, 14, 2)
    return g.image()


# ---- Geyser: the author's rocks, without the frozen gas ----
GW, GH, SKY, FRAMES = 88, 82, 18, 20
VENT = (43, 44)


def geyser():
    src = Image.open(ROOT/'gas_geyser.png').convert('RGBA')
    a = np.asarray(src, float)
    size = 690/86
    g = Grid(GW, GH, 3)
    rows, cols = min(GH, int(a.shape[0]/size)), 86
    for y in range(rows):
        for x in range(cols):
            part = a[int((y+.28)*size):int((y+.72)*size)+1, int((x+.28)*size):int((x+.72)*size)+1].reshape(-1, 4)
            if np.median(part[:, 3]) > 127:
                g.rgb[y, x+1] = np.median(part[:, :3], axis=0)
                g.a[y, x+1] = True
    r, gr, b = (g.rgb[..., i] for i in range(3))
    green = g.a & (gr > b*1.12) & (gr > r*1.3)
    near = green.copy()
    near[1:] |= green[:-1]
    near[:-1] |= green[1:]
    near[:, 1:] |= green[:, :-1]
    near[:, :-1] |= green[:, 1:]
    dark = g.a & (r+gr+b < 150)
    plume = (green | (near & dark)) & (g.y < 27)
    g.a[plume] = False
    # Everything frozen above the rim goes, including leftovers of its outline.
    g.a[(g.y < 26) & (abs(g.x-44) < 18)] = False
    pool = green & (g.y >= 39) & (abs(g.x-43) < 17)
    stem = green & ~pool & g.a
    hole = g.a & (((g.x-43)/15)**2+((g.y-43)/7.5)**2 < 1)
    # Back wall of the crater behind the former jet, then a dark glowing throat.
    for bd in ((32, 32, 6, 5.5, 31), (54, 32, 6, 5.5, 32), (43, 31, 7, 6, 33)):
        boulder(g, *bd)
    grey = tones(ROCK, 2+g.noise*2.4)
    fix = stem & (g.y >= 27) & (abs(g.rgb[..., 1]-g.rgb[..., 2]) > 8)
    g.rgb[fix] = grey[fix]
    g.rgb[hole] = tones(ROCK, .6+g.noise*1.6)[hole]
    return g, pool | (hole & (((g.x-43)/10)**2+((g.y-44)/4)**2 < 1))


def gas_frame(g0, pool, k):
    """Puffs rise along a swaying path, swell, roll, thin out and break apart.

    The loop restarts after three puffs, when puff i has taken the place of puff i+3.
    The frame is taller than the rocks by SKY cells.
    """
    g = Grid(GW, GH+SKY, 3)
    t = k/FRAMES
    pond = np.zeros((GH+SKY, GW), bool)
    pond[SKY:] = pool
    wave = np.sin(g.x*.55+2*pi*t)+np.sin(g.y*1.1-g.x*.3-2*pi*t)+g.noise*2.2
    height = np.full(pond.shape, -1.)
    shade, age = np.zeros(pond.shape), np.zeros(pond.shape)
    count = 9
    for i in range(-3, count):
        life = (i+3*t)/count
        if not 0 <= life < 1:
            continue
        kind = i % 3
        y = SKY+VENT[1]+1-58*life**.9
        x = VENT[0]+(2+7*life)*sin(7*life-2*pi*t+.4)*min(1, life*4)+7*life
        r = (3+8.5*life**.75)*(1 if life < .66 else max(0, 1-(life-.66)*2.1))
        apart = max(0, life-.45)*15
        for j in range(7):
            b = j*2*pi/7+kind*1.1+life*2.6*(1 if kind else -1)
            lobe = r*(.66, .44, .56, .38, .62, .42, .5)[(j+kind*2) % 7]
            px = x+cos(b)*(r*.66+apart)
            py = y+sin(b)*(r*.5+apart*.6)
            if lobe < .9:
                continue
            d2 = (g.x-px)**2+(g.y-py)**2
            z = np.sqrt(np.clip(lobe**2-d2, 0, None))
            level = z+(j*2.6+kind) % 3
            top = (d2 < lobe**2) & (level > height)
            lit = (-(g.x-px)*.6-(g.y-py)*.8+z*.3)/lobe
            height[top] = level[top]
            shade[top] = (3.5+2.1*lit-1.8*max(0, life-.35))[top]
            age[top] = life
    body = height >= 0
    g.outline(body)
    g.rgb[g.a & ~body] = GAS[0]*.55
    g.put(body, tones(GAS, shade+g.noise*.9))
    under = pond & ~body
    g.put(under, tones(GAS, 3.6+wave*.9))
    im = np.asarray(g.image()).copy()
    # Thick near the vent, translucent above.
    near = age.copy()
    for _ in range(2):   # Spread to the outline cells.
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)):
            near = np.maximum(near, np.where(body, 0, np.roll(near, d, ax)))
    veil = np.where(pond, 1, .96-.62*np.clip((near-.3)/.7, 0, 1))
    im[..., 3] = (im[..., 3]*np.kron(veil, np.ones((CELL, CELL)))).astype('uint8')
    return Image.fromarray(im, 'RGBA')


if __name__ == '__main__':
    for stage in range(5):
        cluster(stage).save(ART/f'ice0{"" if not stage else "_"+str(stage)}.png')
    icon().save(ART/'crystal_icon.png')
    base, glowing = geyser()
    base.image().save(ART/'ice1.png')
    sheet = Image.new('RGBA', (GW*CELL*FRAMES, (GH+SKY)*CELL))
    for n in range(FRAMES):
        sheet.paste(gas_frame(base, glowing, n), (n*GW*CELL, 0))
    sheet.save(ART/'geyser_gas.png')
