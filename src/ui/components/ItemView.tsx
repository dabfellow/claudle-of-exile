import { relicForm } from '../../data/relics';
import { Fragment } from 'react';
import { affixDef } from '../../data/affixes';
import { CORRUPTION_IMPLICITS } from '../../data/corruption';
import { ANOINT_NOTABLES, CATALYST_DEFS, CONTRABAND_ENCHANTS, CULTURAL_INFLUENCES, EXPERIMENTED_FRAMES } from '../../data/skillingCraft';
import { attributeReq, baseDef, uniqueDef, WEAPON_FAMILIES, type BaseDef, type UniqueDef } from '../../data/bases';
import { MECHANIC_INFO } from '../../data/passiveTree';
import { BASE_ATTACK_MS } from '../../data/gems';
import { forgeImplicits, hasKingsbronze } from '../../data/forging';
import { woodImplicits } from '../../engine/woodcrafting';
import { characterLevel } from '../../engine/character';
import { compareItem, type CompareRow, type CompareSkill, type GearComparison } from '../../engine/compare';
import { describeMod, itemName, tierLabel, tierRangeText } from '../../engine/items';
import { mechanicOf, STAT_MECHANIC } from '../../engine/mechanics';
import { itemRune, runeMult, runesOpen, runeText } from '../../engine/runes';
import { game } from '../../game';
import { accessoryMod, deriveStats, itemDefences, weaponPhys } from '../../engine/stats';
import type { EquipSlot, GameState, Item, RolledMod } from '../../engine/types';
import { Icon } from './Icon';
import { togglePin, Tooltip, useAltKey, Art, artUrl } from './common';
import { packArtUrl } from '../assets';

const RARITY_LABEL = { normal: 'Normal', magic: 'Magic', rare: 'Rare', unique: 'Unique' };

function EquipmentStatLines({ base, item }: { base: BaseDef; item?: Item }) {
  const phys = item && base.phys ? weaponPhys(item) : base.phys;
  const def = item ? itemDefences(item) : base;
  const aug = (now: number | undefined, was: number | undefined) => (now !== was ? 'mod' : undefined);
  return <>
    {base.phys && phys && <>
      <div>Physical Damage: <b className={aug(phys[1], base.phys[1])}>{phys[0]}–{phys[1]}</b></div>
      <div>
        Attack Time: <b>{(BASE_ATTACK_MS / (1 + (base.speed ?? 0) / 100) / 1000).toFixed(2)}s</b>
        {base.speed ? <span className="dim"> (+{base.speed}% speed)</span> : null} · Crit: <b>{base.crit}%</b>
      </div>
    </>}
    {base.tags.includes('armour') && <>
      {def.armour ? <div>Armour: <b className={aug(def.armour, base.armour)}>{def.armour}</b></div> : null}
      {def.evasion ? <div>Evasion Rating: <b className={aug(def.evasion, base.evasion)}>{def.evasion}</b></div> : null}
      {def.energyShield ? <div>Energy Shield: <b className={aug(def.energyShield, base.energyShield)}>{def.energyShield}</b></div> : null}
    </>}
  </>;
}

export function EquipmentBasePreview({ base }: { base: BaseDef }) {
  return <section className="equipment-base-preview" aria-label="Base stats">
    <h3>Base stats</h3>
    <EquipmentStatLines base={base} />
    {base.implicits?.filter((implicit) => implicit.text).map((implicit) => (
      <div className="equipment-base-implicit" key={implicit.text}>{implicit.text}</div>
    ))}
  </section>;
}

function ModLine({ mod, detail, state, uniqueItem }: { mod: RolledMod; detail: boolean; state?: GameState; uniqueItem?: UniqueDef | null }) {
  // class-mechanic knobs do nothing on other classes
  const mech = affixDef(mod.affixId).stats.map((k) => STAT_MECHANIC[k]).find(Boolean);
  const inactive = !!mech && !!state && mechanicOf(state) !== mech;
  const uMod = uniqueItem?.mods.find((m) => m.affixId === mod.affixId);
  const uRanges = uMod?.ranges;
  return (
    <div className={`mod ${mod.crafted ? 'crafted' : ''} ${mod.fractured ? 'fractured' : ''} ${inactive ? 'inactive' : ''}`}>
      {describeMod(mod)}
      {mod.fractured && <span className="mod-tier mod-fractured-badge">(fractured)</span>}
      {mod.elevated && <span className="mod-tier mod-elevated-badge" style={{ color: '#ff4d4d', fontWeight: 'bold' }}> (Doom T0)</span>}
      {mod.corruptionRange && <span className="mod-tier bad"> (Corruption T0)</span>}
      {mod.crafted && <span className="mod-tier">(crafted)</span>}
      {inactive && <span className="mod-tier">({MECHANIC_INFO[mech].name} — {MECHANIC_INFO[mech].cls} only)</span>}
      {detail && (mod.tier >= 0 || mod.corruptionRange) && (
        <span className="mod-tier">
          {tierLabel(mod)} · {tierRangeText(mod)}
        </span>
      )}
      {detail && !mod.corruptionRange && uRanges && uRanges.length > 0 && (
        <span className="mod-tier">
          ({uRanges.map(([lo, hi]) => (lo === hi ? `${lo}` : `${lo}–${hi}`)).join(' / ')})
        </span>
      )}
    </div>
  );
}

/** What late-game skilling crafts have added to an item (data/skillingCraft.ts). */
function SkillingCraftLines({ item }: { item: Item }) {
  const frame = item.experimentedFrame ? EXPERIMENTED_FRAMES.find((f) => f.id === item.experimentedFrame) : undefined;
  const anoint = item.anointed ? ANOINT_NOTABLES.find((n) => n.id === item.anointed) : undefined;
  const lines = [
    item.heartwoodImplicit && `${item.heartwoodImplicit.text} (Heartwood)`,
    item.celestialBlessing?.text,
    item.metallurgicalTemper?.text,
    frame && `${frame.text} (${frame.name})`,
    anoint && `Anointed, ${anoint.name}: ${anoint.text}`,
    item.contrabandEnchant && CONTRABAND_ENCHANTS[item.contrabandEnchant].desc,
    item.saltCured && 'Salt-Cured: +20% to all Elemental Resistances, 10% more Life and Damage, unaffected by Chilled ground',
  ].filter((x): x is string => !!x);
  const notes = [
    item.baseQuality ? `Purified base: +${item.baseQuality}%` : '',
    item.catalyst ? `${CATALYST_DEFS[item.catalyst.kind].name}: +${item.catalyst.quality}%` : '',
    item.influences?.length ? `Influence: ${item.influences.map((x) => CULTURAL_INFLUENCES[x].name).join(' and ')}` : '',
    item.veiledChoices?.length ? 'Unrevealed Kroten Cipher: choose one under Skilling in crafting' : '',
  ].filter(Boolean);
  return <>
    {lines.map((x) => <div key={x} className="mod crafted">{x}</div>)}
    {notes.map((x) => <div key={x} className="dim small">{x}</div>)}
  </>;
}

export function ItemTip({
  item,
  state,
  compare = true,
  pinned = false,
  into,
}: {
  item: Item;
  state?: GameState;
  compare?: boolean;
  pinned?: boolean;
  /** compare against this slot instead of the one equip() would pick (the off-hand picker) */
  into?: EquipSlot;
}) {
  const alt = useAltKey();
  const base = baseDef(item.baseId);
  const unique = item.uniqueId ? uniqueDef(item.uniqueId) : null;
  const name = itemName(item);
  const cmp = state && compare ? compareItem(state, item, into) : null;
  const implicits = [...(item.lostBaseImplicits ? [] : base.implicits ?? []), ...forgeImplicits(item), ...woodImplicits(item)].filter((i) => i.text);
  const corruption = item.corruptionImplicit && CORRUPTION_IMPLICITS[item.corruptionImplicit.id]?.text.replace('{0}', String(item.corruptionImplicit.value));
  const extraCraft = hasKingsbronze(item);
  return (
    <div className={`tip item-tip rar-${item.rarity}`}>
      <div className="item-tip-head">
        <div>{name}</div>
        {(item.rarity === 'rare' || item.rarity === 'unique') && <div>{base.name}</div>}
        {item.relic && <div className="relic-tag">✦ Restored Relic ✦</div>}
        {item.corrupted && <div className="bad">Corrupted</div>}
        {item.forgeSinging && !item.corrupted && <div className="relic-tag">Singing · choose an effect at the Forge</div>}
        {item.living && <div className="relic-tag">Living · Growth {item.living.growth}/10{item.corrupted && ' (sealed)'}</div>}
        {item.balanced !== undefined && <div className="relic-tag">Perfectly balanced</div>}
      </div>
      <div className="item-tip-body">
        <div className="muted small row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <span>
            {RARITY_LABEL[item.rarity]} {base.family ? `${base.twoHanded ? 'two-handed ' : ''}${WEAPON_FAMILIES[base.family].name.toLowerCase()}` : base.slot} · Item Level {item.ilvl}
          </span>
          {item.itemTier && item.itemTier > 1 && (
            <span
              className={`item-tier-badge tier-${item.itemTier}`}
              style={{
                fontSize: 10,
                fontWeight: 'bold',
                padding: '1px 5px',
                borderRadius: 3,
                textTransform: 'uppercase',
                border: '1px solid currentColor',
                color: item.itemTier === 5 ? '#ffd700' : item.itemTier === 4 ? '#d870e0' : item.itemTier === 3 ? '#5ea5ff' : '#4ade80',
                background: item.itemTier === 5 ? 'rgba(255, 215, 0, 0.15)' : 'rgba(255, 255, 255, 0.05)',
                boxShadow: item.itemTier === 5 ? '0 0 6px rgba(255, 215, 0, 0.4)' : undefined,
              }}
            >
              Tier {item.itemTier}
            </span>
          )}
        </div>
        <EquipmentStatLines base={base} item={item} />
        {!!item.quality && <div>Quality: <b>+{Number(item.quality.toFixed(1))}%</b></div>}
        <Requirements item={item} state={state} />
        {(implicits.length > 0 || item.doomImplicit || extraCraft || corruption) && <div className="sep" />}
        {implicits.map((i) => (
          <div key={i.text} className="mod">
            {i.text}
          </div>
        ))}
        {extraCraft && <div className="mod">Can have one additional crafted modifier</div>}
        {corruption && <div className="mod bad">{corruption} (Corruption)</div>}
        {item.doomImplicit && (
          <div className="mod mod-doom" style={{ color: '#e85a4f', fontWeight: 'bold' }}>
            {item.doomImplicit === 'doom_all_res' ? '+16% to all Elemental Resistances (Doom)'
              : item.doomImplicit === 'doom_damage' ? '20% increased Damage (Doom)'
              : item.doomImplicit === 'doom_max_life' ? '+10% increased Maximum Life (Doom)'
              : '+35% to Critical Strike Multiplier (Doom)'}
          </div>
        )}
        <SkillingCraftLines item={item} />
        {(item.prefixes.length > 0 || item.suffixes.length > 0) && <div className="sep" />}
        {item.prefixes.map((m, i) => (
          <ModLine key={`p${i}`} mod={accessoryMod(item, m)} detail={alt} state={state} uniqueItem={unique} />
        ))}
        {item.suffixes.map((m, i) => (
          <ModLine key={`s${i}`} mod={accessoryMod(item, m)} detail={alt} state={state} uniqueItem={unique} />
        ))}
        {item.voidSlot && <div className="dim small" style={{ color: '#9b6dde', marginTop: 4 }}>Void Slot: holds up to 7 modifiers</div>}
        <RuneLine item={item} state={state} />
        {unique && (
          <>
            <div className="sep" />
            <div className="unique-flavour">{unique.flavour}</div>
          </>
        )}
        {item.relic && relicForm(item.relic) && <div className="relic-lore">{relicForm(item.relic)!.lore}</div>}
        {cmp && <Comparison cmp={cmp} />}
        {item.impression && !item.corrupted && <div className="dim small">Wax impression taken: can be restored from the Inventory crafting panel</div>}
        {!pinned && (
          <div className="tip-hint">
            {item.rarity !== 'normal' && !alt ? 'Alt: ranges & keep open · ' : alt ? 'Alt held: staying open · ' : ''}Right-click: pin
          </div>
        )}
      </div>
    </div>
  );
}

/** The rune slot sits under the modifiers, in its rune's colour; an empty one shows once the skill is open. */
function RuneLine({ item, state }: { item: Item; state?: GameState }) {
  const rune = itemRune(item);
  if (!rune && !(state && runesOpen(state))) return null;
  const worn = !!state && Object.values(state.equipment).some((e) => e?.uid === item.uid);
  return (
    <>
      <div className="sep" />
      {rune ? (
        <div className="mod rune" style={{ color: rune.family.color }}>
          {runeText(rune, item, state && worn ? runeMult(state, rune.family.id) : 1)}
          <span className="mod-tier">({rune.name})</span>
        </div>
      ) : (
        <div className="dim small">Rune slot: empty</div>
      )}
    </>
  );
}

const ATTR_LABEL = { str: 'Str', dex: 'Dex', int: 'Int' } as const;

function Requirements({ item, state }: { item: Item; state?: GameState }) {
  const base = baseDef(item.baseId);
  const req = attributeReq(base);
  const lvl = state ? characterLevel(state) : Infinity;
  const have = state ? deriveStats(state, []).attributes : null;
  const parts: { text: string; ok: boolean }[] = [{ text: `Level ${base.reqLevel}`, ok: lvl >= base.reqLevel }];
  for (const [a, n] of Object.entries(req) as [keyof typeof ATTR_LABEL, number][]) {
    parts.push({ text: `${n} ${ATTR_LABEL[a]}`, ok: !have || have[a] >= n });
  }
  return (
    <div className="muted small">
      Requires{' '}
      {parts.map((p, i) => (
        <span key={p.text} className={p.ok ? '' : 'bad'}>
          {i > 0 ? ', ' : ''}
          {p.text}
        </span>
      ))}
    </div>
  );
}

const fmtRow = (r: CompareRow, n: number) => `${n.toFixed(r.digits ?? 0)}${r.unit ?? ''}`;

function CompareRows({ rows }: { rows: CompareRow[] }) {
  return (
    <div className="compare-list">
      {rows.map((r) => {
        const gain = r.after - r.before;
        const same = Math.abs(gain) < 0.05;
        return (
          <Fragment key={r.label}>
            <span className="muted">{r.label}</span>
            <span>{r.text ? `${r.text[0]} → ${r.text[1]}` : `${fmtRow(r, r.before)} → ${fmtRow(r, r.after)}`}</span>
            <span className={same ? 'dim' : gain > 0 ? 'good' : 'bad'}>{same ? '=' : `${gain > 0 ? '+' : '−'}${fmtRow(r, Math.abs(gain))}`}</span>
          </Fragment>
        );
      })}
    </div>
  );
}

function CompareSkills({ skills }: { skills: CompareSkill[] }) {
  return (
    <div className="compare-list">
      {skills.map((k) => {
        const pct = k.before > 0 ? ((k.after - k.before) / k.before) * 100 : 0;
        return (
          <Fragment key={k.name}>
            <span className="muted">{k.name}</span>
            <span className={k.blocked ? 'bad' : ''}>{k.blocked ?? `${k.before.toFixed(1)} → ${k.after.toFixed(1)}`}</span>
            <span className={k.blocked ? 'bad' : Math.abs(pct) < 0.05 ? 'dim' : pct > 0 ? 'good' : 'bad'}>
              {k.blocked ? '' : k.before <= 0 ? 'new' : Math.abs(pct) < 0.05 ? '=' : `${pct > 0 ? '+' : '−'}${Math.abs(pct).toFixed(1)}%`}
            </span>
          </Fragment>
        );
      })}
    </div>
  );
}

/** Side by side with what's worn: the two items, your skills' damage, then your character's totals. */
function Comparison({ cmp }: { cmp: GearComparison }) {
  return (
    <>
      <div className="sep" />
      <div className="compare-head">
        {cmp.worn ? <>Compared with <span className={`rarity-${cmp.worn.rarity}`}>{itemName(cmp.worn)}</span></> : 'Nothing worn in this slot'}
      </div>
      {cmp.alsoRemoves && <div className="bad small">Also takes off {itemName(cmp.alsoRemoves)}</div>}
      {cmp.base.length > 0 && <CompareRows rows={cmp.base} />}
      {cmp.skills.some((k) => k.blocked || Math.abs(k.after - k.before) >= 0.05) && (
        <>
          <div className="compare-sub">Your skills, damage per second</div>
          <CompareSkills skills={cmp.skills} />
        </>
      )}
      {cmp.character.length > 0 && (
        <>
          <div className="compare-sub">Your character</div>
          <CompareRows rows={cmp.character} />
        </>
      )}
    </>
  );
}

export function ItemIcon({ item, size = 26 }: { item: Item; size?: number }) {
  const slot = baseDef(item.baseId).slot;
  const fallback = <Icon name={slot} size={size} color="var(--rar)" stroke={1.6} />;
  const unique = item.uniqueId && `uniques/${item.uniqueId}`;
  const key = unique && (artUrl(unique) || packArtUrl(unique)) ? unique : `items/${item.baseId}`;
  return <Art src={key} alt={baseDef(item.baseId).name} size={Math.round(size * 1.45)} fallback={fallback} />;
}

export function ItemCell({
  item,
  state,
  selected,
  marked,
  onClick,
  onContextMenu,
  style,
  into,
}: {
  item: Item;
  state?: GameState;
  selected?: boolean;
  marked?: boolean;
  onClick?: () => void;
  onContextMenu?: () => void;
  style?: React.CSSProperties;
  into?: EquipSlot;
}) {
  return (
    <Tooltip content={<ItemTip item={item} state={state} into={into} />}>
      <button
        className={`cell rar-${item.rarity} ${selected ? 'selected' : ''} ${marked ? 'marked' : ''}`}
        style={style}
        onClick={onClick}
        onContextMenu={(e) => {
          e.preventDefault();
          if (onContextMenu) onContextMenu();
          else pinItem(item);
        }}
      >
        <ItemIcon item={item} />
        <span className="ilvl">{item.ilvl}</span>
        {item.itemTier && item.itemTier > 1 && (
          <span
            className="item-cell-tier"
            style={{
              position: 'absolute',
              top: 1,
              right: 2,
              fontSize: 9,
              fontWeight: 800,
              lineHeight: 1,
              color: item.itemTier === 5 ? '#ffd700' : item.itemTier === 4 ? '#d870e0' : item.itemTier === 3 ? '#5ea5ff' : '#4ade80',
              textShadow: '0 0 3px #000, 0 0 5px #000',
            }}
          >
            T{item.itemTier}
          </span>
        )}
      </button>
    </Tooltip>
  );
}

/** Right-click any item to pin its tooltip to the compare dock. */
export function pinItem(item: Item): void {
  togglePin({
    key: `item-${item.uid}`,
    title: itemName(item),
    render: () => <ItemTip item={item} state={game.state} pinned />,
  });
}
