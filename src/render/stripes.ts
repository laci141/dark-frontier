// Two thin glowing stripes on the trunk of the ordinary machines, worked out in the shader: no extra pictures, no extra drawing commands.
import * as THREE from 'three';
import type { ModelName } from './assets';
import { look, moving, type Surface } from './look';
import { sheetMaterial } from './models';

/** It knows nothing, it has noticed something, it attacks. */
export const CALM = new THREE.Color(0.06, 1, 0.16), WARY = new THREE.Color(0.03, 0.42, 1), ANGRY = new THREE.Color(1, 0.06, 0.04);

export interface Striped { material: Surface; line: { value: THREE.Color } }

/** The usual material of a machine with stripes in the colour of `line`. Where they run is stored in the geometry, see `partGeometry`. */
export function stripedMaterial(model: ModelName): Striped {
  const line = { value: CALM.clone() };
  const material = moving(sheetMaterial(model), false, function striped(s) {
    s.uniforms.uLine = line;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aStripe; varying vec3 vStripe;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n vStripe = vec3(aStripe, normal.x);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uLine; varying vec3 vStripe;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float away = vStripe.y < 0. ? 1. : abs(abs(vStripe.x) - vStripe.y), wide = max(.0065, fwidth(vStripe.x) * .6);
        float stripe = (1. - smoothstep(wide * .7, wide * 1.3, away)) * (1. - smoothstep(.6, .85, abs(vStripe.z)));
        totalEmissiveRadiance += uLine * stripe * ${look.cheap ? '1.1' : '1.6'};`);
  });
  return { material, line };
}
