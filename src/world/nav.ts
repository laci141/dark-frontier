import type { Colliders } from './collision';

export interface Spot { x: number; z: number }

/** One-metre walking grid with A*. Doors and fences are read live, so opening one opens the path. */
export class NavGrid {
  private open: Uint8Array;
  private cost: Float32Array;
  private from: Int32Array;
  private state: Uint8Array;
  constructor(private c: Colliders, readonly x0: number, readonly z0: number, readonly w: number, readonly h: number, private radius: number) {
    this.open = new Uint8Array(w * h);
    this.cost = new Float32Array(w * h);
    this.from = new Int32Array(w * h);
    this.state = new Uint8Array(w * h);
    this.rebuild();
  }

  rebuild() {
    const p = { x: 0, y: 0, z: 0 };
    for (let j = 0; j < this.h; j++) {
      for (let i = 0; i < this.w; i++) {
        p.x = this.x0 + i + 0.5; p.z = this.z0 + j + 0.5; p.y = 0;
        const x = p.x, z = p.z;
        this.c.resolve(p, this.radius, 2, 0.45);
        this.open[j * this.w + i] = Math.hypot(p.x - x, p.z - z) < 0.3 && this.c.onLand(x, z, 0.45) ? 1 : 0;
      }
    }
  }

  private cell(s: Spot) {
    const i = Math.floor(s.x - this.x0), j = Math.floor(s.z - this.z0);
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i;
  }

  isOpen(s: Spot) { const c = this.cell(s); return c >= 0 && this.open[c] === 1; }

  nearestOpen(s: Spot, reach = 4): Spot | null {
    let best: Spot | null = null, bd = Infinity;
    for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
      const q = { x: Math.floor(s.x) + 0.5 + i, z: Math.floor(s.z) + 0.5 + j };
      const d = (q.x - s.x) ** 2 + (q.z - s.z) ** 2;
      if (d < bd && this.isOpen(q)) { bd = d; best = q; }
    }
    return best;
  }

  /** Way points from a to b, without the start. Empty when there is no way. */
  path(a: Spot, b: Spot, limit = 6000): Spot[] {
    const sa = this.nearestOpen(a), sb = this.nearestOpen(b);
    if (!sa || !sb) return [];
    const start = this.cell(sa), goal = this.cell(sb), w = this.w;
    this.state.fill(0);
    const gx = goal % w, gz = Math.floor(goal / w);
    const guess = (c: number) => { const dx = Math.abs((c % w) - gx), dz = Math.abs(Math.floor(c / w) - gz); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    const heap: [number, number][] = [[guess(start), start]];
    const push = (f: number, c: number) => {
      let i = heap.push([f, c]) - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          let m = i; const l = i * 2 + 1, r = l + 1;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
        }
      }
      return top[1];
    };
    this.cost[start] = 0; this.from[start] = -1; this.state[start] = 1;
    for (let n = 0; heap.length && n < limit; n++) {
      const c = pop();
      if (c === goal) break;
      if (this.state[c] === 2) continue;
      this.state[c] = 2;
      const x = c % w, z = Math.floor(c / w);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const nx = x + dx, nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= w || nz >= this.h) continue;
        const q = nz * w + nx;
        if (!this.open[q] || this.state[q] === 2) continue;
        if (dx && dz && (!this.open[z * w + nx] || !this.open[nz * w + x])) continue; // no cutting corners
        const g = this.cost[c] + (dx && dz ? 1.414 : 1);
        if (this.state[q] === 1 && g >= this.cost[q]) continue;
        this.cost[q] = g; this.from[q] = c; this.state[q] = 1;
        push(g + guess(q), q);
      }
    }
    if (this.state[goal] === 0) return [];
    const cells: Spot[] = [];
    for (let c = goal; c !== start && c >= 0; c = this.from[c]) cells.push({ x: this.x0 + (c % w) + 0.5, z: this.z0 + Math.floor(c / w) + 0.5 });
    cells.reverse();
    return cells;
  }
}
