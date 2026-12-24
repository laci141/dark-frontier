/** Holds the picture to a number of frames per second, and tells how much time really passed since the last one. */
export class Pace {
  private shown: number; private due = 0;
  constructor(start: number) { this.shown = start; }
  /** Seconds since the last picture, or null when it is too early for the next. @param limit 0 = no limit */
  next(now: number, limit: number): number | null {
    // Screens are never quite on time, so a little early is fine.
    if (limit && now < this.due - 2.5) return null;
    const dt = Math.max(0, (now - this.shown) / 1000);
    this.shown = now; this.due = limit ? Math.max(this.due + 1000 / limit, now) : 0;
    return dt;
  }
}
