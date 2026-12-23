import * as THREE from 'three';
import { clamp, damp, dampAngle, wrapAngle } from '../core/math';
import { modelData } from '../render/assets';
import { ORANGE } from '../render/look';
import { Enemy, type Arena, type Zone } from './enemy';

/** Fixed gun that sweeps a sector. Slow to turn, so it can be circled, or shut down by hand. */
export class Turret extends Enemy {
  readonly name = 'Sentry turret';
  readonly middle = 0.95;
  readonly zones: Zone[] = [
    { node: 'head', at: [0, 0.22, -0.55], r: 0.2, factor: 2.2, kind: 'weak' },
    { node: 'head', at: [0, 0.25, -0.05], r: 0.42, factor: 0.9, kind: 'body' }, { node: 'head', at: [0, 0.22, 0.35], r: 0.32, factor: 1.4, kind: 'body' },
    { node: 'neck', at: [0, 0, 0], r: 0.34, factor: 0.5, kind: 'armour' },
  ];
  private aimYaw = 0; private pitch = 0; private charge = 0; private shots = 0; private gap = 0; private rest = 1; private side: 'L' | 'R' = 'L';

  constructor(a: Arena, x: number, z: number, private home: number, private sweep = 0.8, y = 0) {
    super(a, 'turret', 170, 1, 27);
    this.pos.set(x, y, z); this.yaw = home; this.aimYaw = 0; this.bulk = 1;
  }

  think(dt: number) {
    const p = this.a.player;
    this.sense(dt, new THREE.Vector3(this.pos.x, this.pos.y + 0.98, this.pos.z));
    const want = Math.atan2(-(this.lastSeen.x - this.pos.x), -(this.lastSeen.z - this.pos.z));
    if (this.mood === 'attack') {
      this.yaw += clamp(wrapAngle(want - this.yaw), -1.5 * dt, 1.5 * dt);
      this.pitch = damp(this.pitch, clamp(Math.atan2(p.pos.y + 1 - this.pos.y - 0.95, Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z)), -0.5, 0.6), 6, dt);
      this.shoot(dt, Math.abs(wrapAngle(want - this.yaw)));
    } else if (this.mood === 'stunned') { this.pitch = damp(this.pitch, -0.45, 6, dt); this.charge = this.shots = 0; } else {
      this.glow = this.mood === 'search' ? 3.2 : 2.4; this.pitch = damp(this.pitch, 0, 3, dt);
      this.yaw = dampAngle(this.yaw, this.home + Math.sin(this.a.time * 0.55 + this.pos.x) * this.sweep, 1.6, dt);
    }
    // Only the head turns; the base stays bolted down.
    const n = this.rig.nodes;
    this.aimYaw = this.yaw;
    n.base.rotation.y = -this.yaw; n.neck.rotation.y = this.aimYaw;
    n.head.rotation.x = this.pitch;
    for (const s of ['L', 'R'] as const) n[`gun${s}`].position.z = damp(n[`gun${s}`].position.z, modelData('turret').parts[3].at[2], 14, dt);
  }

  private shoot(dt: number, off: number) {
    if (this.charge > 0) {
      this.charge -= dt; this.glow = 3 + (0.65 - this.charge) * 24;
      if (this.charge <= 0) { this.shots = 9; this.gap = 0; }
    } else if (this.shots > 0) {
      this.gap -= dt;
      if (this.gap <= 0) {
        this.gap = 0.1; this.shots--; this.side = this.side === 'L' ? 'R' : 'L';
        const m0 = modelData('turret').points.muzzle, gun = this.rig.nodes[`gun${this.side}`], m = gun.localToWorld(new THREE.Vector3(this.side === 'L' ? m0[0] : -m0[0], m0[1], m0[2]));
        const d = new THREE.Vector3(0, 0, -1).transformDirection(this.rig.nodes.head.matrixWorld);
        d.x += (Math.random() - 0.5) * 0.06; d.y += (Math.random() - 0.5) * 0.04; d.z += (Math.random() - 0.5) * 0.06;
        this.a.fx.bolt(m, d.normalize(), 30, 6);
        gun.position.z += 0.05;
        this.a.particles.flash(m, ORANGE, 0.5); this.a.sound('shot', m, 0.9);
        if (!this.shots) { this.rest = 1.5; this.glow = 1.6; }
      }
    } else if ((this.rest -= dt) <= 0 && this.sees && off < 0.2) { this.charge = 0.65; this.a.sound('charge', this.pos, 0.8); } else this.glow = 3.2;
  }
}
