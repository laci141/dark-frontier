/** Four coolant valves in a ring: turning one also turns the next. Solved when all are open. */
export class ValveRing {
  open: boolean[];
  constructor(readonly count = 4, turns: number[] = [0, 1]) {
    this.open = Array.from({ length: count }, () => true);
    // Built backwards from the solution, so it can always be solved.
    for (const t of turns) this.flip(t);
  }
  private flip(i: number) { for (const k of [i, (i + 1) % this.count]) this.open[k] = !this.open[k]; }
  get solved() { return this.open.every(Boolean); }
  turn(i: number) { if (!this.solved) this.flip(i); return this.solved; }
}
