"""Polar Frontier • generate the original pixel art with Python and Pillow."""
from pathlib import Path
from hires import surface, SCALE
from math import sin, cos, pi, sqrt
from PIL import Image, ImageDraw, ImageFilter

ART = Path(__file__).resolve().parents[1] / 'web' / 'art'
ART.mkdir(parents=True, exist_ok=True)

# Palettes run from the deep shadow under a panel to its upper edge.
K = '#080f1e'
ink = '#121f33'
iron = ['#101a2b', '#1c2a41', '#2c4159', '#445b73', '#728aa0', '#96adbf', '#bfd2dc']
steel = ['#18293d', '#324861', '#4c647b', '#678398', '#9db0bf', '#c4d7e1', '#f2fffc']
brass = ['#472634', '#6a3637', '#ad5031', '#dd7122', '#f9a126', '#ffda60', '#fff49a']


def palette(team):
    global armor, paint, lamp, faction
    faction = team
    if team == 0:
        armor = ['#30465a', '#44617b', '#66829d', '#8da6bf', '#bcceda', '#e8f1f1', '#ffffff']
        paint = ['#112963', '#0d3e9f', '#0a53cf', '#106ff5', '#3796ff', '#6dbbff', '#a6eeff']
        lamp = ['#074069', '#037ca1', '#17d7fb', '#5df7ff', '#ccfffd']
    elif team == 1:
        armor = ['#21202e', '#383948', '#4f5161', '#697180', '#818693', '#b4bac1', '#e3e5de']
        paint = ['#62192c', '#952038', '#cb2131', '#ed3533', '#ff5c44', '#ff8662', '#ffbb8b']
        lamp = ['#8b1920', '#dd3518', '#ff6a18', '#ffb635', '#fff1a0']
    else:
        armor = ['#352f50', '#514b70', '#787495', '#a29db6', '#d1cedd', '#eceafa', '#ffffff']
        paint = ['#360d68', '#561298', '#7514d6', '#9528fc', '#b349ff', '#d488ff', '#efbcff']
        lamp = ['#67076e', '#c412ac', '#ff40ce', '#ff94e9', '#fff0fd']


def begin(w, h):
    global img, d
    img,d = surface(w,h)


def finish():
    # One dark contour all around the assembled sprite.
    matte = Image.new('RGBA', img.size, K)
    matte.putalpha(img.getchannel('A').filter(ImageFilter.MaxFilter(7)))
    return Image.alpha_composite(matte, img)


def line(col, *coords):
    d.line(coords, fill=col)


def dot(col, x, y):
    d.point((x, y), col)


def poly(col, *coords):
    d.polygon(coords, fill=col)


def rect(col, x, y, r, b):
    d.rectangle((x, y, r, b), col)


def ell(col, x, y, w, h):
    d.ellipse((x-w, y-h, x+w, y+h), col)


def octagon(col, x, y, r, b, u=2, v=None):
    if v is None:
        v=u
    poly(col, x+u, y, r-u, y, r, y+v, r, b-v, r-u, b, x+u, b, x, b-v, x, y+v)


def panel(x, y, r, b, depth, m, u=3, v=None):
    """Stepped octagonal casting with a beveled lip."""
    if v is None:
        v=u
    f = b+depth
    octagon(K, x-1, y-1, r+1, f+1, u, v)
    octagon(m[0], x, y, r, f, u, v)
    rect(m[1], x+u, b, r-u-1, f-1)
    poly(m[2], x, b-v, x+u, b, x+u, f-1, x, f-v-1)
    line(iron[0], r-u, b, r-u, f-1)
    line(m[3], x, b-v, x, f-v-1)
    line(m[2], x+u, b, x+u, f-1)
    if depth >= 4:
        line(m[0], x+u, f-2, r-u, f-2)
    octagon(m[4], x, y, r, b, u, v)
    line(m[2], x+u, b, r-u, b, r, b-v, r, y+v)
    line(m[3], r-u, y, r, y+v)
    line(m[6], x, y+v, x+u, y, r-u, y)
    line(m[5], x, b-v, x, y+v)
    line(m[5], x, b-v, x+u, b)
    if r-x-2*u>3:
        line(m[5], x+u, b-1, r-u-1, b-1)
    if b-y-2*v>2:
        line(m[3], r-1, y+v+1, r-1, b-v)


    if r-x>=11 and b-y>=7:
        for a in (x+u,r-u):
            for k in (y+1.55,b-1.55):
                d.ellipse((a-.37,k-.37,a+.37,k+.37),m[1])
                d.line((a-.35,k-.3,a+.3,k-.3),m[6],width=.38)


def drum(x, y, w, h, z, m):
    ell(K, x, y+z, w+1, h+1)
    rect(m[1], x-w, y, x+w, y+z)
    ell(m[1], x, y+z, w, h)
    for t, c in [(.72, m[2]), (.35, m[3]), (-.3, m[2]), (-.7, m[1]), (-.9, m[0])]:
        k = round(w*t)
        start = y+round(h*sqrt(1-t*t))
        line(c, x-k, start, x-k, start+z-1)
    ell(m[6], x, y, w, h)
    ell(m[4], x, y, w-1, h-1)
    if w>6:
        ell(m[1], x, y, w-3, h-2)
        ell(m[2], x, y+1, w-4, h-3)


def vent(x, y, w, n, vertical=False):
    r = x+(n*2 if vertical else w)
    b = y+(w if vertical else n*2)
    rect(steel[4], x, y, r+1, b+1)
    rect(K, x, y, r, b)
    for i in range(n):
        if vertical:
            line(iron[3], x+1+i*2, y+1, x+1+i*2, b-1)
        else:
            line(iron[3], x+1, y+1+i*2, r-1, y+1+i*2)


def fan(x, y, r):
    ell(armor[6], x, y+1, r, r-1)
    ell(iron[1], x, y, r, r-1)
    ell(K, x, y, r-1, r-2)
    for k in range(7):
        a = k*pi*2/7
        xx = x+round((r-2)*cos(a))
        yy = y+round((r-3)*sin(a))
        line(iron[3], x, y, xx, yy, xx+round(sin(a)), yy-round(cos(a)))
    ell(iron[5], x, y, 1, 1)
    dot(armor[6], x, y-1)


def stripe(x, y, n):
    rect(K, x-1, y-1, x+n*4, y+3)
    for i in range(n):
        a = x+i*4
        line(brass[4], a, y+2, a+2, y)
        line(brass[5], a+1, y+2, a+3, y)


def lampbar(x, y, w):
    rect(K, x-1, y-1, x+w, y+2)
    line(lamp[1], x, y+1, x+w-1, y+1)
    line(lamp[3], x, y, x+w-1, y)
    dot(lamp[4], x, y)


def beacon(x, y):
    rect('#a52b16', x-1, y-1, x+1, y+1)
    line(brass[4], x-1, y, x+1, y)
    dot(brass[6], x, y)


def mast(x, y, h):
    line(K, x-1, y, x-1, y-h, x+1, y-h, x+1, y)
    rect(iron[3], x-2, y-5, x+2, y)
    line(steel[5], x, y-2, x, y-h)
    line(paint[4], x-1, y-6, x+1, y-6)
    line(armor[6], x-1, y-9, x+1, y-9)
    beacon(x, y-h)


def crest(x, y):
    if faction==2:
        # A four-pointed star flanked by two broken arcs.
        poly(armor[6], x, y-1, x+1, y+1, x+4, y+2, x+1, y+3,
             x, y+5, x-1, y+3, x-4, y+2, x-1, y+1)
        dot(lamp[2], x, y+2)
        for s in (-1, 1):
            line(lamp[3], x+4*s, y, x+6*s, y+2, x+4*s, y+4)
        return
    if faction==1:
        poly(armor[6], x-6, y, x-3, y, x, y+3, x+3, y, x+6, y, x, y+5)
        line(lamp[3], x-1, y, x+1, y)
        dot(lamp[3], x, y+1)
        return
    poly(armor[6], x-6, y+5, x-1, y, x+1, y, x-3, y+5)
    poly(armor[6], x+1, y+2, x+2, y+1, x+6, y+5, x+4, y+5)
    line(lamp[3], x-1, y+5, x, y+4, x+1, y+5)


def wheel(x, y, r):
    # Containment ring around the citadel's reactor.
    drum(x, y, r, r*2//3, 6, steel)
    for i in range(16):
        a = i*pi/8
        line(iron[1], x+round((r-5)*cos(a)), y+round((r-5)*sin(a)*.65),
             x+round(r*cos(a)), y+round(r*sin(a)*.65))
    ell(K, x, y, r-4, r*2//3-2)
    ell(paint[2], x, y, r-6, r*2//3-3)
    ell(lamp[3], x, y, r-7, r*2//3-4)
    ell(lamp[0], x, y, r-8, r*2//3-5)
    for i in range(12):
        a = i*pi/6
        xx = x+round((r-7)*cos(a))
        yy = y+round((r-7)*sin(a)*.65)
        rect(iron[0], xx-1, yy-1, xx+1, yy+1)
        dot(steel[4], xx, yy)
    for i, c in enumerate([lamp[1], lamp[2], lamp[3], lamp[4]]):
        ell(c, x-i//2, y-i//2, 10-i*2, 6-i)
    line(lamp[4], x-9, y-1, x+8, y-1)
    line(lamp[4], x, y-5, x, y+4)


def hq():
    begin(104, 90)
    # Podium and heavy corner footings
    panel(5, 37, 98, 78, 6, iron, 11, 7)
    panel(19, 56, 84, 82, 6, steel, 6, 4)
    for x in (1, 82):
        panel(x, 39, x+20, 63, 6, iron, 4, 4)
        panel(x+2, 31, x+18, 51, 7, paint, 4, 3)
        vent(x+6, 34, 7, 4)
        lampbar(x+5, 55, 8)
    for x in (8, 76):
        panel(x, 24, x+19, 43, 9, steel, 4, 4)
        panel(x+2, 19, x+17, 34, 6, armor, 3, 3)
        panel(x+4, 16, x+15, 27, 4, paint, 3, 2)
        vent(x+6, 19, 6, 3)
        line(armor[6], x+3, 29, x+5, 31, x+14, 31)
    # Antenna forest on left, dish on right
    mast(20, 20, 18)
    mast(14, 22, 13)
    mast(25, 25, 11)
    line(steel[1], 85, 23, 85, 14, 76, 8)
    line(armor[5], 84, 22, 84, 15, 77, 10)
    poly(K, 72, 14, 75, 6, 78, 4, 82, 3, 93, 13, 88, 18, 80, 20, 75, 19)
    poly(armor[2], 73, 14, 76, 6, 82, 4, 92, 13, 88, 17, 80, 19, 76, 18)
    poly(armor[4], 74, 11, 77, 6, 82, 4, 88, 13, 79, 17, 75, 16)
    poly(armor[6], 77, 6, 82, 3, 93, 13, 89, 15, 85, 14, 79, 10)
    line(paint[3], 73, 14, 77, 18, 81, 18, 88, 15)
    line(iron[2], 86, 10, 91, 4)
    beacon(91, 4)
    # Command block and rear cooling fins
    panel(16, 33, 87, 62, 12, steel, 11, 7)
    panel(24, 21, 79, 52, 14, paint, 8, 6)
    panel(29, 14, 74, 32, 7, armor, 6, 4)
    vent(36, 16, 5, 15, True)
    panel(21, 24, 82, 52, 8, armor, 11, 8)
    # Underlit bridge
    octagon(iron[1], 24, 47, 79, 66, 8, 5)
    octagon(K, 26, 48, 77, 64, 9, 5)
    line(lamp[1], 27, 54, 36, 60, 67, 60, 76, 54)
    for x in (36, 44, 52, 60):lampbar(x, 59, 7)
    for x in (31, 71):
        line(lamp[3], x-1, 57, x+1, 57)
    for x in (20, 71):
        panel(x, 28, x+12, 49, 6, paint, 3, 3)
        line(armor[5], x+1, 39, x+11, 39)
        line(armor[6], x+1, 38, x+11, 38)
        if faction==2:
            line(paint[4], x+1, 39, x+11, 39)
            line(armor[6], x+1, 40, x+6, 43, x+11, 40)
        vent(x+3, 31, 5, 2)
        line(paint[5], x+2, 40, x+2, 46)
        lampbar(x+3, 46, 6)
    wheel(52, 35, 21)
    # Reactor clamps
    for x in (32, 64):
        panel(x, 23, x+7, 29, 3, armor, 2, 2)
        panel(x, 43, x+7, 50, 3, armor, 2, 2)
        line(iron[1], x+2, 46, x+5, 46)
        if faction==2:
            for y in (26, 46):
                poly(paint[2], x+4, y-2, x+6, y, x+4, y+2, x+2, y)
                dot(lamp[3], x+4, y)
    # Central crest / gate and access steps
    panel(28, 63, 75, 74, 8, paint, 7, 4)
    panel(33, 64, 70, 72, 5, armor, 6, 3)
    poly(paint[3], 37, 63, 66, 63, 62, 72, 41, 72)
    crest(52, 65)
    rect(iron[0], 41, 74, 62, 84)
    lampbar(43, 75, 18)
    for y in range(79, 89, 2):
        line(iron[3], 42-(y-79)//3, y, 61+(y-79)//3, y)
    for x in (33, 64): stripe(x, 79, 2)
    # Flanking power modules with blue shoulders.
    for x in (5, 75):
        panel(x, 57, x+23, 75, 6, iron, 4, 4)
        panel(x+1, 49, x+22, 69, 8, armor, 5, 4)
        panel(x+4, 53, x+19, 62, 8, paint, 3, 3)
        vent(x+7, 55, 8, 2)
        lampbar(x+7, 65, 9)
        stripe(x+6, 72, 3)
        beacon(x+2, 61)
        beacon(x+21, 61)
        line(armor[6], x+3, 65, x+6, 68)
        line(armor[6], x+17, 68, x+20, 65)
    # Stanchions & status lights
    for x in (30, 68):
        panel(x, 59, x+5, 69, 6, steel, 1)
        line(brass[4], x+1, 62, x+4, 62)
        beacon(x+2, 65)
    return finish()


def factory():
    begin(78, 63)
    panel(1, 30, 76, 51, 6, iron, 6, 4)
    panel(5, 17, 72, 44, 9, steel, 6, 4)
    panel(11, 14, 66, 38, 10, paint, 5)
    # Deployment bay and ramp
    octagon(K, 17, 28, 60, 53, 4, 4)
    poly(iron[3], 24, 43, 53, 43, 60, 61, 17, 61)
    poly(iron[1], 25, 43, 52, 43, 56, 61, 21, 61)
    for y in (45, 47, 50, 53, 56, 59):
        k = (y-45)//4
        line(iron[2], 26-k, y, 51+k, y)
        line(iron[0], 26-k, y+1, 51+k, y+1)
    for y in (47, 52, 57):
        line(brass[5], 34, y-1, 38, y+1, 42, y-1)
    line(armor[4], 22, 46, 17, 61)
    line(armor[2], 55, 46, 60, 61)
    for x in (21, 55):
        for y in (36, 40, 44):
            lampbar(x, y, 2)
    # Roof and team-marked apron
    panel(9, 8, 68, 26, 8, armor, 7, 4)
    panel(13, 3, 64, 17, 5, steel, 5, 3)
    for x in (21, 56):
        fan(x, 10, 6)
    vent(31, 7, 6, 7, True)
    panel(18, 17, 59, 28, 4, paint, 3)
    crest(39, 20)
    for x in (20, 48):
        stripe(x, 24, 2)
    lampbar(25, 31, 27)
    # Armor pylons
    for x in (2, 58):
        panel(x, 25, x+17, 48, 6, steel, 4, 3)
        panel(x+1, 18, x+16, 36, 9, paint, 4, 3)
        panel(x+3, 15, x+14, 25, 4, armor, 3, 2)
        vent(x+5, 18, 6, 2)
        line(armor[5], x+2, 32, x+15, 32)
        line(armor[6], x+2, 33, x+15, 33)
        if faction==2:
            line(paint[4], x+2, 32, x+15, 32)
            line(armor[5], x+2, 29, x+8, 32, x+15, 29)
        lampbar(x+5, 39, 8)
        panel(x+2, 43, x+15, 49, 4, armor, 3, 2)
        stripe(x+5, 45, 2)
        beacon(x+8, 15)
    return finish()


def relay():
    begin(44, 54)
    panel(1, 26, 42, 46, 5, iron, 8, 5)
    panel(3, 23, 40, 41, 7, armor, 7, 5)
    drum(22, 35, 14, 9, 6, paint)
    ell(K, 22, 34, 10, 6)
    ell(lamp[2], 22, 34, 8, 5)
    # Reinforced glow chamber
    for x in (7, 29):
        panel(x, 11, x+7, 20, 12, steel, 2)
        panel(x, 6, x+7, 12, 6, paint, 2)
        lampbar(x+2, 8, 4)
        line(lamp[2], x+3, 19, x+3, 28)
    for i, col in enumerate(lamp):
        w = 7-i
        poly(col, 22, 1+i*2, 22-w, 15, 22-w, 28, 22, 36-i, 22+w, 28, 22+w, 15)
    line(lamp[2], 21, 14, 25, 14, 19, 24, 23, 24, 21, 30)
    if faction==2:
        poly(lamp[2], 22, 11, 26, 19, 22, 28, 18, 19)
        poly(lamp[4], 22, 15, 24, 19, 22, 24, 20, 19)
    for x in (5, 30):
        panel(x, 24, x+8, 33, 8, paint, 2)
        panel(x+1, 17, x+7, 25, 5, armor, 2)
        lampbar(x+2, 20, 3)
        line(armor[5], x+1, 31, x+7, 31)
        beacon(x+4, 37)
    panel(14, 38, 29, 44, 5, paint, 3, 2)
    lampbar(17, 41, 10)
    vent(17, 46, 8, 1)
    return finish()


def tower():
    begin(42, 45)
    panel(1, 23, 40, 38, 5, iron, 7, 4)
    panel(3, 22, 38, 34, 5, armor, 6, 4)
    drum(21, 25, 14, 8, 8, steel)
    lampbar(16, 36, 10)
    if faction==2:
        for x in (12, 26):
            line(paint[3], x, 30, x+2, 32, x+4, 30)
    panel(9, 12, 32, 25, 6, paint, 5, 4)
    panel(7, 9, 34, 20, 7, armor, 5, 3)
    for x in (9, 23):
        # Elevating twin plasma lances.
        poly(K, x, 14, x+6, 18, x+17, 6, x+11, 1)
        poly(iron[2], x+1, 14, x+6, 17, x+16, 6, x+11, 2)
        line(steel[5], x+2, 12, x+11, 3)
        line(steel[4], x+2, 13, x+11, 4)
        line(steel[0], x+5, 15, x+13, 7)
        poly(paint[3], x+7, 6, x+11, 2, x+16, 6, x+13, 10)
        line(armor[5], x+7, 6, x+12, 10)
        panel(x-3, 14, x+5, 23, 5, paint, 2)
        vent(x-1, 17, 4, 2)
    for x in (9, 23):
        line(ink, x+10, 3, x+15, 7)
        line(lamp[2], x+11, 4, x+14, 6)
        line(armor[6], x+8, 5, x+10, 3)
    for x in (5, 29):
        stripe(x, 32, 2)
    lampbar(16, 22, 5)
    beacon(6, 13)
    return finish()


# A little pixel-scale axonometric renderer for the eight directions.
# Local x points forward. Local y points to the vehicle's right.


def view(direction, center):
    global dx, dy, mid
    dx = round(cos(direction*pi/4), 6)
    dy = round(sin(direction*pi/4), 6)
    mid = center


def at(x, y, z=0):
    return 24+x*dx-y*dy, mid+(x*dy+y*dx)*.7-z*.77


def edge(c, a, b):
    d.line((at(*a), at(*b)), c)


def facet(c, *ps):
    d.polygon([at(*p) for p in ps], c)


def plate(p, x, y, z, l, w, h, b=1, cut=1):
    # Extrude an octagonal plate with a beveled top and an ink seam.
    a = x-l*.5
    r = x+l*.5
    t = y-w*.5
    f = y+w*.5
    cut = min(cut, w*.5, l*.5)
    shape = [(a+cut, t), (r-cut, t), (r, t+cut), (r, f-cut),
           (r-cut, f), (a+cut, f), (a, f-cut), (a, t+cut)]
    solid(p, z, h, shape, b)


def solid(p, z, h, shape, b=1):
    bottom = [at(x, y, z) for x, y in shape]
    top = [at(x, y, z+h) for x, y in shape]
    d.polygon(bottom, K)
    # Clockwise outlines. Visible sides run towards frame left.
    for j, (x, y) in enumerate(top):
        a, b0 = top[j-1]
        if x>a:continue
        c = 2 if y>b0 else 0 if y<b0 else 1
        d.polygon([top[j-1], top[j], bottom[j], bottom[j-1]], p[c])
        d.line((bottom[j], bottom[j-1]), K)
    d.polygon(top, p[4])
    if b:
        # Recessed panel and fasteners on broad upper faces.
        u=sum(t[0] for t in top)/len(top)
        v=sum(t[1] for t in top)/len(top)
        if max(x for x,_ in top)-min(x for x,_ in top)>5 and max(y for _,y in top)-min(y for _,y in top)>3:
            lip=[(u+(x-u)*.72,v+(y-v)*.72) for x,y in top]
            d.line(lip+[lip[0]],p[3],.36)
            for x,y in lip[::2]:
                d.point((x,y),p[2])
                d.line((x-.3,y-.3,x+.2,y-.3),p[6],.36)
        for j, (x, y) in enumerate(top):
            a, b0 = top[j-1]
            if x==a and y==b0:continue
            left = (x-a)-(y-b0)*.95
            c = 6 if left>1 else 5 if left>0 else 3 if left>-2 else 2
            d.line(((a, b0), (x, y)), p[c])


def sensor(x, y, z, c):
    dot(c, *at(x, y, z))


def drone(i):
    view(i, 26)
    # Conveyor hopper and hover nacelles.
    plate(iron, -.5, 0, 0, 10, 9, 3, 1, 2)
    plate(paint, -1, 0, 2, 10, 10, 3, 1, 2)
    for s in (-1, 1):
        plate(steel, -2, s*5, 1, 7, 3, 3)
        edge(lamp[3], (-4, s*6, 3), (-2, s*6, 3))
        sensor(-5, s*5, 2, lamp[4])
        # Claw mounting and opposed tips
        edge(iron[0], (2, s*3, 2), (7, s*4, 1))
        edge(iron[2], (2, s*4, 2), (7, s*5, 1))
        edge(brass[4], (3, s*4, 3), (6, s*4, 3))
        edge(brass[5], (6, s*4, 3), (8, s*2, 2))
        sensor(8, s*2, 1, brass[2])
    plate(armor, 0, 0, 4, 6, 7, 2, 1, 2)
    edge(paint[3], (-2, -2, 6), (-2, 2, 6))
    edge(ink, (2, -2, 6), (2, 2, 6))
    edge(lamp[2], (2, -1, 6), (2, 1, 6))
    sensor(3, 0, 5, lamp[4])
    edge(paint[3], (-1, -2, 6), (-1, 2, 6))
    sensor(-2, 0, 7, brass[5])
    if faction==2:
        sensor(0, 0, 6, lamp[2])
    return finish()


def scout(i):
    view(i, 27)
    # Each wheel is an independent metal-shrouded bogie.
    plate(iron, 0, 0, 0, 14, 9, 3)
    for s in (-1, 1):
        for ax in (-5, 5):
            plate(iron, ax, s*6, 0, 6, 4, 4, 1, 1)
            edge(ink, (ax-2, s*7, 4), (ax+2, s*7, 4))
            edge(iron[3], (ax-1, s*7, 4), (ax+1, s*7, 4))
            edge(paint[4], (ax-2, s*5, 4), (ax+2, s*5, 4))
    plate(paint, -.5, 0, 2, 16, 8, 3, 1, 3)
    if dx:
        w = 8 if dx>0 else -8
        for x in (-5, 5):
            edge(iron[3], (x-2, w, 3), (x+2, w, 3))
            sensor(x, w, 2, steel[3])
            sensor(x, w, 1, iron[2])
    plate(armor, .5, 0, 4, 13, 7, 2, 1, 2)
    for y in (-2, 0, 2):
        edge(ink, (-6, y, 6), (-4, y, 6))
    plate(paint, -1, 0, 5, 7, 6, 2)
    if faction==2:
        for s in (-1, 1):
            edge(armor[6], (-3, s*2, 7), (-1, 0, 7))
    edge(ink, (2, -2, 7), (2, 2, 7))
    edge(lamp[3], (2, -1, 7), (2, 1, 7))
    edge(lamp[2], (3, -1, 7), (3, 1, 7))
    for s in (-1, 1):
        edge(iron[0], (3, s*4, 5), (11, s*4, 5))
        edge(steel[5], (3, s*4, 6), (11, s*4, 6))
        plate(steel, 2, s*4, 4, 5, 2, 3)
        sensor(11, s*4, 6, brass[5])
        sensor(6, s*2, 6, armor[6])
        sensor(-7, s*3, 4, brass[4])
    return finish()


def tank(i):
    view(i, 28)
    plate(iron, -2, 0, 0, 21, 17, 4)
    for s in (-1, 1):
        plate(iron, -1, s*9, 0, 25, 5, 4, 1, 2)
        for x in range(-11, 10, 3):
            edge(iron[1], (x, s*7, 4), (x, s*11, 4))
            sensor(x+1, s*11, 3, iron[3])
        plate(armor, -1, s*8, 3, 21, 4, 3, 1, 1)
        for x in (-8, 6):
            plate(paint, x, s*8, 5, 5, 4, 1)
    plate(steel, -1, 0, 2, 23, 14, 4, 1, 3)
    plate(paint, -3, 0, 5, 17, 12, 2, 1, 3)
    for s in (-1, 1):
        edge(armor[5], (6, s*5, 6), (9, s*4, 6))
        sensor(10, s*4, 6, lamp[4])
        for x in (-11, -9):
            edge(iron[0], (x, s*1, 7), (x, s*5, 7))
        sensor(-12, s*6, 5, brass[4])
    # Near-side track skirts cover the sides of the hull.
    if dx:
        sign = 1 if dx>0 else -1
        for x in range(-11, 10, 3):
            edge(iron[3], (x, sign*11, 1), (x+1, sign*11, 2))
        plate(armor, -1, sign*9, 3, 21, 3, 3, 1, 1)
        for x in (-8, 6):
            plate(paint, x, sign*9, 5, 5, 3, 1)
    # Plated turret and heavy barrel
    plate(iron, -2, 0, 6, 14, 13, 3, 1, 3)
    plate(armor, -2, 0, 8, 13, 12, 3, 1, 3)
    plate(paint, -2, 0, 10, 8, 10, 2, 1, 2)
    plate(steel, -3, 0, 12, 4, 5, 1, 1, 1)
    edge(iron[0], (-4, -1, 13), (-4, 1, 13))
    if faction==2:
        for s in (-1, 1):
            edge(paint[3], (-5, 0, 13), (-3, 2*s, 13))
            edge(paint[3], (-3, 2*s, 13), (-1, 0, 13))
        sensor(-3, 0, 13, lamp[3])
    for s in (-1, 1):
        edge(lamp[3], (3, s*4, 11), (3, s*3, 11))
    plate(iron, 9, 0, 7, 12, 3, 3, 1, 1)
    edge(armor[5], (6, 0, 10), (13, 0, 10))
    plate(steel, 5, 0, 8, 4, 5, 3)
    plate(paint, 15, 0, 7, 4, 4, 3)
    edge(iron[0], (17, -1, 9), (17, 1, 9))
    sensor(17, 0, 9, lamp[3])
    return finish()


def wing(i):
    view(i, 25)
    # Swept, cranked wings with a delta on each wingtip.
    for s in (-1, 1):
        def shape(*xy):
            pts = [(x, s*y) for x, y in xy]
            return pts if s==1 else pts[::-1]
        solid(armor, -1, 2, shape((10, 1), (-6, 14), (-11, 14), (-6, 5), (-9, 1)))
        solid(paint, 1, 1, shape((6, 3), (-5, 13), (-10, 13), (-8, 10)))
        edge(paint[6], (-7, s*13, 2), (-5, s*11, 2))
        if faction==2:
            edge(armor[6], (-7, s*9, 2), (-4, s*11, 2))
            edge(lamp[2], (-6, s*8, 2), (-3, s*10, 2))
        plate(iron, -7, s*14, 0, 8, 2, 2)
        edge(armor[6], (-10, s*14, 2), (-5, s*14, 2))
        sensor(-3, s*14, 2, brass[5])
        # Engine exhausts
        plate(steel, -6, s*4, 0, 11, 4, 3)
        edge(lamp[2], (-12, s*3, 2), (-12, s*5, 2))
        edge(lamp[4], (-13, s*4, 2), (-11, s*4, 2))
        edge(lamp[2], (-14, s*4, 2), (-13, s*4, 2))
    solid(armor, 1, 3, [(15, 0), (7, 3), (-8, 3), (-12, 0), (-8, -3), (7, -3)])
    facet(paint[3], (-11, 0, 4), (-7, -2, 4), (3, 0, 4), (-7, 2, 4))
    edge(paint[5], (-8, 0, 4), (-1, 0, 4))
    plate(paint, 4, 0, 4, 8, 4, 2)
    edge(lamp[2], (4, 0, 6), (7, 0, 6))
    edge(lamp[4], (4, 0, 6), (5, 0, 6))
    for s in (-1, 1):
        facet(paint[2], (-2, s*4, 3), (-9, s*4, 3), (-12, s*6, 7), (-9, s*6, 7))
        edge(armor[5], (-12, s*6, 7), (-9, s*6, 7))
    return finish()


def strip(draw):
    out = Image.new('RGBA', (8*48*SCALE, 48*SCALE))
    for i in range(8):
        begin(48, 48)
        out.paste(draw(i), (i*48*SCALE, 0))
    return out


def shard(p, x, y, dx, dy, r):
    """Quartz prism with four-sided termination."""
    t = x+dx
    a = y-dy
    h = min(r+1, dy//3)
    octagon(p[0], x-r-1, y-r//2-1, x+r+1, y+r//2+1, 2, 1)
    poly(p[0], x-r-1, y, t-r-1, a+h, t, a-1, t+r+1, a+h, x+r+1, y)
    poly(p[3], x-r, y, t-r, a+h, t, a, t+r, a+h, x+r, y, x, y+r//2)
    poly(p[5], x-r, y, t-r, a+h, t-1, a+h+2, x-1, y+r//2)
    poly(p[2], t, a+h, t+r, a+h, x+r, y, x, y+r//2)
    poly(p[4], t, a+h+2, t+r-1, a+h+2, x+2, y-3)
    poly(p[6], t-r, a+h, t, a, t, a+h+2)
    poly(p[5], t, a, t+r, a+h, t, a+h+2)
    line(p[7], t-r, a+h, t, a, t+1, a+1)
    line(p[7], t-1, a+h+2, t-2, a+h+1)
    line(p[5], t-1, a+h+3, x-1, y+r//2)
    line(p[6], t-1, a+h+3, (x+t)//2-1, (a+y)//2)
    line(p[4], x-r, y, x-r+1, y-2)
    line(p[1], x, y+r//2, x+r, y)
    dot(p[6], x-2, y-2)


def rock(p, x, y, r, h):
    # Jagged basalt shelf or exposed nugget with a shear plane.
    poly(p[0], x-r-1, y, x-r//2, y-h-1, x+2, y-h-1, x+r+1, y-h//4,
         x+r, y+h//2, x+1, y+h, x-r+2, y+h-1)
    poly(p[2], x-r, y, x-r//2, y-h, x+2, y-h, x+r, y, x+r-1, y+h//2, x+1, y+h-1, x-r+2, y+h-2)
    poly(p[1], x+1, y+h-1, x+r-1, y+h//2, x+r, y, x+3, y-1)
    poly(p[4], x-r, y, x-r//2, y-h, x+2, y-h, x+3, y-1, x-1, y+1)
    poly(p[5], x-r, y, x-r//2, y-h, x+2, y-h, x-2, y-2)
    poly(p[3], x+2, y-h, x+r, y, x+3, y-1)
    line(p[6], x-r//2, y-h, x+2, y-h)
    line(p[3], x-r, y, x-1, y+1)
    dot(p[5], x-2, y+2)


def ice(key):
    ice = ['#0a233e', '#07436c', '#03699a', '#0093b9', '#01c4d9', '#20ecf1', '#93ffff', '#f0ffff']
    gold = ['#37172c', '#7d2932', '#b94021', '#eb6415', '#ff9110', '#ffc422', '#ffeb63', '#fffac7']
    if key==0:
        begin(46, 36)
        octagon(ink, 2, 18, 42, 32, 10, 4)
        for args in ((10, 20, 7, 6), (24, 20, 10, 6), (38, 23, 6, 6), (13, 27, 9, 6), (33, 28, 7, 5)):
            rock(iron, *args)
        for args in ((12, 23, -7, 12, 3), (18, 21, -5, 15, 4), (29, 21, 8, 17, 4),
                     (23, 26, -2, 24, 5), (34, 27, 7, 12, 3), (11, 28, -6, 9, 3),
                     (27, 28, 4, 15, 4), (19, 30, -3, 11, 3)):
            shard(ice, *args)
        for args in ((7, 29, 4, 3), (23, 31, 4, 3), (37, 29, 5, 3)):
            rock(iron, *args)
        for args in ((12, 31, 3, 2), (32, 31, 3, 2), (41, 27, 2, 2)):
            rock(ice, *args)
    else:
        begin(56, 40)
        octagon(ink, 2, 17, 52, 35, 11, 6)
        for args in ((10, 21, 7, 6), (21, 14, 10, 7), (34, 15, 8, 7), (42, 18, 8, 7),
                     (44, 28, 9, 6), (34, 30, 10, 7), (15, 28, 10, 7)):
            rock(iron, *args)
        for args in ((17, 18, -4, 11, 5), (25, 18, 3, 16, 6), (36, 18, 6, 12, 4)):
            shard(gold, *args)
        for args in ((11, 22, 7, 6), (23, 21, 8, 7), (36, 19, 7, 7), (45, 23, 5, 4)):
            rock(gold, *args)
        for args in ((11, 29, 7, 5), (29, 29, 10, 6), (45, 28, 7, 6)):
            rock(iron, *args)
        for args in ((17, 29, 5, 5), (27, 27, 6, 4), (38, 28, 6, 6), (48, 31, 3, 3)):
            rock(gold, *args)
        rock(iron, 20, 34, 6, 4)
        rock(gold, 25, 34, 3, 2)
        for x, y in ((10, 28), (28, 28), (35, 22), (19, 15), (38, 13), (22, 10)):
            line(gold[7], x, y, x+2, y-2)
    return finish()


if __name__ == '__main__':
    for team in (0, 1, 2):
        palette(team)
        for render in (hq, factory, relay, tower):
            render().save(ART / f'{render.__name__}{team}.png')
        for render in (drone, scout, tank, wing):
            strip(render).save(ART / f'{render.__name__}{team}.png')
    for key in (0, 1):
        ice(key).save(ART / f'ice{key}.png')
