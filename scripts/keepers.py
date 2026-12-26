"""The four shopkeepers, posed and dressed for scripts/scenes.py.
Bodies start from MakeHuman's CC0 base mesh (scripts/character-body.json.gz). Each keeper gets their own build, face,
pose, clothes and hair here. Clothes are cut from the body and draped with Blender's cloth simulation, so folds are real.
Body space: decimetres as MakeHuman has it (x right, y up, z towards you) while shaping, then metres with -Y facing you.
"""
import bpy, gzip, json, math, random
import numpy as np
from pathlib import Path
from mathutils import Vector as V, Matrix as M, Quaternion as Q, noise
from mathutils.bvhtree import BVHTree

DATA = json.loads(gzip.decompress(Path(__file__).with_name('character-body.json.gz').read_bytes()))
BASE = np.array(DATA['verts']) * 1e-4
MALE = np.zeros_like(BASE)
for _i, *_d in DATA['male']: MALE[_i] = np.array(_d) * 1e-4
MALE *= np.clip((BASE[:, 1] - 5.95) / .5, 0, 1)[:, None]   # the neck stays as it is
_e = DATA['joints']['l-eye']; EYE_SHIFT = MALE[np.linalg.norm(BASE - (_e[0], _e[1], 1.45), axis=1) < .28].mean(0)
for _f in DATA['lashes']: MALE[list(_f)] = EYE_SHIFT * (0, 1, 1)
BODY = [tuple(f) for f in DATA['body']]
RR = random.Random(3)

def lin(h): h = h.lstrip('#'); return tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))
def b2w(p): return V((p[0] * .1, -p[2] * .1, p[1] * .1))

# ---------- shaping: soft pushes on the rest body ----------

def push(P, c, r, d, both=True):
    """moves everything near c (radius r, per axis) by d, mirrored to the other side"""
    r = np.broadcast_to(np.array(r, float), 3)
    for s in ((1, -1) if both and c[0] else (1,)):
        q = (P - np.array(c) * (s, 1, 1)) / r; w = np.exp(-(q ** 2).sum(1) * 1.4)
        P += w[:, None] * np.array(d) * (s, 1, 1)

def grow(P, c, r, k, both=True):
    """scales everything near c about c"""
    r = np.broadcast_to(np.array(r, float), 3); k = np.broadcast_to(np.array(k, float), 3)
    for s in ((1, -1) if both and c[0] else (1,)):
        o = np.array(c) * (s, 1, 1); q = (P - o) / r; w = np.exp(-(q ** 2).sum(1) * 1.4)
        P += w[:, None] * (P - o) * (k - 1)

def limb(P, a, b, k, soft=.35):
    """thickens or thins an arm between two joints"""
    for s in (1, -1):
        A, B = np.array(a) * (s, 1, 1), np.array(b) * (s, 1, 1); u = B - A; L = np.linalg.norm(u); u /= L
        t = (P - A) @ u; ax = A + t[:, None] * u; rad = P - ax; dist = np.linalg.norm(rad, axis=1)
        w = np.clip((t / L + soft) / soft, 0, 1) * np.clip((1 + soft - t / L) / soft, 0, 1) * np.clip((1.35 - dist) / .3, 0, 1) * (P[:, 0] * s > 1.2)
        P += (rad * (k - 1)) * w[:, None]

# ---------- skeleton ----------

CHAIN = [('hips', None, 'pelvis', 'spine-3'), ('waist', 'hips', 'spine-3', 'spine-2'), ('chest', 'waist', 'spine-2', 'spine-1'), ('upper', 'chest', 'spine-1', 'neck'), ('neck', 'upper', 'neck', 'head'), ('head', 'neck', 'head', 'head-2')]
for _s in 'lr':
    CHAIN += [(f'clav_{_s}', 'upper', f'{_s}-clavicle', f'{_s}-shoulder'), (f'arm_{_s}', f'clav_{_s}', f'{_s}-shoulder', f'{_s}-elbow'), (f'fore_{_s}', f'arm_{_s}', f'{_s}-elbow', f'{_s}-mid'), (f'fore2_{_s}', f'fore_{_s}', f'{_s}-mid', f'{_s}-hand'), (f'hand_{_s}', f'fore2_{_s}', f'{_s}-hand', f'{_s}-knuckle')]
    for _f in range(1, 6):
        for _k in range(1, 4): CHAIN.append((f'f{_f}{_k}_{_s}', f'hand_{_s}' if _k == 1 else f'f{_f}{_k - 1}_{_s}', f'{_s}-finger-{_f}-{_k}', f'{_s}-finger-{_f}-{_k + 1}'))

def joints(shape, male=0):
    """joint centres, carried along by the same pushes as the skin"""
    J = {k: np.array(v) for k, v in DATA['joints'].items()}
    for s in 'lr':
        J[f'{s}-eye'] = J[f'{s}-eye'] + EYE_SHIFT * (0, 1, 1) * male
        J[f'{s}-mid'] = (J[f'{s}-elbow'] + J[f'{s}-hand']) / 2; J[f'{s}-knuckle'] = (J[f'{s}-finger-3-1'] + J[f'{s}-finger-4-1']) / 2
    names = list(J); P = np.array([J[n] for n in names]); shape(P); return dict(zip(names, P))

def frame(d, n):
    """rotation whose x runs along d and whose z stays as near n as it can"""
    x = V(d).normalized(); y = V(n).cross(x).normalized(); z = x.cross(y); return M((x, y, z)).transposed()

def about(p, r): return M.Translation(p) @ r.to_4x4() @ M.Translation(-V(p))
def turn(x=0, y=0, z=0): return (M.Rotation(z, 3, 'Z') @ M.Rotation(y, 3, 'Y') @ M.Rotation(x, 3, 'X'))

def solve(J, pose):
    """where every bone goes. Arms reach a wrist point; hands take a finger direction and a palm direction; fingers curl."""
    B = {k: b2w(v) for k, v in J.items()}; T = {}; par = {c[0]: c[1] for c in CHAIN}; at = {c[0]: B[c[2]] for c in CHAIN}
    I = M.Identity(4)
    T['hips'] = I
    for k in ('waist', 'chest', 'upper', 'neck', 'head'): T[k] = T[par[k]] @ about(at[k], turn(*pose.get(k, (0, 0, 0))))
    for s, sg in (('l', 1), ('r', -1)):
        a = pose[s]; T[f'clav_{s}'] = T['upper'] @ about(at[f'clav_{s}'], turn(*a.get('clav', (0, 0, 0))))
        S0, E0, W0 = B[f'{s}-shoulder'], B[f'{s}-elbow'], B[f'{s}-hand']; S = T[f'clav_{s}'] @ S0; W = V(a['wrist']); L1, L2 = (E0 - S0).length, (W0 - E0).length
        d = W - S; D = d.length
        if D > (L1 + L2) * .995: W = S + d * ((L1 + L2) * .995 / D); d = W - S; D = d.length
        u = d / D; x = (L1 * L1 - L2 * L2 + D * D) / (2 * D); h = math.sqrt(max(1e-6, L1 * L1 - x * x)); po = V(a['elbow']); po = (po - u * po.dot(u)).normalized(); E = S + u * x + po * h
        n0 = (E0 - S0).cross(W0 - E0); n1 = (E - S).cross(W - E)
        R1 = frame(E - S, n1) @ frame(E0 - S0, n0).transposed(); T[f'arm_{s}'] = M.Translation(S) @ R1.to_4x4() @ M.Translation(-S0)
        R2 = frame(W - E, n1) @ frame(W0 - E0, n0).transposed()
        K0 = B[f'{s}-knuckle']; pn0 = (B[f'{s}-finger-2-1'] - W0).cross(B[f'{s}-finger-5-1'] - W0) * sg   # out of the back of the hand
        R3 = frame(a['fingers'], -V(a['palm'])) @ frame(K0 - W0, pn0).transposed()
        # the forearm rolls part of the way to the hand, the way radius and ulna do
        ax = (W - E).normalized(); rel = (R3 @ R2.transposed()).to_quaternion(); tw = 2 * math.atan2(V((rel.x, rel.y, rel.z)).dot(ax), rel.w); tw = (tw + math.pi) % math.tau - math.pi
        T[f'fore_{s}'] = M.Translation(E) @ (M.Rotation(tw * .25, 3, ax) @ R2).to_4x4() @ M.Translation(-E0)
        T[f'fore2_{s}'] = M.Translation(E) @ (M.Rotation(tw * .7, 3, ax) @ R2).to_4x4() @ M.Translation(-E0)
        T[f'hand_{s}'] = M.Translation(W) @ R3.to_4x4() @ M.Translation(-W0)
        for f in range(1, 6):
            c = a['curl'][f - 1]; p0 = [B[f'{s}-finger-{f}-{k}'] for k in range(1, 5)]
            fd = (p0[3] - p0[0]).normalized(); back = pn0.normalized()
            hinge = fd.cross(back).normalized() if f > 1 else (p0[2] - p0[0]).cross(p0[3] - p0[1]); 
            if f == 1: hinge = fd.cross((back - (K0 - W0).normalized().cross(back) * sg * -.9).normalized()).normalized()
            for k in range(3):
                n = f'f{f}{k + 1}_{s}'; r = M.Rotation(-c[k], 3, hinge)
                if k == 0 and len(c) > 3: r = M.Rotation(c[3] * sg, 3, back) @ r
                if k == 0 and len(c) > 4: r = M.Rotation(c[4] * sg, 3, fd) @ r
                T[n] = T[par[n]] @ about(p0[k], r)
    return T, B

# ---------- Blender side ----------

def link(name, me):
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def obj(name, vs, fs, m=None, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in vs], [], fs); me.update()
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if m: me.materials.append(m)
    return link(name, me)

def compact(P, faces):
    keep = sorted({i for f in faces for i in f}); r = {a: i for i, a in enumerate(keep)}
    return P[keep], [tuple(r[i] for i in f) for f in faces], keep

def rig(B, T):
    arm = bpy.data.armatures.new('rig'); o = link('rig', arm); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT')
    for n, p, a, b in CHAIN:
        e = arm.edit_bones.new(n); e.head, e.tail = B[a], B[b]
        if p: e.parent = arm.edit_bones[p]
    bpy.ops.object.mode_set(mode='POSE'); rest = {b.name: b.matrix_local.copy() for b in arm.bones}
    for b in o.pose.bones: b.rotation_mode = 'QUATERNION'
    def key(f):
        for b in o.pose.bones: b.keyframe_insert('location', frame=f); b.keyframe_insert('rotation_quaternion', frame=f)
    key(1)
    for n, p, *_ in CHAIN:
        m = T[n] @ rest[n]; pm = (T[p] @ rest[p]) if p else M.Identity(4); pr = rest[p] if p else M.Identity(4)
        basis = (pr.inverted() @ rest[n]).inverted() @ pm.inverted() @ m; l, q, _s = basis.decompose(); o.pose.bones[n].location = l; o.pose.bones[n].rotation_quaternion = q
    key(POSED); bpy.ops.object.mode_set(mode='OBJECT'); return o

POSED = 36   # the frame the pose is reached; clothes keep settling after it

def bind(o, r):
    """Blender's bone heat weights"""
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); r.select_set(True); bpy.context.view_layer.objects.active = r; bpy.ops.object.parent_set(type='ARMATURE_AUTO'); o.modifiers[-1].use_deform_preserve_volume = True

def weights_from(src, dst):
    """gives a garment the weights of the skin under it"""
    x = dst.modifiers.new('w', 'DATA_TRANSFER'); x.object = src; x.use_vert_data = True; x.data_types_verts = {'VGROUP_WEIGHTS'}; x.vert_mapping = 'POLYINTERP_NEAREST'
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = dst; dst.select_set(True); bpy.ops.object.datalayout_transfer(modifier='w'); bpy.ops.object.modifier_apply(modifier='w')

def baked(o):
    """the object as it stands now, without its rig"""
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = bpy.data.meshes.new_from_object(e, depsgraph=dg); me.transform(o.matrix_world); return me

# ---------- materials ----------

def nodes(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; return m, n, l, n['Principled BSDF']

def skin_mat(col, blush='b04a3a', spots=.25):
    """skin: the painted 'tint' (blush, lips, stubble) over a mottled base, with light bleeding through"""
    m, n, l, p = nodes('skin'); c = lin(col)
    a = n.new('ShaderNodeAttribute'); a.attribute_name = 'tint'; t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 55; t.inputs['Detail'].default_value = 6
    co = n.new('ShaderNodeTexCoord'); l.new(co.outputs['Object'], t.inputs['Vector'])
    r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .3; r.color_ramp.elements[1].position = .7; r.color_ramp.elements[0].color = (1 - spots, 1 - spots * 1.15, 1 - spots * 1.2, 1); r.color_ramp.elements[1].color = (1.08, 1.05, 1.02, 1)
    x = n.new('ShaderNodeMixRGB'); x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; l.new(t.outputs['Fac'], r.inputs[0]); l.new(a.outputs['Color'], x.inputs[1]); l.new(r.outputs[0], x.inputs[2]); l.new(x.outputs[0], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = .5; p.inputs['Subsurface Weight'].default_value = .16; p.inputs['Subsurface Radius'].default_value = (1, .35, .2); p.inputs['Subsurface Scale'].default_value = .02; p.inputs['Specular IOR Level'].default_value = .35
    f = n.new('ShaderNodeTexNoise'); f.inputs['Scale'].default_value = 420; l.new(co.outputs['Object'], f.inputs['Vector']); b = n.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .12; b.inputs['Distance'].default_value = .002; l.new(f.outputs['Fac'], b.inputs['Height']); l.new(b.outputs[0], p.inputs['Normal'])
    return m

def cloth_mat(col, col2=None, rough=.85, sheen=.4, weave=900, stripes=0, bump=.25, vary=.3):
    m, n, l, p = nodes('cloth'); co = n.new('ShaderNodeTexCoord'); c = lin(col); d = lin(col2) if col2 else tuple(k * (1 - vary) for k in c)
    t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 9; t.inputs['Detail'].default_value = 8; l.new(co.outputs['Object'], t.inputs['Vector'])
    r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .3; r.color_ramp.elements[1].position = .72; r.color_ramp.elements[0].color = d + (1,); r.color_ramp.elements[1].color = c + (1,); l.new(t.outputs['Fac'], r.inputs[0]); src = r.outputs[0]
    if stripes:
        w = n.new('ShaderNodeTexWave'); w.inputs['Scale'].default_value = stripes; w.bands_direction = 'X'; a = n.new('ShaderNodeAttribute'); a.attribute_name = 'rest'; l.new(a.outputs['Vector'], w.inputs['Vector'])
        s = n.new('ShaderNodeValToRGB'); s.color_ramp.interpolation = 'CONSTANT'; s.color_ramp.elements[0].color = c + (1,); s.color_ramp.elements[1].position = .62; s.color_ramp.elements[1].color = (lin(col2) if col2 else d) + (1,); l.new(w.outputs[0], s.inputs[0]); src = s.outputs[0]
    e = n.new('ShaderNodeAmbientOcclusion'); e.inputs['Distance'].default_value = .05; e.samples = 6; g = n.new('ShaderNodeMixRGB'); g.blend_type = 'MULTIPLY'; g.inputs[0].default_value = .8; l.new(src, g.inputs[1]); l.new(e.outputs['AO'], g.inputs[2]); l.new(g.outputs[0], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = rough; p.inputs['Sheen Weight'].default_value = sheen; p.inputs['Sheen Roughness'].default_value = .4
    f = n.new('ShaderNodeTexNoise'); f.inputs['Scale'].default_value = weave; l.new(co.outputs['Object'], f.inputs['Vector']); b = n.new('ShaderNodeBump'); b.inputs['Strength'].default_value = bump; b.inputs['Distance'].default_value = .003; l.new(f.outputs['Fac'], b.inputs['Height']); l.new(b.outputs[0], p.inputs['Normal'])
    return m

def plain(col, rough=.5, metal=0, emit=0, coat=0, alpha=1, sss=0):
    m, n, l, p = nodes('plain'); c = lin(col) + (1,); p.inputs['Base Color'].default_value = c; p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal; p.inputs['Coat Weight'].default_value = coat
    if emit: p.inputs['Emission Color'].default_value = c; p.inputs['Emission Strength'].default_value = emit
    if sss: p.inputs['Subsurface Weight'].default_value = sss; p.inputs['Subsurface Scale'].default_value = .02
    p.inputs['Alpha'].default_value = alpha; return m

def hair_mat(col, tip=None, rough=.38):
    m, n, l, p = nodes('hair'); i = n.new('ShaderNodeHairInfo'); r = n.new('ShaderNodeValToRGB'); c = lin(col); t = lin(tip) if tip else tuple(k * 1.5 for k in c)
    r.color_ramp.elements[0].color = tuple(k * .6 for k in c) + (1,); r.color_ramp.elements[1].color = t + (1,); e = r.color_ramp.elements.new(.5); e.color = c + (1,); l.new(i.outputs['Random'], r.inputs[0]); l.new(r.outputs[0], p.inputs['Base Color']); p.inputs['Roughness'].default_value = rough; p.inputs['Specular IOR Level'].default_value = .4; return m

# ---------- hair, as real strands ----------

def strands(paths, m, r0=.0011, r1=.0003):
    """paths: lists of points, all the same length"""
    h = bpy.data.hair_curves.new('hair'); n = len(paths); k = len(paths[0]); h.add_curves([k] * n); h.position_data.foreach_set('vector', np.array(paths, dtype=np.float32).reshape(-1))
    a = h.attributes.get('radius') or h.attributes.new('radius', 'FLOAT', 'POINT'); t = np.linspace(0, 1, k); a.data.foreach_set('value', np.tile(r0 + (r1 - r0) * t ** 2, n).astype(np.float32)); h.materials.append(m); return link('hair', h)

def clumps(guides, per, spread, seed=1, frizz=.002, pinch=.35):
    """each guide becomes a lock of strands that start apart and gather towards the tip"""
    g = np.random.default_rng(seed); out = []
    for G in guides:
        G = np.array(G, float); k = len(G); t = np.linspace(0, 1, k)[:, None]
        for _ in range(per):
            o = g.normal(size=3) * spread; q = g.normal(size=3); ph = g.uniform(0, 6.28); out.append(G + o * (1 - (1 - pinch) * t) + q * frizz * np.sin(t * 9 + ph) * t)
    return out

# ---------- the person ----------

def eyeball(c, gaze, iris, r=.0142):
    """a globe with a painted pupil, iris and white, turned to where it looks"""
    vs, fs, mi = [], [], []; n, k = 40, 48; f = V(gaze).normalized(); x = f.orthogonal().normalized(); y = f.cross(x)
    ang = [0.001] + [math.radians(a) for a in (4, 8, 11, 12, 16, 20, 25, 29, 31, 34, 40, 50, 60, 75, 90, 105, 120)]
    for a in ang:
        bulge = 1 + .06 * max(0, 1 - a / .6)
        for q in range(k): t = math.tau * q / k; vs.append(V(c) + (f * math.cos(a) * bulge + (x * math.cos(t) + y * math.sin(t)) * math.sin(a)) * r)
    for i in range(len(ang) - 1):
        for q in range(k): fs.append((i * k + q, i * k + (q + 1) % k, (i + 1) * k + (q + 1) % k, (i + 1) * k + q)); d = math.degrees(ang[i + 1]); mi.append(0 if d < 11.5 else 1 if d < 26 else 2 if d < 31.5 else 3)
    o = obj('eye', vs, fs)
    for m in (plain('050404', .08, coat=1), plain(iris, .12, coat=1), plain('1d120c', .15, coat=1), plain('d9cfc0', .22, coat=.8, sss=.1)): o.data.materials.append(m)
    o.data.polygons.foreach_set('material_index', mi); return o

def body(spec):
    """shapes, paints and poses one body; returns what the clothes, hair and props need"""
    P = BASE + MALE * spec['male']; spec['shape'](P); J = joints(spec['shape'], spec['male']); T, B = grasp(J, spec['pose'])
    keep = [f for f in BODY if min(P[i][1] for i in f) > -1.2]; Q0, F, ids = compact(P, keep)
    o = obj('skin', [b2w(p) for p in Q0], F, skin_mat(spec['skin'])); r = rig(B, T); bind(o, r)
    tint = np.tile(np.array(lin(spec['skin'])), (len(Q0), 1))
    for c, rad, col, k in spec['paint']:
        for s in ((1, -1) if c[0] else (1,)):
            q = (Q0 - np.array(c) * (s, 1, 1)) / np.broadcast_to(np.array(rad, float), 3); w = np.exp(-(q ** 2).sum(1) ** 1.5 * 1.2)[:, None] * k; tint = tint * (1 - w) + np.array(lin(col)) * w
    a = o.data.color_attributes.new('tint', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[tint, np.ones(len(tint))].reshape(-1)); 
    s = o.modifiers.new('s', 'SUBSURF'); s.levels = 1; s.render_levels = 2
    H = T['head']; face = lambda x, y, z: H @ b2w((x, y, z))
    return dict(P=P, J=J, T=T, B=B, skin=o, rig=r, Q0=Q0, F=F, face=face, H=H, spec=spec)

def eyes(k, iris, look, lids=None):
    for s in 'lr':
        c = k['H'] @ b2w(k['J'][f'{s}-eye']); fw = k['H'].to_3x3() @ V((0, -1, -.03)); sd = k['H'].to_3x3() @ V((1 if s == 'l' else -1, 0, 0)); fill = k['spec'].get('fill'); g = ((V(look) - c).normalized() * .35 + fw * .65).normalized(); eyeball(c - fw * (.0007 if fill else .0013), g, iris); 
        if not fill: continue
        vs, fs = shell([(.0001 + .0137 * math.sin(a), -.0137 * math.cos(a)) for a in np.linspace(.01, math.pi - .01, 24)], 40); o = obj('eyewhite', vs, fs, plain('a89c90', .4, sss=.1)); o.location = c + sd * .0026 - fw * .0014
    f = [q for q in DATA['lashes'] if BASE[list(q)][:, 1].mean() > 7.276]; vs, fs, _ = compact(k['P'], [tuple(q) for q in f]); obj('lash', [k['H'] @ b2w(p) for p in vs], fs, plain('1c1210', .6, alpha=.16))

def tip(k, s, f, back=0):
    """a fingertip after posing"""
    return k['T'][f'f{f}3_{s}'] @ k['B'][f'{s}-finger-{f}-4']
def joint(k, s, f, j): return k['T'][f'f{f}{max(1, j - 1) if j > 1 else 1}_{s}'] @ k['B'][f'{s}-finger-{f}-{j}']


# ---------- hands that hold things ----------

def palm_point(T, B, s, along=.8, out=0):
    """a point on the palm: along the hand from the wrist to the knuckles, and out from the skin"""
    H = T[f'hand_{s}']; W, K = H @ B[f'{s}-hand'], H @ B[f'{s}-knuckle']; n = (H.to_3x3() @ (B[f'{s}-finger-2-1'] - B[f'{s}-hand']).cross(B[f'{s}-finger-5-1'] - B[f'{s}-hand'])).normalized() * (-1 if s == 'l' else 1)
    return W.lerp(K, along) + n * out, n

def grasp(J, pose):
    """curls each finger, joint by joint, until it meets what the hand holds"""
    for s in 'lr':
        a = pose[s]; hold = a.get('hold')
        if not hold: continue
        T, B = solve(J, pose); c, n = palm_point(T, B, s, hold.get('along', .85), hold['r'] + .012); H = T[f'hand_{s}'].to_3x3()
        if hold['kind'] == 'ball': dist = lambda p: (p - c).length - hold['r']; hold['at'] = c
        else:
            ax = (H @ (B[f'{s}-finger-2-1'] - B[f'{s}-finger-5-1'])).normalized(); hold['at'], hold['axis'] = c, ax; dist = lambda p: ((p - c) - ax * (p - c).dot(ax)).length - hold['r']
        top = hold.get('max', (1.5, 1.75, 1.1))
        for f in range(1, 6):
            q = list(a['curl'][f - 1])
            for k in range(3):
                while q[k] < (top[k] if f > 1 else (.9, .8, 1.0)[k]):
                    a['curl'][f - 1] = q; T, B = solve(J, pose); m = T[f'f{f}{k + 1}_{s}']; p, e = m @ B[f'{s}-finger-{f}-{k + 1}'], m @ B[f'{s}-finger-{f}-{k + 2}']
                    if min(dist(p.lerp(e, u)) for u in (.5, .75, 1)) < (.0085 if f > 1 else .0105): break
                    q[k] += .05
            a['curl'][f - 1] = q
    for s in 'lr':
        a = pose[s]; gap = a.get('pinch')
        if gap is None: continue
        g = random.Random(5)   # finds the thumb and finger angles that bring both tips to the thing between them
        def miss(cu):
            old = a['curl'][:2]; a['curl'][:2] = cu; T, B = solve(J, pose); a['curl'][:2] = old; p, q = (T[f'f{f}3_{s}'] @ B[f'{s}-finger-{f}-4'] for f in (1, 2)); n = (q - p).normalized()
            pad = [(T[f'f{f}3_{s}'].to_3x3() @ (B[f'{s}-finger-{f}-4'] - B[f'{s}-finger-{f}-3'])).normalized() for f in (1, 2)]
            return abs((p - q).length - gap - .013) * 30 + abs(pad[0].dot(n)) * .25 + abs(pad[1].dot(n)) * .25 + max(0, -pad[0].dot(pad[1])) + sum(abs(v) for c in cu for v in c[3:]) * .1 + abs(cu[1][2] - cu[1][1] * .5) * .1
        best = [list(a['curl'][0]) + [0] * (5 - len(a['curl'][0])), [.7, .8, .4, 0, 0]]; score = miss(best); w = .5
        for i in range(1400):
            c = [[min(hi, max(lo, v + g.gauss(0, w))) for v, (lo, hi) in zip(r, lim)] for r, lim in zip(best, (((-.3, .8), (0, .8), (0, .9), (-.6, .6), (-.9, .9)), ((0, 1.4), (.1, 1.5), (.05, .8), (-.15, .15), (-.1, .1))))]; m = miss(c)
            if m < score: best, score = c, m
            w = max(.02, w * .997)
        a['curl'][:2] = best
    return solve(J, pose)

# ---------- clothes ----------

S0, E0, W0 = (np.array(DATA['joints'][f'l-{k}']) for k in ('shoulder', 'elbow', 'hand'))
def along_arm(p):
    """0 at the shoulder, 1 at the elbow, 2 at the wrist, None off the arm"""
    q = np.array((abs(p[0]), p[1], p[2]))
    if q[0] < 1.45: return None
    a = (q - S0) @ (E0 - S0) / ((E0 - S0) @ (E0 - S0)); b = (q - E0) @ (W0 - E0) / ((W0 - E0) @ (W0 - E0)); return max(0, a) if a < 1 else 1 + max(0, b)

def garment(k, mat, sleeve=2, neck=5.75, low=-1.1, ease=.18, flare=None, pin=None, settle=45, thick=.0045, stiff=1, keep=None, sub=2, grow_=0.0, over=None, loose=14):
    """cut from the body, eased outwards, then draped over the pose. ease in decimetres; flare(p, t) adds more"""
    P, sk = k['P'], k['skin']; T = {i: along_arm(p) for i, p in enumerate(BASE) if p[1] < 6.2}
    def ok(f):
        c = P[list(f)].mean(0); b = BASE[list(f)].mean(0)
        if b[1] > 6.1 or c[1] < low: return False
        t = [T.get(i) for i in f]
        if all(x is not None for x in t): return max(t) < sleeve
        if keep and not keep(b): return False
        return b[1] < (neck(b) if callable(neck) else neck)
    F = [f for f in BODY if ok(f)]; me = obj('tmp', [b2w(p) for p in P], BODY); me.data.update(); N = np.array([v.normal for v in me.data.vertices]); bpy.data.objects.remove(me); N = np.c_[N[:, 0], N[:, 2], -N[:, 1]]
    X = P.copy()
    for i in {i for f in F for i in f}: t = T.get(i); X[i] = P[i] + N[i] * (ease(BASE[i], t) if callable(ease) else ease); X[i] = X[i] + (np.array(flare(BASE[i], t, N[i])) if flare else 0)
    nb = {}
    for f in F:
        for a, b in zip(f, f[1:] + f[:1]): nb.setdefault(a, set()).add(b); nb.setdefault(b, set()).add(a)
    cnt = {}
    for f in F:
        for a, b in zip(f, f[1:] + f[:1]): q = (min(a, b), max(a, b)); cnt[q] = cnt.get(q, 0) + 1
    edge = {i for q, c in cnt.items() if c == 1 for i in q}; mid_ = [i for i in nb if i not in edge and BASE[i][1] < 5.2 and (T.get(i) is None or T[i] < .15)]
    for _ in range(loose):   # loose cloth spans the hollows of the body, it doesn't paint them
        Y = X.copy()
        for i in mid_: Y[i] = X[i] * .4 + X[list(nb[i])].mean(0) * .6
        X = Y
    vs, fs, ids = compact(X, F); o = obj('cloth', [b2w(p) for p in vs], fs); rest = o.data.attributes.new('rest', 'FLOAT_VECTOR', 'POINT'); rest.data.foreach_set('vector', (vs * .1).reshape(-1))
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = o; o.select_set(True); x = o.modifiers.new('s', 'SUBSURF'); x.levels = 1; bpy.ops.object.modifier_apply(modifier='s'); weights_from(sk, o)
    x = o.modifiers.new('a', 'ARMATURE'); x.object = k['rig']; x.use_deform_preserve_volume = True
    g = o.vertex_groups.new(name='pin'); co = [tuple(d.vector) for d in o.data.attributes['rest'].data]
    for i, c in enumerate(co): q = (c[0] * 10, c[1] * 10, c[2] * 10); g.add([i], min(1, max(0, (pin or (lambda p, t: 1 if p[1] > 5.35 else 0))(q, along_arm(q)))), 'REPLACE')
    c = sk.modifiers.get('col') or sk.modifiers.new('col', 'COLLISION'); 
    while sk.modifiers.find('col') > sk.modifiers.find('s'): bpy.context.view_layer.objects.active = sk; bpy.ops.object.modifier_move_up(modifier='col')
    sk.collision.thickness_outer = .006; sk.collision.cloth_friction = 12
    if 'top' not in bpy.data.objects:
        q = obj('top', [(x, y, z) for x in (-2, 2) for y in (-.8, -.16) for z in (.0, .2)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (1, 5, 7, 3), (0, 2, 6, 4)], smooth=False); q.modifiers.new('col', 'COLLISION'); q.collision.thickness_outer = .006
    cl = o.modifiers.new('c', 'CLOTH'); s = cl.settings; s.quality = 9; s.mass = .25; s.tension_stiffness = s.compression_stiffness = 18 * stiff; s.shear_stiffness = 6 * stiff; s.bending_stiffness = .35 * stiff; s.air_damping = 2; s.vertex_group_mass = 'pin'; s.pin_stiffness = 1; s.shrink_min = -grow_
    cl.collision_settings.collision_quality = 4; cl.collision_settings.distance_min = .004; cl.collision_settings.use_self_collision = True; cl.collision_settings.self_distance_min = .004; cl.point_cache.frame_end = 200
    for f in range(1, POSED + settle + 1): bpy.context.scene.frame_set(f)
    me = baked(o); bpy.data.objects.remove(o); d = link('garment', me); me.materials.clear(); me.materials.append(mat); d.vertex_groups.clear(); d['edges'] = 0
    x = d.modifiers.new('sm', 'SMOOTH'); x.factor = .35; x.iterations = 2; x = d.modifiers.new('t', 'SOLIDIFY'); x.thickness = thick; x.offset = 1; x = d.modifiers.new('u', 'SUBSURF'); x.levels = 1; x.render_levels = sub
    lift(d, over or [sk]); press(d, bool(keep)); return d

def lift(d, over):
    """brings cloth back outside whatever it has sunk into"""
    me = d.data; T = tree(*over); nb = [[] for _ in me.vertices]
    for e in me.edges: a, b = e.vertices; nb[a].append(b); nb[b].append(a)
    P = [v.co.copy() for v in me.vertices]
    for turn_ in range(4):
        for i, p in enumerate(P):
            n = T.find_nearest(p)
            if not n[0]: continue
            o = (p - n[0]).dot(n[1]); c = V((0, .01, p.z)); w = (p - c); w.z = 0
            if o < .005 and n[3] < .05: P[i] = n[0] + n[1] * .006
            elif abs(p.x) < .2 and p.z < .5 and w.length > .01:
                w.normalize(); h = T.ray_cast(p, w)
                if h[0] and h[3] < .1 and h[1].dot(w) > 0: P[i] = h[0] + w * .007
        if turn_ < 3: P = [p.lerp(sum((P[q] for q in nb[i]), V()) / len(nb[i]), .35) if len(nb[i]) > 3 else p for i, p in enumerate(P)]
    for v, p in zip(me.vertices, P): v.co = p
    me.update()

def press(d, rims_too):
    """irons the puckers out of the chest, and with rims_too evens the cut edges of an open front"""
    me = d.data; rest = [V(q.vector) * 10 for q in me.attributes['rest'].data]; nb = [[] for _ in me.vertices]; cnt = {}
    for e in me.edges: a, b = e.vertices; nb[a].append(b); nb[b].append(a)
    for f in me.polygons:
        for e in f.edge_keys: cnt[e] = cnt.get(e, 0) + 1
    rim = {}
    for (a, b), c in cnt.items():
        if c == 1: rim.setdefault(a, []).append(b); rim.setdefault(b, []).append(a)
    P = [v.co.copy() for v in me.vertices]; front = [i for i, q in enumerate(rest) if i not in rim and abs(q.x) < 1.25 and 2.2 < q.y < 5.1 and q.z > .1]; edge = [i for i in rim if rims_too and len(rim[i]) == 2 and rest[i].z > .2 and abs(rest[i].x) < 1.2]
    for _ in range(16):
        Q = {i: P[i].lerp(sum((P[j] for j in rim[i]), V()) / 2, .5) for i in edge}; Q.update({i: P[i].lerp(sum((P[j] for j in nb[i]), V()) / len(nb[i]), .5) for i in (front if _ < 9 else front[:0])})
        for i, q in Q.items(): P[i] = q
    for v, q in zip(me.vertices, P): v.co = q
    me.update()

def overlay(g, m, where, out=.009, thick=.006, ease_=0):
    """a second layer cut from a garment that is already draped, so the two can never cross"""
    src = g.data; rest = [V(d.vector) * 10 for d in src.attributes['rest'].data]; nn = [v.normal.copy() for v in src.vertices]; F = [tuple(p.vertices) for p in src.polygons if all(where(rest[i]) for i in p.vertices)]
    ids = sorted({i for f in F for i in f}); at = {i: k for k, i in enumerate(ids)}; F = [tuple(at[i] for i in f) for f in F]; P = [src.vertices[i].co.copy() for i in ids]; N = [nn[i] for i in ids]; cnt = {}
    for f in F:
        for a, b in zip(f, f[1:] + f[:1]): q = (min(a, b), max(a, b)); cnt[q] = cnt.get(q, 0) + 1
    rim, nb = {}, [set() for _ in P]
    for (a, b), c in cnt.items(): nb[a].add(b); nb[b].add(a); c == 1 and (rim.setdefault(a, []).append(b), rim.setdefault(b, []).append(a))
    T = BVHTree.FromPolygons([v.co.copy() for v in src.vertices], [tuple(p.vertices) for p in src.polygons])
    for _ in range(12): Q = [p.lerp(sum((P[j] for j in rim[i]), V()) / len(rim[i]), .5) if i in rim else p.lerp(sum((P[j] for j in nb[i]), V()) / len(nb[i]), .4) for i, p in enumerate(P)]; P = Q
    for i, p in enumerate(P):   # back out to the cloth underneath, then clear of it
        h = T.ray_cast(p + N[i] * .05, -N[i], .1); q = h if h[0] and h[1].dot(N[i]) > .2 else T.find_nearest(p); d = (p - q[0]).dot(q[1]); P[i] = q[0] + (q[1] + N[i]).normalized() * max(out + ease_, min(d, .02) + out)
    for _ in range(2): P = [p if i in rim else p.lerp(sum((P[j] for j in nb[i]), V()) / len(nb[i]), .3) for i, p in enumerate(P)]
    o = obj('overlay', P, F, m); x = o.modifiers.new('t', 'SOLIDIFY'); x.thickness = thick; x.offset = 1; x = o.modifiers.new('u', 'SUBSURF'); x.levels = 1; x.render_levels = 2; return o

def flat_chest(P, c):
    """no bust: the front of the ribs becomes one even curve"""
    cap = np.interp(P[:, 1], [2.6, 3.6, 4.6, 5.3, 5.6], [c, c, c - .06, c - .28, 9]) - (P[:, 0] / 1.9) ** 2 * .55; w = (P[:, 2] > cap) & (np.abs(P[:, 0]) < 1.8) & (P[:, 1] > 2.6); P[w, 2] = cap[w] + (P[w, 2] - cap[w]) * .08

def rims(o):
    """the open edges of a garment as loops of points: neck, cuffs, hem"""
    me = o.data; n = {}
    for p in me.polygons:
        for e in p.edge_keys: n[e] = n.get(e, 0) + 1
    nx = {}
    for (a, b), c in n.items():
        if c == 1: nx.setdefault(a, []).append(b); nx.setdefault(b, []).append(a)
    seen, out = set(), []
    for s in nx:
        if s in seen: continue
        loop = [s]; seen.add(s)
        while True:
            q = [v for v in nx[loop[-1]] if v not in seen]
            if not q: break
            loop.append(q[0]); seen.add(q[0])
        out.append([o.matrix_world @ me.vertices[i].co for i in loop])
    return sorted(out, key=len, reverse=True)

def cord(pts, r, m, loop=False, smooth=2, flat=1, res=8):
    """a tube through points; flat below 1 makes a band"""
    pts = [V(p) for p in pts]
    for _ in range(smooth): pts = [(pts[i - 1] + pts[i] * 2 + pts[(i + 1) % len(pts)]) / 4 if loop or 0 < i < len(pts) - 1 else pts[i] for i in range(len(pts))]
    c = bpy.data.curves.new('cord', 'CURVE'); c.dimensions = '3D'; s = c.splines.new('NURBS'); s.points.add(len(pts) - 1)
    for a, p in zip(s.points, pts): a.co = (*p, 1)
    s.use_cyclic_u = loop; s.use_endpoint_u = not loop; s.order_u = 4; c.bevel_depth = r; c.bevel_resolution = 4; c.resolution_u = res; c.materials.append(m); return link('cord', c)

def tree(*os):
    """something to lay things on: the surface of these objects as they stand"""
    vs, fs = [], []
    for o in os:
        me = baked(o); n = len(vs); vs += [v.co.copy() for v in me.vertices]; fs += [tuple(n + i for i in p.vertices) for p in me.polygons]
    return BVHTree.FromPolygons(vs, fs)

def lay(t, pts, off, axis=None):
    """drops points onto a surface from outside. axis: point the rays aim at, per point"""
    out = []
    for p, aim in pts:
        p, aim = V(p), V(aim); h = t.ray_cast(p, (aim - p).normalized()); out.append(h[0] + h[1] * off if h[0] else aim)
    return out

# ---------- shared dressing ----------

def shell(prof, n=64, wob=lambda a, z: 0, sx=1, sy=1, bend=lambda z: (0, 0, 0)):
    """a turned shape with uneven edges: hats and caps"""
    vs, fs = [], []
    for j, (r, z) in enumerate(prof):
        for i in range(n): a = math.tau * i / n; b = bend(z); vs.append((r * sx * math.cos(a) + b[0], r * sy * math.sin(a) + b[1], z + b[2] + wob(a, j / (len(prof) - 1))))
    for j in range(len(prof) - 1):
        for i in range(n): k = (i + 1) % n; fs.append((j * n + i, j * n + k, (j + 1) * n + k, (j + 1) * n + i))
    return vs, fs

def stick(o, H): o.matrix_world = H @ o.matrix_world; return o

def brows(k, m, pts, n=260, r=.05, seed=2, lift=(0, 0), long=.012):
    """hairs along an arch above each eye, leaning outwards"""
    g = np.random.default_rng(seed); t = tree(k['skin']); out = []; H = k['H']
    for s, up in ((1, lift[0]), (-1, lift[1])):
        for _ in range(int(n * 2.2)):
            u = g.uniform(0, 1); q = u * (len(pts) - 1); i = min(int(q), len(pts) - 2); a = np.array(pts[i]) * (1 - q + i) + np.array(pts[i + 1]) * (q - i); a = a + (0, g.normal() * r * (1 - .6 * u) + up * math.sin(u * 2.4), 0)
            p = H @ b2w((a[0] * s, a[1], a[2] + .4)); h = t.ray_cast(p, H.to_3x3() @ V((0, 1, 0)))
            if not h[0]: continue
            d = (H.to_3x3() @ V((s * (.55 + .5 * u), -.45, .75 - 1.0 * u))).normalized(); L = long * g.uniform(.7, 1.2); out.append([h[0], h[0] + d * L * .5 + h[1] * .0012, h[0] + d * L])
    return strands(out, m, .0005, .0002)

def beard(k, m, where, length, n=5000, seed=4, pull=(0, -.55, -.85), curl=.004, spread=0, r=.0006, gather=None, part=0):
    """grows strands from the skin where(rest point) says so, combed downwards. length(rest point) in metres"""
    n = int(n * 2.6); r = min(r, .00055); g = np.random.default_rng(seed); me = baked(k['skin']); H = k['H'].to_3x3(); B0 = k['Q0']; cand = []
    for f in k['F']:
        c = B0[list(f)].mean(0); w = where(c)
        if w > 0: P4 = [k['posed'][i] for i in f]; ar = (P4[1] - P4[0]).cross(P4[2] - P4[0]).length; cand.append((w * ar, f, P4, c))
    W = np.array([c[0] for c in cand]); W /= W.sum(); out = []; T = tree(k['skin'])
    for i in g.choice(len(cand), n, p=W):
        _, f, P4, c = cand[i]; u, v = g.uniform(0, 1, 2); p = (P4[0].lerp(P4[1], u)).lerp(P4[3].lerp(P4[2], u), v); nrm = (P4[1] - P4[0]).cross(P4[2] - P4[0]).normalized(); L = length(c) * g.uniform(.45, 1.12); d = (H @ V(pull)).normalized(); ph = g.uniform(0, 6.28); lock = np.sin(np.array(c) * (31, 17, 23)).sum(); pts = [p]; q = p.copy()
        for s in range(9):
            t = (s + 1) / 9; q = q + (nrm * (.9 * (1 - t) ** 2 + .05) + d * (.35 + t) + V((math.sin(lock * 3 + t * 6), 0, math.cos(lock * 3 + t * 6))) * curl * 60 * t * .2).normalized() * (L / 9)
            if gather: a = gather(t, k); q = q.lerp(V((a.x, a.y, q.z)), .16 * t)
            h = T.find_nearest(q); 
            if h[0] and (q - h[0]).dot(h[1]) < .003: q = h[0] + h[1] * .003
            pts.append(q.copy())
        out.append(pts)
    return strands(out, m, r, .0003)

def fall(T, pts, step, n, wave, out=.012, seed=0, drift=(0, 0)):
    """carries a lock of hair on downwards from its last point, resting on whatever is below it"""
    pts = [V(p) for p in pts]; ph = seed * 1.7
    for i in range(n):
        p = pts[-1] + V((drift[0] * step + math.sin(i * .75 + ph) * wave, drift[1] * step + math.cos(i * .75 + ph) * wave * .6, -step)); h = T.find_nearest(p)
        if h[0]:
            d = (p - h[0]).dot(h[1])
            if d < out: p = p + h[1] * (out - d)
        pts.append(p)
    return pts

def soft(p, n=6):
    p = np.array(p, float)
    for _ in range(n): p[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4
    return p

def resample(p, n):
    p = np.array([tuple(v) for v in p]); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; t = np.linspace(0, d[-1], n); return np.c_[[np.interp(t, d, p[:, i]) for i in range(3)]].T

def person(spec):
    k = body(spec); bpy.context.scene.frame_set(POSED); r = [m for m in k['skin'].modifiers if m.type == 'SUBSURF'][0]; r.show_viewport = False; me = baked(k['skin']); k['posed'] = [v.co.copy() for v in me.vertices]; r.show_viewport = True; eyes(k, spec['iris'], spec['look']); return k

def done(k):
    """drops the rig, keeping the pose"""
    o = k['skin']; me = baked(o); o.modifiers.clear(); o.data = me; o.vertex_groups.clear(); x = o.modifiers.new('u', 'SUBSURF'); x.levels = x.render_levels = 1; bpy.data.objects.remove(k['rig']); q = bpy.data.objects.get('top'); q and bpy.data.objects.remove(q)

def rest_hand(s, x, y=-.33, z=.225, lead=(.1, -1, -.12)):
    """a hand laid flat on the counter"""
    q = 1 if s == 'l' else -1; return dict(wrist=(x, y, z + .022), elbow=(.7 * q, .55, .15), fingers=(lead[0], lead[1], lead[2]), palm=(0, -.1, -1), curl=[[.05, .15, .1, .1], [.1, .2, .1, .06], [.08, .22, .12, 0], [.12, .24, .12, -.05], [.16, .26, .12, -.12]])

# ---------- Ilsa, who sells magic ----------

def ilsa():
    def shape(P):
        grow(P, (0, 2.4, .2), (2, 1.3, 1.5), (.88, 1, .9)); push(P, (1.7, 5.2, 0), (.9, .8, .9), (-.14, -.02, 0)); limb(P, S0, E0, .88); limb(P, E0, W0, .9); grow(P, (0, 5.9, .1), (.6, .5, .6), (.86, 1, .88))
        push(P, (.52, 6.98, 1.15), .28, (.05, .05, .04)); push(P, (.5, 6.62, 1.0), .3, (-.07, 0, -.02)); push(P, (.3, 6.25, 1.2), (.3, .2, .4), (-.06, .02, 0)); grow(P, (.31, 7.29, 1.45), .24, (1.13, 1.2, 1))
        push(P, (.45, 7.33, 1.4), .12, (.01, .035, 0)); push(P, (.27, 6.66, 1.45), .12, (.03, .055, -.02)); push(P, (0, 6.62, 1.6), (.2, .06, .2), (0, .01, .03)); push(P, (0, 6.49, 1.55), (.2, .07, .2), (0, -.005, .035)); push(P, (.12, 6.9, 1.55), .09, (-.03, .01, 0)); push(P, (0, 7.05, 1.62), (.08, .3, .2), (0, 0, .03))
    pose = dict(waist=(.03, 0, .04), chest=(.05, -.05, .05), upper=(.03, 0, 0), neck=(-.02, .04, -.02), head=(.02, -.09, -.12),
                r=dict(clav=(0, .04, 0), wrist=(-.33, -.29, .385), elbow=(-.6, .3, -.8), fingers=(-.12, -.8, .42), palm=(.1, .35, 1), curl=[[-.1, 0, .1, .5], [.0, .1, .1, .12], [0, .1, .1, .02], [0, .1, .1, -.08], [0, .1, .1, -.2]], hold=dict(kind='ball', r=.05, along=.95)),
                l=rest_hand('l', .24, -.34, .215, (-.35, -1, -.05)))
    k = person(dict(male=-.45, fill=True, shape=shape, skin='d9a98c', iris='7a4ad0', look=(.05, -4, .75), pose=pose, paint=[
        ((.3, 7.33, 1.5), (.24, .13, .3), '6a3f78', .6), ((.55, 6.95, 1.2), (.26, .16, .4), 'cc7468', .45), ((0, 6.61, 1.6), (.27, .042, .25), '8a3048', .85), ((0, 6.5, 1.58), (.21, .05, .25), 'a03c54', .85), ((0, 6.95, 1.7), (.1, .08, .1), 'd08a78', .3), ((.5, 6.5, .9), (.25, .3, .4), 'b98068', .35)]))
    robe = cloth_mat('4a2684', '2c1458', sheen=.35); gold = plain('d8a43c', .3, .9)
    def flare(p, t, n):
        if t is None: return n * .25 * max(0, min(1, (3 - p[1]) / 3))
        w = max(0, t - .7); return n * (.05 + .62 * w ** 1.6) + np.array((0, -.34 * w ** 1.6, 0))
    g = garment(k, robe, sleeve=1.82, neck=lambda p: 6.02 - .16 * p[2], ease=lambda p, t: .2 if t is None else .15, flare=flare, pin=lambda p, t: 1 if p[1] > 5.55 and t is None else .12 if t is None and p[1] > 4 else 0, settle=50, loose=40)
    lp = rims(g); neck = max(lp, key=lambda q: sum(p.z for p in q) / len(q)); cuffs = [q for q in lp if abs(sum(p.x for p in q) / len(q)) > .15]
    cord(neck, .0055, gold, True, 8); [cord(q, .0055, gold, True) for q in cuffs[:2]]
    under = plain('c9b8dc', .8); T = tree(g, k['skin'])
    T2 = tree(g, k['skin']); c = lay(T2, [((0, -1, .456), (0, 0, .456))], .008)[0]
    o = obj('gem', *shell([(.0005, .012), (.012, .010), (.018, .003), (.018, 0)], 24), plain('9a3cff', .05, 0, .6, 1)); o.location = c; o.rotation_euler = (math.pi / 2 - .3, 0, 0); cord([c + V((.021 * math.cos(a), -.002, .021 * math.sin(a))) for a in np.linspace(0, math.tau, 24)[:-1]], .0035, gold, True)
    chain = lay(T2, [((.078 * math.cos(a), -1, .575 + .115 * math.sin(a)), (.05 * math.cos(a), .02, .575 + .115 * math.sin(a))) for a in np.linspace(math.pi - .12, math.tau + .12, 33)], .005); cord(chain, .0028, gold, smooth=1)
    for s in (-1, 1): cord(lay(T2, [((s * .021, -1, z), (s * .021, .2, z)) for z in np.linspace(.58, .1, 34)], .0035), .0026, gold)
    for z in np.arange(.40, .12, -.034):
        h = T2.ray_cast(V((0, -1, z)), V((0, 1, 0))); o = obj('button', *shell([(.0005, .006), (.0045, .0052), (.0075, .002), (.0078, -.002)], 20), gold); o.location = h[0] + h[1] * .001; o.rotation_euler = h[1].to_track_quat('Z', 'Y').to_euler()
    sash = [T2.ray_cast(V((x, -1, .25 + abs(x) * .15)), V((0, 1, 0)))[0] for x in np.linspace(-.125, .125, 26)]; band([q for q in sash if q], .019, .005, plain('6d3fae', .55), T2); [cord([q + V((0, -.004, d)) for q in sash if q], .0026, gold) for d in (-.019, .019)]
    # long silver hair, loose waves over both shoulders
    H = k['H']; G = []; g2 = random.Random(8)
    for i in range(150):
        a = g2.uniform(.98, math.pi) * g2.choice((1, -1)); u = g2.uniform(0, 1); w = 1 + .16 * u; p = []
        for y, f in ((8.25, .62), (8.05, .8), (7.75, .96), (7.4, 1.02), (7.0, 1.04), (6.6, 1.06)): p.append(H @ b2w((math.sin(a) * .8 * f * w, y, .22 + math.cos(a) * .98 * f * w)))
        front = abs(a) < 1.75; G.append(resample(fall(T2, p, .017, int((15 if front else 11) + 11 * g2.random()), .0055, .009 + .02 * u, i % 7, (math.copysign(.10 if front else .0, a), -.35 if front else .0)), 34))
    strands(clumps(G, 230, .0065, 3, .004, .3), hair_mat('b9bccb', 'f4f2f8'), .00042, .0002)
    G = [resample([H @ b2w((s * q[0], q[1], q[2])) for q in ((.12 + .1 * u, 8.2, 1.12), (.42 + .1 * u, 7.98, 1.2 - .1 * u), (.68 + .06 * u, 7.6, .98 - .1 * u), (.82, 7.2, .72 - .1 * u), (.88, 6.8, .6))], 20) for s in (1, -1) for u in np.linspace(0, 1, 9)]
    strands(clumps(G, 260, .0045, 5, .0015, .8), hair_mat('b9bccb', 'f4f2f8'), .00042, .0003)
    brows(k, hair_mat('6d6672'), [(.13, 7.5, 1.55), (.32, 7.575, 1.5), (.56, 7.52, 1.3)], 190, .0075, lift=(.0, .03), long=.008)
    orb(k['spec']['pose']['r']['hold']['at'], .05)
    hat(k, cloth_mat('3c1d70', '241046', sheen=.9), gold)
    done(k); return k

def hat(k, m, gold):
    H = k['H'] @ M.Translation(b2w((0, 7.98, .12))) @ M.Rotation(-.2, 4, 'X') @ M.Rotation(.05, 4, 'Y'); g = lambda z: max(0, z - .09)
    bend = lambda z: (g(z) ** 1.7 * 1.35, g(z) * .12, -g(z) ** 2 * 1.4); cr = lambda a, u: 0
    prof = [(.245, .004), (.243, .008), (.2, .006), (.155, .0), (.12, .004), (.108, .016), (.104, .035), (.1, .055), (.09, .085), (.078, .12), (.064, .155), (.05, .19), (.036, .23), (.022, .265), (.010, .29), (.001, .3)]
    vs, fs = shell(prof, 96, lambda a, u: (.022 * math.sin(a * 2 + .8) + .008 * math.sin(a * 5 + 1)) * max(0, 1 - u * 3.2), .92, 1.12, bend); q = []
    for x, y, z in vs: s = max(0, min(1, (z - .045) / .08)); d = .006 * s * math.sin(z * 85 + 2.5 * math.sin(math.atan2(y, x) * 2)) + .005 * s * noise.noise(V((x * 25, y * 25, z * 25))); r = max(.02, math.hypot(x, y)); q.append((x + x / r * d, y + y / r * d, z))
    o = obj('hat', q, fs, m); o.modifiers.new('s', 'SOLIDIFY').thickness = .005; x = o.modifiers.new('u', 'SUBSURF'); x.levels = x.render_levels = 2; stick(o, H)
    band = [H @ V((.1055 * .92 * math.cos(a) * 1.02, .1055 * 1.12 * math.sin(a) * 1.02, .03 + .002 * math.sin(3 * a))) for a in np.linspace(0, math.tau, 60)[:-1]]
    for d in (-.011, 0, .011): cord([p + (H.to_3x3() @ V((0, 0, d))) for p in band], .0055, plain('5a2a8a', .6) if d == 0 else gold, True)
    rim = [o.matrix_world @ V(q[i]) for i in range(96)]; cord(rim, .004, gold, True)
    s = [(math.sin(j * math.pi / 5) * (.022 if j % 2 == 0 else .010), 0, math.cos(j * math.pi / 5) * (.022 if j % 2 == 0 else .010)) for j in range(10)]; n = len(s); t = obj('star', [(x, y - d, z) for d in (0, .005) for x, y, z in s], [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)], plain('ffd45a', .3, .5, 1.2), False); t.matrix_world = H @ M.Translation((0, -.126, .03)) @ M.Rotation(-.15, 4, 'X')

def orb(c, r):
    """a glass ball with a small storm inside"""
    m, n, l, p = nodes('orb'); co = n.new('ShaderNodeTexCoord'); t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 26; t.inputs['Detail'].default_value = 5; t.inputs['Distortion'].default_value = 2.5; q = n.new('ShaderNodeValToRGB'); l.new(co.outputs['Object'], t.inputs['Vector']); l.new(t.outputs['Fac'], q.inputs[0])
    e = q.color_ramp.elements; e[0].position, e[0].color = .38, lin('3a14a0') + (1,); e[1].position, e[1].color = .66, lin('f0dcff') + (1,); x = e.new(.52); x.color = lin('9a5cff') + (1,); l.new(q.outputs[0], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = 1.7; p.inputs['Base Color'].default_value = lin('2a1060') + (1,); p.inputs['Roughness'].default_value = .04; p.inputs['Coat Weight'].default_value = 1
    vs, fs = shell([(max(.0004, r * math.sin(a)), -r * math.cos(a)) for a in np.linspace(0, math.pi, 33)], 48); o = obj('orb', vs, fs, m); o.location = c
    d = bpy.data.lights.new('orb', 'POINT'); d.energy = 1.6; d.color = lin('a878ff'); d.shadow_soft_size = .05; q = link('orb', d); q.location = V(c) + V((.02, -.05, .1))

# ---------- Varro, who sells armour ----------

def varro():
    def shape(P):
        limb(P, S0, E0, 1.42); limb(P, E0, W0, 1.36, .3); grow(P, (0, 4.4, .2), (2.2, 1.6, 1.8), (1.24, 1, 1.28)); push(P, (1.6, 5.3, 0), (.9, .7, .9), (.2, .06, 0)); push(P, (.8, 5.75, -.1), (.7, .4, .6), (.02, .22, 0)); grow(P, (0, 2.6, .4), (2, 1.6, 1.6), (1.26, 1, 1.35)); grow(P, (0, 5.95, .1), (.8, .7, .8), (1.42, 1, 1.32))
        push(P, (.62, 6.5, .7), .32, (.1, -.02, .02)); push(P, (0, 6.2, 1.35), (.3, .25, .3), (0, -.05, .1)); push(P, (.3, 7.52, 1.5), (.28, .1, .25), (0, -.05, .09)); push(P, (.12, 7.5, 1.5), (.12, .12, .2), (-.015, -.06, .05)); push(P, (0, 7.2, 1.55), (.1, .12, .2), (.03, 0, .08), False); push(P, (0, 6.95, 1.65), (.2, .13, .2), (0, 0, .05)); push(P, (.13, 6.9, 1.55), .1, (.05, 0, .02)); push(P, (.55, 6.95, 1.15), .25, (.05, .0, .05)); push(P, (.8, 7.1, .3), (.15, .3, .3), (.03, 0, 0))
    pose = dict(waist=(.05, 0, -.04), chest=(.07, .02, -.05), upper=(.03, 0, 0), neck=(.0, .0, .03), head=(.06, .05, .12),
                l=dict(clav=(0, -.04, 0), wrist=(.335, -.27, .36), elbow=(.9, .35, -.7), fingers=(-.28, -.95, .16), palm=(-.96, .28, .05), curl=[[.1, .1, .1, .35, -.5]] + [[.5, .5, .2]] * 4, hold=dict(kind='bar', r=.0155, along=.98)),
                r=dict(clav=(0, .03, -.02), wrist=(-.19, -.44, .214), elbow=(-1, -.05, .1), fingers=(1, -.36, -.16), palm=(-.12, .1, -1), curl=[[.1, .2, .2, .15], [.1, .22, .12, .05], [.12, .26, .14, 0], [.16, .3, .15, -.05], [.2, .34, .16, -.1]]))
    k = person(dict(male=1.25, shape=shape, skin='c4835e', iris='3f6a86', look=(.4, -5, .72), pose=pose, paint=[
        ((0, 7.0, 1.7), (.2, .2, .25), 'b2523c', .6), ((.45, 7.0, 1.3), (.28, .18, .4), 'b85f45', .5), ((0, 6.6, 1.6), (.28, .09, .25), '9a4a3e', .7), ((0, 8.4, .4), (.7, .4, .9), 'cc8f6c', .4), ((.3, 7.38, 1.5), (.25, .1, .2), '8a5440', .45), ((4.3, 2.0, 2.4), (.9, .9, .9), 'a86248', .4)]))
    shirt = cloth_mat('cfc1a2', 'a08e6c', sheen=.15, bump=.4)
    g = garment(k, shirt, sleeve=.93, neck=lambda p: 5.82 if p[2] < .2 or abs(p[0]) > .42 else 5.62 - 1.3 * (.42 - abs(p[0])), ease=lambda p, t: .16 if t is None else .2, flare=lambda p, t, n: n * (.16 if t and .15 < t < .85 else 0), pin=lambda p, t: 1 if p[1] > 5.35 and t is None else (.75 if t and t > .84 else 0), settle=50, grow_=.03)
    lp = rims(g); [cord(q, .011 if abs(sum(p.x for p in q) / len(q)) > .14 else .0045, shirt, True, 1) for q in lp[:4] if sum(p.z for p in q) / len(q) > .1]
    # leather apron, laid over the shirt
    T = tree(g); hide = cloth_mat('5e3419', '33190b', .5, .05, 260, bump=.5, vary=.5); vs, rows = [], []
    for z in np.linspace(.452, -.02, 26):
        half = .098 + .075 * min(1, max(0, (.452 - z) / .16)) ** 1.6; row = []
        for u in np.linspace(-1, 1, 25):
            x = u * half; h = T.ray_cast(V((x, -1, z)), V((0, 1, 0))); row.append(h[0].y if h[0] else 0)
        rows.append((z, half, row))
    A = np.array([q[2] for q in rows]); 
    for _ in range(5): B2 = np.minimum(A, np.pad(A, 1, 'edge')[:-2, 1:-1]); A = np.minimum(A, (np.pad(A, 1, 'edge')[:-2, 1:-1] + np.pad(A, 1, 'edge')[2:, 1:-1] + np.pad(A, 1, 'edge')[1:-1, :-2] + np.pad(A, 1, 'edge')[1:-1, 2:]) / 4)
    for (z, half, _), ys in zip(rows, A): vs += [(u * half, y - .008, z) for u, y in zip(np.linspace(-1, 1, 25), ys)]
    f = [(r * 25 + c, r * 25 + c + 1, (r + 1) * 25 + c + 1, (r + 1) * 25 + c) for r in range(25) for c in range(24)]; a = obj('apron', vs, f, hide); x = a.modifiers.new('s', 'SOLIDIFY'); x.thickness = .005; x.offset = 0
    at = lambda r, c: V(vs[r * 25 + c]) + V((0, -.004, 0)); edge = [at(r, 0) for r in range(25, -1, -1)] + [at(0, c) for c in range(1, 25)] + [at(r, 24) for r in range(1, 26)]; cord(edge, .0042, plain('3a1d0c', .5))
    inn = [at(r, 1) for r in range(25, 0, -1)] + [at(1, c) for c in range(1, 24)] + [at(r, 23) for r in range(1, 26)]; L = resample(inn, 150); th = plain('d8b06a', .7)
    for i in range(0, 149, 2): cord([V(L[i]) + V((0, -.0015, 0)), (V(L[i]) + V(L[i + 1])) / 2 + V((0, -.0025, 0)), V(L[i + 1]) + V((0, -.0015, 0))], .0009, th, smooth=0, res=2)
    T = tree(g, k['skin'], a); brass = plain('d09a3e', .28, 1); strap = plain('4a2611', .5); q = k['T']['upper']
    for s in (1, -1):
        c = 2 if s < 0 else 22; p0 = at(1, c); pts = [at(2, c) + V((0, -.002, 0)), p0 + V((0, -.002, .004))]
        for an in np.linspace(.6, 2.5, 15): o_ = V((s * (.098 + .02 * math.sin(an)), 0, .40)); d = V((0, -math.cos(an), math.sin(an))); h = T.ray_cast(o_ + d * .6, -d); pts.append(h[0] + h[1] * .006) if h[0] else None
        band(pts, .017, .005, strap, T); b = shell([(.0005, .006), (.009, .005), (.0125, .001), (.0125, -.002)], 20); o = obj('stud', *b, brass); o.location = p0 + V((0, -.006, 0)); o.rotation_euler = (math.pi / 2, 0, 0)
    pocket = [at(r, c) for r, c in ((13, 7), (13, 17))]
    # red beard in two plaits, with brass rings
    red, hot = '9c3f12', 'd8742a'; hm = hair_mat(red, hot)
    def chin(c): x, y, z = abs(c[0]), c[1], c[2]; return 1.0 if z > .55 and ((y < 6.5 and y > 5.98 and z > .5) or (6.5 <= y < 6.78 + .5 * x and x > .34 + .0 * y) or (6.5 <= y < 6.95 and x > .55)) and not (x < .26 and 6.5 < y < 6.72) else 0
    beard(k, hm, chin, lambda c: .035 + .055 * max(0, 1 - abs(c[0]) * 1.5) * (c[1] < 6.55), 9000, 4, (0, -.35, -.95), .004)
    beard(k, hm, lambda c: 1 if abs(c[0]) < .36 and 6.7 < c[1] < 6.84 + .0 * c[0] and c[2] > 1.3 else 0, lambda c: .03 + .05 * abs(c[0]), 2600, 9, (0, -.6, -.8), .002)
    H = k['H']; T = tree(k['skin'], g, a)
    for s in (1, -1): braid(front_fall(T, H @ b2w((s * .2, 6.05, 1.95)), .012, 14, .013), hm, .0135, brass, s)
    moust = [resample([H @ b2w((s * a, y, z)) for a, y, z in ((.04, 6.76, 1.72), (.2, 6.74, 1.68), (.4, 6.58, 1.52), (.52, 6.32, 1.38), (.5, 6.1, 1.32))], 18) for s in (1, -1)]; strands(clumps(moust, 420, .0058, 4, .002, .25), hm, .0006, .0002)
    brows(k, hm, [(.1, 7.5, 1.6), (.3, 7.58, 1.6), (.62, 7.5, 1.35)], 300, .022, long=.011)
    # his hammer, over the shoulder
    h = k['spec']['pose']['l']['hold']; c, ax = h['at'], h['axis']; ax = ax if ax.z > 0 else -ax; wd = cloth_mat('7a4a24', '4a2a12', .55, 0, 120, bump=.3); steel = cloth_mat('9aa2ac', '5a616c', .3, 0, 60, bump=.35)
    for n in steel.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED': n.inputs['Metallic'].default_value = 1
    X, Yy = ax.orthogonal().normalized(), None; X = (V((1, .25, 0)) - ax * V((1, .25, 0)).dot(ax)).normalized(); R3 = M((X, ax.cross(X), ax)).transposed().to_4x4(); W4 = M.Translation(c) @ R3
    vs, fs = shell([(.0005, -.17), (.017, -.17), (.0185, -.15), (.0155, -.1), (.0155, .12), (.0135, .2), (.0135, .37), (.0005, .372)], 20); stick(obj('shaft', vs, fs, wd), W4); [stick(obj('wrap', *shell([(.0162, z - .004), (.0178, z), (.0162, z + .004)], 20), strap), W4) for z in np.arange(-.145, -.075, .0085)]
    pr = [(-.088, .03), (-.083, .036), (-.055, .036), (-.045, .028), (.045, .028), (.055, .036), (.083, .036), (.088, .03)]; vs, fs = [], []
    for x, q in pr: vs += [(x, y, z + .31) for y, z in ((q, q * .55), (q * .55, q), (-q * .55, q), (-q, q * .55), (-q, -q * .55), (-q * .55, -q), (q * .55, -q), (q, -q * .55))]
    fs = [(i * 8 + j, i * 8 + (j + 1) % 8, i * 8 + 8 + (j + 1) % 8, i * 8 + 8 + j) for i in range(7) for j in range(8)] + [tuple(range(7, -1, -1)), tuple(range(56, 64))]; o = stick(obj('head', vs, fs, steel, False), W4); x = o.modifiers.new('b', 'BEVEL'); x.width = .003; x.segments = 2
    for x in (-.018, .018): stick(obj('ring', *shell([(.0295, -.004), (.0315, -.002), (.0315, .002), (.0295, .004)], 8), brass, False), W4 @ M.Translation((x, 0, .31)) @ M.Rotation(math.pi / 2, 4, 'Y') @ M.Rotation(math.pi / 8, 4, 'Z'))
    done(k); return k

def front_fall(T, p, step, n, out):
    """hangs straight down in front of whatever is there"""
    q = [V(p)]
    for _ in range(n): c = q[-1] + V((0, .004, -step)); h = T.ray_cast(V((c.x, -1, c.z)), V((0, 1, 0))); c.y = min(c.y, h[0].y - out) if h[0] else c.y; q.append(c)
    return q

def band(pts, w, t, m, T):
    """a flat strap following points, lying on the surface T"""
    p = resample(pts, 40); vs, fs = [], []; hn = [T.find_nearest(V(q))[1] or V((0, -1, 0)) for q in p]
    for _ in range(8): hn = [(hn[max(0, i - 1)] + hn[i] + hn[min(39, i + 1)]).normalized() for i in range(40)]
    for i in range(40):
        a, b = V(p[max(0, i - 1)]), V(p[min(39, i + 1)]); d = (b - a).normalized(); n = hn[i]; s = d.cross(n).normalized(); c = V(p[i]); n = s.cross(d); n = n if n.dot(hn[i]) > 0 else -n; vs += [c - s * w, c + s * w, c + s * w + n * t, c - s * w + n * t]
    for i in range(39): fs += [(i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j) for j in range(4)]
    fs += [(3, 2, 1, 0), (156, 157, 158, 159)]; o = obj('band', vs, fs, m); x = o.modifiers.new('b', 'BEVEL'); x.width = .0012; x.segments = 2; return o

def braid(path, m, r, ring, seed=1):
    """a three-strand plait along a path, tied off with a ring"""
    p = resample(path, 60); G = []
    for q in range(3):
        g = []
        for i in range(60):
            t = i / 59; a = t * 15 + q * math.tau / 3; k = r * (1 - .35 * t); g.append(p[i] + np.array((math.sin(a) * k, math.sin(2 * a) * k * .45 - .002, 0)))
        G.append(g)
    strands(clumps(G, 420, r * .34, seed + 7, .0008, .75), m, .0005, .0003); e = V(p[-1]); d = (V(p[-1]) - V(p[-4])).normalized(); vs, fs = shell([(r * .62, -.008), (r * .8, -.008), (r * .84, 0), (r * .8, .008), (r * .62, .008)], 24); o = obj('ring', vs, fs, ring); o.location = e; o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    tuft = [resample([e, e + d * .02, e + d * .04 + V((0, -.002, 0))], 10)]; strands(clumps(tuft, 500, r * .3, seed + 5, .003, 1.6), m, .0005, .0002)

# ---------- the Gemwright, old and exact ----------

def cut_gem(at, r, col, turn_=(0, 0, 0), glow=.35, clear=.35):
    """a brilliant cut: table, crown, girdle and pavilion"""
    vs, fs = [], []; ring_ = lambda q, z, o, n=8: vs.extend([(q * r * math.cos(math.tau * (i + o) / n), q * r * math.sin(math.tau * (i + o) / n), z * r) for i in range(n)])
    ring_(.56, .36, .5); ring_(.84, .2, 0); ring_(1, .0, .5); ring_(.55, -.45, 0); vs.append((0, 0, -.86 * r)); fs.append(tuple(range(8)))
    for a, b, o in ((0, 8, 1), (8, 16, 0), (16, 24, 1)):
        for i in range(8): j = (i + 1) % 8; fs += [(a + i, b + (i + (o if o else 0)) % 8, a + j), (a + j, b + (i + (o if o else 0)) % 8, b + (j + (o if o else 0)) % 8)]
    fs += [(24 + i, 32, 24 + (i + 1) % 8) for i in range(8)]
    m, n, l, p = nodes('gem'); p.inputs['Base Color'].default_value = lin(col) + (1,); p.inputs['Roughness'].default_value = .03; p.inputs['Coat Weight'].default_value = 1; p.inputs['Transmission Weight'].default_value = clear; p.inputs['IOR'].default_value = 1.9; p.inputs['Emission Color'].default_value = lin(col) + (1,); p.inputs['Emission Strength'].default_value = glow
    o = obj('gem', vs, fs, m, False); bpy.context.view_layer.update(); o.location = at; o.rotation_euler = turn_; return o

def gemwright():
    def shape(P):
        limb(P, S0, E0, .84); limb(P, E0, W0, .82); grow(P, (0, 4, .2), (2.2, 2.2, 1.8), (.92, 1, .9)); push(P, (1.7, 5.2, 0), (.9, .8, .9), (-.12, -.12, .1)); push(P, (0, 5.2, -.7), (1.2, 1.2, .8), (0, .05, -.18), False); push(P, (.75, 4.3, 1.2), (.7, .7, .5), (0, 0, -.25)); grow(P, (0, 6.0, .1), (.6, .55, .6), (.84, 1, .86))
        push(P, (.52, 6.72, 1.0), .24, (-.1, 0, -.06)); push(P, (.55, 7.0, 1.2), (.2, .14, .25), (.045, .02, .05)); push(P, (.3, 7.5, 1.5), (.3, .1, .25), (0, .0, .07)); push(P, (.3, 7.27, 1.5), (.2, .12, .2), (0, -.0, -.035)); push(P, (0, 7.15, 1.6), (.1, .16, .25), (0, 0, .13), False); push(P, (0, 6.95, 1.66), (.14, .12, .22), (0, -.07, .12), False); push(P, (0, 6.25, 1.35), (.22, .2, .3), (0, -.06, .06), False)
        grow(P, (.85, 7.1, .25), (.2, .42, .35), (1.1, 1.24, 1.15)); push(P, (.85, 6.75, .35), (.1, .1, .2), (.01, -.09, 0)); push(P, (.25, 6.66, 1.45), .12, (.02, .02, 0))
        for y in (7.72, 7.84, 7.97): w = np.exp(-((P[:, 1] - y - .03 * np.cos(P[:, 0] * 5)) / .02) ** 2) * np.exp(-(P[:, 0] / .42) ** 4) * (P[:, 2] > .9); P[:, 2] -= w * .035
        for a in (0, .5, 1): x = np.abs(P[:, 0]); ln = 7.29 + (x - .52) * (a - .5) * .9; w = np.exp(-((P[:, 1] - ln) / .022) ** 2) * np.exp(-((x - .62) / .09) ** 4) * (P[:, 2] > .6); P[:, 2] -= w * .03; P[:, 0] -= np.sign(P[:, 0]) * w * .02
        x = np.abs(P[:, 0]); w = np.exp(-((x - .24 - (6.95 - P[:, 1]) * .42) / .035) ** 2) * np.exp(-((P[:, 1] - 6.78) / .2) ** 4) * (P[:, 2] > .9); P[:, 2] -= w * .045
        flat_chest(P, 1.2)
    pose = dict(waist=(.1, 0, .03), chest=(.13, 0, .04), upper=(.12, 0, .02), neck=(.02, .02, .03), head=(-.06, .1, .22),
                l=dict(clav=(0, -.05, 0), wrist=(.232, -.375, .505), elbow=(.8, .35, -.75), fingers=(-.45, -.5, .75), palm=(-.8, -.35, -.35), curl=[[.2, .3, .2, 0, 0], [.7, .7, .4, 0, 0], [.75, .85, .4, 0], [.6, .75, .4, -.03], [.4, .6, .35, -.08]], pinch=.043),
                r=rest_hand('r', -.21, -.37, .215, (.4, -1, -.05)))
    k = person(dict(male=.95, shape=shape, skin='7d4d33', iris='5a3a18', look=(.2, -1.1, .66), pose=pose, paint=[
        ((0, 6.98, 1.75), (.18, .2, .25), '8f5038', .45), ((.3, 7.3, 1.5), (.26, .16, .3), '55301f', .55), ((0, 6.6, 1.6), (.26, .08, .25), '7a4238', .75), ((.5, 6.7, 1.0), (.2, .25, .3), '633c28', .45), ((0, 8.3, .5), (.7, .4, .9), '8f5d40', .4)]))
    coat = cloth_mat('1f5b3b', '0d3320', sheen=.15, bump=.35); trim = plain('caa045', .32, .9); shirt = cloth_mat('d8ccb0', 'a89a78', sheen=.1)
    u = garment(k, shirt, sleeve=.3, neck=lambda p: 6.0, ease=.1, pin=lambda p, t: 1, settle=1, loose=60)
    g = garment(k, coat, sleeve=1.9, neck=lambda p: 5.95 if p[2] < .2 else 5.8, keep=lambda b: b[2] < .4 or abs(b[0]) > .2 + max(0, b[1] - 3.4) * .13, ease=lambda p, t: .2 if t is None else .2, flare=lambda p, t, n: n * (.16 * max(0, t - .9) if t else 0) + (np.array((0, 0, 0))), pin=lambda p, t: 1 if t is None and (p[1] > 5.35 or (p[2] > .3 and abs(p[0]) < .55 + max(0, p[1] - 3.4) * .13)) else .35 if t is None else 0, settle=50, thick=.007, stiff=1.6)
    lp = [q for q in rims(g) if len(q) > 20]; [cord(q, .0052, trim, True, 7) for q in lp[:3]]; T = tree(u, g, k['skin']); tu = tree(u); cord(lay(tu, [((.004, -1, z), (.004, .2, z)) for z in np.linspace(.545, .1, 30)], .0015), .0016, plain('8f8060', .9))
    for z in np.arange(.36, .12, -.036): h = tu.ray_cast(V((.016, -1, z)), V((0, 1, 0))); o = obj('button', *shell([(.0005, .003), (.004, .0042), (.0068, .0035), (.0072, -.002)], 20), plain('6a4424', .5)); o.location = h[0] + h[1] * .001; o.rotation_euler = h[1].to_track_quat('Z', 'Y').to_euler()
    # the hood, thrown back over the shoulders in folds
    rolls = []
    for j, (r, dz, dy, th) in enumerate(((.112, .0, .0, .024), (.128, -.016, .012, .022), (.142, -.036, .02, .017))):
        q = []
        for a in np.linspace(-2.2, 2.2, 34): p_ = k['T']['upper'] @ V((math.sin(a) * r * 1.08, .035 + dy + math.cos(a) * r, .585 + dz + .012 * math.sin(a * 5 + j) - .05 * max(0, abs(a) - 1.3))); q.append(p_)
        rolls.append(q)
    vs, fs = [], []; prof = [(rolls[0], -.012, .012), (rolls[0], 0, .03), (rolls[0], .016, .022), (rolls[1], .004, .012), (rolls[1], .017, .014), (rolls[2], .006, .0), (rolls[2], .018, .004), (rolls[2], .024, -.03)]
    for line, o_, up in prof:
        for i, p_ in enumerate(line): c_ = k['T']['upper'] @ V((0, .035, .585)); d = p_ - c_; d.z = 0; d.normalize(); e = math.sin(math.pi * i / 33) ** .4; vs.append(p_ + d * o_ + V((0, 0, up * e)))
    n = 34; fs = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(len(prof) - 1) for i in range(n - 1)]; h = obj('hood', vs, fs, coat); x = h.modifiers.new('s', 'SOLIDIFY'); x.thickness = .008; x = h.modifiers.new('u', 'SUBSURF'); x.levels = x.render_levels = 2
    # white beard, trimmed to a point; hair only at the sides
    white = hair_mat('b8b2a6', 'f4f0e6'); H = k['H']
    def chin(c): x, y, z = abs(c[0]), c[1], c[2]; return 1.0 if z > .5 and ((5.98 < y < 6.42 and z > .55) or (6.42 <= y < 6.62 + .55 * x and x > .3) or (6.42 <= y < 7.0 and x > .56)) else 0
    beard(k, white, chin, lambda c: .022 + .085 * max(0, 1 - abs(c[0]) * 1.9) * (c[1] < 6.5), 12000, 6, (0, -.45, -.9), .002, gather=lambda t, k: k['H'] @ b2w((0, 5.6, 1.75)), r=.0007)
    ms = [resample([H @ b2w((s * a + o_ * .3, y - o_, z)) for a, y, z in ((.02, 6.82, 1.8), (.18, 6.79, 1.76), (.36, 6.64, 1.62), (.45, 6.44, 1.52), (.45, 6.24, 1.5))], 24) for s in (1, -1) for o_ in (0, .07, .14)]; ms = [soft(q) for q in ms]; strands(clumps(ms, 420, .0042, 4, .0012, .25), white, .0005, .0002)
    beard(k, white, lambda c: 1 if c[2] < .55 and 6.75 < c[1] < 7.75 - .25 * max(0, c[2]) and not (abs(c[0]) > .72 and 6.8 < c[1] < 7.45 and c[2] > .05) else 0, lambda c: .03, 9000, 12, (0, .25, -1), .006, r=.0007)
    brows(k, white, [(.1, 7.48, 1.6), (.3, 7.55, 1.6), (.58, 7.45, 1.35)], 330, .02, lift=(.03, 0), long=.014)
    # a loupe on a leather strap, over the eye on the gem's side
    brass = plain('c8963c', .25, 1); lea = plain('3a2012', .55); eye = H @ b2w(k['J']['l-eye']); f = (H.to_3x3() @ V((.04, -1, 0))).normalized(); R3 = f.to_track_quat('Z', 'Y').to_matrix().to_4x4(); base = eye + f * .012
    for prof, m in (([(.0165, 0), (.0205, .001), (.0215, .006), (.019, .012), (.019, .026), (.0215, .029), (.0215, .034), (.0185, .035), (.0175, .03)], brass), ([(.0005, .0315), (.01, .031), (.0178, .029)], plain('a8e4ff', .03, 0, .35, 1))): stick(obj('loupe', *shell(prof, 40), m), M.Translation(base) @ R3)
    sk = tree(k['skin']); mid = H @ b2w((0, 7.72, .2)); st = []
    for a in np.linspace(-math.pi, math.pi, 60)[:-1]: d = (H.to_3x3() @ V((math.sin(a), -math.cos(a), .04 - .06 * math.cos(a)))).normalized(); q = sk.ray_cast(mid + d * .4, -d); st.append(q[0] + q[1] * .0025) if q[0] else None
    band(st + st[:1], .0055, .0025, lea, sk); top = sk.ray_cast(H @ b2w((.36, 7.72, 4)), H.to_3x3() @ V((0, 1, 0)))[0]; cord([top + V((0, -.004, 0)), top.lerp(base, .5) + V((.0, -.02, .004)), base + f * .02 + V((0, 0, .02))], .0028, brass); p_ = obj('plate', *shell([(.0005, .004), (.009, .0035), (.0105, 0)], 24), brass); p_.location = top; p_.rotation_euler = (math.pi / 2, 0, 0)
    # the gem between finger and thumb
    a, b = tip(k, 'l', 1), tip(k, 'l', 2); c = (a + b) / 2; ax = (b - a).normalized(); zz = (V((0, -.8, .6)) - ax * V((0, -.8, .6)).dot(ax)).normalized(); o = cut_gem(c, .0275, 'e0102e', (0, 0, 0), .22, 0); o.matrix_world = M.Translation(c) @ M((ax, zz.cross(ax), zz)).transposed().to_4x4(); d = bpy.data.lights.new('gem', 'POINT'); d.energy = .03; d.color = lin('ff5a6a'); d.shadow_soft_size = .02; link('gem', d).location = c + V((0, -.06, .03))
    chain = lay(tree(u), [((.05 * math.cos(q), -1, .5 + .16 * math.sin(q)), (.05 * math.cos(q), .1, .5 + .16 * math.sin(q))) for q in np.linspace(math.pi, math.tau, 25)], .004); cord(chain, .0026, trim); cut_gem(chain[12] + V((0, -.008, -.012)), .014, '30d080', (1.45, 0, 0), .4)
    done(k); return k

# ---------- the Pawnbroker, round and pleased ----------

def pawnbroker():
    def shape(P):
        limb(P, S0, E0, 1.34); limb(P, E0, W0, 1.24); grow(P, (0, 2.4, .3), (2.4, 2.1, 1.9), (1.5, 1, 1.62)); grow(P, (0, 4.5, .3), (2, 1.2, 1.7), (1.16, 1, 1.25)); push(P, (1.5, 5.3, 0), (.9, .6, .9), (.05, -.04, 0)); grow(P, (0, 5.95, .2), (.9, .6, .9), (1.35, .95, 1.3))
        push(P, (.55, 6.7, 1.0), .36, (.21, -.03, .1)); push(P, (.48, 6.95, 1.3), (.22, .17, .22), (.07, .06, .12)); push(P, (0, 6.1, 1.0), (.65, .28, .55), (0, -.17, .18), False); push(P, (.6, 6.3, .7), .4, (.22, -.06, .08)); push(P, (.8, 6.8, .5), (.25, .4, .4), (.07, 0, 0)); push(P, (.28, 6.22, 1.15), (.4, .25, .4), (.07, -.05, .09)); grow(P, (0, 6.95, 1.62), (.17, .14, .22), (1.35, 1.1, 1.3)); push(P, (0, 7.12, 1.6), (.1, .14, .2), (0, 0, .03))
        flat_chest(P, 1.78); push(P, (.27, 6.63, 1.45), .14, (.07, .09, -.03)); push(P, (.31, 7.17, 1.55), (.2, .07, .2), (0, .035, .03)); push(P, (.33, 7.52, 1.5), (.25, .1, .2), (0, .06, .02)); grow(P, (.31, 7.29, 1.45), .2, (1.03, 1.0, 1)); push(P, (.8, 7.05, .3), (.12, .3, .3), (.03, -.02, 0))
    pose = dict(waist=(.04, 0, .06), chest=(.05, .05, .06), upper=(.03, 0, 0), neck=(0, -.03, -.03), head=(.0, -.12, -.1),
                r=dict(clav=(0, .06, 0), wrist=(-.31, -.33, .43), elbow=(-.9, .25, -.75), fingers=(.2, -.45, .9), palm=(.62, -.72, -.3), curl=[[.2, .3, .2, 0, 0], [.7, .7, .4, 0, 0], [.55, .7, .4, .02], [.4, .6, .35, -.03], [.28, .45, .3, -.1]], pinch=.043),
                l=dict(wrist=(.33, -.33, .283), elbow=(1, .4, .0), fingers=(-.45, -.9, -.1), palm=(-.05, -.12, -1), curl=[[.2, .3, .3, .25], [.35, .45, .3, .1], [.4, .5, .3, .02], [.4, .5, .3, -.06], [.4, .5, .3, -.16]]))
    k = person(dict(male=.55, shape=shape, skin='cf9670', iris='5b3a1c', look=(-.15, -4, .8), pose=pose, paint=[
        ((0, 6.95, 1.75), (.2, .18, .25), 'c0604a', .6), ((.5, 6.92, 1.3), (.27, .2, .4), 'c9654c', .65), ((0, 6.6, 1.6), (.33, .08, .25), 'a34c44', .8), ((.3, 7.38, 1.5), (.24, .1, .2), 'a56a4c', .35), ((.55, 6.35, .9), (.4, .3, .5), 'b88462', .4)]))
    shirt = cloth_mat('d9cba6', '8a2a2a', stripes=5.5, sheen=.2); vel = cloth_mat('3f2358', '1f0f30', sheen=.9, vary=.5); gold = plain('ffc84a', .32, .85)
    g = garment(k, shirt, sleeve=1.8, neck=5.8, ease=lambda p, t: .12 if t is None else .16, flare=lambda p, t, n: n * (.2 * math.exp(-((t - 1.3) / .32) ** 2) if t else 0), pin=lambda p, t: 1 if p[1] > 5.4 and t is None else (.7 if t and t > 1.7 else .7 if t is None else 0), settle=50, grow_=.03, loose=40)
    lp = rims(g); [cord(q, .006, plain('d9cba6', .8), True) for q in lp[:4] if abs(sum(p.x for p in q) / len(q)) > .15]
    v = overlay(g, vel, lambda b: (along_arm(tuple(b)) or 0) < .05 and (b[1] < 5.3 or math.hypot(b[0], b[2] - .1) > .86) and (b[2] < .3 or abs(b[0]) > max(.0, (b[1] - 3.9) * .36))); tv = tree(v); [cord([(lambda h: h[0] + h[1] * .0015)(tv.find_nearest(p)) for p in q], .0055, gold, True, 5) for q in rims(v) if len(q) > 20]
    T = tree(g, v, k['skin'])
    for z in (.345, .285, .225): h = T.ray_cast(V((.006, -1, z)), V((0, 1, 0))); o = obj('button', *shell([(.0005, .008), (.007, .007), (.0105, .002), (.0105, -.002)], 24), gold); o.location = h[0] + h[1] * .003; o.rotation_euler = h[1].to_track_quat('Z', 'Y').to_euler()
    # a silk neckcloth, tied, with a pin
    silk = cloth_mat('b3261e', '6d100e', .5, .3, bump=.12); U = k['T']['upper']; q = [U @ V((math.sin(a) * .092, .012 - math.cos(a) * .098, .575 + .012 * math.cos(a) * -1 + .004 * math.sin(a * 6))) for a in np.linspace(0, math.tau, 48)[:-1]]
    vs, fs = [], []
    for j, (d, z) in enumerate(((-.004, .03), (.006, .032), (.013, .02), (.010, .011), (.018, .0), (.014, -.010), (.02, -.022), (.012, -.034))):
        for i, p_ in enumerate(q): c_ = U @ V((0, .012, .575)); o_ = p_ - c_; o_.z = 0; o_.normalize(); vs.append(p_ + o_ * (d + .003 * math.sin(i * .9 + j * 1.3)) + V((0, 0, z + .003 * math.sin(i * .5 + j))))
    n = len(q); fs = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(7) for i in range(n)]; o = obj('neckcloth', vs, fs, silk); x = o.modifiers.new('s', 'SOLIDIFY'); x.thickness = .004; x = o.modifiers.new('u', 'SUBSURF'); x.levels = x.render_levels = 2
    kn = U @ V((0, -.118, .548)); vs, fs = shell([(.004, .024), (.02, .02), (.025, .004), (.021, -.014), (.007, -.021)], 32, lambda a, u: .002 * math.sin(a * 5)); o = obj('knot', vs, fs, silk); o.location = kn; o.rotation_euler = (.2, 0, 0); x = o.modifiers.new('u', 'SUBSURF'); x.levels = x.render_levels = 1
    T = tree(g, v)
    for s, L in ((-1, .13), (1, .105)):
        vs, fs = [], []; W_ = 13
        for i in range(16):
            u = i / 15; w = .009 + .026 * u ** .7; cx = s * (.006 + .034 * u); z = kn.z - .012 - L * u
            for j in range(W_): e = j / (W_ - 1) * 2 - 1; x = cx + e * w; h = T.ray_cast(V((x, -1, z)), V((0, 1, 0))); y = (h[0].y if h[0] else kn.y) - .006 - .004 * math.cos(e * 7 + s) - (.012 * (1 - u) ** 2); vs.append((x, min(y, kn.y + .02 + 9 * (u > .15)), z + .004 * e * s))
        fs = [(i * W_ + j, i * W_ + j + 1, (i + 1) * W_ + j + 1, (i + 1) * W_ + j) for i in range(15) for j in range(W_ - 1)]; o = obj('tail', vs, fs, silk); x = o.modifiers.new('sm', 'SMOOTH'); x.iterations = 3; x = o.modifiers.new('s', 'SOLIDIFY'); x.thickness = .003; x = o.modifiers.new('u', 'SUBSURF'); x.levels = x.render_levels = 2
    cut_gem(kn + V((0, -.026, 0)), .009, 'ffd04a', (1.4, 0, 0), .5)
    # moustache waxed into curls, a small tuft, hair under the cap
    H = k['H']; dark = hair_mat('2a1710', '6a4028'); ms = [resample([H @ b2w((s * a, y, z)) for a, y, z in ((.03, 6.78, 1.76), (.2, 6.8, 1.74), (.42, 6.74, 1.6), (.62, 6.78, 1.44), (.74, 6.92, 1.36), (.7, 7.04, 1.38), (.62, 7.0, 1.42))], 26) for s in (1, -1)]; strands(clumps(ms, 700, .0038, 4, .0008, .15), dark, .0006, .0002)
    beard(k, dark, lambda c: 1 if abs(c[0]) < .11 and 6.2 < c[1] < 6.42 and c[2] > 1.2 else 0, lambda c: .02, 1200, 3, (0, -.4, -.9), .001, gather=lambda t, k: k['H'] @ b2w((0, 6.0, 1.75)), r=.0006)
    beard(k, dark, lambda c: 1 if ((c[2] < .4 and 6.7 < c[1] < 7.9) or (c[2] < .75 and 7.35 < c[1] < 7.9)) and not (abs(c[0]) > .74 and 6.8 < c[1] < 7.45) and abs(c[0]) > .3 else 0, lambda c: .04, 11000, 12, (0, .5, -.8), .008, r=.0008)
    brows(k, dark, [(.1, 7.58, 1.6), (.3, 7.68, 1.58), (.6, 7.56, 1.3)], 330, .022, lift=(0, .05), long=.012)
    # a slouched velvet cap with a tassel
    K = H @ M.Translation(b2w((0, 7.92, .3))) @ M.Rotation(-.22, 4, 'X') @ M.Rotation(.08, 4, 'Y'); cap = cloth_mat('7a1a24', '3c0a12', sheen=1, vary=.5)
    vs, fs = shell([(.0905, -.012), (.0905, .012), (.093, .022), (.114, .034), (.128, .05), (.12, .066), (.09, .076), (.045, .08), (.001, .081)], 72, lambda a, u: 0, 1.03, 1.42, lambda z: (max(0, z - .02) * .32, max(0, z - .02) * .1, -max(0, z - .03) * .1)); vs = [(x * (1 + .012 * math.sin(math.atan2(y, x) * 13) * (z > .02)), y * (1 + .012 * math.sin(math.atan2(y, x) * 13) * (z > .02)), z) for x, y, z in vs]
    o = stick(obj('cap', vs, fs, cap), K); x = o.modifiers.new('s', 'SOLIDIFY'); x.thickness = .005; x.offset = 1; x = o.modifiers.new('u', 'SUBSURF'); x.levels = x.render_levels = 2
    for z in (-.012, .013): cord([K @ V((.097 * math.cos(a), .094 * 1.42 * math.sin(a), z)) for a in np.linspace(0, math.tau, 60)[:-1]], .0036, gold, True)
    top = K @ V((.03, .01, .074)); q = [top, top + V((.05, -.01, .008)), top + V((.095, -.02, -.025)), top + V((.115, -.03, -.075)), top + V((.117, -.032, -.105))]; cord(q, .0028, gold); e = q[-1]; o = obj('bead', *shell([(.0005, .009), (.007, .005), (.0085, 0), (.007, -.006), (.0005, -.008)], 20), gold); o.location = e; strands(clumps([resample([e, e + V((0, 0, -.025)), e + V((.002, 0, -.052))], 10)], 420, .0034, 2, .001, 1.5), hair_mat('c08a2c', 'f4d27a'), .0005, .0004)
    # the coin
    a, b = tip(k, 'r', 1), tip(k, 'r', 2); c = (a + b) / 2; N = (b - a).normalized(); up = (V((0, 0, 1)) - N * N.z).normalized(); zz = (V((.12, -1, .1)) - N * V((.12, -1, .1)).dot(N)).normalized(); coin(c, zz, .0235, gold)
    r3 = random.Random(4); p_, _ = palm_point(k['T'], k['B'], 'l', 1.25)
    tips = [tip(k, 'l', f) for f in range(1, 6)] + [p_]
    for i in range(90):
        a = r3.uniform(0, math.tau); q = r3.random() ** .6 * .12; xy = V((p_.x + math.cos(a) * q, p_.y + math.sin(a) * q * .75, 0))
        if any((V((u.x, u.y, 0)) - xy).length < .031 for u in tips): continue
        coin(V((p_.x + math.cos(a) * q, p_.y + math.sin(a) * q * .75, .2035 + max(0, .03 - q * .3) * r3.random())), V((r3.gauss(0, .16), r3.gauss(0, .16), 1)).normalized(), .021, gold)
    done(k); return k

def coin(at, n, r, m):
    o = obj('coin', *shell([(.0004, .0026), (r * .3, .0022), (r * .36, .0009), (r * .74, .0009), (r * .8, .0018), (r * .95, .0018), (r, .0008), (r, -.0008), (r * .95, -.0018), (r * .8, -.0018), (r * .74, -.0009), (.0004, -.0009)], 32), m); o.matrix_world = M.Translation(at) @ V(n).to_track_quat('Z', 'Y').to_matrix().to_4x4(); return o
