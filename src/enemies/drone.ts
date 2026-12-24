import * as THREE from 'three';
import { damp, dampAngle } from '../core/math';
import type { ModelName } from '../render/assets';
import { Enemy, type Arena, type Zone } from './enemy';

/** Fast flying scout. Circles the player, lights up its eye, then fires a short burst. */
export class Drone extends Enemy {
  readonly name: string = 'Scout drone';
  readonly middle = 0;
  readonly zones: Zone[] = [
    { node: 'body', at: [0, 0, -0.36], r: 0.2, factor: 2, kind: 'weak' },
    { node: 'body', at: [0, 0.02, 0], r: 0.36, factor: 1, kind: 'body' },
    { node: 'podL', at: [0, 0, 0], r: 0.17, factor: 1.2, kind: 'body' }, { node: 'podR', at: [0, 0, 0], r: 0.17, factor: 1.2, kind: 'body' },
  ];
  private vel = new THREE.Vector3();
  private goal = new THREE.Vector3();
  private rethink = 0;
  private cooldown = 1.2 + Math.random();
  private charge = 0; private burst = 0; private gap = 0;
  private seed = Math.random() * 100;
  private roll = 0; private tilt = 0;

  constructor(a: Arena, x: number, y: number, z: number, route: Array<{ x: number; z: number }> = [], private roof = 6, kind: { model: ModelName; health: number; scale: number } = { model: 'drone', health: 62, scale: 1.18 }) {
    super(a, kind.model, kind.health, kind.scale, 34);
    this.pos.set(x, y, z); this.goal.copy(this.pos);
    this.route = route.length ? route : [{ x, z }];
  }

  protected onAlarm() { this.cooldown = 0.7 + Math.random() * 0.9; this.rethink = 0; }

  private free(p: THREE.Vector3) {
    const q = { x: p.x, y: p.y - 0.4, z: p.z };
    this.a.solid.resolve(q, 0.75, 0.8, -1);
    return Math.hypot(q.x - p.x, q.z - p.z) < 0.02 && this.a.solid.clear(this.pos, p);
  }

  private pickSpot() {
    const p = this.a.player.pos, base = Math.atan2(this.pos.x - p.x, this.pos.z - p.z);
    for (let i = 0; i < 10; i++) {
      const a = base + (Math.random() - 0.5) * (1.3 + i * 0.35), r = 7.5 + Math.random() * 6.5;
      const s = new THREE.Vector3(p.x + Math.sin(a) * r, p.y + 2 + Math.random() * (this.roof - 2.6), p.z + Math.cos(a) * r);
      if (this.free(s) && this.a.solid.clear(s, this.a.player.eye)) { this.goal.copy(s); return; }
    }
    // Nowhere good to go: follow the walking path, it leads around corners.
    const way = this.a.nav.path(this.pos, p);
    const s = way[Math.min(5, way.length - 1)];
    if (s) this.goal.set(s.x, p.y + 2.4, s.z);
  }

  think(dt: number) {
    const p = this.a.player;
    this.sense(dt, this.pos);
    this.rethink -= dt;
    let top = 2.2, face = this.yaw;
    if (this.mood === 'attack') {
      // On phones it hangs still while it aims and fires: that is the moment to hit it.
      top = this.ease < 1 && (this.charge > 0 || this.burst > 0) ? 0.6 : 7 * this.ease * this.ease;
      if (this.rethink <= 0) { this.pickSpot(); this.rethink = (1.3 + Math.random() * 1.6) / this.ease; }
      face = Math.atan2(-(p.pos.x - this.pos.x), -(p.pos.z - this.pos.z));
      this.tilt = Math.atan2(p.eye.y - 0.4 - this.pos.y, Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z));
      this.shoot(dt);
    } else if (this.mood === 'search') {
      top = 4;
      this.goal.set(this.lastSeen.x, this.lastSeen.y + 2.6, this.lastSeen.z);
      if (this.pos.distanceTo(this.goal) < 2.5) face = this.yaw + dt * 60; else face = Math.atan2(-this.vel.x, -this.vel.z);
      this.tilt = damp(this.tilt, 0, 3, dt); this.glow = 3.2;
    } else if (this.mood === 'patrol') {
      const r = this.route[this.routeAt];
      this.goal.set(r.x, this.goal.y, r.z);
      if (Math.hypot(this.pos.x - r.x, this.pos.z - r.z) < 1.2) this.routeAt = (this.routeAt + 1) % this.route.length;
      face = this.route.length > 1 ? Math.atan2(-(r.x - this.pos.x), -(r.z - this.pos.z)) : this.yaw + Math.sin(this.a.time * 0.4 + this.seed) * 0.02;
      this.tilt = damp(this.tilt, 0, 3, dt); this.glow = 2.4;
    } else { top = 0; this.goal.copy(this.pos); this.goal.y = Math.max(0.9, this.pos.y - 1); this.charge = this.burst = 0; }

    const to = this.goal.clone().sub(this.pos), d = to.length();
    to.multiplyScalar(d > 0.01 ? Math.min(top, d * 1.8) / d : 0);
    for (const e of this.a.all) if (e !== this && e.alive && e instanceof Drone) {
      const away = this.pos.clone().sub(e.pos), l = away.length();
      if (l < 2.6 && l > 0.01) to.addScaledVector(away, ((2.6 - l) * 2) / l);
    }
    this.vel.x = damp(this.vel.x, to.x, 2.6, dt); this.vel.y = damp(this.vel.y, to.y, 2.6, dt); this.vel.z = damp(this.vel.z, to.z, 2.6, dt);
    this.pos.addScaledVector(this.vel, dt);
    const body = { x: this.pos.x, y: this.pos.y - 0.4, z: this.pos.z };
    this.a.solid.resolve(body, 0.62, 0.8, -1);
    this.pos.x = body.x; this.pos.z = body.z;
    this.pos.y = Math.max(this.a.solid.groundAt(this.pos.x, this.pos.z, 0.5, this.pos.y) + 0.6, Math.min(this.pos.y, this.a.solid.ceilingAt(this.pos.x, this.pos.z, 0.5, this.pos.y - 0.2) - 0.55));
    this.yaw = dampAngle(this.yaw, face, this.mood === 'attack' ? 7 : 2.4, dt);
    const side = this.vel.x * Math.cos(this.yaw) - this.vel.z * Math.sin(this.yaw);
    this.roll = damp(this.roll, -side * 0.07, 6, dt);
    const r = this.rig.root.rotation;
    r.x = damp(r.x, this.mood === 'stunned' ? 0.4 : this.tilt, 8, dt); r.z = this.roll + Math.sin(this.a.time * 2.1 + this.seed) * 0.02;
    const bob = Math.sin(this.a.time * 2.6 + this.seed) * 0.05;
    this.rig.nodes.body.position.y = bob;
    const speed = -this.vel.x * Math.sin(this.yaw) - this.vel.z * Math.cos(this.yaw);
    for (const n of ['podL', 'podR']) if (this.rig.nodes[n]) this.rig.nodes[n].rotation.x = damp(this.rig.nodes[n].rotation.x, -speed * 0.09, 6, dt);
  }

  protected shoot(dt: number) {
    this.cooldown -= dt;
    if (this.charge > 0) {
      this.charge -= dt; this.glow = 3 + (0.6 - this.charge) * 26;
      if (this.charge <= 0) { this.burst = 3; this.gap = 0; }
    } else if (this.burst > 0) {
      this.gap -= dt;
      if (this.gap <= 0) {
        this.gap = 0.14; this.burst--;
        const m = this.rig.nodes.body.localToWorld(new THREE.Vector3(0, -0.03, -0.62));
        this.a.fx.bolt(m, this.aim(m, 25, 0.07), 25, 7);
        this.a.particles.flash(m, new THREE.Color(1, 0.5, 0.15), 0.5);
        this.a.sound('shot', m, 0.8);
        if (!this.burst) { this.cooldown = 1.7 + Math.random() * 1.3; this.glow = 3.2; }
      }
    } else if (this.cooldown <= 0 && this.sees && this.a.all.filter((e) => e instanceof Drone && e.charge > 0).length < 2) {
      this.charge = 0.6; this.a.sound('charge', this.pos, 0.6);
    } else this.glow = 3.2;
  }
}
