import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import type { Fx } from '../game/fx';
import type { Player } from '../player/player';
import type { ModelName } from '../render/assets';
import { moving, type Surface } from '../render/look';
import { ANGRY, CALM, WARY, stripedMaterial, type Striped } from '../render/stripes';
import { buildRig, sheetMaterial, type Rig } from '../render/models';
import type { Particles } from '../render/particles';
import type { Colliders } from '../world/collision';
import type { NavGrid } from '../world/nav';

export type Sound = 'charge' | 'shot' | 'heavy' | 'alert' | 'hurt' | 'armour' | 'explode' | 'step' | 'slam' | 'hum' | 'stun' | 'lost' | 'leap';
export interface Arena {
  scene: THREE.Object3D; solid: Colliders; nav: NavGrid; fx: Fx; particles: Particles; player: Player;
  all: Enemy[]; time: number;
  /** The player stands still in high grass. */
  veiled: boolean;
  /** Share of the usual speed of ordinary machines; lower on phones, where a thumb cannot follow. */
  ease: number;
  /** A silent weapon is firing: the others hear nothing. */
  quiet: boolean;
  /** Where the player started, until the first step or shot: nobody notices them from afar before that. */
  grace?: THREE.Vector3 | null;
  sound(name: Sound, at: THREE.Vector3, volume?: number): void;
  flash(p: THREE.Vector3, color: THREE.Color, power: number, decay: number): void;
}
export interface Zone { node: string; at: [number, number, number]; r: number; factor: number; kind: 'body' | 'weak' | 'armour' | 'shield' }
export interface Strike { t: number; zone: Zone; point: THREE.Vector3 }
export type Mood = 'patrol' | 'search' | 'attack' | 'stunned' | 'dead';

const xray = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 0.42, 0.12), transparent: true, opacity: 0.2, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });

export abstract class Enemy {
  readonly rig: Rig;
  readonly material: Surface;
  /** Stripes; bosses and their parts have none. */
  readonly skin: Striped | null;
  readonly pos = new THREE.Vector3();
  yaw = 0;
  mood: Mood = 'patrol';
  /** 0..1; at 1 the machine is sure it has found somebody. */
  aware = 0;
  protected lastSeen = new THREE.Vector3();
  protected unseen = 99;
  sees = false;
  protected stun = 0;
  protected glow = 3.2;
  protected blink = 0;
  protected tint = new THREE.Color(1, 1, 1);
  /** How far it can be heard dying, for the size of the burst. */
  protected bulk = 1;
  health: number;
  private ghosts: THREE.Mesh[] = [];
  route: Array<{ x: number; z: number }> = [];
  protected routeAt = 0;
  onDeath: () => void = () => {};
  abstract readonly name: string;
  abstract readonly zones: Zone[];
  /** Metres from pos up to the middle of the body. */
  abstract readonly middle: number;

  constructor(protected a: Arena, model: ModelName, readonly maxHealth: number, readonly scale: number, protected sight: number) {
    this.health = maxHealth;
    this.skin = sight > 0 && maxHealth <= 400 ? stripedMaterial(model) : null;
    this.material = this.skin?.material ?? moving(sheetMaterial(model));
    this.rig = buildRig(model, this.material);
    this.rig.root.scale.setScalar(scale);
    this.rig.root.rotation.order = 'YXZ';
    for (const m of Object.values(this.rig.nodes)) {
      const g = new THREE.Mesh(m.geometry, xray);
      g.visible = false; g.renderOrder = 8; g.raycast = () => {};
      m.add(g); this.ghosts.push(g);
    }
    a.scene.add(this.rig.root);
  }

  /** Bosses keep their speed: their attacks are timed. */
  protected get ease() { return this.maxHealth > 400 ? 1 : this.a.ease; }
  get alive() { return this.mood !== 'dead'; }
  center(out = new THREE.Vector3()) { return out.copy(this.pos).setY(this.pos.y + this.middle); }
  /** Where aim assist leads: past a shield, to the weak point behind it. */
  aimPoint(out = new THREE.Vector3()) {
    const weak = this.zones.some((z) => z.kind === 'shield') && this.zones.find((z) => z.kind === 'weak'), node = weak && this.rig.nodes[weak.node];
    return weak && node ? out.set(...weak.at).applyMatrix4(node.matrixWorld) : this.center(out);
  }
  showGhost(on: boolean) { if (this.ghosts[0].visible !== on) for (const g of this.ghosts) g.visible = on; }

  /** First body part along a ray, or null. */
  hitTest(o: THREE.Vector3, d: THREE.Vector3, max: number, grow = 0): Strike | null {
    const c = this.center().sub(o), along = c.dot(d), reach = 1.4 * this.bulk + 0.5 + grow;
    if (along < -reach || along > max + reach || c.lengthSq() - along * along > reach * reach) return null;
    let best: Strike | null = null;
    const p = new THREE.Vector3();
    for (const z of this.zones) {
      const node = this.rig.nodes[z.node];
      if (!node) continue;
      p.set(...z.at).applyMatrix4(node.matrixWorld).sub(o);
      const t = p.dot(d), r = z.r * this.scale + (z.kind === 'shield' || z.kind === 'armour' ? 0 : grow), gap = p.lengthSq() - t * t;
      if (t < 0 || gap > r * r) continue;
      const enter = Math.max(0, t - Math.sqrt(r * r - gap));
      // Weak points win ties, so a clean shot at the core is not eaten by the frame around it.
      const rank = enter - (z.kind === 'weak' ? 0.25 : 0);
      if (enter > max || (best && rank >= best.t - (best.zone.kind === 'weak' ? 0.25 : 0))) continue;
      best = { t: enter, zone: z, point: o.clone().addScaledVector(d, enter) };
    }
    return best;
  }

  damage(amount: number, zone: Zone | null, from: THREE.Vector3): number {
    if (!this.alive) return 0;
    const dealt = amount * (zone?.factor ?? 1) * (this.mood === 'patrol' ? 1.7 : 1);
    this.health -= dealt;
    this.blink = zone?.kind === 'shield' ? 0.25 : 1;
    this.a.sound(zone?.kind === 'armour' || zone?.kind === 'shield' ? 'armour' : 'hurt', this.pos, 0.7);
    this.lastSeen.copy(from); this.alarm();
    if (this.health <= 0) this.die(from);
    return dealt;
  }

  alarm(call = true) {
    this.aware = 1;
    if (this.mood === 'dead' || this.mood === 'attack' || this.mood === 'stunned') return;
    this.mood = 'attack'; this.unseen = 0;
    this.onAlarm();
    this.a.sound('alert', this.pos);
    if (call && !this.a.quiet) for (const e of this.a.all) if (e !== this && e.alive && e.pos.distanceTo(this.pos) < 24) { e.lastSeen.copy(this.lastSeen); e.alarm(false); }
  }
  protected onAlarm() {}

  stagger(time: number) {
    if (!this.alive) return;
    this.alarm(); this.stun = Math.max(this.stun, time); this.mood = 'stunned';
    this.a.sound('stun', this.pos);
  }

  protected die(from: THREE.Vector3) {
    this.mood = 'dead';
    this.showGhost(false);
    this.rig.root.updateMatrixWorld(true);
    const c = this.center();
    this.a.particles.burst(c, new THREE.Color(1, 0.45, 0.12), this.bulk > 1.5 ? 2.4 : 1);
    this.a.flash(c, new THREE.Color(1, 0.55, 0.2), this.bulk > 1.5 ? 160 : 60, 6);
    this.a.sound('explode', c);
    this.glow = 0; this.skin?.line.value.setScalar(0); this.material.emissiveIntensity = 0; this.material.color.setScalar(0.45);
    const parts = Object.values(this.rig.nodes);
    for (const g of this.ghosts) g.removeFromParent();
    this.a.fx.scatter(parts, c.clone().lerp(from, 0.06), this.bulk > 1.5 ? 5.5 : 4);
    this.rig.root.removeFromParent();
    this.onDeath();
  }

  /** Quiet shutdown from close by; only works on a machine that has not noticed anything. */
  get canDisable() { return this.alive && this.mood !== 'attack' && this.mood !== 'stunned'; }
  disable() { if (this.canDisable) { this.health = 0; this.a.particles.sparks(this.center(), { x: 0, y: 1, z: 0 }, new THREE.Color(0.4, 0.85, 1), 26, 4); this.die(this.a.player.pos); } }

  remove() { this.mood = 'dead'; this.rig.root.removeFromParent(); this.material.dispose(); }

  /** Looks for the player and moves the awareness meter. */
  protected sense(dt: number, eye: THREE.Vector3) {
    const p = this.a.player, to = p.eye.clone().sub(eye), d = to.length();
    const calm = this.mood === 'patrol' || this.mood === 'search';
    const ahead = (-Math.sin(this.yaw) * to.x - Math.cos(this.yaw) * to.z) / (Math.hypot(to.x, to.z) || 1);
    const cloak = p.suit.cloak;
    const reach = this.sight * (cloak ? (calm ? 0.1 : 0.16) : this.a.veiled ? (calm ? 0.2 : 0.42) : 1);
    this.sees = p.suit.integrity > 0 && !(calm && this.a.grace && d > 9) && d < reach && (!calm || ahead > 0.25) && this.a.solid.clear(eye, p.eye);
    if (this.sees) {
      this.unseen = 0; this.lastSeen.copy(p.pos);
      if (calm) this.aware += dt * (0.35 + 1.9 * (1 - d / reach)) * (0.6 + p.pace);
    } else {
      this.unseen += dt;
      if (calm) this.aware -= dt * 0.22;
      // Running nearby is heard through walls, unless the suit is hiding the player.
      if (calm && !cloak && p.pace > 0.8 && d < 9) this.aware += dt * 0.55;
    }
    this.aware = clamp(this.aware, 0, 1);
    if (calm && this.aware >= 1) this.alarm();
    if (this.mood === 'attack' && this.unseen > (cloak ? 2.4 : this.a.veiled ? 4 : 7)) { this.mood = 'search'; this.aware = 0.6; this.a.sound('lost', this.pos); }
    if (this.mood === 'search' && this.aware <= 0) this.mood = 'patrol';
  }

  /** Spread grows with distance moved per second, so running sideways really helps. */
  protected aim(from: THREE.Vector3, speed: number, spread: number) {
    const p = this.a.player, t = p.pos.clone().setY(p.pos.y + 1.15);
    const time = from.distanceTo(t) / speed;
    t.addScaledVector(p.vel, time * 0.55 * Math.random());
    const d = t.sub(from).normalize();
    d.x += (Math.random() - 0.5) * spread; d.y += (Math.random() - 0.5) * spread * 0.6; d.z += (Math.random() - 0.5) * spread;
    return d.normalize();
  }

  abstract think(dt: number): void;

  update(dt: number) {
    if (!this.alive) return;
    if (this.mood === 'stunned') {
      this.stun -= dt;
      if (Math.random() < dt * 14) this.a.particles.sparks(this.center(), { x: 0, y: 1, z: 0 }, new THREE.Color(0.4, 0.85, 1), 3, 3);
      if (this.stun <= 0) { this.mood = 'attack'; this.unseen = 0; }
    }
    this.think(dt);
    if (!this.alive) return;
    this.blink = damp(this.blink, 0, 9, dt);
    const flicker = this.mood === 'stunned' ? (Math.sin(this.a.time * 40) > 0 ? 0.3 : 1) : 1;
    this.material.emissiveIntensity = damp(this.material.emissiveIntensity, this.glow * flicker, 14, dt);
    this.material.color.copy(this.tint).multiplyScalar(1 + this.blink * 1.6);
    // The stripes tell what it knows.
    this.skin?.line.value.lerp(this.mood === 'attack' || this.mood === 'stunned' ? ANGRY : this.mood === 'search' || this.aware > 0.08 ? WARY : CALM, 1 - Math.exp(-8 * dt));
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
  }
}
