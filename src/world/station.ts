// Map of Mission 2, the research station in the hills. Forward is -z.
//    yard          z  14 .. -44      rain, wrecks, the locked main gate and a service door on the left
//    service wing  x -44 .. -20      corridor and generator hall
//    atrium        x -15 .. 15, z -50 .. -94    heart of the building, later the arena
//    east wing     server room and cold laboratory
//    north wing    laser corridor and observation laboratory
import * as THREE from 'three';
import { clamp } from '../core/math';
import { CYAN, ORANGE, look } from '../render/look';
import type { Colliders } from './collision';
import { Level, type Detail, type Door } from './level';
import type { Place } from './place';

const HALLS: Array<[number, number, number, number, number]> = [
  // x0, z0, x1, z1, height
  [-5, -50, 5, -44.5, 5.6], [-15, -94, 15, -50.5, 12], [-20, -74.2, -15.5, -69.8, 4], [-44, -90, -20.5, -58, 9], [-29, -57.5, -25, -44.5, 3.4],
  [15.5, -63.8, 20, -60.2, 3.4], [20.5, -72, 42, -52, 5], [15.5, -85.8, 20, -82.2, 3.4], [20.5, -96, 42, -75, 6], [-3, -112, 3, -94.5, 3.6], [-14, -134, 14, -112.5, 7],
];
const inside = (x: number, z: number, m = 0.6) => HALLS.some(([a, b, c, d]) => x > a - m && x < c + m && z > b - m && z < d + m);

export const SPOTS = {
  start: { x: 0, z: 8 }, side: { x: -27, z: -44 },
  cells: [{ x: -42.2, y: 1.2, z: -60.6 }, { x: -22.4, y: 0.9, z: -88 }, { x: -42.4, y: 0.9, z: -87.6 }],
  generator: { x: -33, z: -74 }, socket: { x: -33, y: 0.8, z: -68.9 },
  valves: [{ x: -38.6, z: -69.6 }, { x: -38.6, z: -78.6 }, { x: -27.4, z: -78.6 }, { x: -27.4, z: -69.6 }],
  terminal: { x: 0, y: 0.45, z: -73 },
  records: [{ x: 40.2, z: -62 }, { x: 40.2, z: -86.5 }, { x: 0, z: -131.4 }],
  heaters: [{ x: 30, z: -78.6 }, { x: 35.2, z: -93 }], coldFrom: 24.5,
  lasers: [-98, -102, -106, -110],
  nodes: [{ x: -11.4, z: -56 }, { x: 11.4, z: -56.4 }, { x: 0, z: -90.6 }],
  logs: [{ x: 5.8, y: 0.9, z: -18.4 }, { x: -25.8, y: 0.9, z: -60.2 }, { x: 24.2, y: 1.02, z: -54 }, { x: -8.9, y: 0.93, z: -116.8 }],
  supplies: [{ x: -28.2, y: 0, z: -55.8 }, { x: 13.2, y: 0, z: -92.4 }, { x: 40.6, y: 0, z: -54 }, { x: 12, y: 0, z: -132 }, { x: -13.4, y: 0, z: -52 }],
};

export interface Station extends Place { doors: { main: Door; side: Door; hall: Door; server: Door; cold: Door; lab: Door }; skylight: THREE.Mesh }

export function buildStation(detail: Detail, solid: Colliders): Station {
  look.twin = true;
  const L = new Level(4711, detail, solid), B = L.batch, G = L.garden, S = L.solid, rng = L.rng;
  const sky = (x: number, y: number, z: number) => {
    if (!inside(x, z) || y > 12.4) return 1;
    // A broken skylight over the atrium lets some night in.
    const hole = x > -15.6 && x < 15.6 && z < -50 && z > -94.6 ? 0.34 * Math.exp(-(((x) ** 2 + (z + 73) ** 2) / 90)) : 0;
    return clamp(0.03 + hole + 0.2 * Math.exp(-Math.max(0, -44 - z) / 2) * (Math.abs(x) < 6 ? 1 : 0), 0, 1);
  };
  B.sky = sky;
  const white: [number, number, number] = [0.86, 0.88, 0.9], grey: [number, number, number] = [0.6, 0.62, 0.64], conc: [number, number, number] = [0.56, 0.56, 0.54];

  // ---- yard ----------------------------------------------------------------------------------------
  for (let z = 26; z > -150; z -= 22) for (let x = -88; x < 88; x += 22) {
    const cx = x + 11, cz = z - 11;
    if (cz > -46) B.quad('ground', [x, 0, z], [x + 22, 0, z], [x + 22, 0, Math.max(z - 22, -44.2)], [x, 0, Math.max(z - 22, -44.2)], [0, 0, 1, 1], [1, 1, 1], Math.abs(cx) < 40 ? 3.6 : 11);
  }
  // Rock walls on both sides and behind.
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
    const z = 16 - i * 7.6, x = s * (36 + rng() * 4), h = 13 + rng() * 11;
    B.box('rock', x + s * 5, h / 2 - 1, z, 14 + rng() * 4, h, 10, { yaw: (rng() - 0.5) * 0.5, roll: s * -0.13, tile: 9, color: [0.7, 0.72, 0.76], cuts: 4 });
    for (let k = 0; k < 4; k++) L.rock(s * (29.5 + rng() * 4), rng() * 1.6, z + (rng() - 0.5) * 7, 1.6 + rng() * 2.6);
    G.add('pine', s * (27 + rng() * 3.4), z + (rng() - 0.5) * 6, 0.9 + rng() * 0.4, 0, 1, true); G.add('pine', s * (37 + rng() * 8), z, 1.3, h - 4, 1, true);
  }
  for (let i = -4; i <= 4; i++) { B.box('rock', i * 9, 6, 26, 12, 16 + rng() * 6, 10, { yaw: rng(), tile: 9, color: [0.65, 0.67, 0.7] }); L.rock(i * 6, 0.5, 18.6, 2.4 + rng()); }
  S.add(-32.6, 6, -14, 5, 12, 66); S.add(32.6, 6, -14, 5, 12, 66); S.add(0, 4, 18, 70, 8, 3);
  for (let i = 0; i < 190; i++) { const x = (rng() < 0.5 ? -1 : 1) * (9 + rng() ** 0.6 * 20), z = 14 - rng() * 56, k = rng(); G.add(k < 0.6 ? 'grass' : k < 0.82 ? 'fern' : k < 0.94 ? 'bush' : 'pampas', x, z, 0.95); }

  L.car(4.4, -4.5, 0.4, 0xd0d6da); L.car(-13, -9, 1.9, 0x8fa1ac); L.car(15.5, -30, 2.9, 0xb58a70);
  L.container(-8.6, -20, 0.3, [0.5, 0.56, 0.6]); L.container(9.6, -20.5, -1.2, [0.6, 0.5, 0.42]); L.container(20.5, -14, 0.1, [0.5, 0.54, 0.52]); L.container(20.4, -14.1, 0.22, [0.62, 0.62, 0.58], 2.7);
  L.crate(5.8, -18.4, 0.9, 0.3); L.crate(-4.6, -31, 1.3, 0.2); L.crate(-20.8, -33, 1.3, 0.6); L.crate(-19.6, -32.4, 0.9, 0.1);
  for (const [x, z, y] of [[0.5, -14, 0.1], [-3.4, -25.6, -0.2], [4, -31, 0.2], [-13.6, -28, 0.9], [11.6, -36.4, 0.1], [-20, -21, 0.2]]) L.barrier(x, z, y);
  L.rubble(-24.5, -27, 2.4, 1.6); L.rubble(23.4, -38, 2.6, 1.8); L.rubble(-9, 2.6, 1.8, 0.8);
  L.gantry(-2, 10.8, ['Kestrel Station', 'Research area'], ['All visitors', 'report to the gate'], 6.6);
  for (const [x, z, s, lit] of [[-9.4, -12, 1, 0], [9.4, -26, -1, 1], [-9.4, -38, 1, 1], [-23, -39.5, 1, 1]] as const) L.lampPost(x, z, s, s * -0.04, !!lit);

  // Front of the building.
  const front = (x0: number, x1: number, y0: number, y1: number, m = 'panels') => B.box(m, (x0 + x1) / 2, (y0 + y1) / 2, -44.25, x1 - x0, y1 - y0, 0.5, { tile: 7, color: white, cuts: 4, skip: y0 < 0.1 ? 'y' : '' });
  front(-44.5, -28.2, 0, 12.6); front(-28.2, -25.8, 2.8, 12.6); front(-25.8, -8.9, 0, 12.6); front(8.9, 44.5, 0, 12.6); front(-8.9, 8.9, 8, 12.6); front(-8.9, -3.5, 0, 8); front(3.5, 8.9, 0, 8); front(-3.5, 3.5, 5.2, 8);
  S.add(-36.35, 6, -44.25, 16.3, 12, 0.5); S.add(-14.65, 6, -44.25, 22.3, 12, 0.5); S.add(24, 6, -44.25, 41, 12, 0.5); S.add(0, 9, -44.25, 60, 7.4, 0.5); S.add(-27, 5, -44.25, 3, 4.4, 0.5);
  L.gatehouse(-43.9);
  L.sign(0, 7.35, -42.7, 5.6, 0.95, { lines: ['Kestrel Research Station'], back: '#151b20', ink: '#d9f3f7', worn: 0.3, glow: 0.9 });
  L.sign(-27, 3.25, -43.95, 1.9, 0.5, { lines: ['Service'], back: '#1a1712', ink: '#ffcf8a', worn: 0.4, glow: 1 });
  B.lamp(-27, 3, -42.8, ORANGE, 2.4, 9); B.lamp(0, 6, -41.5, CYAN, 1.8, 12);
  for (let x = -41; x < 44; x += 6.8) if (Math.abs(x) > 9 && Math.abs(x + 27) > 2.6) { L.block('concrete', x, 6.4, -43.7, 1.2, 12.8, 1, { color: conc, bevel: 0.1 }); if (rng() < 0.8) L.ivy(x + 3.2, 12.7, -43.9, 0, 6.6); }
  B.box('concrete', 0, 12.8, -44, 90, 0.7, 1.6, { color: conc, tile: 6 });
  // Upper floors and the great dish on the roof.
  const tower = (x: number, y: number, z: number, w: number, d: number, h: number, skin: string) => {
    const X = x + w / 2, Y = x - w / 2, Z = z + d / 2, W = z - d / 2, t = y + h, c: [number, number, number] = [0.8, 0.82, 0.85], u = w / 21.6, q = d / 21.6, k = h / 21.6;
    B.quad(skin, [Y, y, Z], [X, y, Z], [X, t, Z], [Y, t, Z], [0, 0, u, k], c); B.quad(skin, [X, y, Z], [X, y, W], [X, t, W], [X, t, Z], [0, 0, q, k], c);
    B.quad(skin, [Y, y, W], [Y, y, Z], [Y, t, Z], [Y, t, W], [0, 0, q, k], c); B.quad(skin, [X, y, W], [Y, y, W], [Y, t, W], [X, t, W], [0, 0, u, k], c);
    B.box('concrete', x, t + 0.3, z, w + 0.8, 0.6, d + 0.8, { color: conc, tile: 6 });
  };
  tower(-30, 12.8, -70, 26, 34, 14.4, 'glass'); tower(31, 12.8, -74, 24, 40, 10.8, 'glass'); tower(31, 23.6, -80, 15, 20, 10.8, 'balcony');
  for (let i = 0; i < 6; i++) { const y = 27.8 + i * 4; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.box('metal', -30 + a, y + 2, -64 + b, 0.2, 4.2, 0.2); B.box('metal', -30, y + 4, -64, 2.2, 0.2, 2.2); }
  B.box('glowOrange', -30, 52.4, -64, 0.4, 0.6, 0.4);

  B.quad('dish', [-3, 12.4, -60], [15, 12.4, -60], [15, 40.4, -60], [-3, 40.4, -60], [0, 0, 1, 1], [0.8, 0.82, 0.86]);

  // ---- rooms ---------------------------------------------------------------------------------------
  const [lobby, atrium, pass, hall, corridor, east1, server, east2, cold, north, lab] = HALLS.map(([x0, z0, x1, z1, h]) => ({ x0, z0, x1, z1, h }));
  L.room({ ...lobby, wall: 'labwall', floor: 'labfloor', ceil: 'labceil', open: [{ side: 's', at: 0, w: 6.9, h: 5.2 }, { side: 'n', at: 0, w: 5, h: 4.2 }], tint: white });
  L.room({ ...atrium, wall: 'labwall', floor: 'labfloor', open: [{ side: 's', at: 0, w: 5, h: 4.2 }, { side: 'n', at: 0, w: 4, h: 3.5 }, { side: 'w', at: -72, w: 4, h: 3.6 }, { side: 'e', at: -62, w: 3.2, h: 3.1 }, { side: 'e', at: -84, w: 3.2, h: 3.1 }], tint: white, tile: 4 });
  L.room({ ...pass, open: [{ side: 'w', at: -72, w: 4, h: 3.6 }, { side: 'e', at: -72, w: 4, h: 3.6 }], tint: grey });
  L.room({ ...hall, open: [{ side: 'e', at: -72, w: 4, h: 3.6 }, { side: 's', at: -27, w: 2.6, h: 3 }], tint: [0.8, 0.8, 0.8], wall: 'pipes', tile: 5 });
  L.room({ ...corridor, open: [{ side: 's', at: -27, w: 2.4, h: 2.8 }, { side: 'n', at: -27, w: 2.6, h: 3 }], tint: [0.8, 0.8, 0.8], wall: 'pipes', tile: 3.4 });
  L.room({ ...east1, wall: 'labwall', floor: 'labfloor', ceil: 'labceil', open: [{ side: 'w', at: -62, w: 3.2, h: 3.1 }, { side: 'e', at: -62, w: 3.2, h: 3.1 }], tint: white });
  L.room({ ...server, wall: 'labwall', floor: 'labfloor', ceil: 'labceil', open: [{ side: 'w', at: -62, w: 3.2, h: 3.1 }], tint: [0.45, 0.48, 0.52] });
  L.room({ ...east2, wall: 'labwall', floor: 'labfloor', ceil: 'labceil', open: [{ side: 'w', at: -84, w: 3.2, h: 3.1 }, { side: 'e', at: -84, w: 3.2, h: 3.1 }], tint: white });
  L.room({ ...cold, wall: 'labwall', floor: 'labfloor', ceil: 'labceil', open: [{ side: 'w', at: -84, w: 3.2, h: 3.1 }], tint: [0.8, 0.88, 0.94] });
  L.room({ ...north, open: [{ side: 's', at: 0, w: 4, h: 3.5 }, { side: 'n', at: 0, w: 4, h: 3.5 }], tint: grey });
  L.room({ ...lab, wall: 'labwall', floor: 'labfloor', ceil: 'labceil', open: [{ side: 's', at: 0, w: 4, h: 3.5 }], tint: white, tile: 4 });

  const label = (x: number, y: number, z: number, text: string, yaw: number, w = 2.6) => L.sign(x, y, z, w, 0.5, { lines: [text], back: '#12181c', ink: '#d9f3f7', worn: 0.12, glow: 0.8 }, yaw);
  label(-14.94, 4.2, -72, 'Generator hall', Math.PI / 2); label(14.94, 3.75, -62, 'Data centre', -Math.PI / 2); label(14.94, 3.75, -84, 'Cold laboratory', -Math.PI / 2); label(0, 4.15, -93.94, 'Restricted, observation', 0, 3.6); label(0, 4.8, -50.56, 'Exit', Math.PI, 1.6);
  label(-20.56, 4.2, -72, 'Atrium', -Math.PI / 2); label(-27, 3.5, -58.06, 'Service exit', Math.PI);

  // Lamps. Orange ones burn from the start, white ones need the generator.
  for (const [x, z] of [[-27, -47], [-27, -54]]) L.emergency(x, 3.3, z, 2, 8);
  for (const [x, z] of [[-41, -62], [-24, -85], [-41, -86], [-23, -62]]) L.emergency(x, 5.4, z, 7, 17);
  for (const [x, z] of [[-13.6, -54], [13.6, -54], [-13.6, -90], [13.6, -90]]) L.emergency(x, 5, z, 3, 12);
  for (const [x, z, h] of [[-17.8, -72, 3.9], [17.8, -62, 3.3], [17.8, -84, 3.3], [0, -96.4, 3.5], [0, -110.8, 3.5], [0, -47, 5.5]]) L.emergency(x, h, z, 1.8, 8);
  for (const [x, z] of [[22, -54], [40, -70], [-12, -114], [12, -132]]) L.emergency(x, 4.4, z, 2.4, 10);
  for (let z = -61; z > -90; z -= 9) for (const x of [-38.5, -26.5]) L.strip(x, 8.9, z, 0.5, 4.2, 7, 17);
  for (let z = -55; z > -93; z -= 9) for (const x of [-9.5, 9.5]) L.strip(x, 11.9, z, 0.6, 5, 7.5, 19);
  for (const s of [-1, 1]) for (let z = -56; z > -92; z -= 8) { B.box('glowMain', s * 14.92, 6.6, z, 0.06, 0.14, 5); B.lamp(s * 14, 6.4, z, new THREE.Color(0.5, 0.82, 1), 1.5, 8, true); }
  L.strip(-27, 3.35, -50.6, 0.4, 5, 3.4, 9); L.strip(-17.8, 3.95, -72, 3, 0.4, 3.4, 8); L.strip(0, 5.55, -47.2, 6, 0.5, 4, 10);
  for (const z of [-62, -84]) L.strip(17.8, 3.35, z, 3, 0.4, 3.2, 8);
  for (const x of [25, 31, 37]) for (const z of [-57, -67]) L.strip(x, 4.95, z, 3.4, 0.4, 4.6, 11, new THREE.Color(0.5, 0.75, 1));
  for (const x of [25, 32, 39]) for (const z of [-79, -91]) L.strip(x, 5.95, z, 0.5, 4, 3.7, 12, new THREE.Color(0.65, 0.92, 1));
  for (const z of [-97, -103, -109]) L.strip(0, 3.55, z, 0.4, 3, 0.8, 7, new THREE.Color(1, 0.4, 0.34));
  for (const x of [-8.5, 0, 8.5]) for (const z of [-117, -124, -131]) L.strip(x, 6.95, z, 3, 0.5, 4.4, 13);

  // ---- generator hall: the machine in the middle, crates and pipes around it ----
  L.block('concrete', -33, 0.2, -74, 5.4, 0.4, 9.4, { color: conc, bevel: 0.06 });
  for (const e of [-3.2, 0, 3.2]) L.block('metal', -33, 0.8, -74 + e, 3.6, 0.9, 0.7);
  S.add(-33, 2.2, -74, 4.2, 4.4, 8.6);
  for (const s of [-1, 1]) for (const y of [6.4, 7, 7.5]) B.box('metal', -32.2 + s * 11.2, y, -74, 0.34, 0.34, 31);
  for (const z of [-66, -74, -82]) { B.box('metal', -33, 7, z, 22, 0.26, 0.26); B.box('metal', -33, 5.6, z, 0.4, 2.9, 0.4); }
  L.crate(-42.2, -60.6, 1.2, 0.1); L.crate(-40.8, -60.4, 0.9, 0.5); L.block('panels', -22.4, 0.45, -88, 1.8, 0.9, 1.2, { tile: 3, bevel: 0.05 }); L.block('panels', -42.4, 0.45, -87.6, 1.6, 0.9, 1.6, { tile: 3, bevel: 0.05 });
  L.block('panels', -25.8, 0.45, -60.2, 1.4, 0.9, 1, { tile: 3, bevel: 0.05 }); L.crate(-23.4, -65.6, 1.4, 0.2); L.crate(-37, -84.6, 1.4, 0.4); L.crate(-28.6, -84, 1.3, 0.1); L.crate(-41.6, -73.6, 1.4, 0.05); L.crate(-41.7, -73.7, 0.9, 0.5, 1.4);

  // ---- atrium ----
  for (const s of [-1, 1]) for (const z of [-60, -67, -79, -87]) {
    L.block('concrete', s * 8.6, 6, z, 1.5, 12, 1.5, { color: [0.68, 0.68, 0.67], bevel: 0.14, cuts: 2.2 });
    B.box('glowMain', s * 8.6 - s * 0.78, 3.4, z, 0.05, 3.2, 0.14); B.lamp(s * 7, 3.4, z, new THREE.Color(0.6, 0.9, 1), 1.8, 7, true);
  }
  for (const [x, z, w, d] of [[-4.6, -58, 3.6, 1.1], [4.6, -58, 3.6, 1.1], [-4.8, -86.4, 3.6, 1.1], [4.8, -86.4, 3.6, 1.1], [-12.4, -64, 1.1, 3.4], [12.4, -73, 1.1, 4.2], [-12.4, -83, 1.1, 3.4]]) {
    L.block('concrete', x, 0.6, z, w, 1.2, d, { color: [0.62, 0.62, 0.6], bevel: 0.08 });
    for (let i = 0; i < 4; i++) G.add(rng() < 0.5 ? 'fern' : 'azalea', x + (rng() - 0.5) * (w - 0.6), z + (rng() - 0.5) * (d - 0.6), 0.75, 1.18, 0.5, true);
  }
  L.block('concrete', 0, 0.225, -73.6, 7, 0.45, 5.6, { color: [0.66, 0.66, 0.64], bevel: 0.05, cuts: 2 });
  for (const s of [-1, 1]) { L.ivy(s * 14.9, 11.6, -58 - rng() * 4, s > 0 ? -Math.PI / 2 : Math.PI / 2, 7, 0.4); L.ivy(s * 14.9, 11.4, -88, s > 0 ? -Math.PI / 2 : Math.PI / 2, 8, 0.4); L.crate(s * 13.2, -76.6, 1.2, s * 0.2); }
  // The broken skylight: a pale rectangle in the ceiling.
  const skylight = new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.035, 0.055, 0.085), fog: false }));
  skylight.position.set(0, 11.97, -73); L.group.add(skylight);
  for (const e of [-4, -1.33, 1.33, 4]) { B.box('metal', e, 11.9, -73, 0.14, 0.2, 8.1); B.box('metal', 0, 11.9, -73 + e, 8.1, 0.2, 0.14); }

  // ---- data centre: rows of racks ----
  for (const x of [25.4, 29.8, 34.2]) for (const [a, b] of [[-70.6, -64.6], [-59.4, -53.4]]) {
    const z = (a + b) / 2, l = b - a;
    L.block('dark', x, 1.2, z, 0.96, 2.4, l, { solid: true }); B.box('metal', x, 2.44, z, 1.12, 0.08, l + 0.06);
    // Six photographed cabinets on each long side.
    for (let k = 0; k < 6; k++) { const p = a + (l / 6) * k, q = p + l / 6; B.quad('rack', [x + 0.5, 0.02, q], [x + 0.5, 0.02, p], [x + 0.5, 2.4, p], [x + 0.5, 2.4, q], [0, 0, 1, 1]); B.quad('rack', [x - 0.5, 0.02, p], [x - 0.5, 0.02, q], [x - 0.5, 2.4, q], [x - 0.5, 2.4, p], [0, 0, 1, 1]); }
  }
  L.block('panels', 24.2, 0.51, -54, 1.6, 1.02, 0.9, { tile: 3 }); L.block('panels', 38.4, 0.55, -69.4, 1.4, 1.1, 1.4, { tile: 3, bevel: 0.05 });

  // ---- cold laboratory: tanks, benches and two heaters ----
  for (const [x, z] of [[26.8, -94], [30.2, -94], [41, -77.4], [37.6, -76.4], [34.2, -76.4], [41, -94]]) S.add(x, 1.9, z, 1.3, 3.8, 1.3);
  for (const [x, z, y] of [[28.6, -84.2, 1], [28.6, -86.7, -1], [33.4, -85.4, 1], [33.4, -87.9, -1], [37.6, -82.2, 1], [37.6, -84.7, 1]]) L.bench(x, z, y * Math.PI / 2);

  // ---- observation laboratory ----
  for (const [x, z, y] of [[-8.8, -116.5, 0], [8.4, -116.5, 0], [-6.4, -121.8, 0.5], [-6.4, -124.2, 0.5], [6.6, -123.4, -0.5], [6.6, -125.8, -0.5], [-11.4, -128.6, 0.5], [-11.4, -131, 0.5]]) L.bench(x, z, y * Math.PI);
  L.block('panels', 0, 0.49, -121, 3.6, 0.98, 1.2, { tile: 3.4, color: white, bevel: 0.05 });
  L.sign(0, 4, -133.94, 13, 3.6, { lines: ['Column observation', 'Signal received, day 1 to day 11'], back: '#0a1a20', ink: '#8feaf8', glow: 1.3 });
  B.lamp(0, 3.6, -132, CYAN, 3, 12);

  const doors = {
    main: L.door(0, -44.3, 6.9, 5.2, 'x'), side: L.door(-27, -44.25, 2.4, 2.8, 'x'), hall: L.door(-15.25, -72, 4, 3.6, 'z', 'labdoor'),
    server: L.door(15.25, -62, 3.2, 3.1, 'z', 'labdoor'), cold: L.door(15.25, -84, 3.2, 3.1, 'z', 'labdoor'), lab: L.door(0, -94.25, 4, 3.5, 'x', 'labdoor'),
  };
  for (const [x, z, w, d, h] of [[-90, -60, 30, 30, 40], [92, -90, 30, 30, 52]]) B.box('rock', x, h / 2, z, w, h, d, { tile: 12, color: [0.5, 0.52, 0.56] });
  L.finish();
  return {
    level: L, nav: [-45, -136, 89, 152], sky, roofs: [[-45, -160, 45, -44.6]], hall: (z, x) => inside(x, z, 0),
    view: (t) => [Math.sin(t) * 4 + 2, 1.9 + Math.sin(t * 1.2) * 0.4, -12 + Math.sin(t * 0.6) * 5, 0.05 + Math.sin(t * 0.7) * 0.16, 0.12], doors, skylight,
  };
}
