import type { ClassRegion } from './passiveTree';

/**
 * The pictures pockets on the character tree are drawn as, and which pocket gets which.
 *
 * A shape is drawn the right way up: x to the right, y down the screen. Links are written as walks between node numbers:
 * `-` is straight, `(` bows to the left of the way it's going, `)` to the right, `[` and `]` bow twice as far.
 */
interface ShapeDef {
  nodes: [x: number, y: number][];
  links: string;
  /** which nodes are notables, by how many the pocket holds */
  big: Partial<Record<1 | 2 | 3, number[]>>;
  /** three notables: the mastery hangs off this notable, at x, y */
  mastery?: [from: number, x: number, y: number];
  /** nodes a road can join, with the direction in degrees you head as you walk in (0 right, 90 down) */
  doors: [node: number, heading: number][];
  /** looks wrong upside down */
  upright?: boolean;
  /** drawn as a circle, because the thing is one */
  ring?: boolean;
}

const define = <K extends string>(shapes: Record<K, ShapeDef>) => shapes;

export const SHAPES = define({
  // ---------- one notable ----------
  wand: { nodes: [[0, 64], [0, 2], [-46, -30], [46, -30], [0, -56]], links: '0-1-2 1-3 1-4', big: { 1: [1] }, doors: [[0, -90]] },
  candle: { nodes: [[-25, 96], [25, 96], [25, 38], [-25, 38], [0, -22]], links: '0-1-2-3-0 3(4 2)4', big: { 1: [4] }, doors: [[0, -60], [1, -120], [0, 0], [1, 180]], upright: true },
  flask: { nodes: [[0, -70], [0, -20], [-52, 42], [52, 42], [0, 74]], links: '0-1-2)4 1-3(4', big: { 1: [4] }, doors: [[0, 90], [2, 0], [3, 180]], upright: true },
  drop: { nodes: [[0, -76], [-46, 6], [46, 6], [0, 56]], links: '0-1)3 0-2(3', big: { 1: [3] }, doors: [[0, 90], [1, 0], [2, 180]], upright: true },
  leaf: { nodes: [[0, 100], [-46, 26], [46, 26], [0, 36], [0, -56]], links: '0(1(4 0)2)4 0-3-4', big: { 1: [4] }, doors: [[0, -90], [1, 0], [2, 180]] },
  purse: { nodes: [[-36, -72], [36, -72], [0, -34], [-56, 18], [56, 18], [0, 64]], links: '0-2-1 2-3)5 2-4(5', big: { 1: [5] }, doors: [[2, 90], [3, 0], [4, 180]], upright: true },
  boot: { nodes: [[-24, -62], [-24, 52], [66, 52], [26, 4], [26, -62]], links: '0-1-2(3-4-0', big: { 1: [2], 2: [1, 2] }, doors: [[1, -60], [0, 60], [4, 135]], upright: true },
  bell: { nodes: [[0, -72], [-38, -14], [38, -14], [-64, 46], [64, 46], [0, 58]], links: '0)1(3-5-4(2)0', big: { 1: [5] }, doors: [[0, 90], [1, 0], [2, 180], [3, 0], [4, 180]], upright: true },
  arrow: { nodes: [[0, 108], [0, 52], [0, -14], [-44, 22], [44, 22]], links: '0-1-2-3 2-4', big: { 1: [2] }, doors: [[0, -90]] },
  dagger: { nodes: [[0, 0], [-52, 0], [52, 0], [0, -96]], links: '1-0-2 0-3', big: { 1: [3] }, doors: [[0, -90]] },
  moon: { nodes: [[26, -66], [26, 66], [-58, 0], [0, 0]], links: '0]2]1 0)3)1', big: { 1: [2] }, doors: [[0, 110], [1, -110], [3, 180]] },
  eye: { nodes: [[-78, 0], [78, 0], [0, -46], [0, 46], [0, 0]], links: '0(2(1 0)3)1 2-4-3', big: { 1: [4] }, doors: [[0, 0], [1, 180], [2, 90], [3, -90]] },
  key: { nodes: [[0, 96], [0, 48], [0, 0], [0, -58], [44, 96], [44, 48]], links: '0-1-2-3 0-4 1-5', big: { 1: [3] }, doors: [[0, -90], [2, 0]] },
  chalice: { nodes: [[0, 44], [-52, -14], [52, -14], [0, -38]], links: '0(1-3-2(0', big: { 1: [3] }, doors: [[0, -90], [1, 30], [2, 150]], upright: true },
  heater: { nodes: [[-54, -44], [54, -44], [0, 62]], links: '0-1 0)2 1(2', big: { 1: [2] }, doors: [[0, 45], [1, 135]], upright: true },
  heart: { nodes: [[0, -22], [-48, -52], [48, -52], [0, 62]], links: '0)1]3 0(2[3', big: { 1: [3] }, doors: [[1, 50], [2, 130], [0, 90]], upright: true },
  cross: { nodes: [[0, 64], [0, 0], [-54, 0], [54, 0], [0, -54]], links: '0-1-2 1-3 1-4', big: { 1: [1] }, doors: [[0, -90], [2, 0], [3, 180]], upright: true },
  stairs: { nodes: [[0, 0], [52, 0], [52, -50], [104, -50], [104, -106]], links: '0-1-2-3-4', big: { 1: [4] }, doors: [[0, 0]] },
  bolt: { nodes: [[30, -96], [-28, -18], [26, -14], [-22, 78]], links: '0-1-2-3', big: { 1: [3] }, doors: [[0, 120]] },
  hourglass: { nodes: [[-42, -60], [42, -60], [0, 0], [-42, 60], [42, 60]], links: '0-1-2-0 3-4-2-3', big: { 1: [2] }, doors: [[0, 45], [1, 135], [3, -45], [4, -135]] },

  // ---------- two notables, near the road ----------
  bow: { nodes: [[-46, 0], [-26, -54], [-26, 54], [30, -100], [30, 100], [34, 0]], links: '0-1(3 0-2)4 3-5-4', big: { 2: [3, 4] }, doors: [[0, 0]] },
  sword: { nodes: [[0, 52], [-54, 52], [54, 52], [0, -16], [0, -96]], links: '0-3-4 1-0-2', big: { 2: [3, 4] }, doors: [[0, -90]] },
  crossed: { nodes: [[-60, 86], [60, 86], [0, 10], [64, -78], [-64, -78]], links: '0-2-3 1-2-4', big: { 2: [3, 4] }, doors: [[0, -52], [1, -128]] },
  axe: { nodes: [[0, 64], [0, -6], [66, -62], [66, 46], [-44, -22]], links: '0-1)2[3)1 1-4', big: { 2: [2, 3] }, doors: [[0, -90]] },
  hammer: { nodes: [[0, 64], [0, 4], [-70, 4], [70, 4], [-70, -48], [70, -48]], links: '0-1-2-4-5-3-1', big: { 1: [1], 2: [2, 3] }, doors: [[0, -90]] },
  horn: { nodes: [[-92, 26], [-40, 58], [20, 44], [30, -34], [94, 16]], links: '0)1)2 2)3(4)2', big: { 2: [3, 4] }, doors: [[0, 30]] },
  wing: { nodes: [[-84, 60], [-50, 0], [8, -36], [86, -46], [-22, 54], [40, 30]], links: '0(1(2-3 1-4 2-5 0-4-5(3', big: { 2: [3, 5] }, doors: [[0, -40], [1, 20]] },
  claw: { nodes: [[0, 84], [0, 28], [-68, -44], [0, -56], [68, -44]], links: '0-1(2 1-3 1)4', big: { 2: [2, 4] }, doors: [[0, -90]] },
  fangs: { nodes: [[-78, -34], [0, -48], [78, -34], [-42, 60], [42, 60]], links: '0(1(2 0)3-1 1-4)2', big: { 2: [3, 4] }, doors: [[1, 90], [0, 30], [2, 150]] },
  serpent: { nodes: [[-100, 24], [-44, 10], [12, -4], [68, -16], [118, -46], [124, 8]], links: '0[1]2[3-4 3-5', big: { 2: [1, 3] }, doors: [[0, -15]] },
  flame: { nodes: [[0, 96], [-54, 46], [54, 40], [-34, -20], [40, -32], [0, 26], [-6, -88]], links: '0(1(3)6 0)2)4(6 0-5', big: { 2: [5, 6] }, doors: [[0, -90], [1, 0], [2, 180]], upright: true },
  snowflake: { nodes: [[0, 60], [0, 0], [-74, -42], [74, -42], [-52, 30], [52, 30], [0, -62]], links: '0-1-2 1-3 1-4 1-5 1-6', big: { 2: [2, 3] }, doors: [[0, -90]] },
  forkbolt: { nodes: [[16, -104], [-28, -38], [26, -24], [-16, 60], [-92, 16]], links: '0-1-2-3 1-4', big: { 2: [3, 4] }, doors: [[0, 120]] },
  wave: { nodes: [[-92, 44], [-32, 18], [16, -46], [86, -32], [46, 12]], links: '0)1-2[3[4', big: { 2: [1, 3] }, doors: [[0, -20]] },
  sandglass: { nodes: [[-52, -64], [52, -64], [0, -80], [0, 0], [-52, 64], [52, 64], [0, 80]], links: '0-2-1 0-3-1 4-3-5 4-6-5', big: { 2: [2, 6] }, doors: [[4, -45], [0, 45], [1, 135], [5, -135]] },
  bigheart: { nodes: [[0, 78], [-48, 26], [48, 26], [-46, -44], [46, -44], [0, -16]], links: '0-1(3(5 0-2)4)5', big: { 2: [3, 4] }, doors: [[0, -90], [1, 0], [2, 180]], upright: true },
  scales: { nodes: [[0, 78], [0, -24], [-62, -46], [62, -46], [-62, 20], [62, 20]], links: '0-1-2-4 1-3-5', big: { 2: [4, 5] }, doors: [[0, -90]], upright: true },
  shield: { nodes: [[-60, -46], [0, -66], [60, -46], [0, 80], [0, 2]], links: '0(1(2 0)3 2(3 1-4', big: { 2: [4, 3] }, doors: [[0, 60], [2, 120]], upright: true },
  book: { nodes: [[0, -22], [0, 46], [-74, -46], [74, -46], [-74, 24], [74, 24]], links: '0(2-4(1 0)3-5)1 0-1', big: { 2: [2, 3] }, doors: [[1, -90], [0, 90]], upright: true },
  tree: { nodes: [[0, 84], [0, 28], [0, -28], [0, -90], [-60, 56], [60, 56], [-46, -2], [46, -2]], links: '0-1-2-3 1)4 1(5 2)6 2(7', big: { 2: [2, 3] }, doors: [[0, -90]], upright: true },
  totem: { nodes: [[0, 112], [0, 54], [-54, 36], [54, 36], [0, 0], [0, -56], [-56, -76], [56, -76]], links: '0-1-4-5 2-1-3 6-5-7', big: { 2: [1, 5] }, doors: [[0, -90]], upright: true },
  castle: { nodes: [[0, 40], [-64, 8], [64, 8], [-64, -62], [64, -62], [-64, 70], [64, 70]], links: '0)1-3 0(2-4 1-5 2-6', big: { 2: [3, 4] }, doors: [[0, -90], [5, -60], [6, -120]], upright: true },
  web: { nodes: [[0, 0], [64, 0], [45, 45], [0, 64], [130, 0], [92, 92], [0, 130]], links: '0-1-4 0-2-5 0-3-6 1(2(3 4(5(6', big: { 2: [4, 6] }, doors: [[0, 45]] },
  thorn: { nodes: [[-94, 30], [-38, -4], [18, 26], [80, -10], [-52, -60], [26, 84]], links: '0(1)2(3 1-4 2-5', big: { 2: [3, 5] }, doors: [[0, -15]] },
  crescent: { nodes: [[-66, 0], [-44, -62], [-44, 62], [28, -94], [28, 94], [-8, 0]], links: '0(1(3 0)2)4 3)5)4', big: { 2: [3, 4] }, doors: [[0, 0], [5, 180]] },
  staff: { nodes: [[0, 102], [0, 34], [10, -38], [78, -38], [-50, 4], [52, 12]], links: '0-1-2[3 1-4 3)5', big: { 2: [1, 3] }, doors: [[0, -90]] },
  sceptre: { nodes: [[0, 66], [0, 8], [-54, -34], [54, -34], [0, -76]], links: '0-1-2-4-3-1', big: { 2: [2, 3] }, doors: [[0, -90]] },
  hand: { nodes: [[0, 46], [-80, 12], [-46, -42], [0, -62], [46, -42], [80, 12]], links: '0(1 0-2 0-3 0-4 0)5', big: { 2: [1, 5] }, doors: [[0, -90]] },
  quiver: { nodes: [[-28, 96], [28, 96], [-28, 16], [28, 16], [-62, -50], [62, -50], [0, -62]], links: '0-1 0-2 1-3 2-3 2-4 3-5 2-6', big: { 2: [4, 5] }, doors: [[0, -70], [1, -110]] },
  ladder: { nodes: [[-30, 96], [30, 96], [-30, 36], [30, 36], [-30, -26], [30, -26]], links: '0-2-4 1-3-5 0-1 2-3 4-5', big: { 2: [4, 5] }, doors: [[0, -90], [1, -90]] },
  broadhead: { nodes: [[0, 106], [0, 54], [0, 0], [0, -84], [-50, -18], [50, -18]], links: '0-1-2-3 2-4-3 2-5-3', big: { 2: [2, 3] }, doors: [[0, -90]] },
  antlers: { nodes: [[0, 34], [-48, 2], [48, 2], [-100, -34], [100, -34], [-36, -54], [36, -54]], links: '0(1(3 0)2)4 1-5 2-6', big: { 2: [3, 4] }, doors: [[0, -90]], upright: true },
  falcon: { nodes: [[0, 14], [0, -40], [-54, -14], [54, -14], [-112, 24], [112, 24]], links: '0-1 0-2(4 0-3)5', big: { 2: [4, 5] }, doors: [[0, -90]] },
  paw: { nodes: [[0, 74], [-38, 22], [38, 22], [-76, -34], [-26, -56], [26, -56], [76, -34]], links: '0-1-3 1-4 0-2-6 2-5 1(2', big: { 2: [3, 6] }, doors: [[0, -90]] },
  bone: { nodes: [[-92, -32], [-92, 32], [-48, 0], [48, 0], [92, -34], [92, 34]], links: '0-2-1 2-3 3-4 3-5', big: { 2: [4, 5] }, doors: [[0, 30], [1, -30]] },
  grave: { nodes: [[-48, 76], [48, 76], [-48, 4], [48, 4], [0, -56], [0, 20]], links: '0-1-3)4)2-0 4-5', big: { 2: [4, 5] }, doors: [[0, -60], [1, -120], [2, 0], [3, 180]], upright: true },
  notes: { nodes: [[-44, -58], [46, -74], [-44, -2], [46, -18], [-70, 48], [20, 34]], links: '0-1-3-5 0-2-4', big: { 2: [4, 5] }, doors: [[0, 45], [1, 135]], upright: true },
  anvil: { nodes: [[-36, 78], [36, 78], [0, 32], [0, -20], [-66, -20], [94, -28]], links: '0-1-2-0 2-3-4 3(5', big: { 2: [4, 5] }, doors: [[0, -45], [1, -135]], upright: true },
  banner: { nodes: [[0, 108], [0, 10], [0, -70], [98, 8], [58, -30], [98, -70]], links: '0-1-2-5-4-3-1', big: { 2: [3, 5] }, doors: [[0, -90]], upright: true },
  skull: { nodes: [[0, -92], [-60, -62], [60, -62], [-74, 0], [74, 0], [-42, 62], [42, 62], [-26, -8], [26, -8], [0, 70]], links: '0)1)3)5-9-6)4)2)0 3-7 4-8', big: { 3: [7, 8, 9] }, mastery: [9, 0, 120], doors: [[0, 90], [5, -70], [6, -110]], upright: true },
  vials: { nodes: [[0, -84], [-64, -60], [64, -60], [-104, 18], [104, 18], [-30, 18], [30, 18]], links: '0(1-3)5-1 0)2-4(6-2', big: { 2: [5, 6] }, doors: [[0, 90]], upright: true },
  pincers: { nodes: [[0, 92], [0, 36], [-60, 6], [60, 6], [-40, -64], [40, -64]], links: '0-1)2(4 1(3)5', big: { 2: [4, 5] }, doors: [[0, -90]] },
  coil: { nodes: [[62, 0], [40, -56], [40, 56], [4, -98], [4, 98], [-66, 0], [-2, 0]], links: '0(1(3 0)2)4 3]5]4 0-6-5', big: { 2: [3, 4] }, doors: [[0, 180]] },

  // ---------- two or three notables, a long way in ----------
  keep: { nodes: [[-42, 92], [42, 92], [-42, 36], [42, 36], [-42, -20], [42, -20], [-58, -78], [58, -78], [0, -50]], links: '0-1 0-2-4-6 1-3-5-7 2-3 4-8-5', big: { 2: [6, 7] }, doors: [[0, -60], [1, -120]], upright: true },
  alembic: { nodes: [[0, -118], [0, -68], [0, -18], [-62, 24], [62, 24], [-50, 80], [50, 80], [0, 104], [0, 50]], links: '0-1-2)3)5)7 2(4(6(7 2-8', big: { 2: [8, 7] }, doors: [[0, 90]], upright: true },
  halo: { nodes: [[0, 66], [-57, 33], [57, 33], [-57, -33], [57, -33], [0, -66], [-116, 62], [116, 62], [0, -130]], links: '0(1(3(5 0)2)4)5 1)6 2(7 5-8', big: { 2: [6, 8] }, doors: [[0, -90]], ring: true },
  longarrow: { nodes: [[0, 152], [0, 98], [0, 44], [0, -10], [0, -62], [0, -124], [-44, -84], [44, -84]], links: '0-1-2-3-4-5-6 5-7', big: { 2: [2, 5] }, doors: [[0, -90]] },
  spiral: { nodes: [[74, -54], [-8, -84], [-88, -36], [-74, 50], [12, 76], [22, 0], [-34, -14]], links: '0)1)2)3)4)5)6', big: { 2: [2, 6], 3: [2, 4, 6] }, mastery: [2, -138, -62], doors: [[0, -150]] },
  chain: { nodes: [[-128, 0], [-84, -34], [-84, 34], [-40, 0], [14, 0], [58, -34], [58, 34], [102, 0]], links: '0(1(3 0)2)3 3-4 4(5(7 4)6)7', big: { 2: [3, 7], 3: [3, 6, 7] }, mastery: [7, 154, 0], doors: [[0, 0]] },
  dipper: { nodes: [[-150, -42], [-96, -58], [-42, -44], [8, -20], [22, 46], [96, 46], [112, -24]], links: '0-1-2-3-4-5-6', big: { 2: [3, 6], 3: [2, 4, 6] }, mastery: [6, 148, -62], doors: [[0, 0]] },
  python: { nodes: [[-152, 14], [-98, 8], [-44, 4], [10, 0], [64, -4], [118, -8], [172, -12], [216, -42], [220, 14]], links: '0[1]2[3]4[5]6-7 6-8', big: { 2: [4, 6], 3: [2, 4, 6] }, mastery: [2, -50, 62], doors: [[0, 0]] },
  scythe: { nodes: [[0, 134], [0, 80], [0, 26], [0, -30], [-54, -56], [-106, -40], [-146, 14], [50, 96], [44, -68]], links: '0-1-2-3-4)5)6 1-7 3-8', big: { 2: [6, 8], 3: [6, 7, 8] }, mastery: [8, 92, -90], doors: [[0, -90]] },
  greatsword: { nodes: [[0, 124], [0, 68], [-60, 68], [60, 68], [0, 12], [0, -44], [0, -96], [0, -156]], links: '0-1-4-5-6-7 2-1-3', big: { 2: [5, 7], 3: [2, 5, 7] }, mastery: [2, -112, 68], doors: [[0, -90]] },
  drawnbow: { nodes: [[66, 0], [44, -56], [44, 56], [14, -110], [14, 110], [16, 0], [-34, 0], [-92, 0], [-24, -62], [-24, 62], [116, 0], [166, 0]], links: '11-10-0-1-3 0-2-4 3)8-6-9)4 0-5-6-7', big: { 3: [3, 4, 7] }, mastery: [7, -144, 0], doors: [[11, 180]] },
  greataxe: { nodes: [[0, 162], [0, 110], [0, 58], [0, -4], [-62, 44], [62, 44], [-68, -60], [68, -60], [0, -76]], links: '0-1-2-3-4(6-3 3-5)7-3 3-8', big: { 3: [6, 7, 8] }, mastery: [8, 0, -128], doors: [[0, -90]] },
  maul: { nodes: [[0, 106], [0, 54], [0, 0], [-56, 0], [56, 0], [-110, 0], [110, 0], [-110, -60], [110, -60], [0, -60]], links: '0-1-2-3-5-7-9-8-6-4-2-9', big: { 3: [5, 6, 9] }, mastery: [9, 0, -112], doors: [[0, -90]] },
  trident: { nodes: [[0, 152], [0, 102], [0, 52], [0, 2], [-58, -22], [-68, -76], [-68, -132], [0, -52], [0, -104], [0, -160], [58, -22], [68, -76], [68, -132]], links: '0-1-2-3(4-5-6 3-7-8-9 3)10-11-12', big: { 3: [6, 9, 12] }, mastery: [9, 0, -212], doors: [[0, -90]] },
  volley: { nodes: [[0, 80], [0, 26], [-46, -12], [-92, -48], [0, -30], [0, -84], [0, -142], [44, -10], [84, -46], [122, -84], [160, -124]], links: '0-1-2-3 1-4-5-6 1-7-8-9-10', big: { 3: [3, 6, 10] }, mastery: [3, -140, -72], doors: [[0, -90]] },
  hydra: { nodes: [[-16, 140], [8, 88], [0, 34], [-54, 8], [-96, -34], [0, -26], [-28, -78], [0, -134], [56, 12], [92, -32], [64, -84], [106, -130]], links: '0)1(2)3(4 2(5)6(7 2(8(9)10(11', big: { 3: [4, 7, 11] }, mastery: [4, -144, -56], doors: [[0, -80]] },
  briar: { nodes: [[-156, 24], [-104, -14], [-52, 22], [0, -14], [52, 22], [104, -14], [160, 16], [-58, 80], [58, 80], [-112, -68], [6, -70]], links: '0(1)2(3)4(5)6 2-7 4-8 1-9 3-10', big: { 3: [7, 8, 6] }, mastery: [7, -64, 132], doors: [[0, -15]] },
  pyre: { nodes: [[0, 126], [-58, 98], [58, 98], [-78, 36], [78, 36], [0, 70], [0, 16], [0, -38], [-58, -34], [58, -34], [0, -104]], links: '0-1(3)8 0-2)4(9 0-5-6-7-10 8-10-9', big: { 3: [8, 9, 10] }, mastery: [10, 0, -156], doors: [[0, -90], [1, -10], [2, -170]], upright: true },
  aegis: { nodes: [[-72, -66], [0, -86], [72, -66], [-70, 4], [70, 4], [-44, 64], [44, 64], [0, 114], [0, 14]], links: '0(1(2-4(6(7 0-3)5)7 7-8', big: { 3: [2, 7, 8] }, mastery: [2, 118, -94], doors: [[0, 40], [3, 0]], upright: true },
  spire: { nodes: [[-38, 136], [38, 136], [-38, 80], [38, 80], [-38, 24], [38, 24], [-80, -32], [80, -32], [0, -34], [0, -104]], links: '0-1 0-2-4 1-3-5 2-3 4-5 4-6 5-7 4-8-5 8-9', big: { 3: [6, 7, 9] }, mastery: [9, 0, -156], doors: [[0, -60], [1, -120], [0, 0]], upright: true },
  stag: { nodes: [[0, 72], [0, 20], [-50, -8], [50, -8], [-98, -40], [98, -40], [-112, -100], [112, -100], [-38, -64], [38, -64], [0, -40]], links: '0-1(2(4(6 1)3)5)7 2-8 3-9 1-10', big: { 3: [6, 7, 10] }, mastery: [10, 0, -92], doors: [[0, -90]], upright: true },
  pairwings: { nodes: [[0, 48], [0, -6], [-54, -34], [54, -34], [-112, -50], [112, -50], [-160, -8], [160, -8], [0, -66], [-60, 20], [60, 20]], links: '0-1-8 1(2(4(6 1)3)5)7 2-9 3-10', big: { 3: [6, 7, 8] }, mastery: [8, 0, -118], doors: [[0, -90]] },
  watcher: { nodes: [[-118, 0], [-62, -48], [0, -66], [62, -48], [118, 0], [-62, 48], [0, 66], [62, 48], [0, 0]], links: '0-1(2(3-4 0-5)6)7-4 6-8', big: { 3: [2, 8, 4] }, mastery: [4, 170, 0], doors: [[0, 0]] },
  worldtree: { nodes: [[0, 72], [0, 18], [-54, -18], [54, -18], [-100, -62], [100, -62], [0, -38], [0, -92], [0, -152], [-54, 104], [54, 104]], links: '0-1(2(4 1)3)5 1-6-7-8 0)9 0(10', big: { 3: [4, 5, 8] }, mastery: [8, 0, -204], doors: [[9, -45], [10, -135]], upright: true },
  idol: { nodes: [[0, 162], [0, 108], [0, 52], [0, -2], [0, -56], [0, -116], [-60, 34], [60, 34], [-62, -74], [62, -74]], links: '0-1-2-3-4-5 6-2-7 8-4-9', big: { 3: [2, 7, 5] }, mastery: [5, 0, -168], doors: [[0, -90]], upright: true },
  crown: { nodes: [[-72, 56], [0, 66], [72, 56], [-86, -32], [86, -32], [-40, 2], [40, 2], [0, -58]], links: '0)1)2 0-3-5-7-6-4-2', big: { 3: [3, 4, 7] }, mastery: [7, 0, -110], doors: [[1, -90]], upright: true },
  sun: { nodes: [[0, 58], [-50, 29], [50, 29], [-50, -29], [50, -29], [0, -58], [-104, -60], [104, -60], [0, -120], [-100, 58], [100, 58]], links: '0(1(3(5 0)2)4)5 3-6 4-7 5-8 1-9 2-10', big: { 3: [6, 7, 8] }, mastery: [8, 0, -172], doors: [[0, -90]], ring: true },
  maze: { nodes: [[0, 0], [54, 0], [108, 0], [108, 54], [54, 54], [108, -54], [54, -54], [0, -54], [0, -112], [166, 0]], links: '0-1-2-3-4 2-5-6-7-8 2-9', big: { 3: [4, 8, 9] }, mastery: [8, 54, -112], doors: [[0, 0]] },
  frost: { nodes: [[0, 102], [0, 52], [0, 0], [-50, -29], [50, -29], [0, -58], [-104, -60], [104, -60], [0, -118], [-56, 32], [56, 32]], links: '0-1-2-3-6 2-4-7 2-5-8 2-9 2-10', big: { 3: [6, 7, 8] }, mastery: [8, 0, -170], doors: [[0, -90]] },
  greatglass: { nodes: [[-66, -96], [66, -96], [-40, -46], [40, -46], [0, 0], [-40, 46], [40, 46], [-66, 96], [66, 96], [0, 106]], links: '0-1 0)2)4)3)1 4)5)7-9-8)6)4', big: { 3: [4, 7, 9] }, mastery: [9, 0, 158], doors: [[0, 30], [1, 150]], upright: true },
  wheel: { nodes: [[0, 92], [72, 57], [90, -20], [40, -83], [-40, -83], [-90, -20], [-72, 57]], links: '0)1)2)3)4)5)6)0', big: { 3: [2, 4, 5] }, mastery: [4, 0, 0], doors: [[0, -90]], ring: true },
});

export type PocketShape = keyof typeof SHAPES;
export type Curve = [number, number, number, number];
export interface PlacedPocket {
  /** nearest the door first; depth 1 is the door */
  nodes: { kind: 's' | 'n' | 'm'; x: number; y: number; depth: number }[];
  /** node indexes, then the link's curve leaving the first */
  links: [number, number, Curve?][];
  /** where each door asked for ended up in `nodes` */
  doors: number[];
}

const BOW: Record<string, number> = { '-': 0, '(': 0.26, ')': -0.26, '[': 0.55, ']': -0.55 };
const WALKS = new Map<string, [number, number, number][]>();
function walks(links: string): [number, number, number][] {
  let out = WALKS.get(links);
  if (!out) {
    out = links.split(' ').flatMap((walk) => {
      const ids = walk.split(/[-()[\]]/).map(Number);
      return (walk.match(/[-()[\]]/g) ?? []).map((ch, i): [number, number, number] => [ids[i], ids[i + 1], BOW[ch]]);
    });
    WALKS.set(links, out);
  }
  return out;
}

/** How deep each of a shape's nodes is from the doors used. */
export function shapeDepths(shape: PocketShape, doors: number[]): number[] {
  const def: ShapeDef = SHAPES[shape];
  const depth: number[] = def.nodes.map(() => Infinity);
  const queue = [...doors];
  for (const d of doors) depth[d] = 1;
  while (queue.length) {
    const cur = queue.shift()!;
    for (const [a, b] of walks(def.links)) {
      const next = a === cur ? b : b === cur ? a : -1;
      if (next >= 0 && depth[next] === Infinity) { depth[next] = depth[cur] + 1; queue.push(next); }
    }
  }
  return depth;
}

/** A pocket on the canvas: the shape's middle at x, y, turned by `deg`, mirrored when flip is -1, joined to the road by `doors`. */
export function placePocket(shape: PocketShape, count: 1 | 2 | 3, x: number, y: number, deg: number, flip: 1 | -1, scale: number, doors: number[]): PlacedPocket {
  const def: ShapeDef = SHAPES[shape];
  const big = def.big[count] ?? [];
  const c = Math.cos((deg * Math.PI) / 180) * scale;
  const s = Math.sin((deg * Math.PI) / 180) * scale;
  const at = (u: number, v: number): [number, number] => [x + u * flip * c - v * s, y + u * flip * s + v * c];
  const depth = shapeDepths(shape, doors);
  const pts = def.nodes.map(([u, v]) => at(u, v));
  const all = def.nodes.map((_, i) => ({ i, kind: (big.includes(i) ? 'n' : 's') as 's' | 'n' | 'm', p: pts[i], depth: depth[i] }));
  if (count === 3 && def.mastery) all.push({ i: -1, kind: 'm', p: at(def.mastery[1], def.mastery[2]), depth: depth[def.mastery[0]] + 1 });
  all.sort((a, b) => a.depth - b.depth);
  const where = new Map(all.map((n, i) => [n.i, i]));
  const links = walks(def.links).map(([a, b, bow]): [number, number, Curve?] => {
    const [p, q] = [pts[a], pts[b]];
    const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
    const [ox, oy] = [dy * bow * flip, -dx * bow * flip];
    return [where.get(a)!, where.get(b)!, bow ? ([p[0] + dx / 3 + ox, p[1] + dy / 3 + oy, p[0] + (dx * 2) / 3 + ox, p[1] + (dy * 2) / 3 + oy].map(Math.round) as Curve) : undefined];
  });
  if (where.has(-1)) links.push([where.get(def.mastery![0])!, where.get(-1)!]);
  return {
    nodes: all.map((n) => ({ kind: n.kind, x: Math.round(n.p[0]), y: Math.round(n.p[1]), depth: n.depth })),
    links,
    doors: doors.map((d) => where.get(d)!),
  };
}

/** How deep a slot's notables may sit: [shallowest, deepest allowed, and how deep the deepest must at least be]. */
export function slotDepths(slot: string): [min: number, max: number, atLeast: number] {
  const n = Number(slot.slice(1));
  if (slot[0] === 'S' || slot[0] === 'G') return [2, 3, 2];
  if (slot[0] === 'D') return [2, 5, 3];
  if (slot[0] === 'O' || slot === 'L4' || slot === 'R4' || (slot[0] === 'H' && n >= 15 && n <= 20)) return [3, 7, 5];
  if (slot[0] === 'H') return n <= 14 ? [2, 4, 2] : [2, 5, 2];
  return [2, 5, 2];
}

const table = (text: string): Record<string, PocketShape> =>
  Object.fromEntries(text.trim().split(/\s+/).map((x) => x.split(':') as [string, PocketShape]));

/** Which picture each pocket is, from what it holds. */
export const POCKET_SHAPES: Record<ClassRegion, Record<string, PocketShape>> = {
  str: table(`
    S1:heart S2:heater S3:dagger S4:hourglass S5:shield S6:claw
    H1:hammer H2:forkbolt H3:castle H4:hand H5:sword H6:horn H7:sceptre H8:axe H9:sandglass H10:bigheart H11:fangs H12:flame H13:crossed H14:wave
    H15:skull H16:sun H17:briar H18:spiral H19:worldtree H20:aegis H21:dagger H22:heater H23:bolt H24:boot
    L1:book L2:notes L3:anvil L4:idol R1:axe R2:shield R3:bone R4:hydra G1:cross G2:chalice G3:arrow G4:flask
    O1:maul O2:crown O3:greatsword O4:keep D1:wheel D2:pyre`),
  duelist: table(`
    S1:heart S2:boot S3:dagger S4:eye S5:crescent S6:hand
    H1:sword H2:shield H3:crossed H4:fangs H5:castle H6:wing H7:banner H8:broadhead H9:boot H10:bigheart H11:forkbolt H12:scales H13:flame H14:pincers
    H15:hydra H16:greataxe H17:aegis H18:dipper H19:scythe H20:watcher H21:bell H22:chalice H23:cross H24:flask
    L1:castle L2:claw L3:horn L4:greatsword R1:broadhead R2:falcon R3:sword R4:volley G1:heater G2:drop G3:hourglass G4:purse
    O1:spire O2:spiral O3:chain O4:greatsword D1:crown D2:wheel`),
  dex: table(`
    S1:boot S2:eye S3:leaf S4:drop S5:bow S6:paw
    H1:quiver H2:crescent H3:bow H4:antlers H5:wing H6:falcon H7:paw H8:vials H9:bigheart H10:snowflake H11:forkbolt H12:broadhead H13:thorn H14:coil
    H15:python H16:maze H17:stag H18:worldtree H19:trident H20:pairwings H21:heart H22:purse H23:stairs H24:leaf
    L1:crossed L2:fangs L3:thorn L4:scythe R1:tree R2:crescent R3:claw R4:volley G1:chalice G2:moon G3:flask G4:boot
    O1:drawnbow O2:spiral O3:dipper O4:longarrow D1:watcher D2:skull`),
  shadow: table(`
    S1:drop S2:moon S3:dagger S4:eye S5:fangs S6:paw
    H1:forkbolt H2:serpent H3:crossed H4:web H5:tree H6:book H7:bone H8:bigheart H9:pincers H10:wave H11:quiver H12:thorn H13:grave H14:falcon
    H15:hydra H16:trident H17:watcher H18:pairwings H19:greatsword H20:maze H21:bolt H22:key H23:bell H24:dagger
    L1:crescent L2:broadhead L3:castle L4:dipper R1:sandglass R2:staff R3:grave R4:python G1:heart G2:heater G3:flask G4:hourglass
    O1:skull O2:scythe O3:spiral O4:alembic D1:wheel D2:crown`),
  int: table(`
    S1:drop S2:heater S3:wand S4:hourglass S5:book S6:crescent
    H1:flame H2:snowflake H3:forkbolt H4:shield H5:wave H6:falcon H7:sceptre H8:staff H9:sandglass H10:vials H11:web H12:serpent H13:notes H14:flame
    H15:spiral H16:maze H17:python H18:greatglass H19:volley H20:frost H21:eye H22:moon H23:cross H24:flask
    L1:fangs L2:web L3:horn L4:skull R1:snowflake R2:totem R3:scales R4:aegis G1:candle G2:drop G3:heart G4:purse
    O1:sun O2:trident O3:dipper O4:greatsword D1:frost D2:wheel`),
  templar: table(`
    S1:heart S2:cross S3:candle S4:chalice S5:shield S6:book
    H1:totem H2:sword H3:wing H4:wave H5:castle H6:sceptre H7:banner H8:flame H9:forkbolt H10:thorn H11:scales H12:bigheart H13:grave H14:notes
    H15:sun H16:aegis H17:pyre H18:pairwings H19:trident H20:spire H21:stairs H22:bell H23:heater H24:hammer
    L1:staff L2:ladder L3:shield L4:worldtree R1:horn R2:hammer R3:thorn R4:maul G1:hourglass G2:eye G3:leaf G4:purse
    O1:idol O2:greatglass O3:longarrow O4:halo D1:crown D2:watcher`),
};
