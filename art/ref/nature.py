"""Seeded, top-row-first pixel tiles for the midday mountain valley."""
from random import Random


def make_nature():
    rng = Random(41237)

    def colors(s):
        return ['#' + c for c in s.split()]

    def tile(fn):
        return [[fn(x, y) for x in range(16)] for y in range(16)]

    def dab(a, pigment, n, dx, dy):
        for _ in range(n):
            x, y = rng.randrange(16), rng.randrange(16)
            c = rng.choice(pigment)
            w, h = rng.randint(1, dx), rng.randint(1, dy)
            for v in range(h):
                for u in range(w):
                    a[(y + v) % 16][(x + u) % 16] = c

    turf = colors('718E32 849D3B 91A943 97B047 9FBA4D A9C455 B8CD64')
    grass = tile(lambda x, y: rng.choice(turf[1:6]))
    dab(grass, turf[2:5], 38, 3, 2)
    dab(grass, turf, 42, 2, 1)
    soil = colors('653E29 76482F 845333 925D3E A36C47 B68054 C39263')
    earth = tile(lambda x, y: rng.choice(soil[1:6]))
    dab(earth, soil, 41, 2, 2)
    dab(earth, colors('735849 806959 94857B BE9A73 624636'), 13, 2, 1)
    depth = (3, 3, 4, 3, 2, 3, 5, 4, 3, 3, 4, 3, 2, 3, 4, 4)
    bank = [row[:] for row in earth]
    for x, h in enumerate(depth):
        for y in range(h):
            bank[y][x] = grass[y][x] if y == 0 else rng.choice(turf[:4])
        bank[h][x] = rng.choice(colors('4C5024 525222 68502D 5E4626'))
        if h >= 4:
            bank[h - 1][x] = rng.choice(colors('5B6F2B 74832E 66692B'))

    slate = colors('73767C 7E8287 86898E 8A8D91 909297 989B9E A0A2A6')
    rock = tile(lambda x, y: rng.choice(slate[2:5]))
    dab(rock, slate[1:6], 42, 5, 2)
    dab(rock, slate, 29, 3, 1)
    dab(rock, slate[2:6], 36, 1, 1)
    snow = tile(lambda x, y: '#E6EDF4')
    dab(snow, colors('E0E9F2 D7E4F0 ECF3F8 EEF4FA DCE7F1'), 35, 3, 2)
    dab(snow, colors('F6FAFC D6E4EF CBD9E7'), 16, 2, 1)

    def crown(palette, fir):
        shade = colors(palette)
        a = tile(lambda x, y: rng.choice(shade[1:5]))
        dab(a, shade[:4], 42, 2 if fir else 3, 3 if fir else 2)
        # Small stepped clusters with light tips and occluded undersides.
        for _ in range(37):
            x, y = rng.randrange(16), rng.randrange(16)
            side = rng.choice((-1, 1))
            a[y][x] = rng.choice(shade[4:])
            a[(y + 1) % 16][(x + side) % 16] = rng.choice(shade[3:6])
            a[(y + (2 if fir else 1)) % 16][x] = rng.choice(shade[:3])
        for i in rng.sample(range(256), 25):
            a[i // 16][i % 16] = None
        return a

    oak = crown('2F4C17 476321 567822 698F28 80A834 9EBF41 C1D964', False)
    fir = crown('102E26 173F32 23543A 326442 45764E 618F62 81AA72', True)
    bark = colors('31261F 433122 503C2A 604731 6B5036 816043 967451')
    strips = (2, 1, 3, 4, 2, 3, 0, 2, 4, 5, 2, 1, 3, 4, 3, 5)
    log = tile(lambda x, y: bark[strips[x]])
    dab(log, bark[1:6], 54, 1, 7)
    dab(log, bark, 21, 1, 3)
    rings = colors('7E5030 B27840 B7864D D29E60 BE8C54 CA975E A67543 593E28')
    cap = tile(lambda x, y: rings[int(max(abs(x - 7.5), abs(y - 7.5)))])
    for _ in range(23):
        x, y = rng.randint(1, 14), rng.randint(1, 14)
        cap[y][x] = rng.choice(rings[1:7])
    water = tile(lambda x, y: '#348CB7')
    dab(water, colors('2679A8 2A85B3 409DC1 3C97BF 298BB2'), 47, 6, 2)
    dab(water, colors('63BCCF 4FADC8 61B7CD 85D3DD'), 13, 4, 1)
    return dict(grass_top=grass, grass_side=bank, dirt=earth, rock=rock,
                snow=snow, leaves=oak, spruce=fir, log=log, log_top=cap, water=water)
