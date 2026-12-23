import * as THREE from 'three';
import { clamp, damp, dampAngle, wrapAngle } from '../core/math';
import { modelData } from '../render/assets';
import { disposeTree } from '../render/dispose';
import { VIOLET, moving, surface } from '../render/look';
import { Enemy, type Arena, type Zone } from './enemy';

type Act = 'glide' | 'fan' | 'jet' | 'drop' | 'frozen';

/** Hangs from a rail round the reactor. Armoured, until cold steam from one of the vents hits it. */
export class Custodian extends Enemy {
  readonly name = 'Custodian';
  readonly middle = 0;
  readonly zones: Zone[] = [
    { node: 'body', at: [0, 0.06, -2.2], r: 0.86, factor: 0.5, kind: 'weak' }, { node: 'body', at: [0, 0, 0], r: 1.72, factor: 0.12, kind: 'armour' }, { node: 'body', at: [0, 0.1, 1.7], r: 1.05, factor: 0.12, kind: 'armour' },
  ];
  act: Act = 'glide'; phase = 1;
  /** Place on the rail, as an angle round the core. */
  angle = Math.PI;
  private t = 0; private next = 3; private last: Act = 'jet'; private gap = 0; private height = 13; private aimAt = new THREE.Vector3(); private hitWait = 0; private tilt = 0; private speed = 0;
  private beam: THREE.Mesh; private mount = new THREE.Group(); private pole: THREE.Mesh;
  onFreeze: () => void = () => {}; onPhase: (n: number) => void = () => {}; onDrop: (at: THREE.Vector3) => void = () => {}; onJet: () => void = () => {};

  constructor(a: Arena, private core: { x: number; z: number }, private radius: number) {
    super(a, 'custodian', 1200, 1, 200);
    this.bulk = 3.6; this.mood = 'attack';
    const glow = new THREE.MeshBasicMaterial({ color: VIOLET.clone().multiplyScalar(3.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 8).rotateX(Math.PI / 2).translate(0, 0, 0.5), glow); this.beam.visible = false; this.beam.frustumCulled = false;
    const metal = moving(surface({ color: 0x3a3f46, roughness: 0.5, metalness: 0.6 }));
    const cart = new THREE.Mesh(new THREE.BoxGeometry(2, 0.7, 1.2), metal); cart.position.y = 9.9; this.pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1, 14), metal);
    this.mount.add(cart, this.pole); this.mount.traverse((o) => { o.castShadow = true; }); a.scene.add(this.beam, this.mount);
    this.move(0);
  }
  override get canDisable() { return false; }
  override stagger() {}
  override alarm() {}
  get frozen() { return this.act === 'frozen'; }
  private clean() { disposeTree(this.beam); disposeTree(this.mount); }
  override remove() { super.remove(); this.clean(); }
  protected override die(from: THREE.Vector3) { this.clean(); super.die(from); }
  resume(phase: number, health: number) { this.phase = phase; this.health = health; }

  override damage(amount: number, zone: Zone | null, from: THREE.Vector3) {
    const floor = this.maxHealth * (this.phase === 1 ? 0.66 : this.phase === 2 ? 0.33 : -1), f = zone?.factor ?? 1;
    const dealt = super.damage(Math.min(amount, Math.max(1, (this.health - floor + 1) / f)), zone, from);
    if (this.alive && this.health <= floor) { this.phase++; this.set('glide'); this.next = 2; this.onPhase(this.phase); }
    return dealt;
  }
  private set(act: Act) {
    this.act = act; this.t = 0; this.gap = 0; this.beam.visible = false;
    const cold = act === 'frozen'; this.zones.forEach((z, i) => { z.factor = i ? (cold ? 0.9 : 0.12) : cold ? 2.4 : 0.5; z.kind = i ? (cold ? 'body' : 'armour') : 'weak'; });
  }
  /** Steam from a vent at this angle. Returns whether the machine was close enough. */
  freeze(angle: number) {
    if (this.act === 'frozen' || Math.abs(wrapAngle(angle - this.angle)) > 0.52) return false;
    this.set('frozen'); this.a.sound('stun', this.pos, 1.8); this.onFreeze(); return true;
  }
  private move(dt: number) {
    this.angle = wrapAngle(this.angle + this.speed * dt);
    this.pos.set(this.core.x + Math.sin(this.angle) * this.radius, this.height, this.core.z + Math.cos(this.angle) * this.radius);
    this.mount.position.set(this.pos.x, 0, this.pos.z); this.mount.rotation.y = this.angle;
    const top = 9.6, low = this.pos.y + 2.2; this.pole.scale.y = Math.max(0.1, top - low); this.pole.position.y = (top + low) / 2;
  }

  think(dt: number) {
    const p = this.a.player, rate = 1 + (this.phase - 1) * 0.22, want = Math.atan2(p.pos.x - this.core.x, p.pos.z - this.core.z), off = wrapAngle(want - this.angle), eye = this.eye();
    this.t += dt; this.hitWait -= dt; this.sees = this.a.solid.clear(eye, p.eye);
    let height = 6.6, speed = 0; this.glow = 3.4;
    const chase = (k: number) => (Math.abs(off) > 0.12 ? clamp(off * 1.6, -1, 1) * k * rate : 0);
    if (this.act === 'glide') {
      speed = chase(0.5); this.next -= dt * rate;
      if (this.next <= 0) {
        const act: Act = this.last === 'fan' ? 'jet' : this.last === 'jet' ? 'drop' : 'fan';
        this.set(act); this.last = act; if (act === 'jet') { this.aimAt.copy(p.pos).add(new THREE.Vector3(Math.random() < 0.5 ? 6 : -6, 0, 0)); this.onJet(); } if (act !== 'drop') this.a.sound('charge', this.pos, 1.6);
      }
    } else if (this.act === 'fan') {
      speed = chase(0.2); this.glow = 4 + Math.min(1, this.t / 0.9) * 13; this.gap -= dt;
      if (this.t > 0.9 && this.gap <= 0) {
        this.gap = 0.46 / rate; const d = p.eye.clone().sub(eye).normalize(), n = 3 + this.phase;
        for (let i = 0; i < n; i++) this.a.fx.bolt(eye, d.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (i - (n - 1) / 2) * 0.17), 15, 7);
        this.a.particles.flash(eye, VIOLET, 1.5); this.a.sound('shot', eye, 1.3);
      }
      if (this.t > 2.6) { this.set('glide'); this.next = 1.6; }
    } else if (this.act === 'jet') {
      // The beam creeps after the player: walk, and it stays behind.
      this.glow = 5 + this.t * 5; speed = chase(0.12); height = 5.6;
      const step = new THREE.Vector3().subVectors(p.pos, this.aimAt), l = step.length(), pace = (this.t < 1 ? 1.5 : 3.6) * rate;
      if (l > 0.01) this.aimAt.addScaledVector(step, Math.min(1, (pace * dt) / l));
      const d = this.aimAt.clone().setY(this.aimAt.y + 0.6).sub(eye).normalize(), hit = this.a.solid.raycast(eye, d, 60), len = hit?.t ?? 60, w = this.t < 1 ? 0.25 : 1.9 + Math.sin(this.a.time * 60) * 0.3;
      this.beam.visible = true; this.beam.position.copy(eye); this.beam.lookAt(eye.clone().add(d)); this.beam.scale.set(w, w, len);
      if (this.t > 1) {
        if (Math.random() < 0.7) this.a.particles.sparks(eye.clone().addScaledVector(d, len), { x: 0, y: 1, z: 0 }, VIOLET, 4, 5);
        const c = p.pos.clone().setY(p.pos.y + 0.9).sub(eye), along = c.dot(d);
        if (this.hitWait <= 0 && along > 0 && along < len + 0.5 && c.addScaledVector(d, -along).length() < 0.6) { this.hitWait = 0.3; this.a.fx.onPlayerHit({ damage: 9, from: this.pos.clone(), heavy: false }); }
      }
      if (this.t > 4.2) { this.set('glide'); this.next = 1.8; }
    } else if (this.act === 'drop') {
      speed = chase(0.3); height = 4.8; this.gap -= dt;
      if (this.t > 0.5 && this.gap <= 0) { this.gap = 0.4; this.onDrop(this.pos.clone()); }
      if (this.t > 0.5 + this.phase * 0.4) { this.set('glide'); this.next = 2.2; }
    } else {
      height = 2.9; this.glow = 8 + Math.sin(this.a.time * 15) * 5;
      if (Math.random() < dt * 12) this.a.particles.puff(this.pos, 1, 1.4, 0.8, 0.5); if (Math.random() < dt * 14) this.a.particles.sparks(this.pos, { x: 0, y: 1, z: 0 }, VIOLET, 4, 5);
      if (this.t > 7.4 - this.phase * 0.4) { this.set('glide'); this.next = 1.4; }
    }
    this.speed = damp(this.speed, speed, 3, dt); this.height = damp(this.height, height + Math.sin(this.a.time * 1.1) * 0.15, this.act === 'frozen' ? 4 : 1.4, dt);
    this.move(dt);
    this.yaw = dampAngle(this.yaw, Math.atan2(-(p.pos.x - this.pos.x), -(p.pos.z - this.pos.z)), this.act === 'frozen' ? 1.4 : 2.6, dt);
    this.tilt = damp(this.tilt, this.act === 'frozen' ? 0.1 : Math.atan2(p.eye.y - this.pos.y, 11) * 0.7, 3, dt);
    this.rig.root.rotation.x = this.tilt; this.rig.root.rotation.z = -this.speed * 0.25;
    const n = this.rig.nodes, t = this.a.time, limp = this.act === 'frozen', grab = this.act === 'drop';
    for (const [q, e] of [['L', 1], ['R', -1]] as const) {
      n[`arm${q}`].rotation.x = damp(n[`arm${q}`].rotation.x, limp ? -0.5 : grab ? 1.1 : this.act === 'fan' ? 0.7 : Math.sin(t * 1.3 + e) * 0.22, 4, dt); n[`arm${q}`].rotation.z = e * (limp ? 0 : 0.1 + Math.sin(t * 0.9 + e) * 0.08);
      n[`fore${q}`].rotation.x = damp(n[`fore${q}`].rotation.x, limp ? 0.5 : grab ? 0.6 : Math.sin(t * 1.9 + e * 2) * 0.25, 4, dt);
      n[`claw${q}`].rotation.x = damp(n[`claw${q}`].rotation.x, limp ? -0.6 : grab ? -0.5 : Math.sin(t * 1.6 + e * 1.4) * 0.2, 4, dt); n[`claw${q}`].rotation.y = e * Math.sin(t * 2.3) * 0.12;
    }
  }
  private eye() { return this.rig.nodes.body.localToWorld(new THREE.Vector3(...modelData('custodian').points.eye).add(new THREE.Vector3(0, 0, -0.25))); }
}
