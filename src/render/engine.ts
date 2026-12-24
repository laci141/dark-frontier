import * as THREE from 'three';
import { clamp, damp, lerp } from '../core/math';
import { PRESETS, guessQuality, type Preset } from '../core/device';
import type { Quality } from '../core/settings';
import { setSharpness } from './assets';
import { FOG_COLOR, SUN_COLOR, SUN_DIR, look, mood, setMood, shared, type Mood } from './look';
import { Mirror } from './mirror';
import { Pipeline } from './pipeline';
import { Sky } from './sky';

const FOV = 74;

/** Renderer, camera, sun, sky and the quality level. Knows nothing about the game. */
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.06, 900);
  sky!: Sky;
  private mirror: Mirror | null = null;
  /** Left out of the mirror image: the weapon and dust in front of the eye. */
  readonly unmirrored: THREE.Object3D[] = [];
  readonly sun = new THREE.DirectionalLight(SUN_COLOR, 5.2);
  /** Short-lived lights for shots and blasts. Always in the scene, so no shader is ever rebuilt. */
  readonly flashes: THREE.PointLight[] = [];
  private flashDecay = [0, 0];
  private hemi = new THREE.HemisphereLight(0x9fb6c4, 0x4a4438, 1.25);
  private pipeline: Pipeline | null = null;
  quality: Quality = 'medium';
  preset: Preset = PRESETS.medium;
  detected: Quality;
  /** Share of the full resolution, lowered on its own when frames take too long. */
  private scale = 1;
  private fast = 0;
  /** The same in percent, for the counter. */
  get share() { return Math.round(this.scale * 100); }
  zoom = 1;
  onResize: (pixelsPerMetre: number) => void = () => {};
  suitView = new THREE.Vector4(0, 0, 0, 1);
  hurt = 0;
  indoor = 0;
  /** The suit lamp. It costs work in every shader, so it only exists where it is needed. */
  readonly torch = new THREE.SpotLight(0xe6eeff, 0, 34, 0.5, 0.55, 1.25);
  /** Set to 1 for a flash of lightning; fades on its own. */
  lightning = 0;
  private count = 0;
  /** Frames per second the game is held to; 0 = no limit. */
  limit = 0;

  constructor(readonly canvas: HTMLCanvasElement, first: Mood) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    if (!this.renderer.capabilities.isWebGL2) throw new Error('WebGL 2 is required');
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.info.autoReset = false;
    this.detected = guessQuality(this.renderer.getContext());
    this.scene.fog = new THREE.FogExp2(0, 0.01);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.hemi, this.sun, this.sun.target, this.camera);
    for (let i = 0; i < 2; i++) { const l = new THREE.PointLight(0xffffff, 0, 16, 1.8); this.flashes.push(l); if (!look.cheap) this.scene.add(l); }
    this.setMood(first);
    this.scene.environmentIntensity = 0.62;
    const s = this.sun.shadow;
    s.camera.near = 1; s.camera.far = 190; s.bias = -0.0006; s.normalBias = 0.05; s.intensity = 0.96;
    // Ahead of the weapon, or the lamp would mostly light that.
    this.torch.position.set(0.1, -0.04, -0.95); this.torch.target.position.set(0, -0.1, -6); this.torch.visible = false; this.camera.add(this.torch, this.torch.target);
    s.camera.left = s.camera.bottom = -34; s.camera.right = s.camera.top = 34;
    addEventListener('resize', () => this.resize());
  }

  /** New sun, haze and sky. Build the level afterwards. */
  setMood(m: Mood) {
    setMood(m);
    this.renderer.toneMappingExposure = m.exposure;
    this.sun.color.copy(SUN_COLOR); this.sun.intensity = m.power;
    // Without reflections more of the sky light has to come from here.
    this.hemi.color.set(m.sky); this.hemi.groundColor.set(m.ground); this.hemi.intensity = m.hemi * (look.cheap ? 2 : 1);
    this.torch.visible = !!m.deep; this.torch.intensity = 0;
    this.sky?.dispose();
    this.sky = new Sky();
    this.scene.add(this.sky.group);
    if (!look.cheap) { this.scene.environment?.dispose(); this.scene.environment = this.sky.environment(this.renderer); }
  }

  setQuality(q: Quality) {
    this.quality = q;
    const p = this.preset = PRESETS[q];
    this.scale = 1; this.step = null; this.rest = 0;
    setSharpness(Math.min(p.anisotropy, this.renderer.capabilities.getMaxAnisotropy()));
    this.renderer.shadowMap.enabled = p.shadow > 0;
    this.sun.castShadow = p.shadow > 0;
    if (p.shadow) { this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.sun.shadow.mapSize.set(p.shadow, p.shadow); }
    this.camera.far = p.far + 200;
    this.pipeline?.dispose();
    this.pipeline = p.post ? new Pipeline(this.renderer, this.scene, this.camera, p, shared.uTime) : null;
    this.mirror?.dispose();
    this.mirror = p.mirror && !look.cheap ? new Mirror() : null;
    if (this.mirror) this.mirror.hidden = this.unmirrored;
    // Shadow state is compiled into the shaders.
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material; for (const k of Array.isArray(m) ? m : m ? [m] : []) k.needsUpdate = true; });
    this.resize();
  }

  resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    const ratio = Math.max(Math.min(devicePixelRatio || 1, this.preset.ratio), this.preset.least) * this.scale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.pipeline?.setSize(w, h, ratio);
    this.mirror?.setSize(Math.round(w * ratio), Math.round(h * ratio));
    this.camera.aspect = w / h;
    this.lens();
    this.onResize((h * ratio) / (2 * Math.tan((FOV * Math.PI) / 360)));
  }

  private lens() {
    // Keep the side view on tall windows, or the player would look through a slit.
    const base = this.camera.aspect < 1.2 ? 2 * Math.atan(Math.tan((FOV * Math.PI) / 360) * Math.min(1.2 / this.camera.aspect, 1.45)) * (180 / Math.PI) : FOV;
    this.camera.fov = base / this.zoom;
    this.camera.updateProjectionMatrix();
  }

  flash(p: THREE.Vector3Like, color: THREE.Color, power: number, decay: number, slot = 0) {
    const l = this.flashes[slot];
    l.position.copy(p as THREE.Vector3); l.color.copy(color); l.intensity = power; this.flashDecay[slot] = decay;
  }

  /** Called when even the lowest resolution is too slow, so the game can fall back one graphics level. */
  onTooSlow: () => void = () => {};
  /** Phones: the last step down, to see whether it helped; and how long to leave the resolution alone if not. */
  private step: { fps: number; scale: number } | null = null; private rest = 0;
  private windowTime = 0; private windowFrames = 0; private badWindows = 0;

  /**
   * Keeps the game playable. Every 0.7 s the frame rate is compared with 30 FPS: below it the resolution
   * drops by as much as the shortfall asks for, not by a fixed step.
   */
  adapt(frame: number) {
    if (frame > 1.5) return; // the tab was asleep
    this.windowTime += frame; this.windowFrames++;
    if (this.windowTime < 0.7) return;
    const fps = this.windowFrames / this.windowTime;
    this.rest -= this.windowTime;
    this.windowTime = this.windowFrames = 0;
    if (look.coarse && this.step) {
      // Where the processor is the brake, fewer pixels only blur the picture: take the step back.
      const s = this.step; this.step = null;
      if (fps < s.fps * 1.06) { this.scale = s.scale; this.rest = 25; this.badWindows = 0; this.resize(); return; }
    }
    const aim = look.coarse ? 45 : 34, wanted = this.limit ? Math.min(aim, this.limit * 0.85) : aim, plenty = this.limit ? Math.min(55, this.limit * 0.9) : 55;
    if (fps < wanted) {
      this.fast = 0;
      if (this.rest > 0) return;
      // One slow window may be a loading hitch; two in a row, or a very slow one, is not.
      if (++this.badWindows < 2 && fps > 12) return;
      this.badWindows = 0;
      const least = this.quality === 'low' ? (look.coarse && fps > 28 ? 0.7 : 0.34) : 0.6;
      if (this.scale > least) { this.step = { fps, scale: this.scale }; this.scale = Math.max(least, this.scale * clamp(Math.sqrt(fps / 42), 0.45, 0.93)); this.resize(); } else if (this.quality !== 'low' && fps < 34) this.onTooSlow();
    } else {
      this.badWindows = 0;
      this.fast = fps > plenty ? this.fast + 0.7 : 0;
      if (this.fast > 9 && this.scale < 1) { this.scale = Math.min(1, this.scale + 0.08); this.fast = 0; this.resize(); }
    }
  }

  /** Time the graphics card really works on one frame, in ms; 0 while unknown. */
  gpuTime = 0;
  private timer: { ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null; open: WebGLQuery | null; busy: boolean } | null = null;
  private startTimer() {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    this.timer ??= { ext: gl.getExtension('EXT_disjoint_timer_query_webgl2'), open: null, busy: false };
    const t = this.timer;
    if (!t.ext) return;
    if (t.open) {
      if (!gl.getQueryParameter(t.open, gl.QUERY_RESULT_AVAILABLE)) return;
      if (!gl.getParameter(t.ext.GPU_DISJOINT_EXT)) { const ms = (gl.getQueryParameter(t.open, gl.QUERY_RESULT) as number) / 1e6; this.gpuTime = this.gpuTime ? this.gpuTime * 0.9 + ms * 0.1 : ms; }
      gl.deleteQuery(t.open); t.open = null;
    }
    t.open = gl.createQuery();
    if (t.open) { gl.beginQuery(t.ext.TIME_ELAPSED_EXT, t.open); t.busy = true; }
  }
  private stopTimer() {
    if (!this.timer?.busy || !this.timer.ext) return;
    (this.renderer.getContext() as WebGL2RenderingContext).endQuery(this.timer.ext.TIME_ELAPSED_EXT); this.timer.busy = false;
  }
  /** Measuring costs a little, so it only runs while the counter is shown. */
  measure = false;

  render(dt: number, sky: number) {
    shared.uTime.value += dt;
    this.indoor = damp(this.indoor, 1 - sky, 3, dt);
    shared.uSky.value = lerp(1, 0.1, this.indoor);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.density = lerp(mood.density, mood.deep ?? 0.0035, this.indoor);
    fog.color.copy(FOG_COLOR).multiplyScalar(lerp(1, 0.32, this.indoor));
    this.lightning = damp(this.lightning, 0, 5, dt);
    const bolt = this.lightning > 0.02 ? this.lightning * (Math.sin(this.lightning * 40) > -0.3 ? 1 : 0.2) * (1 - this.indoor) : 0;
    this.sun.intensity = mood.power + bolt * 9; fog.color.addScalar(bolt * 0.25);
    this.flashes.forEach((l, i) => { l.intensity *= Math.exp(-this.flashDecay[i] * dt); if (l.intensity < 0.01) l.intensity = 0; });
    this.lens();
    const c = this.camera;
    c.updateMatrixWorld();
    this.sky.group.position.copy(c.getWorldPosition(new THREE.Vector3()));
    if (this.preset.shadow) {
      // The shadow box sits ahead of the player and moves in whole texels, so edges do not crawl.
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(c.getWorldQuaternion(new THREE.Quaternion()));
      const t = this.sky.group.position.clone().addScaledVector(f.setY(0).normalize(), 20).setY(0);
      const texel = 68 / this.preset.shadow, m = new THREE.Matrix4().lookAt(SUN_DIR, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), inv = m.clone().invert();
      t.applyMatrix4(inv); t.x = Math.round(t.x / texel) * texel; t.y = Math.round(t.y / texel) * texel; t.applyMatrix4(m);
      this.sun.target.position.copy(t);
      this.sun.position.copy(t).addScaledVector(SUN_DIR, 95);
    } else {
      this.sun.position.copy(this.sky.group.position).addScaledVector(SUN_DIR, 50);
      this.sun.target.position.copy(this.sky.group.position);
    }
    this.renderer.info.reset();
    if (this.measure) this.startTimer();
    // Mirror image and shadows change slowly: every second frame is enough and saves a third of the work.
    this.count++;
    this.renderer.shadowMap.autoUpdate = !(this.preset.ao || look.coarse) || this.count % 2 === 0;
    if (this.mirror && (this.count % 2 === 1 || !shared.uMirrorOn.value)) this.mirror.render(this.renderer, this.scene, this.camera);
    if (this.pipeline) {
      const u = this.pipeline.uniforms;
      const p = SUN_DIR.clone().multiplyScalar(400).add(this.sky.group.position).project(c);
      const facing = SUN_DIR.dot(new THREE.Vector3(0, 0, -1).applyQuaternion(c.getWorldQuaternion(new THREE.Quaternion())));
      (u.uSun.value as THREE.Vector3).set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, facing > 0 ? facing * facing * mood.disc * (1 - this.indoor * 0.6) * Math.max(0, 1 - Math.max(Math.abs(p.x), Math.abs(p.y)) * 0.55) : 0);
      (u.uSuit.value as THREE.Vector4).copy(this.suitView);
      u.uHurt.value = this.hurt;
      this.pipeline.render(dt);
    } else this.renderer.render(this.scene, this.camera);
    if (this.measure) this.stopTimer();
  }
}
