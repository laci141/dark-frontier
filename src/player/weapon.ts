import * as THREE from 'three';
import { clamp, damp, lerp } from '../core/math';
import type { Input } from '../core/input';
import type { Enemy, Strike } from '../enemies/enemy';
import type { Fx } from '../game/fx';
import { modelData } from '../render/assets';
import { CYAN, GREEN, moving, type Surface } from '../render/look';
import { buildRig, partGeometry, sheetMaterial } from '../render/models';
import type { Particles } from '../render/particles';
import type { Colliders } from '../world/collision';
import type { Player } from './player';

export type WeaponName = 'pistol' | 'rifle' | 'cannon' | 'rail' | 'bow';
export const ORDER: WeaponName[] = ['pistol', 'rifle', 'cannon', 'rail', 'bow'];
type V = [number, number, number];
interface Spec {
  label: string; note: string; damage: number; delay: number; cell: number; recharge: number; rays: number; spread: number; range: number; kick: number; push: number;
  color: THREE.Color; zoom: number; scope?: boolean; pierce?: boolean; auto: boolean;
  /** Where the weapon sits from the hip and when aiming, and where the hands go. */
  hip: V; aim: V; right: V; left: V; leftTurn: V;
  /** Neither breaks the camouflage nor wakes other machines. */
  silent?: boolean;
}
export const WEAPONS: Record<WeaponName, Spec> = {
  pistol: { label: 'P-7 Spark', note: 'Precise sidearm', damage: 23, delay: 0.21, cell: 14, recharge: 0.95, rays: 1, spread: 0.004, range: 90, kick: 0.013, push: 0.035, color: CYAN, zoom: 1.3, auto: false,
    hip: [0.14, -0.165, -0.46], aim: [0, -0.108, -0.42], right: [0.004, -0.045, 0.135], left: [-0.022, -0.064, 0.122], leftTurn: [0.42, -0.62, 1.75] },
  rifle: { label: 'AR-49 Pulse', note: 'Rapid fire', damage: 13, delay: 0.108, cell: 40, recharge: 1.35, rays: 1, spread: 0.006, range: 120, kick: 0.0085, push: 0.03, color: CYAN, zoom: 1.45, auto: true,
    hip: [0.18, -0.205, -0.47], aim: [0, -0.1505, -0.3], right: [0.004, -0.088, 0.206], left: [-0.004, -0.058, -0.17], leftTurn: [0.3, -0.5, 2.15] },
  cannon: { label: 'Shockwave', note: 'Stuns at close range', damage: 16, delay: 0.95, cell: 5, recharge: 1.7, rays: 10, spread: 0.085, range: 20, kick: 0.05, push: 0.12, color: new THREE.Color(1, 0.62, 0.2), zoom: 1.12, auto: true,
    hip: [0.25, -0.27, -0.46], aim: [0.12, -0.22, -0.42], right: [0.02, -0.13, 0.2], left: [-0.06, -0.15, -0.04], leftTurn: [0.3, -0.45, 2.4] },
  rail: { label: 'Longline Rail', note: 'Pierces shields', damage: 150, delay: 1.15, cell: 4, recharge: 2, rays: 1, spread: 0.002, range: 240, kick: 0.045, push: 0.11, color: new THREE.Color(0.62, 0.42, 1), zoom: 3.2, scope: true, pierce: true, auto: false,
    hip: [0.2, -0.215, -0.46], aim: [0, -0.145, -0.34], right: [0.004, -0.108, 0.335], left: [-0.004, -0.09, -0.03], leftTurn: [0.3, -0.5, 2.15] },
  bow: { label: 'Whisper Bow', note: 'Silent, keeps the camouflage', damage: 92, delay: 0.85, cell: 6, recharge: 1.6, rays: 1, spread: 0.002, range: 110, kick: 0.012, push: 0.05, color: GREEN, zoom: 1.9, auto: false, silent: true,
    hip: [0.19, -0.215, -0.47], aim: [0, -0.162, -0.36], right: [0.004, -0.085, 0.145], left: [-0.004, -0.058, -0.13], leftTurn: [0.3, -0.5, 2.15] },
};
const SWAP = 0.42;

/** Something that is not a machine and reacts to a shot. */
export interface Target { at: THREE.Vector3; radius: number; hit: () => void }

export class Weapon {
  readonly group = new THREE.Group();
  private bodies = {} as Record<WeaponName, THREE.Group>;
  private materials: Surface[] = [];
  private lit = {} as Record<WeaponName, Surface>;
  private rightHand: THREE.Mesh; private leftHand: THREE.Mesh;
  current: WeaponName = 'pistol';
  private next: WeaponName | null = null;
  readonly owned = new Set<WeaponName>();
  readonly cells: Record<WeaponName, number> = { pistol: 0, rifle: 0, cannon: 0, rail: 0, bow: 0 };
  enabled = false;
  private wait = 0; private swap = 0; private latch = false;
  recharging = 0;
  private back = 0; private lift = 0; private swayX = 0; private swayY = 0; private down = 1; private heat = 0;
  private lastYaw = 0; private lastPitch = 0;
  /** Distance of the crosshair arms in pixels. */
  bloom = 0;
  onFire: (w: WeaponName) => void = () => {};
  onSilent: (on: boolean) => void = () => {};
  onEmpty: () => void = () => {};
  onRecharge: (done: boolean) => void = () => {};
  onSwap: () => void = () => {};
  onMissing: (w: WeaponName) => void = () => {};
  onHit: (e: Enemy, s: Strike, dealt: number, killed: boolean) => void = () => {};

  constructor(private solid: Colliders, private fx: Fx, private particles: Particles, private player: Player) {
    const skin = moving(sheetMaterial('glove', { emissiveIntensity: 2.2, roughness: 0.6, metalness: 0.15 }), true);
    this.materials.push(skin);
    const part = modelData('glove').parts[0];
    this.rightHand = new THREE.Mesh(partGeometry('glove', part, 1), skin); this.leftHand = new THREE.Mesh(partGeometry('glove', part, -1), skin);
    // The photographed hand lies palm down; turned upright its thumb points up.
    this.rightHand.rotation.set(0.62, 0.3, -Math.PI / 2, 'YXZ');
    this.leftHand.rotation.order = 'YXZ';
    for (const h of [this.rightHand, this.leftHand]) h.scale.setScalar(0.72);
    this.group.traverse((o) => { o.castShadow = false; o.frustumCulled = false; });
    this.group.visible = false;
    this.show('pistol');
  }

  get spec() { return WEAPONS[this.current]; }
  get cell() { return this.cells[this.current]; }
  get scoped() { return !!this.spec.scope && this.player.aimZoom > 0.82; }

  /** Models are built when a weapon is carried for the first time; no mission has to load all of them. */
  private build(name: WeaponName) {
    if (this.bodies[name]) return;
    const m = moving(sheetMaterial(name, { emissiveIntensity: 2.4, roughness: 0.46 }), true), body = buildRig(name, m).root;
    this.lit[name] = m; this.materials.push(m); this.bodies[name] = body;
    body.visible = false; body.traverse((o) => { o.castShadow = false; o.frustumCulled = false; }); this.group.add(body);
  }

  private show(name: WeaponName) {
    this.current = name; this.build(name);
    for (const n of ORDER) if (this.bodies[n]) this.bodies[n].visible = n === name;
    const s = WEAPONS[name];
    this.bodies[name].add(this.rightHand, this.leftHand);
    this.rightHand.position.set(...s.right); this.leftHand.position.set(...s.left); this.leftHand.rotation.set(...s.leftTurn, 'YXZ');
  }

  reset(owned: WeaponName[]) {
    owned.forEach((o) => this.build(o));
    this.owned.clear(); owned.forEach((o) => this.owned.add(o));
    this.enabled = owned.length > 0; this.recharging = this.wait = this.swap = 0; this.next = null; this.down = 1; this.bloom = 0;
    for (const n of ORDER) this.cells[n] = WEAPONS[n].cell;
    this.show(owned.includes('rifle') ? 'rifle' : 'pistol');
    this.group.visible = this.enabled;
  }

  give(name: WeaponName) { this.build(name); this.owned.add(name); this.cells[name] = WEAPONS[name].cell; this.enabled = true; this.group.visible = true; this.select(name); }

  select(name: WeaponName) {
    if (this.enabled && !this.owned.has(name)) { this.onMissing(name); return; }
    if (!this.enabled || (this.next ?? this.current) === name) return;
    this.next = name; this.recharging = 0; if (this.swap <= 0) this.swap = SWAP;
    this.onSwap();
  }

  cycle(step = 1) {
    const list = ORDER.filter((n) => this.owned.has(n));
    if (list.length > 1) this.select(list[(list.indexOf(this.next ?? this.current) + step + list.length) % list.length]);
  }

  recharge() {
    if (!this.enabled || this.recharging > 0 || this.swap > 0 || this.cell >= this.spec.cell) return;
    this.recharging = this.spec.recharge; this.onRecharge(false);
  }

  /** Enemy under the crosshair, for the reticle and automatic fire. */
  target(enemies: Enemy[], grow: number): { enemy: Enemy; strike: Strike } | null {
    const o = this.player.eye, d = this.player.forward(), range = this.spec.range;
    const wall = this.solid.raycast(o, d, range)?.t ?? range;
    let best: { enemy: Enemy; strike: Strike } | null = null;
    for (const enemy of enemies) {
      const strike = enemy.alive ? enemy.hitTest(o, d, wall, grow) : null;
      if (strike && (!best || strike.t < best.strike.t)) best = { enemy, strike };
    }
    return best;
  }

  /** Share of the recoil that moves the view; a thumb cannot pull it back as a mouse can. */
  steady = 1;
  /** Things to shoot at besides machines, such as the button of the laser wall. */
  targets: Target[] = [];
  /** The one a ray meets first, if nothing stands in front of it. */
  private struck(o: THREE.Vector3, d: THREE.Vector3, limit: number): Target | null {
    let best: Target | null = null, near = limit;
    for (const t of this.targets) {
      const k = t.at.clone().sub(o), along = k.dot(d), miss = k.lengthSq() - along * along, r2 = (t.radius + (this.steady < 1 ? 0.15 : 0)) ** 2;
      if (along <= 0 || miss > r2) continue;
      const enter = along - Math.sqrt(r2 - miss);
      if (enter < near) { near = enter; best = t; }
    }
    return best;
  }
  /** Is such a thing under the crosshair? */
  get onTarget() { if (!this.targets.length || !this.enabled) return false; const o = this.player.eye, d = this.player.forward(); return !!this.struck(o, d, this.solid.raycast(o, d, this.spec.range)?.t ?? this.spec.range); }

  muzzleWorld() { return this.bodies[this.current].localToWorld(new THREE.Vector3(...modelData(this.current).points.muzzle)); }

  private fire(enemies: Enemy[], grow: number) {
    const m = this.spec, p = this.player, shock = this.current === 'cannon', rail = this.current === 'rail';
    this.cells[this.current]--; this.wait = m.delay;
    const o = p.eye.clone(), aim = p.forward(), from = this.muzzleWorld();
    const right = new THREE.Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw)), up = right.clone().cross(aim);
    const spread = m.spread * (1 - p.aimZoom * 0.75) + (m.rays === 1 && !m.scope ? this.bloom * 0.0003 : m.scope ? 0.03 * (1 - p.aimZoom) : 0);
    this.onSilent(!!m.silent);
    const hits = new Map<Enemy, { strike: Strike; dealt: number }>(), struck = new Set<Target>();
    for (let i = 0; i < m.rays; i++) {
      const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * spread;
      const d = aim.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
      const wall = this.solid.raycast(o, d, m.range);
      let limit = wall?.t ?? m.range;
      const found: Array<{ e: Enemy; s: Strike }> = [];
      for (const e of enemies) { const k = e.alive ? e.hitTest(o, d, limit, grow) : null; if (k) found.push({ e, s: k }); }
      found.sort((x, y) => x.s.t - y.s.t);
      if (!m.pierce && found.length) { found.length = 1; limit = found[0].s.t; }
      const thing = this.struck(o, d, limit); if (thing) struck.add(thing);
      const end = o.clone().addScaledVector(d, limit);
      this.fx.trace(from, end, m.color, rail ? 0.035 : shock ? 0.012 : 0.013, rail ? 0.4 : shock ? 0.13 : 0.09);
      for (const { e, s } of found) {
        const back = d.clone().negate(), hard = s.zone.kind === 'armour' || s.zone.kind === 'shield';
        this.particles.sparks(s.point, back, hard ? new THREE.Color(1, 0.8, 0.5) : m.color, s.zone.kind === 'weak' ? 12 : rail ? 24 : 5, 5);
        this.particles.flash(s.point, m.color, rail ? 1 : 0.35);
        const fall = shock ? clamp(1.25 - s.t / m.range, 0.25, 1) : 1;
        // The rail goes through plates that stop everything else.
        const zone = rail && hard ? { ...s.zone, factor: 0.75 } : shock && s.zone.kind === 'shield' ? { ...s.zone, factor: 0.35 } : s.zone;
        const dealt = e.damage(m.damage * fall, zone, p.pos);
        const old = hits.get(e);
        hits.set(e, { strike: old && old.strike.zone.kind === 'weak' ? old.strike : s, dealt: (old?.dealt ?? 0) + dealt });
        if (shock && e.alive && s.t < 13) e.stagger(2.2 - s.t * 0.08);
      }
      if (wall && (m.pierce || !found.length)) {
        const n = { x: wall.nx, y: wall.ny, z: wall.nz };
        this.particles.sparks(end, n, m.color, rail ? 26 : 4, rail ? 7 : 3.5);
        this.particles.puff(end, rail ? 4 : 1, rail ? 0.4 : 0.16, 0.4);
        this.fx.mark(end, n, rail ? 0.24 : 0.09);
      }
    }
    this.onSilent(false);
    for (const [e, h] of hits) this.onHit(e, h.strike, h.dealt, !e.alive);
    for (const t of struck) t.hit();
    if (!this.scoped) this.particles.flash(from, m.color, m.auto && !shock ? 0.2 : 0.4, 0.05, 2);
    this.back = m.push; this.lift += m.push * 3; this.heat = 1;
    this.bloom = Math.min(26, this.bloom + m.kick * 340);
    p.recoil(m.kick * this.steady); p.yaw += (Math.random() - 0.5) * m.kick * 0.5 * this.steady; p.pitch = Math.min(1.5, p.pitch + m.kick * 0.22 * this.steady);
    this.onFire(this.current);
  }

  update(dt: number, input: Input, enemies: Enemy[], grow: number, auto: boolean) {
    const p = this.player;
    this.wait = Math.max(-1, this.wait - dt);
    if (this.recharging > 0) {
      this.recharging -= dt;
      if (this.recharging <= 0) { this.recharging = 0; this.cells[this.current] = this.spec.cell; this.onRecharge(true); }
    }
    if (this.swap > 0) {
      this.swap -= dt;
      if (this.next && this.swap < SWAP / 2) { this.show(this.next); this.next = null; }
    }
    const aiming = this.enabled && input.held.has('aim') && !this.recharging && this.swap <= 0;
    p.aimZoom = damp(p.aimZoom, aiming ? 1 : 0, 13, dt);
    const m = this.spec;
    let shot = false;
    const held = input.held.has('fire') || input.tap > 0 || auto;
    input.tap = Math.max(0, input.tap - dt);
    if (!held) this.latch = false;
    // Single-shot weapons also repeat while held, just a little slower than quick clicks.
    if (this.enabled && held && !this.recharging && this.swap <= 0 && this.wait <= (this.latch && !m.auto ? -0.1 : 0)) {
      this.latch = true; input.tap = 0;
      if (this.cell > 0) { this.fire(enemies, grow); shot = true; } else { this.onEmpty(); this.recharge(); }
    }
    this.bloom = damp(this.bloom, 5 + p.pace * 12 + (p.grounded ? 0 : 10) - p.aimZoom * 4, 8, dt);

    // Pose: the weapon lags behind turns, swings with the steps and drops while sprinting or recharging.
    this.swayX = damp(this.swayX, clamp((p.yaw - this.lastYaw) / Math.max(dt, 1e-3) * 0.012, -0.06, 0.06), 9, dt);
    this.swayY = damp(this.swayY, clamp((p.pitch - this.lastPitch) / Math.max(dt, 1e-3) * 0.012, -0.05, 0.05), 9, dt);
    this.lastYaw = p.yaw; this.lastPitch = p.pitch;
    this.back = damp(this.back, 0, 14, dt); this.lift = damp(this.lift, 0, 9, dt); this.heat = damp(this.heat, 0, 6, dt);
    const run = p.sprinting && p.pace > 0.6 && !shot && this.wait <= 0 ? 1 : 0;
    const dip = this.recharging > 0 ? Math.sin(clamp(1 - this.recharging / m.recharge, 0, 1) * Math.PI) : 0;
    const drop = this.swap > 0 ? Math.sin((this.swap / SWAP) * Math.PI) : 0;
    this.down = damp(this.down, this.enabled ? run * 0.55 : 1, 9, dt);
    const z = p.aimZoom, a = p.stride * Math.PI, bob = p.pace * (1 - z * 0.85);
    this.group.position.set(
      lerp(m.hip[0], m.aim[0], z) + this.swayX * (1 - z * 0.6) + Math.sin(a) * 0.012 * bob,
      lerp(m.hip[1], m.aim[1], z) - drop * 0.3 - Math.abs(Math.cos(a)) * 0.014 * bob + this.swayY * 0.5 - this.down * 0.13 - dip * 0.1 + Math.sin(performance.now() * 0.0012) * 0.0018,
      lerp(m.hip[2], m.aim[2], z) + this.back);
    this.group.rotation.set(this.swayY * 0.8 + this.lift * 0.09 - this.down * 0.25 - dip * 0.35 - drop * 0.6, this.swayX * 1.3 + this.down * 0.55, this.swayX * -1.2 + dip * 0.5 - this.down * 0.1, 'YXZ');
    this.lit[this.current].emissiveIntensity = (this.recharging > 0 ? 0.4 : 1 + 1.5 * (this.cell / m.cell)) + this.heat * 2.4;
    this.group.visible = this.enabled && !this.scoped;
    const veil = p.suit.cloak;
    for (const k of this.materials) if (k.transparent !== veil) { k.transparent = veil; k.opacity = veil ? 0.22 : 1; k.needsUpdate = true; }
  }
}
