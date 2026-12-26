"""Хитары. Draw the hive's segmented chitin, bioluminescent sacs and creatures."""
from math import sin, cos, hypot, pi, sqrt
from pathlib import Path
from hires import surface, SCALE, pos, shade as tint
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1] / 'web' / 'art'
ROOT.mkdir(exist_ok=True, parents=True)

def ramp(colors):
    return ['#'+c for c in colors.split()]

INK = '#100e1b'
ONYX = ramp('151222 231b2a 39283a 503441 775048 a16e54 ce9861 f9d389')
BRONZE = ramp('2f1824 59272b 894031 b66334 dc8a41 f1af58 ffdb8d fff4c6')
HORN = ramp('482031 75312e b55833 d88036 f7b350 ffdf86 fff4b5 ffffe4')
SAP = ramp('153226 24502b 41812e 6fb224 a6de22 d8ff37 eeff88 ffffea')
ALGAE = ramp('112029 19402d 318339 60c634 9ef42c d1ff50 f6ff94 ffffee')
TEAM = [
    ramp('0c1840 112a72 1246b9 1463ec 248bff 4ebaff 98deff e2fbff'),
    ramp('541730 812130 b12a2d e93225 ff5537 ff8c67 ffb29c ffe9c9'),
    ramp('2e1452 551b7e 7916bf a12cf7 bd52ff dc83ff f0beff fff6ff')
]

def begin(w,h):
    global surf,draw
    surf,draw=surface(w,h)

def finish():
    silhouette=Image.new('RGBA',surf.size,INK)
    silhouette.putalpha(surf.getchannel('A').filter(ImageFilter.MaxFilter(7)))
    return Image.alpha_composite(silhouette,surf)

def dot(x,y,color):
    draw.point((x,y),color)

def path(points,color,w=1):
    draw.line(points,color,width=w,joint='curve')

def face(points,color):
    draw.polygon(points,color)

def oval(x,y,w,h,color):
    draw.ellipse((x-w,y-h,x+w,y+h),color)

def pearl(x,y,w,h,pal=SAP):
    oval(x,y,w+1,h+1,INK)
    # Subsurface glow, dark edge, caustic and reflected white light.
    oval(x,y,w,h,pal[1])
    if w>1 and h>1:
        oval(x,y-.5,w-.65,h-1,pal[3])
        oval(x-.5,y-1,w*.74,h*.72,pal[4])
        oval(x,y+.25*h,w*.63,h*.46,pal[5])
        oval(x-.3*w,y-.37*h,w*.3,h*.23,pal[6])
        if w>4:
            path([(x+.37*w,y+.45*h),(x+.56*w,y+.22*h),(x+.63*w,y)],pal[7])
            dot(x+.12*w,y+.23*h,pal[7])
    else: oval(x,y,w*.85,h*.85,pal[5])
    dot(x-.37*w,y-.4*h,pal[7])

def cap(x,y,rx,ry,palette,angle=0,polished=True):
    """Ink and cel-shade an elliptical carapace oriented along its long axis."""
    c,s=cos(angle),sin(angle)
    r=int(max(rx,ry)+3)
    for py in range(max(0,pos(y-r)),min(surf.height,pos(y+r)+1)):
        j=(py-1)/SCALE
        for px in range(max(0,pos(x-r)),min(surf.width,pos(x+r)+1)):
            i=(px-1)/SCALE
            u=(i-x)*c+(j-y)*s
            v=(j-y)*c-(i-x)*s
            if (u/(rx+1))**2+(v/(ry+1))**2>1: continue
            u/=rx;v/=ry
            z=1-u*u-v*v
            if z<0:
                draw.raw[px,py]=tint(INK,0)
                continue
            z=sqrt(z)
            a=c*u-s*v;b=s*u+c*v
            light=.77*z-.38*a-.53*b
            shine=1-(a+.3)**2-(b+.45)**2-(z-.84)**2
            shade=int((light+.29)*4.25)
            if polished and shine>.975:shade=7
            elif polished and shine>.92:shade=6
            if z<.36 and light<0:shade=1
            # Narrow shell striations and the lower reflected rim.
            rib=0
            if max(rx,ry)>=3:
                rib=round(8*cos(25*u+5*v*v))
                if .23<z<.32:rib+=23
            draw.raw[px,py]=tint(palette[max(0,min(7,shade))],rib)

def spur(base,knee,tip,width,palette=HORN):
    """Curved, fluted horn with dark back edge and a sunlit ridge."""
    x,y=base;u,v=knee;a,b=tip
    dx,dy=u-x,v-y
    n=hypot(dx,dy) or 1
    m,k=-dy/n*width,dx/n*width
    if m+k>0: m,k=-m,-k
    def points(L,R):
        return [(x-L*m,y-L*k),(u-.69*L*m,v-.69*L*k),(a,b),
                (u+.69*R*m,v+.69*R*k),(x+R*m,y+R*k)]
    shape=points(1,1)
    path(shape+[shape[0]],INK,3)
    face(shape,palette[1])
    face(points(.51,1),palette[3])
    face(points(-.1,1),palette[5])
    path([(x+m*.76,y+k*.76),(u+m*.45,v+k*.45),(a,b)],palette[6])
    dot(a,b,palette[7])
    if width>3:
        path([(x+m*.3,y+k*.3),(u,v),(a,b)],palette[4])
        dot(u+m*.5,v+k*.5,palette[7])

def armor(x,y,w,h,pal,tilt=0):
    """Overlapping trapezoidal elytron with a central spine."""
    def xy(a,b):return (x+w*a+tilt*b,y+h*b)
    def plate(color,*coords):face([xy(*e) for e in coords],color)
    def vein(color,*coords):path([xy(*e) for e in coords],color)
    shape=[(-.98,.05),(-.79,-.61),(-.32,-.96),(.32,-.96),(.8,-.55),
           (1,.14),(.77,.58),(.18,.90),(0,1.09),(-.23,.90),(-.78,.61)]
    path([xy(*e) for e in shape+[shape[0]]],INK,3)
    plate(pal[1],*shape)
    plate(pal[2],(-.98,.05),(-.79,-.61),(-.32,-.96),(.32,-.96),(.8,-.55),
          (.95,.04),(.77,.42),(.15,.73),(0,.93),(-.78,.48))
    plate(pal[4],(-.98,.05),(-.79,-.61),(-.32,-.96),(.32,-.96),(.8,-.55),
          (.88,-.09),(0,.63),(-.74,.24))
    plate(pal[5],(-.94,-.04),(-.79,-.61),(-.32,-.96),(.32,-.96),(.57,-.68),
          (-.26,-.31),(-.86,.08))
    plate(pal[3],(.12,-.27),(.56,-.59),(.8,-.55),(.88,-.09),(.11,.53))
    vein(pal[6],(-.91,-.32),(-.79,-.61),(-.32,-.96),(.32,-.96))
    vein(pal[7],(-.68,-.58),(-.44,-.78),(-.27,-.77))
    vein(pal[4],(.8,.17),(.49,.49),(.21,.59))
    vein(pal[5],(-.94,.09),(-.74,.34),(-.24,.57))
    vein(pal[1],(.07,-.84),(.11,.35),(0,.92))
    vein(pal[6],(0,-.82),(-.04,.27),(0,.80))
    if w>=10 and h>=7:
        for d in [-1,1]:
            for i in range(2):
                u=.82-i*.17
                vein(pal[2],(u*d,-.20+i*.11),((u-.12)*d,-.02+i*.09))
                vein(pal[5],((u+.04)*d,-.09+i*.11),((u-.08)*d,.1+i*.09))

def cable(points,thickness=4):
    path(points,INK,thickness+2)
    path(points,ONYX[2],thickness)
    path([(x,y-1) for x,y in points],BRONZE[2],max(1,thickness-2))
    path([(x,y-2) for x,y in points],BRONZE[4])

def roots(x,y,rx,ry):
    """Low oval basal lobe on hooked exoskeletal roots."""
    cap(x,y,rx-5,ry,ONYX)
    for d in [-1,1]:
        for u,v in [(.58,-.34),(.63,.12),(.43,.46),(.25,.73)]:
            a=x+round(rx*u)*d;b=y+round(ry*v)
            t=(a+rx*.24*d,b+ry*.12)
            q=(a+rx*.30*d,b+ry*.34)
            end=(a+rx*.30*d,b+ry*.36)
            cable([(a,b),t,q,end],3 if rx<24 else 5)
            cap(*t,rx*.11,ry*.2,BRONZE)
            path([q,end],HORN[4])
    for i in range(4):
        armor(x,y+ry*(.7-.29*i),rx*(.39-.018*i),ry*.32,BRONZE if i%2 else ONYX)
        path([(x-2,y+ry*(.7-.29*i)),(x+2,y+ry*(.7-.29*i))],SAP[4])

def hq():
    begin(104,90)
    roots(52,60,45,22)
    # Raised fan of gold-tipped spines behind the central thorax.
    for d in (-1,1):
        spur((52+12*d,33),(52+15*d,16),(52+9*d,3),5)
        spur((52+21*d,36),(52+25*d,19),(52+31*d,9),5.5)
        spur((52+30*d,41),(52+38*d,29),(52+42*d,19),4)
        spur((52+34*d,46),(52+42*d,42),(52+48*d,34),4)
        for k in range(3):
            xx=52+d*(20+6*k);yy=31+8*k
            cap(xx,yy,11,14,BRONZE,-d*.5)
            armor(xx,yy-2,10,10,skin,d*4)
        cap(52+37*d,54,10,14,ONYX,d*.5)
        # Folded upper wing cases with concentric toxic sacs.
        cap(52+29*d,54,12,19,BRONZE,-d*.24)
        for j in range(3):
            pearl(52+d*(38-j*2),49+6*j,3,4,ALGAE)
        armor(52+28*d,55,10,13,skin,2*d)
        spur((52+29*d,61),(52+38*d,66),(52+43*d,76),4)
        spur((52+16*d,62),(52+16*d,74),(52+24*d,83),3.5)
        cap(52+24*d,66,8,9,ONYX,-d*.3)
        armor(52+24*d,65,7,7,BRONZE,-d*2)
        pearl(52+24*d,65,3,4)
    # Alternating layers of chitin form a high central crown.
    cap(52,44,23,28,ONYX)
    armor(52,22,13,13,BRONZE)
    armor(52,29,18,15,skin)
    armor(52,34,21,12,BRONZE)
    armor(52,37,20,11,skin)
    for d in [-1,1]:
        spur((52+15*d,48),(52+22*d,32),(52+19*d,16),5)
    # Brood nucleus with its own pendant eye.
    cap(52,45,16,17,ONYX)
    pearl(52,44,12,14)
    # Smoky vertical pupil with a pale yellow rim.
    face([(52,35),(56,42),(55,47),(52,53),(48,44)],SAP[6])
    face([(52,36),(54,44),(52,51),(50,44)],SAP[0])
    dot(51,41,SAP[7])
    dot(53,46,SAP[3])
    for d in [-1,1]:
        path([(52+3*d,57),(52+6*d,52),(52+9*d,48)],SAP[3])
        armor(52+13*d,56,8,9,BRONZE,-d*3)
        pearl(52+12*d,54,3,3,ALGAE)
    for d in [-1,1]:
        spur((52+13*d,65),(52+11*d,78),(52+5*d,86),3.5)
    armor(52,66,12,9,skin)
    armor(52,60,9,5,BRONZE)
    pearl(52,61,3,4)
    return finish()

def factory():
    begin(78,63)
    roots(39,42,34,14)
    cap(39,33,30,20,ONYX)
    # Scalloped nursery flanked by leaf-shaped vents.
    for d in [-1,1]:
        spur((39+20*d,27),(39+23*d,15),(39+21*d,6),3)
        spur((39+26*d,34),(39+32*d,24),(39+35*d,16),3)
        for i in range(3):
            x=39+d*(13+i*6);y=18+7*i
            cap(x,y,8,11,BRONZE,d*.4)
            pearl(x,y-2,5,8)
    cap(39,16,16,12,BRONZE)
    armor(39,14,14,11,skin)
    for d in [-1,1]:
        armor(39+13*d,24,11,9,skin,d*4)
        armor(39+22*d,32,11,10,skin,d*3)
        armor(39+25*d,41,8,11,BRONZE,d*2)
        cap(39+26*d,44,5,6,ONYX)
        for i in [-1,1]:pearl(39+(25+i)*d,44+2*i,2,2,ALGAE)
    # A mouth with a visible second row of eggs.
    cap(39,40,17,15,BRONZE)
    oval(39,42,15,12,INK)
    for i in range(-2,3):
        pearl(39+i*5,40+i%2*2,3,4,ALGAE)
    for i in range(-1,2):
        pearl(39+i*7,47-i%2,4,5,SAP)
    for d in [-1,1]:
        spur((39+16*d,36),(39+17*d,48),(39+10*d,59),3.5)
        spur((39+10*d,32),(39+9*d,36),(39+7*d,40),2.2)
    armor(39,26,14,8,BRONZE)
    armor(39,24,11,7,skin)
    pearl(39,25,3,3)
    path([(31,53),(35,55),(43,55),(47,53)],HORN[4])
    return finish()

def tower():
    begin(42,45)
    roots(21,30,17,10)
    cap(21,27,12,12,ONYX)
    for d in [-1,1]:
        spur((21+d*10,30),(21+d*15,24),(21+d*17,17),2)
        armor(21+10*d,30,6,7,skin,1*d)
        pearl(21+10*d,32,2,3)
    # A tilted stinger feeding from a swollen venom reservoir.
    for i in range(4):cap(19+i,26-i*3,7,4,BRONZE)
    spur((18,18),(13,10),(6,6),3)
    spur((21,15),(26,7),(33,3),3)
    cap(21,15,10,8,skin,-.4)
    pearl(22,13,6,5)
    spur((26,16),(33,12),(38,6),3)
    armor(18,19,9,6,skin,3)
    path([(16,25),(16,28),(21,31),(25,29)],ONYX[2],3)
    pearl(20,31,4,5,ALGAE)
    return finish()

def relay():
    begin(44,54)
    roots(22,37,18,12)
    cap(22,32,12,15,BRONZE)
    for d in [-1,1]:
        spur((22+8*d,31),(22+12*d,15),(22+9*d,3),3)
        spur((22+10*d,34),(22+16*d,24),(22+17*d,14),3)
    pearl(22,22,9,16)
    for d in [-1,1]:
        path([(22+2*d,36),(22+5*d,28),(22+7*d,15)],SAP[3])
        armor(22+10*d,32,6,12,skin,-4*d)
        armor(22+9*d,39,5,7,BRONZE,-2*d)
    armor(22,40,8,6,skin)
    pearl(22,38,3,3)
    return finish()

def nova():
    begin(72,84)
    roots(36,58,32,19)
    for d in [-1,1]:
        spur((36+13*d,54),(36+23*d,26),(36+15*d,3),5.5)
        spur((36+16*d,59),(36+28*d,42),(36+32*d,24),4)
        for i in range(3):
            cap(36+(13+i*4)*d,45+i*6,9,11,ONYX)
            armor(36+(14+i*4)*d,43+i*6,8,10,skin,-d*3)
        pearl(36+22*d,60,6,7)
        spur((36+21*d,66),(36+16*d,73),(36+7*d,78),3)
    # Scute-plated spinal accelerator.
    cap(36,53,14,20,ONYX)
    for j in range(5):
        armor(36,64-5*j,13-j//2,8,skin if j%2==0 else BRONZE)
        pearl(36,64-5*j,3,3,ALGAE)
    pearl(36,22,13,16,ALGAE)
    pearl(36,23,8,10,SAP)
    oval(36,23,4,5,SAP[7])
    path([(36,3),(36,38)],SAP[6])
    path([(21,22),(51,22)],SAP[6])
    dot(36,22,'#ffffff')
    for d in [-1,1]:
        for i in range(3):
            x=36+(9+i*3)*d;y=44-i*4
            cap(x,y,6,7,BRONZE)
        spur((36+13*d,36),(36+18*d,24),(36+18*d,14),4)
        armor(36+11*d,40,7,11,skin,-d*4)
        pearl(36+12*d,39,3,4)
    armor(36,45,9,8,BRONZE)
    pearl(36,43,5,6)
    return finish()

# Creature skeletons. Longitudinal X points forward, Y is lateral, Z is height.
class Creature:
    def __init__(self,direction,offset):
        self.u=round(cos(pi*direction/4),6)
        self.v=round(sin(pi*direction/4),6)
        self.floor=24+offset
        self.heading=direction*pi/4

    def pos(self,x,y,z=0):
        return (24+x*self.u-y*self.v, self.floor+.72*(x*self.v+y*self.u)-.76*z)

    def plate(self,x,y,z,l,w,h,material=ONYX):
        # Axis-aligned projection of a rotated three-dimensional shell.
        ex=self.u**2*l*l+self.v**2*w*w
        ey=(self.v**2*l*l+self.u**2*w*w)*.72**2+(h*.76)**2
        rot=self.u*self.v*(l*l-w*w)*.72
        from math import atan2
        delta=sqrt((ex-ey)**2+4*rot*rot)
        a=.5*atan2(2*rot,ex-ey)
        rx=sqrt((ex+ey+delta)/2);ry=sqrt((ex+ey-delta)/2)
        cap(*self.pos(x,y,z),rx,ry,material,a)

    def line(self,color,*points,width=1):
        path([self.pos(*point) for point in points],color,width)

    def pole(self,color,*points):
        face([self.pos(*point) for point in points],color)

    def light(self,x,y,z,r=1):
        pearl(*self.pos(x,y,z),r,r,ALGAE)

    def claw(self,root,knee,tip,size=1.5,material=HORN):
        spur(self.pos(*root),self.pos(*knee),self.pos(*tip),size,material)

    def leg(self,side,x,span,slant,scale=1):
        # Bent, segmented appendages, each fitting its own side of the thorax.
        a,b,c,d=[(x+p,y*side,z) for p,y,z in [
            (0,span*.36,2.8*scale),(.55*slant,span*.77,4.3*scale),
            (slant,span,.6*scale),(slant-1.65*scale,span+.5,0)]]
        self.line(INK,a,b,c,d,width=round(3*scale))
        self.line(BRONZE[2],a,b,c,width=round(1.6*scale))
        self.line(HORN[4],a,b,c)
        self.line(HORN[5],b,(b[0]+.35*slant,(span-.8)*side,2*scale))
        dot(*self.pos(*d),ONYX[4])
        self.plate(*b,1.45*scale,1.07*scale,1.1*scale,BRONZE)
        self.line(HORN[4],b,c)
        dot(*self.pos(*b),HORN[6])
        dot(*self.pos(*c),HORN[3])

    def sight(self,x,z,span=2):
        self.line(INK,(x,-span,z),(x,span,z),width=2)
        for s in [-1,1]:
            self.line(SAP[4],(x+1,span*s,z-1),(x,s,z))
            dot(*self.pos(x,span*s,z),SAP[7])

    def order(self,parts):
        # Depth-sort the distinct lobes so the rear view shows the abdomen.
        for x,y,fn in sorted(parts,key=lambda p:p[0]*self.v+p[1]*self.u):
            fn()


def drone(c):
    for side in [-1,1]:
        c.leg(side,-2,5.8,-2,.75)
        c.leg(side,1,6,1,.7)
        c.claw((3,2*side,2),(6,4*side,3),(8,2*side,2),1)
    def cargo():
        c.plate(-2,0,3,4.6,4.6,3.7,skin)
        c.light(-3,0,6,2)
    def head():
        c.plate(3,0,3,2.7,3.3,2.3,BRONZE)
        c.sight(5,4,1)
    c.order([(-2,0,cargo),(3,0,head)])


def scout(c):
    for d in (-1,1):
        c.leg(d,-4,8,-3,.85)
        c.leg(d,-1,8.5,0,.9)
        c.leg(d,3,7,3,.85)
        c.claw((2,d*3,4),(7,d*5,5),(11,d*3,4),1.7)
    def abdomen():
        c.claw((-4,0,3),(-8,0,4),(-10,0,6),1.9,BRONZE)
        c.plate(-4,0,4,3.5,3.8,3.8,skin)
    def thorax():
        c.plate(0,0,4,3.6,5,4,skin)
        c.line(skin[6],(-2,0,8),(1,0,8))
        c.light(-1,0,8,.85)
    def head():
        c.plate(4,0,4,3.6,3,2.8,BRONZE)
        c.plate(5,0,5,2.7,2.7,2.6,skin)
        c.sight(7,6)
    c.order([(-4,0,abdomen),(0,0,thorax),(4,0,head)])


def tank(c):
    parts=[]
    for d in (-1,1):
        c.leg(d,-7,10,-5,1.3)
        c.leg(d,-4,12,-2,1.3)
        c.leg(d,1,12,1,1.3)
        c.leg(d,5,10,4,1.3)
        c.claw((-6,d*4,5),(-11,d*7,5),(-14,d*9,7),2,BRONZE)
        def flank(d=d):
            for x in (-5,0,5):
                c.plate(x,d*7,5,3.35,2.55,2.8,BRONZE)
                if x==0:c.light(x,d*7,7,1)
        parts.append((0,d*7,flank))
    def backside():
        c.plate(-7,0,5,5.8,6.8,5,skin)
        c.plate(-9,0,6,3.6,5.2,2.2,ONYX)
        for d in (-1,1):c.light(-9,d*2.4,8,1.35)
    def breast():
        c.plate(-2,0,6,7,7.5,5.5,skin)
        c.plate(-.5,0,8,5.3,5.7,4.6,BRONZE)
        c.plate(-1,0,9,4.4,4.8,4,skin)
        c.line(skin[6],(-4,0,11),(-2,0,13),(2,0,12))
        c.light(0,0,12,2)
    def mouth():
        for d in [-1,1]:
            c.claw((7,d*4,4),(12,d*6,6),(16,d*3,7),2.3)
        c.plate(7,0,5,4.6,5.9,4.5,BRONZE)
        c.plate(7,0,7,4.3,4.9,4,skin)
        c.claw((7,0,9),(11,0,10),(15,0,11),2,BRONZE)
        c.light(11,0,6,1.8)
        for d in [-1,1]:c.light(9,d*3.5,7,.7)
    parts.extend([(-7,0,backside),(-2,0,breast),(6,0,mouth)])
    c.order(parts)


def wing(c):
    # Broad hooked forewings, narrower, translucent-looking hindwings.
    for d in [-1,1]:
        c.claw((-3,d*2,2),(-7,d*6,2),(-13,d*8,4),2.7,skin)
        p=[(4,2*d,3),(6,d*9,4),(2,d*14,4),(-6,d*16,6),
            (-3,d*11,4),(-5,d*9,3),(-3,d*3,3)]
        c.line(INK,*p,p[0],width=3)
        c.pole(skin[2],*p)
        c.pole(skin[4],(3,d*2,4),(4,d*10,4),(1,d*13,4),(-4,d*15,6),(-2,d*9,3))
        c.pole(skin[5],(3,d*3,4),(4,d*9,4),(-3,d*13,4))
        c.pole(skin[3],(1,d*4,4),(-1,d*10,3),(-3,d*7,3))
        c.line(BRONZE[3],*p[:4],width=2)
        c.line(HORN[6],*p[:4])
        c.line(skin[6],(2,d*3,4),(1,d*8,4),(-4,d*14,5))
        c.line(skin[6],(2,d*4,4),(-2,d*9,3))
        c.light(3,d*9,4,1)
    def tail():
        c.claw((-5,0,2),(-10,0,3),(-15,0,5),1.8,BRONZE)
        for x in (-8,-5,-2):c.plate(x,0,3,2.5,2.8,2.4,skin)
    def thorax():
        c.plate(2,0,4,5,4,3.4,ONYX)
        c.plate(2,0,5,4,3.85,2.8,skin)
        c.light(1,0,8,1.5)
    def head():
        for d in (-1,1):c.claw((6,d*2,4),(8,d*3,4),(12,d*3,3),.9)
        c.plate(7,0,4,4,2.4,2,BRONZE)
        c.sight(9,5,1.6)
    c.order([(-5,0,tail),(2,0,thorax),(8,0,head)])


def spy(c):
    # Long recurved stinger and knife-like limbs distinguish the infiltrator.
    for d in (-1,1):
        c.claw((-1,d*2,2),(-4,d*6,5),(-6,d*7,2),1.4,skin)
        c.claw((0,d*3,2),(3,d*7,4),(6,d*8,1),1.2,ONYX)
        c.line(SAP[4],(3,d*7,4),(5,d*8,2))
        c.claw((3,d*2,1),(6,d*5,3),(10,d*4,3),1.25,BRONZE)
    def tail():
        c.claw((-3,0,3),(-8,0,8),(-7,0,11),1.3,ONYX)
        c.light(-7,0,11,1)
        c.plate(-4,0,4,3,3.6,2.9,skin)
    def core():
        c.plate(0,0,4,4,3.7,3.7,ONYX)
        c.plate(2,0,4,3.7,3.1,3.3,skin)
        c.line(ONYX[1],(-1,0,7),(3,0,7))
        c.light(1,0,7,1)
    def head():
        c.plate(5,0,4,3.4,2.25,2.3,ONYX)
        c.sight(7,5,1.5)
    c.order([(-4,0,tail),(1,0,core),(5,0,head)])


def strip(unit):
    out=Image.new('RGBA',(384*SCALE,48*SCALE))
    for i in range(8):
        begin(48,48)
        unit(Creature(i,5 if unit==tank else 3))
        frame=finish()
        left,top,right,bottom=frame.getbbox()
        assert min(left,top)>0 and max(right,bottom)<48*SCALE
        out.paste(frame,(48*i*SCALE,0))
    return out


def render_all():
    global skin
    for team,skin in enumerate(TEAM):
        for f in (hq,factory,tower,relay,nova):
            image=f()
            left,top,right,bottom=image.getbbox()
            assert 0<left<right<image.width and 0<top<bottom<image.height
            image.save(ROOT / f'c_{f.__name__}{team}.png')
        for f in (drone,scout,tank,wing,spy):
            strip(f).save(ROOT / f'c_{f.__name__}{team}.png')


if __name__=='__main__':
    render_all()
