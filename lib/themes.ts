import type { BoardSettings, ThemeId } from '@/types/canvas';

export interface Palette { bg: string; ink: string; accent: string; minor: string; major: string; dark: boolean }

/** Defaults come from the BlueprintBackground component: #2558a3, 24px minor / 96px major, soft vignette. */
export const DEFAULT_BOARD: BoardSettings = { bg: '#2558a3', style: 'grid', minor: 24, vignette: true, unit: 'px' };

/** Legacy theme ids (older projects + the AI `set_theme` action) map to a background color. */
export const THEME_PRESETS: Record<ThemeId, string> = { cyanotype: '#2558a3', slate: '#1b222c', vellum: '#eee5cf', white: '#f1f3f6' };

/** Calm, low-glare board colors (all comfortable full-screen). */
export const BOARD_COLORS: [string, string][] = [
  ['#2558a3', 'Blueprint'], ['#1b3a6b', 'Deep blue'], ['#0f1b33', 'Midnight'],
  ['#1d2530', 'Slate'], ['#262b31', 'Graphite'], ['#1d5663', 'Teal draft'],
  ['#25463a', 'Moss'], ['#3b2a4f', 'Plum'], ['#eee5cf', 'Vellum'], ['#f1f3f6', 'Paper'],
  ['#3d7ab8', 'Sky blue'], ['#2f3b8f', 'Indigo'], ['#39465a', 'Steel'], ['#0a0c10', 'Black'],
  ['#9a4b22', 'Orange'], ['#8e6f1a', 'Yellow'], ['#9c3f66', 'Pink'], ['#8b2f36', 'Red'],
];

export function toHex(color: string | undefined, fallback = '#ffffff'): string {
  if (!color) return fallback;
  if (/^#[0-9a-f]{6}$/i.test(color)) return color;
  if (/^#[0-9a-f]{3}$/i.test(color)) return '#' + color.slice(1).split('').map((c) => c + c).join('');
  return fallback;
}
const rgb = (hex: string): [number, number, number] => { const v = parseInt(toHex(hex).slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };

/** '#rgb' | '#rrggbb' + alpha => rgba(); other CSS colors are returned untouched. */
export function alpha(color: string, a: number): string {
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color.trim())) return color;
  const [r, g, b] = rgb(color);
  return `rgba(${r},${g},${b},${a})`;
}
export function mix(a: string, b: string, t: number): string {
  const x = rgb(a), y = rgb(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Everything drawn on the board (ink, grid lines, accent) is derived from the background color. */
export function resolvePalette(b: BoardSettings): Palette {
  const dark = luminance(toHex(b.bg)) < 0.4;
  return {
    bg: toHex(b.bg), dark,
    ink: dark ? '#f4f8ff' : '#1a2b48',
    accent: dark ? '#ffd24a' : '#c2410c',
    minor: dark ? 'rgba(255,255,255,0.07)' : 'rgba(26,43,72,0.10)',
    major: dark ? 'rgba(255,255,255,0.16)' : 'rgba(26,43,72,0.22)',
  };
}
