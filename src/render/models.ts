import * as THREE from 'three';
import { surface } from './look';
import { hasTexture, modelData, texture, type ModelName, type PartData } from './assets';

const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer;
const cache = new Map<string, THREE.BufferGeometry>();

/** Unpacks one part. `side` -1 gives its mirror image, wound the right way round. */
export function partGeometry(model: ModelName, part: PartData, side = 1): THREE.BufferGeometry {
  const key = `${model}/${part.name}/${side}`;
  const known = cache.get(key);
  if (known) return known;
  const position = Float32Array.from(new Int16Array(bytes(part.pos)), (v) => (v / 32767) * part.reach);
  const normal = Float32Array.from(new Int8Array(bytes(part.nor)), (v) => v / 127);
  const index = new Uint16Array(bytes(part.index));
  if (side < 0) {
    for (let i = 0; i < position.length; i += 3) { position[i] *= -1; normal[i] *= -1; }
    for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bytes(part.uv)), 2, true));
  // Where the two glowing stripes run: side by side along the trunk; limbs, heads and shields have none.
  let low = Infinity, high = -Infinity;
  for (let i = 0; i < position.length; i += 3) { low = Math.min(low, position[i]); high = Math.max(high, position[i]); }
  const half = (high - low) / 2, off = (part.name === (model === 'turret' ? 'head' : 'body') || part.name === 'torso') ? half * 0.42 : -1, stripe = new Float32Array((position.length / 3) * 2);
  for (let i = 0; i < stripe.length / 2; i++) { stripe[i * 2] = position[i * 3] - (low + high) / 2; stripe[i * 2 + 1] = off; }
  g.setAttribute('aStripe', new THREE.BufferAttribute(stripe, 2));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.userData.shared = true;
  cache.set(key, g);
  return g;
}

export function sheetMaterial(sheet: string, options: THREE.MeshStandardMaterialParameters = {}) {
  return surface({
    map: texture(sheet), normalMap: hasTexture(`${sheet}-n`) ? texture(`${sheet}-n`) : null, emissiveMap: texture(`${sheet}-e`), emissive: 0xffffff, emissiveIntensity: 3.2,
    roughness: 0.52, metalness: 0.32, ...options,
  });
}

export interface Rig { root: THREE.Group; nodes: Record<string, THREE.Mesh> }

/** Builds the part tree. Mirrored parts are named with a trailing L or R. */
export function buildRig(name: ModelName, material: THREE.Material): Rig {
  const root = new THREE.Group();
  const nodes: Record<string, THREE.Mesh> = {};
  // Paired parts are authored for one side; whether that is the left one shows in the part nearest the body.
  const authoredLeft: Record<string, boolean> = {};
  for (const part of modelData(name).parts) {
    if (part.ring) {
      for (let i = 0; i < part.ring; i++) {
        const mesh = new THREE.Mesh(partGeometry(name, part), material), up = part.parent ? nodes[part.parent + i] : undefined, a = up ? 0 : ((i + 0.5) / part.ring) * Math.PI * 2;
        // The first copy points forward; the others are turned round the parent's axis.
        mesh.position.set(part.at[0] * Math.cos(a) + part.at[2] * Math.sin(a), part.at[1], part.at[2] * Math.cos(a) - part.at[0] * Math.sin(a));
        mesh.rotation.set(0, a, 0, 'YXZ'); mesh.castShadow = true;
        (up ?? nodes[part.parent ?? ''] ?? root).add(mesh);
        nodes[part.name + i] = mesh;
      }
      continue;
    }
    if (part.mirror) authoredLeft[part.name] = authoredLeft[part.parent ?? ''] ?? part.at[0] < 0;
    for (const side of part.mirror ? [1, -1] : [1]) {
      const mesh = new THREE.Mesh(partGeometry(name, part, side), material);
      mesh.position.set(part.at[0] * side, part.at[1], part.at[2]);
      mesh.castShadow = true;
      const suffix = part.mirror ? ((side > 0) === authoredLeft[part.name] ? 'L' : 'R') : '';
      const parent = part.parent ? nodes[part.parent + suffix] ?? nodes[part.parent] : undefined;
      (parent ?? root).add(mesh);
      nodes[part.name + suffix] = mesh;
    }
  }
  return { root, nodes };
}
