import { useRef, useState, type ReactNode } from 'react';
import { affixDef } from '../../data/affixes';
import { FOSSILS } from '../../data/craftMats';
import {
  ANOINT_NOTABLES,
  CATALYST_DEFS,
  CELESTIAL_BLESSINGS,
  CULTURAL_INFLUENCES,
  DEEP_SEAM_FOSSILS,
  EXPERIMENTED_FRAMES,
  HORTI_TAG_GROUPS,
  LIFEFORCE_ASPECTS,
  METALLURGICAL_TEMPERS,
  type CatalystKind,
  type HortiTag,
  type InfluenceId,
  type LifeforceAspect,
  type MetallurgicalTemperId,
} from '../../data/skillingCraft';
import { craftFits, type CraftOp, type CraftPreview } from '../../engine/craftPreview';
import { allMods, describeMod, itemName } from '../../engine/items';
import { ownedCraftableItems } from '../../engine/skillingCraft';
import type { GameState, Item } from '../../engine/types';
import { fmt, MatIcon } from './common';
import { CraftButton, type Bench } from './CraftBench';

interface Tool {
  op: CraftOp;
  name: string;
  label: ReactNode;
  mat: string;
}
interface Section {
  title: string;
  /** a choice the tools below it depend on */
  pick?: ReactNode;
  tools: Tool[];
}

const RES = [['fire_res', 'Fire'], ['cold_res', 'Cold'], ['light_res', 'Lightning']] as const;

/** Crafts from the late-game skills. The ones this item can take come first; the rest wait behind a fold. */
export function SkillingCraftTab({ s, item, bench, stamp }: { s: GameState; item: Item; bench: Bench<CraftOp, CraftPreview>; stamp: string }) {
  const [fossils, setFossils] = useState<string[]>([]);
  const [core, setCore] = useState(false);
  const [tag, setTag] = useState<HortiTag>('life');
  const [donorUid, setDonorUid] = useState<number | ''>('');
  const [anoint, setAnoint] = useState<string>(ANOINT_NOTABLES[0].id);
  const [oiled, setOiled] = useState('');
  const fits = useRef<{ stamp: string; ops: Map<string, boolean> }>({ stamp: '', ops: new Map() });
  if (fits.current.stamp !== stamp) fits.current = { stamp, ops: new Map() };
  const fitting = (op: CraftOp) => {
    const key = JSON.stringify(op);
    if (!fits.current.ops.has(key)) fits.current.ops.set(key, craftFits(s, item.uid, op));
    return fits.current.ops.get(key)!;
  };

  const bank = s.storage.bank;
  const n = (id: string) => <span className="dim">×{fmt(bank[id] ?? 0)}</span>;
  const mods = allMods(item);
  const donors = ownedCraftableItems(s).filter((x) => x.uid !== item.uid && x.rarity === 'rare' && !x.relic);
  const donor = donors.find((d) => d.uid === donorUid);
  const cultural = (i: Item | undefined) => (i ? allMods(i).find((m) => affixDef(m.affixId).influence)?.affixId ?? '' : '');
  const target = mods.some((m) => m.affixId === oiled) ? oiled : mods[0]?.affixId;
  const ownedFossils = [...FOSSILS, ...DEEP_SEAM_FOSSILS].filter((f) => (bank[f.id] ?? 0) > 0);
  const socketed = fossils.filter((id) => (bank[id] ?? 0) > 0);

  const sections: Section[] = [
    {
      title: 'Mining · Resonant Fossils',
      pick: ownedFossils.length === 0 ? <div className="dim small">You have no Fossils to socket.</div> : (
        <>
          <div className="muted small">Choose up to four Fossils, then an orb to roll them with.</div>
          <div className="craft-mod-picks">
            {ownedFossils.map((f) => (
              <button key={f.id} className={`btn sm ${socketed.includes(f.id) ? 'active' : ''}`} aria-pressed={socketed.includes(f.id)} title={f.desc}
                onClick={() => setFossils(socketed.includes(f.id) ? socketed.filter((x) => x !== f.id) : socketed.length < 4 ? [...socketed, f.id] : socketed)}>
                <MatIcon id={f.id} size={12} /> {f.name.replace(' Fossil', '')} {n(f.id)}
              </button>
            ))}
            {(bank.primal_core_shard ?? 0) > 0 && (
              <button className={`btn sm ${core ? 'active' : ''}`} aria-pressed={core} title="Guarantees a Deep-Seam modifier" onClick={() => setCore(!core)}>
                <MatIcon id="primal_core_shard" size={12} /> Primal Core Shard {n('primal_core_shard')}
              </button>
            )}
          </div>
        </>
      ),
      tools: socketed.length ? ([['chaos', 'Chaos Orb'], ['alchemy', 'Orb of Alchemy'], ['regal', 'Regal Orb']] as const).map(([orb, name]) => ({ op: { k: 'resonant', orb, fossils: socketed, ...(core ? { core } : {}) }, name: `Resonant ${name}`, label: <>Roll with {name} {n(orb)}</>, mat: orb })) : [],
    },
    {
      title: 'Woodcutting · Living Heartwood',
      tools: [
        { op: { k: 'graft' }, name: 'Heartwood graft', label: <>Graft an implicit (1) {n('living_heartwood')}</>, mat: 'living_heartwood' },
        { op: { k: 'synthesis' }, name: 'Heartwood synthesis', label: <>Turn a modifier into an implicit (3) {n('living_heartwood')}</>, mat: 'living_heartwood' },
      ],
    },
    {
      title: 'Foraging · Creep-Tended Grove',
      pick: (
        <label className="small muted">
          Modifier type to add{' '}
          <select className="input sm" value={tag} onChange={(e) => setTag(e.target.value as HortiTag)}>
            {(Object.keys(HORTI_TAG_GROUPS) as HortiTag[]).map((t) => <option key={t} value={t}>{HORTI_TAG_GROUPS[t].label}</option>)}
          </select>
        </label>
      ),
      tools: [
        { op: { k: 'sacred', tag }, name: 'Sacred Blossom', label: <>Add a {HORTI_TAG_GROUPS[tag].label} modifier {n('sacred_blossom')}</>, mat: 'sacred_blossom' },
        { op: { k: 'prune', tag }, name: 'Blight Lifeforce', label: <>Swap one for a {HORTI_TAG_GROUPS[tag].label} modifier (10) {n('lifeforce_blight')}</>, mat: 'lifeforce_blight' },
        ...(Object.keys(LIFEFORCE_ASPECTS) as LifeforceAspect[]).map((aspect): Tool => {
          const def = LIFEFORCE_ASPECTS[aspect];
          return { op: { k: 'reforge', aspect }, name: `${def.name} reforge`, label: <>Reforge, {def.name.split(' ')[0]} (5) {n(def.id)}</>, mat: def.id };
        }),
        { op: { k: 'keepSide', side: 'prefixes' }, name: 'Keep prefixes', label: 'Keep prefixes, reroll suffixes', mat: 'lifeforce_vital' },
        { op: { k: 'keepSide', side: 'suffixes' }, name: 'Keep suffixes', label: 'Keep suffixes, reroll prefixes', mat: 'lifeforce_rime' },
        ...RES.filter(([from]) => mods.some((m) => m.affixId === from)).flatMap(([from, a]) => RES.filter(([to]) => to !== from).map(([to, b]): Tool => ({
          op: { k: 'swapRes', from, to }, name: 'Cinder Lifeforce', label: `${a} to ${b} Resistance (4)`, mat: 'lifeforce_cinder',
        }))),
      ],
    },
    {
      title: 'Thieving · Ciphers and Blueprints',
      tools: [
        ...(item.veiledChoices ?? []).map((affix): Tool => ({ op: { k: 'unveil', affix }, name: 'Unveil', label: <>Unveil: {affixDef(affix).text.replace(/\{\d\}/g, '#')}</>, mat: 'kroten_cipher' })),
        { op: { k: 'cipher' }, name: 'Kroten Cipher', label: <>Kroten Cipher {n('kroten_cipher')}</>, mat: 'kroten_cipher' },
        { op: { k: 'blueprint' }, name: 'Contraband Blueprint', label: <>Contraband Blueprint {n('contraband_blueprint')}</>, mat: 'contraband_blueprint' },
      ],
    },
    {
      title: 'Archaeology · Seal-Stones',
      tools: (Object.keys(CULTURAL_INFLUENCES) as InfluenceId[]).map((id) => {
        const def = CULTURAL_INFLUENCES[id];
        return { op: { k: 'influence', id }, name: def.sealName, label: <>{def.sealName} {n(def.sealId)}</>, mat: def.sealId };
      }),
    },
    {
      title: 'Smelting and Smithing · Metallurgy',
      tools: [
        { op: { k: 'flux' }, name: 'Purified Flux', label: <>Purified Flux {n('purified_flux')}</>, mat: 'purified_flux' },
        { op: { k: 'masterHone' }, name: 'Masterwork Honing', label: <>Masterwork Honing {n('forge_spark')}</>, mat: 'forge_spark' },
        ...(Object.keys(METALLURGICAL_TEMPERS) as MetallurgicalTemperId[]).map((id): Tool => ({ op: { k: 'temper', id }, name: 'Seal-Steel Ingot', label: <>{METALLURGICAL_TEMPERS[id].label} {n('seal_steel_ingot')}</>, mat: 'seal_steel_ingot' })),
      ],
    },
    ...(donors.length && item.rarity === 'rare' ? [{
      title: 'Combine with another item',
      pick: (
        <select className="input sm" aria-label="Item to use up" value={donor?.uid ?? ''} onChange={(e) => setDonorUid(e.target.value ? Number(e.target.value) : '')}>
          <option value="">Choose the item to use up…</option>
          {donors.map((d) => <option key={d.uid} value={d.uid}>{itemName(d)} (item level {d.ilvl})</option>)}
        </select>
      ),
      tools: donor ? [
        { op: { k: 'recombine' as const, donor: donor.uid }, name: 'Recombine', label: 'Recombine the two', mat: 'worldheart_slag' },
        { op: { k: 'triSeal' as const, donor: donor.uid, mod: cultural(item), donorMod: cultural(donor) }, name: 'Tri-Seal Awakener', label: <>Tri-Seal Awakener {n('tri_seal_awakener')}</>, mat: 'tri_seal_awakener' },
      ] : [],
    }] : []),
    {
      title: 'Woodcrafting · Experimented Frames',
      tools: EXPERIMENTED_FRAMES.map((f) => ({ op: { k: 'frame', id: f.id }, name: f.name, label: <>{f.name} (2) {n('resonant_shaving')}</>, mat: 'resonant_shaving' })),
    },
    {
      title: 'Alchemy · Jewellery Catalysts',
      tools: (Object.keys(CATALYST_DEFS) as CatalystKind[]).map((kind) => ({ op: { k: 'catalyst', kind }, name: CATALYST_DEFS[kind].name, label: <>{CATALYST_DEFS[kind].name} {n(CATALYST_DEFS[kind].id)}</>, mat: CATALYST_DEFS[kind].id })),
    },
    {
      title: 'Astrology · Amulet anointing',
      pick: (
        <select className="input sm" aria-label="Notable to anoint" value={anoint} onChange={(e) => setAnoint(e.target.value)}>
          {ANOINT_NOTABLES.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.oils.map((o) => o.replace('oil_', '')).join(', ')})</option>)}
        </select>
      ),
      tools: [{ op: { k: 'anoint', id: anoint }, name: 'Astral Oils', label: 'Anoint', mat: ANOINT_NOTABLES.find((x) => x.id === anoint)!.oils[2] }],
    },
    {
      title: 'Astrology · Celestial Blessings',
      tools: (Object.keys(CELESTIAL_BLESSINGS) as (keyof typeof CELESTIAL_BLESSINGS)[]).map((id) => ({ op: { k: 'blessing', id }, name: 'Gilded Stardust', label: <>{id === 'celestial_ailment' ? 'Ailment Duration' : 'Mana Regeneration'} {n('gilded_stardust')}</>, mat: 'gilded_stardust' })),
    },
    { title: 'Fishing · Boundary-Salt', tools: [{ op: { k: 'salt' }, name: 'Boundary-Salt', label: <>Salt-Cure {n('boundary_salt')}</>, mat: 'boundary_salt' }] },
    ...(target ? [{
      title: 'Fishing · Abyssal Scale-Oil',
      pick: (
        <label className="small muted">
          Aim the next orb at{' '}
          <select className="input sm" value={target} onChange={(e) => setOiled(e.target.value)}>
            {mods.map((m) => <option key={m.affixId} value={m.affixId}>{describeMod(m)}</option>)}
          </select>
        </label>
      ),
      tools: ([['divine', 'Divine Orb'], ['annul', 'Orb of Annulment'], ['fractured', 'Fractured Orb']] as const).map(([orb, name]): Tool => ({ op: { k: 'scaleOil', orb, affix: target }, name: `Scale-Oil and ${name}`, label: <>With {name} {n('abyssal_scale_oil')}</>, mat: orb })),
    }] : []),
  ];

  const usable = (sec: Section) => !sec.tools.length || sec.tools.some((t) => fitting(t.op));
  const show = (sec: Section, all: boolean) => (
    <div key={sec.title} className="craft-section">
      <div className="section-label">{sec.title}</div>
      {all && sec.pick}
      <div className="craft-mod-picks">
        {/* a tool this item can never take is left out where others can be used */}
        {sec.tools.filter((t) => !all || fitting(t.op)).map((t) => <CraftButton key={JSON.stringify(t.op)} bench={bench} op={t.op} name={t.name} mat={t.mat}>{t.label}</CraftButton>)}
      </div>
    </div>
  );
  const rest = sections.filter((x) => !usable(x));
  return (
    <>
      {sections.filter(usable).map((x) => show(x, true))}
      {rest.length > 0 && (
        <details className="craft-unfit">
          <summary className="dim small">Not for this item right now ({rest.length})</summary>
          {rest.map((x) => show(x, false))}
        </details>
      )}
    </>
  );
}
