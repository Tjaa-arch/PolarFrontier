"""Generate the Lumen fleet and floating citadels in all three team colours."""
from math import sin, cos, pi
from pathlib import Path
from hires import surface, SCALE
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parents[1] / 'web' / 'art'
K = '#06111f'
D = ['#0d1928','#172b40','#26425a','#375e75','#53839a','#82b1c4','#bbe1ef']
S = ['#29374c','#3e5873','#68869f','#8baec0','#bddbe3','#e8faf1','#ffffee']
G = ['#483131','#805236','#b77939','#d69942','#ffcb56','#ffe890','#fff8d5']
C = ['#003958','#006277','#009895','#03cbbd','#17fbe2','#86fff1','#e5fffa']
TEAMS = [
    ['#0b2161','#0b3397','#0a4fd4','#0c72ff','#2998ff','#74cbff','#aceeff'],
    ['#641631','#9e1931','#d62335','#fb3a3e','#ff644a','#ff9174','#ffd6a6'],
    ['#371167','#5b1895','#8521cf','#ac35ff','#cb60ff','#e699ff','#ffe3ff']
]


def canvas(w,h):
    global im,d
    im,d=surface(w,h)


def done():
    edge=Image.new('RGBA',im.size,K)
    edge.putalpha(im.getchannel('A').filter(ImageFilter.MaxFilter(7)))
    return Image.alpha_composite(edge,im)


def p(col,*pts):
    d.polygon(pts,fill=col)


def l(col,*pts):
    d.line(pts,fill=col)


def o(col,x,y,w,h,edge=None):
    d.ellipse((x-w,y-h,x+w,y+h),col,outline=edge)


def diamond(x,y,w,h,m):
    t,a,b,c=(x,y-h),(x-w,y),(x,y+h),(x+w,y)
    heart=(x-1,y+h//4)
    p(m[2],t,a,b,c)
    p(m[4],t,a,heart)
    p(m[1],a,heart,b)
    p(m[3],t,heart,c)
    l(m[6],a,t)
    l(m[5],t,heart)
    if w>=5:
        d.line((a,(x-w*.36,y-h*.23),heart,(x+w*.36,y+h*.19),c),m[6],width=.39)


def shard(x,y,w,h):
    # Upright transparent faceted prism with an incandescent internal spear.
    a=x-w;b=x+w
    top=(x,y-h)
    y0=y-h*2//3
    y1=y-w
    y2=y0+w//2
    p(C[1],top,(a,y0),(a+1,y1),(x,y),(b-1,y1),(b,y0))
    p(C[4],top,(a,y0),(x-2,y2))
    p(C[2],top,(x-2,y2),(b,y0))
    p(C[3],(a,y0),(x-2,y2),(x+1,y-4),(a+1,y1))
    p(C[0],(b,y0),(b-1,y1),(x,y),(x+2,y1))
    p(C[4],(b-2,y0+2),(x-2,y2),(x+2,y1))
    p(C[2],(a+1,y1),(x+1,y-5),(x,y))
    l(C[6],(a+1,y0+3),(a,y0),top,(x+1,y-h+2))
    l(C[5],(a,y0),(x-2,y2),(b-1,y0))
    l(C[4],(b,y0),(b-1,y1))
    l(C[5],(x-2,y2),(x-1,y1))
    l(C[6],(x-2,y2),(x-2,(y1+y2)//2))
    if w>=7:
        p(C[5],(x,y-h+6),(x+3,y2),(x,y-7),(x-3,y2+2))
        p(C[6],(x-1,y-h+11),(x+1,y2),(x,y1-2),(x-2,y2))
        l(C[1],(a+2,y1-2),(x,y-4),(b-2,y1-2))
        l(C[3],(a+2,y1-3),(x,y-5))


def facet_floor(x,y,w,h,thick,m):
    pts=[(x+round(cos(i*pi/6)*w),y+round(sin(i*pi/6)*h)) for i in range(12)]
    p(K,*[(xx,yy+thick+1) for xx,yy in pts])
    for i in range(6):
        a,b=pts[i],pts[i+1]
        p(m[(0,1,2,1,2,3)[i]],a,b,(b[0],b[1]+thick),(a[0],a[1]+thick))
        l(m[0],b,(b[0],b[1]+thick))
    p(m[2],*pts)
    for i in range(12):
        a,b=pts[i],pts[(i+1)%12]
        p(m[(2,3,3,4,3,4,5,5,4,3,3,2)[i]],a,b,(x,y))
        l(m[6 if i in (4,5,6,7,8) else 1 if i<4 else 3],a,b)


def base(x,y,w,h):
    facet_floor(x,y+4,w-2,h-1,3,D)
    for f in (0.24,0.66):
        for s in (-1,1):
            tx=x+round(s*w*f)
            ty=y+round(h*((1-f*f)**.5))+3
            l(C[3],(tx-2,ty),(tx+2,ty-s))
    facet_floor(x,y,w,h,3,M)
    facet_floor(x,y-1,w-3,h-2,1,G)
    facet_floor(x,y-2,w-5,h-3,1,D)
    o(K,x,y-3,w-7,h-4)
    o(C[3],x,y-4,w-8,h-5)
    o(D[0],x,y-4,w-10,h-6)
    for i in range(12):
        a=i*pi/6
        u=round((w-11)*cos(a));v=round((h-7)*sin(a))
        l(C[5],(x+u,y-4+v),(x+round((w-8)*cos(a)),y-4+round((h-5)*sin(a))))


def foil(x,y,s,w,h,dx,m):
    # Folded flying buttress with a gold-lined, blade-shaped outer edge.
    T=(x+s*dx,y-h);A=(x+s*w,y-h//4);B=(x,y)
    E=(x-s*w,y-h//4);V=(x-s*(w//2),y-h//2)
    fold=(x+s*(w//2+dx//3),y-h//3)
    p(K,T,A,B,E,V)
    p(m[1],T,A,B,E,V)
    p(m[4 if s<0 else 3],T,A,fold)
    p(m[2 if s<0 else 1],A,B,fold)
    p(m[3 if s<0 else 2],T,fold,B,V)
    p(m[1],V,B,E)
    l(m[6],T,fold)
    l(m[5],fold,B)
    l(m[4],E,V,T)
    l(G[5 if s<0 else 3],T,A,B)
    l(m[0],E,B)
    l(m[6],T,(T[0],T[1]+1))


def panel_pair(x,y,w,h,dx,s,m):
    """Folded plate turned inwards, with accent stripe and brilliant tip."""
    foil(x,y,s,w,h,dx,m)
    l(G[0],(x-s*w,y-h//4),(x+s*(w//2+dx//3),y-h//3+3),(x+s*w,y-h//4))
    l(G[4],(x-s*w,y-h//4-1),(x+s*(w//2+dx//3),y-h//3+2),(x+s*w,y-h//4-1))
    l(C[4],(x,y-5),(x+s*2,y-h//4))


def hq():
    canvas(104,90)
    x=52
    base(x,60,46,21)
    for s in (-1,1):
        # Thin rear spires and their luminous conduits.
        foil(x+24*s,51,s,10,43,12,S)
        foil(x+25*s,49,s,8,34,10,M)
        foil(x+17*s,44,s,6,36,2,G)
        l(C[5],(x+s*18,9),(x+s*16,21),(x+s*17,26))
        l(C[2],(x+s*15,29),(x+s*4,19))
        diamond(x+s*45,29,3,6,C)
    facet_floor(x,45,34,15,9,M)
    facet_floor(x,42,32,14,3,S)
    facet_floor(x,40,26,11,2,D)
    o(K,x,40,22,9)
    o(C[2],x,39,19,8)
    o(C[5],x,38,17,7)
    o(C[1],x,38,15,6)
    for i in range(3):
        o(C[4-i],x,39-i*3,13+i*2,4+i)
        o(C[0],x,39-i*3,11+i*2,3+i)
    shard(x,47,13,46)
    # The gravitic crown and paired gilded arms sit in front of the crystal.
    for s in (-1,1):
        foil(x+s*17,46,s,5,29,-6,G)
        l(G[5],(x+s*17,45),(x+s*16,37),(x+s*11,17))
        for n in range(3):
            a=x+s*(9+3*n);b=49-n
            p(D[0],(a,b),(a+s*2,b),(a+s*2,b+5),(a,b+5))
            l(C[4],(a,b+1),(a+s,b+1))
        panel_pair(x+39*s,68,s=s,w=10,h=42,dx=10,m=S)
        panel_pair(x+38*s,67,s=s,w=8,h=34,dx=5,m=M)
        panel_pair(x+29*s,76,s=s,w=10,h=37,dx=-2,m=S)
        foil(x+28*s,73,s,8,30,-1,M)
        foil(x+18*s,77,s,7,24,2,G)
        foil(x+17*s,76,s,5,19,2,S)
        diamond(x+s*35,55,2,5,C)
    # Great lozenge beneath the reactor, gold and porcelain trims.
    for yy,w,h,m in [(68,20,18,D),(66,18,17,G),(65,16,15,S),(64,13,14,M)]:
        diamond(x,yy,w,h,m)
    for s in (-1,1):
        l(M[0],(x+s*12,64),(x+s*7,66),(x,75))
        l(M[5],(x+s*11,62),(x+s*6,65),(x,73))
        l(C[5],(x+s*20,44),(x+s*16,48),(x+s*12,49))
    diamond(x,63,7,10,D)
    diamond(x,62,5,8,C)
    diamond(x,61,2,5,C[3:]+[C[6]]*3)
    return done()


def factory():
    canvas(78,63)
    x=39
    base(x,41,36,13)
    # Rear arch support
    facet_floor(x,22,28,13,16,M)
    facet_floor(x,19,26,12,5,S)
    diamond(x,16,22,12,M)
    diamond(x,14,12,10,G)
    diamond(x,13,9,8,M)
    diamond(x,13,4,5,C)
    # Portal throat and exit chevrons.
    for w,y,m in [(23,14,D),(22,15,G),(21,17,C),(19,20,D)]:
        p(m[0],(x-w,43),(x-w+1,y+11),(x,y),(x+w-1,y+11),(x+w,43))
        l(m[5],(x-w,42),(x-w+1,y+11),(x,y),(x+w-1,y+11),(x+w,42))
    for i in range(6):
        off=16-i*2
        l(C[1 if i%2 else 2],(x-off,43),(x-off,33+i),(x,24+i*3),(x+off,33+i),(x+off,43))
    p(D[1],(x-11,41),(x+11,41),(x+18,56),(x,61),(x-18,56))
    for s in (-1,1):
        l(G[4],(x+s*11,41),(x+s*18,56),(x,61))
        l(C[3],(x+s*10,42),(x+s*15,54),(x,58))
    for n in range(3):
        l(C[5-n],(x-6-n,42+4*n),(x,45+4*n),(x+6+n,42+4*n))
    for s in (-1,1):
        panel_pair(x+25*s,48,10,44,7,s,S)
        foil(x+26*s,45,s,8,36,5,M)
        panel_pair(x+30*s,49,7,27,6,s,G)
        foil(x+30*s,48,s,5,22,5,S)
        foil(x+21*s,54,s,7,32,-3,M)
        l(G[4],(x+18*s,22),(x+23*s,39),(x+21*s,53))
        diamond(x+s*23,35,2,5,C)
        diamond(x+s*32,38,2,4,C)
    return done()


def relay():
    canvas(44,54)
    x=22
    base(x,38,19,8)
    for s in (-1,1):
        foil(x+s*12,42,s,6,31,-4,M)
        l(G[5],(x+s*17,35),(x+s*17,23),(x+s*8,10))
        foil(x+s*12,41,s,4,21,-2,S)
    # Standing halo around the suspended seed.
    o(None,x,20,16,14,K)
    o(None,x,20,15,13,G[3])
    o(None,x,20,14,12,G[6])
    o(None,x,20,12,10,C[3])
    shard(x,35,7,33)
    for s in (-1,1):
        diamond(x+s*15,20,3,5,M)
        diamond(x+s*8,39,6,8,M)
        l(G[6],(x+s*13,40),(x+s*8,46),(x,48))
    diamond(x,42,5,6,G)
    diamond(x,42,3,4,C)
    return done()


def tower():
    canvas(42,45)
    x=21
    base(x,31,19,6)
    for s in (-1,1):
        foil(x+s*12,36,s,6,25,4,S)
        foil(x+s*12,35,s,4,20,3,M)
    facet_floor(x,23,12,7,7,M)
    diamond(x,22,13,10,S)
    diamond(x,23,10,8,D)
    # A beam emitter mounted at 45 degrees, surrounded by three prongs.
    for a,b in [(14,14),(22,20),(23,27)]:
        p(K,(a-4,b),(a+12,b-13),(a+4,b+4),(a,b+4))
        p(M[3],(a-3,b),(a+11,b-12),(a+3,b+3),(a,b+3))
        l(M[6],(a-3,b),(a+11,b-12))
        l(G[4],(a+2,b+2),(a+11,b-12))
    o(K,23,15,6,6)
    diamond(24,14,6,6,C)
    l(C[5],(22,16),(34,4))
    l(C[6],(21,16),(33,4))
    for s in (-1,1):
        diamond(x+6*s,32,5,6,M)
        diamond(x+6*s,32,2,3,C)
    return done()


def nova():
    canvas(72,84)
    x=36
    base(x,58,32,16)
    facet_floor(x,51,24,10,5,M)
    facet_floor(x,49,21,9,3,S)
    o(K,x,48,17,8)
    o(C[4],x,48,14,6)
    o(C[0],x,48,12,5)
    for s in (-1,1):
        panel_pair(x+s*25,59,8,53,3,s,M)
        foil(x+s*23,56,s,5,44,3,S)
        l(C[5],(x+s*26,12),(x+s*24,41))
    # Suspended stellar core with its meridian and equator.
    o(None,x,28,19,23,G[1])
    o(None,x,27,18,23,G[4])
    o(None,x,27,17,22,G[6])
    for i,col in enumerate(C):
        o(col,x-i//3,27-i//3,15-i*2,15-i*2)
    for s in (-1,1):
        l(C[3],(x+s*4,45),(x+s*2,39),(x+s*12,28),(x+s*13,18))
        l(C[5],(x+s*3,45),(x+s*1,39),(x+s*11,28),(x+s*12,18))
    p(C[5],(x,2),(x+3,25),(x+10,27),(x+2,28),(x,48),(x-2,29),(x-11,27),(x-2,25))
    l(C[6],(x,2),(x,46))
    l(C[6],(x-10,27),(x+11,27))
    for off,col in [(2,K),(1,G[3]),(0,G[6])]:
        d.arc((x-25,22+off,x+25,34+off),-17,202,fill=col)
    for s in (-1,1):
        panel_pair(x+s*23,71,10,42,11,s,G)
        foil(x+s*24,70,s,8,35,8,M)
        diamond(x+s*25,55,3,6,C)
        panel_pair(x+s*13,73,8,32,1,s,S)
        foil(x+s*13,69,s,6,23,1,M)
    diamond(x,63,12,15,G)
    diamond(x,63,10,13,M)
    diamond(x,61,6,9,D)
    shard(x,68,4,17)
    return done()

# Vehicle geometry. x is forward, y is starboard and z is altitude.
def project(x,y,z):
    return (24+cs*x-sn*y, mid+.70*(sn*x+cs*y)-.8*z)


def rail(col,*coords):
    l(col,*[project(*v) for v in coords])


def kite(m,a,b,w,high,t=.46):
    # Diamond-ended blade. Each triangular facet faces the same sun to the NW.
    dx=b[0]-a[0];dy=b[1]-a[1]
    length=(dx*dx+dy*dy)**.5
    u=-w*dy/length;v=w*dx/length
    x=a[0]+dx*t;y=a[1]+dy*t;z=a[2]+(b[2]-a[2])*t
    verts=[a,(x-u,y-v,z),b,(x+u,y+v,z)]
    band=[project(*v) for v in verts]
    peak=project(x,y,z+high)
    floor=[(vx,vy+2) for vx,vy in band]
    p(K,*floor)
    p(m[0],*band)
    for j,(vx,vy) in enumerate(band):
        prev=band[j-1]
        if prev[0]<vx:continue
        p(m[1],(vx,vy),prev,floor[j-1],floor[j])
        l(K,floor[j],floor[j-1])
    for j,V in enumerate(band):
        A=band[j-1]
        if (A[0]-V[0])*(peak[1]-V[1])-(A[1]-V[1])*(peak[0]-V[0])>0:continue
        k=(V[0]-A[0])*.86-(V[1]-A[1])*.54
        shade=5 if k>=4 else 4 if k>0 else 3 if k==0 else 3 if k>=-4 else 2
        p(m[shade],A,V,peak)
    if length>6:
        for i in (1,3):
            tip=tuple(.68*v+.32*q for v,q in zip(peak,band[0]))
            mid=tuple(.63*v+.37*q for v,q in zip(peak,band[i]))
            foot=tuple(.24*v+.76*q for v,q in zip(peak,band[2]))
            d.line((tip,mid,foot),m[6 if i==1 else 2],width=.4)
    l(m[6],band[0],peak)
    l(m[4],peak,band[2])
    d.point(peak,m[6])


def fins():
    return (-1,1) if cs>=0 else (1,-1)


def gem(x,y,z,w,h):
    X,Y=project(x,y,z)
    diamond(X,Y,w+1,h+1,D)
    diamond(X,Y-1,w,h,C)
    d.point((X,Y-1),C[6])


def drone():
    # The collector carries a brilliant lozenge and a tiny pair of amber scoops.
    kite(D,(-6,0,2),(5,0,2),5,3)
    for s in fins():
        kite(M,(-7,s*5,4),(4,s*4,3),2.5,2,.58)
        rail(G[4],(1,s*5,3),(7,s*4,1),(6,s*2,1))
        rail(G[6],(1,s*5,4),(6,s*4,2))
    kite(G,(-5,0,4),(5,0,4),3,3)
    gem(-1,0,6,2,3)


def scout():
    # Paired forward-facing sabres flanking a pearl cockpit.
    kite(M,(-9,0,3),(6,0,3),6.5,3,.41)
    for s in fins():
        kite(G,(-7,s*8,1),(6,s*4,2),3,1,.34)
        kite(M,(-8,s*8,4),(11,s*5,4),3,2,.27)
        rail(S[6],(2,s*6,5),(11,s*5,4))
        rail(C[4],(5,s*5,4),(10,s*4,3))
    kite(S,(-8,0,5),(6,0,5),4,4,.4)
    kite(M,(-8,0,6),(4,0,7),2,2,.44)
    for s in (-1,1):
        rail(S[4],(-5,s*8,5),(2,s*7,5))
        rail(G[4],(-6,s*9,4),(-2,s*8,4))
    gem(2,0,7,2,2)


def tank():
    # Broad side vanes and two split coaxial blades hold a luminous lance.
    kite(D,(-13,0,1),(10,0,1),12,4,.48)
    kite(G,(-13,0,3),(11,0,3),12,4,.5)
    kite(S,(-13,0,5),(10,0,5),11,4,.5)
    for s in fins():
        kite(M,(-11,s*10,6),(9,s*8,4),4.8,3,.49)
        rail(M[6],(-8,s*12,6),(-1,s*10,8),(6,s*9,6))
        kite(S,(-9,s*10,7),(-1,s*8,9),2,2,.35)
        rail(G[4],(0,s*13,6),(7,s*10,5))
        gem(4,s*9,7,1,2)
    kite(D,(-10,0,8),(9,0,7),8,3)
    kite(G,(-10,0,9),(7,0,8),7,2)
    for s in (-1,1):
        kite(M,(-5,s*3,9),(14,s*2,10),2,2,.41)
        rail(G[6],(5,s*3,11),(14,s*2,10))
    kite(M,(-10,0,10),(6,0,10),6,4)
    rail(G[5],(-9,0,11),(-3,-5,11),(1,-3,11))
    rail(G[3],(-9,0,11),(-3,5,11),(1,3,11))
    for s in (-1,1):
        rail(M[5],(3,s*3,10),(10,s*2,10))
        rail(S[5],(-10,s*10,6),(-7,s*12,6),(-4,s*11,6))
    gem(-3,0,13,3,4)
    rail(C[3],(6,0,10),(16,0,11))
    rail(C[6],(6,0,11),(15,0,12))


def wing():
    # Sweeping scythe wings curve forward from the central fuselage.
    for s in fins():
        kite(M,(-11,s*3,2),(2,s*15,3),4.5,2,.54)
        kite(S,(-8,s*7,3),(13,s*13,5),3.2,2,.32)
        kite(G,(-7,s*8,3),(13,s*13,5),1.5,2,.29)
        rail(C[4],(-4,s*12,3),(3,s*15,4),(13,s*13,5))
        kite(M,(-13,s*7,7),(6,s*4,4),3.8,2,.58)
        rail(M[6],(-12,s*7,7),(2,s*5,6))
        rail(C[5],(-9,s*5,2),(-13,s*7,4))
    kite(G,(-13,0,3),(15,0,4),6,2,.41)
    kite(S,(-13,0,5),(14,0,5),4.5,3,.44)
    kite(M,(-12,0,7),(9,0,7),3.5,2)
    for s in (-1,1):
        rail(M[5],(-13,s*7,7),(1,s*4,5))
        rail(G[4],(-11,s*4,4),(-5,s*3,4))
        rail(C[4],(-6,s*7,4),(-3,s*8,4))
    gem(2,0,8,2,3)


def spy():
    # Dark eclipse with a gold eye and a glittering energy seam.
    kite(D,(-8,0,2),(10,0,3),8,4,.35)
    for s in fins():
        kite(M,(-9,s*6,4),(5,s*5,3),3,2,.4)
        rail(G[4],(-3,s*8,4),(6,s*3,3),(10,0,3))
        rail(C[4],(-7,s*3,3),(-10,s*1,3))
    kite(D,(-6,0,5),(10,0,4),5,6,.25)
    rail(C[3],(-2,0,10),(8,0,5))
    for s in (-1,1):
        rail(D[5],(8,0,5),(-2,s*4,6))
        rail(M[4],(-5,s*4,7),(-1,s*3,7),(2,s*2,7))
    x,y=project(-2,0,10)
    diamond(x,y,3,3,G)
    diamond(x,y,2,2,C)
    d.point((x,y),C[6])


def strip(fn):
    global cs,sn,mid
    out=Image.new('RGBA',(384*SCALE,48*SCALE))
    mid={drone:27, scout:27, tank:30, wing:28, spy:28}[fn]
    for i in range(8):
        cs=round(cos(i*pi/4),6);sn=round(sin(i*pi/4),6)
        canvas(48,48)
        fn()
        frame=done()
        a,b,u,v=frame.getbbox()
        assert a and b and u<48*SCALE and v<48*SCALE
        out.paste(frame,(48*i*SCALE,0))
    return out


if __name__=='__main__':
    OUT.mkdir(exist_ok=True,parents=True)
    for team,M in enumerate(TEAMS):
        for building in (hq,factory,tower,relay,nova):
            building().save(OUT / f'l_{building.__name__}{team}.png')
        for mobile in (drone,scout,tank,wing,spy):
            strip(mobile).save(OUT / f'l_{mobile.__name__}{team}.png')
