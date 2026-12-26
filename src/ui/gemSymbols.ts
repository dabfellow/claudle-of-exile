import { SUPPORT_GEMS, type GemAttr } from '../data/gems';

/** The plain symbols a gem can carry, drawn by scripts/gem-art.py. */
const URLS = {
  anchor: new URL('../assets/items/gems/symbols/anchor.png', import.meta.url).href,
  arrows: new URL('../assets/items/gems/symbols/arrows.png', import.meta.url).href,
  axe: new URL('../assets/items/gems/symbols/axe.png', import.meta.url).href,
  blood: new URL('../assets/items/gems/symbols/blood.png', import.meta.url).href,
  bolt: new URL('../assets/items/gems/symbols/bolt.png', import.meta.url).href,
  book: new URL('../assets/items/gems/symbols/book.png', import.meta.url).href,
  bow: new URL('../assets/items/gems/symbols/bow.png', import.meta.url).href,
  broken: new URL('../assets/items/gems/symbols/broken.png', import.meta.url).href,
  chain: new URL('../assets/items/gems/symbols/chain.png', import.meta.url).href,
  cross: new URL('../assets/items/gems/symbols/cross.png', import.meta.url).href,
  crown: new URL('../assets/items/gems/symbols/crown.png', import.meta.url).href,
  dagger: new URL('../assets/items/gems/symbols/dagger.png', import.meta.url).href,
  eye: new URL('../assets/items/gems/symbols/eye.png', import.meta.url).href,
  fist: new URL('../assets/items/gems/symbols/fist.png', import.meta.url).href,
  flame: new URL('../assets/items/gems/symbols/flame.png', import.meta.url).href,
  glass: new URL('../assets/items/gems/symbols/glass.png', import.meta.url).href,
  hammer: new URL('../assets/items/gems/symbols/hammer.png', import.meta.url).href,
  heart: new URL('../assets/items/gems/symbols/heart.png', import.meta.url).href,
  mark: new URL('../assets/items/gems/symbols/mark.png', import.meta.url).href,
  moon: new URL('../assets/items/gems/symbols/moon.png', import.meta.url).href,
  pact: new URL('../assets/items/gems/symbols/pact.png', import.meta.url).href,
  plus: new URL('../assets/items/gems/symbols/plus.png', import.meta.url).href,
  shard: new URL('../assets/items/gems/symbols/shard.png', import.meta.url).href,
  shield: new URL('../assets/items/gems/symbols/shield.png', import.meta.url).href,
  shout: new URL('../assets/items/gems/symbols/shout.png', import.meta.url).href,
  skull: new URL('../assets/items/gems/symbols/skull.png', import.meta.url).href,
  slam: new URL('../assets/items/gems/symbols/slam.png', import.meta.url).href,
  snow: new URL('../assets/items/gems/symbols/snow.png', import.meta.url).href,
  star: new URL('../assets/items/gems/symbols/star.png', import.meta.url).href,
  swift: new URL('../assets/items/gems/symbols/swift.png', import.meta.url).href,
  sword: new URL('../assets/items/gems/symbols/sword.png', import.meta.url).href,
  swords: new URL('../assets/items/gems/symbols/swords.png', import.meta.url).href,
  totem: new URL('../assets/items/gems/symbols/totem.png', import.meta.url).href,
  vial: new URL('../assets/items/gems/symbols/vial.png', import.meta.url).href,
  void: new URL('../assets/items/gems/symbols/void.png', import.meta.url).href,
  wave: new URL('../assets/items/gems/symbols/wave.png', import.meta.url).href,
};
type Symbol = keyof typeof URLS;

/** The cut stone each gem is: tall for skills, eight-sided for supports, coloured by attribute. */
const STONES: Record<`${GemAttr}${'' | '-support'}`, string> = {
  str: new URL('../assets/items/gems/str.png', import.meta.url).href,
  dex: new URL('../assets/items/gems/dex.png', import.meta.url).href,
  int: new URL('../assets/items/gems/int.png', import.meta.url).href,
  'str-support': new URL('../assets/items/gems/str-support.png', import.meta.url).href,
  'dex-support': new URL('../assets/items/gems/dex-support.png', import.meta.url).href,
  'int-support': new URL('../assets/items/gems/int-support.png', import.meta.url).href,
};
export const gemStone = (attr: GemAttr, support: boolean) => STONES[support ? (`${attr}-support` as const) : attr];

/** What a gem's name says it does, first match wins. Read against its id. */
const RULES: [RegExp, Symbol][] = [
  [/totem/, 'totem'],
  [/brand|(^|_)marks?($|_)|hex|headhunter|critical|wide_arc/, 'mark'],
  [/(_|^)(cry|call|howl|roar|shout|voice|drum|warcry|choir|bell|toll|decree|warrant)/, 'shout'],
  [/pact|communion|bargain|oath/, 'pact'],
  [/(^|_)arrows?|volley|barrage/, 'arrows'],
  [/archer|_shot|shot$|siege|pierce|quickdraw|hair_trigger/, 'bow'],
  [/harpoon|barnacle|leviathan|anchor|boarding|broadside|reel_in|hook|lamprey|drag_under|press_gang|crew/, 'anchor'],
  [/tide|squall|whirlpool|drown|undertow|void_wave|brine|ebb|spray|salt/, 'wave'],
  [/void|entropy|abyss|nihil|chaos|cascade|vortex/, 'void'],
  [/skull|doom|death|soul|enfeeble|execut|last_rites|forebears|succession|corpse|grave|thrall/, 'skull'],
  [/thunder|storm|lightning|spark|shock_nova|charged_(strike|air)|overcharge|tempest|eye_of|gale_of_storm/, 'bolt'],
  [/fire|flame|flash|ember|infernal|burn|scorch|pyre|meteor|cinder|accelerant|ash_|phoenix/, 'flame'],
  [/frozen_will|ice_shot|snow|chill|frost_ward|blizzard|cold|thaw/, 'snow'],
  [/(^|_)ice|frost|glacial|shatter/, 'shard'],
  [/poison|venom|corro|corrupt|draught|dark_drain|toxic/, 'vial'],
  [/meditate|regen|efficiency|arcane|spell|cast|focus|surge/, 'star'],
  [/heart|vulnerab|berserk|stigmata|desperate|exposed|weakness|sunder|fracture/, 'broken'],
  [/leech|life|heal|transfus|consecrate|tithe|second_wind|martyr/, 'heart'],
  [/blood|bleed|gash|lacer|hemorrhage|rend|wound|flens|serrated|bristl|flagell/, 'blood'],
  [/mana|mind_|siphon|drink|sip|draw|cup|alms|tax|tribute/, 'eye'],
  [/shadow|smoke|veil|dark|night|afterimage|penitent|moon/, 'moon'],
  [/crown|imperial|royal|falcon|headdress/, 'crown'],
  [/slam|shockwave|avalanche|charge|trample|stone_pulse|leap|crush|rockslide/, 'slam'],
  [/hammer|titan|breaker|ponderous|goaded|knuckle/, 'hammer'],
  [/dagger|knife|knives|backstab|feint/, 'dagger'],
  [/pummel|punch|hobble|blackjack|burden|follow_blow|intimidate|brutal/, 'fist'],
  [/axe|cleave|raider|reaver/, 'axe'],
  [/twin|multi|riposte|reprisal|parry|payback/, 'swords'],
  [/chain|spread|volatile|linger|persistent/, 'chain'],
  [/guard|ward|shield|aegis|bulwark|stance|reinforced|shell|hide|crusted|hardened|legion|surefoot/, 'shield'],
  [/haste|swift|faster|tailwind|fresh_horses|rush|saddle|rapid|quick/, 'swift'],
  [/hour|cooldown|duration|lasting|long_/, 'glass'],
  [/book|tome|measure|scripture/, 'book'],
  [/strike|slash|cut|blow|stroke|scourge/, 'sword'],
  [/weight|full_muster|carnage|primal|powerful|savage/, 'plus'],
];

const OWN: Record<string, Symbol> = {
  quick_slash: 'swords', ice_shot: 'snow', shadow_mark: 'mark', executioners_stroke: 'axe', executioner: 'axe', funeral_rites: 'flame', gale_force: 'swift', opportunism: 'dagger', blind_fury: 'broken',
  elemental_confluence: 'star', slaughter: 'axe', cruel_intent: 'skull', war_scarred: 'shield', deep_reserves: 'vial', rally_the_fallen: 'shout', savage_crew: 'swords', follow_through: 'sword', gale_of_knives: 'dagger',
  hasty_exertion: 'swift', overexertion: 'fist', spoils_of_war: 'crown', endless_dread: 'moon', ancestral_bond: 'chain', multistrike: 'swords', lingering: 'glass', last_legion: 'crown', horse_archers_arc: 'bow', burnt_offering: 'flame',
};

function symbolFor(id: string): Symbol {
  if (OWN[id]) return OWN[id];
  for (const [rule, symbol] of RULES) if (rule.test(id)) return symbol;
  return 'plus';
}

/** Signature supports carry their skill's symbol, so the pairing reads at a glance. */
export function gemSymbol(id: string): string {
  const signature = SUPPORTS[id]?.signatureFor;
  return URLS[symbolFor(signature ?? id)];
}
const SUPPORTS = Object.fromEntries(SUPPORT_GEMS.map((g) => [g.id, g]));
