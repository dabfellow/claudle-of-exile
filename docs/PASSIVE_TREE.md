# Passive tree

The character tree after the 2026-11-29 overhaul. The owner asked for a larger rework: roads and pockets with more choice, support for current, unsupported and future builds, and no dead nodes. Every specialised node should also be useful to somebody else.

## Shape

- **Roads** give a fixed attribute by land, with nothing to pick: 8 Strength on the Warrior's side, 8 Dexterity on the Ranger's, 8 Intelligence on the Mage's. Small bands round each hybrid class (its start roads and the middle of its region) give 5 of each of two; the rest of a hybrid region belongs to the land beside it. The Exile's crossing gives 5 of all.
- **Pockets** hang off the roads by one or two entries, and are drawn as pictures of what they hold (a bow, a trident, a skull). About ninety pictures in `src/data/passiveTreeShapes.ts`; hardly any are rings. Nobody has to walk through one to get past it.
- **Route cost** varies by slot: cheap by the start, long chains, prongs and forced routes further out. `_n1` is the nearest notable in a pocket and the last is the deepest, so deeper ones can be stronger. `POCKET_DEPTHS` in `src/data/passiveTree.ts` lists them.
- **Regions:** six class regions round the Exile's crossing, in the order Warrior, Duelist, Ranger, Shadow, Mage, Templar. Each has 48 pockets and five keystones.
- **Kept:** the Exile's crossing, three pairs of Cosmic Gateways, six Doomed Gates, twelve Forbidden keystones, and masteries on three-notable pockets. Two Passive Points a level, as before.
- **Saves:** every tree and loadout is refunded once.

## No dead nodes

Checked by `tests/treeSupport.test.ts`:

1. Every notable has at least two effects, one of them in `GENERAL_STATS` (`src/data/tree/builds.ts`). Rule-changing notables may be a rule plus one general effect. Doomed notables are exempt.
2. Every pocket has a general stat on at least one of its kinds of small node.
3. Every build in `TREE_BUILDS` is fed by at least 8 notables in at least 2 regions (weapon families: at least 4 notables). `next` builds (future) need at least 4.
4. Every stat in `TREE_STAT_TEXT` is on the tree somewhere, and works in the engine.
5. No two notables on the tree share a name.

## Slots

`SLOT_NOTABLES` in `src/data/tree/schema.ts` fixes how many notables each slot holds.

| Slots | Role |
|---|---|
| S1–S4 (one notable), S5–S6 (two) | Next to the class start: broad, tailored to the class, useful to any build it can play |
| H1–H14 (two), H15–H20 (three), H21–H24 (one) | Home themes. Low numbers sit nearer the start |
| L1–L3 (two), L4 (three) | Border with the previous region: mixes both |
| R1–R3 (two), R4 (three) | Border with the next region: mixes both |
| G1–G4 (one) | General pockets along the main road: attributes, resistances, recovery, flasks, speed |
| O1–O2 (three), O3–O4 (two) | Rim: the strongest ordinary pockets. New rule-changers and future builds live here and in H15–H20 |
| D1–D2 (three) | Behind the Doomed Gate. One "more" each, far stronger than anything else |

How many nodes in a pocket's notables sit, counting its door as 1 (`slotDepths`):

| Slots | Notables sit | Deepest at least |
|---|---|---|
| S, G | 2–3 | 2 |
| H1–H14 | 2–4 | 2 |
| H21–H24, L1–L3, R1–R3 | 2–5 | 2 |
| H15–H20, O, L4, R4 | 3–7 | 5 |
| D | 2–5 | 3 |

Small nodes: 2–5 in a one-notable pocket, 3–7 in two, 4–12 in three. No picture is used more than 14 times, or 3 in a region.

Ids are `<region>_<slot>` for a pocket, then `_s1…`, `_n1…`, `_m`.

## Home themes

Each theme is a pocket or more. A theme marked ×2 gets two pockets at different depths. Themes repeat between regions on purpose, with a different angle in each.

- **Warrior (str):** slams and wind-ups ×2, stun ×2, warcry ×2, exertion ×2, armour ×2, strength stacking, life stacking, maces, axes, two-handed, low Life, thorns, absorb shields, leech, taking hits (recoup, revenge), pack clearing, fire and forge melee, bleed.
- **Duelist (duelist):** swords, one-handed and dual wield ×2, block and Riposte-friendly ×2, bleed ×2, accuracy ×2, guard skills ×2, fast attacks ×2, boss killing, skill rotation, execution, crit, thorns, exertion, leech, elemental attacks, movement speed, rings (near), mixed Armour and Evasion.
- **Ranger (dex):** bows, projectiles ×2, far shots ×2, marks ×2, evasion ×2, dexterity stacking, movement speed, crit, accuracy, poison, cold attacks, lightning attacks, flasks, rarity and gold, ring control, exertion, pack clearing, minions (beasts), Evasion as damage, fast attacks.
- **Shadow (shadow):** daggers, crit ×2, poison ×2, chaos ×2, curses ×2, minions ×2, all ailments, execution, Evasion and Energy Shield ×2, low Life, cooldowns and combos, one skill, doom, attack and spell hybrid, rarity, bleed, mana, leech.
- **Mage (int):** wands, staves, fire ×2, cold ×2, lightning ×2, storms ×2, doom ×2, Energy Shield ×2, mana stacking, intelligence stacking, cooldowns and combos, repeats, spell crit, flasks, chaos, curses, minions (casters), absorb shields, one skill.
- **Templar (templar):** sceptres, totems ×2, holy novas ×2, elemental attacks ×2, resistance stacking ×2, absorb shields ×2, life-cost skills, shield bearers, fire, lightning, thorns, minions (guardians), balanced attributes ×2, recoup, warcry, mana, staves, attack and spell hybrid, guard skills.

## Rule-changers

Each existing rule stays exactly once. New rules appear once or twice. Keystones are extra and may repeat a rule at greater strength with a real cost.

| Region | Existing (exactly once, as a notable) | New |
|---|---|---|
| Warrior | armourVsDot, warcryLinger, rupture (R pocket) | strDamage, lifeSlam, windupStore, stunSplash, armourAttack, warcryBoss, revenge, exertionFloor |
| Duelist | bleedStacks, steelTempest, accuracyCrit (R pocket) | critBleed, blockDamage, accuracyDamage, guardEcho, rotation, thornsBlock, beheading |
| Ranger | ricochet, markPersist, venomVolley (R pocket) | dexCrit, markHits, evasionAttack, moveToSpeed, ringMove, evadeBlade, rarityDamage, flaskOnCrit |
| Shadow | extraCurse, minionRevive, witherDot (R pocket) | poisonCrit, poisonBlast, critToDot, minionDeathPct, critWard, cooldownOnKill, spellToAttack, highestAttrPct |
| Mage | stormExtra, doomHalf, esSteady (R pocket) | doomHits, intSpell, esSpell, manaAttack, coldShatter, shockArc, spellRepeatFree, flaskStackPct, attackToSpell |
| Templar | totemTaunt with totemMax, resOvercap, holyRetort (R pocket) | totemFull, novaElem, resOverDamage, lowestAttrPct, attrBalancedPct, lifeCostRefund, blockWard, deathWard, thornsCrit |

## Keystones

The first three keep their ids. Three near-copies were replaced.

| Region | ks0, ks1, ksm | ks3, ks4 (new) |
|---|---|---|
| Warrior | Unbreakable, Blood Pact, Colossal Frame | Strength as damage (strDamage, strNoLife); thorns (thornsCrit, thornsPct, slower attacks) |
| Duelist | Steady Hand, Blade Waltz, **exertTwice** (was Dancing Steel) | Rotation at full strength, no repeats of a skill in a row rewarded; block as damage (blockDamage, less Life) |
| Ranger | Glass Edge, Wind Dancer, One Clean Shot | Dexterity as crit (dexCrit, dexNoEvasion); Evasion as damage (evasionAttack, noArmour) |
| Shadow | Arcane Recursion, Venomous Soul, **critToDot with noCrit** (was a second Venomous Soul) | oneSkill; curses or minions at a cost |
| Mage | Alchemist's Covenant, Mind over Flesh, Arcane Body | Intelligence as spells (intSpell, intNoMana); Energy Shield as spells (esSpell, less Energy Shield recharge) |
| Templar | Bastion, Sacred Oath, **livingRampart** (was Unshaken Faith) | Life-cost (lifeCostPct, lifeCostRefund, less Mana); resistance as damage (resOverDamage, lower cap) |

## Numbers

Follow the values below; perfect balance isn't the goal.

A pocket's notables are written nearest the road first, and a notable is as strong as it is deep: the last is the prize, usually a rule-changer. Notables at the same depth are different prizes of the same worth.

| Node | Budget |
|---|---|
| Notable, by how many nodes in it sits | 2: 1x. 3: 1.15x. 4: 1.3x. 5: 1.5x. 6 or 7: 1.7x. Rim pockets may run a little over |
| Small on a long chain (a notable 6+ deep) | About 1.25x a normal small |
| Small | 8% of one narrow damage, or 5% broad, plus a light general line such as +6 Life, 4% Armour, +3% resistances |
| Notable | 20–25% narrow plus 8–12% of something general; or two mid lines; or three light ones |
| Rule notable | The rule plus one light general line |
| General pocket | 8% Life, +10% resistances, 15% of a defence, or +15 to an attribute |
| Rim notable | About 1.4 times a normal notable |
| Doomed notable | About 3 times, and one "more" of 35–55% per wheel |
| strDamage, dexCrit, intSpell | 0.5 as a notable; as a keystone strDamage and intSpell 1.2, dexCrit 1.5 |
| Attribute notable | 28–36 of the attribute plus a second line, to beat the three roads it costs. General attribute pockets: 20 to all |
| lifeSlam, manaAttack, esSpell, evasionAttack, armourAttack | 2–4 as a notable, 6–8 as a keystone |

Only one class-mechanic notable per region (rageMax, ripostePct, momentumMax, maliceMax, manaPower, fervorPct), in a start or early home pocket. Class mechanics otherwise stay in ascendancies. "More" multipliers only on rule notables, Doomed wheels and keystones.

Existing "more" Doomed stats, one per wheel: Warrior moreMelee 45, moreWarcry 35; Duelist attackSpeedMore 40, armourMore 35; Ranger moreProjectile 40, moreMark 55; Shadow morePoison 45, moreMinion 40; Mage moreCold 45, moreStorm 45; Templar moreShield 35, moreTotem 45.

## Where things live

| File | Owns |
|---|---|
| `src/data/tree/schema.ts` | Slots, types |
| `src/data/tree/stats.ts` | Stats the tree added, with player text |
| `src/data/tree/builds.ts` | Builds and what feeds them; general stats |
| `src/data/tree/<class>.ts` | What each region's pockets and keystones hold |
| `src/data/passiveTree.ts` | Assembles the nodes; masteries, Forbidden, Doomed, Gateways |
| `src/data/passiveTreeShapes.ts` | The pictures pockets are drawn as, and which pocket gets which |
| `src/data/passiveTreeLayout.ts` | Where everything sits. `scripts/tree-layout.ts` moves things about in it (straight mirrored roads, evenly spread pockets) and never changes a node or a link, so nobody is refunded |
| `src/engine/treeRules/` | How the added stats work: `stacking.ts`, `hits.ts`, `events.ts` |
