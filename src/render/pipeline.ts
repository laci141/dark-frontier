// Scene to screen for Medium and High: the scene, multisampled, into one floating-point image; a clean
// copy without broken pixels (one NaN would be smeared across half the screen by the bloom); bloom at
// half resolution; then grade, sun shafts, suit effects and tone mapping in a single pass.
import * as THREE from 'three';
import type { Preset } from '../core/device';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const VERTEX = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

const CLEAN = `
  uniform sampler2D uImage, uShade; uniform float uAo; varying vec2 vUv;
  bool broken(vec3 c){ return any(equal(floatBitsToUint(c) & uvec3(0x7f800000u), uvec3(0x7f800000u))); }
  void main(){
    vec3 c = texture2D(uImage, vUv).rgb;
    if (broken(c)) {
      ivec2 at = ivec2(gl_FragCoord.xy); ivec2 last = textureSize(uImage, 0) - 1;
      c = texelFetch(uImage, clamp(at + ivec2(2, 0), ivec2(0), last), 0).rgb;
      if (broken(c)) c = vec3(0.);
    }
    if (uAo > .5) c *= mix(texture2D(uShade, vUv).r, 1., smoothstep(.8, 2.6, max(c.r, max(c.g, c.b))));
    gl_FragColor = vec4(clamp(c, 0., 48.), 1.);
  }`;

// Shade in corners and under things, from the depth picture at half size.
const SHADE = `
  uniform sampler2D uDepth; uniform mat4 uInverse; uniform vec2 uSize; uniform float uFov; varying vec2 vUv;
  vec3 at(vec2 uv){ vec4 p = uInverse * vec4(vec3(uv, texture2D(uDepth, uv).r) * 2. - 1., 1.); return p.xyz / p.w; }
  float hash(vec2 p){ return fract(52.9829 * fract(dot(p, vec2(.06711, .00584)))); }
  void main(){
    float raw = texture2D(uDepth, vUv).r;
    // The weapon lives in the first hundredths of the depth range; sky at the far end.
    if (raw < .081 || raw > .99999) { gl_FragColor = vec4(1.); return; }
    vec3 p = at(vUv); vec2 e = 1. / uSize;
    vec3 dx1 = at(vUv + vec2(e.x, 0.)) - p, dx2 = p - at(vUv - vec2(e.x, 0.)), dy1 = at(vUv + vec2(0., e.y)) - p, dy2 = p - at(vUv - vec2(0., e.y));
    vec3 n = normalize(cross(abs(dx1.z) < abs(dx2.z) ? dx1 : dx2, abs(dy1.z) < abs(dy2.z) ? dy1 : dy2));
    float reach = .75, size = clamp(reach * uFov / -p.z, .004, .16), turn = hash(gl_FragCoord.xy) * 6.2832, sum = 0.;
    for (int i = 0; i < 14; i++) {
      float k = (float(i) + .5) / 14., a = turn + float(i) * 2.39996; vec2 o = vec2(cos(a), sin(a)) * k * size; o.x *= uSize.y / uSize.x;
      if (texture2D(uDepth, vUv + o).r < .081) continue;
      vec3 d = at(vUv + o) - p; float l = length(d);
      sum += max(dot(n, d / max(l, 1e-4)) - .09, 0.) * smoothstep(reach * 1.6, reach * .3, l);
    }
    float ao = clamp(1. - sum / 14. * 2.5, 0., 1.);
    gl_FragColor = vec4(mix(ao, 1., smoothstep(25., 60., -p.z)), clamp(-p.z / 60., 0., 1.), 0., 1.);
  }`;
const SMOOTH = `
  uniform sampler2D uImage; uniform vec2 uSize; varying vec2 vUv;
  void main(){ vec2 c = texture2D(uImage, vUv).rg; float s = 0., w = 0.;
    for (int y = -2; y <= 1; y++) for (int x = -2; x <= 1; x++) { vec2 t = texture2D(uImage, vUv + (vec2(x, y) + .5) / uSize).rg; float k = 1. / (1. + abs(t.g - c.g) * 700.); s += t.r * k; w += k; }
    gl_FragColor = vec4(s / w, c.g, 0., 1.); }`;

const GRADE = `
  uniform sampler2D tDiffuse; uniform vec3 uSun, uSunColor; uniform vec4 uSuit; uniform float uAspect, uTime, uHurt; varying vec2 vUv;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main(){
    vec2 uv = vUv, m = vUv - .5; float jitter = hash(gl_FragCoord.xy); float rim = smoothstep(.25, .85, length(m * vec2(1.15, 1.)));
    // Camouflage bends the light at the rim of the visor.
    uv += m * uSuit.y * rim * (.012 * sin(length(m) * 60. - uTime * 5.) - .02);
    vec3 c = texture2D(tDiffuse, uv).rgb;
    float split = uHurt * .012 + uSuit.y * .004 * rim;
    if (split > .0004) { c.r = texture2D(tDiffuse, uv + m * split).r; c.b = texture2D(tDiffuse, uv - m * split).b; }
    if (uSun.z > .001) {
      vec2 to = uSun.xy - uv; float shaft = 0.;
      for (int i = 0; i < SHAFTS; i++) { vec3 t = texture2D(tDiffuse, uv + to * (float(i) + jitter) / float(SHAFTS) * .9).rgb; shaft += smoothstep(.9, 3., dot(t, vec3(.33))) * (1. - float(i) / float(SHAFTS + 2)); }
      c += uSunColor * shaft / float(SHAFTS) * exp(-length(to * vec2(uAspect, 1.)) * 1.5) * uSun.z * 1.1;
    }
    float l = dot(c, vec3(.2126, .7152, .0722));
    c *= mix(vec3(.88, .98, 1.1), vec3(1.06, 1., .93), smoothstep(.02, .6, l));
    c = mix(vec3(l), c, 1.08 - uSuit.y * .45 - uHurt * .25);
    c = pow(max(c, 0.) / .18, vec3(1.07)) * .18;
    c += vec3(.1, .55, .75) * uSuit.x * rim * .1;                                      // scanner
    c += vec3(.15, .6, .9) * uSuit.z * (rim * .3 + .5 * smoothstep(.9, 1., sin(m.y * 160.) * .5 + .5) * rim * .12); // shield
    c = mix(c, vec3(.75, .07, .03) * (.25 + l), uHurt * rim * .75);
    c *= 1. - .34 * smoothstep(.35, 1.1, length(m * vec2(1.25, 1.1)) * 1.35);
    c *= uSuit.w;
    gl_FragColor = vec4(max(c, 0.), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb += (jitter - .5) / 255.;
  }`;

export class Pipeline {
  private sceneTarget: THREE.WebGLRenderTarget;
  private image: THREE.WebGLRenderTarget;
  private clean: FullScreenQuad;
  private bloom: UnrealBloomPass;
  private final: FullScreenQuad;
  private shade: { raw: THREE.WebGLRenderTarget; soft: THREE.WebGLRenderTarget; draw: FullScreenQuad; smooth: FullScreenQuad } | null = null;
  readonly uniforms: Record<string, THREE.IUniform>;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, { samples, ao, shafts }: Preset, time: THREE.IUniform) {
    const target = (o: THREE.RenderTargetOptions) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, ...o });
    this.sceneTarget = target({ samples });
    if (ao) this.sceneTarget.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.image = target({ depthBuffer: false });
    const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, defines: { SHAFTS: shafts }, depthTest: false, depthWrite: false });
    this.clean = new FullScreenQuad(pass(CLEAN, { uImage: { value: this.sceneTarget.texture }, uShade: { value: null }, uAo: { value: ao ? 1 : 0 } }));
    if (ao) {
      const t = () => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
      this.shade = { raw: t(), soft: t(), draw: new FullScreenQuad(pass(SHADE, { uDepth: { value: this.sceneTarget.depthTexture }, uInverse: { value: camera.projectionMatrixInverse }, uSize: { value: new THREE.Vector2() }, uFov: { value: 1 } })), smooth: new FullScreenQuad(pass(SMOOTH, { uImage: { value: null }, uSize: { value: new THREE.Vector2() } })) };
      (this.shade.smooth.material as THREE.ShaderMaterial).uniforms.uImage.value = this.shade.raw.texture;
      (this.clean.material as THREE.ShaderMaterial).uniforms.uShade.value = this.shade.soft.texture;
    }
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.6, 1);
    this.uniforms = {
      tDiffuse: { value: this.image.texture }, uSun: { value: new THREE.Vector3() }, uSunColor: { value: new THREE.Color(1, 0.62, 0.32) },
      uSuit: { value: new THREE.Vector4(0, 0, 0, 1) }, uAspect: { value: 1 }, uTime: time, uHurt: { value: 0 },
    };
    this.final = new FullScreenQuad(pass(GRADE, this.uniforms));
  }

  setSize(width: number, height: number, ratio: number) {
    const w = Math.max(2, Math.round(width * ratio)), h = Math.max(2, Math.round(height * ratio));
    this.sceneTarget.setSize(w, h);
    this.image.setSize(w, h);
    this.bloom.setSize(w / 2, h / 2);
    this.uniforms.uAspect.value = w / h;
    if (this.shade) {
      const a = w >> 1, b = h >> 1;
      for (const t of [this.shade.raw, this.shade.soft]) t.setSize(a, b);
      for (const q of [this.shade.draw, this.shade.smooth]) (q.material as THREE.ShaderMaterial).uniforms.uSize.value.set(a, b);
    }
  }

  render(dt: number) {
    const r = this.renderer;
    r.setRenderTarget(this.sceneTarget);
    r.render(this.scene, this.camera);
    if (this.shade) {
      (this.shade.draw.material as THREE.ShaderMaterial).uniforms.uFov.value = 0.5 / Math.tan((this.camera.fov * Math.PI) / 360);
      r.setRenderTarget(this.shade.raw); this.shade.draw.render(r);
      r.setRenderTarget(this.shade.soft); this.shade.smooth.render(r);
    }
    r.setRenderTarget(this.image);
    this.clean.render(r);
    this.bloom.render(r, null as unknown as THREE.WebGLRenderTarget, this.image, dt, false);
    r.setRenderTarget(null);
    this.final.render(r);
  }

  dispose() {
    this.sceneTarget.depthTexture?.dispose();
    for (const t of [this.sceneTarget, this.image, this.bloom, ...(this.shade ? [this.shade.raw, this.shade.soft] : [])]) t.dispose();
    for (const q of [this.clean, this.final, ...(this.shade ? [this.shade.draw, this.shade.smooth] : [])]) { (q.material as THREE.Material).dispose(); q.dispose(); }
  }
}
