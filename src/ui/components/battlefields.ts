import type { ZoneTerrain } from '../../data/zones';

// Ground color and emissive light, in RGB.
export const lighting = {
  shore: [[171,125,84],[43,30,14]], brine: [[64,75,79],[0,78,81]],
  ash: [[83,66,59],[120,42,6]], fen: [[66,83,64],[40,55,12]],
  vault: [[75,72,76],[88,51,12]], storm: [[97,97,95],[17,42,68]],
  road: [[139,105,69],[56,33,13]], harvest: [[116,99,57],[68,45,9]],
  city: [[111,92,76],[80,50,18]], kiln: [[86,62,55],[153,49,6]],
  chapel: [[96,90,79],[102,66,18]], frost: [[138,159,176],[31,50,75]],
  ice: [[89,124,150],[15,74,98]], lab: [[62,80,88],[4,99,120]],
  canal: [[73,85,82],[4,81,71]], blight: [[72,79,59],[57,88,18]],
  royal: [[76,68,75],[98,55,16]], seal: [[66,58,85],[95,26,141]],
} as const;
export type Light = keyof typeof lighting;

// Each area chooses a generator and a lighting palette. The seed is local to the view.
export const layouts = ['beach','cavern','grove','fen','crypt','canal','road','flats','farm','street',
  'pass','kiln','chapel','stair','glacier','laboratory','rift'] as const;
export type Layout = typeof layouts[number];
export type Scene = readonly [Layout, Light, motif?: 'seal' | 'crossing' | 'inlet' | 'cascade' | 'flooded' | 'aisle' | 'warehouse' | 'tide'];
export const battlefields: Record<string, Scene> = {
  mudflats:['beach','shore'], brinecaves:['cavern','brine'], ashwood:['grove','ash'],
  blackreed:['fen','fen'], crypt:['crypt','brine','tide'], shipgrave:['beach','shore','inlet'],
  stormcliffs:['beach','storm'], sanctum:['canal','brine','warehouse'],

  cinderroad:['road','ash'], saltflats:['flats','shore'], tithefields:['farm','harvest'],
  fortobedience:['street','city'], blackgrass:['grove','ash'], bannerfield:['farm','harvest'],
  assizes:['street','city'], caravan:['road','road'],

  kurgans:['flats','road'], lowercity:['street','city'], dryaqueduct:['fen','fen','flooded'],
  plateau:['pass','storm'], wreckline:['canal','city'], cinderkey:['kiln','kiln'],
  pyretemple:['kiln','kiln','cascade'], burningthrone:['street','kiln'],

  pilgrimgate:['chapel','chapel'], almsquarter:['street','chapel'], scourgeyard:['crypt','vault'],
  reliquary:['crypt','vault'], bellfoundry:['kiln','kiln','crossing'], inquisition:['chapel','royal'],
  penitentstair:['stair','chapel'], choirloft:['chapel','chapel','aisle'],
  saintswalk:['chapel','blight'], highaltar:['chapel','blight','aisle'],

  hollowpass:['pass','frost'], screefields:['pass','ice'], howlingfells:['pass','frost'],
  glasslake:['glacier','ice'], bonequarry:['cavern','frost'], icevault:['glacier','ice'],
  mammothroad:['pass','frost'], hangingglacier:['glacier','ice'],
  steading:['laboratory','lab','cascade'], longhall:['laboratory','lab','crossing'], kingsstair:['stair','ice'],
  giantsthrone:['laboratory','lab'],

  blackharbor:['canal','canal'], squallbanks:['canal','storm'], lampgulf:['canal','canal'],
  drownedfleet:['beach','storm','inlet'], brimstone:['kiln','kiln','cascade'], hollowreef:['canal','canal'],
  thunderhead:['stair','storm'], leviathanrib:['grove','blight'], blackcurrent:['canal','canal'],
  voicetrench:['chapel','royal'], lightless:['laboratory','blight','crossing'], maelstrom:['rift','brine'],

  exilesgate:['stair','vault'], kingsroad:['street','royal'], kingsmint:['kiln','kiln','crossing'],
  hanginggardens:['grove','blight'], burnedarchive:['crypt','ash'], longfracture:['rift','seal'],
  driftingquarter:['street','vault'], kingsreach:['chapel','royal'], sunderedhall:['rift','seal','aisle'],
  hallofcrowns:['crypt','royal'], ninthstair:['stair','seal'], shatteredthrone:['rift','seal','seal'],
};

export function battlefield(id:string, terrain?:ZoneTerrain): Scene {
  const area = id.replace(/^map_(?:doomed_)?(.+)_t\d+$/, '$1');
  const defaults: Record<ZoneTerrain,string> = {
    coast:'mudflats', cave:'brinecaves', forest:'leviathanrib', marsh:'blackreed', plains:'bannerfield',
    town:'lowercity', ruins:'sanctum', mountains:'hollowpass', workshop:'cinderkey', underworks:'crypt',
  };
  return battlefields[area] ?? battlefields[defaults[terrain ?? 'underworks']];
}
