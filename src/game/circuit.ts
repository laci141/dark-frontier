/** Sides of a tile: 0 up, 1 right, 2 down, 3 left. */
const TURN = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const STRAIGHT = [1, 3], BEND = [0, 1];
/** Shape and right turn of each of the nine tiles, row by row. */
const PLAN: Array<[number[], number]> = [[BEND, 1], [STRAIGHT, 0], [BEND, 2], [BEND, 3], [BEND, 1], [BEND, 3], [STRAIGHT, 1], [BEND, 0], [STRAIGHT, 0]];
const PATH = [3, 0, 1, 2, 5, 4, 7, 8];

/** Three by three turnable conductors. Current comes in on the left of the middle row and has to leave at the lower right. */
export class Circuit {
  readonly turns: number[];
  /** @param off how many quarter turns each tile starts away from its place. */
  constructor(off: number[]) { this.turns = PLAN.map(([, t], i) => (t + off[i]) % 4); }
  shape(i: number) { return PLAN[i][0] === STRAIGHT ? 'straight' : 'bend'; }
  private sides(i: number) { return PLAN[i][0].map((s) => (s + this.turns[i]) % 4); }
  /** Tiles the current reaches, in order, and whether it leaves at the end. */
  get flow(): { tiles: number[]; done: boolean } {
    const tiles: number[] = []; let x = 0, y = 1, from = 3;
    while (x >= 0 && y >= 0 && x < 3 && y < 3) {
      const i = y * 3 + x, s = this.sides(i);
      if (!s.includes(from) || tiles.includes(i)) return { tiles, done: false };
      tiles.push(i);
      const out = s[0] === from ? s[1] : s[0];
      if (i === 8 && out === 1) return { tiles, done: true };
      x += TURN[out][0]; y += TURN[out][1]; from = (out + 2) % 4;
    }
    return { tiles, done: false };
  }
  get solved() { return this.flow.done; }
  turn(i: number) { if (!this.solved) this.turns[i] = (this.turns[i] + 1) % 4; return this.solved; }
  /** First tile of the planned way that is not in place, or -1. */
  get wrong() { return PATH.find((i) => (this.turns[i] - PLAN[i][1]) % (this.shape(i) === 'straight' ? 2 : 4) !== 0) ?? -1; }
}
