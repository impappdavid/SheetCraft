import type { Box, CanvasElement, DashStyle, ElementStyle, ElementType, Pt4 } from '@/types/canvas';
import { mathSize } from './katex';

let counter = 0;
/** Short alphanumeric ids: easy for small LLMs to copy and valid in Konva `#id` selectors. */
export const nid = (prefix = 'e'): string =>
  `${prefix}${Date.now().toString(36).slice(-3)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 4)}`;

export const FONT_STACKS = {
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
  sans: '"Segoe UI", "Helvetica Neue", Arial, sans-serif',
  condensed: '"Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  // Google fonts (loaded by src/lib/fonts.ts)
  architects: '"Architects Daughter", "Segoe Print", cursive',
  patrick: '"Patrick Hand", "Segoe Print", cursive',
  caveat: '"Caveat", "Segoe Script", cursive',
  kalam: '"Kalam", "Segoe Print", cursive',
  shadows: '"Shadows Into Light", "Segoe Print", cursive',
  reenie: '"Reenie Beanie", "Segoe Script", cursive',
  sharetech: '"Share Tech Mono", ui-monospace, monospace',
  elite: '"Special Elite", "Courier New", monospace',
  courier: '"Courier Prime", "Courier New", monospace',
} as const;

export const defaultStyle = (o: Partial<ElementStyle> = {}): ElementStyle => ({
  strokeWidth: 1.5, dash: 'solid', fillOpacity: 1, opacity: 1,
  fontFamily: FONT_STACKS.mono, fontSize: 16, align: 'left', ...o,
});

export const dashArray = (d: DashStyle, w: number): number[] | undefined =>
  d === 'dashed' ? [w * 5 + 4, w * 3 + 2] : d === 'dotted' ? [1, w * 2 + 3] : undefined;

export function createElement(type: ElementType, x: number, y: number, extra: Record<string, unknown> = {}): CanvasElement {
  const base = { id: nid(), x, y, rotation: 0, style: defaultStyle() };
  let el: Record<string, unknown>;
  switch (type) {
    case 'frame': el = { ...base, type, width: 300, height: 200, headerHeight: 34, title: '' }; break;
    case 'rect': case 'ellipse': case 'triangle': el = { ...base, type, width: 160, height: 120 }; break;
    case 'poly': el = { ...base, type, points: [0, 0, 100, 0, 50, 90], closed: true, smooth: false }; break;
    case 'line': el = { ...base, type, points: [0, 0, 200, 0] }; break;
    case 'dimension': el = { ...base, type, points: [0, 0, 200, 0], label: '' }; break;
    case 'callout': el = { ...base, type, text: 'LABEL', width: 140, target: [-120, 60] }; break;
    case 'text': el = { ...base, type, text: 'TEXT', width: 240, autoWidth: true }; break;
    case 'math': el = { ...base, type, latex: 'F = G \\frac{m_1 m_2}{r^2}', style: defaultStyle({ fontSize: 28 }) }; break;
    case 'image': el = { ...base, type, assetId: '', width: 300, height: 200, filter: 'none' }; break;
    case 'table': el = { ...base, type, rows: [['PROPERTY', 'VALUE'], ['A', '1'], ['B', '2']], width: 300, rowHeight: 30, header: true }; break;
    default: throw new Error(`Unknown element type: ${String(type)}`);
  }
  const { style, ...rest } = extra as { style?: Partial<ElementStyle> } & Record<string, unknown>;
  return { ...el, ...rest, style: { ...(el.style as ElementStyle), ...style } } as CanvasElement;
}

/** Natural width of un-wrapped text (monospace estimate). */
export const autoTextWidth = (text: string, fontSize: number) => Math.max(20, Math.max(...text.split('\n').map((l) => l.length)) * fontSize * 0.6);

export function textHeight(text: string, width: number, fontSize: number): number {
  const cpl = Math.max(1, Math.floor(width / (fontSize * 0.6)));
  const lines = text.split('\n').reduce((a, l) => a + Math.max(1, Math.ceil(l.length / cpl)), 0);
  return Math.ceil(lines * fontSize * 1.25);
}

const ptsBox = (x: number, y: number, p: Pt4): Box => {
  const xs = [x + p[0], x + p[2]], ys = [y + p[1], y + p[3]];
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.abs(p[2] - p[0]), h: Math.abs(p[3] - p[1]) };
};

/** Axis-aligned world bbox (rotation ignored — good enough for layout + AI scene description). */
export function bboxOf(el: CanvasElement): Box {
  switch (el.type) {
    case 'frame': case 'rect': case 'ellipse': case 'triangle': case 'image':
      return { x: el.x, y: el.y, w: el.width, h: el.height };
    case 'line': case 'dimension': return ptsBox(el.x, el.y, el.points);
    case 'poly': {
      const xs = el.points.filter((_, i) => i % 2 === 0), ys = el.points.filter((_, i) => i % 2 === 1);
      const x0 = Math.min(...xs), y0 = Math.min(...ys);
      return { x: el.x + x0, y: el.y + y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 };
    }
    case 'callout': {
      const th = textHeight(el.text, el.width, el.style.fontSize);
      const x0 = Math.min(0, el.target[0]), y0 = Math.min(0, el.target[1]);
      const x1 = Math.max(el.width, el.target[0]), y1 = Math.max(th, el.target[1]);
      return { x: el.x + x0, y: el.y + y0, w: x1 - x0, h: y1 - y0 };
    }
    case 'text': return el.autoWidth
      ? { x: el.x, y: el.y, w: autoTextWidth(el.text, el.style.fontSize), h: textHeight(el.text, 1e6, el.style.fontSize) }
      : { x: el.x, y: el.y, w: el.width, h: textHeight(el.text, el.width, el.style.fontSize) };
    case 'math': { const s = mathSize(el.latex, el.style.fontSize); return { x: el.x, y: el.y, w: s.w, h: s.h }; }
    case 'table': return { x: el.x, y: el.y, w: el.width, h: el.rows.length * el.rowHeight };
  }
}

export function contentBounds(els: CanvasElement[]): Box | null {
  if (!els.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const e of els) { const b = bboxOf(e); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
export const intersects = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/* ───────────── groups (right-click → Group) ───────────── */
const CONTAINERS = new Set(['frame', 'rect', 'ellipse', 'triangle']);
export const isContainer = (e: CanvasElement) => CONTAINERS.has(e.type);

/** The ids plus every element that shares a group with one of them. */
export function groupMembers(els: CanvasElement[], ids: string[]): Set<string> {
  const out = new Set(ids);
  const gids = new Set(els.filter((e) => out.has(e.id) && e.groupId).map((e) => e.groupId));
  els.forEach((e) => { if (e.groupId && gids.has(e.groupId)) out.add(e.id); });
  return out;
}

/** Fold a Konva transformer scale (sx, sy) into real geometry so scale stays 1. */
export function bake(el: CanvasElement, sx: number, sy: number): CanvasElement {
  if (Math.abs(sx - 1) < 1e-3 && Math.abs(sy - 1) < 1e-3) return el; // rotate / move only
  const r = (v: number) => Math.round(v * 100) / 100;
  switch (el.type) {
    case 'frame': case 'rect': case 'ellipse': case 'triangle': case 'image':
      return { ...el, width: Math.max(8, r(el.width * sx)), height: Math.max(8, r(el.height * sy)) };
    case 'poly': return { ...el, points: el.points.map((v, i) => r(v * (i % 2 === 0 ? sx : sy))) };
    case 'line': case 'dimension': {
      const p = el.points;
      return { ...el, points: [r(p[0] * sx), r(p[1] * sy), r(p[2] * sx), r(p[3] * sy)] };
    }
    case 'callout': return { ...el, width: Math.max(40, r(el.width * sx)), target: [r(el.target[0] * sx), r(el.target[1] * sy)] };
    case 'text': return { ...el, width: Math.max(30, r((el.autoWidth ? autoTextWidth(el.text, el.style.fontSize) : el.width) * sx)), autoWidth: false }; // resizing = custom width
    case 'math': return { ...el, style: { ...el.style, fontSize: Math.max(8, Math.round(el.style.fontSize * sx)) } };
    case 'table': return { ...el, width: Math.max(60, r(el.width * sx)), rowHeight: Math.max(14, r(el.rowHeight * sy)) };
  }
}

const STYLE_KEYS = new Set(['stroke', 'strokeWidth', 'dash', 'fill', 'fillOpacity', 'opacity', 'fontFamily', 'fontSize', 'color', 'align', 'border']);
const NUM_STYLE = new Set(['strokeWidth', 'fillOpacity', 'opacity', 'fontSize']);
const NUM_KEYS = new Set(['x', 'y', 'width', 'height', 'rotation', 'rowHeight', 'headerHeight']);
const OPTIONAL_KEYS = new Set(['title', 'name', 'locked', 'label', 'anim', 'autoWidth']);

/** Flat patch used by both the Inspector and AI `update_element` (style keys are routed into `style`). */
export function patchElement(el: CanvasElement, props: Record<string, unknown>): CanvasElement {
  const style: Record<string, unknown> = { ...el.style };
  const rest: Record<string, unknown> = {};
  const rec = el as unknown as Record<string, unknown>;
  for (const [k, raw] of Object.entries(props)) {
    if (k === 'id' || k === 'type' || k === 'groupId') continue;
    let v = raw;
    if (STYLE_KEYS.has(k)) {
      if ((k === 'fill' || k === 'stroke') && (v === 'none' || v === '' || v === null)) v = undefined;
      if (NUM_STYLE.has(k)) { v = Number(v); if (Number.isNaN(v)) continue; }
      style[k] = v;
    } else if (k in rec || OPTIONAL_KEYS.has(k)) {
      if (NUM_KEYS.has(k)) { v = Number(v); if (Number.isNaN(v)) continue; }
      rest[k] = v;
    }
  }
  return { ...el, ...rest, style } as CanvasElement;
}

export function translate(el: CanvasElement, dx: number, dy: number): CanvasElement {
  return { ...el, x: el.x + dx, y: el.y + dy };
}

const PX_PER: Record<string, number> = { px: 1, mm: 96 / 25.4, cm: 96 / 2.54, in: 96 };
/** Exact measurement: always shows pixels; adds the board unit when it is not px. */
export function formatMeasure(px: number, unit: 'px' | 'mm' | 'cm' | 'in'): string {
  const p = `${Math.round(px)} px`;
  if (unit === 'px') return p;
  const v = px / PX_PER[unit];
  return `${unit === 'in' ? v.toFixed(2) : v.toFixed(1)} ${unit} · ${p}`;
}
