"""Recolours the ore sprites so each metal reads at a glance: its own rock colour, vein colour and shape.
python scripts/ore-art.py"""
from pathlib import Path
import colorsys
from PIL import Image

ART = Path(__file__).parent.parent / 'src/assets/items/pixel'
# name: (sprite it is drawn from, rock dark-mid-light, vein dark-mid-light)
ORES = {
    'copper': ('s-i-rock04', ('5a2412', 'b85a26', 'f29a52'), ('1f6a58', '45b592', '9cf0cc')),
    'iron': ('s-i-rock02', ('1e2026', '4a4d57', '80848f'), ('7a2c16', 'c2532a', 'ee8a58')),
    'mithril': ('s-i-rock03', ('5f7f9a', 'b4d2e4', 'f4fcff'), ('1478b4', '32b8f0', 'a8f0ff')),
    'adamant': ('s-i-crystal03', ('0c4a2c', '1f9a56', '86f0a4'), None),
    'world': ('s-i-rock05', ('143a48', '2f8a94', '86dcd4'), ('b87a14', 'ffca3a', 'fff2a8')),
}
rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

def ramp(c, t):
    a, b, u = (c[0], c[1], t * 2) if t < .5 else (c[1], c[2], t * 2 - 1); return tuple(round(x + (y - x) * u) for x, y in zip(rgb(a), rgb(b)))

for name, (src, rock, vein) in ORES.items():
    im = Image.open(ART / f'{src}.png').convert('RGBA'); px = im.load(); w, h = im.size
    cells = [(x, y, *colorsys.rgb_to_hsv(*(c / 255 for c in px[x, y][:3]))) for y in range(h) for x in range(w) if px[x, y][3] > 20]
    isv = lambda hue, s: vein and s > .34
    span = {k: (min(v), max(v)) for k in (True, False) if (v := [q[4] for q in cells if bool(isv(q[2], q[3])) == k and q[4] > .16])}
    for x, y, hue, s, v in cells:
        if v <= .16: continue   # the outline stays
        k = bool(isv(hue, s)); lo, hi = span[k]; px[x, y] = (*ramp(vein if k else rock, (v - lo) / max(.01, hi - lo)), px[x, y][3])
    im.save(ART / f's-i-ore-{name}.png', optimize=True)
