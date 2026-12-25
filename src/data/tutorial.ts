import type { GameState } from '../engine/types';

/** How much hand-holding the player asked for. */
export type TutorialMode = 'guided' | 'popups' | 'off';

export const TUTORIAL_MODES: { id: TutorialMode; label: string; desc: string }[] = [
  { id: 'guided', label: 'Walk me through it', desc: 'A quick tour of the basics, page by page.' },
  { id: 'popups', label: 'Explain pages as I open them', desc: 'A few quick tips the first time you open a page.' },
  { id: 'off', label: 'No tutorials', desc: "I'm a GigaChad. I'll figure it out." },
];

export interface TutorialStep {
  /** a handful of words: the whole page has to be read in about 15 seconds */
  text: string;
  /** what to point at: the first of these selectors that's on screen */
  at: string[];
  /** pressing what it points at moves on, as Next does */
  click?: boolean;
  /** Next presses it too, where the following steps need what it opens */
  press?: boolean;
}

export interface PageTutorial {
  title: string;
  steps: TutorialStep[];
  /** holds the tutorial back until there's something to point at */
  when?: (s: GameState) => boolean;
  /** said in its place on the guided tour while it's held back */
  waiting?: TutorialStep;
}

/** The start bar on a skill's page: its button, or the bar itself while the skill is running. */
const start = (skill: string) => [`[data-tut="start-${skill}"]`, '.start-strip'];

const tab = (n: number) => `.page [role="tablist"] > [role="tab"]:nth-child(${n})`;

/** Every page with a lot going on. Settings, Achievements and Coming soon explain themselves. */
export const PAGE_TUTORIALS: Record<string, PageTutorial> = {
  hideout: {
    title: 'Hideout',
    steps: [
      { text: 'Your base. Jump to any skill from here.', at: ['.hl-skills'] },
      { text: 'Spend gold and materials on stations for permanent bonuses.', at: ['[data-tut^="upgrade-"]'] },
    ],
  },
  campaign: {
    title: 'World Map',
    steps: [
      { text: 'Click your act.', at: ['.veyrath-ribbon.is-current', '[data-tut="act-1"]'], click: true, press: true },
      { text: 'Zones unlock as you go. Pick an open one.', at: ['.cmap-node.selected', '.cmap-node.current', '.cmap-node.open'], click: true },
      { text: 'Travel there to start fighting.', at: ['[data-tut^="zone-"]'], click: true },
    ],
  },
  combat: {
    title: 'Combat',
    when: (s) => !!s.combat,
    waiting: { text: 'Pick a zone to start a fight.', at: ['[data-tut="open-campaign"]'] },
    steps: [
      { text: 'Your skills repeat automatically. Press Q–Y or tap a skill to take control for one cast.', at: ['.battle-keys'] },
      { text: 'Red heals Life. Blue restores Mana. Kills refill your flasks.', at: ['[data-tut="flask-0"]'] },
    ],
  },
  maps: {
    title: 'Map Device',
    steps: [
      { text: 'Pick a map.', at: ['.md-card:not(.empty)', '.md-card'], click: true },
      { text: 'Open the portal to run it. Monsters drop more maps.', at: ['.md-open', '.md-stage'], click: true },
      { text: 'Slot Sextants here for extra rewards.', at: ['.md-orb'] },
    ],
  },
  vendor: {
    title: 'Town',
    steps: [
      { text: 'Pick a shop. Stock changes every few minutes.', at: [tab(1)] },
      { text: 'Sell spare gear for gold here.', at: [tab(4)] },
    ],
  },
  equipment: {
    title: 'Inventory',
    steps: [
      { text: 'What you wear. Click a slot to change it.', at: ['.hall'] },
      { text: 'Click an item to equip, craft or salvage it. A green arrow means better.', at: ['.bag'] },
      { text: 'Orbs, gems and spare gear are in your Stash.', at: ['.room-tabs [role="tab"]:nth-child(2)'], click: true, press: true },
    ],
  },
  'guild-stash': {
    title: 'Guild Stash',
    steps: [
      { text: 'Shared by all your characters.', at: ['.vault-drawers'] },
      { text: 'Send items from Inventory. Click one here to withdraw it.', at: ['.gv-search'] },
    ],
  },
  skills: {
    title: 'Skills',
    steps: [
      { text: 'Rotation repeats in order. Reactions interrupt when needed. Select a skill to see its card.', at: ['.order-button.filled', '.order-button'], click: true, press: true },
      { text: 'Select an empty socket to compare supports. Advanced lets you change when a skill fires.', at: ['.wt-inspector'] },
      { text: 'Your other gems are here. Equipping a defensive gem puts it in Reactions.', at: ['.skill-storage'] },
    ],
  },
  tree: {
    title: 'Passive Tree',
    steps: [
      { text: 'Levels give points. Click a node, then confirm.', at: ['[data-tut="tree-start"]'], click: true },
      { text: 'Skilling has its own tree.', at: [tab(2)] },
    ],
  },

  mining: {
    title: 'Mining',
    steps: [
      { text: 'Click to mine. You get ore and Rubble.', at: [...start('mining'), '.delve-work-button'], click: true },
      { text: 'Spend Rubble to dig deeper for better ore.', at: ['.delve-push-button'], click: true },
      { text: 'Press the fix that matches each warning to mine faster.', at: ['.delve-brace'] },
      { text: 'Upgrade your pick and shaft here.', at: ['.delve-view [role="tab"]:nth-child(2)'] },
    ],
  },
  woodcutting: {
    title: 'Woodcutting',
    steps: [
      { text: 'Click to start chopping.', at: [...start('woodcutting'), '.forest-scene .btn.primary'], click: true },
      { text: 'Pick a part to cut. Cut through the Trunk and the tree falls.', at: ['.giant-pin.trunk'], click: true },
      { text: 'Split logs evenly to chop faster.', at: ['.forest-side > :first-child'] },
      { text: 'Spend wood on upgrades here.', at: ['[data-tut="skill-tab-lodge"]'] },
    ],
  },
  harvesting: {
    title: 'Foraging',
    steps: [
      { text: 'Click to forage. Herbs go to Alchemy, flax to Tailoring.', at: [...start('harvesting'), '.foraging-field-stage .btn.primary'], click: true },
      { text: 'Tap lit sprouts to forage faster.', at: ['.foraging-focus-stage'] },
      { text: 'Plant the seeds you find in the Greenhouse from level 5.', at: ['[data-tut="nav-greenhouse"]'] },
    ],
  },
  thieving: {
    title: 'Thieving',
    steps: [
      { text: 'Click to pickpocket for gold and Heist prep.', at: [...start('thieving'), '.thief-pickpocket'], click: true },
      { text: 'Pick a different mark here.', at: ['.thief-target.selected', '.thief-target'], click: true },
      { text: 'Tap while their back is turned to go faster.', at: ['.thief-alley-stage'] },
      { text: 'Spend prep on Heists. Recruits join your crew.', at: ['[data-tut="skill-tab-heists"]'] },
    ],
  },
  archaeology: {
    title: 'Archaeology',
    steps: [
      { text: 'Click to dig for Artifacts and inscriptions.', at: start('archaeology'), click: true },
      { text: 'Inscriptions land on the Desk. Match glyphs to pictures, then Read.', at: ['[data-tut="skill-tab-desk"]'] },
      { text: 'Restore relics here, and trade Artifacts at Merchants.', at: ['[data-tut="skill-tab-relics"]'] },
    ],
  },
  astrology: {
    title: 'Astrology',
    steps: [
      { text: 'Click to research. It earns Stardust and finds stars.', at: [...start('astrology'), '.star-region .btn'], click: true },
      { text: 'Watch stars to rank them up.', at: ['[data-tut="skill-tab-watch"]'] },
      { text: 'Place them on your Chart for bonuses.', at: ['[data-tut="skill-tab-chart"]'] },
    ],
  },

  greenhouse: {
    title: 'Greenhouse',
    steps: [
      { text: 'Pick a bed and sow a seed. Seeds come from Foraging.', at: ['.gh-bed'] },
      { text: 'It grows while you do other things. Harvest when ready.', at: ['.gh-beds'] },
      { text: 'Press new strains in the Herbarium for permanent perks.', at: [tab(3)] },
    ],
  },
  smelting: {
    title: 'Smelting',
    steps: [
      { text: 'Click to smelt bars for Forging. Ore comes from Mining.', at: start('smelting'), click: true },
      { text: 'Pick a different ore here.', at: ['.smelt-ore-select'] },
      { text: 'Pump to keep the heat in the band and smelt faster.', at: ['.furnace-bellows-card', '.smelt-crucible'] },
      { text: 'Fuel and Flux make purer bars.', at: [tab(3)] },
    ],
  },
  smithing: {
    title: 'Forging',
    steps: [
      { text: 'Click to forge. Bars come from Smelting, planks from Sawmilling.', at: [...start('smithing'), '.forge-start'], click: true },
      { text: 'Hit the mark on the beat to go faster.', at: ['.anvil-hammer', '.forge-scene-art'] },
      { text: 'Pick something else to make here.', at: ['.forge-picker summary'], click: true },
    ],
  },
  sawmilling: {
    title: 'Sawmilling',
    steps: [
      { text: 'Click to saw. Logs come from Woodcutting.', at: [...start('sawmilling'), '.sawmill-saw-button'], click: true },
      { text: 'Trace the cut to go faster.', at: ['.page .minigame', '.sawmill-process'] },
      { text: 'Pick a different cut here.', at: ['.sawmill-row'], click: true },
      { text: 'Planks and parts go to Woodcrafting and Forging.', at: ['[data-tut="nav-woodcrafting"]'] },
    ],
  },
  woodcrafting: {
    title: 'Woodcrafting',
    steps: [
      { text: 'Click to craft. Planks and parts come from Sawmilling.', at: [...start('woodcrafting'), '.wood-bench .btn.primary'], click: true },
      { text: 'Pick a different recipe here.', at: ['.wood-bench-item'], click: true },
      { text: 'Slide the dials to trade one stat for another.', at: ['.wood-dials'] },
    ],
  },
  tailoring: {
    title: 'Tailoring',
    steps: [
      { text: 'Click to start. Flax comes from Foraging.', at: start('tailoring'), click: true },
      { text: 'Make cloth and leather here.', at: [tab(2)], click: true, press: true },
      { text: 'Then pick a pattern under Sew.', at: [tab(1)], click: true, press: true },
      { text: 'Set the dials to trade one stat for another.', at: ['.wood-dials'] },
    ],
  },
  alchemy: {
    title: 'Alchemy',
    steps: [
      { text: 'Click to brew. Herbs come from Foraging.', at: start('alchemy'), click: true },
      { text: 'Pick a different recipe here.', at: ['.alch-chips'] },
      { text: 'Pour infusions into your flasks for permanent upgrades.', at: ['.alch-shelf'] },
    ],
  },
  gemcutting: {
    title: 'Gemcutting',
    steps: [
      { text: 'Click to cut a gem for your Skills page. Mining drops Rough Gems.', at: [...start('gemcutting'), '.lapidary-operation .btn.primary'], click: true },
      { text: 'Pick a different gem here.', at: ['.lapidary-panel-head .btn'] },
      { text: 'Add facets to change what it does.', at: ['.lapidary-choice'] },
    ],
  },
  cartography: {
    title: 'Cartography',
    steps: [
      { text: 'Click to draft inks, folios and Sextants.', at: start('cartography'), click: true },
      { text: 'Turn spare maps into higher tiers here.', at: [tab(2)], click: true, press: true },
      { text: 'Draw special maps here from scraps.', at: [tab(1)], click: true, press: true },
      { text: 'Run them at the Map Device.', at: ['[data-tut="nav-maps"]'] },
    ],
  },
  mastery: {
    title: 'Masterworks',
    steps: [
      { text: 'Pick a masterwork.', at: ['.mw-vitrine'], click: true },
      { text: 'Gather what it needs. Click a material to see where.', at: ['.mw-mat-source', '.mw-bench'] },
      { text: 'Begin when stocked. It makes top-tier gear.', at: ['.mw-bench .btn.primary', '.mw-bench'] },
    ],
  },
};

/** One-off cards on the Combat page, shown the first time each thing comes up. */
export const COMBAT_HINTS = {
  'first-boss-ready': { text: 'Challenge the boss to open the next zone, or keep farming here.', at: ['[data-tut="challenge-boss"]'], click: true },
  'first-drop': { text: 'Open the Loot tray to compare, equip or collect your drops.', at: ['.tray-toggle'], click: true },
  'first-support': { text: 'Open Skills and select a skill’s empty socket to link a compatible support.', at: ['[data-tut="nav-skills"]'], click: true },
} satisfies Record<string, TutorialStep>;

/** The guided tour, in order. Every other page explains itself when it's first opened. */
export const GUIDED_TOUR: string[] = ['hideout', 'campaign', 'combat', 'equipment', 'skills', 'tree', 'mining', 'smelting', 'woodcutting', 'sawmilling', 'smithing'];

/**
 * Orbs and gold for a new character, paid on their first boss kill. The old intro quest handed them out step by step
 * (one entry each), so a character who was partway through it gets only what they hadn't yet been paid.
 */
export const FIRST_BOSS_REWARDS: Record<string, number>[] = [
  {}, {}, { gold: 20 }, { transmute: 1 }, { transmute: 1 }, { gold: 30 }, { augment: 2 }, {}, { gold: 50 }, { regret: 1 }, { regal: 1, gold: 150 },
];
