import { clamp } from '../core/math';
import type { Input, Press } from '../core/input';
import type { Settings } from '../core/settings';
import type { Suit } from '../player/suit';
import { $ } from './hud';

type Hold = 'fire' | 'aim' | 'sprint';
interface Button { id: string; label: string; icon: string; right?: number; left?: number; bottom?: number; top?: number; size: number; press?: Press; hold?: Hold; toggle?: boolean; look?: boolean }

const BUTTONS: Button[] = [
  { id: 'fire', label: 'Fire', icon: 'M12 3v5M12 16v5M3 12h5M16 12h5M12 11v2', right: 12, bottom: 74, size: 82, hold: 'fire', look: true },
  { id: 'jump', label: 'Jump', icon: 'M6 14l6-7 6 7M6 20l6-7 6 7', right: 22, bottom: 8, size: 58, press: 'jump' },
  { id: 'aim', label: 'Aim', icon: 'M12 5a7 7 0 100 14 7 7 0 000-14zM12 2v5M12 17v5M2 12h5M17 12h5', right: 106, bottom: 86, size: 54, hold: 'aim', toggle: true },
  { id: 'recharge', label: 'Recharge weapon', icon: 'M19 9A8 8 0 105 17M19 4v5h-5', right: 92, bottom: 18, size: 52, press: 'recharge' },
  { id: 'swap', label: 'Next weapon', icon: 'M4 8h13l-4-4M20 16H7l4 4', right: 154, bottom: 14, size: 50, press: 'swap' },
  { id: 'interact', label: 'Interact', icon: 'M8 12V5a2 2 0 014 0v6V9a2 2 0 014 0v3a2 2 0 013 1c0 5-2 8-7 8-4 0-6-3-8-7 1-2 3-2 4 0', right: 170, bottom: 74, size: 54, press: 'interact' },
  { id: 'cloak', label: 'Optical camouflage', icon: 'M3 12s4-6 9-6 9 6 9 6-4 6-9 6-9-6-9-6zM4 20L20 4', right: 66, top: 8, size: 46, press: 'cloak' },
  { id: 'shield', label: 'Energy shield', icon: 'M12 3l8 3v6c0 5-3 8-8 10-5-2-8-5-8-10V6z', right: 122, top: 8, size: 46, press: 'shield' },
  { id: 'scanner', label: 'Scanner', icon: 'M12 12l6-6M4 12a8 8 0 0113-6M8 12a4 4 0 014-4M12 20a8 8 0 01-8-8M20 12a8 8 0 01-8 8', right: 178, top: 8, size: 46, press: 'scanner' },
  { id: 'sprint', label: 'Sprint', icon: 'M5 6l6 6-6 6M12 6l6 6-6 6', left: 142, bottom: 78, size: 52, hold: 'sprint', toggle: true },
  { id: 'lamp', label: 'Suit lamp', icon: 'M9 18h6M10 21h4M12 3a6 6 0 00-4 10c1 1 1 2 1 3h6c0-1 0-2 1-3a6 6 0 00-4-10z', left: 152, bottom: 140, size: 46, press: 'lamp' },
  { id: 'pause', label: 'Pause', icon: 'M8 5v14M16 5v14', right: 10, top: 8, size: 46, press: 'pause' },
];

/** Direction of the stick, length 1. Near forward, back and sideways it locks on: nobody holds a thumb quite straight. */
export function steer(x: number, y: number) {
  if (!x && !y) return { x: 0, y: 0 };
  const quarter = Math.PI / 2, a = Math.atan2(x, y), axis = Math.round(a / quarter) * quarter, off = a - axis, free = 0.21;
  const b = axis + Math.sign(off) * Math.max(0, Math.abs(off) - free) * (quarter / 2 / (quarter / 2 - free));
  return { x: Math.sin(b), y: Math.cos(b) };
}

/** Joystick, camera area and buttons. Every finger is tracked on its own, so none can block another. */
export class Touch {
  /** Speed of the looking thumb in pixels per ms. */
  private pace = 0;
  private buttons = new Map<string, HTMLButtonElement>();
  private cancels: Array<() => void> = [];
  constructor(private input: Input, private settings: Settings) {
    const root = $('touch');
    const move = document.createElement('div'), look = document.createElement('div'), stick = document.createElement('div'), knob = document.createElement('i');
    move.className = 'move'; look.className = 'look'; stick.id = 'stick'; stick.append(knob);
    root.append(look, move, stick);
    this.joystick(move, stick, knob);
    this.camera(look);
    for (const b of BUTTONS) root.append(this.button(b));
    for (const type of ['touchstart', 'touchmove']) root.addEventListener(type, (e) => e.preventDefault(), { passive: false });
    root.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private track(el: HTMLElement, start: (e: PointerEvent) => void, moved: (e: PointerEvent) => void, end: () => void) {
    let id = -1;
    const stop = () => { if (id !== -1) { id = -1; end(); } };
    el.addEventListener('pointerdown', (e) => { if (id !== -1) return; e.preventDefault(); id = e.pointerId; try { el.setPointerCapture(id); } catch { /* finger already gone */ } this.input.usingTouch = true; start(e); });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === id) moved(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(t, (e) => { if (e.pointerId === id) stop(); });
    this.cancels.push(stop);
  }

  private joystick(area: HTMLElement, stick: HTMLElement, knob: HTMLElement) {
    let ox = 0, oy = 0;
    const R = 56;
    const at = (e: PointerEvent) => {
      let dx = e.clientX - ox, dy = e.clientY - oy; const l = Math.hypot(dx, dy), k = l > R ? R / l : 1;
      knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      // The middle follows a thumb that slides on, so the way back is never longer than the stick.
      if (l > R) { dx *= k; dy *= k; ox = e.clientX - dx; oy = e.clientY - dy; }
      const push = clamp((l - 8) / (R - 14), 0, 1), v = steer(dx, -dy);
      this.input.stick.x = v.x * push; this.input.stick.y = v.y * push;
    };
    this.track(area, (e) => {
      // The stick comes to the thumb, wherever it lands.
      const r = stick.getBoundingClientRect(), half = r.width / 2;
      // Only its picture stays on the screen; the middle is always under the thumb, or a thumb at the rim would walk off by itself.
      ox = e.clientX; oy = e.clientY;
      stick.style.left = `${clamp(ox, half + 4, innerWidth * 0.36) - half}px`; stick.style.top = `${clamp(oy, half + 4, innerHeight - half - 4) - half}px`; stick.style.bottom = 'auto'; at(e);
    }, at, () => { this.input.stick.x = this.input.stick.y = 0; knob.style.transform = ''; stick.removeAttribute('style'); });
  }

  /** A slow thumb aims finely, a quick one turns around. */
  private turn(e: PointerEvent, last: { x: number; y: number; t: number }) {
    const dt = Math.max(1, e.timeStamp - last.t), speed = Math.hypot(e.clientX - last.x, e.clientY - last.y) / Math.max(4, dt);
    // Screens send steps unevenly; the speed is averaged over about 20 ms, or the view would stutter.
    this.pace += (speed - this.pace) * (1 - Math.exp(-dt / 20));
    const gain = 0.5 + 0.7 * clamp((this.pace - 0.08) / 0.8, 0, 1);
    last.t = e.timeStamp;
    const k = (gain * 0.0029 * this.settings.touch * 420) / Math.max(320, Math.min(innerHeight, innerWidth));
    this.input.addLook((e.clientX - last.x) * k, (e.clientY - last.y) * k * 0.8);
    last.x = e.clientX; last.y = e.clientY;
  }

  private camera(area: HTMLElement) {
    const last = { x: 0, y: 0, t: 0 };
    this.track(area, (e) => { last.x = e.clientX; last.y = e.clientY; last.t = e.timeStamp; }, (e) => this.turn(e, last), () => {});
  }

  private button(b: Button) {
    const el = document.createElement('button'), last = { x: 0, y: 0, t: 0 };
    el.type = 'button'; el.dataset.id = b.id; el.setAttribute('aria-label', b.label);
    el.innerHTML = `<svg viewBox="0 0 24 24"><path d="${b.icon}"/></svg>`;
    el.style.setProperty('--s', `${b.size}px`);
    for (const side of ['left', 'right', 'top', 'bottom'] as const) if (b[side] !== undefined) el.style[side] = `calc(env(safe-area-inset-${side}, 0px) + ${b[side]}px)`;
    this.buttons.set(b.id, el);
    this.track(el, (e) => {
      last.x = e.clientX; last.y = e.clientY; last.t = e.timeStamp; el.classList.add('down');
      if (b.press) this.input.press(b.press);
      if (b.hold) { if (b.toggle && this.input.held.has(b.hold)) this.input.held.delete(b.hold); else if (b.hold === 'fire') this.input.fire(); else this.input.held.add(b.hold); }
    }, (e) => { if (b.look) this.turn(e, last); }, () => { el.classList.remove('down'); if (b.hold && !b.toggle) this.input.held.delete(b.hold); });
    return el;
  }

  show(on: boolean) { $('touch').hidden = !on; if (!on) this.cancels.forEach((c) => c()); }

  update(suit: Suit) {
    const set = (id: string, name: string, on: boolean) => { const c = this.buttons.get(id)!.classList; if (c.contains(name) !== on) c.toggle(name, on); };
    set('sprint', 'on', this.input.held.has('sprint')); set('aim', 'on', this.input.held.has('aim'));
    for (const a of ['scanner', 'shield', 'cloak'] as const) { set(a, 'on', a === 'scanner' ? suit.scan > 0 : suit[a]); set(a, 'cold', !suit.online || suit.cooldown[a] > 0); }
  }
}
