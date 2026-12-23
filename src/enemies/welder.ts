import * as THREE from 'three';
import { damp, dampAngle } from '../core/math';
import { ORANGE } from '../render/look';
import type { Arena } from './enemy';
import { Walker, plates } from './warden';

/** Slow furnace on legs: throws molten metal from afar, burns everything in front of it up close. The oven door is on its back. */
export class Welder extends Walker {
  readonly name = 'Welder';
  readonly middle = 1.25;
  readonly zones = plates(0.62, 1, 2.3);
  private plan = 0; private next = 1.6; private t = 0; private act: 'walk' | 'wind' | 'burn' | 'throw' = 'walk'; private tick = 0;
  constructor(a: Arena, x: number, z: number, route: Array<{ x: number; z: number }> = [], yaw = 0) {
    super(a, 'warden', 300, 0.62, 26);
    this.pos.set(x, 0, z); this.yaw = yaw; this.route = route; this.bulk = 1.1;
    this.tint.setRGB(0.62, 0.46, 0.38);
  }
  protected override onAlarm() { this.plan = 0; this.next = 1.2; this.act = 'walk'; }

  think(dt: number) {
    const p = this.a.player, dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, d = Math.hypot(dx, dz), face = Math.atan2(-dx, -dz);
    this.sense(dt, new THREE.Vector3(this.pos.x, this.pos.y + 2, this.pos.z));
    this.plan -= dt; this.t += dt; let top = 0; this.raise = 0; this.glow = 3.2;
    if (this.mood === 'attack') {
      this.aimGuns(); this.raise = 1;
      if (this.act === 'walk') {
        top = 2.5; this.next -= dt;
        if (this.plan <= 0) { this.plan = 0.8; this.path = d > 3 ? this.a.nav.path(this.pos, p.pos).slice(0, 8) : []; }
        if (this.sees) this.yaw = dampAngle(this.yaw, face, 2.6, dt);
        if (this.next <= 0 && this.sees) { this.act = d < 5.4 ? 'wind' : 'throw'; this.t = 0; this.tick = 0; this.path = []; this.a.sound('charge', this.pos, 1); }
      } else if (this.act === 'wind') {
        this.glow = 5 + this.t * 20; this.yaw = dampAngle(this.yaw, face, 3, dt);
        if (this.t > 0.7) { this.act = 'burn'; this.t = 0; this.a.sound('leap', this.pos, 1); }
      } else if (this.act === 'burn') {
        this.glow = 16; this.yaw = dampAngle(this.yaw, face, 1.3, dt); this.tick -= dt;
        const m = this.muzzle('L'), f = new THREE.Vector3(-Math.sin(this.yaw), -0.06, -Math.cos(this.yaw));
        for (let i = 0; i < 2; i++) this.a.particles.sparks(m.clone().addScaledVector(f, Math.random() * 3.6), f, ORANGE, 3, 9);
        if (Math.random() < 0.3) this.a.particles.flash(m.clone().addScaledVector(f, 1 + Math.random() * 2), ORANGE, 1.1);
        const ahead = (dx * f.x + dz * f.z) / (d || 1);
        if (this.tick <= 0 && d < 5.2 && ahead > 0.86 && this.a.solid.clear(m, p.eye)) { this.tick = 0.28; this.a.fx.onPlayerHit({ damage: 8, from: this.pos.clone(), heavy: false }); }
        if (this.t > 1.7) { this.act = 'walk'; this.next = 1.7; }
      } else {
        this.glow = 4 + Math.min(1, this.t / 0.6) * 12; this.yaw = dampAngle(this.yaw, face, 3, dt); this.tick -= dt;
        if (this.t > 0.6 && this.tick <= 0) { this.tick = 0.3; const m = this.muzzle(Math.random() < 0.5 ? 'L' : 'R'); this.a.fx.bolt(m, this.aim(m, 15, 0.09), 15, 11, true); this.a.particles.flash(m, ORANGE, 0.8); this.a.sound('shot', m, 1); }
        if (this.t > 1.3) { this.act = 'walk'; this.next = 2 + Math.random(); }
      }
    } else if (this.mood === 'search') { top = 2; if (this.plan <= 0) { this.plan = 3; this.path = this.a.nav.path(this.pos, this.lastSeen).slice(0, 20); } } else if (this.mood === 'patrol') { top = 1; this.glow = 2.4; this.patrol(dt); } else { this.path = []; this.act = 'walk'; }
    this.crouch = damp(this.crouch, this.mood === 'stunned' ? 1 : 0, 7, dt);
    this.follow(dt, top, 0.6, 3); this.pose(dt);
  }
}
