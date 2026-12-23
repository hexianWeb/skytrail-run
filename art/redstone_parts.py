"""Four art modules on a one-metre block grid. The negative Y face is the approach."""
from math import sin, radians
from mathutils import Vector

Z=(0,0,0)
CUBE=(1,1,1)
def build(kind,box,joint):
    # Power precedes the moving face. One block of travel from rest to extension.
    def cube(c,m,parent='root'):box(parent,c,CUBE,m)
    def uniform(v):return (v,v,v)
    def flash(name,location,on=26,off=92):
        joint(name,'root',location,[(t,Z,Z,uniform(s)) for t,s in
              [(1,.85),(on-1,.85),(on,1.004),(off,1.004),(off+1,.85),(121,.85)]])
    def lamp(name,c):
        cube(c,'rs_lamp')
        flash(name,c)
        cube(Z,'rs_litlamp',name)
    def torch(name,x,y,z):
        box('root',(x,y,z+.25),(.125,.125,.5),'rs_handle')
        pt=(x,y,z+.508)
        box('root',pt,(.25,.25,.25),'rs_ember')
        flash(name,pt,25,93)
        box(name,Z,(.251,.251,.251),'rs_litcore')
        box(name,(0,0,.085),(.26,.26,.085),'rs_littip')
    def dust(name,x,y,z,along=False):
        # Thin stepped traces, all dark pieces remain visible in the off state.
        joint(name,'root',(x,y,z),[(t,(0,0,h),Z) for t,h in
          [(1,-.023),(26,-.023),(27,.004),(92,.004),(93,-.023),(121,-.023)]])
        for u,v,w,d in [(1.5,7.5,3,3),(4.5,8,3,2),(7.5,8.5,3,3),(11,8,4,2),(14.5,7.5,3,3),(7.5,6.5,1,1),(12.5,9.5,1,1)]:
            if along:u,v,w,d=v,u,d,w
            dx,dy=(u-8)/16,(v-8)/16
            size=(w/16,d/16,.012)
            box('root',(x+dx,y+dy,z+.007),size,'rs_dust')
            box(name,(dx,dy,.008),size,'rs_litdust')

    def piston(name,front,orient,sticky=False,load=None):
        # front is the centre of the unpowered wooden face.
        n=Vector({'U':(0,0,1),'D':(0,0,-1),'L':(-1,0,0)}[orient])
        a=2 if orient in 'UD' else 0
        f=Vector(front)
        def dims(width,length):
            d=[width]*3;d[a]=length
            return tuple(d)
        def faces(side,back,tip):
            arr=['rs_'+side+orient]*6
            arr[2*a+int(n[a]>0)]='rs_'+tip
            arr[2*a+int(n[a]<0)]='rs_'+back
            return tuple(arr)
        box('root',tuple(f-n*.625),dims(1,.75),faces('case','stone','well'))
        lifts=[(1,0),(34,0),(35,.07),(37,.47),(39,.92),(40,1),(94,1),(95,.94),(98,.24),(100,0),(121,0)]
        plate=name+'Head'
        shaft=name+'Arm'
        joint(plate,'root',front,[(t,tuple(n*d),Z) for t,d in lifts])
        box(plate,tuple(-.125*n),dims(.999,.25),faces('sticky' if sticky else 'rim','underside','grip' if sticky else 'face'))
        joint(shaft,'root',tuple(f-.25*n),[(t,Z,Z,dims(1,max(.001,d))) for t,d in lifts])
        box(shaft,tuple(n*.5),dims(.25,1),faces('rod','handle','handle'))
        if load:
            length=.5 if load=='slab' else 1
            box(plate,tuple(n*length*.5),dims(.998,length),'brick' if load=='slab' else load)
    if kind=='jump':
        for i,x in enumerate((-1,0,1)):
            piston('Floor'+str(i),(x,0,0),'U')
        for side in (-1,1):
            x=side*2
            cube((x,0,-.5),'brick')
            dust('Trace'+str(side),x,0,0,True)
            cube((x,-1,.5),'brick')
            torch('Torch'+str(side),x,-1,1)
    elif kind=='slide':
        for side in (-1,1):
            x=side*2
            for h,material in enumerate(['moss','brick','brick','brick']):
                if h==2:lamp('Light'+str(side),(x,0,h+.5))
                else:cube((x,0,h+.5),material)
            dust('Trace'+str(side),x,0,4)
        for i,x in enumerate((-1,0,1)):
            piston('Roof'+str(i),(x,0,3),'D',True,'slab')
            dust('Bus'+str(i),x,0,4)
    elif kind=='piston':
        for i in range(2):
            piston('Wall'+str(i),(1.5,0,.5+i),'L',True,'moss' if not i else 'brick')
        lamp('Light',(2,-1,.5))
        dust('Trace',2,-1,1,True)
        cube((2,1,.5),'brick')
        torch('Torch',2,1,1)
    elif kind=='collapse':
        # One pair of three oak trapdoors. The strips are 3/16 block thick.
        for side in (-1,1):
            for y in (-.5,.5):
                cube((2*side,y,-.5),'brick')
                dust('Bus'+str(side)+str(y),side*2,y,0,True)
            cube((side*2,-1.5,.5),'brick')
            torch('Torch'+str(side),side*2,-1.5,1)
        for side in (-1,1):
            for idx,x in enumerate((-1,0,1)):
                name=('Near' if side<0 else 'Far')+str(idx)
                start=38+(2 if side>0 else 0)
                arc=[(1,0),(start,0),(start+2,19),(start+4,55),(start+6,84),(start+7,90),
                     (96,90),(98,71),(100,37),(102,7),(103,0),(121,0)]
                keys=[(t,(0,0,.1875*sin(radians(deg))),(side*deg,0,0)) for t,deg in arc]
                joint(name,'root',(x,side,-.1875),keys)
                def panel(u,v,w,d,mat,z=1.5,h=3):
                    box(name,((u-8)/16,-side*v/16,z/16),(w/16,d/16,h/16),'rs_'+mat)
                # Four window openings, oak rails and dark hinge pins, on a 16-pixel grid.
                for v in (1.5,8,14.5):
                    dep=3 if v!=8 else 2
                    panel(8,v,15.98,dep,'oak')
                    panel(8,v-dep*.5+.33,15.98,.66,'edge',3.01,.02)
                    panel(8,v+dep*.5-.38,15.98,.76,'darkoak',3.01,.02)
                for u in (1.5,8,14.5):
                    w=3 if u!=8 else 2
                    for v in (5,11):
                        panel(u,v,w,4,'oak')
                        panel(u-w*.5+.4,v,.8,4,'edge',3.01,.02)
                        panel(u+w*.5-.4,v,.8,4,'darkoak',3.01,.02)
                for u in (2.5,13.5):
                    panel(u,1.5,2,2,'peg',3.04,.04)
                    panel(u,14.5,1,1,'peg',3.04,.04)
    else:raise KeyError(kind)
