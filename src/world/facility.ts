// Map of Mission 4, the city reactor. Everything lies under ground; forward is -z.
//    platform   z   12 .. -38     underground station with a stranded train
//    tunnel     z  -38 .. -108    dark railway tunnel, first Mites
//    security   z -108 .. -148    hall with the signal lock
//    lift       z -148 .. -166    freight lift in its shaft
//    deep       z -166 .. -228    corridor with steam jets; nest (west) and workshop (east)
//    reactor    z -228 .. -282    the core, later the arena
import * as THREE from 'three';
import { CYAN, ORANGE, VIOLET } from '../render/look';
import type { Colliders } from './collision';
import { Level, type Detail, type Door } from './level';
import type { Place } from './place';

type V = [number, number, number];
const HALLS: Array<[number, number, number, number, number]> = [
  // x0, z0, x1, z1, height
  [-14, -38, 14, 12, 7], [0.5, -108, 11.5, -38.5, 6], [-18, -148, 18, -108.5, 8], [-9, -166, 9, -148.5, 12],
  [-4.5, -228, 4.5, -166.5, 4.6], [-34, -212, -5, -188, 6], [5, -212, 34, -188, 6], [-26, -282, 26, -228.5, 15],
];
const inside = (x: number, z: number, m = 0.6) => HALLS.some(([a, b, c, d]) => x > a - m && x < c + m && z > b - m && z < d + m);

export const PLACES4 = {
  start: { x: -6, z: 8 }, core: { x: 0, z: -256 }, rail: 13,
  /** Panels of the signal lock and the mast that shows the order. */
  panels: [{ x: -14, z: -118 }, { x: 14, z: -118 }, { x: -14, z: -138 }, { x: 14, z: -138 }], mast: { x: 0, z: -128 },
  lift: { x: 0, z: -156.5 }, button: { x: 3.9, z: -156.5 },
  jets: [-176, -183, -190], rods: [{ x: -30, z: -200 }, { x: 30, z: -200 }], socket: { x: 3.6, z: -224.6 },
  vents: [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => ({ x: a * 12.4, z: -256 + b * 12.4 })), console: { x: 0, z: -277.4 },
  arena: [-25, -281, 25, -230] as [number, number, number, number],
  logs: [{ x: -11.6, y: 1.32, z: -21 }, { x: 15.6, y: 0.95, z: -145 }, { x: -9, y: 0.93, z: -209.6 }, { x: 22, y: 0.93, z: -190.6 }],
  supplies: [{ x: -12, y: 0.42, z: -34 }, { x: -15.6, y: 0, z: -146 }, { x: 0, y: 0, z: -170.4 }, { x: -7, y: 0, z: -190 }, { x: 31.6, y: 0, z: -209.6 }, { x: 23.6, y: 0, z: -232 }],
};
export interface Facility extends Place { doors: { security: Door; liftIn: Door; liftOut: Door; west: Door; east: Door; blast: Door } }

export function buildFacility(detail: Detail, solid: Colliders): Facility {
  const L = new Level(3307, detail, solid), B = L.batch, S = L.solid, rng = L.rng, P = PLACES4;
  const conc: V = [0.5, 0.5, 0.52], black: V = [0.95, 0.95, 1], cream: V = [0.86, 0.86, 0.84];
  // Only the stairs at the start let a little morning in.
  const sky = (x: number, y: number, z: number) => (inside(x, z) && y < 15.6 ? 0.045 + 0.34 * Math.exp(-Math.max(0, 12 - z) / 6) : 0.05);
  B.sky = sky;
  /** Light tube; a broken one stays dark. */
  const tube = (x: number, y: number, z: number, sx: number, sz: number, power: number, range: number, color = new THREE.Color(0.75, 0.88, 1), works = true) => {
    B.box(!works ? 'dark' : color === VIOLET ? 'glowViolet' : color === ORANGE ? 'glowOrange' : 'glowWhite', x, y, z, sx, 0.08, sz); if (works) B.lamp(x, y - 0.4, z, color, power, range);
  };
  const [platform, tunnel, security, shaft, deep, nest, shop, reactor] = HALLS.map(([x0, z0, x1, z1, h]) => ({ x0, z0, x1, z1, h }));

  // ---- platform ------------------------------------------------------------------------------------
  L.room({ ...platform, wall: 'tiles', floor: 'gravel', ceil: 'concrete', tint: cream, tile: 3.5, open: [{ side: 'n', at: 6, w: 10, h: 5.6 }] });
  L.block('terrazzo', -6.6, 0.21, -13, 14.8, 0.42, 50, { tile: 4.8, color: [0.9, 0.9, 0.88], cuts: 2 });
  B.quad('dots', [0.62, 0.427, 12], [0.62, 0.427, -38], [0.17, 0.427, -38], [0.17, 0.427, 12], [0, 0, 7, 1], [1, 1, 1], 2);
  for (let z = 5; z > -36; z -= 8) { L.block('tiles', -4.4, 3.5, z, 1.1, 7, 1.1, { tile: 3, color: cream, bevel: 0.06, cuts: 1.6 }); }
  for (const [z, on] of [[2, 1], [-7, 0], [-15, 1], [-24, 0], [-32, 0]]) tube(-9, 6.9, z, 0.4, 3.4, 3.4, 11, undefined, !!on);
  tube(6, 6.9, -28, 3, 0.4, 2, 9, ORANGE);
  // The stairs back up are blocked.
  for (let i = 0; i < 4; i++) L.rubble(-10 + i * 3.4, 10.2, 2.4, 2.4); L.rubble(8, 9.6, 3, 2.8); S.add(0, 2, 10.8, 28, 5, 2.6);
  L.sign(-4.4, 4.9, 3.2, 4.4, 0.7, { lines: ['City reactor, staff only'], back: '#16131c', ink: '#e8dcff', worn: 0.4, glow: 0.5 }); L.sign(-13.94, 3, -13, 6, 0.9, { lines: ['Park line, lower level'], back: '#173024', ink: '#eafff0', worn: 0.5, glow: 0.25 }, Math.PI / 2);
  L.model('train', 6.6, 2.3, -11, 0); S.add(6.6, 2, -11, 3.6, 4.4, 15);
  for (const [x, z] of [[-11.6, -21], [-8.6, -29]]) L.block('panels', x, 0.86, z, 1.1, 0.9, 2.2, { tile: 3, bevel: 0.05 });
  L.crate(-12.2, -5, 1.2, 0.2, 0.42); L.crate(-11.2, -4, 0.9, 0.7, 0.42); L.barrier(-8.4, -13.4, 0.2); L.barrier(9, -31, 1.3); L.crate(3.4, -34, 1.2, 0.3);

  // ---- tunnel --------------------------------------------------------------------------------------
  L.room({ ...tunnel, wall: 'tunnelwall', floor: 'gravel', ceil: 'concrete', tint: [0.8, 0.8, 0.82], tile: 6, open: [{ side: 's', at: 6, w: 10, h: 5.6 }, { side: 'n', at: 6, w: 4, h: 3.4 }] });
  for (const e of [-0.8, 0.8]) B.box('rust', 6 + e, 0.1, -48, 0.12, 0.2, 118);
  for (let z = 9; z > -106; z -= 1.5) B.box('dark', 6, 0.04, z, 2.6, 0.08, 0.32);
  for (let z = -44; z > -106; z -= 7) for (const s of [0.9, 11.1]) L.block('concrete', s, 3, z, 0.8, 6, 0.9, { color: [0.4, 0.4, 0.42], cuts: 2 });
  tube(1.2, 3, -57, 0.1, 1.2, 2, 8, ORANGE); tube(10.8, 3, -84, 0.1, 1.2, 2, 8, ORANGE); tube(6, 5.9, -105, 2.4, 0.4, 2.6, 9);
  L.container(8.6, -66, 0.1, [0.36, 0.38, 0.4]); L.crate(3, -72, 1.3, 0.2); L.crate(3.2, -73.4, 0.9, 0.6); L.rubble(9.4, -79, 1.8, 0.9); L.rubble(2.4, -92, 1.7, 0.8); L.barrier(7, -97, 0.15);

  // ---- security ------------------------------------------------------------------------------------
  L.room({ ...security, wall: 'reactorwall', tint: black, tile: 6, open: [{ side: 's', at: 6, w: 4, h: 3.4 }, { side: 'n', at: 0, w: 6, h: 3.8 }] });
  for (const [x, z] of [[-9, -114], [9, -114], [-9, -143], [9, -143]]) tube(x, 7.9, z, 3, 0.4, 9, 18);
  for (const s of [-1, 1]) for (const z of [-122, -134]) L.block('reactorwall', s * 7.4, 4, z, 1.5, 8, 1.5, { tile: 4, color: black, bevel: 0.12, cuts: 2 });
  for (const [x, z, w, d] of [[-3.6, -117, 3.4, 1.2], [4.6, -121, 1.2, 3.2], [-11.6, -128, 1.2, 4.4], [11.6, -128, 1.2, 4.4], [-4, -139, 3.6, 1.2], [5, -137, 3.2, 1.2], [15.6, -145, 1.6, 1.2]]) L.block('panels', x, 0.48, z, w, 0.96, d, { tile: 3, color: conc, bevel: 0.05 });
  L.block('reactorwall', 0, 0.3, -128, 3.2, 0.6, 3.2, { tile: 3, color: black, bevel: 0.08 });
  L.sign(0, 5.2, -147.94, 5, 0.8, { lines: ['Freight lift, level minus 9'], back: '#16131c', ink: '#e8dcff', worn: 0.2, glow: 0.7 });

  // ---- lift ----------------------------------------------------------------------------------------
  L.room({ ...shaft, wall: 'reactorwall', tint: black, tile: 6, open: [{ side: 's', at: 0, w: 6, h: 3.8 }, { side: 'n', at: 0, w: 6, h: 3.8 }] });
  for (const s of [-1, 1]) {
    // Cage: frame and bars on the long sides, solid to the hand, open to the eye.
    S.add(s * 5.1, 2.5, -157.2, 0.3, 5, 16.6, 0, true);
    for (const z of [-153.05, -161.35]) B.quad('liftwall', [s * 5.1, 0, z + 4.15], [s * 5.1, 0, z - 4.15], [s * 5.1, 5, z - 4.15], [s * 5.1, 5, z + 4.15], [0, 0, 1, 1], [1, 1, 1], 2);
  }
  B.box('metal', 0, 5, -157.2, 10.4, 0.16, 16); S.add(0, 5.05, -157.2, 10.4, 0.2, 16.4);
  tube(0, 4.86, -153, 2, 0.3, 2.6, 8); tube(0, 4.86, -161.4, 2, 0.3, 2.6, 8);

  // ---- deep level ----------------------------------------------------------------------------------
  L.room({ ...deep, wall: 'reactorwall', tint: black, tile: 5, open: [{ side: 's', at: 0, w: 6, h: 3.8 }, { side: 'n', at: 0, w: 6, h: 4 }, { side: 'w', at: -200, w: 4, h: 3.4 }, { side: 'e', at: -200, w: 4, h: 3.4 }] });
  for (const s of [-1, 1]) { for (const [y, r] of [[4.1, 0.26], [3.7, 0.16], [3.4, 0.12]]) B.box('metal', s * 4.2, y, -197, r, r, 60); for (let z = -171; z > -226; z -= 9) if (Math.abs(z + 200) > 3) L.block('reactorwall', s * 4.15, 2.3, z, 0.7, 4.6, 1, { tile: 3, color: black, cuts: 1.6 }); }
  for (const [z, on] of [[-170, 1], [-180, 0], [-196, 1], [-208, 0], [-218, 1]]) tube(0, 4.5, z, 0.4, 3, 2.6, 9, z === -218 ? VIOLET : undefined, !!on);
  for (const z of P.jets) for (const s of [-1, 1]) { B.box('rust', s * 3.9, 1.1, z, 0.8, 0.5, 0.5); B.box('orange', s * 3.4, 1.1, z, 0.3, 0.62, 0.62); }
  // Nest: no light at all, except what the machines carry.
  L.room({ ...nest, wall: 'reactorwall', tint: [0.7, 0.7, 0.76], tile: 6, open: [{ side: 'e', at: -200, w: 4, h: 3.4 }] });
  for (const [x, z, w, h, d] of [[-13, -193, 3, 2.4, 1.6], [-13, -207, 3, 2.4, 1.6], [-19.6, -200, 1.6, 2.6, 5], [-25, -192.6, 4, 1.4, 1.6], [-25, -207.4, 4, 1.4, 1.6], [-9, -209.6, 2, 0.93, 1.2]]) L.block('reactorwall', x, h / 2, z, w, h, d, { tile: 3, color: black, bevel: 0.07 });
  for (let i = 0; i < 7; i++) L.rubble(-31 + rng() * 22, -190 - rng() * 20, 1.2 + rng(), 0.5 + rng() * 0.5, false);
  B.lamp(-30, 2, -200, VIOLET, 1.5, 6);
  // Workshop: furnaces and half-finished machines.
  L.room({ ...shop, wall: 'reactorwall', tint: [1, 0.94, 0.88], tile: 6, open: [{ side: 'w', at: -200, w: 4, h: 3.4 }] });
  for (const [x, z, w, d] of [[13, -194, 4, 1.4], [13, -206, 4, 1.4], [20, -200, 1.4, 5], [26, -192, 3.4, 1.4], [26, -208, 3.4, 1.4], [22, -190.6, 2, 1.1]]) L.block('panels', x, 0.46, z, w, 0.92, d, { tile: 3, color: conc, bevel: 0.05 });
  for (const z of [-192, -200, -208]) { L.block('reactorwall', 33.2, 1.6, z, 1.4, 3.2, 3, { tile: 3, color: black, bevel: 0.1 }); B.box('glowOrange', 32.46, 1.5, z, 0.05, 0.9, 1.6); B.lamp(31.4, 1.6, z, ORANGE, 3, 9); }
  tube(14, 5.9, -200, 0.4, 4, 2.4, 11);
  const desk = (x: number, z: number, yaw: number) => { L.model('desk', x, 0.63, z, yaw); S.add(x, 0.6, z, 2.2, 1.2, 1.1, yaw); };
  desk(17.6, -189.6, Math.PI); desk(-15.8, -112, -Math.PI / 2); desk(-15.8, -141.6, -Math.PI / 2); desk(-6.4, -278.6, Math.PI + 0.35); desk(6.4, -278.6, Math.PI - 0.35); desk(15.9, -133, Math.PI / 2);
  L.crate(9, -190, 1.2, 0.3); L.crate(17, -210, 1.3, 0.1);

  // ---- reactor -------------------------------------------------------------------------------------
  L.room({ ...reactor, wall: 'reactorwall', tint: black, tile: 7, open: [{ side: 's', at: 0, w: 6, h: 4 }] });
  B.box('reactorwall', 0, 2, -228.25, 6.6, 0.4, 0.5, { color: black }); S.add(0, 8, -256, 6.4, 16, 6.4); S.add(0, 8, -256, 6.4, 16, 6.4, Math.PI / 4);
  B.box('reactorwall', 0, 0.16, -256, 8.4, 0.32, 8.4, { tile: 3, color: black, bevel: 0.3 }); B.box('reactorwall', 0, 0.16, -256, 8.4, 0.32, 8.4, { tile: 3, color: black, bevel: 0.3, yaw: Math.PI / 4 });
  B.box('reactorwall', 0, 13.6, -256, 7, 2.8, 7, { tile: 3, color: black, bevel: 0.3 }); B.box('reactorwall', 0, 13.6, -256, 7, 2.8, 7, { tile: 3, color: black, bevel: 0.3, yaw: Math.PI / 4 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.39; B.lamp(Math.sin(a) * 5, 5, -256 + Math.cos(a) * 5, VIOLET, 8, 27); }
  // Ceiling rail of the big machine.
  for (let i = 0; i < 36; i++) { const a = (i / 36) * 6.283; B.box('metal', Math.sin(a) * P.rail, 10.2, -256 + Math.cos(a) * P.rail, 2.4, 0.3, 0.5, { yaw: a }); if (i % 4 === 0) B.box('metal', Math.sin(a) * P.rail, 12.6, -256 + Math.cos(a) * P.rail, 0.2, 4.8, 0.2); }
  for (const s of [-1, 1]) for (const q of [-1, 1]) {
    L.block('reactorwall', s * 21.4, 7.5, -256 + q * 21.4, 2.6, 15, 2.6, { tile: 4, color: black, bevel: 0.2, cuts: 2.4 }); B.box('glowViolet', s * 20.06, 4, -256 + q * 21.4, 0.05, 5, 0.16); B.lamp(s * 18.8, 4, -256 + q * 21.4, VIOLET, 2.4, 10);
    L.block('panels', s * 7.6, 0.62, -256 + q * 18.4, 4, 1.24, 1.2, { tile: 3, color: conc, bevel: 0.06 }); L.block('panels', s * 19, 0.62, -256 + q * 6.4, 1.2, 1.24, 4, { tile: 3, color: conc, bevel: 0.06 });
  }
  for (const x of [-16, 16]) for (const z of [-233, -279]) tube(x, 14.9, z, 4, 0.4, 7, 21);
  // Window of the control room: somebody is in there.
  B.box('glowCyan', 0, 5.2, -281.94, 9, 1.8, 0.05); B.box('metal', 0, 4.2, -281.8, 9.6, 0.2, 0.3); B.box('metal', 0, 6.2, -281.8, 9.6, 0.2, 0.3); for (const x of [-4.8, -1.6, 1.6, 4.8]) B.box('metal', x, 5.2, -281.8, 0.2, 2, 0.3);
  B.lamp(0, 4.6, -279.5, CYAN, 3, 11);

  const doors = {
    security: L.door(6, -108.25, 4, 3.4, 'x', 'blastdoor'), liftIn: L.door(0, -148.25, 6, 3.8, 'x', 'blastdoor'), liftOut: L.door(0, -166.25, 6, 3.8, 'x', 'blastdoor'),
    west: L.door(-4.75, -200, 4, 3.4, 'z'), east: L.door(4.75, -200, 4, 3.4, 'z'), blast: L.door(0, -228.25, 6, 4, 'x', 'blastdoor'),
  };
  L.finish();
  return {
    level: L, nav: [-35, -283, 70, 296], sky, roofs: [[-60, -300, 60, 30]], hall: (z) => z < -108, dark: true, doors,
    view: (t) => [Math.sin(t) * 2 - 8, 2 + Math.sin(t * 1.2) * 0.3, -3 + Math.sin(t * 0.6) * 3, -0.35 + Math.sin(t * 0.7) * 0.16, 0.02],
  };
}
