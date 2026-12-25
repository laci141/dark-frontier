// Paint and glowing stripes of the ordinary machines. Both are worked out in the shader: no extra pictures, no extra drawing commands.
import * as THREE from 'three';
import { hasTexture, texture, type ModelName } from './assets';
import { look, moving, surface, type Surface } from './look';

/** One colour for each kind of danger: graphite = flies or repairs, pearl = carries a shield or stands guard, red = runs at you. */
export const PAINTS = { red: new THREE.Color(0.62, 0.02, 0.025), pearl: new THREE.Color(0.8, 0.77, 0.72), graphite: new THREE.Color(0.1, 0.125, 0.16) };
export const PAINT_OF: Partial<Record<ModelName, keyof typeof PAINTS>> = { drone: 'graphite', crawler: 'graphite', halo: 'graphite', guard: 'pearl', turret: 'pearl', paladin: 'pearl', scout: 'red', stalker: 'red', mite: 'red', welder: 'red' };
/** Stripes: it knows nothing, it has noticed something, it attacks. */
export const CALM = new THREE.Color(0.06, 1, 0.16), WARY = new THREE.Color(0.03, 0.42, 1), ANGRY = new THREE.Color(1, 0.06, 0.04);

export interface Painted { material: Surface; paint: { value: THREE.Color }; line: { value: THREE.Color } }

export function paintedMaterial(model: ModelName): Painted {
  const paint = { value: PAINTS[PAINT_OF[model] ?? 'graphite'].clone() }, line = { value: CALM.clone() };
  const sheet = { map: texture(model), normalMap: hasTexture(`${model}-n`) ? texture(`${model}-n`) : null, emissiveMap: texture(`${model}-e`), emissive: 0xffffff, emissiveIntensity: 3.2, roughness: 0.4, metalness: 0.45 };
  // Clear coat like on a car; phones get a bright rim instead.
  const base = look.cheap ? surface(sheet) : new THREE.MeshPhysicalMaterial({ ...sheet, clearcoat: 1, clearcoatRoughness: 0.12 });
  const material = moving(base as Surface, false, function painted(s) {
    s.uniforms.uPaint = paint; s.uniforms.uLine = line;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aStripe; varying vec3 vStripe;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n vStripe = vec3(aStripe, normal.x);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uPaint, uLine; varying vec3 vStripe;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float light = dot(diffuseColor.rgb, vec3(.3, .59, .11));
        // Only the plates are painted; joints, cables and gaps stay dark.
        float plate = smoothstep(.035, .16, light);
        diffuseColor.rgb = mix(diffuseColor.rgb, uPaint * (.45 + light * 2.2), plate * .88);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float away = vStripe.y < 0. ? 1. : abs(abs(vStripe.x) - vStripe.y), wide = max(.0065, fwidth(vStripe.x) * .6);
        float stripe = (1. - smoothstep(wide * .7, wide * 1.3, away)) * (1. - smoothstep(.6, .85, abs(vStripe.z)));
        totalEmissiveRadiance += uLine * stripe * ${look.cheap ? '1.1' : '1.6'};
        ${look.cheap ? 'totalEmissiveRadiance += uPaint * pow(1. - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.), 3.) * .5 * uSky;' : ''}`);
  });
  return { material, paint, line };
}
