import { pages } from '../core/pages';
import * as THREE from 'three';
import { clamp } from '../core/math';
import { SUIT, type Ability, type Suit } from '../player/suit';
import { assetUrl } from '../render/assets';
import { ORDER, WEAPONS, type Weapon, type WeaponName } from '../player/weapon';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export interface Marker { at: THREE.Vector3; text: string; kind: 'goal' | 'item' | 'foe' | 'big'; pinned?: boolean }

const ABILITIES: Array<[Ability, string]> = [['scanner', 'Scanner'], ['shield', 'Shield'], ['cloak', 'Camouflage']];
export const keyName = (code: string) => code.replace(/^Key|^Digit/, '').replace(/^ShiftLeft$/, 'Shift').replace(/^ControlLeft$/, 'Ctrl').replace(/^AltLeft$/, 'Alt').replace(/^Arrow/, '');

/** Writes to the page only when a value really changed. */
/** Portraits of the people who speak. */
export const FACES: Record<string, string> = { Ilya: 'ilya', 'Dr. Hana Okoye': 'okoye', 'Mara Venn': 'mara', 'Marek Venn': 'marek', 'Rhea Solberg': 'rhea', 'Emil Brandt': 'brandt' };

export class Hud {
  private last = new Map<string, string | number | boolean>();
  private ability = {} as Record<Ability, HTMLElement>;
  private markers: HTMLSpanElement[] = [];
  private lineEnd = 0; private parts: Array<{ text: string; time: number }> = []; private speaker = '';
  onPrompt: () => void = () => {};

  private faces: HTMLImageElement[] = [];
  constructor(private keys: Record<string, string>) {
    // Fetched early, or a face would show up after its line.
    for (const f of Object.values(FACES)) this.faces.push(Object.assign(new Image(), { src: assetUrl(`face-${f}.webp`) }));
    for (const [id, name] of ABILITIES) {
      const e = document.createElement('div');
      e.className = 'ability';
      e.append(document.createElement('kbd'), name);
      $('abilities').append(e);
      this.ability[id] = e;
    }
    ORDER.forEach((_, i) => { const e = document.createElement('i'); e.textContent = String(i + 1); $('slots').append(e); });
    $('prompt').addEventListener('pointerdown', (e) => { e.preventDefault(); this.onPrompt(); });
    this.refreshKeys();
  }

  refreshKeys() { for (const [id] of ABILITIES) this.ability[id].firstChild!.textContent = keyName(this.keys[id]); this.last.delete('prompt'); }

  private set(key: string, value: string | number | boolean, apply: () => void) { if (this.last.get(key) !== value) { this.last.set(key, value); apply(); } }
  private scale(id: string, v: number) { const k = Math.round(clamp(v, 0, 1) * 200) / 200; this.set(id, k, () => { $(id).style.transform = `scaleX(${k})`; }); }

  show(on: boolean) { $('hud').hidden = !on; }

  objective(text: string, hint = '') {
    this.set('obj', `${text}|${hint}`, () => {
      const fresh = $('obj-text').textContent !== text;
      $('obj-text').textContent = text; $('obj-hint').textContent = hint; $('objective').hidden = !text;
      if (fresh) this.nudge();
    });
  }
  /** Draws the eye to the goal once more. */
  nudge() { const o = $('objective'); o.classList.remove('fresh'); void o.offsetWidth; o.classList.add('fresh'); }

  /** Subtitles on or off; the voices go on. */
  subtitles(on: boolean) { document.body.classList.toggle('no-lines', !on); }
  /** Long lines come in short parts, so the box stays low and never reaches the crosshair. */
  say(who: string, text: string, seconds: number) {
    this.speaker = who;
    this.parts = pages(text, this.room(who)).map((t) => ({ text: t, time: (seconds * t.length) / text.length }));
    this.nextPart();
  }
  /** Letters that fit into two or three lines; phones have larger letters and buttons on both sides. */
  private room(who: string) {
    if (!document.body.classList.contains('touch') || document.body.classList.contains('film')) return innerWidth < 1000 ? 66 : 96;
    return Math.round(clamp(((Math.min(innerWidth - 442, 420) - 20) / 8) * 2 - who.length - 4, 24, 66));
  }
  private nextPart() {
    const part = this.parts.shift();
    if (!part) { this.silence(); return; }
    const s = $('subtitle'), who = this.speaker, { text } = part;
    s.textContent = '';
    const face = FACES[who];
    s.classList.toggle('faced', !!face);
    if (face) { const i = document.createElement('img'); i.src = assetUrl(`face-${face}.webp`); i.alt = ''; s.append(i); }
    if (who) { const b = document.createElement('b'); b.textContent = who; s.append(b); }
    const line = document.createElement('span'); line.append(...s.querySelectorAll('b'), text); s.append(line);
    this.lineEnd = part.time;
  }
  /** Counts game time, so a line waits while the game is paused. */
  speech(dt: number) { if (this.lineEnd > 0 && (this.lineEnd -= dt) <= 0) this.nextPart(); }
  silence() { $('subtitle').textContent = ''; this.lineEnd = 0; this.parts = []; }

  toast(text: string) {
    const p = document.createElement('p');
    p.textContent = text;
    $('toast').append(p);
    while ($('toast').childElementCount > 3) $('toast').firstChild!.remove();
    setTimeout(() => p.remove(), 4100);
  }

  prompt(text: string | null, touch: boolean) {
    this.set('prompt', `${text}|${touch}`, () => {
      const p = $('prompt');
      p.hidden = !text; p.textContent = '';
      if (!text) return;
      if (!touch) { const k = document.createElement('kbd'); k.textContent = keyName(this.keys.interact); p.append(k); }
      p.append(text);
    });
  }

  boss(name: string | null, share = 0) {
    this.set('boss', name ?? '', () => { $('boss').hidden = !name; $('boss-name').textContent = name ?? ''; });
    if (name) this.scale('boss-bar', share);
  }

  /** @param level 0..1 how close the machines are to noticing; 2 = they have. */
  alert(level: number) {
    const k = level >= 2 ? 200 : Math.round(level * 50) * 2;
    this.set('alert', k, () => {
      const a = $('alert');
      a.hidden = k === 0; a.classList.toggle('found', k === 200); a.style.setProperty('--k', `${Math.min(100, k)}%`);
      a.lastElementChild!.textContent = k === 200 ? 'Detected' : 'Being noticed';
    });
  }

  veil(text: string | null) { this.set('veil', text ?? '', () => { $('veil').hidden = !text; $('veil').textContent = text ?? ''; }); }

  hit(kind: 'body' | 'weak' | 'kill') { const h = $('hit'); h.setAttribute('class', ''); void h.getBoundingClientRect(); h.setAttribute('class', `show ${kind}`); }

  hurtFrom(angle: number) {
    const i = document.createElement('i');
    i.style.transform = `rotate(${angle}rad)`;
    $('hurt-from').append(i);
    i.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1100, easing: 'ease-in' }).onfinish = () => i.remove();
    while ($('hurt-from').childElementCount > 5) $('hurt-from').firstChild!.remove();
  }

  tint(color: string, strength: number) {
    const o = Math.round(strength * 40) / 40;
    this.set('tint', `${color}${o}`, () => { $('tint').style.setProperty('--c', color); $('tint').style.setProperty('--o', String(o)); });
  }

  /** The browser never draws more often than the screen refreshes, so the time per frame tells more than the count. */
  fps(n: number | null, gpu = 0, more = '') {
    const text = n === null ? '' : `${n} FPS${gpu ? `, graphics card ${gpu.toFixed(1)} ms of ${(1000 / Math.max(n, 1)).toFixed(1)} (${Math.min(100, Math.round((gpu * n) / 10))}%)` : ''}${more}`;
    this.set('fps', text, () => { $('fps').hidden = n === null; $('fps').textContent = text; });
  }

  update(suit: Suit, weapon: Weapon, onTarget: boolean, gap: number) {
    this.set('suit', suit.online, () => { $('suit').hidden = !suit.online; });
    this.scale('bar-integrity', suit.integrity / SUIT.integrity); this.scale('bar-energy', suit.energy / SUIT.energy);
    this.set('low', suit.integrity < 35, () => $('bar-integrity').classList.toggle('low', suit.integrity < 35));
    const full: Record<Ability, number> = { scanner: SUIT.scannerTime + SUIT.scannerCooldown, shield: SUIT.shieldCooldown, cloak: SUIT.cloakCooldown };
    for (const [id] of ABILITIES) {
      const on = id === 'scanner' ? suit.scan > 0 : suit[id], ready = Math.round((1 - suit.cooldown[id] / full[id]) * 40) / 40, cold = suit.cooldown[id] > 0 || suit.energy < SUIT.scannerCost;
      this.set(id, `${on}${ready}${cold}`, () => { const e = this.ability[id]; e.classList.toggle('on', on); e.classList.toggle('cold', cold && !on); e.style.setProperty('--ready', String(ready)); });
    }
    const w = weapon;
    this.set('weapon', w.enabled, () => { $('weapon').hidden = !w.enabled; });
    this.set('cell', w.recharging > 0 ? '··' : w.cell, () => { $('cell').textContent = w.recharging > 0 ? '··' : String(w.cell); $('weapon').classList.toggle('empty', w.cell === 0); });
    this.set('gun', `${w.current}${[...w.owned].join()}`, () => {
      $('weapon-name').textContent = w.spec.label; $('cell-max').textContent = '/ ∞';
      ORDER.forEach((n: WeaponName, i) => { ($('slots').children[i] as HTMLElement).className = n === w.current ? 'now' : w.owned.has(n) ? '' : 'none'; ($('slots').children[i] as HTMLElement).title = WEAPONS[n].label; });
    });
    this.set('cross', `${w.enabled}${onTarget}${w.scoped}`, () => { $('cross').hidden = w.scoped; $('cross').className = `${onTarget ? 'enemy' : ''} ${w.enabled ? '' : 'bare'}`; $('scope').hidden = !w.scoped; });
    const g = Math.round(gap);
    this.set('gap', g, () => $('cross').style.setProperty('--g', `${g}px`));
  }

  private v = new THREE.Vector3();
  place(all: Marker[], camera: THREE.PerspectiveCamera) {
    const w = innerWidth, h = innerHeight, c = camera.getWorldPosition(new THREE.Vector3());
    // The goal and phase numbers always show; of the rest only the nearest, or a scan buries the view.
    const minor = all.filter((m) => m.kind === 'item' || m.kind === 'foe').sort((a, b) => a.at.distanceToSquared(c) - b.at.distanceToSquared(c)).slice(0, 8);
    const list = [...all.filter((m) => m.kind === 'goal' || m.kind === 'big'), ...minor];
    while (this.markers.length < list.length) { const e = document.createElement('span'); $('markers').append(e); this.markers.push(e); }
    const labels: Array<[number, number]> = [];
    this.markers.forEach((e, i) => {
      const m = list[i];
      if (!m) { if (e.style.display !== 'none') e.style.display = 'none'; return; }
      this.v.copy(m.at).applyMatrix4(camera.matrixWorldInverse);
      const behind = this.v.z > -0.1, side = Math.sign(this.v.x) || 1;
      this.v.applyMatrix4(camera.projectionMatrix);
      let x = this.v.x, y = this.v.y;
      // Behind the player: to the side on which turning is shorter.
      if (behind) { x = side * 2; y = 0; }
      const out = behind || Math.abs(x) > 0.92 || Math.abs(y) > 0.86;
      if (out && !m.pinned) { e.style.display = 'none'; return; }
      if (out) { const k = Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.8, 1e-3); x /= k; y /= k; }
      const d = Math.round(m.at.distanceTo(c)); let sx = (x * 0.5 + 0.5) * w, sy = (-y * 0.5 + 0.5) * h;
      if (m.pinned) {
        // The goal keeps out of the panels in the corners, and of the stick and the buttons of a phone.
        const touch = document.body.classList.contains('touch'), low = touch ? h - 205 : h - 175, wide = w / 2 - (touch ? 270 : 300);
        if (sy > low && (out || Math.abs(sx - w / 2) > wide)) sy = low;
        if (touch) sy = Math.min(sy, h - 92);
        if (sy < 118 && (sx < 400 || (touch && sx > w - 250))) sy = 118;
        // Messages below the goal panel and the prompt with its key would hide it.
        const notes = $('toast').childElementCount, first = touch ? 100 : 112, key = h * (touch ? 0.55 : 0.66);
        if (notes && sx < (touch ? 260 : 420) && sy > first - 30 && sy < first + 30 + notes * 34) { if (touch) sx = 300; else sy = first + 30 + notes * 34; }
        if (!$('prompt').hidden && Math.abs(sx - w / 2) < 190 && sy > key - 46 && sy < key + 56) sy = key - 46;
        if (out) e.style.setProperty('--turn', `${Math.atan2(sx - w / 2, h / 2 - sy).toFixed(2)}rad`);
      }
      // Labels that would cover an earlier one shrink to their symbol.
      const crowded = m.kind !== 'big' && labels.some(([a, b]) => Math.abs(a - sx) < 105 && Math.abs(b - sy) < 34);
      if (!crowded) labels.push([sx, sy]);
      const text = m.kind === 'big' ? m.text : crowded ? '' : m.text && !out ? `${m.text}\u00a0 ${d} m` : `${d} m`;
      if (e.textContent !== text) e.textContent = text;
      const look = out ? `${m.kind} off` : m.kind;
      if (e.className !== look) e.className = look;
      e.style.display = '';
      // Nothing covers the spot people aim at: labels turn faint there.
      e.style.opacity = Math.abs(sx - w / 2) < 52 && Math.abs(sy + 10 - h / 2) < 40 ? '0.3' : '';
      e.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -8px)`;
    });
  }
}
