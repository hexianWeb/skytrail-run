# Voxel terrain for the bridge camera. Coordinates in blocks, Z up, Y forward.
def _build_alpine_valley(emit):
    import math
    from random import Random
    cos, sin, hypot = math.cos, math.sin, math.hypot
    rng = Random(23871)
    def choose(line):
        return rng.choice(line)
    def palette(line):
        return tuple('#' + i for i in line.split())
    def block(layer, x, y, z, w, d, h, color):
        emit('Valley • ' + layer, (x, y, z + h * .5), (w, d, h), color)
    earth = palette('875638 825238 936045 986344 925D3A 986444')
    grass = palette('77A340 84AF47 88B549 88B346 7DAA40 8CB647 95BA4A')
    moor = palette('708C44 849E4A 799B48 7E9A43 769249')
    stone = palette('6E7172 777773 737273 82817F 858483 787873')
    rock = palette('747D8A 697588 606D7E 838993 74808B 7E8790')
    snow = palette('ECF6FF EFF8FF DEEBF9 DDE9F2 F2F9FF F7FCFF')
    sand = palette('DBB97C E2CA90 C8B487 DBC790')
    trunks = palette('553B29 624128 583628 68472F')
    pine = [
        palette('1A5440 206343 2C7146 36824C 4E914F'),
        palette('154847 175A50 206757 2D7462 3B8863'),
        palette('285937 326F3C 41833B 539543 6AA547'),
        palette('1D4E40 245F49 28714E 378555 4E9554'),
    ]
    stream = palette('229DAE 259FB4 23A6B5 27A5B8 2AABBC')
    # Summits and shoulders. The near peaks deliberately leave a saddle above the gate.
    peaks = [
        (-12, 91, 23.7, 1.27, 1.17), (-18, 92, 18, 1.16, 1.15),
        (-5, 96, 14, 1.00, 1.12), (4, 115, 15.5, 1.18, .92),
        (16, 83, 18.8, 1.23, 1.17), (22, 87, 16.2, .90, 1.10),
        (35, 101, 23.6, .95, 1.10), (47, 98, 19, .91, .98),
        (-39, 78, 16.3, .90, 1.07), (-48, 75, 20, 1.27, 1.05),
        (-70, 92, 23, .97, .91), (69, 79, 18, 1.22, .94),
        (-76, 53, 13.0, .98, 1.24), (81, 48, 14.2, .94, .95)
    ]
    def stream_x(y):
        return 12.8 * sin(.084*y - .52) + 1.7*sin(.19*y + 1.3)
    def bridge_gap(x,y):
        return min(hypot(x,max(0, y-25)),hypot(max(0,-x,x-26),y-25),
                   hypot(x-26,max(0,25-y,y-60)),hypot(max(0,x-26),y-60))
    def height(x, y):
        warp = .97*sin(.39*x + .16*y) + 1.03*sin(.27*y - .17*x) + .62*cos(.83*x+.7*y)
        ridge = max(pz - math.sqrt((abs(x-px)*ax)**2 + (abs(y-py)*ay)**2)
                    -.2*min(abs(x-px),abs(y-py)) for px,py,pz,ax,ay in peaks)
        # Wind-carved side ridges. Shift the left and right promontories along Y.
        rough = 2.7*sin(.16*x + .055*y) + 2.2*cos(.21*y - .08*x) + warp
        highland = -6 + min(15.0,abs(x)*.23) + rough
        gorge = abs(x - stream_x(y))
        slope = min(highland, -25 + (gorge-2.7)*1.28 + rough)
        spur = max(-.4-hypot((x+12)*1.18,(y-22)*.81),
                   1.5-hypot((x-16)*1.11,(y-40)*.74),
                   -.2-hypot((x+19)*1.07,(y-56)*.82),
                   3.4-hypot((x-34)*1.08,(y-11)*.71)) + warp
        bluff = max(slope, min(spur,-24+(gorge-2.0)*2.65))
        height = max(bluff, ridge+warp*.87+.6*sin(.44*x+.4*y))
        gap = bridge_gap(x,y)
        if gap < 11.5:
            height = min(height, -10 + (gap-3)*1.5 + .52*warp)
        return round(max(-26,height)), gap
    trees = []
    waterline = -22.82
    block('01 • River',0,53,waterline-1.0,206,174,1.0,'#208DA9')
    # Keep metre-sized steps near the route; coarser tessellation beyond its silhouette.
    def cells():
        for x0 in range(-102,102,2):
            for y0 in range(-30,140,2):
                d = 1 if -34 <= x0 < 34 and -10 <= y0 < 106 else 2
                for dx in range(0,2,d):
                    for dy in range(0,2,d):
                        yield x0+dx+d*.5,y0+dy+d*.5,d
    for x,y,d in cells():
        z,gap = height(x,y)
        if z < waterline:
            water = choose(stream) if z <= -25 else '#44BDC0'
            block('01 • River',x,y,waterline-.32,d,d,.33,water)
            if rng.random()<.095:
                block('01 • River',x,y,waterline+.019,d*.57,d*.115,.012,'#81D9D9')
            continue
        shelf = 9.6 + 1.1*sin(.39*x+.18*y) + .95*cos(.51*y-.07*x)
        local = min(height(x+d,y)[0],height(x-d,y)[0],height(x,y-d)[0],height(x,y+d)[0])
        rise = z-local
        high = z>6.5 and y>52
        if high and z>shelf and (rise<3.3 or z>15 or rng.random()>.52):
            kind='04 • Snowcap'
            base, top = choose(rock), choose(snow)
            depth = min(.96, .35 + max(0,z-shelf)*.16)
        elif z<=-21:
            kind='02 • Shore'
            base,top,depth = choose(stone),choose(sand),.58
        elif high or (rise>1.55*d and rng.random()<.62):
            kind='03 • Crags'
            base,top,depth = choose(rock if high else stone),None,0.0
        else:
            kind='02 • Hillsides'
            base,top,depth=choose(earth),choose(moor if z>3 else grass),.22*d
            if gap > 5.7 and abs(x) < 81 and y<98 and rise < 2*d:
                if rng.random()<.158:
                    trees.append((x,y,z))
                elif d==1 and rng.random()<.075 and abs(x)<32 and y<54:
                    for j in range(2):
                        block('06 • Ground cover',x+j*.18,y+j*.11,z,.18,.18,rng.uniform(.17,.44),
                              choose(('#759836','#AECF56','#B6CA48')))
        # Only the last few blocks are visible, but extend columns past adjacent cliffs.
        block(kind,x,y,-27,d,d,27+z-depth,base)
        if top:
            block(kind,x,y,z-depth,d,d,depth,top)
    rng.shuffle(trees)
    occupied={}
    for x,y,z in trees:
        ix,iy=math.floor(x/4),math.floor(y/4)
        if any((x-u)**2+(y-v)**2 < 12 for xx in [ix-1,ix,ix+1] for yy in [iy-1,iy,iy+1]
               for u,v in occupied.get((xx,yy),())):
            continue
        occupied.setdefault((ix,iy),[]).append((x,y))
        unit=choose([.55,.65,.7,.75,.8,.9,.95])
        foliage=choose(pine)
        h=unit*7
        block('05 • Spruce trunks',x,y,z-.24,.58*unit,.58*unit,h+.24,choose(trunks))
        for layer,(bottom,wide,thick) in enumerate([(1.7,3.5,1.1),(2.8,2.5,1.3),(4.1,3,1.0),(5.1,1.85,1.2),(6.3,.86,1.42)]):
            w=wide*unit
            color=foliage[layer]
            b=z+bottom*unit
            if layer in (0,2):
                block('05 • Spruce crowns',x,y,b,w,.6*w,thick*unit,color)
                for sign in (-1,1):
                    block('05 • Spruce crowns',x,y+sign*w*.4,b,.6*w,w*.2,thick*unit,color)
            else:
                block('05 • Spruce crowns',x,y,b,w,w,thick*unit,color)


_build_alpine_valley(box)
