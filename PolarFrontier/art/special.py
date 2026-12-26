"""Generate the human spy and orbital cannon. Run python -B art/special.py."""
import sprites as s
from sprites import (K, iron, steel, brass, panel, drum, lampbar, vent, line, poly,
                     rect, dot, ell, stripe, edge, plate, sensor, solid, facet)


def spy(direction):
    """A compact four-footed recon walker, with a split wing over each hip."""
    s.view(direction, 27)
    paint, lamp, armor = s.paint, s.lamp, s.armor

    def leg(axle, side):
        joint = (axle * 3, side * 2, 4)
        knee = (axle * 4.8, side * 7.5, 6)
        tarsus = (axle * 8, side * 5.2, 1)
        toe = (axle * 8.7, side * 5.8, 0)
        def raise_point(pt, h):
            return pt[0], pt[1], pt[2]+h
        # Bare hydraulics beneath the narrower shin guard.
        for h, color in ((-1, K), (0, iron[3]), (1, steel[5])):
            edge(color, raise_point(joint,h), raise_point(knee,h))
        edge(K, toe, tarsus)
        edge(iron[1], (toe[0]-axle, toe[1], 0), toe)
        edge(iron[1], knee, tarsus)
        edge(steel[5], (axle*5, side*7.5, 6), (axle*8.7, side*5.8, 1))
        edge(iron[3], (axle*4.3, side*7.5, 5), (axle*7.4, side*5.8, 1))
        plate(paint, axle*4.8, side*7.5, 4, 3, 3, 2)
        sensor(axle*5, side*7, 6, armor[6])
        sensor(axle*8.7, side*5.8, 1, brass[4])

    # Paint the legs on the far side first, so the nearer legs overlap the hull.
    legs = sorted(((a,v) for a in (-1,1) for v in (-1,1)),
                  key=lambda pair: pair[0]*s.dy+pair[1]*s.dx)
    for args in legs[:2]:
        leg(*args)
    plate(iron, 0, 0, 2, 9, 6, 3, cut=2)
    hull = [(-5,-2),(-3,-4),(2,-4),(6,-1),(6,1),(2,4),(-3,4),(-5,2)]
    solid(iron, 4, 2, hull)
    for args in legs[2:]:
        leg(*args)
    for v in (-1,1):
        facet(paint[3],(-5,4*v,7),(-2,2*v,7),(4,2*v,6),(0,4*v,6))
        edge(paint[5],(-5,4*v,7),(-2,2*v,7))
        edge(armor[5],(-2,2*v,7),(1,2*v,7))
        sensor(-5,3*v,6,brass[4])
        # Twin radio whiskers extend above the rear edge of the hull.
        edge(iron[3],(-4,2*v,6),(-6,3*v,9))
        sensor(-6,3*v,9,lamp[2])
    plate(iron, .5, 0, 5, 8, 5, 2, cut=2)
    facet(paint[4],(-4,0,7),(-2,-2,7),(1,0,9),(-2,2,7))
    edge(paint[6],(-3,0,7),(0,0,9))
    edge(steel[2],(-3,2,6),(0,2,6))
    plate(iron,3,0,6,4,5,2,cut=1)
    edge(iron[0], (3,-2,8), (3,2,8))
    edge(lamp[1], (4,-2,8), (4,2,8))
    edge(lamp[2], (5,-2,8), (5,2,8))
    edge(lamp[4], (5,-1,8), (5,1,8))
    sensor(5,0,6,lamp[3])
    return s.finish()


# Warm light is shared by all three teams. The cool accent color still
# identifies the player even when the generator is emitting at full power.
gold = ['#4c1d18','#932612','#e64a12','#ff8710','#ffc42b','#ffed80','#ffffdc']


def rail(side):
    """A split emitter rail with an inward-facing heated surface."""
    def point(x,y):
        return (x if side<0 else 71-x), y

    def part(col,*points):
        s.d.polygon([point(*p) for p in points],fill=col)

    def seam(col,*points):
        s.d.line([point(*p) for p in points],fill=col)

    armor, paint = s.armor,s.paint
    # Stacked steel plates around the inner electrode.
    part(K,(16,51),(11,35),(11,17),(16,5),(24,1),(26,4),
         (23,18),(23,33),(30,44),(29,54),(22,58))
    part(steel[1],(17,50),(12,34),(12,17),(17,6),(23,3),
         (21,18),(21,33),(28,45),(26,54))
    part(steel[3],(17,41),(13,34),(13,17),(17,7),(19,12),(17,21))
    part(armor[4],(12,16),(17,6),(24,2),(21,10),(16,19))
    seam(armor[6],(12,30),(12,16),(17,6),(24,2))
    part(paint[3],(12,20),(17,16),(17,33),(14,36),(12,34))
    seam(paint[6],(13,20),(16,17),(16,31))
    seam(iron[1],(13,24),(17,22))
    seam(armor[6],(13,25),(17,23))
    for i in range(3):
        seam(iron[0],(14,28+2*i),(15,27+2*i))
    # Machined tip with a stepped induction filament.
    seam(steel[5],(18,32),(18,18),(22,7))
    seam(K,(21,6),(18,12),(14,15))
    seam(gold[2],(25,4),(21,18),(21,33),(28,44))
    seam(gold[5],(24,5),(20,18),(20,33),(28,46))
    seam(gold[6],(21,18),(21,28))
    for i in range(3):
        seam(gold[4],(17,17+6*i),(21,16+6*i))
        seam(gold[6],(19,17+6*i),(21,17+6*i))
        seam(iron[0],(18,18+6*i),(21,18+6*i))
    seam(armor[5],(14,36),(18,34),(23,43))
    seam(paint[4],(16,39),(19,37),(24,46))


def aperture(x,y):
    """Miniature sun suspended above a high-energy accelerator column."""
    for r, col in zip((11,10,9,8,6,5),gold[1:]):
        ell(col,x,y,r,r)
    # Flicker bands and a four-point flare.
    for vx,vy in ((-1,1),(1,1),(-1,-1),(1,-1)):
        line(gold[2],x+vx*7,y+vy*7,x+vx*10,y+vy*10)
        line(gold[5],x+vx*6,y+vy*6,x+vx*8,y+vy*8)
    poly(gold[5],x,y-14,x+2,y-2,x+13,y,x+2,y+2,x,y+13,
         x-2,y+2,x-13,y,x-2,y-2)
    ell(gold[6],x,y,5,5)
    line('#ffffff',x-9,y,x+9,y)
    line('#ffffff',x,y-11,x,y+11)
    dot(gold[6],x-5,y-6)
    dot(gold[6],x-6,y-5)


def nova():
    s.begin(72,84)
    armor, paint, lamp = s.armor, s.paint, s.lamp
    # Heavy foundation and shock-absorbing feet.
    panel(3,39,68,72,7,iron,10,6)
    panel(15,51,56,76,6,steel,5,4)
    panel(7,35,64,64,8,steel,8,5)
    for x in (1,54):
        panel(x,42,x+16,57,7,iron,3,3)
        panel(x+2,33,x+14,46,8,armor,3,2)
        panel(x+4,29,x+12,40,5,paint,2)
        vent(x+6,32,4,3)
        lampbar(x+5,48,6)
        s.beacon(x+8,29)
    drum(36,51,25,15,8,steel)
    drum(36,48,22,13,8,paint)
    drum(36,46,18,10,6,iron)
    for x in (16,50):
        panel(x,45,x+5,52,5,armor,1)
    # Central focusing well and tapered particle channel.
    drum(36,44,12,7,6,armor)
    ell(K,36,44,10,6)
    ell(gold[2],36,44,9,5)
    ell(gold[4],36,44,7,4)
    ell(gold[6],36,44,4,2)
    for k,col in enumerate(gold[1:]):
        w=6-k
        poly(col,36-w,44,36-w-1,24,36+w+1,24,36+w,44)
    for sign in (-1,1):
        rail(sign)
    # Copper field lines terminate at the floating plasma sphere.
    for x,v in ((25,1),(47,-1)):
        line(gold[3],x,42,x+3*v,37,x,35,x+3*v,30)
        dot(gold[5],x,35)
        dot(gold[4],x,12)
    line(gold[3],35,4,35,18)
    line(gold[5],36,2,36,18)
    line(gold[3],37,6,37,18)
    aperture(36,22)
    # Near-side modules, warning stripes and faction crest.
    for x in (4,49):
        panel(x,55,x+18,71,6,iron,4,3)
        panel(x+1,48,x+17,63,7,armor,3)
        panel(x+3,49,x+15,59,6,paint,2)
        vent(x+5,51,7,3)
        lampbar(x+5,62,8)
        stripe(x+5,67,2)
        s.beacon(x+3,60)
        s.beacon(x+15,60)
    panel(22,57,49,70,8,steel,4,3)
    panel(24,55,47,65,7,paint,4,3)
    s.crest(36,57)
    for x in (27,37):
        lampbar(x,68,7)
    vent(29,74,13,2)
    for x in (22,46):
        s.beacon(x+1,75)
    return s.finish()


if __name__ == '__main__':
    for team in range(3):
        s.palette(team)
        s.strip(spy).save(s.ART / f'spy{team}.png')
        nova().save(s.ART / f'nova{team}.png')
