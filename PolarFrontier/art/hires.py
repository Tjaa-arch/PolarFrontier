"""Rasterise model geometry at three samples per world unit before projection rounding."""
from PIL import Image, ImageDraw
from functools import lru_cache

SCALE = 3

def surface(w,h):
    im=Image.new("RGBA",(w*SCALE,h*SCALE))
    return im, Pencil(im)

def pos(x):
    return round(SCALE*x)+(SCALE-1)//2

def vertices(xy):
    if isinstance(xy[0],(tuple,list)):
        return [(pos(x),pos(y)) for x,y in xy]
    return [pos(x) for x in xy]

@lru_cache(None)
def shade(hexcolor, delta):
    return tuple(min(255,max(0,int(hexcolor[i:i+2],16)+delta)) for i in (1,3,5))

class Pencil:
    def __init__(self,im):
        self.d=ImageDraw.Draw(im)
        self.raw=im.load()

    def line(self,xy,fill,width=1,joint=None):
        pts=vertices(xy)
        self.d.line(pts,fill,width=max(1,round(SCALE*width*.85)),joint=joint)

    def point(self,xy,fill):
        x,y=vertices(xy)
        self.d.ellipse((x-1,y-1,x+1,y+1),fill)

    def ellipse(self,xy,fill,outline=None):
        x,y,r,b=vertices(xy)
        self.d.ellipse((x-1,y-1,r+1,b+1),fill,outline,width=2)

    def arc(self,xy,start,end,fill):
        self.d.arc(vertices(xy),start,end,fill=fill,width=2)

    def rectangle(self,xy,fill):
        x,y,r,b=vertices(xy)
        self.d.rectangle((x-1,y-1,r+1,b+1),fill)

    def polygon(self,xy,fill):
        self.d.polygon(vertices(xy),fill)

