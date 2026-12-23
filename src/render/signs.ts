// Lettering drawn on canvases: road signs, equipment labels and status plates.
import * as THREE from 'three';
import { moving, surface } from './look';

export interface SignSpec { lines: string[]; back: string; ink: string; glow?: number; worn?: number; bar?: string }

export function drawSign(c: HTMLCanvasElement, { lines, back, ink, worn = 0, bar }: SignSpec) {
  const p = c.getContext('2d')!, w = c.width, h = c.height;
  if (back === 'rack') { drawRack(p, w, h, ink); return; }
  p.fillStyle = back; p.fillRect(0, 0, w, h);
  p.strokeStyle = ink; p.lineWidth = h * 0.02; p.strokeRect(h * 0.04, h * 0.04, w - h * 0.08, h - h * 0.08);
  if (bar) { p.fillStyle = bar; p.fillRect(h * 0.09, h * 0.09, w - h * 0.18, h * 0.12); }
  const top = bar ? 0.24 : 0.08, room = (0.92 - top) * h, step = room / lines.length;
  p.fillStyle = ink; p.textAlign = 'center'; p.textBaseline = 'middle';
  lines.forEach((l, i) => {
    let size = step * (i ? 0.66 : 0.8);
    const font = () => { p.font = `600 ${size}px "Saira Condensed", "Arial Narrow", sans-serif`; };
    font();
    const wide = p.measureText(l).width, max = w - h * 0.3;
    if (wide > max) { size *= max / wide; font(); }
    p.fillText(l, w / 2, top * h + step * (i + 0.52));
  });
  // Dirt runs and flaked paint.
  let r = 7;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < worn * 260; i++) { p.fillStyle = `rgba(28,24,18,${0.12 + rnd() * 0.4})`; const x = rnd() * w; if (rnd() < 0.25) p.fillRect(x, rnd() * h * 0.4, 1 + rnd() * 5, h * rnd() * 0.7); else p.fillRect(x, rnd() * h, rnd() * 11, rnd() * 7); }
}

/** Fronts of server cabinets with many small status lights. */
function drawRack(p: CanvasRenderingContext2D, w: number, h: number, ink: string) {
  let r = 99;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, cols = Math.max(1, Math.round(w / (h * 0.42))), cw = w / cols;
  p.fillStyle = '#07090b'; p.fillRect(0, 0, w, h);
  for (let c = 0; c < cols; c++) {
    p.strokeStyle = '#1c2226'; p.lineWidth = 3; p.strokeRect(c * cw + 2, 2, cw - 4, h - 4);
    for (let y = 8; y < h - 10; y += 11) {
      p.fillStyle = rnd() < 0.1 ? '#030405' : '#14191d'; p.fillRect(c * cw + 7, y, cw - 14, 8);
      for (let i = 0; i < 5; i++) if (rnd() < 0.45) { p.fillStyle = rnd() < 0.8 ? ink : '#ff9d45'; p.fillRect(c * cw + 11 + i * 5, y + 3, 2.4, 2.4); }
    }
  }
}

export class Sign {
  readonly mesh: THREE.Mesh;
  private canvas = document.createElement('canvas');
  private map: THREE.CanvasTexture;
  constructor(width: number, height: number, private spec: SignSpec, pixels = 512) {
    this.canvas.width = pixels; this.canvas.height = Math.round((pixels * height) / width);
    this.map = new THREE.CanvasTexture(this.canvas); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 4;
    const glow = spec.glow ?? 0;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), moving(surface({ map: this.map, roughness: 0.6, metalness: 0.1, ...(glow ? { emissive: 0xffffff, emissiveMap: this.map, emissiveIntensity: glow } : {}) })));
    this.write({});
    // The web font may arrive after the first drawing.
    document.fonts?.load('600 40px "Saira Condensed"').then(() => this.write({})).catch(() => {});
  }
  write(change: Partial<SignSpec>) { Object.assign(this.spec, change); drawSign(this.canvas, this.spec); this.map.needsUpdate = true; }
  at(x: number, y: number, z: number, yaw = 0, roll = 0) { this.mesh.position.set(x, y, z); this.mesh.rotation.set(0, yaw, roll); return this; }
}
