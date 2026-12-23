import type { Quality } from './settings';

export const isTouch = () => matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1 && !matchMedia('(pointer: fine)').matches;

export interface Preset {
  /** Highest and lowest pixel ratio; above 1 on a normal screen means supersampling. */
  ratio: number; least: number;
  shadow: number; samples: number; post: boolean; plants: number; particles: number; relief: boolean; anisotropy: number; far: number;
  /** Soft shade in corners, mirror images on wet ground, steps in the sun shafts. */
  ao: boolean; mirror: boolean; shafts: number;
}
export const PRESETS: Record<Quality, Preset> = {
  low: { ratio: 1, least: 0, shadow: 0, samples: 0, post: false, plants: 0.45, particles: 0.45, relief: false, anisotropy: 2, far: 420, ao: false, mirror: false, shafts: 0 },
  medium: { ratio: 1.25, least: 0, shadow: 1024, samples: 2, post: true, plants: 0.8, particles: 0.8, relief: true, anisotropy: 4, far: 700, ao: false, mirror: false, shafts: 14 },
  high: { ratio: 1.5, least: 0, shadow: 2048, samples: 4, post: true, plants: 1, particles: 1, relief: true, anisotropy: 8, far: 900, ao: false, mirror: false, shafts: 18 },
  ultra: { ratio: 1.75, least: 1.2, shadow: 4096, samples: 4, post: true, plants: 1.7, particles: 1.6, relief: true, anisotropy: 16, far: 1100, ao: true, mirror: true, shafts: 28 },
};

export function guessQuality(gl: WebGL2RenderingContext | WebGLRenderingContext): Quality {
  if (isTouch()) return 'low';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '');
  if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'low';
  if (/rtx|radeon rx|arc a|apple m\d/i.test(name)) return 'high';
  return 'medium';
}
