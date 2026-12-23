/** Memory lock: it shows an order, the player repeats it; every round is one step longer. */
export class Sequence {
  readonly order: number[];
  round = 0;
  private at = 0;
  /** @param pick returns 0..panels-1; @param rounds lengths of the rounds. */
  constructor(private panels: number, readonly rounds: number[], pick: () => number) {
    this.order = [];
    // Never the same panel twice in a row: two flashes would look like one.
    while (this.order.length < Math.max(...rounds)) { const n = pick() % panels; if (n !== this.order.at(-1)) this.order.push(n); else this.order.push((n + 1) % this.panels); }
  }
  get solved() { return this.round >= this.rounds.length; }
  /** What is shown in this round. */
  get shown() { return this.solved ? [] : this.order.slice(0, this.rounds[this.round]); }
  get done() { return this.at; }
  get expected() { return this.solved ? -1 : this.order[this.at]; }
  press(i: number): 'right' | 'wrong' | 'round' | 'solved' {
    if (this.solved) return 'solved';
    if (i !== this.expected) { this.at = 0; return 'wrong'; }
    if (++this.at < this.rounds[this.round]) return 'right';
    this.at = 0; this.round++;
    return this.solved ? 'solved' : 'round';
  }
}
