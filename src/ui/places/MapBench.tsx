import { useState, type CSSProperties } from 'react';
import { ATLAS_SPECIAL_PERKS, LOST_PLACES, type SpecialMapKind } from '../../data/cartography';
import { isLateCraft } from '../../data/lateCrafts';
import { actionDef, actionsFor, type SkillAction } from '../../data/skills';
import { cartographyPreview, upgradeCost } from '../../engine/cartography';
import { mapsHeld, startSpecialMap } from '../../engine/maps';
import { quickStart } from '../../engine/quickStart';
import { skillLevel } from '../../engine/skills';
import { game, useGame } from '../../game';
import { fmt } from '../components/common';
import { AtlasTab, AwayMaps, OutputArt, SPECIAL, StationArt } from '../components/CartographyBoard';
import { Icon } from '../components/Icon';
import { SkillMinigame } from '../components/SkillMinigame';
import type { Page } from '../Layout';
import { BatchPick, BenchCard, LateShelf, PictureTabs, RecipeShelf } from './Bench';
import { Stage, workFor } from './Stage';
import './map-bench.css';

type Room = 'special' | 'upgrades' | 'tools' | 'atlas';
const KINDS = Object.keys(SPECIAL) as SpecialMapKind[];
const roomOf = (a: SkillAction): Room => (a.specialMap ? 'special' : a.chart?.upgrade ? 'upgrades' : 'tools');

/** What makes each special map worth running, a few words at a time. */
const PERKS: Record<SpecialMapKind, string[]> = {
  boss: ['10 packs', 'Boss has ×1.5 life', '×3 boss loot', 'Tier 5+: 25% Inscription Fragment', 'Tier 8+: 30% Guardian Scrap'],
  vault: ['Half the packs', '×2 rare monsters', 'End chest: ×10 currency rolls', '1–3 Vault Scraps'],
  guardian: ['Stronger tier 10 Guardian', 'Drops 1 Guardian Trophy'],
  pinnacle: ['Pinnacle boss', '×3 life, ×1.5 damage', 'Atlas Survey Record or Reliquary Fragment'],
  lost: ['A lost place with its own boss', '2 unique-map uniques', '1 Atlas Survey Record'],
};
const INKS = ['chart_vellum', 'chart_fine_vellum', 'chart_gall_ink', 'chart_sepia_ink'];

/** Cartography: special maps, better maps, and the tools that change them, drafted by clicking the table. */
export function MapBench({ go }: { go?: (page: Page) => void }) {
  const s = useGame();
  const level = skillLevel(s, 'cartography');
  const [id, setId] = useState(() => {
    const going = s.action?.kind === 'skill' ? actionDef(s.action.actionId) : undefined;
    return (going?.skill === 'cartography' ? going : quickStart(s, 'cartography')?.action)?.id ?? INKS[0];
  });
  const a = actionDef(id);
  const [room, setRoom] = useState<Room>(() => roomOf(a));
  const [note, say] = useState('');
  const all = actionsFor('cartography').filter((x) => !x.batchOf && !isLateCraft(x)).sort((x, y) => x.level - y.level);
  const upgrades = all.filter((x) => x.chart?.upgrade);
  const tools = all.filter((x) => roomOf(x) === 'tools');
  const pick = (x: SkillAction) => { setId(x.id); say(''); };
  const enter = (r: Room) => {
    setRoom(r);
    say('');
    if (r === 'atlas' || roomOf(a) === r) return;
    const list = all.filter((x) => roomOf(x) === r);
    pick(list.filter((x) => x.level <= level).at(-1) ?? list[0]);
  };

  const tier = a.specialMap?.tier ?? 1;
  const kindAction = (kind: SpecialMapKind) => (kind === 'boss' || kind === 'vault' ? actionDef(`special_${kind}_t${a.specialMap?.kind === kind ? tier : 1}`) : all.find((x) => x.specialMap?.kind === kind)!);
  const plainTier = a.chart?.upgrade ? a.chart.tier - 1 : a.specialMap?.needsPlainTier;
  const plainNeed = a.chart?.upgrade ? upgradeCost(s, a) : plainTier ? 1 : 0;
  const plainHave = plainTier ? mapsHeld(s, plainTier) : 0;
  const ready = s.cartography.specialMaps;
  const work = workFor(s, a);

  return (
    <>
      <Stage skill="cartography" go={go} work={room === 'atlas' ? null : work} />
      <div className="bench chartroom">
        <AwayMaps />
        <PictureTabs label="Cartography" value={room} onChange={enter} tabs={[
          { id: 'special', label: 'Special maps', art: <StationArt name="boss-map" size={42} />, note: ready.length ? `${ready.length} ready to run` : 'Bosses and vaults', alert: ready.length > 0, tut: 'carto-special' },
          { id: 'upgrades', label: 'Better maps', art: <StationArt name="plain-map" size={42} />, note: 'Trade up a tier', tut: 'carto-upgrades' },
          { id: 'tools', label: 'Inks and Sextants', art: <OutputArt a={actionDef(tools.find((x) => /sextant/.test(x.id))?.id ?? INKS[0])} size={38} />, note: 'And folios, keys' },
          { id: 'atlas', label: 'Atlas', art: <Icon name="book" size={30} color="#e9c98f" />, note: `${s.cartography.atlas.length} filed` },
        ]} />

        {room === 'special' && ready.length > 0 && (
          <section className="ready-maps">
            <h3>Ready to run</h3>
            <div>
              {ready.map((m) => (
                <button key={m.uid} type="button" style={{ '--seal': SPECIAL[m.kind].seal } as CSSProperties} onClick={() => { const no = game.act((st, ctx) => startSpecialMap(st, ctx, m.uid)); if (no) say(no); else go?.('combat'); }}>
                  <StationArt name={SPECIAL[m.kind].icon} size={50} />
                  <b>{LOST_PLACES.find((p) => p.id === m.lostId)?.name ?? SPECIAL[m.kind].label}</b>
                  <small>{m.lostId ? 'Lost place' : `Tier ${m.tier}`}</small><span>Run ›</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {room === 'atlas' && <SkillMinigame skill="cartography" />}
        {room === 'atlas' ? <AtlasTab s={s} /> : (
          <div className="bench-body">
            <SkillMinigame skill="cartography" />
            <div className="bench-shelves">
              {room === 'special' && (
                <div className="chart-table" role="group" aria-label="Special maps">
                  {KINDS.map((kind) => {
                    const x = kindAction(kind);
                    const locked = x.level > level;
                    return (
                      <button key={kind} type="button" className={`chart ${locked ? 'locked' : ''}`} aria-pressed={a.specialMap?.kind === kind} style={{ '--seal': SPECIAL[kind].seal } as CSSProperties} onClick={() => pick(x)}>
                        <StationArt name={SPECIAL[kind].icon} size={92} />
                        <b>{SPECIAL[kind].label}</b>
                        <span>{locked ? <><Icon name="lock" size={11} /> Level {x.level}</> : PERKS[kind][kind === 'boss' ? 2 : kind === 'vault' ? 2 : 1]}</span>
                        <i aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              )}
              {room === 'upgrades' && (
                <div className="tier-road" role="group" aria-label="Map tiers">
                  {[1, ...upgrades.map((x) => x.chart!.tier)].map((t) => {
                    const x = upgrades.find((u) => u.chart!.tier === t);
                    const locked = !!x && x.level > level;
                    return (
                      <button key={t} type="button" disabled={!x} aria-pressed={x?.id === a.id} className={`${t <= 5 ? 'white' : t <= 8 ? 'yellow' : 'red'} ${locked ? 'locked' : ''}`} onClick={() => x && pick(x)} title={x ? `Make tier ${t} maps${locked ? ` from level ${x.level}` : ''}` : 'Tier 1 maps drop from monsters'}>
                        <StationArt name="plain-map" size={62} /><b>Tier {t}</b><span className="num">{locked ? <><Icon name="lock" size={11} /> {x!.level}</> : `${fmt(mapsHeld(s, t))} held`}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              {room === 'tools' && <>
                <RecipeShelf s={s} label="Inks and vellum" counts recipes={tools.filter((x) => INKS.includes(x.id))} picked={a.batchOf ?? a.id} onPick={pick} art={(x) => <OutputArt a={x} size={56} />} />
                <RecipeShelf s={s} label="Sextants, folios and keys" counts recipes={tools.filter((x) => !INKS.includes(x.id))} picked={a.batchOf ?? a.id} onPick={pick} art={(x) => <OutputArt a={x} size={56} />} />
                <LateShelf s={s} skill="cartography" picked={a.id} onPick={pick} />
              </>}
            </div>
            <BenchCard s={s} a={a} work={work} title={a.specialMap ? SPECIAL[a.specialMap.kind].label : a.chart?.upgrade ? `Tier ${a.chart.tier} map` : a.name} art={isLateCraft(a) ? undefined : <OutputArt a={a} size={78} />}>
              {!!plainTier && <ul className="cost-chips"><li className={plainHave < plainNeed ? 'short' : ''}><StationArt name="plain-map" size={36} /><b className="num">{fmt(plainHave)}<i>/{fmt(plainNeed)}</i></b><span>Tier {plainTier} maps</span></li></ul>}
              {(a.specialMap?.kind === 'boss' || a.specialMap?.kind === 'vault') && (
                <div className="tier-pick"><b>Which tier</b><div role="group" aria-label="Which tier">
                  {Array.from({ length: 10 }, (_, i) => i + 1).map((t) => <button key={t} type="button" aria-pressed={t === tier} className={mapsHeld(s, t) ? '' : 'none'} title={`${mapsHeld(s, t)} plain tier ${t} maps held`} onClick={() => pick(actionDef(`special_${a.specialMap!.kind}_t${t}`))}><b>{t}</b><small className="num">{mapsHeld(s, t)}</small></button>)}
                </div></div>
              )}
              {a.specialMap ? <ul className="map-perks">{PERKS[a.specialMap.kind].map((p) => <li key={p}>{p}</li>)}</ul>
                : cartographyPreview(s, a).filter((line) => !line.startsWith('Supplies cover')).map((line) => <p key={line} className="bench-note">{line}</p>)}
              <BatchPick s={s} a={a} onPick={pick} />
              {note && <p className="bench-note" role="status">{note}</p>}
            </BenchCard>
          </div>
        )}
        {room === 'atlas' && !s.cartography.atlas.length && <p className="shelf-hint">First perk at {ATLAS_SPECIAL_PERKS[0].entries} maps filed</p>}
      </div>
    </>
  );
}
