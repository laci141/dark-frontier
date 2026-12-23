import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp } from '../core/math';
import { modelData, type ModelName } from '../render/assets';
import { ORANGE } from '../render/look';
import type { Arena, Zone } from './enemy';
import { Ground } from './ground';

/** Man-sized guard behind a shield. Go around it, stun it, or shoot over the rim. */
export class Guard extends Ground {
  readonly name: string = 'Guard';
  readonly middle = 1.1;
  readonly zones: Zone[] = [
    { node: 'shield', at: [0, 0.1, 0], r: 0.33, factor: 0.04, kind: 'shield' }, { node: 'shield', at: [0, -0.22, 0], r: 0.3, factor: 0.04, kind: 'shield' },
    { node: 'head', at: [0, 0.12, 0], r: 0.17, factor: 1.9, kind: 'weak' },
    { node: 'torso', at: [0, 0.35, 0.12], r: 0.22, factor: 1.5, kind: 'body' }, { node: 'torso', at: [0, 0.25, -0.04], r: 0.24, factor: 1, kind: 'body' },
    { node: 'pelvis', at: [0, 0, 0], r: 0.22, factor: 0.8, kind: 'body' }, { node: 'foreR', at: [0.05, -0.25, 0], r: 0.15, factor: 0.8, kind: 'body' },
    ...(['L', 'R'] as const).flatMap((s): Zone[] => [{ node: `thigh${s}`, at: [0, -0.22, 0], r: 0.17, factor: 0.7, kind: 'body' }, { node: `shin${s}`, at: [0, -0.24, 0], r: 0.16, factor: 0.7, kind: 'body' }]),
  ];
  private plan = 0; private cooldown = 1; private charge = 0; private shots = 0; private gap = 0;
  /** 0 arms down .. 1 shield up and gun level. */
  private ready = 0;
  private slump = 0; private kick = 0; private pitch = 0;
  private shieldAt: THREE.Vector3; private hips: number;

  constructor(a: Arena, x: number, z: number, route: Array<{ x: number; z: number }> = [], yaw = 0, private kind: { model: ModelName; health: number; scale: number } = { model: 'guard', health: 120, scale: 1 }) {
    super(a, kind.model, kind.health, kind.scale, 30);
    this.pos.set(x, 0, z); this.yaw = yaw; this.route = route; this.bulk = 0.8;
    this.shieldAt = this.rig.nodes.shield.position.clone(); this.hips = this.rig.nodes.pelvis.position.y;
  }
  protected onAlarm() { this.plan = 0; this.cooldown = 0.8 + Math.random() * 0.7; }

  think(dt: number) {
    this.sense(dt, new THREE.Vector3(this.pos.x, this.pos.y + 1.75, this.pos.z));
    this.plan -= dt;
    let ready = 0, slump = 0;
    if (this.mood === 'attack') {
      ready = 1;
      if (this.plan <= 0) { this.pickSpot(6, 13); this.plan = 2.2 + Math.random() * 1.8; }
      if (this.sees) {
        const p = this.a.player.pos;
        this.yaw = dampAngle(this.yaw, Math.atan2(-(p.x - this.pos.x), -(p.z - this.pos.z)), 3.4, dt);
        this.pitch = clamp(Math.atan2(p.y + 0.1 - this.pos.y, Math.hypot(p.x - this.pos.x, p.z - this.pos.z)), -0.5, 0.6);
      }
      this.shoot(dt);
    } else if (this.mood === 'search') {
      ready = 0.6; this.glow = 3.2;
      if (this.plan <= 0) { this.path = this.a.nav.path(this.pos, this.lastSeen).slice(0, 24); this.plan = 3; }
      if (!this.path.length) this.yaw += Math.sin(this.a.time * 1.2) * dt * 1.4;
    } else if (this.mood === 'patrol') { this.glow = 2.4; this.patrol(dt); } else { this.path = []; slump = 1; this.charge = this.shots = 0; }
    this.ready = damp(this.ready, ready, slump ? 12 : 5, dt); this.slump = damp(this.slump, slump, 7, dt); this.kick = damp(this.kick, 0, 12, dt);
    this.follow(dt, this.mood === 'patrol' ? 1.2 : this.sees ? 2.2 : 3.4, 0.42);
    this.pose(dt);
  }

  /** For a charge: the subclass moves the body, this moves the limbs. */
  protected lunge(dt: number, ready: number, slump: number) { this.ready = damp(this.ready, ready, 10, dt); this.slump = damp(this.slump, slump, 7, dt); this.pose(dt); }

  private pose(dt: number) {
    const n = this.rig.nodes, old = Math.floor(this.gait / Math.PI), k = clamp(this.speed / 2.2, 0, 1), r = this.ready, s = this.slump;
    this.gait += this.speed * dt * 3.1;
    if (Math.floor(this.gait / Math.PI) !== old && this.speed > 0.4) this.a.sound('step', this.pos, 0.28);
    for (const [e, ph] of [['L', 0], ['R', Math.PI]] as const) {
      const a = Math.sin(this.gait + ph), up = Math.max(0, Math.cos(this.gait + ph));
      n[`thigh${e}`].rotation.x = a * 0.45 * k + up * 0.25 * k + r * 0.14 + s * 0.7;
      n[`shin${e}`].rotation.x = -(up * 0.8 * k + r * 0.28 + s * 1.35);
      n[`foot${e}`].rotation.x = (up * 0.3 - a * 0.2) * k + r * 0.14 + s * 0.65;
    }
    n.pelvis.position.y = this.hips - r * 0.03 - s * 0.24 - Math.abs(Math.sin(this.gait)) * 0.025 * k;
    n.torso.rotation.set(-0.06 * k - s * 0.55, Math.sin(this.gait) * 0.08 * k + r * 0.12, 0);
    n.head.rotation.set(s * -0.4 + this.pitch * r * 0.5, this.mood === 'patrol' ? Math.sin(this.a.time * 0.8 + this.pos.x) * 0.5 : 0, 0);
    const swing = Math.sin(this.gait) * 0.35 * k * (1 - r);
    n.armR.rotation.x = -swing + r * (0.35 + this.pitch * 0.5) - s * 0.2; n.foreR.rotation.x = 0.15 + r * (1.08 + this.pitch * 0.5) + this.kick * 0.3;
    n.armL.rotation.x = swing + r * 0.5; n.foreL.rotation.x = 0.1 + r * 0.95;
    // The shield turns from the side of the arm to the front of the body.
    const tilt = n.armL.rotation.x + n.foreL.rotation.x + n.torso.rotation.x;
    n.shield.rotation.set(-tilt * r, r * 1.45, 0, 'XYZ');
    n.shield.position.set(lerp(this.shieldAt.x, 0.16, r), lerp(this.shieldAt.y, -0.42, r), lerp(this.shieldAt.z, -0.02, r));
  }

  private shoot(dt: number) {
    this.cooldown -= dt;
    if (this.charge > 0) {
      this.charge -= dt; this.glow = 3 + (0.7 - this.charge) * 20;
      if (this.charge <= 0) { this.shots = 4; this.gap = 0; }
    } else if (this.shots > 0) {
      this.gap -= dt;
      if (this.gap <= 0) {
        this.gap = 0.18; this.shots--; this.kick = 1;
        const m = this.rig.nodes.foreR.localToWorld(new THREE.Vector3(...modelData(this.kind.model).points.muzzle));
        this.a.fx.bolt(m, this.aim(m, 28, 0.07), 28, 8);
        this.a.particles.flash(m, ORANGE, 0.6); this.a.sound('shot', m);
        if (!this.shots) { this.cooldown = 1.5 + Math.random() * 1.2; this.glow = 3.2; }
      }
    } else if (this.cooldown <= 0 && this.sees && this.ready > 0.8) { this.charge = 0.7; this.a.sound('charge', this.pos, 0.7); } else this.glow = 3.2;
  }
}
