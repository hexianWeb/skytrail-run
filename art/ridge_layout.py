"""Seeded terrain for rehearsing landing, turning, lateral travel and chained actions.
The art study requests the skills to show, the seed chooses the actual dimensions."""
import math,random

def description(seed):
    r=random.Random(seed)
    side=r.choice([1,-1])
    edge=r.choice([-1,1])
    before=r.choice([6.5,7.5,8.5])
    near=r.choice([8,9,10])
    length=r.randint(5,7)
    gate=near+length+r.choice([7,8,9])
    after=gate+r.choice([6.5,7.5])
    second=after+r.choice([7,8])
    return dict(seed=seed,side=side,edge=edge,before=before,near=near,length=length,gate=gate,after=after,second=second,
                jt=r.randrange(19,25)+.5,radius=r.choice([1.3,1.5,1.65]),fork=r.choice([True,True,False]))

def geometry(spec,emit):
    r=random.Random(spec['seed']+182)
    h=spec['jt']
    sg=spec['side']
    edge=spec['edge']
    def piece(label,x,y,z,w,d,t,m):
        emit(label,(x,y,z),(w,d,t),m)
    def brick():return 'moss' if r.random()<.135 else 'brick'
    def plank():return 'birch' if r.random()<.91 else 'oak'
    def pier(x,y):
        piece('Piers',x,y,-14.5,2.94,2.94,23,'darkbrick')
        for i in (-1,1):
            piece('Piers',x+i*1.53,y,-14.5,.25,2,23,'brick')
            piece('Piers',x,y+i*1.53,-14.5,2,.25,23,'brick')
        piece('Piers',x,y,-2.5,3.75,3.75,1,'darkbrick')
        piece('Piers',x,y,-1.5,4.5,4.5,1,'brick')
    def rail(label,x,y,along,wood=False,torch=False):
        def b(z,w,d,ht,m):
            piece(label,x,y,z,d if along else w,w if along else d,ht,m)
        if wood:
            b(.48,.25,.25,.96,'fence')
            for level in (.43,.79):b(level,.126,1,.164,'fence')
        elif torch:
            b(.49,.54,1,.98,brick())
        else:b(.36,.37,1,.72,brick())
        if torch:
            b(1.25,.125,.125,.54,'rs_handle')
            b(1.55,.21,.21,.23,'rs_litcore')
            b(1.64,.14,.14,.125,'rs_littip')
    # Cut two complete rows from the stone span. Empty rows never receive rails.
    for j in range(-32,-2):
        y=h+j
        if abs(j+spec['before'])<1:continue
        lab='Takeoff' if j+spec['before']<0 else 'Landing'
        for x in range(-2,3):
            m=brick()
            if abs(x)==1 and j+spec['before']==1.5:m='gold'
            piece(lab,x,y,-.5,1,1,1,m)
        for x in (-2.12,2.12):
            rail(lab,x,y,False,False,abs(j+spec['before'])==1.5)
    pier(0,h-14)
    # Both a blind corner and a T can be assembled from the same junction.
    def junction(label,cx,cy,is_t):
        for j in range(-2,3):
            for i in range(-2,3):
                m='carved' if i==0 and j==0 else brick()
                if i==2*sg and abs(j)==1:m='gold'
                piece(label,cx+i,cy+j,-.5,1,1,1,m)
            rail(label,cx+j,cy+2.18,True,False,j in (-2,2))
            if not is_t:rail(label,cx-2.18*sg,cy+j,False)
    junction('Junction',0,h,spec['fork'])
    pier(0,h)
    if spec['fork']:
        for i in range(3,38):
            for j in range(-2,3):piece('Branch',-sg*i,h+j,-.5,1,1,1,brick())
            for j in (-2.15,2.15):rail('Branch',-sg*i,h+j,True,False,i in (5,19,36))
        for i in (12,25,36):pier(-sg*i,h)
    # Right/left half-span and a pair of independent breaks.
    gate=spec['gate']
    g1,g2=spec['after'],spec['second']
    a,b=spec['near'],spec['near']+spec['length']
    for i in range(3,int(g2)+23):
        if min(abs(i-g1),abs(i-g2))<1:continue
        x=i*sg
        if i>g1:
            lab='Ridge' if i<g2 else 'Exit'
            if i<g2:
                # Rough blocky buttress, smooth running surface. No lip on the landing.
                width=1 if abs(i-g1)<2 or abs(i-g2)<2 else r.choice([1,1,2])
                for j in range(-width,width+1):
                    mat='moss' if abs(j)<2 else 'rock'
                    if i-g1==1.5 and not j:mat='gold'
                    piece(lab,x,h+j,-.5,1,1,1,mat)
                    drop=r.randint(3,6)
                    piece(lab,x,h+j,-1-drop*.5,1,1,drop,'rock')
                    if abs(j)==width:
                        piece(lab,x,h+j+(1 if j>0 else -1),-1.0-r.random(),1,1,1.7,'rock')
                continue
            for j in range(-2,3):piece(lab,x,h+j,-.5,1,1,1,'gold' if i-g2==1.5 and abs(j)==1 else brick())
            for j in (-2.12,2.12):rail(lab,x,h+j,True,False,i-g2 in (1.5,10.5))
            continue
        partial=a<=i<b
        wood=i<gate-2 or i>gate+2
        lab='Edge' if partial else 'Approach' if i<a else 'Recovery' if i<gate-2 else 'ArchDeck' if not wood else 'Runout'
        for j in range(-2,3):
            if partial and j*(-edge)<=0:continue
            piece(lab,x,h+sg*j,-.5,1,1,1,plank() if wood else brick())
        for j in (-1,1):
            if i==gate or (partial and j!=-edge):continue
            rail(lab,x,h+sg*j*2.25,True,wood,False)
        if partial:
            j=-edge*sg
            piece(lab,x,h+j*.75,-1.23,1,.48,.46,'log')
            if i in (a,b-1):piece(lab,x,h+j*1.5,-1.19,.31,2,.38,'fence')
    for i in (a-3,gate,int(g2+5),int(g2+18)):pier(sg*i,h)
    # A small amount of supporting rock beneath the exposed ledge.
    x=sg*round((g1+g2)*.5)
    for j in (-1,0,1):
        height=r.randint(20,24)
        piece('Crag',x+j,h,-5-.5*height,1,2.7,height,'rock')
    # A detached corner is useful for checking and exporting both junction variants.
    junction('CornerSample',0,h+29,False)
