import { useState } from 'react';
import { materialDef } from '../../data/materials';
import { actionsFor, type SkillAction } from '../../data/skills';
import { quickStart } from '../../engine/quickStart';
import { masteryLevel } from '../../engine/skillingMastery';
import { useGame } from '../../game';
import { SkillMinigame } from '../components/SkillMinigame';
import { MatIcon, fmt } from '../components/common';
import { recipeMaterialCount } from '../../engine/bank';
import type { Page } from '../Layout';
import { BenchCard, RecipeShelf } from './Bench';
import { Stage, workFor } from './Stage';

const out = (a: SkillAction) => Object.keys(a.outputs ?? a.protectedOutputs ?? {})[0] ?? 'ash_plank';
const SHELVES: { label: string; use: string; test: (a: SkillAction) => boolean }[] = [
  { label: 'Planks', use: 'Benches, clothes and the Hideout', test: (a) => out(a).endsWith('_plank') },
  { label: 'Bow staves', use: 'Every bow needs one', test: (a) => out(a).endsWith('_bow_stave') },
  { label: 'Wand blanks', use: 'Every wand needs one', test: (a) => out(a).endsWith('_wand_blank') },
  { label: 'Staff shafts', use: 'Every staff needs one', test: (a) => out(a).endsWith('_staff_shaft') },
  { label: 'Heartwood', use: 'Refined from felled giants', test: (a) => !!a.protectedOutputs },
];

/** Sawmilling: cuts of timber on their shelves; pick one and click the saw. */
export function SawBench({ go }: { go?: (page: Page) => void }) {
  const s = useGame();
  const all = actionsFor('sawmilling').filter((a) => !a.batchMastery || masteryLevel(s, `task.${a.batchOf}`) >= a.batchMastery);
  const [id, setId] = useState(() => {
    const going = s.action?.kind === 'skill' ? s.action.actionId : undefined;
    return (all.find((a) => a.id === going) ?? all.find((a) => a.id === quickStart(s, 'sawmilling')?.action.id) ?? all[0]).id;
  });
  const a = all.find((x) => x.id === id) ?? all[0];
  const shelf = SHELVES.find((x) => x.test(a));
  const made = Object.entries(a.outputs ?? a.protectedOutputs ?? {})[0];
  return (
    <>
      <Stage skill="sawmilling" go={go} work={workFor(s, a)} />
      <div className="bench">
        <div className="bench-body">
          <SkillMinigame skill="sawmilling" />
          <div className="bench-shelves saw-shelves">
            {SHELVES.map((x) => <RecipeShelf key={x.label} s={s} label={x.label} counts picked={id} onPick={(n) => setId(n.id)}
              recipes={all.filter((r) => x.test(r) && !SHELVES.slice(0, SHELVES.indexOf(x)).some((y) => y.test(r))).sort((m, n) => m.level - n.level)} name={(r) => (r.batchOf ? r.name : materialDef(out(r)).name)} />)}
          </div>
          <BenchCard s={s} a={a} work={workFor(s, a)} title={materialDef(out(a)).name}>
            {made && <div className="jig-row"><MatIcon id={made[0]} size={34} /><div><b>Makes {fmt(made[1])}</b><small>{shelf?.use}</small></div><b className="num" title="You have">{fmt(recipeMaterialCount(s.storage.bank, made[0]))}</b></div>}
          </BenchCard>
        </div>
      </div>
    </>
  );
}
