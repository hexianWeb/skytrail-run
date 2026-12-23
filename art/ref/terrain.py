def _mountain_bridge_terrain(emit):
    from math import sin, cos, hypot, floor
    from random import Random
    rng = Random(9136)
    # Overlapping pyramidal ridges leave a broad cleft in the central sightline.
    summits = [
        (-49,35,19.6,.87,1.07),(-44,48,14.4,.8,.75),
        (-59,53,19.3,.98,1.1),(-78,70,16.5,.81,.8),
        (-54,96,28.5,1.2,1.12),(-46,99,22.6,1.18,.97),
        (-31,77,14.5,.72,.6), (-5,85,13.4,.72,.8),
        (34,98,23.8,1.18,1.24),(26,98,16.9,1.25,1.08),
        (37,103,13.3,.91,.89),(73,84,10.1,1.02,.9),(85,102,19.2,.93,1.12),
        (55,36,5.4,.85,.75), (62,24,11,.94,1.1),(-43,7,7,.65,.61)
    ]
    def terrain(x,y):
        noise = .86*sin(.26*x+.15*y)+.59*cos(.56*x-.21*y)+.43*sin(.43*y+.18*x)
        peak = max(z-hypot((x-cx)*rx,(y-cy)*ry)-.15*min(abs(x-cx),abs(y-cy))
                   for cx,cy,z,rx,ry in summits)
        a = abs(x-5.-4.7*sin(.104*y+.4))
        valley = -26 + min(25,max(0,a-3)*.92) + 2*sin(.147*y+.1*x)
        left = max(1.4-hypot((x+21)*.86,(y-24)*.51),
                   1.9-hypot((x+19)*.71,(y-51)*.52),
                   1.1-hypot((x+26)*.78,(y-8)*.86))
        h = max(valley,left,peak) + noise + .21*sin(x*1.53+.71*y)
        if x > 0 and y<63:
            h = min(h, -13 + .72*max(0,abs(x-22)-20)+noise+.44*max(y-49,0))
        if -21<x<-4 and y<40:
            h=max(h,-5.8-hypot((x+11)*1.2,(y-15)*.65))
        if y<59:
            h = min(h,-16+max(0,abs(x)-5)*1.75+noise)
        if x > -6 and y<61:
            h = min(h,-12 + max(0,abs(y-50)-3)*1.2 + .3*max(0,x-49))
        return round(h),peak
    def part(g,x,y,z,w,d,h,m):
        emit('Terrain '+g,(x,y,z+.5*h),(w,d,h),m)
    part('River',0,55,-25.6,224,171,1.0,'water')
    candidates=[]
    for y in range(-19,128):
        n = min(112,max(47,y+23))
        for x in range(-n,n):
            z,peak=terrain(x,y)
            if z < -24:
                continue
            snowy = z>10.7+.82*cos(.43*x-.19*y)+.59*sin(.31*y) and y>22
            cliff = peak>2+1.8*sin(.32*x+.28*y) or z>=6
            if cliff:
                part('Crags',x,y,-27,1,1,27+z,'rock')
                if snowy:
                    part('Snow',x,y,z,1,1,.14,'snow')
            else:
                # Expose a stripe of bare stone in the steeper grass terraces.
                bare=(sin(x*.32+y*.43)+.6*sin(.73*x-.21*y)>1.21 and z<-3)
                if bare:
                    part('Cliffs',x,y,-27,1,1,27+z,'rock')
                else:
                    part('Banks',x,y,-27,1,1,26+z,'dirt' if z>-20 else 'rock')
                    part('Meadow',x,y,z-1,1,1,1,'grass')
                    if (-23<z<3 and 7<abs(x)<67 and -12<=y<92 and
                        not (x>0 and (abs(y-50)<7 or abs(y-22)<7 or abs(x-46)<6))):
                        if rng.random()<.10:
                            candidates.append((x,y))
    trees=[]
    def tree(x,y,mode):
        z=terrain(x,y)[0]
        if x<0 and y<15 and -35<x<-12:return
        if x<0 and y<32 and terrain(x,y)[0]>0:return
        if any((x-u)**2+(y-v)**2 < 55 for u,v in trees):
            return
        trees.append((x,y))
        fir=mode=='spruce'
        trunk= rng.choice((6,7,8)) if fir else rng.choice((4,5))
        part('Trunks',x,y,z,1,1,trunk,'log')
        radius = [2,1,2,1,1,0] if fir else [2,2,1,1]
        for li,r in enumerate(radius):
            level=z+trunk-len(radius)+li+2
            for i in range(-r,r+1):
                for j in range(-r,r+1):
                    if i==j==0 and level<z+trunk:
                        continue
                    if r and abs(i)==abs(j)==r and (fir or li==3 or rng.random()<.59):
                        continue
                    part('Spruce' if fir else 'Oaks',x+i,y+j,level,1,1,1,mode)
    for x,y,t in [(-11,15,'leaves'),(-17,23,'spruce'),(-12,33,'spruce'),
                  (-14,8,'spruce'),(-20,12,'leaves'),(-15,43,'leaves'),
                  (-25,32,'spruce'),(-9,25,'leaves'),(14,10,'leaves')]:
        tree(x,y,t)
    rng.shuffle(candidates)
    for x,y in candidates:
        if len(trees)>=163:
            break
        tree(x,y,'spruce' if rng.random()<.57 else 'leaves')


_mountain_bridge_terrain(block)
