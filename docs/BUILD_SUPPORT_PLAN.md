# Better support for the builds we have

Proposal, 2026-11-29. Approved 2026-11-30 (decisions at the end); batch 6 is mostly built as the [passive tree](PASSIVE_TREE.md). It answers the gaps in [Builds](BUILDS.md) and the [build support report](https://claude.ai/artifact/VGchBzNzZPw5XnqYfuHd4P). It stays with the 63 builds in the report; new kinds of build are in BUILDS.md. Names and effects are first drafts.

**Aim:** every build a player can start should have a main skill that grows with gear, one gear mod, one unique and one tree or ascendancy rule. A build doesn't need all 14 checks. Forbidden keystone builds, for example, don't need a class meter or a Doomed wheel.

## The seven batches

| | Batch | Builds it helps most | Size |
|---|---|---|---|
| 1 | Make the text true | 16 builds with a wrong-text unique, plus Marks, Doom, warcries | Medium |
| 2 | Make damage grow with gear | Totems, Marks, Doom, novas, chaos, curses | Medium |
| 3 | Give meters and ascendancies more reach | The 27 builds with no ascendancy, and Templar | Large |
| 4 | Gear mods | The 12 builds no mod names | Small |
| 5 | Uniques | The 17 builds with none | Large |
| 6 | Tree rules and Doomed wheels | Builds with no rule-changer, and the three duplicate keystones | Medium |
| 7 | Supports, early skills and offhands | Builds that start at 66, or have no defence | Medium |

1 and 2 come first, because later batches would otherwise support skills that don't work.

## 1. Make the text true

The rule: make the game do what the text says, unless the current effect is the better one.

| Thing | Fix |
|---|---|
| Sunder Mark, Fracture Mark | Bursts deal 200% and 80% of weapon damage |
| Martyrdom Brand | Retaliates for 300% of what the shield absorbed |
| Death Rattle | The kill explodes, bigger per nearby enemy |
| Doomsday | Bursts at once, 50% stronger per 5 Doom |
| Dark Howl | Spells really turn to chaos |
| Void Totem | Drains Life on one hit in five |
| Abyssal Pact | Converts all elemental damage |
| Runic Conductor (notable and mastery) | Runes are gone. Becomes elemental damage per different element you deal |
| Defiance notables | Text changes to the working effect: 40% defences and regeneration below 35% Life |
| Void Sovereign crown, Mirror's Edge | Do what the text says |
| Leviathan Hide | Heals when hit at 5 Rage, as written. Today it regenerates Life near full Rage |
| The 12 ascendancy uniques | Do what the text says. Keep the flagellant belt's Life lash and the Plaguewright dagger's poison bonus as extra lines, since both are good effects |

## 2. Make damage grow with gear

| Build | Change |
|---|---|
| Totems | Use your full skill numbers: added damage, spell or weapon damage, crit and damage supports, then totem damage on top. Minions already work this way |
| Marks | A burst deals a share of all the hits that built it, scaled by Mark burst damage and gem level |
| Doom | The burst scales with chaos damage, gem level and the hits that built it |
| Novas | Added lightning and elemental damage increase them. Damage taken still sets the base |
| Chaos caster | Added chaos damage to spells rolls on wands, staves and amulets |
| Curses | Death Warrant's debt grows with curse effect, and your hits on cursed enemies deal more per curse on them |
| Evasion with Energy Shield | Ghost Dance also adds a share of Evasion as flat attack damage while Energy Shield is full |
| Mana tank | Mind over Flesh: mana lost to hits counts as mana spent, so it feeds Mana is Power |
| Immortal Energy Shield | Chaos Inoculation: spells gain flat lightning damage from maximum Energy Shield |
| Resistance wall | Beyond the Veil: each 1% of raised maximum is also elemental damage |
| Thorns, Soul Tether | Reflected damage uses physical damage and can crit |
| Attribute stackers | See batch 5 |

## 3. Meters and ascendancies

### Class meters

Every class should fill its meter from more than one kind of build.

| Class | Today | Add |
|---|---|---|
| Warrior | Your hits | Warcries grant Rage per enemy nearby. Stunning an enemy grants 2 |
| Duelist | Block or evade only | A bleeding enemy that dies near you sets off a Riposte on the next one. Exerted skills Riposte too |
| Ranger | Each attack | Mark bursts grant 3 Momentum. A crit against a full-Life enemy grants 2 |
| Mage | Mana spent | A Doom burst and each storm strike count as a little mana spent |
| Templar | Hits taken | Elemental damage you and your totems deal slowly fills Fervor. Life you spend on skills fills it too |
| Shadow | Non-crits | Curses that expire or jump grant 2 Malice. Chaos damage over time grants 1 a second |

Templar matters most: today only its two nova builds and, partly, the shield and Life-cost builds use Fervor.

### Ascendancies

**Recommended: widen the 12 we have first.** One extra line on an existing node, no new art or screens.

| Ascendancy | Node | Extra line | Now also helps |
|---|---|---|---|
| Ravager | Trample | Exerted skills count as Rampage hits | Exertion striker |
| Ravager | Bloodlust | Bleeds tick faster during a Rampage | Bleed and Rupture |
| Anvil | Hold the Line | Warcries count ring 1 twice | Warcry leader |
| Anvil | Temper | Absorb shields count toward retaliation | Shield slammer, Worldbreaker revenge |
| Matador | Crowd's Roar | Attack crits don't end it, and accuracy adds to the streak's damage | Accuracy crit, Fast blades |
| Vanguard | Stand Fast | Guard skills count as a block | Guard counter, Thorns |
| Vanguard | Press Forward | Exerted skills reach ring 2, and so do the bleeds they cause | Exerted bleeder |
| Longshot | Pin | Hits on slowed enemies chill, and apply a Mark stack | Ice archer, Mark hunter |
| Longshot | Steady Aim | A guaranteed crit refunds Exertion | Quickdraw |
| Falconer | Talons | The hawk also poisons, and adds Mark stacks | Poison volley, Mark hunter |
| Wellspring | Wake | Storms can spend a Surge, and a Surge adds 5 Doom | Storm caller, Doom caster |
| Alchemist | Tonic | Flask bursts use your highest element | Chain lightning, Cold and freeze |
| Flagellant | Scourge | Skill Life costs count as self-harm | Life-cost caster |
| Flagellant | Absolution | Novas also leave totems and minions healed | Totems |
| Lightkeeper | Vespers | Its shield grows with resistance over the cap | Aegis shield, Resistance wall |
| Lightkeeper | Reserve | Elemental attacks spend a stored nova as extra damage | Elemental melee |
| Headsman | Next | Minions can deliver the Coup | Minion Malice, Summoner |
| Headsman | Sharp Axe | Crits against full-Life enemies don't empty Malice | Crit assassin |
| Plaguewright | Contagion | Curses jump with the ailments | Curse hexer, Chaos caster |

This gives every class-tied build some ascendancy help except Evasion with Energy Shield and the attribute stackers. Those belong on items and the tree.

**Alternative: a third ascendancy per class**, aimed at the unserved builds. A bigger moment for players, and much more work.

## 4. Gear mods

All new rolls start at item level 30, like the existing build mods.

| Mod | Kind | Rolls on | Helps |
|---|---|---|---|
| Warcry effect | Prefix | Helmet, belt, amulet | Warcry leader |
| Warcry cooldown | Suffix | Helmet, belt | Warcry leader |
| Exerted damage | Prefix | Attack weapon, gloves, amulet | Exertion striker, Quickdraw, Exerted bleeder |
| Exertion gained | Suffix | Gloves, belt, ring | Same |
| Mark burst damage | Prefix | Weapon, gloves, ring | Mark hunter |
| Doom built | Suffix | Caster weapon, amulet | Doom caster |
| Doom burst damage | Prefix | Caster weapon, helmet, amulet | Doom caster |
| Totem damage | Prefix | Caster weapon, shield, amulet | Totems |
| Totem attack and cast speed | Suffix | Gloves, shield | Totems |
| Curse effect | Suffix | Helmet, gloves, amulet | Curse hexer |
| Storm damage | Prefix | Caster weapon, amulet | Storm caller |
| Area damage | Prefix | Weapon, gloves, amulet | Ricochet clear, all pack builds |
| Holy nova damage | Prefix | Sceptre, shield, amulet | Both nova builds |
| Added chaos damage to spells | Prefix | Wand, staff, amulet | Chaos caster |
| Absorb shield strength | Prefix | Shield, body | Aegis shield, Shield slammer |
| Damage while below half Life | Prefix | Attack weapon, gloves, belt | Blood frenzy, Life-cost caster |
| Reflected damage | Suffix | Shield, body, belt | Thorns (replaces bench-only reflect) |
| Damage after a guard skill | Prefix | Shield, gloves | Guard counter |
| Dexterity and Intelligence | Suffix | Belts, as Strength does | Attribute stackers |

## 5. Uniques

### Retired items

Thirteen no longer drop. Several would fix gaps in the report.

| Item | Helps |
|---|---|
| Woundmaker | Bleed and Rupture, Bleed duelist, Exerted bleeder |
| Winter's Pyre | Cold and freeze, Ignite mage |
| The Homecoming | Sniper, Ricochet clear |
| Borrowed Tomorrow | Blood frenzy, Fast blades |
| The Buried Grudge | Shield slammer, Block wall, Worldbreaker revenge |
| Debt of Stone | Anvil armour tank, Worldbreaker revenge |
| Hands of the Forgotten Choir | Totems |
| Hollow Circuit | Immortal Energy Shield, Mana tank |
| The Second Heresy | Every Forbidden keystone build |
| Witchglass (flask) | Chaos caster, Plague burst |
| The Still Heart (flask) | Life-cost caster, Flagellant nova |
| Worldheart, The Sum of All Things | General power; leave retired |

- **Option A (recommended):** return the first eleven as rare drops from hard and Uber bosses, two or three to each boss. Masterworks stay as they are now.
- **Option B:** leave them retired and design new uniques for those builds.

### New uniques

| Unique | Slot | Draft effect | Helps |
|---|---|---|---|
| The Long Shout | Helmet | Bosses count as five enemies for Warcries | Warcry leader |
| Coiled Fist | Gloves | Exertion never drops below 2; Exerted hits bleed | Exertion striker, Exerted bleeder |
| Sure Thing | Bow | The first Quickdraw on each enemy is Exerted | Quickdraw |
| Sevenfold Brand | Ring | Mark bursts leave a different Mark behind | Mark hunter |
| The Patient Bell | Amulet | Doom bursts hit everything in the ring | Doom caster |
| Open Vein | Wand | Life costs are added to spell damage, for any spell | Life-cost caster |
| Glass Rampart | Shield | A shield that ends unbroken strikes for what it has left | Aegis shield, Shield slammer |
| Crown of the Muster | Helmet | Each kind of minion you have makes the others stronger | Summoner, Minion Malice |
| Mutual Regard | Amulet | Your curses also sit on you at half strength, at double effect on enemies | Curse hexer |
| Shared Grief | Ring | Damage you take raises your next reflected hit | Thorns, Soul Tether |
| Candle Between Breaths | Body | While at 1 Life, Evasion and Energy Shield grow with each kill | Knife's Edge, Immortal Energy Shield |
| Cold Engine | Belt | Overheating releases the damage you dealt since the last one | Overclock |
| Last Morsel | Belt | Hits on bosses feed Hunger | Eternal Hunger |
| Opened Door | Gloves | Damage against enemies above 70% Life isn't reduced | Death's Door |
| Loaded Dice | Ring | Elemental blasts pick the element the target resists least | Anarchist's Gambit |
| Mountainblood | Gloves | Flat physical damage to attacks per 10 Strength | Strength stacker |
| Hawkweight | Bow | Crit multiplier per 10 Dexterity | Dexterity stacker |
| Thinking Stone | Wand | Added lightning damage to spells per 10 Intelligence | Intelligence stacker |
| Threefold Cord | Amulet | Damage from your lowest attribute | Balanced attributes |
| Storm's Landlord | Staff | Storms last until you leave the pack | Storm caller |
| Writ of Succession | Wand | Royal Decree's copies deal more for each different element | Decree combo |
| Reckoner | Sword | Crit chance from accuracy past the point of never missing | Accuracy crit |
| Skybound Jess | Helmet | A second hawk, half as strong | Hawk |
| Deep Pocket | Ring | Rarity over a set point becomes damage | Rarity and gold |

Under either option, all 17 builds that have no unique get one.

## 6. Tree rules and Doomed wheels

### Reuse the duplicate keystones

Three pairs are copies or near-copies. Replacing one of each adds rules without moving anything on the tree. Anyone holding one would need a free refund.

| Keystone now | Becomes | Helps |
|---|---|---|
| Venomous Soul (second copy) | **Duskbound:** a tenth of your Evasion is added to attacks as physical damage. You can't gain Armour | Evasion with Energy Shield, Crit assassin |
| Dancing Steel | **Held Breath:** Exerted skills hit twice. Exertion builds half as fast | Exertion builds, Quickdraw |
| Unshaken Faith | **Living Rampart:** your absorb shields don't end by time. Spending one adds it to your next hit | Shield slammer, Aegis shield |

### New rules on existing notables

| Notable | New rule | Helps |
|---|---|---|
| Colossus (Warrior rim) | Strength no longer gives Life; its Life is added as slam damage | Strength stacker |
| Wanderlust (Ranger rim) | Every 100 Dexterity is one more Momentum | Dexterity stacker |
| Studied (Mage rim) | Intelligence also raises added spell damage | Intelligence stacker |
| Well Rounded (shared) | Bonus while your attributes are within 20% of each other | Balanced attributes |
| Snare (Ranger rim) | Killing a frozen enemy shatters it onto its neighbours | Ice archer, Cold and freeze |
| Mountain's Root (Warrior rim) | Damage taken during your wind-ups is added to them, for any heavy skill | Worldbreaker revenge |
| Quick Incantation (Mage rim) | Each different spell in a row casts faster | Decree combo |
| Pyre of Faith's Holy Flame | Fire on an ignited enemy can ignite again | Ignite mage, Elemental melee |
| Static Blessing (Templar) | Novas always shock | Both nova builds |
| Retaliate (Warrior–Duelist) | Blocked and reflected damage can bleed | Thorns |

### Doomed wheels

Each gate has two three-notable wheels. Replace the general ones:

| Notable now | Becomes |
|---|---|
| Arena Champion (Duelist) | 40% more damage on the hit after a guard skill |
| Relentless Hunt (Ranger) | Exerted projectiles deal far more |
| Frozen Heart (Mage) | 45% more ignite damage |
| Perfect Faith (Templar) | Keeps its resistance; novas also deal more per 1% maximum resistance |
| Sanctum (Templar) | 40% more elemental attack damage |
| Bone Throne (Shadow) | Keeps its minion defence; Coups by minions deal more |

## 7. Supports, early skills and offhands

### New support gems

| Support | Fits | Effect | Helps |
|---|---|---|---|
| Riposte Form | Melee attacks | This skill also fires as your Riposte, weaker | Matador, Bleed duelist |
| Falcon's Share | Projectile attacks | Your hawk repeats it, weaker | Hawk |
| Answering Choir | Spells and attacks | Released novas repeat the skill | Both nova builds |
| Draught | Spells | Drinking a flask casts it, weaker | Flask bomber |
| Headhunter | Attacks | Coup kills let it strike the next enemy | Executioner, Low-crit Malice |
| Bristling | Guards | Reflects damage while it lasts | Thorns, Block wall |
| Weight of Strength / Dexterity / Intelligence (three) | Any damage skill | More damage per 50 of that attribute | Attribute stackers |
| Thin Ward | Any | A small shield on use | Decree combo, Quickdraw, Hawk, Low-crit Malice |
| Afterimage | Attacks | Evade the next hit after a crit | Crit assassin, Accuracy crit |
| Wide Arc | Melee single-target skills | Also hits one neighbour | Matador, Guard counter, Low-crit Malice |

### Earlier access

Five archetypes can't be tried until level 66. Move one starter gem of each into the campaign, and leave the rest:

| Archetype | Gem | From | To about |
|---|---|---|---|
| Exertion | Gut Punch | 66 | 30 |
| Warcries | Battle Cry | 66 | 24 |
| Marks | Brand of Ruin, Sunder Mark | 66 | 36 |
| Doom | Doom Bolt | 66 | 40 |
| Chaos | Void Surge | 70 | 44 |
| Totems | Ice Totem | 68 | 28 |
| Exerted bleed | Rend | 68 | 36 |

### Offhands

Offhands today are shields or a second weapon, so these builds have no base of their own. Add three:

- **War horn:** warcry effect, Exertion.
- **Grave idol:** minion damage, curse effect, Doom.
- **Reliquary:** totem damage, holy nova damage, Mark bursts.

## What each weak build gets

| Build | Batches that help it |
|---|---|
| Thorns | Damage 2, ascendancy 3, mod 4, unique 5, tree rule 6, support 7 |
| Strength / Dexterity / Intelligence stacker | Mod 4 (belts), unique 5, tree rule 6, support 7 |
| Balanced attributes | Unique 5, tree rule 6 |
| Mark hunter | Text 1, damage 2, meter and ascendancy 3, mod 4, unique 5, earlier 7, offhand 7 |
| Doom caster | Text 1, damage 2, meter and ascendancy 3, mods 4, unique 5, earlier 7, offhand 7 |
| Totems | Text 1, damage 2, meter and ascendancy 3, mods 4, returning unique 5, earlier 7, offhand 7 |
| Exertion striker, Quickdraw, Exerted bleeder | Ascendancy and meter 3, mods 4, unique 5, keystone 6, earlier 7 |
| Warcry leader | Text 1, meter and ascendancy 3, mods 4, unique 5, earlier 7, offhand 7 |
| Curse hexer | Damage 2, meter and ascendancy 3, mod 4, unique 5, offhand 7 |
| Chaos caster | Text 1, damage 2, meter and ascendancy 3, mod 4, returning flask 5, earlier 7 |
| Both nova builds | Text 1, damage 2, mod 4, tree rule 6, Doomed wheel 6, support 7 |
| Resistance wall | Damage 2, ascendancy 3, Doomed wheel 6 |
| Accuracy crit | Ascendancy 3, unique 5, support 7 |
| Hawk | Text 1, unique 5, support 7 |
| Mana tank | Damage 2, returning unique 5 |
| Decree combo | Unique 5, tree rule 6, support 7 |
| Forbidden keystone builds | The Second Heresy for all; a unique each for Knife's Edge, Overclock, Eternal Hunger, Death's Door, Soul Tether and Anarchist's Gambit |
| Rarity and gold | Unique 5 |

## What was built differently (2026-11-30)

- **Dark Howl, Death Rattle:** kept their more damage as well, so nobody loses it.
- **Abyssal Pact:** the self-inflicted bleed is out of the text. It would kill you at endgame damage. The extra chaos from physical is gone.
- **The Executioner's Hood:** the 30–45% execute is for ordinary enemies. Bosses fall below 15%, as before.
- **Void Totem:** drains a share of remaining Life, and a fifth of that from bosses.
- **Marks:** using the same Mark skill again reset its stacks, so spamming one never burst. Now it keeps them. Area Marks land on the whole area.
- **Brand of Ruin** arrives at 54, not 36: its damage is twice a level-40 spell's.
- **Reserve:** elemental attacks gain from each nova held instead of spending one. **Crowd's Roar:** attack crits add to the streak. **Next:** minions could already deliver a Coup; theirs are stronger.
- **Mutual Regard:** you take 10% more from hits instead of wearing your own curses.
- **Ripostes:** bleeding deaths and Exerted skills Riposte for Matadors and Vanguards too.
- **Reflected damage** gains half of increased Physical Damage. Crits stay on the tree notable.
- **Batch 6:** the tree covers it, except four Doomed notables changed here (Arena Champion, Relentless Hunt, Bone Throne, Perfect Faith). Re-igniting, always-shocking novas and bleeding reflection were left out.

## Decisions (owner, 2026-11-30)

1. **Retired uniques:** return as bonus drops, on top of what a boss already drops.
2. **Ascendancies:** both. Widen the 12 we have, and add a third for each class.
3. **Attribute stacking:** strongest on uniques, with some class favoritism.
