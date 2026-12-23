"""Blender -b -t 12 --python-exit-code 1 -P scripts/enemy_models.py -- <Signature> [--check|--library] [first] [end-exclusive]"""
from pathlib import Path
import sys,runpy,re,json
from math import pi,sin
import bpy

root=Path(__file__).resolve().parent
args=sys.argv[sys.argv.index('--')+1:]
out=Path(args[0])/'foes'
out.mkdir(parents=True,exist_ok=True)
limits=[int(v) for v in args[1:] if v.isdigit()]
start,end=(limits+[0,136])[:2] if len(limits)!=1 else (limits[0],136)
text=(root.parent/'src/ui/components/EnemyIcon.tsx').read_text(encoding='utf8')
families=re.findall(r"'([^']+)'",text.split('const families = [')[1].split('];')[0])
assert len(families)==136
sys.argv=['enemy_models.py','--',str(out),'--study','--library']
shared=runpy.run_path(str(root/'class_attacks.py'))
env=shared['solid'].__globals__
scene=env['S']
scene.cycles.samples=3
scene.render.resolution_x=8*144
scene.render.resolution_y=8*144
scene.camera.data.ortho_scale=8*6.4
X,up=env['X'],env['up']
poses=[(None,v,0,0) for v in (0,1,0,-1)]+[(i*pi/3,0,0,0) for i in range(6)]+[(None,0,v,0) for v in (-.55,-1,.35,1,.48)]+[(None,0,0,1)]
builders={}
def build(i,pose):
    section='coast' if i<36 else 'highlands' if i<78 else 'court' if i<116 else 'frontier'
    if section not in builders:
        path=root/f'enemy_{section}.py'
        exec(compile(path.read_text(encoding='utf8'),str(path),'exec'),env)
        builders[section]=env['build_'+section]
    env['origin']=X*0
    env['frame_start']={}
    for key in ('mesh','coords','bind'):env[key].clear()
    builders[section](i,*poses[pose])
    return {k:(vs,fs,env['coords'][k]) for k,(vs,fs) in env['mesh'].items() if vs}

def model(i,count):
    frames=[build(i,n) for n in range(count)]
    scale=1.
    for frame in frames:
        assert frame
        for vs,_,_ in frame.values():
            for p in vs:
                y=p.dot(up)
                scale=max(scale,abs(p.x)/3.07,y/5.21,-y/.94)
    print(i,families[i].split()[0],round(1/scale,3),flush=True)
    return frames,1/scale

def create(name,frames,scale,offset,collection):
    # One mesh per family, with material slots shared by the posed parts.
    vs=[];fs=[];uv=[];slots={};indices=[];smooth=[]
    for j,frame in enumerate(frames):
        base=offset(j)
        for (key,shaded),(verts,faces,rest) in frame.items():
            slot=slots.setdefault(key,len(slots))
            first=len(vs)
            vs.extend(base+p*scale for p in verts)
            fs.extend(tuple(first+k for k in f) for f in faces)
            uv.extend(rest if len(rest)==len(verts) else verts)
            indices.extend([slot]*len(faces))
            smooth.extend([shaded]*len(faces))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(vs,[],fs)
    for key in slots:
        mat=env['material'](key)
        mat.diffuse_color=mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value
        mat.diffuse_color=tuple((a/255)**2.2 for a in bytes.fromhex(key[:6]))+(1,)
        mesh.materials.append(mat)
    mesh.polygons.foreach_set('material_index',indices)
    mesh.polygons.foreach_set('use_smooth',smooth)
    rest=mesh.attributes.new('rest','FLOAT_VECTOR','POINT')
    rest.data.foreach_set('vector',[v for pt in uv for v in pt])
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    collection.objects.link(obj)
    return obj

if '--library' in args:
    scales=json.loads((out/'scales.json').read_text())
    for i in range(start,end):
        name=f'{i:03} '+families[i].split()[0]
        if i%12==0 or i==start:
            group=bpy.data.collections.new(f'Atlas row {i//12+1}')
            scene.collection.children.link(group)
        obj=create(name,[build(i,0)],scales[str(i)],lambda j:X*0,group)
        obj.location=X*((i%12-5.5)*7)+env['Y']*((5.5-i//12)*8)
        obj['variants']=families[i]
        obj.asset_mark()
    scene.camera.data.ortho_scale=100
    scene.render.filepath='//roster.png'
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'Path-of-Idle.blend'),compress=True)
else:
    for base in range(start,end,4):
        objs=[];scales={}
        for i in range(base,min(base+4,end)):
            frames,scale=model(i,16)
            scales[i]=scale
            if '--check' in args:continue
            def offset(j):
                return X*((j%8-3.5)*6.4)+up*((3.5-j//8-2*(i-base))*6.4-2.14)
            objs.append(create(str(i),frames,scale,offset,scene.collection))
            del frames
        if not objs:continue
        scene.render.filepath=str(out/f'batch-{base}.png')
        bpy.ops.render.render(write_still=True)
        (out/f'batch-{base}.json').write_text(json.dumps(scales))
        for obj in objs:
            mesh=obj.data
            bpy.data.objects.remove(obj,do_unlink=True)
            bpy.data.meshes.remove(mesh)
