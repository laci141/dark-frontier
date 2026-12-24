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

/** Neon lettering on dark glass: bright tubes with a halo, an angular frame and arrows that point down. */
export class Neon {
  readonly mesh: THREE.Mesh;
  private canvas = document.createElement('canvas'); private map: THREE.CanvasTexture; private text = ''; private light = '';
  constructor(width: number, height: number) {
    this.canvas.width = 1024; this.canvas.height = Math.round((1024 * height) / width);
    this.map = new THREE.CanvasTexture(this.canvas); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 8;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: this.map, transparent: true, fog: false, toneMapped: false }));
    document.fonts?.load('700 40px "Saira Condensed"').then(() => this.draw()).catch(() => {});
  }
  write(text: string, light: string) { if (text === this.text && light === this.light) return; this.text = text; this.light = light; this.draw(); }
  /** 1 = full light; for the flicker of the tubes. */
  dim(k: number) { (this.mesh.material as THREE.MeshBasicMaterial).color.setScalar(k); }
  private draw() {
    const c = this.canvas, p = c.getContext('2d')!, w = c.width, h = c.height, m = h * 0.07, cut = h * 0.16;
    p.clearRect(0, 0, w, h);
    const frame = () => { p.beginPath(); p.moveTo(m + cut, m); p.lineTo(w - m, m); p.lineTo(w - m, h - m - cut); p.lineTo(w - m - cut, h - m); p.lineTo(m, h - m); p.lineTo(m, m + cut); p.closePath(); };
    frame(); p.fillStyle = 'rgba(5,8,12,.94)'; p.fill();
    p.lineJoin = p.lineCap = 'round'; p.textAlign = 'center'; p.textBaseline = 'middle';
    // Each tube is drawn as halo, coloured glass and white core.
    const tube = (thick: number, stroke: () => void) => { for (const [k, blur, ink] of [[1.5, h * 0.09, this.light], [1, h * 0.03, this.light], [0.34, 0, '#ffffff']] as const) { p.lineWidth = thick * k; p.strokeStyle = ink; p.shadowColor = this.light; p.shadowBlur = blur; stroke(); } p.shadowBlur = 0; };
    tube(h * 0.022, () => { frame(); p.stroke(); });
    let size = h * 0.62; const font = () => { p.font = `700 ${size}px "Saira Condensed", "Arial Narrow", sans-serif`; };
    font(); size *= Math.min(1, (w * 0.84) / p.measureText(this.text).width); font();
    p.fillStyle = this.light; p.globalAlpha = 0.35; p.fillText(this.text, w / 2, h * 0.43); p.globalAlpha = 1;
    tube(h * 0.05, () => p.strokeText(this.text, w / 2, h * 0.43));
    for (const x of [-0.09, 0, 0.09]) tube(h * 0.03, () => { p.beginPath(); p.moveTo(w / 2 + w * x - h * 0.055, h * 0.79); p.lineTo(w / 2 + w * x, h * 0.86); p.lineTo(w / 2 + w * x + h * 0.055, h * 0.79); p.stroke(); });
    this.map.needsUpdate = true;
  }
}
