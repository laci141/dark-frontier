import * as THREE from 'three';
import { FOG_COLOR, FOG_SUN, NOISE_GLSL, SUN_DIR, look, mood, shared } from './look';
import { texture } from './assets';

const vec = (c: THREE.Color | THREE.Vector3) => (c instanceof THREE.Color ? [c.r, c.g, c.b] : c.toArray()).map((n) => n.toFixed(4)).join(',');

/** Sky dome, the energy column on the horizon and a ring with the photographed skyline. */
export class Sky {
  readonly group = new THREE.Group();
  /** 0 calm .. 1 the phenomenon wakes up. */
  readonly surge = { value: 0 };

  constructor() {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTime: shared.uTime, uSurge: this.surge, uPhoto: { value: texture(mood.photo.file) } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `
        varying vec3 vDir; uniform float uTime, uSurge; uniform sampler2D uPhoto; ${NOISE_GLSL}
        void main(){
          vec3 d = normalize(vDir); vec3 sun = vec3(${vec(SUN_DIR)});
          float s = max(dot(d, sun), 0.);
          vec3 c;
          // The photographed cloud spiral, wrapped once around with its column straight ahead.
          float az = atan(d.x, -d.z) + .16; az -= 6.28318 * floor((az + 3.14159) / 6.28318);
          float drift = sin(uTime * .012) * .004; float el = clamp(asin(clamp(d.y, -1., 1.)) / 1.12, .012, .995);
          vec3 p1 = textureLod(uPhoto, vec2(${mood.photo.at.toFixed(3)} + az * .27 + drift, el), 0.).rgb;
          vec3 p2 = textureLod(uPhoto, vec2(${mood.photo.at.toFixed(3)} + (az - sign(az) * 6.28318) * .27 + drift, el), 0.).rgb;
          vec3 cloud = mix(p1, p2, .5 * smoothstep(2.4, 3.14159, abs(az)));
          // Overhead a wrapped picture would be drawn together into one point, like the top of an umbrella.
          // There the same clouds are laid flat above the city instead.
          vec2 flat2 = d.xz / (max(d.y, 0.) + .25);
          vec2 bend = ${look.cheap ? 'vec2(0.)' : 'vec2(fbm(flat2 * 1.6 + 3.), fbm(flat2 * 1.6 + 21.)) - .5'};
          vec2 fp = vec2(.23, .74) + (flat2 + bend * .5) * vec2(.16, .3) + drift; fp.y = 1. - abs(1. - fp.y);
          vec3 above = textureLod(uPhoto, clamp(fp, vec2(.01, .36), vec2(.43, .995)), 0.).rgb ${look.cheap ? '' : '* (.86 + .3 * fbm(flat2 * 5. + bend * 2.))'};
          cloud = mix(cloud, above, smoothstep(.42, .78, d.y));
          float body = dot(cloud, vec3(.33)); float low = 1. - smoothstep(.0, .5, d.y);
          cloud = mix(cloud, vec3(dot(cloud, vec3(.33))), .3 * smoothstep(.2, .7, d.y));
          c = cloud * mix(vec3(1.15,1.18,1.2), vec3(1.7,1.3,.95), low * (.35 + .65 * s) * ${mood.glow.toFixed(3)}) * vec3(${mood.clouds.map((n) => n.toFixed(3)).join(',')});
          c += vec3(1.,.52,.22) * (.34 * pow(s, 5.) + .8 * pow(s, 26.)) * (.35 + 2.6 * body) * ${mood.glow.toFixed(3)};
          // The column keeps moving and brightens when the phenomenon wakes.
          float column = exp(-pow(az / (.05 + .02 * uSurge), 2.)) * smoothstep(.62, .3, d.y) * smoothstep(-.03, .02, d.y);
          float core = exp(-abs(az + (vnoise(vec2(d.y * 9. - uTime * .8, 3.)) - .5) * .02) * 70.) * smoothstep(.6, .35, d.y);
          c += vec3(${mood.column.map((n) => n.toFixed(3)).join(',')}) * (column * (.16 + .6 * uSurge) + core * (.55 + 2.2 * uSurge)) * (.75 + .25 * sin(uTime * 1.7 - d.y * 40.));
          c += vec3(1.,.74,.45) * smoothstep(.99965, .99985, dot(d, sun)) * ${(22 * mood.disc).toFixed(2)};
          vec3 haze = vec3(${vec(FOG_COLOR)}) + vec3(${vec(FOG_SUN)}) * (.16 * s * s + 0.55 * pow(s, 12.));
          c = mix(haze, c, smoothstep(-.02, ${mood.rise.toFixed(2)}, d.y));
          ${mood.rise > 0.3 ? `c += vec3(${mood.column.map((n) => n.toFixed(3)).join(',')}) * (column * (.55 + .5 * uSurge) + core * .9);` : ''}
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    // Last of the solid things: whatever the buildings cover costs nothing.
    dome.renderOrder = 10;
    dome.frustumCulled = false;
    this.group.add(dome, this.ring());
  }

  private ring() {
    const { file, turns, row } = mood.ring, radius = 640, map = texture(file);
    const picture = map.image as { width: number; height: number };
    const tall = ((Math.PI * 2 * radius) / turns) * (picture.height / picture.width);
    const g = new THREE.CylinderGeometry(radius, radius, tall, 72, 1, true);
    // `row` of the full-size picture lies on the horizon.
    g.translate(0, tall * (row / picture.height - 0.5), 0);
    const ring = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false,
      uniforms: { uMap: { value: map }, uTurns: { value: turns } },
      vertexShader: 'varying vec2 vUv; varying vec3 vDir; void main(){ vUv = uv; vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `
        uniform sampler2D uMap; uniform float uTurns; varying vec2 vUv; varying vec3 vDir;
        void main(){
          vec4 t = texture2D(uMap, vec2(1. - vUv.x * uTurns, vUv.y)); if (t.a < .02) discard;
          vec3 d = normalize(vDir); float s = max(dot(d, vec3(${vec(SUN_DIR)})), 0.);
          vec3 haze = vec3(${vec(FOG_COLOR)}) + vec3(${vec(FOG_SUN)}) * (.16 * s * s + 0.55 * pow(s, 12.));
          float near = 1. - smoothstep(.05, .5, max(t.r, max(t.g, t.b)));
          gl_FragColor = vec4(mix(t.rgb * vec3(${mood.ringTint.map((n) => n.toFixed(3)).join(',')}), haze, (.52 + .3 * smoothstep(-.12, .03, d.y) - .18 * near) * ${(mood.ring.haze ?? 1).toFixed(2)}), t.a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    ring.renderOrder = -9;
    ring.frustumCulled = false;
    return ring;
  }

  /** Soft reflections and sky light for every material. */
  environment(renderer: THREE.WebGLRenderer) {
    const scene = new THREE.Scene();
    const parent = this.group.parent;
    scene.add(this.group);
    const old = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = pmrem.fromScene(scene, 0.01, 1, 1000);
    pmrem.dispose();
    renderer.toneMapping = old;
    parent?.add(this.group);
    return target.texture;
  }

  dispose() { this.group.removeFromParent(); this.group.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); }
}
