export type PressResult = 'on' | 'ignored' | 'solved';

/** Levers that must all be pulled, in any order. */
export class Levers {
  constructor(readonly count: number, readonly done: number[] = []) {}
  get solved() { return this.done.length >= this.count; }
  isOn(i: number) { return this.done.includes(i); }
  /** Those still up. */
  get open() { return Array.from({ length: this.count }, (_, i) => i).filter((i) => !this.isOn(i)); }
  pull(i: number): PressResult {
    if (this.isOn(i)) return 'ignored';
    this.done.push(i);
    return this.solved ? 'solved' : 'on';
  }
}
