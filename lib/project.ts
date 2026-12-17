import type { Box, CameraShot, ProjectMeta, Sheet } from '@/types/canvas';

const rid = () => Math.random().toString(36).slice(2, 8);

export const todayStr = () => new Date().toISOString().slice(0, 10);

export function newProjectMeta(over: Partial<ProjectMeta> = {}): ProjectMeta {
  return { id: rid(), title: 'Untitled project', date: todayStr(), author: '', header: 'THE BLUEPRINT', width: 1800, height: 1200, showHeader: true, showTitleBlock: true, showRulers: true, ...over };
}

export const PROJECT_PRESETS: [string, number, number][] = [
  ['Poster 3:2', 1800, 1200], ['Full HD', 1920, 1080], ['A4 landscape', 1123, 794], ['A4 portrait', 794, 1123], ['Square', 1200, 1200], ['Small square', 500, 500], ['Wide banner', 2400, 800],
];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Largest font (≤ max) that lets `text` fit `width`. cw = average glyph width in em. */
export const fitFont = (text: string, width: number, max: number, min: number, cw = 0.62) =>
  clamp(Math.floor(width / (Math.max(text.length, 6) * cw)), min, Math.max(min, Math.round(max)));

export interface SheetLayout { k: number; headerH: number; rowH: number; labelW: number; block: Box | null }

/**
 * The title block sits in the top-right corner. Its header ("THE BLUEPRINT") is on top of the
 * Project / Date / Made by rows. Everything scales with the sheet, so a 500 × 500 sheet gets a small block.
 */
export function sheetLayout(p: ProjectMeta): SheetLayout {
  const k = clamp(p.width / 900, 0.62, 1.15);
  const m = Math.round(16 * k);
  const w = Math.round(clamp(p.width * 0.34, 170, 460));
  const headerH = p.showHeader ? Math.round(40 * k) : 0;
  const rowH = Math.round(30 * k);
  const rowsH = p.showTitleBlock ? rowH * 3 : 0;
  const h = headerH + rowsH;
  return { k, headerH, rowH, labelW: Math.round(clamp(w * 0.3, 54, 96)), block: h > 0 ? { x: p.width - w - m, y: m, w, h } : null };
}

/** Where content may go: inside the sheet, below the title block. */
export function usableArea(p: ProjectMeta): { x0: number; y0: number; x1: number; y1: number } {
  const L = sheetLayout(p), m = clamp(Math.min(p.width, p.height) * 0.04, 16, 32);
  return { x0: m, y0: L.block ? L.block.y + L.block.h + m : m, x1: p.width - m, y1: p.height - m };
}

/** The page's own numbers (width/height) merged into the project info. All layout helpers work in sheet-local coordinates. */
export const sheetMeta = (p: ProjectMeta, s: Sheet): ProjectMeta => ({ ...p, width: s.width, height: s.height });
export const sheetBox = (s: Sheet): Box => ({ x: s.x, y: s.y, w: s.width, h: s.height });
export const newSheetId = () => `s${rid()}`;

/** A new canvas goes to the right of the others, with room for the rulers in between. */
export function newSheet(sheets: Sheet[], width: number, height: number, name?: string): Sheet {
  const right = sheets.length ? Math.max(...sheets.map((s) => s.x + s.width)) : 0;
  return { id: newSheetId(), name: name ?? `Canvas ${sheets.length + 1}`, x: sheets.length ? right + 260 : 0, y: 0, width, height };
}
/** The sheet a point is on (or the nearest one). */
export function sheetAt(sheets: Sheet[], pt: { x: number; y: number }): Sheet {
  const inside = sheets.find((s) => pt.x >= s.x && pt.x <= s.x + s.width && pt.y >= s.y && pt.y <= s.y + s.height);
  if (inside) return inside;
  return [...sheets].sort((a, b) => Math.hypot(pt.x - (a.x + a.width / 2), pt.y - (a.y + a.height / 2)) - Math.hypot(pt.x - (b.x + b.width / 2), pt.y - (b.y + b.height / 2)))[0];
}
export function sheetsBox(sheets: Sheet[]): Box {
  const x0 = Math.min(...sheets.map((s) => s.x)), y0 = Math.min(...sheets.map((s) => s.y));
  return { x: x0, y: y0, w: Math.max(...sheets.map((s) => s.x + s.width)) - x0, h: Math.max(...sheets.map((s) => s.y + s.height)) - y0 };
}

/** What an export covers: the sheet (plus room for the rulers when they are included). */
export function exportRegion(s: Sheet, rulers: boolean): Box {
  const m = rulers ? 90 : 0;
  return { x: s.x - m, y: s.y - m, w: s.width + m * 2, h: s.height + m * 2 };
}

export interface ExportPlan { region: Box; shots: CameraShot[]; name: string }
/** Which area to render and which camera shots apply. "all" = a GIF where the camera tours every canvas. */
export function exportPlan(sheets: Sheet[], shots: CameraShot[], frame: string, rulers: boolean): ExportPlan {
  if (frame === 'all' && sheets.length > 1) {
    const b = sheetsBox(sheets), m = rulers ? 90 : 40;
    const region = { x: b.x - m, y: b.y - m, w: b.w + m * 2, h: b.h + m * 2 }, ar = region.w / region.h;
    const tour: CameraShot[] = sheets.map((s) => {
      const w = Math.max(s.width * 1.08, s.height * 1.08 * ar), h = w / ar;
      return { id: `tour-${s.id}`, x: s.x + s.width / 2 - w / 2, y: s.y + s.height / 2 - h / 2, w, h, sheetId: s.id, move: 1.3, hold: 1.4 };
    });
    return { region, shots: tour, name: 'all-canvases' };
  }
  const sheet = sheets.find((s) => s.id === frame) ?? sheets[0];
  return { region: exportRegion(sheet, rulers), shots: shots.filter((c) => (c.sheetId ?? sheets[0].id) === sheet.id), name: sheet.name.replace(/[^\w-]+/g, '-').toLowerCase() };
}
