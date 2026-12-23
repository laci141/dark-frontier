// Map of Mission 3, the overgrown quarter. Forward is -z.
//    street       z  14 .. -44      wrecks and high grass between the last towers
//    clearing     z -44 .. -102     the giant tree; paths to the glasshouse (west) and the station (east)
//    glasshouse   x -80 .. -39      planters and the light path
//    station      x  36 .. 78       monorail stop with a stranded train
//    grove        z -110 .. -172    the second emitter, later the arena
import * as THREE from 'three';
import { CYAN, GREEN } from '../render/look';
import type { Colliders } from './collision';
import { Level, type Detail, type Door } from './level';
import type { Place } from './place';

type V = [number, number, number];
export const PLACES3 = {
  start: { x: 0.5, z: 8 }, bow: { x: 6.4, y: 0.9, z: -24.4 }, tree: { x: 0, z: -73 }, gate: { x: 0, z: -102 },
  relays: [{ x: 21, y: 0, z: -92 }, { x: -70, y: 0, z: -57.6 }, { x: 62, y: 0.42, z: -78 }],
  /** Light path in the glasshouse: lamp, three mirrors, receiver. */
  light: [{ x: -43, z: -60 }, { x: -56, z: -60 }, { x: -56, z: -80 }, { x: -70, z: -80 }, { x: -70, z: -57.6 }],
  emitter: { x: 0, z: -157 }, pillars: [{ x: -13, z: -128 }, { x: 13, z: -128 }, { x: -13, z: -146 }, { x: 13, z: -146 }],
  arena: [-29, -170, 29, -112] as [number, number, number, number],
  logs: [{ x: -10.2, y: 0.95, z: -14.6 }, { x: 11.4, y: 0.95, z: -55.4 }, { x: -48.4, y: 0.92, z: -87 }, { x: 73, y: 1.35, z: -76 }],
  supplies: [{ x: -11.6, y: 0, z: -40 }, { x: -27, y: 0, z: -98.6 }, { x: -76.6, y: 0, z: -87 }, { x: 40, y: 0, z: -84.6 }, { x: 25.6, y: 0, z: -114 }],
  /** High grass: whoever stands in it and does not run is hard to see. */
  cover: [
    [-8.6, -6, 3.3], [8.6, -15, 3.2], [-7.6, -31, 3.6], [6.8, -37, 3], [-14, -57, 4.2], [12, -62, 4], [-23, -78, 4.6], [14.5, -84, 4.2], [-9, -92, 4], [28, -70, 3.6],
    [-60, -70, 3], [-47, -73, 2.6], [45, -62, 3.8], [57, -60, 3.6], [49, -82, 3], [70, -62, 3.6], [-21, -136, 4], [21, -138, 4], [0, -119, 3.4],
  ] as Array<[number, number, number]>,
};
export interface Quarter extends Place { gate: Door }

export function buildQuarter(detail: Detail, solid: Colliders): Quarter {
  const L = new Level(9023, detail, solid), B = L.batch, G = L.garden, S = L.solid, rng = L.rng, P = PLACES3;
  const conc: V = [0.52, 0.55, 0.5], mossy: V = [0.42, 0.5, 0.36];
  B.sky = (x, y, z) => (x > 46 && x < 74 && z > -81 && z < -71 && y < 4.8 ? 0.45 : 1);

  for (let z = 26; z > -200; z -= 22) for (let x = -110; x < 110; x += 22) {
    const near = Math.abs(x + 11) < 80 && z > -190;
    B.quad('ground', [x, 0, z], [x + 22, 0, z], [x + 22, 0, z - 22], [x, 0, z - 22], [0, 0, 1, 1], [1, 1, 1], near ? 5.5 : 22);
  }

  /** Old wall taken over by the forest, with rocks in front and trees behind. `yaw` points to the walkable side. */
  const hedge = (x0: number, z0: number, x1: number, z1: number, yaw: number, low = false) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 6.5)), alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), nx = Math.sin(yaw), nz = Math.cos(yaw);
    S.add((x0 + x1) / 2 - nx, 6, (z0 + z1) / 2 - nz, alongX ? len : 3, 12, alongX ? 3 : len);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, w = len / n, h = low ? 3 : 4 + rng() * 4.4, k = 0.85 + rng() * 0.25;
      B.box('mosswall', x - nx * 0.7, h / 2, z - nz * 0.7, alongX ? w - 0.05 : 1.2, h, alongX ? 1.2 : w - 0.05, { tile: 5, color: [k, k, k], cuts: 3 });
      if (rng() < 0.55) L.ivy(x - nx * 0.1, h + 0.2, z - nz * 0.1, yaw, w * 1.1);
      for (let k2 = 0; k2 < 2; k2++) L.rock(x + (alongX ? (rng() - 0.5) * w : nx * 0.4), rng() * 0.5, z + (alongX ? nz * 0.4 : (rng() - 0.5) * w), 0.5 + rng() * 1.1);
      G.add(rng() < 0.4 ? 'monstera' : 'bush', x + nx * 0.9 + (alongX ? (rng() - 0.5) * w : 0), z + nz * 0.9 + (alongX ? 0 : (rng() - 0.5) * w), 1); G.add('fern', x + nx * 1.3 + (alongX ? (rng() - 0.5) * w : 0), z + nz * 1.3 + (alongX ? 0 : (rng() - 0.5) * w), 1.3);
      for (let k2 = 0; k2 < 2; k2++) G.add(rng() < 0.6 ? 'beech' : 'pine', x - nx * (4 + rng() * 9) + (alongX ? (rng() - 0.5) * w : 0), z - nz * (4 + rng() * 9) + (alongX ? 0 : (rng() - 0.5) * w), 1.15 + rng() * 0.6, 0, 1, true);
    }
  };

  // ---- street --------------------------------------------------------------------------------------
  const row = (s: number, z: number, d: number, floors: number, seed: number, ruin: number, skin: 'facade' | 'glass' | 'balcony') => L.building({ x: s * 27.5, z, w: 23, d, floors, seed, ruin, skin, faces: s > 0 ? 'xzZ' : 'XzZ' });
  row(-1, 0, 28, 13, 211, 0.6, 'balcony'); row(1, -1, 27, 10, 212, 0.75, 'facade'); row(-1, -30.5, 26, 9, 213, 0.85, 'glass'); row(1, -31, 25, 16, 214, 0.5, 'balcony');
  for (const s of [-1, 1]) { L.rubble(s * 18.6, -16, 3, 2.6); S.add(s * 20, 3, -16, 6, 6, 5); for (let i = 0; i < 6; i++) L.ivy(s * 15.9, 4 + rng() * 9, 10 - i * 9.6, s > 0 ? -Math.PI / 2 : Math.PI / 2, 8 + rng() * 6); }
  for (let i = -3; i <= 3; i++) L.rubble(i * 4.8, 15 + (i % 2), 3.6, 3.2); S.add(0, 3, 15.6, 36, 6, 5);
  L.gantry(-12.5, 11.6, ['Botanical quarter', 'Park line'], ['Glasshouse  ←', 'Station  →'], 6.8);
  L.car(3.4, -5, 0.5, 0x9fae9a); L.car(-3.6, -19, 2.7, 0xb06a55); L.vehicle('wreck', 10, -30, 1.6); L.container(-11.4, -23.6, 0.24, [0.4, 0.5, 0.42]); L.container(11.4, -8, -0.1, [0.5, 0.5, 0.4]);
  L.crate(-10.2, -14.6, 0.95, 0.3); L.crate(6.4, -24.4, 0.9, 0.2); L.crate(7.5, -23.8, 1.2, 0.7);
  L.barrier(1.6, -13, 0.2); L.barrier(-2.4, -28, -0.3); L.barrier(3, -40.6, 0.1);
  for (const [x, z, s] of [[-11.8, -2, 1], [11.8, -20, -1], [-11.8, -36, 1]]) L.lampPost(x, z, s, s * -0.14, false);

  // ---- clearing ------------------------------------------------------------------------------------
  const W = Math.PI / 2;
  hedge(-35, -44, -16, -44, Math.PI); hedge(16, -44, 35, -44, Math.PI); hedge(-35, -44, -35, -69, W); hedge(-35, -75, -35, -102, W); hedge(35, -44, 35, -67, -W); hedge(35, -73, 35, -102, -W);
  hedge(-35, -102, -5.2, -102, 0); hedge(5.2, -102, 35, -102, 0);
  L.trunk(P.tree.x, P.tree.z, 3.1, 24, 14);
  for (const [x, z, r, h] of [[-25, -53, 1.2, 17], [25.5, -53.5, 1.3, 18], [-21, -96, 1.3, 18], [29, -97, 1.1, 16], [9.6, -33, 0.8, 13], [-31, -66, 1, 15]]) L.trunk(x, z, r, h, 5);
  // Toppled pieces of a skybridge as cover, a pool under the tree.
  L.block('panels', -8, 0.75, -64, 6.4, 1.5, 1.4, { yaw: 0.5, tile: 4, color: conc, bevel: 0.08 }); L.block('concrete', 9, 0.65, -76, 5, 1.3, 1.3, { yaw: -0.7, tile: 4, color: conc, bevel: 0.08 });
  L.block('concrete', -15, 0.8, -84, 4.6, 1.6, 1.5, { yaw: 1.2, tile: 4, color: conc, bevel: 0.08 }); L.block('panels', 19, 1.1, -72, 1.6, 2.2, 5, { yaw: 0.3, tile: 4, color: conc, bevel: 0.08 }); L.crate(11.4, -55.4, 0.95, 0.4);
  L.car(-22, -62, 1.1, 0xa9ab8c); L.rubble(-4, -97, 1.7, 0.7); L.rubble(24, -84, 2, 1.1);
  B.quad('water', [-8.5, 0.035, -78], [8.5, 0.035, -78], [8.5, 0.035, -91], [-8.5, 0.035, -91], [0, 0, 1, 1], [1, 1, 1], 3);
  for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283, c = Math.cos(a), s = Math.sin(a); L.rock(c * 9, 0, -84.5 + s * 6.9, 0.45 + rng() * 0.7); if (rng() < 0.7) G.add(rng() < 0.5 ? 'fern' : 'grass', c * 9.8, -84.5 + s * 7.7, 1.2); }
  for (const [x, z, w, t] of [[-4.6, -81.4, 3.6, 0.3], [3.4, -87.6, 4.4, 1.7], [5.8, -80.8, 2.6, 2.6], [-3.6, -88, 2.8, 4.1], [-6.6, -85.4, 2.2, 5.2]]) {
    const c = Math.cos(t) * w * 0.5, s = Math.sin(t) * w * 0.5;
    B.quad('lily', [x - c + s, 0.075, z + s + c], [x + c + s, 0.075, z - s + c], [x + c - s, 0.075, z - s - c], [x - c - s, 0.075, z + s - c], [0, 0, 1, 1]);
  }
  // The way north.
  B.box('concrete', 0, 7.2, -102.7, 11, 4, 1.4, { tile: 5, color: mossy }); S.add(0, 7.2, -102.7, 11, 4, 1.4);
  for (const s of [-1, 1]) L.block('concrete', s * 4.4, 3, -102.7, 1.9, 6, 1.6, { color: mossy, bevel: 0.1 });
  L.ivy(-3.4, 9.3, -102, 0, 7); L.ivy(3.6, 9.2, -102, 0, 7);
  L.sign(0, 6.1, -101.95, 4.4, 0.8, { lines: ['Emitter 2'], back: '#10201a', ink: '#b9ffd0', worn: 0.4, glow: 0.8 });
  const gate = L.door(0, -102.4, 6.9, 5.2, 'x');

  // ---- glasshouse ----------------------------------------------------------------------------------
  hedge(-35.5, -69, -39, -69, Math.PI); hedge(-35.5, -75, -39, -75, 0);
  const iron: V = [0.42, 0.62, 0.48], x0 = -80, x1 = -39.4, z0 = -90, z1 = -54, eave = 5.4;
  const wall = (ax: number, az: number, bx: number, bz: number) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 3), alongX = bz === az, mx = (ax + bx) / 2, mz = (az + bz) / 2;
    L.block('concrete', mx, 0.45, mz, alongX ? len : 0.5, 0.9, alongX ? 0.5 : len, { color: mossy, bevel: 0.04 });
    S.add(mx, 4, mz, alongX ? len : 0.3, 6.4, alongX ? 0.3 : len, 0, true);
    for (let i = 0; i <= n; i += alongX ? n / 2 : n) { const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n; B.box('metal', x, 0.9 + eave / 2, z, 0.14, eave, 0.14, { color: iron }); }
    B.box('metal', mx, eave + 0.9, mz, alongX ? len : 0.12, 0.14, alongX ? 0.12 : len, { color: iron });
    // Long sides: the lower half of the photographed wall, twice.
    if (alongX) for (let i = 0; i < 2; i++) { const p = ax + (len * i) / 2, q = p + len / 2; B.quad('glasshouse', [p, 0.4, az], [q, 0.4, az], [q, eave + 0.9, az], [p, eave + 0.9, az], [i ? 0.99 : 0.01, 0.005, i ? 0.01 : 0.99, 0.63]); }
  };
  wall(x0, z1, x1, z1); wall(x0, z0, x1, z0); wall(x0, z0, x0, z1); wall(x1, z1, x1, -69.4); wall(x1, -74.6, x1, z0);
  // Gable ends: the whole photo; the one to the clearing leaves room for the entrance.
  const gable = (x: number, za: number, zb: number, y0: number) => { const u = (z: number) => (z1 - z) / (z1 - z0), top = 12.5; B.quad('glasshouse', [x, y0, za], [x, y0, zb], [x, top, zb], [x, top, za], [u(za), y0 / top, u(zb), 1]); };
  gable(x0, z1, z0, 0.2); gable(x1, z1, -69.4, 0.2); gable(x1, -69.4, -74.6, 3.9); gable(x1, -74.6, z0, 0.2);
  B.box('metal', x1, 3.9, -72, 0.16, 0.16, 5.4, { color: iron });
  for (let i = 0; i <= 13; i++) {
    const x = x0 + ((x1 - x0) * i) / 13;
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const a = (k / 4) * W, b = ((k + 1) / 4) * W, y = (t: number) => eave + 0.9 + Math.sin(t) * 5.6, z = (t: number) => -72 + s * Math.cos(t) * 18, l = Math.hypot(y(b) - y(a), z(b) - z(a)); B.box('metal', x, (y(a) + y(b)) / 2, (z(a) + z(b)) / 2, 0.13, 0.13, l, { color: iron, pitch: s * Math.atan2(y(b) - y(a), Math.abs(z(b) - z(a))) }); }
    if (i % 3 === 1) L.ivy(x + 1.5, 6.2, z1 - 0.1, Math.PI, 5); if (i % 3 === 2) L.ivy(x + 1.5, 6.1, z0 + 0.1, 0, 5.4);
  }
  for (const z of [-63, -72, -81]) B.box('metal', (x0 + x1) / 2, z === -72 ? 11.8 : 10.9, z, x1 - x0, 0.12, 0.12, { color: iron });
  for (const [x, z, w, d] of [[-49.4, -65.6, 6.6, 1.5], [-49, -80.6, 7, 1.5], [-63, -64.6, 8, 1.5], [-63.4, -75, 7, 1.5], [-63, -85.6, 8, 1.5], [-75.4, -70, 1.5, 9], [-48.4, -87, 5, 1.2]]) {
    L.block('concrete', x, 0.46, z, w, 0.92, d, { color: mossy, bevel: 0.05 });
    for (let i = 0; i < (w + d) * 1.5; i++) { const r = rng(); if (z !== -87) G.add(r < 0.26 ? 'fern' : r < 0.44 ? 'azalea' : r < 0.66 ? 'monstera' : r < 0.84 ? 'glowplant' : 'bamboo', x + (rng() - 0.5) * (w - 0.5), z + (rng() - 0.5) * (d - 0.5), r > 0.84 ? 0.42 : 0.9, 0.88, 1, true); }
  }
  B.lamp(-43, 2, -60, GREEN, 1.6, 8); B.lamp(-70, 2, -59, GREEN, 1.6, 8);

  // ---- station -------------------------------------------------------------------------------------
  hedge(36.5, -67, 40, -67, Math.PI); hedge(36.5, -73, 40, -73, 0);
  hedge(40, -52, 40, -67, W); hedge(40, -73, 40, -90, W); hedge(40, -52, 78, -52, Math.PI); hedge(40, -90, 78, -90, 0); hedge(78, -52, 78, -90, -W);
  L.block('concrete', 60, 0.21, -76, 28, 0.42, 9, { color: conc, tile: 4, cuts: 2 });
  B.box('orange', 60, 0.43, -80.1, 28, 0.02, 0.2);
  for (const x of [50, 60, 70]) { L.block('metal', x, 2.4, -73, 0.34, 4, 0.34); B.box('metal', x, 4.5, -75.6, 0.2, 0.2, 6.4, { pitch: -0.05 }); }
  B.box('panels', 60, 4.75, -76, 26, 0.22, 7.6, { tile: 5, color: conc }); S.add(60, 4.75, -76, 26, 0.3, 7.6);
  L.ivy(52, 4.9, -72.2, 0, 8); L.ivy(66, 4.9, -72.2, 0, 7); L.ivy(60, 4.9, -72.2, 0, 5);
  L.sign(60, 3.9, -72.3, 5, 0.8, { lines: ['Park line, stop 7'], back: '#10201a', ink: '#eafff0', worn: 0.45, glow: 0.5 });
  // The stranded train on its beam.
  for (const e of [-0.9, 0.9]) B.box('rust', 59, 0.12, -84.6 + e, 38, 0.24, 0.16);
  for (let x = 41; x < 78; x += 1.4) B.box('dark', x, 0.05, -84.6, 0.34, 0.1, 2.9);
  L.model('train', 52.2, 2.3, -84.6, Math.PI / 2); L.model('train', 67.6, 2.3, -84.6, -Math.PI / 2);
  S.add(60, 2, -84.6, 31, 4.4, 3.4);
  // Stairs to the underground; the fourth mission starts down there.
  B.quad('metro', [68.4, 0, -54.6], [55.6, 0, -54.6], [55.6, 5.05, -54.6], [68.4, 5.05, -54.6], [0, 0, 1, 1]); S.add(62, 2.5, -53.6, 12.8, 5, 2);
  L.sign(62, 3.62, -54.68, 2.1, 0.4, { lines: ['City reactor'], back: '#1a201c', ink: '#d8efe0', worn: 0.4, glow: 0.35 }, Math.PI);
  L.barrier(52, -66, 0.3); L.barrier(64, -65, -0.2); L.crate(47, -76.6, 1.1, 0.2, 0.42); L.crate(73, -76, 0.92, 0.1, 0.42); L.crate(66.4, -74.6, 1.2, 0.5, 0.42); L.car(47, -57, 0.6, 0xd8d2c0); L.block('panels', 55, 1, -76.4, 1.2, 1.2, 3, { tile: 3, bevel: 0.05 });
  L.trunk(75, -86.8, 0.9, 14, 4); L.trunk(43.4, -87.2, 0.9, 14, 4);

  // ---- grove ---------------------------------------------------------------------------------------
  hedge(-9, -102.5, -9, -111, W); hedge(9, -102.5, 9, -111, -W); hedge(-31, -111, -9, -111, Math.PI); hedge(9, -111, 31, -111, Math.PI);
  hedge(-31, -111, -31, -172, W); hedge(31, -111, 31, -172, -W); hedge(-31, -172, 31, -172, 0);
  L.block('concrete', 0, 0.2, -157, 11, 0.4, 9, { color: conc, tile: 4, bevel: 0.05, cuts: 2 });
  S.add(0, 4.4, -159, 4.4, 8.8, 3.6);
  // The photographed mast on four sides of its column.
  for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const w = 5.2, o = 1, x = dx * o, z = -159 + dz * o, a: V = [x - dz * w, 0.2, z + dx * w * -1], b: V = [x + dz * w, 0.2, z - dx * w * -1], top = 31;
    if (dx) { a[2] = z + dx * w; b[2] = z - dx * w; }
    B.quad('emitter', a, b, [b[0], top, b[2]], [a[0], top, a[2]], [0, 0, 1, 1], [1, 1, 1], 6);
  }
  B.box('panels', 0, 33.4, -159, 2.3, 4.8, 2.3, { tile: 4, color: [0.8, 0.84, 0.8] }); B.box('glowGreen', 0, 36, -159, 0.3, 0.5, 0.3);
  for (const s of [-1, 1]) B.lamp(s * 2.4, 3, -156.6, GREEN, 1.6, 12);
  for (const p of P.pillars) { L.block('concrete', p.x, 2.6, p.z, 2.3, 5.2, 2.3, { color: conc, bevel: 0.16, tile: 4, cuts: 1.6 }); L.ivy(p.x, 5.2, p.z + 1.16, 0, 3); L.ivy(p.x + (p.x > 0 ? -1.16 : 1.16), 5.2, p.z, p.x > 0 ? -W : W, 3); }
  for (const [x, z, r] of [[-26.4, -116, 1], [26.6, -119.5, 1.1], [-26, -166, 1.3], [26, -166.4, 1.2]]) L.trunk(x, z, r, 17, 5);

  // ---- growth --------------------------------------------------------------------------------------
  for (const [x, z, r] of P.cover) for (let i = 0; i < r * r * 2.1; i++) {
    const a = rng() * 6.283, d = Math.sqrt(rng()) * r, k = rng();
    G.add(k < 0.62 ? 'pampas' : k < 0.86 ? 'fern' : 'grass', x + Math.cos(a) * d, z + Math.sin(a) * d, k < 0.62 ? 0.95 : 1.5, 0, 1, true);
  }
  const scatter = (n: number, ax: number, az: number, bx: number, bz: number) => { for (let i = 0; i < n; i++) { const x = ax + rng() * (bx - ax), z = az + rng() * (bz - az), k = rng(); if (Math.hypot(x, z + 84.5) < 9 || Math.hypot(x, z + 73) < 4 || (x > 45 && z < -71 && z > -90)) continue; G.add(k < 0.6 ? 'grass' : k < 0.85 ? 'fern' : k < 0.95 ? 'azalea' : 'bush', x, z, 1); } };
  for (const [x, z, n] of [[-27, -80, 5], [28, -88, 5], [-5, -100, 4], [9, -99, 4], [-30, -48, 4], [31, -57, 4], [-46, -86, 4], [-77, -58, 4], [42, -76, 4], [76, -80, 4], [-28, -128, 5], [28, -142, 5], [-9, -165, 5], [10, -166, 5], [-12.8, -30, 3], [13, -12, 3]]) {
    for (let i = 0; i < n; i++) G.add('glowplant', x + (rng() - 0.5) * 3.4, z + (rng() - 0.5) * 3.4, 1, 0, 1, true);
    B.lamp(x, 0.9, z, new THREE.Color(0.3, 1, 0.8), 1.5, 6);
  }
  for (let i = 0; i < 70; i++) { const a = rng() * 6.283, c = [[0, -73, 5, 30], [0, -140, 17, 28]][i % 2]; const d = c[2] + rng() * (c[3] - c[2]), x = c[0] + Math.sin(a) * d, z = c[1] + Math.cos(a) * d; if (Math.hypot(x, z + 84.5) > 9.5 && z < -46) G.add('monstera', x, z, 0.9); }
  scatter(170, -14, -43, 14, 12); scatter(330, -33, -101, 33, -45); scatter(120, 41, -89, 77, -53); scatter(70, -79, -89, -40, -55); scatter(230, -30, -171, 30, -104);
  for (const [n, x, z, k] of [['beech', -12.6, -9, 0.8], ['pine', 12.8, -35, 0.8], ['beech', 12.6, -46.4, 1], ['bamboo', -13.4, -42, 0.8], ['beech', -28, -88, 1.1], ['pine', 30.4, -61, 1], ['bamboo', 24, -65, 0.8], ['beech', 50, -55, 0.9], ['pine', 74, -70, 0.8], ['beech', -27.4, -147, 1.1], ['pine', 27.6, -151, 1.1], ['bamboo', -19, -168, 0.9], ['bamboo', 18, -169, 0.9]] as const) { G.add(n, x, z, k, 0, 1, true); if (n !== 'bamboo') S.add(x, 2, z, 0.6, 4, 0.6); }

  // Towers in the haze.
  for (const [x, z, w, d, h] of [[-62, -22, 26, 28, 60], [64, -18, 24, 26, 72], [-106, -78, 26, 30, 64], [106, -92, 26, 30, 70], [-64, -132, 28, 26, 46], [62, -130, 26, 30, 62]]) {
    L.farTower(x, z, w, d, h);
    for (let i = 0; i < 4; i++) { const front = Math.abs(x) > 45; L.ivy(front ? x - (Math.sign(x) * w) / 2 : x + (rng() - 0.5) * w * 0.7, h * (0.35 + rng() * 0.6), front ? z + (rng() - 0.5) * d * 0.7 : z + d / 2, front ? (x > 0 ? -W : W) : 0, 14 + rng() * 9); }
  }
  B.lamp(P.relays[2].x, 3.6, -76, CYAN, 1.2, 9);
  L.finish();
  return { level: L, nav: [-82, -174, 164, 192], sky: B.sky, roofs: [], cover: P.cover, hall: (z, x) => x > 46 && x < 74 && z > -80.6 && z < -71.4, gate,
    view: (t) => [Math.sin(t) * 5 - 3, 2 + Math.sin(t * 1.2) * 0.5, -48 + Math.sin(t * 0.6) * 3, 0.05 + Math.sin(t * 0.7) * 0.2, 0.12] };
}
