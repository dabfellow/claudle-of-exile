import { describe, expect, it } from 'vitest';
import { BASES } from '../src/data/bases';
import { materialDef } from '../src/data/materials';
import { equipReason } from '../src/engine/equipment';
import { gearVerdict } from '../src/engine/gearVerdict';
import { createItem } from '../src/engine/items';
import { seeded } from '../src/engine/rng';
import { newGame } from '../src/engine/state';
import { LATE_FINDS } from '../src/ui/components/LateFinds';

describe('gear verdict', () => {
  it('calls the first helmet you put on an upgrade, and an identical second one the same', () => {
    const s = newGame(1, { name: 'T', classId: 'warrior' });
    delete s.equipment.helmet;
    const helmet = createItem(s, BASES.find((b) => b.slot === 'helmet' && !equipReason(s, createItem(s, b.id, 1, 'normal', seeded(2))))!.id, 1, 'normal', seeded(2));
    expect(gearVerdict(s, helmet)).toMatchObject({ kind: 'better', empty: true });
    s.equipment.helmet = helmet;
    expect(gearVerdict(s, { ...helmet, uid: helmet.uid + 1 })).toMatchObject({ kind: 'same', empty: false });
  });
});

it('every rare find on a skill page is a real material', () => {
  for (const list of Object.values(LATE_FINDS)) for (const [id] of list!) expect(materialDef(id).id, id).toBe(id);
});
