import { useState, type CSSProperties } from 'react';
import { mutationDef, RARITY_LABEL, speciesDef, type MutationTier, type StrainRarity } from '../../data/foraging';
import { isMaterial } from '../../data/materials';
import { openAllSeedPackets, openSeedPacket, parseStrain, strainLabel, strainRarity } from '../../engine/foraging';
import { game, useGame } from '../../game';
import { Badge, GameIcon, MatIcon } from './common';
import './foraging-bench.css';

/** Plants, seeds and their traits, as drawn wherever Foraging shows up. */
export function SpeciesIcon({ speciesId, size = 22 }: { speciesId: string; size?: number }) {
  const sp = speciesDef(speciesId);
  if (sp && isMaterial(sp.herb)) return <MatIcon id={sp.herb} size={size} />;
  return (
    <span
      className="foraging-hybrid-badge"
      style={{
        width: size + 2,
        height: size + 2,
        ['--sp-color' as string]: sp?.color ?? '#9fd48c',
      }}
      aria-hidden="true"
    >
      <GameIcon name="harvesting" size={Math.max(12, Math.round(size * 0.68))} color={sp?.color ?? '#9fd48c'} />
    </span>
  );
}

export function MutationTags({ mutations, showTier = false }: { mutations: string[]; showTier?: boolean }) {
  if (!mutations.length) return <span className="muted small">Plain strain</span>;
  return (
    <div className="foraging-mut-row">
      {mutations.map((id) => {
        const def = mutationDef(id);
        const tier: MutationTier = def?.tier ?? 'magic';
        return (
          <span key={id} className={`foraging-mut-tag ${tier}`} title={def?.effect}>
            {showTier && <small className="foraging-mut-tier">{RARITY_LABEL[tier]}</small>}
            {def?.name ?? id}
          </span>
        );
      })}
    </div>
  );
}

export function SeedPackets() {
  const s = useGame();
  const [revealed, setRevealed] = useState<string[]>([]);
  const pending = s.foraging.packets.length;
  if (!pending && !revealed.length) return null;

  return (
    <section className="away-alert foraging-packets" aria-label="Seed packets">
      <div className="row wrap">
        <span className="foraging-packet-seal" aria-hidden="true">🌿</span>
        <div className="grow">
          <b>Seed Packets · {pending} found away</b>
          <div className="small muted">Seeds found while away — already added to your Seeds tab.</div>
        </div>
        {pending > 0 && (
          <button
            type="button"
            className="btn sm primary"
            onClick={() => {
              const next = game.act((st) => openSeedPacket(st));
              if (next) setRevealed((prev) => [next, ...prev]);
            }}
          >
            Reveal one
          </button>
        )}
        {pending > 1 && (
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              const all = game.act((st) => openAllSeedPackets(st));
              if (all?.length) setRevealed((prev) => [...all, ...prev]);
            }}
          >
            Reveal all ({pending})
          </button>
        )}
        {revealed.length > 0 && (
          <button type="button" className="btn sm ghost" onClick={() => setRevealed([])}>
            Clear
          </button>
        )}
      </div>

      {revealed.length > 0 && (
        <div className="foraging-packet-grid">
          {revealed.slice(0, 12).map((key, idx) => {
            const { species, mutations } = parseStrain(key);
            const rarity = strainRarity(key);
            const triple = mutations.length >= 3;
            return (
              <div key={`${key}-${idx}`} className={`foraging-packet-reveal ${rarity} ${triple ? 'triple' : ''}`}>
                <div className="row" style={{ gap: 8 }}>
                  <SpeciesIcon speciesId={species} size={20} />
                  <b>{strainLabel(key)}</b>
                  <span className={`foraging-rarity-pill ${rarity}`}>{RARITY_LABEL[rarity]}</span>
                  {triple && <Badge tone="gold">3-Trait Find!</Badge>}
                </div>
                <MutationTags mutations={mutations} showTier />
              </div>
            );
          })}
        </div>
      )}
      {revealed.length > 12 && <p className="muted small" style={{ margin: 0 }}>+{revealed.length - 12} more packets opened.</p>}
    </section>
  );
}

function SproutingStemSvg({ color, stage }: { color: string; stage: 'seed' | 'sprout' | 'bud' | 'bloom' }) {
  return (
    <svg className={`gh-plant-svg stage-${stage}`} viewBox="0 0 110 64" aria-hidden="true">
      {stage === 'seed' && (
        <g>
          <path d="M55 60 Q55 48 52 40" stroke="#76b868" strokeWidth="3" strokeLinecap="round" fill="none" />
          <path d="M52 44 C45 41 42 46 47 49 C50 51 53 47 52 44 Z" fill="#89cf77" />
          <path d="M55 46 C62 42 66 47 60 51 C57 52 55 49 55 46 Z" fill="#6fb962" />
        </g>
      )}
      {(stage === 'sprout' || stage === 'bud' || stage === 'bloom') && (
        <g>
          <path
            d={stage === 'bloom' ? 'M55 60 Q52 40 55 18' : stage === 'bud' ? 'M55 60 Q53 42 55 24' : 'M55 60 Q54 46 55 32'}
            stroke="#73ba65"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path d="M54 50 C39 45 34 52 42 56 C48 58 53 54 54 50 Z" fill="#66ad5a" />
          <path d="M56 46 C71 40 76 48 68 53 C62 56 57 51 56 46 Z" fill="#7ac56b" />
          {(stage === 'bud' || stage === 'bloom') && (
            <>
              <path d="M54 34 C41 27 36 33 43 38 C48 41 53 38 54 34 Z" fill="#83cf74" />
              <path d="M56 32 C69 25 74 32 67 37 C61 40 56 36 56 32 Z" fill="#6cb85f" />
            </>
          )}
          {stage === 'bloom' && (
            <circle cx="55" cy="18" r="14" fill={color} opacity="0.22" />
          )}
        </g>
      )}
    </svg>
  );
}

export function BedPlantVisual({
  mode,
  species1,
  species2,
  pct,
  ready,
  rarity,
  isHybrid,
}: {
  mode: 'empty' | 'grow' | 'cross';
  species1?: string;
  species2?: string;
  pct: number;
  ready: boolean;
  rarity?: StrainRarity;
  isHybrid?: boolean;
}) {
  if (mode === 'empty') {
    return (
      <div className="gh-bed-canopy is-empty">
        <svg className="gh-empty-sprout" viewBox="0 0 80 50" aria-hidden="true">
          <path d="M40 46 V26" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3" strokeLinecap="round" />
          <path d="M40 32 C31 28 28 34 35 37 C38 38 40 35 40 32 Z" fill="currentColor" opacity="0.55" />
          <path d="M40 28 C49 24 52 30 45 33 C42 34 40 31 40 28 Z" fill="currentColor" opacity="0.55" />
        </svg>
        <div className="gh-soil-mound is-empty" />
      </div>
    );
  }

  const sp1 = species1 ? speciesDef(species1) : undefined;
  const color1 = sp1?.color ?? '#8ee88a';

  if (mode === 'cross' && species1 && species2) {
    const sp2 = speciesDef(species2);
    return (
      <div className={`gh-bed-canopy cross ${ready ? 'ready' : ''} ${isHybrid ? 'hybrid' : ''}`}>
        <div className="gh-cross-pair">
          <div className="gh-plant-col">
            <div className="gh-plant-crown" style={{ ['--bed-color' as string]: color1 } as CSSProperties}>
              <SpeciesIcon speciesId={species1} size={ready ? 30 : 25} />
            </div>
            <SproutingStemSvg color={color1} stage={ready ? 'bloom' : pct >= 0.45 ? 'bud' : 'sprout'} />
          </div>

          <svg className="gh-pollination-svg" viewBox="0 0 64 46" aria-hidden="true">
            <path d="M6 26 Q32 4 58 26" className="gh-pollination-arc" />
            <circle cx="19" cy="17" r="2.2" className="gh-pollen-bead a" />
            <circle cx="32" cy="14" r="2.7" className="gh-pollen-bead b" />
            <circle cx="45" cy="17" r="2.2" className="gh-pollen-bead c" />
          </svg>

          <div className="gh-plant-col">
            <div className="gh-plant-crown" style={{ ['--bed-color' as string]: sp2?.color ?? '#d4a9ff' } as CSSProperties}>
              <SpeciesIcon speciesId={species2} size={ready ? 30 : 25} />
            </div>
            <SproutingStemSvg color={sp2?.color ?? '#d4a9ff'} stage={ready ? 'bloom' : pct >= 0.45 ? 'bud' : 'sprout'} />
          </div>
        </div>
        <div className="gh-soil-mound" />
      </div>
    );
  }

  const stage: 'seed' | 'sprout' | 'bud' | 'bloom' = ready ? 'bloom' : pct >= 0.6 ? 'bud' : pct >= 0.25 ? 'sprout' : 'seed';
  return (
    <div
      className={`gh-bed-canopy grow stage-${stage} ${rarity ?? 'normal'}`}
      style={{ ['--bed-color' as string]: color1 } as CSSProperties}
    >
      <div className="gh-single-plant">
        {stage !== 'seed' && species1 && (
          <div className="gh-plant-crown">
            <SpeciesIcon speciesId={species1} size={ready ? 36 : stage === 'bud' ? 30 : 22} />
          </div>
        )}
        <SproutingStemSvg color={color1} stage={stage} />
        {ready && (
          <>
            <span className="gh-sparkle a" aria-hidden="true" />
            <span className="gh-sparkle b" aria-hidden="true" />
            <span className="gh-sparkle c" aria-hidden="true" />
          </>
        )}
      </div>
      <div className="gh-soil-mound" />
    </div>
  );
}
