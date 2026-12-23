import * as THREE from 'three';
import { clamp, dampAngle } from '../core/math';
import { GREEN } from '../render/look';
import type { Arena, Zone } from './enemy';
import { Ground } from './ground';

type Act = 'walk' | 'wind' | 'charge' | 'saw' | 'stomp' | 'back' | 'open';

/** Huge park machine. Armour everywhere; only when it has run itself into something solid does it open up. */
export class Keeper extends Ground {
  readonly name = 'Groundskeeper';
  readonly middle = 2;
  readonly zones: Zone[] = [
    { node: 'body', at: [0, 1, -1.55], r: 0.55, factor: 0.55, kind: 'weak' }, { node: 'body', at: [0, 1, -0.1], r: 1.2, factor: 0.16, kind: 'armour' }, { node: 'pack', at: [0, 0.2, 0.3], r: 0.75, factor: 0.16, kind: 'armour' },
    { node: 'foreL', at: [0, -0.1, -0.8], r: 0.45, factor: 0.3, kind: 'body' }, { node: 'foreR', at: [0, -0.1, -0.8], r: 0.45, factor: 0.3, kind: 'body' },
    ...(['foreleg', 'hindleg'] as const).flatMap((n): Zone[] => (['L', 'R'] as const).map((q) => ({ node: n + q, at: [0, -0.4, 0], r: 0.55, factor: 0.16, kind: 'armour' }))),
  ];
  act: Act = 'walk'; phase = 1;
  private side = false; private spin = 0; private lift = 0; private t = 0; private next = 2.6; private plan = 0; private dir = 0; private bitten = false; private gap = 0; private last: Act = 'saw'; private hips: number; private sag = 0;
  onOpen: () => void = () => {}; onWind: () => void = () => {}; onPhase: (n: number) => void = () => {}; onCrash: () => void = () => {};

  constructor(a: Arena, x: number, z: number, yaw = 0) {
    super(a, 'keeper', 1250, 1, 90);
    this.pos.set(x, 0, z); this.yaw = yaw; this.bulk = 3.2; this.mood = 'attack'; this.hips = this.rig.nodes.pelvis.position.y;
  }
  override get canDisable() { return false; }
  get open() { return this.act === 'open'; }
  override stagger() {}
  resume(phase: number, health: number) { this.phase = phase; this.health = health; }
  override damage(amount: number, zone: Zone | null, from: THREE.Vector3) {
    const floor = this.maxHealth * (this.phase === 1 ? 0.66 : this.phase === 2 ? 0.33 : -1), f = zone?.factor ?? 1;
    const dealt = super.damage(Math.min(amount, Math.max(1, (this.health - floor + 1) / f)), zone, from);
    if (this.alive && this.health <= floor) { this.phase++; this.set('walk'); this.next = 2.2; this.onPhase(this.phase); }
    return dealt;
  }
  private set(act: Act) {
    this.act = act; this.t = 0; this.gap = 0; this.bitten = false;
    const open = act === 'open', [eye, a, b, left, right] = this.zones;
    eye.factor = open ? 2.6 : 0.55; a.factor = b.factor = open ? 0.95 : 0.16; a.kind = b.kind = open ? 'body' : 'armour'; left.factor = right.factor = open ? 1 : 0.3;
  }

  think(dt: number) {
    const p = this.a.player, rate = 1 + (this.phase - 1) * 0.22, dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, d = Math.hypot(dx, dz), face = Math.atan2(-dx, -dz);
    this.t += dt; this.sees = true; this.mood = 'attack';
    let top = 0; this.glow = 3.4;
    if (this.act === 'walk') {
      top = 3.4 * rate; this.next -= dt * rate; this.plan -= dt;
      if (this.plan <= 0) { this.plan = 0.8; this.path = d > 6 ? this.a.nav.path(this.pos, p.pos).slice(0, 8) : []; }
      if (d < 6) this.yaw = dampAngle(this.yaw, face, 2.4, dt);
      if (this.next <= 0) {
        const act: Act = d < 7.5 ? 'stomp' : this.last === 'wind' ? 'saw' : 'wind';
        this.set(act); if (act !== 'stomp') this.last = act;
        if (act === 'wind') this.onWind();
        this.a.sound('charge', this.pos, 1.8); this.path = [];
      }
    } else if (this.act === 'wind') {
      // Scrapes and lowers itself; the direction is fixed a moment before it starts.
      this.glow = 5 + this.t * 16; if (this.t < 0.95) this.yaw = dampAngle(this.yaw, face, 5, dt);
      if (Math.random() < dt * 16) this.a.particles.puff({ x: this.pos.x + Math.sin(this.yaw) * 2.6, y: 0.2, z: this.pos.z + Math.cos(this.yaw) * 2.6 }, 2, 0.8, 0.34, 0.8);
      if (this.t > 1.25) { this.dir = this.yaw; this.set('charge'); this.a.sound('leap', this.pos, 1.8); }
    } else if (this.act === 'charge') {
      const v = Math.min(16.5, 6 + this.t * 26) * (0.9 + rate * 0.1), x = this.pos.x - Math.sin(this.dir) * v * dt, z = this.pos.z - Math.cos(this.dir) * v * dt;
      this.speed = v; this.glow = 16; this.pos.x = x; this.pos.z = z;
      this.a.solid.resolve(this.pos, 1.9, 3, 0.5);
      if (Math.random() < dt * 30) this.a.particles.puff(this.pos, 1, 0.9, 0.3, 0.7);
      if (!this.bitten && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 2.9) {
        this.bitten = true; this.a.fx.onPlayerHit({ damage: 34, from: this.pos.clone(), heavy: true });
        const s = Math.sign(-dx * Math.cos(this.dir) + dz * Math.sin(this.dir)) || 1; p.vel.x -= Math.cos(this.dir) * 9 * s; p.vel.z += Math.sin(this.dir) * 9 * s;
      }
      if (this.t > 0.2 && Math.hypot(this.pos.x - x, this.pos.z - z) > v * dt * 0.35) {
        const at = new THREE.Vector3(this.pos.x - Math.sin(this.dir) * 2.4, 1.6, this.pos.z - Math.cos(this.dir) * 2.4);
        this.a.particles.burst(at, new THREE.Color(0.8, 0.8, 0.6), 1.4); this.a.particles.puff(at, 12, 1.6, 0.4, 0.8); this.a.sound('slam', this.pos, 2); this.a.sound('stun', this.pos, 1.4);
        this.speed = 0; this.set('open'); this.onCrash(); this.onOpen();
      } else if (this.t > 2.4) { this.set('walk'); this.next = 1.4; this.speed = 3; }
    } else if (this.act === 'saw') {
      this.yaw = dampAngle(this.yaw, face, 4, dt); this.glow = 4 + Math.min(1, this.t / 0.8) * 12; this.gap -= dt;
      if (this.t > 0.8 && this.gap <= 0) {
        this.gap = 0.5 / rate; const tip = this.rig.nodes[this.side ? 'sawL' : 'sawR'].getWorldPosition(new THREE.Vector3()), aim = p.eye.clone().setY(p.pos.y + 0.9).sub(tip).normalize(), n = 2 + this.phase;
        for (let i = 0; i < n; i++) this.a.fx.bolt(tip, aim.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (i - (n - 1) / 2) * 0.2), 15, 9);
        this.side = !this.side; this.a.particles.flash(tip, GREEN, 1.4); this.a.sound('shot', tip, 1.4);
      }
      if (this.t > 2.7) { this.set('walk'); this.next = 1.5; }
    } else if (this.act === 'stomp') {
      this.glow = 5 + this.t * 16;
      if (this.t > 0.75 && !this.bitten) {
        this.bitten = true; this.a.sound('slam', this.pos, 2);
        for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283; this.a.particles.puff({ x: this.pos.x + Math.sin(a) * 5, y: 0.2, z: this.pos.z + Math.cos(a) * 5 }, 1, 1.1, 0.36, 1); }
        if (d < 7.6 && p.grounded) { this.a.fx.onPlayerHit({ damage: 20, from: this.pos.clone(), heavy: true }); p.vel.x += (dx / d) * 8; p.vel.z += (dz / d) * 8; }
      }
      if (this.t > 1.5) { this.set('back'); this.last = 'wind'; }
    } else if (this.act === 'back') {
      // Makes room for the next run, so nobody can stay under it.
      const v = 7.5 * Math.min(1, this.t * 2); this.yaw = dampAngle(this.yaw, face, 4, dt); this.path = [];
      this.pos.x += Math.sin(this.yaw) * v * dt; this.pos.z += Math.cos(this.yaw) * v * dt; this.speed = v;
      if (d > 13 || this.t > 2.1) { this.set('wind'); this.onWind(); this.a.sound('charge', this.pos, 1.8); }
    } else {
      this.glow = 9 + Math.sin(this.a.time * 13) * 5;
      if (Math.random() < dt * 14) this.a.particles.sparks(this.center(), { x: 0, y: 1, z: 0 }, GREEN, 4, 5);
      if (this.t > 6.2 - this.phase * 0.4) { this.set('walk'); this.next = 1.8; }
    }
    if (this.act === 'back') this.a.solid.resolve(this.pos, 1.7, 2, 0.5); else if (this.act !== 'charge') { this.sees = false; this.follow(dt, top, 1.7, 2.6); this.sees = true; }
    this.pose(dt);
  }

  private pose(dt: number) {
    const n = this.rig.nodes, old = Math.floor(this.gait / Math.PI), k = clamp(this.speed / 3, 0, 1);
    this.gait += dt * (this.speed > 0.3 ? 1.4 + this.speed * 0.95 : 0);
    if (Math.floor(this.gait / Math.PI) !== old && this.speed > 0.5) this.a.sound('step', this.pos, 1);
    const low = this.act === 'open' ? 1 : this.act === 'wind' ? 0.45 : this.act === 'stomp' ? (this.t < 0.75 ? -0.7 : 0.8) : 0;
    this.sag += (low - this.sag) * Math.min(1, dt * 8);
    // Diagonal pairs step together.
    for (const [name, foot, sign, a, b] of [['foreleg', 'foreshin', 1, 0, Math.PI], ['hindleg', 'hindshin', -1, Math.PI, 0]] as const) for (const [q, ph] of [['L', a], ['R', b]] as const) {
      const swing = Math.sin(this.gait + ph) * k, up = Math.max(0, Math.cos(this.gait + ph)) * k;
      n[name + q].rotation.x = swing * 0.3 + sign * (up * 0.3 + this.sag * 0.34); n[foot + q].rotation.x = -swing * 0.2 - sign * (up * 0.42 + this.sag * 0.34);
    }
    n.pelvis.position.y = this.hips - this.sag * 0.42 + Math.abs(Math.sin(this.gait)) * 0.09 * k;
    n.body.rotation.x = this.act === 'charge' ? -0.16 : this.act === 'open' ? 0.22 : 0;
    n.body.rotation.y = this.act === 'walk' ? Math.sin(this.a.time * 0.9) * 0.16 : 0;
    // Saws: raised while throwing, spread for the run, limp when it is stuck.
    const saw = this.act === 'saw', run = this.act === 'charge' || this.act === 'wind';
    this.lift += ((saw ? 1 : run ? 0.55 : this.act === 'open' ? -0.35 : this.act === 'stomp' ? 0.9 : 0) - this.lift) * Math.min(1, dt * 6);
    this.spin += dt * (saw || run ? 26 : this.act === 'open' ? 1.5 : 7);
    for (const [q, e] of [['L', 0], ['R', 1]] as const) {
      n[`arm${q}`].rotation.x = this.lift * 0.5 + Math.sin(this.gait + e * Math.PI) * 0.1 * k; n[`fore${q}`].rotation.x = this.lift * 0.45 + (saw ? Math.sin(this.a.time * 7 + e * 3) * 0.12 : 0);
      n[`saw${q}`].rotation.x = -this.spin;
    }
  }
}
