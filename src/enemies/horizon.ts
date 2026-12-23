import * as THREE from 'three';
import { clamp, damp, dampAngle } from '../core/math';
import { modelData } from '../render/assets';
import { disposeTree } from '../render/dispose';
import { GOLD } from '../render/look';
import { Enemy, type Arena, type Zone } from './enemy';

type Act = 'hover' | 'rings' | 'lance' | 'storm' | 'call' | 'open';
export interface Prism { x: number; z: number; ready: boolean }

/** Mind of the city. Nothing pierces its shell except its own light, thrown back by a prism. */
export class Horizon extends Enemy {
  readonly name = 'Horizon';
  readonly middle = 0;
  readonly zones: Zone[] = [
    { node: 'body', at: [0, 0.02, -1.15], r: 0.82, factor: 0.4, kind: 'weak' }, { node: 'body', at: [0, 0, 0.1], r: 1.42, factor: 0.08, kind: 'armour' },
    ...['L', 'R'].map((q): Zone => ({ node: `wing${q}`, at: [q === 'L' ? -0.9 : 0.9, 0, 0.5], r: 0.95, factor: 0.08, kind: 'armour' })),
  ];
  act: Act = 'hover'; phase = 1;
  /** Outward push during a storm, 0..1. */
  storm = 0;
  private t = 0; private next = 2.6; private turn = 0; private gap = 0; private aimAt = new THREE.Vector3(); private hit = false; private orbit = 0; private vel = new THREE.Vector3(); private tilt = 0; private back = 0;
  private beam: THREE.Mesh; private echo: THREE.Mesh; private shell: THREE.Mesh;
  onOpen: () => void = () => {}; onLance: () => void = () => {}; onStorm: () => void = () => {}; onCall: () => void = () => {}; onPhase: (n: number) => void = () => {}; onPrism: (p: Prism) => void = () => {};

  constructor(a: Arena, private centre: { x: number; z: number }, private prisms: Prism[]) {
    super(a, 'horizon', 3400, 1.1, 200);
    this.pos.set(centre.x, 22, centre.z); this.bulk = 4.4; this.mood = 'attack';
    const glow = () => new THREE.MeshBasicMaterial({ color: GOLD.clone().multiplyScalar(3.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const bar = () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1, 10).rotateX(Math.PI / 2).translate(0, 0, 0.5), glow()); m.visible = false; m.frustumCulled = false; return m; };
    this.beam = bar(); this.echo = bar();
    this.shell = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.07, 8, 80), glow());
    a.scene.add(this.beam, this.echo, this.shell);
  }
  override get canDisable() { return false; }
  override stagger() {}
  override alarm() {}
  get open() { return this.act === 'open'; }
  private clean() { for (const o of [this.beam, this.echo, this.shell]) disposeTree(o); }
  override remove() { super.remove(); this.clean(); }
  protected override die(from: THREE.Vector3) { this.clean(); super.die(from); }
  resume(phase: number, health: number) { this.phase = phase; this.health = health; }
  override damage(amount: number, zone: Zone | null, from: THREE.Vector3) {
    const floor = this.maxHealth * (this.phase === 1 ? 0.66 : this.phase === 2 ? 0.33 : -1), f = zone?.factor ?? 1;
    const dealt = super.damage(Math.min(amount, Math.max(1, (this.health - floor + 1) / f)), zone, from);
    if (this.alive && this.health <= floor) { this.phase++; this.set('hover'); this.next = 2.4; this.turn = 0; this.onPhase(this.phase); }
    return dealt;
  }
  private set(act: Act) {
    this.act = act; this.t = 0; this.gap = 0; this.hit = false; this.beam.visible = false; this.storm = 0;
    const open = act === 'open'; this.zones.forEach((z, i) => { z.factor = i ? (open ? 0.85 : 0.08) : open ? 2.4 : 0.4; z.kind = i ? (open ? 'body' : 'armour') : 'weak'; });
  }
  /** Prism between the eye and the target, if the beam meets one. */
  private struck(from: THREE.Vector3, to: THREE.Vector3) {
    const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1;
    return this.prisms.find((p) => { if (!p.ready) return false; const k = ((p.x - from.x) * dx + (p.z - from.z) * dz) / l; return k > 1 && k < l + 1.5 && Math.abs((p.x - from.x) * dz - (p.z - from.z) * dx) / l < 1.15; }) ?? null;
  }
  private ray(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, w: number) { m.visible = true; m.position.copy(a); m.lookAt(b); m.scale.set(w, w, a.distanceTo(b)); }

  think(dt: number) {
    const p = this.a.player, rate = 1 + (this.phase - 1) * 0.2, eye = this.eye();
    this.t += dt; this.sees = this.a.solid.clear(eye, p.eye); this.back = Math.max(0, this.back - dt); this.echo.visible = this.back > 0;
    let y = 7.2, slow = 1; this.glow = 3.6;
    if (this.act === 'hover') {
      this.next -= dt * rate;
      if (this.next <= 0) {
        const plan: Act[] = this.phase === 1 ? ['rings', 'lance'] : this.phase === 2 ? ['rings', 'lance', 'call', 'lance'] : ['storm', 'lance', 'rings', 'call', 'lance'];
        const act = plan[this.turn++ % plan.length]; this.set(act);
        if (act === 'lance') { this.aimAt.copy(p.pos).setY(p.pos.y + 1); this.onLance(); } if (act === 'storm') this.onStorm(); if (act === 'call') this.onCall();
        this.a.sound('charge', this.pos, 1.8);
      }
    } else if (this.act === 'rings') {
      this.glow = 4 + Math.min(1, this.t / 0.8) * 12; this.gap -= dt; slow = 0.4;
      if (this.t > 0.8 && this.gap <= 0) {
        this.gap = 0.62 / rate; const d = p.pos.clone().setY(p.pos.y + 1).sub(eye).normalize(), side = new THREE.Vector3(-d.z, 0, d.x).normalize(), up = side.clone().cross(d), n = 9 + this.phase * 2;
        for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + this.t; this.a.fx.bolt(eye, d.clone().addScaledVector(side, Math.cos(a) * 0.17).addScaledVector(up, Math.sin(a) * 0.09).normalize(), 17, 8); }
        this.a.particles.flash(eye, GOLD, 1.8); this.a.sound('shot', eye, 1.4);
      }
      if (this.t > 2.9) { this.set('hover'); this.next = 1.4; }
    } else if (this.act === 'lance') {
      // Follows the player, stops, fires. The thin line is the warning.
      const aim = 1.7 / rate, hold = aim + 0.4, end = hold + 0.75; slow = 0.15;
      this.glow = 5 + Math.min(1, this.t / hold) * 16;
      if (this.t < aim) this.aimAt.lerp(p.pos.clone().setY(p.pos.y + 1), 1 - Math.exp(-6 * dt));
      const d = this.aimAt.clone().sub(eye).normalize(), prism = this.struck(eye, this.aimAt), far = prism ? new THREE.Vector3(prism.x, 1.7, prism.z) : eye.clone().addScaledVector(d, this.a.solid.raycast(eye, d, 70)?.t ?? 70);
      this.ray(this.beam, eye, far, this.t < hold ? 0.18 : 3 + Math.sin(this.a.time * 70) * 0.5);
      if (this.t >= hold && !this.hit) {
        this.hit = true; this.a.sound('heavy', eye, 1.8); this.a.particles.burst(far, GOLD, 1.2);
        if (prism) {
          this.ray(this.echo, far, this.pos, 3); this.back = 0.7; this.onPrism(prism); this.set('open'); this.beam.visible = true; this.a.sound('stun', this.pos, 2); this.onOpen(); return;
        }
        const c = p.pos.clone().setY(p.pos.y + 1).sub(eye), k = c.dot(d);
        if (k > 0 && c.addScaledVector(d, -k).length() < 1.1) this.a.fx.onPlayerHit({ damage: 32, from: this.pos.clone(), heavy: true });
      }
      if (this.t > end) { this.set('hover'); this.next = 1.7; }
    } else if (this.act === 'storm') {
      this.storm = clamp((this.t - 0.9) * 2, 0, 1) * clamp((3.6 - this.t) * 2, 0, 1); this.glow = 6 + this.storm * 10; y = 5.4;
      if (Math.random() < dt * 40) { const a = Math.random() * 6.283; this.a.particles.puff({ x: this.centre.x + Math.sin(a) * 4, y: 0.6 + Math.random() * 2, z: this.centre.z + Math.cos(a) * 4 }, 1, 0.8, 0.8, 0.4); }
      if (this.t > 3.6) { this.set('hover'); this.next = 1.2; }
    } else if (this.act === 'call') { if (this.t > 1.2) { this.set('hover'); this.next = 1.4; } } else {
      this.beam.visible = this.beam.visible && this.t < 0.3; y = 3; slow = 0; this.glow = 9 + Math.sin(this.a.time * 13) * 5;
      if (Math.random() < dt * 18) this.a.particles.sparks(this.pos, { x: 0, y: 1, z: 0 }, GOLD, 5, 6);
      if (this.t > 7.2 - this.phase * 0.4) { this.set('hover'); this.next = 1.3; }
    }
    this.orbit += dt * 0.35 * slow * rate;
    const to = new THREE.Vector3(this.centre.x + Math.sin(this.orbit) * 5, y + Math.sin(this.a.time * 1.2) * 0.25, this.centre.z + Math.cos(this.orbit * 1.3) * 4).sub(this.pos), l = to.length();
    to.multiplyScalar(l > 0.01 ? Math.min(9, l * 1.5) / l : 0); this.vel.lerp(to, 1 - Math.exp(-2.4 * dt)); this.pos.addScaledVector(this.vel, dt);
    const look = this.act === 'lance' ? this.aimAt : p.pos;
    this.yaw = dampAngle(this.yaw, Math.atan2(-(look.x - this.pos.x), -(look.z - this.pos.z)), this.act === 'open' ? 1.2 : 4, dt);
    this.tilt = damp(this.tilt, this.act === 'open' ? 0.12 : Math.atan2(p.eye.y - this.pos.y, 13) * 0.8, 3, dt); this.rig.root.rotation.x = this.tilt; this.rig.root.rotation.z = Math.sin(this.a.time * 0.8) * 0.04;
    this.pose(dt);
    this.shell.position.copy(this.pos); this.shell.rotation.set(1.3 + Math.sin(this.a.time * 0.7) * 0.3, this.a.time * 0.9, 0); this.shell.visible = !this.open;
  }
private pose(dt: number) {
    const n = this.rig.nodes, t = this.a.time, spread = this.open ? -0.55 : this.act === 'storm' ? 0.5 : this.act === 'lance' ? -0.25 : Math.sin(t * 1.3) * 0.12;
    for (const [q, e] of [['L', -1], ['R', 1]] as const) { n[`wing${q}`].rotation.z = damp(n[`wing${q}`].rotation.z, e * spread, 4, dt); n[`wing${q}`].rotation.y = e * Math.sin(t * 0.9) * 0.08; }
    n.ring.rotation.z += dt * (this.open ? 0.1 : this.act === 'hover' ? 0.35 : 1.6);
    n.blades.rotation.x = damp(n.blades.rotation.x, this.open ? 0.5 : -this.vel.z * 0.05 + Math.sin(t * 1.7) * 0.08, 4, dt); n.blades.rotation.z = Math.sin(t * 1.2) * 0.06;
  }
  private eye() { return this.rig.nodes.body.localToWorld(new THREE.Vector3(...modelData('horizon').points.eye).add(new THREE.Vector3(0, 0, -0.25))); }
}
