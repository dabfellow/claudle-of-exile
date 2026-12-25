import { useEffect, useId, useRef, useState } from 'react';
import { MINING_METALS } from '../../data/mining';
import { barId, BAR_GRADES, BAR_GRADE_NAMES, type BarGradePreference } from '../../data/smelting';
import { heatAtRest, heatPump, heatStep, inDoubleZone, newHeat, type HeatState, type SwingResult } from '../../engine/minigame';
import { bellowsBandWidth } from '../../engine/smelting';
import { game, useGame } from '../../game';
import { MatIcon, ProgressBar } from './common';
import { HelpTip } from './SkillHelp';
import './furnace.css';
import './smelting-station.css';

const BAND_CENTRE = 0.57;
const RESULT_TEXT: Record<SwingResult, string> = { double: 'Double!', hit: 'Hit', weak: 'Weak', miss: 'Miss' };

const FIRE_WORDS = ['Smouldering', 'Catching', 'Burning', 'Roaring'];
/** The gauge's scorch zone starts here; reaching the end of it scorches the melt. */
const SCORCH_FROM = 0.9;
/** One pump's squeeze animation. */
const SQUEEZE_MS = 180;

export function BellowsGame({ metal, tier, onSwing }: { metal: string; tier: number; onSwing: (result: SwingResult) => void }) {
  const width = bellowsBandWidth(metal, tier);
  const low = BAND_CENTRE - width / 2;
  const high = BAND_CENTRE + width / 2;
  const furnace = useRef<HeatState>(newHeat());
  const frame = useRef(0);
  const previous = useRef(0);
  const swing = useRef(onSwing);
  swing.current = onSwing;
  const [view, setView] = useState<HeatState>(() => newHeat());
  const [squeeze, setSqueeze] = useState(0);
  const [result, setResult] = useState<{ r: SwingResult; id: number } | null>(null);

  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden) return;
      // stepping away lets the furnace go cold
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      furnace.current = newHeat();
      setView(newHeat());
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, []);

  const animate = (time: number) => {
    // long gaps (a stalled tab) count as a short step so the heat can't leap past the scorch line unseen
    const dt = Math.min(50, time - previous.current);
    previous.current = time;
    const h = furnace.current;
    const outcome = dt > 0 ? heatStep(h, dt, low, high) : null;
    setView({ ...h });
    if (outcome) {
      setResult({ r: outcome, id: time });
      swing.current(outcome);
    }
    if (heatAtRest(h)) {
      frame.current = 0;
      return;
    }
    frame.current = requestAnimationFrame(animate);
  };

  const pump = () => {
    heatPump(furnace.current);
    setSqueeze((n) => n + 1);
    if (frame.current) return;
    previous.current = performance.now();
    frame.current = requestAnimationFrame(animate);
  };

  const { heat, fire, melt, flare } = view;
  const zone = inDoubleZone(heat, low, width) ? 'Sweet spot' : heat >= low && heat <= high ? 'In range'
    : heat < low ? (heat < 0.02 ? 'Cold' : 'Too cool') : heat >= SCORCH_FROM ? 'Scorching!' : 'Too hot';
  const tone = inDoubleZone(heat, low, width) ? 'gold' : heat >= low && heat <= high ? 'band' : heat > high ? 'hot' : 'cool';
  const fireWord = FIRE_WORDS[Math.min(FIRE_WORDS.length - 1, Math.floor(fire * FIRE_WORDS.length))];

  return (
    <div className={`furnace-bellows heat-${tone}${flare ? ' flaring' : ''}`}>
      <div className="row">
        <b>Keep the heat</b>
        <span className="spacer" />
        <span className={`small furnace-zone ${tone}`}>{zone}</span>
      </div>
      <div
        className="furnace-heat"
        role="meter"
        aria-label="Furnace heat"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(heat * 100)}
        aria-valuetext={zone}
      >
        <div className="furnace-heat-scorch" style={{ left: `${SCORCH_FROM * 100}%` }} aria-hidden />
        <div className="furnace-heat-band" style={{ left: `${low * 100}%`, width: `${width * 100}%` }}>
          <span className="furnace-heat-centre" aria-hidden />
        </div>
        <span className="furnace-needle" aria-hidden style={{ left: `${Math.min(1, heat) * 100}%` }} />
      </div>
      <div className="row furnace-melt">
        <span className="small">Melt</span>
        <ProgressBar value={melt} color="#f4cd73" className="grow" />
      </div>
      <div className="row furnace-fire-row small">
        <span className="furnace-fire-pips" aria-label={`Fire: ${fireWord}`}>
          {FIRE_WORDS.map((word, i) => <span key={word} className={fire > i / FIRE_WORDS.length ? 'lit' : ''} />)}
        </span>
        <span className="muted">Fire: {fireWord}</span>
        <span className="spacer" />
        {flare > 0 && <strong className="furnace-flare" role="alert">Flare! Ease off</strong>}
      </div>
      <div className="row furnace-pump-row">
        <button
          className="btn primary furnace-pump"
          onPointerDown={(event) => { event.preventDefault(); pump(); }}
          onKeyDown={(event) => {
            if (event.key !== ' ' && event.key !== 'Enter') return;
            event.preventDefault();
            if (!event.repeat) pump();
          }}
        >
          <span key={squeeze} className={squeeze ? 'furnace-bellows-art squeeze' : 'furnace-bellows-art'} style={{ animationDuration: `${SQUEEZE_MS}ms` }} aria-hidden />
          Pump
        </button>
        {result && <strong key={result.id} role="status" className={`minigame-result ${result.r}`}>{result.r === 'miss' ? 'Scorched!' : RESULT_TEXT[result.r]}</strong>}
      </div>
      <p className="muted small">Tap Pump to stoke the fire. Hold the needle in the band to fill the melt; the gold centre fills it fastest and makes a double. As the fire catches it runs hotter on its own, so ease off the bellows before it scorches.</p>
    </div>
  );
}

export function UseBarGrade({ label = 'Use grade' }: { label?: string } = {}) {
  const s = useGame();
  const selectId = useId();
  return (
    <div className="furnace-select">
      <span className="furnace-label-row">
        <label htmlFor={selectId}>{label}</label>
        <HelpTip tip="Choose which bar purity (Crude, Refined, Pure, or Flawless) is spent first when crafting. Pure and Flawless bars boost item quality and can raise rolled modifier tiers; Crude bars give -1 purity." />
      </span>
      <select id={selectId} value={s.smelting.barGrade} onChange={(event) => {
        const grade = event.currentTarget.value as BarGradePreference;
        game.act((state) => { state.smelting.barGrade = grade; });
      }}>
        <option value="lowest">Lowest first</option>
        {BAR_GRADES.map((grade) => <option key={grade} value={grade}>{BAR_GRADE_NAMES[grade]} first</option>)}
      </select>
    </div>
  );
}

export function IngotRack({ outputs }: { outputs: Record<string, number> }) {
  const metals = MINING_METALS.filter((metal) => BAR_GRADES.some((grade) => outputs[barId(metal.id, grade)] > 0));
  const living = outputs.living_metal ?? 0;
  if (!metals.length && !living) return null;
  return (
    <section className="furnace-rack">
      <h3>Ingot rack</h3>
      {metals.map((metal) => (
        <div className="furnace-rack-row" key={metal.id}>
          <strong>{metal.name}</strong>
          {BAR_GRADES.map((grade) => {
            const id = barId(metal.id, grade);
            return outputs[id] > 0 && <span key={id} className="furnace-rack-ingot" data-grade={grade}>
              <MatIcon id={id} /> {outputs[id]} {BAR_GRADE_NAMES[grade]}
            </span>;
          })}
        </div>
      ))}
      {living > 0 && <div className="furnace-rack-row"><span className="furnace-rack-ingot" data-grade="living"><MatIcon id="living_metal" /> {living} Living Metal</span></div>}
    </section>
  );
}
