from pathlib import Path
from PIL import Image
import json,re
root=Path.cwd()
icons=(root/'src/ui/components/EnemyIcon.tsx').read_text(encoding='utf-8')
families=re.findall(r"'([^']+)'",icons.split('const families = [',1)[1].split('];',1)[0])
reviewed={}
for line in (root/'output/studies/reviewed.txt').read_text().splitlines():
 id,cycle,size,gap=line.split()
 reviewed[id]=(int(cycle),float(size),int(gap))
out=root/'src/assets/enemy-motion';out.mkdir(exist_ok=True)
models={}
for i,group in enumerate(families):
 ids=group.split()
 fallback=next((x for x in ids if x in reviewed),None)
 for id in ids:
  selected=id if id in reviewed else fallback
  key=selected or f'family-{i}'
  if selected:
   base=root/'output/studies/revised'/selected
   cycle,size,gap=reviewed[selected]
  else:
   base=root/'output/bestiary'/str(i)
   cycle,size,gap=950,2.08,12
  models[id]={'key':key,'cycle':cycle,'size':size,'gap':gap,'reviewed':id in reviewed,'recolor':id!=selected}
  for clip in ('walk','attack'):
   target=out/f'{key}-{clip}.webp'
   if target.exists():continue
   source=base.with_name(base.name+'-'+clip+'.png')
   im=Image.open(source).convert('RGBA')
   assert im.size==(1536,1024),(source,im.size)
   for n in range(24):
    x,y=n%6*256,n//6*256
    assert im.crop((x,y,x+256,y+256)).getchannel('A').getbbox(),(source,n)
   im.resize((864,576),Image.Resampling.LANCZOS).save(target,'WEBP',quality=83,method=4)
(root/'src/ui/components/enemyMotion.json').write_text(json.dumps(models,indent=2)+'\n')
print(len(models),'enemies',len(reviewed),'individual reviews',len(set(m['key'] for m in models.values())),'model pairs')
