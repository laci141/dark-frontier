import * as THREE from 'three';
import { FOG_COLOR, SUN_COLOR, SUN_DIR, shared } from './look';

interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; age: number; size: number; grow: number; drag: number; fall: number; r: number; g: number; b: number; a: number }

const FRAG_GLOW = 'varying vec4 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.; float k = max(0., 1. - d); gl_FragColor = vec4(vC.rgb * vC.a * (k * k + pow(k, 8.) * 2.), 1.);';
const FRAG_SMOKE = 'varying vec4 vC; void main(){ vec2 p = gl_PointCoord - .5; float d = length(p) * 2.; float k = smoothstep(1., .1, d); gl_FragColor = vec4(vC.rgb * (1.1 - p.y * .7), vC.a * k);';

class Layer {
  readonly points: THREE.Points;
  private list: P[] = [];
  private pos: Float32Array; private col: Float32Array; private size: Float32Array;
  constructor(private max: number, glow: boolean) {
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uScale: { value: 500 } },
      vertexShader: `attribute vec4 aColor; attribute float aSize; uniform float uScale; varying vec4 vC;
        void main(){ vC = aColor; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = min(aSize * uScale / max(-p.z, .05), 420.); }`,
      fragmentShader: `${glow ? FRAG_GLOW : FRAG_SMOKE}\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = glow ? 6 : 5;
  }
  add(p: P) { if (this.list.length >= this.max) this.list.shift(); this.list.push(p); }
  clear() { this.list.length = 0; }
  update(dt: number) {
    let n = 0;
    for (const p of this.list) {
      p.age += dt;
      if (p.age >= p.life) continue;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy = p.vy * k - p.fall * dt; p.vz *= k;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.03 && p.fall > 0) { p.y = 0.03; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; }
      p.size += p.grow * dt;
      const t = p.age / p.life, fade = Math.min(1, t * 12) * (1 - t);
      this.pos.set([p.x, p.y, p.z], n * 3); this.col.set([p.r, p.g, p.b, p.a * fade], n * 4); this.size[n] = p.size;
      this.list[n++] = p;
    }
    this.list.length = n;
    const g = this.points.geometry;
    g.setDrawRange(0, n);
    for (const a of ['position', 'aColor', 'aSize']) (g.attributes[a] as THREE.BufferAttribute).needsUpdate = true;
    this.points.visible = n > 0;
  }
}

const spread = (n: number) => (Math.random() - 0.5) * 2 * n;

export class Particles {
  readonly group = new THREE.Group();
  private glow: Layer; private smoke: Layer;
  private motes: THREE.Points;
  /** Falling streaks around the camera; hidden under a roof by the caller. */
  readonly rain: THREE.LineSegments;
  constructor(private share: number) {
    this.glow = new Layer(Math.round(420 * share), true);
    this.smoke = new Layer(Math.round(150 * share), false);
    this.motes = this.makeMotes(Math.round(420 * share));
    this.rain = this.makeRain(Math.round(1500 * share));
    this.rain.visible = false;
    this.group.add(this.smoke.points, this.glow.points, this.motes, this.rain);
  }
  /** Pixels per metre at one metre distance. */
  setScale(v: number) { for (const p of [this.glow.points, this.smoke.points, this.motes]) (p.material as THREE.ShaderMaterial).uniforms.uScale.value = v; }
  set airVisible(v: boolean) { this.motes.visible = v; }
  clear() { this.glow.clear(); this.smoke.clear(); }

  private count(n: number) { return Math.max(1, Math.round(n * this.share)); }

  sparks(p: THREE.Vector3Like, n: THREE.Vector3Like, color: THREE.Color, amount = 10, speed = 5) {
    for (let i = 0; i < this.count(amount); i++) {
      const v = speed * (0.4 + Math.random() * 0.9);
      this.glow.add({ x: p.x, y: p.y, z: p.z, vx: (n.x + spread(0.8)) * v, vy: (n.y + spread(0.8)) * v + 1, vz: (n.z + spread(0.8)) * v, life: 0.25 + Math.random() * 0.45, age: 0, size: 0.05 + Math.random() * 0.06, grow: -0.05, drag: 1.5, fall: 11, r: color.r * 5, g: color.g * 5, b: color.b * 5, a: 1 });
    }
  }
  flash(p: THREE.Vector3Like, color: THREE.Color, size: number, life = 0.09, power = 3) {
    this.glow.add({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, life, age: life * 0.08, size, grow: size * 2, drag: 0, fall: 0, r: color.r * power, g: color.g * power, b: color.b * power, a: 1 });
  }
  puff(p: THREE.Vector3Like, amount = 4, size = 0.35, shade = 0.32, rise = 0.6) {
    for (let i = 0; i < this.count(amount); i++) {
      const s = shade * (0.8 + Math.random() * 0.4);
      this.smoke.add({ x: p.x + spread(size * 0.4), y: p.y + spread(size * 0.3), z: p.z + spread(size * 0.4), vx: spread(0.7), vy: rise * (0.6 + Math.random()), vz: spread(0.7), life: 0.8 + Math.random() * 1.1, age: 0, size: size * (0.7 + Math.random() * 0.7), grow: size * 1.4, drag: 1.4, fall: 0, r: s, g: s, b: s * 1.04, a: 0.42 });
    }
  }
  burst(p: THREE.Vector3Like, color: THREE.Color, size = 1) {
    this.flash(p, color, 3.4 * size, 0.22, 2.6);
    this.flash(p, new THREE.Color(1, 0.8, 0.5), 1.6 * size, 0.3, 4);
    this.sparks(p, { x: 0, y: 0.5, z: 0 }, color, 34 * size, 7);
    this.puff(p, 9 * size, 0.9 * size, 0.14, 1);
  }

  /** Dust in the air: a box of points that wraps around the camera and lights up against the sun. */
  private makeMotes(n: number) {
    const a = new Float32Array(n * 3);
    for (let i = 0; i < a.length; i++) a[i] = Math.random();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const p = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uScale: { value: 500 }, uTime: shared.uTime, uSky: shared.uSky, uSunDir: { value: SUN_DIR }, uSunC: { value: SUN_COLOR }, uFogC: { value: FOG_COLOR } },
      vertexShader: `uniform float uScale, uTime; varying float vA; varying vec3 vD;
        void main(){ vec3 box = vec3(26., 12., 26.); vec3 q = position * box + vec3(uTime * .5, -uTime * .12, uTime * .22) + vec3(sin(uTime * .6 + position.y * 40.), sin(uTime * .4 + position.x * 50.), cos(uTime * .5 + position.z * 30.)) * .3;
          q = mod(q - cameraPosition, box) - box * .5; vD = normalize(q); vA = smoothstep(13., 6., length(q)) * smoothstep(.6, 2., length(q));
          vec4 v = viewMatrix * vec4(q + cameraPosition, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp((.016 + .02 * fract(position.x * 91.)) * uScale / max(-v.z, .1), 1., 7.); }`,
      fragmentShader: `uniform float uSky; uniform vec3 uSunDir, uSunC, uFogC; varying float vA; varying vec3 vD; void main(){ float s = max(dot(vD, uSunDir), 0.); float k = max(0., 1. - length(gl_PointCoord - .5) * 2.);
        gl_FragColor = vec4((uSunC * (.08 + 1.3 * pow(s, 6.)) * uSky + uFogC * .2) * vA * k, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }));
    p.frustumCulled = false;
    p.renderOrder = 4;
    return p;
  }

  private makeRain(n: number) {
    const a = new Float32Array(n * 6), end = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const p = [Math.random(), Math.random(), Math.random()]; a.set([...p, ...p], i * 6); end[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: shared.uTime, uRoof: { value: new THREE.Vector4(1e5, 1e5, 1e5, 1e5) }, uRoof2: { value: new THREE.Vector4(1e5, 1e5, 1e5, 1e5) } },
      vertexShader: `attribute float aEnd; uniform float uTime; varying float vA; varying vec3 vP;
        void main(){ vec3 box = vec3(24., 15., 24.); vec3 q = position * box; q.y -= uTime * (17. + 5. * fract(position.x * 77.)); q.x += uTime * 1.8;
          q = mod(q - cameraPosition, box) - box * .5; q.y += aEnd * .55; q.x -= aEnd * .05; vA = smoothstep(12., 5., length(q.xz)) * (1. - aEnd * .8); vP = q + cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      fragmentShader: `uniform vec4 uRoof, uRoof2; varying float vA; varying vec3 vP;
        bool under(vec4 r){ return vP.x > r.x && vP.x < r.z && vP.z > r.y && vP.z < r.w; }
        void main(){ if (vP.y < 0. || under(uRoof) || under(uRoof2)) discard; gl_FragColor = vec4(vec3(.42, .52, .62), vA * .3); }`,
    }));
    m.frustumCulled = false; m.renderOrder = 4;
    return m;
  }
  /** Rectangles x0, z0, x1, z1 where no rain falls. */
  setRain(on: boolean, roofs: Array<[number, number, number, number]> = []) {
    this.rain.visible = on;
    const u = (this.rain.material as THREE.ShaderMaterial).uniforms;
    u.uRoof.value.set(...(roofs[0] ?? [1e5, 1e5, 1e5, 1e5])); u.uRoof2.value.set(...(roofs[1] ?? [1e5, 1e5, 1e5, 1e5]));
  }

  update(dt: number) { this.glow.update(dt); this.smoke.update(dt); }
}
