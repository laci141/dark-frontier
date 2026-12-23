// Plants from photographs: a star of crossed cards sharing one picture, plus level cards showing the
// crown from above. Cards seen edge-on are left out, so no angle gives the trick away.
import * as THREE from 'three';
import { lerp, type Rng } from '../core/math';
import { texture, type PLANT_FILES } from './assets';
import { mood, shared } from './look';

export type PlantName = (typeof PLANT_FILES)[number];
export const PLANTS: Record<PlantName, { height: number; tint: number }> = {
  beech: { height: 11, tint: 0.3 }, pine: { height: 9, tint: 0.25 }, bamboo: { height: 8, tint: 0.2 },
  bush: { height: 1.9, tint: 0.3 }, azalea: { height: 1.05, tint: 0.25 }, fern: { height: 0.95, tint: 0.3 }, pampas: { height: 2.1, tint: 0.2 }, grass: { height: 0.5, tint: 0.35 },
  monstera: { height: 1.9, tint: 0.25 }, glowplant: { height: 0.95, tint: 0.2 },
};
const FULL = 256; // square at the lower right of every plant picture

interface Item { x: number; y: number; z: number; scale: number; turn: number; color: [number, number, number]; sky: number }

function star(height: number, image: { width: number; height: number }) {
  const tree = height > 4, low = height < 0.8;
  const CANOPY = Math.round(FULL * (image.width < 600 ? 0.5 : 1));
  const share = (image.width - CANOPY) / image.width, half = (height * (image.width - CANOPY)) / image.height / 2;
  const pos: number[] = [], nor: number[] = [], right: number[] = [], up: number[] = [], uv: number[] = [], idx: number[] = [];
  const card = (c: number[], r: number[], u: number[], w: number, h: number, box: number[]) => {
    const at = pos.length / 3;
    const n = [r[1] * u[2] - r[2] * u[1], r[2] * u[0] - r[0] * u[2], r[0] * u[1] - r[1] * u[0]];
    for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      for (let k = 0; k < 3; k++) pos.push(c[k] + r[k] * a * w + u[k] * b * h);
      nor.push(...n); right.push(...r); up.push(...u);
      uv.push(lerp(box[0], box[2], (a + 1) / 2), lerp(box[1], box[3], b));
    }
    idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
  };
  const cards = tree ? 4 : low ? 2 : 3;
  for (let i = 0; i < cards; i++) {
    const a = (i / cards) * Math.PI;
    card([0, 0, 0], [Math.cos(a), 0, Math.sin(a)], [0, 1, 0], half, height, [0.002, 0, share - 0.002, 1]);
  }
  const box = [share + 0.004, 0, 1, CANOPY / image.height - 0.002];
  for (const [y, k] of tree ? [[0.3, 0.95], [0.52, 0.72], [0.74, 0.42]] : [[0.62, 0.85]]) {
    const w = half * k;
    card([0, height * y, w], [1, 0, 0], [0, 0, -1], w, w * 2, box);
  }
  const g = new THREE.BufferGeometry();
  const set = (name: string, a: number[], n: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
  set('position', pos, 3); set('normal', nor, 3); set('aRight', right, 3); set('aUp', up, 3); set('uv', uv, 2);
  g.setIndex(idx);
  return g;
}

function material(name: PlantName, height: number) {
  const map = texture(name);
  const { width, height: h } = map.image as { width: number; height: number };
  const m = new THREE.MeshLambertMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide, color: new THREE.Color(0.8, 0.76, 0.72) });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: shared.uTime, uLamp: shared.uLamp, uNormals: { value: texture(`${name}-normal`) }, uPicture: { value: new THREE.Vector2(width, h) }, uTall: { value: height } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aRight, aUp; attribute float aSky; uniform float uTall, uTime; varying vec3 vN, vR, vU, vAt; varying float vSky;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float bend = position.y / uTall; bend *= bend * (uTall * .012 + .02);
        transformed.x += bend * sin(uTime * 1.1 + instanceMatrix[3].x * .7);
        transformed.z += bend * sin(uTime * .83 + instanceMatrix[3].z * .7);
        mat3 turn = mat3(instanceMatrix); vSky = aSky;
        vN = normalize(turn * normal); vR = normalize(turn * aRight); vU = normalize(turn * aUp); vAt = (instanceMatrix * vec4(transformed, 1.)).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uNormals; uniform vec3 uLamp; uniform vec2 uPicture; varying vec3 vN, vR, vU, vAt; varying float vSky;')
      .replace('#include <map_fragment>', `
        vec3 eye = cameraPosition - vAt; float facing = dot(normalize(eye), vN);
        float grain = fract(52.98 * fract(dot(floor(gl_FragCoord.xy), vec2(.0671, .00584))));
        if (abs(facing) < .16 + grain * .16) discard;
        vec4 leaf = texture2D(map, vMapUv);
        vec2 st = fwidth(vMapUv) * uPicture; // lift alpha in small mipmaps, or distant plants go bald
        leaf.a *= 1. + .28 * max(0., log2(max(max(st.x, st.y), 1e-4)));
        diffuseColor *= leaf;`)
      .replace('#include <emissivemap_fragment>', name === 'glowplant' ? 'totalEmissiveRadiance += leaf.rgb * smoothstep(.16, .4, min(leaf.g, leaf.b) - leaf.r) * (2.4 + .5 * sin(vAt.x * 3. + vAt.y * 5.));' : '')
      .replace('#include <normal_fragment_begin>', `
        float faceDirection = 1.; vec3 relief = texture2D(uNormals, vMapUv).xyz * 2. - 1.;
        vec3 world = relief.x * vR + relief.y * vU + relief.z * vN * sign(facing);
        if (abs(vN.y) < .5) {
          vec3 toEye = normalize(vec3(eye.x, 0., eye.z) + 1e-4); vec3 across = vec3(toEye.z, 0., -toEye.x);
          world = relief.x * sign(dot(vR, across)) * across + vec3(0., relief.y, 0.) + relief.z * toEye;
        }
        vec3 normal = normalize((viewMatrix * vec4(world, 0.)).xyz); vec3 nonPerturbedNormal = normal;`)
      // Leaves let the low sun through: add a share of the light that hits them from behind.
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          float through = max(dot(normalize(-eye), directionalLights[0].direction * mat3(viewMatrix)), 0.);
          float open = 1.;
          #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
            DirectionalLightShadow leafShadow = directionalLightShadows[0];
            open = receiveShadow ? getShadow(directionalShadowMap[0], leafShadow.shadowMapSize, leafShadow.shadowIntensity, leafShadow.shadowBias, leafShadow.shadowRadius, vDirectionalShadowCoord[0]) : 1.;
          #endif
          reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * (.03 + .17 * through * through) * vSky * open;
        #endif
        reflectedLight.indirectDiffuse *= vSky; reflectedLight.indirectDiffuse += diffuseColor.rgb * uLamp * (1. - vSky) * 2.4;`);
  };
  m.customProgramCacheKey = () => `plant-${name === 'glowplant'}-${mood.name}`;
  return m;
}

/** Collects plants while the level is laid out, then draws each kind with one call per stretch. */
export class Garden {
  private items = new Map<PlantName, Item[]>();
  constructor(private rng: Rng, private amount: number) {}

  add(name: PlantName, x: number, z: number, scale = 1, y = 0, sky = 1, always = false) {
    if (!always && this.rng() > this.amount) return;
    // Above 1 some plants get a neighbour.
    if (!always && PLANTS[name].height < 3 && this.rng() < this.amount - 1) this.add(name, x + (this.rng() - 0.5) * 1.6, z + (this.rng() - 0.5) * 1.6, scale * 0.85, y, sky, true);
    const list = this.items.get(name) ?? [];
    const { tint, height } = PLANTS[name];
    const t = 1 - tint / 2 + this.rng() * tint, s = scale * lerp(0.75, 1.2, this.rng());
    list.push({ x, y: y - 0.03 * height * s, z, scale: s, turn: this.rng() * 6.3, color: [t * (0.94 + this.rng() * 0.12), t, t * (0.86 + this.rng() * 0.14)], sky });
    this.items.set(name, list);
  }

  build(group: THREE.Group) {
    const o = new THREE.Object3D(), c = new THREE.Color();
    for (const [name, all] of this.items) {
      const { height } = PLANTS[name];
      const base = star(height, texture(name).image as { width: number; height: number });
      const mat = material(name, height);
      const stretches = new Map<number, Item[]>();
      for (const i of all) { const k = Math.floor(i.z / 70); stretches.set(k, [...(stretches.get(k) ?? []), i]); }
      for (const list of stretches.values()) {
        const g = base.clone();
        g.setAttribute('aSky', new THREE.InstancedBufferAttribute(Float32Array.from(list, (i) => i.sky), 1));
        const mesh = new THREE.InstancedMesh(g, mat, list.length);
        list.forEach((i, n) => {
          o.position.set(i.x, i.y, i.z); o.rotation.y = i.turn; o.scale.setScalar(i.scale); o.updateMatrix();
          mesh.setMatrixAt(n, o.matrix); mesh.setColorAt(n, c.setRGB(...i.color));
        });
        mesh.computeBoundingSphere();
        mesh.castShadow = height > 1.5;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
    }
  }
}
