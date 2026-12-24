import { clamp, damp, dampAngle, wrapAngle } from '../core/math';
import { Enemy } from './enemy';

/** Everything that walks: follows a path, keeps apart from the others and stays on the floor. */
export abstract class Ground extends Enemy {
  protected path: Array<{ x: number; z: number }> = [];
  protected speed = 0;
  protected gait = 0;
  protected follow(dt: number, top: number, radius: number, turn = 4) {
    const next = this.path[0], x0 = this.pos.x, z0 = this.pos.z;
    let want = 0;
    if (next) {
      const dx = next.x - this.pos.x, dz = next.z - this.pos.z;
      if (Math.hypot(dx, dz) < (this.path.length > 1 ? 0.7 : 0.35)) this.path.shift();
      else {
        const dir = Math.atan2(-dx, -dz), off = Math.abs(wrapAngle(dir - this.yaw));
        // Guns stay on the player while the legs go where they must.
        want = this.mood === 'attack' && this.sees ? top * 0.8 : top * clamp(1.4 - off, 0.1, 1);
        const l = Math.hypot(dx, dz);
        this.pos.x += (dx / l) * this.speed * dt; this.pos.z += (dz / l) * this.speed * dt;
        if (!(this.mood === 'attack' && this.sees)) this.yaw = dampAngle(this.yaw, dir, turn, dt);
      }
    }
    this.speed = damp(this.speed, this.mood === 'attack' ? want * this.ease : want, 5, dt);
    for (const e of this.a.all) if (e !== this && e.alive && e instanceof Ground) {
      const dx = this.pos.x - e.pos.x, dz = this.pos.z - e.pos.z, l = Math.hypot(dx, dz), room = 0.75 * (this.bulk + e.bulk);
      if (l < room && l > 0.01) { this.pos.x += (dx / l) * (room - l) * 3 * dt; this.pos.z += (dz / l) * (room - l) * 3 * dt; }
    }
    this.a.solid.resolve(this.pos, radius, 2, 0.5);
    // Nobody is pushed over an edge.
    if (!this.a.solid.overLand(this.pos.x, this.pos.z)) { this.pos.x = x0; this.pos.z = z0; }
    this.pos.y = damp(this.pos.y, this.a.solid.groundAt(this.pos.x, this.pos.z, 0.3, this.pos.y + 0.5), 10, dt);
  }

  /** A place at the wished distance from which the player can be seen. */
  protected pickSpot(near: number, far: number, eye = 1.5) {
    const p = this.a.player.pos, base = Math.atan2(this.pos.x - p.x, this.pos.z - p.z);
    for (let i = 0; i < 9; i++) {
      const a = base + (Math.random() - 0.5) * (1 + i * 0.4), r = near + Math.random() * (far - near), s = { x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r };
      if (this.a.nav.isOpen(s) && this.a.solid.clear({ x: s.x, y: eye, z: s.z }, this.a.player.eye)) { this.path = this.a.nav.path(this.pos, s).slice(0, 14); return; }
    }
    this.path = this.a.nav.path(this.pos, p).slice(0, 8);
  }

  private wait = 0;
  protected patrol(dt: number) {
    if (!this.route.length || this.path.length || (this.wait -= dt) > 0) return;
    this.path = this.a.nav.path(this.pos, this.route[this.routeAt]);
    this.routeAt = (this.routeAt + 1) % this.route.length; this.wait = 1.6;
  }
}
