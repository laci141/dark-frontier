import type { Arena, Zone } from './enemy';
import { Scout } from './scout';

/** Hunter of the forest: nearly invisible while it circles, solid and loud when it strikes. */
export class Stalker extends Scout {
  override readonly name: string = 'Stalker';
  override readonly zones: Zone[] = [
    { node: 'head', at: [0, 0.02, -0.24], r: 0.23, factor: 1.8, kind: 'weak' },
    { node: 'body', at: [0, 0, -0.32], r: 0.32, factor: 1, kind: 'body' }, { node: 'body', at: [0, 0.03, 0.2], r: 0.3, factor: 1, kind: 'body' },
    ...(['L', 'R'] as const).flatMap((s): Zone[] => ['foreleg', 'hindleg'].map((n) => ({ node: n + s, at: [0, -0.14, 0], r: 0.19, factor: 0.7, kind: 'body' }))),
  ];
  private veil = 0; private lost = 0;
  constructor(a: Arena, x: number, z: number, route: Array<{ x: number; z: number }> = [], yaw = 0) {
    super(a, x, z, route, yaw, { model: 'stalker', health: 84, scale: 1, bite: 21, sight: 25 });
  }
  override damage(...args: Parameters<Scout['damage']>) { this.lost = 1.6; return super.damage(...args); }
  override think(dt: number) {
    super.think(dt);
    if (!this.alive) return;
    this.lost -= dt;
    const n = this.rig.nodes, t = this.a.time + this.pos.x, low = this.act === 'crouch' ? 1 : 0;
    n.tail.rotation.set(-0.12 + low * 0.3 + Math.sin(t * 1.7) * 0.08, Math.sin(t * (low ? 9 : 2.1)) * 0.28, 0);
    n.head.rotation.set(low * 0.22, this.mood === 'patrol' ? Math.sin(t * 0.8) * 0.4 : 0, 0);
    const hide = this.mood === 'attack' && this.act === 'run' && this.lost <= 0;
    this.veil += ((hide ? 1 : 0) - this.veil) * Math.min(1, dt * (hide ? 2.5 : 14));
    const m = this.material, clear = this.veil > 0.04;
    if (m.transparent !== clear) { m.transparent = clear; m.needsUpdate = true; this.rig.root.traverse((o) => { o.castShadow = !clear; }); }
    m.opacity = 1 - this.veil * 0.9;
    this.glow *= 1 - this.veil * 0.85;
  }
}
