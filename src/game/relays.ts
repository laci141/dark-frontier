export type PressResult = 'on' | 'wrong' | 'ignored' | 'solved';

/** Three breakers that must be closed in phase order. */
export class RelayPuzzle {
  done: number[] = [];
  /** `order[i]` is the breaker that comes i-th. */
  constructor(readonly order: number[]) {}
  get solved() { return this.done.length === this.order.length; }
  /** 1-based phase of a breaker, as the scanner shows it. */
  phase(i: number) { return this.order.indexOf(i) + 1; }
  isOn(i: number) { return this.done.includes(i); }
  press(i: number): PressResult {
    if (this.solved || this.isOn(i)) return 'ignored';
    if (this.order[this.done.length] !== i) { this.done = []; return 'wrong'; }
    this.done.push(i);
    return this.solved ? 'solved' : 'on';
  }
}
