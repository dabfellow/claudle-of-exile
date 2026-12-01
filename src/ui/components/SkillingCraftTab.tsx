import { useState } from 'react';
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
import { allMods, itemName } from '../../engine/items';
import {
  applyAbyssalScaleOil,
  applyAmuletAnoint,
  applyBoundarySalt,
  applyCelestialBlessing,
  applyContrabandBlueprint,
  applyCulturalSeal,
  applyExperimentedFrame,
  applyHeartwoodGraft,
  applyHeartwoodSynthesis,
  applyJewelleryCatalyst,
  applyKrotenCipher,
  applyMasterworkHoning,
  applyMetallurgicalTemper,
  applyPurifiedFlux,
  applyResonantOrb,
  applyTriSealAwakener,
  hortiAugmentTag,
  hortiKeepSide,
  hortiPruneGraft,
  hortiReforgeAspect,
  hortiSwapRes,
  ownedCraftableItems,
  recombineItems,
  unveilKrotenCipher,
} from '../../engine/skillingCraft';
import type { GameState, Item } from '../../engine/types';
import { game } from '../../game';

export function SkillingCraftTab({ s, item, onCraft }: { s: GameState; item: Item; onCraft: () => void }) {
  const [err, setErr] = useState<string | null>(null);
  const [selectedFossils, setSelectedFossils] = useState<string[]>([]);
  const [useCoreShard, setUseCoreShard] = useState(false);
  const [hortiTag, setHortiTag] = useState<HortiTag>('life');
  const [donorUid, setDonorUid] = useState<number | ''>('');
  const [anointId, setAnointId] = useState<string>(ANOINT_NOTABLES[0].id);
  const [oilAffixId, setOilAffixId] = useState<string>('');

  const run = (res: string | null) => {
    setErr(res);
    if (!res) onCraft();
  };

  const bank = s.storage.bank;
  const allFossils = [...FOSSILS, ...DEEP_SEAM_FOSSILS];
  const mods = allMods(item);
  const donors = ownedCraftableItems(s).filter((x) => x.uid !== item.uid && x.rarity === 'rare' && !x.relic);

  const toggleFossil = (id: string) => {
    setSelectedFossils((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 4 ? [...prev, id] : prev,
    );
  };

  return (
    <div className="craft-section" style={{ gap: 10 }}>
      {err && <div className="small" style={{ color: '#e85a4f' }}>{err}</div>}

      {/* Mining: Resonant Fossils */}
      <div>
        <div className="section-label">Mining · Resonant Fossils & Deep-Seam</div>
        <div className="row wrap" style={{ gap: 4 }}>
          {allFossils.map((f) => {
            const count = bank[f.id] ?? 0;
            const active = selectedFossils.includes(f.id);
            return (
              <button
                key={f.id}
                className={`btn sm ${active ? 'active' : ''}`}
                disabled={count < 1 && !active}
                title={f.desc}
                onClick={() => toggleFossil(f.id)}
              >
                {f.name} <span className="dim">×{count}</span>
              </button>
            );
          })}
        </div>
        <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
          <label className="small" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <input type="checkbox" checked={useCoreShard} onChange={(e) => setUseCoreShard(e.target.checked)} />
            Primal Core Shard (×{bank.primal_core_shard ?? 0})
          </label>
          {(['chaos', 'alchemy', 'regal'] as const).map((orb) => (
            <button
              key={orb}
              className="btn sm"
              disabled={!selectedFossils.length}
              onClick={() => run(game.act((st, ctx) => applyResonantOrb(st, ctx, orb, item.uid, selectedFossils, useCoreShard)))}
            >
              Roll ({orb})
            </button>
          ))}
        </div>
      </div>

      {/* Woodcutting: Heartwood */}
      <div>
        <div className="section-label">Woodcutting · Living Heartwood (×{bank.living_heartwood ?? 0})</div>
        <div className="row wrap" style={{ gap: 6 }}>
          <button className="btn sm" onClick={() => run(game.act((st, ctx) => applyHeartwoodGraft(st, ctx, item.uid)))}>
            Graft Implicit (1)
          </button>
          <button className="btn sm" onClick={() => run(game.act((st, ctx) => applyHeartwoodSynthesis(st, ctx, item.uid)))}>
            Synthesise Explicit (3)
          </button>
        </div>
      </div>

      {/* Foraging: Horti-Crafting */}
      <div>
        <div className="section-label">Foraging · Creep-Tended Grove</div>
        <div className="row wrap" style={{ gap: 4 }}>
          {(Object.keys(LIFEFORCE_ASPECTS) as LifeforceAspect[]).map((asp) => (
            <button
              key={asp}
              className="btn sm"
              onClick={() => run(game.act((st, ctx) => hortiReforgeAspect(st, ctx, item.uid, asp)))}
            >
              Reforge {LIFEFORCE_ASPECTS[asp].name.split(' ')[0]} (×{bank[LIFEFORCE_ASPECTS[asp].id] ?? 0})
            </button>
          ))}
        </div>
        <div className="row wrap" style={{ gap: 4, marginTop: 4 }}>
          <button className="btn sm" onClick={() => run(game.act((st, ctx) => hortiKeepSide(st, ctx, item.uid, 'prefixes')))}>
            Keep Prefixes
          </button>
          <button className="btn sm" onClick={() => run(game.act((st, ctx) => hortiKeepSide(st, ctx, item.uid, 'suffixes')))}>
            Keep Suffixes
          </button>
          <select className="input sm" value={hortiTag} onChange={(e) => setHortiTag(e.target.value as HortiTag)}>
            {(Object.keys(HORTI_TAG_GROUPS) as HortiTag[]).map((t) => (
              <option key={t} value={t}>{HORTI_TAG_GROUPS[t].label}</option>
            ))}
          </select>
          <button className="btn sm" onClick={() => run(game.act((st, ctx) => hortiPruneGraft(st, ctx, item.uid, hortiTag)))}>
            Remove non-{HORTI_TAG_GROUPS[hortiTag].label}, Add {HORTI_TAG_GROUPS[hortiTag].label}
          </button>
          <button className="btn sm" onClick={() => run(game.act((st, ctx) => hortiAugmentTag(st, ctx, item.uid, hortiTag)))}>
            Sacred Augment {HORTI_TAG_GROUPS[hortiTag].label} (×{bank.sacred_blossom ?? 0})
          </button>
        </div>
        {(['fire_res', 'cold_res', 'light_res'] as const).some((r) => mods.some((m) => m.affixId === r)) && (
          <div className="row wrap" style={{ gap: 4, marginTop: 4 }}>
            {(['fire_res', 'cold_res', 'light_res'] as const).map((from) =>
              mods.some((m) => m.affixId === from)
                ? (['fire_res', 'cold_res', 'light_res'] as const)
                    .filter((to) => to !== from)
                    .map((to) => (
                      <button key={`${from}_${to}`} className="btn sm" onClick={() => run(game.act((st) => hortiSwapRes(st, item.uid, from, to)))}>
                        Swap {from.replace('_res', '')} → {to.replace('_res', '')}
                      </button>
                    ))
                : null,
            )}
          </div>
        )}
      </div>

      {/* Thieving: Kroten Cipher & Contraband Blueprint */}
      <div>
        <div className="section-label">Thieving · Kroten Ciphers & Blueprints</div>
        <div className="row wrap" style={{ gap: 6 }}>
          <button className="btn sm" onClick={() => run(game.act((st, ctx) => applyKrotenCipher(st, ctx, item.uid)))}>
            Kroten Cipher (×{bank.kroten_cipher ?? 0})
          </button>
          <button className="btn sm" onClick={() => run(game.act((st, ctx) => applyContrabandBlueprint(st, ctx, item.uid)))}>
            Contraband Blueprint (×{bank.contraband_blueprint ?? 0})
          </button>
        </div>
        {item.veiledChoices && item.veiledChoices.length > 0 && (
          <div className="row wrap" style={{ gap: 4, marginTop: 4 }}>
            {item.veiledChoices.map((cid) => (
              <button key={cid} className="btn sm active" onClick={() => run(game.act((st, ctx) => unveilKrotenCipher(st, ctx, item.uid, cid)))}>
                Unveil: {affixDef(cid).text}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Archaeology: Cultural Seals & Tri-Seal Awakening */}
      <div>
        <div className="section-label">Archaeology · Cultural Seals & Tri-Seal Awakening</div>
        <div className="row wrap" style={{ gap: 4 }}>
          {(Object.keys(CULTURAL_INFLUENCES) as InfluenceId[]).map((inf) => (
            <button key={inf} className="btn sm" onClick={() => run(game.act((st, ctx) => applyCulturalSeal(st, ctx, item.uid, inf)))}>
              Stamp {CULTURAL_INFLUENCES[inf].name} (×{bank[CULTURAL_INFLUENCES[inf].sealId] ?? 0})
            </button>
          ))}
        </div>
      </div>

      {/* Smelting & Smithing */}
      <div>
        <div className="section-label">Smelting & Smithing · Metallurgy, Honing & Recombination</div>
        <div className="row wrap" style={{ gap: 4 }}>
          <button className="btn sm" onClick={() => run(game.act((st, ctx) => applyPurifiedFlux(st, ctx, item.uid)))}>
            Purified Flux +5% Base (×{bank.purified_flux ?? 0})
          </button>
          {(Object.keys(METALLURGICAL_TEMPERS) as MetallurgicalTemperId[]).map((tid) => (
            <button key={tid} className="btn sm" onClick={() => run(game.act((st, ctx) => applyMetallurgicalTemper(st, ctx, item.uid, tid)))}>
              {METALLURGICAL_TEMPERS[tid].label} (×{bank.seal_steel_ingot ?? 0})
            </button>
          ))}
          <button className="btn sm" onClick={() => run(game.act((st, ctx) => applyMasterworkHoning(st, ctx, item.uid)))}>
            Masterwork Honing (×{bank.forge_spark ?? 0})
          </button>
        </div>
        {donors.length > 0 && (
          <div className="row wrap" style={{ gap: 4, marginTop: 4 }}>
            <select className="input sm" value={donorUid} onChange={(e) => setDonorUid(e.target.value ? Number(e.target.value) : '')}>
              <option value="">Select donor item...</option>
              {donors.map((d) => (
                <option key={d.uid} value={d.uid}>{itemName(d)} (ilvl {d.ilvl})</option>
              ))}
            </select>
            <button
              className="btn sm"
              disabled={!donorUid}
              onClick={() => donorUid && run(game.act((st, ctx) => recombineItems(st, ctx, item.uid, Number(donorUid))))}
            >
              Recombine
            </button>
            <button
              className="btn sm"
              disabled={!donorUid}
              onClick={() => {
                if (!donorUid) return;
                const d = donors.find((x) => x.uid === Number(donorUid));
                const mA = mods.find((m) => affixDef(m.affixId).influence);
                const mB = d ? allMods(d).find((m) => affixDef(m.affixId).influence) : undefined;
                run(game.act((st, ctx) => applyTriSealAwakener(st, ctx, item.uid, Number(donorUid), mA?.affixId ?? '', mB?.affixId ?? '')));
              }}
            >
              Tri-Seal Awaken (×{bank.tri_seal_awakener ?? 0})
            </button>
          </div>
        )}
      </div>

      {/* Woodcrafting: Experimented Frames */}
      <div>
        <div className="section-label">Woodcrafting · Experimented Frames (×{bank.resonant_shaving ?? 0} Shavings)</div>
        <div className="row wrap" style={{ gap: 4 }}>
          {EXPERIMENTED_FRAMES.map((f) => (
            <button key={f.id} className="btn sm" title={f.text} onClick={() => run(game.act((st, ctx) => applyExperimentedFrame(st, ctx, item.uid, f.id)))}>
              {f.name}
            </button>
          ))}
        </div>
      </div>

      {/* Alchemy: Jewellery Catalysts */}
      <div>
        <div className="section-label">Alchemy · Jewellery Catalysts</div>
        <div className="row wrap" style={{ gap: 4 }}>
          {(Object.keys(CATALYST_DEFS) as CatalystKind[]).map((ck) => (
            <button key={ck} className="btn sm" title={CATALYST_DEFS[ck].desc} onClick={() => run(game.act((st, ctx) => applyJewelleryCatalyst(st, ctx, item.uid, ck)))}>
              {CATALYST_DEFS[ck].name} (×{bank[CATALYST_DEFS[ck].id] ?? 0})
            </button>
          ))}
        </div>
      </div>

      {/* Astrology: Amulet Anointing & Ring Blessing */}
      <div>
        <div className="section-label">Astrology · Anointing & Celestial Blessing</div>
        <div className="row wrap" style={{ gap: 4 }}>
          <select className="input sm" value={anointId} onChange={(e) => setAnointId(e.target.value)}>
            {ANOINT_NOTABLES.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name} ({n.oils.map((o) => o.replace('oil_', '')).join('+')})
              </option>
            ))}
          </select>
          <button className="btn sm" onClick={() => run(game.act((st, ctx) => applyAmuletAnoint(st, ctx, item.uid, anointId)))}>
            Anoint Amulet
          </button>
          {(Object.keys(CELESTIAL_BLESSINGS) as (keyof typeof CELESTIAL_BLESSINGS)[]).map((bid) => (
            <button key={bid} className="btn sm" onClick={() => run(game.act((st, ctx) => applyCelestialBlessing(st, ctx, item.uid, bid)))}>
              Ring: {bid === 'celestial_ailment' ? 'Ailment Dur' : 'Mana Regen'} (×{bank.gilded_stardust ?? 0})
            </button>
          ))}
        </div>
      </div>

      {/* Fishing (Saltmere): Boundary-Salt & Abyssal Scale-Oil */}
      <div>
        <div className="section-label">Saltmere · Boundary-Salt & Abyssal Scale-Oil</div>
        <div className="row wrap" style={{ gap: 4 }}>
          <button className="btn sm" onClick={() => run(game.act((st, ctx) => applyBoundarySalt(st, ctx, item.uid)))}>
            Boundary-Salt (×{bank.boundary_salt ?? 0})
          </button>
          {mods.length > 0 && (
            <>
              <select className="input sm" value={oilAffixId} onChange={(e) => setOilAffixId(e.target.value)}>
                <option value="">Target mod for Scale-Oil...</option>
                {mods.map((m) => (
                  <option key={m.affixId} value={m.affixId}>{affixDef(m.affixId).label || m.affixId}</option>
                ))}
              </select>
              {(['divine', 'annul', 'fractured'] as const).map((orb) => (
                <button
                  key={orb}
                  className="btn sm"
                  disabled={!oilAffixId}
                  onClick={() => oilAffixId && run(game.act((st, ctx) => applyAbyssalScaleOil(st, ctx, item.uid, orb, oilAffixId)))}
                >
                  Scale-Oil + {orb} (×{bank.abyssal_scale_oil ?? 0})
                </button>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
