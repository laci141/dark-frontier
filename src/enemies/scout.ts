import * as THREE from 'three';
import { clamp, damp, dampAngle } from '../core/math';
import type { ModelName } from '../render/assets';
import type { Arena, Zone } from './enemy';
import { Ground } from './ground';

/** Four-legged hunter: runs in, crouches with a bright sensor, then leaps. Step aside and it lands open. */
export class Scout extends Ground {
  readonly name: string = 'Strider';
  readonly middle = 0.7;
  readonly zones: Zone[] = [
    { node: 'body', at: [0, 0.02, -0.5], r: 0.2, factor: 1.7, kind: 'weak' },
    { node: 'body', at: [0, 0.02, -0.2], r: 0.31, factor: 1, kind: 'body' }, { node: 'body', at: [0, 0.04, 0.3], r: 0.31, factor: 1, kind: 'body' },
    ...(['L', 'R'] as const).flatMap((s): Zone[] => ['foreleg', 'hindleg'].map((n) => ({ node: n + s, at: [0, -0.12, 0], r: 0.17, factor: 0.7, kind: 'body' }))),
  ];
  protected act: 'run' | 'crouch' | 'leap' | 'land' = 'run';
  private t = 0; private plan = 0; private next = 1 + Math.random(); private bitten = false;
  private v = new THREE.Vector3(); private low = 0; private hips: number; private pitch = 0;

  constructor(a: Arena, x: number, z: number, route: Array<{ x: number; z: number }> = [], yaw = 0, private kind: { model: ModelName; health: number; scale: number; bite: number; sight: number } = { model: 'scout', health: 52, scale: 1, bite: 17, sight: 28 }) {
    super(a, kind.model, kind.health, kind.scale, kind.sight);
    this.pos.set(x, 0, z); this.yaw = yaw; this.route = route; this.bulk = 0.8; this.hips = this.rig.nodes.body.position.y;
  }
  protected onAlarm() { this.plan = 0; this.next = 0.5 + Math.random(); this.act = 'run'; }
  private set(act: 'run' | 'crouch' | 'leap' | 'land') { this.act = act; this.t = 0; }

  think(dt: number) {
    const p = this.a.player;
    this.sense(dt, new THREE.Vector3(this.pos.x, this.pos.y + 0.75, this.pos.z));
    this.t += dt; this.plan -= dt;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, d = Math.hypot(dx, dz), face = Math.atan2(-dx, -dz);
    let top = 0, low = 0.1;
    this.glow = 3.2;
    if (this.mood === 'attack') {
      if (this.act === 'run') {
        top = d > 14 ? 6.8 : 5.4; this.next -= dt;
        if (this.plan <= 0) { this.plan = 0.7 + Math.random() * 0.5; if (this.next > 0.6 && d < 9) this.pickSpot(5, 9, 0.8); else this.path = this.a.nav.path(this.pos, p.pos).slice(0, 10); }
        const busy = this.a.all.some((e) => e !== this && e instanceof Scout && e.alive && (e.act === 'crouch' || e.act === 'leap'));
        if (this.next <= 0 && !busy && this.sees && d < 7.5 && d > 2 && Math.abs(p.pos.y - this.pos.y) < 1.6) { this.set('crouch'); this.a.sound('charge', this.pos, 0.8); }
      } else if (this.act === 'crouch') {
        low = 1; this.path = []; this.glow = 4 + this.t * 26 * this.ease; this.yaw = dampAngle(this.yaw, face, 9, dt);
        if (this.t > 0.58 / this.ease) {
          const time = 0.52, lead = 0.35;
          this.v.set((dx + p.vel.x * lead) / time, 0, (dz + p.vel.z * lead) / time);
          const l = Math.hypot(this.v.x, this.v.z); if (l > 15) this.v.multiplyScalar(15 / l);
          this.v.y = 4.4 + (p.pos.y - this.pos.y) / time; this.bitten = false; this.set('leap'); this.a.sound('leap', this.pos);
        }
      } else if (this.act === 'leap') {
        this.v.y -= 17 * dt; this.glow = 14;
        this.pos.addScaledVector(this.v, dt);
        const floor = this.a.solid.groundAt(this.pos.x, this.pos.z, 0.3, this.pos.y + 0.4);
        if (this.a.solid.resolve(this.pos, 0.45, 1, 0.2)) { this.v.x *= 0.3; this.v.z *= 0.3; }
        if (!this.bitten && Math.hypot(this.pos.x - p.pos.x, this.pos.z - p.pos.z) < 1.05 && Math.abs(this.pos.y - p.pos.y) < 1.5) {
          this.bitten = true; this.a.fx.onPlayerHit({ damage: this.kind.bite, from: this.pos.clone(), heavy: true });
          p.vel.x += this.v.x * 0.45; p.vel.z += this.v.z * 0.45; this.v.x *= -0.2; this.v.z *= -0.2;
        }
        if (this.pos.y <= floor && this.v.y < 0) { this.pos.y = floor; this.set('land'); this.a.sound('step', this.pos, 0.8); this.a.particles.puff(this.pos, 4, 0.4, 0.4); }
      } else {
        low = this.t < 0.5 ? 0.8 : 0.1; this.path = []; this.glow = 1.2;
        if (this.t > 1.05 / this.ease) { this.set('run'); this.next = (1.3 + Math.random() * 1.5) / this.ease; this.plan = 0; }
      }
    } else if (this.mood === 'search') {
      top = 3.4; if (this.plan <= 0) { this.plan = 2.4; this.path = this.a.nav.path(this.pos, this.lastSeen).slice(0, 24); }
      if (!this.path.length) this.yaw += dt * 1.3;
    } else if (this.mood === 'patrol') { top = 1.5; this.glow = 2.4; this.patrol(dt); } else {
      low = 1; this.path = []; if (this.act === 'leap') this.pos.y = this.a.solid.groundAt(this.pos.x, this.pos.z, 0.3, this.pos.y + 0.4); this.act = 'run';
    }
    this.low = damp(this.low, low, 10, dt);
    if (this.act !== 'leap') { const sees = this.sees; this.sees = false; this.follow(dt, top, 0.45, 7); this.sees = sees; }
    this.pitch = damp(this.pitch, this.act === 'leap' ? clamp(this.v.y * 0.09, -0.5, 0.5) : 0, 10, dt);
    this.pose(dt);
  }

  private pose(dt: number) {
    const n = this.rig.nodes, old = Math.floor(this.gait / Math.PI), k = clamp(this.speed / 3, 0, 1), c = this.low;
    this.gait += dt * (this.speed > 0.2 ? 3 + this.speed * 2 : 0);
    if (Math.floor(this.gait / Math.PI) !== old && this.speed > 0.5) this.a.sound('step', this.pos, 0.14);
    const air = this.act === 'leap' ? 1 : 0;
    for (const [s, ph] of [['L', 0], ['R', Math.PI]] as const) {
      const a = Math.sin(this.gait + ph), u = Math.max(0, Math.cos(this.gait + ph)), b = -a, w = Math.max(0, -Math.cos(this.gait + ph));
      n[`foreleg${s}`].rotation.x = (a * 0.5 + u * 0.2) * k - c * 0.55 + air * 0.9;
      n[`forefoot${s}`].rotation.x = -u * 0.7 * k + c * 1.05 - air * 0.3;
      n[`hindleg${s}`].rotation.x = (b * 0.5 + w * 0.1) * k + c * 0.42 - air * 0.8;
      n[`hindshin${s}`].rotation.x = -w * 0.4 * k - c * 0.55; n[`hindfoot${s}`].rotation.x = w * 0.5 * k + c * 0.35 + air * 0.3;
    }
    n.body.position.y = this.hips - c * 0.13 + Math.abs(Math.sin(this.gait)) * 0.03 * k;
    n.body.rotation.x = this.pitch + Math.sin(this.gait * 2) * 0.025 * k - c * 0.06;
  }
}
