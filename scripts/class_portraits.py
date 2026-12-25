"""One large standing picture of each class, for the Inventory: Blender -b -P scripts/class_portraits.py -- <output dir>
Draws the first "ready" frame of scripts/class_attacks.py on its own, big and with more light samples, so the two always match.
"""
import sys
from pathlib import Path

src = (Path(__file__).parent / 'class_attacks.py').read_text(encoding='utf8')
out = str(Path(sys.argv[sys.argv.index('--') + 1]).resolve())
sys.argv = [*sys.argv[:sys.argv.index('--') + 1], out, '--motion', *sys.argv[sys.argv.index('--') + 2:]]
for old, new in (
    ('S.cycles.samples=5 if study else 8', 'S.cycles.samples=96'),
    ('S.render.resolution_x=pixels*6', 'pixels=1500;S.render.resolution_x=pixels'),
    ('S.render.resolution_y=pixels*rows_per_sheet', 'S.render.resolution_y=pixels'),
    ('S.camera.data.ortho_scale=cell*6', 'S.camera.data.ortho_scale=cell*.8'),
    ("(['run'] if run_only else ['ready','run'])", "['ready']"),
    ('for t in range(6*rows_per_sheet):', 'for t in [0]:'),
    ('origin=X*((t%6-2.5)*cell-.48)+up*(((rows_per_sheet-1)/2-t//6)*cell-1.81)', 'origin=X*-.2+up*-1.9'),
):
    assert old in src, old
    src = src.replace(old, new)
exec(compile(src, 'class_attacks.py', 'exec'))
