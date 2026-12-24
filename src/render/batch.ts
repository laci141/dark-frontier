import * as THREE from 'three';
import { look, shared } from './look';

export interface Lamp { x: number; y: number; z: number; r: number; g: number; b: number; power: number; range: number; main: boolean }
type V = [number, number, number];

const CHUNK = 44;

interface Bin { pos: number[]; nor: number[]; uv: number[]; col: number[]; idx: number[] }

/**
 * Collects all static geometry and merges it per material and per stretch of street, so the whole city
 * is a few dozen draw calls and whatever lies behind the camera is skipped.
 */
export class Batch {
  private bins = new Map<string, Bin>();
  lamps: Lamp[] = [];
  /** Sky visibility 0..1 at a point; set by the level for interiors. */
  sky: (x: number, y: number, z: number) => number = () => 1;

  lamp(x: number, y: number, z: number, color: THREE.Color, power: number, range: number, main = false) {
    this.lamps.push({ x, y, z, r: color.r, g: color.g, b: color.b, power, range, main });
  }

  private bin(material: string, x: number, z: number) {
    // Phones choke on the number of commands, not on triangles: there a piece is three times as long.
    const key = look.coarse ? `${material}|0|${Math.floor(z / (CHUNK * 3))}` : `${material}|${Math.floor(x / 90)}|${Math.floor(z / CHUNK)}`;
    let b = this.bins.get(key);
    if (!b) this.bins.set(key, b = { pos: [], nor: [], uv: [], col: [], idx: [] });
    return b;
  }

  /** Four corners counter-clockwise seen from outside; uv is [u0, v0, u1, v1] for corner a and c. */
  quad(material: string, a: V, b: V, c: V, d: V, uv: [number, number, number, number], color: V | V[] = [1, 1, 1], cuts = 1) {
    const bin = this.bin(material, (a[0] + c[0]) / 2, (a[2] + c[2]) / 2);
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const l = Math.hypot(...(n as V)) || 1;
    n = n.map((v) => v / l);
    const colors = (Array.isArray(color[0]) ? color : [color, color, color, color]) as V[];
    const nu = cuts > 1 ? Math.max(1, Math.ceil(Math.hypot(...(e as V)) / cuts)) : 1, nv = cuts > 1 ? Math.max(1, Math.ceil(Math.hypot(...(f as V)) / cuts)) : 1;
    const at = bin.pos.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const s = i / nu, t = j / nv;
      for (let k = 0; k < 3; k++) {
        bin.pos.push((a[k] * (1 - s) + b[k] * s) * (1 - t) + (d[k] * (1 - s) + c[k] * s) * t);
        bin.col.push((colors[0][k] * (1 - s) + colors[1][k] * s) * (1 - t) + (colors[3][k] * (1 - s) + colors[2][k] * s) * t);
      }
      bin.nor.push(n[0], n[1], n[2]);
      bin.uv.push(uv[0] + (uv[2] - uv[0]) * s, uv[1] + (uv[3] - uv[1]) * t);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const p = at + j * (nu + 1) + i;
      bin.idx.push(p, p + 1, p + nu + 2, p, p + nu + 2, p + nu + 1);
    }
  }

  /** A box with world-scaled texture. `skip` leaves out faces: x X y Y z Z (lower case = negative side). */
  box(material: string, x: number, y: number, z: number, sx: number, sy: number, sz: number,
    { yaw = 0, pitch = 0, roll = 0, tile = 3, color = [1, 1, 1] as V, skip = '', bevel = 0, cuts = 1 } = {}) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')).setPosition(x, y, z);
    const p = new THREE.Vector3();
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const at = (a: number, b: number, c: number): V => { p.set(a, b, c).applyMatrix4(m); return [p.x, p.y, p.z]; };
    const k = Math.min(bevel, hx * 0.8, hy * 0.8, hz * 0.8);
    const shift = (Math.abs(x * 0.37 + z * 0.73) % 1);
    const face = (id: string, a: V, b: V, c: V, d: V, w: number, h: number) => {
      if (skip.includes(id)) return;
      // Walls with bands or cables keep them level: their picture starts at the floor.
      const up = /^(labwall|tiles|tunnelwall|stonewall)$/.test(material) ? (y - hy) / tile : shift;
      this.quad(material, at(...a), at(...b), at(...c), at(...d), [shift, up, shift + w / tile, up + h / tile], color, cuts);
    };
    const X = hx - k, Y = hy - k, Z = hz - k;
    face('X', [hx, -Y, Z], [hx, -Y, -Z], [hx, Y, -Z], [hx, Y, Z], sz, sy);
    face('x', [-hx, -Y, -Z], [-hx, -Y, Z], [-hx, Y, Z], [-hx, Y, -Z], sz, sy);
    face('Y', [-X, hy, Z], [X, hy, Z], [X, hy, -Z], [-X, hy, -Z], sx, sz);
    face('y', [-X, -hy, -Z], [X, -hy, -Z], [X, -hy, Z], [-X, -hy, Z], sx, sz);
    face('Z', [-X, -Y, hz], [X, -Y, hz], [X, Y, hz], [-X, Y, hz], sx, sy);
    face('z', [X, -Y, -hz], [-X, -Y, -hz], [-X, Y, -hz], [X, Y, -hz], sx, sy);
    if (!k) return;
    const strip = (a: V, b: V, c: V, d: V, w: number) => this.quad(material, at(...a), at(...b), at(...c), at(...d), [shift, shift, shift + w / tile, shift + k / tile], color);
    for (const s of [1, -1]) {
      // Edges along x, y and z; the corners stay open, too small to notice.
      strip([-X * s, hy, Z * s], [-X * s, Y, hz * s], [X * s, Y, hz * s], [X * s, hy, Z * s], sx);
      strip([hx * s, Y, Z * s], [hx * s, Y, -Z * s], [X * s, hy, -Z * s], [X * s, hy, Z * s], sz);
      strip([X * s, -Y, hz * s], [hx * s, -Y, Z * s], [hx * s, Y, Z * s], [X * s, Y, hz * s], sy);
      strip([hx * s, -Y, -Z * s], [X * s, -Y, -hz * s], [X * s, Y, -hz * s], [hx * s, Y, -Z * s], sy);
    }
  }

  private bake(b: Bin, main: boolean) {
    const n = b.pos.length / 3;
    const out = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const x = b.pos[i * 3], y = b.pos[i * 3 + 1], z = b.pos[i * 3 + 2];
      let r = 0, g = 0, bl = 0;
      for (const l of this.lamps) {
        if (l.main !== main) continue;
        const dx = l.x - x, dy = l.y - y, dz = l.z - z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > l.range * l.range) continue;
        const d = Math.sqrt(d2) || 1;
        const facing = Math.max(0, ((dx * b.nor[i * 3] + dy * b.nor[i * 3 + 1] + dz * b.nor[i * 3 + 2]) / d) * 0.72 + 0.28);
        const e = (l.power * facing * (1 - d2 / (l.range * l.range)) ** 2) / (1 + d2 / 7);
        r += l.r * e; g += l.g * e; bl += l.b * e;
      }
      out.set([r, g, bl, main ? 0 : this.sky(x, y, z)], i * 4);
    }
    return out;
  }

  /** Lamp light arriving at a point, for things that move. */
  lightAt(x: number, y: number, z: number, out: THREE.Color) {
    out.setRGB(0, 0, 0);
    for (const l of this.lamps) {
      const d2 = (l.x - x) ** 2 + (l.y - y) ** 2 + (l.z - z) ** 2;
      if (d2 > l.range * l.range) continue;
      const e = (l.power * 0.6 * (look.twin ? (l.main ? shared.uPower.value : 1 - shared.uPower.value * 0.8) : 1) * (1 - d2 / (l.range * l.range)) ** 2) / (1 + d2 / 7);
      out.r += l.r * e; out.g += l.g * e; out.b += l.b * e;
    }
    return out;
  }

  build(group: THREE.Group, materials: (name: string) => THREE.Material | undefined, shadowless: Set<string>) {
    for (const [key, b] of this.bins) {
      const name = key.split('|')[0];
      const material = materials(name);
      if (!material) throw new Error(`Unknown material: ${name}`);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
      g.setAttribute('aLight', new THREE.BufferAttribute(this.bake(b, false), 4));
      if (look.twin) { const m = this.bake(b, true), three = new Float32Array((m.length / 4) * 3); for (let i = 0; i < m.length / 4; i++) three.set([m[i * 4], m[i * 4 + 1], m[i * 4 + 2]], i * 3); g.setAttribute('aMain', new THREE.BufferAttribute(three, 3)); }
      g.setIndex(b.idx);
      const mesh = new THREE.Mesh(g, material);
      mesh.castShadow = !shadowless.has(name);
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    this.bins.clear();
  }
}
