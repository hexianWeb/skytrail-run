"""Voxel bridge mechanisms. Units are blocks, +Y is the runner's direction."""


def build(kind, box, joint):
    """Build one mechanism in its deployed pose, with 2-second motion keys."""
    if kind not in ('slide', 'jump', 'piston'):
        raise ValueError(kind)

    def b(part, x, y, z, w, d, h, mat):
        box(part, (x, y, z), (w, d, h), mat)

    def motion(name, delta, timing=None):
        # Fractions of the distance back to the parked position. The mechanism
        # seats before the player arrives. Explicit holds also close the loop.
        if timing is None:
            timing = ((1, 1), (26, 1), (31, .95), (34, .95), (39, .77),
                      (46, .095), (49, 0), (52, 0), (84, 0), (88, .065),
                      (102, .91), (108, 1), (120, 1), (121, 1))
        joint(name, 'root', (0, 0, 0),
              [(f, tuple(k*v for v in delta), (0, 0, 0)) for f, k in timing])
        return name

    def sign(part, x, face, z, p, direction):
        # Arrows are on the approaching (-Y) face. Merge adjacent pixels.
        b(part, x, face-.016, z, 9*p, .039, 9*p, 'steel')
        b(part, x, face-.041, z, 8.25*p, .018, 8.25*p, '#16242a')
        for row, width in enumerate((3, 3, 3, 7, 5, 3, 1)):
            q = (3-row)*p
            w, h = width*p, p
            u, v = 0, q
            if direction == 'up':
                v = -q
            if direction == 'left':
                u, v, w, h = q, 0, h, w
            b(part, x+u, face-.058, z+v, w, .021, h,
              '#ffbd26' if row < 3 else '#ffdf54')

    def lamp(x, face, z, shutter, radius=.165):
        # A bronze grille physically clears the lens during the warning phase.
        d = radius*2
        b('root', x, face-.018, z, d+.105, .056, d+.105, 'steel')
        b('root', x, face-.060, z, d, .048, d, 'amber')
        b('root', x, face-.089, z, d*.65, .019, d*.65, 'glow')
        b(shutter, x, face-.113, z+d+.026, d+.024, .028, d+.025, 'iron')
        b(shutter, x, face-.13, z+d+.026, d*.68, .012, .045, 'steel')

    def shutters(d):
        return motion(kind.title()+'Shutters', (0, 0, -d),
                      ((1, 1), (26, 1), (28, .82), (33, 0), (36, 0),
                       (84, 0), (101, 0), (107, 1), (120, 1), (121, 1)))

    if kind == 'slide':
        beam = motion('DropBeam', (0, 0, 1.03))
        shutter = shutters(.356)
        for side in (-1, 1):
            x = 2.24*side
            for i, mat in enumerate(('moss', 'brick', 'carved', 'brick',
                                     'darkbrick', 'brick', 'moss')):
                b('root', x, 0, .26+.52*i, .49, 1, .52, mat)
            for z in (.125, 1.125, 3.53):
                b('root', x, 0, z, .57, 1.10, .25, 'darkbrick')
                b('root', x, 0, z+.086, .574, 1.115, .05, 'iron')
            b('root', x, 0, 3.94, .57, 1.11, .57, 'carved')
            b('root', x, 0, 4.305, .58, 1.18, .16, 'moss')
            b('root', x, -.54, 1.913, .478, .102, 1.08, 'log')
            lamp(x, -.591, 1.755, shutter)
            # Paired sliding guides and the exposed lift rods above the beam.
            b('root', side*1.98, 0, 2.48, .051, .40, 2.31, 'steel')
            for dx in (.10, -.10):
                b('root', side*1.38+dx, 0, 3.117, .125, .183, 1.12, 'iron')
            b('root', side*1.38, 0, 3.58, .49, .49, .21, 'steel')
            b(beam, side*1.38, 0, 2.53, .49, .475, .16, 'gold')
        for i in range(-3,4):
            b('root', i*.56, 0, 3.89, .56, .89, .47,
              'carved' if i == 0 else ('moss' if i in (-2,3) else 'brick'))
            b(beam, i*.56, 0, 1.975, .56, .73, .93,
              ('carved','moss','brick','darkbrick','brick','brick','carved')[i+3])
        b(beam, 0, 0, 1.445, 3.91, .80, .14, 'darkbrick')
        b(beam, 0, 0, 2.475, 3.91, .797, .106, 'darkbrick')
        b(beam, 0, -.413, 1.453, 3.77, .033, .055, 'gold')
        sign(beam, 0, -.365, 1.975, .111, 'down')
        for side in (-1, 1):
            for j in range(3):
                b(beam, side*(.99+j*.106), -.38, 1.98, .098, .045, .41, 'steel')
            for z in (1.67,2.28):
                b(beam, side*1.675, -.383, z, .105, .052, .105, 'iron')

    elif kind == 'jump':
        # A log barricade on a rising platform, parked inside the bridge deck.
        hurdle = motion('Hurdle', (0, 0, -.715))
        shutter = shutters(.254)
        b('root', 0, 0, .009, 4.36, .588, .018, 'steel')
        for side in (-1,1):
            x = side*2.28
            b('root', x, 0, .358, .405, .392, .716, 'log')
            for z in (.07,.677):
                b('root', x, 0, z, .429, .42, .133, 'steel')
            lamp(x, -.196, .26, shutter, .114)
        for z in (.206,.544):
            b(hurdle, 0, 0, z, 4.12, .432, .329, 'log')
            b(hurdle, 0, -.219, z+.108, 4.099, .011, .028, 'plank')
        b(hurdle, 0, 0, .725, 4.105, .452, .053, 'plank')
        for side in (-1,1):
            for spacing in (.565,1.83):
                x = side*spacing
                b(hurdle, x, 0, .39, .215, .48, .749, 'steel')
                b(hurdle, x, 0, .39, .131, .491, .756, 'iron')
                for z in (.157,.596):
                    b(hurdle, x, -.258, z, .073, .036, .073, 'steel')
            b(hurdle, side*1.19, -.222, .39, .854, .03, .379, '#3b2b21')
            for i in range(3):
                for j in range(4):
                    b(hurdle, side*(.81+.258*i+j*.046), -.242, .26+.086*j,
                      .134,.018,.086,'#ffbf32')
        sign(hurdle,0,-.216,.385,.082,'up')

    else:
        # A lateral ram on twin nested telescopic rams. The plate and arrow
        # travel together. Fully extended the left face stops at X = -0.72.
        head = motion('PushPlate', (2.20,0,0))
        middle = motion('MiddleStage', (1.47,0,0))
        base = motion('InnerStage', (.735,0,0))
        shutter = shutters(.326)
        for z, mat in ((.34,'darkbrick'),(1.02,'brick'),(1.70,'carved')):
            b('root', 2.23, 0, z, .618, 1.155, .68, mat)
        for z in (.110,1.955):
            b('root', 2.23, 0, z, .73, 1.25, .22, 'steel')
        for z in (.31,1.72):
            b('root', 2.23, 0, z, .665, 1.21, .135, 'redstone')
        lamp(2.23,-.58,.877,shutter,.15)
        for z in (.474,1.552):
            for part,x,w,d,mat in ((head,.067,.935,.43,'iron'),
                                    (middle,.823,.934,.594,'fence'),
                                    (base,1.572,.948,.742,'steel')):
                b(part,x,0,z,w,d,d,mat)
                b(part,x-w*.403,0,z,.112,d+.055,d+.055,'iron' if part!=head else 'steel')
                b(part,x,0,z,.084,d+.012,d+.012,'redstone')
        b(head,-.53,0,1.025,.312,1.113,1.996,'plank')
        for z in (.133,.505,1.016,1.524,1.918):
            b(head,-.53,0,z,.38,1.192,.171,'steel')
            b(head,-.53,-.605,z,.115,.046,.095,'iron')
        for y in (-.411,.411):
            b(head,-.69,y,1.025,.042,.121,1.964,'log')
        b(head,-.186,-.576,1.02,1.043,.108,1.057,'redstone')
        sign(head,-.186,-.63,1.02,.108,'left')
