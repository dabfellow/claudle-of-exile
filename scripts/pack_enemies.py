"""Pack Blender batches and export the same variants used by EnemyIcon."""
from PIL import Image
from pathlib import Path
import sys,json,re
root=Path(__file__).resolve().parents[1]
out=Path(sys.argv[1])/'foes'
source=(root/'src/ui/components/EnemyIcon.tsx').read_text(encoding='utf8')
def values(key):
    return re.findall(r"'([^']*)'",source.split('const '+key+' = [')[1].split('];')[0])
families=values('families')
tones=values('tones')
elements=dict(re.findall(r"(\w+): '([^']+)'",source.split('const elements:')[1].split('};')[0]))
names={}
for file in ('data/zones','data/maps','data/monsterProfiles','engine/combat'):
    data=(root/f'src/{file}.ts').read_text(encoding='utf8')
    for pattern in (r"""\(\s*'(\w+)',\s*(['"])(.+?)\2""",r"""id:\s*'(\w+)',\s*name:\s*(['"])(.+?)\2"""):
        for key,_,name in re.findall(pattern,data):names.setdefault(key,name.replace("\\'","'"))
scales={}
proof=Image.new('RGB',(12*102,12*108),'#414954')
for batch in sorted(out.glob('batch-*.json')):
    base=int(batch.stem.split('-')[1])
    im=Image.open(batch.with_suffix('.png')).convert('RGBA')
    for key,scale in json.loads(batch.read_text()).items():
        cell=int(key)
        y=(cell-base)*288
        sheet=im.crop((0,y,1152,y+288))
        for n in range(16):
            x,y=n%8*144,n//8*144
            a=sheet.crop((x,y,x+144,y+144)).getchannel('A').getbbox()
            assert a and min(a[0],a[1],144-a[2],144-a[3])>0,(cell,n,a)
        scales[key]=scale
        if not (out/f'{cell}.webp').exists() or batch.stat().st_mtime>(out/f'{cell}.webp').stat().st_mtime:
            sheet.save(out/f'{cell}.webp',lossless=True,method=3)
        icon=sheet.crop((0,0,144,144)).resize((106,106))
        proof.paste(icon,((cell%12)*102,(cell//12)*108),icon)
roster=[dict(id=k,name=names.get(k,k.replace('_',' ').title()),cell=i,filter=elements.get(k,tones[j%len(tones)]))
        for i,group in enumerate(families) for j,k in enumerate(group.split())]
assert len(families)==136 and len(set(e['id'] for e in roster))==len(roster)
(out/'roster.js').write_text('window.enemyRoster='+json.dumps(roster,ensure_ascii=False)+';\n',encoding='utf8')
(out/'scales.json').write_text(json.dumps(scales))
proof.save(out/'roster.jpg',quality=95)
print(len(roster),'enemies,',len(scales),'rendered families. Missing:',set(range(136))-set(map(int,scales)))
