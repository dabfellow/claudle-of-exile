"""The four shopkeepers, for scripts/scenes.py. Built from the player characters' own parts: the same head, arms, cloth, plate,
hood and materials as scripts/class_attacks.py, so a keeper looks like someone you could have rolled.

Each is drawn from the belt up with the hips at 0, 0, 0, facing the camera (-Y); the counter's top is TOP above the hips and
its near edge REACH in front of them.
"""
from math import cos, pi, radians, sin, sqrt
from pathlib import Path
from collections import defaultdict
import json
import bpy
from mathutils import Vector as V

TOP, REACH = .03, -.62
_file = Path(__file__).with_name('class_attacks.py')
_src = _file.read_text(encoding='utf8')
_src = _src[_src.index('materials={}'):_src.index('\ndef curve(')]

# the heroes pick skin and hair by class; the keepers each bring their own
for old, new in (
    ("}[id]\n    width=.264 if id in ('templar','exile') else .24", "}.get(id) or look['skin']\n    width=look.get('width',.25)"),
    # closer to the camera than a hero ever is, so eyes get an iris and lids rather than a dot
    ("        ball('827467',eye,.065,.065,.064,f)\n        ball('2a211b',eye+f*.061,.008,.023,.024,f)\n",
     "        eye=eye-f*.016\n        ball('b3a797',eye,.058,.058,.058,f)\n        ball(look.get('iris','4a3020'),eye+f*.03+side*look.get('gaze',0),.031,.031,.031,f)\n        ball('0c0908',eye+f*.05+side*look.get('gaze',0),.014,.014,.014,f)\n"
     "        for up,lo,hi in ((1,.16,1.5),(-1,.5,1.5)):lathe(tone,eye,(Z*up-f*.12).normalized(),[(.066*sin(a),.066*cos(a),.066*cos(a)) for a in (lo+(hi-lo)*j/6 for j in range(7))],f)\n"
     "        rod('2a1a14',eye+f*.062-side*.05+Z*.012,eye+f*.066+side*.05+Z*.012,.007,.007)\n"),
    ("point(i*.106,8.331,1.53),point(i*.498,8.369,1.398),.014,.008", "point(i*.11,8.31+look.get('calm',0),1.55),point(i*.47,8.40,1.50),look.get('brow',.016),look.get('brow',.016)*.6"),
    ("    if id not in ('duelist','exile'):return", "    if look.get('lips'):surface(look['lips'],[p+f*.0035 for p in skin_pts],[q for q in head_faces if all(7.41<head_vertices[v].y<7.62 and abs(head_vertices[v].x)<.215 and head_vertices[v].z>1.4 for v in q)],head_vertices)\n    if id not in ('duelist','exile'):return"),
    ("if id not in ('duelist','exile'):return", "if not look.get('hair'):return"),
    ("hair='291e1b' if id=='exile' else '3a251e'", "hair=look['hair']"),
    ("scalp+(jaw if id=='exile' else [])", "(scalp if look.get('crown') else [])+(jaw if look.get('beard') else [])"),
    ("    for j in range(-6,7):\n        a=j/6\n        start=head+side*(a*.153)", "    if not look.get('crown'):return\n    for j in range(-6,7):\n        a=j/6\n        start=head+side*(a*.153)"),
    ("col=['36241e','493026','241b19'][j%3]", "col=look['locks'][j%3]"),
    ("if id=='exile' else .145", "if look.get('long') else .145"),
):
    assert old in _src, old
    _src = _src.replace(old, new)
H = dict(b=bpy, json=json, sin=sin, cos=cos, pi=pi, sqrt=sqrt, radians=radians, V=V, defaultdict=defaultdict, Path=Path, __file__=str(_file),
         X=V((1, 0, 0)), Y=V((0, 1, 0)), Z=V((0, 0, 1)), look={}, head_center=None, frame_start={}, origin=V((0, 0, 0)))
exec(compile(_src, 'class_attacks.py', 'exec'), H)
X, Y, Z = H['X'], H['Y'], H['Z']
solid, axis, lathe, ball, rod, block, limb, arm, portrait, hood, surface = (H[k] for k in 'solid axis lathe ball rod block limb arm portrait hood surface'.split())
iron, edge, brass, boot, hide = (H[k] for k in 'iron edge brass boot hide'.split())


def person(cloth, look, turn=0, sight=0, lean=.06, bare=False, plate=False, cowl=False, cape=False, build=1):
    """Hips to head, dressed the way the classes are. Returns the points the arms and props need."""
    # materials are kept between scenes by name, but a new scene throws them away
    H['materials'].clear(); H['mesh'].clear(); H['coords'].clear(); H['bind'].clear()
    H['look'] = look; H['robes'][look['name']] = cloth
    hip = V((0, 0, 0)); front = axis(radians(-90 + turn)); across = Z.cross(front); spine = (Z + front * lean).normalized()
    shoulder = hip + spine * 1.045; head = shoulder + Z * .46 + front * .1
    left, right = shoulder + across * .52 * build, shoulder - across * .52 * build
    w = build
    for p in (left, right): rod(cloth, shoulder.lerp(p, .54), p, .188, .146)
    lathe(cloth, hip, spine, [(-.4, .36 * w, .46 * w), (.02, .324 * w, .406 * w), (.21, .321 * w, .396 * w), (.43, .305 * w, .408 * w), (.71, .347 * w, .497 * w), (.87, .342, .515 * w), (1.01, .27, .485 * w), (1.14, .218, .256)], front, .045, 48)
    lathe(cloth, shoulder, spine, [(-.14, .274, .529 * w), (.012, .314, .531 * w), (.146, .20, .236)], front)
    if not bare: lathe(cloth, shoulder, spine, [(.009, .311, .4), (.063, .36, .424), (.1, .34, .392), (.127, .293, .32)], front, .04, 28)
    lathe(boot, hip, spine, [(.065, .382 * w, .455 * w), (.083, .387 * w, .46 * w), (.196, .357 * w, .43 * w), (.215, .346 * w, .422 * w)], front)
    block(brass, hip + front * .375 * w + spine * .139, front, Z, .04, .116, .079)
    if plate:
        for p in (left, right):
            for n in (0, 1):
                r = .298 - .028 * n; at = -.121 + n * .122
                lathe(iron, p, spine, [(at, r, r), (at + .061, r * 1.04, r * 1.04), (at + .207, r * .86, r * .86), (at + .285, .059, .059)], front)
                lathe(brass, p, spine, [(at - .001, r * 1.04, r * 1.04), (at + .025, r * 1.057, r * 1.057), (at + .037, r * 1.034, r * 1.034)], front)
                for d in (-.72, 0, .72): ball(brass, p + spine * (at + .072) + (front * cos(d) + across * sin(d)) * r * 1.02, .021)
    if cape:
        top = shoulder - front * .2; tail = hip - front * .5 - Z * .5; pts = []
        for j in range(10):
            for i in range(-12, 13): a = j / 9; pts.append(tail.lerp(top, a) + across * (i / 12) * (.86 - .3 * a) - front * (.12 * sin(pi * a) + .06 * cos(i * 1.4)))
        surface(cloth, pts, [(j * 25 + i, j * 25 + i + 1, j * 25 + i + 26, j * 25 + i + 25) for j in range(9) for i in range(24)], [(i % 25 * .08, i // 25 * .1, 0) for i in range(250)])
    rod(look['skin'] if bare else boot, shoulder, head, .154, .13)
    f = axis(radians(-90 + sight)); face = head + f * (.058 if cowl else 0)
    portrait(face, f, look['name'])
    if cowl: hood(head, f, cloth, look['name'])
    return dict(front=front, across=across, spine=spine, shoulder=shoulder, head=face, left=left, right=right, f=f, side=Z.cross(f), cloth=cloth, bare=bare, plate=plate, skin=look['skin'])


def reach(k, side, hand, grip=Z, pole=None):
    """One arm to a hand, in the class's own sleeve, vambrace and glove. side: 1 is their left, on the right of the picture."""
    start = k['left'] if side > 0 else k['right']; hand = V(hand)
    far = hand - start
    if far.length > 1.54: hand = start + far.normalized() * 1.54
    arm(start, hand, pole or (k['across'] * side * 1.1 - Z * .9 - k['front'] * .1), k['skin'] if k['bare'] else k['cloth'], k['plate'], V(grip).normalized(), left=side > 0)
    return hand


def tube(col, pts, r0, r1, n=10):
    """one unbroken lock or strap through the points, rounded off between them"""
    at = lambda i: pts[max(0, min(len(pts) - 1, i))]; path = []
    for i in range(len(pts) - 1):
        for q in range(4):
            t = q / 4; a, b, c, d = at(i - 1), at(i), at(i + 1), at(i + 2)
            path.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - 3 * c + d - a) * t ** 3))
    path.append(pts[-1]); rows = []
    for i, p in enumerate(path):
        w = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized(); u = w.cross(Y).normalized(); v = w.cross(u); t = i / (len(path) - 1); r = r0 + (r1 - r0) * t * t
        rows.append([p + (u * cos(a) + v * sin(a)) * r for a in (2 * pi * j / n for j in range(n))])
    solid(col, rows)


def strap(k, col=hide, s=1):
    """the classes' belt across the chest, with its brass stud"""
    fr, ac, sp = k['front'], k['across'], k['spine']; pts = [sp * (.2 + .82 * t) + ac * s * (-.26 + .62 * t) + fr * (.36 + .05 * sin(pi * t) - .1 * t * t) for t in (i / 8 for i in range(9))]
    tube(col, pts, .04, .04)
    ball(brass, pts[6] + fr * .03, .055)


def beard(k, cols, length, width=.15, n=13):
    """locks from the jaw down, the way the heroes' hair is made"""
    head, f, side = k['head'], k['f'], k['side']
    for row in range(3):
        for j in range(n):
            a = (j / (n - 1) * 2 - 1); out = f * (.235 - .11 * a * a - .035 * row) + side * a * width * 1.12
            top = head + out - Z * (.15 - .075 * a * a + .035 * row); drop = length * (1 - .62 * a * a) * (1 - .12 * row)
            mid = top + f * .035 - Z * drop * .5; end = head + f * (.24 - .03 * row) + side * a * width * .45 - Z * (.17 + drop)
            rod(cols[(j + row) % 3], top, mid, .036, .044); rod(cols[(j + row) % 3], mid, end, .043, .006)
    for s in (-1, 1):
        lip = head + f * .272 - Z * .098
        rod(cols[1], lip + side * s * .008, lip + side * s * .075 - Z * .022 - f * .02, .024, .022); rod(cols[1], lip + side * s * .075 - Z * .022 - f * .02, lip + side * s * .13 - Z * .1 - f * .06, .022, .004)


def finish():
    """turns what's been drawn into objects in the open scene"""
    for (key, smooth), (vs, fs) in H['mesh'].items():
        if not vs: continue
        m = bpy.data.meshes.new(key); m.from_pydata(vs, [], fs); m.update()
        rest = m.attributes.new('rest', 'FLOAT_VECTOR', 'POINT'); uv = H['coords'][key, smooth]; uv.extend([(0, 0, 0)] * (len(vs) - len(uv)))
        rest.data.foreach_set('vector', [a for p in uv for a in p])
        if smooth: m.polygons.foreach_set('use_smooth', [True] * len(fs))
        o = bpy.data.objects.new(key, m); bpy.context.collection.objects.link(o); m.materials.append(H['material'](key))
        if key == H['look']['skin']:   # smoother skin than a hero needs from far away
            for n in m.materials[0].node_tree.nodes:
                if n.type == 'VALTORGB': n.color_ramp.elements[0].color = (.74, .68, .66, 1); n.color_ramp.elements[1].color = (1.1, 1.08, 1.06, 1)


def ilsa():
    """Orbs and scrolls: a hooded seer with a lit wand, a relative of the Mage."""
    k = person('4a2c6e', dict(name='ilsa', skin='bd8a70', width=.222, iris='6a48b0', brow=.0085, calm=.05, lips='a04a60'), turn=6, sight=4, plate=True, cowl=True, cape=True)
    head, f, side = k['head'], k['f'], k['side']
    for s in (-1, 1):
        for j in range(15):   # long white hair out of the hood, in fine locks that lie on the chest
            t = (j * 4 % 15) / 14; pts = [head + side * s * (.165 + .05 * t) + f * (.19 - .07 * t) + Z * .16, head + side * s * (.2 + .05 * t) + f * (.17 - .04 * t) - Z * .12]
            for n in range(1, 6): pts.append(head + side * s * (.17 + .15 * t + .02 * sin(n * 1.9 + j)) + f * (.2 + .1 * min(n, 3) / 3 - .05 * t) - Z * (.16 + n * (.135 + .02 * sin(j * 2.3))))
            col = ('d9d3e2', 'b4aac6', 'eeeaf4')[j % 3]
            tube(col, pts, .027, .004)
    ball(brass, k['shoulder'] + k['front'] * .37 - Z * .12, .062); ball('8a4aff!', k['shoulder'] + k['front'] * .42 - Z * .12, .036)
    u = V((-.22, -.18, 1)).normalized(); h = reach(k, -1, (-.92, -.52, .62), u)
    tip = h + u * .62; rod(hide, h - u * .3, tip, .05, .04); rod(brass, tip - u * .18, tip, .05, .11); ball('b98aff!', tip + u * .1, .12)
    for j in range(3): d = X * cos(j * 2.1) + Y * sin(j * 2.1); rod(brass, tip - u * .04 + d * .08, tip + u * .2 + d * .13, .02, .008)
    reach(k, 1, (.66, -.68, TOP + .1), X, X * .9 - Z * .2 + Y * .6); finish()


def varro():
    """Arms and armour: a smith, bare armed like the Exile, in plate and a leather apron with his hammer."""
    red = ('8a3416', 'a84a20', '6e2810')
    k = person('4f3a2e', dict(name='varro', iris='3a5a78', skin='b0714f', width=.27, hair='7c2e14', beard=True, locks=red), turn=-5, sight=-3, bare=True, plate=True, build=1.12)
    beard(k, red, .46, .17); fr, ac, sp = k['front'], k['across'], k['spine']
    rows = []
    for j in range(9):        # the apron: a curved sheet from the collarbones to below the counter
        z = -.3 + j * .15; wide = .52 if z < .62 else .36 - .05 * (z - .62)
        rows.append([sp * z + fr * ((.36 + .05 * (z < .9)) * 1.12 * cos(a * wide * 2.1) + .055) + ac * .5 * sin(a * wide * 2.1) for a in (i / 8 for i in range(-8, 9))])
    surface('6b4526', sum(rows, []), [(j * 17 + i, j * 17 + i + 1, j * 17 + i + 18, j * 17 + i + 17) for j in range(8) for i in range(16)], [(i % 17 * .06, i // 17 * .1, 0) for i in range(153)])
    for e in (0, -1): [rod(hide, a[e], b[e], .02) for a, b in zip(rows, rows[1:])]
    rod(hide, rows[-1][0], rows[-1][-1], .022)
    for e, s in ((0, -1), (-1, 1)): rod(hide, rows[-1][e], k['shoulder'] + ac * s * .27 + Z * .1 + fr * .06, .034); ball(brass, rows[-1][e] + fr * .03, .04)
    u = V((.1, -.08, 1)).normalized(); h = reach(k, 1, (.95, -.6, .5), u, X - Z * .8)
    top = h + u * .72; rod(hide, h - u * .48, top, .055, .05); v = V((1, .25, 0)).normalized(); block(iron, top, v, u, .3, .15, .15)
    for s in (-1, 1): block(edge, top + v * s * .3, v, u, .045, .165, .165)
    for s in (-.12, .12): block(brass, top + v * s, v, u, .025, .16, .16)
    reach(k, -1, (-.76, -.66, TOP + .1), X, -X - Z * .1 + Y * .5); finish()


def gemwright():
    """Gems: an old Templar's cut of robe in green, white bearded under the hood, with a loupe and a stone to look at."""
    white = ('d8d4ca', 'bfb9ac', 'eeebe2')
    k = person('24573a', dict(name='gemwright', skin='74472f', width=.25), turn=8, sight=16, cowl=True)
    strap(k, s=-1); beard(k, white, .5, .135); head, f, side = k['head'], k['f'], k['side']
    eye = head + side * (.294 * .25) + Z * .034 + f * .225; lathe(brass, eye, f, [(-.02, .06, .06), (.05, .062, .062), (.06, .05, .05), (.1, .052, .052), (.105, .04, .04)], n=20); ball('9fe8ff!', eye + f * .095, .036, .036, .012, X, f)
    rod(brass, eye + side * .05, head + side * .21 + f * .1 + Z * .06, .01)
    for s in (-1, 1): a = k['shoulder'] + k['across'] * s * .3 + k['front'] * .24; rod(brass, a, k['shoulder'] + k['front'] * .33 - Z * .3, .018)
    p = k['shoulder'] + k['front'] * .37 - Z * .34; ball(brass, p, .07); ball('30d070!', p + k['front'] * .05, .042)
    h = reach(k, 1, (.74, -.78, .92), Z, X - Z * .7); gem = h + V((-.09, -.06, .24))
    solid('ff3848!', [[gem + Z * z + X * r * cos(a) + Y * r * sin(a) for a in (pi * 2 * i / 8 for i in range(8))] for z, r in ((-.15, .008), (.03, .13), (.085, .085))], False)
    reach(k, -1, (-.66, -.68, TOP + .1), X, -X * .9 - Z * .2 + Y * .6); finish()


def pawnbroker():
    """Sells anything: the Duelist's cut of coat, slick hair, a big moustache, a gold chain and a coin."""
    dark = ('36241e', '493026', '241b19')
    k = person('6a2440', dict(name='pawnbroker', gaze=.006, skin='b97c58', width=.25, hair='2c1d19', crown=True, locks=dark), turn=-8, sight=-8)
    head, f, side, fr, ac = k['head'], k['f'], k['side'], k['front'], k['across']
    for s in (-1, 1):
        a = head + f * .275 - Z * .1; b = a + side * s * .09 - Z * .035 - f * .02; c = b + side * s * .075 + Z * .03 - f * .04; rod(dark[0], a, b, .026, .034); rod(dark[0], b, c, .033, .016); rod(dark[0], c, c + side * s * .02 + Z * .06, .016, .004)
    rod(dark[0], head + f * .25 - Z * .2, head + f * .27 - Z * .33, .035, .006)
    for i in range(23):
        t = i / 22 * 2 - 1; z = -.12 - .36 * (1 - t * t); ball(brass, k['shoulder'] + ac * t * .3 + fr * (.4 - .1 * t * t) + Z * z, .032)
    p = k['shoulder'] + fr * .44 - Z * .52; lathe(brass, p, fr, [(-.02, .09, .09), (.02, .1, .1), (.03, .07, .07)], n=20); ball('ff4050!', p + fr * .03, .04)
    for i in (0, 1, 2): ball(brass, k['spine'] * (.3 + i * .13) + fr * .37, .03)
    lathe(iron, k['left'] + k['spine'] * .023, k['spine'], [(-.12, .268, .26), (-.09, .286, .28), (.06, .245, .238), (.157, .13, .116)], fr)
    h = reach(k, -1, (-.78, -.7, .78), Z, -X - Z * .7); coin = h + V((.06, -.07, .26)); lathe('f0c040+', coin, V((.25, -1, .1)), [(-.02, .13, .13), (-.012, .14, .14), (.012, .14, .14), (.02, .13, .13)], n=28); lathe(brass, coin, V((.25, -1, .1)), [(0, .09, .09), (.028, .085, .085)], n=24)
    reach(k, 1, (.68, -.68, TOP + .1), X, X * .9 - Z * .2 + Y * .6); finish()
