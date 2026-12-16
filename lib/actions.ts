import { ShapeSchema, type Action, type CanvasElement, type DrawShape, type ElementStyle, type ProjectDoc, type ProjectMeta, type Sheet } from '@/types/canvas';
import { bboxOf, createElement, groupMembers, intersects, nid, patchElement, textHeight } from './elements';
import { ANIM_DEFAULTS, allowedAnims } from './animation';
import { sheetLayout, sheetMeta, usableArea } from './project';
import { findTemplate } from './templates';
import { THEME_PRESETS, resolvePalette } from './themes';

export interface ActionResult { doc: ProjectDoc; log: string[]; needsFit: boolean }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
/** Qwen-style VLMs often answer in 0..1000 instead of 0..1 */
const norm = (v: number) => clamp01(v > 1 ? v / 1000 : v);

/* ───────────────────────── placement that respects the (maybe small) sheet ───────────────────────── */
interface Off { x: number; y: number }
const areaOf = (meta: ProjectMeta, off: Off) => { const a = usableArea(meta); return { x0: a.x0 + off.x, y0: a.y0 + off.y, x1: a.x1 + off.x, y1: a.y1 + off.y }; };

function freeSpot(els: CanvasElement[], meta: ProjectMeta, off: Off, w: number, h: number): { x: number; y: number } | null {
  const a = areaOf(meta, off), L = sheetLayout(meta), gap = 12;
  const obstacles = els.map(bboxOf);
  if (L.block) obstacles.push({ ...L.block, x: L.block.x + off.x, y: L.block.y + off.y });
  const step = Math.max(8, Math.round(Math.min(meta.width, meta.height) / 60));
  for (let y = a.y0; y + h <= a.y1; y += step) for (let x = a.x0; x + w <= a.x1; x += step) {
    if (!obstacles.some((o) => intersects({ x: x - gap, y: y - gap, w: w + gap * 2, h: h + gap * 2 }, o))) return { x, y };
  }
  return null;
}
/** Fits (w,h) into the free space of the sheet: shrinks it if needed, never leaves the safe area. */
function placeSized(els: CanvasElement[], meta: ProjectMeta, off: Off, w: number, h: number) {
  const a = areaOf(meta, off), AW = a.x1 - a.x0, AH = a.y1 - a.y0;
  const f0 = Math.min(1, AW / w, AH / h);
  for (const f of [1, 0.85, 0.7, 0.55, 0.4]) {
    const ww = w * f0 * f, hh = h * f0 * f, s = freeSpot(els, meta, off, ww, hh);
    if (s) return { ...s, w: ww, h: hh };
  }
  const ww = w * f0 * 0.6, hh = h * f0 * 0.6;
  return { x: a.x0 + (AW - ww) / 2, y: a.y0 + (AH - hh) / 2, w: ww, h: hh };
}

/** Pure reducer: applies validated AI actions to a document. */
export function executeActions(doc: ProjectDoc, actions: Action[], sheet: Sheet): ActionResult {
  const meta = sheetMeta(doc.project, sheet), off: Off = { x: sheet.x, y: sheet.y };
  let els: CanvasElement[] = [...doc.elements];
  let board = doc.board, project = doc.project;
  const pal = resolvePalette(board);
  const area = areaOf(meta, off), AW = area.x1 - area.x0, AH = area.y1 - area.y0;
  const log: string[] = [];
  let needsFit = false;
  const find = (id: string) => els.find((e) => e.id === id);
  const push = (el: CanvasElement, label: string) => { els.push(el); log.push(`${label} → ${el.id}`); };

  for (const a of actions) {
    switch (a.action) {
      case 'add_text': {
        const fs = a.fontSize ?? 16, w = Math.min(a.width ?? 320, AW), h = textHeight(a.text, w, fs);
        const p = a.x != null && a.y != null ? { x: a.x, y: a.y } : placeSized(els, meta, off, w, h);
        push(createElement('text', p.x, p.y, { text: a.text, width: w, autoWidth: a.width == null, style: { fontSize: fs } }), 'add_text');
        break;
      }
      case 'add_note': {
        const lines = a.lines?.length ? a.lines : (a.text ?? '').split('\n').filter(Boolean);
        if (!lines.length) { log.push('add_note skipped (no content)'); break; }
        const w = Math.min(clamp(a.width ?? 440, 200, 900), AW);
        const body = lines.map((l) => (a.bullets === false || /^\s*[•\-*]/.test(l) ? l : `• ${l}`)).join('\n');
        const head = a.title ? 34 : 0;
        let fs = clamp(Math.round(16 * Math.min(1, AW / 640)), 10, 16), th = textHeight(body, w - 32, fs);
        while (fs > 9 && head + th + 32 > AH) { fs -= 1; th = textHeight(body, w - 32, fs); }
        const h = head + th + 32, p = a.x != null && a.y != null ? { x: a.x, y: a.y, w, h } : placeSized(els, meta, off, w, h);
        const gid = nid('g');
        const fr = createElement('frame', p.x, p.y, { width: p.w, height: p.h, title: a.title ?? '', groupId: gid, style: { fontSize: fs } });
        push(fr, 'add_note');
        els.push(createElement('text', p.x + 16, p.y + head + 16, { text: body, width: p.w - 32, autoWidth: false, groupId: gid, style: { fontSize: fs } }));
        break;
      }
      case 'add_math': {
        const fs = a.fontSize ?? 28;
        const p = a.x != null && a.y != null ? { x: a.x, y: a.y } : placeSized(els, meta, off, Math.max(140, a.latex.length * fs * 0.5), fs * 2.4);
        push(createElement('math', p.x, p.y, { latex: a.latex, style: { fontSize: fs } }), 'add_math');
        break;
      }
      case 'add_frame':
        push(createElement('frame', a.x, a.y, { width: Math.max(40, a.width), height: Math.max(40, a.height), title: a.title ?? undefined, style: { dash: a.dashed ? 'dashed' : 'solid' } }), 'add_frame');
        break;
      case 'add_shape':
        push(createElement(a.shape, a.x, a.y, { width: Math.max(8, a.width), height: Math.max(8, a.height) }), `add_${a.shape}`);
        break;
      case 'add_line':
        push(createElement('line', a.x1, a.y1, { points: [0, 0, a.x2 - a.x1, a.y2 - a.y1] }), 'add_line');
        break;
      case 'add_dimension':
        push(createElement('dimension', a.x1, a.y1, { points: [0, 0, a.x2 - a.x1, a.y2 - a.y1], label: a.label ?? '' }), 'add_dimension');
        break;
      case 'add_callout': {
        const img = a.imageId ? find(a.imageId) : undefined;
        let tx = a.targetX ?? undefined, ty = a.targetY ?? undefined;
        if (img && img.type === 'image' && a.u != null && a.v != null) { tx = img.x + norm(a.u) * img.width; ty = img.y + norm(a.v) * img.height; }
        if (tx == null || ty == null) { log.push('add_callout skipped (no target)'); break; }
        let lx = a.labelX ?? undefined, ly = a.labelY ?? undefined;
        if (lx == null || ly == null) { if (img && img.type === 'image') { lx = img.x + img.width + 40; ly = ty - 12; } else { lx = tx + 120; ly = ty - 60; } }
        push(createElement('callout', lx, ly, { text: a.text, width: Math.max(100, Math.min(240, a.text.length * 9 + 24)), target: [tx - lx, ty - ly] }), 'add_callout');
        break;
      }
      case 'add_table': {
        const rows = a.rows.length ? a.rows : [['']], w = Math.min(a.width ?? 360, AW);
        const p = a.x != null && a.y != null ? { x: a.x, y: a.y } : placeSized(els, meta, off, w, rows.length * 30);
        push(createElement('table', p.x, p.y, { rows, width: w, header: a.header ?? true }), 'add_table');
        break;
      }
      case 'draw': {
        const base = Math.min(AW, AH, 440);
        const W = clamp(a.width ?? base, 100, AW), H = clamp(a.height ?? base, 100, AH);
        const p = a.x != null && a.y != null ? { x: a.x, y: a.y, w: W, h: H } : placeSized(els, meta, off, W, H);
        let shapes: unknown[] = a.shapes ?? [], sketch = a.sketch === true;
        if (a.template) { const t = findTemplate(a.template); if (t) { shapes = t.shapes; sketch = a.sketch ?? t.sketch; } else log.push(`unknown template "${a.template}"`); }
        if (!shapes.length) { log.push('draw skipped (no shapes)'); break; }
        const gid = nid('g');
        const made = drawShapes(shapes, p.x, p.y, p.w, p.h, a.frame === true ? a.title ?? '' : null, a.grid, pal.ink, sketch, log).map((e) => ({ ...e, groupId: gid }));
        if (!made.length) { log.push('draw skipped (no valid shapes)'); break; }
        els.push(...made); log.push(`draw → ${made.length} parts (one group)`);
        break;
      }
      case 'update_element':
        if (!find(a.id)) { log.push(`update_element skipped (unknown id ${a.id})`); break; }
        els = els.map((e) => (e.id === a.id ? patchElement(e, a.props) : e));
        log.push(`update_element → ${a.id}`);
        break;
      case 'animate': {
        const target = find(a.id);
        if (!target) { log.push(`animate skipped (unknown id ${a.id})`); break; }
        if (a.type !== 'none' && !allowedAnims(target.type).includes(a.type)) { log.push(`animate skipped (${a.type} does not work on a ${target.type})`); break; }
        els = els.map((e) => (e.id === a.id ? { ...e, anim: a.type === 'none' ? undefined : { type: a.type, start: Math.max(0, a.start ?? 0), duration: Math.max(0.2, a.duration ?? ANIM_DEFAULTS[a.type].duration) } } : e));
        log.push(`animate → ${a.id} (${a.type})`);
        break;
      }
      case 'delete_element': {
        const target = find(a.id);
        if (!target) { log.push(`delete_element skipped (unknown id ${a.id})`); break; }
        const gone = groupMembers(els, [a.id]); // deleting one part of a group deletes the group
        els = els.filter((e) => !gone.has(e.id)); log.push(`delete_element → ${a.id}${gone.size > 1 ? ` (+${gone.size - 1} in its group)` : ''}`);
        break;
      }
      case 'set_theme': board = { ...board, bg: THEME_PRESETS[a.theme] }; log.push(`set_theme → ${a.theme}`); break;
      case 'set_project':
        project = { ...project, ...(a.title != null && { title: a.title }), ...(a.header != null && { header: a.header }), ...(a.date != null && { date: a.date }), ...(a.author != null && { author: a.author }) };
        log.push('set_project');
        break;
      case 'arrange':
        els = arrangeElements(els, meta, off, a.columns ?? undefined, a.order ?? undefined);
        needsFit = true; log.push('arrange');
        break;
    }
  }
  return { doc: { ...doc, board, project, elements: els }, log, needsFit };
}

/* ───────────────────────── draw: grid shapes → elements ───────────────────────── */
function drawShapes(raw: unknown[], bx: number, by: number, W: number, H: number, frameTitle: string | null, grid: number[] | null | undefined, ink: string, sketch: boolean, log: string[]): CanvasElement[] {
  const [gw, gh] = grid && grid.length >= 2 && grid[0] > 0 && grid[1] > 0 ? [grid[0], grid[1]] : [100, 100];
  const framed = frameTitle !== null, head = framed && frameTitle ? 34 : 0, pad = framed ? 14 : 0;
  const iw = W - pad * 2, ih = H - head - pad * 2;
  const u = Math.min(iw / gw, ih / gh);
  const ox = bx + pad + (iw - gw * u) / 2, oy = by + head + pad + (ih - gh * u) / 2;
  const X = (v: number) => ox + v * u, Y = (v: number) => oy + v * u;
  const out: CanvasElement[] = [];
  if (framed) out.push(createElement('frame', bx, by, { width: W, height: H, title: frameTitle }));

  const looks = (s: DrawShape): Partial<ElementStyle> => ({
    strokeWidth: s.width ?? clamp(u * 0.7, 1.5, 3), dash: s.dash ? 'dashed' : 'solid',
    ...(s.stroke ? { stroke: s.stroke } : {}),
    ...(s.fill === true ? { fill: ink, fillOpacity: 0.22 } : typeof s.fill === 'string' ? { fill: s.fill, fillOpacity: 0.9 } : {}),
  });
  // sketch style: every stroke becomes a slightly wobbly, smoothed hand-drawn line
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  const densify = (pts: number[], closed: boolean, step = 7): number[] => {
    const n = pts.length / 2, o: number[] = [], segs = closed ? n : n - 1, w = 0.9;
    for (let i = 0; i < segs; i++) {
      const x1 = pts[i * 2], y1 = pts[i * 2 + 1], j = (i + 1) % n, x2 = pts[j * 2], y2 = pts[j * 2 + 1];
      const k = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / step));
      for (let q = 0; q < k; q++) { const t = q / k; o.push(x1 + (x2 - x1) * t + rnd() * w, y1 + (y2 - y1) * t + rnd() * w); }
    }
    if (!closed) o.push(pts[(n - 1) * 2] + rnd() * w, pts[(n - 1) * 2 + 1] + rnd() * w);
    return o;
  };
  const poly = (pts: number[], closed: boolean, st: Partial<ElementStyle>, smooth = false) => {
    const sm = smooth || sketch, p2 = sketch ? densify(pts, closed) : pts;
    const xs = p2.filter((_, i) => i % 2 === 0), ys = p2.filter((_, i) => i % 2 === 1);
    const x0 = Math.min(...xs), y0 = Math.min(...ys);
    out.push(createElement('poly', X(x0), Y(y0), { points: p2.map((p, i) => (p - (i % 2 === 0 ? x0 : y0)) * u), closed, smooth: sm, style: st }));
  };
  const ellipsePts = (cx: number, cy: number, rx: number, ry: number) => Array.from({ length: 28 }, (_, i) => { const a = (Math.floor(i / 2) * 2 * Math.PI) / 14; return i % 2 === 0 ? cx + rx * Math.cos(a) : cy + ry * Math.sin(a); });
  for (const r of raw) {
    const v = ShapeSchema.safeParse(r);
    if (!v.success) { log.push(`ignored bad shape: ${JSON.stringify(r).slice(0, 60)}`); continue; }
    const s = v.data, st = looks(s);
    switch (s.t) {
      case 'circle': if (sketch) { poly(ellipsePts(s.cx, s.cy, s.r, s.r), true, st); break; } out.push(createElement('ellipse', X(s.cx - s.r), Y(s.cy - s.r), { width: Math.max(2, 2 * s.r * u), height: Math.max(2, 2 * s.r * u), style: st })); break;
      case 'ellipse': if (sketch) { poly(ellipsePts(s.cx, s.cy, s.rx, s.ry), true, st); break; } out.push(createElement('ellipse', X(s.cx - s.rx), Y(s.cy - s.ry), { width: Math.max(2, 2 * s.rx * u), height: Math.max(2, 2 * s.ry * u), style: st })); break;
      case 'rect': if (sketch) { poly([s.x, s.y, s.x + s.w, s.y, s.x + s.w, s.y + s.h, s.x, s.y + s.h], true, st); break; } out.push(createElement('rect', X(s.x), Y(s.y), { width: Math.max(2, s.w * u), height: Math.max(2, s.h * u), style: st })); break;
      case 'line': if (sketch) { poly([s.x1, s.y1, s.x2, s.y2], false, st); break; } out.push(createElement('line', X(s.x1), Y(s.y1), { points: [0, 0, (s.x2 - s.x1) * u, (s.y2 - s.y1) * u], style: st })); break;
      case 'poly': if (s.points.length >= 4) poly(s.points, s.closed ?? true, st); break;
      case 'curve': if (s.points.length >= 4) poly(s.points, s.closed ?? false, st, true); break;
      case 'tri': poly([s.cx, s.top, s.cx + s.w / 2, s.top + s.h, s.cx - s.w / 2, s.top + s.h], true, st); break;
      case 'ngon': { const n = clamp(Math.round(s.n), 3, 24); poly(Array.from({ length: n * 2 }, (_, i) => { const k = Math.floor(i / 2), ang = -Math.PI / 2 + (k * 2 * Math.PI) / n; return i % 2 === 0 ? s.cx + s.r * Math.cos(ang) : s.cy + s.r * Math.sin(ang); }), true, st); break; }
      case 'star': {
        const n = clamp(Math.round(s.points ?? 5), 3, 12), inner = clamp(s.inner ?? 0.45, 0.2, 0.8);
        poly(Array.from({ length: n * 4 }, (_, i) => { const k = Math.floor(i / 2), ang = -Math.PI / 2 + (k * Math.PI) / n, rad = k % 2 === 0 ? s.r : s.r * inner; return i % 2 === 0 ? s.cx + rad * Math.cos(ang) : s.cy + rad * Math.sin(ang); }), true, st);
        break;
      }
      case 'text': {
        const fs = clamp(Math.round((s.size ?? 5) * u), 9, 48);
        out.push(createElement('text', X(s.x), Y(s.y), { text: s.text, width: Math.max(60, s.text.length * fs * 0.62 + 8), autoWidth: true, style: { fontSize: fs } }));
        break;
      }
    }
  }
  return out;
}

/* ───────────────────────── arrange: scale + pack groups/items to fit the sheet ───────────────────────── */
/** Scales an element about (ox,oy) and moves that origin to (nx,ny). Text sizes scale too. */
function scaleEl(m: CanvasElement, s: number, ox: number, oy: number, nx: number, ny: number): CanvasElement {
  const x = nx + (m.x - ox) * s, y = ny + (m.y - oy) * s;
  const fs = (st: ElementStyle): ElementStyle => (s === 1 ? st : { ...st, fontSize: Math.max(7, Math.round(st.fontSize * s * 10) / 10) });
  if (s === 1) return { ...m, x, y };
  switch (m.type) {
    case 'frame': return { ...m, x, y, width: m.width * s, height: m.height * s, headerHeight: m.headerHeight * s, style: fs(m.style) };
    case 'rect': case 'ellipse': case 'triangle': case 'image': return { ...m, x, y, width: m.width * s, height: m.height * s };
    case 'poly': return { ...m, x, y, points: m.points.map((v) => v * s) };
    case 'line': return { ...m, x, y, points: m.points.map((v) => v * s) as typeof m.points };
    case 'dimension': return { ...m, x, y, points: m.points.map((v) => v * s) as typeof m.points, style: fs(m.style) };
    case 'callout': return { ...m, x, y, width: m.width * s, target: [m.target[0] * s, m.target[1] * s], style: fs(m.style) };
    case 'text': return { ...m, x, y, width: m.width * s, style: fs(m.style) };
    case 'math': return { ...m, x, y, style: fs(m.style) };
    case 'table': return { ...m, x, y, width: m.width * s, rowHeight: m.rowHeight * s, style: fs(m.style) };
  }
}

function arrangeElements(allEls: CanvasElement[], meta: ProjectMeta, off: Off, columnsArg?: number, order?: string[]): CanvasElement[] {
  // only the items that sit on this canvas are arranged
  const els = allEls.filter((e) => { const b = bboxOf(e), cx = b.x + b.w / 2, cy = b.y + b.h / 2; return cx >= off.x && cx <= off.x + meta.width && cy >= off.y && cy <= off.y + meta.height; });
  const a = areaOf(meta, off), AW = a.x1 - a.x0, AH = a.y1 - a.y0;
  const gap = clamp(Math.min(meta.width, meta.height) * 0.03, 10, 28);
  const isAnno = (e: CanvasElement) => e.type === 'callout' || e.type === 'dimension' || e.type === 'line';
  const unionBox = (ms: CanvasElement[]) => {
    const bs = ms.map(bboxOf), x0 = Math.min(...bs.map((b) => b.x)), y0 = Math.min(...bs.map((b) => b.y));
    return { x: x0, y: y0, w: Math.max(...bs.map((b) => b.x + b.w)) - x0, h: Math.max(...bs.map((b) => b.y + b.h)) - y0 };
  };

  // 1) units = a whole group, or a single element; loose annotations ride along with the unit they point at
  const units = new Map<string, CanvasElement[]>();
  els.filter((e) => !isAnno(e)).forEach((m) => { const k = m.groupId ?? m.id; units.set(k, [...(units.get(k) ?? []), m]); });
  els.filter(isAnno).forEach((an) => {
    if (an.groupId && units.has(an.groupId)) { units.get(an.groupId)!.push(an); return; }
    const b = bboxOf(an);
    const p = an.type === 'callout' ? { x: an.x + an.target[0], y: an.y + an.target[1] } : { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    let host: string | undefined, best = Infinity;
    units.forEach((ms, k) => {
      const ub = unionBox(ms);
      if (p.x < ub.x - 140 || p.x > ub.x + ub.w + 140 || p.y < ub.y - 140 || p.y > ub.y + ub.h + 140) return;
      const d = Math.hypot(p.x - (ub.x + ub.w / 2), p.y - (ub.y + ub.h / 2));
      if (d < best) { best = d; host = k; }
    });
    if (host) units.get(host)!.push(an); else units.set(an.groupId ?? an.id, [an]);
  });

  let list = Array.from(units.entries()).map(([id, members]) => ({ id, members, box: unionBox(members) })).filter((u) => u.box.w > 0 && u.box.h > 0);
  if (!list.length) return allEls;
  if (order?.length) {
    const unitOf = new Map<string, string>();
    list.forEach((u) => u.members.forEach((m) => unitOf.set(m.id, u.id)));
    const rank = new Map<string, number>();
    order.forEach((id, i) => { const u = unitOf.get(id); if (u && !rank.has(u)) rank.set(u, i); });
    list = [...list].sort((x, y) => (rank.get(x.id) ?? 1e6) - (rank.get(y.id) ?? 1e6));
  } else { // keep the current reading order (top to bottom, then left to right)
    const band = Math.max(40, AH / 4);
    list = [...list].sort((x, y) => Math.round(x.box.y / band) - Math.round(y.box.y / band) || x.box.x - y.box.x);
  }

  // 2) try 1–4 columns; shrink everything uniformly until it fits; keep the best-looking result
  const cands = columnsArg ? [clamp(Math.round(columnsArg), 1, 4)] : [1, 2, 3, 4].filter((c) => c <= list.length || c === 1);
  type Plan = { c: number; f: number; maxH: number; place: Map<string, { x: number; y: number; s: number }> };
  let best: Plan | null = null;
  for (const c of cands) {
    const colW = (AW - gap * (c - 1)) / c;
    for (let f = 1; f >= 0.2; f -= 0.04) {
      const colY = Array<number>(c).fill(0), place = new Map<string, { x: number; y: number; s: number }>();
      list.forEach((u) => {
        const s = Math.min(f, 1, colW / u.box.w), ci = colY.indexOf(Math.min(...colY));
        place.set(u.id, { x: a.x0 + ci * (colW + gap) + Math.max(0, (colW - u.box.w * s) / 2), y: colY[ci], s });
        colY[ci] += u.box.h * s + gap;
      });
      const maxH = Math.max(...colY) - gap;
      if (maxH <= AH || f < 0.22) {
        const better = !best || f > best.f + 1e-6 || (Math.abs(f - best.f) < 1e-6 && Math.abs(maxH / AH - 0.75) < Math.abs(best.maxH / AH - 0.75));
        if (better) best = { c, f, maxH, place };
        break;
      }
    }
  }
  if (!best) return allEls;
  const top = a.y0 + Math.max(0, (AH - best.maxH) / 2);
  const next = new Map<string, CanvasElement>();
  list.forEach((u) => {
    const pl = best!.place.get(u.id)!;
    u.members.forEach((m) => next.set(m.id, scaleEl(m, pl.s, u.box.x, u.box.y, pl.x, top + pl.y)));
  });
  return allEls.map((e) => next.get(e.id) ?? e);
}
