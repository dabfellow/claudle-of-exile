"""Draws the eight picks of the Delve, in the same 36x36 pixel style as the items.
python scripts/tool-art.py"""
import importlib.util, math
from pathlib import Path
import numpy as np

spec = importlib.util.spec_from_file_location('orbs', Path(__file__).with_name('orb-art.py')); orbs = importlib.util.module_from_spec(spec); spec.loader.exec_module(orbs)
Art, ITEMS, R, N, X, Y, rgb = orbs.Art, orbs.ITEMS, orbs.R, orbs.N, orbs.X, orbs.Y, orbs.rgb
def ramp(name, cols): R[name] = [rgb(c) for c in cols.split()]
ramp('copper', '4a1c10 86401f bd6a35 e59a5c ffd2a0'); ramp('steel', '2b303a 555d6b 858f9f bcc6d2 f4f8fc'); ramp('mithril', '1f3a5c 3a6c9c 6aa6d2 a9dcf2 f2fdff')
ramp('adamant', '0c3328 17604a 2c9270 5fcf9f c6ffdf'); ramp('star', '6a4a1c b88530 f0c55a ffe9a4 fffdf0'); ramp('voids', '150a24 34175a 6a2fae ab63ee ecc4ff')
ramp('world', '12382e 1e6a58 35a07e 8ed992 f0f7b0'); ramp('heart', '4a0a18 8f1730 d23048 ff7272 ffd0c0')
ramp('ash', '3a2314 6b4425 996838 c08e52'); ramp('dark', '1d1420 3a2a38 5c4450 80666c'); ramp('pale', '5a4a3c 8f7a60 c4ae88 e8d8b4')

C = math.sqrt(.5)
def at(r, o):   # along the handle from its foot, and out to either side of it
    return 6.5 + C * r + C * o, 31.5 - C * r + C * o

def haft(a, wood, grip=None, w=3):
    a.line([at(0, 0), at(33, 0)], w, wood, .4); a.line([at(0, -.8), at(33, -.8)], 1.2, wood, .85)
    if grip:
        for r in (2, 5, 8): a.line([at(r, -1.4), at(r + 1.4, 1.4)], 1.7, grip, .5)

def head(a, metal, reach=16, thick=5.4, drop=7.5, base=25.5, chisel=False):
    """A curved head across the top of the handle, lit along its outer edge."""
    for s in (-1, 1):
        for i in range(24):
            u, v = i / 24, (i + 1) / 24; end = .82 if chisel and s > 0 else 1; f = lambda t: base - drop * t * t; g = lambda t: thick * (1 - t ** 1.6 * end) + .5
            q = lambda t, k: at(f(t) + g(t) * (k - .5), s * reach * t)
            a.poly([q(u, 0), q(v, 0), q(v, .52), q(u, .52)], metal, .3 if s < 0 else .12); a.poly([q(u, .5), q(v, .5), q(v, 1.02), q(u, 1.02)], metal, .72 if s < 0 else .5)
    for s, t0 in ((-1, .3), (-1, .42), (-1, .54), (1, .24)): x, y = at(base - drop * t0 * t0 + thick * .3, s * reach * t0); a.line([(x, y), (x, y)], 1.5, metal, .95)

def collar(a, metal, r=25.5, w=6, tall=5): a.poly([at(r - tall / 2, -w / 2), at(r + tall / 2, -w / 2), at(r + tall / 2, w / 2), at(r - tall / 2, w / 2)], metal, .4); a.line([at(r + tall / 2 - .8, -w / 2 + .8), at(r + tall / 2 - .8, w / 2 - .8)], 1.4, metal, .8)

def pick0(a): haft(a, 'ash'); head(a, 'copper', 13, 5.4, 4.5, chisel=True); [a.line([at(r, -2), at(r + 1.6, 2)], 1.6, 'pale', .6) for r in (22.5, 25, 27.5)]
def pick1(a): haft(a, 'ash', 'dark'); head(a, 'steel', 15.5, 6.2, 6.5); collar(a, 'steel', w=5.4, tall=8)
def pick2(a): haft(a, 'pale', 'mithril'); head(a, 'mithril', 17.5, 5, 9.5); collar(a, 'steel', w=4.6, tall=6.4); a.ball(*at(25.5, 0), 1.9, 'sky', False)
def pick3(a): haft(a, 'dark', 'adamant', 3.6); head(a, 'adamant', 15, 8.6, 5, chisel=True); collar(a, 'dark', w=6, tall=9.5); [a.line([at(r, -1), at(r, 1)], 1.6, 'gold', .7) for r in (23.4, 27.6)]
def pick4(a):
    haft(a, 'pale', 'star'); head(a, 'star', 16.5, 5.4, 9)
    for g in range(4): a.spike(*at(25.5, 0), g * 90, 0, 7.5, 2.4, 'white')
def pick5(a):
    haft(a, 'dark', 'voids'); head(a, 'voids', 17, 7, 10)
    for s in (-1, 1): a.spike(*at(29, s * 6), -45 + s * 24, 0, 5.4, 1.8, 'voids')
    a.ball(*at(25.5, 0), 3.8, 'voids'); a.line(orbs.swirl(1, .5, 2.6, 0, *at(25.5, 0)), 1, 'white', .9)
def pick6(a): haft(a, 'ash', 'world', 3.4); head(a, 'world', 16.5, 7, 7.5); a.ring(*at(25.5, 0), 4.6, 1.3, 'gold'); a.ball(*at(25.5, 0), 3.9, 'sky'); a.poly([(x + at(25.5, 0)[0], y + at(25.5, 0)[1]) for x, y in ((-2, -1), (1, -2), (2, 1), (-1, 2))], 'world', .7); a.ball(*at(0, 0), 2.2, 'gold', False)
def pick7(a):
    haft(a, 'dark', 'gold', 3.4); head(a, 'heart', 17, 7.6, 8.5); x, y = at(25.5, 0); a.ball(x, y, 5.6, 'gold', False)
    a.poly([(x - 3.6, y - 1.4), (x - 1.8, y - 3.2), (x, y - 1.6), (x + 1.8, y - 3.2), (x + 3.6, y - 1.4), (x, y + 3.8)], 'heart', .3); a.line([(x - 1.8, y - 1.6), (x - 1.8, y - 1.6)], 1.4, 'heart', .95); a.ball(*at(0, 0), 2.2, 'gold', False)

for i, f in enumerate((pick0, pick1, pick2, pick3, pick4, pick5, pick6, pick7)): a = Art(); f(a); a.save(ITEMS / 'picks' / f'pick-{i}.png')

# what you spend on the trees: one small picture each
def passive(a):      # three nodes joined up, the way the tree draws them
    a.line([(18, 28), (18, 18), (8, 9)], 3, 'gold', .3).line([(18, 18), (28, 9)], 3, 'gold', .3)
    for x, y, r in ((18, 28, 5), (8, 9, 5), (28, 9, 5), (18, 18, 5.6)): a.ball(x, y, r, 'gold')
def mastery(a):      # a violet star in a gold ring
    a.ring(18, 18, 13, 2.6, 'gold'); a.ball(18, 18, 10.6, 'purple', False)
    for g in range(5): a.spike(18, 18, g * 72 - 90, 0, 10, 3.4, 'white')
def skilling(a):     # a sprout
    a.line([(18, 32), (18, 17)], 3.4, 'dex', .45); a.poly([(18, 19), (6, 17), (3, 6), (14, 8)], 'dex', .6).poly([(18, 19), (3, 6), (14, 8)], 'dex', .85); a.poly([(18, 15), (30, 13), (33, 3), (21, 5)], 'dex', .45).poly([(18, 15), (33, 3), (21, 5)], 'dex', .7); a.poly([(9, 33), (12, 28), (24, 28), (27, 33)], 'ash', .5)
def ascendancy(a):   # wings around a sun
    a.mirror(lambda b: [b.poly([(16, 20 + k * 3), (2 + k * 2, 8 + k * 6), (4 + k * 2, 15 + k * 5), (15, 25 + k * 2)], 'gold', .8 - k * .22) for k in range(3)]); a.ball(18, 17, 6.4, 'amber')
ramp('dex', '0c3a20 1f6b35 389a49 6cc768 c4f3a4')
for f in (passive, mastery, skilling, ascendancy): a = Art(); f(a); a.save(ITEMS / 'points' / f'{f.__name__}.png')
