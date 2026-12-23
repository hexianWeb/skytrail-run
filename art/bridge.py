"""Ashlar, moss insets, braziers and the joints of the ravine viaduct."""
from random import Random
r=Random(5139)
stone=['#aaa999','#bcb9a3','#c2bda9','#b5b39f','#c8c3ae','#b7b8a7']
dark=['#656e6a','#75807c','#838983','#727976']
lichen=['#8e9a50','#98a952','#9fab68','#7e9147','#b6bd67']
def bridge():
    name='Trail • 01  Travertine'
    box('Trail • 02  Mortar',(0,5,-.55),(5.5,40, .84),'#62665b')
    for j in range(-15,26):
        y=j+.5
        for col in range(5):
            x=(col-2)*.92
            c=r.choice(stone)
            box(name,(x,y,-.092),(.91,.988,.18),c)
            if -5<j<17:
                for a in range(r.randint(5,11)):
                    w=r.choice([1,1,2,2,3])
                    xc=r.randrange(0,14-w)
                    yc=r.randrange(0,15)
                    cc=r.choice(['#b9b49c','#b4b299','#c4c1a9','#cfceb9','#a9a895','#a2a28d'])
                    box('Trail • 03  Flecks',(x+(xc+w*.5-7)*.064,y+(yc-7)*.064,-.001+.00009*a),(w*.064,.064,.003),cc)
                if r.random() < .26:
                    for a in range(10):
                        xc=r.randint(-6,6)
                        yc=r.randint(5,7)
                        box('Trail • 04  Lichen',(x+xc*.064,y+yc*.064,.001+a*.00008),(.082,.069,.005),r.choice(lichen))
        for sign in (-1,1):
            if (j>21 and sign>0) or j in (9,10): continue
            x=sign*2.53
            box('Trail • 05  Curb',(x,y,.14),(.45,.994,.57),r.choice(dark))
            box('Trail • 06  Capstones',(x,y,.486),(.52,.989,.124),r.choice(stone))
            for i in range(3):
                box('Trail • 07  Revetment',(x-sign*.229,y-.31+i*.31,.32),(.012,.269,.045),r.choice(dark))
            if j%4==1:
                box('Trail • 06  Capstones',(x,y,.526),(.62,.62,.462),'#63756f')
                box('Trail • 06  Capstones',(x,y,.815),(.713,.71,.141),'#adb29e')
            if -6<=j<=17 and r.random()<.72:
                for a in range(r.randint(6,18)):
                    box('Trail • 04  Lichen',(sign*(2.25-r.randrange(4)*.075),y+(r.randrange(12)-6)*.075,.002+a*.00005),(.084,.092,.008),r.choice(lichen))
            if j in [-4,3,16,23]:
                lamp(sign*2.53,y)
    def course(x,y,w,d):
        box('Trail • 08  Causeway',(x,y,-.76),(w,d,1.35),'#687471')
        box('Trail • 08  Causeway',(x,y,-.113),(w+.1,d+.1,.216),'#c7bfa7')
    def rail(x,y,w,d):
        box('Trail • 09  Cornice',(x,y,.21),(w,d,.46),'#81908b')
        box('Trail • 09  Cornice',(x,y,.49),(w+.08,d+.08,.123),'#bebfab')
    def pier(x,y):
        k='Trail • 10  Piers'
        box(k,(x,y,-13.21),(2.35,2.35,26),'#667476')
        for i in range(4):
            box(k,(x,y,-.98-.54*i),(4.65-i*.59,4.65-i*.59,.59),r.choice(dark))
        for i in range(6):
            box(k,(x,y,-3.12-i*4.5),(2.58,2.58,.24),'#4e5b60')
    course(15,25,27.5,5.5)
    course(26,42.45,5.5,29.51)
    course(-8,60,73.5,5.5)
    rail(10.6,27.5,26.6,.48)
    rail(12.97,22.5,21.5,.48)
    rail(28.52,42.47,.48,39.9)
    rail(23.53,42.47,.48,29.6)
    for y in [57.5,62.5]:rail(-10.47,y,68,.48)
    for y in [-13,-4,5,15,25]:pier(0,y)
    for x in [8.6,17.3,26]:pier(x,25)
    for y in [34,43,52,60]:pier(26,y)
    for x in range(-43,25,8):pier(x,60)
    for x in range(-42,25,6):lamp(x,62.53)
    for x in range(4,24,6):lamp(x,27.53)
def lamp(x,y):
    key='Lamps • %d  %d'%(x,y)
    def p(z,w,h,c,glow=0,d=None):box(key,(x,y,z),(w,d or w,h),c,glow=glow)
    p(.59,.59,.73,'#687c78')
    p(.94,.67,.14,'#b5b398')
    p(1.12,.205,.31,'#603721')
    p(1.26,.29,.095,'#2d4743')
    p(1.34,.4,.08,'#bf7426')
    p(1.554,.304,.369,'#ffbc35',2.2)
    p(1.575,.31,.205,'#ffde67',3.6)
    for i in [-1,1]:
        for j in [-1,1]:box(key,(x+.159*i,y+.154*j,1.55),(.039,.043,.395),'#5a392b')
    p(1.774,.43,.09,'#214e4b')
    p(1.856,.28,.083,'#33847c')
    p(1.94,.12,.097,'#ffbf4e')
bridge()
for i,(x,y,z,w) in enumerate([(-24,66,17,15),(17,52,13.6,10),(-7,72,19,4),(38,60,12,23),(-43,66,12,20),(-8,83,14,10),(7,60,15.6,6)]):
    grp='Sky • %02d'%i
    for j in range(6):
        box(grp,(x+r.uniform(-.5,.5)*w,y+r.randrange(-2,3),z+r.randrange(-1,2)*.4),(w*r.uniform(.25,.95),r.randrange(2,5),r.uniform(.42,1.17)),'#f5fdff',glow=.32)
