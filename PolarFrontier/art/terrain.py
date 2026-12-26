"""Render all six Polar Frontier maps, or pass --players 2 --area 4 for one.
Requires Node.js, Pillow with WebP support, NumPy and SciPy.
"""
import argparse
import json
from math import pi, cos, sin, hypot, ceil
from pathlib import Path
from random import Random
import subprocess
import sys

cli=argparse.ArgumentParser(description=__doc__)
cli.add_argument('--players',type=int,choices=(2,3))
cli.add_argument('--area',type=int,choices=(1,2,4))
args=cli.parse_args()
if not (args.players and args.area):
    # Independent processes give back the memory occupied by temporary noise
    # fields after each image, even with allocators that retain freed blocks.
    for size in ([args.area] if args.area else (1,2,4)):
        for n in ([args.players] if args.players else (2,3)):
            subprocess.run([sys.executable,'-B',__file__,'--players',str(n),'--area',str(size)],check=True)
    sys.exit()

import numpy as np
from PIL import Image, ImageDraw
from scipy.spatial import cKDTree

out=Path(__file__).resolve().parents[1]/'web'/'art'
out.mkdir(parents=True,exist_ok=True)
three=args.players==3
area=args.area
# One game data source controls both navigation and the rendered map.
read_map=r"""
const code = require('node:fs').readFileSync('engine.js','utf8');
const query=new Function('n','scale',code+
  '\nconfigureMap(n,scale);return {W,H,rocks,basePos,lakes,ore};');
console.log(JSON.stringify(query(Number(process.argv[1]),Number(process.argv[2]))));
"""
info=json.loads(subprocess.check_output(['node','-e',read_map,str(args.players),str(area)],cwd=out.parent))
W,H=info['W'],info['H']
isles,lakes=info['rocks'],info['lakes']
signs=((1,1),(-1,1),(1,-1)) if three else ((1,1),(-1,-1))
bases=[(round(b['x']),round(b['y']),sx,sy) for b,(sx,sy) in zip(info['basePos'],signs)]
assert W*H==1600*960*area
r=Random((3909 if three else 6791)+97*(area-1))
rnd,un,ri,ch=r.random,r.uniform,r.randint,r.choice
ng=np.random.default_rng((2774 if three else 1881)+113*(area-1))
if three:
    basins=[(283,185,196,94),(1317,185,196,94),(373,465,148,107),
            (1227,465,148,107),(800,436,138,94),(800,683,194,111)]
    hatches=[(436,591),(641,725),(426,302),(990,311),(1107,591),
             (757,676),(917,725),(774,386)]
else:
    basins=[(290,181,204,116),(498,270,160,78),(1340,720,196,133),
            (1128,631,167,83),(796,226,148,61),(812,727,133,67)]
    hatches=[(465,532),(642,683),(759,314),(896,621),(415,305),(1135,428),
             (924,260),(1185,655)]
if area>1:
    basins=[(ri(80,W-80),ri(80,H-80),ri(111,230),ri(72,142)) for _ in range(6*area)]
    hatches=[]
    for _ in range(90*area):
        if len(hatches)>=8*area:break
        ax,ay=ri(125,W-125),ri(110,H-110)
        if any(hypot((ax-a)/(w+80),(ay-b)/(h+42))<1 for a,b,w,h in isles):continue
        if any(hypot((ax-l['x'])/(l['rx']+76),(ay-l['y'])/(l['ry']+36))<1 for l in lakes):continue
        if any(hypot(ax-a,ay-b)<180 for a,b,sx,sy in bases):continue
        if any(hypot(ax-a,ay-b)<172 for a,b in hatches):continue
        if any(hypot(ax-o['x'],ay-o['y'])<68 for o in info['ore']):continue
        hatches.append((ax-28,ay-8))

y,x=np.mgrid[:H,:W].astype('f')
dist=np.minimum(np.minimum(x,W-x),np.minimum(y,H-y))-65
for cx,cy,a,b in isles:
    dist=np.minimum(dist,(np.hypot((x-cx)/a,(y-cy)/b)-1)*min(a,b))

def noise(a,b=None):
    s=ng.standard_normal((ceil(H/(b or a*.66)),ceil(W/a)),dtype='f')
    return np.asarray(Image.fromarray(s).resize((W,H),Image.Resampling.BICUBIC))

def norm(v):
    return np.clip(v,0,1)

def mix(a,b,t):
    return a+(b-a)*t

def ground():
    # A windswept, faulted basalt plain. Broken lines are sparse cell boundaries.
    broad=noise(127)
    drift=noise(82,22)
    lith=noise(32)
    wind=noise(24,6)
    grit=noise(4)
    dots=noise(1,1)
    off=np.stack([x+noise(28)*4+noise(5)*.8,y*1.45+noise(28)*4+noise(5)*1.1],axis=-1)
    tree=cKDTree(ng.uniform((-45,-45),(W+45,H*1.45+45),(1800*area,2)))
    d,ix=tree.query(off.reshape((-1,2)),k=2)
    sep=(d[:,1]-d[:,0]).astype('f').reshape((H,W))
    rock=ix[:,0].reshape((H,W))
    del d,ix,off
    fissures=ng.standard_normal(1800*area)[rock].astype('f')
    join=norm((1.3-sep)*1.7)
    depth=norm(noise(125)+.26-lith*.48+grit*.31)
    seam=(np.roll(join,1,axis=0)+np.roll(join,1,axis=1))*.45
    crag=(seam*11-join*17-norm(1-sep/6)*5+fissures*4)*depth
    edges=norm((46-dist)/48)
    value=(broad*3+lith*2.4+wind*1.3+drift*1.2+grit*1.35+dots*1.55+crag)
    value=np.round(value/4)*4
    # Planetary rime and wind-carved streaks around the outcrops.
    white=broad*.57+drift*.62+lith*.4+wind*.32+grit*.25+dots*.16+edges*2.4
    frost=np.floor(norm((white-.12)/3.7)*7)*.12
    color=np.stack([47+value+frost*57,63+value+frost*72,80+value+frost*93],axis=-1)
    color+=(norm((white-2.41)*3)*18)[:,:,None]
    # Shallow shelves of old sea ice show through the dust in the basins.
    water=np.zeros_like(x)
    for a,b,w,h in basins:
        window=np.s_[max(b-h,0):b+h,max(a-w,0):a+w]
        water[window]=np.maximum(water[window],1-np.hypot((x[window]-a)/w,(y[window]-b)/h))
    ice=water+.115*drift+.115*lith+.068*wind+.022*grit
    ice=np.floor(norm((ice-.18)*1.7)*6)/6
    color+=(ice*(1+seam*.31-join*.6))[:,:,None]*np.array([7,24,33])
    return Image.fromarray(np.clip(color,0,255).astype('uint8'))

world=ground()
def target(image):
    global draw
    draw=ImageDraw.Draw(image)
target(world)

def pt(x,y):
    return round(x),round(y)
def line(points,c,w=1):
    draw.line([pt(*p) for p in points],fill=c,width=w)
def poly(points,c):
    draw.polygon([pt(*p) for p in points],fill=c)
def dot(x,y,c):
    draw.point(pt(x,y),fill=c)
def el(x,y,a,b,c):
    draw.ellipse((pt(x-a,y-b),pt(x+a,y+b)),fill=c)
def rect(x,y,w,h,c):
    draw.rectangle((pt(x,y),pt(x+w-1,y+h-1)),fill=c)
def lerp(a,b,t):
    return tuple(mix(f,g,t) for f,g in zip(a,b))
def shift(a,x,y):
    return a[0]+x,a[1]+y
def color(c,delta):
    return tuple(int(min(255,max(0,f+delta))) for f in c)
def lerp_color(a,b,t):
    return tuple(round(v) for v in lerp(a,b,t))

def gravel(cx,cy,size,ice=False):
    v=ri(-9,6)
    if ice:
        base,side,cap=(21,39,62),(43,86,119),(117,164,184)
    else:
        base,side,cap=(27,38,52),(48,63,77),(81,98,113)
    if size<2.0:
        line([(cx,cy),(cx+size,cy)],color(base,v))
        dot(cx,cy-1,color(cap,v))
        return
    dx,dy=size*.8,size*.49
    el(cx+dx*.4,cy+.5,dx*1.1,dy*.75,color(base,v))
    sy=cy-dy*un(.73,1.33)
    left,top,right=(cx-dx,cy),(cx+dx*un(-.7,.2),sy),(cx+dx,cy-dy*.24)
    front=(cx+dx*.1,cy+dy*.6)
    poly([left,(cx-dx*.5,sy),top,(cx+dx*.66,sy+.4),right,front],color(side,v))
    poly([top,(cx+dx*.66,sy+.4),right,front],color(base,v))
    poly([left,(cx-dx*.55,sy),top,(cx+dx*.44,sy+dy*.21),(cx-dx*.1,cy-dy*.28)],color(cap,v))
    if size>=4:
        line([left,(cx-dx*.55,sy),top],color(cap,v+18))

for _ in range(770*area):
    cx,cy=ri(40,W-40),ri(40,H-40)
    for i in range(ri(1,10)):
        gravel(r.gauss(cx,12),r.gauss(cy,6),un(.7,2.3))
    if rnd()<.32: gravel(cx,cy,un(3,7))
for _ in range(911*area):
    cx,cy=ri(35,W-35),ri(35,H-35)
    a,b=ri(4,25),ri(1,3)
    c=world.getpixel((cx,cy))
    line([(cx-a,cy+b),(cx-a*.25,cy),(cx,cy)],color(c,ri(3,8)))
    if rnd()<.14:
        line([(cx-a*.6,cy+b+1),(cx+a*.25,cy)],color(c,ri(6,17)))

def tire(route):
    # Ruts fade away from the made road.
    pts=np.array(route)
    lengths=np.cumsum([0]+[hypot((b-a)[0],(b-a)[1]/.7) for a,b in zip(pts,pts[1:])])
    def curve(t):
        return np.interp(t,lengths,pts[:,0]),np.interp(t,lengths,pts[:,1])
    for t in np.arange(0,lengths[-1],4.0):
        cx,cy=curve(t)
        px,py=curve(t+2)
        angle=np.arctan2((py-cy)/.7,px-cx)
        dx,dy=cos(angle),sin(angle)
        def p(u,v):
            return cx+u*dx-v*dy,cy+.7*(u*dy+v*dx)
        alpha=1-.85*t/lengths[-1]
        for side in [-1,1]:
            if rnd()>alpha+.12:continue
            inner,outer=side*8,side*13
            c=world.getpixel(pt(cx,cy))
            line([p(1,inner),p(-.6,outer)],color(c,-19*alpha))
            line([p(2,inner),p(.4,outer)],color(c,8*alpha))
            line([p(2,outer+side),p(5,outer+side)],color(c,-9*alpha))

if area>1:
    # Spokes radiate out of each base. Wheel marks disappear under the cliffs.
    for bx,by,sx,sy in bases:
        for route in [[(110,-18),(141,17),(183,25),(212,10),(266,-49),(292,-63),(380,-60),(475,-89)],
                      [(43,44),(90,38),(117,3),(132,-6),(174,-9),(222,-13),(298,-37)],
                      [(-18,-34),(-41,-74),(-35,-105),(62,-166),(177,-178),(253,-216)]]:
            tire([(bx+sx*dx,by+sy*dy) for dx,dy in route])
    for ax,ay in hatches[::2]:
        dx=1 if ax<W//2 else -1
        pts=[(ax,ay),(ax+dx*67,ay+21),(ax+dx*87,ay+25),(ax+dx*173,ay+4),(ax+dx*225,ay+4)]
        tire(pts)
elif three:
    for route in [[(389,723),(419,753),(456,762),(471,756),(542,681),(590,627),(663,560)],
                  [(306,779),(384,811),(521,814),(631,774),(700,737),(800,714)],
                  [(256,718),(242,661),(242,616),(266,590),(323,539),(356,492),(364,394)],
                  [(811,211),(752,282),(696,315),(664,365),(643,445),(643,515)]]:
        tire(route)
        tire([(W-a,b) for a,b in route])
    tire([(914,260),(924,308),(949,343),(975,402),(979,498)])
else:
    for route in [[(382,672),(423,705),(449,711),(473,702),(533,647),(565,624),(595,613),(677,601),(743,620)],
                  [(320,719),(347,723),(392,743),(402,756),(416,797),(427,815),(504,880)],
                  [(256,658),(243,630),(242,601),(266,571),(349,524),(457,489),(482,477)],
                  [(701,455),(698,398),(726,362),(803,340),(925,340),(994,322)]]:
        tire(route)
        tire([(W-a,H-b) for a,b in route])

# Recessed inspection hatches & power ducts left by the miners.
def panel(x,y,w,h):
    rect(x-2,y-2,w+4,h+4,'#26303f')
    rect(x-1,y-1,w+2,h+2,'#71818b')
    rect(x-1,y-1,w+1,h+1,'#475363')
    rect(x,y,w,h,'#1c2734')
    for i in range(x+1,x+w-1,3):
        rect(i+1,y,1,h,'#354353')
        rect(i,y,1,h-1,'#586875')
    if w>24: rect(x+w//2,y,2,h,'#202a36')
    for i in (x-2,x+w+1):
        for j in (y-2,y+h+1): dot(i,j,'#88979a')

for i,(cx,cy) in enumerate(hatches):
    panel(cx,cy,33,9)
    if i%3==0:
        panel(cx,cy+15,15,7)
        rect(cx+21,cy+15,13,7,'#2a3542')
        rect(cx+21,cy+15,12,5,'#616a6c')
    elif i%3==1:
        panel(cx+20,cy-13,13,7)
        panel(cx+39,cy-13,13,21)
    else:
        panel(cx,cy+15,33,9)
        panel(cx+39,cy,33,9)
        panel(cx+39,cy+15,33,9)
    for i in range(17):
        gravel(r.gauss(cx+ch([4,30]),6),r.gauss(cy+ch([0,19]),4),un(.6,3.6))

def octagon(cx,cy,w,h,k):
    return [(cx-w+k,cy-h),(cx+w-k,cy-h),(cx+w,cy-h+k*.7),(cx+w,cy+h-k*.7),
            (cx+w-k,cy+h),(cx-w+k,cy+h),(cx-w,cy+h-k*.7),(cx-w,cy-h+k*.7)]
def stripes(x,y,n):
    rect(x,y,n*7+3,5,'#212932')
    for i in range(n):
        a=x+i*7
        poly([(a,y+4),(a+3,y),(a+6,y),(a+3,y+4)],'#bc8c47')

def inset(cx,cy,w,h,k):
    # Steel pavement. Use local coordinates for clipped bevels and seams.
    start=(cx-w,cy-h)
    tile=Image.new('RGB',(2*w+1,2*h+1),'#354456')
    target(tile)
    for j in range(0,h*2+8,14):
        for i in range(-10*((j//14)%2),w*2+11,20):
            v=ri(-6,5)
            rect(i,j,20,14,'#25313f')
            rect(i+1,j+1,19,13,color((74,90,107),v))
            rect(i+2,j+2,18,12,color((55,69,84),v))
            dot(i+3,j+3,'#212b36')
            dot(i+18,j+12,'#212b36')
            if rnd()<.17:
                line([(i+6,j+11),(i+16,j+11)],'#526371')
    draw.ellipse((w-26,h-17,w+26,h+17),outline='#899190')
    draw.ellipse((w-29,h-19,w+29,h+19),outline='#b48d4f')
    mask=Image.new('L',tile.size,0)
    target(mask)
    poly(octagon(w,h,w,h,k),255)
    world.paste(tile,start,mask)
    target(world)

def pad(cx,cy,w,h,k):
    def shape(d,z=0):
        return octagon(cx,cy+z,w-d,h-d*.7,k-d*.35)
    poly(shape(-1,3),'#1b2734')
    poly(shape(0,2),'#152131')
    poly(shape(0),'#73828c')
    poly(shape(1),'#435364')
    poly(shape(5),'#222c37')
    poly(shape(7),'#77828a')
    inset(cx,cy,w-8,h-6,k-3)
    inner,outer=shape(12),shape(7)
    for i in range(8):
        p,q=outer[i-1],outer[i]
        a,b=inner[i-1],inner[i]
        v=ri(-4,5)
        n=3 if i in [1,5] else 2
        for j in range(n):
            lo,hi=j/n,(j+1)/n
            pp,qq,aa,bb=lerp(p,q,lo),lerp(p,q,hi),lerp(a,b,lo),lerp(a,b,hi)
            poly([pp,qq,bb,aa],color((72,86,97),v))
            line([pp,qq],'#78828a')
            line([pp,aa],'#253041')
            line([aa,bb],'#808b8f')
            for t in [.12,.86]:
                mid=lerp(lerp(pp,aa,.46),lerp(qq,bb,.46),t)
                dot(*mid,'#162332')
                dot(*shift(mid,0,1),'#abb8bb')
    for i in (-1,1):
        for j in (-1,1):
            x,y=cx+i*(w-k-6),cy+j*(h-3)
            line([(x,y),(x-i*5,y)],'#222934',3)
            line([(x-i,y),(x-i*4,y)],'#f2943a')
            line([(x-i*2,y),(x-i*3,y)],'#fff1aa')
            x,y=cx+i*(w-3),cy+j*(h-.7*k-4)
            line([(x,y),(x,y-j*4)],'#162535',3)
            line([(x,y),(x,y-j*3)],'#efa852')
        stripes(cx-15,cy+i*(h-7)-2,4)
        for j in [-1,1]:
            panel(cx+i*(w-9)-3,cy+j*9-3,6,7)
        line([(cx+i*(w-14),cy-7),(cx+i*(w-14),cy+7)],'#899190')
        line([(cx+i*(w-15),cy-7),(cx+i*(w-15),cy+7)],'#9b7846')
        for j in [-1,1]:
            x,y=cx+i*(w-k-4),cy+j*(h-12)
            line([(x,y),(x-i*10,y)],'#b1b5a5')
            line([(x,y),(x+i*6,y-j*4)],'#b1b5a5')
    for _ in range(w*3):
        dx,dy=ri(-w,w),ri(-h,h)
        if abs(dx)+1.42*abs(dy)>w+1.42*h-k: continue
        x,y=cx+dx,cy+dy
        dot(x,y,color(world.getpixel((x,y)),ri(-20,15)))

def base(cx,cy,sx,sy):
    slope=sx*sy
    # Reinforced cables to the turret and the power station.
    for route in [[(36,-34),(36,-68),(72,-92),(72,-115)],
                  [(-7,36),(-7,83)]]:
        pts=[(cx+sx*u,cy+sy*v) for u,v in route]
        for z,w,c in [(1,9,'#1c2835'),(0,8,'#536477'),(0,6,'#162332'),
                      (0,4,'#2e3437'),(0,2,'#5f5842')]:
            line([shift(a,0,z) for a in pts],c,w)
        for a,b in zip(pts,pts[1:]):
            n=round(hypot(*np.subtract(a,b))/11)
            for j in range(n):
                x,y=lerp(a,b,j/n)
                if a[0]!=b[0] and j:
                    line([(x-3*slope,y-4),(x+3*slope,y+4)],'#12202c',4)
                    line([(x-3*slope,y-4),(x+3*slope,y+4)],'#465567',2)
                    line([(x-2*slope,y-4),(x+4*slope,y+4)],'#6d7a85')
                    line([(x-slope,y-1),(x+slope,y+1)],'#9b7d45')
                    continue
                rect(x-5,y-2,10,6,'#1e2b36')
                rect(x-4,y-2,8,4,'#637183')
                rect(x-4,y-1,8,3,'#364558')
                line([(x-2,y),(x+1,y)],'#9b7d45')
        x,y=pts[-1]
        for d,c in [(0,'#192335'),(1,'#738495'),(2,'#3a4b60'),(5,'#233146')]:
            poly(octagon(x,y,29-d,19-d*.7,11),c)
        for j in [-1,1]:
            line([(x+26*j,y-3),(x+26*j,y+3)],'#ac8f50')
            line([(x-5,y+17*j),(x+5,y+17*j)],'#988258')
    x,y=cx+113*sx,cy-47*sy
    a,b=((cx,cy),(x,y)) if sx==1 else ((x,y),(cx,cy))
    for offset,c,w in [(2,'#1b2433',28),(0,'#788690',27),(0,'#3f5061',25),(0,'#212f3a',19),(0,'#52616d',16)]:
        line([shift(a,0,offset),shift(b,0,offset)],c,w)
    for i in range(19):
        p=lerp(a,b,i/19)
        line([shift(p,-4*slope,-8),shift(p,4*slope,8)],'#213040')
        line([shift(p,1-4*slope,-8),shift(p,1+4*slope,8)],'#737f86')
    # Worn markings in the loading bay.
    for z in [5,10]:
        for t in [-1,1]:
            for i in range(12):
                u,v=x+t*i,y+40+z-.4*i
                c=world.getpixel(pt(u,v))
                line([(u,v),(u,v+1)],color(c,ri(20,54)))
    for t in [-1,1]:
        for i in range(24):
            u,v=x+t*21,y+35+i
            if rnd()<.22: continue
            c=world.getpixel(pt(u,v))
            for j in range(2):
                dot(u+j,v,lerp_color(c,(172,139,81),un(.22,.78)))
    pad(cx,cy,71,46,26)
    pad(x,y,54,35,20)
    for i in [-1,1]:
        panel(cx+i*26-6,cy+sy*45,13,5)

for location in bases:
    base(*location)

# Shadow occlusion in the hollows and the backlit blue ice below each ridge.
interior=dist+noise(16)*3+noise(4)*1.2
shadow=np.roll(interior,9,axis=0)
shadow=np.roll(shadow,11,axis=1)
rgba=np.array(world).astype('f')
rgba=mix(rgba,np.array([17,33,53]),.6*norm((4-shadow)/10)[...,None])
rgba=mix(rgba,np.array([12,25,48]),norm((6-interior)/15)[...,None])
water=noise(49,8)*6+noise(12,4)*4+noise(3)*2
water=np.round(water/4)*4
trench=np.stack([22+.45*water,54+water,84+water],axis=-1)
rgba=mix(rgba,trench,norm((-4-interior)/5)[...,None])
world=Image.fromarray(rgba.astype('uint8'))
target(world)
for _ in range(31000*area):
    a,b=ri(1,W-1),ri(1,H-1)
    d=dist[b,a]
    if -4<d<13 and rnd()<.48-d*.021:
        gravel(a,b,un(1,5.5),rnd()<.73)
    elif 12<d<25 and rnd()<.08:
        gravel(a,b,un(1,2.5),True)

def chunk(cx,cy,rad,h,kind):
    # A calving ice slab with sunlit ledges on the western face.
    k=rad*un(.34,.58)
    dx=h*un(.06,.49)
    tip=un(-.82,.82)
    lean=un(-.58,.58)
    narrow=un(.52,.98) if kind!='peak' else un(.19,.53)
    seed=ri(-12,8)
    ice=kind!='rock'
    heights=[(-1,0),(-.6,-.74),(.18,-1),(.78,-.63),(1,.29),(.45,.88),(-.45,1)]
    offsets=[(u+un(-.13,.13),v+un(-.15,.15)) for u,v in heights]
    bot=[(cx+u*rad,cy+v*k) for u,v in offsets]
    def lid(u,v):
        return cx+dx+u*rad*narrow,cy-h+v*k*narrow+lean*u*k*.82+v*tip*k*.36
    top=[lid(u,v) for u,v in offsets]
    poly([top[0],top[1],top[2],top[3],top[4],bot[4],bot[5],bot[6],bot[0]],'#0f1b31')
    # Broad faces, smaller triangular fractures, glints and deep foot shadows.
    for i,j,lit in [(3,4,0),(4,5,1),(5,6,2),(6,0,3)]:
        a,b,c,d=top[i],top[j],bot[j],bot[i]
        lum=seed+ri(-11,11)
        shade=[(16,35,62),(21,52,86),(27,81,122),(55,123,162)][lit]
        if not ice:
            shade=[(18,29,44),(30,46,66),(43,63,85),(64,87,106)][lit]
        face=color(shade,lum)
        poly([a,b,c,d],face)
        e=lerp(d,c,un(.25,.75))
        g=lerp(b,c,un(.22,.76))
        z=lerp(a,d,un(.2,.8))
        poly([a,b,e],color(face,ri(8,26)))
        poly([d,z,g,c,e],color(face,-ri(4,11)))
        poly([c,e,b],color(face,ri(-8,5)))
        line([a,d],color(face,18 if lit>1 else -6))
        if h>10:
            if ice:
                poly([a,b,g],color(face,ri(29,43)))
                if lit>=2:
                    poly([z,e,d],color(face,-ri(13,22)))
                    line([a,z],color(face,60))
            for _ in range(int(rad*.14)):
                u=rnd()
                f,g=lerp(a,b,u),lerp(d,c,u)
                start=un(.08,.72)
                line([lerp(f,g,start),lerp(f,g,start+un(.08,.27))],color(face,ri(3,32)))
        # A pale shelf breaks up the larger faces.
        if h>25 and rnd()<.67:
            t=un(.35,.77)
            p,q=lerp(a,d,t),lerp(b,c,t+un(-.18,.18))
            e,f=lerp(p,q,.1),lerp(p,q,.78)
            line([e,shift(f,1,0)],color(face,-16),2)
            line([e,shift(f,0,-1)],color(face,38 if ice else 16))
        if ice:
            for _ in range(int(rad*.23)):
                u=rnd()
                f,g=lerp(a,b,u),lerp(d,c,u)
                e=lerp(f,g,un(.03,.31))
                line([f,e],color(face,ri(48,117)))
            if h>18 and rnd()<.62:
                for _ in range(ri(2,4)):
                    p=lerp(a,b,rnd())
                    n=ri(3,max(4,int(h*.43)))
                    line([p,shift(p,-1,n)],color((101,161,187),seed))
                    line([p,shift(p,0,n*.55)],color((173,211,223),seed))
    cap=(120,170,190) if ice else (76,108,129)
    poly(top,color(cap,seed))
    mid=lid(tip*.5,lean*.42)
    face=[0,14,30,17,-14,-29,-9]
    for i in range(7):
        a,b=top[i-1],top[i]
        poly([a,b,mid],color(cap,face[i]+seed))
    if ice:
        shine=color((184,218,228),seed)
        a,b=top[0],top[1]
        poly([a,b,top[2],top[3],mid,lerp(a,mid,.48)],shine)
        line([a,b,top[2]],color(shine,21))
        line([top[5],top[6],a],color(shine,7))
        if rad>15:
            a,b=top[ri(4,6)],top[ri(1,2)]
            mid=shift(lerp(a,b,.29),rad*.14,0)
            v=lerp(a,b,.47)
            line([a,mid,v,lerp(a,b,.82)],color(cap,-49))
            line([shift(a,1,0),shift(mid,1,0)],color(shine,8))
            if rnd()<.65:line([v,shift(v,-rad*.26,-1)],color(cap,-34))
        for _ in range(int(rad*.23)):
            a,b=lid(un(-.59,.5),un(-.5,.38))
            line([(a,b),(a+un(1,rad*.19),b)],color(shine,ri(-33,12)))
    else:
        line([top[6],top[0],top[1]],color(cap,40))

chunks=[]
def plan(a,b,rad,h,kind='ice'):
    chunks.append((a,b,rad,h,kind))

# Calving fronts have long, low ledges and occasional thrust-up masses.
for cx,cy,a,b in isles:
    for t in np.arange(0,2*pi,32/max(a,b)):
        rad=un(16,33)
        X,Y=cx+cos(t)*(a-rad*.7),cy+sin(t)*(b-rad*.25)
        plan(X,Y,rad,un(14,32),ch(['ice','ice','rock']))
    for i in range(round(a*b/600)):
        t,u=un(0,2*pi),rnd()**.5
        rad=un(24,49)
        X,Y=cx+cos(t)*u*(a-rad*.75),cy+sin(t)*u*(b-rad*.54)
        h=un(30,56)*(1.3-u*.61)
        plan(X,Y,rad,h,ch(['ice','ice','peak']))
    for i in range(round(a/51)):
        plan(cx+un(-a*.51,a*.51),cy+un(-b*.28,b*.29),un(23,36),un(46,68),'peak')
for j in range(2):
    for a in range(-12,W+65,29):
        rad=un(21,48)
        plan(a,un(32,52) if not j else H-un(6,21),rad,un(16,38),ch(['ice','ice','peak','rock']))
    for b in range(-12,H+65,20):
        rad=un(22,43)
        plan(un(16,40) if not j else W-un(19,36),b,rad,un(24,56),ch(['ice','ice','peak','rock']))
for i in range(16000*area):
    a,b=ri(1,W-1),ri(1,H-1)
    if -13<dist[b,a]<-2 and rnd()<.45:
        plan(a,b,un(6,18),un(6,17),ch(['rock','rock','ice']))
state=r.getstate()
for a in range(-8,W+45,31):
    chunk(a,ri(8,21),ri(21,39),ri(16,41),ch(['ice','rock']))
r.setstate(state)
for entry in sorted(chunks,key=lambda v:v[1]+v[2]*.45):
    chunk(*entry)


def water_groups():
    # Overlapping ellipses describe a single bay with a continuous shoreline.
    pending=lakes.copy()
    while pending:
        group=[pending.pop()]
        for a in group:
            for b in pending.copy():
                if a['kind']!=b['kind']:continue
                if (abs(a['x']-b['x'])<a['rx']+b['rx']+55 and
                    abs(a['y']-b['y'])<a['ry']+b['ry']+45):
                    group.append(b)
                    pending.remove(b)
        yield group


def shade(scale,colors):
    parts=[np.interp(scale,[k for k,v in colors],[v[i] for k,v in colors]) for i in range(3)]
    return np.stack(parts,axis=-1).astype('f')


def floe(ax,ay,w):
    # A free-floating plate of blue ice with a fractured edge and a white cap.
    h=w*un(.42,.67)
    n=ri(5,8)
    rot=un(0,2*pi)
    top=[(ax+w*un(.55,1.1)*cos(rot+i*2*pi/n),ay+h*un(.72,1.18)*sin(rot+i*2*pi/n)) for i in range(n)]
    for d,c in [(4,'#075376'),(2,'#14849f'),(1,'#5ebdce')]:
        poly([shift(p,0,d) for p in top],c)
    light=ri(-26,18)
    poly(top,color((152,215,226),light))
    for i in range(n):
        left,right=top[i-1],top[i]
        if left[0]<right[0]:
            poly([left,right,lerp(lerp(left,right,.4),(ax,ay),.8)],color((194,233,243),light))
            line([left,right],color((253,255,255),light))
        else:
            line([left,right],color((85,177,198),light))
    if w>9:
        p=ch(top)
        line([p,lerp(p,(ax,ay),.62),shift(lerp(p,(ax,ay),.64),2,0)],'#639fb8')
    line([(ax-.5*w,ay+h+3),(ax+.2*w,ay+h+3)],'#6dbcd4')


def magma_crag(ax,ay,w):
    # Small faceted basalt teeth silhouetted against the molten interior.
    h=un(.38,.88)*w
    upper=un(-.53,.1)*w
    a,b,c=(ax-w,ay),(ax+upper,ay-h),(ax+w,ay)
    d,e=(ax+.27*w,ay+.34*w),(ax-.15*w,ay-h*.32)
    shade=ri(-13,9)
    poly([a,b,c,d],color((21,19,29),shade))
    poly([a,lerp(a,b,.6),b,e],color((95,62,64),shade))
    poly([a,e,d],color((53,37,47),shade))
    poly([b,c,e],color((38,33,44),shade))
    line([a,d,c],color((237,81,32),shade))
    line([a,b],color((151,111,102),shade))
    if w>6:line([d,e],color((172,64,43),shade))


def paint_lake(group):
    lava=group[0]['kind']=='lava'
    l=max(0,int(min(q['x']-q['rx'] for q in group)-42))
    t=max(0,int(min(q['y']-q['ry'] for q in group)-36))
    w=min(W,ceil(max(q['x']+q['rx'] for q in group)+42))-l
    h=min(H,ceil(max(q['y']+q['ry'] for q in group)+36))-t
    Y,X=np.mgrid[:h,:w].astype('f')
    def patch(a,b=None):
        arr=ng.standard_normal((ceil(h/(b or a*.66)),ceil(w/a)),dtype='f')
        return np.asarray(Image.fromarray(arr).resize((w,h),Image.Resampling.BICUBIC))
    def blend(arr,paint,alpha):
        return mix(arr,np.asarray(paint,dtype='f'),norm(alpha)[...,None])
    # Edge displacement is bounded by half a navigation cell. Ground units
    # stay outside this even where the coastline breaks into small coves.
    d=np.full_like(X,1000)
    for q in group:
        a,b=q['rx'],q['ry']
        u,v=(X+l-q['x'])/a,(Y+t-q['y'])/b
        radius=np.hypot(u,v)
        spacing=radius/np.maximum(.001,np.hypot(u/a,v/b))
        s=(radius-1)*np.maximum(min(a,b),spacing)
        d=np.minimum(s,d)-norm(1-np.abs(s-d)/17)**2*4.25
    jag=patch(38)*4.1+patch(17)*2.2+patch(6)*1.15+patch(2)*.68
    edge=d+np.clip(np.round(jag),-7,7)
    grit=patch(3)
    spot=patch(18)
    tiles=patch(8)
    flecks=patch(1,1)
    terrain=np.asarray(world.crop((l,t,l+w,t+h)),dtype='f')
    if lava:
        # Bent Voronoi seams define cooling plates. There are two scales of
        # fractures and broad channels of young magma flowing between them.
        U=X+5.4*patch(37)+1.1*patch(8)+.41*grit
        V=Y*1.54+6.6*patch(44)+1.5*patch(9)+.38*flecks
        seeds=ng.uniform((-20,-32),(w+20,1.54*h+32),(max(12,w*h//297),2))
        delta,index=cKDTree(seeds).query(np.stack([U,V],axis=2),k=2)
        rift=(delta[...,1]-delta[...,0]).astype('f')
        plate_temp=ng.uniform(-.22,.16,len(seeds))[index[...,0]].astype('f')
        heat=.43+patch(44)*.17+spot*.13+tiles*.046+grit*.034+flecks*.016
        heat+=plate_temp*norm(rift/5)+.27*norm(1-rift/5)+.21*norm(1-rift/1.8)
        heat+=.055*np.sin(.43*V+.28*U)
        heat+=.12*norm(1+edge/11)
        heat-=.18*norm(1+edge/4)
        heat=np.round(heat*18)/18
        glint=norm(.6+spot*.23)
        molten=shade(heat,[(-.1,(28,19,34)),(.16,(47,26,41)),(.29,(80,28,36)),
                            (.40,(146,32,26)),(.55,(207,46,16)),(.68,(251,81,13)),
                            (.84,(255,154,29)),(.97,(255,213,75)),(1.25,(255,246,188))])
        # Scorched apron, warm bounce light, and hairline vents.
        burn=norm(1-(edge+tiles*2+grit)/35)**.92
        terrain=blend(terrain,(57,30,35),burn*.9)
        terrain+=((norm(1-edge/46)**2.18)*glint)[...,None]*np.array([156,39,7],dtype='f')
        fault=norm((1.28-rift)*2)*norm((29-edge+spot*2.2)/12)
        terrain=blend(terrain,(255,112,32),fault*.7)
        lip=np.floor((tiles*3.5+grit*2+spot*4+flecks)*.25)*4
        cliff=np.stack([59+lip,36+lip*.68,45+lip*.72],axis=-1)
        cliff+=norm((5-edge)/6)[...,None]*glint[...,None]*np.array([85,14,0])
        terrain=blend(terrain,cliff,norm((7-edge)/1.7+grit*.52))
        terrain=blend(terrain,(255,119,20),norm((1.1-edge)*1.2)*glint)
        terrain=blend(terrain,molten,(edge<0).astype('f'))
        high_bank=norm((np.roll(edge,5,axis=0)+3)*.94)*norm(-edge)
        terrain=blend(terrain,cliff*.7,high_bank*.88)
    else:
        # Horizontal capillary waves with faceted reflections from the ice.
        swell=patch(33,6)
        chop=patch(13,2.6)
        shiver=patch(6,1.4)
        wave=swell*.055+chop*.064+shiver*.033+grit*.012+spot*.026
        shelf=norm(1+(d+spot*3)/39)
        value=.21+wave+.13*patch(53)+shelf*.46+norm(1+edge/9)*.25
        value=np.floor(value*17)/17
        lake=shade(value,[(-.32,(6,37,70)),(.02,(4,59,94)),(.27,(7,91,126)),
                          (.52,(13,132,159)),(.73,(40,174,193)),(.96,(105,206,214)),
                          (1.21,(181,243,242))])
        # Contours of reflected light and narrow strips of foam.
        ring=norm(1.15-np.abs(edge+9+swell*1.6+grit*.35)*.86)*norm(.27+chop*.3)
        glints=norm((shiver*.67+chop*.87+swell*.3-1.48)*2.3)
        lake=blend(lake,(174,245,247),np.maximum(glints*.63,ring))
        foam=(edge>-2.5-grit)*(edge<=0)
        lake=blend(lake,(196,253,255),foam*norm(.7+flecks*.16))
        # Cut an ice shelf on the far side of the lake.
        dust=norm(1-(edge+grit*2.5+tiles*2)/17)
        terrain=blend(terrain,(137,185,201),dust**1.6*.7)
        bevel=norm(1-(edge+grit+spot)/6)
        terrain=blend(terrain,(188,232,239),bevel)
        cliff=np.stack([36+grit*7,95+tiles*12+grit*10,130+tiles*8+grit*10],axis=-1)
        far_edge=np.roll(edge,6,axis=0)
        terrain=blend(terrain,lake,(edge<0).astype('f'))
        terrain=blend(terrain,cliff,norm((far_edge+1)*.83)*norm(-edge))
        terrain=blend(terrain,(7,44,80),norm((far_edge+6)/7)*norm(-far_edge)*.68)
    world.paste(Image.fromarray(np.clip(terrain,0,255).astype('uint8')),(l,t))
    for _ in range(w*h//78):
        u,v=ri(4,w-5),ri(4,h-5)
        D=edge[v,u]
        xx,yy=l+u,t+v
        if -3<D<9:
            if lava:magma_crag(xx,yy,un(1.5,7.4))
            elif rnd()<.8:gravel(xx,yy,un(2,7.7),True)
        elif D<-10:
            if lava:
                if rnd()<.04:magma_crag(xx,yy,un(2,6.3))
                elif rnd()<.3:line([(xx,yy),(xx+ri(1,3),yy)],ch(['#ff743a','#fbad4b','#ffce5b']))
            else:
                if rnd()<.035:
                    floe(xx,yy,un(3,min(12,-D*.7)))
                elif rnd()<.38:
                    line([(xx,yy),(xx+ri(1,5),yy)],ch(['#50a6c6','#458ead','#69bdd4']))
    if lava:
        # A few exposed spurs on the shadowed side of the caldera.
        for q in group:
            for _ in range(5):
                phi=un(pi,2*pi)
                magma_crag(q['x']+q['rx']*cos(phi),q['y']+q['ry']*sin(phi),un(6,16))
    else:
        for q in group:
            for _ in range(4):
                phi=un(pi,2*pi)
                cx,cy=q['x']+q['rx']*cos(phi),q['y']+q['ry']*sin(phi)
                chunk(cx,cy,un(6,15),un(6,14),'ice')

for group in water_groups():
    paint_lake(group)

filename=out/f'zone{args.players}x{args.area}.webp'
world.save(filename,quality=89,method=4)
print(f'{filename.name}  {W}×{H}  {filename.stat().st_size/1048576:.2f} MiB',flush=True)
