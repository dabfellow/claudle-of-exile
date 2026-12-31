import { ACTIVE_GEMS, DEFAULT_ATTACK } from '../../data/gems';
import type { DamageType, MonsterInstance } from '../../engine/types';

// Share motion between related techniques. Colour, scale and secondary details
// come from the gem, independently of weapon swaps and damage conversion.
const families = {
  slam: 'ground_slam titans_blow worldbreaker marrow_crush barnacle_brute war_totem',
  hammer: 'judgement_hammer heavy_strike blackjack',
  fist: 'pummel gut_punch shield_crush',
  slash: 'quick_slash rending_cut lacerate twin_strike feint backstab gash executioners_stroke bloodied_knife rend deathblow drowned_thralls boarding_party last_legion ancestral_call shadow_totem',
  rush: 'cavalry_charge raiding_leap ember_dash',
  whip: 'flagellate scourge',
  flame: 'infernal_blow burnt_offering fireball flame_totem',
  rain: 'rain_of_arrows rain_of_daggers rockslide_volley avalanche meteor doomsday',
  arrow: 'barrage parting_shot ice_shot barbed_arrow siege_shot horse_archers_arc horsefly_shot cinder_draw tax_collector siege_totem cursed_arrow quickdraw',
  dart: 'poison_dart gale_of_knives flensing_fan',
  spear: 'glacial_lance frost_needle blood_lance harpoon lamprey_hook ice_totem',
  lightning: 'spark thunderhead storm_totem charged_strike imperial_tribute',
  nova: 'shock_nova eye_of_the_storm consecrate void_blast',
  wave: 'riptide squall leviathan void_wave',
  vortex: 'whirlpool tidecallers drowning_bolt',
  drain: 'arcane_siphon transfusion leeching_blow brine_leech mind_sip raiders_due sanguine_blow frost_lamprey stone_drink undertow_grip spoils_of_war soul_rip void_pact',
  void: 'doom_bolt doom_strike entropy void_surge chaos_totem void_totem',
  seal: 'royal_decree brand_of_ruin scorched_brand sunder_mark void_brand fracture_mark shadow_mark',
  curse: 'vulnerability hobble stigmata elemental_weakness enfeeble burden death_warrant marked_for_death intimidate',
  ward: 'iron_guard parry blood_ward bulwark frost_ward sacred_aegis martyrs_ward barnacle_shell tide_barrier shieldwall martyrdom_brand',
  veil: 'smoke_step tailwind saddle_drop ash_veil penitents_veil snowblind spray_screen shadow_court',
  cry: 'war_cry drowned_bell battle_cry rallying_cry hunters_call dark_howl death_rattle primal_roar',
  aura: 'berserk blood_rite mountain_stance meditate arcane_surge shadow_pact',
  weapon: 'default_attack',
  bite: '', claw: '', summon: '', thrust: '', impact: '',
};
export type Family = keyof typeof families;
export const skillFamily = new Map<string, Family>();
for (const key of Object.keys(families) as Family[])
  for (const id of families[key].split(' ')) if (id) skillFamily.set(id, key);
export const effectGems = new Map([...ACTIVE_GEMS, DEFAULT_ATTACK].map(g => [g.id, g]));

const elements: Record<DamageType,string> = {
  phys:'#ffa46d', cold:'#52ddff', light:'#a597ff', fire:'#ff6625', chaos:'#e15bff',
};
/** Classes whose animation lunges point-first instead of swinging. */
const thrusts = new Set(['warrior','duelist','shadow']);
/** A plain weapon hit, drawn like any skill so it sits in the scene the same way. */
export function weaponEffect(kind: string, element: DamageType, rig?: string): { family: Family; color: string; id: string } {
  const family: Family = kind === 'bow' ? 'arrow'
    : kind === 'staff' || kind === 'wand' || kind === 'spell' ? element === 'light' ? 'lightning' : element === 'cold' ? 'spear' : element === 'chaos' ? 'void' : 'flame'
    : kind === 'mace' || kind === 'unarmed' ? 'fist'
    : kind === 'dagger' || (kind === 'sword' || kind === 'axe') && thrusts.has(rig ?? '') ? 'thrust'
    : kind === 'sword' || kind === 'axe' || kind === 'sceptre' ? 'slash' : 'impact';
  return { family, color: elements[element], id: kind };
}
export function enemyEffect(unit: Pick<MonsterInstance,'attackName'|'attackKind'>, element: DamageType, cast?: MonsterInstance['castKind']) {
  const name = unit.attackName.toLowerCase();
  function technique(): Family {
    if (cast) return cast === 'channel' ? 'lightning' : cast;
    if (/barrage|volley|rain of|meteor|avalanche/.test(name)) return 'rain';
    if (/arrow|shot|musket|bow|quill|cannon/.test(name)) return 'arrow';
    if (/spit|dart|sting/.test(name)) return 'dart';
    if (/bite|gnaw|fang|snap|maul|chomp|pinch/.test(name)) return 'bite';
    if (/slam|crush|stomp|drop|flop|smash|quake|pound|trample/.test(name)) return 'slam';
    if (/spear|impale|lance|stab|thrust|harpoon/.test(name)) return 'spear';
    if (/lash|whip|grasp|tentacle/.test(name)) return 'whip';
    if (/claw|rake|talon|rend|scratch/.test(name)) return 'claw';
    if (/wave|tide|surge|breath/.test(name)) return 'wave';
    if (/nova|burst|roar|howl|song|scream/.test(name)) return 'nova';
    if (/hex|curse|gaze|mark/.test(name)) return 'curse';
    if (/drain|siphon|leech/.test(name)) return 'drain';
    if (/fist|punch|bash/.test(name)) return 'fist';
    if (/charge|leap|rush/.test(name)) return 'rush';
    if (unit.attackKind !== 'spell') return 'slash';
    return element === 'light' ? 'lightning' : element === 'cold' ? 'spear'
      : element === 'fire' ? 'flame' : element === 'chaos' ? 'void' : 'vortex';
  }
  return { family: technique(), color: elements[element], id: name };
}
