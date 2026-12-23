from pathlib import Path
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
import json,sys
src=Path(sys.argv[1]);out=Path('src/assets/class-motion');out.mkdir(exist_ok=True)
atlas=json.loads((src/'atlas.json').read_text(encoding='utf8'))
metadata={c['id']:{k:c[k] for k in ('id','fps','runFps','frames','holdMs') if k in c} for c in atlas['classes']}
jobs=[(c,suffix) for c in metadata for suffix in ('','-ready','-run','-entry','-departure')]
def pack(job):
 id,suffix=job;file=src/(id+suffix+'.png');im=Image.open(file).convert('RGBA')
 rows=2 if suffix=='-entry' else 4
 assert im.size==(1536,rows*256),(file,im.size)
 for n in range(rows*6):
  x,y=n%6*256,n//6*256
  assert im.crop((x,y,x+256,y+256)).getchannel('A').getbbox(),(file,n)
 im.save(out/(id+suffix+'.webp'),'WEBP',lossless=True,method=2,exact=True)
 return rows*6
with ThreadPoolExecutor(max_workers=4) as ex:frames=sum(ex.map(pack,jobs))
Path('src/ui/components/heroMotion.json').write_text(json.dumps({'origin':atlas['origin'],'classes':metadata,'clips':atlas['clips']},indent=2)+'\n')
print(len(jobs),'approved sheets',frames,'original frames')
