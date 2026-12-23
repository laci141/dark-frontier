// Map of Mission 5, the central energy station. Forward is -z.
//    plaza      z   14 .. -50      forecourt with the locked gate
//    hall       z  -50 .. -118     turbines, current barriers, the circuit wall
//    lift       z -118 .. -128
//    roofs      z -128 .. -222     islands above the clouds, launch pads, one bridge
//    crown      z -238 .. -286     top platform, the last fight
import * as THREE from 'three';
import { CYAN, FOG_COLOR, FOG_SUN, GOLD, NOISE_GLSL, ORANGE, SUN_DIR, look, shared } from '../render/look';
import type { Colliders } from './collision';
import { Level, type Detail, type Door } from './level';
import type { Place } from './place';

type V = [number, number, number];
type Rect = [number, number, number, number];
/** x0, z0, x1, z1 of everything one can stand on. */
const PLAZA: Rect = [-26, -50.5, 26, 16], HALL: Rect = [-22, -118.5, 22, -50.5], LIFT: Rect = [8, -128, 16, -118];
const ROOFS: Rect[] = [[-20, -152, 20, -128], [-34, -188, -10, -164], [10, -188, 34, -164], [-10, -177.2, 10, -174.8], [-9, -222, 9, -204]];
const CROWN: Rect[] = [[-20, -286, 20, -238], [-26, -280, 26, -244]];
export const PLACES5 = {
  start: { x: 0, z: 10 }, wall: { x: 0, y: 3, z: -117.6, size: 1.7 }, barriers: [-66, -80, -94],
  button: { x: 15.2, z: -123.4 },
  /** Launch pads: from, to; `locked` ones wait for both anchors. */
  pads: [
    { x: -8, z: -149, tx: -20, tz: -168.6 }, { x: 8, z: -149, tx: 20, tz: -168.6 }, { x: -31, z: -166.6, tx: -6, tz: -145 }, { x: 31, z: -166.6, tx: 6, tz: -145 },
    { x: -13, z: -185.4, tx: -3, tz: -208, locked: true }, { x: 13, z: -185.4, tx: 3, tz: -208, locked: true }, { x: 0, z: -219.6, tx: 0, tz: -242, locked: true },
  ] as Array<{ x: number; z: number; tx: number; tz: number; locked?: boolean }>,
  anchors: [{ x: -24, z: -181 }, { x: 24, z: -181 }], heart: { x: 0, z: -262 },
  prisms: [{ x: -12, z: -251 }, { x: 12, z: -251 }, { x: -12, z: -273 }, { x: 12, z: -273 }], altar: { x: 0, z: -282.4 },
  logs: [{ x: -17.4, y: 0.98, z: -20 }, { x: 18.6, y: 0.93, z: -110 }, { x: -31.4, y: 0.93, z: -185.6 }, { x: 6.6, y: 0.93, z: -206.4 }],
  supplies: [{ x: 22, y: 0, z: -44 }, { x: -19.6, y: 0, z: -114.6 }, { x: 10, y: 0, z: -130.4 }, { x: -12.4, y: 0, z: -166.4 }, { x: 31.6, y: 0, z: -185.8 }, { x: -6.6, y: 0, z: -206.6 }, { x: 17.6, y: 0, z: -240.4 }],
};
export interface Summit extends Place { doors: { gate: Door; lift: Door; roof: Door } }

const rgb = (c: THREE.Color | THREE.Vector3) => (c instanceof THREE.Color ? [c.r, c.g, c.b] : c.toArray()).map((n) => n.toFixed(4)).join(',');
/** Slowly drifting clouds far below, lit by the low sun. */
function cloudSea() {
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1500, 1500, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime }, fog: false,
    vertexShader: 'varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vP; uniform float uTime; ${NOISE_GLSL}
      float cloud(vec2 p){ return ${look.cheap ? 'fbm(p)' : 'fbm(p + fbm(p * 1.7 + 4.) * .9) * .75 + fbm(p * 3.1 + 9.) * .25'}; }
      void main(){
        vec3 d = vP - cameraPosition; float l = length(d); d /= l; vec3 sun = vec3(${rgb(SUN_DIR)}); float s = max(dot(d, sun), 0.);
        vec2 p = vP.xz * .021 + vec2(uTime * .006, uTime * .011), q = normalize(sun.xz) * .16;
        // Brighter where the cloud rises towards the sun.
        float h = cloud(p), slope = h - cloud(p + q), k = clamp(.5 + slope * 3.4, 0., 1.);
        vec3 c = mix(vec3(.2, .235, .34), vec3(1.05, .74, .52), k * smoothstep(.25, .7, h)) + vec3(.9, .5, .24) * pow(s, 9.) * .5;
        c *= .72 + .5 * h;
        vec3 haze = vec3(${rgb(FOG_COLOR)}) + vec3(${rgb(FOG_SUN)}) * (.16 * s * s + .55 * pow(s, 12.));
        gl_FragColor = vec4(mix(c, haze, smoothstep(60., 620., l)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sea.position.set(0, -15, -200); sea.frustumCulled = false; sea.renderOrder = 9;
  return sea;
}

export function buildHorizon(detail: Detail, solid: Colliders): Summit {
  const L = new Level(5519, detail, solid), B = L.batch, G = L.garden, S = L.solid, rng = L.rng, P = PLACES5;
  solid.land = [PLAZA, HALL, LIFT, ...ROOFS, ...CROWN];
  const white: V = [0.98, 0.96, 0.92], grey: V = [0.62, 0.62, 0.62], dark: V = [0.4, 0.42, 0.46], gold = 'glowGold';
  const within = ([a, b, c, d]: Rect, x: number, z: number, m = 0.4) => x > a - m && x < c + m && z > b - m && z < d + m;
  const sky = (x: number, y: number, z: number) => {
    if (within(LIFT, x, z) && y < 6) return 0.06 + 0.3 * Math.exp(-(z + 128) / 3);
    if (within(HALL, x, z, 0) && y < 15) return 0.07 + 0.5 * Math.exp(-(-50 - z) / 7) + 0.16 * Math.max(0, 1 - Math.abs(x) / 9);
    return 1;
  };
  B.sky = sky;
  const tube = (x: number, y: number, z: number, sx: number, sz: number, power: number, range: number, c = new THREE.Color(1, 0.94, 0.84)) => { B.box('glowWhite', x, y, z, sx, 0.08, sz); B.lamp(x, y - 0.4, z, c, power, range); };

  // ---- plaza ---------------------------------------------------------------------------------------
  B.quad('plaza', [-26, 0, 16], [26, 0, 16], [26, 0, -50.5], [-26, 0, -50.5], [0, 0, 5.8, 7.4], [0.9, 0.9, 0.9], 3);
  const facade = (x0: number, z0: number, x1: number, z1: number, h: number) => {
    const w = Math.max(1, x1 - x0), d = Math.max(1, z1 - z0); B.box('stonewall', (x0 + x1) / 2, h / 2, (z0 + z1) / 2, w, h, d, { tile: 11, color: white, cuts: 4, skip: 'y' }); S.add((x0 + x1) / 2, h / 2, (z0 + z1) / 2, w, h, d);
    B.box('concrete', (x0 + x1) / 2, h + 0.3, (z0 + z1) / 2, w + 0.8, 0.6, d + 0.8, { tile: 5, color: grey });
  };
  facade(-30, -50.5, -26, 16, 11); facade(26, -50.5, 30, 16, 11); facade(-30, 16, 30, 20, 13);
  for (const s of [-1, 1]) for (let z = 8; z > -48; z -= 9) {
    L.block('concrete', s * 24.6, 5.4, z, 1.5, 10.8, 1.5, { color: white, tile: 4, bevel: 0.14, cuts: 3 }); B.box(gold, s * 23.82, 5, z, 0.05, 7.6, 0.14); B.lamp(s * 22.8, 4.4, z, GOLD, 1.8, 8);
    if (rng() < 0.6) L.ivy(s * 26, 10.8, z - 4.4, s > 0 ? -Math.PI / 2 : Math.PI / 2, 6);
  }
  L.building({ x: -46, z: -6, w: 26, d: 30, floors: 19, seed: 611, ruin: 0.3, skin: 'glass', faces: 'XzZ' }); L.building({ x: 46, z: -30, w: 26, d: 30, floors: 24, seed: 612, ruin: 0.2, skin: 'glass', faces: 'xzZ' }); L.building({ x: 0, z: 42, w: 44, d: 26, floors: 15, seed: 613, ruin: 0.5, skin: 'balcony', faces: 'z' });
  // Basins with the last plants, benches and a stopped convoy as cover.
  for (const [x, z, w, d] of [[-10, -6, 6, 2.2], [10, -6, 6, 2.2], [-10, -34, 6, 2.2], [10, -34, 6, 2.2], [0, -20, 5, 5]]) {
    L.block('concrete', x, 0.55, z, w, 1.1, d, { color: white, bevel: 0.08, tile: 4 });
    for (let i = 0; i < w * d * 0.8; i++) { const k = rng(); G.add(k < 0.5 ? 'fern' : k < 0.8 ? 'azalea' : 'grass', x + (rng() - 0.5) * (w - 0.6), z + (rng() - 0.5) * (d - 0.6), 0.85, 1.08, 1, true); }
  }
  for (const [x, z] of [[-18, -12], [18, -28], [-18, -40]]) { G.add('beech', x, z, 0.8, 0, 1, true); S.add(x, 2, z, 0.6, 4, 0.6); }
  L.car(-16, 3, 0.4, 0xe6e2d8); L.car(15.4, -14, 2.8, 0xd8d6d0); L.car(17, -40, 1.7, 0x9aa4ac); L.crate(-17.4, -20, 0.98, 0.2); L.crate(-5.4, -44, 1.2, 0.4); L.crate(6, -45, 1.2, 0.1); L.barrier(3.4, -12.4, 0.1); L.barrier(-4, -28, -0.2);
  L.rubble(-21, -30, 2, 1); L.rubble(21, -3, 2.2, 1.1);
  // Front of the station.
  for (const [a, b] of [[-26, -2.6], [2.6, 26]]) { B.box('stonewall', (a + b) / 2, 8, -51, b - a, 16, 1, { tile: 11, color: white, cuts: 4, skip: 'y' }); S.add((a + b) / 2, 8, -51, b - a, 16, 1); }
  B.box('stonewall', 0, 12.3, -51, 5.2, 7.4, 1, { tile: 11, color: white, cuts: 3 }); S.add(0, 12.3, -51, 5.2, 7.4, 1);
  B.quad('gateframe', [-4.9, -0.62, -50.36], [4.9, -0.62, -50.36], [4.9, 10.34, -50.36], [-4.9, 10.34, -50.36], [0, 0, 1, 1], [1, 1, 1], 2); B.box('concrete', 0, 16.4, -51, 53, 0.8, 2, { color: grey, tile: 5 });
  for (const x of [-20, -14, -8, 8, 14, 20]) B.box(gold, x, 8, -50.44, 0.2, 14, 0.06); L.sign(0, 12.2, -50.4, 6.4, 1, { lines: ['Central energy station'], back: '#201a10', ink: '#ffe9b8', glow: 0.9 });
  B.lamp(0, 5, -47.6, GOLD, 4, 14);

  // ---- turbine hall --------------------------------------------------------------------------------
  L.room({ x0: HALL[0], z0: -118, x1: HALL[2], z1: -51, h: 14, wall: 'stonewall', floor: 'labfloor', ceil: 'concrete', tint: white, tile: 11, open: [{ side: 's', at: 0, w: 5.2, h: 8.6 }, { side: 'n', at: 12, w: 4, h: 3.6 }] });
  // The lift stands behind the wall on the right; a short passage leads round to it.
  for (const x of [-12, 12]) for (const z of [-73, -88]) { L.block('concrete', x, 0.25, z, 6, 0.5, 10.4, { color: grey, bevel: 0.06 }); L.model('turbine', x, 2.18, z, Math.PI); S.add(x, 2.2, z, 3.4, 4.4, 9); }
  for (const s of [-1, 1]) for (let z = -57; z > -116; z -= 11) { L.block('concrete', s * 20.6, 7, z, 1.6, 14, 1.8, { color: white, tile: 4, bevel: 0.12, cuts: 3 }); B.box(gold, s * 19.76, 6, z, 0.05, 9, 0.16); B.lamp(s * 18.6, 5, z, GOLD, 3, 12); }
  for (let z = -60; z > -114; z -= 13) { tube(0, 13.9, z, 0.8, 6, 7, 19); tube(-12, 13.9, z, 0.6, 4, 4, 15); tube(12, 13.9, z, 0.6, 4, 4, 15); }
  for (const z of P.barriers) for (const s of [-1, 1]) { L.block('panels', s * 6.4, 1.6, z, 0.7, 3.2, 0.7, { tile: 2, bevel: 0.05 }); B.box('glowCyan', s * 6.02, 1.7, z, 0.04, 2.6, 0.2); }
  for (const [x, z, w, d] of [[-3, -73, 1.2, 3], [3.4, -87, 1.2, 3], [-4, -103, 3, 1.2], [5, -106, 3, 1.2], [18.6, -110, 1.8, 1.1], [-17, -106, 1.2, 3.4]]) L.block('panels', x, 0.465, z, w, 0.93, d, { tile: 3, color: white, bevel: 0.05 });
  L.block('panels', 0, 3, -117.7, 6.8, 6.4, 0.5, { tile: 4, color: dark, bevel: 0.1 });

  // ---- lift (a cabin, reached through the door on the right) -----------------------------------------
  L.room({ x0: 8, z0: -128, x1: 16, z1: -118.5, h: 4.4, wall: 'stonewall', floor: 'labfloor', ceil: 'stonewall', tint: white, tile: 4, open: [{ side: 's', at: 12, w: 4, h: 3.6 }, { side: 'n', at: 12, w: 4, h: 3.6 }] });
  tube(12, 4.34, -123.4, 3, 0.4, 3.4, 9);

  // ---- roofs ---------------------------------------------------------------------------------------
  const island = ([x0, z0, x1, z1]: Rect, skin: string, floor = 'rooftop') => {
    const w = x1 - x0, d = z1 - z0, x = (x0 + x1) / 2, z = (z0 + z1) / 2, low = -70, u = w / 21.6, q = d / 21.6;
    B.quad(floor, [x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], [x0 / 5.6, -z1 / 5.6, x1 / 5.6, -z0 / 5.6], [0.95, 0.95, 0.95], 3);
    if (Math.min(w, d) < 4) { B.box('metal', x, -0.2, z, w, 0.36, d); for (const s of [-1, 1]) B.box(gold, x, 0.02, z + s * (d / 2 - 0.06), w, 0.04, 0.08); return; }
    B.box('concrete', x, -0.55, z, w + 0.5, 1, d + 0.5, { tile: 5, color: white, skip: 'Y' });
    for (const [a, b, r] of [[[x1, z1], [x1, z0], q], [[x0, z0], [x0, z1], q], [[x0, z1], [x1, z1], u], [[x1, z0], [x0, z0], u]] as Array<[number[], number[], number]>) B.quad(skin, [a[0], low, a[1]], [b[0], low, b[1]], [b[0], -1, b[1]], [a[0], -1, a[1]], [0, 0, r, 3.2], [0.9, 0.9, 0.9], 12);
    // A knee-high kerb all round, with gaps, shows where the roof ends.
    for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, z1]]) { const n = Math.round(Math.hypot(bx - ax, bz - az) / 3); for (let i = 0; i < n; i++) if (i % 2 === 0) { const t = (i + 0.5) / n, px = ax + (bx - ax) * t, pz = az + (bz - az) * t; if (P.pads.some((k) => Math.hypot(k.x - px, k.z - pz) < 4 || Math.hypot(k.tx - px, k.tz - pz) < 4.4) || (Math.abs(pz + 176) < 2.4 && Math.abs(px) < 11) || (Math.abs(px - 12) < 3 && pz > -130)) continue; B.box(gold, px, 0.05, pz, bx === ax ? 0.12 : 2.2, 0.1, bx === ax ? 2.2 : 0.12); } }
  };
  for (const r of ROOFS) island(r, r[0] < 0 ? 'glass' : 'facade');
  // Front of the lift house towards the roof.
  for (const [a, b] of [[-20, 10], [14, 20]]) { B.box('stonewall', (a + b) / 2, 4, -128.25, b - a, 8, 0.5, { tile: 11, color: white, cuts: 3 }); S.add((a + b) / 2, 4, -128.25, b - a, 8, 0.5); } B.box('stonewall', 12, 5.8, -128.25, 4, 4.4, 0.5, { tile: 11, color: white }); S.add(12, 5.8, -128.25, 4, 4.4, 0.5);
  B.box('concrete', 0, 8.2, -128.2, 41, 0.5, 1.4, { color: grey, tile: 5 }); B.lamp(12, 4.4, -130.4, GOLD, 3, 10);
  // Machines and vents on the roofs, as cover.
  const vent = (x: number, z: number, w: number, h: number, d: number, yaw = 0) => { L.block('panels', x, h / 2, z, w, h, d, { yaw, tile: 3, color: [0.86, 0.86, 0.86], bevel: 0.07 }); B.box('dark', x, h + 0.06, z, w * 0.7, 0.1, d * 0.7, { yaw }); };
  vent(-3, -137, 3, 1.3, 1.6); vent(5, -142, 1.6, 1.3, 3); vent(-13, -140, 2.4, 2.2, 2.4); vent(15, -139, 2.4, 1.3, 2.4); L.crate(-1.4, -148.4, 1.2, 0.3);
  vent(-27, -174, 3, 1.3, 1.6); vent(-16, -172, 1.6, 1.3, 3); vent(-30, -183, 2.2, 0.93, 1.6); vent(-31.4, -185.6, 1.2, 0.93, 1.2); vent(-18.6, -184, 1.6, 2, 1.6);
  vent(27, -174, 3, 1.3, 1.6); vent(16, -171, 1.6, 1.3, 3); vent(30, -182, 2.4, 2, 2.4); vent(18.6, -184, 1.6, 1.3, 1.6); L.crate(29, -169.6, 1.2, 0.4);
  vent(-5, -213, 1.6, 1.3, 3); vent(5, -214, 1.6, 1.3, 3); vent(6.6, -206.4, 1.4, 0.93, 1.2);
  for (const [x, z, h] of [[-32, -170, 9], [32.4, -187, 11], [-18, -150, 8], [8, -221, 7]]) { B.box('metal', x, h / 2, z, 0.24, h, 0.24); B.box('glowOrange', x, h, z, 0.3, 0.3, 0.3); B.lamp(x, h - 1, z, ORANGE, 1, 7); S.add(x, h / 2, z, 0.4, h, 0.4); }

  // ---- crown ---------------------------------------------------------------------------------------
  for (const r of CROWN) B.quad('plaza', [r[0], 0.001 * (r[0] < -21 ? 0 : 1), r[3]], [r[2], 0.001 * (r[0] < -21 ? 0 : 1), r[3]], [r[2], 0.001 * (r[0] < -21 ? 0 : 1), r[1]], [r[0], 0.001 * (r[0] < -21 ? 0 : 1), r[1]], [r[0] / 9, -r[3] / 9, r[2] / 9, -r[1] / 9], [0.95, 0.93, 0.9], 3);
  for (const r of CROWN) { const w = r[2] - r[0], d = r[3] - r[1], x = (r[0] + r[2]) / 2, z = (r[1] + r[3]) / 2; B.box('stonewall', x, -36, z, w - 0.1, 71.6, d - 0.1, { tile: 11, color: white, cuts: 12, skip: 'yY' }); B.box(gold, x, -0.3, z, w + 0.1, 0.12, d + 0.1, { skip: 'yY' }); B.box(gold, x, -3, z, w + 0.1, 0.2, d + 0.1, { skip: 'yY' }); }
  for (const s of [-1, 1]) for (const z of [-243, -281]) { L.block('concrete', s * 18.4, 5, z, 1.6, 10, 1.6, { color: white, bevel: 0.2, tile: 4, cuts: 3 }); B.box(gold, s * 17.56, 5, z, 0.05, 8, 0.2); B.lamp(s * 16.4, 4, z, GOLD, 3, 11); }
  for (const [x, z, y] of [[-20, -262, 0], [20, -262, 0], [-6, -245, 1.57], [6, -245, 1.57]]) L.block('concrete', x, 0.6, z, 1.2, 1.2, 4, { yaw: y, color: white, bevel: 0.08, tile: 4 });
  L.block('stonewall', 0, 0.15, -283, 9, 0.3, 5, { color: white, bevel: 0.06, tile: 4 });

  // Below the station the building goes on down into the clouds.
  B.box('stonewall', 0, -36, -51, 60, 71.8, 140, { tile: 11, color: white, cuts: 14, skip: 'yY' });
  L.group.add(cloudSea());

  // Towers that look out of the clouds.
  for (const [x, z, w, d, h] of [[-70, -150, 26, 30, 22], [74, -170, 24, 26, 34], [-84, -230, 30, 28, 12], [86, -250, 28, 30, 20], [-58, -318, 26, 30, 16], [56, -330, 30, 26, 28], [0, -352, 26, 24, 9]]) {
    const X = x + w / 2, Y = x - w / 2, Z = z + d / 2, W = z - d / 2, lo = -70, k = (h + 70) / 21.6;
    B.quad('glass', [Y, lo, Z], [X, lo, Z], [X, h, Z], [Y, h, Z], [0, 0, w / 21.6, k], [0.9, 0.9, 0.9]); B.quad('glass', [X, lo, Z], [X, lo, W], [X, h, W], [X, h, Z], [0, 0, d / 21.6, k], [0.9, 0.9, 0.9]); B.quad('glass', [Y, lo, W], [Y, lo, Z], [Y, h, Z], [Y, h, W], [0, 0, d / 21.6, k], [0.9, 0.9, 0.9]); B.box('concrete', x, h + 0.4, z, w + 0.6, 0.8, d + 0.6, { tile: 6, color: grey });
  }
  B.lamp(0, 3, -282, CYAN, 1.4, 9);

  const doors = { gate: L.door(0, -51, 5.2, 8.6, 'x', 'gate'), lift: L.door(12, -118.25, 4, 3.6, 'x', 'labdoor'), roof: L.door(12, -128.25, 4, 3.6, 'x', 'labdoor') };
  L.finish();
  return {
    level: L, nav: [-36, -288, 72, 306], sky, roofs: [], hall: (z, x) => (z < -51 && z > -128 && Math.abs(x) < 23) || z < -128, doors,
    view: (t) => [Math.sin(t) * 5, 2.1 + Math.sin(t * 1.2) * 0.5, 4 + Math.sin(t * 0.6) * 4, Math.sin(t * 0.7) * 0.2, 0.12],
  };
}
