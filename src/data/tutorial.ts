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
      { text: 'You attack on your own. Click a skill or press Q to use it.', at: ['[data-tut="skill-0"]'], click: true },
      { text: 'Red flask heals, blue restores Mana. Kills refill them.', at: ['[data-tut="flask-0"]'], click: true },
      { text: 'Loot lands here. Pick it up.', at: ['[data-tut="pick-up"]'], click: true },
      { text: 'Get enough kills, then challenge the boss.', at: ['[data-tut="challenge-boss"]'], click: true },
    ],
  },
  quests: {
    title: 'Quests',
    steps: [
      { text: 'Your current story step and its reward.', at: ['.campaign-journal', '.page'] },
      { text: 'Finish steps here as you clear zones.', at: ['.campaign-journal .btn.primary', '.campaign-journal'] },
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
      { text: 'What you wear. Click a slot to change it.', at: ['.doll-card'] },
      { text: 'Click an item in your bag to equip, craft or salvage it.', at: ['.page [role="tablist"]'] },
      { text: 'Orbs are under Currency. Use them to improve gear.', at: [tab(3)] },
    ],
  },
  'guild-stash': {
    title: 'Guild Stash',
    steps: [
      { text: 'Shared by all your characters.', at: ['.page [role="tablist"]'] },
      { text: 'Send items from Inventory. Click one here to withdraw it.', at: ['.gv-search'] },
    ],
  },
  skills: {
    title: 'Skills',
    steps: [
      { text: 'Your skill bar. Click a skill.', at: ['.skill-btn.setup'], click: true, press: true },
      { text: 'Give it a rule and it fires by itself. Then close this.', at: ['[data-tut="suggested-rule"]', '.wt-inspector'] },
      { text: 'New gems land here. Put skills on the bar and supports on skills.', at: ['.wt-bag'] },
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
      { text: 'Click to mine. You get ore and Rubble.', at: ['.delve-work-button'], click: true },
      { text: 'Spend Rubble to dig deeper for better ore.', at: ['.delve-push-button'], click: true },
      { text: 'Press the fix that matches each warning to mine faster.', at: ['.delve-brace'] },
      { text: 'Upgrade your pick and shaft here.', at: ['.delve-view [role="tab"]:nth-child(2)'] },
    ],
  },
  woodcutting: {
    title: 'Woodcutting',
    steps: [
      { text: 'Click to start chopping.', at: ['.forest-scene .btn.primary'], click: true },
      { text: 'Pick a part to cut. Cut through the Trunk and the tree falls.', at: ['.giant-pin.trunk'], click: true },
      { text: 'Split logs evenly to chop faster.', at: ['.forest-side > :first-child'] },
      { text: 'Spend wood on upgrades here.', at: ['[data-tut="skill-tab-lodge"]'] },
    ],
  },
  harvesting: {
    title: 'Foraging',
    steps: [
      { text: 'Click to forage. Herbs go to Alchemy, flax to Tailoring.', at: ['.foraging-field-stage .btn.primary', '.foraging-field-stage'], click: true },
      { text: 'Tap lit sprouts to forage faster.', at: ['.foraging-focus-stage'] },
      { text: 'Plant the seeds you find in the Greenhouse from level 5.', at: ['[data-tut="nav-greenhouse"]'] },
    ],
  },
  thieving: {
    title: 'Thieving',
    steps: [
      { text: 'Pick a mark.', at: ['.thief-target.selected', '.thief-target'], click: true },
      { text: 'Pickpocket for gold and Heist prep.', at: ['.thief-pickpocket'], click: true },
      { text: 'Tap while their back is turned to go faster.', at: ['.thief-alley-stage'] },
      { text: 'Spend prep on Heists. Recruits join your crew.', at: ['[data-tut="skill-tab-heists"]'] },
    ],
  },
  archaeology: {
    title: 'Archaeology',
    steps: [
      { text: 'Click to dig for Artifacts and inscriptions.', at: ['.page .btn.primary'], click: true },
      { text: 'Inscriptions land on the Desk. Match glyphs to pictures, then Read.', at: ['[data-tut="skill-tab-desk"]'] },
      { text: 'Restore relics here, and trade Artifacts at Merchants.', at: ['[data-tut="skill-tab-relics"]'] },
    ],
  },
  astrology: {
    title: 'Astrology',
    steps: [
      { text: 'Research earns Stardust and finds stars.', at: ['.star-region .btn', '[data-tut="skill-tab-research"]'], click: true },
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
      { text: 'Pick an ore and smelt it into bars.', at: ['.smelt-ore-select'] },
      { text: 'Pump to keep the heat in the band and smelt faster.', at: ['.smelt-crucible'] },
      { text: 'Fuel and Flux make purer bars.', at: [tab(3)] },
      { text: 'Bars go to Forging.', at: ['[data-tut="nav-smithing"]'] },
    ],
  },
  smithing: {
    title: 'Forging',
    steps: [
      { text: 'Pick what to make.', at: ['.forge-picker summary'], click: true },
      { text: 'Bars come from Smelting, planks from Sawmilling.', at: ['.forge-materials'] },
      { text: 'Forge it. Hit the mark on the beat to go faster.', at: ['.forge-start', '.forge-scene-status'], click: true },
    ],
  },
  sawmilling: {
    title: 'Sawmilling',
    steps: [
      { text: 'Pick a cut. Logs come from Woodcutting.', at: ['.sawmill-row'], click: true },
      { text: 'Saw it. Trace the cut to go faster.', at: ['.sawmill-saw-button'], click: true },
      { text: 'Planks and parts go to Woodcrafting and Forging.', at: ['[data-tut="nav-woodcrafting"]'] },
    ],
  },
  woodcrafting: {
    title: 'Woodcrafting',
    steps: [
      { text: 'Pick a recipe.', at: ['.wood-bench-item'], click: true },
      { text: 'Slide the dials to trade one stat for another.', at: ['.woodcraft-order'] },
      { text: 'Carve it. Planks and parts come from Sawmilling.', at: ['.wood-bench .btn.primary'], click: true },
    ],
  },
  tailoring: {
    title: 'Tailoring',
    steps: [
      { text: 'Make cloth and leather here first.', at: [tab(2)], click: true, press: true },
      { text: 'Come back to Sew and pick a pattern.', at: [tab(1)], click: true, press: true },
      { text: 'Set the dials, then sew it.', at: ['.tailor-fit'] },
    ],
  },
  alchemy: {
    title: 'Alchemy',
    steps: [
      { text: 'Pick a recipe and brew it. Herbs come from Foraging.', at: ['.alch-book'] },
      { text: 'Your brew shows here.', at: ['.alch-scene'] },
      { text: 'Pour infusions into your flasks for permanent upgrades.', at: ['.alch-belt'] },
    ],
  },
  gemcutting: {
    title: 'Gemcutting',
    steps: [
      { text: 'Pick a gem and a Rough Gem. Mining drops them.', at: ['.lapidary-wheel'] },
      { text: 'Add facets to change what it does.', at: ['.lapidary-modifiers'] },
      { text: 'Cut it. New gems go to your Skills page.', at: ['.lapidary-operation .btn.primary', '.lapidary .btn.primary'], click: true },
    ],
  },
  cartography: {
    title: 'Cartography',
    steps: [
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

/** The guided tour, in order. Every other page explains itself when it's first opened. */
export const GUIDED_TOUR: string[] = ['hideout', 'campaign', 'combat', 'equipment', 'skills', 'tree', 'mining', 'smelting', 'woodcutting', 'sawmilling', 'smithing'];

/**
 * Orbs and gold for a new character, paid on their first boss kill. The old intro quest handed them out step by step
 * (one entry each), so a character who was partway through it gets only what they hadn't yet been paid.
 */
export const FIRST_BOSS_REWARDS: Record<string, number>[] = [
  {}, {}, { gold: 20 }, { transmute: 1 }, { transmute: 1 }, { gold: 30 }, { augment: 2 }, {}, { gold: 50 }, { regret: 1 }, { regal: 1, gold: 150 },
];
