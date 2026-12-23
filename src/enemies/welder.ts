import * as THREE from 'three';
import { clamp, damp, dampAngle } from '../core/math';
import { ORANGE } from '../render/look';
import { modelData } from '../render/assets';
import type { Arena, Zone } from './enemy';
import { Ground } from './ground';

/** Slow furnace on legs: throws molten metal from afar, burns everything in front of it up close. Shots through the furnace window hurt it most. */
export class Welder extends Ground {
  readonly name = 'Welder';
  readonly middle = 1.25;
  readonly zones: Zone[] = [
    { node: 'torso', at: [0, 0.4, -0.24], r: 0.2, factor: 2.2, kind: 'weak' }, { node: 'head', at: [0, 0.12, -0.03], r: 0.19, factor: 1.1, kind: 'body' },
    { node: 'torso', at: [0, 0.4, 0.06], r: 0.34, factor: 0.6, kind: 'armour' }, { node: 'pelvis', at: [0, 0, 0], r: 0.27, factor: 0.7, kind: 'body' },
    ...['armT', 'armC', 'foreT', 'foreC'].map((node): Zone => ({ node, at: [0, -0.15, 0], r: 0.19, factor: 0.5, kind: 'body' })),
    ...['L', 'R'].flatMap((q): Zone[] => [{ node: `thigh${q}`, at: [0, -0.22, 0], r: 0.2, factor: 0.6, kind: 'body' }, { node: `shin${q}`, at: [0, -0.24, 0], r: 0.19, factor: 0.6, kind: 'body' }]),
  ];
  private raise = 0; private aimed = 0; private crouch = 0; private hips: number;
  private plan = 0; private next = 1.6; private t = 0; private act: 'walk' | 'wind' | 'burn' | 'throw' = 'walk'; private tick = 0;
  constructor(a: Arena, x: number, z: number, route: Array<{ x: number; z: number }> = [], yaw = 0) {
    super(a, 'welder', 300, 1, 26);
    this.pos.set(x, 0, z); this.yaw = yaw; this.route = route; this.bulk = 1.1;
    this.hips = this.rig.nodes.pelvis.position.y;
  }
  protected override onAlarm() { this.plan = 0; this.next = 1.2; this.act = 'walk'; }

  think(dt: number) {
    const p = this.a.player, dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, d = Math.hypot(dx, dz), face = Math.atan2(-dx, -dz);
    this.sense(dt, new THREE.Vector3(this.pos.x, this.pos.y + 2, this.pos.z));
    this.plan -= dt; this.t += dt; let top = 0; this.raise = 0; this.glow = 3.2;
    if (this.mood === 'attack') {
      this.raise = 1;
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
        const m = this.muzzle(), f = new THREE.Vector3(-Math.sin(this.yaw), -0.06, -Math.cos(this.yaw));
        for (let i = 0; i < 2; i++) this.a.particles.sparks(m.clone().addScaledVector(f, Math.random() * 3.6), f, ORANGE, 3, 9);
        if (Math.random() < 0.3) this.a.particles.flash(m.clone().addScaledVector(f, 1 + Math.random() * 2), ORANGE, 1.1);
        const ahead = (dx * f.x + dz * f.z) / (d || 1);
        if (this.tick <= 0 && d < 5.2 && ahead > 0.86 && this.a.solid.clear(m, p.eye)) { this.tick = 0.28; this.a.fx.onPlayerHit({ damage: 8, from: this.pos.clone(), heavy: false }); }
        if (this.t > 1.7) { this.act = 'walk'; this.next = 1.7; }
      } else {
        this.glow = 4 + Math.min(1, this.t / 0.6) * 12; this.yaw = dampAngle(this.yaw, face, 3, dt); this.tick -= dt;
        if (this.t > 0.6 && this.tick <= 0) { this.tick = 0.3; const m = this.muzzle(); this.a.fx.bolt(m, this.aim(m, 15, 0.09), 15, 11, true); this.a.particles.flash(m, ORANGE, 0.8); this.a.sound('shot', m, 1); }
        if (this.t > 1.3) { this.act = 'walk'; this.next = 2 + Math.random(); }
      }
    } else if (this.mood === 'search') { top = 2; if (this.plan <= 0) { this.plan = 3; this.path = this.a.nav.path(this.pos, this.lastSeen).slice(0, 20); } } else if (this.mood === 'patrol') { top = 1; this.glow = 2.4; this.patrol(dt); } else { this.path = []; this.act = 'walk'; }
    this.crouch = damp(this.crouch, this.mood === 'stunned' ? 1 : 0, 7, dt);
    this.follow(dt, top, 0.6, 3); this.pose(dt);
  }
  private muzzle() { return this.rig.nodes.foreT.localToWorld(new THREE.Vector3(...modelData('welder').points.muzzle)); }

  private pose(dt: number) {
    const n = this.rig.nodes, old = Math.floor(this.gait / Math.PI), k = clamp(this.speed / 2, 0, 1), c = this.crouch, p = this.a.player;
    this.gait += this.speed * dt * 2.7;
    if (Math.floor(this.gait / Math.PI) !== old && this.speed > 0.3) this.a.sound('step', this.pos, 0.5);
    this.aimed = damp(this.aimed, this.raise, 6, dt);
    for (const [q, ph] of [['L', 0], ['R', Math.PI]] as const) {
      const a = Math.sin(this.gait + ph), up = Math.max(0, Math.cos(this.gait + ph));
      n[`thigh${q}`].rotation.x = (-a * 0.42 + up * 0.15) * k + c * 0.7; n[`shin${q}`].rotation.x = -up * 0.6 * k - c * 1.2; n[`foot${q}`].rotation.x = (a * 0.25 + up * 0.25) * k + c * 0.5;
    }
    n.pelvis.position.y = this.hips - c * 0.24 + Math.abs(Math.cos(this.gait)) * 0.035 * k;
    n.torso.rotation.set(c * -0.5 - this.aimed * 0.06, Math.sin(this.gait) * 0.07 * k, 0);
    n.head.rotation.y = this.mood === 'patrol' ? Math.sin(this.a.time * 0.8 + this.pos.x) * 0.45 : 0;
    // The torch arm lifts until it points at the player; the clamp swings along.
    const down = Math.atan2(p.pos.y + 1 - (this.pos.y + 1.7), Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z));
    n.armT.rotation.x = this.aimed * (0.5 + clamp(down, -0.5, 0.5)) - Math.sin(this.gait) * 0.12 * k; n.foreT.rotation.x = this.aimed * 0.22;
    n.armC.rotation.x = Math.sin(this.gait) * 0.2 * k + (this.act === 'wind' || this.act === 'burn' ? 0.5 : 0.1 * this.aimed); n.foreC.rotation.x = this.aimed * 0.25;
  }
}
