import type { Action, Settings } from './settings';

export type Press = Action | 'pause' | 'skip' | 'previous' | 'weapon1' | 'weapon2' | 'weapon3' | 'weapon4' | 'weapon5' | 'journal' | 'mute';

/** One state for keyboard, mouse and touch. `held` is polled; `pressed` handlers fire once per press. */
export class Input {
  enabled = false;
  readonly held = new Set<Action | 'fire' | 'aim'>();
  /** Joystick direction, length 0..1. */
  stick = { x: 0, y: 0 };
  usingTouch = false;
  private look = { x: 0, y: 0 };
  /** Fingers: spread each step over a few frames, or the view jerks when frames are slow. */
  smooth = false;
  /** Share of the turning speed, lower while the crosshair is near a machine. */
  friction = 1;
  /** Where the finger turned the view in the last frame, or null. */
  turning: { x: number; y: number } | null = null;
  private listeners = new Map<Press, Array<() => void>>();
  private down = new Set<string>();
  /** Seconds a press of Fire still counts: a quick tap may begin and end between two frames. */
  tap = 0;
  fire() { this.held.add('fire'); this.tap = 0.2; }
  onLockLost: () => void = () => {};
  /** The browser refuses to capture the mouse (some embedded pages): look with the visible cursor instead. */
  free = false;
  /** After a pause the visible cursor may be anywhere: the first click only goes on, it does not fire. */
  asleep = false;
  private refused = 0; private lostAt = -9999; private quietUntil = 0;
  private edge = { x: 0, y: 0 };

  constructor(private canvas: HTMLElement, private settings: Settings) {
    addEventListener('keydown', (e) => this.key(e, true));
    addEventListener('keyup', (e) => this.key(e, false));
    addEventListener('blur', () => this.release());
    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled || this.usingTouch) return;
      e.preventDefault();
      // The click that captures the mouse is not a shot, and neither is one right after it.
      if (!this.locked && !this.free) { this.lock(); return; }
      if (!this.locked && this.asleep) { this.asleep = false; this.quietUntil = performance.now() + 220; return; }
      if (performance.now() < this.quietUntil) return;
      if (e.button === 0) this.fire();
      if (e.button === 2) this.held.add('aim');
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0) this.held.delete('fire');
      if (e.button === 2) this.held.delete('aim');
    });
    addEventListener('mousemove', (e) => {
      if (!this.enabled || this.usingTouch || !this.captured) return;
      // Some browsers report one huge jump right after locking.
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      if (this.free) {
        // Near the rim of the window the view keeps turning, since the cursor cannot go further.
        const rim = (v: number, size: number) => { const m = Math.min(90, size * 0.1); return v < m ? v / m - 1 : v > size - m ? 1 - (size - v) / m : 0; };
        this.edge.x = rim(e.clientX, innerWidth); this.edge.y = rim(e.clientY, innerHeight);
      }
      this.addLook(e.movementX * 0.0021 * this.settings.mouse, e.movementY * 0.0021 * this.settings.mouse);
    });
    let turned = 0;
    addEventListener('wheel', (e) => {
      if (!this.enabled || !(this.locked || this.free) || e.timeStamp - turned < 160 || !e.deltaY) return;
      turned = e.timeStamp;
      this.press(e.deltaY > 0 ? 'swap' : 'previous');
    }, { passive: true });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('mouseleave', () => { this.edge.x = this.edge.y = 0; });
    document.addEventListener('pointerlockchange', () => {
      if (this.locked) { this.refused = 0; this.quietUntil = performance.now() + 220; } else this.lostAt = performance.now();
      if (!this.locked && this.enabled) { this.release(); this.onLockLost(); }
    });
  }

  get locked() { return document.pointerLockElement === this.canvas; }

  /** True when moving the mouse turns the view (or fingers do). */
  get captured() { return this.locked || (this.free && !this.asleep) || this.usingTouch; }

  /** Must run inside a click or key press. */
  lock() {
    if (this.captured || this.free) return;
    const no = () => {
      // Browsers block capturing for about a second after Esc; that is not a real refusal.
      if (performance.now() - this.lostAt < 1700) return;
      if (++this.refused >= 2) { this.free = true; this.quietUntil = performance.now() + 220; }
    };
    try {
      const r = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      r?.catch?.(no);
    } catch { no(); }
  }

  unlock() { if (this.locked) document.exitPointerLock(); }

  on(action: Press, fn: () => void) {
    const list = this.listeners.get(action) ?? [];
    list.push(fn);
    this.listeners.set(action, list);
  }

  press(action: Press) { this.listeners.get(action)?.forEach((fn) => fn()); }

  private key(e: KeyboardEvent, isDown: boolean) {
    if (e.target instanceof HTMLElement && e.target.matches('input, textarea')) return;
    if (isDown && (e.ctrlKey || e.metaKey || e.altKey)) return;
    if (isDown && e.code === 'Tab' && this.enabled) { e.preventDefault(); if (!e.repeat) this.press('journal'); return; }
    if (isDown && !e.repeat) {
      if (e.code === 'KeyM') this.press('mute');
      if (e.code === 'Escape' || e.code === 'KeyP') this.press('pause');
      const digit = /^(?:Digit|Numpad)([1-5])$/.exec(e.code);
      if (digit && this.enabled) this.press(`weapon${digit[1]}` as Press);
      if (e.code === 'Space' || e.code === 'Enter') this.press('skip');
    }
    if (!isDown) this.down.delete(e.code);
    for (const [action, code] of Object.entries(this.settings.keys) as [Action, string][]) {
      const same = code === e.code || (code === 'ShiftLeft' && e.code === 'ShiftRight');
      if (!same) continue;
      if (!isDown) { this.held.delete(action); continue; }
      if (!this.enabled) continue;
      e.preventDefault();
      if (this.down.has(e.code)) continue;
      this.down.add(e.code);
      this.usingTouch = false;
      this.held.add(action);
      this.press(action);
    }
  }

  addLook(x: number, y: number) { this.look.x += x; this.look.y += y * (this.settings.invertY ? -1 : 1); }

  takeLook(dt = 0) {
    if (this.free && dt) this.addLook(this.edge.x * Math.abs(this.edge.x) * 2.6 * dt, this.edge.y * Math.abs(this.edge.y) * 1.6 * dt);
    const l = this.look;
    this.look = { x: 0, y: 0 };
    if (!this.smooth || !this.usingTouch || !dt) { this.turning = null; return l; }
    const k = 1 - Math.exp(-24 * dt), out = { x: l.x * k, y: l.y * k };
    this.look = { x: l.x - out.x, y: l.y - out.y };
    this.turning = Math.hypot(out.x, out.y) > 0.0006 ? out : null;
    return { x: out.x * this.friction, y: out.y * this.friction };
  }

  /** Movement wish in the player's frame: x right, y forward. */
  move() {
    let x = this.stick.x + (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0);
    let y = this.stick.y + (this.held.has('forward') ? 1 : 0) - (this.held.has('back') ? 1 : 0);
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y };
  }

  release() {
    this.held.clear(); this.down.clear(); this.tap = 0;
    this.stick.x = this.stick.y = 0; this.look = { x: 0, y: 0 }; this.edge.x = this.edge.y = 0;
  }
}
