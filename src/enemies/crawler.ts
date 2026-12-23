import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import { modelData } from '../render/assets';
import { CYAN } from '../render/look';
import type { Arena, Enemy, Zone } from './enemy';
import { Ground } from './ground';

/** Six-legged repair robot. Mends damaged machines first; with nothing to mend it comes for the player. */
export class Crawler extends Ground {
  readonly name = 'Repair crawler';
  readonly middle = 0.45;
  readonly zones: Zone[] = [
    { node: 'body', at: [0, 0.02, -0.38], r: 0.17, factor: 1.6, kind: 'weak' },
    { node: 'body', at: [0, 0, 0], r: 0.4, factor: 1, kind: 'body' }, { node: 'arm', at: [0, 0.1, -0.2], r: 0.18, factor: 1, kind: 'body' },
  ];
  private plan = 0; private weld = 0; private reach = 0; private patient: Enemy | null = null; private hips: number;

  constructor(a: Arena, x: number, z: number, route: Array<{ x: number; z: number }> = [], yaw = 0) {
    super(a, 'crawler', 44, 1, 20);
    this.pos.set(x, 0, z); this.yaw = yaw; this.route = route; this.bulk = 0.6; this.hips = this.rig.nodes.body.position.y;
  }
  protected override onAlarm() { this.plan = 0; }

  private findPatient() {
    let best: Enemy | null = null, d = 22;
    for (const e of this.a.all) if (e !== this && e.alive && !(e instanceof Crawler) && e.pos.y < 3 && e.health < e.maxHealth * 0.85 && e.maxHealth < 900) { const l = e.pos.distanceTo(this.pos); if (l < d) { d = l; best = e; } }
    return best;
  }

  think(dt: number) {
    const p = this.a.player;
    this.sense(dt, new THREE.Vector3(this.pos.x, this.pos.y + 0.6, this.pos.z));
    this.plan -= dt;
    let top = 0, working = false;
    this.glow = 3.2;
    if (this.mood === 'attack' || this.mood === 'search') {
      if (this.plan <= 0) { this.plan = 0.6; this.patient = this.findPatient(); this.path = this.a.nav.path(this.pos, this.patient?.pos ?? (this.sees ? p.pos : this.lastSeen)).slice(0, 12); }
      if (this.patient && !this.patient.alive) this.patient = null;
      const goal = this.patient?.pos ?? p.pos, d = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z), near = this.patient ? 2.4 : 1.7;
      top = d > near ? 5 : 0;
      if (d <= near) this.path = [];
      if (d <= near + 0.25 && Math.abs(goal.y - this.pos.y) < 1.5) {
        working = true; this.yaw += clamp(Math.atan2(Math.sin(Math.atan2(-(goal.x - this.pos.x), -(goal.z - this.pos.z)) - this.yaw), Math.cos(Math.atan2(-(goal.x - this.pos.x), -(goal.z - this.pos.z)) - this.yaw)), -5 * dt, 5 * dt);
        const tip = this.rig.nodes.arm.localToWorld(new THREE.Vector3(...modelData('crawler').points.tool));
        if (Math.random() < dt * 26) this.a.particles.sparks(tip, { x: 0, y: 1, z: 0 }, this.patient ? CYAN : new THREE.Color(1, 0.75, 0.4), 4, 4);
        this.weld -= dt;
        if (this.patient) {
          this.patient.health = Math.min(this.patient.maxHealth, this.patient.health + 15 * dt);
          this.a.fx.trace(tip, this.patient.center(), CYAN, 0.02, 0.05);
        } else if (this.weld <= 0) { this.weld = 0.65; this.a.fx.onPlayerHit({ damage: 7, from: this.pos.clone(), heavy: false }); this.a.sound('hurt', tip, 0.5); }
      } else this.weld = Math.max(this.weld, 0.35);
    } else if (this.mood === 'patrol') {
      top = 1.3; this.glow = 2.4; this.patrol(dt);
      // Work comes before everything else, even if nobody has seen the player.
      if (this.plan <= 0) { this.plan = 1; if (this.findPatient()) this.alarm(false); }
    } else this.path = [];
    // It always faces where it goes, so the shared walking must not aim at the player.
    const sees = this.sees; this.sees = false; this.follow(dt, top, 0.45, 9); this.sees = sees;
    this.reach = damp(this.reach, working ? 1 : 0, 8, dt);
    this.pose(dt);
  }

  private pose(dt: number) {
    const n = this.rig.nodes, k = clamp(this.speed / 2, 0, 1), old = Math.floor(this.gait / Math.PI), limp = this.mood === 'stunned' ? 1 : 0;
    this.gait += dt * (this.speed > 0.2 ? 5 + this.speed * 3.4 : 0);
    if (Math.floor(this.gait / Math.PI) !== old && this.speed > 0.5) this.a.sound('step', this.pos, 0.07);
    hexapod(n, this.gait, k, limp);
    n.body.position.y = this.hips - limp * 0.12 + Math.abs(Math.sin(this.gait)) * 0.02 * k;
    n.arm.rotation.set(-0.35 * this.reach + Math.sin(this.a.time * 23) * 0.05 * this.reach, Math.sin(this.a.time * 1.3 + this.pos.x) * 0.3 * (1 - this.reach), 0);
  }
}

/** Tripod gait: every second leg moves together. `sink` lowers the whole machine. */
export function hexapod(n: Record<string, THREE.Object3D>, gait: number, k: number, sink: number) {
  for (let i = 0; i < 6; i++) {
    const ph = gait + (i % 2 ? Math.PI : 0), up = Math.max(0, Math.cos(ph)) * k;
    n[`leg${i}`].rotation.x = up * 0.42 + sink * 0.5; n[`tip${i}`].rotation.x = -up * 0.3 - sink * 0.7;
    n[`leg${i}`].rotation.y = ((i + 0.5) / 6) * Math.PI * 2 + Math.sin(ph) * 0.24 * k;
  }
}
