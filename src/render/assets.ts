import * as THREE from 'three';

export interface PartData { name: string; parent: string | null; at: [number, number, number]; mirror?: boolean; /** Copies around the vertical axis of the parent. */ ring?: number; reach: number; pos: string; nor: string; uv: string; index: string; count: number; tris: number }
export interface ModelData { sheet: string | null; parts: PartData[]; points: Record<string, [number, number, number]> }
export type ModelName = 'rifle' | 'pistol' | 'cannon' | 'rail' | 'glove' | 'drone' | 'scout' | 'guard' | 'turret' | 'warden' | 'terminal' | 'car' | 'crawler' | 'overseer' | 'generator' | 'bench' | 'stalker' | 'keeper' | 'relay' | 'bow' | 'train' | 'mite' | 'welder' | 'custodian' | 'valve' | 'desk' | 'paladin' | 'halo' | 'horizon' | 'altar' | 'anchor' | 'turbine' | 'prism' | 'truck' | 'forklift' | 'wreck' | 'barrier' | 'supply';

export const PLANT_FILES = ['beech', 'pine', 'bamboo', 'bush', 'azalea', 'fern', 'pampas', 'grass', 'monstera', 'glowplant'] as const;

const textures = new Map<string, THREE.Texture>();
const models = {} as Record<ModelName, ModelData>;
/** The build number keeps browsers from mixing old and new files. It is empty where the host refuses questions in addresses. */
declare const __BUILD__: string;
export const assetUrl = (name: string) => new URL(`assets/${name}${__BUILD__ ? `?v=${__BUILD__}` : ''}`, document.baseURI).href;

const TILES = ['facade', 'balcony', 'glass', 'panels', 'asphalt', 'concrete', 'deck', 'ground', 'cliff', 'storefront', 'labwall', 'labfloor', 'labceil', 'pipes', 'mosswall', 'forest', 'root', 'bark', 'tiles', 'tunnelwall', 'gravel', 'terrazzo', 'dots', 'reactorwall', 'rooftop', 'plaza', 'stonewall', 'tower'];
const ROUGH = ['facade', 'balcony', 'glass', 'panels'];
/** Cut-out pictures that come with a relief. */
const RELIEF = ['ivy', 'bridge', 'slab', 'rubble', 'entrance', 'labdoor', 'blastdoor', 'gate', 'gateframe', 'container'];

interface Pack { sheets: ModelName[]; tiles: string[]; cards: string[]; plants: Array<(typeof PLANT_FILES)[number]> }
/** Used by every mission. */
const BASE: Pack = {
  sheets: ['rifle', 'pistol', 'cannon', 'rail', 'glove', 'drone', 'scout', 'guard', 'turret', 'terminal', 'car', 'barrier', 'supply'],
  tiles: ['balcony', 'glass', 'panels', 'asphalt', 'concrete', 'deck', 'ground', 'cliff'],
  cards: ['entrance', 'ivy', 'rubble', 'container'],
  plants: ['pine', 'bush', 'azalea', 'fern', 'pampas', 'grass'],
};
const pack = (own: Pack): Pack => ({ sheets: [...BASE.sheets, ...own.sheets], tiles: [...BASE.tiles, ...own.tiles], cards: [...BASE.cards, ...own.cards], plants: [...BASE.plants, ...own.plants] });
/** What each mission shows. `texture()` warns in the console when a name is missing here. */
const PACKS: Pack[] = [
  pack({ sheets: ['warden', 'truck', 'wreck'], tiles: ['facade', 'storefront'],
    cards: ['bridge', 'sky', 'skyline', 'slab'], plants: ['beech', 'bamboo'] }),
  pack({ sheets: ['crawler', 'overseer', 'generator', 'bench', 'truck', 'forklift'], tiles: ['labwall', 'labfloor', 'labceil', 'pipes'],
    cards: ['dish', 'labdoor', 'rack', 'rack-e', 'range', 'storm', 'tank'], plants: [] }),
  pack({ sheets: ['wreck', 'crawler', 'stalker', 'keeper', 'relay', 'bow', 'train'], tiles: ['facade', 'storefront', 'mosswall', 'forest', 'root', 'bark'],
    cards: ['dawn', 'emitter', 'emitter-e', 'glasshouse', 'jungle', 'lily', 'metro', 'slab'], plants: ['beech', 'bamboo', 'monstera', 'glowplant'] }),
  // All below ground, so most of what the others share is not needed.
  { sheets: ['rifle', 'pistol', 'cannon', 'rail', 'bow', 'glove', 'drone', 'scout', 'guard', 'turret', 'terminal', 'barrier', 'supply', 'mite', 'welder', 'custodian', 'valve', 'desk', 'train'], tiles: ['panels', 'concrete', 'cliff', 'tiles', 'tunnelwall', 'gravel', 'terrazzo', 'dots', 'reactorwall'],
    cards: ['entrance', 'blastdoor', 'container', 'liftwall', 'core', 'rubble', 'range', 'storm'], plants: ['fern', 'grass'] },
  { sheets: ['rifle', 'pistol', 'cannon', 'rail', 'bow', 'glove', 'drone', 'scout', 'guard', 'turret', 'terminal', 'car', 'barrier', 'supply', 'wreck', 'paladin', 'halo', 'horizon', 'altar', 'anchor', 'turbine', 'prism'], tiles: ['balcony', 'glass', 'panels', 'concrete', 'cliff', 'rooftop', 'plaza', 'stonewall', 'tower', 'labfloor', 'storefront'],
    cards: ['people', 'gate', 'gateframe', 'pad', 'pad-e', 'labdoor', 'ivy', 'rubble', 'sunrise', 'skyrise', 'slab'], plants: ['beech', 'azalea', 'fern', 'grass'] },
];
/** Phones get half-size pictures without relief: about an eighth of the video memory. */
let light = false;

/** Names asked for so far; the end-to-end test compares them with the packs. */
export const touched = new Set<string>();
const WIDE = /^(sky|storm|dawn|skyline|range|jungle|sunrise|skyrise)$/;
const loader = new THREE.TextureLoader();
let sharp = 8;

async function loadTexture(name: string) {
  const t = await loader.loadAsync(assetUrl(`${name}.webp`));
  if (light && !WIDE.test(name)) t.image = await half(t.image as HTMLImageElement);
  dress(name, t); textures.set(name, t);
}
function dress(name: string, t: THREE.Texture) {
  if (!/-(n|r|normal)$/.test(name)) t.colorSpace = THREE.SRGBColorSpace;
  if (TILES.includes(name.replace(/-[nr]$/, ''))) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (WIDE.test(name)) t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = sharp;
}

/** Every file a mission needs, without those of the level of detail that is switched off. */
export function packFiles(mission: number, lightweight = light) {
  const { sheets, tiles, cards, plants } = PACKS[mission - 1], pictures: string[] = [];
  const add = (name: string, relief = true) => { pictures.push(name); if (relief && !lightweight) pictures.push(`${name}-n`); };
  for (const s of sheets) { add(s); if (s !== 'car') pictures.push(`${s}-e`); }
  for (const t of tiles) { add(t, !/^(cliff|forest)$/.test(t)); if (!lightweight && ROUGH.includes(t)) pictures.push(`${t}-r`); }
  for (const c of cards) add(c, RELIEF.includes(c));
  for (const p of plants) pictures.push(p, `${p}-normal`);
  return { pictures, sheets };
}

const running = new Map<number, { done: Promise<void>; share: number; listeners: Set<(share: number) => void> }>();
/** Loads what a mission needs and is not there yet. Calls for the same mission share one download. */
export function loadPack(mission: number, progress: (share: number) => void = () => {}, lightweight = light): Promise<void> {
  light = lightweight;
  const known = running.get(mission);
  if (known) { known.listeners.add(progress); progress(known.share); return known.done; }
  const { pictures, sheets } = packFiles(mission), jobs = [
    ...sheets.filter((n) => !models[n]).map((n) => async () => {
      const r = await fetch(assetUrl(`model-${n}.json`));
      if (!r.ok) throw new Error(`model-${n}.json: ${r.status}`);
      models[n] = await r.json();
    }),
    ...pictures.filter((n) => !textures.has(n)).map((n) => () => loadTexture(n)),
  ];
  let done = 0;
  const entry = { share: 0, listeners: new Set([progress]), done: Promise.resolve() };
  entry.done = Promise.all(jobs.map(async (job) => { await job(); entry.share = ++done / jobs.length; for (const l of entry.listeners) l(entry.share); })).then(() => {}).finally(() => running.delete(mission));
  running.set(mission, entry);
  return entry.done;
}
export const packReady = (mission: number) => { const { pictures, sheets } = packFiles(mission); return sheets.every((n) => models[n]) && pictures.every((n) => textures.has(n)); };

/** Frees the graphics memory of everything other missions use. The pictures stay in memory and come back on their own. */
export function keepOnly(mission: number) {
  const mine = new Set(packFiles(mission).pictures);
  for (const [name, t] of textures) if (!mine.has(name)) t.dispose();
}

export function texture(name: string): THREE.Texture {
  touched.add(name);
  const t = textures.get(name);
  if (t) return t;
  // Should not happen: the pack list is incomplete. A grey picture fills in until the real one has arrived.
  console.warn(`Not in the pack: ${name}`);
  const c = document.createElement('canvas'); c.width = c.height = 4;
  const spare = new THREE.CanvasTexture(c) as THREE.Texture; c.getContext('2d')!.fillStyle = '#777'; c.getContext('2d')!.fillRect(0, 0, 4, 4);
  dress(name, spare); textures.set(name, spare);
  loader.loadAsync(assetUrl(`${name}.webp`)).then((r) => { spare.dispose(); spare.image = r.image; spare.needsUpdate = true; }).catch(() => {});
  return spare;
}
export const hasTexture = (name: string) => { if (textures.has(name)) touched.add(name); return textures.has(name); };
async function half(image: HTMLImageElement): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas');
  c.width = Math.max(1, image.width >> 1); c.height = Math.max(1, image.height >> 1);
  c.getContext('2d')!.drawImage(image, 0, 0, c.width, c.height);
  return c;
}
export const modelData = (name: ModelName) => models[name];

/** Sharper textures cost memory bandwidth; phones get fewer samples. */
export function setSharpness(samples: number) {
  sharp = samples;
  for (const t of textures.values()) if (t.anisotropy !== samples) { t.anisotropy = samples; t.needsUpdate = true; }
}
