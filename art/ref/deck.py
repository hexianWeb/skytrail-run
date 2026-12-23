"""F27 bridge study. Origin on the seam, +Y towards the wooden span."""


def _deck_study(block):
    from random import Random
    rng = Random(272)

    def tile(group, x, y, z, mat):
        block('Deck ' + group, (x, y, z), (1, 1, 1), mat)

    def masonry():
        return 'moss' if rng.random() < .112 else 'brick'

    def rail(x, y, end=False, across=False, mat='brick'):
        # Vanilla wall proportions. The full-size terminal pier sits 2 pixels higher.
        width = .5 if end else .375
        height = 1 if end else .875
        if end:
            block('Deck Wall caps', (x, y, .5), (.5, .5, 1), mat)
            for s in (-1,1):
                dx,dy = (s*.375,0) if across else (0,s*.375)
                block('Deck Wall caps',(x+dx,y+dy,.4375),
                      (.25,.375,.875) if across else (.375,.25,.875),mat)
        else:
            block('Deck Stone rails', (x,y,height/2),
                  (1,width,height) if across else (width,1,height), mat)

    # Position the nearest moss patches and darker oak boards by hand.
    moss = {(-2,-1),(-1,-1),(2,-1),(1,-2),(1,-3),(2,-4),(-2,-4)}
    oak = {(-1,0),(-1,4),(-1,5),(0,8),(1,8),(2,8),(1,11),(0,15),
           (0,16),(-2,21),(1,23),(0,26),(-1,27),(-1,31)}
    for row in range(-16,51):
        y = row+.5
        wood = 0 <= row < 32
        for x in range(-2,3):
            if wood:
                tile('Birch crossing',x,y,-.5, 'oak' if (x,row) in oak else 'birch')
            else:
                mat = ('moss' if (x,row) in moss else 'brick') if -5 <= row < 0 else masonry()
                tile('Stone crossing',x,y,-.5,mat)
                tile('Underside',x,y,-1.5,'brick')
        for x in (-2,2):
            if wood:
                block('Deck Oak posts',(x,y,.5),(.25,.25,1),'fence')
                for z in (.46875,.84375):
                    for s in (-1,1):
                        block('Deck Oak rails',(x,y+s*.3125,z),(.125,.375,.1875),'fence')
            elif row <= 45 or (x < 0 and row <= 49):
                rail(x,y,row in (-1,32,45),False, 'brick' if -5<=row<0 else masonry())
    for x in range(-2,3):
        rail(x, 50.5, x in (-2,2), True,masonry())

    def pier(x,y):
        # Shadowed high piers stop below the lower fascia.
        for z in range(-30,-3):
            for dx in (-1,0,1):
                for dy in (-1,0,1):
                    if dx or dy:
                        tile('Piers',x+dx,y+dy,z+.5,'darkbrick')
        for dx in (-2,2):
            block('Deck Corbels',(x+dx,y,-2.25),(1,4,.5),'darkbrick')
        block('Deck Corbels',(x,y,-2.5),(3,4,1),'darkbrick')

    def span(y,x0):
        for x in range(x0,51):
            for dy in range(-2,3):
                tile('Viaduct',x,y+dy,-.5,masonry())
                tile('Viaduct',x,y+dy,-1.5,'brick')
            for dy in (-2,2):
                if y != 22.5 or x not in (7,13,19):
                    rail(x,y+dy, x in (x0,50),True,masonry())
    span(48.5,3)
    span(22.5,4)
    for x,y in ((0,-9.5),(0,33.5),(0,48.5),(17,48.5),(35,48.5),(49,48.5),
                (6,22.5),(20,22.5),(34,22.5),(49,22.5)):
        pier(x,y)

    # Far side, three transverse piston housings and the end marker.
    for x in (7,13,19):
        for j in (-2,2):
            tile('Gate',x,22.5+j,.5,'darkbrick')
            tile('Gate',x,22.5+j,1.5,'carved')
        for j in range(-2,3):
            tile('Gate',x,22.5+j,2.5,'carved' if abs(j)==2 else 'brick')
        for j in (-1,0,1):
            block('Deck Pistons',(x,22.5+j,1.89),(.91,.91,.22),'fence')
    for x in (24,29,34):
        for dy in (-2,2):
            block('Deck Gold markers',(x,22.5+dy,-.25),(.62,1.015,.50),'gold')


_deck_study(block)
del _deck_study
