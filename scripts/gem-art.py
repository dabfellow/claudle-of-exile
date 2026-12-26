"""Draws the skill and support gems and the plain symbols on them, in the same 36x36 pixel style as the items.
python scripts/gem-art.py"""
import importlib.util, math
from pathlib import Path
import numpy as np

spec = importlib.util.spec_from_file_location('orbs', Path(__file__).with_name('orb-art.py')); orbs = importlib.util.module_from_spec(spec); spec.loader.exec_module(orbs)
Art, ITEMS, R, N, X, Y, rgb = orbs.Art, orbs.ITEMS, orbs.R, orbs.N, orbs.X, orbs.Y, orbs.rgb
OUT = ITEMS / 'gems'
R['str'] = [rgb(c) for c in '4c0d12 87202a bc3a3c e4675a ffb39a'.split()]
R['dex'] = [rgb(c) for c in '0c3a20 1f6b35 389a49 6cc768 c4f3a4'.split()]
R['int'] = [rgb(c) for c in '14235e 27479c 3f72d2 74a6f4 c8e4ff'.split()]

def cut(rim, table, ramp, name):
    """A cut stone seen from above: a flat table in the middle and a ring of facets, each lit by which way it leans."""
    a = Art(); n = len(rim)
    for i in range(n):
        p, q, u, v = rim[i], rim[(i + 1) % n], table[(i + 1) % n], table[i]
        mx, my = (p[0] + q[0]) / 2 - 18, (p[1] + q[1]) / 2 - 18; k = math.hypot(mx, my)
        a.poly([p, q, u, v], ramp, float(np.clip(.44 - (mx * .55 + my * .75) / k * .42, .04, .86)))
    a.poly(table, ramp, .45); a.save(OUT / f'{name}.png')

for ramp in ('str', 'dex', 'int'):
    hexa = lambda w, h: [(18, 18 - h), (18 + w, 18 - h * .5), (18 + w, 18 + h * .5), (18, 18 + h), (18 - w, 18 + h * .5), (18 - w, 18 - h * .5)]
    cut(hexa(14, 16.8), hexa(10, 12), ramp, ramp)
    octa = lambda r: [(18 + r * math.cos(math.radians(22.5 + 45 * i)), 18 + r * math.sin(math.radians(22.5 + 45 * i))) for i in range(8)]
    cut(octa(16.4), octa(11.6), ramp, f'{ramp}-support')

W = [rgb('cfd6e6'), rgb('ffffff')]
SYMBOLS = {}
def symbol(f): SYMBOLS[f.__name__.rstrip('_')] = f; return f
hi, lo = .9, .1
L = lambda a, *p, w=2.2, t=hi: a.line(list(p), w, W, t)
P = lambda a, *p, t=hi: a.poly(list(p), W, t)
def D(a, x, y, r, t=hi): return a.paint(np.hypot(X - x, Y - y) <= r, t, W)
def cutout(a, m): a.a[m] = 0

@symbol
def sword(a): P(a, (25, 9), (27, 11), (17, 22), (14, 19)); L(a, (12, 18), (18, 24), w=2.4, t=lo); L(a, (14, 22), (10.5, 25.5), w=2.6)
@symbol
def swords(a):
    L(a, (11, 10), (24, 24), w=2.6, t=lo); L(a, (25, 10), (12, 24), w=2.6); L(a, (10, 20), (15, 25), w=1.8); L(a, (26, 20), (21, 25), w=1.8, t=lo)
@symbol
def hammer(a): L(a, (18, 14), (18, 27), w=2.8, t=lo); P(a, (10, 10), (26, 10), (26, 17), (10, 17))
@symbol
def axe(a): L(a, (18, 9), (18, 28), w=2.6, t=lo); P(a, (17, 12.5), (9.5, 8.5), (9.5, 20.5), (17, 16.5)); P(a, (19, 12.5), (26.5, 8.5), (26.5, 20.5), (19, 16.5))
@symbol
def slam(a): P(a, (15.5, 8), (20.5, 8), (20.5, 16), (24, 16), (18, 22.5), (12, 16), (15.5, 16)); L(a, (9, 26), (27, 26), w=2.4, t=lo); L(a, (9, 22), (11, 24), w=1.8, t=lo); L(a, (27, 22), (25, 24), w=1.8, t=lo)
@symbol
def blood(a): P(a, (18, 8), (24, 19), (12, 19)); D(a, 18, 20.5, 6.2); D(a, 16, 21.5, 1.7, lo)
@symbol
def shield(a): P(a, (18, 8), (26, 11), (25, 20), (18, 27.5)); P(a, (18, 8), (10, 11), (11, 20), (18, 27.5), t=lo)
@symbol
def shout(a):
    P(a, (8.5, 9), (13, 9), (17, 17), (26, 14), (28, 24), (17, 24), (11, 18)); L(a, (15, 20.5), (19, 15.5), w=1.6, t=lo); L(a, (22.4, 14.5), (23.6, 24), w=1.8, t=lo)
@symbol
def fist(a):
    for i in range(4): P(a, (10 + i * 4, 10), (13.2 + i * 4, 10), (13.2 + i * 4, 17), (10 + i * 4, 17))
    P(a, (10, 18), (25.2, 18), (23, 26), (13, 26), t=lo); P(a, (10, 18), (19, 18), (19, 21), (10, 21))
@symbol
def heart(a): D(a, 14.2, 15, 4.6); D(a, 21.8, 15, 4.6); P(a, (10.3, 17.5), (25.7, 17.5), (18, 26.5))
@symbol
def broken(a): heart(a); L2 = Art(); L2.line([(19.5, 9), (16, 15), (20.5, 18), (17, 28)], 2, W, 1); cutout(a, L2.a[..., 3] > 0)
@symbol
def flame(a): P(a, (19, 7), (25, 17), (25, 23), (11, 23), (11.5, 16), (14.5, 18)); D(a, 18, 21.5, 6.6); D(a, 18.5, 23, 3, lo)
@symbol
def dagger(a): P(a, (18, 28), (15, 23), (15, 15), (21, 15), (21, 23)); L(a, (12, 14), (24, 14), w=2.2, t=lo); L(a, (18, 13), (18, 9), w=2.6)
@symbol
def bow(a): a.ring(12, 18, 10, 1.5, W, -68, 68); L(a, (15.6, 9), (15.6, 27), w=1.1, t=lo); L(a, (10, 18), (25, 18), w=1.4); P(a, (28, 18), (23.5, 15), (23.5, 21))
@symbol
def arrows(a):
    for o, t in ((-6, lo), (0, hi), (6, lo)): L(a, (18 + o, 27 - abs(o) * .5), (18 + o, 13 + abs(o) * .5), w=1.8, t=t); P(a, (18 + o, 8 + abs(o) * .5), (21.4 + o, 14 + abs(o) * .5), (14.6 + o, 14 + abs(o) * .5), t=t)
@symbol
def swift(a):
    for x, t in ((9, lo), (15, hi), (21, lo)): L(a, (x, 11), (x + 6, 18), (x, 25), w=2.8, t=t)
@symbol
def star(a):
    for g in range(4): a.spike(18, 18, g * 90, 0, 10.5, 3, W)
@symbol
def skull(a): D(a, 18, 16, 7.4); P(a, (14, 20), (22, 20), (22, 26.5), (14, 26.5)); cutout(a, (np.hypot(X - 15, Y - 17) < 2.1) | (np.hypot(X - 21, Y - 17) < 2.1) | (abs(X - 18) < .6) & (Y > 23))
@symbol
def bolt(a): P(a, (20.5, 7.5), (11.5, 20), (17, 20), (15, 28.5), (24.5, 15.5), (19, 15.5))
@symbol
def snow(a):
    for g in (0, 60, 120):
        c, s = math.cos(math.radians(g + 90)), math.sin(math.radians(g + 90)); L(a, (18 - 10 * c, 18 - 10 * s), (18 + 10 * c, 18 + 10 * s), w=1.8)
        for k in (-6.8, 6.8): D(a, 18 + k * c, 18 + k * s, 2.1)
@symbol
def shard(a): P(a, (18, 7), (22.5, 15), (18, 29)); P(a, (18, 7), (13.5, 15), (18, 29), t=lo); P(a, (25, 15), (27.5, 19), (25, 26), (22.8, 20)); P(a, (11, 15), (8.5, 19), (11, 26), (13.2, 20), t=lo)
@symbol
def wave(a):
    for y, t in ((12.5, hi), (18.5, lo), (24.5, hi)): L(a, *[(9 + i, y + 2 * math.sin(i / 18 * math.tau * 1.5)) for i in range(19)], w=2.4, t=t)
@symbol
def vial(a): P(a, (15.5, 9), (20.5, 9), (20.5, 15), (25.5, 24), (23.5, 27), (12.5, 27), (10.5, 24), (15.5, 15), t=lo); P(a, (13.5, 20), (22.5, 20), (25, 24.5), (23.5, 27), (12.5, 27), (11, 24.5)); L(a, (14, 8.5), (22, 8.5), w=2)
@symbol
def crown(a): P(a, (9.5, 11), (14, 16), (18, 9), (22, 16), (26.5, 11), (24.5, 23), (11.5, 23)); L(a, (12, 26), (24, 26), w=2.2, t=lo)
@symbol
def book(a): P(a, (18, 12), (26.5, 10), (26.5, 24), (18, 26.5)); P(a, (18, 12), (9.5, 10), (9.5, 24), (18, 26.5), t=lo)
@symbol
def glass(a): P(a, (11.5, 9), (24.5, 9), (18.8, 18), (24.5, 27), (11.5, 27), (17.2, 18), t=lo); P(a, (13, 27), (23, 27), (18, 21)); L(a, (10.5, 9), (25.5, 9), w=2.2); L(a, (10.5, 27), (25.5, 27), w=2.2)
@symbol
def cross(a): P(a, (15.2, 9), (20.8, 9), (20.8, 27), (15.2, 27)); P(a, (9, 15.2), (27, 15.2), (27, 20.8), (9, 20.8))
@symbol
def eye(a): P(a, (7.5, 18), (13, 12.6), (23, 12.6), (28.5, 18), (23, 23.4), (13, 23.4)); cutout(a, (np.hypot(X - 18, Y - 18) < 4)); D(a, 18, 18, 1.9)
@symbol
def totem(a):
    P(a, (12.5, 8), (23.5, 8), (23.5, 17), (12.5, 17)); P(a, (13.5, 18), (22.5, 18), (22.5, 28), (13.5, 28), t=lo); P(a, (12.5, 9), (8.5, 7), (8.5, 12), (12.5, 14)); P(a, (23.5, 9), (27.5, 7), (27.5, 12), (23.5, 14))
    cutout(a, (abs(Y - 11.8) < 1.2) & ((abs(X - 15.5) < 1.2) | (abs(X - 20.5) < 1.2)) | (abs(Y - 22) < .7) & (abs(X - 18) < 3))
@symbol
def mark(a):
    a.ring(18, 18, 7, 1.3, W); D(a, 18, 18, 2)
    for g in range(0, 360, 90): c, s = math.cos(math.radians(g)), math.sin(math.radians(g)); L(a, (18 + 5.6 * c, 18 + 5.6 * s), (18 + 10 * c, 18 + 10 * s), w=1.9)
@symbol
def void(a): L(a, *orbs.swirl(1.6, 1, 10, .6), w=2.3)
@symbol
def chain(a): a.ring(14, 14, 4.2, 1.3, W); a.ring(22, 22, 4.2, 1.3, W); L(a, (15.6, 15.6), (20.4, 20.4), w=2.4, t=lo)
@symbol
def anchor(a): a.ring(18, 10, 2.4, 1.1, W); L(a, (18, 13), (18, 26), w=2.4); L(a, (13.4, 15.5), (22.6, 15.5), w=2); a.ring(18, 18.5, 8.2, 1.3, W, 15, 165)
@symbol
def moon(a): D(a, 17, 18, 9.4); cutout(a, np.hypot(X - 21.5, Y - 15.5) < 7.6)
@symbol
def pact(a): P(a, (18, 8), (26, 13), (26, 23), (18, 28), (10, 23), (10, 13), t=lo); P(a, (18, 12), (22.5, 18), (18, 24), (13.5, 18))
@symbol
def plus(a):
    P(a, (18, 8), (25, 16), (11, 16)); P(a, (18, 14.5), (25, 22.5), (11, 22.5), t=lo); L(a, (12, 26), (24, 26), w=2.4)
for name, f in SYMBOLS.items():
    a = Art(); f(a); a.save(OUT / 'symbols' / f'{name}.png', '1a1420')
print(len(SYMBOLS), 'symbols')

# the stones on the Gemcutting page: brilliant cuts for skills, step cuts for supports, and an uncut lump
BENCH = Path(__file__).parent.parent / 'public/assets/gemcutting'
def side_on(ramp, name):
    a = Art(); T = [(9, 8), (14.5, 6), (21.5, 6), (27, 8)]; G = [(3, 15), (11.5, 16), (24.5, 16), (33, 15)]; tip = (18, 33)
    for p, t in (([T[0], T[1], G[1], G[0]], .82), ([T[1], T[2], G[2], G[1]], .62), ([T[2], T[3], G[3], G[2]], .4)): a.poly(p, ramp, t)
    for p, t in (([G[0], G[1], tip], .62), ([G[1], G[2], tip], .42), ([G[2], G[3], tip], .1)): a.poly(p, ramp, t)
    a.poly([(12, 8), (16, 7.4), (13.4, 13), (8, 13)], ramp, .95).save(BENCH / f'{name}.png')
def step(ramp, name):
    a = Art(); box = lambda w, h, c: [(18 - w + c, 18 - h), (18 + w - c, 18 - h), (18 + w, 18 - h + c), (18 + w, 18 + h - c), (18 + w - c, 18 + h), (18 - w + c, 18 + h), (18 - w, 18 + h - c), (18 - w, 18 - h + c)]
    for (w, h, c), (u, v, d) in (((12.5, 15.5, 5), (9.4, 12, 4)), ((9.4, 12, 4), (6, 8.4, 2.6))):
        p, q = box(w, h, c), box(u, v, d)
        for i, t in enumerate((.72, .4, .24, .1, .12, .3, .62, .9)): a.poly([p[i], p[(i + 1) % 8], q[(i + 1) % 8], q[i]], ramp, t)
    a.poly(box(6, 8.4, 2.6), ramp, .48).poly([(13, 10.5), (17, 10.5), (12.6, 17)], ramp, .85).save(BENCH / f'{name}.png')
R['violet'], R['honey'] = R['purple'], R['amber']
for name, ramp in (('ruby', 'str'), ('emerald', 'dex'), ('sapphire', 'int'), ('amethyst', 'violet'), ('amber', 'honey')): side_on(ramp, name)
for name, ramp in (('ruby', 'str'), ('emerald', 'dex'), ('sapphire', 'int')): step(ramp, f'{name}-support')
a = Art(); R['rough'] = [rgb(c) for c in '1d2440 39507c 5f82b4 95b8dc d8ecfa'.split()]
for p, t in (([(6, 14), (15, 5), (18, 17), (9, 24)], .85), ([(15, 5), (26, 7), (24, 16), (18, 17)], .62), ([(26, 7), (32, 18), (24, 16)], .4), ([(18, 17), (24, 16), (32, 18), (27, 29), (19, 26)], .3), ([(9, 24), (18, 17), (19, 26), (12, 31)], .5), ([(19, 26), (27, 29), (12, 31)], .1)): a.poly(p, 'rough', t)
a.save(BENCH / 'rough-gem.png')
