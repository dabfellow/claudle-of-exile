import { expect, it } from 'vitest';
import { EXTRA_ZONES, MARTYR, ZONES } from '../src/data/zones';
import '../src/data/maps';
import { enemyIcons } from '../src/ui/components/EnemyIcon';

it('covers campaign, maps and summoned enemies with populated atlas cells', () => {
  const ids = new Set([MARTYR.id, 'boss_regent_luna', 'cracked_fault', 'choir_mending', 'choir_wall', 'choir_haste']);
  for (const zone of [...ZONES, ...EXTRA_ZONES]) {
    for (const monster of [...zone.monsters, zone.boss]) ids.add(monster.id);
  }
  expect([...ids].filter(id => !enemyIcons.has(id))).toEqual([]);
  expect(new Set([...enemyIcons.values()].map(icon => icon.cell)).size).toBe(136);
});

it('varies silhouettes within each campaign encounter', () => {
  for (const zone of ZONES) {
    const monsters = [...zone.monsters, zone.boss];
    expect(new Set(monsters.map(m => enemyIcons.get(m.id)?.cell)).size, zone.id).toBe(monsters.length);
  }
});
