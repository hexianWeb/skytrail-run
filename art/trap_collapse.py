"""Breakaway timber deck. Coordinates in metres, frames at 60 Hz, local +Y ahead."""
from math import sin
from random import Random


def _fall(column, side, release, roll, pitch, spin, impulse):
    """The exposed ends rotate inwards. Ease the torque in only after support is lost."""
    frames = [1, 26, 28, 30, 32, 34, 36, 38, 40, 42, release]
    frames.extend(range(release+2, 121, 2))
    frames.extend([43, 52, 55, 56, 66, 120])
    keys = []
    for f in sorted(set(frames)):
        r = min(1., max(0., (f-26)/16))
        # Both edges sink a little, with a stronger rattle in the centre.
        phase = min(f, release)*1.32 + column*.82 + side*1.6
        shake = r*(.021*sin(phase) + .008*sin(phase*.57))
        t = max(0., (f-release)/60.)
        turn = t*t/(t+.16)
        ax = side*(r*1.18+shake*32 + turn*pitch)
        ay = shake*24 + roll*turn
        az = turn*spin
        # Retract at the fracture; the thin outside edge stays inside the 2 m bay.
        dx = .0025*r*sin(phase*.9) - column*(.0013*r + min(.132,.54*turn))
        dy = side*(.003*r - min(.43, .23*turn+.22*min(1.,turn*4)))
        dz = -.057*r - shake - impulse*t - 10.8*t*t
        keys.append((f,(dx,dy,dz),(ax,ay,az)))
    return keys


def build(kind, box, joint):
    """Emit only the breakaway insert and its descendants, never either approach."""
    if kind != 'collapse':
        raise ValueError(kind)
    rng=Random(2837)
    # A broken plank line, mirrored by the facing row. The ends match before release.
    split=(-.03,.06,.11,.04, .13,.06,-.04,-.10, -.16,-.05,-.12,.02,
           .09,.16,.04,-.06, .05,.11,.01,-.04)
    for side, starts in ((-1,(48,45,43,46,49)),(1,(50,47,45,44,48))):
        for i in range(5):
            x=i-2
            start=starts[i]
            tag=('Near' if side < 0 else 'Far')+str(i)
            keys=_fall(x,side,start,(-1 if (i+side)%2 else 1)*rng.uniform(79,165),
                       rng.uniform(88,166),rng.uniform(-44,44),rng.uniform(2.45,3.12))
            joint(tag,'root',(x,side*.49,-.11),keys)
            # The blackened ends and recessed boards open up from the centre outwards.
            # Activation keys move slim warning inlays flush with the deck, then ride it down.
            on=27+abs(x)*4+(2 if side==1 else 0)
            flash=tag+'Ember'
            show=[(1,-.069),(on-1,-.069),(on+1,0),(on+4,0),
                  (on+5,-.039),(on+7,0),(start+3,0),(start+7,-.069),(120,-.069)]
            joint(flash,tag,(0,0,0),[(f,(0,0,d),(0,0,0)) for f,d in show])
            for j in range(4):
                fracture=split[4*i+j]
                u=(j-1.5)*.25
                lower=side*fracture+.011
                top=.982
                length=top-lower
                # Longitudinal boards match the original grain, with varying chip lengths.
                box(tag,(u,side*((lower+top)*.5-.49),0),(.244,length,.22),'plank')
                edge=side*(lower-.49)
                box(tag,(u,edge+side*.020,.107),(.245,.045,.010),'#613921')
                box(flash,(u,edge+side*.019,.110),(.246,.042,.010),'amber')
                if j<3:
                    jump=split[4*i+j+1]-fracture
                    # One side owns the bridging segment to avoid coincident coplanar faces.
                    if side*jump>.01:
                        box(tag,(u+.107,edge+jump*.5,.107),(.030,abs(jump),.010),'#60351e')
                        box(flash,(u+.107,edge+jump*.5,.111),(.032,abs(jump),.010),'glow')
                if j==(i+1)%4:
                    chip=.15+rng.random()*.17
                    box(tag,(u-.04,edge+side*(.04+chip*.5),.107),(.041,chip,.010),'#663c20')
                    box(flash,(u-.04,edge+side*(.04+chip*.5),.110),(.028,chip,.010),'redstone')
                    box(tag,(u+.005,edge+side*(.04+chip),.107),(.126,.036,.010),'#865529')
            # A row of broken cross-ties and narrow dark seams below the deck surface.
            box(tag,(0,side*.113,-.227),(.988,.245,.234),'log')
            box(tag,(0,side*.100,-.065),(.97,.605,.086),'fence')
            for sign in (-1,1):
                box(tag,(sign*.352,side*.113,.109),(.058,.058,.008),'steel')
            # Bronze repair straps on the sides hold the decking beside the handrails.
            if abs(x)==2:
                inward=-x*.5
                box(tag,(inward*.326,side*.050,.107),(.210,.753,.011),'#513722')
                for k in range(3):
                    box(tag,(inward*.326,side*(-.183+.244*k),.111),(.165,.123,.009),'hazard')
                    box(flash,(inward*.326,side*(-.183+.244*k),.114),(.125,.086,.009),'glow')
                box(tag,(inward*.326,side*.115,-.236),(.153,.261,.247),'steel')
    # Small fragments shear off underneath the ragged join; no chip is thrown into a jump.
    for i,j in enumerate((2,4,6,8,9,11,12,14,16,18)):
        tag='Chip'+str(i)
        x=(j-9.5)*.25
        release=41+int(.9*abs(x))+rng.randrange(3)
        drift=(-1 if i%2 else 1)*rng.uniform(.30,.60)
        rates=(rng.uniform(220,540),rng.uniform(-620,520),rng.uniform(-430,430))
        kick=rng.uniform(1.1,3.7)
        keys=[]
        for f in [1, *range(release,120,3),120]:
            t=max(0.,(f-release)/60.)
            keys.append((f,(-x*.15*t,drift*t,-kick*t-10.8*t*t),tuple(t*v for v in rates)))
        joint(tag,'root',(x,split[j],-.26),keys)
        size=rng.uniform(.048,.098)
        box(tag,(0,0,0),(size,size*rng.uniform(1.12,2.14),size),('plank','fence','#ce9049')[i%3])
