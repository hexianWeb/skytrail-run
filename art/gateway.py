"""Canyon sluice. The host's box() batches each part into an editable mesh."""


def _canyon_sluice(emit):
    from random import Random

    rng = Random(7104)
    stone = ('#819192', '#98A1A0', '#95A19C', '#889897', '#98A4A1')
    moss = ('#546C37', '#6A8639', '#829E46', '#A5B94B')
    teal, dark, gold = '#25776F', '#183940', '#CD8735'

    def b(name, x, y, z, w, d, h, col, g=0):
        emit('Gate • ' + name, (x, y+10, z), (w, d, h), col, glow=g)

    # The lintel sits in two copper shoes. Clear space below is 1.30 blocks.
    beam = '01 Lintel'
    b(beam, 0, 0, 1.845, 4.10, .64, 1.09, dark)
    b(beam, 0, 0, 1.34, 3.81, .78, .08, '#613B27')
    b(beam, 0, 0, 1.405, 3.81, .76, .05, '#F2B651')
    b(beam, 0, 0, 2.32, 3.84, .752, .072, gold)
    for i in range(-3, 4):
        x = i * .54
        b(beam, x, 0, 2.412, .527, .805, .125, rng.choice(stone))
        for j in range(3):
            b(beam, x+rng.uniform(-.19,.19), rng.uniform(-.32,.32), 2.477,
              .093, .073, .007, rng.choice(('#788988', '#B2BBAE')))
    for side in (-1, 1):
        # A contrasting dark recess keeps the glow legible against the sun.
        b(beam, 0, side*.333, 1.858, 3.72, .032, .848, '#122932')
        for sign in (-1, 1):
            for x in (.72, 1.48):
                b(beam, sign*x, side*.356, 1.86, .08, .092, .848, teal)
                for z in (1.506, 2.21):
                    b(beam, sign*x, side*.386, z, .113, .095, .134, '#D49943')
            for row in range(4):
                b(beam, sign*1.676, side*.38, 1.545+row*.21,
                  .283, .09, .169, ('#377C76', '#27645E')[row%2])
        # Pixel chevrons are contiguous strips; large centre marker and two echoes.
        for x0, step, count, top in ((0,.146,4,2.245),(-1.10,.087,3,2.085),(1.10,.087,3,2.085)):
            for i in range(-count, count+1):
                x = x0+i*step
                z = top-(count-abs(i)+.96)*step
                sym = '02 Down signal'
                b(sym,x,side*.366,z-.022, step*.998, .058,step*2.34,'#9E431C')
                b(sym,x,side*.397,z-.037,step*.998,.058,step*1.45,'#FF9B13',.95)
                b(sym,x,side*.399,z+step*.60,step*.998,.060,step*.69,'#FFE882',2.25)

    for sign in (-1,1):
        post = '03 West pier' if sign < 0 else '04 East pier'
        x = 2.25*sign
        def p(dx, y, z, w, d, h, col, g=0):
            b(post, x+sign*dx, y, z, w, d, h, col, g)

        p(0,0,.105,1.07,1.28,.21,'#55676D')
        p(0,0,.275,1.01,1.18,.13,'#A8B3AD')
        p(0,0,1.565,.842,.96,2.45,'#4B5D60')
        # Quoined masonry with inset chips. Alternating full and half blocks.
        for row in range(6):
            z = .545+.404*row
            halves = (row+int(sign>0))%2
            for k in range(halves+1):
                width = .9/(halves+1)
                dx = (k-halves*.5)*width
                p(dx,0,z,width-.012,1.035,.39,rng.choice(stone))
                for j in range(3):
                    p(dx+rng.uniform(-.34,.34)*width,-.52,z+rng.uniform(-.13,.13),
                      rng.choice((.056,.11)),.01,.055,rng.choice(('#AAB6AF','#778887','#67797C')))
            for j in range(3):
                p(.454,rng.uniform(-.41,.41),z+rng.uniform(-.14,.14),
                  .016,.119,.052,rng.choice(('#B5BDB9','#728789')))
        for z in (.53, 2.53):
            p(0,0,z,.967,1.098,.126,'#285957')
            p(0,0,z+.055,.982,1.111,.037,'#60A997')
        for side in (-1,1):
            def facing(dx, depth, z, w, d, h, col, g=0):
                p(dx,side*depth,z,w,d,h,col,g)
            # Bronze-banded sockets and redstone warning lenses.
            facing(0,.559,1.838,.684,.158,1.262,'#63492C')
            facing(0,.613,1.838,.588,.118,1.144,teal)
            facing(0,.662,1.838,.405,.057,.945,dark)
            for z in (1.348,2.328):
                facing(0,.68,z,.25,.071,.086,'#FFC664')
            for z in (1.675,2.011):
                facing(0,.691,z,.295,.10,.249,'#B6321B')
                facing(0,.746,z,.206,.026,.17,'#FF5216',2.2)
                facing(0,.76,z+.033,.115,.012,.065,'#FFCB59',3.0)
            for dx in (-.265,.265):
                for z in (1.37,2.30):
                    facing(dx,.684,z,.082,.068,.082,'#ECAF56')
        p(0,0,2.823,1.007,1.166,.138,'#536967')
        p(0,0,2.968,1.097,1.267,.152,'#B2B9AB')
        p(0,0,3.098,.882,1.05,.108,'#3C7970')
        p(0,0,3.183,.754,.919,.062,'#E4A743')
        p(0,0,3.29,.592,.754,.152,'#376960')
        p(0,0,3.412,.325,.441,.092,'#FFB432',.45)
        # Ivy collects along the outer lip; avoid the warning signal.
        for k in range(4):
            dx = .432-k*.093
            length = (7,10,4,2)[k] if sign==-1 else (4,3,1,1)[k]
            for j in range(length):
                if j>1 and rng.random()<.12:
                    continue
                y = -.635 if j<3 else (-.596 if j==3 else -.555)
                p(dx,y,3.028-j*.095,.094,.077,.098,rng.choice(moss))
            p(dx,-.536,3.056,.09,.194,.04,rng.choice(moss))
        for j in range(9):
            p(rng.uniform(.2,.473),-.6,.362,.084,.085,.086,rng.choice(moss))


_canyon_sluice(box)
del _canyon_sluice
