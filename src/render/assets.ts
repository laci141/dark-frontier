import * as THREE from 'three';

export interface PartData { name: string; parent: string | null; at: [number, number, number]; mirror?: boolean; /** Copies around the vertical axis of the parent. */ ring?: number; reach: number; pos: string; nor: string; uv: string; index: string; count: number; tris: number }
export interface ModelData { sheet: string | null; parts: PartData[]; points: Record<string, [number, number, number]> }
export type ModelName = 'rifle' | 'pistol' | 'cannon' | 'rail' | 'glove' | 'drone' | 'scout' | 'guard' | 'turret' | 'warden' | 'terminal' | 'car' | 'crawler' | 'overseer' | 'generator' | 'bench' | 'stalker' | 'keeper' | 'relay' | 'bow' | 'train';

export const PLANT_FILES = ['beech', 'pine', 'bamboo', 'bush', 'azalea', 'fern', 'pampas', 'grass', 'monstera', 'glowplant'] as const;

const textures = new Map<string, THREE.Texture>();
let models: Record<ModelName, ModelData>;
const url = (name: string) => new URL(`assets/${name}`, document.baseURI).href;

const SHEETS = ['rifle', 'pistol', 'cannon', 'rail', 'glove', 'drone', 'scout', 'guard', 'turret', 'warden', 'terminal', 'car', 'crawler', 'overseer', 'generator', 'bench', 'stalker', 'keeper', 'relay', 'bow', 'train'];
const TILES = ['facade', 'balcony', 'glass', 'panels', 'asphalt', 'concrete', 'deck', 'ground', 'cliff', 'storefront', 'labwall', 'labfloor', 'labceil', 'pipes', 'mosswall', 'forest', 'root', 'bark'];
const ROUGH = ['facade', 'balcony', 'glass', 'panels'];
/** Phones get half-size pictures without relief: about an eighth of the video memory. */
let light = false;

export async function loadAssets(progress: (share: number) => void, lightweight = false) {
  light = lightweight;
  const names = [...TILES, 'ivy', 'skyline', 'range', 'sky', 'bridge', 'slab', 'rubble', 'entrance', 'rack', 'rack-e', 'storm', 'labdoor', 'dish', 'tank', 'jungle', 'dawn', 'metro', 'glasshouse', 'emitter', 'emitter-e', 'lily', ...SHEETS, ...SHEETS.map((n) => `${n}-e`), ...PLANT_FILES, ...PLANT_FILES.map((n) => `${n}-normal`)];
  if (!light) names.push(...TILES.filter((n) => n !== 'cliff').map((n) => `${n}-n`), ...ROUGH.map((n) => `${n}-r`), ...SHEETS.map((n) => `${n}-n`), 'ivy-n', 'bridge-n', 'slab-n', 'rubble-n', 'entrance-n', 'labdoor-n');
  let done = 0;
  const step = () => progress(++done / (names.length + 1));
  const loader = new THREE.TextureLoader();
  await Promise.all([
    ...names.map(async (name) => {
      const t = await loader.loadAsync(url(`${name}.webp`));
      if (light && !/^(sky|storm|dawn|skyline|range|jungle)$/.test(name)) t.image = await half(t.image as HTMLImageElement);
      if (!/-(n|r|normal)$/.test(name)) t.colorSpace = THREE.SRGBColorSpace;
      if (TILES.includes(name.replace(/-[nr]$/, ''))) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (/^(sky|storm|dawn|skyline|range|jungle)$/.test(name)) t.wrapS = THREE.RepeatWrapping;
      t.anisotropy = 8;
      textures.set(name, t);
      step();
    }),
    (async () => {
      const r = await fetch(url('models.json'));
      if (!r.ok) throw new Error(`models.json: ${r.status}`);
      models = await r.json();
      step();
    })(),
  ]);
}

export function texture(name: string): THREE.Texture {
  const t = textures.get(name);
  if (!t) throw new Error(`Texture not loaded: ${name}`);
  return t;
}
export const hasTexture = (name: string) => textures.has(name);
async function half(image: HTMLImageElement): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas');
  c.width = Math.max(1, image.width >> 1); c.height = Math.max(1, image.height >> 1);
  c.getContext('2d')!.drawImage(image, 0, 0, c.width, c.height);
  return c;
}
export const modelData = (name: ModelName) => models[name];

/** Sharper textures cost memory bandwidth; phones get fewer samples. */
export function setSharpness(samples: number) {
  for (const t of textures.values()) if (t.anisotropy !== samples) { t.anisotropy = samples; t.needsUpdate = true; }
}
