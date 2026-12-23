export interface Dot { x: number; z: number }
/** Quarter turns: 0 = -z, 1 = +x, 2 = +z, 3 = -x. */
const STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/** A beam from a lamp over turnable mirrors to a receiver. Neighbours stand on common lines. */
export class LightPath {
  readonly turns: number[];
  private want: number[];
  /** @param dots lamp, mirrors in order, receiver. */
  constructor(private dots: Dot[], off: number[]) {
    this.want = dots.slice(1, -1).map((m, i) => { const n = dots[i + 2], dx = Math.sign(n.x - m.x), dz = Math.sign(n.z - m.z); return STEP.findIndex(([a, b]) => a === dx && b === dz); });
    this.turns = this.want.map((w, i) => (w + off[i]) % 4);
  }
  turn(i: number) { if (!this.solved) this.turns[i] = (this.turns[i] + 1) % 4; return this.solved; }
  /** Number of mirrors the light reaches. */
  get reached() { let n = 1; while (n <= this.want.length && this.turns[n - 1] === this.want[n - 1]) n++; return Math.min(n, this.want.length); }
  get solved() { return this.turns.every((t, i) => t === this.want[i]); }
  /** First mirror that still points the wrong way, or -1. */
  get wrong() { return this.turns.findIndex((t, i) => t !== this.want[i]); }
  solve() { this.want.forEach((w, i) => { this.turns[i] = w; }); }
  /** Corners of the beam; a lost beam ends `reach` metres after the last mirror. */
  points(reach = 9): Dot[] {
    if (this.solved) return this.dots;
    const n = this.reached, m = this.dots[n], [dx, dz] = STEP[this.turns[n - 1]];
    return [...this.dots.slice(0, n + 1), { x: m.x + dx * reach, z: m.z + dz * reach }];
  }
}
