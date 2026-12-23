import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import type { Arena, Zone } from './enemy';
import { Ground } from './ground';

/** Small and never alone. Its eyes are made for the dark: the suit lamp blinds it. */
export class Mite extends Ground {
  readonly name = 'Mite';
  readonly middle = 0.22;
  readonly zones: Zone[] = [{ node: 'body', at: [0, 0, 0], r: 0.26, factor: 1, kind: 'body' }];
  private plan = 0; private bite = 0.4; private hips: number;
  /** 0..1, how much light it has in its eyes. */
  dazzle = 0;
  constructor(a: Arena, x: number, z: number, route: Array<{ x: number; z: number }> = []) {
    super(a, 'mite', 15, 1, 15);
    this.pos.set(x, 0, z); this.route = route; this.bulk = 0.3; this.yaw = Math.random() * 6.28; this.hips = this.rig.nodes.body.position.y;
    this.plan = Math.random() * 0.4;
  }
  protected override onAlarm() { this.plan = 0; }

  private lit() {
    const p = this.a.player, dx = this.pos.x - p.eye.x, dy = this.pos.y + 0.2 - p.eye.y, dz = this.pos.z - p.eye.z, d = Math.hypot(dx, dy, dz);
    if (!p.lamp || d > 15) return false;
    const f = p.forward();
    return (f.x * dx + f.y * dy + f.z * dz) / d > (d < 3 ? 0.8 : 0.93) && this.a.solid.clear(p.eye, this.center());
  }

  think(dt: number) {
    const p = this.a.player, lit = this.lit();
    this.sense(dt, new THREE.Vector3(this.pos.x, this.pos.y + 0.3, this.pos.z));
    if (lit && this.mood === 'patrol') this.aware += dt * 0.8;
    this.dazzle = damp(this.dazzle, lit ? 1 : 0, lit ? 9 : 1.6, dt);
    this.plan -= dt; this.bite -= dt;
    let top = 0; this.glow = 4 - this.dazzle * 3;
    if (this.mood === 'attack' || this.mood === 'search') {
      const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      top = 5.6 * (1 - this.dazzle * 0.88);
      if (this.plan <= 0) { this.plan = 0.45 + Math.random() * 0.25; this.path = d > 1.1 ? this.a.nav.path(this.pos, this.mood === 'attack' ? p.pos : this.lastSeen).slice(0, 10) : []; }
      if (d < 1.3 && Math.abs(p.pos.y - this.pos.y) < 1 && this.dazzle < 0.4 && this.bite <= 0) { this.bite = 0.9; this.a.fx.onPlayerHit({ damage: 5, from: this.pos.clone(), heavy: false }); this.a.sound('hurt', this.pos, 0.4); }
    } else if (this.mood === 'patrol') { top = 1.2; this.patrol(dt); } else this.path = [];
    const sees = this.sees; this.sees = false; this.follow(dt, top, 0.26, 11); this.sees = sees;
    const n = this.rig.nodes, k = clamp(this.speed / 2, 0, 1);
    this.gait += dt * (this.speed > 0.15 ? 8 + this.speed * 5 : 0);
    const sink = this.dazzle * 0.5 + (this.mood === 'stunned' ? 1 : 0);
    for (const [name, sign, a, b] of [['foreleg', 1, 0, Math.PI], ['hindleg', -1, Math.PI, 0]] as const) for (const [q, ph, out] of [['L', a, 1], ['R', b, -1]] as const) {
      const leg = n[name + q].rotation, up = Math.max(0, Math.cos(this.gait + ph)) * k;
      leg.y = Math.sin(this.gait + ph) * 0.4 * k * out; leg.x = sign * (up * 0.35 + sink * 0.3); leg.z = -out * (up * 0.3 + sink * 0.25);
    }
    for (const q of ['L', 'R'] as const) n[`claw${q}`].rotation.y = (q === 'L' ? 1 : -1) * (0.12 + Math.sin(this.a.time * (this.mood === 'attack' ? 16 : 3) + this.pos.z) * 0.12);
    n.body.position.y = this.hips - this.dazzle * 0.05; n.body.rotation.z = this.dazzle * Math.sin(this.a.time * 38 + this.pos.x) * 0.06;
  }
}
