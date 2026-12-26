"""Draws the currency orbs and the map icons as 36x36 pixel art, saved at 4x like the other item sprites.
python scripts/orb-art.py"""
from pathlib import Path
import math
import numpy as np
from PIL import Image, ImageDraw

ITEMS = Path(__file__).parent.parent / 'src/assets/items'
N = 36
Y, X = np.mgrid[0:N, 0:N] + 0.5
LIGHT = np.array([-.48, -.64, .6])
rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
R = {k: [rgb(c) for c in v.split()] for k, v in {
    'gold': '5a2f0c 96591a d39227 f5c64c fff0a6', 'bronze': '3c1c10 74371c ad6030 dc9654 ffd59a', 'iron': '23262f 474d5b 7a8494 b0bac6 eef4f8',
    'bone': '5b4d42 94836d c9b894 ebdfbd fffbe8', 'blue': '101c54 1f45a4 3b82e4 7fc0ff e2f6ff', 'sky': '0b3f5c 187c9c 3dbdd6 8ceef2 effffc',
    'purple': '2b0f4e 5a269a 9350dc c795ff f6e6ff', 'red': '46060f 8c1420 d03434 ff7d63 ffe0c8', 'green': '0b3320 1b6b39 3fa952 92dd72 ecffc0',
    'amber': '6b2404 b55008 f0911c ffc84c fff6b8', 'grey': '34343c 5d5f68 8f929a c1c4c8 f3f4f2', 'white': '7f86a4 b3bcd4 dfe6f2 f8fbff ffffff',
    'night': '08060f 17102a 2b1d4c 4b3580 8b70c8', 'rose': '4a0a26 95204a dc4b78 ff96ac ffe6e6', 'paper': '7a4f2c b58450 dcb377 f0d6a0 fff2cf',
    'char': '140d0f 2a1a1c 45292a 684040 936058',
}.items()}


class Art:
    def __init__(self): self.a = np.zeros((N, N, 4), np.uint8)

    def paint(self, mask, tone, ramp):
        ramp = np.array(R[ramp]) if isinstance(ramp, str) else np.array(ramp)
        i = np.clip((np.broadcast_to(tone, (N, N)) * len(ramp)).astype(int), 0, len(ramp) - 1)
        self.a[mask, :3] = ramp[i][mask]; self.a[mask, 3] = 255
        return self

    def ball(self, cx, cy, r, ramp, shine=True):
        dx, dy = (X - cx) / r, (Y - cy) / r; q = dx * dx + dy * dy; m = q <= 1
        z = np.sqrt(np.clip(1 - q, 0, 1)); lit = dx * LIGHT[0] + dy * LIGHT[1] + z * LIGHT[2]
        rim = np.clip(.42 - np.hypot(dx - .45, dy - .5), 0, 1) * .55   # light coming back up inside the glass
        self.paint(m, np.clip(.12 + lit * .72 + rim, 0, .79), ramp)
        if shine: self.paint(np.hypot(dx + .38, dy + .42) < max(.2, 1.3 / r), .99, ramp)
        return self

    def ring(self, cx, cy, r, w, ramp, a0=None, a1=None, sx=1, sy=1):
        """A metal hoop; a0..a1 in degrees (0 right, 90 down) leaves the rest open."""
        dx, dy = (X - cx) / sx, (Y - cy) / sy; d = np.hypot(dx, dy); m = abs(d - r) <= w
        if a0 is not None: m &= (np.degrees(np.arctan2(dy, dx)) - a0) % 360 <= (a1 - a0) % 360
        k = (d - r) / w; u = np.where(d == 0, 1, d)
        lit = (dx / u * LIGHT[0] + dy / u * LIGHT[1]) * k + np.sqrt(np.clip(1 - k * k, 0, 1)) * .55 + (dx * LIGHT[0] + dy * LIGHT[1]) / u * .28
        return self.paint(m, np.clip(.2 + lit * .8, 0, .99), ramp)

    def poly(self, pts, ramp, tone):
        im = Image.new('L', (N * 4, N * 4)); ImageDraw.Draw(im).polygon([(x * 4, y * 4) for x, y in pts], fill=255)
        return self.paint(np.array(im.resize((N, N), Image.BOX)) >= 128, tone, ramp)

    def line(self, pts, w, ramp, tone):
        m = np.zeros((N, N), bool)
        for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
            dx, dy = x2 - x1, y2 - y1; t = np.clip(((X - x1) * dx + (Y - y1) * dy) / (dx * dx + dy * dy or 1), 0, 1)
            m |= np.hypot(X - x1 - t * dx, Y - y1 - t * dy) <= w / 2
        return self.paint(m, tone, ramp)

    def spike(self, cx, cy, ang, r0, r1, w, ramp):
        """A two-sided blade pointing out from the middle, one face lit and one in shade."""
        c, s = math.cos(math.radians(ang)), math.sin(math.radians(ang)); at = lambda r, o: (cx + c * r - s * o, cy + s * r + c * o)
        lit = -s * LIGHT[0] + c * LIGHT[1]
        self.poly([at(r0, 0), at(r0, w), at(r1, 0)], ramp, .7 if lit > 0 else .3)
        return self.poly([at(r0, 0), at(r0, -w), at(r1, 0)], ramp, .3 if lit > 0 else .7)

    def mirror(self, draw):
        other = Art(); draw(other); m = other.a[..., 3] > 0; f = other.a[:, ::-1]; g = f[..., 3] > 0
        self.a[m] = other.a[m]; self.a[g] = f[g]; return self

    def save(self, path, edge='100b14'):
        on = self.a[..., 3] > 0; near = np.zeros_like(on)
        for ax, by in ((0, 1), (0, -1), (1, 1), (1, -1)): near |= np.roll(on, by, ax)
        self.a[near & ~on] = (*rgb(edge), 255)
        path.parent.mkdir(parents=True, exist_ok=True); Image.fromarray(self.a).resize((N * 4, N * 4), 0).save(path, optimize=True)


def swirl(turns, r0, r1, start, cx=18, cy=18):
    return [(cx + (r0 + (r1 - r0) * t / 40) * math.cos(start + turns * math.tau * t / 40), cy + (r0 + (r1 - r0) * t / 40) * math.sin(start + turns * math.tau * t / 40)) for t in range(41)]


def transmute(a):   # a blue bead held in a coil of iron
    a.ball(18, 18, 10, 'blue').line(swirl(1.15, 5, 14.5, 2.4), 3.2, 'iron', .3).line([(x - .5, y - .6) for x, y in swirl(1.15, 5, 14.5, 2.4)], 1.5, 'iron', .75)

def augment(a):     # an iron plate with a jewelled cross growing out of it
    a.ring(18, 18, 12, 3, 'iron')
    for g in (0, 90, 180, 270): a.spike(18, 18, g - 90, 0, 16, 4.6, 'blue')
    a.ball(18, 18, 4.4, 'sky')

def alteration(a):  # two halves chasing each other
    a.ball(18, 18, 14, 'iron', False); th = np.hypot(X - 18, Y - 18) <= 12
    side = (X < 18) ^ (np.hypot(X - 18, Y - 12) < 6) ^ (np.hypot(X - 18, Y - 24) < 6) & (X >= 0)
    lit = np.clip(.62 - (X - 13) * .018 - (Y - 12) * .022, .1, .79)
    a.paint(th & side, lit, 'sky').paint(th & ~side, lit - .1, 'blue')
    a.ball(18, 12, 2.2, 'blue', False).ball(18, 24, 2.2, 'white', False)

def regal(a):       # a crowned violet stone
    a.ball(18, 22, 10.5, 'purple').ring(18, 22, 11, 1.8, 'gold')
    a.poly([(6, 6), (12, 11), (18, 3), (24, 11), (30, 6), (27, 18), (9, 18)], 'gold', np.clip(.95 - (X - 6) * .025, .3, .8))
    a.line([(9, 17), (27, 17)], 2.6, 'gold', .35); a.ball(18, 13, 2.2, 'red')
    for x, y in ((6, 6), (18, 3.6), (30, 6)): a.ball(x, y, 2, 'gold')

def alchemy(a):     # gold in the making: an amber sun in a three-cornered frame
    P = [(18, 3), (33, 29), (3, 29)]
    a.line(P + P[:1], 5, 'gold', .32); a.line([(17.4, 2.6), (2.8, 28.2)], 2.2, 'gold', .8); a.line([(4, 27.8), (32, 27.8)], 1.6, 'gold', .62)
    a.ball(18, 20.5, 8.4, 'amber')
    for x, y in P: a.ball(x, y + .3, 3, 'gold')

def scour(a):       # a worn grey stone, rubbed smooth in rings
    a.ball(18, 18, 14, 'grey', False)
    for r in (10.5, 6.6, 2.6): a.ring(17, 17, r, 1, 'grey', 150, 100); 
    for r in (10.5, 6.6): a.line([(17 + r * math.cos(t / 9), 17 + r * math.sin(t / 9)) for t in range(3, 14)], 1, 'grey', .05)
    a.line([(8, 12), (13, 7)], 1.4, 'grey', .95)

def chaos(a):       # eight blades round an angry red eye
    for g in range(0, 360, 90): a.spike(18, 18, g + 45, 3, 14.5, 4, 'bronze')
    for g in range(0, 360, 90): a.spike(18, 18, g, 3, 17, 4.4, 'gold')
    a.ball(18, 18, 7.6, 'bronze', False).ball(18, 18, 5.6, 'red'); a.poly([(18, 13), (19.8, 18), (18, 23), (16.2, 18)], 'char', .1)

def annul(a):       # a pale ring round nothing at all
    a.ball(18, 18, 11, 'night', False); a.ring(18, 18, 12, 3.4, 'white')
    a.line([(8, 28), (28, 8)], 4.6, 'white', .1); a.line([(8, 27.4), (27.4, 8)], 2.2, 'white', .85)

def exalted(a):     # a winged golden orb
    def wing(w):
        for i, (dx, dy, l) in enumerate(((0, 9, 9), (0, 5.5, 13), (0, 1.5, 16), (1, -2.5, 16))):
            y = 17 + dy; w.poly([(15, y + 2.5), (15, y - 2.5), (18 - l, y - 7 - i), (18.5 - l, y - 1 - i)], 'gold', (.3, .45, .62, .82)[i])
    a.mirror(wing); a.ball(18, 20, 9, 'gold').ring(18, 20, 5, 1, 'bronze'); a.poly([(18, 15), (21, 20), (18, 25), (15, 20)], 'white', .75); a.poly([(18, 15), (15, 20), (18, 20)], 'white', .95)

def divine(a):      # light with a halo round it
    for g in range(0, 360, 45): a.spike(18, 18, g - 90, 6, 17 if g % 90 == 0 else 13.5, 3, 'gold')
    a.ball(18, 18, 9, 'white'); a.ring(18, 18, 11.4, 1.9, 'gold')
    a.poly([(10, 18), (18, 13.4), (26, 18), (18, 22.6)], 'gold', .55).ball(18, 18, 3.4, 'amber')

def fractured(a):   # broken black glass, mended with gold
    a.ball(18, 18, 14, 'night')
    for p in ([(20, 3), (17, 11), (21, 17), (17, 24), (19, 33)], [(21, 17), (27, 15), (32.5, 18)], [(17, 24), (10, 22), (5, 26)], [(17, 11), (10, 12), (6, 9)]):
        a.line(p, 2.6, 'gold', .3); a.line(p, 1.3, 'gold', .85)
    a.poly([(28, 25), (35, 28), (29, 34)], 'night', .7)

def valor(a):       # a blood-red orb with a blade through it
    a.ball(18, 19, 11, 'rose').ring(18, 19, 11.4, 1.5, 'iron')
    a.poly([(18, 35.5), (14.8, 30), (14.8, 11), (18, 11)], 'iron', .85).poly([(18, 35.5), (21.2, 30), (21.2, 11), (18, 11)], 'iron', .5)
    a.line([(9.5, 11), (26.5, 11)], 3.6, 'gold', .4); a.line([(9.5, 10.3), (26.5, 10.3)], 1.4, 'gold', .8); a.line([(18, 9), (18, 4)], 3, 'char', .7).ball(18, 3, 2.6, 'gold')

def regret(a):      # time you'd like back: green sand in a bronze glass
    a.poly([(8, 6), (28, 6), (19.5, 18), (28, 30), (8, 30), (16.5, 18)], 'white', .45); a.poly([(9, 6), (13, 6), (17, 17), (15, 17)], 'white', .8)
    a.poly([(12, 10), (24, 10), (18, 18.5)], 'green', .6).poly([(9, 30), (27, 30), (18, 21)], 'green', np.clip(.95 - (X - 9) * .035, .3, .8)); a.line([(18, 17), (18, 23)], 1.4, 'green', .75)
    for y in (4.5, 31.5): a.line([(7, y), (29, y)], 4.4, 'bronze', .4); a.line([(7, y - .8), (28, y - .8)], 1.5, 'bronze', .8)

def expansion(a):   # one orb budding into more
    a.ring(18, 18, 12.4, 1.4, 'iron')
    for g, c in ((-90, 'purple'), (30, 'purple'), (150, 'purple')): a.ball(18 + 12.4 * math.cos(math.radians(g)), 18 + 12.4 * math.sin(math.radians(g)), 4.6, c)
    a.ball(18, 18, 8, 'purple')

def instill(a):     # a hot drop in a copper claw
    a.poly([(18, 2), (25.5, 15), (10.5, 15)], 'amber', np.clip(.85 - (X - 13) * .06, .3, .79)).ball(18, 18.5, 8.6, 'amber')
    a.ring(18, 20, 11, 1.9, 'bronze', 5, 175); a.line([(18, 30), (18, 34)], 4, 'bronze', .5); a.line([(12, 34), (24, 34)], 2.6, 'bronze', .7)
    for x in (7, 29): a.ball(x, 19, 2.6, 'bronze')


for f in (transmute, augment, alteration, regal, alchemy, scour, chaos, annul, exalted, divine, fractured, valor, regret, expansion, instill):
    a = Art(); f(a); a.save(ITEMS / f'currency/{f.__name__}.png')


def sheet(a, ramp, ink, torn=False):
    """An unrolled map: curled top and bottom, land and water inked in, and a dotted road to a cross."""
    a.poly([(5, 6), (31, 6), (31, 30), (5, 30)], ramp, np.clip(.86 - (X - 5) * .006 - (Y - 6) * .008, .45, .79))
    a.poly([(19, 9), (31, 9), (31, 17), (26, 19), (22, 15)], ramp, .45); a.poly([(5, 21), (11, 20), (15, 25), (13, 30), (5, 30)], ramp, .45)
    for x, y in ((22, 14), (26, 13)): a.line([(x - 3, y + 2), (x, y - 2), (x + 3, y + 2)], 1.3, ink, .45)
    for x, y in ((9, 13), (11, 14), (14, 16), (16, 18), (19, 19), (21, 21), (23, 23)): a.paint((abs(X - x) < .9) & (abs(Y - y) < .9), .3, ink)
    a.line([(24, 23), (28, 27)], 1.9, 'red', .55).line([(28, 23), (24, 27)], 1.9, 'red', .55)
    for y in (5, 31):
        a.line([(4, y), (32, y)], 5, ramp, .3); a.line([(4, y - .8), (32, y - .8)], 2.4, ramp, .85)
        for x in (4, 32): a.ball(x, y, 2.6, ramp, False)

def numeral(a, n, ramp, cx=18, cy=18, tone=.95):
    glyph = {'1': '010110010010111', '2': '110001010100111', '3': '110001010001110', '4': '101101111001001', '5': '111100110001110', '6': '011100111101111', '7': '111001010010010', '8': '111101111101111', '9': '111101111001110', '0': '111101101101111'}
    s = str(n); w = len(s) * 8 - 2; m = np.zeros((N, N), bool)
    for i, ch in enumerate(s):
        for k, b in enumerate(glyph[ch]):
            if b == '1': x, y = int(cx - w / 2 + i * 8 + k % 3 * 2), int(cy - 5 + k // 3 * 2); m[y:y + 2, x:x + 2] = True
    a.paint(np.roll(m, (1, 1), (0, 1)), .0, 'char').paint(m, tone, ramp)

# each tier's map carries its number on a seal, pale to red as they get harder
SEAL = ['grey', 'grey', 'sky', 'sky', 'gold', 'gold', 'amber', 'amber', 'red', 'red']
MAPS = ITEMS / 'maps'
for t, seal in enumerate(SEAL, 1):
    a = Art(); sheet(a, 'paper', 'char'); a.ball(18, 18, 9.4, 'char', False).ball(18, 18, 8, seal, False); numeral(a, t, 'white'); a.save(MAPS / f't{t}.png')
a = Art(); sheet(a, 'paper', 'char'); a.save(MAPS / 'map.png')
a = Art(); sheet(a, 'char', 'red')   # doomed: burnt, with a skull
a.ball(18, 16, 7.6, 'bone', False).poly([(13.5, 20), (22.5, 20), (21.5, 26), (14.5, 26)], 'bone', .55)
for x in (15, 21): a.ball(x, 17, 2.2, 'red', False)
a.line([(16.5, 23.4), (16.5, 26)], 1, 'char', .1).line([(19.5, 23.4), (19.5, 26)], 1, 'char', .1).save(MAPS / 'doomed.png')
a = Art(); sheet(a, 'bronze', 'gold'); a.ring(18, 18, 8.6, 2, 'gold')   # unique: a compass star on copper
for g in range(0, 360, 90): a.spike(18, 18, g, 1, 8.6, 2.6, 'white')
a.save(MAPS / 'unique.png')

# the coloured odds and ends that used to share one crumpled scrap
PIX = ITEMS / 'pixel'
def tablet(ramp, name):
    a = Art(); a.poly([(9, 4), (27, 3), (31, 9), (30, 31), (22, 33), (7, 32), (5, 12)], 'iron', np.clip(.8 - (X - 6) * .012 - (Y - 4) * .012, .2, .75))
    for p in ([(18, 8), (18, 28)], [(11, 13), (18, 18), (25, 13)], [(12, 25), (18, 21), (24, 25)]): a.line(p, 3.4, ramp, .15); a.line(p, 1.6, ramp, .75)
    a.save(PIX / f'{name}.png')
for name, ramp in (('s-i-map-c6fa8ff', 'blue'), ('s-i-map-cd6453d', 'red'), ('s-i-map-cf2d14c', 'gold'), ('s-i-map-c9b8e7e', 'bone')): tablet(ramp, name)
a = Art()   # a torn corner of a map
a.poly([(5, 5), (28, 4), (25, 11), (30, 16), (23, 20), (24, 28), (15, 26), (11, 32), (5, 27)], 'paper', np.clip(.84 - (X - 5) * .01 - (Y - 5) * .008, .3, .79))
a.poly([(5, 5), (14, 5), (12, 12), (5, 15)], 'paper', .45); a.line([(8, 20), (13, 17), (18, 19)], 1.4, 'char', .4).line([(18, 10), (22, 14)], 1.8, 'red', .5).line([(22, 10), (18, 14)], 1.8, 'red', .5); a.save(PIX / 's-i-map-ca89ae8.png')
a = Art(); sheet(a, 'blue', 'white'); a.save(PIX / 's-i-map-cc9564b.png')
a = Art(); sheet(a, 'paper', 'char'); a.save(PIX / 's-i-map.png')
