import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp } from '../core/math';
import { modelData } from '../render/assets';
import { ORANGE } from '../render/look';
import type { Arena, Zone } from './enemy';
import { Ground } from './ground';

/** Shared legs, arms and walking for everything built on the Warden chassis. */
export abstract class Walker extends Ground {
  protected raise = 0; // arms: 0 down .. 1 aiming, 2 overhead
  protected twist = 0; protected lean = 0; protected crouch = 0;
  protected muzzle(side: 'L' | 'R') {
    const m = modelData('warden').points.muzzle, s = side === 'L' ? 1 : -1;
    return this.rig.nodes[`gun${side}`].localToWorld(new THREE.Vector3(m[0] * s, m[1], m[2] - 0.05));
  }

  protected pose(dt: number) {
    const n = this.rig.nodes, old = Math.floor(this.gait / Math.PI);
    this.gait += (this.speed * dt * 2.7) / (this.scale * 1.15);
    if (Math.floor(this.gait / Math.PI) !== old && this.speed > 0.4) this.onStep();
    const k = clamp(this.speed / 2, 0, 1), c = this.crouch;
    for (const [s, ph] of [['L', 0], ['R', Math.PI]] as const) {
      const a = Math.sin(this.gait + ph), lift = Math.max(0, Math.cos(this.gait + ph));
      n[`thigh${s}`].rotation.x = -a * 0.42 * k + lift * 0.18 * k + c * 0.5;
      n[`shin${s}`].rotation.x = -lift * 0.5 * k - c * 0.85;
      n[`hock${s}`].rotation.x = lift * 0.52 * k + c * 0.75;
      n[`foot${s}`].rotation.x = a * 0.3 * k - lift * 0.18 * k - c * 0.4;
    }
    n.pelvis.position.y = lerp(n.pelvis.userData.y ??= n.pelvis.position.y, 1.35, c * 0.5) + Math.abs(Math.cos(this.gait)) * 0.05 * k;
    n.torso.rotation.y = damp(n.torso.rotation.y, this.twist + Math.sin(this.gait) * 0.07 * k, 8, dt);
    n.torso.rotation.x = damp(n.torso.rotation.x, this.lean - 0.02 * k, 6, dt);
    n.head.rotation.y = Math.sin(this.a.time * 0.8 + this.pos.x) * (this.mood === 'patrol' ? 0.45 : 0.04);
    for (const s of ['L', 'R'] as const) {
      const out = this.raise > 1 ? (this.raise - 1) * 2.2 : 0;
      n[`arm${s}`].rotation.x = damp(n[`arm${s}`].rotation.x, this.raise * 0.35 + out + (this.raise < 0.1 ? Math.sin(this.gait + (s === 'L' ? Math.PI : 0)) * 0.12 * k : 0), 7, dt);
      n[`gun${s}`].rotation.x = damp(n[`gun${s}`].rotation.x, this.raise > 1 ? 0.6 : this.gunPitch - this.raise * 0.1, 9, dt);
    }
  }
  /** The sheet shows the guns pointing slightly down. */
  protected gunPitch = 0.1;
  protected aimGuns() {
    const p = this.a.player.pos, y = this.pos.y + 1.75 * this.scale;
    this.gunPitch = clamp(Math.atan2(p.y + 1 - y, Math.hypot(p.x - this.pos.x, p.z - this.pos.z)) + 0.2, -0.7, 0.7);
  }
  protected onStep() { this.a.sound('step', this.pos, 0.35 * this.scale); }
  protected get eyePoint() { return new THREE.Vector3(this.pos.x, this.pos.y + 3.2 * this.scale, this.pos.z); }
}

export const plates = (body: number, head: number, core: number): Zone[] => [
  { node: 'core', at: [0, 0, 0.1], r: 0.44, factor: core, kind: 'weak' },
  { node: 'head', at: [0, 0.1, -0.1], r: 0.42, factor: head, kind: 'body' },
  { node: 'torso', at: [0, 0.62, -0.2], r: 0.62, factor: body, kind: body < 0.5 ? 'armour' : 'body' },
  { node: 'torso', at: [0, 0.4, -0.45], r: 0.5, factor: body, kind: body < 0.5 ? 'armour' : 'body' },
  { node: 'pelvis', at: [0, 0, 0], r: 0.42, factor: body, kind: body < 0.5 ? 'armour' : 'body' },
  ...(['L', 'R'] as const).flatMap((s): Zone[] => ['arm', 'gun', 'thigh', 'shin', 'hock'].map((n) => ({ node: n + s, at: [0, -0.12, 0], r: 0.32, factor: body * 0.8, kind: body < 0.5 ? 'armour' : 'body' }))),
];

type Act = 'walk' | 'volley' | 'slam' | 'lance' | 'vent';

/** The guardian of the relay. Its armour shrugs off shots; the core on its back does not. */
export class Warden extends Walker {
  readonly name = 'Warden';
  readonly middle = 2.3;
  readonly zones = plates(0.3, 0.8, 2.6);
  private act: Act = 'walk'; private t = 0; private next = 2.4; private plan = 0; private gap = 0; private side: 'L' | 'R' = 'L';
  private wave = -1; private waveHit = false; private last: Act = 'volley';
  private ring: THREE.Mesh; private beam: THREE.Mesh;
  private target = new THREE.Vector3();
  phase = 1;
  onPhase: (n: number) => void = () => {};
  onVent: () => void = () => {};
  onSlam: (hit: boolean) => void = () => {};

  constructor(a: Arena, x: number, z: number, yaw: number) {
    super(a, 'warden', 1500, 1.18, 90);
    this.pos.set(x, 0, z); this.yaw = yaw; this.bulk = 2.6;
    const glow = () => new THREE.MeshBasicMaterial({ color: ORANGE.clone().multiplyScalar(3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.ring = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 64, 1, true), glow());
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5), glow());
    this.ring.visible = this.beam.visible = false;
    a.scene.add(this.ring, this.beam);
  }

  override get canDisable() { return false; }
  get venting() { return this.act === 'vent'; }
  remove() { super.remove(); this.ring.removeFromParent(); this.beam.removeFromParent(); }
  protected die(from: THREE.Vector3) { this.ring.removeFromParent(); this.beam.removeFromParent(); super.die(from); }

  damage(amount: number, zone: Zone | null, from: THREE.Vector3) {
    const dealt = super.damage(amount, zone, from);
    const share = this.health / this.maxHealth;
    if (this.alive && this.phase < 3 && share < (this.phase === 1 ? 0.66 : 0.33)) { this.phase++; this.onPhase(this.phase); this.start('vent'); }
    return dealt;
  }
  /** Too heavy to stop for long: a shock only cuts its current attack short. */
  stagger() { if (this.act === 'lance' || this.act === 'volley') this.start('vent'); }

  private start(act: Act) {
    this.act = act; this.t = 0; this.gap = 0; this.beam.visible = false;
    if (act !== 'walk' && act !== 'vent') this.last = act;
    if (act === 'lance') this.a.sound('charge', this.pos, 1.4);
    if (act === 'slam') this.a.sound('charge', this.pos, 1);
    if (act === 'vent') { this.a.sound('stun', this.pos, 1.3); this.onVent(); }
  }

  think(dt: number) {
    const p = this.a.player;
    this.sense(dt, this.eyePoint);
    if (this.mood === 'patrol' || this.mood === 'search') this.alarmQuiet();
    this.t += dt;
    const rate = 1 + (this.phase - 1) * 0.22;
    const target = this.sees ? p.pos : this.lastSeen, d = Math.hypot(target.x - this.pos.x, target.z - this.pos.z);
    const face = Math.atan2(-(target.x - this.pos.x), -(target.z - this.pos.z));
    this.lean = 0; this.glow = 3.4;
    if (this.act !== 'vent') { this.crouch = damp(this.crouch, 0, 5, dt); this.yaw = dampAngle(this.yaw, face, this.act === 'walk' ? 1.5 : this.act === 'lance' ? 1.1 : 0.7, dt); this.aimGuns(); }

    if (this.act === 'walk') {
      this.raise = damp(this.raise, 0.8, 4, dt);
      this.plan -= dt;
      if (this.plan <= 0) { this.plan = 1.6; this.path = d > 9 ? this.a.nav.path(this.pos, target).slice(0, 7) : []; }
      this.next -= dt * rate;
      if (this.next <= 0 && (this.sees || this.unseen > 3)) {
        if (d < 12 && this.last !== 'slam') this.start('slam');
        else if (this.sees) this.start(this.last === 'volley' ? 'lance' : 'volley');
      }
    } else if (this.act === 'volley') {
      this.raise = damp(this.raise, 1, 8, dt); this.glow = 3.4 + clamp(this.t / 0.8, 0, 1) * 8;
      this.gap -= dt;
      if (this.t > 0.8 && this.gap <= 0) {
        this.gap = 0.13 / rate; this.side = this.side === 'L' ? 'R' : 'L';
        const m = this.muzzle(this.side);
        this.a.fx.bolt(m, this.aim(m, 24, 0.15), 24, 7);
        this.a.particles.flash(m, ORANGE, 0.9); this.a.sound('shot', m, 1.1);
        this.rig.nodes[`gun${this.side}`].rotation.x += 0.1;
      }
      if (this.t > 0.8 + 1.6 * rate) this.rest(1.7);
    } else if (this.act === 'slam') {
      this.raise = this.t < 0.95 ? damp(this.raise, 2, 6, dt) : damp(this.raise, 0, 16, dt);
      this.crouch = this.t < 0.95 ? 0 : damp(this.crouch, 0.9, 14, dt); this.glow = 8;
      if (this.t > 1.05 && this.wave < 0) {
        this.wave = 1.2; this.waveHit = false;
        this.a.sound('slam', this.pos, 1.5);
        const f = this.pos.clone().add(new THREE.Vector3(-Math.sin(this.yaw) * 1.6, 0.2, -Math.cos(this.yaw) * 1.6));
        this.a.particles.puff(f, 14, 1.4, 0.4, 1.4); this.a.particles.sparks(f, { x: 0, y: 1, z: 0 }, ORANGE, 40, 9);
        this.a.flash(f.setY(1), ORANGE, 90, 5);
      }
      if (this.t > 1.9) this.rest(1.5);
    } else if (this.act === 'lance') {
      // A thin line shows where the heavy shot will land. It stops following shortly before the shot.
      this.raise = damp(this.raise, 1, 8, dt); this.glow = 3.4 + this.t * 9;
      const hold = 1.7 / rate;
      if (this.t < hold - 0.35 && this.sees) this.target.lerp(p.pos.clone().setY(p.pos.y + 1), 1 - Math.exp(-6 * dt));
      const m = this.muzzle('L'), to = this.target.clone().sub(m), l = to.length();
      this.beam.visible = this.t > 0.15; this.beam.position.copy(m); this.beam.lookAt(this.target); this.beam.scale.set(1 + this.t * 1.6, 1 + this.t * 1.6, l + 20);
      if (this.t > hold) {
        this.beam.visible = false;
        this.a.fx.bolt(m, to.divideScalar(l), 46, 38, true);
        this.a.particles.flash(m, ORANGE, 2.4, 0.16, 4); this.a.sound('heavy', m, 1.5); this.a.flash(m, ORANGE, 80, 7);
        this.start('vent');
      }
    } else {
      // Overheated: it sags and the core lies open.
      this.raise = damp(this.raise, 0, 4, dt); this.crouch = damp(this.crouch, 0.85, 4, dt); this.lean = -0.32; this.glow = 9 + Math.sin(this.a.time * 12) * 4; this.path = [];
      if (Math.random() < dt * 12) this.a.particles.puff(this.rig.nodes.core.localToWorld(new THREE.Vector3(0, 0.3, 0.3)), 1, 0.6, 0.55, 1.8);
      if (this.t > 5.2 - this.phase * 0.5) this.rest(1.1);
    }

    if (this.wave >= 0) this.moveWave(dt);
    this.follow(dt, this.act === 'walk' ? 2.1 * rate : 0, 1.35, 1.6);
    this.pose(dt);
  }

  private alarmQuiet() { this.mood = 'attack'; this.aware = 1; if (this.unseen > 2) this.lastSeen.lerp(this.a.player.pos, this.a.player.suit.cloak ? 0 : 0.4); }
  private rest(time: number) { this.act = 'walk'; this.next = time; this.plan = 0; }

  private moveWave(dt: number) {
    const p = this.a.player, before = this.wave;
    this.wave += 13 * dt;
    const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z), k = 1 - this.wave / 19;
    this.ring.visible = true; this.ring.position.set(this.pos.x, 0.22, this.pos.z); this.ring.scale.set(this.wave, 0.5 * k + 0.1, this.wave);
    (this.ring.material as THREE.MeshBasicMaterial).opacity = k;
    if (!this.waveHit && d >= before - 0.4 && d <= this.wave + 0.3) {
      this.waveHit = true;
      const hit = p.pos.y < 0.5 && d < 17;
      if (hit) this.a.fx.onPlayerHit({ damage: 28 * (0.5 + 0.5 * k), from: this.pos.clone(), heavy: true });
      this.onSlam(hit);
    }
    if (this.wave > 19) { this.wave = -1; this.ring.visible = false; }
  }
  protected onStep() { this.a.sound('step', this.pos, 1); const d = this.pos.distanceTo(this.a.player.pos); if (d < 22) this.a.player.shake(0.5 * (1 - d / 22), 0.16); }
}
