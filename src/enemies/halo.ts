import * as THREE from 'three';
import { GOLD } from '../render/look';
import type { Arena, Zone } from './enemy';
import { Drone } from './drone';

/** Floating ring. Its shots spread in a circle: whoever stays in the middle is not hit. */
export class Halo extends Drone {
  override readonly name: string = 'Halo';
  override readonly zones: Zone[] = [{ node: 'body', at: [0, 0, -0.2], r: 0.18, factor: 2, kind: 'weak' }, { node: 'body', at: [0, 0, 0], r: 0.33, factor: 1, kind: 'body' }, ...[0, 1, 2, 3].map((k): Zone => ({ node: 'ring', at: [Math.sin(k * 1.571) * 0.48, Math.cos(k * 1.571) * 0.48, 0], r: 0.17, factor: 0.8, kind: 'body' }))];
  private wait = 1.6 + Math.random(); private load = 0;
  constructor(a: Arena, x: number, y: number, z: number, route: Array<{ x: number; z: number }> = [], roof = 7) {
    super(a, x, y, z, route, roof, { model: 'halo', health: 90, scale: 1.15 });
  }
  override think(dt: number) { super.think(dt); this.rig.nodes.ring.rotation.z += dt * (this.mood === 'stunned' ? 0.2 : 0.8 + this.load * 9); }
  protected override shoot(dt: number) {
    this.wait -= dt; this.glow = 3.2;
    if (this.load > 0) {
      this.load -= dt; this.glow = 4 + (0.8 - this.load) * 20;
      if (this.load <= 0) {
        const p = this.a.player, m = this.rig.nodes.body.getWorldPosition(new THREE.Vector3()), d = p.pos.clone().setY(p.pos.y + 1).sub(m).normalize(), side = new THREE.Vector3(-d.z, 0, d.x).normalize(), up = side.clone().cross(d);
        for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; this.a.fx.bolt(m, d.clone().addScaledVector(side, Math.cos(a) * 0.16).addScaledVector(up, Math.sin(a) * 0.1).normalize(), 16, 8); }
        this.a.particles.flash(m, GOLD, 1.1); this.a.sound('shot', m, 1); this.wait = 2.6 + Math.random() * 1.2;
      }
    } else if (this.wait <= 0 && this.sees) { this.load = 0.8; this.a.sound('charge', this.pos, 0.8); }
  }
}
