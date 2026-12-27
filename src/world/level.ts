// The construction kit: everything a mission map is made of. Static pieces go into the batch and come
// with their collision box, so what you see is what you bump into.
import * as THREE from 'three';
import { createRng, fbm2, lerp, type Rng } from '../core/math';
import { hasTexture, modelData, texture, type ModelName } from '../render/assets';
import { Batch } from '../render/batch';
import { GOLD, GREEN, VIOLET, CYAN, NOISE_GLSL, ORANGE, baked, look, mirrorGlsl, mood, moving, shared, surface, type Surface } from '../render/look';
import { disposeTree } from '../render/dispose';
import { partGeometry, sheetMaterial } from '../render/models';
import { Garden } from '../render/plants';
import { Sign, type SignSpec } from '../render/signs';
import { Colliders, type Box } from './collision';

type V = [number, number, number];
export interface BuildingSpec { x: number; z: number; w: number; d: number; floors: number; seed: number; ruin?: number; skin?: Skin; base?: 'shop' | 'panel'; faces?: string; solid?: boolean }

const FLOOR = 3.6, BASE = 5;
export type Skin = 'facade' | 'balcony' | 'glass';
/** Metres one picture spans, storeys in it, and the step that keeps window rows lined up. */
const SKINS: Record<Skin, { wide: number; floors: number; bays: number }> = { facade: { wide: 28, floors: 8, bays: 4 }, balcony: { wide: 21.6, floors: 6, bays: 2 }, glass: { wide: 21.6, floors: 6, bays: 6 } };

type Side = 'n' | 's' | 'e' | 'w';
export interface RoomSpec { x0: number; z0: number; x1: number; z1: number; h: number; wall?: string; floor?: string; ceil?: string; tint?: V; tile?: number; open?: Array<{ side: Side; at: number; w: number; h: number }> }

export type DoorSkin = 'entrance' | 'labdoor' | 'blastdoor' | 'gate';
export class Door {
  readonly box: Box; private leaves: THREE.Mesh[]; private share: number; target: number;
  constructor(level: Level, relief: boolean, private x: number, private z: number, private w: number, h: number, private across: 'x' | 'z', open: boolean, skin: DoorSkin) {
    const whole = skin !== 'entrance', heavy = skin === 'blastdoor', m = moving(surface({ map: texture(skin), normalMap: relief ? texture(`${skin}-n`) : null, roughness: skin === 'labdoor' ? 0.45 : 0.6, metalness: skin === 'labdoor' ? 0.1 : 0.4 }));
    // The pictures are taller than the openings: they lose a strip at the top and the bottom instead of being squeezed.
    const share = Math.min(1, (h / w) * (heavy ? 1.24 : 0.85)), low = (1 - share) * (heavy ? 0 : 0.45);
    this.leaves = [381, 619.5].map((a) => {
      const g = new THREE.BoxGeometry(w / 2, h, 0.22), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        // From behind (the last face of the box) the leaves stand the other way round, so each shows the other half.
        const right = (a > 500) !== (i >= 20), [p, q] = right ? [619.5, 858] : [381, 619.5];
        if (whole) uv.setXY(i, (uv.getX(i) + (right ? 1 : 0)) / 2, low + share * uv.getY(i)); else uv.setXY(i, (p + (q - p) * uv.getX(i)) / 1239, 1 - (200 + 360 * (1 - uv.getY(i))) / 568);
      }
      const leaf = new THREE.Mesh(g, m);
      leaf.position.y = h / 2; leaf.rotation.y = across === 'x' ? 0 : Math.PI / 2; leaf.castShadow = leaf.receiveShadow = true;
      level.group.add(leaf);
      return leaf;
    });
    this.box = across === 'x' ? level.solid.add(x, h / 2, z, w, h, 0.4) : level.solid.add(x, h / 2, z, 0.4, h, w);
    this.share = this.target = open ? 1 : 0; this.place();
  }
  get isOpen() { return this.target > 0.5; }
  private place() {
    // Leaf order follows the direction the camera reads the photo in.
    const s = this.w / 4 + this.share * this.w * 0.49;
    this.leaves.forEach((l, i) => { const o = i ? s : -s; if (this.across === 'x') l.position.set(this.x + o, l.position.y, this.z); else l.position.set(this.x, l.position.y, this.z - o); });
    this.box.active = this.share < 0.7;
  }
  set(open: boolean, now = false) { this.target = open ? 1 : 0; if (now) { this.share = this.target; this.place(); } }
  /** Returns true in the moment the way becomes free or blocked. */
  update(dt: number) {
    if (this.share === this.target) return false;
    const was = this.box.active, step = dt / 1.3;
    this.share = this.target > this.share ? Math.min(this.target, this.share + step) : Math.max(this.target, this.share - step);
    this.place();
    return this.box.active !== was;
  }
}

export interface Detail { plants: number; anisotropy: number; reliefMaps: boolean }

export class Level {
  readonly group = new THREE.Group();
  readonly batch = new Batch();
  readonly rng: Rng;
  readonly garden: Garden;
  private ivyItems: Array<{ m: THREE.Matrix4; sky: number }> = [];
  private rockItems: THREE.Matrix4[] = [];
  private benches: THREE.Matrix4[] = [];
  private cars: Array<{ m: THREE.Matrix4; color: THREE.Color }> = [];

  constructor(seed: number, private detail: Detail, readonly solid = new Colliders()) {
    this.rng = createRng(seed);
    this.garden = new Garden(createRng(seed + 1), detail.plants);
  }

  // ---- buildings -----------------------------------------------------------------------------------

  /** A tower made of rooms. Rooms broken away by `ruin` leave the open cross-section behind them visible. */
  building({ x, z, w, d, floors, seed, ruin = 0, skin = 'facade', base = 'shop', faces = 'xXzZ', solid = true }: BuildingSpec) {
    const rng = createRng(seed), B = this.batch;
    const nx = Math.max(2, Math.round(w / 7)), nz = Math.max(2, Math.round(d / 7)), cw = w / nx, cd = d / nz;
    const bite = [rng() < 0.5 ? 0 : nx - 1, rng() < 0.5 ? 0 : nz - 1];
    const tall: number[][] = [];
    for (let i = 0; i < nx; i++) {
      tall.push([]);
      for (let j = 0; j < nz; j++) {
        const near = 1 - Math.hypot(i - bite[0], j - bite[1]) / Math.hypot(nx, nz);
        const lost = ruin * floors * (0.16 * fbm2(i * 0.9 + seed, j * 0.9) + 0.75 * Math.max(0, near - 0.35) ** 1.3 + 0.07 * rng());
        tall[i].push(Math.max(2, Math.round(floors - lost)));
      }
    }
    const height = (i: number, j: number) => (i < 0 || j < 0 || i >= nx || j >= nz ? 0 : tall[i][j]);
    const tint = 0.78 + rng() * 0.24, warm = 0.97 + rng() * 0.05, look = SKINS[skin], shift = Math.floor(rng() * look.bays) / look.bays, rise = Math.floor(rng() * look.floors);
    const tone = (k: number): V => [k * tint * warm, k * tint, k * tint * (2 - warm) * 0.98];
    const x0 = x - w / 2, z0 = z - d / 2;
    const sides: Array<{ id: string; di: number; dj: number }> = [{ id: 'X', di: 1, dj: 0 }, { id: 'x', di: -1, dj: 0 }, { id: 'Z', di: 0, dj: 1 }, { id: 'z', di: 0, dj: -1 }];

    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const n = tall[i][j];
      const ax = x0 + i * cw, bx = ax + cw, az = z0 + j * cd, bz = az + cd;
      for (const { id, di, dj } of sides) {
        const next = height(i + di, j + dj);
        const outer = i + di < 0 || j + dj < 0 || i + di >= nx || j + dj >= nz;
        if (outer && !faces.includes(id)) continue;
        // Bottom edge of this wall, left to right seen from outside, and the way in.
        const [p, q, inX, inZ]: [number[], number[], number, number] = di === 1 ? [[bx, bz], [bx, az], -1, 0] : di === -1 ? [[ax, az], [ax, bz], 1, 0]
          : dj === 1 ? [[ax, bz], [bx, bz], 0, -1] : [[bx, az], [ax, az], 0, 1];
        const along = (di ? j * cd : i * cw) / look.wide + shift, span = (di ? cd : cw) / look.wide;
        for (let f = Math.max(0, outer ? 0 : next); f < n; f++) {
          const y0 = BASE + f * FLOOR, y1 = y0 + FLOOR;
          const dirt = lerp(0.6, 1, Math.min(1, f / 7)) * (f === n - 1 && ruin > 0 ? 0.8 : 1);
          const open = !outer || rng() < 0.012 + ruin * 0.045 + (f >= n - 2 && ruin > 0.3 ? 0.3 : 0);
          if (!open) {
            const u = along, v = (f + rise) / look.floors;
            B.quad(skin, [p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], [u, v, u + span, v + 1 / look.floors], [tone(dirt * 0.92), tone(dirt * 0.92), tone(dirt), tone(dirt)]);
            if (f % 4 === 3 && f < n - 1) {
              const mx = (p[0] + q[0]) / 2 - inX * 0.22, mz = (p[1] + q[1]) / 2 - inZ * 0.22;
              B.box('concrete', mx, y1 - 0.16, mz, di ? 0.44 : cw, 0.32, di ? cd : 0.44, { color: tone(0.62), tile: 4 });
            }
          } else this.brokenRoom(p, q, inX, inZ, y0, y1, Math.min(4.2, di ? cw : cd), rng);
        }
      }
      const y = BASE + n * FLOOR;
      B.quad('concrete', [ax, y, bz], [bx, y, bz], [bx, y, az], [ax, y, az], [0, 0, cw / 4, cd / 4], tone(0.5));
      if (ruin > 0.15) {
        // Broken slab edges and bent steel along the torn crown.
        for (let k = 0; k < 3; k++) if (rng() < 0.55) {
          const s = 0.8 + rng() * 2.2;
          B.box('concrete', lerp(ax, bx, rng()), y + s * 0.18, lerp(az, bz, rng()), s, 0.3, s * (0.5 + rng()), { yaw: rng() * 3, pitch: (rng() - 0.5) * 0.9, roll: (rng() - 0.5) * 0.9, color: tone(0.55) });
        }
        for (let k = 0; k < 3; k++) if (rng() < 0.6) {
          const l = 1 + rng() * 2.2;
          B.box('rust', lerp(ax, bx, rng()), y + l * 0.4, lerp(az, bz, rng()), 0.05, l, 0.05, { pitch: (rng() - 0.5) * 1.2, roll: (rng() - 0.5) * 1.2 });
        }
      } else if (i === 0 || j === 0 || i === nx - 1 || j === nz - 1) {
        for (const { di, dj, id } of sides) if (faces.includes(id) && height(i + di, j + dj) === 0) {
          B.box('concrete', (ax + bx) / 2 + di * (cw / 2 - 0.15), y + 0.5, (az + bz) / 2 + dj * (cd / 2 - 0.15), di ? 0.3 : cw, 1, di ? cd : 0.3, { color: tone(0.7), skip: 'y' });
        }
      }
    }

    // Street level: photographed shop fronts or plain panels under a heavy ledge.
    for (const { id, di, dj } of sides) {
      if (!faces.includes(id)) continue;
      const long = di ? d : w, n = Math.max(1, Math.round(long / 13.6)), s = long / n;
      const fx = x + (di * w) / 2, fz = z + (dj * d) / 2;
      for (let k = 0; k < n; k++) {
        const a = -long / 2 + k * s, b = a + s;
        const at = (t: number): [number, number] => di ? [fx, z - t * di] : [x + t * dj, fz];
        const [p, q] = [at(a), at(b)];
        const flip = rng() < 0.5;
        if (base === 'shop') B.quad('storefront', [p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], BASE, q[1]], [p[0], BASE, p[1]], flip ? [1, 0.004, 0, 0.996] : [0, 0.004, 1, 0.996], [tone(0.72), tone(0.72), tone(0.95), tone(0.95)]);
        else B.quad('panels', [p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], BASE, q[1]], [p[0], BASE, p[1]], [0, 0, s / 5, 1], [tone(0.5), tone(0.5), tone(0.8), tone(0.8)]);
        for (const e of [p, q]) B.box('concrete', e[0] + di * 0.18, BASE / 2, e[1] + dj * 0.18, di ? 0.5 : 0.8, BASE, di ? 0.8 : 0.5, { color: tone(0.6), skip: 'yY' });
      }
      B.box('concrete', fx + di * 0.4, BASE + 0.05, fz + dj * 0.4, di ? 1.3 : w + 1.6, 0.42, di ? d + 1.6 : 1.3, { color: tone(0.66), tile: 5 });
    }
    if (solid) this.solid.add(x, 25, z, w, 50, d);
  }

  /** An opened room: floor, ceiling, side walls and a dark back wall. */
  private brokenRoom(p: number[], q: number[], inX: number, inZ: number, y0: number, y1: number, deep: number, rng: Rng) {
    const B = this.batch, a: V = [0.42, 0.41, 0.39], k: V = [0.05, 0.055, 0.06], m: V = [0.2, 0.2, 0.2];
    const P = [p[0] + inX * deep, p[1] + inZ * deep], Q = [q[0] + inX * deep, q[1] + inZ * deep];
    B.quad('concrete', [P[0], y0, P[1]], [Q[0], y0, Q[1]], [Q[0], y1, Q[1]], [P[0], y1, P[1]], [0, 0, 1.4, 0.8], k);
    B.quad('concrete', [p[0], y0 + 0.02, p[1]], [q[0], y0 + 0.02, q[1]], [Q[0], y0 + 0.02, Q[1]], [P[0], y0 + 0.02, P[1]], [0, 0, 1.4, 0.8], [a, a, k, k]);
    B.quad('concrete', [P[0], y1 - 0.3, P[1]], [Q[0], y1 - 0.3, Q[1]], [q[0], y1 - 0.3, q[1]], [p[0], y1 - 0.3, p[1]], [0, 0, 1.4, 0.8], [k, k, m, m]);
    B.quad('concrete', [p[0], y0, p[1]], [P[0], y0, P[1]], [P[0], y1, P[1]], [p[0], y1, p[1]], [0, 0, 0.8, 0.8], [a, k, k, a]);
    B.quad('concrete', [Q[0], y0, Q[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [Q[0], y1, Q[1]], [0, 0, 0.8, 0.8], [k, a, a, k]);
    // Broken slab edge with bent steel and roots hanging into the room below.
    const ox = -inX * 0.06, oz = -inZ * 0.06, f = rng() < 0.5;
    B.quad('slab', [p[0] + ox, y0 - 1.75, p[1] + oz], [q[0] + ox, y0 - 1.75, q[1] + oz], [q[0] + ox, y0 + 0.2, q[1] + oz], [p[0] + ox, y0 + 0.2, p[1] + oz], f ? [0, 0, 1, 1] : [1, 0, 0, 1], [0.8, 0.79, 0.76]);
    if (rng() < 0.5) { const t = rng(); B.box('concrete', lerp(p[0], q[0], t) - inX * 0.3, y0 - 0.05, lerp(p[1], q[1], t) - inZ * 0.3, 1.4, 0.26, 1.4, { yaw: rng() * 3, pitch: (rng() - 0.5) * 0.6, color: [0.55, 0.53, 0.5] }); }
  }

  /** Distant towers without rooms or collision. */
  farTower(x: number, z: number, w: number, d: number, h: number) {
    // Off the round numbers: a wall exactly level with the camera is clipped wrongly by some renderers.
    x += 0.137; z += 0.137;
    const u = this.rng(), t = 0.75 + this.rng() * 0.25, c: V = [t, t, t], B = this.batch, skin = (['facade', 'glass', 'balcony'] as const)[Math.floor(u * 3)], r = SKINS[skin].wide;
    const X = x + w / 2, Y = x - w / 2, Z = z + d / 2, W = z - d / 2;
    B.quad(skin, [X, 0, Z], [X, 0, W], [X, h, W], [X, h, Z], [u, 0, u + d / r, h / r], c);
    B.quad(skin, [Y, 0, W], [Y, 0, Z], [Y, h, Z], [Y, h, W], [u, 0, u + d / r, h / r], c);
    B.quad(skin, [Y, 0, Z], [X, 0, Z], [X, h, Z], [Y, h, Z], [u, 0, u + w / r, h / r], c);
    B.quad(skin, [X, 0, W], [Y, 0, W], [Y, h, W], [X, h, W], [u, 0, u + w / r, h / r], c);
    B.box('concrete', x, h + 0.8, z, w * 0.96, 1.6, d * 0.96, { color: [0.4, 0.4, 0.4], tile: 6 });
    B.box('metal', x + w * 0.2, h + 7, z, 0.5, 14, 0.5);
  }

  // ---- interiors ------------------------------------------------------------------------------------

  /** One room: floor, ceiling and four walls with doorways. `at` is the middle of a doorway along its wall. */
  room({ x0, z0, x1, z1, h, wall = 'panels', floor = 'floor', ceil = 'concrete', tint = [0.78, 0.8, 0.82], open = [], tile = 5 }: RoomSpec) {
    const B = this.batch, w = x1 - x0, d = z1 - z0, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, T = 0.5;
    B.quad(floor, [x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], [x0 / 4.8, -z1 / 4.8, x1 / 4.8, -z0 / 4.8], [0.9, 0.9, 0.9], 1.7);
    B.box(ceil, mx, h + 0.2, mz, w + T * 2, 0.4, d + T * 2, { tile: ceil === 'labceil' ? 7.2 : 5, color: ceil === 'labceil' ? [0.8, 0.82, 0.84] : [0.6, 0.61, 0.62], cuts: 2, skip: 'xXzZ' });
    this.solid.add(mx, h + 0.2, mz, w + T * 2, 0.4, d + T * 2);
    const side = (id: Side) => {
      const along = id === 'n' || id === 's', a0 = along ? x0 : z0, a1 = along ? x1 : z1, fixed = id === 'n' ? z0 - T / 2 : id === 's' ? z1 + T / 2 : id === 'w' ? x0 - T / 2 : x1 + T / 2;
      const piece = (a: number, b: number, y0: number, y1: number) => {
        if (b - a < 0.02 || y1 - y0 < 0.02) return;
        const c = (a + b) / 2, y = (y0 + y1) / 2, l = b - a, hh = y1 - y0;
        const [px, pz, sx, sz] = along ? [c, fixed, l, T] : [fixed, c, T, l];
        B.box(wall, px, y, pz, sx, hh, sz, { tile, color: tint, cuts: 1.7, skip: y0 < 0.01 ? 'yY' : 'Y' });
        this.solid.add(px, y, pz, sx, hh, sz);
        // Skirting and a rail at shoulder height tie the panels together.
        if (y0 < 0.01) {
          const inX = id === 'w' ? 1 : id === 'e' ? -1 : 0, inZ = id === 'n' ? 1 : id === 's' ? -1 : 0, ox = px + inX * (T / 2 + 0.03), oz = pz + inZ * (T / 2 + 0.03);
          B.box('dark', ox, 0.14, oz, along ? l : 0.07, 0.28, along ? 0.07 : l, { cuts: 3 });
          if (h > 3 && wall !== 'labwall') B.box('metal', ox, 1.12, oz, along ? l : 0.05, 0.1, along ? 0.05 : l, { cuts: 3 });
        }
      };
      let at = a0;
      for (const o of open.filter((k) => k.side === id).sort((p, q) => p.at - q.at)) {
        piece(at, o.at - o.w / 2, 0, h); piece(o.at - o.w / 2, o.at + o.w / 2, o.h, h);
        // Door frame.
        for (const s of [-1, 1]) { const c = o.at + s * (o.w / 2 + 0.09); B.box('metal', along ? c : fixed, o.h / 2, along ? fixed : c, along ? 0.2 : T + 0.16, o.h, along ? T + 0.16 : 0.2, { skip: 'yY' }); }
        B.box('metal', along ? o.at : fixed, o.h + 0.09, along ? fixed : o.at, along ? o.w + 0.36 : T + 0.16, 0.18, along ? T + 0.16 : o.w + 0.36);
        at = o.at + o.w / 2;
      }
      piece(at, a1, 0, h);
    };
    for (const id of ['n', 's', 'e', 'w'] as const) side(id);
  }

  /** Ceiling or wall strip that works with main power, with its light. */
  strip(x: number, y: number, z: number, sx: number, sz: number, power = 4, range = 12, color = new THREE.Color(0.8, 0.92, 1), sy = 0.07) {
    this.batch.box('glowMain', x, y, z, sx, sy, sz);
    this.batch.lamp(x, y - 0.4, z, color, power, range, true);
  }
  /** Small orange lamp that burns without main power. */
  emergency(x: number, y: number, z: number, power = 2.2, range = 9) {
    this.batch.box('glowOrange', x, y, z, 0.34, 0.12, 0.34);
    this.batch.lamp(x, y - 0.3, z, ORANGE, power, range);
  }

  /** Sliding door of two leaves across a doorway. */
  door(x: number, z: number, w: number, h: number, across: 'x' | 'z', skin: DoorSkin = 'entrance'): Door { return new Door(this, this.detail.reliefMaps, x, z, w, h, across, false, skin); }

  dispose() { disposeTree(this.group); }

  // ---- props ---------------------------------------------------------------------------------------

  /** Solid textured block. */
  block(material: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, o: { yaw?: number; tile?: number; color?: V; bevel?: number; cuts?: number; solid?: boolean; seeThrough?: boolean } = {}): Box | null {
    this.batch.box(material, x, y, z, sx, sy, sz, { yaw: o.yaw, tile: o.tile, color: o.color, bevel: o.bevel, cuts: o.cuts, skip: y - sy / 2 <= 0.01 ? 'y' : '' });
    return o.solid === false ? null : this.solid.add(x, y, z, sx, sy, sz, o.yaw ?? 0, o.seeThrough);
  }

  barrier(x: number, z: number, yaw = 0, long = 3.2) {
    this.model('barrier', x, 0.54, z, yaw + Math.PI / 2, [0.9, 1.3, long / 3.2]);
    this.solid.add(x, 0.55, z, long, 1.1, 0.6, yaw);
  }

  container(x: number, z: number, yaw = 0, color: V = [0.7, 0.72, 0.72], y = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw), tint = color.map((v) => v * 1.5) as V, at = (a: number, b: number, d: number): V => [x + a * c + d * s, y + b, z - a * s + d * c], X = 1.25, Z = 3.03, H = 2.7;
    const face = (a: V, b: V, d: V, e: V, uv: [number, number, number, number]) => this.batch.quad('container', a, b, d, e, uv, tint, 1.6);
    face(at(X, 0, Z), at(X, 0, -Z), at(X, H, -Z), at(X, H, Z), [0, 0.5, 1, 1]); face(at(-X, 0, -Z), at(-X, 0, Z), at(-X, H, Z), at(-X, H, -Z), [0, 0.5, 1, 1]);
    face(at(-X, 0, Z), at(X, 0, Z), at(X, H, Z), at(-X, H, Z), [0, 0, 0.375, 0.5]); face(at(X, 0, -Z), at(-X, 0, -Z), at(-X, H, -Z), at(X, H, -Z), [0.375, 0, 0.75, 0.5]);
    face(at(-X, H, Z), at(X, H, Z), at(X, H, -Z), at(-X, H, -Z), [0.75, 0, 1, 0.5]);
    this.solid.add(x, y + 1.35, z, 2.55, 2.7, 6.1, yaw);
  }

  /** Things as large as a car that stand about: a model and the box one bumps into. */
  vehicle(name: 'truck' | 'forklift' | 'wreck', x: number, z: number, yaw: number) {
    // Width, height and length of the box, then the height of the picture.
    const [w, h, l, tall] = { truck: [2.3, 2.7, 6.7, 2.7], forklift: [1.25, 2.18, 2.66, 2.18], wreck: [2.1, 1.7, 4.4, 1.85] }[name];
    this.model(name, x, tall / 2 - (name === 'wreck' ? 0.05 : 0), z, yaw); this.solid.add(x, h / 2, z, w, h, l, yaw);
  }

  crate(x: number, z: number, size = 1.2, yaw = 0, y = 0) {
    // Each one shows another side.
    // The model is a little smaller than its box: let down, it stands on the ground.
    this.model('supply', x, y + size * 0.484, z, yaw + Math.floor(Math.abs(x * 7.3 + z * 3.1)) % 4 * (Math.PI / 2), [size, size, size]);
    this.solid.add(x, y + size / 2, z, size, size, size, yaw);
    const o = new THREE.Object3D(); o.position.set(x, y + 0.012, z); o.rotation.y = yaw; o.scale.set(size * 1.5, 1, size * 1.5); o.updateMatrix(); this.shades.push(o.matrix.clone());
  }

  lampPost(x: number, z: number, side: number, lean = 0, lit = false) {
    const h = 8.2;
    this.batch.box('metal', x + Math.sin(-lean) * h * 0.5, Math.cos(lean) * h * 0.5, z, 0.18, h, 0.26, { roll: lean });
    const tx = x + Math.sin(-lean) * h, ty = Math.cos(lean) * h;
    this.batch.box('metal', tx + side * 1.2, ty - 0.05, z, 2.8, 0.1, 0.3, { roll: lean });
    this.batch.box(lit ? 'glowCyan' : 'dark', tx + side * 1.7, ty - 0.12, z, 1.4, 0.05, 0.16, { roll: lean });
    this.solid.add(x, 1.5, z, 0.35, 3, 0.35);
    if (lit) this.batch.lamp(tx + side * 1.7, ty - 0.5, z, CYAN, 2.2, 15);
  }

  sign(x: number, y: number, z: number, w: number, h: number, spec: SignSpec, yaw = 0, roll = 0) { this.group.add(new Sign(w, h, spec).at(x, y, z, yaw, roll).mesh); }

  /** Sign bridge over the street with two road signs. */
  gantry(z: number, half: number, left: string[], right: string[], y = 7.2) {
    for (const s of [-1, 1]) this.block('metal', s * half, y / 2, z, 0.5, y, 0.5);
    this.batch.box('metal', 0, y, z, half * 2, 0.4, 0.4);
    this.batch.box('metal', 0, y + 1.5, z, half * 2, 0.25, 0.25);
    for (let x = -half + 1; x < half; x += 2) this.batch.box('metal', x, y + 0.75, z, 0.1, 1.9, 0.1, { roll: x % 4 < 2 ? 0.8 : -0.8 });
    this.batch.box('dark', -4.4, y + 0.8, z + 0.3, 5, 2, 0.16, { bevel: 0.04 });
    this.batch.box('dark', 4.8, y + 0.62, z + 0.3, 5, 2, 0.16, { roll: -0.09, bevel: 0.04 });
    const road = { back: '#1f4a43', ink: '#e4e6da', worn: 0.7, glow: 0.12 };
    this.sign(-4.4, y + 0.8, z + 0.39, 4.8, 1.84, { ...road, lines: left }); this.sign(4.8, y + 0.62, z + 0.39, 4.8, 1.84, { ...road, lines: right }, 0, -0.09);
  }

  skybridge(z: number, half: number, y: number, broken: boolean) {
    const c: V = [0.75, 0.77, 0.78];
    const span = (a: number, b: number) => {
      const m = (a + b) / 2, l = b - a;
      this.batch.box('concrete', m, y, z, l, 0.6, 5.4, { color: [0.6, 0.6, 0.58] });
      this.batch.box('panels', m, y + 4, z, l, 0.5, 5.4, { color: c, tile: 5 });
      this.batch.box('dark', m, y + 2, z, l, 3.6, 4.8);
      for (let x = a; x <= b; x += 2.4) for (const s of [-1, 1]) this.batch.box('metal', x, y + 2, z + s * 2.5, 0.16, 3.6, 0.16);
    };
    if (broken) { span(-half, -4.5); span(2.5, half); this.ivy(-half + 5, y + 0.4, z + 2.75, 0, 9, 1); this.ivy(half - 5, y + 0.3, z + 2.75, 0, 9, 1); }
    else { span(-half, half); this.ivy(-3, y + 0.4, z + 2.75, 0, 10, 1); }
  }

  /** Curtain of ivy whose top edge is at y, facing the direction `yaw` (0 = +z). */
  ivy(x: number, y: number, z: number, yaw: number, width: number, sky = 1) {
    const o = new THREE.Object3D();
    o.position.set(x + Math.sin(yaw) * 0.12, y + 0.15, z + Math.cos(yaw) * 0.12);
    o.rotation.y = yaw;
    o.scale.set(width * (this.rng() < 0.5 ? -1 : 1), width * 0.488 * (0.85 + this.rng() * 0.5), width * 0.3);
    o.updateMatrix();
    this.ivyItems.push({ m: o.matrix.clone(), sky });
  }

  rock(x: number, y: number, z: number, size: number) {
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    o.rotation.set(this.rng() * 6, this.rng() * 6, this.rng() * 6);
    o.scale.set(size * (0.7 + this.rng() * 0.7), size * (0.5 + this.rng() * 0.5), size * (0.7 + this.rng() * 0.6));
    o.updateMatrix();
    this.rockItems.push(o.matrix.clone());
  }

  /** Old tree: a trunk with flaring roots and a crown of photographed branches. */
  trunk(x: number, z: number, r: number, h: number, crown: number) {
    const n = 20, foot = Math.min(0.45, (r * 2.5) / h), levels = [0, foot * 0.1, foot * 0.24, foot * 0.45, foot * 0.7, foot, foot + (1 - foot) * 0.3, foot + (1 - foot) * 0.65, 1], seed = this.rng() * 9, B = this.batch;
    const at = (i: number, t: number): V => {
      const a = (i / n) * Math.PI * 2, y = t * h, flare = Math.exp(-y / (r * 0.75)), lobe = Math.max(0, Math.cos(a * 5 + seed)) ** 1.5;
      const q = r * ((1 - t * 0.45) * (0.92 + 0.16 * Math.sin(a * 3 + seed + y * 0.35)) + flare * (0.35 + lobe * 1.15));
      return [x + Math.sin(a) * q + Math.sin(t * 3 + seed) * t * r * 0.5, y - 0.05, z + Math.cos(a) * q];
    };
    // The photographed foot covers the first levels, twice round and mirrored; plain bark follows.
    const wave = (i: number) => { const t = ((i / n) * 2) % 2; return t > 1 ? 2 - t : t; };
    for (let k = 0; k + 1 < levels.length; k++) for (let i = 0; i < n; i++) {
      const [a, b] = [levels[k], levels[k + 1]], shade = 0.86 + 0.14 * Math.cos((i / n) * 31 + seed), c: V = [shade, shade, shade], low = b <= foot + 1e-6;
      B.quad(low ? 'root' : 'bark', at(i, a), at(i + 1, a), at(i + 1, b), at(i, b), low ? [wave(i), a / foot, i + 1 === n ? 0 : wave(i + 1), b / foot] : [(i / n) * 2, (a * h) / (r * 4), ((i + 1) / n) * 2, (b * h) / (r * 4)], c);
    }
    for (const yaw of [0, Math.PI / 4]) this.solid.add(x, h / 2, z, r * 2, h, r * 2, yaw);
    for (let i = 0; i < crown; i++) { const a = (i / crown) * 6.283 + seed, d = r * (0.6 + this.rng() * 1.8); this.garden.add(i % 3 ? 'beech' : 'pine', x + Math.sin(a) * d, z + Math.cos(a) * d, 0.85 + r * 0.25, h * (0.6 + this.rng() * 0.32), 1, true); }
    for (let i = 0; i < 3 + r * 3; i++) { const a = this.rng() * 6.283; this.garden.add('fern', x + Math.sin(a) * r * 2, z + Math.cos(a) * r * 2, 1.2); }
  }

  private mounds: THREE.Matrix4[] = [];
  private mound(x: number, z: number, w: number, d: number, h: number, yaw: number) {
    this.mounds.push(new THREE.Matrix4().compose(new THREE.Vector3(x, -0.04, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(this.rng() < 0.5 ? -w : w, h, d)));
  }

  /** A heap of concrete, steel and stone. High ones stop the player, low ones can be climbed. */
  rubble(x: number, z: number, radius: number, high: number, solid = true) {
    this.mound(x, z, radius * 2.7, radius * 1.45, Math.min(high * 1.15, radius * 0.85), this.rng() * 0.8 - 0.4);
    const n = Math.round(radius * radius * 0.6 + 3);
    for (let i = 0; i < n; i++) {
      const a = this.rng() * 6.283, r = Math.sqrt(0.25 + 0.75 * this.rng()) * radius, y = high * Math.max(0, 1 - (r / radius) ** 1.5);
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, k = 0.35 + this.rng() * 0.75;
      if (this.rng() < 0.45) this.rock(px, y * 0.8, pz, k * 0.9);
      else this.batch.box('concrete', px, y * 0.8 + 0.1, pz, k * 1.8, 0.22 + this.rng() * 0.3, k * 1.3, { yaw: this.rng() * 6, pitch: (this.rng() - 0.5) * 1.3, roll: (this.rng() - 0.5) * 1.3, color: [0.6, 0.58, 0.55] });
      if (this.rng() < 0.16) this.batch.box('rust', px, y + 0.5, pz, 0.045, 1.6 + this.rng(), 0.045, { pitch: (this.rng() - 0.5) * 2, roll: (this.rng() - 0.5) * 2 });
    }
    for (let i = 0; i < radius * 2; i++) { const a = this.rng() * 6.283, r = radius * (0.6 + this.rng() * 0.6); this.garden.add(this.rng() < 0.5 ? 'fern' : 'grass', x + Math.cos(a) * r, z + Math.sin(a) * r, 0.9); }
    if (!solid) return;
    this.solid.add(x, high * 0.4, z, radius * 1.5, high * 0.8, radius * 1.5, 0.4);
    if (high > 1) this.solid.add(x, 0.3, z, radius * 1.9, 0.6, radius * 1.9, 0.1);
  }

  /** Ruined flyover across the street: photographed faces with a real deck, underside and pillars between. */
  overpass(z: number) {
    const k = 0.0245, mid = 746, tall = 418 * k, half = 3.5, at = (px: number) => (px - mid) * k, B = this.batch, grey: V = [0.55, 0.54, 0.5];
    const l = at(0), r = at(1493);
    B.quad('bridge', [l, 0, z + half], [r, 0, z + half], [r, tall, z + half], [l, tall, z + half], [0, 0, 1, 1]);
    B.quad('bridge', [r, 0, z - half], [l, 0, z - half], [l, tall, z - half], [r, tall, z - half], [1, 0, 0, 1]);
    for (const s of [-1, 1]) {
      const a = s * 18.2, b = s * 6.2, m = (a + b) / 2;
      B.box('deck', m, 8.62, z, 12, 0.3, half * 2 - 0.12, { tile: 8 });
      B.box('concrete', m, 7.55, z, 12, 1.85, half * 2 - 0.12, { color: grey, tile: 5 });
      B.box('deck', s * 3.95, 8.1, z, 4.6, 0.25, half * 2 - 0.3, { tile: 8, roll: s * 0.13 });
      B.box('concrete', s * 4.2, 7.3, z, 3.8, 1.1, half * 2 - 0.4, { color: grey, tile: 5, roll: s * 0.16 });
      for (const [px, wide] of [[s < 0 ? 500 : 990, 1.12], [s < 0 ? 97 : 1400, 1.3]]) for (const e of [-1, 1]) {
        B.box('concrete', at(px), 3.3, z + e * (half - 0.72), wide, 6.6, 1.35, { color: grey, tile: 4, skip: 'yY' });
        this.solid.add(at(px), 3.3, z + e * (half - 0.72), wide, 6.6, 1.4);
      }
      this.solid.add(m, 7.7, z, 12, 2.2, half * 2);
    }
    this.rubble(-0.4, z + 1.2, 2.1, 1);
  }

  /** Photographed research gate, 17.9 m wide, with a 6.9 x 5.2 m doorway. Pillars and lintel stand proud. */
  gatehouse(z: number) {
    const k = 0.01446, X = (px: number) => (px - 619.5) * k, Y = (py: number) => (568 - py) * k - 0.1, B = this.batch;
    const face = (x0: number, y0: number, x1: number, y1: number, f: number) =>
      B.quad('entrance', [X(x0), Y(y1), f], [X(x1), Y(y1), f], [X(x1), Y(y0), f], [X(x0), Y(y0), f], [x0 / 1239, 1 - y1 / 568, x1 / 1239, 1 - y0 / 568], [0.86, 0.86, 0.86], 2.5);
    face(0, 0, 381, 568, z); face(858, 0, 1239, 568, z); face(381, 0, 858, 200, z);
    const grey: V = [0.56, 0.56, 0.52];
    for (const [a, b] of [[241, 348], [893, 998]]) {
      face(a, 150, b, 568, z + 1);
      B.box('concrete', (X(a) + X(b)) / 2, Y(150) / 2, z + 0.49, X(b) - X(a) - 0.01, Y(150), 1, { color: grey, tile: 4, skip: 'Zzy' });
      this.solid.add((X(a) + X(b)) / 2, 3, z + 0.5, X(b) - X(a), 6, 1);
    }
    face(241, 0, 998, 152, z + 1.15);
    B.box('concrete', 0, (Y(0) + Y(152)) / 2, z + 0.57, X(998) - X(241) - 0.01, Y(0) - Y(152), 1.14, { color: grey, tile: 4, skip: 'Zz' });
  }

  /** The two door leaves; the mission slides them apart. */
  gateLeaves(z: number): THREE.Mesh[] {
    const k = 0.01446, m = moving(surface({ map: texture('entrance'), normalMap: this.detail.reliefMaps ? texture('entrance-n') : null, roughness: 0.6, metalness: 0.4 }));
    return [[381, 619.5], [619.5, 858]].map(([a, b]) => {
      const w = (b - a) * k, h = 5.25, g = new THREE.BoxGeometry(w, h, 0.4), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (a + (b - a) * uv.getX(i)) / 1239, 1 - (200 + 360 * (1 - uv.getY(i))) / 568);
      const leaf = new THREE.Mesh(g, m);
      leaf.position.set(((a + b) / 2 - 619.5) * k, h / 2 - 0.02, z);
      leaf.castShadow = leaf.receiveShadow = true;
      this.group.add(leaf);
      return leaf;
    });
  }

  car(x: number, z: number, yaw: number, color: number, roll = 0) {
    const o = new THREE.Object3D();
    o.position.set(x, 0.655 + (roll ? 0.4 : 0), z);
    o.rotation.set(0.012, yaw, roll, 'YXZ');
    o.updateMatrix();
    this.cars.push({ m: o.matrix.clone(), color: new THREE.Color(color) });
    this.solid.add(x, 0.45, z, 1.9, 0.9, 4.7, yaw); this.solid.add(x, 0.68, z, 1.5, 1.36, 2.3, yaw);
  }

  /** Laboratory bench with microscope and screens. The working side points to -z before turning. */
  bench(x: number, z: number, yaw: number) {
    const o = new THREE.Object3D(); o.position.set(x, 0.024, z); o.rotation.y = yaw; o.updateMatrix(); this.benches.push(o.matrix.clone());
    // One can look and shoot under it, but not walk through.
    this.solid.add(x, 0.82, z, 2.2, 0.26, 1.04, yaw, true);
  }

  // ---- finish --------------------------------------------------------------------------------------

  materials() {
    const relief = this.detail.reliefMaps;
    const mat = (o: THREE.MeshStandardMaterialParameters, tiles?: string, rough = false) => baked(surface({
      vertexColors: true, ...(tiles ? { map: texture(tiles), ...(relief && hasTexture(`${tiles}-n`) ? { normalMap: texture(`${tiles}-n`) } : {}), ...(rough && hasTexture(`${tiles}-r`) ? { roughnessMap: texture(`${tiles}-r`) } : {}) } : {}), ...o, ...(rough && !hasTexture(`${tiles}-r`) ? { roughness: 0.62 } : {}),
    }));
    const glow = (c: THREE.Color, k: number) => mat({ color: 0x0a0a0a, emissive: c, emissiveIntensity: k, roughness: 0.4 });
    // Made only when something asks for them: a mission must not need the pictures of the others.
    const recipes: Record<string, () => THREE.Material> = {
      facade: () => mat({ roughness: 1, metalness: 0.08 }, 'facade', true),
      balcony: () => mat({ roughness: 1, metalness: 0 }, 'balcony', true),
      glass: () => mat({ roughness: 1, metalness: 0.35 }, 'glass', true),
      deck: () => mat({ roughness: 0.93 }, 'deck'),
      entrance: () => mat({ roughness: 0.85 }, 'entrance'),
      bridge: () => mat({ roughness: 0.92, alphaTest: 0.42, side: THREE.DoubleSide }, 'bridge'),
      slab: () => mat({ roughness: 0.95, alphaTest: 0.42, side: THREE.DoubleSide }, 'slab'),
      panels: () => mat({ roughness: 1, metalness: 0.45 }, 'panels', true),
      concrete: () => mat({ roughness: 0.93, metalness: 0 }, 'concrete'),
      storefront: () => mat({ roughness: 0.8, metalness: 0.05 }, 'storefront'),
      dark: () => mat({ color: 0x0d1012, roughness: 0.25, metalness: 0.3 }),
      metal: () => mat({ color: 0x4a5055, roughness: 0.55, metalness: 0.65 }),
      rust: () => mat({ color: 0x5a3420, roughness: 0.9, metalness: 0.3 }),
      orange: () => mat({ color: 0xb0561d, roughness: 0.75, metalness: 0.1 }),
      labwall: () => mat({ roughness: 0.46, metalness: 0.04 }, 'labwall'), labfloor: () => this.floorMaterial('labfloor'),
      rack: () => mat({ map: texture('rack'), emissiveMap: texture('rack-e'), emissive: 0xffffff, emissiveIntensity: 7, roughness: 0.5, metalness: 0.4 }),
      labceil: () => mat({ roughness: 0.85 }, 'labceil'), pipes: () => mat({ roughness: 0.62, metalness: 0.35 }, 'pipes'),
      dish: () => mat({ map: texture('dish'), roughness: 0.8, alphaTest: 0.4, side: THREE.DoubleSide }),
      glowMain: () => this.mainGlow, rock: () => mat({ roughness: 0.97 }, 'cliff'), floor: () => this.floorMaterial(),
      glowGreen: () => glow(GREEN, 2.6), glowViolet: () => glow(VIOLET, 3), glowGold: () => glow(GOLD, 2.4), rooftop: () => mat({ roughness: 0.72, metalness: 0.3 }, 'rooftop'), plaza: () => mat({ roughness: 0.66, metalness: 0.02 }, 'plaza'), tower: () => mat({ roughness: 0.34, metalness: 0.25 }, 'tower'), stonewall: () => mat({ roughness: 0.55, metalness: 0.05 }, 'stonewall'),
      container: () => mat({ map: texture('container'), normalMap: this.detail.reliefMaps ? texture('container-n') : null, roughness: 0.7, metalness: 0.25 }),
      gateframe: () => mat({ map: texture('gateframe'), normalMap: this.detail.reliefMaps ? texture('gateframe-n') : null, roughness: 0.5, metalness: 0.15, alphaTest: 0.5 }), tiles: () => mat({ roughness: 0.5, metalness: 0.02 }, 'tiles'), tunnelwall: () => mat({ roughness: 0.93 }, 'tunnelwall'), gravel: () => mat({ roughness: 0.97 }, 'gravel'), terrazzo: () => mat({ roughness: 0.6 }, 'terrazzo'), dots: () => mat({ roughness: 0.6 }, 'dots'),
      reactorwall: () => mat({ roughness: 0.55, metalness: 0.35 }, 'reactorwall'), liftwall: () => mat({ map: texture('liftwall'), roughness: 0.7, metalness: 0.2, alphaTest: 0.35, side: THREE.DoubleSide }), bark: () => mat({ roughness: 0.96 }, 'bark'), root: () => mat({ roughness: 0.96 }, 'root'), mosswall: () => mat({ roughness: 0.95 }, 'mosswall'),
      metro: () => mat({ map: texture('metro'), roughness: 0.9, alphaTest: 0.4, side: THREE.DoubleSide }), glasshouse: () => mat({ map: texture('glasshouse'), roughness: 0.4, alphaTest: 0.4, side: THREE.DoubleSide }), lily: () => mat({ map: texture('lily'), roughness: 0.55, alphaTest: 0.45, side: THREE.DoubleSide }),
      emitter: () => mat({ map: texture('emitter'), emissiveMap: texture('emitter-e'), emissive: 0xffffff, emissiveIntensity: 3, roughness: 0.6, alphaTest: 0.4, side: THREE.DoubleSide }), water: () => this.waterMaterial(),
      pane: () => mat({ color: 0x9fc6b4, transparent: true, opacity: 0.17, roughness: 0.08, depthWrite: false }),
      glowCyan: () => glow(CYAN, 2.6), glowOrange: () => glow(ORANGE, 2.8), glowWhite: () => glow(new THREE.Color(0.85, 0.95, 1), 1.9),
      ground: () => this.groundMaterial(),
    };
    const made: Record<string, THREE.Material> = {};
    return (name: string) => (made[name] ??= recipes[name]?.());
  }

  private groundMaterial() {
    const relief = this.detail.reliefMaps;
    return baked(surface({ vertexColors: true, roughness: 0.92, metalness: 0 }), function groundLook(s) {
      for (const [u, t] of [['uRoad', 'asphalt'], ['uSoil', 'ground'], ['uSlab', 'deck']] as const) {
        s.uniforms[u] = { value: texture(t) };
        if (relief) s.uniforms[`${u}N`] = { value: texture(`${t}-n`) };
      }
      if (mood.name === 'mist') s.uniforms.uForest = { value: texture('forest') };
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform sampler2D ${mood.name === 'mist' ? 'uForest, ' : ''}uRoad, uSoil, uSlab, uRoadN, uSoilN, uSlabN; ${NOISE_GLSL} float gMoss, gRoad, gWet;`)
        .replace('float fbm(vec2 p){ return vnoise(p) * .55 + vnoise(p * 2.1 + 7.) * .3 + vnoise(p * 4.3 + 3.) * .15; }', look.cheap ? 'float fbm(vec2 p){ return vnoise(p) * .66 + vnoise(p * 2.7 + 7.) * .34; }' : 'float fbm(vec2 p){ return vnoise(p) * .55 + vnoise(p * 2.1 + 7.) * .3 + vnoise(p * 4.3 + 3.) * .15; }')
        .replace('#include <map_fragment>', `
          vec2 gp = vWorld.xz; float gn = fbm(gp * .085), gf = fbm(gp * .7 + 9.);
          gRoad = smoothstep(${mood.road.toFixed(1)}, ${(mood.road + 1.5).toFixed(1)}, gp.y) * step(-20., -abs(gp.x));
          float side = smoothstep(6.5, 11., abs(gp.x)) * gRoad;
          gMoss = smoothstep(${(0.52 - mood.moss).toFixed(3)}, ${(0.68 - mood.moss).toFixed(3)}, gn * .72 + gf * .36 + side * .2 - .04) * smoothstep(.2, .6, vLight.a);
          gWet = smoothstep(${(0.565 - mood.wet).toFixed(3)}, ${(0.64 - mood.wet).toFixed(3)}, fbm(gp * .12 + 31.)) * (1. - gMoss);
                    vec3 road = texture2D(uRoad, gp / 3.6).rgb * .95 * ${look.cheap ? '.95' : 'mix(.8, 1.12, fbm(gp * .3))'};
          float lane = (1. - smoothstep(.06, .1, abs(abs(gp.x) - 3.8))) * step(.42, fract(gp.y / 8.)) + (1. - smoothstep(.07, .1, abs(abs(gp.x) - 10.2)));
          road = mix(road, vec3(.52, .5, .45), clamp(lane, 0., 1.) * smoothstep(.36, .62, gf) * .75);
          vec3 slab = texture2D(uSlab, gp.yx / 7.4).rgb * ${look.cheap ? '.66' : '.66 * (.8 + .4 * fbm(gp * .23))'};
          vec3 soil = ${mood.name === 'mist' ? 'mix(texture2D(uSoil, gp / 3.).rgb, texture2D(uForest, gp / 3.6).rgb * 1.25, smoothstep(.36, .56, fbm(gp * .21 + 5.)))' : 'texture2D(uSoil, gp / 3.).rgb'};
          vec3 gc = mix(mix(slab, road, gRoad), soil, gMoss) * mix(1., .52, gWet);
          diffuseColor.rgb *= gc;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .07, gWet);')
        .replace('// after light', mirrorGlsl('gWet'))
        .replace('#include <normal_fragment_maps>', `${relief ? `
          vec3 gt = mix(mix(texture2D(uSlabN, vWorld.zx / 7.4).xyz, texture2D(uRoadN, vWorld.xz / 3.6).xyz, gRoad), texture2D(uSoilN, vWorld.xz / 3.).xyz, gMoss) * 2. - 1.;
          gt.xy *= 1. - gWet * .96;
          normal = normalize((viewMatrix * vec4(gt.x, max(gt.z, .2), gt.y, 0.)).xyz);` : ''}`);
    });
  }

  /** Lamps on the main power line. */
  /** Benches; their screens need the main power. */
  private _screens: Surface | null = null;
  get screens() { return this._screens ??= moving(sheetMaterial('bench', { roughness: 0.5, metalness: 0.15, emissiveIntensity: 1.6 })); }
  readonly mainGlow = baked(surface({ vertexColors: true, color: 0x1a1d20, emissive: new THREE.Color(0.85, 0.95, 1), emissiveIntensity: 2.2, roughness: 0.4 }));

  private floorMaterial(tiles = 'panels') {
    return baked(surface({ vertexColors: true, map: texture(tiles), ...(this.detail.reliefMaps ? { normalMap: texture(`${tiles}-n`), normalScale: new THREE.Vector2(0.5, 0.5) } : {}), color: tiles === 'panels' ? 0x7d858a : 0x9aa0a2, roughness: tiles === 'panels' ? 0.34 : 0.2, metalness: 0.12 }), function polished(s) {
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE_GLSL}`)
        .replace('#include <map_fragment>', '#include <map_fragment>\n float dirt = fbm(vWorld.xz * .45); diffuseColor.rgb *= mix(.62, 1.05, dirt);')
        .replace('// after light', mirrorGlsl('mix(.75, .3, dirt)'));
    });
  }

  /** Still water: dark, smooth, with slow ripples. */
  private waterMaterial() {
    return baked(surface({ vertexColors: true, color: 0x0b1712, roughness: 0.06, metalness: 0 }), function water(s) {
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE_GLSL}`)
        .replace('#include <normal_fragment_maps>', 'vec2 wq = vWorld.xz * 1.7; vec2 wn = vec2(fbm(wq + uTime * .12) - .5, fbm(wq + 17. - uTime * .1) - .5) * .07; normal = normalize((viewMatrix * vec4(wn.x, 1., wn.y, 0.)).xyz);')
        .replace('// after light', mirrorGlsl('1.'));
    });
  }

  finish() {
    this.batch.build(this.group, this.materials(), new Set(['ground', 'floor', 'labfloor', 'glowCyan', 'glowOrange', 'glowWhite', 'glowMain', 'glowGreen', 'glowViolet', 'glowGold', 'pane', 'water']));
    this.garden.build(this.group);
    this.buildIvy();
    this.buildRocks();
    this.buildCars();
    this.buildBenches();
    this.buildShades(); this.buildScenery();
    this.buildMounds();
  }

  private buildIvy() {
    if (!this.ivyItems.length) return;
    const g = new THREE.PlaneGeometry(1, 1, 8, 5).translate(0, -0.5, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.1 * Math.sin(p.getX(i) * 9 + 1) * -p.getY(i) + 0.14 * Math.sin(-p.getY(i) * 2.6));
    g.computeVertexNormals();
    g.setAttribute('aSky', new THREE.InstancedBufferAttribute(Float32Array.from(this.ivyItems, (i) => i.sky), 1));
    const m = surface({ map: texture('ivy'), normalMap: this.detail.reliefMaps ? texture('ivy-n') : null, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.8, color: 0xdfe6d2 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = shared.uTime; s.uniforms.uLamp = shared.uLamp;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute float aSky; varying float vSky;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vSky = aSky; transformed.z += position.y * position.y * .12 * sin(uTime * .9 + instanceMatrix[3].x + position.x * 3.);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSky; uniform vec3 uLamp;')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse *= vSky; reflectedLight.indirectDiffuse += diffuseColor.rgb * uLamp * (1. - vSky) * 2.4; reflectedLight.indirectSpecular *= vSky * .4;');
    };
    m.customProgramCacheKey = () => `ivy-${mood.name}`;
    const mesh = new THREE.InstancedMesh(g, m, this.ivyItems.length);
    this.ivyItems.forEach((i, n) => mesh.setMatrixAt(n, i.m));
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);
  }

  private buildRocks() {
    if (!this.rockItems.length) return;
    const g = new THREE.IcosahedronGeometry(0.6, 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.72 + 0.6 * fbm2(x * 2.2 + z * 1.3 + 5, y * 2.2 - z * 1.7 + 9, 2);
      p.setXYZ(i, x * k, y * k, z * k);
    }
    g.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(g, moving(surface({ map: texture('cliff'), roughness: 0.95, color: 0xbdb8b0 })), this.rockItems.length);
    this.rockItems.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);
  }

  private scenery = new Map<ModelName, Array<THREE.Matrix4>>();
  /** A photographed object without collision; every kind is one draw call. */
  model(name: ModelName, x: number, y: number, z: number, yaw: number, size: V = [1, 1, 1]) {
    const o = new THREE.Object3D(); o.position.set(x, y, z); o.scale.set(...size); o.rotation.y = yaw; o.updateMatrix();
    this.scenery.set(name, [...(this.scenery.get(name) ?? []), o.matrix.clone()]);
  }
  /** Soft dark patches under the crates; without them they seem to float, most of all on Low, which has no shadows. */
  private shades: THREE.Matrix4[] = [];
  private buildShades() {
    if (!this.shades.length) return;
    const n = 64, c = document.createElement('canvas'), p = (c.width = c.height = n, c.getContext('2d')!), d = p.createImageData(n, n);
    for (let i = 0; i < n * n; i++) {
      // Full below the crate (two thirds of the patch), then fading out.
      const u = Math.abs(((i % n) + 0.5) / n * 2 - 1), w = Math.abs((Math.floor(i / n) + 0.5) / n * 2 - 1), out = Math.hypot(Math.max(u - 0.6, 0), Math.max(w - 0.6, 0)) / 0.4;
      d.data[i * 4 + 3] = 215 * Math.max(0, 1 - out) ** 1.6;
    }
    p.putImageData(d, 0, 0);
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), this.shades.length);
    this.shades.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.frustumCulled = false; this.group.add(mesh);
  }
  private buildScenery() {
    for (const [name, list] of this.scenery) {
      const mesh = new THREE.InstancedMesh(partGeometry(name, modelData(name).parts[0]), moving(sheetMaterial(name, { roughness: 0.6, metalness: 0.15, emissiveIntensity: 1 })), list.length);
      list.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; this.group.add(mesh);
    }
  }

  private buildBenches() {
    if (!this.benches.length) return;
    const mesh = new THREE.InstancedMesh(partGeometry('bench', modelData('bench').parts[0]), this.screens, this.benches.length);
    this.benches.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    this.group.add(mesh);
  }

  private buildCars() {
    if (!this.cars.length) return;
    const m = moving(surface({ map: texture('car'), normalMap: this.detail.reliefMaps ? texture('car-n') : null, roughness: 0.5, metalness: 0.15 }));
    const mesh = new THREE.InstancedMesh(partGeometry('car', modelData('car').parts[0]), m, this.cars.length);
    this.cars.forEach((c, i) => { mesh.setMatrixAt(i, c.m); mesh.setColorAt(i, c.color); });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);
  }

  /** A half-buried dome whose outline follows the photographed heap. */
  private buildMounds() {
    if (!this.mounds.length) return;
    const image = texture('rubble').image as CanvasImageSource & { width: number; height: number };
    const n = 28, c = document.createElement('canvas');
    c.width = n + 1; c.height = 64;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(image, 0, 0, n + 1, 64);
    const px = ctx.getImageData(0, 0, n + 1, 64).data;
    const top = Array.from({ length: n + 1 }, (_, i) => { let y = 0; while (y < 63 && px[(y * (n + 1) + i) * 4 + 3] < 150) y++; return Math.max(0.03, 1 - (y + 2) / 64); });
    const pos: number[] = [], uv: number[] = [], idx: number[] = [], rows = 12;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) {
      const a = (j / rows) * Math.PI, u = i / n, lift = Math.sin(a) ** 0.75 * top[i], bump = 0.86 + 0.28 * fbm2(i * 0.55, j * 0.7 + 4);
      pos.push(u - 0.5, lift * (j % rows ? bump : 1), Math.cos(a) * 0.5 * Math.min(1, top[i] * 1.5) * bump);
      uv.push(u, 0.03 + lift * 0.94);
      if (i < n && j < rows) { const q = j * (n + 1) + i; idx.push(q, q + 1, q + n + 2, q, q + n + 2, q + n + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(g, moving(surface({ map: texture('rubble'), normalMap: this.detail.reliefMaps ? texture('rubble-n') : null, roughness: 1, normalScale: new THREE.Vector2(0.45, 0.45), envMapIntensity: 0.45, color: 0xc4beb4, side: THREE.DoubleSide, alphaTest: 0.35 })), this.mounds.length);
    this.mounds.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    this.group.add(mesh);
  }
}
