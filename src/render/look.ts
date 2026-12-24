// The mood in one place. Each mission has its own sun, haze and sky; the values below are the live ones.
import * as THREE from 'three';

export interface Mood {
  name: string; sunDir: [number, number, number]; sun: [number, number, number]; power: number;
  fog: [number, number, number]; fogSun: [number, number, number]; density: number;
  sky: number; ground: number; hemi: number; exposure: number;
  /** Tint of the photographed clouds, strength of the glow around the sun and of its disc. */
  /** Cloud picture and where across it the energy column stands. */
  photo: { file: string; at: number };
  clouds: [number, number, number]; glow: number; disc: number;
  /** Colour of the energy column; how much of the ground is moss; where the paved road ends. */
  column: [number, number, number]; moss: number; road: number;
  /** Height (sine of the angle) up to which the haze covers the sky. */
  rise: number;
  ring: { file: string; turns: number; row: number; /** Share of the usual haze in front of it. */ haze?: number }; ringTint: [number, number, number];
  /** Share of the ground under water, and rain in the air. */
  wet: number; rain: boolean;
  /** Below ground: thicker air inside, and the suit lamp works. */
  deep?: number;
}
export const MOODS = {
  dusk: { name: 'dusk', sunDir: [0.3, 0.27, -0.88], sun: [1, 0.7, 0.42], power: 5.2, fog: [0.3, 0.355, 0.385], fogSun: [1.15, 0.72, 0.38], density: 0.0088, sky: 0x9fb6c4, ground: 0x4a4438, hemi: 1.25, exposure: 1.02,
    photo: { file: 'sky', at: 0.559 }, clouds: [1, 1, 1], glow: 1, disc: 1, column: [0.2, 0.8, 0.95], moss: 0, road: -101, rise: 0.2, ring: { file: 'skyline', turns: 3, row: 142 }, ringTint: [0.62, 0.6, 0.58], wet: 0, rain: false },
  storm: { name: 'storm', sunDir: [-0.42, 0.5, -0.62], sun: [0.5, 0.68, 1], power: 1.15, fog: [0.052, 0.074, 0.1], fogSun: [0.06, 0.1, 0.16], density: 0.0125, sky: 0x6f8aa8, ground: 0x23282c, hemi: 0.62, exposure: 1.2,
    photo: { file: 'storm', at: 0.671 }, clouds: [0.5, 0.56, 0.66], glow: 0.05, disc: 0, column: [0.2, 0.8, 0.95], moss: 0, road: -101, rise: 0.2, ring: { file: 'range', turns: 3, row: 122 }, ringTint: [0.1, 0.14, 0.19], wet: 0.13, rain: true },
  mist: { name: 'mist', sunDir: [0.5, 0.34, -0.62], sun: [1, 0.86, 0.58], power: 3.6, fog: [0.36, 0.44, 0.38], fogSun: [0.52, 0.46, 0.27], density: 0.0135, sky: 0xb4c8ba, ground: 0x4c573c, hemi: 1.6, exposure: 1.02,
    photo: { file: 'dawn', at: 0.7 }, clouds: [0.92, 0.98, 0.9], glow: 0.62, disc: 0.4, column: [0.2, 0.95, 0.42], moss: 0.2, road: -40, rise: 0.34, ring: { file: 'jungle', turns: 4, row: 330 }, ringTint: [0.78, 0.86, 0.74], wet: 0.05, rain: false },
  deep: { name: 'deep', sunDir: [0.2, 0.9, -0.3], sun: [0.6, 0.6, 0.8], power: 0, fog: [0.07, 0.062, 0.1], fogSun: [0, 0, 0], density: 0.02, sky: 0x8a86a8, ground: 0x2a2730, hemi: 0.8, exposure: 1.25,
    photo: { file: 'storm', at: 0.671 }, clouds: [0.12, 0.12, 0.18], glow: 0, disc: 0, column: [0.4, 0.2, 0.9], moss: 0, road: -101, rise: 0.2, ring: { file: 'range', turns: 3, row: 122 }, ringTint: [0.02, 0.02, 0.03], wet: 0, rain: false, deep: 0.0145 },
  dawn: { name: 'dawn', sunDir: [0.3, 0.2, -0.9], sun: [1, 0.76, 0.5], power: 3.7, fog: [0.44, 0.37, 0.42], fogSun: [1.15, 0.6, 0.22], density: 0.0052, sky: 0xb4bcd2, ground: 0x6a5a4c, hemi: 1.4, exposure: 1.02,
    photo: { file: 'sunrise', at: 0.636 }, clouds: [0.95, 0.95, 1], glow: 0.3, disc: 0.55, column: [1, 0.72, 0.3], moss: 0, road: -101, rise: 0.07, ring: { file: 'skyrise', turns: 5, row: 578, haze: 0.5 }, ringTint: [1, 0.96, 0.94], wet: 0, rain: false },
} satisfies Record<string, Mood>;

export const SUN_DIR = new THREE.Vector3();
export const SUN_COLOR = new THREE.Color();
export const FOG_COLOR = new THREE.Color();
export const FOG_SUN = new THREE.Color();
export let mood: Mood = MOODS.dusk;

/** Must run before the level is built: the values are compiled into the shaders. */
export function setMood(m: Mood) {
  mood = m;
  SUN_DIR.set(...m.sunDir).normalize(); SUN_COLOR.setRGB(...m.sun); FOG_COLOR.setRGB(...m.fog); FOG_SUN.setRGB(...m.fogSun);
  installFog();
}
export const CYAN = new THREE.Color(0.25, 0.9, 1);
export const GREEN = new THREE.Color(0.3, 1, 0.45);
export const VIOLET = new THREE.Color(0.62, 0.36, 1);
export const GOLD = new THREE.Color(1, 0.72, 0.26);
export const ORANGE = new THREE.Color(1, 0.42, 0.1);

const v3 = (c: THREE.Color | THREE.Vector3) => (c instanceof THREE.Color ? [c.r, c.g, c.b] : c.toArray()).map((n) => n.toFixed(4)).join(',');

/** Fog that glows towards the sun and thins out with height. */
function installFog() {
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogView;\n#endif';
  THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogView = mvPosition.xyz;\n#endif';
  THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
    uniform vec3 fogColor; varying vec3 vFogView; uniform float fogDensity;
    vec3 fogTint(vec3 dir){ float s = max(dot(dir, vec3(${v3(SUN_DIR)})), 0.); return fogColor + vec3(${v3(FOG_SUN)}) * (.16 * s * s + 0.55 * pow(s, 12.)) * smoothstep(0., .006, fogDensity); }
  #endif`;
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
    float fogDist = length(vFogView);
    vec3 fogDir = (vFogView / max(fogDist, 1e-4)) * mat3(viewMatrix);
    float fogTop = max(cameraPosition.y + fogDir.y * fogDist, 0.);
    float fogThin = mix(1., .42, smoothstep(4., 70., .5 * (fogTop + cameraPosition.y)));
    float fogK = fogDensity * fogDist * fogThin;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogTint(fogDir), 1. - exp(-fogK * fogK - fogK * .22));
  #endif`;
}

export const NOISE_GLSL = /* glsl */ `
  float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(hash12(i), hash12(i+vec2(1,0)), f.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ return vnoise(p) * .55 + vnoise(p * 2.1 + 7.) * .3 + vnoise(p * 4.3 + 3.) * .15; }`;

/** Values every shader may follow; updated once per frame. */
export const shared = {
  uTime: { value: 0 },
  /** 1 under the open sky, less indoors: scales sky light on things that move. */
  uSky: { value: 1 },
  /** Light from nearby lamps, for things that move. */
  uLamp: { value: new THREE.Color(0, 0, 0) },
  /** 1 while the sun reaches the player's weapon. */
  uSunny: { value: 1 },
  /** Scanner sweep: radius in metres, strength. */
  uScan: { value: new THREE.Vector4(0, 0, 0, 0) },
  uScanPower: { value: 0 },
  /** The world mirrored at ground level, for wet surfaces. */
  uMirror: { value: null as THREE.Texture | null }, uMirrorMatrix: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 },
  /** 0 emergency lighting .. 1 main power, for buildings with two sets of lamps. */
  uPower: { value: 1 },
};

type Shader = THREE.WebGLProgramParametersWithUniforms;

/** Set once before anything is built. Simple shading costs about a third per pixel. */
export const look = { cheap: false, /** phones: larger pieces of map, so fewer drawing commands */ coarse: false, /** level with emergency and main lamps */ twin: false };
export type Surface = THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;
export function surface(o: THREE.MeshStandardMaterialParameters): Surface {
  if (!look.cheap) return new THREE.MeshStandardMaterial(o);
  const { roughness, metalness, roughnessMap: _r, metalnessMap: _m, normalMap: _n, normalScale: _s, envMapIntensity: _e, ...rest } = o;
  void roughness;
  const m = new THREE.MeshLambertMaterial(rest);
  // Metal without reflections would look like chalk.
  if (metalness && metalness > 0.4) m.color.multiplyScalar(0.8);
  return m;
}

const SCAN_GLSL = `
  if (uScanPower > .001) {
    float sd = distance(vWorld, uScan.xyz); float ring = exp(-pow((sd - uScan.w) * .9, 2.));
    float lines = smoothstep(.93, 1., sin(vWorld.y * 14.) * .5 + .5) * step(sd, uScan.w) * exp(-sd * .035);
    totalEmissiveRadiance += vec3(.2, .85, 1.) * (ring * .9 + lines * .1) * uScanPower;
  }`;

/**
 * Mirror image on level ground. `wet` is a GLSL expression 0..1. Goes at the end of the lighting.
 */
export const mirrorGlsl = (wet: string) => look.cheap ? '' : `
  if (uMirrorOn > .5) {
    float mWet = ${wet};
    if (mWet > .01) {
      vec4 mp = uMirrorMatrix * vec4(vWorld, 1.); vec3 mn = (vec4(normal, 0.) * viewMatrix).xyz;
      vec3 seen = texture2D(uMirror, mp.xy / mp.w + mn.xz * .035).rgb;
      float graze = 1. - max(dot(normal, normalize(vViewPosition)), 0.); float fr = .05 + .95 * pow(graze, 4.);
      reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, min(seen, vec3(12.)) * fr, mWet);
    }
  }`;

/** Static geometry: lamp light and sky visibility are baked per vertex into `aLight`. */
export function baked<T extends Surface>(m: T, extra?: (s: Shader) => void): T {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uScan: shared.uScan, uScanPower: shared.uScanPower, uTime: shared.uTime, uMirror: shared.uMirror, uMirrorMatrix: shared.uMirrorMatrix, uMirrorOn: shared.uMirrorOn, uPower: shared.uPower });
    const twin = look.twin;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aLight; ${twin ? 'attribute vec3 aMain; uniform float uPower;' : ''} varying vec4 vLight; varying vec3 vWorld;`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>\n vLight = aLight; ${twin ? 'vLight.rgb = aLight.rgb * (1. - uPower * .8) + aMain * uPower;' : ''} vWorld = (modelMatrix * vec4(transformed, 1.)).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vLight; varying vec3 vWorld; uniform vec4 uScan; uniform float uScanPower, uTime, uMirrorOn; uniform sampler2D uMirror; uniform mat4 uMirrorMatrix;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vLight.rgb;${SCAN_GLSL}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse *= vLight.a; reflectedLight.indirectSpecular *= vLight.a * vLight.a;
        ${mood.deep ? '// No sun below ground, and the suit lamp must not be dimmed.' : 'reflectedLight.directDiffuse *= smoothstep(0., .5, vLight.a + SHADED); reflectedLight.directSpecular *= smoothstep(0., .5, vLight.a + SHADED);'}
        // after light`)
      .replace('#include <common>', '#include <common>\n#ifdef USE_SHADOWMAP\n#define SHADED .5\n#else\n#define SHADED 0.\n#endif');
    extra?.(s);
  };
  m.customProgramCacheKey = () => `baked-${mood.name}-${look.cheap}-${look.twin}-${extra?.name ?? ''}`;
  return m;
}

/** Things that move: enemies, props, the weapon. */
export function moving<T extends Surface>(m: T, viewModel = false, extra?: (s: Shader) => void): T {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uSky: shared.uSky, uLamp: shared.uLamp, uSunny: shared.uSunny, uTime: shared.uTime });
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSky, uSunny, uTime; uniform vec3 uLamp;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uLamp;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse *= uSky; reflectedLight.indirectSpecular *= uSky;
        ${viewModel ? 'reflectedLight.directDiffuse *= mix(.12, 1., uSunny); reflectedLight.directSpecular *= mix(.05, 1., uSunny);' : ''}`);
    // The weapon is squeezed into the front of the depth range, so it never cuts into a wall.
    if (viewModel) s.vertexShader = s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n gl_Position.z = gl_Position.z * .08 - gl_Position.w * .92;');
    extra?.(s);
  };
  m.customProgramCacheKey = () => `moving-${mood.name}-${look.cheap}-${viewModel}-${extra?.name ?? ''}`;
  return m;
}
