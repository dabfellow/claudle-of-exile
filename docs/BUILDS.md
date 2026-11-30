# Builds: what players can run, and what's missing

Audit of 2026-11-29 (0.6.19). A visual grid of every build against 14 kinds of support is published as "Path of Idle Build Support". Estimated from the skills, supports, character tree, ascendancies, gear mods, uniques and combat code. Nothing here was simulated or played. Proposals are not approved designs.

**Solid:** skill, supports, tree and gear all push the same way. **Playable:** it works, but something is missing. **Thin:** the skills exist but the damage doesn't grow with gear.

## What players can run now

### Solid

| Build | Class | How it works |
|---|---|---|
| Rampage slammer | Ravager | Two-handed Ground Slam, Avalanche or Worldbreaker; Rage fills, Rampage clears the front. Bloodiron Carapace, Oathbreaker |
| Anvil tank | Anvil | Armour is damage: attackers hurt themselves. Unbreakable, Iron Reflexes, Bastion of the Unmoved |
| Stun crusher | Warrior | Mace, Titan's Blow or Executioner's Stroke, Shattering Blow, damage against stunned enemies, boss Stagger. Faultline |
| Bleed and Rupture | Warrior, Duelist | Axe, Lacerate or Gash, Crimson Flood, Deep Wounds; stuns cash the bleed in |
| Shield slammer | Warrior, Templar | Big Life, Bulwark or Barnacle Shell with Eternal Ward, then Shield Crush with Battering Ram. The only real Life-into-damage build |
| Blood frenzy | Ravager, Flagellant | Blood God's Frenzy, Desperate Faith, Flagellate; stays near death |
| Block wall | Vanguard | Block Ripostes hit the whole ring. Glancing Blows, Standard of the Iron Phalanx |
| Matador | Matador | Pure Evasion and a Riposte streak. Velvet Bullfighter's Coat |
| Fast blades | Duelist | Dual wield, Twin Strike, Flurry, Multistrike, Steel Tempest |
| Sniper | Longshot | Siege Shot or Barrage, crit and range. Horizon String |
| Hawk | Falconer | The hawk hits with your weapon and builds Momentum. Skyhunter Talons |
| Momentum archer | Ranger | Attack speed and Evasion per Momentum. The King's March, Windchaser |
| Poison volley | Ranger, Shadow | Barrage or Rain of Arrows with Venom Volley, Plague Incarnate |
| Surge caster | Wellspring | Fill Overflow, then one huge Glacial Lance or Meteor. Font of the Astral Sea |
| Flask bomber | Alchemist | Drinking flasks is the damage. Crucible's Cord, Alchemist's Covenant |
| Chain lightning crit | Mage | Spark, Overload, Chain, The Bosun's Oath |
| Ignite mage | Mage | Fireball, Meteor, Inferno, Heart of the Pyre, The Unblinking Tome |
| Cold and freeze | Mage, Ranger | Glacial Lance or Ice Shot, Permafrost, Deep Freeze, Heart of Winter |
| Storm caller | Mage | Thunderhead, Whirlpool and Eye of the Storm; Stormfront, Eye of the Tempest |
| Immortal Energy Shield | Mage, Shadow | Chaos Inoculation, Unbroken Ward |
| Elemental melee | Templar | Judgement Hammer or Infernal Blow, elemental attack damage, Holy Retort, The Ninth Psalm |
| Life-cost caster | Templar, Mage | Burnt Offering and Blood Lance with Ashes to Ashes; Life is part of the damage |
| Executioner | Headsman | Cheap Malice meter, Coup de Grâce kills chain. The Executioner's Hood |
| Plague burst | Plaguewright | Stack ailments, then burst them all. Patient Zero |
| Low-crit Malice | Shadow | Many small non-crits, Thousand Cuts, Last Breath |
| Crit assassin | Shadow | Backstab, Ambush, crit on full-Life targets, Starforged Edge |
| Summoner | Shadow, any | Thralls, Boarders, Last Legion, Tidecallers, Grave Pact. Minions use your weapon or spell, so ordinary damage gear helps |

### Playable

| Build | What's missing |
|---|---|
| Warcry leader | Good tree and supports; no gear mod or unique at all |
| Exertion (Deathblow, Quickdraw) | Same |
| Curse hexer (Twin Hexes, Death Warrant) | Same |
| Holy nova (Flagellant, Lightkeeper) | Scales with damage taken and nova mods, not with your weapon, spell or lightning damage |
| Decree combo (Royal Decree) | Works with any caster bar; nothing in the tree or gear rewards it |
| Worldbreaker revenge | One skill; nothing else rewards damage taken during a wind-up |
| Mind over Flesh mana tank | Has the defence, but mana isn't damage |
| Overcapped resistance | Beyond the Veil gives defence only |
| Accuracy crit (Perfect Rhythm) | One notable; the payoff is small |
| Thorns | Iron Reflexes, Anvil and a bench-only mod; no skill or ascendancy to match |
| Rarity and gold | Khan's Tithe is the only damage payoff |
| Minion Malice | Minion and storm hits build Malice and can deliver the Coup de Grâce. Nobody is told |
| Forbidden keystone builds | Knife's Edge, Overclock, Eternal Hunger, Death's Door, Echoes of the Void, Soul Tether and Anarchist's Gambit each make a build, but at 15 points each and with no gear behind them |

### Thin

| Build | Why |
|---|---|
| Totems | Use the gem's base damage, totem damage and that damage type only. Ignore supports' damage, spell damage, added damage and crit. Attack totems use your weapon's physical part |
| Marks | Bursts are fixed numbers that ignore the weapon, gem level and added damage |
| Doom | The burst grows with monster level and Doom damage only; not chaos damage, gear or gem level |
| Chaos caster | Increased chaos damage exists, but nothing adds chaos damage to spells |
| Attribute stacking | Below |

## Attribute stacking

- **What an attribute gives:** Strength, Life and physical damage. Dexterity, accuracy and Evasion. Intelligence, mana, elemental damage and Energy Shield.
- **Where it comes from:** the tree's small nodes, four rings, the amulet, two masterworks, the Annointed Belt, and Valor Orb corruption (the only increased attributes). Belts roll Strength but not Dexterity or Intelligence.
- **What scales with it:** nothing else. No skill, support, keystone, ascendancy or unique says "per Strength". Players collect attributes to meet gear and gem requirements, then stop. Dexterity gives no damage at all.
- **Verdict:** plenty of ways to get attributes, no reason to.

## Why build variety is smaller than it looks

1. **Some skills don't do what they say** (next section).
2. **Five archetypes barely grow with gear:** totems, Marks, Doom, novas and chaos spells.
3. **Gear doesn't know about most archetypes.** Rolled mods cover Rage, bleed, stun, low-Life targets, Riposte, Momentum, Mana is Power, Fervor, Coup de Grâce, poison and minions. None cover totems, curses, Marks, warcries, Doom, Exertion, storms or area damage.
4. **The build-changing uniques were retired.** Woundmaker, Winter's Pyre, The Homecoming, Borrowed Tomorrow, The Buried Grudge, Debt of Stone, Hands of the Forgotten Choir, Hollow Circuit, Witchglass and The Still Heart each opened a build and no longer drop. What's left mostly strengthens a class meter or one ascendancy.
5. **Class keystones are mostly stat trades** (more X, less Y), and two pairs are near-copies: Blade Waltz and Dancing Steel, Sacred Oath and Unshaken Faith. Both "Venomous Soul" keystones are the same.
6. **Nothing turns one stat into another.** Except Armour (Anvil) and Life (shields, Life costs), no stat can be pushed past its normal use.

## Text that doesn't match the game

Found by reading the code; not tested in play.

| Thing | Says | Does |
|---|---|---|
| Sunder Mark, Fracture Mark | Burst for 200% / 80% damage | Burst deals no damage (the armour break and stun do work) |
| Martyrdom Brand | Retaliates for 300% of damage absorbed | Its built-in burst deals no damage |
| Death Rattle | Next kill explodes | Only grants more damage |
| Doomsday | Triggers a Doom burst at once | Adds 5 Doom |
| Dark Howl | Spells deal chaos damage | Only grants more damage |
| Void Totem | Drains 5% Life | No drain |
| Abyssal Pact | Converts elemental damage to chaos | Adds extra chaos damage and leaves the rest alone |
| Crown of the Void Sovereign | Nearby enemies deal less | You deal more chaos and Coup damage |
| Mirror's Edge | Ripostes strike twice | Every third skill use hits harder |
| Cord of the Seven Scourges | Life floor, more damage at low Life | Lashes nearby enemies for a share of your Life |
| Horizon String | Range bonus everywhere, refunds Momentum | More projectile damage to distant enemies |
| Bloodiron Carapace | During a Rampage | Always, by missing Life |
| The other nine ascendancy uniques | Their printed ascendancy rule | Related but different effects: Bastion has no Crush, Diadem stores no fourth nova, Font gives shield and damage per cast, and so on |
| Runic Conductor (notable and mastery) | Elemental damage per socketed Rune | Nothing: runes are gone |
| Defiance notables | Below 50% Life, 1% more damage and 30% defences | Below 35% Life, 40% defences and regeneration, no damage |

## Ways to expand: two ideas each

### Stacking one stat

| Stack | Idea 1 | Idea 2 |
|---|---|---|
| Strength | Keystone: attacks gain flat physical damage per 10 Strength; you get no Life from Strength | Two-hander: slams gain area per 100 Strength, and at a high total slams land twice |
| Dexterity | Keystone: crit multiplier per 10 Dexterity; no Evasion from Dexterity | Bow: an extra arrow per 150 Dexterity, each a little weaker |
| Intelligence | Wand: flat lightning damage to spells per 10 Intelligence | Keystone: mana costs rise with Intelligence, and spells deal more damage for the mana they cost |
| All three | Amulet: damage based on your lowest attribute | Keystone: each attribute that passes a threshold unlocks a bonus; all three unlock a fourth |
| Life | Support: adds a share of maximum Life to slams | Chest: no Armour or Evasion; every 100 Life is damage |
| Mana | Keystone: Energy Shield is gone, and attacks add cold damage from maximum mana | Staff: spends all mana on one cast, damage from the amount |
| Energy Shield | Wand: lightning damage from current Energy Shield | Keystone: hits spend Energy Shield to strike again |
| Evasion | Daggers: physical damage from Evasion | Keystone: each evade stores a blade, and your next attack throws them all |
| Movement speed | Boots: movement speed over a point becomes attack and cast speed | Support: more damage the further you closed in |
| Overcapped resistance | Amulet: each resistance over the cap is damage of that element | Templar keystone: your novas take your highest overcap |
| Flask charges (any class) | Belt: utility flasks never end but hold no spare charges | Keystone: each empty flask is a damage bonus |

### Making thin builds real

| Build | Idea 1 | Idea 2 |
|---|---|---|
| Totems | Totems use your skill's full numbers, supports included, as minions do | Let any spell or attack become a totem through a support |
| Marks | Bursts deal a share of the hits that built the stacks | Add a "detonate all Marks" skill |
| Doom | Bursts scale with chaos damage and gem level | Each Doom on an enemy makes your chaos hits stronger, with the burst as a finisher |
| Novas | Novas gain elemental damage and the weapon or spell's added lightning | A second fill: dealing damage fills Fervor slowly |
| Chaos caster | Added chaos damage to spells on wands and amulets | A chaos damage-over-time skill that stacks on the ground |
| Thorns | A taunt-and-spikes guard skill | Two-piece unique set that turns reflected hits into crits |
| Curses, warcries, Exertion | One rolled gear mod each | One unique each: a curse that hits you for power, a warcry that counts bosses as five enemies, Exertion that never drops below 2 |

### Builds only this game can have

| Build | Idea 1 | Idea 2 |
|---|---|---|
| Ring control | Keystone: pulls and knockbacks deal damage per ring moved | Weapon: damage grows with empty cells around you |
| Life-skill fighter | A tool-weapon per gathering skill whose damage scales with that skill's level | Amulet: damage per life skill at 60+, so an all-rounder has a build |
| One-skill purist | Keystone: only one active skill on the bar; it gains every empty slot as power | Support: the skill gains a level per empty support socket |
| Rotation | Keystone: each different skill in a row hits harder; a repeat resets it | Ring: every sixth skill fires the previous five at low power |
| Wind-up duellist | Interrupting a wind-up gives a free heavy skill | Guarding through a wind-up stores its damage for your next hit |
| Hoarder | Weapon: damage per currency held, spending a little on each kill | Chest: your pinned stack of one orb type decides its bonus |
| Borrowed meter | Unique that gives a weak second class meter (Rage on a Mage) | Forbidden keystone: swap your class mechanic for another class's |
| Third ascendancies | One per class aimed at an unserved archetype: Warrior warcries, Mage Doom, Shadow minions | Ranger Marks, Templar totems, Duelist guard skills |

## Suggested order

1. **Make the text true.** Fixes existing builds without adding content.
2. **Make thin builds scale:** totems, Marks, Doom, novas, chaos spells.
3. **Attribute batch:** one keystone and two uniques per attribute, plus one for all three; Dexterity and Intelligence on belts.
4. **Build-changing uniques:** give the ten retired ones a home, then add the other stacking uniques.
5. **Gear mods for the unserved archetypes.**
6. **Game-only builds,** then third ascendancies.
