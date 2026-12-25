import { materialDef } from '../../data/materials';
import { DEEP_SEAM_FOSSILS } from '../../data/skillingCraft';
import type { GameState, SkillId } from '../../engine/types';
import { fmt, MatIcon } from './common';
import './late-finds.css';

/** The rare late materials each gathering skill turns up, and where: used in the Inventory's crafting panel. */
export const LATE_FINDS: Partial<Record<SkillId, [id: string, where: string][]>> = {
  mining: [['resonator_2', 'Fossil beds below depth 135'], ['resonator_3', 'Mining 70'], ['resonator_4', 'Mining 90'], ...DEEP_SEAM_FOSSILS.map((f): [string, string] => [f.id, 'Fossil beds from depth 225']), ['primal_core_shard', 'Fossil and crystal layers from 270']],
  woodcutting: [['containment_sap', 'Hearts of Ancient giants'], ['living_heartwood', 'Spirit and Worldwood hearts']],
  harvesting: [['lifeforce_vital', 'Patches from level 40'], ['lifeforce_cinder', 'Patches from level 40'], ['lifeforce_rime', 'Patches from level 40'], ['lifeforce_blight', 'Patches from level 40'], ['sacred_blossom', 'Star Blooms']],
  thieving: [['kroten_cipher', 'Marks from level 52'], ['contraband_blueprint', 'Marks from level 68']],
  archaeology: [['seal_giant', 'Giant digs from level 55'], ['seal_surveyor', 'Surveyor digs from level 55'], ['seal_rimebound', 'Rimebound digs from level 55'], ['tri_seal_awakener', 'The Sealed Reliquary']],
};

export function LateFinds({ s, skill }: { s: GameState; skill: SkillId }) {
  const list = LATE_FINDS[skill];
  if (!list) return null;
  return (
    <section className="late-finds">
      <h3>Rare finds <small>for crafting on your gear</small></h3>
      <ul>{list.map(([id, where]) => <li key={id} className={s.storage.bank[id] ? 'have' : ''}><MatIcon id={id} size={38} /><b>{materialDef(id).name}</b><small>{where}</small><i className="num">{fmt(s.storage.bank[id] ?? 0)}</i></li>)}</ul>
    </section>
  );
}
