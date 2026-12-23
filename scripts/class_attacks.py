"""Blender -b -P scripts/class_attacks.py -- <output dir> [--study | --motion] [--check] [class ...]
Use --study for attacks, --motion for ready and run sheets, --check to skip rendering.
"""
import bpy as b
import json, math, sys
from pathlib import Path
from math import sin, cos, pi, sqrt, radians
from mathutils import Vector as V
from collections import defaultdict

args=sys.argv[sys.argv.index('--')+1:]
# --study exports one separate 2D motion study per class without replacing game sheets.
run_only='--run-only' in args
if run_only:args.remove('--run-only')
entry='--entry' in args
if entry:args.remove('--entry')
departure='--departure' in args
if departure:args.remove('--departure')
motion='--motion' in args or entry or departure
study='--study' in args or motion
if '--study' in args:args.remove('--study')
if '--motion' in args:args.remove('--motion')
if '--check' in args:args.remove('--check')
out=Path(args[0])
out.mkdir(parents=True,exist_ok=True)
b.ops.wm.read_factory_settings(use_empty=True)
S=b.context.scene
S.render.engine='CYCLES'
S.cycles.device='CPU'
S.cycles.samples=5 if study else 8
S.cycles.max_bounces=2
S.cycles.use_denoising=True
S.cycles.denoising_input_passes="RGB_ALBEDO_NORMAL"
S.render.film_transparent=True
S.render.image_settings.color_mode='RGBA'
S.view_settings.view_transform='AgX'
S.view_settings.look='AgX - Medium High Contrast'
S.render.resolution_percentage=100
pixels=256 if study else 384
S.render.resolution_x=pixels*6
rows_per_sheet=2 if entry else 4
S.render.resolution_y=pixels*rows_per_sheet
S.world=b.data.worlds.new('Studio')
S.world.use_nodes=True
sky=S.world.node_tree.nodes.get('Background')
sky.inputs[0].default_value=(.48,.56,.74,1)
sky.inputs[1].default_value=.225
Z=V((0,0,1));X=V((1,0,0));Y=V((0,1,0))
view=V((0,-.8660254,.5))
up=V((0,.5,.8660254))
cell=8.15 if study else 7.65
b.ops.object.camera_add(location=view*55)
S.camera=b.context.object
S.camera.rotation_euler=(-view).to_track_quat('-Z','Y').to_euler()
S.camera.data.type='ORTHO'
S.camera.data.ortho_scale=cell*6
for pos,e,c in [((-4,-6,8),6.4,(1,.86,.72)),((4,3,5),7,(.57,.76,1)),((4,-5,2),.82,(1,.93,.85))]:
    b.ops.object.light_add(type='SUN',location=pos)
    sun=b.context.object
    sun.rotation_euler=(-V(pos)).to_track_quat('-Z','Y').to_euler()
    sun.data.energy=e;sun.data.color=c;sun.data.angle=.19

materials={}
def material(key):
    if key in materials:return materials[key]
    m=b.data.materials.new(key);materials[key]=m;m.use_nodes=True
    n=m.node_tree.nodes;l=m.node_tree.links;p=n.get('Principled BSDF')
    rgb=tuple((a/255)**2.2 for a in bytes.fromhex(key[:6]))+(1,)
    metal=key.endswith('+')
    p.inputs['Roughness'].default_value=.33 if metal else .63
    p.inputs['Metallic'].default_value=.86 if metal else 0
    if not metal and key in robes.values():
        p.inputs['Specular IOR Level'].default_value=.14
    if key.endswith('!'):
        p.inputs['Emission Color'].default_value=rgb
        p.inputs['Emission Strength'].default_value=4
    ao=n.new('ShaderNodeAmbientOcclusion');ao.samples=2
    ao.inputs['Distance'].default_value=.39
    ao.inputs['Color'].default_value=rgb

    grain=n.new('ShaderNodeTexNoise');grain.inputs['Scale'].default_value=34
    grain.inputs['Detail'].default_value=2
    ref=n.new('ShaderNodeAttribute');ref.attribute_name='rest'
    coord=ref.outputs['Vector']
    l.new(coord,grain.inputs['Vector'])
    weather=n.new('ShaderNodeTexNoise');weather.inputs['Scale'].default_value=14 if metal else 10
    weather.inputs['Detail'].default_value=3
    l.new(coord,weather.inputs['Vector'])
    patina=n.new('ShaderNodeValToRGB')
    patina.color_ramp.elements[0].position=.25
    patina.color_ramp.elements[0].color=(.53,.5,.49,1) if metal else (.36,.327,.30,1)
    patina.color_ramp.elements[1].position=.74
    patina.color_ramp.elements[1].color=(1.25,1.2,1.18,1)
    l.new(weather.outputs['Fac'],patina.inputs[0])
    shade=n.new('ShaderNodeMixRGB');shade.blend_type='MULTIPLY';shade.inputs[0].default_value=1
    l.new(ao.outputs['Color'],shade.inputs[1]);l.new(patina.outputs[0],shade.inputs[2])
    l.new(shade.outputs[0],p.inputs['Base Color'])
    rough=n.new('ShaderNodeMapRange')
    rough.inputs['To Min'].default_value=.115 if metal else .54
    rough.inputs['To Max'].default_value=.48 if metal else .985
    l.new(weather.outputs['Fac'],rough.inputs[0]);l.new(rough.outputs[0],p.inputs['Roughness'])
    bump=n.new('ShaderNodeBump');bump.inputs['Distance'].default_value=.02
    bump.inputs['Strength'].default_value=.26
    l.new(grain.outputs['Fac'],bump.inputs['Height']);l.new(bump.outputs[0],p.inputs['Normal'])
    return m

iron='81869a+';edge='d4d6e0+';brass='c89d61+';black='181521';boot='36272b';hide='624231';skin='b77a54'
# Use bind-pose coordinates for procedural grain so it follows articulated parts.
bind={}
coords=defaultdict(list)
mesh=defaultdict(lambda:[[],[]])
def solid(color,rows,smooth=True):
    vs,fs=mesh[color,smooth]
    uv=coords[color,smooth]
    while len(uv)<len(vs):uv.append((0,0,0))
    key=(color,smooth,len(vs)-frame_start.get((color,smooth),0),len(rows),len(rows[0]))
    if key not in bind:bind[key]=[p.copy() for row in rows for p in row]
    uv.extend(bind[key])
    off=len(vs);n=len(rows[0])
    for row in rows:vs.extend([origin+p if head_center is None else origin+head_center+(p-head_center)*.753 for p in row])
    fs.append(tuple(range(off+n-1,off-1,-1)))
    for j in range(len(rows)-1):
        for k in range(n):
            a=off+j*n+k;d=off+j*n+(k+1)%n
            fs.append((a,d,d+n,a+n))
    fs.append(tuple(range(len(vs)-n,len(vs))))
def axis(a):return X*cos(a)+Y*sin(a)
def frame(z):
    x=z.orthogonal().normalized()
    return x,z.cross(x)
def lathe(c,pos,z,levels,x=None,fold=0,n=16):
    z=z.normalized()
    if x is None:x=frame(z)[0]
    y=z.cross(x).normalized();x=y.cross(z)
    rows=[]
    for h,w,d in levels:
        rows.append([pos+z*h+(x*(w*cos(a))+y*(d*sin(a)))*(1+fold*sin(8*a+1.9*h)) for a in (2*pi*i/n for i in range(n))])
    solid(c,rows)
def ball(c,pos,r,d=None,h=None,x=X,z=Z):
    lathe(c,pos,z,[(sin(t)*(h or r),cos(t)*r,cos(t)*(d or r)) for t in [-1.56,-1.23,-.93,-.62,-.32,0,.32,.62,.93,1.23,1.56]],x)
def rod(c,a,b,r,s=None):
    v=b-a
    if v.length<.001:return
    s=s or r
    lathe(c,a,v,[(0,r*.86,r*.86),(.06*v.length,r,r),(.93*v.length,s,s),(v.length,s*.85,s*.85)],n=12)
def block(c,pos,x,z,w,d,h):
    y=z.cross(x).normalized();x=y.cross(z)
    solid(c,[[pos+x*i*w*scale+y*j*d*scale+z*k*h for i,j in [(1,.82),(.82,1),(-.82,1),(-1,.82),(-1,-.82),(-.82,-1),(.82,-1),(1,-.82)]] for k,scale in [(-1,.89),(-.83,1),(.83,1),(1,.89)]],False)
def joint(a,b,pole,length):
    delta=b-a;u=delta.normalized()
    return (a+b)*.5+(pole-u*pole.dot(u)).normalized()*sqrt(max(.003,length**2-delta.length_squared*.25))
def blade(hand,u,size,width):
    v=Y.cross(u).normalized()
    w=u.cross(v)
    rod(boot,hand-u*.32,hand+u*.18,.053)
    ball(brass,hand-u*.32,.078)
    rod(brass,hand+u*.15-v*width*2,hand+u*.15+v*width*2,.052)
    solid('c1c6cb+',[[hand+u*h+v*x*r*width+w*y*r*.044 for x,y in [(1,0),(0,1),(-1,0),(0,-1)]] for h,r in [(.19,.87),(.36,.949),(size*.82,.57),(size,.01)]],False)
def arm(a,b,pole,c,armor=False,grip=Z,*,left=False):
    assert (a-b).length <= 1.56, 'Grip exceeds arm reach'
    e=joint(a,b,pole,.78)
    limb(c,a,e,b.lerp(e,.124),not left)
    # Worn vambrace over the forearm, with a tapered cuff.
    lathe(iron if armor else boot,e,b-e,[(.125,.148,.14),(.21,.156,.146),(.38,.133,.125),(.61,.097,.105),(.659,.1,.102)])
    rod(edge if armor else hide,e.lerp(b,.17),e.lerp(b,.26),.152)
    rod(brass if armor else hide,e.lerp(b,.79),e.lerp(b,.85),.122)
    # The palm bridges the wrist and the shaft. Fingers curl around the grip.
    wrist=(b-e).normalized()
    lateral=wrist.cross(grip)
    if lateral.length<.01:lateral=wrist.orthogonal()
    lateral.normalize()
    palm=grip.cross(lateral).normalized()
    rod(boot,b-wrist*.16,b,.091,.097)
    block(boot,b-lateral*.05,palm,grip,.079,.051,.101)
    for i in range(4):
        knuckle=b+grip*(.071-i*.046)
        rod(hide,knuckle-lateral*.079+palm*.044,knuckle+lateral*.014+palm*.091,.028,.024)
        rod(boot,knuckle+lateral*.014+palm*.091,knuckle+lateral*.073+palm*.024,.025,.019)
    rod(hide,b+grip*.092-palm*.058,b+grip*.071+lateral*.068+palm*.05,.038,.026)
    rod(c,a.lerp(e,.025),a.lerp(e,.24),.16,.165)
# MakeHuman CC0 head in ten-thousandths of a decimetre, indexed quads.
head_vertices, head_faces=json.loads(Path(__file__).with_name('character-head.json').read_text())
head_vertices=[V((x*.0001,y*.0001,z*.0001)) for x,y,z in head_vertices]

def surface(key,vertices,polys,rest):
    vs,fs=mesh[key,True]
    uv=coords[key,True]
    offset=len(vs)
    uv.extend([(0,0,0)]*(offset-len(uv)))
    vs.extend(origin+p for p in vertices)
    uv.extend(rest)
    fs.extend(tuple(offset+j for j in poly) for poly in polys)

# Left-side MakeHuman limb shells stored in bind-pose bone space.
# The elbow/knee plane supplies the roll, preserving the same joint centres
# as the authored weapon and foot targets throughout the animation.
limbs=json.loads(Path(__file__).with_name('character-limbs.json').read_text())
def limb(c,a,joint,b,mirror,leg=False):
    data,faces=limbs[int(leg)]
    u=joint-a;v=b-joint
    normal=u.cross(v).normalized()
    x=normal.cross(u.normalized());y=normal.cross(v.normalized())
    if mirror:normal=-normal
    pts=[];rest=[]
    for row in data:
        w,t,s,h,t2,s2,h2=[z*.0001 for z in row]
        first=a+u*t+normal*s+x*h
        second=joint+v*t2+normal*s2+y*h2
        pts.append(first.lerp(second,w))
        rest.append((t,s,h))
    surface(c,pts,[face[::-1] for face in faces] if mirror else faces,rest)
def portrait(head,f,id):
    side=Z.cross(f)
    tone={'ranger':'a27256','duelist':'b77b57','shadow':'674635','exile':'965d40','mage':'956e59','templar':'795541'}[id]
    width=.264 if id in ('templar','exile') else .24
    def point(x,y,z):
        return head+side*(x*width)+Z*((y-8.07)*.254)+f*((z-.54)*.248)
    skin_pts=[point(*p) for p in head_vertices]
    surface(tone,skin_pts,head_faces,head_vertices)
    for i in (-1,1):
        eye=point(i*.294,8.202,1.31)
        ball('827467',eye,.065,.065,.064,f)
        ball('2a211b',eye+f*.061,.008,.023,.024,f)
        rod('32221a',point(i*.106,8.331,1.53),point(i*.498,8.369,1.398),.014,.008)
    if id not in ('duelist','exile'):return
    # Hairline and jaw follow the mesh, with swept tapered locks along the crown.
    hair='291e1b' if id=='exile' else '3a251e'
    scalp=[];jaw=[]
    for poly in head_faces:
        x,y,z=sum((head_vertices[i] for i in poly),V())*.25
        if y>8.16+.61*(z-.52)+.07*cos(9*x) and y>7.38:scalp.append(poly)
        if (y<7.53+.51*abs(x) and y>6.92 and z>.91) or (7.54<y<7.69 and z>1.51):jaw.append(poly)
    hair_pts=[head+(p-head)*1.072 for p in skin_pts]
    surface(hair,hair_pts,scalp+(jaw if id=='exile' else []),head_vertices)
    for j in range(-6,7):
        a=j/6
        start=head+side*(a*.153)+f*(.245-.085*a*a)+Z*(.171-.082*a*a)
        crown=head+side*(a*.18)+Z*(.35-.114*a*a)-f*.04
        end=head+side*(a*.158)-f*.265+Z*(.085-.079*a*a)
        col=['36241e','493026','241b19'][j%3]
        rod(col,start,crown,.034,.057)
        rod(col,crown,end,.061,.046)
        rod(col,end,end-f*.044-Z*(.29 if id=='exile' else .145),.058,.004)

def hood(head,f,c,id):
    side=Z.cross(f)
    # Open cowl, angled brow, recessed face and folds falling onto the collar.
    rows=[]
    for z,width,depth,push,opening in [
        (-.42,.39,.44,-.09,.49),(-.29,.316,.41,-.06,.69),
        (-.09,.268,.34,-.045,.873),(.121,.264,.372,-.023,.779),
        (.227,.248,.392,-.01,.6),(.302,.198,.398,-.014,.34),
        (.359,.144,.29,-.032,.21),(.39,.028,.098,-.074,0)]:
        ring=[]
        for j in range(33):
            t=opening+(2*pi-2*opening)*j/32
            r=1+.046*sin(7*t+z*4)
            ring.append(head+Z*z+side*(width*sin(t)*r)+f*(push+depth*cos(t)*r))
        rows.append(ring)
    points=sum(rows,[])
    polys=[(k,k+1,k+34,k+33) for k in range(33*7) if k%33!=32]
    surface(c,points,polys,[(i%33*.052,i//33*.11,0) for i in range(len(points))])
    surface(c,rows[-1],[tuple(range(33))],[(i*.03,.8,0) for i in range(33)])
    for k in [0,-1]:
        for a,b in zip(rows,rows[1:]):rod(c,a[k],b[k],.016)
    rod(c,rows[4][0],rows[4][-1],.023)
    for row in range(4,7):
        a,b=rows[row:row+2]
        surface(c,[a[0],a[-1],b[-1],b[0]],[(0,1,2,3)],[(0,0,0),(1,0,0),(1,1,0),(0,1,0)])
    if id=='shadow':
        lathe('241d28',head+f*.049,Z,[(-.31,.224,.197),(-.14,.254,.213),(-.052,.255,.168)],f,.049,32)
    for k in range(2):
        lathe(c,head-f*.045,Z,[(-.49+k*.058,.379-.022*k,.447-.036*k),(-.44+k*.058,.394-.022*k,.46-.036*k),(-.36+k*.058,.33-.022*k,.41-.036*k)],f,.063,32)

def helmet(head,f):
    side=Z.cross(f)
    lathe(iron,head,Z,[(-.31,.385,.335),(.17,.435,.387),(.216,.431,.394),(.374,.326,.306),(.51,.153,.116),(.551,.035,.032)],f)
    rod(edge,head+f*.379+Z*.19,head+Z*.536,.035)
    for sign in [-1,1]:
        rod(brass,head+side*sign*.375+Z*.19,head+Z*.536,.018)
    lathe(iron,head,Z,[(-.4,.3,.282),(-.35,.43,.355),(-.05,.5,.419),(.023,.523,.411),(.037,.512,.411)],f)
    block('090911',head+f*.408+Z*.094,f,Z,.109,.323,.057)
    block(edge,head+f*.515,f,Z,.027,.026,.174)
    for j in [-2,-1,1,2]:
        rod(black,head+f*(.475-abs(j)*.018)+side*(j*.082)-Z*.05,head+f*(.455-abs(j)*.022)+side*(j*.072)-Z*.24,.018)
    for i in [-1,1]:
        rod(edge,head+f*.501+Z*.154,head+side*i*.394+f*.202+Z*.147,.024)
        rod('15121a',head+f*.504+Z*.076,head+side*i*.368+f*.248+Z*.075,.032)


robes=dict(warrior='671e23',ranger='344830',mage='282641',duelist='662535',templar='a49170',shadow='322c3a',exile='4a3329')
def curve(t,values,load=6,drive=10):
    # Smooth acceleration into the load, uninterrupted arc across contact.
    keys=[0,load,drive,14,23]
    i=next((j for j in range(4) if t<=keys[j+1]),3)
    a,b=values[i:i+2];x=(t-keys[i])/(keys[i+1]-keys[i])
    before=values[2]-values[1]
    after=values[3]-values[2]
    speed=2*before*after/(before+after) if before*after>0 else 0
    return a+(b-a)*x*x*(3-2*x)+(speed*x*x*(x-1) if i==1 else speed*x*(1-x)**2 if i==2 else 0)
head_center=None
# Output frames for guard, wind-up, contact/release, follow-through and recovery.
beats={
    'warrior':(0,7,10,13,23), 'ranger':(0,8,12,15,23),
    'mage':(0,9,13,16,23), 'duelist':(0,5,8,12,23),
    'templar':(0,9,13,16,23), 'shadow':(0,6,8,11,23),
    'exile':(0,8,12,16,23),
}

def phase(id,t,times=None):
    if times is None:times=beats[id]
    poses=(0,6,10,14,23)
    j=next(j for j in range(4) if t<=times[j+1])
    return poses[j]+(poses[j+1]-poses[j])*(t-times[j])/(times[j+1]-times[j])

# stride, heel lift, pelvis height, bounce, lean, shoulder rotation, track width
gaits={
    'ranger':  (1.13,1.03,1.61,.14,.42, 9,.16),
    'duelist': (1.07,.95,1.57,.073,.63,15,.16),
    'warrior': (.93,.78,1.54,.065,.41, 5,.32),
    'mage':    (.86,.67,1.73,.035,.085, 6,.18),
    'shadow':  (1.15,1.12,1.49,.067,1.10,4,.17),
    'templar': (.81,.77,1.67,.106,.18, 5,.34),
    'exile':   (1.09,.91,1.55,.107,.53,10,.25),
}

# Ankle travel, lift and pitch sampled every two frames, starting at heel strike.
# Keep the support phase linear. Each recovery has its own toe-off and knee drive.
footpaths={
 'shadow':[(.72,0,0),(.36,0,0),(0,0,0),(-.36,0,0),(-.72,.09,.25),
          (-.94,.46,.91),(-.79,.79,1.02),(-.35,.81,.87),(.17,.59,.58),
          (.64,.39,.29),(.98,.23,.06),(1,.10,-.11)],
 'duelist':[(.77,0,0),(.38,0,0),(-.01,0,0),(-.4,0,0),(-.79,.15,.43),
            (-1,.55,1.03),(-.89,.83,1.19),(-.51,.77,1.08),(-.09,.51,.79),
            (.39,.32,.46),(.87,.18,.1),(1,.079,-.09)],
 'ranger':[(.73,0,0),(.29,0,0),(-.15,0,0),(-.59,.05,.15),(-.95,.33,.72),
           (-1,.72,1.09),(-.68,.95,1.17),(-.18,.97,1),(.35,.82,.76),
           (.81,.58,.33),(1.08,.31,-.04),(1.02,.12,-.17)],
 'warrior':[(.85,0,0),(.51,0,0),(.17,0,0),(-.17,0,0),(-.51,0,0),
            (-.85,.08,.26),(-1,.38,.82),(-.71,.61,.95),(-.13,.54,.75),
            (.42,.45,.47),(.88,.32,.17),(1.04,.14,-.05)],
 'mage':[(.81,0,0),(.49,0,0),(.17,0,0),(-.15,0,0),(-.47,0,0),
         (-.79,.07,.22),(-1,.32,.74),(-.91,.45,.98),(-.46,.39,.78),
         (.11,.29,.5),(.65,.19,.2),(.94,.085,-.08)],
 'templar':[(.77,0,0),(.47,0,0),(.17,0,0),(-.13,0,0),(-.43,0,0),
            (-.73,.04,.12),(-.91,.22,.52),(-.61,.52,.89),(-.04,.64,.76),
            (.57,.65,.54),(.96,.49,.24),(1,.21,-.09)],
 'exile':[(.8,0,0),(.42,0,0),(.04,0,0),(-.34,0,0),(-.72,.08,.22),
          (-1,.34,.81),(-.97,.64,1.06),(-.61,.79,.96),(.01,.72,.82),
          (.62,.52,.46),(1.03,.29,.12),(1.07,.12,-.12)],
}
def gait(id,frame):
    keys=footpaths[id]
    j=int(frame//2)
    u=(frame%2)/2
    return [b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)))
            for a,b,c,d in zip(*(keys[(j+i)%12] for i in (-1,0,1,2)))]

def figure(id,t,heavy,clip=''):
    frame=t
    entering=clip=='entry'
    leaving=clip=='departure' and frame<12
    stopping=clip=='departure' and frame>=12
    global head_center,frame_start
    frame_start={k:len(v[0]) for k,v in mesh.items()}
    run=rest=breath=push=angle=0
    if leaving:
        # Follow the strike through to the next right heel strike (run 12).
        progress=(frame+1)/13
        run=progress**2*(3-2*progress)
        angle=pi*progress
        follow=14 if id=='shadow' else beats[id][3]
        recovery=follow+(23-follow)*progress
        t=phase(id,recovery)
    elif stopping:
        frame-=12
        progress=frame/12
        rest=progress**2*(3-2*progress)
        run=1-rest
        angle=(16+frame)*pi/12
        t=0
    elif entering:
        # Replace the last eight running frames. Load the weapon as the
        # lead foot comes through, finishing at the class's wind-up pose.
        progress=frame/12
        blend=progress**2*(3-2*progress)
        run=1-blend
        angle=(16+frame)*pi/12
        t=6*progress
    elif clip:
        if clip=='run':
            run=1
            angle=t*pi/12
        elif t<12:
            rest=1
            breath=sin(t*pi/6)
        else:
            u=(t%6+1)/7
            rest=1-u*u*(3-2*u)
            push=sin(pi*u)
            if t<18:
                run=1-rest
                angle=-.85*rest
        t=0
    elif study:t=phase(id,t)
    stride,clearance,height,bounce,tilt,twist,track=gaits[id]
    pump=run*cos(angle+.62)
    drive=run*sin(angle)
    c=robes[id];plate=id in ('warrior','templar')
    two=id in ('templar','exile')
    magic=id=='mage';bow=id=='ranger';rogue=id=='shadow';thrust=id=='duelist'
    k=1 if heavy else .81
    def q(*v):return curve(t,v)
    def swing(*v):return v[0]+(q(*v)-v[0])*k
    # Start the drive from the ground, then turn shoulders and finally the weapon.
    def lead(*v):
        return v[0]+(curve(t,v,3.8,9.8)-v[0])*k
    land=q(0,0,1,.79,0)
    f=axis(radians(-30));side=Z.cross(f)
    lunge=1.29 if thrust or rogue else .48 if bow or magic else 1
    weight=lead(0,-.25,.31,.35,0)*lunge
    drop=lead(0,.19,.12,.24,0)*lunge
    stance,stand={
        'mage':(.41,1.81),'ranger':(.68,1.765),'warrior':(.635,1.73),
        'duelist':(.895,1.64),'shadow':(.81,1.465),'exile':(.705,1.68),'templar':(.61,1.755),
    }[id]
    if study:
        if thrust:
            weight=lead(0,-.26,.58,.46,0)
            drop=lead(0,.13,.39,.31,0)
        elif rogue:
            weight=q(0,-.26,.43,.57,0)
            drop=q(0,.44,.11,.22,0)
        elif magic:
            weight=q(0,-.055,.06,.04,0)
            drop=q(0,.042,.015,.038,0)
        elif id=='templar':
            drop=q(0,-.12,.42,.46,0)
            weight=q(0,-.14,.41,.42,0)
        elif id=='exile':
            weight=lead(0,-.29,.37,.33,0)
            drop=lead(0,.19,.04,.31,0)
    if clip:
        # Relax out of the split combat stance. Keep the rear leg under the pelvis.
        stance+=(.30-stance)*rest
        stand+=rest*(1.87-stand+.018*breath)
        weight-=rest*(.056+.022*breath)
        stand+=(height-bounce*sin(2*angle-.37)-stand)*run-.122*push
        weight+=.069*push
    sway={'warrior':.085,'templar':.12,'exile':.066,'mage':.035}.get(id,0)
    hip=f*weight+Z*(stand-drop)+side*(sway*drive)
    turn=lead(-15,-57,9,37,-15)
    if bow:turn=swing(-18,-63,-63,-43,-18)
    if magic:turn=lead(-10,20,-22,-27,-10)
    if thrust:turn=lead(0,-31,26,34,0)
    if rogue:turn=lead(-12,-42,16,34,-12)
    if study:
        if id=='warrior':turn=lead(-28,-46,9,14,-28)
        if id=='exile':turn=lead(-9,-71,10,56,-9)
        if thrust:turn=lead(0,-18,36,38,0)
        if rogue:turn=q(-11,12,-24,32,-11)
        if magic:turn=lead(3,-46,27,58,3)
        if thrust:turn+=rest*18
    turn+=pump*twist+rest*(4+breath*1.2)
    if run:
        turn+=run*{'duelist':14,'warrior':-8,'exile':-18,'templar':10}.get(id,0)
    front=axis(radians(turn-30));across=Z.cross(front)
    lean=lead(.105,-.13,.29,.39,.105)*lunge+(.29 if rogue else 0)
    if bow:lean=q(.04,-.09,-.06,.07,.04)
    if study and magic:lean=q(.02,-.025,.06,.064,.02)
    if study and id=='templar':lean=q(.13,-.22,.54,.55,.13)
    lean+=rest*(.046-lean)+run*(tilt-lean)+.08*push
    lean+=drive*{'exile':.09,'templar':.045,'ranger':.06}.get(id,0)
    spine=(Z+f*lean).normalized()
    shoulder=hip+spine*(1.045+.021*breath)
    head=shoulder+Z*.46+f*(.115+lean*.225)
    left=shoulder+across*.505
    right=shoulder-across*.535
    for anchor in [left,right]:
        rod(c,shoulder.lerp(anchor,.54),anchor,.188,.146)
    knees=[]
    for i in [-1,1]:
        foot=f*i*stance+side*i*(.365-.048*rest)+Z*.175
        if clip:foot+=Z*.105*push*(1 if i==1 else .38)
        step=0
        if study and i==1 and (thrust or rogue or id=='warrior'):
            advance=.58 if thrust else .43 if rogue else .23
            # Plant through contact, then pick up the toe on the return step.
            plant=q(0,0,1,1,0)
            step=.17*sin(pi*plant)
            foot+=f*advance*plant+Z*step
        leg=hip+side*i*.267
        if i==-1:
            heel=.115*land
            if study and (thrust or rogue):heel*=1.85
            foot+=Z*heel+f*(.29-sqrt(.29**2-heel**2) if study else .046*land)
        pitch=0
        if leaving:
            reach,lift,pitch=gait(id,(12*progress+(12 if i<0 else 0))%24)
            # Drive off the lead foot and swing the rear leg through.
            if i==1:
                start=stance+(.58 if thrust else .43 if rogue else .23 if id=='warrior' else 0)
                ankle=start-(start+stride*.83)*min(1,progress/.84)**1.65
                ankle+=(reach*stride-ankle)*max(0,(progress-.78)/.22)
                foot=f*ankle+side*(.365+run*(track-.365))+Z*(.175+lift*clearance)
            else:
                foot=f*(-stance*(1-run)+stride*reach*run)-side*(.365+run*(track-.365))+Z*(.175+heel*(1-run)+lift*clearance*sin(pi*progress/2))
            pitch*=min(1,clearance)
        elif entering or stopping:
            # The rear foot supports the turn. Swing the front foot forward
            # and plant it before the weapon completes its preparation.
            # Project the support foot's travel onto the screen X axis.
            # Battle moves the sprite by this distance as the knee bends.
            target=.30 if stopping else stance
            width=.317 if stopping else .365
            support=target+stride*footpaths[id][2][0]
            remaining=(1-progress)**2
            if i<0:
                foot=-f*target-side*width+Z*.175+remaining*(f*support+side*(width-track))
            else:
                _,lift,pitch=gait(id,16+frame if frame<8 else 0)
                plant=min(1,frame/8)
                planted=plant*plant*(3-2*plant)
                travel=support+(width-track)*side.x/f.x
                ankle=(stride*footpaths[id][8][0]-travel)*(1-planted)+target*planted+travel*remaining
                foot=f*ankle+side*(track+(width-track)*planted)+Z*(.175+lift*clearance)
                pitch*=min(1,clearance)
        elif run:
            reach,lift,pitch=gait(id,(angle*12/pi+(12 if i<0 else 0))%24)
            foot=foot.lerp(f*(stride*reach)+side*i*track+Z*(.175+lift*clearance),run)
            pitch*=run*min(1,clearance)
        knee=joint(leg,foot,f+side*i*(.61-.46*run-.39*rest),.907)
        knees.append(knee)
        limb('3a2c2a',leg,knee,foot,i<0,leg=True)
        leg_axis=foot-knee
        lathe(boot,knee,leg_axis,[(.12,.158,.162),(.25,.169,.165),(.361,.167,.168),(.59,.119,.124),(.7,.119,.123),(.74,.133,.136),(leg_axis.length,.129,.126)])
        rod(hide,foot.lerp(knee,.11),foot.lerp(knee,.165),.163)
        rod(hide,knee.lerp(foot,.16),knee.lerp(foot,.25),.184)
        if plate:lathe(iron,knee+f*.092,f,[(-.071,.17,.185),(.084,.166,.174),(.142,.092,.115),(.153,.041,.051)],side)
        toe=foot+f*.29-Z*(foot.z-.12-step)+Z*.084*push*(1 if i==1 else .38)
        if study and i==-1:toe-=f*(.29-sqrt(.29**2-heel**2))
        if run:
            toe=foot+f*(.29*cos(pitch))-Z*(.055+.29*sin(pitch))
        rod(boot,foot,toe,.165,.144)
        ball('261e21',toe-f*.095-Z*.073,.296,.152,.049,f)
        lathe(iron if plate else boot,toe,f,[(-.23,.124,.103),(-.16,.136,.123),(.06,.143,.118),(.16,.116,.087),(.206,.083,.055)],side)
    # The coat hangs from the belt. Its two front edges separate over the raised leg.
    length=1.29 if magic else .74 if plate else .52 if bow else .42
    if id in ('duelist','exile','shadow'):length=.31
    panels=[]
    for j in range(11):
        drop=j/10
        # Wrap the cross section around both moving thighs, including bent knees.
        depth=length*drop
        anchors=[]
        for n,knee in enumerate(knees):
            seam=hip+side*(2*n-1)*.267
            leg=seam.lerp(knee,min(1,depth/max(.15,hip.z-knee.z)))
            anchors.append(leg-hip)
        mid=(anchors[0]+anchors[1])*.5
        span=(anchors[1]-anchors[0])*.5
        width=V((span.x,span.y,0))
        along=width.normalized()
        forward=along.cross(Z)
        for i in range(49):
            a=pi*2*i/48 + (.025+.135*drop)*cos(i*pi/48)*drop
            x,y=cos(a),sin(a)
            pleat=.028*sin(11*a+drop)+.011*sin(17*a-2*drop)
            r=.301+pleat*(.36+drop)
            # Rounded ends keep the fabric outside the trousers even when lunging.
            shift=width*math.tanh(2.8*y)+r*(x*forward+y*along)
            v=hip+V((mid.x,mid.y,0))+shift
            v-=f*max(0,-x)*drop*(.17+.12*land)
            v+=Z*(.08-depth+(.125*max(0,y)+.06*sin(a*5+.7))*drop)
            panels.append(v)
    surface(c,panels,[(i,i+49,i+50,i+1) for i in range(490) if i%49<48],[(j%49*.061,j//49*.08,0) for j in range(len(panels))])
    for i in range(48):
        p,next_point=panels[-49+i],panels[-48+i]
        rod('584637' if id=='templar' else boot,p,next_point,.014)
    lathe(boot,hip,spine,[(-.31,.259,.385),(-.09,.33,.431),(.16,.308,.408)],front)
    lathe(c,hip,spine,[(.02,.324,.406),(.21,.321,.396),(.29,.312,.387),(.43,.305,.408),(.71,.347,.497),(.87,.342,.515),(1.01,.27,.485),(1.14,.218,.256)],front,.045,48)
    # Mantle trails the leading shoulder; feet remain in world space.
    if id in ('warrior','mage','ranger','shadow'):
        trail=curve(max(0,(t-2)*23/21),[0,.24,.53,.28,0])
        trail+=run*(.77+.15*sin(2*angle-1.6))+.04*breath
        tail=hip-f*(.84+trail)-Z*(1.16-.47*trail)-side*q(.05,-.18,-.28,.22,.05)
        top=shoulder-front*.23
        rows=[]
        for j in range(10):
            a=j/9
            rows.append([tail.lerp(top,a)+side*(i/12)*(.76-.26*a)-f*(.18*sin(pi*a)+.073*cos(i*1.4)) + Z*(.03*cos(i*1.4)*(1-a)) for i in range(-12,13)])
        for j in range(9):
            for i in range(24):
                vs,fs=mesh[c,True];s=len(vs)
                vs.extend(origin+p for p in (rows[j][i],rows[j][i+1],rows[j+1][i+1],rows[j+1][i]))
                fs.append((s,s+1,s+2,s+3))
    if not plate:
        for i in [-1,1]:
            block(hide,hip+across*.384*i+front*.112,front,spine,.128,.116,.131)
    if plate:
        # Overlapping fauld lames below the chest.
        for j in range(2):
            lathe(iron,hip,spine,[(.19+j*.102,.398,.468),(.212+j*.102,.413,.476),(.33+j*.102,.364,.423)],front)
    if id=='warrior':
        lathe(iron,hip,spine,[(.24,.328,.395),(.39,.346,.44),(.76,.397,.523),(1,.363,.492),(1.14,.35,.43)],front)
        for sign in [-1,1]:
            rod(edge,hip+spine*.45+front*.35,hip+spine*.76+front*.319+across*sign*.317,.024)
    lathe(boot,hip,spine,[(.065,.382,.455),(.083,.387,.46),(.196,.357,.43),(.215,.346,.422)],front)
    block(brass,hip+front*.375+spine*.139,front,Z,.04,.116,.079)
    if bow or magic:
        rod(hide,hip+front*.34-across*.21+Z*.23,shoulder+front*.27+across*.39,.039)
        ball(brass,shoulder+front*.308+across*.38,.066)
    if bow:
        base=shoulder-f*.38-side*.36
        rod(hide,base-Z*.73,base+Z*.32,.19)
        for i in [-1,0,1]:
            a=base+side*i*.08
            rod('d6ae77',a,a+Z*.65-f*.16,.021)
            rod('b8a17d',a+Z*.49-f*.12,a+Z*.68-f*.17,.047,.015)
    if id in ('duelist','exile','shadow'):
        rod(hide,hip+front*.33-across*.225+Z*.19,shoulder+front*.25+across*.37,.042)
        lathe(iron if not rogue else boot,right+spine*.023,spine,[(-.12,.268,.26),(-.09,.286,.28),(.06,.245,.238),(.157,.13,.116)],front)
    lathe(c,shoulder,spine,[(-.14,.274,.529),(.012,.314,.531),(.146,.20,.236)],front)
    lathe(c if not plate else boot,shoulder,spine,[(.009,.311,.4),(.063,.36,.424),(.1,.34,.392),(.127,.293,.32)],front,.04,28)
    if plate or magic:
        for p in [left,right]:
            for n in (0,1):
                radius=.298-.028*n
                lathe(iron,p,spine,[(-.121+n*.122,radius,radius),(-.06+n*.122,radius*1.04,radius*1.04),(.086+n*.122,radius*.86,radius*.86),(.164+n*.122,.059,.059)],front)
                level=-.122+n*.122
                lathe(brass,p,spine,[(level,radius*1.04,radius*1.04),(level+.026,radius*1.057,radius*1.057),(level+.038,radius*1.034,radius*1.034)],front)
                for direction in [-.72,0,.72]:
                    ball(brass,p+spine*(level+.073)+(front*cos(direction)+across*sin(direction))*radius*1.02,.021)
    rod(boot,shoulder,head,.154,.13)
    sight=axis(radians(-46+turn*.12))
    if study and bow:
        focus=q(.72,1,1,.96,.72)-.72*rest
        sight=axis(radians(-47+28*focus))
        head+=f*.085*focus-side*.06*focus
    if id=='warrior':
        head_center=head
        helmet(head,sight)
    else:
        portrait(head+sight*(.058 if id not in ('duelist','exile') else 0),sight,id)
        if id not in ('duelist','exile'):hood(head,sight,c,id)
    head_center=None
    # Targets in shoulder space. Both arms of a two-handed weapon share a rigid grip.
    if bow:
        grip=left+f*q(1.04,1.37,1.37,1.28,1.04)-side*q(.18,.49,.49,.35,.18)-Z*q(.48,-.27,-.27,.06,.48)
        grip-=Z*(.23*rest+.17*run)+f*(.2*rest+.29*run+.04*pump)
        if study:grip+=Z*q(.15,.23,.23,.08,.15)-side*q(0,.027,.027,0,0)
        u=(f+Z*(q(-.37,.01,.01,-.09,-.37)-.23*rest+.14*run)).normalized()
        if study:
            u=(u+Z*q(0,.105,.105,0,0)).normalized()
            grip+=Z*(.23*run+.15*drive)-f*.2*pump
            cant=radians(q(-17,-8,-5,1,-17)-48*run+10*pump)
            side=side*cos(cant)+u.cross(side)*sin(cant)
        vertical=u.cross(side)
        draw=q(.19,1.51,1.54,.18,.19) if t<=10 else .19
        if study:draw=q(.19,1.69,1.70,.18,.19) if t<10 else .19
        nock=grip-u*draw
        for i in [-1,1]:
            start=grip
            for j in range(1,10):
                a=j/9
                tip=grip+vertical*(i*1.285*a)-u*((.23+.27*draw)*a*a-.108*a)
                rod(hide if j<8 else brass,start,tip,.057-.024*a)
                start=tip
            rod('ead3ab',tip,nock,.011)
        if t<10 or (not study and t==10) or t>=22:
            end=nock+u*1.77
            rod('ceaf75',nock,end,.019)
            rod(iron,end,end+u*.14,.068,.001)
            rod('c99558',nock,nock+u*.18,.055,.021)
        release=grip-u*(1.7 if study else 1.54)
        cheek=shoulder-side*.32+Z*.25
        if t<10 or (not study and t==10):hand=nock
        elif t<=14:hand=release.lerp(cheek,min(1,(t-10)/3))
        else:
            progress=min(1,(t-14)/8)
            hand=cheek.lerp(nock,progress)-Z*.22*sin(pi*progress)
        arm(left,grip,-Z+side,c,grip=vertical,left=True)
        elbow=-f-side*.73+Z*.26
        if study:elbow=-f-side*.84+Z*q(-1.25,.1,.1,-.37,-1.25)
        arm(right,hand,elbow,c)
    elif study and magic:
        # Sweep from outside the casting shoulder across the chest. The tip
        # trails the elbow, points at the target on 13, then wraps across.
        reach=q(.63,.18,1.48,.19,.63)
        lift=q(-.61,.12,.08,-.17,-.61)
        pole=-side-Z+f*q(-.55,-.44,-.26,.31,-.55)
        hand=right+f*reach+side*q(-.16,-1.17,-.16,1.24,-.16)+Z*lift
        hand+=f*(.49*run+.07*pump-.32*rest)+Z*(.5*run-.47*rest+.06*drive)
        sweep=(0,-2,-9,-22,-40,-61,-82,-99,-112,-121,-123,-106,
               -53,0,58,105,135,139,123,94,61,30,8,0)
        if leaving:
            i=int(recovery)
            yaw=radians(sweep[i]+(sweep[i+1]-sweep[i])*(recovery-i))
        else:yaw=radians(sweep[9]*blend if entering else sweep[0 if clip else frame])
        a=radians(q(51,12,3,-14,51)-78*rest+18*run+4*pump)
        u=(f*cos(yaw)+side*sin(yaw))*cos(a)+Z*sin(a)
        arm(right,hand,pole,c,grip=u)
        tip=hand+u*.91
        rod(hide,hand-u*.22,tip,.068,.042)
        rod(brass,tip-u*.20,tip,.052,.109)
        ball('42dfff!',tip+u*.08,.098+.048*land)
        off=left+f*(q(.25,.69,-.43,-.27,.25)-.32*pump)-Z*(q(1.1,.37,.82,1,1.1)+.19*rest)+side*.19
        arm(left,off,side-f-Z*.24,c,left=True)
    elif magic:
        grip=left+f*.53+side*.17+Z*swing(-.28,.28,-.02,-.22,-.28)
        a=radians(swing(76,116,38,25,76));u=f*cos(a)+Z*sin(a)
        if study:
            grip=left+f*q(.3,.23,.84,.72,.3)+side*.21+Z*q(-.38,.48,.08,-.12,-.38)
            a=radians(q(70,82,9,7,70))
            u=f*cos(a)+Z*sin(a)
        grip+=Z*(.21*run-.12*rest)+f*.37*run-side*.53*run
        u=(u+Z*.46*run).normalized()
        tip=grip+u*1.17
        rod(hide,grip-u*1.48,tip,.055,.074)
        rod(brass,tip-u*.19,tip,.086,.187)
        ball('42dfff!',tip+u*.135,.153+.046*land)
        for j in [-1,1]:rod(brass,tip-u*.13,tip+u*.21+side*j*.195,.063,.017)
        hand=right+f*swing(.63,.31,1.39,1.13,.63)-Z*swing(.57,.14,-.06,.19,.57)
        if study:hand=right+f*q(.38,.46,.61,.54,.38)+Z*q(-.86,-.44,-.5,-.66,-.86)
        hand-=f*.14*rest+Z*.14*rest
        hand=hand.lerp(grip-u*.52,run)
        arm(left,grip,side-Z,c,grip=u,left=True);arm(right,hand,-side*1.6-Z,c,grip=u if run else Z)
        for i in [-1,0,1]:rod(hide,hand+side*i*.06,hand+f*.211+side*i*.103+Z*.08,.037)
    elif two:
        a=radians(swing(43,113,-9,-48,43) if id=='templar' else swing(54,115,2,-32,54))
        u=f*cos(a)+Z*sin(a)
        center=shoulder+f*swing(.82,.73,1.02,.83,.82)+Z*swing(-.49,.84,-.27,-.64,-.49)
        if study and plate:
            # Keep the head above the hands until the knees begin to give.
            # Ease into the downswing across frames 10–12, then carry through.
            angle=q(54,105,-35,-55,54)
            if not clip and 9<frame<13:angle=(87,46,-4)[frame-10]
            a=radians(angle)
            u=f*cos(a)+Z*sin(a)
            center=shoulder+f*q(.76,.73,.84,.74,.76)+Z*q(-.54,.74,-.41,-.49,-.54)
        if study and not plate:
            # A long diagonal cut from the rear shoulder across the opposite hip.
            yaw=radians(q(-14,-159,-19,21,-14))
            pitch=radians(q(37,64,6,-44,37))
            u=axis(yaw)*cos(pitch)+Z*sin(pitch)
            center=shoulder+f*q(.71,.38,.976,.67,.71)+side*q(-.06,-.42,.01,.49,-.06)+Z*q(-.58,.75,-.2,-.58,-.58)
        center+=Z*(.13*run-.19*rest+.06*pump)+side*.19*pump
        if run:
            if plate:
                center=center.lerp(shoulder+f*.94+side*.18-Z*(.49+.08*drive),run)
                if leaving:a=radians(angle*(1-run)+74*run-4*pump)
                else:a=radians(74+31*blend-4*pump if entering else 54+run*20-4*pump)
                u=f*cos(a)+Z*sin(a)
            else:
                # Roll the greatsword up beside the near shoulder, clear of the head.
                carry=shoulder+f*.46-side*.55+Z*(.04+.09*drive)
                if leaving:
                    center=center.lerp(carry,run)-side*(.41*sin(pi*run))
                    a=pitch*(1-run)+radians(140+5*pump)*run
                    u=axis(yaw*(1-run)+radians(-30)*run)*cos(a)+Z*sin(a)
                elif entering:
                    center=carry.lerp(shoulder+f*.38-side*.42+Z*.75,blend)-side*(.14*sin(pi*blend))
                    a=radians(140+5*pump)
                    u=(f*cos(a)+Z*sin(a)).slerp(axis(radians(-159))*cos(radians(64))+Z*sin(radians(64)),blend)
                else:
                    center=center.lerp(carry,run)-side*(.24*sin(pi*run))
                    a=radians(37+run*103+5*pump)
                    u=f*cos(a)+Z*sin(a)
        clearance=min((center+u*(j*.1)-head).length for j in range(-5,21))
        assert clearance>.43, f'{id} {clip} frame {frame}: weapon too close to head ({clearance:.3f})'
        spacing=.355 if study and plate else .17
        arm(right,center-u*spacing,-side-Z*.82,c if plate else skin,plate,u)
        arm(left,center+u*spacing,side-Z*.62,c if plate else skin,plate,u,left=True)
        rod(boot,center-u*.57,center+u*.51,.073)
        if plate:
            end=center+u*1.34;v=side.cross(u)
            rod(hide,center,end,.062);block(iron,end,v,u,.407,.246,.239)
            for i in [-1,1]:
                block(brass,end+v*i*.29,v,u,.042,.263,.251)
                block(edge,end+v*i*.401,v,u,.077,.268,.252)
        else:blade(center+u*.31,u,1.86,.148)
    else:
        if rogue:
            # Low backhand: cross the guard, cut outwards and retract under the elbow.
            az=radians(swing(-49,-104,-37,-4,-49))
            lift=radians(swing(-28,43,16,-8,-28))
            u=axis(az)*cos(lift)+Z*sin(lift)
            hand=right+f*swing(.52,.46,1.26,.86,.52)+side*swing(-.11,-.32,-.19,-.59,-.11)+Z*swing(-.67,-.69,-.14,.12,-.67)
        elif thrust:
            u=(f+Z*swing(-.41,.51,-.055,-.2,-.41)).normalized()
            hand=right+f*curve(t,[.62,.27,1.45,1.26,.62],5,10)-Z*swing(.61,.38,.19,.35,.61)
        else:
            az=radians(swing(-23,-148,-21,16,-23))
            a=radians(swing(-39,47,3,-51,-39))
            u=axis(az)*cos(a)+Z*sin(a)
            if t>14:
                # Drop the tip under the guard before bringing it back to ready.
                az-=.46*sin(pi*(t-14)/9)
                a-=.57*sin(pi*(t-14)/9)
                u=axis(az)*cos(a)+Z*sin(a)
            hand=right+f*curve(t,[.57,.11,1.29,.72,.57],5,10)+side*curve(t,[-.21,-.45,.09,.71,-.21],5,10)+Z*curve(t,[-.77,.77,-.19,-.61,-.77],5,10)
        if study and plate:
            hand=right+f*q(.62,.23,1.48,1.24,.62)-side*q(.16,.32,.08,.12,.16)+Z*q(-.71,-.55,-.14,-.32,-.71)
            a=radians(q(-4,18,14,1,-4))
            u=axis(radians(q(-26,-34,-22,-24,-26)))*cos(a)+Z*sin(a)
        if study and thrust:
            u=(f+Z*q(-.19,.33,.41,-.05,-.19)).normalized()
            hand=right+f*curve(t,[.74,.37,1.48,1.26,.74],7.4,10)+Z*q(-.38,.08,.27,-.19,-.38)
        if study and rogue:
            # Chamber the near blade until the far blade hits on 8.
            stab=phase(id,6*progress,(0,8,12,15,23)) if entering else 0 if clip else phase(id,frame,(0,8,12,15,23))
            if leaving:stab=phase(id,recovery,(0,8,12,15,23))
            def low(*v):return curve(stab,v)
            hand=right+f*low(.46,-.32,1.46,.84,.46)-side*low(.22,.43,.04,.12,.22)+Z*low(-.85,-.49,.19,-.39,-.85)
            u=(f-side*.11+Z*low(-.64,.15,.38,-.06,-.64)).normalized()
        if clip:
            hand-=f*.28*rest+Z*(.68 if thrust else .26)*rest
            u=(u-Z*.25*rest).normalized()
            if rogue:
                hand=hand.lerp(right-f*1.39-side*.33-Z*(.26+.09*pump),run)
                if leaving or stopping:u=u.slerp((-f-side*.24-Z*.18).normalized(),run)
                elif entering:u=(-f-side*.24-Z*.18).normalized().slerp(u,blend)
                else:u=(u.lerp(-f-side*.24-Z*.18,run)-Z*.42*push).normalized()
            elif thrust:
                # Keep the point forward, outside the leading knee.
                hand=hand.lerp(right+f*(.60+.19*pump)-side*.28-Z*(.43-.1*pump),run)
                a=radians(32+5*pump-3*drive)
                u=u.slerp(f*cos(a)+Z*sin(a),run)
            else:
                hand+=f*(.15*pump-.14*run)+Z*(.05*drive+.04*run)
                u=(u+Z*(.65*run+.09*pump)).normalized()
        elbow=-side-Z*.83-f*(.68*rest+.32*run)
        if study and plate:elbow=-side*.46-Z-f*q(.84,1.16,.12,.14,.84)
        arm(right,hand,elbow,c,plate,u)
        blade(hand,u,.92 if rogue else 1.56,.086 if rogue else .121)
        other=left+f*(.65 if plate else -.31)-Z*.46+side*.26
        if thrust or rogue:
            other=left-f*swing(.55,.28,1.24,1.17,.55)+side*.16-Z*swing(.51,.29,.52,.66,.51)
        if study and plate:
            # Lead with the shield shoulder. Keep the hand inside the elbow
            # and leave a lane for the blade alongside the near rim.
            other=left+f*q(.69,.83,.89,.86,.69)+side*q(-.16,-.2,.14,.16,-.16)+Z*q(-.46,-.31,-.36,-.43,-.46)
        if study and rogue:
            other=left+f*q(.48,-.21,1.35,.14,.48)+side*.12+Z*q(-.88,-.36,.15,-.28,-.88)
        other+=f*((-.33 if plate else .41)*rest)-Z*.32*rest
        if plate:
            other=other.lerp(left+f*(.91-.08*pump)-side*.16-Z*(.26+.05*drive),run)
        elif rogue:
            other=other.lerp(left-f*1.38+side*.37-Z*(.26-.09*pump),run)
        else:
            other+=f*(.31*run-.51*pump)+Z*(.08*run-.22*pump)
        if clip and (rogue or thrust):
            other=other.lerp(left+f*.16+side*.17-Z*1.32,rest)
        offdir=(-f-Z*.64).normalized()
        if rogue and study:
            offdir=(f*(1-2*run)-side*.12+Z*(q(-.61,.08,.06,-.13,-.61)-push)).normalized()
            if entering:offdir=(-f-side*.12-Z*.61).normalized().slerp((f-side*.12+Z*.08).normalized(),blend)
            if leaving or stopping:
                offdir=(f-side*.12+Z*q(-.61,.08,.06,-.13,-.61)).normalized().slerp((-f-side*.12-Z*.61).normalized(),run)
        pole=side-Z-f*.92*rest
        if study and plate:pole=side*.54-Z-f*.55
        if study and thrust:
            other=other.lerp(left+f*(.27-.66*pump)+side*.22-Z*(.62+.27*pump),run)
            pole=side*.78-f*.93-Z*(.55+run)
        arm(left,other,pole,c,plate,offdir if rogue else Z,left=True)
        if plate:
            normal=(f-side*.36).normalized()
            if study:
                # Face the incoming blow, tipping the upper rim toward the shoulder.
                normal=(f+side*q(-.14,-.21,.035,.02,-.14)+Z*.09).normalized()
                rod(hide,other-Z*.25,other+Z*.25,.054)
                for sign in (-1,1):
                    mount=other+Z*(sign*.22)
                    rod(brass,mount,mount+normal*.23,.055)
                other+=normal*.22
            across_shield=Z.cross(normal).normalized()
            upright=normal.cross(across_shield)
            if study:
                cant=radians(q(-9,-12,-5,-6,-9))
                across_shield=across_shield*cos(cant)+upright*sin(cant)
                upright=normal.cross(across_shield)
                across_shield*=1.55
                upright*=1.36
            for material_name,depth,w in [(edge,0,1),(c,.056,.91)]:
                solid(material_name,[[other+normal*(depth+d)+across_shield*(x*w)+upright*(z*w) for x,z in [(0,-.76),(.31,-.39),(.45,.17),(.45,.51),(0,.621),(-.45,.51),(-.45,.17),(-.31,-.39)]] for d in [0,.08]],False)
            rod(brass,other+normal*.147-upright*.51,other+normal*.147+upright*.52,.031)
            if study:
                ball(iron,other+normal*.14,.17,.17,.105,across_shield.normalized(),normal)
        if rogue:blade(other,offdir,.9 if study else .78,.076)

for name in (() if '--library' in args else args[1:] or robes):
    for heavy in ([True] if study else [True,False]):
      for clip in (['departure'] if departure else ['entry'] if entry else (['run'] if run_only else ['ready','run']) if motion else ['']):
        mesh.clear();coords.clear();bind.clear()
        for t in range(6*rows_per_sheet):
            origin=X*((t%6-2.5)*cell-.48)+up*(((rows_per_sheet-1)/2-t//6)*cell-1.81)
            figure(name,t,heavy,clip)
        if '--check' in sys.argv:continue
        objs=[]
        for (key,smooth),(vs,fs) in mesh.items():
            m=b.data.meshes.new(key);m.from_pydata(vs,[],fs);m.update()
            rest=m.attributes.new('rest','FLOAT_VECTOR','POINT')
            uv=coords[key,smooth]
            uv.extend([(0,0,0)]*(len(vs)-len(uv)))
            rest.data.foreach_set('vector',[a for p in uv for a in p])
            if smooth:m.polygons.foreach_set('use_smooth',[True]*len(fs))
            obj=b.data.objects.new(key,m);S.collection.objects.link(obj)
            obj.data.materials.append(material(key));objs.append(obj)
        suffix='-'+clip if clip else '-heavy' if heavy and not study else ''
        S.render.filepath=str(out/(name+suffix+'.png'))
        b.ops.render.render(write_still=True)
        for obj in objs:
            data=obj.data;b.data.objects.remove(obj,do_unlink=True);b.data.meshes.remove(data)
