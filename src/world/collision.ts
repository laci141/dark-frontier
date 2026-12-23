import { clamp } from '../core/math';

export interface Box {
  x: number; y: number; z: number; hx: number; hy: number; hz: number;
  cos: number; sin: number;
  /** Lets sight and shots through, still blocks walking (energy fences, railings). */
  seeThrough: boolean;
  active: boolean;
}
export interface Hit { t: number; nx: number; ny: number; nz: number; box: Box | null }
interface Point { x: number; y: number; z: number }

const CELL = 6;

/** Upright boxes, each free to turn around the vertical axis, in a grid. The ground is y = 0. */
export class Colliders {
  readonly boxes: Box[] = [];
  /** Rectangles with ground (x0, z0, x1, z1); null means ground everywhere. Between them it goes down a long way. */
  land: Array<[number, number, number, number]> | null = null;
  private grid = new Map<number, Box[]>();
  private stamp = new Map<Box, number>();
  private tick = 0;

  private key(i: number, j: number) { return (i + 512) * 4096 + (j + 2048); }

  add(x: number, y: number, z: number, sx: number, sy: number, sz: number, yaw = 0, seeThrough = false): Box {
    const box: Box = { x, y, z, hx: sx / 2, hy: sy / 2, hz: sz / 2, cos: Math.cos(yaw), sin: Math.sin(yaw), seeThrough, active: true };
    this.boxes.push(box);
    const ex = Math.abs(box.cos) * box.hx + Math.abs(box.sin) * box.hz, ez = Math.abs(box.sin) * box.hx + Math.abs(box.cos) * box.hz;
    for (let i = Math.floor((x - ex) / CELL); i <= Math.floor((x + ex) / CELL); i++) {
      for (let j = Math.floor((z - ez) / CELL); j <= Math.floor((z + ez) / CELL); j++) {
        const k = this.key(i, j);
        const list = this.grid.get(k);
        if (list) list.push(box); else this.grid.set(k, [box]);
      }
    }
    return box;
  }

  /** Empties everything for another map. */
  reset() { this.land = null; this.boxes.length = 0; this.grid.clear(); this.stamp.clear(); }

  /** Is there ground below any part of a disc? */
  overLand(x: number, z: number, r = 0) { return !this.land || this.land.some(([a, b, c, d]) => x > a - r && x < c + r && z > b - r && z < d + r); }
  /** Is a square completely above ground? */
  onLand(x: number, z: number, r: number) { return !this.land || [[-r, -r], [r, -r], [-r, r], [r, r]].every(([i, j]) => this.overLand(x + i, z + j)); }

  private near(x: number, z: number, r: number, visit: (b: Box) => void) {
    this.tick++;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) {
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
        for (const b of this.grid.get(this.key(i, j)) ?? []) {
          if (!b.active || this.stamp.get(b) === this.tick) continue;
          this.stamp.set(b, this.tick);
          visit(b);
        }
      }
    }
  }

  /** Highest surface under a disc that is not above `ceiling`. */
  groundAt(x: number, z: number, r: number, ceiling: number) {
    let best = this.overLand(x, z, r) ? 0 : -200;
    this.near(x, z, r, (b) => {
      const top = b.y + b.hy;
      if (top > ceiling || top <= best) return;
      const dx = x - b.x, dz = z - b.z;
      const lx = dx * b.cos - dz * b.sin, lz = dx * b.sin + dz * b.cos;
      const ex = Math.max(Math.abs(lx) - b.hx, 0), ez = Math.max(Math.abs(lz) - b.hz, 0);
      if (ex * ex + ez * ez < r * r) best = top;
    });
    return best;
  }

  /** Lowest underside above `floor`, for bumping the head. */
  ceilingAt(x: number, z: number, r: number, floor: number) {
    let best = Infinity;
    this.near(x, z, r, (b) => {
      const under = b.y - b.hy;
      if (under < floor || under >= best) return;
      const dx = x - b.x, dz = z - b.z;
      const lx = dx * b.cos - dz * b.sin, lz = dx * b.sin + dz * b.cos;
      if (Math.max(Math.abs(lx) - b.hx, 0) ** 2 + Math.max(Math.abs(lz) - b.hz, 0) ** 2 < r * r) best = under;
    });
    return best;
  }

  /** Pushes an upright cylinder out of every box; surfaces up to `step` high are left for climbing. */
  resolve(p: Point, r: number, height: number, step: number) {
    let touched = false;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      this.near(p.x, p.z, r, (b) => {
        if (b.y + b.hy <= p.y + step || b.y - b.hy >= p.y + height) return;
        const dx = p.x - b.x, dz = p.z - b.z;
        const lx = dx * b.cos - dz * b.sin, lz = dx * b.sin + dz * b.cos;
        const cx = clamp(lx, -b.hx, b.hx), cz = clamp(lz, -b.hz, b.hz);
        let ox = lx - cx, oz = lz - cz;
        const d2 = ox * ox + oz * oz;
        if (d2 >= r * r) return;
        if (d2 > 1e-10) {
          const d = Math.sqrt(d2), k = (r - d) / d;
          ox *= k; oz *= k;
        } else {
          // The centre is inside: leave through the nearest side.
          const px = b.hx - Math.abs(lx), pz = b.hz - Math.abs(lz);
          ox = px < pz ? (lx < 0 ? -1 : 1) * (px + r) : 0;
          oz = px < pz ? 0 : (lz < 0 ? -1 : 1) * (pz + r);
        }
        p.x += ox * b.cos + oz * b.sin;
        p.z += -ox * b.sin + oz * b.cos;
        moved = touched = true;
      });
      if (!moved) break;
    }
    return touched;
  }

  /** First box or the ground along a ray. `d` must have length 1. */
  raycast(o: Point, d: Point, max: number, sight = true): Hit | null {
    let best: Hit | null = null;
    let limit = max;
    if (d.y < -1e-6) {
      const t = -o.y / d.y;
      if (t >= 0 && t < limit && this.overLand(o.x + d.x * t, o.z + d.z * t)) { limit = t; best = { t, nx: 0, ny: 1, nz: 0, box: null }; }
    }
    this.tick++;
    const test = (b: Box) => {
      const dx = o.x - b.x, dy = o.y - b.y, dz = o.z - b.z;
      const ol = [dx * b.cos - dz * b.sin, dy, dx * b.sin + dz * b.cos];
      const dl = [d.x * b.cos - d.z * b.sin, d.y, d.x * b.sin + d.z * b.cos];
      const h = [b.hx, b.hy, b.hz];
      let near = -Infinity, far = Infinity, axis = 0;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(dl[i]) < 1e-9) { if (Math.abs(ol[i]) > h[i]) return; continue; }
        const s = Math.sign(dl[i]);
        const a = (-s * h[i] - ol[i]) / dl[i], e = (s * h[i] - ol[i]) / dl[i];
        if (a > near) { near = a; axis = i; }
        if (e < far) far = e;
      }
      if (near > far || near < 0 || near >= limit) return;
      limit = near;
      const s = -Math.sign(dl[axis]);
      best = axis === 1 ? { t: near, nx: 0, ny: s, nz: 0, box: b }
        : axis === 0 ? { t: near, nx: s * b.cos, ny: 0, nz: -s * b.sin, box: b }
          : { t: near, nx: s * b.sin, ny: 0, nz: s * b.cos, box: b };
    };
    // Walk the grid cell by cell and stop as soon as nothing closer can follow.
    let i = Math.floor(o.x / CELL), j = Math.floor(o.z / CELL);
    const si = d.x > 0 ? 1 : -1, sj = d.z > 0 ? 1 : -1;
    const ax = Math.abs(d.x) < 1e-9 ? Infinity : Math.abs(CELL / d.x), az = Math.abs(d.z) < 1e-9 ? Infinity : Math.abs(CELL / d.z);
    let tx = ax === Infinity ? Infinity : ((si > 0 ? (i + 1) * CELL - o.x : o.x - i * CELL) / CELL) * ax;
    let tz = az === Infinity ? Infinity : ((sj > 0 ? (j + 1) * CELL - o.z : o.z - j * CELL) / CELL) * az;
    let t = 0;
    while (t <= limit) {
      for (const b of this.grid.get(this.key(i, j)) ?? []) {
        if (!b.active || (sight && b.seeThrough) || this.stamp.get(b) === this.tick) continue;
        this.stamp.set(b, this.tick);
        test(b);
      }
      if (tx < tz) { t = tx; tx += ax; i += si; } else { t = tz; tz += az; j += sj; }
      if (t === Infinity) break;
    }
    return best;
  }

  /** True when nothing solid stands between two points. */
  clear(a: Point, b: Point) {
    const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z;
    const l = Math.hypot(x, y, z);
    if (l < 1e-6) return true;
    const hit = this.raycast(a, { x: x / l, y: y / l, z: z / l }, l - 0.02);
    return !hit;
  }
}
