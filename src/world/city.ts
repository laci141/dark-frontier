// Map of Mission 1. The player walks towards -z:
//    8 ..  -36   landing street: the crashed transport and the suit pod
//  -36 .. -100   avenue: first contact
// -100 .. -130   gate square: power puzzle
// -130 .. -192   service tunnel
// -192 .. -268   relay plaza: terminal and the Warden
import type * as THREE from 'three';
import { CYAN, ORANGE } from '../render/look';
import { Level, type Detail, type Skin } from './level';
import type { Box, Colliders } from './collision';
import type { Place } from './place';
import { clamp } from '../core/math';

export const TUNNEL = { x: 7, z0: -131, z1: -192, h: 5.2 };

export const PLACES = {
  start: { x: 0.5, z: 3 }, pod: { x: -5.4, z: -20 }, fenceZ: -36,
  relays: [{ x: 23.5, z: -109, y: 2.7 }, { x: -24, z: -114, y: 0 }, { x: 11.5, z: -125.5, y: 0 }],
  hazard: { x: -19.4, z: -114, wide: 7.4 },
  gate: { z: -131, half: 3.4 }, exit: { z: -192, half: 3.4 },
  rifle: { x: 7.6, z: -30.5, y: 0.75 }, cannon: { x: -4.9, z: -160, y: 1.1 }, rail: { x: 0.8, z: -213, y: 1.3 },
  supplies: [{ x: -9.1, z: -57.1, y: 2.2 }, { x: 5.3, z: -155.1, y: 2.2 }, { x: -20.6, z: -226, y: 1.3 }, { x: 22, z: -229, y: 1.3 }],
  terminal: { x: 0, z: -246, y: 0.9 },
  logs: [{ x: -8.2, z: -24.3, y: 1 }, { x: 3.1, z: -103.6, y: 0.75 }, { x: 5.4, z: -172, y: 1.22 }],
};

export interface City extends Place { fence: Box; gate: Box; exit: Box; seal: Box; leaves: THREE.Mesh[] }

const indoor = (x: number, y: number, z: number) => {
  if (Math.abs(x) > TUNNEL.x + 0.5 || y > TUNNEL.h + 0.3 || z > TUNNEL.z0 + 0.6 || z < TUNNEL.z1 - 0.6) return 1;
  // The south door is shut for a long time; most of the daylight comes in from the plaza.
  const south = Math.max(0, TUNNEL.z0 - z), north = Math.max(0, z - TUNNEL.z1);
  return clamp(0.5 * Math.exp(-south / 4) + Math.exp(-north / 7) + 0.035, 0, 1);
};

export function buildCity(detail: Detail, solid: Colliders): City {
  const L = new Level(2049, detail, solid), B = L.batch, G = L.garden, S = L.solid, rng = L.rng;
  B.sky = indoor;
  const north = -Math.PI, east = Math.PI / 2, west = -Math.PI / 2;

  // Ground, pavements and kerbs.
  for (let z = 24; z > -330; z -= 22) for (let x = -88; x < 88; x += 22) {
    const cuts = Math.abs(x + 11) < 40 && z < -90 && z > -290 ? 3.7 : 11;
    B.quad('ground', [x, 0, z], [x + 22, 0, z], [x + 22, 0, z - 22], [x, 0, z - 22], [0, 0, 1, 1], [1, 1, 1], cuts);
  }
  for (const s of [-1, 1]) for (let z = 12; z > -99; z -= 9) {
    const t = 0.55 + rng() * 0.12;
    B.box('concrete', s * 13.6, 0.08, z - 4.5, 5.2, 0.17, 8.96, { tile: 4.5, color: [t, t, t * 0.96], skip: 'y' });
  }
  for (const s of [-1, 1]) S.add(s * 13.6, 0.08, -43.5, 5.2, 0.17, 111);

  // The avenue: five blocks a side with alleys closed by rubble.
  const row = (s: number, z: number, d: number, floors: number, seed: number, ruin: number, skin: Skin) =>
    L.building({ x: s * 27.5, z, w: 23, d, floors, seed, ruin, skin, faces: s > 0 ? 'xzZ' : 'XzZ' });
  row(-1, -2, 25, 11, 11, 0.55, 'balcony'); row(1, 0, 27, 15, 12, 0.25, 'glass');
  row(-1, -31, 25, 17, 13, 0.35, 'facade'); row(1, -32, 28, 9, 14, 0.8, 'balcony');
  row(-1, -61, 27, 13, 15, 0.35, 'facade'); row(1, -63, 26, 18, 16, 0.4, 'glass');
  row(-1, -87, 18, 20, 17, 0.2, 'glass'); row(1, -89, 18, 12, 18, 0.6, 'balcony');
  for (const [s, z] of [[-1, -17], [1, -16.5], [-1, -46], [1, -48], [-1, -76.5], [1, -78]]) {
    L.rubble(s * 19, z, 3.2, 2.6);
    S.add(s * 20, 3, z, 6, 6, 6);
    G.add('bush', s * 16.6, z + 1.5, 1.2); G.add('bush', s * 16.9, z - 1.4, 1);
  }
  // South end: a collapsed tower lies across the street.
  L.building({ x: 0, z: 27, w: 40, d: 14, floors: 8, seed: 21, ruin: 0.9, skin: 'facade', faces: 'z' });
  for (let i = -3; i <= 3; i++) L.rubble(i * 4.6, 13 + (i % 2) * 1.2, 3.6, 3.4 - Math.abs(i) * 0.2);
  S.add(0, 3, 13.4, 36, 6, 5);

  L.gantry(-27, 11.6, ['Meridian Avenue', 'Sector 9'], ['Relay plaza  ↑', 'Research gate  ↑']); L.gantry(-93, 11.6, ['Research gate', '40 m'], ['Restricted zone', 'Suit required'], 7.8);
  L.skybridge(-60, 16.2, 21, false); L.overpass(-77.4);
  for (let i = 0; i < 7; i++) {
    const z = 4 - i * 15.5;
    L.lampPost(-11.4, z, 1, i === 2 ? 0.16 : 0, i === 5); L.lampPost(11.4, z - 7, -1, i === 3 ? -0.22 : 0, i === 0);
  }

  // Crashed transport by the pod.
  L.container(-8.2, -12.6, 0.5, [0.5, 0.56, 0.6]); L.container(8.2, -7, -0.25, [0.62, 0.46, 0.36]);
  L.car(5.6, -15.5, 0.5, 0xffffff); L.car(-2.8, 7.6, 2.4, 0x8a9298);
  L.crate(-3.1, -14.8, 1.2, 0.4); L.crate(-8.2, -24.3, 1, 0.2); L.crate(7.6, -30.5, 0.75, 0.6);
  L.rubble(9, -23, 1.9, 0.8);

  // Fence line from house to house (16 m each way): only the laser wall between the pylons opens.
  for (const s of [-1, 1]) {
    L.block('panels', s * 3.2, 1.7, -36, 0.9, 3.4, 0.9, { tile: 3, bevel: 0.08, color: [0.6, 0.62, 0.64] });
    for (const x of [5.4, 8.6, 11.2]) L.barrier(s * x, -36 + (rng() - 0.5) * 0.3, (rng() - 0.5) * 0.12);
    S.add(s * 9.8, 2, -36, 12.4, 4, 0.7);
    L.barrier(s * 14.4, -36, 0);
    for (const x of [3.8, 6.8, 9.8, 12.8, 15.85]) B.box('metal', s * x, 1.8, -36, 0.16, 3.6, 0.16);
    for (const y of [1.2, 3.35]) B.box('metal', s * 9.8, y, -36, 12.4, 0.1, 0.1);
    for (let x = 4.05; x < 15.8; x += 0.25) B.box('metal', s * x, 2.25, -36, 0.045, 2.3, 0.045);
  }
  const fence = S.add(0, 1.7, -36, 5.6, 3.4, 0.4, 0, true);

  // The avenue: cover for the first fight.
  L.container(-6.4, -51, 0.1, [0.44, 0.52, 0.56]); L.container(7.3, -60, 1.35, [0.66, 0.6, 0.48]);
  L.container(7.4, -60.1, 1.25, [0.46, 0.52, 0.5], 2.7);
  L.car(3.4, -46.5, 2.9, 0xb06a55); L.car(-3.8, -63, 1.0, 0xf2f2ee); L.car(5.4, -72, 0.2, 0x7f9aa6); L.car(-9.2, -71, 0.12, 0xd8d2c0); L.car(-1.2, -88, 1.8, 0xa9ab8c, 0.0);
  for (const [x, z, y] of [[0.5, -54, 0.1], [-2.6, -57.5, 0.5], [3.4, -66, -0.2], [-6.5, -68.5, 0], [7, -82, 0.4], [-5.4, -92, -0.1], [3.6, -94, 0.1]]) L.barrier(x, z, y);
  L.crate(-9, -57, 1.3, 0.3); L.crate(-9.1, -57.1, 0.9, 0.9, 1.3); L.crate(9.6, -88, 1.3, 0.5);
  L.rubble(-9.6, -41.5, 2, 1); L.rubble(9.5, -47, 2.2, 1.1); L.rubble(-9.5, -83.5, 2.2, 0.9); L.rubble(9.4, -77, 1.6, 0.6);

  // Gate square: the street opens to both sides.
  const wall: [number, number, number] = [0.72, 0.75, 0.77];
  L.building({ x: -42, z: -114, w: 18, d: 34, floors: 14, seed: 31, ruin: 0.45, skin: 'balcony', faces: 'XZ' });
  L.building({ x: 42, z: -114, w: 18, d: 34, floors: 10, seed: 32, ruin: 0.7, skin: 'glass', faces: 'xZ' });
  for (const s of [-1, 1]) {
    // The big wall with its buttresses; behind it lies the research district.
    L.block('panels', s * 18.7, 7, -133.5, 30.6, 14, 5, { tile: 7, color: wall });
    for (let x = 12; x < 34; x += 7) {
      L.block('concrete', s * x, 6, -130.6, 1.5, 12, 1.4, { color: [0.62, 0.62, 0.6], bevel: 0.12 });
      B.box('dark', s * x, 6.5, -129.86, 0.14, 7, 0.06);
    }
    B.box('glowCyan', s * 4.7, 3.4, -129.76, 0.1, 3.6, 0.05); B.lamp(s * 4.7, 3.6, -128.6, CYAN, 2.4, 12);
    L.ivy(s * 15, 14.2, -130.9, 0, 12); L.ivy(s * 27, 14, -130.9, 0, 14); L.ivy(s * 9.5, 13.9, -130.9, 0, 7); L.ivy(s * 7, 8.2, -130.8, 0, 3.4);
  }
  L.block('panels', 0, 9.8, -133.5, 7, 8.4, 5, { tile: 7, color: wall });
  L.gatehouse(-130.85);
  const leaves = L.gateLeaves(-131.5);
  L.sign(0, 7.35, -129.66, 5.6, 0.95, { lines: ['Research district'], back: '#1a2024', ink: '#d9f3f7', worn: 0.35, glow: 0.7 });
  const gate = S.add(0, 2.75, -131.6, 6.9, 5.5, 0.8);

  // Relay 1 stands on a raised deck reached over crates, relay 2 behind a live cable, relay 3 by the gate.
  L.block('concrete', 23.5, 1.35, -109, 7, 2.7, 6.4, { color: [0.6, 0.6, 0.57], tile: 4 });
  for (const [x, z, sx, sz] of [[27, -109, 0.08, 6.4], [23.5, -112.2, 7, 0.08]]) for (const y of [3.2, 3.7]) B.box('metal', x, y, z, sx, 0.06, sz);
  L.crate(3.1, -103.6, 0.75, 0.3); L.crate(18.9, -107.6, 0.9, 0.1); L.crate(19.1, -109.6, 1.8, 0.04); L.crate(17.4, -109.4, 0.9, 0.5);
  L.block('concrete', -24, 2.4, -118, 13, 4.8, 1, { color: [0.58, 0.58, 0.56] }); L.block('concrete', -24, 2.4, -110, 13, 4.8, 1, { color: [0.58, 0.58, 0.56] });
  L.block('concrete', -24.6, 4.95, -114, 12, 0.5, 9, { color: [0.55, 0.55, 0.53] });
  L.ivy(-23, 5.2, -109.45, 0, 8); L.ivy(-18.5, 5.1, -114, east, 7.5);
  B.lamp(-24, 3.6, -114, ORANGE, 1.6, 9);
  L.block('panels', 14.6, 1.5, -126, 0.4, 3, 4.6, { tile: 3 }); L.block('panels', 11.5, 3.1, -126, 6.6, 0.25, 4.8, { tile: 3 });
  L.block('metal', 8.4, 1.5, -124, 0.25, 3, 0.25); L.block('metal', 14.4, 1.5, -123.9, 0.25, 3, 0.25);
  L.vehicle('truck', -9.6, -106, 0.35); L.container(9.8, -115, 1.2, [0.5, 0.56, 0.58]);
  L.car(1.8, -108, 0.9, 0xe8e6da); L.vehicle('wreck', -14, -124.4, 1.7);
  L.barrier(-4, -115, 0.1); L.barrier(3.2, -118.4, -0.1); L.barrier(-9.5, -121, 0.8); L.barrier(16.4, -118, 1.4);
  L.rubble(-30, -104, 3, 2); L.rubble(30.4, -121, 3, 2); L.rubble(-29.5, -124.5, 2.6, 1.4);
  for (const s of [-1, 1]) { S.add(s * 24, 4, -98.4, 17, 8, 1); L.rubble(s * 19.5, -99, 2.6, 2.2); L.rubble(s * 25, -99.6, 3.2, 3); L.rubble(s * 31, -99.4, 3, 2.6); }

  // Service tunnel.
  {
    const { x, z0, z1, h } = TUNNEL, len = z0 - z1, mid = (z0 + z1) / 2, dim: [number, number, number] = [0.75, 0.78, 0.8];
    for (const s of [-1, 1]) {
      B.box('panels', s * (x + 0.5), h / 2, mid, 1, h, len, { tile: 5, color: dim, cuts: 1.6, skip: 'yYzZ' });
      S.add(s * (x + 0.5), h / 2, mid, 1, h, len);
      B.box('dark', s * (x - 0.12), 0.25, mid, 0.24, 0.5, len);
      for (const [y, r] of [[4.4, 0.12], [4.1, 0.08], [3.9, 0.06]]) B.box('metal', s * (x - 0.2), y, mid, r * 2, r * 2, len);
      for (let i = 0; i < 6; i++) {
        const z = z0 - 5 - i * 10;
        L.block('concrete', s * (x - 0.35), h / 2, z, 0.9, h, 1.1, { color: [0.6, 0.6, 0.6], cuts: 1.6 });
        const on = (i + (s > 0 ? 1 : 0)) % 2 === 0;
        B.box(on ? (i > 2 ? 'glowOrange' : 'glowCyan') : 'dark', s * (x - 0.03), 2.6, z - 5, 0.08, 0.1, 3.4);
        if (on) B.lamp(s * (x - 0.7), 2.6, z - 5, i > 2 ? ORANGE : CYAN, 3.4, 11);
      }
    }
    B.box('concrete', 0, h + 0.4, mid, x * 2 + 2, 0.8, len, { tile: 5, color: [0.55, 0.56, 0.57], cuts: 2, skip: 'zZ' });
    S.add(0, h + 0.4, mid, x * 2 + 2, 0.8, len);
    B.box('panels', 0, 0.02, mid, x * 2, 0.04, len, { tile: 4.4, color: [0.34, 0.36, 0.38], cuts: 1.6, skip: 'yxXzZ' });
    for (let i = 0; i < 6; i++) { const z = z0 - 8 - i * 9.6; B.box(i === 1 || i === 4 ? 'glowWhite' : 'dark', 0, h - 0.06, z, 2.6, 0.08, 0.4); if (i === 1 || i === 4) B.lamp(0, h - 0.5, z, CYAN.clone().lerp(ORANGE, 0.25).addScalar(0.35), 4.2, 13); }
    // Machinery and crates as cover; the side bays hide the pick-ups.
    L.block('panels', -4.9, 1.1, -143, 2.4, 2.2, 3.2, { tile: 3, bevel: 0.06, cuts: 1.2 }); L.block('panels', 3.2, 0.6, -149, 2.6, 1.2, 1.4, { tile: 3, bevel: 0.06, yaw: 0.1 });
    L.crate(5.4, -141, 1.2, 0.2); L.crate(5.2, -155, 1.3, 0.5); L.crate(5.3, -155.1, 0.9, 0.1, 1.3); L.crate(-1.2, -156.5, 1.2, 0.7);
    L.block('panels', -4.9, 0.55, -160, 2.2, 1.1, 1.3, { tile: 3, bevel: 0.05 }); L.block('panels', 5.4, 0.55, -172, 1.8, 1.1, 1.2, { tile: 3, bevel: 0.05 });
    L.block('panels', 1.2, 1.2, -167, 1.8, 2.4, 1.8, { tile: 3, bevel: 0.06 }); L.crate(-4.6, -174, 1.3, 0.3); L.barrier(-0.6, -180, 0); L.crate(4.7, -184, 1.3, 0.1);
    for (let i = 0; i < 10; i++) L.ivy((i % 2 ? 1 : -1) * (x - 0.02), 4.9, z1 + 2 + i * 1.7, i % 2 ? west : east, 2.6 + rng() * 2, 0.7 - i * 0.05);
    for (let i = 0; i < 26; i++) { const z = z1 + rng() ** 2 * 16; G.add(rng() < 0.6 ? 'grass' : 'fern', (rng() < 0.5 ? -1 : 1) * (4.6 + rng() * 1.6), z, 0.8, 0, indoor(0, 1, z)); }
  }

  // Relay plaza.
  for (const s of [-1, 1]) {
    L.block('panels', s * 18.7, 6, -194, 30.6, 12, 4, { tile: 7, color: [0.66, 0.69, 0.71] });
    for (let i = 0; i < 4; i++) L.ivy(s * (8 + i * 7.4), 12.1, -196.1, north, 8 + rng() * 4);
    L.building({ x: s * 43, z: -214, w: 20, d: 34, floors: s > 0 ? 9 : 16, seed: 40 + s, ruin: 0.5, skin: s > 0 ? 'balcony' : 'glass', faces: s > 0 ? 'xzZ' : 'XzZ' });
    L.building({ x: s * 43, z: -250, w: 20, d: 32, floors: s > 0 ? 19 : 8, seed: 50 + s, ruin: s > 0 ? 0.3 : 0.8, skin: s > 0 ? 'glass' : 'facade', faces: s > 0 ? 'xzZ' : 'XzZ' });
    L.building({ x: s * 24, z: -279, w: 26, d: 18, floors: s > 0 ? 7 : 12, seed: 60 + s, ruin: 0.75, skin: s > 0 ? 'facade' : 'balcony', faces: s > 0 ? 'xZ' : 'XZ' });
    L.rubble(s * 33, -232, 3.4, 2.6); S.add(s * 36, 3, -232, 6, 6, 6);
  }
  L.block('panels', 0, 8.8, -194, 7, 6.4, 4, { tile: 7, color: [0.66, 0.69, 0.71] });
  L.ivy(-2, 5.7, -196.1, north, 6); L.ivy(3, 5.6, -196.1, north, 4);
  for (let i = -2; i <= 2; i++) L.rubble(i * 4, -274, 3, 2.8);
  S.add(0, 3, -275, 24, 6, 4);
  const exit = S.add(0, 2.75, -193, 6.9, 5.5, 0.6); exit.active = false;
  const seal = S.add(0, 2.75, -190.5, 14, 5.5, 0.6); seal.active = false;

  // The relay mast on its stepped base.
  L.block('concrete', 0, 0.225, -247, 17, 0.45, 13, { color: [0.62, 0.62, 0.6], tile: 5, bevel: 0.05 });
  L.block('concrete', 0, 0.675, -248, 12, 0.45, 9, { color: [0.66, 0.66, 0.63], tile: 5, bevel: 0.05 });
  L.block('panels', 0, 5, -250.5, 3.4, 10, 3, { tile: 5, bevel: 0.2, color: [0.8, 0.82, 0.83] });
  for (const s of [-1, 1]) { B.box('glowCyan', s * 1.72, 5, -249.6, 0.05, 7.6, 0.12); B.lamp(s * 2.6, 3, -249, CYAN, 1.6, 9); L.block('metal', s * 4.4, 2.2, -250.6, 0.5, 4.4, 0.5); B.box('metal', s * 2.8, 5.6, -250.6, 4.6, 0.3, 0.3, { roll: s * -0.9 }); }
  for (let i = 0; i < 5; i++) { const y = 10 + i * 5.2, w = 2.2 - i * 0.34; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.box('metal', a * w * 0.5, y + 2.6, -250.5 + b * w * 0.5, 0.16, 5.4, 0.16); B.box('metal', 0, y + 5.2, -250.5, w, 0.16, w); B.box('metal', 0, y + 2.6, -250.5 + w * 0.5, 0.08, 5.8, 0.08, { roll: 0.36 }); }
  B.box('glowOrange', 0, 36.4, -250.5, 0.3, 0.5, 0.3);

  // Cover on the plaza: low walls, planters and wrecks around an open middle.
  for (const [x, z, y, l] of [[-9, -207, 0.1, 5], [9, -206, -0.1, 5], [-16, -219, 1.4, 5], [16, -221, 1.7, 5], [-8.5, -226, 0, 4.4], [8.8, -228, 0.1, 4.4], [-18, -236, 0.5, 5], [19, -238, -0.5, 5]]) {
    L.block('concrete', x, 0.65, z, l, 1.3, 1.3, { yaw: y, color: [0.66, 0.66, 0.63], bevel: 0.08, tile: 4 });
    const n = 5;
    for (let i = 0; i < n; i++) { const t = (i / (n - 1) - 0.5) * (l - 1); G.add(rng() < 0.5 ? 'fern' : 'azalea', x + Math.cos(y) * t, z - Math.sin(y) * t, 0.75, 1.28); }
  }
  L.vehicle('truck', -22, -209, 0.7); L.container(23, -212, 2.2, [0.64, 0.5, 0.38]);
  L.car(-13, -231, 0.6, 0xd4d8da); L.vehicle('wreck', 14, -214, 2.6); L.crate(0.8, -213, 1.3, 0.3); L.crate(-20.6, -226, 1.3, 0.1); L.crate(22, -229, 1.3, 0.8);

  // ---- growth ----
  for (let i = 0; i < 300; i++) {
    const s = rng() < 0.5 ? -1 : 1, z = 10 - rng() * 108, near = rng();
    const x = s * (near < 0.45 ? 10.3 + rng() * 0.9 : near < 0.8 ? 14.6 + rng() * 1.3 : 6 + rng() * 4);
    const y = Math.abs(x) > 11 ? 0.17 : 0;
    const pick = rng();
    G.add(pick < 0.62 ? 'grass' : pick < 0.8 ? 'fern' : pick < 0.93 ? 'azalea' : 'pampas', x, z, 0.85, y);
  }
  for (const [n, x, z, k] of [['beech', -14, -8, 0.8], ['beech', 14.2, -40, 0.72], ['pine', -13.9, -41, 0.75], ['beech', -14, -66, 0.9], ['pine', 14.1, -56, 0.7], ['beech', 14, -84, 0.85], ['bamboo', -14.6, -30, 0.7], ['bamboo', 14.6, -20, 0.75], ['beech', -27, -104, 0.9], ['pine', 28, -103, 0.9], ['beech', 32, -115, 0.9], ['beech', -31, -204, 1], ['pine', 31, -204, 1], ['beech', 30, -243, 1.05], ['beech', -30, -246, 0.9], ['pine', -29, -266, 1], ['pine', 29, -266, 1], ['bamboo', -25, -200, 0.8], ['bamboo', 26, -199, 0.8]] as const) {
    G.add(n, x, z, k, Math.abs(x) < 16 && z > -99 ? 0.17 : 0, 1, true);
    if (n !== 'bamboo') S.add(x, 2, z, 0.6, 4, 0.6);
    for (let i = 0; i < 6; i++) G.add(rng() < 0.6 ? 'grass' : 'fern', x + (rng() - 0.5) * 2.6, z + (rng() - 0.5) * 2.6, 0.9, Math.abs(x) < 16 && z > -99 ? 0.17 : 0);
  }
  for (let i = 0; i < 210; i++) {
    const plaza = rng() < 0.62, a = rng() * 6.283;
    const x = plaza ? Math.cos(a) * (20 + rng() * 12) : (rng() < 0.5 ? -1 : 1) * (12 + rng() * 20), z = plaza ? -232 + Math.sin(a) * (22 + rng() * 14) : -101 - rng() * 28;
    if (z > -197 && z < -129) continue;
    if (Math.abs(x) < 9 && z < -238) continue;
    const pick = rng();
    G.add(pick < 0.6 ? 'grass' : pick < 0.78 ? 'fern' : pick < 0.88 ? 'azalea' : pick < 0.95 ? 'pampas' : 'bush', x, z, 0.95);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
    const z = 6 - i * 11 - rng() * 5, f = 2 + Math.floor(rng() * 5);
    L.ivy(s * 15.9, BASE_Y + f * 3.6 * (rng() < 0.5 ? 0.6 : 1), z, s > 0 ? west : east, 7 + rng() * 6);
    if (rng() < 0.7) L.ivy(s * 15.3, 5.3, z - 4, s > 0 ? west : east, 4 + rng() * 3);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) L.ivy(s * 32.9, 8 + rng() * 14, -202 - i * 10, s > 0 ? west : east, 8 + rng() * 6);

  // Skyline close by.
  for (const [x, z, w, d, h] of [[-58, -40, 26, 30, 92], [60, -20, 24, 26, 74], [62, -80, 28, 26, 118], [-64, -96, 26, 30, 70], [-38, -166, 30, 40, 64], [40, -160, 30, 34, 96], [-74, -170, 26, 30, 130], [76, -214, 26, 30, 88], [-78, -232, 28, 30, 104], [-16, -334, 30, 24, 84], [34, -338, 26, 26, 128], [-62, -320, 30, 30, 96], [78, -300, 30, 30, 70], [6, 62, 40, 24, 90]]) L.farTower(x, z, w, d, h);

  S.add(-35, 6, -160, 4, 12, 330); S.add(35, 6, -160, 4, 12, 330);
  L.finish();
  return { level: L, nav: [-34, -276, 68, 290], sky: indoor, roofs: [], hall: (z: number) => z < TUNNEL.z0 && z > TUNNEL.z1, view: (t: number) => [Math.sin(t) * 3 - 2, 2.1 + Math.sin(t * 1.3) * 0.5, -41 + Math.sin(t * 0.7) * 4, -0.16 + Math.sin(t * 0.8) * 0.12, 0.13 + Math.sin(t * 0.9) * 0.03], fence, gate, exit, seal, leaves };
}
const BASE_Y = 5;
