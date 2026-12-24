import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import type { Input } from '../core/input';
import type { Settings } from '../core/settings';
import type { Colliders } from '../world/collision';
import { Suit } from './suit';

const RADIUS = 0.36, HEIGHT = 1.82, EYE = 1.68, STEP = 0.46;
const WALK = 4.3, SPRINT = 7.2, JUMP = 6.1, GRAVITY = 17;

/** Walking, jumping and looking. Position is at the feet. */
export class Player {
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  readonly eye = new THREE.Vector3();
  readonly suit = new Suit();
  yaw = 0; pitch = 0;
  grounded = true;
  /** Thrown by a launch pad: no steering until the feet are down. */
  flight = false;
  sprinting = false;
  /** Suit lamp, only of use below ground. */
  lamp = false;
  /** 0..1, how loud and how fast the player is moving. */
  pace = 0;
  stride = 0;
  private eyeY = EYE;
  private dip = 0;
  private air = 0; private wantJump = 0;
  private kick = 0; private shakeLeft = 0; private shakePower = 0;
  aimZoom = 0;
  onStep: (strong: boolean) => void = () => {};
  onLand: (speed: number) => void = () => {};
  onJump: () => void = () => {};

  constructor(private solid: Colliders, private settings: Settings) {}

  place(x: number, z: number, yaw: number, y = 0) {
    this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0;
    this.eyeY = y + EYE; this.dip = this.kick = this.shakeLeft = 0; this.grounded = true; this.flight = false;
    this.eye.set(x, this.eyeY, z);
  }

  jump() { this.wantJump = 0.12; }
  launch(x: number, y: number, z: number) { this.vel.set(x, y, z); this.grounded = false; this.flight = true; this.air = 1; this.wantJump = 0; }
  /** Share of head movement and shaking; less on phones, where the frame rate is low. */
  steady = 1;
  recoil(up: number) { this.kick += up; }
  shake(power: number, time: number) { if (power * time > this.shakePower * this.shakeLeft) { this.shakePower = power; this.shakeLeft = time; } }

  forward(out = new THREE.Vector3()) {
    const c = Math.cos(this.pitch);
    return out.set(-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c);
  }

  update(dt: number, input: Input) {
    const look = input.takeLook(dt), slowLook = 1 - this.aimZoom * 0.4;
    this.yaw -= look.x * slowLook;
    this.pitch = clamp(this.pitch - look.y * slowLook, -1.5, 1.5);

    const wish = input.move(), s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    this.sprinting = input.held.has('sprint') && wish.y > 0.3 && this.aimZoom < 0.4;
    const top = (this.sprinting ? SPRINT : WALK) * (1 - this.aimZoom * 0.42);
    const tx = (wish.x * c - wish.y * s) * top, tz = (-wish.x * s - wish.y * c) * top;
    const grip = this.grounded ? (wish.x || wish.y ? (this.steady < 1 ? 8 : 11) : 13) : this.flight ? 0 : 2.6;
    this.vel.x = damp(this.vel.x, tx, grip, dt);
    this.vel.z = damp(this.vel.z, tz, grip, dt);

    this.air = this.grounded ? 0 : this.air + dt;
    this.wantJump = Math.max(0, this.wantJump - dt);
    if (this.wantJump > 0 && this.air < 0.12 && this.vel.y <= 0.1) {
      this.vel.y = JUMP; this.wantJump = 0; this.grounded = false; this.air = 1; this.onJump();
    }
    this.vel.y -= GRAVITY * dt;

    // Short sub-steps: even at low frame rates nobody runs through a thin wall.
    const n = Math.max(1, Math.ceil((Math.hypot(this.vel.x, this.vel.z) * dt) / 0.18));
    for (let i = 0; i < n; i++) {
      this.pos.x += (this.vel.x * dt) / n; this.pos.z += (this.vel.z * dt) / n;
      const bx = this.pos.x, bz = this.pos.z;
      if (this.solid.resolve(this.pos, RADIUS, HEIGHT, this.grounded ? STEP : 0.12)) {
        // Slide along the wall instead of pushing into it.
        const nx = this.pos.x - bx, nz = this.pos.z - bz, l = Math.hypot(nx, nz);
        if (l > 1e-5) { const into = Math.min(0, (this.vel.x * nx + this.vel.z * nz) / l); this.vel.x -= (nx / l) * into; this.vel.z -= (nz / l) * into; }
      }
    }
    const before = this.vel.y;
    let y = this.pos.y + this.vel.y * dt;
    const floor = this.solid.groundAt(this.pos.x, this.pos.z, RADIUS * 0.8, this.pos.y + (this.grounded ? STEP : 0.14));
    if (this.vel.y > 0) {
      const roof = this.solid.ceilingAt(this.pos.x, this.pos.z, RADIUS * 0.8, this.pos.y + 1);
      if (y + HEIGHT > roof) { y = roof - HEIGHT; this.vel.y = 0; }
    }
    const was = this.grounded;
    if (y <= floor || (was && this.vel.y <= 0 && y - floor < STEP * 0.8)) {
      y = floor; this.vel.y = 0;
      if (!was && before < -3) { this.dip = Math.min(0.24, -before * 0.022); this.onLand(-before); }
      this.grounded = true; this.flight = false;
    } else this.grounded = false;
    this.pos.y = y;

    const speed = Math.hypot(this.vel.x, this.vel.z);
    this.pace = damp(this.pace, this.grounded ? speed / SPRINT : 0, 10, dt);
    if (this.grounded && speed > 0.6) {
      const old = Math.floor(this.stride);
      this.stride += (speed * dt) / (this.sprinting ? 2.5 : 1.85);
      if (Math.floor(this.stride) !== old) this.onStep(this.sprinting);
    }
    this.dip = damp(this.dip, 0, 9, dt);
    this.eyeY = Math.abs(this.eyeY - y - EYE) > 1.2 ? y + EYE : damp(this.eyeY, y + EYE, this.grounded ? 16 : 60, dt);
    this.eye.set(this.pos.x, this.eyeY - this.dip, this.pos.z);
    this.kick = damp(this.kick, 0, 9, dt);
    this.shakeLeft = Math.max(0, this.shakeLeft - dt);
    this.suit.update(dt);
  }

  applyTo(camera: THREE.PerspectiveCamera, time: number) {
    const bob = this.settings.headBob ? this.steady * this.pace * (1 - this.aimZoom * 0.8) : 0, a = this.stride * Math.PI;
    camera.position.set(this.eye.x + Math.cos(this.yaw) * Math.sin(a) * 0.028 * bob, this.eye.y + Math.abs(Math.cos(a)) * 0.05 * bob - 0.02 * bob, this.eye.z - Math.sin(this.yaw) * Math.sin(a) * 0.028 * bob);
    const k = this.settings.shake ? this.steady * this.shakePower * Math.min(1, this.shakeLeft * 3) : 0;
    camera.rotation.set(this.pitch + this.kick + Math.sin(time * 61) * 0.012 * k, this.yaw + Math.sin(time * 47 + 1) * 0.012 * k, Math.sin(a) * 0.004 * bob + Math.sin(time * 53) * 0.01 * k);
  }
}
