"""The painted places behind the pages. All shapes and materials are made here; nothing is imported.
   blender -b -P scripts/scenes.py -- <output dir> <scene> [scene ...] [--quick]
Then: node scripts/pack-scenes.mjs <output dir>
"""
import bpy, math, random, sys
from pathlib import Path
from mathutils import Vector as V, Euler, noise

sys.path.insert(0, str(Path(__file__).parent)); import keepers
ARGS = sys.argv[sys.argv.index('--') + 1:]
QUICK = '--quick' in ARGS
ARGS = [a for a in ARGS if a != '--quick']
OUT = Path(ARGS[0]).resolve(); OUT.mkdir(parents=True, exist_ok=True)
R = random.Random(7)
MATS = {}; CRISP = False   # CRISP: a lighter paint filter, where there's a face to read

def rgb(h):
    h = h.lstrip('#'); return tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)) + (1,)

def reset(w, h, exposure=0.0, samples=160, look='AgX - Medium High Contrast', paint=5, transparent=False, seed=7):
    global S, R
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear(); R = random.Random(seed)
    S = bpy.context.scene
    S.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = d.type == 'OPTIX'
    S.cycles.device = 'GPU'; S.cycles.samples = 32 if QUICK else samples; S.cycles.use_denoising = True
    S.cycles.max_bounces = 6; S.cycles.transparent_max_bounces = 24; S.cycles.volume_bounces = 0; S.cycles.sample_clamp_indirect = 6
    S.render.resolution_x = w; S.render.resolution_y = h; S.render.resolution_percentage = 50 if QUICK else 100
    S.render.film_transparent = transparent
    S.view_settings.view_transform = 'AgX'; S.view_settings.look = look; S.view_settings.exposure = exposure
    S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True
    if paint and not QUICK or paint and QUICK:
        g = bpy.data.node_groups.new('paint', 'CompositorNodeTree'); S.compositing_node_group = g
        g.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
        rl = g.nodes.new('CompositorNodeRLayers'); k = g.nodes.new('CompositorNodeKuwahara'); o = g.nodes.new('NodeGroupOutput')
        gl = g.nodes.new('CompositorNodeGlare')
        for n, v in (('Type', 'Anisotropic'), ('Size', (2 if CRISP else paint) / (2 if QUICK else 1)), ('Uniformity', 3), ('Sharpness', .8), ('Eccentricity', 1.4)):
            if n in k.inputs: k.inputs[n].default_value = v
        for n, v in (('Type', 'Bloom'), ('Threshold', 1.2), ('Strength', .35), ('Size', .6)):
            if n in gl.inputs: gl.inputs[n].default_value = v
        g.links.new(rl.outputs['Image'], k.inputs['Image']); g.links.new(k.outputs[0], gl.inputs['Image']); g.links.new(gl.outputs[0], o.inputs[0])

def world(col, strength=1.0, top=None):
    n = S.world.node_tree.nodes; l = S.world.node_tree.links; bg = n['Background']; bg.inputs[1].default_value = strength
    if top is None: bg.inputs[0].default_value = rgb(col); return
    tc = n.new('ShaderNodeTexCoord'); sp = n.new('ShaderNodeSeparateXYZ'); cr = n.new('ShaderNodeValToRGB')
    l.new(tc.outputs['Generated'], sp.inputs[0]); l.new(sp.outputs['Z'], cr.inputs[0]); l.new(cr.outputs[0], bg.inputs[0])
    stops = [(0, col)] + (list(top) if isinstance(top, list) else [(.55, top)])
    e = cr.color_ramp.elements; e[0].position, e[0].color = stops[0][0], rgb(stops[0][1]); e[1].position, e[1].color = stops[-1][0], rgb(stops[-1][1])
    for pos, c in stops[1:-1]: x = e.new(pos); x.color = rgb(c)

def mat(col, rough=.75, metal=0, vary=.35, scale=3, emit=0, stretch=None, bump=.3, glass=0, sheen=0):
    key = (col, rough, metal, vary, scale, emit, stretch, bump, glass, sheen)
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new(str(len(MATS))); MATS[key] = m; m.use_nodes = True
    n = m.node_tree.nodes; l = m.node_tree.links; p = n['Principled BSDF']; c = rgb(col)
    p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal; p.inputs['Base Color'].default_value = c
    if glass: p.inputs['Transmission Weight'].default_value = glass
    if sheen: p.inputs['Sheen Weight'].default_value = sheen
    if emit: p.inputs['Emission Color'].default_value = c; p.inputs['Emission Strength'].default_value = emit; return m
    if vary:
        tc = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); t = n.new('ShaderNodeTexNoise'); cr = n.new('ShaderNodeValToRGB'); ob = n.new('ShaderNodeObjectInfo')
        t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = 6
        if stretch: mp.inputs['Scale'].default_value = stretch
        cr.color_ramp.elements[0].position = .3; cr.color_ramp.elements[1].position = .72
        cr.color_ramp.elements[0].color = tuple(x * (1 - vary) for x in c[:3]) + (1,); cr.color_ramp.elements[1].color = tuple(min(1, x * (1 + vary)) for x in c[:3]) + (1,)
        hs = n.new('ShaderNodeHueSaturation'); mr = n.new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = .78; mr.inputs['To Max'].default_value = 1.22
        l.new(tc.outputs['Object'], mp.inputs[0]); l.new(mp.outputs[0], t.inputs['Vector']); l.new(t.outputs[0], cr.inputs[0])
        l.new(ob.outputs['Random'], mr.inputs[0]); l.new(mr.outputs[0], hs.inputs['Value']); l.new(cr.outputs[0], hs.inputs['Color']); l.new(hs.outputs[0], p.inputs['Base Color'])
        b = n.new('ShaderNodeBump'); b.inputs['Strength'].default_value = bump; l.new(t.outputs[0], b.inputs['Height']); l.new(b.outputs[0], p.inputs['Normal'])
    return m

wood = lambda c='6b4425', r=.7: mat(c, r, 0, .45, 2.2, 0, (1, 9, 9), .35)
WOOD, DARKWOOD, PALE = '6b4425', '3a2415', 'a77f4e'
IRON = lambda: mat('6f747c', .38, .9, .35, 6)
GOLD = lambda: mat('ffc84a', .34, .82, .15, 5)
BRASS = lambda: mat('b88a45', .32, 1, .3, 5)
STONE = lambda c='6d6a68': mat(c, .92, 0, .4, 2.4, bump=.6)

def put(o, m, bevel=0, smooth=False, seg=2):
    o.data.materials.clear(); o.data.materials.append(m)
    if bevel:
        x = o.modifiers.new('b', 'BEVEL'); x.width = bevel; x.segments = seg; x.limit_method = 'ANGLE'
    if smooth:
        for f in o.data.polygons: f.use_smooth = True
    return o

UNIT = {}
def unit(kind, *a):
    """shapes are built once and copied: bpy.ops gets slower with every object in the scene"""
    if (kind, *a) not in UNIT:
        import bmesh
        bm = bmesh.new()
        if kind == 'cube': bmesh.ops.create_cube(bm, size=1)
        elif kind == 'cone': bmesh.ops.create_cone(bm, cap_ends=True, segments=a[0], radius1=1, radius2=1, depth=1)
        else: bmesh.ops.create_icosphere(bm, subdivisions=a[0], radius=1)
        bm.verts.ensure_lookup_table(); UNIT[(kind, *a)] = ([tuple(v.co) for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces]); bm.free()
    return UNIT[(kind, *a)]

def box(size, loc, m, rot=(0, 0, 0), bevel=.02):
    vs, fs = unit('cube'); return put(mesh([(x * size[0], y * size[1], z * size[2]) for x, y, z in vs], fs, loc, m, rot), m, bevel)

def cyl(r, h, loc, m, rot=(0, 0, 0), r2=None, n=28, bevel=.01, smooth=True):
    r2 = r if r2 is None else max(r2, .0005); vs, fs = unit('cone', n)
    o = put(mesh([(x * (r if z < 0 else r2), y * (r if z < 0 else r2), z * h) for x, y, z in vs], fs, loc, m, rot), m, bevel)
    if smooth:
        for f in o.data.polygons: f.use_smooth = len(f.vertices) < 5
    return o

def ball(r, loc, m, sc=(1, 1, 1), rough=0, rot=(0, 0, 0), sub=4, seed=None, freq=1.3):
    vs, fs = unit('ico', sub)
    if rough: k = V((R.random() * 99,) * 3); vs = [tuple(V(v) * (1 + rough * noise.fractal(V(v) * freq + k, 1, 2, 4))) for v in vs]
    return mesh([(x * r * sc[0], y * r * sc[1], z * r * sc[2]) for x, y, z in vs], fs, loc, m, rot, not rough or sub > 3)

def lathe(profile, loc, m, rot=(0, 0, 0), n=32, scale=1):
    vs, fs = [], []
    for r, z in profile:
        for i in range(n): a = math.tau * i / n; vs.append((r * math.cos(a) * scale, r * math.sin(a) * scale, z * scale))
    for j in range(len(profile) - 1):
        for i in range(n): k = (i + 1) % n; fs.append((j * n + i, j * n + k, (j + 1) * n + k, (j + 1) * n + i))
    return mesh(vs, fs, loc, m, rot, True)

def mesh(vs, fs, loc, m, rot=(0, 0, 0), smooth=False, solid=0, bevel=0):
    d = bpy.data.meshes.new('m'); d.from_pydata(vs, [], fs); d.update(); o = bpy.data.objects.new('m', d); S.collection.objects.link(o)
    o.location = loc; o.rotation_euler = rot; put(o, m, 0, smooth)
    if solid: x = o.modifiers.new('s', 'SOLIDIFY'); x.thickness = solid; x.offset = 0
    if bevel: x = o.modifiers.new('b', 'BEVEL'); x.width = bevel; x.segments = 2
    return o

def flat(points, loc, m, rot=(0, 0, 0), thick=.05, bevel=.01):
    """an outline in the x/z plane, given thickness"""
    return mesh([(x, 0, z) for x, z in points], [tuple(range(len(points)))], loc, m, rot, False, thick, bevel)

def rope(points, r, m):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 3
    s = c.splines.new('NURBS'); s.points.add(len(points) - 1); s.use_endpoint_u = True; s.order_u = 3
    for p, q in zip(s.points, points): p.co = (*q, 1)
    o = bpy.data.objects.new('c', c); S.collection.objects.link(o); c.materials.append(m); return o

def group(fn, loc=(0, 0, 0), rot=(0, 0, 0), scale=1):
    before = set(S.collection.all_objects); fn(); e = bpy.data.objects.new('g', None); S.collection.objects.link(e)
    for o in set(S.collection.all_objects) - before - {e}:
        if o.parent is None: o.parent = e
    e.location = loc; e.rotation_euler = rot; e.scale = (scale,) * 3; return e

def light(kind, loc, energy, col, size=.3, target=None, angle=1.2, blend=.6):
    d = bpy.data.lights.new('l', kind); d.energy = energy; d.color = rgb(col)[:3]
    if kind == 'SUN': d.angle = size
    elif kind == 'AREA': d.size = size
    else: d.shadow_soft_size = size
    if kind == 'SPOT': d.spot_size = angle; d.spot_blend = blend
    o = bpy.data.objects.new('l', d); S.collection.objects.link(o); o.location = loc
    if target: o.rotation_euler = (V(target) - V(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o

def camera(loc, target, lens=35, dof=None, fstop=2.8, shift=(0, 0)):
    d = bpy.data.cameras.new('c'); d.lens = lens; d.shift_x, d.shift_y = shift; d.clip_end = 5000; o = bpy.data.objects.new('c', d); S.collection.objects.link(o); o.location = loc
    o.rotation_euler = (V(target) - V(loc)).to_track_quat('-Z', 'Y').to_euler(); S.camera = o
    if dof: d.dof.use_dof = True; d.dof.focus_distance = dof; d.dof.aperture_fstop = fstop

def fog(size, loc, density, col='ffffff', aniso=.4, emit=0):
    o = box(size, loc, mat('ffffff'), bevel=0); m = bpy.data.materials.new('fog'); m.use_nodes = True; n = m.node_tree.nodes; n.clear()
    v = n.new('ShaderNodeVolumePrincipled'); out = n.new('ShaderNodeOutputMaterial'); v.inputs['Density'].default_value = density; v.inputs['Color'].default_value = rgb(col); v.inputs['Anisotropy'].default_value = aniso
    if emit: v.inputs['Emission Strength'].default_value = emit; v.inputs['Emission Color'].default_value = rgb(col)
    m.node_tree.links.new(v.outputs[0], out.inputs['Volume']); o.data.materials.clear(); o.data.materials.append(m); return o

def cloud(loc, w, h, col, alpha=.6, seed=0, scale=2.2, lit=1.0, soft=.5):
    """a flat sheet of mist facing the camera, fading out at its edges"""
    o = mesh([(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)], [(0, 1, 2, 3)], loc, mat('ffffff'))
    m = bpy.data.materials.new('cloud'); m.use_nodes = True; n = m.node_tree.nodes; n.clear(); l = m.node_tree.links
    tc = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = (seed, 0, seed); mp.inputs['Scale'].default_value = (w / h * .5, 1, 1)
    t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = 9; t.inputs['Roughness'].default_value = .58; t.inputs['Distortion'].default_value = .6
    sp = n.new('ShaderNodeSeparateXYZ'); mx = n.new('ShaderNodeMapping'); g = n.new('ShaderNodeTexGradient'); g.gradient_type = 'QUADRATIC_SPHERE'
    mx.inputs['Location'].default_value = (-1, 0, -1); mx.inputs['Scale'].default_value = (2, 0, 2)
    l.new(tc.outputs['Generated'], mp.inputs[0]); l.new(mp.outputs[0], t.inputs['Vector']); l.new(tc.outputs['Generated'], mx.inputs[0]); l.new(mx.outputs[0], g.inputs[0])
    r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = soft - .16; r.color_ramp.elements[1].position = soft + .24; l.new(t.outputs[0], r.inputs[0])
    a = n.new('ShaderNodeMath'); a.operation = 'MULTIPLY'; b = n.new('ShaderNodeMath'); b.operation = 'MULTIPLY'; b.inputs[1].default_value = alpha * 2; b.use_clamp = True; l.new(r.outputs[0], a.inputs[0]); l.new(g.outputs[1], a.inputs[1]); l.new(a.outputs[0], b.inputs[0])
    tr = n.new('ShaderNodeBsdfTransparent'); e = n.new('ShaderNodeEmission'); e.inputs[0].default_value = rgb(col); e.inputs[1].default_value = lit; x = n.new('ShaderNodeMixShader'); u = n.new('ShaderNodeOutputMaterial')
    l.new(b.outputs[0], x.inputs[0]); l.new(tr.outputs[0], x.inputs[1]); l.new(e.outputs[0], x.inputs[2]); l.new(x.outputs[0], u.inputs[0]); o.data.materials.clear(); o.data.materials.append(m); o.visible_shadow = False; return o

def render(name):
    f = OUT / f'{name}.png'; S.render.filepath = str(f); S.render.image_settings.file_format = 'PNG'
    S.render.image_settings.color_mode = 'RGBA' if S.render.film_transparent else 'RGB'; bpy.ops.render.render(write_still=True); print('SCENE', f)

# ---- things to furnish a place with ----
def candle(loc, h=.35, power=14, r=.06):
    x, y, z = loc; cyl(r, h, (x, y, z + h / 2), mat('e9dcc0', .5, 0, .1), r2=r * .92)
    ball(.035, (x, y, z + h + .07), mat('ffb648', emit=22), (1, 1, 2)); light('POINT', (x, y, z + h + .16), power, 'ff9a3c', .05)

def lantern(loc, power=60, s=1, col='ff9d45', chain=1.2):
    x, y, z = loc; i = IRON()
    cyl(.16 * s, .04 * s, (x, y, z - .2 * s), i); cyl(.18 * s, .12 * s, (x, y, z + .24 * s), i, r2=.03 * s); cyl(.1 * s, .3 * s, (x, y, z), mat(col, emit=9))
    for k in range(6): a = math.tau * k / 6; cyl(.012 * s, .4 * s, (x + .15 * s * math.cos(a), y + .15 * s * math.sin(a), z), i, n=6)
    if chain: cyl(.012, chain, (x, y, z + .28 * s + chain / 2), i, n=6)
    light('POINT', (x, y - .3 * s, z), power, col, .15)

def barrel(loc, s=1, rot=(0, 0, 0)):
    def f():
        lathe([(0, 0), (.36, 0), (.44, .25), (.47, .5), (.44, .75), (.36, 1), (.33, 1), (.33, .95), (0, .95)], (0, 0, 0), wood('704526'))
        for z, r in ((.12, .412), (.32, .462), (.68, .462), (.88, .412)): cyl(r + .008, .055, (0, 0, z), IRON(), bevel=0)
    return group(f, loc, rot, s)

def crate(loc, s=.7, rz=0):
    def f():
        w = wood('80552e')
        for i in range(4): box((.98, .98, .22), (0, 0, .12 + i * .25), w, bevel=.02)
        for a in (-1, 1):
            for b in (-1, 1): box((.1, .1, 1.02), (.47 * a, .47 * b, .5), wood(DARKWOOD), bevel=.015)
    return group(f, loc, (0, 0, rz), s)

def sack(loc, s=.5, col='8d7650'):
    ball(s, (loc[0], loc[1], loc[2] + s * .72), mat(col, .95, 0, .3, 7, bump=.5), (1, .9, .85), .12); cyl(s * .2, s * .3, (loc[0], loc[1], loc[2] + s * 1.6), mat(col, .95), r2=s * .34)

def books(x0, x1, y, z, h=.42, d=.3):
    x = x0; cols = ['6b2323', '2c4a5c', '3f5230', '6b4a24', '4a2f55', '8a6a35', '2d2a35']
    while x < x1:
        w = R.uniform(.05, .11); hh = h * R.uniform(.72, 1); t = R.random() < .12
        box((w, d, hh), (x + w / 2, y, z + hh / 2), mat(R.choice(cols), .6, 0, .3), (0, R.uniform(.08, .2) if t else 0, 0), .008)
        if R.random() < .6: box((w + .004, d + .004, .015), (x + w / 2, y, z + hh * .8), GOLD(), bevel=0)
        x += w + (.05 if t else .004)

def bottle(loc, col, s=1, kind=0, glow=0):
    prof = [[(0, 0), (.1, 0), (.13, .04), (.13, .16), (.05, .24), (.04, .34), (.055, .35)], [(0, 0), (.06, 0), (.15, .1), (.13, .2), (.04, .28), (.04, .4), (.055, .41)], [(0, 0), (.07, 0), (.075, .28), (.04, .33), (.04, .4), (.05, .41)]][kind]
    x = lathe(prof, loc, mat(col, .06, 0, 0, glass=.6, emit=glow * .35), scale=s).modifiers.new('u', 'SUBSURF'); x.levels = x.render_levels = 2; cyl(.042 * s, .07 * s, (loc[0], loc[1], loc[2] + .41 * s), mat('8a6238', .9))

def crystal(loc, col, s=1, glow=.6, n=5):
    x, y, z = loc
    for i in range(n):
        h = s * R.uniform(.4, 1) * (1.3 if i == 0 else 1); a = R.random() * 6.28; t = 0 if i == 0 else R.uniform(.25, .6)
        m = mat(col, .12, 0, .3, 2, bump=.1, glass=.25) if not glow else mat(col, emit=glow)
        g = group(lambda: (cyl(.11 * s, h * .75, (0, 0, h * .375), m, n=6, bevel=0, smooth=False), cyl(.11 * s, h * .25, (0, 0, h * .875), m, r2=0, n=6, bevel=0, smooth=False)), (x + .08 * s * math.cos(a) * i ** .5, y + .08 * s * math.sin(a) * i ** .5, z), (t * math.cos(a), t * math.sin(a), a))

def coins(loc, r=.5, n=140, h=.35):
    g = GOLD(); ball(r, (loc[0], loc[1], loc[2] - r * .12), g, (1, 1, h * .75), .05)
    for _ in range(n):
        q = R.random() ** .5; a = R.random() * 6.283; z = r * h * math.sqrt(max(0, 1 - q * q)) * .9
        cyl(.055, .016, (loc[0] + r * q * math.cos(a) * 1.08, loc[1] + r * q * math.sin(a) * 1.08, loc[2] + z), g, (R.uniform(-.7, .7), R.uniform(-.7, .7), 0), n=14, bevel=0)

def sword(loc, rot=(0, 0, 0), s=1, hilt=None):
    h = hilt or BRASS(); st = mat('b9c0c9', .22, 1, .2, 4)
    return group(lambda: (flat([(-.06, .3), (.06, .3), (.05, 1.5), (0, 1.68), (-.05, 1.5)], (0, 0, 0), st, thick=.025), box((.42, .07, .06), (0, 0, .28), h), cyl(.03, .24, (0, 0, .14), mat('3a2015')), ball(.055, (0, 0, 0), h)), loc, rot, s)

def axe(loc, rot=(0, 0, 0), s=1):
    st = mat('858d96', .5, 1, .35, 5)
    b = [(.02, 1.18), (.12, 1.19), (.24, 1.12), (.36, .98)] + [(.36 + .17 * math.sin(math.pi * k / 10), .98 + .06 * k) for k in range(1, 10)] + [(.36, 1.58), (.24, 1.45), (.12, 1.38), (.02, 1.39)]; hi = mat('d5dbe2', .16, 1, .1, 5); ed = [(x + .035 * (x > .35), z) for x, z in b[3:14]]
    return group(lambda: (cyl(.035, 1.62, (0, 0, .81), wood(WOOD)), cyl(.055, .3, (0, 0, 1.285), IRON()), *[flat([(s * x, z) for x, z in b], (0, 0, 0), st, thick=.06) for s in (1, -1)], *[flat([(s * x, z) for x, z in b[3:14] + ed[::-1]], (0, 0, 0), hi, thick=.02) for s in (1, -1)]), loc, rot, s)

def shield(loc, col, rot=(0, 0, 0), s=1, round_=False):
    def f():
        if round_: lathe([(0, .16), (.2, .13), (.42, .04), (.45, 0), (.4, -.02)], (0, 0, 0), wood(col), (math.pi / 2, 0, 0)); lathe([(0, .24), (.09, .21), (.12, .14)], (0, 0, 0), BRASS(), (math.pi / 2, 0, 0)); lathe([(.44 + .03 * math.cos(q), .03 * math.sin(q)) for q in (math.tau * i / 8 for i in range(9))], (0, 0, 0), IRON(), (math.pi / 2, 0, 0))
        else:
            o = [(-.4, .5), (0, .56), (.4, .5), (.4, 0), (.25, -.35), (0, -.6), (-.25, -.35), (-.4, 0)]; flat([(x * 1.09, z * 1.08) for x, z in o], (0, .02, 0), IRON(), thick=.05); flat(o, (0, -.02, 0), mat(col, .5, .1, .3), thick=.06); flat([(-.06, .5), (.06, .5), (.06, -.5), (-.06, -.5)], (0, -.06, 0), GOLD(), thick=.02); flat([(-.38, .2), (.38, .2), (.38, .08), (-.38, .08)], (0, -.06, 0), GOLD(), thick=.02)
    return group(f, loc, rot, s)

def helm(loc, m, s=1, rot=(0, 0, 0)):
    return group(lambda: (lathe([(.2, -.25), (.225, -.18), (.24, -.1), (.246, -.02), (.245, .05), (.23, .13), (.2, .2), (.155, .26), (.1, .3), (.05, .322), (0, .33)], (0, 0, 0), m, n=64), box((.34, .04, .035), (0, -.225, .03), mat('060606'), bevel=0), box((.035, .06, .36), (0, -.235, -.02), BRASS())), loc, rot, s)

def armour_stand(loc, m, trim=None, s=1, rot=(0, 0, 0), cloth=None):
    def f():
        t = trim or BRASS(); cyl(.05, 1.1, (0, 0, .55), wood(DARKWOOD)); cyl(.34, .06, (0, 0, .03), wood(DARKWOOD))
        lathe([(.22, .92), (.27, 1.0), (.25, 1.12), (.33, 1.4), (.31, 1.58), (.15, 1.68), (.1, 1.7)], (0, 0, 0), m).scale = (1.1, .72, 1)
        for z, r in ((1.02, .275), (.9, .25)): o = cyl(r, .07, (0, 0, z), t, bevel=0); o.scale = (1.12, .76, 1)
        for i in range(-3, 4): box((.1, .05, .3), (i * .085, -.17 + abs(i) * .025, .74), m, bevel=.01)
        for a in (-1, 1): ball(.17, (.42 * a, 0, 1.55), m, (1, .95, .75)); ball(.13, (.47 * a, 0, 1.44), m, (1, .95, .8)); cyl(.075, .4, (.49 * a, 0, 1.2), m, (0, -.1 * a, 0), r2=.06)
        helm((0, 0, 1.925), m)
        if cloth: flat([(-.42, 1.6), (.42, 1.6), (.52, .25), (.2, .12), (-.2, .2), (-.5, .1)], (0, .2, 0), mat(cloth, .9, sheen=.4), thick=.03)
    return group(f, loc, rot, s)

def pine(loc, h=3, snow=0, col='1f3a2a', s=None):
    x, y, z = loc; cyl(.05 * h, .25 * h, (x, y, z + .12 * h), wood(DARKWOOD), n=8); L = 7
    for i in range(L):
        t = i / L; r = .33 * h * (1 - t) ** .85 + .02 * h; n = 22; vs = [(0, 0, .24 * h)]
        for k in range(n): a = math.tau * k / n; q = r * (1 if k % 2 else .68) * R.uniform(.85, 1.12); vs.append((q * math.cos(a), q * math.sin(a), -.035 * h * (1 if k % 2 else .2) + R.uniform(-.01, .01) * h))
        at = (x, y, z + (.16 + t * .7) * h); fs = [(0, k + 1, (k + 1) % n + 1) for k in range(n)]; mesh(vs, fs, at, mat(col, .95, 0, .5, 2), (R.uniform(-.05, .05),) * 3)
        if snow: mesh([(vx * .86, vy * .86, vz + .022 * h) for vx, vy, vz in vs], fs, at, mat('e8f0fa', .8, 0, .06), (0, 0, .1))

def ground(size, m, amp=.3, freq=.25, res=120, loc=(0, 0, 0), f=None):
    vs, fs = [], []; sx, sy = size
    for j in range(res + 1):
        for i in range(res + 1):
            x = (i / res - .5) * sx; y = (j / res - .5) * sy; z = amp * noise.fractal(V((x * freq, y * freq, 3)), 1, 2, 5); vs.append((x, y, f(x + loc[0], y + loc[1], z) if f else z))
    for j in range(res):
        for i in range(res): a = j * (res + 1) + i; fs.append((a, a + 1, a + res + 2, a + res + 1))
    return mesh(vs, fs, loc, m, smooth=True)

def mountain(loc, r, h, m, snow=None, res=150, seed=0, sharp=1.25, smooth=False):
    vs, fs = [], []
    for j in range(res + 1):
        for i in range(res + 1):
            x = i / res * 2 - 1; y = j / res * 2 - 1; d = min(1, math.hypot(x, y)); k = 1 - noise.ridged_multi_fractal(V((x * 1.7 + seed, y * 1.7, seed)), 1, 2.1, 6, 1, 2) * .3
            vs.append((x * r, y * r, h * max(0, (1 - d) ** sharp * (1.25 - .55 * k) + (1 - d) * .12 * noise.fractal(V((x * 7 + seed, y * 7, 0)), 1, 2, 4))))
    for j in range(res):
        for i in range(res): a = j * (res + 1) + i; fs.append((a, a + 1, a + res + 2, a + res + 1))
    if snow:
        m = bpy.data.materials.new('mt'); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; p = n['Principled BSDF']; p.inputs['Roughness'].default_value = .9
        g = n.new('ShaderNodeNewGeometry'); s = n.new('ShaderNodeSeparateXYZ'); s2 = n.new('ShaderNodeSeparateXYZ'); a = n.new('ShaderNodeMath'); a.operation = 'MULTIPLY_ADD'; cr = n.new('ShaderNodeValToRGB')
        l.new(g.outputs['Normal'], s.inputs[0]); l.new(g.outputs['Position'], s2.inputs[0]); l.new(s2.outputs['Z'], a.inputs[0]); a.inputs[1].default_value = .75 / h; l.new(s.outputs['Z'], a.inputs[2]); l.new(a.outputs[0], cr.inputs[0])
        cr.color_ramp.elements[0].position = .72; cr.color_ramp.elements[1].position = .86; cr.color_ramp.elements[0].color = rgb(snow[0]); cr.color_ramp.elements[1].color = rgb(snow[1]); l.new(cr.outputs[0], p.inputs['Base Color'])
    return mesh(vs, fs, loc, m, smooth=smooth)

def room(w, d, h, wall, floor_, beams=True, planks=True):
    """an open-fronted room: floor, back and side walls, ceiling beams"""
    if planks:
        n = int(w / .42)
        for i in range(n): box((w / n - .012, d + 6, .08), (-w / 2 + (i + .5) * w / n, d / 2 - 3, -.04), floor_, bevel=.012)
    else:
        for i in range(int(w / .8) + 1):
            for j in range(-7, int(d / .8) + 1): box((.78, .78, .1), (-w / 2 + i * .8, j * .8, -.05 + R.uniform(-.012, .012)), floor_, bevel=.03)
    box((w, .2, h), (0, d + .1, h / 2), wall, bevel=0)
    for a in (-1, 1): box((.2, d + 6, h), (a * (w / 2 + .1), d / 2 - 3, h / 2), wall, bevel=0)
    if beams:
        b = wood(DARKWOOD)
        for y in (.6, d * .5, d - .3): box((w, .26, .3), (0, y, h - .1), b, bevel=.03)
        for x in (-w / 2 + .15, -w / 6, w / 6, w / 2 - .15): box((.24, .2, h), (x, d - .08, h / 2), b, bevel=.03)
        box((w, .2, .22), (0, d - .1, h * .36), b, bevel=.03)

def shelf(x0, x1, y, z, d=.42):
    box((x1 - x0, d, .06), ((x0 + x1) / 2, y, z), wood('5a3820'))
    for x in (x0 + .15, x1 - .15): box((.06, d * .8, .18), (x, y + .05, z - .11), wood(DARKWOOD))

SCENES = {}
def scene(f): SCENES[f.__name__] = f; return f

def stars(n, y, w, h, z0, r=.5, col='dfe9ff'):
    for _ in range(n): ball(r * R.uniform(.3, 1) ** 2, (R.uniform(-w, w), y, z0 + R.random() * h), mat(col, emit=R.choice([2, 5, 12])), sub=1)

def moon(loc, r, col='e9efff', e=1.6):
    ball(r, loc, None or moon_mat(col, e), sub=5)

def moon_mat(col, e):
    m = bpy.data.materials.new('moon'); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; p = n['Principled BSDF']
    t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 2.2; t.inputs['Detail'].default_value = 8; tc = n.new('ShaderNodeTexCoord'); l.new(tc.outputs['Generated'], t.inputs['Vector'])
    cr = n.new('ShaderNodeValToRGB'); c = rgb(col); cr.color_ramp.elements[0].position = .38; cr.color_ramp.elements[1].position = .6
    cr.color_ramp.elements[0].color = tuple(x * .5 for x in c[:3]) + (1,); cr.color_ramp.elements[1].color = c; l.new(t.outputs[0], cr.inputs[0]); l.new(cr.outputs[0], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = e; p.inputs['Base Color'].default_value = (0, 0, 0, 1); return m

def tower(x, y, z, r, h, st, roof, lit='ffb35a', n=10):
    cyl(r, h, (x, y, z + h / 2), st, n=n, r2=r * .9, bevel=0, smooth=False); cyl(r * 1.18, r * .35, (x, y, z + h), st, n=n, bevel=0, smooth=False); cyl(r * 1.3, r * 2.7, (x, y, z + h + r * 1.5), roof, r2=0, n=n, bevel=0, smooth=False)
    for k in range(int(h / (r * 1.4))):
        for a in (-1.9, -1.2):
            if R.random() < .6: box((r * .16, r * .16, r * .42), (x + r * .97 * math.cos(a), y + r * .97 * math.sin(a), z + h * .3 + k * r * 1.05), mat(lit, emit=9), bevel=0)

def spire(x, y, z, r, h, st, roof, n=8, lit='ffb35a', k=4.2):
    """a gothic tower: buttressed, crenellated, with a steep roof and slit windows"""
    cyl(r, h, (x, y, z + h / 2), st, n=n, r2=r * .86, bevel=0, smooth=False)
    for i in range(n): a = math.tau * (i + .5) / n; box((r * .16, r * .22, h * .72), (x + r * math.cos(a), y + r * math.sin(a), z + h * .36), st, (0, 0, a), 0)
    for zz, f in ((.55, 1.0), (.985, 1.14)): cyl(r * f, r * .16, (x, y, z + h * zz), st, n=n, bevel=0, smooth=False)
    for i in range(n): a = math.tau * i / n; box((r * .3, r * .22, r * .4), (x + r * 1.05 * math.cos(a), y + r * 1.05 * math.sin(a), z + h + r * .2), st, (0, 0, a), 0); 
    for i in range(0, n, 2): a = math.tau * (i + .5) / n; cyl(r * .12, r * 1.3, (x + r * math.cos(a), y + r * math.sin(a), z + h + r * .75), roof, r2=0, n=5, bevel=0, smooth=False)
    cyl(r * .95, r * k, (x, y, z + h + r * k / 2), roof, r2=0, n=n, bevel=0, smooth=False); cyl(r * .03, r * 1.0, (x, y, z + h + r * (k + .3)), IRON(), n=5)
    for j in range(max(2, int(h / (r * 1.7)))):
        for a in (-2.0, -1.57, -1.14):
            if R.random() < .42: box((r * .1, r * .16, r * .5), (x + r * .93 * math.cos(a), y + r * .93 * math.sin(a), z + h * .16 + j * r * 1.6), mat(lit, emit=R.choice([5, 9, 13])), bevel=0)

def exile(loc, s=1, rot=(0, 0, 0)):
    """a cloaked traveller seen from behind, sword on the back"""
    def f():
        ck = mat('2f1c20', .95, 0, .35, 3); n = 60; rows = [(.1, 1.60), (.2, 1.58), (.34, 1.5), (.37, 1.36), (.33, 1.1), (.37, .8), (.46, .45), (.6, .1)]; vs, fs = [], []
        for r, z in rows:
            for i in range(n):
                a = math.tau * i / n; fold = .1 * math.sin(a * 9 + z * 1.5) * max(0, 1.5 - z); sway = max(0, 1.35 - z)
                vs.append((r * (1 + fold) * math.cos(a) + sway ** 1.6 * .34, r * .62 * (1 + fold) * math.sin(a) - sway ** 2 * .16, z + (.09 * math.sin(a * 3 + 1) if z < .2 else 0)))
        for j in range(len(rows) - 1):
            for i in range(n): k = (i + 1) % n; fs.append((j * n + i, j * n + k, (j + 1) * n + k, (j + 1) * n + i))
        mesh(vs, fs, (0, 0, 0), ck, smooth=True)
        h = lathe([(.24, -.22), (.2, -.1), (.185, .05), (.14, .18), (.05, .26), (0, .27)], (0, .01, 1.76), ck, (-.12, 0, 0)); h.scale = (.92, 1.12, 1)
        for a, k in ((-1, .9), (1, 1.15)): o = ball(.16 * k, (.33 * a, 0, 1.5), IRON(), (1.1, 1, .72), rot=(0, .5 * a, 0)); cyl(.17 * k, .03, (.35 * a, 0, 1.43), BRASS(), (0, .5 * a, 0))
        for a in (-1, 1): cyl(.08, .5, (.12 * a + .04, .02, .05), mat('17110f', .9))
        sword((.42, -.36, .5), (0, -.5, 0), 1.0)
        for q, z in ((0, 1.56), (.12, 1.5)):
            pts = [(-.02, -.18, z), (.3, -.2, z + .03), (.62, -.12, z + .1), (.95, -.02, z - .02), (1.3, -.1, z + .1 - q)]; vv = [(x, y, zz + d * (.07 + .02 * i)) for i, (x, y, zz) in enumerate(pts) for d in (-1, 1)]
            o = mesh(vv, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(4)], (0, 0, 0), mat('8f2a24', .9, sheen=.5), smooth=True, solid=.02); x = o.modifiers.new('u', 'SUBSURF'); x.levels = x.render_levels = 3
    return group(f, loc, rot, s)

@scene
def title():
    reset(2560, 1440, .5, 200, paint=5, seed=11)
    world('33406e', .5, [(.1, '323c68'), (.35, '141d42'), (.8, '070b22')])
    camera((0, -30, 6.2), (-9, 60, 20.0), 27)
    stars(520, 520, 480, 330, 60, 1.0); mx = 21
    moon((mx + 34, 420, 178), 58, 'ffedcf', 1.9)
    light('SUN', (mx + 60, 160, 120), 2.8, 'b4c6ff', .02, (0, 60, 0)); light('SUN', (-60, -60, 40), .55, '7f8fd8', .3, (0, 60, 0)); light('SUN', (mx + 90, 40, 26), .7, 'ff9a68', .1, (0, 90, 20))
    sn = ('20253c', 'b9c8ea'); k = dict(res=60 if QUICK else 300, smooth=True)
    mountain((-190, 330, -20), 160, 175, None, sn, seed=3, **k); mountain((210, 340, -25), 180, 150, None, sn, seed=9, **k); mountain((-60, 400, -20), 170, 150, None, sn, seed=5, **k)
    mountain((-100, 190, -14), 88, 74, None, ('1a1f34', '8c9dc8'), seed=21, **k); mountain((128, 180, -14), 84, 70, None, ('1a1f34', '8c9dc8'), seed=33, **k)
    cloud((-60, 300, 70), 520, 90, '7384bd', .5, 3, 2.4, .5); cloud((160, 380, 150), 560, 80, 'c9a9a0', .5, 7, 2.6, .5); cloud((-160, 410, 210), 560, 90, '5d6ca6', .5, 13, 2.2, .45)
    mountain((mx, 150, -12), 58, 58, None, ('232438', '626c94'), seed=44, sharp=1.0, **k)
    st = mat('4c5068', .95, 0, .45, .35, bump=.5); rf = mat('1f2338', .7, .2, .3, .3)
    for x, y, z, r, h in ((0, 148, 30, 4.6, 42), (-9, 144, 27, 2.7, 30), (9.5, 145, 27, 3.0, 33), (-16, 141, 20, 2.3, 24), (17.5, 141, 20, 2.4, 25), (4.8, 138, 26, 1.9, 27), (-4.8, 137, 25, 1.8, 23), (-23, 137, 12, 1.9, 21), (25, 137, 11, 2.0, 21), (0, 131, 18, 1.7, 17), (-11, 132, 16, 1.6, 16), (12.5, 131, 15, 1.7, 16), (31, 134, 5, 1.6, 15), (-30, 135, 6, 1.6, 15)): spire(mx + x, y, z, r, h, st, rf)
    for x0, x1, y, z, h in ((-24, -10, 139, 10, 14), (-17, 18, 142, 20, 17), (18, 32, 136, 6, 13), (-12, 13, 132, 13, 11), (-31, -22, 136, 5, 9)):
        box((x1 - x0, 2.2, h), (mx + (x0 + x1) / 2, y, z + h / 2), st, bevel=0)
        for i in range(int((x1 - x0) / 1.4)):
            X = mx + x0 + .8 + i * 1.4; box((.7, 2.5, 1.0), (X, y, z + h + .4), st, bevel=0)
            if i % 3 == 0: box((.5, 1, h), (X, y - 1.3, z + h / 2 - 1), st, bevel=0)
            elif R.random() < .5: box((.24, .3, 1.0), (X, y - 1.15, z + h * R.uniform(.4, .75)), mat('ffb35a', emit=9), bevel=0)
    light('POINT', (mx, 120, 26), 7000, 'ff8f42', 4); light('POINT', (mx - 4, 138, 62), 3500, 'ffb070', 3); light('POINT', (mx + 22, 128, 20), 2600, 'ff8f42', 3)
    gz = lambda x, y: 5 * noise.fractal(V((x * .02, (y - 130) * .02, 3)), 1, 2, 5) - 8
    road = lambda y: 2 + (y - 20) * .17 + 9 * math.sin(y * .05); ground((460, 330), mat('1a2036', .95, 0, .4, .1), 5, .02, 200, (0, 130, -8))
    for _ in range(300 if QUICK else 900):
        x = R.uniform(-150, 150); y = R.uniform(20, 135)
        if abs(x - road(y)) < 3 + y * .03: continue
        pine((x, y, gz(x, y) - .3), R.uniform(3.4, 7.5), R.random() < .45, '14203a')
    for i in range(30):
        y = 22 + i * 3.6; x = road(y); z = gz(x, y); ball(.15, (x + R.uniform(-1, 1), y, z + 1), mat('ff9d45', emit=40), sub=2); light('POINT', (x, y, z + 1.6), 80, 'ff9340', .3)
    for y, z, h, c, a in ((60, -1, 14, '6577b4', .34), (95, 2, 20, '7285c4', .42), (126, 7, 24, '8296d2', .5), (165, 14, 40, '8090cc', .4)): cloud((-10, y, z), 330, h, c, a, y * .1, 2.0, .42, .46)
    rk = mat('2c2d3e', .95, 0, .45, 1.2, bump=.9)
    for r, p, sc, q in ((5, (3.6, -11.4, -1.1), (1.5, 1, .9), .15), (3.2, (-16.5, -11, .6), (1.6, 1, 1.1), .24), (4, (17.5, -10, -1.2), (1.4, 1, 1), .22), (2.6, (9.5, -11.5, -2.2), (1.6, 1, 1), .25), (3, (-9, -12, -2.9), (2, 1, 1), .25)): ball(r, p, rk, sc, q, sub=6)
    exile((3.0, -13.4, 3.1), 1.5, (0, 0, .2)); lantern((5.35, -13.6, 3.55), 60, .8, chain=0)
    for x, y, z, h in ((-17.6, -12, 2, 10.5), (-14.6, -8, .6, 8), (17, -12, 2, 10), (14.6, -8, .4, 7.4), (20, -9, 0, 11), (-21, -8, 1, 11), (-12.4, -5, -2, 7)): pine((x, y, z), h, 1, '121c32')
    cloud((0, -4, -1.5), 70, 7, '5c6dab', .3, 5, 2, .3)
    render('title')

def aurora(cols, y=70, z=30, amp=6):
    for k, c in enumerate(cols):
        vs, fs = [], []; n = 80
        for i in range(n + 1): x = (i / n - .5) * 80; yy = y + amp * math.sin(i * .16 + k * 2); vs += [(x, yy, z + k * 5), (x, yy + 3, z + 17 + k * 5 + 3 * math.sin(i * .3))]
        for i in range(n): fs.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
        o = mesh(vs, fs, (0, 0, 0), mat(c), smooth=True); m = bpy.data.materials.new('au'); m.use_nodes = True; q = m.node_tree.nodes; q.clear(); l = m.node_tree.links
        a = q.new('ShaderNodeAddShader'); t = q.new('ShaderNodeBsdfTransparent'); e = q.new('ShaderNodeEmission'); u = q.new('ShaderNodeOutputMaterial'); tc = q.new('ShaderNodeTexCoord'); sp = q.new('ShaderNodeSeparateXYZ'); mu = q.new('ShaderNodeValToRGB')
        l.new(tc.outputs['Generated'], sp.inputs[0]); l.new(sp.outputs['Z'], mu.inputs[0]); mu.color_ramp.elements[0].color = (0, 0, 0, 1); mu.color_ramp.elements[1].color = (0, 0, 0, 1); k2 = mu.color_ramp.elements.new(.3); k2.color = rgb(c); l.new(mu.outputs[0], e.inputs[0]); e.inputs[1].default_value = .55
        l.new(e.outputs[0], a.inputs[0]); l.new(t.outputs[0], a.inputs[1]); l.new(a.outputs[0], u.inputs[0]); o.data.materials.clear(); o.data.materials.append(m)

def cottage(loc, s=1, rz=0, snow=1, wall='6e5440', lit='ffb04a'):
    def f():
        w = mat(wall, .9, 0, .3, 3); t = wood(DARKWOOD); box((2.4, 2, 1.5), (0, 0, .75), w)
        for x in (-1.15, 0, 1.15): box((.12, .06, 1.5), (x, -1.02, .75), t)
        mesh([(-1.2, -1, 1.5), (1.2, -1, 1.5), (0, -1, 2.7), (-1.2, 1, 1.5), (1.2, 1, 1.5), (0, 1, 2.7)], [(0, 1, 2), (3, 5, 4)], (0, 0, 0), w)
        for a in (-1, 1):
            box((1.95, 2.5, .1), (a * .68, 0, 2.08), wood('4a2f20'), (0, a * .785, 0))
            if snow: box((1.9, 2.55, .14), (a * .74, 0, 2.17), mat('eef4ff', .8, 0, .06), (0, a * .785, 0), .07)
        box((.36, .36, 1), (.7, .2, 2.5), STONE())
        if snow: box((.44, .44, .12), (.7, .2, 3.04), mat('eef4ff', .8, 0, .06), bevel=.05)
        for x in (-.62, .62): box((.5, .04, .5), (x, -1.03, .85), mat(lit, emit=6)); box((.04, .06, .5), (x, -1.05, .85), t); box((.5, .06, .04), (x, -1.05, .85), t)
        box((.42, .06, .95), (0, -1.03, .48), wood('7a3524')); light('POINT', (0, -2, .9), 34, 'ffa045', .3)
    return group(f, loc, (0, 0, rz), s)

@scene
def season_christmas():
    reset(480, 1960, .5, 160, paint=4, seed=5)
    world('24406e', .7, [(.3, '15295a'), (.8, '081234')]); camera((0, -26, 9), (0, 20, 14.6), 38)
    aurora(['2ee6a0', '35b8e8', '8a5cf0'], 80, 40); stars(260, 120, 40, 90, 24, .3); light('SUN', (-20, -30, 40), 1.1, '9fb8ff', .2, (0, 10, 0))
    mountain((-22, 78, -4), 34, 34, None, ('2a3a5c', 'e6efff'), 150, 3); mountain((24, 88, -4), 40, 40, None, ('2a3a5c', 'e6efff'), 150, 8)
    sm = mat('dfe9fb', .85, 0, .08, .6, bump=.2); ground((90, 90), sm, 1.1, .08, 140, (0, 22, 0))
    for _ in range(90): x = R.uniform(-16, 16); y = R.uniform(14, 54); pine((x, y, -.2), R.uniform(3, 6.5), 1, '1f4436')
    for x, y, s, r in ((-2.6, 6, 1.1, .3), (2.7, 9, 1.15, -.35), (-3.2, 13.5, 1.1, .2), (3.4, 16, 1.1, -.2)): cottage((x, y, .1), s, r)
    # the great tree
    pine((0, 20, 0), 14, 1, '1d4a34'); st = mat('ffd76a', emit=30); flat([(math.sin(i * math.pi / 5) * (.9 if i % 2 == 0 else .38), math.cos(i * math.pi / 5) * (.9 if i % 2 == 0 else .38)) for i in range(10)], (0, 19.6, 14.4), st, thick=.2); light('POINT', (0, 17, 14.4), 500, 'ffd27a', .4)
    for i in range(150):
        t = i / 150; r = (1 - t) ** .85 * 4.5 + .2; a = i * 1.05; q = R.uniform(.85, 1)
        ball(.13, (r * q * math.cos(a), 20 + r * q * math.sin(a) - .3, 2.5 + t * 11), mat(R.choice(['ff4b3a', 'ffc94a', '4fd0ff', '6cf07a', 'ff7ad0']), emit=14), sub=2)
    for k in range(3):
        y = 4 + k * 5; z = 6.4 + k * 1.1; rope([(-6 + i * 2, y, z - 1.1 * math.cos((i - 3) * .5)) for i in range(7)], .02, mat('1a1a22'))
        for i in range(13): x = -6 + i; ball(.11, (x, y, z - .18 - 1.1 * math.cos((x) * .25)), mat(['ff4b3a', 'ffc94a', '4fd0ff', '6cf07a'][i % 4], emit=20), sub=2)
    lantern((-1.1, 1, 2.1), 60, 1, chain=0); cyl(.06, 2.2, (-1.1, 1, 1), IRON()); ball(.8, (2, 1.5, .6), sm); ball(.55, (2, 1.5, 1.6), sm); ball(.38, (2, 1.5, 2.35), sm); cyl(.05, .4, (2, 1.05, 2.35), mat('ff7a2a', .7), (math.pi / 2, 0, 0), r2=0); cyl(.32, .4, (2, 1.5, 2.85), mat('1c1c26', .7)); cyl(.5, .05, (2, 1.5, 2.66), mat('1c1c26', .7))
    for x, c, b in ((-2.3, 'b3302a', 'ffd76a'), (-1.75, '2f7a4a', 'e9e2d0'), (-2.05, '3a5ea8', 'ffd76a')): z = .35 if c != '3a5ea8' else .95; box((.6, .6, .6), (x, .2, z), mat(c, .6)); box((.62, .14, .62), (x, .2, z), mat(b, .4)); box((.14, .62, .62), (x, .2, z), mat(b, .4))
    for _ in range(420): ball(R.uniform(.02, .06), (R.uniform(-9, 9), R.uniform(-16, 20), R.uniform(0, 34)), mat('ffffff', emit=1.6), sub=1)
    render('season_christmas')

def pumpkin(loc, s=1, lit=True, rz=0):
    def f():
        vs, fs = [], []; n = 60; m = 18
        for j in range(m + 1):
            p = math.pi * j / m
            for i in range(n): a = math.tau * i / n; r = math.sin(p) * (.5 + .05 * abs(math.sin(a * 5))) + .02; vs.append((r * math.cos(a), r * math.sin(a), .4 - .36 * math.cos(p) * (1 - .16 * math.exp(-(p * 3) ** 2))))
        for j in range(m):
            for i in range(n): k = (i + 1) % n; fs.append((j * n + i, j * n + k, (j + 1) * n + k, (j + 1) * n + i))
        mesh(vs, fs, (0, 0, 0), mat('d2641a', .55, 0, .25, 2), (math.pi, 0, 0)).location.z = .8
        cyl(.06, .24, (0, 0, .84), mat('4d5a26', .9), (.2, .1, 0), r2=.04)
        if lit:
            e = mat('ffc24a', emit=16)
            for a in (-1, 1): flat([(-.1, 0), (.1, 0), (0, .15)], (.18 * a, -.52, .46), e, (.1, 0, 0), .06, 0)
            flat([(-.28, .1), (-.18, .03), (-.1, .08), (0, .0), (.1, .08), (.18, .03), (.28, .1), (.16, -.08), (0, -.12), (-.16, -.08)], (0, -.55, .27), e, (-.1, 0, 0), .06, 0); light('POINT', (0, -.9, .4), 16, 'ff9030', .1)
    return group(f, loc, (0, 0, rz), s)

def deadtree(loc, h=6, s=0, col='1c1620'):
    b = mat(col, .95, 0, .4, 3)
    def grow(p, d, l, r, k):
        q = p + d * l; pts = [p, p + d * l * .5 + V((R.uniform(-.12, .12), R.uniform(-.1, .1), 0)) * l, q]; rope(pts, r, b)
        if k:
            for _ in range(3 if k > 1 else 2): grow(p + d * l * R.uniform(.55, 1), (d + V((R.uniform(-.95, .95), R.uniform(-.6, .6), R.uniform(-.1, .6)))).normalized(), l * R.uniform(.55, .75), r * .55, k - 1)
    grow(V(loc), V((R.uniform(-.15, .15), 0, 1)).normalized(), h * .42, h * .035, 4)

@scene
def season_halloween():
    reset(480, 1960, .45, 160, paint=4, seed=9)
    world('5a2a4a', .6, [(.2, '3a1c48'), (.7, '120a24')]); camera((0, -26, 9), (0, 20, 14.6), 38)
    moon((3.5, 120, 62), 17, 'ffb45a', 2.0); stars(120, 130, 45, 90, 30, .25); light('SUN', (12, 60, 40), 2.2, 'ff9c5a', .05, (0, 10, 0)); light('SUN', (-20, -30, 30), .8, '8a6cff', .3, (0, 10, 0))
    mountain((-24, 80, -4), 36, 26, mat('1d1428', .95), None, 120, 3); mountain((26, 84, -4), 40, 30, mat('1d1428', .95), None, 120, 8)
    ground((90, 90), mat('2c2230', .95, 0, .5, .6), 1.2, .09, 140, (0, 22, 0))
    # the manor on the hill
    mountain((0, 44, -2), 17, 13, mat('241a2c', .95, 0, .4, .3), None, 120, 12, .8); st = mat('3a3048', .95, 0, .3, .5); rf = mat('1a1424', .8)
    for x, y, z, r, h in ((0, 42, 8, 1.9, 12), (-3.4, 41, 7.5, 1.4, 7.5), (3.5, 41, 7.5, 1.4, 9), (1.8, 39.5, 8, .9, 6)): tower(x, y, z, r, h, st, rf, 'ffa030')
    box((7, 2, 5), (0, 41, 10), st, bevel=0)
    for i in range(6): box((.3, .1, .7), (-2.6 + i * 1.05, 39.9, 10.6), mat('ffa030', emit=8), bevel=0)
    for x, y, h in ((-4.6, 4, 12), (5, 9, 14), (-6, 18, 13), (6.4, 24, 13)): deadtree((x, y, 0), h)
    for i in range(14):
        x = R.uniform(-5, 5); y = R.uniform(2, 24); s = R.uniform(.8, 1.2); g = STONE('5b566a')
        flat([(-.4, 0), (-.4, .8), (-.25, 1.05), (0, 1.15), (.25, 1.05), (.4, .8), (.4, 0)], (x, y, .1), g, (R.uniform(-.1, .1), R.uniform(-.14, .14), R.uniform(-.3, .3)), .2, .04)
    for x, y, s, l in ((-1.9, 0, 1.5, 1), (.9, -1, 1.15, 1), (2.4, 1, 1.7, 1), (-.4, 3, 1, 1), (-3, 3.4, 1.1, 0), (3.2, 5, 1.1, 1), (-1.6, 7, 1.2, 1), (1.3, 10, 1.3, 1)): pumpkin((x, y, .1), s, l, R.uniform(-.4, .4))
    for i in range(26):
        x, y, z, s = R.uniform(-7, 7), R.uniform(8, 60), R.uniform(12, 34), R.uniform(.5, 1.2)
        flat([(-1, .35), (-.55, .2), (-.3, .28), (-.12, .1), (-.08, .24), (0, .16), (.08, .24), (.12, .1), (.3, .28), (.55, .2), (1, .35), (.75, -.05), (.5, .02), (.3, -.12), (0, -.2), (-.3, -.12), (-.5, .02), (-.75, -.05)], (x, y, z), mat('0c0812', .9), (R.uniform(-.3, .3), R.uniform(-.4, .4), 0), .03, 0).scale = (s, s, s)
    lantern((-2.7, 1.5, 3.4), 90, 1.1, 'ffa040', chain=0); fog((40, 40, 3.4), (0, 20, 1.2), .05, 'a58ad8', .3); render('season_halloween')

def rose(loc, s, col, rot=(0, 0, 0)):
    def f():
        m = mat(col, .6, 0, .25, 3, sheen=.4)
        for i in range(16):
            a = i * 2.4; r = .03 + i * .024; t = .15 + i * .062; o = ball(.17 + i * .008, (0, 0, 0), m, (1, .28, .9), sub=2); o.location = (r * math.cos(a), r * math.sin(a), .16 - i * .012); o.rotation_euler = (t, 0, a - math.pi / 2)
    return group(f, loc, rot, s)

def heart(k=1): return [(k * .062 * 16 * math.sin(t) ** 3, k * .062 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))) for t in (math.tau * i / 40 for i in range(40))]

@scene
def season_valentine():
    reset(480, 1960, .5, 160, paint=4, seed=4)
    world('f0a08c', .6, [(.12, 'd8788c'), (.4, '7a4488'), (.85, '2a1f5c')]); camera((0, -26, 9), (0, 20, 14.6), 38)
    ball(9, (0, 120, 16), mat('ffd9a0', emit=3.2)); stars(150, 130, 45, 60, 50, .25); light('SUN', (0, 60, 14), 3, 'ffb08a', .05, (0, 0, 3)); light('SUN', (-20, -30, 30), 1.1, 'ffb4d8', .3, (0, 10, 0))
    mountain((-24, 84, -4), 36, 24, mat('5c3a6c', .95), None, 120, 3); mountain((26, 88, -4), 40, 27, mat('5c3a6c', .95), None, 120, 8)
    ground((90, 90), mat('4a5a3c', .95, 0, .4, .6), .8, .09, 140, (0, 22, 0)); st = mat('d8b4b4', .9, 0, .2, .5); rf = mat('a0405c', .7)
    mountain((0, 50, -2), 18, 9, mat('5a5a4a', .95, 0, .4, .3), None, 120, 12, .8)
    for x, y, z, r, h in ((0, 48, 5, 2, 15), (-3.6, 47, 5, 1.4, 9), (3.6, 47, 5, 1.4, 11), (-6, 46, 3, 1.1, 7), (6, 46, 3, 1.1, 7)): tower(x, y, z, r, h, st, rf, 'ffd080')
    box((10, 2, 5), (0, 47, 6), st, bevel=0)
    for i in range(18): box((.9, .5, .08), (R.uniform(-.2, .2), -2 + i * 1.7, .16 + .03 * i), STONE('a89a94'), (0, 0, R.uniform(-.2, .2)), .05)
    # rose arches down the garden path
    for k, y in enumerate((1, 8, 16, 26)):
        w = 3.4; pts = [(-w, y, 0), (-w, y, 5.4), (-w * .7, y, 8), (0, y, 9.2), (w * .7, y, 8), (w, y, 5.4), (w, y, 0)]; rope(pts, .13, wood('6a4a34'))
        for i in range(120 if k < 2 else 70):
            t = R.random() * (len(pts) - 1); a = int(t); p = V(pts[a]).lerp(V(pts[a + 1]), t - a); o = V((R.gauss(0, .3), R.uniform(-.5, .1), R.gauss(0, .3)))
            if R.random() < .5: rose(p * .97 + o, R.uniform(.6, 1.15), R.choice(['c8203a', 'e8587a', 'f4a0b4', 'b01830']), (R.uniform(1, 1.9), R.uniform(-.5, .5), 0))
            else: ball(.3, p * .97 + o, mat('3d5c34', .9, 0, .4), (1, .25, .6), rot=(R.random() * 3, R.random() * 3, 0), sub=2)
    for i in range(22):
        x, y, z, s = R.uniform(-6, 6), R.uniform(2, 40), R.uniform(8, 34), R.uniform(.35, .9); flat(heart(s), (x, y, z), mat(R.choice(['ff4a6a', 'ff8aa8', 'ffb0a0']), emit=1.6), (0, R.uniform(-.3, .3), R.uniform(-.5, .5)), .16 * s, .04)
    for x, y in ((-2.2, -1.5), (2.3, -.5), (-2.2, 5), (2.2, 6)): candle((x, y, .15), .7, 18, .16)
    for _ in range(150): o = ball(.09, (R.uniform(-7, 7), R.uniform(-14, 20), R.uniform(0, 30)), mat('f490a8', .7), (1, .25, .7), rot=(R.random() * 3, R.random() * 3, 0), sub=1)
    render('season_valentine')

# ---- the pages. The thing you click sits in the middle of the picture, a little below centre. ----
def stage(exposure=.45, sky='1a1c2a', strength=.25, seed=7, cam=((0, -8.2, 2.5), (0, 3, 1.35)), lens=33, look='AgX - Medium High Contrast', top=None):
    reset(1800, 820, exposure, 170, look, 4, seed=seed); world(sky, strength, top); camera(*cam, lens)

def fire(loc, s=1, power=300, col='ff7a26'):
    for i in range(9):
        a = i * 2.4; r = .22 * s * (i / 9) ** .5; h = s * R.uniform(.45, 1) * (1.15 - r)
        lathe([(0, 0), (.13, .12), (.15, .3), (.08, .65), (0, 1)], (loc[0] + r * math.cos(a) * 1.6, loc[1] + r * math.sin(a), loc[2]), mat(R.choice(['ff5a14', 'ff8a22', 'ffc04a']), emit=R.choice([6, 9, 13])), (R.uniform(-.15, .15), R.uniform(-.2, .2), 0), 10, 1).scale = (s, s, h)
    light('POINT', (loc[0], loc[1] - .4 * s, loc[2] + .6 * s), power, col, .3 * s)

def brickwall(x0, x1, y, z0, z1, col='4a4245', arch=None, d=.3):
    m = STONE(col); z = z0; k = 0
    while z < z1:
        x = x0 - (.3 if k % 2 else 0)
        while x < x1:
            w = .6; cx = x + w / 2; cz = z + .14
            if not (arch and abs(cx - arch[0]) < arch[1] and cz < arch[2] + math.sqrt(max(0, arch[1] ** 2 - (cx - arch[0]) ** 2))): box((w - .03, d + R.uniform(-.05, .05), .27), (cx, y, cz), m, bevel=.03)
            x += w
        z += .29; k += 1
    if arch:
        n = 13
        for i in range(n + 1): a = math.pi * i / n; box((.34, d + .22, .24), (arch[0] + (arch[1] + .1) * math.cos(a), y - .05, arch[2] + (arch[1] + .1) * math.sin(a)), STONE('6a6064'), (0, -a, 0), .03)

def window(x, y, z, w=1.3, h=1.7, col='8fb4ff', e=2.2, power=160, warm=None):
    box((w, .05, h), (x, y, z), mat(col, emit=e * .45), bevel=0); f = wood(DARKWOOD)
    for a in (-1, 0, 1): box((.09, .12, h + .1), (x + a * w / 2, y - .05, z), f)
    for a in (-1, 0, 1): box((w + .1, .12, .09), (x, y - .05, z + a * h / 2), f)
    box((w + .35, .3, .1), (x, y - .1, z - h / 2 - .08), f); light('AREA', (x, y - .4, z), power, col, w, (x * .4, y - 6, 0))

def table(x0, x1, y, z=.95, d=1.1, m=None):
    m = m or wood('6e4627'); n = 4
    for i in range(n): box((x1 - x0, d / n - .015, .1), ((x0 + x1) / 2, y - d / 2 + (i + .5) * d / n, z - .05), m, bevel=.02)
    for x in (x0 + .16, x1 - .16):
        for yy in (y - d / 2 + .14, y + d / 2 - .14): box((.16, .16, z - .1), (x, yy, (z - .1) / 2), wood(DARKWOOD), bevel=.02)
    box((x1 - x0 - .3, .06, .16), ((x0 + x1) / 2, y - d / 2 + .1, z - .2), wood(DARKWOOD))

def log(loc, l, r, m, rot=(0, math.pi / 2, 0), end='d8b380'):
    def f():
        cyl(r, l, (0, 0, 0), m, n=26, bevel=0)
        for a in (-1, 1):
            for k, c in ((.92, end), (.66, 'b98d58'), (.62, end), (.34, 'b98d58'), (.3, end)): cyl(r * k, .012 + (1 - k) * .012, (0, 0, a * l / 2), mat(c, .8, 0, .15, 8), n=26, bevel=0)
    return group(f, loc, rot)

@scene
def sawmilling():
    stage(.5, '5a78a8', .35, 3); w = wood('5b3b22', .85); room(12, 7, 4.6, wood('4a3120', .9), wood('6b4a2c', .85))
    window(-3.6, 6.86, 2.4, 1.7, 1.9, 'ffd9a0', 2.6, 420); window(3.6, 6.86, 2.4, 1.7, 1.9, 'ffd9a0', 2.6, 420); light('AREA', (0, -3, 5.5), 260, 'ffcf9a', 3, (0, 2, 1))
    # carriage, rails and the big blade
    for y in (1.3, 2.7): box((9, .12, .14), (0, y, .42), IRON()); [box((.2, .2, .38), (x, y, .19), w) for x in (-3.8, -2, 0, 2, 3.8)]
    box((5.6, 1.7, .16), (-.4, 2, .58), wood('8a6238')); log((-1.55, 2, 1.2), 3.3, .58, wood('5a3a22', .95)); box((2.3, 1.02, .62), (1.7, 2, 1.02), wood('d2a469', .7))
    for i in range(3): box((2.3, 1.03, .012), (1.7, 2, .9 + i * .16), wood('8a6238'), bevel=0)
    n = 26; pts = []
    for i in range(n): a = math.tau * i / n; pts += [(1.5 * math.cos(a), 1.5 * math.sin(a)), (1.3 * math.cos(a + .16), 1.3 * math.sin(a + .16))]
    flat(pts, (.16, 2.25, 1.62), mat('c3c9d0', .24, 1, .25, 3), thick=.05, bevel=.008); lathe([(0, .14), (.2, .12), (.34, .03)], (.16, 2.2, 1.62), BRASS(), (math.pi / 2, 0, 0)); bpy.data.objects
    for x in (-.5, .82): box((.24, .3, 2.0), (x, 3.1, 1), wood(DARKWOOD))
    cyl(.09, 2.4, (.16, 3.2, 1.62), IRON(), (math.pi / 2, 0, 0)); cyl(.7, .2, (.16, 4.4, 1.62), wood('7a5230'), (math.pi / 2, 0, 0)); rope([(.16, 4.4, 2.3), (1.6, 5.4, 3.6), (2.6, 6, 4.4)], .05, mat('3a2a20', .8))
    for i in range(3):
        for j in range(3 - i): log((-4.6 + j * .74 + i * .37, 3.6, .36 + i * .64), 2.6, .36, wood('5a3a22', .95), (math.pi / 2, 0, 0))
    for i in range(7): box((1.9, .5, .09), (4.5, 3.2 + (i % 2) * .05, .1 + i * .1), wood(R.choice(['d2a469', 'b98350', 'a55a3a']), .7), (0, 0, R.uniform(-.06, .06)))
    ball(1.0, (1.6, 1.2, -.42), mat('d9b27a', .98, 0, .3, 9), (1.4, .7, .7), .12); light('SPOT', (-3.4, 6, 4), 900, 'ffd49a', .3, (.5, 1.5, 1), .7); lantern((-2.2, 3.2, 3.5), 90); lantern((3, 3.2, 3.5), 90)
    axe((3.3, 6.5, 1.2), (0, .5, 0), 1); crate((-3.4, .7, 0), .75, .3); render('sawmilling')

def bow(loc, rot=(0, 0, 0), s=1, col='8a5128'):
    def f():
        m = wood(col, .5); pts = [(.42, 0, 1.18), (.16, 0, 1.02), (.0, 0, .55), (-.1, 0, .16), (-.1, 0, -.16), (0, 0, -.55), (.16, 0, -1.02), (.42, 0, -1.18)]; rope(pts, .045, m); rope(pts[2:6], .062, mat('3b1f16', .9)); rope([pts[0], (.42, 0, 0), pts[-1]], .006, mat('e8e0cc', .6))
    return group(f, loc, rot, s)

@scene
def woodcrafting():
    stage(.55, '31405a', .3, 5, ((0, -6.6, 2.5), (0, 3, 1.55))); room(11, 5.6, 4.4, wood('4c3322', .9), wood('5e3f27', .85)); window(-3.4, 5.46, 2.6, 1.8, 1.8, 'bcd0ff', 2, 300)
    light('AREA', (1, -3, 5), 330, 'ffd2a0', 2.5, (0, 2, 1)); table(-2.7, 2.7, 1.9, 1.0, 1.5, wood('8a5c34', .6))
    # vice with a bow being shaped
    box((.34, .5, .3), (-.95, 1.25, 1.12), wood(DARKWOOD)); box((.34, .5, .3), (.95, 1.25, 1.12), wood(DARKWOOD)); bow((0, 1.35, 1.42), (0, math.pi / 2, 0), 1.25, 'c08a50')
    for x in (-.95, .95): cyl(.05, .5, (x, .92, 1.16), IRON(), (math.pi / 2, 0, 0)); cyl(.03, .4, (x, .7, 1.16), wood(PALE), (0, .6, 0))
    for i in range(26): o = lathe([(.05 + .008 * k, .05 * k) for k in range(4)], (R.uniform(-1.6, 1.8), R.uniform(1.2, 2.2), 1.03), mat('e2bd86', .8), (R.random() * 3, R.random() * 3, 0), 10, R.uniform(.7, 1.5))
    group(lambda: (box((.6, .2, .16), (0, 0, .1), wood('b07a44')), box((.05, .16, .22), (.02, 0, .26), IRON(), (0, .5, 0)), ball(.07, (-.2, 0, .26), wood(DARKWOOD))), (1.75, 1.5, 1), (0, 0, .5))
    for i, (x, r) in enumerate(((-2.3, .1), (-2.05, -.2), (-1.8, .3))): group(lambda: (cyl(.045, .3, (0, 0, .15), wood('c08a50')), box((.05, .015, .34), (0, 0, .46), mat('b9c0c9', .25, 1))), (x, 1.7, 1.03), (math.pi / 2, 0, r))
    # the wall of finished work and tools
    box((5.2, .08, 1.7), (.9, 5.35, 2.75), wood('6a4830', .8))
    for i in range(3): bow((-.9 + i * .85, 5.2, 2.75), (0, 0, 0), .72, ['7a4220', 'b0793f', '5a2f24'][i])
    for i in range(3): cyl(.045, 1.6, (1.95 + i * .3, 5.2, 2.75), wood(['8a5a30', '5a3a28', 'b98d58'][i]), n=10); ball(.12, (1.95 + i * .3, 5.18, 3.6), mat(['4fd0ff', 'ff6a4a', '9a6cff'][i], emit=3))
    shield((3.05, 5.15, 2.85), '7a4a2a', s=.75, round_=True); shelf(-4.9, -2.2, 5.2, 1.3); [log((-4.6 + i * .26, 5.1, 1.45), .4, .12, wood('7a5230'), (math.pi / 2, 0, 0)) for i in range(9)]
    for i in range(9): cyl(.05, R.uniform(1.6, 2.4), (4.2 + i * .12, 4.6 + (i % 3) * .15, 1.1), wood(R.choice(['c8a068', '8a5a30', 'a55a3a'])), (R.uniform(-.1, .1), R.uniform(-.05, .15), 0), n=8)
    barrel((4.7, 2.4, 0), 1); crate((-4.4, 2.2, 0), .9, .2); lantern((-1.7, 2.6, 3.3), 110); lantern((1.9, 2.6, 3.3), 110); candle((-1.4, 2.2, 1), .22); render('woodcrafting')

def bolt(loc, col, l=1, r=.16, rot=(0, math.pi / 2, 0)):
    return group(lambda: (cyl(r, l, (0, 0, 0), mat(col, .85, 0, .2, 6, sheen=.5)), cyl(.05, l + .14, (0, 0, 0), wood(PALE)), cyl(r * .6, l + .01, (0, 0, 0), mat(col, .95, 0, .4, 6))), loc, rot)

def dressform(loc, col, trim='e0a63a', s=1, robe=True):
    def f():
        m = mat(col, .8, 0, .25, 4, sheen=.6); cyl(.05, .9, (0, 0, .45), wood(DARKWOOD)); cyl(.32, .06, (0, 0, .03), wood(DARKWOOD))
        n = 64; rows = [(.62, .28), (.56, .55), (.42, .95), (.29, 1.28), (.36, 1.52), (.4, 1.72), (.34, 1.88), (.14, 1.98), (.1, 2.04)] if robe else [(.3, .95), (.28, 1.25), (.37, 1.55), (.4, 1.72), (.32, 1.88), (.12, 1.98), (.1, 2.04)]; vs, fs = [], []
        for r, z in rows:
            for i in range(n): a = math.tau * i / n; k = 1 + .09 * math.sin(a * 11) * max(0, 1.3 - z); vs.append((r * k * math.cos(a), r * .66 * k * math.sin(a), z))
        for j in range(len(rows) - 1):
            for i in range(n): q = (i + 1) % n; fs.append((j * n + i, j * n + q, (j + 1) * n + q, (j + 1) * n + i))
        mesh(vs, fs, (0, 0, 0), m, smooth=True); g = mat(trim, .4, .8)
        for a in (-1, 1): rope([(.02 * a, -.43, .3), (.02 * a, -.3, .95), (.04 * a, -.22, 1.3), (.13 * a, -.29, 1.7), (.16 * a, -.18, 1.95)], .022, g); ball(.17, (.42 * a, 0, 1.72), m, (1, .8, .8)); cyl(.12, .62, (.53 * a, -.02, 1.4), m, (0, -.22 * a, 0), r2=.15); cyl(.155, .05, (.6 * a, -.02, 1.11), g, (0, -.22 * a, 0))
        o = cyl(.3, .08, (0, 0, 1.28), g, bevel=0); o.scale = (1, .68, 1); ball(.09, (0, 0, 2.1), wood(PALE))
    return group(f, loc, (0, 0, 0), s)

@scene
def tailoring():
    stage(.6, '4a4660', .35, 8); room(11.5, 5.6, 4.4, mat('6a4a3c', .9, 0, .25, 1.5), wood('6b452a', .8)); window(-3.7, 5.46, 2.5, 2, 2.1, 'ffe2b8', 2.6, 460)
    light('AREA', (1.5, -3.5, 5), 420, 'ffdcb0', 2.5, (0, 2, 1)); mesh([(-3.4, -.2, .012), (3.4, -.2, .012), (3.4, 4.2, .012), (-3.4, 4.2, .012)], [(0, 1, 2, 3)], (0, 0, 0), mat('7c2a34', .95, 0, .3, 5)); mesh([(-3.1, .1, .02), (3.1, .1, .02), (3.1, 3.9, .02), (-3.1, 3.9, .02)], [(0, 1, 2, 3)], (0, 0, 0), mat('9a4038', .95, 0, .4, 6))
    dressform((0, 2.1, .02), '5a3a9a', s=1.16); light('SPOT', (0, -2, 5), 420, 'fff0d8', .3, (0, 2.1, 1.2), .5)
    # cutting table
    table(-4.4, -1.5, 1.7, .95, 1.4); bolt((-3.6, 1.8, 1.13), 'b8323e', 1.1, .18, (0, math.pi / 2, .3)); bolt((-2.6, 2.1, 1.12), '2f7a86', 1, .16); mesh([(-2.9, 1.1, .97), (-1.7, 1.2, .97), (-1.75, 1.9, .98), (-2.8, 1.75, .97), (-1.6, 1.02, .5), (-2.8, .98, .45)], [(0, 1, 2, 3), (0, 5, 4, 1)], (0, 0, 0), mat('e6d6b0', .9, sheen=.4), solid=.01)
    for i in range(5): cyl(.06, .15, (-2.2 + i * .15, 1.5, 1.06), mat(['e0a63a', 'c8323e', '3f8a5a', '3a62b0', 'e8e2d0'][i], .8), n=14)
    # loom
    w = wood('7a4e2c')
    for x in (1.7, 4.1):
        box((.16, .16, 2.4), (x, 2.4, 1.2), w); box((.16, 1.6, .16), (x, 1.8, .9), w); box((.16, .16, .9), (x, 1.05, .45), w)
    for z in (2.3, .62): cyl(.1, 2.5, (2.9, 2.4, z), wood(PALE), (0, math.pi / 2, 0))
    cyl(.13, 2.4, (2.9, 1.05, .95), mat('2f8a7a', .9, sheen=.5), (0, math.pi / 2, 0))
    for i in range(44): rope([(1.9 + i * .0465, 2.4, 2.35), (1.9 + i * .0465, 1.1, 1.05)], .006, mat('f0e6cc', .8))
    mesh([(1.86, 1.95, 1.86), (3.94, 1.95, 1.86), (3.94, 1.1, 1.04), (1.86, 1.1, 1.04)], [(0, 1, 2, 3)], (0, -.02, 0), mat('2f8a7a', .9, 0, .3, 5, sheen=.5), solid=.02)
    for i in range(3): mesh([(1.86, 1.75 - i * .24, 1.67 - i * .23), (3.94, 1.75 - i * .24, 1.67 - i * .23), (3.94, 1.68 - i * .24, 1.6 - i * .23), (1.86, 1.68 - i * .24, 1.6 - i * .23)], [(0, 1, 2, 3)], (0, -.045, .01), GOLD())
    # shelves of cloth
    cs = ['b8323e', 'd98a3a', 'e6d6b0', '3f8a5a', '2f7a86', '3a62b0', '6a3f9a', 'a84a7a', '7a5230']
    for z in (1.6, 2.4, 3.2):
        shelf(-1.9, 2.1, 5.15, z)
        for i in range(9): bolt((-1.62 + i * .42, 5.05, z + .19), R.choice(cs), .42, .16, (math.pi / 2, 0, 0))
    dressform((4.6, 4.4, 0), '2f6a4a', 'c0c6d0', .95); dressform((-4.9, 4.2, 0), '7a4a2a', 'e0a63a', .95, False); lantern((-2.6, 2.8, 3.4), 80); lantern((2.6, 3, 3.5), 80); render('tailoring')
def sculpt(parts, m, voxel=.014, smooth=6, keep=None, folds=0, seed=0):
    """melts overlapping balls and limbs into one soft shape. parts: (centre, radii, rotation) or ((from, radius), (to, radius))"""
    vs, fs = [], []
    for q in parts:
        if len(q) == 2:
            (a, ra), (b, rb) = (V(q[0][0]), q[0][1]), (V(q[1][0]), q[1][1]); n = max(2, int((b - a).length / (min(ra, rb) * .35))); todo = [(a.lerp(b, k / n), (ra + (rb - ra) * k / n,) * 3, (0, 0, 0)) for k in range(n + 1)]
        else: todo = [q]
        for c, r, rot in todo: bv, bf = unit('ico', 3); e = Euler(rot).to_matrix(); o = len(vs); vs += [tuple(V(c) + e @ V((v[0] * r[0], v[1] * r[1], v[2] * r[2]))) for v in bv]; fs += [tuple(o + k for k in f) for f in bf]
    o = mesh(vs, fs, (0, 0, 0), m, smooth=True); x = o.modifiers.new('r', 'REMESH'); x.mode = 'VOXEL'; x.voxel_size = voxel; x.use_smooth_shade = True; x = o.modifiers.new('s', 'SMOOTH'); x.factor = .5; x.iterations = smooth
    bpy.context.view_layer.update(); d = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); vv = [V(v.co) for v in d.vertices]; nn = [V(v.normal) for v in d.vertices]; ff = [tuple(f.vertices) for f in d.polygons]; o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh_clear(); bpy.data.objects.remove(o)
    if folds: k = V((seed, seed * 2, 0)); vv = [v + n * folds * (noise.noise(V((v.x * 7, v.y * 7, v.z * 2.2)) + k) + .5 * noise.noise(V((v.x * 15, v.y * 15, v.z * 5)) + k)) for v, n in zip(vv, nn)]
    if keep: ff = [f for f in ff if all(keep(vv[k]) for k in f)]
    return mesh([tuple(v) for v in vv], ff, (0, 0, 0), m, smooth=True)

def counter(y=1.5, w=9, m=None, top=None, z=1.05):
    m = m or wood('5a3820'); box((w, 1.0, .12), (0, y, z), top or wood('8a5c34', .5), bevel=.03); n = int(w / .5)
    for i in range(n): box((.48, .1, z - .1), (-w / 2 + .25 + i * .5, y - .38, (z - .1) / 2), m, bevel=.02)
    box((w, .16, .14), (0, y - .42, z - .13), wood(DARKWOOD), bevel=.02); box((w, .16, .16), (0, y - .42, .08), wood(DARKWOOD), bevel=.02)

def shop(back, sky, floor_='6b452a', seed=7, key='ffd2a0', win=None):
    global CRISP; CRISP = True
    stage(.6, sky, .35, seed, ((0, -6.4, 2.35), (0, 3, 1.62)), 36); CRISP = False; room(11, 5.4, 4.6, back(), wood(floor_, .85)); light('AREA', (1.2, -3.2, 4.6), 330, key, 2.4, (0, 2, 1.4)); light('SPOT', (-1.5, -2.5, 4.4), 260, 'fff0dc', .3, (0, 2.4, 1.8), .55)

@scene
def town_magic():
    shop(lambda: mat('3a2a4e', .9, 0, .3, 1.5), '3a2a5a', '4a3228', 4, 'e8c0ff'); counter(top=wood('5a3a52', .45), m=wood('402a40')); group(keepers.ilsa, (0, 2.4, .56), scale=2.75)
    for z in (1.55, 2.4, 3.25):
        for a in (-1, 1): shelf(*((-4.7, -1.5) if a < 0 else (1.5, 4.7)), 5.0, z)
    for x0 in (-4.6, 1.6): books(x0, x0 + 1.5, 5, 1.58, .5); books(x0 + 1.4, x0 + 3, 5, 3.28, .5)
    for i in range(16): x = (-4.5 + i * .4) if i < 8 else (1.7 + (i - 8) * .4); bottle((x, 4.95, 2.43), R.choice(['8a4aff', '2ec8ff', 'ff4a8a', '3cf0a0', 'ffb03a']), R.uniform(.9, 1.3), i % 3, .55)
    for x, c in ((-2.6, '9a5cff'), (2.7, '35c8ff')): cyl(.17, .1, (x, 1.4, 1.16), GOLD()); ball(.3, (x, 1.4, 1.5), mat(c, emit=.9)); light('POINT', (x, .9, 1.7), 60, c, .2)
    crystal((-3.5, 1.5, 1.11), 'a03aff', .7, .5); crystal((3.7, 1.5, 1.11), '2ab0ff', .6, .5); [candle((x, 1.7, 1.1), h, 12) for x, h in ((-1.7, .3), (-1.95, .2), (1.7, .26))]; books(-1.55, -1.1, 1.3, 1.11, .4)
    for i in (0, 1, 2, 4, 5, 6): x = -3.6 + i * 1.2; rope([(x, 3, 4.6), (x, 3, 3.9)], .01, IRON()); flat([(math.sin(k * math.pi / 5) * (.2 if k % 2 == 0 else .09), math.cos(k * math.pi / 5) * (.2 if k % 2 == 0 else .09)) for k in range(10)], (x, 3, 3.72 - (i % 2) * .2), mat('ffd76a', emit=3), thick=.04)
    barrel((-4.4, 1, 0), .9); [cyl(.03, 1.6, (-4.4 + .1 * k, 1, 1.4), wood(R.choice(['8a5a30', '5a3a58'])), (R.uniform(-.15, .15), R.uniform(-.2, .2), 0), n=8) for k in range(5)]; render('town_magic')

@scene
def town_armour():
    shop(lambda: STONE('4e4744'), '5a3a2a', '5a3d28', 6, 'ffe6cc'); counter(); group(keepers.varro, (0, 2.4, .56), scale=2.75)
    box((5.4, .1, 1.9), (0, 5.2, 3.15), wood('5e4029')); [sword((x, 5.05, 2.25), (0, 0, 0), .95) for x in (-2.3, -1.85)]; [axe((x, 5.05, 2.3), (0, 0, 0), 1.0) for x in (-1.08, 1.08)]; [sword((x, 5.05, 2.25), (0, 0, 0), .95) for x in (1.85, 2.3)]
    shield((-3.6, 5.1, 3.1), '8a2a2a', s=.95); shield((3.6, 5.1, 3.1), '2a4a7a', s=.95); armour_stand((-3.7, 3.6, 0), mat('8d949c', .3, .9, .3, 5), s=1.15, cloth='7a2020'); armour_stand((3.7, 3.6, 0), mat('b88a45', .32, .95, .3, 5), IRON(), 1.15, cloth='22405a')
    helm((-2.5, 1.5, 1.365), mat('8d949c', .3, .9, .3, 5)); helm((2.45, 1.5, 1.365), mat('5a5f68', .35, .9, .3, 5)); shield((3.4, 1.35, 1.5), '7a4a2a', (-.35, 0, 0), .7, True); sword((2.0, 1.22, 1.135), (math.pi / 2, 0, 1.42), .7)
    barrel((-4.9, 1.2, 0), .95); [sword((-4.9 + .14 * k, 1.2 + .1 * (k % 2), .7), (R.uniform(-.1, .1), math.pi + R.uniform(-.2, .2), 0), .85) for k in range(-2, 3)]
    # a small forge glowing at the back
    box((1.5, 1, 1), (4.9, 4.7, .5), STONE('5a5050')); fire((4.9, 4.4, .95), .8, 110); lantern((-1.7, 2.8, 3.7), 80); lantern((1.7, 2.8, 3.7), 80); render('town_armour')

@scene
def town_gems():
    shop(lambda: mat('24443c', .9, 0, .25, 1.5), '2a4a4a', '4a3a2a', 9, 'ffe2b0'); counter(top=mat('2a1a30', .5, 0, .2))
    cs = ['ff3a4a', '3a8aff', '35e07a', 'ffc23a', 'b05aff', '3af0f0']
    def cut(loc, c, r, e=.42): return group(lambda: (cyl(r, r * .5, (0, 0, r * .25), mat(c, emit=e), r2=r * .62, n=8, bevel=0, smooth=False), cyl(r * .02, r * .95, (0, 0, -r * .47), mat(c, emit=e * .7), r2=r, n=8, bevel=0, smooth=False), lathe([(0, -.98), (.5, -.98), (.5, -.9), (.2, -.84), (.24, -.7), (.4, -.52), (.36, -.52), (.18, -.72), (0, -.74)], (0, 0, 0), GOLD(), scale=r)), loc)
    group(keepers.gemwright, (0, 2.4, .56), scale=2.75)
    for z in (1.5, 2.2, 2.9, 3.6):
        for a in (-1, 1):
            shelf(*((-4.8, -1.4) if a < 0 else (1.4, 4.8)), 5.0, z, .5); box((3.4, .42, .05), (3.1 * a, 4.98, z + .05), mat('3a1430', .95, sheen=.6))
            for k in range(7): q = R.uniform(.12, .17); cut((3.1 * a - 1.4 + k * .47, 4.9, z + .075 + .98 * q), R.choice(cs), q)
    for x, c in ((-2.7, 'ff3a4a'), (0.0, None), (2.7, '3a8aff')):
        if c: box((1.2, .5, .1), (x, 1.4, 1.14), GOLD()); box((1.1, .42, .1), (x, 1.4, 1.17), mat('3a1430', .95, sheen=.6)); cut((x, 1.36, 1.22 + .294), c, .3, .5); light('POINT', (x, .9, 1.7), 50, c, .2); [cut((x + o, 1.3, 1.22 + .098), R.choice(cs), .1) for o in (-.42, .42)]
    crystal((-4, 1.6, 1.1), '20c860', .9, .4, 7); crystal((4, 1.6, 1.1), '9030ff', .9, .4, 7); crystal((-4.6, 3.4, 0), '10c0d0', 2.2, .35, 8); crystal((4.7, 3.4, 0), 'f02a80', 2.2, .35, 8)
    cyl(.15, .04, (1.55, 1.5, 1.13), BRASS()); cyl(.022, .36, (1.55, 1.5, 1.32), BRASS()); lathe([(.2, -.02), (.235, -.02), (.235, .02), (.2, .02), (.2, -.02)], (1.55, 1.5, 1.72), BRASS(), (math.pi / 2, 0, .3), n=48); lathe([(0, .02), (.12, .015), (.2, 0), (.12, -.015), (0, -.02)], (1.55, 1.5, 1.72), mat('bfe6ff', .02, 0, 0, glass=.9), (math.pi / 2, 0, .3), n=48); lantern((-.95, 2.8, 3.95), 70); lantern((.95, 2.8, 3.95), 70); render('town_gems')

@scene
def town_pawn():
    shop(lambda: mat('5a3426', .9, 0, .25, 1.5), '4a3a3a', '5a3d28', 12); counter(top=mat('2f5a3c', .9, sheen=.5)); group(keepers.pawnbroker, (0, 2.4, .56), scale=2.75)
    coins((-2.3, 1.6, 1.1), .4, 130, .5); coins((3.4, 1.6, 1.1), .38, 110, .5); coins((-3.8, 1.5, 1.1), .3, 60, .5)
    b = BRASS(); cyl(.24, .06, (2, 1.4, 1.13), b); cyl(.035, 1.15, (2, 1.4, 1.7), b); box((1.3, .05, .05), (2, 1.4, 2.24), b, (0, .12, 0)); ball(.06, (2, 1.4, 2.32), b)
    for a in (-1, 1): z = 2.24 - .08 * a; [rope([(2 + .62 * a, 1.4, z), (2 + .62 * a + .2 * math.cos(q), 1.4 + .2 * math.sin(q), z - .55)], .008, b) for q in (0, 2.1, 4.2)]; lathe([(0, 0), (.16, .02), (.25, .1)], (2 + .62 * a, 1.4, z - .66), b); [cyl(.06, .02, (2 + .62 * a + R.uniform(-.1, .1), 1.4 + R.uniform(-.1, .1), z - .6 + .02 * k), GOLD(), n=12) for k in range(5)]
    for z in (1.5, 2.35, 3.2): shelf(-4.8, 4.8, 5.0, z)
    for i in range(26):
        x = -4.6 + (i % 13) * .75 + R.uniform(-.1, .1); z = (1.53, 2.38, 3.23)[i % 3]; k = R.randrange(6)
        if abs(x) < .9: continue
        if k == 0: helm((x, 4.95, z + .27), IRON(), .9)
        elif k == 1: books(x - .3, x + .25, 5, z, .5)
        elif k == 2: lathe([(0, 0), (.14, 0), (.06, .06), (.05, .2), (.2, .34), (.22, .5), (.2, .5), (0, .34)], (x, 4.95, z), GOLD())
        elif k == 3: box((.5, .34, .3), (x, 4.95, z + .15), wood('704526')); box((.52, .36, .05), (x, 4.95, z + .26), b)
        elif k == 4: bottle((x, 4.95, z), '3f8a8a', 1.3, 1)
        else: lathe([(.08, 0), (.16, .1), (.18, .3), (.08, .45), (.11, .55)], (x, 4.95, z), mat(R.choice(['3a5a8a', 'a55a3a', 'd8cbb0']), .4, 0, .3))
    [sack((x, y, 0), z) for x, y, z in ((-4.4, 1.1, .55), (-3.6, .7, .42), (4.5, 1.1, .5))]; crate((3.7, .7, 0), .7, .3); lantern((-1.7, 2.8, 3.8), 80); lantern((1.7, 2.8, 3.8), 80); render('town_pawn')
def cave(col='4a3d38', w=9, d=8, amp=.9):
    m = mat(col, .95, 0, .5, .9, bump=.9)
    def f(x, y, z): return 0
    vs, fs = [], []; n, k = 90, 60
    for j in range(k + 1):
        for i in range(n + 1):
            a = math.pi * 1.24 * i / n - math.pi * .12; y = -5 + j / k * (d + 5); q = max(0, (y - d + 2.6) / 2.6) ** 2; r = 1 - .86 * min(1, q)
            p = V((math.cos(a) * w * .56 * r, y, math.sin(a) * 4.9 * r)); b = noise.fractal(V((p.x * .55, y * .55, p.z * .55)), 1, 2, 5) * amp + noise.ridged_multi_fractal(V((p.x * .4 + 9, y * .4, p.z * .4)), 1, 2, 3, 1, 2) * .22
            vs.append((p.x * (1 - b * .13), y + b * .3, max(-.3, p.z * (1 - b * .15))))
    for j in range(k):
        for i in range(n): a = j * (n + 1) + i; fs.append((a, a + 1, a + n + 2, a + n + 1))
    mesh(vs, fs, (0, 0, 0), m, smooth=False); ground((16, 20), m, .16, .6, 90, (0, 3, 0))

def pick(loc, rot=(0, 0, 0), s=1):
    st = mat('9aa2ab', .3, 1, .3, 5); return group(lambda: (cyl(.045, 1.5, (0, 0, .75), wood(WOOD)), rope([(-.62, 0, 1.22), (-.3, 0, 1.42), (0, 0, 1.46), (.3, 0, 1.42), (.62, 0, 1.22)], .05, st), box((.16, .14, .16), (0, 0, 1.44), st)), loc, rot, s)

@scene
def mining():
    stage(.6, '1a2030', .2, 6, ((0, -7.6, 2.0), (0, 3, 1.75))); cave('5a4a40')
    rk = mat('55463e', .95, 0, .5, 1, bump=.9); ball(1.75, (0, 4.2, 1.0), rk, (1.35, .9, 1.05), .3, sub=5)
    for i in range(60): x = R.uniform(-1.7, 1.7); z = 1.1 + R.uniform(-.75, 1.05); ball(R.uniform(.14, .3), (x, 2.62 + x * x * .3 + (z - 1.1) ** 2 * .45, z), mat(R.choice(['e08a4a', 'f0a860', 'ffc27a']), .28, .8, .3, 5), (1, .8, .9), .3, sub=2)
    for x, y, c, z in ((-3.3, 4.2, '38c8ff', 1.5), (3.5, 4.6, 'b06aff', 1.7), (-2.6, 5.6, '38c8ff', 1), (2.7, 2.6, 'b06aff', .8)): crystal((x, y, 0), c, z, .5, 7); light('POINT', (x, y - .9, .9), 60, c, .3)
    for x in (-3.35, 3.35): box((.34, .34, 4.3), (x, 1.2, 1.9), wood('6a4526'), (0, -.05 * x, 0), .04)
    box((7.2, .38, .36), (0, 1.2, 3.85), wood('6a4526'), (0, .015, 0), .04)
    for x in (-.55, .55): box((.09, 11, .1), (x + 2.3, .4, .22), IRON(), (0, 0, -.18), 0)
    for i in range(14): y = -4 + i * .75; box((1.6, .2, .1), (2.3 + .18 * (y - .4), y, .1), wood('5a3a20'), (0, 0, -.18), .02)
    def cart(): box((1.2, 1.6, .75), (0, 0, .8), wood('6a4a30')); [box((1.26, .08, .8), (0, y, .8), IRON()) for y in (-.75, .75)]; [cyl(.24, .1, (x, y, .28), IRON(), (0, math.pi / 2, 0)) for x in (-.6, .6) for y in (-.5, .5)]; [ball(R.uniform(.14, .26), (R.uniform(-.45, .45), R.uniform(-.6, .6), 1.2 + R.random() * .15), mat(R.choice(['e08a4a', '8d949c', '55463e']), .4, .6, .3, 5), rough=.3, sub=2) for _ in range(26)]
    group(cart, (2.45, 1.3, .1), (0, 0, -.18)); pick((-1.5, 1.7, .15), (.1, .5, .2), 1.1); lantern((-1.9, .8, 3.1), 260, 1.1, chain=.6); lantern((1.7, 1, 3.1), 200, 1.1, chain=.6); light('SPOT', (0, -2.4, 4), 700, 'ffd9a8', .3, (0, 4, 1.2), .7); barrel((-3.2, 1.9, 0), .8); render('mining')

np_range = lambda a, b, d: [a + d * i for i in range(int((b - a) / d) + 1)]

def bigtree(loc, h=9, r=.9, bark='4a3325', leaf='3f6a34', n=900, spread=4.2, seed=1):
    b = mat(bark, .95, 0, .5, 2, 0, (3, 3, .6), .9); L = mat(leaf, .85, 0, .5, 1); x, y, z = loc; k = 28; vs, fs = [], []; H = 12
    for j in range(H + 1):
        t = j / H; q = r * (1 - .45 * t) + r * 1.1 * max(0, .22 - t) ** 1.3 * 5
        for i in range(k): a = math.tau * i / k; w = 1 + (.13 + .3 * max(0, .2 - t) * 4) * math.sin(a * 5 + t * 2) + .05 * math.sin(a * 11); vs.append((q * w * math.cos(a), q * w * math.sin(a), t * h * .62 - .2))
    for j in range(H):
        for i in range(k): p = (i + 1) % k; fs.append((j * k + i, j * k + p, (j + 1) * k + p, (j + 1) * k + i))
    mesh(vs, fs, loc, b, smooth=True)
    for i in range(9): a = i * 2.4; e = V((math.cos(a) * spread * .8, math.sin(a) * spread * .7, h * R.uniform(.68, 1))); rope([V(loc) + V((0, 0, h * .5)), V(loc) + V((e.x * .4, e.y * .4, h * .66)), V(loc) + e], r * .28, b)
    lf = [(-.5, 0, 0), (0, -.14, .5), (.5, 0, 0), (0, .14, -.5)]; vs, fs = [], []
    for i in range(n * 6):
        a = R.random() * 6.283; u = R.random() ** .4; p = V((math.cos(a) * spread * u, math.sin(a) * spread * u, h * (.92 + .3 * R.uniform(-1, 1) * (1 - u * u * .6)))); p += V((noise.noise(p * .6), 0, noise.noise(p * .6 + V((9, 9, 9))))) * 1.3; e = Euler((R.random() * 6, R.random() * 6, R.random() * 6)); o = len(vs); s_ = R.uniform(.3, .62); vs += [tuple(V(loc) + p + (e.to_matrix() @ V(q)) * s_) for q in lf]; fs.append((o, o + 1, o + 2, o + 3))
    mesh(vs, fs, (0, 0, 0), L)

def grass(n, x0, x1, y0, y1, cols, h=.35, z=lambda x, y: 0):
    for c in cols:
        vs, fs = [], []
        for _ in range(n): x, y = R.uniform(x0, x1), R.uniform(y0, y1); hh = h * R.uniform(.5, 1.3); a = R.random() * 6.28; o = len(vs); w = .03; vs += [(x - w * math.cos(a), y - w * math.sin(a), z(x, y)), (x + w * math.cos(a), y + w * math.sin(a), z(x, y)), (x + R.uniform(-.14, .14), y + R.uniform(-.1, .1), z(x, y) + hh)]; fs.append((o, o + 1, o + 2))
        mesh(vs, fs, (0, 0, 0), mat(c, .9, 0, .3, 2))

def woodland():
    # the clearing a giant stands in, lit exactly as the giants themselves are, so the two belong together
    stage(.5, 'ffd9a0', .75, 5, ((0, -9.5, 2.3), (0, 3, 2.7)), 30, top=[(.09, 'f0b070'), (.35, '6f9ac0')]); light('SUN', (-14, -8, 16), 4.2, 'ffd09a', .05, (0, 3, 3)); light('SUN', (12, -16, 12), 1.0, 'b8d0ff', .3, (0, 3, 3)); light('SUN', (0, 26, 14), 3, 'ffc27a', .05, (0, 0, 4))
    ground((80, 80), mat('56682e', .95, 0, .5, .5), .5, .12, 120, (0, 20, -.1)); grass(9000, -14, 14, -4, 18, ['5a7a34', '7a9a3c', '46662c'], .4)
    for k, (x, y, q, s_) in enumerate(((-7.6, 9, 'oak', 1.25), (8.2, 9.5, 'oak', 1.3), (-12.6, 13, 'ash', 1.45), (13.4, 14, 'ash', 1.5), (-7.4, 22, 'ash', 1.2), (8, 23, 'oak', 1.2), (-13, 28, 'oak', 1.6), (15, 29, 'oak', 1.6), (-4.4, 36, 'ash', 1.2), (4.8, 38, 'oak', 1.2))): group(globals()[f'{q}_tree'], (x, y, 0), (0, 0, k * 1.3 * (q != 'ash')), s_)
    for x, y, r in ((-10.5, 6, 1.1), (10.8, 6.5, 1.2), (-6, 12, 1.0), (6.4, 13, 1.1), (-2.6, 16, .9), (2.9, 17, 1.0), (-13, 9, 1.4), (13.6, 9.5, 1.4)): leaves([((x + R.uniform(-r, r), y, r * .45), r * .75) for _ in range(5)], .2, ['5a7a34', '6f8f38', '48682e'], 2600)
    [cloud((0, y, 2.6), 60, 8, 'ffdfae', a, y, 2, .8, .45) for y, a in ((11.5, .22), (17, .3), (23, .35), (28, .4))]

@scene
def grove():
    woodland()
    # the giant itself is drawn by the game, but its shade falls here
    before = set(S.collection.all_objects); group(lambda: (ash_tree(), leaves([((x, 0, z), 1.5) for x, z in ((-1.6, 6), (1.6, 6), (0, 7.6), (0, 5.6))], .3, ['4f7a2c'], 5000)), (0, 3, 0), scale=.95)
    for o in set(S.collection.all_objects) - before: o.visible_camera = False
    ball(1.0, (0, 3, -.1), mat('5a4630', .95, 0, .4, 3), (1.7, 1, .14), .1)
    lathe([(.0, .5), (.55, .5), (.62, .42), (.7, 0)], (-4.4, .8, 0), wood('6a4a30', .95)); axe((-4.3, .7, .45), (0, .35, .4), .95)
    for i in range(3):
        for j in range(3 - i): log((4.2 + j * .68 + i * .34, 1.0, .34 + i * .58), 2.2, .33, wood('6a4a2c', .95), (math.pi / 2, 0, .12))
    [flower((R.uniform(-9, 9), R.uniform(1, 8), .05), R.choice(['ffe07a', 'f4f0e0', 'c08af0']), R.uniform(.35, .55), .1, 6, .7) for _ in range(46)]; render('grove')

def giant(id, build):
    """one kind of tree on its own, standing in front of the grove"""
    def f():
        reset(900, 930, .5, 160, transparent=True, paint=4, seed=11); world('ffd9a0', .75, top=[(.09, 'f0b070'), (.35, '6f9ac0')]); light('SUN', (-14, -8, 16), 4.2, 'ffd09a', .05, (0, 3, 3)); light('SUN', (12, -16, 12), 1.6, 'b8d0ff', .3, (0, 3, 3)); light('SUN', (0, 26, 14), 3, 'ffc27a', .05, (0, 0, 4)); camera((0, -19, 4.1), (0, 0, 4.55), 62); build(); render(f'tree_{id}')
    SCENES[f'tree_{id}'] = f

def leaves(points, size, cols, n):
    lf = [(-.5, 0, 0), (0, -.14, .5), (.5, 0, 0), (0, .14, -.5)]
    for c in cols:
        vs, fs = [], []
        for _ in range(n // len(cols)): p, q = R.choice(points); d = V((R.gauss(0, 1), R.gauss(0, 1), R.gauss(0, .8))).normalized() * q * R.random() ** .4; e = Euler((R.random() * 6, R.random() * 6, R.random() * 6)).to_matrix(); k = size * R.uniform(.6, 1.2); o = len(vs); vs += [tuple(V(p) + d + (e @ V(v)) * k) for v in lf]; fs.append((o, o + 1, o + 2, o + 3))
        mesh(vs, fs, (0, 0, 0), mat(c, .8, 0, .4, 1.5, emit=.06))

def timber(col, h, r, limbs, lean=0, twist=.13, roots=1.0, top=.45, stripes=None, glow=0):
    """a trunk that flares into roots, with limbs; gives back where the limbs end"""
    b = mat(col, .92, 0, .55, 2, glow, (3, 3, .6), .9); k, H = 32, 22; vs, fs = [], []
    for j in range(H + 1):
        u = j / H; q = r * (1 - (1 - top) * u) + r * roots * max(0, .2 - u) ** 1.4 * 7; cx = lean * math.sin(u * 3.2); cy = lean * .3 * math.sin(u * 5)
        for i in range(k): a = math.tau * i / k; w = 1 + (twist + .32 * roots * max(0, .2 - u) * 4) * math.sin(a * 5 + u * 3) + .05 * math.sin(a * 11 + u * 9); vs.append((cx + q * w * math.cos(a), cy + q * w * math.sin(a), u * h - .1))
    for j in range(H):
        for i in range(k): p = (i + 1) % k; fs.append((j * k + i, j * k + p, (j + 1) * k + p, (j + 1) * k + i))
    mesh(vs, fs, (0, 0, 0), b, smooth=True); ends = []
    for u, (x, y, z), w in limbs:
        a = V((lean * math.sin(u * 3.2), lean * .3 * math.sin(u * 5), u * h - .15)); e = V((x, y, z)); m = a.lerp(e, .45) + V((0, 0, -.12 * (e - a).length)) ; ends.append(e)
        for q in range(3): v = [a, m, e]; rope([tuple(p + V((R.uniform(-.05, .05),) * 3)) for p in v], w * (1 - .27 * q), b) if q == 0 else None
        for _ in range(4): d = V((R.uniform(-1, 1), R.uniform(-.7, .7), R.uniform(-.2, 1))) * (e - a).length * .3; rope([tuple(m.lerp(e, .5)), tuple(m.lerp(e, .8) + d * .5), tuple(e + d)], w * .4, b)
    return ends

def ash_tree():
    e = timber('d9d2c2', 7.2, .3, [(.45, (-1.7, 0, 5), .09), (.5, (1.6, .3, 5.2), .09), (.65, (-1.4, .4, 6.6), .08), (.7, (1.5, -.3, 6.9), .08), (.9, (0, 0, 8), .08)], .12, .05, .5, .4); m = mat('2a2622', .9)
    [box((R.uniform(.1, .3), .04, R.uniform(.03, .07)), (R.uniform(-.14, .14) + .12 * math.sin(z / 7.2 * 3.2), -.3 - max(0, 1 - z) * .1 + z * .02, z), m, bevel=0) for z in (.4 + .33 * i for i in range(17))]
    leaves([(p, 1.05) for p in e] + [((0, 0, 7), 1.3), ((-.7, 0, 5.7), .9), ((.9, 0, 6), .9)], .2, ['9ac04a', '7aa83a', 'c0d45a'], 9000)

def oak_tree():
    e = timber('5a3f28', 4.6, .72, [(.6, (-3, 0, 4.6), .24), (.65, (3, .3, 4.9), .24), (.8, (-1.9, .4, 6.3), .2), (.85, (1.9, -.3, 6.5), .2), (.95, (0, 0, 7), .2)], .1, .14, 1.1, .7)
    leaves([(p, 1.45) for p in e] + [((0, 0, 6.1), 1.9), ((-1.6, 0, 5.4), 1.4), ((1.6, 0, 5.6), 1.4)], .26, ['4f7a2c', '6a963a', '3c6426'], 14000)

def yew_tree():
    timber('6a3a28', 7.6, .42, [], .05, .16, .8, .15); g = [((math.cos(a) * r * u, math.sin(a) * r * u, 1.5 + k * .62 - .22 * u), .34) for k in range(11) for r in (2.5 * (1 - k / 11.5),) for u in (1, .62) for a in (R.random() * 6.28 for _ in range(int(20 * r * u) + 3))]
    leaves(g + [((0, 0, 7.9), .3)] * 3, .17, ['1f4a30', '2f6a3c', '17382a'], 24000); [ball(.07, tuple(V(R.choice(g)[0]) + V((0, -.3, 0))), mat('e0342a', .3, emit=.4), sub=2) for _ in range(70)]

def ironwood_tree():
    e = timber('5c6470', 5.4, .62, [(.5, (-2.5, 0, 5.2), .2), (.55, (2.6, .2, 5.0), .2), (.75, (-1.9, .3, 7.3), .17), (.8, (1.7, -.2, 7.6), .17), (.95, (.2, 0, 8.4), .16)], .22, .22, 1.3, .6); s_ = mat('8d98a6', .3, .85, .4, 4)
    [(rope([tuple(p), tuple(p + d * .5 + V((0, 0, .1))), tuple(p + d)], .05, s_)) for p in e for d in (V((R.uniform(-1, 1), R.uniform(-.6, .6), R.uniform(.1, 1))) * 1.1 for _ in range(5))]; leaves([(p, 1.15) for p in e] + [(tuple(V(p) * .82 + V((0, 0, .8))), .9) for p in e], .18, ['6f8aa0', '9ab0c0', '4a6070'], 5200)

def ancient_tree():
    e = timber('6b4a2c', 4.9, 1.15, [(.7, (-3.6, 0, 5.4), .3), (.75, (3.6, .3, 5.6), .3), (.85, (-2, .5, 6.8), .26), (.88, (2.1, -.4, 6.9), .26), (.95, (0, 0, 7.4), .26)], .16, .2, 1.4, .75)
    leaves([(tuple(V(p) + V((0, 0, .1))), 1.35) for p in e] + [((x, 0, 6.4 + .3 * math.cos(x)), 1.3) for x in (-2.6, -1.2, .2, 1.4, 2.7)], .26, ['c8862a', 'e0a83a', 'a8602a'], 14000); [ball(.09, (R.uniform(-.9, .9), -1.12, R.uniform(.6, 3.6)), mat('ffc04a', .2, emit=1.6), (1, .5, 1.5), sub=2) for _ in range(9)]

def spirit_tree():
    e = timber('8fa6d8', 5.6, .5, [(.6, (-2.4, 0, 5.8), .15), (.65, (2.3, .3, 6.2), .15), (.85, (-1.2, .3, 7.4), .13), (.95, (.9, 0, 7.8), .13)], .75, .2, 1, .45, glow=.12)
    leaves([(p, 1.25) for p in e] + [((0, 0, 6.9), 1.5)], .22, ['7ad8ff', 'a8f0ff', '6a9aff'], 9000); [ball(R.uniform(.02, .05), (R.gauss(0, 1.8), R.uniform(-2, 0), R.uniform(.6, 8.4)), mat('c8f6ff', emit=9), sub=1) for _ in range(90)]; light('POINT', (0, -2.4, 6), 260, '7ad0ff', 1)

def worldwood_tree():
    e = timber('4f5a34', 5.4, 1.25, [(.7, (-3, 0, 6.6), .3), (.75, (3, .3, 6.7), .3), (.88, (-1.5, .4, 7.8), .26), (.9, (1.6, -.3, 7.9), .26)], .2, .24, 1.5, .8, glow=.03); g = ([(p, 1.3) for p in e] + [((x, 0, 7.7 - .06 * x * x), 1.4) for x in (-2.8, -1.4, 0, 1.4, 2.8)]) * 110
    for _ in range(80): x = R.uniform(-3.9, 3.9); y = R.uniform(-1.3, 1); z0 = 7.3 - .09 * x * x; ln = R.uniform(1.2, 4.2) * (.4 + abs(x) / 4); n = int(ln / .2); g += [((x + .1 * math.sin(k * .5), y, z0 - k * .2), .1) for k in range(n)] * 2
    leaves(g, .2, ['3fc07a', '6ae0a0', '2a8a5a'], 34000); v = mat('8affc0', emit=3); [rope([(1.1 * math.cos(a) * (1 + .5 * (z < 1)), 1.1 * math.sin(a) * (1 + .5 * (z < 1)), z) for z, a in ((.1 + .8 * k, a0 + .25 * k) for k in range(6))], .03, v) for a0 in (-2.4, -1.8, -1.2, -.7)]; [ball(.045, (R.gauss(0, 2), -1.6, R.uniform(.5, 8)), mat('b0ffd8', emit=8), sub=1) for _ in range(60)]
for _t in ('ash', 'oak', 'yew', 'ironwood', 'ancient', 'spirit', 'worldwood'): giant(_t, globals()[f'{_t}_tree'])

@scene
def woodcutting():
    woodland(); group(oak_tree, (0, 3, 0), scale=1.05)
    lathe([(.0, .5), (.55, .5), (.62, .42), (.7, 0)], (-4.4, .8, 0), wood('6a4a30', .95)); axe((-4.3, .7, .45), (0, .35, .4), .95)
    for i in range(3):
        for j in range(3 - i): log((4.2 + j * .68 + i * .34, 1.0, .34 + i * .58), 2.2, .33, wood('6a4a2c', .95), (math.pi / 2, 0, .12))
    render('woodcutting')

def flower(loc, col, s=1, glow=.5, n=6, stem=.6):
    x, y, z = loc; rope([(x, y, z), (x + .05 * s, y, z + stem * s * .6), (x, y, z + stem * s)], .02 * s, mat('4a7a34', .9)); pt = mat(col, emit=glow) if glow else mat(col, .6)
    for k in range(n): a = math.tau * k / n; ball(.15 * s, (x + .15 * s * math.cos(a), y + .15 * s * math.sin(a), z + stem * s + .05 * s), pt, (1.2, .5, .22), rot=(0, -.5, a), sub=2)
    ball(.07 * s, (x, y, z + stem * s + .08 * s), mat('ffd24a', emit=2), sub=2)
    for a in (.4, 2.6): ball(.15 * s, (x + .13 * s * math.cos(a), y + .13 * s * math.sin(a), z + stem * s * .4), mat('4a7a34', .9), (1.3, .5, .15), rot=(0, -.6, a), sub=2)

@scene
def harvesting():
    stage(.6, '7fb0d8', .5, 8, ((0, -7, 2.6), (0, 4, 1.2)), 32, top=[(.15, 'f0c8a8'), (.6, '5a8ac8')]); light('SUN', (-12, 24, 12), 5, 'ffc88a', .03, (0, 3, 1)); light('SUN', (8, -16, 18), 1.6, 'c8dcff', .3, (0, 3, 1)); z = lambda x, y: .35 * noise.noise(V((x * .25, y * .25, 0)))
    ground((90, 90), mat('4f7034', .95, 0, .5, .6), 1, .12, 150, (0, 24, 0), lambda x, y, q: z(x, y)); grass(7000, -12, 12, -4, 16, ['6a9a3c', '88b04a', '4f7a30'], .42, z)
    for _ in range(150):
        x, y = R.uniform(-9, 9), R.uniform(-1.5, 13)
        if abs(x) < 1.7 and y < 3.6: continue
        flower((x, y, z(x, y)), R.choice(['ffd23a', 'ff8a3a', 'c06aff', '7ac8ff', 'ff7aa0']), R.uniform(.5, .95), .25, 6)
    # the patch you gather from: a mossy mound of moonlit blooms in a wicker ring
    ball(1.5, (0, 2.6, .05), mat('4a3626', .95, 0, .4, 3), (1.1, .8, .32), .12)
    for i in range(17): a = i * 2.4; r = .28 * i ** .5; flower((r * math.cos(a), 2.5 + r * .66 * math.sin(a), .38), ['ffe04a', '7af0ff', 'ff9ae0'][i % 3], R.uniform(1, 1.35), .55, 7, .7)
    light('POINT', (0, 1.6, 1.4), 90, 'ffe6a0', .4)
    def basket(): lathe([(.3, 0), (.42, .1), (.48, .4), (.5, .46), (.44, .46), (.38, .1)], (0, 0, 0), mat('a5793e', .9, 0, .5, 14, bump=1)); rope([(-.48, 0, .42), (-.34, 0, .95), (.34, 0, .95), (.48, 0, .42)], .035, mat('8a6230', .9)); [flower((R.uniform(-.25, .25), R.uniform(-.2, .2), .25), R.choice(['ffd23a', 'c06aff', 'ff7aa0']), .7, .25, 6, .4) for _ in range(9)]
    group(basket, (2.3, 1.4, z(2.3, 1.4)), (0, 0, .4), 1.15)
    for x, y, h, c in ((-9, 12, 9, '5f8a38'), (10, 13, 10, '7a9a3c'), (-15, 20, 11, '4f7a34'), (16, 22, 11, '4f7a34'), (2, 30, 11, '5a8040')): bigtree((x, y, 0), h, .6, leaf=c, n=420, spread=4)
    cottage((-5.6, 13, .2), 1.5, .35, 0, 'a08a68'); mountain((-22, 70, -4), 34, 22, mat('6a88a8', .95), None, 100, 3); mountain((22, 76, -4), 38, 26, mat('6a88a8', .95), None, 100, 8); render('harvesting')

@scene
def thieving():
    stage(.7, '20284a', .35, 9, ((0, -7.2, 2.2), (0, 6, 2.0)), 32, top=[(.3, '1a2246'), (.8, '0a1030')])
    for i in range(16):
        for j in range(-4, 14): ball(.3, (-4.6 + i * .6 + (j % 2) * .3, j * .6, -.17), STONE('4a4c5c'), (1, 1, .6), .06, sub=2)
    w1, w2 = mat('6a5a58', .9, 0, .3, 1.2), mat('54566a', .9, 0, .3, 1.2); t = wood(DARKWOOD)
    for a, m in ((-1, w1), (1, w2)):
        for k in range(3):
            y = 2.2 + k * 3.4; d = .35 * (k % 2); box((2.4, 3.2, 3), (a * (4.1 - d), y, 1.5), m, bevel=.03); box((2.9, 3.3, 2.4), (a * (4.0 - d), y, 4.2), m, bevel=.03); [box((.12, 3.32, .16), (a * (2.88 - d), y, z), t) for z in (.15, 2.98)]; box((2.95, 3.35, .18), (a * (4.0 - d), y, 3.02), t)
            for q in (-.8, .8): box((.06, .8, 1.0), (a * (2.53 - d), y + q, 4.2), mat('ffb24a', emit=R.choice([.3, 3, 3])), bevel=0); box((.1, .06, 1.05), (a * (2.5 - d), y + q, 4.2), t); box((.1, .85, .06), (a * (2.5 - d), y + q, 4.2), t)
            box((.1, .9, 1.9), (a * (2.87 - d), y - .5, .95), wood('5a3424'))
    [tower(x, y, 0, r, H, w2, mat('1a1c30', .8), 'ffb24a') for x, y, r, H in ((-2.2, 22, 1.3, 7), (1.0, 26, 1.7, 9), (3.4, 21, 1.1, 5.5), (-.6, 18, .9, 4))]; box((9, .4, 3), (0, 17, 1.5), w2); moon((-3.2, 60, 14.5), 4.6, 'e8eeff', 1.5); stars(140, 80, 30, 34, 14, .14); light('SUN', (6, 40, 24), 2.2, 'a8c0ff', .02, (0, 0, 0)); light('AREA', (0, -4, 4.6), 120, '8aa0ff', 3, (0, 3, 1))
    # the desk where jobs are planned
    table(-1.9, 1.9, 1.0, .95, 1.2); box((1.3, .95, .02), (0, .95, .97), mat('d8c49a', .95, 0, .2, 4), (.0, 0, .06), 0); coins((1.35, .9, .95), .24, 50, .55); sack((1.62, 1.3, .92), .24, '7a5a34'); candle((-1.4, 1.1, .95), .3, 60); candle((-1.62, 1.3, .95), .18, 24); cyl(.018, .55, (.35, .8, 1.2), mat('b9c0c9', .2, 1), (.25, .1, 0)); box((.2, .04, .03), (.33, .87, 1.4), BRASS()); lantern((-2.2, 2.4, 3.6), 200, 1.3, chain=.6); lantern((2.3, 5.4, 3.6), 160, 1.3, chain=.6)
    group(lambda: (cyl(.17, .1, (0, 0, .05), BRASS()), rope([(-.1, 0, .08), (-.1, 0, .26), (.1, 0, .26), (.1, 0, .08)], .03, IRON())), (-.85, .7, .96), (1.2, 0, .5), .9); barrel((-3, .9, 0), .95); crate((2.9, .5, 0), .8, .3); crate((2.85, .6, .82), .55, .1); cloud((0, 7, 1), 9, 3.4, '8a98d8', .4, 3, 2, .3, .42); render('thieving')

@scene
def archaeology():
    stage(.55, 'e8c49a', .75, 11, ((0, -8.6, 2.6), (0, 4, 1.7)), 31, top=[(.07, 'f0c890'), (.4, '5a90c0')]); light('SUN', (-16, 6, 14), 5.5, 'ffd09a', .02, (0, 3, 0)); sd = mat('c49a62', .98, 0, .25, .8, bump=.5)
    def h(x, y, q): d = math.hypot(x / 2.7, (y - 2.6) / 1.9); return -.75 * max(0, 1 - d ** 4) + .22 * max(0, 1 - abs(d - 1.12) * 4) + .25 * noise.fractal(V((x * .2, y * .2, 1)), 1, 2, 4)
    ground((70, 70), sd, 1, .1, 260, (0, 22, 0), h); bn = mat('e6d8b8', .8, 0, .25, 3)
    # a giant's skull and hand coming out of the pit
    ball(1.0, (0, 3.1, .35), bn, (1, .95, .92), .03); ball(.56, (0, 2.35, -.12), bn, (1.05, .8, .72), .04)
    for a in (-1, 1): ball(.27, (.38 * a, 2.23, .42), mat('1a120c', 1), (1, .5, .95)); ball(.2, (.72 * a, 2.6, .1), bn, (.8, 1, .7))
    ball(.12, (0, 2.0, .1), mat('1a120c', 1), (.8, .6, 1.3)); [box((.12, .1, .2), (-.36 + i * .12, 1.93 + abs(i - 3) * .03, -.3), bn, bevel=.03) for i in range(7)]
    for i in range(5): x = 1.75 + i * .24; rope([(x, 2.4, -.5), (x + .06, 2.2, .2 + .14 * (2 - abs(i - 2))), (x + .02, 1.9, .55 + .16 * (2 - abs(i - 2))), (x, 1.6, .45)], .085, bn)
    for k in range(4): rope([(-1.4 - k * .42, 3.4, -.5), (-1.6 - k * .42, 3.1, .5), (-1.5 - k * .42, 2.3, .75), (-1.3 - k * .42, 1.9, .2)], .075, bn)
    st = STONE('b09a7a')
    for x, y, H in ((-6, 8, 5.2), (-3.4, 10, 5.6), (6, 8.5, 3), (4, 11, 6), (8.4, 12, 5)): cyl(.62, .4, (x, y, .2), st); cyl(.5, H, (x, y, H / 2), st, r2=.42, n=16, smooth=False); box((1.3, 1.3, .34), (x, y, H + .1), st)
    box((4, 1, .7), (-4.7, 9, 5.8), st, (0, -.08, .6)); cyl(.46, 3, (5.4, 5.4, .3), st, (math.pi / 2, 0, 1.1), n=16, smooth=False)
    def tent(): mesh([(-1.6, -1.4, 0), (1.6, -1.4, 0), (0, -1.4, 2.2), (-1.6, 1.6, 0), (1.6, 1.6, 0), (0, 1.6, 2.2)], [(0, 3, 5, 2), (1, 2, 5, 4)], (0, 0, 0), mat('c8b48a', .95, 0, .2, 3, sheen=.3), solid=.04); cyl(.05, 2.4, (0, -1.4, 1.2), wood(WOOD))
    group(tent, (-5.4, 4.2, .1), (0, 0, .5), 1.1); table(3.0, 4.9, 2.6, .8, .9); books(3.2, 3.7, 2.6, .8, .3); box((.7, .5, .02), (4.2, 2.5, .82), mat('e6d8b0', .95), (0, 0, .2)); lathe([(.08, 0), (.16, .1), (.18, .3), (.08, .45), (.11, .55)], (4.7, 2.75, .8), mat('a55a3a', .7, 0, .3))
    group(lambda: (cyl(.035, 1.3, (0, 0, .85), wood(PALE)), flat([(-.15, .3), (.15, .3), (.13, 0), (0, -.14), (-.13, 0)], (0, 0, 0), IRON(), thick=.03)), (-1.3, 1.0, .25), (.3, .3, .2), 1.15); [rope([(x0, y0, .55), (x1, y1, .55)], .015, mat('e8e0cc')) for x0, y0, x1, y1 in ((-3, .9, 3, .9), (-3, .9, -3, 4.6), (3, .9, 3, 4.6))]; [cyl(.04, .9, (x, y, .35), wood(PALE)) for x, y in ((-3, .9), (3, .9), (-3, 4.6), (3, 4.6), (0, .9))]
    mountain((-26, 70, -3), 34, 14, mat('b88a68', .95), None, 90, 3); mountain((24, 80, -3), 40, 18, mat('b88a68', .95), None, 90, 8); render('archaeology')
def anvil(loc, s=1, rz=0):
    def f():
        m = mat('5a5f68', .34, .9, .35, 4); cyl(.52, .75, (0, 0, .37), wood('5a3d28', .95), r2=.47); [cyl(.505, .05, (0, 0, z), IRON(), bevel=0) for z in (.16, .6)]
        box((.86, .5, .14), (0, 0, .82), m, bevel=.04); box((.44, .34, .26), (0, 0, 1.0), m, bevel=.05); box((1.1, .46, .24), (.08, 0, 1.22), m, bevel=.03); cyl(.2, .75, (-.82, 0, 1.24), m, (0, -math.pi / 2, 0), r2=.015)
    return group(f, loc, (0, 0, rz), s)

def hammer(loc, rot, s=1): return group(lambda: (cyl(.045, 1.0, (0, 0, .5), wood(WOOD)), box((.5, .24, .24), (0, 0, 1.02), mat('8d949c', .3, 1, .3, 5), bevel=.03)), loc, rot, s)

@scene
def smelting():
    stage(.65, '1a1c2a', .2, 6, ((0, -7.6, 4.1), (0, 3, 1.35))); room(12, 6, 5, STONE('3e3a3e'), STONE('4a4648'), False, False); brickwall(-3.2, 3.2, 4.4, 0, 4.8, '6a4a40', (0, 1.25, 1.3), .7)
    box((3, 1.4, .1), (0, 4.9, .3), mat('ff5a14', emit=5), bevel=0); fire((-.5, 4.5, .3), 1.5, 320); fire((.6, 4.5, .3), 1.3, 200); box((1.3, 1.1, 2.4), (0, 4.8, 5), STONE('6a4a40'))
    # the crucible, pouring light
    lathe([(0, 0), (.5, 0), (.78, .3), (.85, .75), (.8, 1.05), (.9, 1.08), (.9, 1.18), (.74, 1.18), (.7, .8), (0, .75)], (0, 2.5, 1.0), mat('3a3c44', .5, .6, .4, 4)); cyl(.73, .05, (0, 2.5, 2.06), mat('ffa52a', emit=9), bevel=0); light('POINT', (0, 2.2, 2.7), 340, 'ff9a3a', .4)
    for a in (-1, 1): box((.16, .2, 2.1), (1.15 * a, 2.5, 1.05), IRON()); cyl(.09, .4, (1.0 * a, 2.5, 1.75), IRON(), (0, math.pi / 2, 0)); rope([(1.15 * a, 2.5, 2.1), (1.15 * a, 2.5, 4.9)], .04, IRON())
    box((2.5, .24, .18), (0, 2.5, 2.9), IRON()) if False else None
    for i in range(3): box((.78, .36, .2), (-2.6 + i * .06, 1.3 + i * .02, .12), mat('2e2e36', .6, .5)); 
    cs = ['e08a4a', 'b9c0c9', '5fa8d8', '6ae0a0', 'ffc84a']
    for k, c in enumerate(cs):
        for i in range(3): box((.62, .26, .15), (2.35 + k * .72 - 0, 1.5 - (i % 2) * .02, .1 + i * .17), mat(c, .3, .85, .2, 4), bevel=.04)
    for i in range(40): ball(R.uniform(.1, .24), (-3.6 + R.gauss(0, .45), 1.9 + R.gauss(0, .35), .1 + R.random() * .4), mat(R.choice(cs[:4] + ['55463e', '55463e']), .5, .5, .3, 5), rough=.3, sub=2)
    def bellows(): flat([(-.5, 0), (.5, 0), (.12, 1.4), (-.12, 1.4)], (0, 0, 0), wood('7a4a2a')); flat([(-.5, 0), (.5, 0), (.12, 1.4), (-.12, 1.4)], (0, .45, .1), wood('7a4a2a'), (.18, 0, 0)); ball(.42, (0, .22, .45), mat('5a2a20', .8), (1.05, .5, 1.1)); cyl(.06, .6, (0, .1, 1.6), IRON())
    group(bellows, (-2.1, 3.4, .5), (-1.2, 0, -.5), 1); cyl(.05, 2.2, (3.8, 3.9, 1.2), IRON(), (.16, .1, 0)); cyl(.05, 2.2, (4.05, 3.9, 1.2), IRON(), (.16, -.06, 0)); barrel((-4.9, 3, 0), 1.05); lantern((-3.3, 2.6, 3.5), 60); lantern((3.4, 2.6, 3.5), 60); light('AREA', (0, -3.5, 5), 140, 'a8b8ff', 3, (0, 2, 1)); render('smelting')

@scene
def smithing():
    stage(.6, '1e2030', .22, 4, ((0, -7.2, 2.3), (0, 3, 1.4))); room(12, 6, 4.8, STONE('443c3a'), STONE('4a4442'), True, False); brickwall(-5.2, -1.7, 4.8, 0, 4.6, '6a4a40', (-3.45, .95, .95), .7); box((2.4, 1.2, .9), (-3.45, 4.6, .45), STONE('5a4a48')); fire((-3.6, 4.3, .9), 1.25, 420); fire((-3.1, 4.4, .9), 1, 220)
    anvil((0, 1.9, 0), 1.25, .1); hammer((.55, 1.7, 1.72), (0, -1.45, .5), .95); group(lambda: (box((.12, .06, 1.2), (0, 0, .6), mat('ff7a2a', emit=5)), box((.08, .05, .5), (0, 0, -.2), IRON())), (-.65, 1.7, 1.72), (0, math.pi / 2, .15), .95); light('POINT', (.1, 1.2, 2.2), 70, 'ff9040', .2)
    for i in range(46): a = R.uniform(.2, 2.9); r = R.uniform(.2, 1.3); ball(.016, (.1 + r * math.cos(a), 1.5 + R.uniform(-.3, .3), 1.75 + r * math.sin(a) * .9), mat('ffc04a', emit=30), sub=1)
    box((4.4, .1, 1.7), (2.6, 5.75, 2.7), wood('5e4029')); [sword((1.0 + i * .5, 5.6, 2.0), (0, 0, 0), .85) for i in range(3)]; axe((2.75, 5.6, 2.0), (0, 0, 0), .95); [hammer((3.4 + i * .42, 5.6, 2.1), (0, 0, 0), .8) for i in range(3)]; armour_stand((4.6, 3.6, 0), mat('8d949c', .3, .9, .3, 5), s=1.1, cloth='22405a')
    barrel((2.6, 2.9, 0), .95); cyl(.36, .02, (2.6, 2.9, .92), mat('3a6a8a', .1)); [sword((2.6 + .12 * k, 2.9, .7), (.1, math.pi + .16 * k, 0), .8) for k in (-1, 1)]; crate((-2.1, 1.0, 0), .62, .2); [box((.5, .2, .11), (-2.1, 1 + (i % 2) * .1 - .1, .7 + i * .12), mat('b9c0c9', .3, .9, .2, 4), bevel=.03) for i in range(4)]; shield((-4.8, 1.9, .6), '7a2a2a', (-.25, 0, .3), .95); lantern((1.6, 2.6, 3.6), 110); light('AREA', (2, -3.5, 5), 260, 'c8d4ff', 3, (0, 2, 1)); render('smithing')

@scene
def alchemy():
    stage(.6, '2a3a3a', .3, 5); room(11.5, 5.6, 4.6, STONE('46505a'), STONE('4a4a50'), True, False); window(0, 5.46, 3.0, 1.5, 1.7, 'a8ffd8', 1.8, 200); light('AREA', (1, -3.5, 5), 260, 'ffe0c0', 2.5, (0, 2, 1))
    for x, y in ((-.6, 1.9), (.6, 1.9), (0, 2.9)): cyl(.07, .5, (x, y, .25), IRON())
    fire((-.2, 2.3, 0), .62, 160); fire((.25, 2.4, 0), .55, 100); [log((x, 2.2, .1), 1.2, .1, wood('4a3020'), (math.pi / 2, 0, z)) for x, z in ((-.3, .4), (.3, -.4))]
    lathe([(0, 0), (.45, .02), (.88, .35), (1.0, .8), (.86, 1.2), (.98, 1.28), (.98, 1.38), (.82, 1.38), (.78, 1.15), (0, 1.1)], (0, 2.3, .48), mat('2e3038', .42, .8, .4, 4)); cyl(.8, .05, (0, 2.3, 1.72), mat('5aff7a', emit=2.4), bevel=0); light('POINT', (0, 2.1, 2.4), 200, '6aff8a', .4); [ball(R.uniform(.05, .15), (R.uniform(-.6, .6), 2.2 + R.uniform(-.4, .3), 1.76 + R.random() ** 2 * 1.0), mat('8affa0', emit=1.4), sub=3) for _ in range(20)]
    cloud((0, 2.6, 2.9), 3, 2.4, '8affb0', .35, 3, 2.4, .7, .42); cyl(.035, 1.7, (.55, 2.2, 2.05), wood(PALE), (0, .45, 0))
    cs = ['ff3a5a', '3a8aff', '35e07a', 'ffb03a', 'a04aff', '3ae0f0']
    for a in (-1, 1):
        for z in (1.35, 2.15, 2.95): shelf(*((-5.2, -1.5) if a < 0 else (1.5, 5.2)), 5.1, z); [bottle((a * 3.35 - 1.6 + i * .46, 5.02, z + .03), R.choice(cs), R.uniform(1, 1.45), R.randrange(3), .5) for i in range(8)]
    table(2.0, 4.6, 2.1, .95, 1.2); [bottle((2.3 + i * .36, 1.9, .95), cs[i], 1.2, i % 3, .6) for i in range(4)]; lathe([(0, 0), (.16, 0), (.24, .12), (.26, .3), (.2, .3), (0, .14)], (4.05, 2, .95), STONE('9a949a')); cyl(.04, .5, (4.12, 2, 1.3), STONE('9a949a'), (0, .5, 0)); books(3.7, 4.0, 2.4, .95, .35)
    table(-4.6, -2.1, 2.1, .95, 1.2); [flower((-4.2 + i * .3, 2.1, .95), ['ffd23a', '7af0ff', 'ff7a3a', 'c06aff'][i % 4], .8, .3, 6, .5) for i in range(5)]; candle((-2.4, 2, .95), .26, 20); candle((-2.62, 2.2, .95), .16, 12); [rope([(-4 + i * .5, 3.4, 4.3), (-4 + i * .5, 3.4, 3.8)], .012, wood(PALE)) or ball(.17, (-4 + i * .5, 3.4, 3.62), mat(['6a8a3c', '8a5aa0', 'b08a3c'][i % 3], .95), (.6, .6, 1.4), .2) for i in range(5)]; render('alchemy')

def bigcut(loc, c, r, e=.5): return group(lambda: (cyl(r, r * .5, (0, 0, r * .25), mat(c, emit=e), r2=r * .62, n=8, bevel=0, smooth=False), cyl(r * .02, r * .95, (0, 0, -r * .47), mat(c, emit=e * .7), r2=r, n=8, bevel=0, smooth=False), lathe([(0, -.98), (.5, -.98), (.5, -.9), (.2, -.84), (.24, -.7), (.4, -.52), (.36, -.52), (.18, -.72), (0, -.74)], (0, 0, 0), GOLD(), scale=r)), loc)

@scene
def gemcutting():
    stage(.6, '241e3a', .35, 5, ((0, -6.8, 2.5), (0, 3, 1.55))); room(11, 5.4, 4.6, STONE('3e3850'), wood('4a3530'), True); light('AREA', (1, -3.2, 5), 280, 'ffe2c8', 2.5, (0, 2, 1)); table(-3.2, 3.2, 1.9, 1.0, 1.5, wood('6a4030', .5))
    # treadle wheel with a stone held to it
    cyl(.85, .16, (0, 1.9, 1.32), mat('9a9aa4', .5, .3, .3, 6), n=48); cyl(.88, .07, (0, 1.9, 1.26), BRASS(), n=48, bevel=0); cyl(.1, .5, (0, 1.9, 1.3), BRASS()); cyl(.3, .22, (0, 1.9, 1.11), BRASS()); bigcut((0, 1.45, 1.86), '2ab8ff', .4, .75); light('POINT', (0, .9, 2.2), 80, '6ad0ff', .3)
    rope([(1.0, 2.2, 1.0), (1.05, 2.1, 2.2), (.6, 1.7, 2.45), (.2, 1.5, 2.3)], .045, BRASS()); [ball(.02, (R.uniform(-.9, .9), 1.2 + R.uniform(-.2, .2), 1.4 + R.random() * .8), mat('aee8ff', emit=14), sub=1) for _ in range(34)]
    cs = ['ff3a4a', '3a8aff', '35e07a', 'ffc23a', 'b05aff']
    box((1.2, .7, .1), (-2.2, 1.7, 1.05), wood('3a2018')); [bigcut((-2.6 + (i % 4) * .27, 1.5 + (i // 4) * .24, 1.22), cs[i % 5], .1) for i in range(12)]; [ball(R.uniform(.12, .22), (2.1 + R.uniform(-.5, .5), 1.8 + R.uniform(-.35, .35), 1.12), mat(R.choice(cs + ['6a6070'] * 3), .4, 0, .3), rough=.35, sub=2) for _ in range(12)]
    for a in (-1, 1): crystal((a * 4.4, 3.3, 0), ('b05aff', '2ad0c0')[a > 0], 3.0, .35, 9); light('POINT', (a * 4.1, 2.2, 1.3), 130, ('b05aff', '2ad0c0')[a > 0], .4); shelf(*((-4, -1.2) if a < 0 else (1.2, 4)), 5, 2.6); [crystal((a * 2.6 - 1.1 + i * .55, 4.95, 2.63), cs[i], .42, .45, 4) for i in range(5)]
    lantern((-1.5, 2.6, 3.7), 80); lantern((1.5, 2.6, 3.7), 80); render('gemcutting')

@scene
def cartography():
    stage(.6, '3a3a50', .35, 7, ((0, -5.6, 3.5), (0, 2.6, 1.15)), 34); room(11, 5.4, 4.8, wood('4c3324', .9), wood('5e3f27')); window(-3.2, 5.2, 2.8, 1.8, 1.9, 'a8c0ff', 1.8, 260); light('AREA', (1, -3, 5), 300, 'ffdcae', 2.5, (0, 2, 1)); table(-3.4, 3.4, 2.0, 1.0, 2.3, wood('6e4627', .55))
    pg = bpy.data.images.load(str(Path('src/assets/maps/veyrath-world-bound-sea.webp').resolve()))
    o = mesh([(-1.75, 1.05, 1.03), (1.75, 1.05, 1.03), (1.75, 2.95, 1.05), (-1.75, 2.95, 1.05)], [(0, 1, 2, 3)], (0, 0, 0), mat('d8c49a')); uv = o.data.uv_layers.new(); [setattr(uv.data[i], 'uv', c) for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1)))]
    m = bpy.data.materials.new('map'); m.use_nodes = True; t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = pg; m.node_tree.links.new(t.outputs[0], m.node_tree.nodes['Principled BSDF'].inputs['Base Color']); m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .9; o.data.materials.clear(); o.data.materials.append(m)
    for a in (-1, 1): cyl(.09, 2.05, (1.82 * a, 2, 1.1), wood(PALE), (math.pi / 2, 0, 0)); [ball(.12, (1.82 * a, 2 + 1.08 * b, 1.1), GOLD()) for b in (-1, 1)]
    def compass(): cyl(.34, .1, (0, 0, .05), BRASS()); cyl(.29, .02, (0, 0, .11), mat('efe6cc', .6)); flat([(-.05, 0), (0, .25), (.05, 0)], (0, 0, .13), mat('c02a22', .4), (-math.pi / 2, 0, 0), .02, 0); flat([(-.05, 0), (0, -.25), (.05, 0)], (0, 0, .13), mat('2a3038', .4), (-math.pi / 2, 0, 0), .02, 0)
    group(compass, (1.15, 1.35, 1.05), (0, 0, .6), 1); group(lambda: (cyl(.03, .9, (-.13, 0, .45), BRASS(), (0, .3, 0)), cyl(.03, .9, (.13, 0, .45), BRASS(), (0, -.3, 0)), ball(.06, (0, 0, .9), BRASS())), (-.75, 1.75, 1.05), (.2, 0, .3), .85)
    g = lathe([(0, 0), (.4, 0), (.36, .08), (.07, .14), (.07, .4)], (2.7, 2.4, 1.0), wood('5a3820')); ball(.55, (2.7, 2.4, 1.98), mat('4a7a9a', .4, 0, .75, 1.6)); rope([(2.7 + .64 * math.cos(a), 2.4, 1.98 + .64 * math.sin(a)) for a in (-1.6 + i * .32 for i in range(11))], .035, BRASS())
    candle((-2.6, 2.7, 1), .4, 34); candle((-2.9, 2.5, 1), .26, 22); [cyl(.07, .9, (-2.7 + .16 * i, 1.35 + .05 * i, 1.08 + (.13 if i == 1 else 0)), mat('dcc89c', .9), (0, math.pi / 2, .3)) for i in range(3)]; bottle((2.25, 1.4, 1), '1a2a5a', 1, 0); rope([(2.28, 1.4, 1.3), (2.4, 1.45, 1.6), (2.62, 1.5, 1.85)], .03, mat('f0ece0', .9))
    for z in (1.6, 2.4, 3.2): shelf(-1.4, 4.6, 5.05, z); [cyl(.09, .42, (-1.15 + i * .28, 4.95, z + .12 + (i % 2) * .02), mat(R.choice(['dcc89c', 'c8b080', 'e8dcb8']), .9), (math.pi / 2, 0, 0)) for i in range(20)]
    lantern((-1.5, 2.8, 4), 70); lantern((1.6, 2.8, 4), 70); render('cartography')
def water(size, loc, col='1a4a5a'):
    m = mat(col, .08, 0, 0, 0); n = m.node_tree.nodes; l = m.node_tree.links; t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 1.6; t.inputs['Detail'].default_value = 5; g = n.new('ShaderNodeNewGeometry'); b = n.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .22; l.new(g.outputs['Position'], t.inputs['Vector']); l.new(t.outputs[0], b.inputs['Height']); l.new(b.outputs[0], n['Principled BSDF'].inputs['Normal'])
    return box((*size, .02), loc, m, bevel=0)

def boat(col='7a3a2a'):
    n, k = 25, 9; vs, fs = [], []
    for i in range(n):
        u = i / (n - 1) * 2 - 1; w = .62 * max(0, 1 - abs(u) ** 2.6) ** .7; lift = .34 * u * u
        for j in range(k): a = math.pi * j / (k - 1); vs.append((u * 1.7 * (1 + .06 * abs(math.cos(a))), -w * math.cos(a), .52 + lift - (.5 + lift * .75) * math.sin(a) ** .7))
    for i in range(n - 1):
        for j in range(k - 1): a = i * k + j; fs.append((a, a + 1, a + k + 1, a + k))
    mesh(vs, fs, (0, 0, 0), wood(col, .6), solid=.05)
    for s in (0, k - 1): rope([vs[i * k + s] for i in range(0, n, 2)], .035, wood('c08a4c'))
    [box((.24, 1.0 - .3 * abs(x), .05), (x, 0, .42), wood('b07a44'), bevel=.01) for x in (-.7, .25)]
    for a in (-1, 1): cyl(.025, 1.9, (.1, a * .42, .66), wood(PALE), (0, math.pi / 2 - .1, a * .16)); box((.4, .16, .03), (1.1, a * .56, .76), wood(PALE), (0, -.1, a * .16))

def fish(col='f0a050', belly='ffe0b0'):
    m = mat(col, .3, .25, .3, 8); ball(.5, (0, 0, 0), m, (1.15, .32, .46), sub=4); ball(.45, (.04, 0, -.05), mat(belly, .35, .1), (1.08, .31, .38), sub=4)
    for a in (-1, 1): flat([(0, 0), (-.42, .34 * a), (-.28, 0)], (-.5, 0, 0), m, thick=.03); ball(.05, (.42, a * .1, .06), mat('16120f', .2))
    flat([(-.25, 0), (.2, 0), (-.12, .24)], (0, 0, .2), m, thick=.03); flat([(-.12, 0), (.1, 0), (-.16, -.18)], (.05, 0, -.2), m, thick=.03)

@scene
def fishing():
    """a still lake at sundown: the pier with everything laid out for an evening's fishing, a boat, lilies and a fish leaping"""
    stage(.5, 'ffb070', .75, 5, ((0, -8.4, 2.9), (0, 6, 1.75)), 29, top=[(.05, 'ff9a62'), (.16, 'e8728a'), (.42, '4a4a9a'), (.8, '20245e')]); light('SUN', (3, 60, 10), 3.4, 'ffa860', .03, (0, 0, 0)).visible_glossy = False; light('SUN', (-10, -20, 20), 1.5, 'b8b8ff', .3, (0, 3, 1)); light('AREA', (0, -7, 6), 210, 'ffd8b0', 5, (0, 3, .5))
    water((260, 260), (0, 120, 0), '17405a'); ball(8, (1.5, 150, 11.5), mat('ffe0a0', emit=5)); [cloud((x, 132, z), w, h, c, a, s, 2.4, .9, .5) for x, z, w, h, c, a, s in ((-40, 34, 90, 9, 'ffb0a0', .8, 3), (46, 42, 100, 10, 'f090a8', .75, 8), (-10, 52, 130, 9, 'c080b8', .6, 12), (30, 23, 80, 5, 'ffd090', .8, 17))]
    snow = ('7a6a98', 'eebfc4'); mountain((-46, 118, -4), 48, 40, None, snow, 170, 3); mountain((50, 122, -4), 52, 44, None, snow, 170, 8); mountain((-84, 110, -4), 40, 28, None, snow, 130, 14); mountain((88, 108, -4), 40, 27, None, snow, 130, 21)
    # the far shore: rows of pines going back into the haze
    for y, c, h, n, gap in ((74, '4a4a6e', 6.5, 60, 9), (58, '2f4256', 6, 46, 17)):
        for i in range(n): x = (i / n - .5) * y * 1.9; pine((x + R.uniform(-.6, .6), y + R.uniform(-2, 2), -.2), h * R.uniform(.6, 1.15) * (.35 if abs(x) < gap else 1), 0, c)
    [cloud((0, y, 1.6), 150, 6, 'ffc0a0', a, y, 2.2, .9, .4) for y, a in ((90, .55), (66, .4), (48, .25))]
    # the banks
    for x, y, r in ((-12, 9.5, 6), (12.5, 9, 6), (-10, 3.6, 3), (10.6, 3.4, 3)): ball(r, (x, y, -.36 * r), mat('4a5a30', .95, 0, .5), (1.35, .8, .45), .12, sub=5)
    gr = ['5e7a3a', '86903c', '3f6238']; grass(1300, -17, -5.6, 4.5, 9, gr, 1.0); grass(1300, 6, 17, 4.2, 9, gr, 1.0); grass(500, -10, -6.4, 1.6, 4, gr, .9); grass(500, 7, 10.5, 1.4, 4, gr, .9)
    [(rope([(x, y, 0), (x + d * .4, y, h * .6), (x + d, y, h)], .018, mat('6a7a3a', .9)), cyl(.05, .3, (x + d, y, h), mat('6a3a1c', .95))) for x, y, h, d in ((q * (6.2 + R.random() * 2.6), 2.4 + R.random() * 2.6, R.uniform(1.2, 2.1), R.uniform(-.15, .15)) for q in (-1, 1) for _ in range(11))]
    [pine((x, y, .4), h, 0, c) for x, y, h, c in ((9.4, 9.4, 6.6, '2f5a44'), (11.6, 8, 8, '27503e'), (13.8, 10.5, 9, '2f5a44'), (-14.6, 9, 8.4, '27503e'), (-13, 12, 7.4, '2f5a44'), (7.8, 11.5, 4.6, '356048'))]
    cottage((-8.9, 9.4, .85), 1.45, .32, 0, '8a5a3a', 'ffb850'); light('POINT', (-8.2, 6.4, 1.6), 160, 'ffa850', .4); [cloud((-7.9 + k * .35, 9.6, 6.2 + k * .9), 1.1 + k * .5, 1.0, 'd8b0c0', .5 - .1 * k, k, 2, .8, .6) for k in range(4)]
    # the pier
    w = wood('8a5f3a', .85); [box((2.5, .32, .1), (0, -4.4 + i * .35, .62), w, (0, R.uniform(-.015, .015), R.uniform(-.025, .025)), .02) for i in range(25)]
    for a in (-1, 1):
        for i, y in enumerate((-3.2, -1.1, 1.0, 3.1)): cyl(.13, 1.75, (a * 1.2, y, .4), wood(DARKWOOD)); [cyl(.145, .035, (a * 1.2, y, 1.02 + k * .05), mat('d8c090', .95)) for k in range(3)]
        rope([(a * 1.2, y, 1.12 - .28 * (1 - (2 * ((y + 3.2) % 2.1) / 2.1 - 1) ** 2)) for y in [-3.2 + k * .21 for k in range(31)]], .022, mat('d8c090', .95))
    cyl(.05, 2.2, (-1.2, 3.1, 1.7), wood(DARKWOOD)); box((.7, .06, .06), (-.95, 3.1, 2.7), wood(DARKWOOD)); lantern((-.72, 3.1, 2.25), 120, 1.05, chain=.2)
    # the rod in its rest, its line out to the float, and the fish that is after something else
    rope([(.78, 2.2, .72), (1.5, 2.8, 1.7), (2.5, 3.5, 2.75), (3.5, 4.1, 3.3), (4.3, 4.6, 3.35)], .035, wood('d09a54')); cyl(.07, .75, (.98, 2.36, 1.0), wood('5a2a18'), (0, .72, .6)); cyl(.15, .1, (1.26, 2.5, 1.32), BRASS(), (1.2, .2, 0)); [box((.05, .05, .7), (1.05 + a * .12, 2.5, .85), wood(DARKWOOD), (0, a * .3, 0)) for a in (-1, 1)]
    rope([(4.3, 4.6, 3.35), (4.42, 4.9, 1.6), (4.45, 5.1, .16)], .008, mat('ffffff', .5, emit=.5)); ball(.13, (4.45, 5.1, .08), mat('f03a28', .3)); ball(.115, (4.45, 5.1, .17), mat('ffffff', .3)); rip = mat('ffd8c0', .25, emit=.25)
    ring = lambda x, y, rs: [lathe([(r, 0), (r + .035, .015), (r + .07, 0)], (x, y, .015), rip, n=48) for r in rs]
    ring(4.45, 5.1, (.32, .68, 1.1)); ring(-3.5, 7.2, (.4, .85)); group(lambda: fish(), (-3.0, 7.2, 1.35), (0, -.75, .25), 1.0); [ball(R.uniform(.025, .07), (-3.5 + R.gauss(0, .32), 7.2 + R.gauss(0, .2), R.uniform(.1, 1.2)), mat('fff0e8', .1, emit=.6), sub=2) for _ in range(38)]
    group(boat, (-3.4, 2.3, .02), (0, 0, .38), 1.2); rope([(-2.1, 2.8, .72), (-1.6, 2.6, .45), (-1.2, 2.3, .85)], .02, mat('d8c090', .95))
    # bucket of the day's catch, tackle box and a net
    lathe([(.24, 0), (.32, .5), (.3, .5), (.24, .4), (0, .4)], (-.62, 1.5, .67), mat('8a98a4', .35, .85, .2)); [group(lambda: fish(c), (-.62 + d, 1.5, 1.2), (0, 1.35 + d, .4), .5) for d, c in ((-.1, '7ab0c8'), (.1, 'f0a050'))]
    box((.62, .4, .28), (.55, .5, .82), mat('a8402c', .6), (0, 0, .2), .03); box((.64, .42, .04), (.55, .5, .97), BRASS(), (0, 0, .2), .01)
    # lilies
    for x, y, r in ((2.6, .6, .42), (3.3, 1.2, .5), (3.0, 2.0, .34), (4.2, .7, .4), (4.9, 1.9, .46), (-3.0, -.1, .4), (-4.0, .4, .5), (-4.8, -.2, .38), (5.7, 2.8, .4), (2.1, -.5, .34)):
        q0 = R.random() * 6.28; mesh([(0, 0, .02)] + [(r * math.cos(q0 + .25 + k / 20 * 5.8), r * math.sin(q0 + .25 + k / 20 * 5.8), .02) for k in range(21)], [(0, k, k + 1) for k in range(1, 21)], (x, y, 0), mat('4a8a4a', .5, 0, .3, 4), solid=.02)
        if r > .41: [flat([(-.07, 0), (0, .3), (.07, 0)], (x + .05 * math.cos(q), y + .05 * math.sin(q), .05), mat('ff9ac8' if x > 0 else 'fff0f4', .5, emit=.15), (-t * math.sin(q) * 0 - t, 0, q), .01) for t in (.35, .85) for q in [k * math.tau / 7 + t for k in range(7)]]
    [ball(R.uniform(.015, .028), (R.choice((-1, 1)) * R.uniform(3.4, 9), R.uniform(1, 7), R.uniform(.4, 2.6)), mat('ffe88a', emit=18), sub=1) for _ in range(46)]; render('fishing')

@scene
def greenhouse():
    stage(.55, 'a8d0e8', .9, 6, ((0, -7.2, 2.7), (0, 4, 1.55)), 31, top=[(.05, 'b8dcf0'), (.3, '3a86c8')]); light('SUN', (-8, 10, 14), 5, 'fff0c8', .03, (0, 2, 0)); f = mat('d8e4dc', .5, .2, .1); W = 5.2
    [box((.78, .78, .1), (-5.6 + i * .8, -5 + j * .8, -.05), STONE('9a8a74'), bevel=.03) for i in range(15) for j in range(18)]
    for y in [-1 + i * 1.6 for i in range(7)]: rope([(-W, y, 0), (-W, y, 2.7), (-W * .8, y, 4.0), (0, y, 5.2), (W * .8, y, 4.0), (W, y, 2.7), (W, y, 0)], .06, f)
    for z, x in ((1.0, W), (2.7, W), (4.1, W * .76), (4.85, W * .36)): [box((.06, 10, .06), (a * x, 3.6, z), f, bevel=0) for a in (-1, 1)]
    [box((.05, .05, 4.2), (x, 8.6, 2.1), f, bevel=0) for x in (-4, -2.8, -1.6, 1.6, 2.8, 4)]; [box((10, .05, .06), (0, 8.6, z), f, bevel=0) for z in (1.4, 2.8)]
    ls = mat('4a9a44', .6, 0, .35, 2, emit=0); light('SUN', (-6, -12, 12), 2.4, 'ffe8c0', .1, (0, 6, 1))
    # the garden outside: lawn, borders in flower, and trees going back into haze
    ground((70, 60), mat('6a9a44', .95), .4, .2, 90, (0, 32, -.3)); grass(6000, -16, 16, 9.2, 24, ['6a9a3c', '8ab04a', '4f7a30'], .4)
    for k, (x, y, q, s_) in enumerate(((-9, 17, 'oak', 1.0), (9.4, 18, 'oak', 1.1), (-4.2, 22, 'ash', 1.1), (4.6, 23, 'ash', 1.15), (0, 28, 'oak', 1.3), (-13, 24, 'oak', 1.5), (13, 25, 'oak', 1.5))): group(globals()[f'{q}_tree'], (x, y, -.2), (0, 0, k * 1.3 * (q != 'ash')), s_)
    for i in range(26): x = -11 + i * .88; r = R.uniform(.7, 1.15); y = R.uniform(10.2, 12); leaves([((x + R.uniform(-.5, .5), y, r * .5), r * .7) for _ in range(4)], .2, [R.choice(['4f8a3a', '6a9a3c', '3f7a3a']), '7aaa48'], 900); 0
    [cloud((0, y, 3), 60, 9, 'e4f2ea', a, y, 2, .9, .45) for y, a in ((9.4, .35), (14, .45), (20, .5), (26, .5))]
    # climbers on the frame, ferns along the walls and baskets hung from the ribs
    for y in (.6, 3.8, 7.0):
        for a in (-1, 1): g = [((a * (W - .06), y + R.uniform(-.7, .7), z), .2) for z in np_range(.2, 2.7, .22)] + [((a * (W - (z - 2.7) * .9), y + R.uniform(-.5, .5), z), .2) for z in np_range(2.7, 4.2, .25)]; leaves(g, .16, ['4f8a3a', '6aa040', '3a7034'], 900); 0
    def basket(col): lathe([(0, -.3), (.2, -.24), (.32, 0), (.34, .03), (.28, .03)], (0, 0, 0), mat('8a6238', .95, 0, .4, 8)); [rope([(.32 * math.cos(q), .32 * math.sin(q), .02), (0, 0, .95)], .012, BRASS()) for q in (0, 2.1, 4.2)]; leaves([((0, 0, .1), .4)] + [((.34 * math.cos(q), .34 * math.sin(q), -.12 * k), .1) for q in (.4, 1.6, 2.9, 4.1, 5.3) for k in range(7)], .13, ['5a9a3c', '7ab04a'], 700); [flower((R.uniform(-.3, .3), R.uniform(-.3, .1), .1), col, .55, .25, 6, .35) for _ in range(9)]
    for x, y, z, c in ((-3.3, 2.6, 3.2, 'ff7aa0'), (3.3, 2.6, 3.2, 'ffd23a')): group(lambda: basket(c), (x, y, z)); rope([(x, y, z + .95), (x, y, 5)], .012, BRASS())
    def bed(x, y, w=2.3):
        for a in (-1, 1): box((w, .1, .5), (x, y + a * .62, .3), wood('8a5c38')); box((.1, 1.3, .5), (x + a * w / 2, y, .3), wood('8a5c38'))
        box((w - .1, 1.2, .1), (x, y, .48), mat('3a2618', .98, 0, .5, 7)); 
    for x, y in ((0, 5.2), (-2.75, 5.2), (2.75, 5.2)): bed(x, y); leaves([((x - .8 + i * .4, y, .72), .2) for i in range(5)], .16, ['5a9a44', '7ab052'], 700)
    def can(): lathe([(.2, 0), (.22, .4), (.16, .44)], (0, 0, 0), mat('5a8a9a', .35, .7)); cyl(.035, .5, (.34, 0, .3), mat('5a8a9a', .35, .7), (0, .8, 0)); cyl(.09, .05, (.52, 0, .48), mat('5a8a9a', .35, .7), (0, .8, 0)); rope([(-.18, 0, .06), (-.42, 0, .3), (-.14, 0, .44)], .025, mat('5a8a9a', .35, .7))
    group(can, (1.6, .9, 0), (0, 0, .5), 1.2); lathe([(.12, 0), (.18, .26), (.2, .28), (.16, .28)], (-1.5, .8, 0), mat('b0623c', .85)); lathe([(.12, 0), (.18, .26), (.2, .28), (.16, .28)], (-1.85, 1.0, 0), mat('b0623c', .85)); render('greenhouse')

@scene
def mastery():
    stage(.55, '1a1c3a', .3, 5, ((0, -8, 2.2), (0, 4, 2.0)), 32); st = STONE('55536a'); [box((.98, .98, .1), (-8 + i, -5 + j, -.05), STONE('4a4860'), bevel=.03) for i in range(17) for j in range(18)]
    for k, (r, z) in enumerate(((2.3, .15), (1.8, .45), (1.3, .75))): cyl(r, .3, (0, 3.2, z), st, n=8, smooth=False, bevel=.03); cyl(r + .02, .05, (0, 3.2, z + .1), GOLD(), n=8, smooth=False, bevel=0)
    for a in (-1, 1):
        for y in (2, 5, 8): x = a * (4.2 + .0 * y); cyl(.62, .5, (x, y, .25), st, n=8); cyl(.45, 6, (x, y, 3), st, n=12, smooth=False); cyl(.5, .1, (x, y, 1.0), GOLD(), n=12); mesh([(-.55, 0, 0), (.55, 0, 0), (.55, 0, -2.4), (0, 0, -2.9), (-.55, 0, -2.4)], [(0, 1, 2, 3, 4)], (x * .84, y - .55, 4.6), mat(['7a2030', '2a3a7a', '5a2a7a'][y // 3], .9, sheen=.5), solid=.03); lathe([(.05, 0), (.3, .2), (.34, .3), (.1, .26)], (x * .8, y - .8, 1.15), GOLD()); cyl(.05, 1.15, (x * .8, y - .8, .57), IRON()); fire((x * .8, y - .8, 1.35), .5, 90)
    brickwall(-6, 6, 11, 0, 7, '3a3850'); cyl(1.7, .06, (0, 10.7, 3.9), mat('ffd98a', emit=2.6), (math.pi / 2, 0, 0), n=48, bevel=0); [box((.07, .1, 3.4), (0, 10.6, 3.9), GOLD(), (0, k * math.pi / 6, 0)) for k in range(6)]; lathe([(1.6, 0), (1.85, .1), (1.85, -.1), (1.6, 0)], (0, 10.6, 3.9), GOLD(), (math.pi / 2, 0, 0), 48)
    anvil((0, 3.2, .9), .9); sword((0, 3.1, 4.25), (math.pi, 0, 0), 1.25, GOLD()); light('SPOT', (0, 2, 8), 1300, 'ffe8b0', .2, (0, 3.2, 2), .4, .8); light('POINT', (0, 2.4, 3.2), 90, 'ffd98a', .3); [ball(.022, (R.gauss(0, .6), 3 + R.gauss(0, .4), 2.0 + R.random() * 3), mat('ffd97a', emit=20), sub=1) for _ in range(70)]; light('AREA', (0, -3, 5), 180, '9ab0ff', 3, (0, 3, 1)); render('mastery')

@scene
def hideout():
    """a quiet room: a fire, a chair, a chest and a window, with the middle left clear for the character"""
    stage(.55, '2a3050', .3, 5, ((0, -8, 2.8), (0, 3, 1.5)), 31); wl = mat('5c4030', .95, 0, .18, 1.2, bump=.15); room(12.5, 6.4, 5, wl, wood('5e4129', .85), beams=False); box((12.5, .24, .3), (0, 6.28, 4.6), wood(DARKWOOD)); box((12.5, .1, .9), (0, 6.36, .45), wood('4a3022'))
    st = STONE('6e605a'); box((3.7, .9, 5), (0, 6.1, 2.5), st, bevel=.03); box((2.1, 1.1, 1.75), (0, 5.95, .9), mat('140d0b', 1), bevel=.35); [box((.42, .5, 2.0), (a * 1.3, 5.6, 1.0), STONE('8a7a70'), bevel=.05) for a in (-1, 1)]; box((3.1, .5, .42), (0, 5.6, 2.1), STONE('8a7a70'), bevel=.05); box((3.7, .7, .16), (0, 5.5, 2.45), wood('5a3a24'), bevel=.03); box((3.4, 1.3, .16), (0, 5.4, .08), STONE('5a4e4c'), bevel=.03)
    fire((-.2, 5.2, .26), .95, 300); fire((.3, 5.3, .26), .8, 150); [log((x, 5.2, .32), 1, .11, wood('4a3020'), (math.pi / 2, 0, z)) for x, z in ((-.25, .5), (.25, -.5))]; [candle((x, 5.4, 2.53), h, 10) for x, h in ((-1.4, .34), (-1.15, .22), (1.35, .28))]
    vs = [(2.7 * math.cos(q), 2.0 + 1.75 * math.sin(q), .012) for q in [k / 60 * math.tau for k in range(60)]]; mesh(vs, [tuple(range(60))], (0, 0, 0), mat('6a2a30', .95, 0, .2, 5)); mesh([(x * .86, 2 + (y - 2) * .86, .02) for x, y, _ in vs], [tuple(range(60))], (0, 0, 0), mat('8a4038', .95, 0, .2, 6))
    def chair(c): m = mat(c, .85, 0, .2, 4, sheen=.6); box((1.1, 1.0, .5), (0, 0, .4), m, bevel=.12); box((1.1, .3, 1.5), (0, .45, .95), m, (.1, 0, 0), .14); [box((.26, 1.0, .75), (a * .55, 0, .55), m, bevel=.11) for a in (-1, 1)]
    group(lambda: chair('3a5a4a'), (3.5, 3.9, 0), (0, 0, math.pi - 2.5), 1.2); group(lambda: chest(False), (-4.3, 4.7, 0), (0, 0, .25), 1.25); window(-3.9, 6.26, 2.9, 1.7, 1.7, '7a98ff', 1.4, 190); lantern((4.3, 4.6, 3.3), 110, 1.1, chain=1.6); light('AREA', (0, -3.5, 5), 190, 'ffe0c0', 3, (0, 3, 1)); render('hideout')
def chest(open_=True, w='7a4e2a', gems=True):
    b = BRASS(); box((1.3, .8, .6), (0, 0, .3), wood(w)); [box((.1, .84, .64), (x, 0, .31), b) for x in (-.5, .5)]; box((1.34, .84, .07), (0, 0, .6), b); box((.22, .06, .26), (0, -.42, .5), GOLD())
    def lid():
        vs = [(x, -.4 * math.cos(a), .4 * math.sin(a)) for x in (-.65, .65) for a in (math.pi * k / 10 for k in range(11))]; mesh(vs, [(k, k + 1, k + 12, k + 11) for k in range(10)] + [tuple(range(11)), tuple(range(21, 10, -1))], (0, -.4 if open_ else 0, 0), wood(w), solid=.05)
        for x in (-.5, .5): vs = [(x + d, -.42 * math.cos(a), .42 * math.sin(a)) for d in (-.05, .05) for a in (math.pi * k / 10 for k in range(11))]; mesh(vs, [(k, k + 1, k + 12, k + 11) for k in range(10)], (0, -.4 if open_ else 0, 0), b, solid=.03)
    group(lid, (0, .4 if open_ else 0, .62), (-1.75, 0, 0) if open_ else (0, 0, 0))
    if open_:
        coins((0, 0, .5), .42, 150, .7); light('POINT', (0, -.1, 1.15), 40, 'ffd070', .2)
        if gems: [bigcut((R.uniform(-.4, .4), R.uniform(-.25, .1), .86 + R.random() * .08), R.choice(['ff3a4a', '3a8aff', '35e07a', 'b05aff']), .085) for _ in range(7)]; sword((.3, .1, .75), (.2, -.5, 0), .55, GOLD())

@scene
def vault():
    stage(.65, '1e2238', .25, 5, ((0, -7.4, 2.6), (0, 3, 1.55)), 32); room(12, 6, 5, STONE('4e4a54'), STONE('4a4650'), False, False)
    # a round iron vault door at the back
    st = mat('6a707c', .36, .9, .35, 3); cyl(1.75, .4, (0, 5.85, 2.3), st, (math.pi / 2, 0, 0), n=48, bevel=.05); cyl(1.45, .5, (0, 5.8, 2.3), mat('8a909c', .32, .9, .35, 3), (math.pi / 2, 0, 0), n=48, bevel=.05); [ball(.09, (1.6 * math.cos(q), 5.6, 2.3 + 1.6 * math.sin(q)), BRASS()) for q in (math.tau * i / 16 for i in range(16))]; [box((.09, .1, 1.7), (0, 5.42, 2.3), BRASS(), (0, q * math.pi / 3, 0)) for q in range(3)]; cyl(.28, .3, (0, 5.45, 2.3), GOLD(), (math.pi / 2, 0, 0)); [ball(.1, (.85 * math.cos(q), 5.42, 2.3 + .85 * math.sin(q)), GOLD()) for q in (math.pi / 6 + math.tau * i / 6 for i in range(6))]
    group(lambda: chest(True), (0, 2.6, 0), (0, 0, 0), 1.75); group(lambda: chest(True, '5a3420'), (-3.2, 3.4, 0), (0, 0, .35), 1.2); group(lambda: chest(False, '6a3a24'), (3.2, 3.6, 0), (0, 0, -.35), 1.25); group(lambda: chest(False, '5a3420'), (3.25, 3.7, 1.3), (0, 0, -.2), .95)
    for x, y, r in ((-1.7, 1.6, .7), (1.8, 1.5, .75), (-4.4, 1.7, .6), (4.4, 1.7, .5), (0, 1.0, .4)): coins((x, y, 0), r, int(260 * r), .55)
    [sack((x, y, 0), z) for x, y, z in ((-4.9, 3, .6), (-4.3, 4.2, .5), (4.9, 2.8, .55))]; armour_stand((-2.6, 5, 0), GOLD(), IRON(), 1.05); armour_stand((2.6, 5, 0), mat('8d949c', .3, .9, .3, 5), s=1.05, cloth='7a2030'); [(cyl(.05, 1.3, (a * 5.2, 5, .65), IRON()), lathe([(.05, 0), (.3, .2), (.34, .3), (.1, .26)], (a * 5.2, 5, 1.3), GOLD()), fire((a * 5.2, 5, 1.5), .55, 130)) for a in (-1, 1)]; lathe([(0, 0), (.14, 0), (.06, .06), (.05, .2), (.2, .34), (.22, .5), (.2, .5), (0, .34)], (1.95, 1.35, .3), GOLD(), (.5, .4, 0)); light('SPOT', (0, -2, 5.4), 700, 'ffe6b8', .3, (0, 3, .8), .75); light('AREA', (0, -3.5, 5), 120, 'b8c8ff', 3, (0, 3, 1)); render('vault')

@scene
def guildvault():
    stage(.65, '2a2440', .3, 6, ((0, -8, 2.8), (0, 3, 1.8)), 31); room(13, 7, 5.6, STONE('56505a'), STONE('504a52'), True, False)
    for x, c in ((-4.4, '2a4a8a'), (-2.2, '8a2430'), (0, '2f6a4a'), (2.2, '8a2430'), (4.4, '2a4a8a')): mesh([(-.75, 0, 0), (.75, 0, 0), (.75, 0, -2.5), (0, 0, -3.0), (-.75, 0, -2.5)], [(0, 1, 2, 3, 4)], (x, 6.6, 5.1), mat(c, .9, 0, .2, 3, sheen=.5), solid=.04); cyl(.04, 1.8, (x, 6.6, 5.12), GOLD(), (0, math.pi / 2, 0)); flat([(math.sin(k * math.pi / 5) * (.42 if k % 2 == 0 else .18), math.cos(k * math.pi / 5) * (.42 if k % 2 == 0 else .18)) for k in range(10)], (x, 6.52, 3.8), GOLD(), thick=.04)
    # the long shared table, five chests along it
    table(-4.6, 4.6, 3.0, .85, 1.6); [group(lambda c=c, o=o: chest(o, c), (x, 3.0, .85), (0, 0, r), .98) for x, c, o, r in ((-3.4, '6a3420', False, .2), (-1.7, '4a3a5a', False, .08), (0, '7a4e2a', True, 0), (1.7, '3a4a3a', False, -.08), (3.4, '5a2a2a', False, -.2))]; [candle((x, 2.6, .85), .25, 16) for x in (-2.55, -.85, .85, 2.55)]
    [(armour_stand((a * 5.5, 5, 0), mat('8d949c', .3, .9, .3, 5), s=1.2, cloth='2a4a8a'), barrel((a * 5.6, 2.2, 0), 1)) for a in (-1, 1)]; [coins((x, 1.9, 0), .5, 100, .5) for x in (-3.4, 3.2)]; crate((-1.7, 1.6, 0), .7, .3); crate((1.6, 1.7, 0), .6, -.2); [lantern((x, 3.4, 4.3), 110) for x in (-3.2, 0, 3.2)]; light('AREA', (0, -3.5, 5.5), 240, 'ffe8cc', 3, (0, 3, 1)); render('guildvault')

@scene
def armoury():
    stage(.6, '262a44', .3, 5, ((0, -7.6, 2.5), (0, 3, 1.75)), 31); room(13, 6, 5, STONE('46444e'), wood('5a3d28'), True, True)
    for a in (-1, 1):
        box((3.4, .1, 2.4), (a * 3.9, 5.8, 2.7), wood('5a3a26')); [sword((a * 3.9 - 1.2 + i * .5, 5.65, 1.75), (0, 0, 0), .95) for i in range(2)]; axe((a * 3.9 + .1, 5.65, 1.75), (0, 0, 0), 1.05); shield((a * 3.9 + 1.0, 5.65, 2.8), ('8a2a2a', '2a4a7a')[a > 0], s=.85); armour_stand((a * 2.5, 4.2, 0), mat('8d949c', .3, .9, .3, 5) if a < 0 else mat('b88a45', .32, .9, .3, 5), IRON() if a > 0 else None, 1.15, cloth=('7a2030', '22405a')[a > 0]); fire((a * 5.7, 3.4, 1.4), .5, 110); cyl(.05, 1.3, (a * 5.7, 3.4, .65), IRON()); lathe([(.05, 0), (.3, .2), (.34, .3), (.1, .26)], (a * 5.7, 3.4, 1.2), GOLD()); bow((a * 5.65, 5.6, 2.8), (0, 0, 0), .95)
    mesh([(-1.5, 0, 0), (1.5, 0, 0), (1.5, 0, -3.3), (0, 0, -3.9), (-1.5, 0, -3.3)], [(0, 1, 2, 3, 4)], (0, 5.6, 4.7), mat('6a2030', .9, 0, .25, 2, sheen=.5), solid=.04); cyl(.05, 3.4, (0, 5.6, 4.72), GOLD(), (0, math.pi / 2, 0)); flat([(math.sin(k * math.pi / 8) * (.95 if k % 2 == 0 else .4), math.cos(k * math.pi / 8) * (.95 if k % 2 == 0 else .4)) for k in range(16)], (0, 5.5, 2.9), GOLD(), thick=.04); light('SPOT', (0, 1, 5), 200, 'ffe6c0', .3, (0, 5.6, 2.8), .8); cyl(1.4, .22, (0, 3.2, .11), STONE('5a5866'), n=40); cyl(1.42, .05, (0, 3.2, .16), GOLD(), n=40, bevel=0); light('SPOT', (0, -.5, 6), 800, 'fff0d0', .3, (0, 3.2, 0), .5, .7); light('AREA', (0, -3.5, 5), 330, 'ffe8d0', 3, (0, 3, 1)); render('armoury')

@scene
def codex():
    stage(.6, '2a2a4a', .3, 5, ((0, -7.2, 2.7), (0, 3, 1.75)), 32); room(12, 6, 5.4, wood('4a3022', .9), wood('5e3f27'))
    for a in (-1, 1):
        for z in (.4, 1.2, 2.0, 2.8, 3.6, 4.3): shelf(*((-5.6, -1.4) if a < 0 else (1.4, 5.6)), 5.6, z); books(*((-5.5, -1.5) if a < 0 else (1.5, 5.5)), 5.55, z + .03, .55, .34)
    window(0, 5.9, 2.9, 1.9, 2.8, '9ab8ff', 1.6, 420); group(lambda: (cyl(.5, .1, (0, 0, .05), wood(DARKWOOD)), cyl(.12, .95, (0, 0, .5), wood('6a4528')), box((1.35, .95, .08), (0, 0, 1.08), wood('6a4528'), (.35, 0, 0))), (0, 2.5, 0), (0, 0, 0), 1.15)
    def page(a): vs = [(a * t * .62, y, .16 * math.sin(t * math.pi) ** .7 * (1 - t * .3) + .03) for t in [k / 8 for k in range(9)] for y in (-.42, .42)]; return mesh(vs, [(2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1) for k in range(8)], (0, 0, 0), mat('eadcb4', .95, 0, .12, 5), smooth=True, solid=.05)
    group(lambda: (box((1.36, .94, .05), (0, 0, 0), mat('5a1f24', .7)), page(1), page(-1), [box((.4, .015, .004), (a * .32, -.28 + i * .09, .165 - i * .0), mat('5a4632'), bevel=0) for a in (-1, 1) for i in range(7)]), (0, 2.42, 1.33), (.35, 0, 0), 1.15); light('POINT', (0, 1.9, 2.3), 90, 'ffd890', .3); [ball(.02, (R.gauss(0, .5), 2.3 + R.gauss(0, .2), 1.6 + R.random() * 1.6), mat('ffd97a', emit=18), sub=1) for _ in range(46)]
    table(-4.6, -2.2, 2.4, .95, 1.1); [books(-4.4 + i * .8, -4.0 + i * .8, 2.4, .95, .32) for i in range(2)]; candle((-2.6, 2.2, .95), .35, 30); ball(.4, (3.4, 2.4, 1.6), mat('4a7a9a', .4, 0, .75, 1.6)); table(2.6, 4.4, 2.4, .95, 1.1); cyl(.2, .1, (3.4, 2.4, 1.0), BRASS()); cyl(.04, .3, (3.4, 2.4, 1.12), BRASS()); lantern((-1.9, 3, 4.2), 100); lantern((1.9, 3, 4.2), 100); light('AREA', (0, -3.5, 5), 190, 'ffe0c0', 3, (0, 3, 1)); render('codex')

@scene
def portal():
    stage(.55, '2a1e4a', .4, 5, ((0, -8, 2.5), (0, 4, 2.15)), 31, top=[(.1, '3a2460'), (.5, '0c0a24')]); stars(200, 80, 60, 40, 2, .16); st = STONE('56526a'); [box((.98, .98, .12), (-9 + i, -6 + j, -.06 - .0 * i), STONE('4e4a62'), (0, 0, 0), .04) for i in range(19) for j in range(17) if R.random() < .97]
    for k, (r, z) in enumerate(((2.9, .14), (2.35, .4))): cyl(r, .28, (0, 4, z), st, n=10, smooth=False, bevel=.03)
    n = 15; [box((.72, .7, .62), (2.0 * math.cos(q), 4.2, 2.75 + 2.0 * math.sin(q)), st, (0, -q, 0), .05) for q in (math.tau * i / n for i in range(n))]; [box((.16, .06, .3), (2.0 * math.cos(q), 3.82, 2.75 + 2.0 * math.sin(q)), mat('6ad0ff', emit=6), (0, -q + math.pi / 2, 0), 0) for q in (math.tau * i / n for i in range(n))]
    vs, fs = [(0, .35, 0)], []; H, K = 18, 90
    for h in range(1, H + 1):
        for k in range(K): q = math.tau * k / K; r = 1.68 * h / H; vs.append((r * math.cos(q), .35 * (1 - (h / H) ** .6) + .05 * math.sin(q * 3 + h * .7), r * math.sin(q)))
    fs += [(0, 1 + k, 1 + (k + 1) % K) for k in range(K)] + [(1 + (h - 1) * K + k, 1 + h * K + k, 1 + h * K + (k + 1) % K, 1 + (h - 1) * K + (k + 1) % K) for h in range(1, H) for k in range(K)]; o = mesh(vs, fs, (0, 4.25, 2.75), mat('ffffff'), smooth=True)
    m = bpy.data.materials.new('pt'); m.use_nodes = True; N = m.node_tree.nodes; l = m.node_tree.links; tc = N.new('ShaderNodeTexCoord'); w = N.new('ShaderNodeTexWave'); w.wave_type = 'RINGS'; w.rings_direction = 'Y'; w.inputs['Scale'].default_value = .9; w.inputs['Distortion'].default_value = 9; w.inputs['Detail'].default_value = 5; w.inputs['Detail Scale'].default_value = 1.1; cr = N.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = rgb('3a1a9a'); cr.color_ramp.elements[1].color = rgb('8ae6ff'); q = cr.color_ramp.elements.new(.55); q.color = rgb('6a3aff'); l.new(tc.outputs['Object'], w.inputs['Vector']); l.new(w.outputs[0], cr.inputs[0]); p = N['Principled BSDF']; p.inputs['Base Color'].default_value = (0, 0, 0, 1); l.new(cr.outputs[0], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = 1.6; o.data.materials.clear(); o.data.materials.append(m)
    light('POINT', (0, 2.6, 2.7), 420, '7a8aff', .8); light('AREA', (0, -3, 5), 130, 'c0b0ff', 3, (0, 4, 1))
    for a in (-1, 1): crystal((a * 3.9, 3.6, 0), '7a5aff', 2.1, .5, 7); light('POINT', (a * 3.6, 2.6, 1), 120, '8a6aff', .3); cyl(.5, .4, (a * 5.6, 5, .2), st, n=8); cyl(.4, (4.6, 2.9)[a > 0], (a * 5.6, 5, (4.6, 2.9)[a > 0] / 2), st, n=12, smooth=False); [ball(R.uniform(.18, .4), (a * R.uniform(3, 7), R.uniform(3, 9), R.uniform(3.4, 6.5)), st, rough=.35, sub=2) for _ in range(9)]; candle((a * 1.75, 1.8, 0), .3, 20); candle((a * 2.05, 1.65, 0), .18, 12)
    [ball(.03, (R.gauss(0, 1.3), 3.4 + R.gauss(0, .5), 2.7 + R.gauss(0, 1.2)), mat('9ae0ff', emit=16), sub=1) for _ in range(70)]; group(lambda: (box((1.1, .7, .7), (0, 0, .35), st), mesh([(-.4, -.25, .72), (.4, -.25, .72), (.4, .25, .72), (-.4, .25, .72)], [(0, 1, 2, 3)], (0, 0, 0), mat('dcc89c', .95, 0, .3, 5), solid=.02)), (0, 1.2, 0), (0, 0, 0), .9); render('portal')

def tallgem(loc, c, s=1):
    """a cut stone standing on its point, the same shape as the skill gems"""
    n = 6; rows = [(0, .02), (.5, .46), (1.25, .46), (1.62, .24)]; m = mat(c, .1, 0, 0, 1, bump=0, glass=.35); vs = [(r * math.cos(math.tau * k / n), r * math.sin(math.tau * k / n), z) for z, r in rows for k in range(n)]
    fs = [(a * n + k, a * n + (k + 1) % n, (a + 1) * n + (k + 1) % n, (a + 1) * n + k) for a in range(3) for k in range(n)] + [tuple(range(18, 24))]
    group(lambda: (mesh(vs, fs, (0, 0, 0), m), mesh([(x * .55, y * .55, .25 + z * .7) for x, y, z in vs], fs, (0, 0, 0), mat(c, emit=.9))), loc, (0, 0, .26), s); light('POINT', (loc[0], loc[1] - .9, loc[2] + .8 * s), 70, c, .4)

@scene
def shrine():
    """an old chapel wall with a niche for each kind of gem"""
    stage(.55, '20243a', .35, 5, ((0, -7.4, 2.5), (0, 4, 1.75)), 31); wall = '5a5c70'; st = STONE('7a7a8c'); [box((.98, .98, .1), (-8 + i, -5 + j, -.05 + R.uniform(-.01, .01)), STONE('4a4a5c'), bevel=.03) for i in range(17) for j in range(12)]
    box((18, .3, 8), (0, 6.6, 4), mat('2a2a3a', .95), bevel=0)
    m = STONE(wall); z = 0; k = 0
    niches = ((0, .95, 2.75), (-3.3, .8, 2.3), (3.3, .8, 2.3))
    while z < 6.4:
        x = -8.4 - (.5 if k % 2 else 0)
        while x < 8.4:
            cx, cz = x + .5, z + .22
            if not any(abs(cx - nx) < r + .28 and .6 < cz < h + math.sqrt(max(0, (r + .28) ** 2 - (cx - nx) ** 2)) for nx, r, h in niches): box((.97, .6 + R.uniform(-.06, .06), .42), (cx, 5.6, cz), m, bevel=.04)
            x += 1
        z += .44; k += 1
    for (nx, r, h), c, s in zip(niches, ('ff3040', '30d060', '3a80ff'), (1.15, .95, .95)):
        cyl(r + .3, .1, (nx, 6.42, h), mat('2a2a3a', .95), (math.pi / 2, 0, 0)); box((2 * r + .5, .7, .24), (nx, 5.35, .72), st, bevel=.04); box((.62 * r, .5, .34), (nx, 5.4, 1.0), st, bevel=.05); tallgem((nx, 5.3, 1.16), c, s)
        [box((.26, .5, .4), (nx + a * (r + .14), 5.3, .84 + .2 + q * .42), st, bevel=.04) for a in (-1, 1) for q in range(int((h - .84) / .42))]; [box((.3, .5, .36), (nx + (r + .16) * math.cos(q), 5.3, h + (r + .16) * math.sin(q)), st, (0, -q, 0), .04) for q in [math.pi * u / 10 for u in range(11)]]
    for x in (-1.72, 1.72, -5.2, 5.2): cyl(.27, 5, (x, 4.9, 2.6), st, n=10, smooth=False); [cyl(.38, .26, (x, 4.9, z), st, n=10, smooth=False, bevel=.03) for z in (.14, 5.0)]
    box((14, 1.5, .2), (0, 4.6, .06), st, bevel=.04); box((13, 1.2, .2), (0, 4.8, .24), st, bevel=.04)
    [candle((x + d, 4.35 + R.uniform(-.2, .2), .34), h, 13, .07) for x in (-1.75, 1.75, -4.9, 4.9) for d, h in ((-.3, .3), (0, .5), (.28, .22))]; leaves([((x + R.uniform(-.3, .3), 5.2, z), .22) for x, z0 in ((-6.1, 5.6), (6.2, 5.4), (-.1, 5.8)) for z in np_range(z0 - 1.5, z0, .16)], .13, ['4a6a48', '5f7f52', '38563e'], 900)
    light('SPOT', (0, -1, 7), 520, 'ffe0b8', .5, (0, 5.4, 1.6), 1.1, .8); light('AREA', (0, -4, 5), 150, 'a8b8ff', 4, (0, 4, 1)); render('shrine')

@scene
def observatory():
    reset(2000, 1120, .5, 170, paint=4, seed=8); world('3a2a6a', .6, [(.05, '2c2a6e'), (.3, '10143e'), (.8, '050820')]); camera((0, -10, 2.4), (0, 20, 10.4), 22)
    stars(620, 300, 330, 260, 8, .9); m = bpy.data.objects
    for x, z, w, h, c, a, sd in ((-60, 130, 330, 120, '6a4ad8', .42, 3), (60, 170, 330, 120, 'c04a9a', .34, 9), (-10, 110, 380, 90, '3a7ad8', .4, 15), (110, 90, 260, 90, '4a5ae0', .3, 21)): cloud((x, 280 + sd * 2, z), w, h, c, a * 1.5, sd, 2.3, .75, .42)
    mountain((-60, 130, -6), 62, 22, mat('141832', .95), None, 120, 3); mountain((55, 140, -6), 70, 26, mat('141832', .95), None, 120, 8); ground((120, 60), mat('1c2440', .95, 0, .4, .3), .8, .1, 100, (0, 26, -1.2)); [pine((x, y, -.8), h, 0, '142038') for x, y, h in ((-15, 12, 7), (-12.6, 14, 5.6), (-18, 16, 8), (15, 14, 7), (17.4, 12, 8.4), (12.6, 17, 6))]
    # a brass telescope on its stand, left; dome, right
    b = BRASS(); d = V((.42, .3, .86)).normalized(); r = d.to_track_quat('Z', 'Y').to_euler(); o = V((-5.4, 1.4, 1.6)); [cyl(q, l, o + d * k, b if i % 2 == 0 else mat('3a2436', .5, 0, .2), r, r2=q2) for i, (q, q2, l, k) in enumerate(((.2, .2, .5, -1.1), (.26, .3, 1.5, -.2), (.35, .35, .16, .6), (.32, .38, 1.5, 1.4), (.44, .44, .2, 2.2)))]; [cyl(.06, 2.6, (-5.4 + .55 * math.cos(q), 1.4 + .55 * math.sin(q), .35), wood(WOOD), (.42 * math.sin(q), -.42 * math.cos(q), 0)) for q in (.6, 2.7, 4.8)]; ball(.2, o, b)
    st = mat('4a4e74', .9, 0, .25, 1); cyl(2.6, 2.6, (7.4, 7, .6), st, n=36, bevel=0); lathe([(2.75, 0), (2.7, .5), (2.4, 1.3), (1.75, 2.05), (.9, 2.5), (0, 2.62)], (7.4, 7, 1.9), mat('6a7098', .4, .6, .25, 2)); cyl(2.8, .16, (7.4, 7, 1.9), b, n=36); box((.9, .1, 2.7), (6.5, 4.75, 3.0), mat('ffc86a', emit=1.6), (-.62, 0, .3), 0); [box((.4, .1, .7), (7.4 + 2.55 * math.sin(q), 7 - 2.55 * math.cos(q), .8), mat('ffb85a', emit=4), (0, 0, q), 0) for q in (-.75, 0, .75)]; light('POINT', (6.6, 3.4, 2), 90, 'ffb85a', .3); lantern((-4.0, .8, .5), 60, 1, chain=0); light('AREA', (0, -8, 6), 120, '8a9aff', 4, (0, 4, 0)); render('observatory')
# ---- the dig sites, after the Giant's Cairn (which is the archaeology scene) ----
@scene
def dig_cutting():
    stage(.55, 'f0c89a', .8, 11, ((0, -8.6, 3.0), (0, 4, 1.7)), 31, top=[(.07, 'f4d09a'), (.4, '6a9ac0')]); light('SUN', (14, 2, 13), 5, 'ffd49a', .02, (0, 3, 0)); so = mat('b0803f', .97, 0, .3, 1, bump=.5)
    ground((60, 50), so, .25, .2, 160, (0, 16, 0))
    for k in range(6): st = STONE(('b08a56', '9a7444', 'c09a62')[k % 3]); [box((2.4, 1.6, .95), (-13 + i * 2.35 + R.uniform(-.1, .1), 6.4 + k * 1.15 + R.uniform(-.2, .2), .4 + k * .92), st, (0, 0, R.uniform(-.04, .04)), .06) for i in range(12)]
    def tripod(): [cyl(.05, 2.5, (.5 * math.cos(q), .5 * math.sin(q), 1.1), wood(WOOD), (.4 * math.sin(q), -.4 * math.cos(q), 0)) for q in (.5, 2.6, 4.7)]; cyl(.2, .2, (0, 0, 2.2), BRASS()); cyl(.16, .95, (0, 0, 2.5), BRASS(), (math.pi / 2 - .12, 0, .5), r2=.21); ball(.13, (0, 0, 2.3), GOLD())
    group(tripod, (0, 2.2, 0), (0, 0, .2), 1.12)
    for i, x in enumerate((-4.4, -2.6, 2.7, 4.5)): box((.09, .09, 1.5), (x, 2.4 + (i % 2) * .5, .7), wood(PALE)); flat([(0, 0), (.6, -.15), (0, -.34)], (x, 2.4 + (i % 2) * .5, 1.45), mat('c0392b', .8), thick=.02)
    rope([(-4.4, 2.4, 1.0), (-3.5, 2.6, .9), (-2.6, 2.9, 1.0)], .018, mat('f0e8d0')); rope([(2.7, 2.4, 1.0), (3.6, 2.6, .9), (4.5, 2.9, 1.0)], .018, mat('f0e8d0')); crate((-5.3, 1.6, 0), .8, .3); crate((5.8, 1.7, 0), .85, -.3); barrel((-6.4, 2.4, 0), .9)
    table(3.0, 5.0, 1.1, .8, .9); box((1.3, .7, .02), (4, 1.05, .82), mat('e8dab2', .95), (0, 0, .1)); mountain((-26, 60, -3), 34, 15, mat('a87a50', .95), None, 90, 5); render('dig_cutting')

@scene
def dig_barrow():
    stage(.5, '9ab8d8', .55, 6, ((0, -8.6, 2.5), (0, 4, 1.8)), 31, top=[(.08, 'b8c8e8'), (.4, '3a5a90')]); light('SUN', (-12, -2, 9), 2.6, 'cfe0ff', .05, (0, 3, 0)); sn = mat('e6eefa', .85, 0, .08, 1)
    ground((60, 50), sn, .5, .2, 160, (0, 16, -.1)); ball(5.2, (0, 8.4, -.9), sn, (1.5, 1, .82), .06); st = STONE('6a7486')
    for a in (-1, 1): box((.75, .9, 2.7), (1.25 * a, 3.6, 1.3), st, (0, .04 * a, 0), .07); [box((.9 + R.random() * .3, .8, R.uniform(1.1, 1.9)), (a * (2.6 + i * 1.1), 3.9 + i * .5, .6), st, (0, R.uniform(-.1, .1), .1 * a), .08) for i in range(3)]
    box((3.7, 1.2, .72), (0, 3.6, 2.95), st, (0, .02, 0), .08); box((3.8, 1.25, .16), (0, 3.6, 3.38), sn, bevel=.07); box((1.8, .1, 2.6), (0, 4.3, 1.3), mat('2a7aff', emit=.8), bevel=0); light('POINT', (0, 2.9, 1.4), 170, '6ac0ff', .4)
    [box((.1, .06, .36), (x, 3.06, 2.96), mat('8ad8ff', emit=6), (0, r, 0), 0) for x, r in ((-1.1, .5), (-.8, -.4), (-.25, .3), (.1, 0), (.5, -.5), (.95, .4))]; [pine((x, y, -.2), h, 1) for x, y, h in ((-7.4, 6, 5), (-9.4, 9, 6.6), (7.6, 6.4, 5.2), (9.8, 9.6, 6.8), (-5.8, 9.8, 4.4), (12, 12, 7))]
    crystal((-3.4, 2.2, 0), '7ad0ff', 1.2, .5, 5); crystal((3.7, 2.3, 0), '7ad0ff', 1.0, .5, 5); lantern((-1.9, 2.5, .35), 60, 1, chain=0); lantern((2.0, 2.4, .35), 60, 1, chain=0); mountain((-24, 60, -3), 34, 20, mat('8a9ab8', .95), ('5a6a88', 'f0f6ff'), 110, 4); mountain((26, 70, -3), 38, 22, mat('8a9ab8', .95), ('5a6a88', 'f0f6ff'), 110, 9)
    [ball(R.uniform(.012, .03), (R.uniform(-6, 6), R.uniform(-3, 5), R.uniform(0, 5.4)), mat('ffffff', emit=1.6), sub=1) for _ in range(150)]; render('dig_barrow')

@scene
def dig_colossus():
    stage(.55, 'e89a6a', .6, 10, ((0, -8.8, 2.3), (0, 4, 2.0)), 30, top=[(.05, 'ffb070'), (.2, 'a0608a'), (.5, '38406e')]); light('SUN', (-14, 10, 6), 5, 'ffb27a', .03, (0, 3, 0)); light('AREA', (3, -7, 6), 420, 'ffcfa8', 4, (0, 4, 1)); gr = mat('6a6a3a', .97, 0, .45, .7, bump=.5); st = STONE('9a8e80')
    ground((60, 50), gr, .5, .2, 160, (0, 16, -.1))
    def head():
        ball(2.0, (0, 0, 0), st, (1, 1.05, 1.3), .02); box((.5, .8, 1.35), (0, -1.95, -.1), st, (.16, 0, 0), .16); box((2.6, .7, .42), (0, -1.72, .72), st, (.1, 0, 0), .15); box((1.25, .4, .16), (0, -1.86, -1.18), st, bevel=.06); box((1.2, .4, .16), (0, -1.8, -1.42), st, bevel=.06); ball(1.0, (0, -.9, -1.9), st, (1.15, .85, .6), .02)
        for a in (-1, 1): ball(.33, (.72 * a, -1.72, .28), mat('241c1c', 1), (1.2, .5, .7)); ball(.42, (2.0 * a, .1, 0), st, (.5, .8, 1.2)); box((.5, 1.6, .3), (1.3 * a, -.7, 1.7), GOLD(), (0, -.5 * a, 0), .08)
        lathe([(2.02, 1.2), (2.12, 1.5), (1.95, 1.8)], (0, .1, 0), GOLD())
    group(head, (-.2, 4.6, 1.5), (.1, -.62, .22), 1.05)
    for i in range(4): x = 4.1 + i * .62; h = (2.3, 2.9, 2.7, 2.0)[i]; cyl(.3, h * .6, (x, 3.6, h * .3 - .2), st, (.1, 0, 0)); cyl(.29, h * .5, (x, 3.35, h * .72 - .1), st, (.62, 0, 0), r2=.22); ball(.3, (x, 3.55, h * .55 - .15), st)
    ball(1.4, (5, 4, -.4), st, (1.05, .7, .7)); [box((1.4 + R.random(), 1.2, R.uniform(.5, 1.4)), (x, y, .2), st, (R.uniform(-.2, .2), R.uniform(-.3, .3), R.uniform(0, 2)), .09) for x, y in ((-5.4, 4.6), (-7, 6.4), (-4.2, 2.2), (7.8, 6), (2.6, 7.6), (-8.6, 4))]
    [rope([(x, y, 0), (x + .1, y, .2), (x + R.uniform(-.2, .2), y, R.uniform(.3, .6))], .02, mat('8a8a44', .95)) for x, y in ((R.uniform(-8, 8), R.uniform(-1, 4)) for _ in range(170))]
    group(lambda: [(cyl(.06, 4.4, (a * .32, 0, 2.2), wood(PALE)), [box((.68, .06, .06), (0, 0, .4 + i * .42), wood(PALE)) for i in range(9)] if a > 0 else 0) for a in (-1, 1)], (-2.9, 2.4, -.1), (-.3, .1, .2), .9); lantern((1.9, 1.7, .32), 70, 1, chain=0); mountain((-28, 70, -3), 34, 16, mat('6a4a5a', .95), None, 90, 5); mountain((22, 80, -3), 40, 18, mat('6a4a5a', .95), None, 90, 8); render('dig_colossus')

@scene
def dig_adit():
    stage(.6, '2a2838', .3, 5, ((0, -7.6, 2.5), (0, 4, 1.8)), 31); cave('8a6a4e'); st = STONE('a89680'); b = GOLD()
    for a in (-1, 1): box((1.1, 1.1, 3.4), (2.2 * a, 4, 1.7), st, bevel=.06); box((1.35, 1.3, .35), (2.2 * a, 4, 3.5), st, bevel=.05); box((1.35, 1.3, .4), (2.2 * a, 4, .2), st, bevel=.05); cyl(.42, .08, (2.2 * a, 3.42, 2.3), b, (math.pi / 2, 0, 0)); shield((2.2 * a, 3.35, 1.4), '7a1f24', s=.62); lantern((1.35 * a, 3.2, 2.5), 90)
    box((6, 1.4, .75), (0, 4, 4.05), st, bevel=.07); flat([(-2.4, 0), (2.4, 0), (0, 1.05)], (0, 4, 4.4), st, thick=1.2); cyl(.5, .12, (0, 3.2, 4.1), b, (math.pi / 2, 0, 0)); flat([(-.9, .1), (-.2, -.1), (0, .28), (.2, -.1), (.9, .1), (.55, .42), (.12, .3), (0, .5), (-.12, .3), (-.55, .42)], (0, 3.12, 4.0), b, thick=.08)
    box((3.3, .1, 3.4), (0, 9, 1.7), mat('1a1008', 1), bevel=0); light('POINT', (0, 6.8, 1.6), 260, 'ff9a3c', .4); [box((3.2, .3, .26), (0, 5 + i * 1.2, 3.2), wood(DARKWOOD)) for i in range(3)]
    [box((1.9, .24, .09), (0, -1.4 + i * .62, .05), wood(DARKWOOD)) for i in range(15)]; [box((.08, 10, .1), (.55 * a, 3, .15), IRON()) for a in (-1, 1)]
    def cart(): box((1.5, 1.2, .85), (0, 0, .85), IRON(), bevel=.05); [cyl(.24, .1, (.55 * a, c, .24), IRON(), (0, math.pi / 2, 0)) for a in (-1, 1) for c in (-.4, .4)]; [ball(R.uniform(.14, .27), (R.uniform(-.5, .5), R.uniform(-.4, .4), 1.32 + R.random() * .22), mat(R.choice(['d0a040', '7a6a5a', 'e0b860']), .4, .6, .3, 4), rough=.3, sub=2) for _ in range(26)]
    group(cart, (0, 2.2, .1), (0, 0, 0), .95); crate((-4.3, 2.2, 0), .8, .3); crate((-4.4, 2.3, .8), .6, -.1); barrel((4.3, 2.4, 0), .95); light('AREA', (0, -4, 5), 620, 'ffe4c0', 3, (0, 3, 1)); render('dig_adit')

@scene
def dig_heart():
    stage(.5, '2a4a7a', .4, 5, ((0, -7.6, 2.4), (0, 4, 1.9)), 31); cave('4a78a8'); ic = mat('8ac8f0', .15, 0, .3, 1.5, glass=.2)
    for a in (-1, 1): [cyl(R.uniform(.2, .42), h, (a * x, y, 5.4 - h / 2), ic, r2=.0, rot=(math.pi, 0, 0), n=7, smooth=False) for x, y, h in ((1.6, 5, 2.2), (2.6, 4, 1.6), (3.6, 5, 2.8), (4.7, 4, 1.9), (.7, 6, 1.4))]; crystal((a * 3.7, 3.4, 0), '7adcff', 2.2, .55, 8); light('POINT', (a * 3.3, 2.4, 1), 120, '6ac8ff', .3); crystal((a * 5.6, 4.6, 0), 'a0a8ff', 2.6, .4, 7)
    cyl(1.9, .3, (0, 3.8, .1), ic, n=9, smooth=False); cyl(1.1, .5, (0, 3.8, .4), ic, n=8, smooth=False)
    hr = mat('5ab8ff', emit=1.15)
    group(lambda: (ball(.62, (-.4, 0, .35), hr, (1, .8, 1)), ball(.62, (.4, 0, .35), hr, (1, .8, 1)), cyl(.98, 1.35, (0, 0, -.42), hr, r2=.0, rot=(math.pi, 0, 0), n=24)), (0, 3.7, 2.5), (0, .08, 0), 1.0); light('POINT', (0, 2.6, 2.5), 200, '8ad8ff', .6)
    for i in range(9): q = math.tau * i / 9; rope([(0, 3.8, 2.3), (1.4 * math.cos(q), 4.1, 2.4 + 1.2 * math.sin(q)), (3.4 * math.cos(q), 5, 2.4 + 3 * math.sin(q))], .035, mat('8adcff', emit=2))
    [ball(.025, (R.gauss(0, 2), 3 + R.gauss(0, .8), 2.4 + R.gauss(0, 1.2)), mat('d8f4ff', emit=14), sub=1) for _ in range(90)]; lantern((-1.9, 1.6, .32), 70, 1, chain=0); light('AREA', (0, -4, 5), 130, 'c0e0ff', 3, (0, 3, 1)); render('dig_heart')

@scene
def dig_reliquary():
    stage(.6, '241c30', .28, 5, ((0, -7.4, 2.6), (0, 4, 1.8)), 31); room(12, 6.4, 5.2, STONE('4a4256'), STONE('544a5a'), False, False); st = STONE('7a6a72'); g = GOLD()
    for a in (-1, 1): [(cyl(.36, 4.6, (a * x, y, 2.3), st, n=14, smooth=False), cyl(.5, .3, (a * x, y, .15), g), cyl(.5, .3, (a * x, y, 4.5), g)) for x, y in ((2.5, 5.2), (4.2, 3.6))]; [candle((a * (1.75 + i * .24), 2.0 + i * .1, 0), .2 + .12 * i, 18) for i in range(3)]
    for k in range(3): box((4.6 - k * .9, 2.6 - k * .5, .24), (0, 4, .12 + k * .24), st, bevel=.03)
    box((2.3, 1.15, .95), (0, 4, 1.2), st, bevel=.05); [box((2.4, 1.2, .1), (0, 4, z), g, bevel=.03) for z in (.8, 1.62)]; box((2.2, 1.05, .22), (.35, 4.05, 1.8), st, (0, .1, .16), .06); box((1.2, .6, .08), (0, 3.75, 1.68), mat('ffd070', emit=5), bevel=0); light('POINT', (0, 3.2, 2.2), 330, 'ffc860', .5)
    lathe([(0, 0), (.24, 0), (.08, .1), (.06, .34), (.3, .55), (.36, .95), (.31, .95), (.25, .6), (0, .5)], (0, 3.7, 2.25), g); [ball(.02, (R.gauss(0, .7), 3.6 + R.gauss(0, .3), 2.4 + R.random() * 2), mat('ffe08a', emit=18), sub=1) for _ in range(70)]
    cyl(1.35, .1, (0, 6.1, 3.3), g, (math.pi / 2, 0, 0), n=40); cyl(1.1, .12, (0, 6.05, 3.3), mat('2a2036', .6), (math.pi / 2, 0, 0), n=40); [cyl(.62, .16, (0, 6.0, 3.3), g, (math.pi / 2, 0, 0), n=n) for n in (3,)]; [box((.08, .1, .5), (1.2 * math.cos(q), 5.98, 3.3 + 1.2 * math.sin(q)), mat('ffd070', emit=4), (0, math.pi / 2 - q, 0), 0) for q in (math.tau * i / 9 for i in range(9))]
    coins((-3.1, 2.6, 0), .8, 160); coins((3.3, 2.5, 0), .7, 130); sword((3.3, 2.6, .2), (.2, .3, 0), .9); shield((-3.2, 2.9, .75), '3a2a6a', (-.3, .2, 0), .8); light('AREA', (0, -3.6, 5), 170, 'ffe0c0', 3, (0, 3, 1)); render('dig_reliquary')

# ---- the little pictures on map cards ----
def view(id, sky='6a7a9a', strength=.5, top=None, cam=((0, -9, 2.4), (0, 6, 2.2)), lens=34, exposure=.5, seed=3):
    def deco(f):
        def go(): reset(720, 460, exposure, 96, paint=4, seed=seed); world(sky, strength, top); camera(*cam, lens); f(); render(f'map_{id}')
        SCENES[f'map_{id}'] = go; return f
    return deco

def sun(col, e, loc=(-14, 20, 9)): light('SUN', loc, e, col, .03, (0, 4, 1))
def key(col='ffe8d0', e=1.4): light('SUN', (9, -20, 16), e, col, .3, (0, 4, 1))
def pillar(x, y, h, st, r=.42, broken=False): cyl(r * 1.45, .35, (x, y, .17), st, n=8, smooth=False); cyl(r, h, (x, y, h / 2), st, n=14, r2=r * .88, smooth=False); None if broken else cyl(r * 1.4, .35, (x, y, h), st, n=8, smooth=False)
def throne(loc, st, glow, s=1):
    def f():
        for i in range(4): box((4.6 - i * .8, 3.2 - i * .5, .3), (0, 0, .15 + i * .3), st, bevel=.04)
        box((1.5, 1.2, .8), (0, 0, 1.6), st); flat([(-.8, 0), (.8, 0), (.95, 2.4), (.55, 2.9), (.45, 3.7), (.15, 3), (0, 4.4), (-.15, 3), (-.45, 3.7), (-.55, 2.9), (-.95, 2.4)], (0, .6, 1.4), st, thick=.35); [box((.35, 1.2, 1), (.85 * a, -.05, 1.9), st) for a in (-1, 1)]; flat([(-.42, 0), (.42, 0), (.5, 1.6), (0, 2.2), (-.5, 1.6)], (0, .4, 1.95), mat(glow, emit=2.2), thick=.05)
    group(f, loc, scale=s)

@view('t1', 'c8b890', .7, [(.12, 'e0c890'), (.4, '8aa0a8')])
def _():
    sun('ffd8a0', 3); key(); ground((60, 60), mat('6a5a40', .5, 0, .4, .6), .35, .3, 140, (0, 18, 0)); water((60, 60), (0, 18, .06), '7a7458'); grass(1500, -9, 9, -2, 14, ['a09050', '7a7a3a'], 1.3)
    for x, y, h in ((-3.6, 5, 4.2), (3.9, 7, 5), (.4, 15, 5)): group(lambda: deadtree((0, 0, 0), h, 0, '3a2c20'), (x, y, 0))
    [cyl(.07, R.uniform(.8, 1.6), (-1.8 + i * .62, 2 + i * .9, .4), wood('5a4430'), (0, R.uniform(-.2, .2), 0)) for i in range(8)]; cloud((0, 20, 1.6), 40, 5, 'f0dcb0', .4)
@view('t2', '7a4030', .5, [(.12, 'e07838'), (.45, '3a2430')])
def _():
    sun('ff8a40', 3.4); key('ffc0a0', .8); ground((60, 60), mat('2a2422', .95, 0, .5, .6), .5, .2, 140, (0, 18, 0)); [group(lambda: deadtree((0, 0, 0), R.uniform(5, 8), 0, '181214'), (x, y, 0)) for x, y in ((-4, 4), (4.4, 5), (-1.8, 10), (2.4, 11), (-7, 9), (7.4, 10), (0, 17))]; fire((-2.3, 3.4, .05), .7, 160); fire((2.8, 6.5, .1), .9, 200); [ball(.03, (R.uniform(-5, 5), R.uniform(0, 8), R.uniform(.3, 6)), mat('ff9a40', emit=14), sub=1) for _ in range(90)]; cloud((0, 22, 3), 40, 8, 'c05a30', .4)
@view('t3', '5a8a7a', .5, [(.12, 'a0c8a0'), (.45, '34606a')])
def _():
    sun('e0ffc0', 2.6); key('d0ffe8', 1); water((60, 60), (0, 18, 0), '1a4a40'); [grass(1700, x0, x1, -3, 13, ['1c2a22', '34502c', '587a3a'], 3.2) for x0, x1 in ((-9, -1.5), (1.5, 9))]; [box((1.3, .3, .1), (.25 * math.sin(i), -4 + i * .4, .25), wood('6a5034')) for i in range(38)]; [cyl(.05, 1.5, (a * .7 + .25 * math.sin(i * 4), -3 + i * 1.6, .6), wood('4a3626')) for i in range(8) for a in (-1, 1)]; [lantern((.95, 1 + i * 4.6, 1.7), 90, .8, chain=0) for i in range(2)]; cloud((0, 14, 1.4), 26, 4, 'c0f0d0', .5)
@view('t4', '3a6a8a', .5, [(.12, '90c0d0'), (.45, '24506a')])
def _():
    sun('d0f0ff', 3); key('ffe8c8', 1.3); ground((60, 60), mat('b09a70', .95, 0, .3, .6), .3, .2, 120, (0, 18, -.1)); water((60, 40), (0, 26, .1), '1a5a6a'); w = wood('5a4028', .9)
    def hull():
        rows = []; [rows.append([(1.5 * math.sin(math.pi * min(1, .16 + k / 12)) ** .7 * math.cos(q), -4 + k * .75, 1.6 - 1.6 * math.sin(q)) for q in (math.pi * j / 12 for j in range(13))]) for k in range(12)]; vs = [p for r in rows for p in r]; mesh(vs, [(k * 13 + j, k * 13 + j + 1, (k + 1) * 13 + j + 1, (k + 1) * 13 + j) for k in range(11) for j in range(12) if not (4 < k < 8 and 2 < j < 5)], (0, 0, 0), w, solid=.12); [rope(r[:7] + [(x * 1.02, y, z) for x, y, z in r[7:]], .09, wood('3a2818')) for r in rows[::2]]; cyl(.14, 6, (0, 0, 3), w); cyl(.09, 3.4, (0, 0, 4.4), w, (0, math.pi / 2, .2)); flat([(-1.5, 0), (1.3, .1), (1.1, -1), (.5, -.8), (.1, -1.7), (-.5, -1.2), (-1.2, -1.9)], (0, -.1, 4.3), mat('c8b890', .95), thick=.03)
    group(hull, (0, 6, .1), (.1, .34, .9), 1.15); barrel((-3, 2.6, 0), .8, (1.4, 0, .5)); crate((3.2, 2.2, 0), .8, .4); [ball(R.uniform(.3, .9), (x, R.uniform(2, 9), 0), mat('4a5058', .9), rough=.4) for x in (-6, -4.8, 5, 6.2, 7)]
@view('t5', '3a4058', .45, [(.12, '707890'), (.45, '1c2034')])
def _():
    key('b0c0ff', 1.6); water((80, 60), (0, 24, 0), '16283a'); st = mat('4a4a58', .95, 0, .5, 1); [mountain((x, y, -.4), r, h, st, seed=x, sharp=.55, res=110) for x, y, r, h in ((-6.2, 7, 4.2, 6.5), (6.8, 9, 4.4, 7.5), (-9, 18, 5, 8))]; tower(5.2, 8.2, 3.6, .5, 2.2, STONE('6a6a78'), mat('3a2430')); b = mat('d8e4ff', emit=16); [rope(p, .035, b) for p in ([(-.8, 22, 13), (-.2, 22, 10), (-1.2, 22, 8), (-.3, 22, 5), (-1, 22, 2), (-.6, 22, .2)], [(-.6, 22, 8), (1, 22, 6.6), (1.4, 22, 4.6)])]; light('POINT', (0, 20, 9), 2600, 'a0c0ff', .4); [cloud((R.uniform(-8, 8), 24, 8 + i), 26, 6, '606880', .7, i, lit=.6) for i in range(3)]
@view('t6', '1a2030', .3, cam=((0, -7, 2.4), (0, 6, 1.9)))
def _():
    st = STONE('5a5e68'); room(9, 12, 5.4, STONE('444854'), STONE('4a4e58'), False, False); [pillar(a * 2.9, y, 4.8, st) for a in (-1, 1) for y in (1, 4.6, 8.2)]; [(box((1.3, 2.3, .8), (a * 1.45, 5.6, .4), st, bevel=.05), box((1.45, 2.45, .2), (a * 1.45 + .15, 5.6, .9), st, (0, 0, .12 * a), .05)) for a in (-1, 1)]; cyl(1.0, .1, (0, 11.8, 3), mat('6ac0a0', emit=3), (math.pi / 2, 0, 0)); light('POINT', (0, 9, 3), 500, '6affc0', .8); [candle((a * R.uniform(1.6, 2.4), 1.2 + i * .5, 0), .35, 26) for i in range(3) for a in (-1, 1)]; [ball(.2, (a * .7, 2.4, .2), mat('d8d0b8', .7), (1, 1.1, 1)) for a in (-1.6, 1.9)]; cloud((0, 7, .6), 9, 2, '80ffd0', .3)
@view('t7', '1a5a70', .35, cam=((0, -6, 2.2), (0, 5, 1.8)))
def _():
    cave('3a7a8a'); water((12, 9), (0, 5, .12), '0a5a6a'); [crystal((x, y, 0), c, s, .7, 7) for x, y, c, s in ((-3, 4, '3af0e0', 1.8), (3.2, 4.6, '5ac0ff', 2.1), (-1.8, 7, '8affd8', 1.3), (4, 2, '3af0e0', 1))]; light('POINT', (0, 5, 2.4), 420, '5af0ff', .8); light('AREA', (0, -4, 4), 160, 'c0f0ff', 3, (0, 4, 1)); [cyl(.3, h, (x, y, 4.6 - h / 2), mat('5a9aa8'), (math.pi, 0, 0), .01, n=9) for x, y, h in ((-1.6, 5, 1.6), (1.4, 6, 2.1), (.1, 7, 1.2), (2.6, 4, 1.3))]
@view('t8', '40304a', .4, cam=((0, -7, 2.4), (0, 6, 2.6)))
def _():
    st = STONE('c8b8a0'); room(10, 12, 7, STONE('8a7a72'), STONE('a89880'), False, False); [pillar(a * 3, y, 6, st, .5) for a in (-1, 1) for y in (1.5, 5, 8.5)]
    for a in (-1, 0, 1): h = 4.4 if a == 0 else 3.2; flat([(-.7, 0), (.7, 0), (.7, h * .72), (0, h), (-.7, h * .72)], (a * 1.9, 11.9, 1.7), mat(('ff6a4a', 'ffd86a', '5a9aff')[a + 1], emit=4), thick=.06); light('SPOT', (a * 1.9, 11, 5), 900, ('ff8a6a', 'ffe08a', '8ab8ff')[a + 1], .5, (a * 1.2, 2, 0), .6)
    [box((3.6 - i * .7, 2 - i * .3, .25), (0, 9, .12 + i * .25), st) for i in range(3)]; box((1.4, .7, .8), (0, 9, 1.1), GOLD()); [candle((a * 1.1, 8.6, .75), .5, 30) for a in (-1, 1)]; light('AREA', (0, -4, 6), 260, 'ffe8d0', 3, (0, 4, 1))
@view('t9', '141c3a', .35, [(.12, '5a4a9a'), (.45, '0c1028')], ((0, -11, 6.5), (0, 6, .6)), 34)
def _():
    m = mat('2a5a8a', .15, 0, .5, 1.2); w = mat('c8e8ff', .6, emit=.5); vs, fs = [], []; H, K = 60, 120
    for h in range(H + 1):
        for k in range(K): r = .4 + 13 * (h / H) ** 1.3; q = math.tau * k / K; vs.append((r * math.cos(q), 6 + r * math.sin(q), -3.4 * math.exp(-r / 2.4) + .28 * math.sin(q * 3 - math.log(r) * 6) * min(1, r / 3)))
    mesh(vs, [(h * K + k, h * K + (k + 1) % K, (h + 1) * K + (k + 1) % K, (h + 1) * K + k) for h in range(H) for k in range(K)], (0, 0, 0), m, smooth=True); [rope([(r * math.cos(q), 6 + r * math.sin(q), -3.4 * math.exp(-r / 2.4) + .3) for r, q in ((.6 + i * .5, s0 + 2 * math.log(.6 + i * .5)) for i in range(22))], .07, w) for s0 in (0, 1.05, 2.1, 3.15, 4.2, 5.25)]; light('POINT', (0, 6, .4), 700, '8a7aff', .6); key('a0b0ff', 1.8); [box((R.uniform(.3, .9), .2, .14), (6 * math.cos(q), 6 + 5 * math.sin(q), .3), wood('6a4a2c'), (0, .3, q)) for q in (.4, 1.3, 2.6, 3.6, 5.2)]; [cloud((x, 24, 6), 20, 7, '6a5aa0', .7, x) for x in (-8, 8)]
@view('t10', '3a2418', .35, cam=((0, -8, 2.6), (0, 6, 2.6)))
def _():
    st = STONE('5a4a48'); room(11, 13, 7, STONE('4a3634'), STONE('5a4440'), False, False); [(pillar(a * 3.3, y, 6.2, st, .5), cyl(.62, .2, (a * 3.3, y, 5), GOLD())) for a in (-1, 1) for y in (2, 5.6, 9.2)]; throne((0, 10.6, 0), GOLD(), 'c02a2a', 1.0); box((1.7, 16, .04), (0, 3, .02), mat('8a1a1e', .9, sheen=.5)); [fire((a * 2.4, 7.4, .9), .6, 160) for a in (-1, 1)]; [cyl(.35, .9, (a * 2.4, 7.4, .45), IRON()) for a in (-1, 1)]; light('AREA', (0, -4, 6), 240, 'ffd8b0', 3, (0, 5, 1)); coins((-2, 4.4, 0), .7, 140); coins((2.1, 3.8, 0), .6, 120)

def doomed(k, sky, glow, build):
    @view(f'd{k}', sky, .4, [(.12, glow), (.5, '14080c')])
    def _():
        gm = mat(glow, emit=5); ground((60, 60), mat('241a1e', .95, 0, .5, .5), .45, .25, 140, (0, 18, 0)); key('ffc0b0', .9); light('SUN', (-12, 22, 9), 3, glow, .04, (0, 4, 1)); [rope([(x + R.uniform(-.5, .5) * i, -2 + i * 2.2, .06) for i in range(9)], .06, gm) for x in (-3.4, -1, 1.6, 3.8)]; build(mat('2a2028', .95, 0, .4, 2), gm); [ball(.035, (R.uniform(-6, 6), R.uniform(0, 9), R.uniform(.2, 7)), gm, sub=1) for _ in range(80)]
def _gate(st, g): [(cyl(.7, 5, (a * 1.8, 7, 2.5), st, n=6, smooth=False), cyl(.75, 1.4, (a * 1.8, 7, 5.6), st, r2=0, n=6, smooth=False)) for a in (-1, 1)]; box((4.6, .9, .8), (0, 7, 4.5), st); box((2.3, .1, 4.1), (0, 7.2, 2.05), g, bevel=0); [deadtree((x, 6, 0), 5, 0) for x in (-5, 5.4)]
def _skull(st, g): b = mat('b8a890', .8, 0, .3, 3); ball(1.9, (0, 8, 2.9), b, (1, 1, 1.02), sub=5); box((1.8, 1.4, 1.1), (0, 7.1, 1.1), b, bevel=.25); [ball(.52, (a * .72, 6.35, 2.75), g, (1, .5, 1.1)) for a in (-1, 1)]; flat([(-.22, 0), (.22, 0), (0, .5)], (0, 6.15, 1.75), mat('180c0c'), thick=.2); [box((.2, .2, .45), (-.72 + i * .29, 6.38, .85), b, bevel=.05) for i in range(6)]; [cyl(.22, 3.4, (a * 1.9, 8, 5), b, (0, .7 * a, 0), .02, n=10) for a in (-1, 1)]
def _castle(st, g): mountain((0, 14, -.2), 9, 4.6, st, seed=4, sharp=.9); [spire(x, 13, z, r, h, st, mat('3a1418'), k=3.4) for x, z, r, h in ((0, 3.4, .85, 4), (-1.9, 2.8, .6, 2.6), (1.9, 2.8, .6, 3), (-3.6, 1.6, .5, 2), (3.7, 1.6, .5, 2.3))]; [deadtree((x, 4, 0), 4.4, 0) for x in (-4.2, 4.6)]
def _eye(st, g): group(lambda: _eye0(st, g), (0, 2, -.2), scale=.72)
def _eye0(st, g): cyl(.8, 7, (0, 9, 3.5), st, n=7, r2=.5, smooth=False); [rope([(a * .4, 9, 6.6), (a * 1.7, 9, 7.6), (a * .7, 9, 9.4)], .24, st) for a in (-1, 1)]; ball(.95, (0, 8.8, 8), g, (1.25, .5, .8)); ball(.4, (0, 8.35, 8), mat('0a0406', .2), (.35, .5, 1.5)); light('POINT', (0, 6, 8), 900, 'ff4a2a', .6); [pillar(x, y, h, st, .4, True) for x, y, h in ((-3.4, 5, 2.4), (3.6, 6, 3), (-5, 9, 3.6), (5.2, 10, 2))]
def _shatter(st, g): throne((0, 8, 0), st, 'ff3a4a', 1.15); [ball(R.uniform(.2, .6), (3.4 * math.cos(q) * R.uniform(.8, 1.4), 9, 4.4 + 2.8 * math.sin(q)), st, rough=.5, sub=2) for q in (math.tau * i / 16 for i in range(16))]; cyl(2.9, .05, (0, 11, 4.4), g, (math.pi / 2, 0, 0)); cyl(2.6, .1, (0, 10.9, 4.4), mat('12040a'), (math.pi / 2, 0, 0))
for _k, _s, _g, _b in ((1, '4a2030', 'ff6a3a', _gate), (2, '3a1a3a', 'ff3a7a', _skull), (3, '3a1420', 'e03030', _castle), (4, '40180c', 'ff8a1a', _eye), (5, '2a0c30', 'c83aff', _shatter)): doomed(_k, _s, _g, _b)

@view('vaults', '4a3010', .4, cam=((0, -7, 2.6), (0, 6, 2.2)))
def _():
    st = STONE('b08a4a'); room(10, 11, 6, STONE('7a5a30'), STONE('8a6a3a'), False, False); [pillar(a * 3.2, y, 5.4, GOLD(), .45) for a in (-1, 1) for y in (2, 6)]; cyl(2, .4, (0, 10.8, 2.7), GOLD(), (math.pi / 2, 0, 0), n=40); cyl(1.6, .5, (0, 10.7, 2.7), st, (math.pi / 2, 0, 0), n=40); [box((.22, .3, 1.5), (0, 10.4, 2.7), GOLD(), (0, q, 0)) for q in (0, math.pi / 3, -math.pi / 3)]; [coins((x, y, 0), r, 260, .9) for x, y, r in ((-2, 6, 1.1), (2.1, 5.6, 1.2), (0, 8, 1.4), (-1.5, 3.2, .7), (1.8, 2.8, .6))]; light('POINT', (0, 6, 4), 600, 'ffd070', 1); light('AREA', (0, -4, 5), 200, 'ffe8c0', 3, (0, 4, 1))
@view('trial', '241a2a', .35, cam=((0, -7, 3), (0, 6, 1.7)))
def _():
    st = STONE('6a5a5a'); room(11, 11, 5.6, STONE('4a3e42'), STONE('5a4c4c'), False, False); b = IRON(); [cyl(.06, 4.2, (-1.8 + i * .45, 9.6, 2.1), b) for i in range(9)]; [box((4.2, .12, .12), (0, 9.6, z), b) for z in (1, 2.6, 4)]; box((4, .1, 4), (0, 10.4, 2), mat('ff4a2a', emit=2), bevel=0); cyl(2.6, .12, (0, 5, .06), st, n=40); [rope([(2.2 * math.cos(q + d), 5 + 2.2 * math.sin(q + d), .16) for q in (math.tau * i / 5 * 2 for i in range(6))], .05, mat('ff3a2a', emit=6)) for d in (.3,)]; [(ball(.24, (x, y, .24), mat('d8ccb0', .7)), sword((x + .4, y, .1), (.1, .3, .4), .8)) for x, y in ((-3, 4), (3.1, 3.6), (-2.2, 7.4), (2.8, 7))]; [fire((a * 4, 7, 1.2), .7, 200) for a in (-1, 1)]; [cyl(.3, 1.2, (a * 4, 7, .6), IRON()) for a in (-1, 1)]; light('AREA', (0, -4, 5), 200, 'ffd0c0', 3, (0, 4, 1))
@view('olmec', '3a6a4a', .5, [(.12, 'f0c070'), (.45, '3a7a8a')])
def _():
    sun('ffd080', 3); key('ffe8c0', 1.6); ground((60, 60), mat('4a6a30', .95, 0, .4, .5), .4, .2, 120, (0, 18, 0)); st = STONE('a89a70'); [box((10 - i * 1.5, 7 - i * .9, 1), (0, 14, .5 + i), st, bevel=.06) for i in range(5)]; box((2.6, 2, 1.6), (0, 14, 5.8), st); box((1, .2, 1.2), (0, 12.95, 5.7), mat('ffb040', emit=4), bevel=0); [box((2, .3, .16), (0, 9.8 + i * .28, .2 + i * .33), st) for i in range(15)]; grass(2500, -10, 10, -2, 9, ['3a6a2a', '5a8a34'], .8); [bigtree((x, y, 0), 8, .5, leaf='3a7a34', n=300, spread=3) for x, y in ((-7, 9), (7.4, 8))]; group(lambda: (box((1.5, 1.2, 1.9), (0, 0, .95), st, bevel=.2), box((1.7, 1.3, .4), (0, 0, 1.9), st, bevel=.1), [box((.35, .1, .2), (a * .38, -.62, 1.25), mat('40ffb0', emit=5)) for a in (-1, 1)], box((.9, .1, .25), (0, -.62, .5), mat('3a3020')), box((.3, .3, .5), (0, -.65, .95), st)), (-2.7, 4.5, 0), (0, 0, .25), 1.15)
@view('grand', '2a3050', .4, cam=((0, -8, 2.6), (0, 6, 2.4)))
def _():
    st = STONE('7a80a0'); room(11, 12, 6.6, STONE('4a5070'), STONE('5a6080'), False, False)
    for a in (-1, 1):
        for y in (3, 6.4, 9.6): box((1.2, 1.2, .9), (a * 3.2, y, .45), st, bevel=.05); armour_stand((a * 3.2, y, .9), GOLD() if y > 9 else IRON(), GOLD(), 1.25, (0, 0, -a * .5), ('7a2030', '20407a')[a > 0])
    cyl(1.8, .1, (0, 11.8, 3.6), mat('8ab0ff', emit=3), (math.pi / 2, 0, 0)); [sword((a * .3, 11.5, 2.4), (0, a * .5, 0), 2.2) for a in (-1, 1)]; light('POINT', (0, 8, 3.6), 500, '8aa8ff', 1); light('AREA', (0, -4, 6), 260, 'ffe8d0', 3, (0, 5, 1)); box((1.8, 16, .04), (0, 3, .02), mat('24407a', .9, sheen=.5))

# ---- small things for the bags: planks, horns, grave idols and reliquaries ----
def thing(id, build, cam=((0, -6, 2.6), (0, 0, .72)), lens=70):
    def f(): reset(432, 432, .6, 96, transparent=True, paint=0, seed=5); world('c8d0e0', .7); light('SUN', (-6, -7, 9), 4, 'fff0d8', .1, (0, 0, .7)); light('SUN', (8, 4, 6), 2.4, 'a0c0ff', .1, (0, 0, .7)); camera(*cam, lens); build(); render(f'item_{id}')
    SCENES[f'item_{id}'] = f

def _planks(c, glow=0):
    def f():
        m = mat(c, .7, 0, .45, 2.2, glow, (.6, 6, 6), .5); e = mat(c, .8, 0, .2, 3, glow)
        for x, y, z, r in ((0, .42, .2, .05), (0, -.42, .2, -.03), (0, 0, .56, .12), (.05, .02, .92, -.16)): group(lambda: (box((2.5, .74, .3), (0, 0, 0), m, bevel=.03), [box((.04, .66, .22), (1.25 * a, 0, 0), e, bevel=.01) for a in (-1, 1)]), (x, y, z), (0, 0, .5 + r))
    return f
for _id, _c, _g in (('ash', 'dcc8a0', 0), ('oak', '9a6234', 0), ('yew', 'b8583a', 0), ('ironwood', '5c6674', 0), ('ancient', '7a7a48', 0), ('spirit', '8ac8f0', .3), ('worldwood', 'e0b040', .25)): thing(f'{_id}_plank', _planks(_c, _g))

def _horn(c, trim, k, glow=None):
    def f():
        h = mat(c, .5, 0, .5, 3, bump=.5); t = mat(trim, .3, .9, .3, 4); n = 26; pts = []
        for i in range(n): u = i / (n - 1); a = -.5 + u * 2.5; pts.append((V((-1.15 * math.cos(a) + .1, 0, 1.15 * math.sin(a) + .35)), .07 + .42 * u ** 1.7))
        vs, fs, m = [], [], 20
        for i, (p, r) in enumerate(pts):
            d = (pts[min(n - 1, i + 1)][0] - pts[max(0, i - 1)][0]).normalized(); s = V((0, 1, 0)); w = d.cross(s)
            for j in range(m): q = math.tau * j / m; vs.append(tuple(p + s * r * math.cos(q) + w * r * math.sin(q)))
        fs = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(n - 1) for j in range(m)]; mesh(vs, fs, (0, 0, 0), h, smooth=True, solid=.03)
        for i in ([0, n - 1] + [6, 12, 18][:k]):
            p, r = pts[i]; d = (pts[min(n - 1, i + 1)][0] - pts[max(0, i - 1)][0]).normalized(); cyl(r * 1.1 + .03, .15, tuple(p), t, d.to_track_quat('Z', 'Y').to_euler())
        p, r = pts[-1]; d = (pts[-1][0] - pts[-2][0]).normalized(); cyl(r * .92, .02, tuple(p + d * .08), mat(glow, emit=4) if glow else mat('1a1008', 1), d.to_track_quat('Z', 'Y').to_euler()); rope([tuple(pts[2][0]), (-.7, -.2, -.5), (.3, -.2, -.5), tuple(pts[18][0])], .035, mat('8a2a22', .8))
    return f
for _id, _a in (('cracked_horn', ('b8a888', '6a6a70', 0)), ('raiders_horn', ('5a4030', '9aa4ae', 1)), ('kings_horn', ('e8dcc0', 'e0a83a', 2)), ('godcaller_horn', ('3a2a4a', 'ffc84a', 3, 'ffb040'))): thing(_id, _horn(*_a), ((0, -6.4, 1.2), (0, 0, .42)), 74)

def _idol(c, eye, k):
    def f():
        m = mat(c, .7, .1 if k < 3 else .5, .4, 3, bump=.5); g = mat(eye, emit=5); box((1.25, .9, .3), (0, 0, .15), m, bevel=.05); sculpt([((0, 0, .65), (.44, .34, .5), (0, 0, 0)), ((0, -.02, 1.42), (.42, .36, .42), (0, 0, 0)), ((0, -.12, 1.12), (.26, .24, .2), (0, 0, 0)), (((-.45, 0, .85), .14), ((-.2, -.34, .55), .12)), (((.45, 0, .85), .14), ((.2, -.34, .55), .12))], m, .03, 3)
        [ball(.115, (a * .16, -.35, 1.44), g, (1, .5, 1.1), sub=3) for a in (-1, 1)]; [box((.05, .06, .12), (-.12 + i * .08, -.345, 1.1), mat('140c10'), bevel=0) for i in range(4)]
        if k > 0: [rope([(a * .3, 0, 1.7), (a * .62, 0, 1.9), (a * .5, 0, 2.2)], .08, m) for a in (-1, 1)]
        if k > 1: ball(.12, (0, -.42, .62), g, sub=3)
        if k > 2: [flat([(-.09, 0), (.09, 0), (0, .5)], (x, 0, 1.78 + z), GOLD(), thick=.08) for x, z in ((-.2, 0), (0, .1), (.2, 0))]
    return f
for _id, _a in (('bone_idol', ('e0d4b8', '1a1010', 0)), ('barrow_idol', ('6a7058', '8aff6a', 1)), ('wraith_idol', ('4a5a7a', '6ad8ff', 2)), ('oblivion_idol', ('2c2038', 'e04aff', 3))): thing(_id, _idol(*_a), ((0, -6.8, 2.4), (0, 0, 1.02)), 74)

def _relic(c, trim, glow, k):
    def f():
        m = mat(c, .5, .2, .3, 4); t = mat(trim, .3, .9, .3, 4); box((1.7, 1, .2), (0, 0, .1), t, bevel=.04); box((1.45, .8, .9), (0, 0, .6), m, bevel=.03); [box((.14, .14, 1.0), (a * .73, b * .4, .62), t, bevel=.02) for a in (-1, 1) for b in (-1, 1)]; flat([(-.92, 0), (.92, 0), (0, .68)], (0, 0, 1.08), t, thick=1.0); flat([(-.66, .06), (.66, .06), (0, .52)], (0, -.53, 1.1), m, thick=.05); flat([(-.24, 0), (.24, 0), (.24, .42), (0, .68), (-.24, .42)], (0, -.43, .24), mat(glow, emit=3.5), thick=.06); box((.09, .09, .5), (0, 0, 1.95), t); box((.32, .09, .09), (0, 0, 2.02), t)
        if k > 0: [flat([(-.12, 0), (.12, 0), (.12, .3), (0, .45), (-.12, .3)], (a * .47, -.43, .32), mat(glow, emit=2), thick=.06) for a in (-1, 1)]
        if k > 1: [cyl(.09, .5, (a * .78, -.42, 1.3), t, r2=0, n=6) for a in (-1, 1)]
        if k > 2: [rope([(a * .75, 0, 1.0), (a * 1.25, 0, 1.6), (a * 1.15, 0, 2.1)], .06, t) for a in (-1, 1)]; [flat([(0, 0), (.5, .35), (.42, .7), (.1, .4)] if a > 0 else [(0, 0), (-.5, .35), (-.42, .7), (-.1, .4)], (a * .8, .1, 1.1), t, thick=.05) for a in (-1, 1)]
    return f
for _id, _a in (('chapel_reliquary', ('7a5230', 'a8a8b0', 'ffd080', 0)), ('martyrs_reliquary', ('7a2024', 'c08a40', 'ff7a50', 1)), ('saints_reliquary', ('e8e0d0', 'e0a83a', '6ac8ff', 2)), ('empyrean_reliquary', ('2a3a7a', 'ffd060', 'fff0a0', 3))): thing(_id, _relic(*_a), ((-2, -6.4, 2.8), (0, 0, 1.05)), 72)

# ---- the logs on Woodcutting's chopping block: five shapes in every wood, seen side on ----
def _logs(id, bark, inner, spots=None, glow=0, moss=False):
    def shape(k):
        mid = lambda u: {3: .5 * math.sin(u * math.pi) ** 1.3}.get(k, 0)
        rad = [lambda u: .56 - .16 * u, lambda u: .47 + .2 * max(0, 1 - u * 2.4) ** 1.5, lambda u: .45 + .17 * math.exp(-((u - .7) / .13) ** 2), lambda u: .42 + .04 * math.sin(u * 9), lambda u: .5 - .08 * u][k]; L = 3.3; n, q = 240, 200; vs, fs = [], []
        for i in range(n + 1):
            u = i / n; r0 = rad(u); x = (u - .5) * L
            for j in range(q): a = math.tau * j / q; r = r0 * (1.03 + .08 * noise.noise(V((math.cos(a) * 3, math.sin(a) * 3, x * .8 + k * 7))) - .13 * max(0, .5 - abs(noise.noise(V((math.cos(a) * 7, math.sin(a) * 7, x * 1.3 + k * 3)))) * 3.2) - .05 * max(0, .5 - abs(noise.noise(V((math.cos(a) * 15, math.sin(a) * 15, x * 3)))) * 3)); z = r * math.sin(a); vs.append((x, r * math.cos(a), max(-r0 * .96, z) + r0 + mid(u)))
        for i in range(n):
            for j in range(q): fs.append((i * q + j, i * q + (j + 1) % q, (i + 1) * q + (j + 1) % q, (i + 1) * q + j))
        fs += [tuple(range(q)), tuple(range(n * q, n * q + q))[::-1]]; m = mat(bark, .95, 0, .7, 3.4, 0, (.6, 5, 5), 1) if not glow else mat(bark, .6, 0, .35, 2.4, 0, (.7, 4, 4), .7); mesh(vs, fs, (0, 0, 0), m, smooth=True)
        def stub(u, a, l, r, tilt): p = V(((u - .5) * L, 0, rad(u) + mid(u))); d = V((math.sin(tilt), -math.sin(a), math.cos(a) * math.cos(tilt))).normalized(); rot = d.to_track_quat('Z', 'Y').to_euler(); b = rad(u) * .7; cyl(r, l, p + d * (b + l / 2), m, rot, r2=r * .8, n=20); cyl(r * .72, .03, p + d * (b + l), mat(inner, .8), rot, n=20); cyl(r * .3, .04, p + d * (b + l), mat('8a5a30', .8), rot, n=16)
        for s in [[(.3, .35, .5, .17, -.35)], [(.72, .2, .36, .13, .3)], [(.24, -.3, .34, .12, -.2)], [(.2, .3, .42, .15, -.4), (.78, .5, .34, .12, .4)], [(.6, .15, .62, .2, .5), (.36, 1.2, .1, .13, 0)]][k]: stub(*s)
        on = lambda u, a, h=1.0: V(((u - .5) * L, -rad(u) * math.sin(a) * h, rad(u) * (1 + math.cos(a) * h) + mid(u)))
        if spots:
            for _ in range(46): u, a = R.uniform(.03, .97), R.uniform(.1, 1.7); box((R.uniform(.025, .05), .03, R.uniform(.05, .24)), on(u, a, 1.0), mat(spots, .9), (a - math.pi / 2, 0, R.uniform(-.1, .1)), .008)
        if glow: [rope([on(min(.98, u + d * .035), a0 + .13 * math.sin(d * 1.3 + u * 30), 1.0) for d in range(7)], .012, mat(inner, emit=1.6)) for u, a0 in ((R.uniform(.05, .85), R.uniform(.2, 1.1)) for _ in range(9))]
        if moss: leaves([(on(R.uniform(.05, .95), R.uniform(-.2, .5), 1.0), .1) for _ in range(40)], .11, ['6a8a3a', '86a048', '4f7030'], 2600)
    def f():
        for k in range(5): reset(960, 480, .55, 72, transparent=True, paint=3, seed=11 + k); world('d8dce8', .6); light('SUN', (-5, -7, 9), 4.4, 'ffe8c4', .1, (0, 0, .5)); light('SUN', (7, -3, 3), 1.2, 'a8c0ff', .3, (0, 0, .5)); camera((0, -30, 3.2), (0, 0, .76), 300); shape(k); render(f'log_{id}_{k}')
    SCENES[f'logs_{id}'] = f
for _id, _a in (('ash', ('cfc6b4', 'e8d2a4', '4a4038')), ('oak', ('5c4029', 'd8a868')), ('yew', ('7c3e2c', 'e8965a')), ('ironwood', ('474d59', '9aa4b0')), ('ancient', ('453a26', 'b8a878', None, 0, True)), ('spirit', ('3f6a90', '9ae0ff', None, 1)), ('worldwood', ('6e4a1a', 'ffd860', None, 1))): _logs(_id, *_a)

if __name__ == '__main__':
    for a in ARGS[1:]: SCENES[a]()
