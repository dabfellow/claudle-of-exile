"""Pack the bosses' super attacks: a 24-frame build and a 24-frame blow for each.

python scripts/pack_boss_supers.py <folder of super_<boss>-walk/-attack.png> [boss ids]
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image
import sys

source = Path(sys.argv[1])
target = Path(__file__).resolve().parents[1] / 'src/assets/boss-super'
target.mkdir(parents=True, exist_ok=True)
only = set(sys.argv[2:])
RISE = 28
jobs = []
for build in sorted(source.glob('super_*-walk.png')):
    boss = build.name[len('super_'):-len('-walk.png')]
    if not only or boss in only:
        jobs += [(build, f'boss_{boss}-build.webp'), (source / f'super_{boss}-attack.png', f'boss_{boss}-blow.webp')]


def pack(job):
    path, name = job
    image = Image.open(path).convert('RGBA')
    if image.size != (3072, 2048):
        raise SystemExit(f'{path.name}: expected 3072x2048, got {image.size}')
    # The renderer draws each frame a little above its own cell, so a plain cut
    # would put the top of one frame at the foot of the frame above it.
    shifted = Image.new('RGBA', image.size)
    shifted.paste(image, (0, RISE))
    for row in (512, 1024, 1536):
        if shifted.getchannel('A').crop((0, row, 3072, row + 1)).point(lambda a: 255 if a > 12 else 0).getbbox():
            raise SystemExit(f'{path.name}: a frame crosses into the next at row {row}')
    image = shifted
    image.save(target / name, 'WEBP', quality=84, alpha_quality=92, method=6)
    return f'{name} {(target / name).stat().st_size // 1024} KB'


with ThreadPoolExecutor(4) as pool:
    print('\n'.join(pool.map(pack, jobs)))
