import Konva from 'konva';
import type { ImageFilter } from '@/types/canvas';

type KFilter = (this: Konva.Node, imageData: ImageData) => void;
const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/** Photo -> deep-blue duotone (shadows #0e3078, highlights near white). */
const cyanotype: KFilter = (d) => {
  const p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const t = lum(p[i], p[i + 1], p[i + 2]) / 255;
    const k = t * 0.7 + t * t * 0.3;
    p[i] = 14 + 190 * k; p[i + 1] = 48 + 180 * k; p[i + 2] = 120 + 135 * k;
  }
};

/** Sobel edge-highlight: bright wireframe lines on blueprint blue. */
const edges: KFilter = (d) => {
  const { width: w, height: h, data: p } = d;
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = lum(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]);
  const out = new Uint8ClampedArray(p.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const xm = Math.max(0, x - 1), xp = Math.min(w - 1, x + 1), ym = Math.max(0, y - 1), yp = Math.min(h - 1, y + 1);
      const gx = -g[ym * w + xm] - 2 * g[y * w + xm] - g[yp * w + xm] + g[ym * w + xp] + 2 * g[y * w + xp] + g[yp * w + xp];
      const gy = -g[ym * w + xm] - 2 * g[ym * w + x] - g[ym * w + xp] + g[yp * w + xm] + 2 * g[yp * w + x] + g[yp * w + xp];
      const t = Math.min(1, Math.sqrt(gx * gx + gy * gy) / 180);
      const o = (y * w + x) * 4;
      out[o] = 16 + 239 * t; out[o + 1] = 52 + 203 * t; out[o + 2] = 128 + 127 * t; out[o + 3] = p[o + 3];
    }
  }
  p.set(out);
};

export function filtersFor(f: ImageFilter): KFilter[] {
  switch (f) {
    case 'cyanotype': return [cyanotype];
    case 'edges': return [edges];
    case 'invert': return [Konva.Filters.Invert as KFilter];
    default: return [];
  }
}
