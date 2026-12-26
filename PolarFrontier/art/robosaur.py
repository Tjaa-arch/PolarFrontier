"""Build the Union's heavy biped field mechanic. Run python3 -B art/robosaur.py.

The eight views use the same articulated solid model. A small depth buffer
keeps tail armour, knee pistons and jaws correctly occluded in every heading.
"""
from math import pi, cos, sin
import numpy as np
from PIL import Image, ImageColor, ImageFilter
from hires import SCALE
from sprites import ART, K, steel, iron, brass
import sprites

SIZE=56
WIDTH=SIZE*SCALE
STEEL=steel
METAL=iron
GLOW=['#075051','#087f71','#0ac998','#14e3ac','#5fffc6','#a4ffe1','#eaffef']
SEAM=['#060d1b','#091224','#101d31','#1b293a','#283e56','#45617b','#91adc2']


def face(col,*points):
    for i in range(1,len(points)-1):
        parts.append(((points[0],points[i],points[i+1]),col))


def shell(p,*sections):
    """Tapered armoured stamping along the fore-aft axis with a bevelled rim."""
    last=None
    for x,y,z,width,height in sections:
        ring=[(x,y+u*width,z+v*height) for u,v in [
            (-.67,1),(.67,1),(1,.51),(1,-.56),(.69,-1),
            (-.69,-1),(-1,-.56),(-1,.51)]]
        if last is None:face(p[2],*ring)
        else:
            for j,light in enumerate((4,6,2,1,0,1,2,5)):
                k=(j+1)%len(ring)
                face(p[light],last[j],last[k],ring[k],ring[j])
        last=ring
    face(p[3],*ring)


def box(p,x,y,z,w,d,h):
    shell(p,(x-w/2,y,z,d/2,h/2),(x+w/2,y,z,d/2,h/2))


def bar(p,a,b,r,t=None,n=8):
    """Axle, hose, spring housing, hydraulic pushrod, or conical tooth."""
    a,b=np.array(a),np.array(b)
    u=b-a
    u=u/np.linalg.norm(u)
    y=np.array([0,1,0]) if abs(u[1])<.8 else np.array([1,0,0])
    v=np.cross(u,y)
    v=v/np.linalg.norm(v)
    w=np.cross(u,v)
    t=r if t is None else t
    loop=[v*cos(2*pi*i/n)+w*sin(2*pi*i/n) for i in range(n)]
    a_ring=[a+r*m for m in loop]
    b_ring=[b+t*m for m in loop]
    face(p[2],*a_ring)
    face(p[4],*b_ring)
    for i in range(n):
        l=(loop[i]+loop[i-1])*.5
        idx=int(np.clip(round(2+3*l[2]-.82*l[0]),0,6))
        face(p[idx],a_ring[i],b_ring[i],b_ring[i-1],a_ring[i-1])


def fin(x,z,length,height):
    # Ion heat sinks shed excess heat from the field welder.
    p=(x-length*.52,0,z+height)
    a,b=(x-length*.42,0,z),(x+length*.58,0,z)
    for d in (-1,1):
        m=(x,d*1.04,z+.68)
        v=(x-length*.17,d*.56,z+height*.58)
        face(team[1],a,p,v,m)
        face(team[3],b,m,v,p)
        face(team[6],b,v,p)
        face(lamp[2],a,(x-length*.39,d*.23,z+height*.67),p)
        bar([lamp[3]]*7,p,(x-length*.22,d*.42,z+.61*height),.27,.14,4)


def tail():
    route=[(-21.5,-3.1,7,.25),(-19,-2.7,5.9,.94),(-16,-1.8,5.85,1.44),
           (-13,-1,6.5,1.98),(-10,-.3,8,2.43),(-7,0,10,3.1),(-3,0,11.8,4.3)]
    for i,(a,b) in enumerate(zip(route,route[1:])):
        x,y,z,r=a
        X,Y,Z,R=b
        bar(SEAM,a[:3],b[:3],r*.92,R*.96)
        shell(team if i%3!=1 else STEEL,
              (x+.13,y,z,r,r),(X-.49,Y,Z,R,R),
              (X-.26,Y,Z,R*.88,R*.72))
        if i>=2:
            bar(team,(x,y,z+r*.87),(x-1.6,y,z+r+2.2),1.05,.04,5)
    bar([lamp[min(i,4)] for i in range(7)],route[0][:3],(-20.15,-2.8,6.55),.2,.64)


def hip(d):
    step=1.55*d
    y=6*d
    # Knee hinges and the folded lower strut.
    bar(SEAM,(-5,3*d,12),(-3,8*d,12),3.5)
    bar(iron,(-4,y,11),(step+1,y*1.17,6.6),3.7,2.52)
    bar(team,(-3.5,7*d,12),(step+1,7*d,6.8),3.48,2.23)
    bar(METAL,(step+1,7*d,6.45),(step-4.8,7.2*d,2.5),1.9,1.6)
    bar(brass,(step+.3,8.5*d,6.61),(step-4.59,8.5*d,3.4),.65,.51)
    bar(STEEL,(step+.2,8.5*d,6.65),(step-2.4,8.5*d,5.03),.83,.75)
    bar(SEAM,(step+.65,5*d,6.6),(step+.65,9*d,6.6),2.69)
    bar(STEEL,(step+.65,8.7*d,6.6),(step+.65,9.55*d,6.6),1.98)
    bar(iron,(step+.65,9.53*d,6.6),(step+.65,9.8*d,6.6),.94)
    # Boxy heel and three armoured toes per foot.
    bar(steel,(step-4.6,7.3*d,3.15),(step-3.3,7.3*d,1.6),1.63)
    box(team,step-2.36,7.25*d,1.66,4.7,5.6,2.35)
    for j in (-1,0,1):
        a=step-.77
        b=a+4.8-abs(j)*1.08
        shell(steel,(a,7.3*d+j*1.7,1.5,.8,1.1),
              (b-1.8,7.3*d+j*2.15,1.27,.92,1.06),
              (b,7.3*d+j*2.4,.29,.27,.17))
    # White field-service emblem on a protected sea-green lamp.
    bar(SEAM,(-3.78,6*d,11.5),(-3.78,9.5*d,11.5),3.65)
    bar(team,(-3.78,9.35*d,11.5),(-3.78,9.93*d,11.5),3.2)
    bar(GLOW,(-3.78,9.93*d,11.5),(-3.78,10.1*d,11.5),2.3)
    for w,h in ((3.54,1.2),(1.3,3.63)):
        box([GLOW[6]]*7,-3.78,10.19*d,11.5,w,.33,h)


def manipulator(d):
    # Heavy clevis shoulders, extending welding lance and opposed gripper tips.
    a,b,c=(2.8,5.3*d,15.4),(5.45,9.6*d,10.5),(10.62,10.9*d,9.6)
    bar(METAL,a,b,2.59,1.55)
    bar(team,a,(4.8,8.7*d,12),2.78,2.12)
    bar(steel,(b[0],7.9*d,b[2]),(b[0],11.02*d,b[2]),1.86)
    bar(team,(b[0],11.02*d,b[2]),(b[0],11.4*d,b[2]),1.13)
    bar(iron,b,c,1.65,1.24)
    bar(brass,(6,9.67*d,10.4),(9.52,10.5*d,9.72),1.75,1.55)
    for x in (7,8.6):
        bar(METAL,(x,10.3*d,10.12),(x+.41,10.3*d,10.12),1.83)
    for j in (-1,1):
        u=(12.65,10.9*d+j*1.8,9.3)
        bar(STEEL,c,u,.84,.55)
        bar(STEEL,u,(14.8,10.9*d+j*.81,9.2),.69,.15)
    bar(GLOW,c,(13.37,10.9*d,9.6),.93,.46)


def torso():
    shell(iron,(-10,0,10,2,2.4),(-5,0,12,5.9,4.7),(1,0,13,5.3,5.2),(6,0,15,4,4))
    shell(team,(-8.4,0,14,3.9,2.2),(-4,0,14.4,5.5,3.1),(2,0,15,5.4,3.5),(4.5,0,16,3.9,2.2))
    for d in (-1,1):
        shell(steel,(-8,3.5*d,12,1.2,1.44),(-2,5.31*d,14,1.33,2),(3,4.32*d,15.1,1.2,2.43))
        for x in (-4.9,-2.8,-.7):
            bar(iron,(x,6.52*d,13.5),(x-.87,5.42*d,16.57),.52)
        box(team,2.73,5.13*d,15.4,4.31,3.59,4.8)
        box(GLOW,2.73,5.13*d,17.91,2.5,2.07,.3)
    for x,z,span,h in [(-7.7,15,2.9,4.5),(-4.7,17,3.2,5.36),(-1.2,17.4,3.4,6),(2.6,18,3.3,6.42)]:
        fin(x,z,span,h)
    # The angled neck is protected by three overlapping collars.
    bar(SEAM,(3,0,14.3),(10.2,0,22),4.15,2.87)
    for i in range(3):
        x=3.55+i*1.91
        z=15.48+i*1.74
        bar(team if i!=1 else steel,(x,0,z),(x+1.4,0,z+1.24),4.85-i*.42,4.34-i*.42)
    for d in (-1,1):
        bar(brass,(4,3.9*d,13.8),(10.65,2.4*d,19.45),.57)
        bar(STEEL,(6.42,3.34*d,15.95),(10.91,2.39*d,19.09),.8)


def jaws():
    # Flaring chin, teeth and lit inner arc of the plasma cutter.
    shell(STEEL,(9,0,20.4,2.75,1.45),(13,0,18.81,3.35,1.43),(18.8,0,17.8,2.73,.84))
    box(iron,14,0,20.23,5.16,5.42,2.48)
    box(brass,15.44,0,20.2,3.5,5.7,1.01)
    shell(team,(7,0,22.5,2.87,1.77),(10.54,0,22.7,4.73,3.16),
          (13.84,0,22.7,4.4,2.5),(19.82,0,22.1,3.3,1.95),(20.5,0,22.1,2.51,1.52))
    for d in (-1,1):
        for i in range(3):
            x=14.2+i*2.18
            y=(3.82-.41*i)*d
            bar(STEEL,(x,y,21.7),(x+.08,y,19.14),.8,.15,5)
            bar(STEEL,(x-.71,y*.79,18.4),(x-.48,y*.89,19.85),.71,.08,5)
        bar(iron,(10.58,4*d,21.23),(10.58,4.91*d,21.23),1.91)
        bar(steel,(10.58,4.87*d,21.23),(10.58,5.34*d,21.23),1.22)
        # Deep, narrowed optic tucked beneath a pearl-white brow.
        bar(SEAM,(10.4,4.98*d,23.65),(16,4.3*d,22.55),1.54,1.23)
        bar([brass[4]]*7,(11,6*d,24.02),(15.2,5.36*d,23.13),.9,.52)
        bar([brass[6]]*7,(11.4,6.6*d,24.15),(14.67,5.84*d,23.33),.53,.21)
        shell(armor,(7.5,3.52*d,25.86,1.33,1.08),
              (10.41,3.73*d,25,1.18,1.22),
              (15.69,3.6*d,23.62,.63,.63))
        box(SEAM,18.26,1.57*d,24.12,1.99,.66,.59)
        bar(iron,(16.4,3.22*d,23.4),(19.65,2.6*d,23.1),.45,.4)
    shell(armor,(9.2,0,25.8,1.22,.62),(12.8,0,25.46,2.4,.65),
          (16.33,0,24.88,1.8,.55),(19.1,0,24.12,1.11,.32))
    box(iron,11.66,0,26.29,3.58,2.93,.59)
    for w,d in ((2.9,.93),(.96,2.39)):
        box([GLOW[4]]*7,11.66,0,26.67,w,d,.28)


def mesh(owner):
    global parts,team,armor,lamp
    parts=[]
    sprites.palette(owner)
    team,armor,lamp=sprites.paint,sprites.armor,sprites.lamp
    tail()
    torso()
    for d in (-1,1):
        hip(d)
        manipulator(d)
    jaws()
    return (np.array([points for points,col in parts],dtype=np.float32),
            np.array([ImageColor.getrgb(col) for points,col in parts],dtype=np.uint8))


def rasterize(triangles,heading):
    """Return the frontmost face index and depth at each sample."""
    angle=heading*pi/4
    x,y,z=triangles.transpose(2,0,1)
    lateral=x*cos(angle)-y*sin(angle)
    along=x*sin(angle)+y*cos(angle)
    up=(1-.72**2)**.5
    pixels=np.stack((lateral,along*.72-z*up+8),axis=2)*SCALE+(WIDTH-1)*.5
    depth=along*up+z*.72
    faces=np.full((WIDTH,WIDTH),-1,dtype=np.int32)
    front=np.full_like(faces,-100.,dtype=np.float32)
    top=np.ceil(pixels.min(axis=1)).astype(int)
    bottom=np.floor(pixels.max(axis=1)).astype(int)+1
    assert top.min()>SCALE and bottom.max()<WIDTH-SCALE
    # Compute barycentric coordinates at sample centres. The projection is
    # orthographic, so the depth is affine on every flat panel.
    grid=np.arange(WIDTH,dtype=np.float32)
    for i,((x0,y0),(x1,y1),(x2,y2)) in enumerate(pixels):
        l,t=top[i]
        r,b=bottom[i]
        if r<=l or b<=t:
            continue
        determinant=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0)
        if abs(determinant)<1.e-6:
            continue
        dx=grid[None,l:r]-x0
        dy=grid[t:b,None]-y0
        u=(dx*(y2-y0)-dy*(x2-x0))/determinant
        v=(dy*(x1-x0)-dx*(y1-y0))/determinant
        a,b1,c=depth[i]
        d=a+u*(b1-a)+v*(c-a)
        mask=(u>=0)&(v>=0)&(u+v<=1)&(d>=front[t:b,l:r])
        front[t:b,l:r][mask]=d[mask]
        faces[t:b,l:r][mask]=i
    return faces,front


def paint_view(faces,depth,colours):
    # Narrow contact shadows at depth jumps separate overlapping plates.
    gap=np.maximum.reduce([np.roll(depth,k,axis=a)-depth for a in [0,1] for k in (-1,1)])
    shade=1-.68*np.clip((gap-1.2)/3.4,0,1)
    ink=np.array(ImageColor.getrgb(K))
    rgb=ink+(colours[faces].astype(float)-ink)*shade[:,:,None]
    img=Image.fromarray(rgb.astype('uint8'))
    img.putalpha(Image.fromarray(((faces>=0)*255).astype('uint8')))
    matte=Image.new('RGBA',img.size,K)
    matte.putalpha(img.getchannel('A').filter(ImageFilter.MaxFilter(2*SCALE+1)))
    return Image.alpha_composite(matte,img)


if __name__=='__main__':
    models=[mesh(i) for i in range(3)]
    sheets=[Image.new('RGBA',(8*WIDTH,WIDTH)) for _ in models]
    for i in range(8):
        faces,depth=rasterize(models[0][0],i)
        for sheet,(_,colours) in zip(sheets,models):
            sheet.paste(paint_view(faces,depth,colours),(WIDTH*i,0))
    for owner,sheet in enumerate(sheets):
        sheet.save(ART/f'healer{owner}.png')
