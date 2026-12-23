import * as THREE from 'three';
import { damp, dampAngle } from '../core/math';
import { modelData } from '../render/assets';
import { GOLD } from '../render/look';
import type { Arena, Zone } from './enemy';
import { Guard } from './guard';

/** Guard of honour. Shoots like the others, but every now and then it rushes in and strikes; after the strike its shield is open. */
export class Paladin extends Guard {
  override readonly name: string = 'Paladin';
  override readonly zones: Zone[] = [
    { node: 'shield', at: [0, 0.16, 0], r: 0.24, factor: 0.05, kind: 'shield' }, { node: 'shield', at: [0, -0.2, 0], r: 0.26, factor: 0.05, kind: 'shield' },
    { node: 'head', at: [0, 0.12, 0], r: 0.17, factor: 1.9, kind: 'weak' }, { node: 'torso', at: [0, 0.3, 0], r: 0.27, factor: 1, kind: 'body' }, { node: 'pelvis', at: [0, 0, 0], r: 0.21, factor: 0.8, kind: 'body' },
    { node: 'foreR', at: [0, -0.15, -0.1], r: 0.15, factor: 0.8, kind: 'body' }, ...(['L', 'R'] as const).flatMap((s): Zone[] => [{ node: `thigh${s}`, at: [0, -0.24, 0], r: 0.17, factor: 0.7, kind: 'body' }, { node: `shin${s}`, at: [0, -0.3, 0], r: 0.16, factor: 0.7, kind: 'body' }]),
  ];
  private blade: THREE.Mesh; private rush = 2.5 + Math.random() * 2; private dash = -1; private bitten = false; private dir = new THREE.Vector3();
  constructor(a: Arena, x: number, z: number, route: Array<{ x: number; z: number }> = [], yaw = 0) {
    super(a, x, z, route, yaw, { model: 'paladin', health: 190, scale: 1 });
    // The blade is light, so it is not cut from the picture.
    const m = new THREE.MeshBasicMaterial({ color: GOLD.clone().multiplyScalar(3.2) });
    this.blade = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.034, 1.15, 4).scale(1, 1, 0.45).translate(0, 0.6, 0), m); this.blade.rotation.x = -1.95;
    const hand = modelData('paladin').points.muzzle; this.blade.position.set(...hand); this.rig.nodes.foreR.add(this.blade);
  }
  override think(dt: number) {
    const p = this.a.player, dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, d = Math.hypot(dx, dz);
    if (this.mood !== 'attack') this.dash = -1;
    // Raised for the strike, swept down through it; the cape trails behind.
    this.blade.rotation.x = damp(this.blade.rotation.x, this.dash < 0 ? -1.95 : this.dash < 0.55 ? -0.3 : this.dash < 1.05 ? -2.3 : -2.7, 12, dt); this.blade.visible = this.mood !== 'stunned';
    this.rig.nodes.cape.rotation.x = damp(this.rig.nodes.cape.rotation.x, -0.05 - Math.min(0.7, this.speed * 0.1) + Math.sin(this.a.time * 2 + this.pos.x) * 0.03, 5, dt);
    if (this.dash < 0) {
      super.think(dt); this.rush -= dt;
      if (this.mood === 'attack' && this.sees && this.rush <= 0 && d < 11 && d > 2.4 && Math.abs(p.pos.y - this.pos.y) < 1) { this.dash = 0; this.bitten = false; this.path = []; this.a.sound('charge', this.pos, 1); }
      return;
    }
    this.dash += dt; this.sees = true;
    if (this.dash < 0.55) {
      this.glow = 5 + this.dash * 26; this.yaw = dampAngle(this.yaw, Math.atan2(-dx, -dz), 9, dt); this.dir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); this.speed = 0;
      if (this.dash + dt >= 0.55) this.a.sound('leap', this.pos, 1);
    } else if (this.dash < 1.05) {
      this.glow = 14; this.speed = 14;
      const x = this.pos.x + this.dir.x * 14 * dt, z = this.pos.z + this.dir.z * 14 * dt;
      // It never runs over an edge.
      if (this.a.nav.isOpen({ x: x + this.dir.x, z: z + this.dir.z })) { this.pos.x = x; this.pos.z = z; this.a.solid.resolve(this.pos, 0.45, 2, 0.5); } else this.dash = 1.05;
      this.a.particles.flash({ x: this.pos.x, y: this.pos.y + 1, z: this.pos.z }, GOLD, 0.7);
      if (!this.bitten && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 1.5 && Math.abs(p.pos.y - this.pos.y) < 1.4) { this.bitten = true; this.a.fx.onPlayerHit({ damage: 18, from: this.pos.clone(), heavy: true }); p.vel.x += this.dir.x * 5; p.vel.z += this.dir.z * 5; }
    } else {
      this.speed *= Math.exp(-8 * dt); this.glow = 1.2;
      if (this.dash > 2.3) { this.dash = -1; this.rush = 4 + Math.random() * 2.5; }
    }
    this.lunge(dt, this.dash < 0.55 ? 0.4 : this.dash < 1.05 ? 1 : 0, this.dash > 1.05 ? 0.7 : 0);
  }
}
