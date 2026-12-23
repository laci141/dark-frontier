import * as THREE from 'three';
import { clamp, damp, dampAngle } from '../core/math';
import { modelData } from '../render/assets';
import { disposeTree } from '../render/dispose';
import { CYAN, ORANGE } from '../render/look';
import { Enemy, type Arena, type Zone } from './enemy';

/** Pylon that feeds the Overseer's shield. Does nothing but stand there and hum. */
export class Pylon extends Enemy {
  readonly name = 'Shield pylon';
  readonly middle = 0.9;
  readonly zones: Zone[] = [{ node: 'head', at: [0, 0.2, 0], r: 0.5, factor: 1, kind: 'weak' }, { node: 'neck', at: [0, 0, 0], r: 0.4, factor: 0.8, kind: 'body' }];
  constructor(a: Arena, x: number, z: number) {
    super(a, 'turret', 100, 1, 0);
    this.pos.set(x, 0, z); this.bulk = 1; this.mood = 'attack';
    this.material.emissive.setRGB(0.3, 1.6, 2.2);
  }
  override get canDisable() { return false; }
  override alarm() {}
  override stagger() {}
  top() { return new THREE.Vector3(this.pos.x, 1.35, this.pos.z); }
  think(dt: number) { this.rig.nodes.neck.rotation.y += dt * 1.4; this.rig.nodes.head.rotation.x = -0.75; this.glow = 6 + Math.sin(this.a.time * 7 + this.pos.x) * 3; }
}

type Act = 'drift' | 'fan' | 'beam' | 'open';

/** Master of the station: a huge flying machine, untouchable while its pylons stand. */
export class Overseer extends Enemy {
  readonly name = 'Overseer';
  readonly middle = 0;
  readonly zones: Zone[] = [
    { node: 'body', at: [0, 0.12, -2.35], r: 0.9, factor: 2.4, kind: 'weak' }, { node: 'body', at: [0, 0.1, 0.2], r: 1.15, factor: 0.8, kind: 'armour' },
    ...[-1, 1].flatMap((s): Zone[] => [-1.1, 0.9].map((z) => ({ node: 'body', at: [s * 1.5, 0.05, z], r: 0.75, factor: 0.8, kind: 'armour' }))),
    { node: 'armL', at: [0, -0.3, -0.4], r: 0.4, factor: 0.9, kind: 'body' }, { node: 'armR', at: [0, -0.3, -0.4], r: 0.4, factor: 0.9, kind: 'body' },
  ];
  pylons: Pylon[] = [];
  phase = 1;
  private act: Act = 'drift'; private t = 0; private next = 2.5; private last: Act = 'beam';
  private goal = new THREE.Vector3(); private hop = 0; private vel = new THREE.Vector3(); private gap = 0; private swing = 0;
  private bubble: THREE.Mesh; private beam: THREE.Mesh; private links: THREE.LineSegments; private hitWait = 0; private tilt = 0;
  onPylons: () => void = () => {};
  onOpen: () => void = () => {};
  onBeam: () => void = () => {};

  constructor(a: Arena, private spots: Array<{ x: number; z: number }>, private room: [number, number, number, number]) {
    super(a, 'overseer', 1050, 1, 200);
    this.pos.set(0, 15, -73); this.goal.set(0, 6.4, -73); this.bulk = 4; this.mood = 'attack';
    this.bubble = new THREE.Mesh(new THREE.IcosahedronGeometry(3.7, 4), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uK: { value: 0 }, uHit: { value: 0 } },
      vertexShader: 'varying vec3 vN, vV, vP; void main(){ vP = position; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: `uniform float uT, uK, uHit; varying vec3 vN, vV, vP; void main(){ float r = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.4); vec3 q = abs(fract(vP * 1.4 + uT * .1) - .5); float g = smoothstep(.44, .5, max(q.x, max(q.y, q.z)));
        gl_FragColor = vec4(vec3(.25, .85, 1.) * (r * 1.3 + g * .22 + uHit * .5) * uK, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }));
    const glow = new THREE.MeshBasicMaterial({ color: ORANGE.clone().multiplyScalar(3.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 8).rotateX(Math.PI / 2).translate(0, 0, 0.5), glow);
    this.links = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 8 * 2 * 3), 3)), new THREE.LineBasicMaterial({ color: CYAN.clone().multiplyScalar(2.4), transparent: true, blending: THREE.AdditiveBlending, fog: false }));
    this.links.frustumCulled = false; this.beam.visible = false; this.beam.frustumCulled = false;
    a.scene.add(this.bubble, this.beam, this.links);
  }

  /** Picks the fight up where the last try ended. */
  resume(phase: number, health: number) { this.phase = phase; this.health = health; }
  override get canDisable() { return false; }
  get shielded() { return this.pylons.some((p) => p.alive); }
  get isOpen() { return this.act === 'open'; }
  private clean() { for (const o of [this.bubble, this.beam, this.links]) disposeTree(o); }
  override remove() { super.remove(); this.clean(); }
  protected override die(from: THREE.Vector3) { this.clean(); super.die(from); }

  /** Puts up new pylons and hands them to the mission. */
  raise(add: (p: Pylon) => void) {
    this.pylons = this.spots.map((s) => new Pylon(this.a, s.x, s.z));
    for (const p of this.pylons) { add(p); this.a.particles.burst(p.top(), CYAN, 0.7); }
  }

  override damage(amount: number, zone: Zone | null, from: THREE.Vector3) {
    if (this.shielded) { (this.bubble.material as THREE.ShaderMaterial).uniforms.uHit.value = 1; this.a.sound('armour', this.pos, 0.6); return 0; }
    const floor = this.maxHealth * (this.phase === 1 ? 0.66 : this.phase === 2 ? 0.33 : -1);
    const dealt = super.damage(Math.min(amount, Math.max(1, (this.health - floor + 1) / (zone?.factor ?? 1))), zone, from);
    if (this.alive && this.health <= floor) this.close(true);
    return dealt;
  }
  override stagger() {}
  override alarm() {}

  private begin(act: Act) {
    this.act = act; this.t = 0; this.gap = 0; this.beam.visible = false;
    if (act === 'fan' || act === 'beam') { this.last = act; this.a.sound('charge', this.pos, 1.6); }
    if (act === 'beam') { const p = this.a.player.pos; this.swing = Math.atan2(p.x - this.pos.x, p.z - this.pos.z) - 0.75 * (Math.random() < 0.5 ? 1 : -1); this.onBeam(); }
  }
  private close(next: boolean) { if (next) this.phase++; this.begin('drift'); this.next = 2.4; this.onPylons(); }

  think(dt: number) {
    const p = this.a.player, rate = 1 + (this.phase - 1) * 0.25, u = (this.bubble.material as THREE.ShaderMaterial).uniforms, [x0, z0, x1, z1] = this.room;
    this.t += dt; this.hitWait -= dt; this.sees = this.a.solid.clear(this.pos, p.eye);
    if (this.act !== 'open' && !this.shielded && this.pylons.length) { this.begin('open'); this.a.sound('stun', this.pos, 1.6); this.onOpen(); }

    const face = Math.atan2(-(p.pos.x - this.pos.x), -(p.pos.z - this.pos.z));
    let top = 4.2; this.glow = 3.4;
    if (this.act === 'drift') {
      this.hop -= dt;
      if (this.hop <= 0) { this.hop = 2.6 + Math.random() * 1.6; const a = Math.random() * 6.28, r = 7 + Math.random() * 6; this.goal.set(clamp(p.pos.x * 0.4 + Math.sin(a) * r, x0 + 5, x1 - 5), 5.2 + Math.random() * 2.2, clamp(p.pos.z * 0.4 - 73 * 0.6 + Math.cos(a) * r, z0 + 5, z1 - 5)); }
      this.next -= dt * rate;
      if (this.next <= 0 && this.pos.y < 9) this.begin(this.last === 'fan' ? 'beam' : 'fan');
    } else if (this.act === 'fan') {
      // Rows of bolts with gaps wide enough to stand in.
      top = 1; this.glow = 4 + Math.min(1, this.t / 0.9) * 14; this.gap -= dt;
      if (this.t > 0.9 && this.gap <= 0) {
        this.gap = 0.42 / rate;
        const m = this.eye(), d = p.eye.clone().sub(m).normalize(), n = 4 + this.phase;
        for (let i = 0; i < n; i++) { const q = d.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ((i - (n - 1) / 2) * 0.17) + (Math.random() - 0.5) * 0.05); this.a.fx.bolt(m, q, 16, 7); }
        this.a.particles.flash(m, ORANGE, 1.6); this.a.sound('shot', m, 1.4);
      }
      if (this.t > 0.9 + 1.9) { this.begin('drift'); this.next = 1.6; }
    } else if (this.act === 'beam') {
      // A line on the floor announces the sweep; pillars stop it.
      top = 0.4; const warm = 1.15, long = 2.6 / rate, k = clamp((this.t - warm) / long, 0, 1), dir = Math.sign(this.swing - Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z)) || 1;
      this.glow = 6 + this.t * 8; this.gap ||= -dir;
      const a = this.swing + this.gap * k * 1.75, m = this.eye(), reach = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      const end = new THREE.Vector3(this.pos.x + Math.sin(a) * reach, p.pos.y + 0.9, this.pos.z + Math.cos(a) * reach), d = end.clone().sub(m).normalize();
      const hit = this.a.solid.raycast(m, d, 60), l = hit?.t ?? 60, w = this.t < warm ? 0.25 : 1.9 + Math.sin(this.a.time * 60) * 0.3;
      this.beam.visible = true; this.beam.position.copy(m); this.beam.lookAt(m.clone().add(d)); this.beam.scale.set(w, w, l);
      if (this.t > warm) {
        const q = m.clone().addScaledVector(d, l);
        if (Math.random() < 0.7) this.a.particles.sparks(q, { x: 0, y: 1, z: 0 }, ORANGE, 4, 5);
        const c = p.pos.clone().setY(p.pos.y + 1).sub(m), along = c.dot(d);
        if (this.hitWait <= 0 && along > 0 && along < l + 0.4 && c.addScaledVector(d, -along).length() < 0.62) { this.hitWait = 0.3; this.a.fx.onPlayerHit({ damage: 11, from: this.pos.clone(), heavy: false }); }
      }
      if (k >= 1) { this.gap = 0; this.begin('drift'); this.next = 1.8; }
    } else {
      // Shield gone: it sinks to the floor and the eye hangs open.
      top = 5; this.goal.set(clamp(this.pos.x, x0 + 7, x1 - 7), 2.5, clamp(this.pos.z, z0 + 7, z1 - 7)); this.glow = 12 + Math.sin(this.a.time * 14) * 5;
      if (Math.random() < dt * 10) this.a.particles.puff(this.pos, 1, 1.2, 0.2, 1.4);
      if (Math.random() < dt * 16) this.a.particles.sparks(this.pos, { x: 0, y: 1, z: 0 }, CYAN, 4, 5);
      if (this.t > 13) this.close(false);
    }
    const to = this.goal.clone().sub(this.pos), d = to.length();
    to.multiplyScalar(d > 0.01 ? Math.min(top, d * 1.4) / d : 0);
    this.vel.lerp(to, 1 - Math.exp(-2 * dt)); this.pos.addScaledVector(this.vel, dt);
    this.yaw = dampAngle(this.yaw, face, this.act === 'open' ? 1.3 : 2.2, dt);
    this.tilt = damp(this.tilt, this.act === 'open' ? 0.12 + Math.sin(this.a.time * 3) * 0.05 : Math.atan2(p.eye.y - this.pos.y, 12) * 0.8, 3, dt);
    this.rig.root.rotation.x = this.tilt; this.rig.root.rotation.z = Math.sin(this.a.time * 0.9) * 0.04;
    for (const s of ['armL', 'armR', 'tail']) this.rig.nodes[s].rotation.x = damp(this.rig.nodes[s].rotation.x, this.act === 'open' ? 0.7 : this.act === 'fan' ? -0.6 : Math.sin(this.a.time * 1.4 + (s === 'armL' ? 0 : 1.7)) * 0.25, 4, dt);

    u.uT.value += dt; u.uK.value = damp(u.uK.value, this.shielded ? 1 : 0, 6, dt); u.uHit.value = damp(u.uHit.value, 0, 7, dt);
    this.bubble.position.copy(this.pos); this.bubble.visible = u.uK.value > 0.02;
    this.drawLinks();
  }

  private eye() { return this.rig.nodes.body.localToWorld(new THREE.Vector3(...modelData('overseer').points.eye).add(new THREE.Vector3(0, 0, -0.25))); }

  private drawLinks() {
    const a = this.links.geometry.attributes.position as THREE.BufferAttribute;
    let n = 0;
    for (const p of this.pylons) if (p.alive) {
      const from = p.top(), prev = from.clone();
      for (let i = 1; i <= 8; i++) { const q = from.clone().lerp(this.pos, i / 8); if (i < 8) { q.x += (Math.random() - 0.5) * 0.35; q.y += (Math.random() - 0.5) * 0.35; q.z += (Math.random() - 0.5) * 0.35; } a.setXYZ(n++, prev.x, prev.y, prev.z); a.setXYZ(n++, q.x, q.y, q.z); prev.copy(q); }
    }
    this.links.geometry.setDrawRange(0, n); a.needsUpdate = true; this.links.visible = n > 0;
  }
}
