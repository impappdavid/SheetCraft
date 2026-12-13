'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Konva from 'konva';
import { Arrow, Circle, Ellipse, Group, Image as KImage, Label, Layer, Line, Rect, Shape, Stage, Tag, Text, Transformer } from 'react-konva';
import type {
  Anim, BoardSettings, Box, CalloutElement, CameraShot, CanvasElement, CanvasHandle, CanvasView, DimensionElement, ElementStyle, ImageElement, MathElement,
  MotionClip, PenSettings, ProjectMeta, RenderOpts, Sheet, Snapshot, TableElement, Tool,
} from '@/types/canvas';
import { alpha, resolvePalette, type Palette } from '@/lib/themes';
import { bake, bboxOf, contentBounds, createElement, dashArray, formatMeasure, intersects, isContainer, patchElement, textHeight } from '@/lib/elements';
import { fitFont, sheetAt, sheetLayout, sheetMeta, sheetsBox } from '@/lib/project';
import { applyCamera, applyFrame, cameraAt, resetFrame, totalDuration } from '@/lib/animation';
import { useKatexImage } from '@/lib/katex';
import { useAssetImage } from '@/lib/assets';
import { filtersFor } from '@/lib/imageFilters';

interface Props {
  elements: CanvasElement[];
  board: BoardSettings;
  project: ProjectMeta;
  selectedIds: string[];
  tool: Tool;
  snap: boolean;
  panMode: boolean;
  locked: boolean;
  playing: boolean;
  onPlayEnd: () => void;
  pen: PenSettings;
  cameraMode: boolean;
  shots: CameraShot[];
  onShots: (s: CameraShot[]) => void;
  sheets: Sheet[];
  fontTick: number;
  clips: MotionClip[];
  motion: { clipId: string; frame: number } | null;
  onPose: (u: { id: string; x: number; y: number; rotation: number }[]) => void;
  revealAnims: Record<string, Anim> | null;
  onContext: (at: { x: number; y: number }) => void;
  onSelect: (ids: string[]) => void;
  onCommit: (updates: CanvasElement[], key?: string) => void;
  onCreate: (el: CanvasElement) => void;
  onRemove: (ids: string[]) => void;
  onProject: (p: Partial<ProjectMeta>) => void;
  onView: (v: CanvasView) => void;
  onDropFiles: (files: File[], at: { x: number; y: number }) => void;
  handleRef: { current: CanvasHandle | null };
}

type P = { x: number; y: number };
/** board = live view · export = grid without the outside dimming · plain = flat color */
type RenderMode = 'board' | 'export' | 'plain';
const DRAW_TOOLS: Tool[] = ['frame', 'ellipse', 'triangle', 'line', 'dimension', 'callout', 'text', 'math', 'table'];
const LINE_TOOLS: Tool[] = ['line', 'dimension', 'callout'];
const BOX_TOOLS: Tool[] = ['frame', 'ellipse', 'triangle'];
const MIN_ZOOM = 0.01, MAX_ZOOM = 8;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const SANS = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
const PPU: Record<string, number> = { px: 1, mm: 96 / 25.4, cm: 96 / 2.54, in: 96 };

/* ───────────────────────── Board background: grid / dots / crosses / lines / isometric / plain ───────────────────────── */
function drawBoard(ctx: Konva.Context, shape: Konva.Shape, p: Palette, b: BoardSettings, sheets: Sheet[], mode: RenderMode) {
  const st = shape.getStage();
  if (!st) return;
  const c = (ctx as unknown as { _context: CanvasRenderingContext2D })._context;
  const sc = st.scaleX();
  const x0 = -st.x() / sc, y0 = -st.y() / sc, w = st.width() / sc, h = st.height() / sc;
  c.fillStyle = p.bg;
  c.fillRect(x0 - 1, y0 - 1, w + 2, h + 2);
  if (mode === 'plain') return;

  const minor = b.minor, major = minor * 4;
  const showMinor = minor * sc >= 5;
  const first = (v: number, s: number) => Math.floor(v / s) * s;
  const lines = (step: number, color: string, horizontal: boolean, vertical: boolean) => {
    c.beginPath(); c.strokeStyle = color; c.lineWidth = 1 / sc;
    if (vertical) for (let x = first(x0, step); x <= x0 + w; x += step) { c.moveTo(x, y0); c.lineTo(x, y0 + h); }
    if (horizontal) for (let y = first(y0, step); y <= y0 + h; y += step) { c.moveTo(x0, y); c.lineTo(x0 + w, y); }
    c.stroke();
  };
  const dots = (step: number, r: number, color: string) => {
    c.beginPath(); c.fillStyle = color;
    for (let x = first(x0, step); x <= x0 + w; x += step) for (let y = first(y0, step); y <= y0 + h; y += step) { c.moveTo(x + r, y); c.arc(x, y, r, 0, Math.PI * 2); }
    c.fill();
  };
  const iso = (d: number, color: string) => {
    const L = Math.hypot(Math.max(Math.abs(x0), Math.abs(x0 + w)), Math.max(Math.abs(y0), Math.abs(y0 + h))) * 2 + w + h;
    c.beginPath(); c.strokeStyle = color; c.lineWidth = 1 / sc;
    for (const deg of [0, 60, 120]) {
      const th = (deg * Math.PI) / 180, dx = Math.cos(th), dy = Math.sin(th), nx = -dy, ny = dx;
      const ps = [x0 * nx + y0 * ny, (x0 + w) * nx + y0 * ny, x0 * nx + (y0 + h) * ny, (x0 + w) * nx + (y0 + h) * ny];
      for (let n = Math.floor(Math.min(...ps) / d); n <= Math.ceil(Math.max(...ps) / d); n++) {
        const mx = nx * n * d, my = ny * n * d;
        c.moveTo(mx - dx * L, my - dy * L); c.lineTo(mx + dx * L, my + dy * L);
      }
    }
    c.stroke();
  };

  switch (b.style) {
    case 'grid':
      if (showMinor) lines(minor, p.minor, true, true);
      lines(major * sc >= 8 ? major : major * 5, p.major, true, true);
      break;
    case 'lines':
      if (showMinor) lines(minor, p.minor, true, false);
      lines(major, p.major, true, false);
      break;
    case 'dots':
      dots(showMinor ? minor : major, 1.1 / Math.max(1, sc * 0.9), alpha(p.ink, 0.3));
      dots(major, 1.9 / Math.max(1, sc * 0.9), alpha(p.ink, 0.55));
      break;
    case 'crosses': {
      if (showMinor) dots(minor, 0.8, alpha(p.ink, 0.18));
      const s = Math.max(4, minor * 0.28);
      c.beginPath(); c.strokeStyle = alpha(p.ink, 0.5); c.lineWidth = 1 / sc;
      for (let x = first(x0, major); x <= x0 + w; x += major) for (let y = first(y0, major); y <= y0 + h; y += major) { c.moveTo(x - s, y); c.lineTo(x + s, y); c.moveTo(x, y - s); c.lineTo(x, y + s); }
      c.stroke();
      break;
    }
    case 'isometric':
      if (showMinor) iso(minor, p.minor);
      iso(major, p.major);
      break;
    case 'plain': break;
  }

  if (b.vignette) {
    const cx = x0 + w * 0.5, cy = y0 + h * 0.4;
    const r = Math.hypot(Math.max(cx - x0, x0 + w - cx), Math.max(cy - y0, y0 + h - cy));
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(255,255,255,0.06)');
    g.addColorStop(1, p.dark ? 'rgba(0,0,0,0.18)' : 'rgba(0,0,0,0.07)');
    c.fillStyle = g;
    c.fillRect(x0 - 1, y0 - 1, w + 2, h + 2);
  }

  if (mode === 'board') { // dim everything outside the sheet so the page stands out
    c.beginPath();
    c.rect(x0 - 1, y0 - 1, w + 2, h + 2);
    sheets.forEach((sh) => c.rect(sh.x, sh.y, sh.width, sh.height));
    c.fillStyle = p.dark ? 'rgba(0,0,0,0.16)' : 'rgba(0,0,0,0.07)';
    c.fill('evenodd');
  }
}

/* ───────────────────────── Sheet outline + rulers (padded away from the page) ───────────────────────── */
function niceStep(minUnits: number): { step: number; n: number } {
  const e = Math.floor(Math.log10(minUnits));
  for (const e2 of [e - 1, e, e + 1]) for (const m of [1, 2, 5]) { const v = m * 10 ** e2; if (v >= minUnits) return { step: v, n: m === 1 ? 10 : m === 2 ? 4 : 5 }; }
  return { step: minUnits, n: 5 };
}

function drawSheets(ctx: Konva.Context, shape: Konva.Shape, p: Palette, project: ProjectMeta, sheets: Sheet[], unit: BoardSettings['unit']) {
  const st = shape.getStage();
  if (!st) return;
  const c = (ctx as unknown as { _context: CanvasRenderingContext2D })._context;
  for (const sh of sheets) { c.save(); c.translate(sh.x, sh.y); drawSheet(c, st.scaleX(), p, sheetMeta(project, sh), unit); c.restore(); }
}

function drawSheet(c: CanvasRenderingContext2D, sc: number, p: Palette, pr: ProjectMeta, unit: BoardSettings['unit']) {
  const W = pr.width, H = pr.height;
  c.strokeStyle = alpha(p.ink, 0.85); c.lineWidth = 2 / sc; c.strokeRect(0, 0, W, H);
  if (!pr.showRulers) return;

  const ppu = PPU[unit];
  const { step, n } = niceStep(90 / (ppu * sc));
  const minorU = step / n, showMinor = minorU * ppu * sc >= 4;
  const pad = 22 / sc, T = 10 / sc, gap = 5 / sc;
  c.strokeStyle = alpha(p.ink, 0.7); c.fillStyle = alpha(p.ink, 0.95); c.lineWidth = 1 / sc; c.font = `${11 / sc}px ${MONO}`;
  const label = (v: number) => `${Math.round(v * 1000) / 1000}${unit === 'px' ? '' : unit}`;

  const axis = (lenPx: number, base: (a: number, b: number) => void, tick: (pos: number, size: number) => void, text: (pos: number, t: string) => void) => {
    base(0, lenPx);
    const kMax = Math.floor(lenPx / ppu / minorU + 1e-9);
    c.beginPath();
    for (let k = 0; k <= kMax; k++) {
      const major = k % n === 0;
      if (!major && !showMinor) continue;
      tick(k * minorU * ppu, major ? T : n === 10 && k % 5 === 0 ? T * 0.7 : T * 0.45);
    }
    c.stroke();
    for (let k = 0; k <= kMax; k += n) text(k * minorU * ppu, label(k * minorU));
  };
  const line = (x1: number, y1: number, x2: number, y2: number) => { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };

  c.textAlign = 'center'; c.textBaseline = 'bottom';
  axis(W, (a, b) => line(a, -pad, b, -pad), (x, s) => { c.moveTo(x, -pad); c.lineTo(x, -pad - s); }, (x, t) => c.fillText(t, x, -pad - T - gap));
  c.textBaseline = 'top';
  axis(W, (a, b) => line(a, H + pad, b, H + pad), (x, s) => { c.moveTo(x, H + pad); c.lineTo(x, H + pad + s); }, (x, t) => c.fillText(t, x, H + pad + T + gap));
  c.textBaseline = 'middle'; c.textAlign = 'right';
  axis(H, (a, b) => line(-pad, a, -pad, b), (y, s) => { c.moveTo(-pad, y); c.lineTo(-pad - s, y); }, (y, t) => c.fillText(t, -pad - T - gap, y));
  c.textAlign = 'left';
  axis(H, (a, b) => line(W + pad, a, W + pad, b), (y, s) => { c.moveTo(W + pad, y); c.lineTo(W + pad + s, y); }, (y, t) => c.fillText(t, W + pad + T + gap, y));
}

/* ───────────────────────── Element renderers ───────────────────────── */
function ImageNode({ el }: { el: ImageElement }) {
  const img = useAssetImage(el.assetId);
  const ref = useRef<Konva.Image>(null);
  useEffect(() => {
    const n = ref.current;
    if (!n || !img) return;
    if (el.filter === 'none') { n.clearCache(); n.filters([] as never); }
    else { n.filters(filtersFor(el.filter) as never); n.cache(); }
    n.getLayer()?.batchDraw();
  }, [img, el.filter, el.width, el.height]);
  if (!img) return <Rect width={el.width} height={el.height} stroke="#999" dash={[6, 4]} />;
  return <KImage ref={ref} image={img} width={el.width} height={el.height} />;
}

const fillOf = (s: ElementStyle) => (s.fill ? alpha(s.fill, s.fillOpacity) : undefined);
/** background + (optional) box outline behind text-like elements */
function Backdrop({ w, h, s, ink, box }: { w: number; h: number; s: ElementStyle; ink: string; box: boolean }) {
  const fill = fillOf(s), line = box && s.border === 'box';
  if (!fill && !line) return null;
  return <Rect x={-6} y={-6} width={w + 12} height={h + 12} fill={fill} stroke={line ? s.stroke ?? ink : undefined} strokeWidth={s.strokeWidth} dash={dashArray(s.dash, s.strokeWidth)} />;
}

function MathNode({ el, ink }: { el: MathElement; ink: string }) {
  const r = useKatexImage(el.latex, el.style.color ?? ink, el.style.fontSize);
  if (!r) return <Text text={el.latex} fontSize={el.style.fontSize * 0.7} fill={ink} fontFamily={el.style.fontFamily} />;
  return <><Backdrop w={r.width} h={r.height} s={el.style} ink={ink} box={false} /><KImage image={r.image} width={r.width} height={r.height} /></>;
}

function DimensionNode({ el, t, unit }: { el: DimensionElement; t: Palette; unit: BoardSettings['unit'] }) {
  const s = el.style, ink = s.stroke ?? t.ink, txt = s.color ?? ink;
  const [x1, y1, x2, y2] = el.points;
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * 9, ny = (dx / len) * 9;
  let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (ang > 90 || ang < -90) ang += 180;
  const label = el.label || formatMeasure(len, unit);
  const estW = label.length * s.fontSize * 0.62 + 14;
  return (
    <>
      <Arrow points={[x1, y1, x2, y2]} stroke={ink} fill={ink} strokeWidth={s.strokeWidth} dash={dashArray(s.dash, s.strokeWidth)} pointerAtBeginning pointerLength={8} pointerWidth={6} hitStrokeWidth={14} />
      <Line points={[x1 - nx, y1 - ny, x1 + nx, y1 + ny]} stroke={ink} strokeWidth={s.strokeWidth} />
      <Line points={[x2 - nx, y2 - ny, x2 + nx, y2 + ny]} stroke={ink} strokeWidth={s.strokeWidth} />
      <Group x={(x1 + x2) / 2} y={(y1 + y2) / 2} rotation={ang}>
        <Rect x={-estW / 2} y={-s.fontSize * 0.7} width={estW} height={s.fontSize * 1.4} fill={t.bg} />
        <Text x={-estW / 2} y={-s.fontSize * 0.52} width={estW} align="center" text={label} fontFamily={s.fontFamily} fontSize={s.fontSize} fill={txt} />
      </Group>
    </>
  );
}

function CalloutNode({ el, t }: { el: CalloutElement; t: Palette }) {
  const s = el.style, ink = s.stroke ?? t.ink, txt = s.color ?? ink;
  const th = textHeight(el.text, el.width, s.fontSize);
  const [tx, ty] = el.target;
  let sx: number, sy: number;
  if (tx > el.width) { sx = el.width; sy = th / 2; }
  else if (tx < 0) { sx = 0; sy = th / 2; }
  else if (ty > th) { sx = clamp(tx, 0, el.width); sy = th; }
  else { sx = clamp(tx, 0, el.width); sy = 0; }
  return (
    <>
      <Backdrop w={el.width} h={th} s={s} ink={ink} box={false} />
      <Text text={el.text} width={el.width} fontFamily={s.fontFamily} fontSize={s.fontSize} fill={txt} lineHeight={1.25} align={tx < 0 ? 'right' : s.align} />
      <Arrow points={[sx, sy, tx, ty]} stroke={ink} fill={ink} strokeWidth={s.strokeWidth} dash={dashArray(s.dash, s.strokeWidth)} pointerLength={9} pointerWidth={7} hitStrokeWidth={14} />
    </>
  );
}

function TableNode({ el, t }: { el: TableElement; t: Palette }) {
  const s = el.style, ink = s.stroke ?? t.ink, txt = s.color ?? ink;
  const cols = Math.max(1, ...el.rows.map((r) => r.length));
  const cw = el.width / cols, rh = el.rowHeight, h = el.rows.length * rh;
  return (
    <>
      <Rect width={el.width} height={h} stroke={ink} strokeWidth={s.strokeWidth} dash={dashArray(s.dash, s.strokeWidth)} fill={fillOf(s) ?? 'rgba(0,0,0,0.004)'} />
      {el.header && <Rect width={el.width} height={rh} fill={alpha(ink, 0.16)} />}
      {el.rows.map((_, i) => i > 0 && <Line key={`h${i}`} points={[0, i * rh, el.width, i * rh]} stroke={alpha(ink, 0.55)} strokeWidth={1} />)}
      {Array.from({ length: cols - 1 }, (_, j) => <Line key={`v${j}`} points={[(j + 1) * cw, 0, (j + 1) * cw, h]} stroke={alpha(ink, 0.55)} strokeWidth={1} />)}
      {el.rows.map((r, i) => r.map((c, j) => (
        <Text key={`${i}-${j}`} x={j * cw + 6} y={i * rh} width={cw - 12} height={rh} verticalAlign="middle" wrap="none" ellipsis
          text={c} fontFamily={s.fontFamily} fontSize={s.fontSize} fill={txt} fontStyle={el.header && i === 0 ? 'bold' : 'normal'} />
      )))}
    </>
  );
}

function ElementBody({ el, t, unit }: { el: CanvasElement; t: Palette; unit: BoardSettings['unit'] }) {
  const s = el.style;
  const ink = s.stroke ?? t.ink, txt = s.color ?? ink;
  const fill = fillOf(s);
  const hitFill = fill ?? 'rgba(0,0,0,0.004)';
  const dash = dashArray(s.dash, s.strokeWidth);
  switch (el.type) {
    case 'frame':
      return (
        <>
          <Rect width={el.width} height={el.height} stroke={ink} strokeWidth={s.strokeWidth} dash={dash} fill={fill} hitStrokeWidth={12} />
          {!!el.title && (
            <>
              <Rect width={el.width} height={el.headerHeight} fill={alpha(ink, 0.14)} stroke={ink} strokeWidth={s.strokeWidth} />
              <Text text={el.title} x={10} width={el.width - 20} height={el.headerHeight} verticalAlign="middle" wrap="none" ellipsis fontFamily={s.fontFamily} fontSize={s.fontSize} fontStyle="bold" fill={txt} />
            </>
          )}
        </>
      );
    case 'rect': return <Rect width={el.width} height={el.height} stroke={ink} strokeWidth={s.strokeWidth} dash={dash} fill={hitFill} />;
    case 'ellipse': return <Ellipse x={el.width / 2} y={el.height / 2} radiusX={el.width / 2} radiusY={el.height / 2} stroke={ink} strokeWidth={s.strokeWidth} dash={dash} fill={hitFill} />;
    case 'triangle': return <Line closed points={[el.width / 2, 0, el.width, el.height, 0, el.height]} stroke={ink} strokeWidth={s.strokeWidth} dash={dash} fill={hitFill} />;
    case 'poly': return <Line points={el.points} closed={el.closed} tension={el.smooth ? 0.45 : 0} stroke={ink} strokeWidth={s.strokeWidth} dash={dash} lineJoin="round" lineCap="round" fill={el.closed ? hitFill : undefined} hitStrokeWidth={12} />;
    case 'line': return <Line points={el.points} stroke={ink} strokeWidth={s.strokeWidth} dash={dash} lineCap="round" hitStrokeWidth={14} />;
    case 'dimension': return <DimensionNode el={el} t={t} unit={unit} />;
    case 'callout': return <CalloutNode el={el} t={t} />;
    case 'text': {
      const b = bboxOf(el), outline = s.border === 'text';
      return (
        <>
          <Backdrop w={b.w} h={b.h} s={s} ink={ink} box />
          <Text text={el.text} {...(el.autoWidth ? {} : { width: el.width })} fontFamily={s.fontFamily} fontSize={s.fontSize} fill={txt} align={s.align} lineHeight={1.25}
            stroke={outline ? s.stroke ?? t.accent : undefined} strokeWidth={outline ? clamp(s.strokeWidth, 0.5, 4) : 0} fillAfterStrokeEnabled />
        </>
      );
    }
    case 'math': return <MathNode el={el} ink={ink} />;
    case 'image': {
      const box = s.border === 'box';
      return (
        <>
          {fill && <Rect width={el.width} height={el.height} fill={fill} />}
          <ImageNode el={el} />
          {box && <Rect width={el.width} height={el.height} stroke={s.stroke ?? ink} strokeWidth={s.strokeWidth} dash={dash} listening={false} />}
        </>
      );
    }
    case 'table': return <TableNode el={el} t={t} />;
  }
}

/* ───────────────────────── Drafts + inline editing ───────────────────────── */
interface Draft { tool: Tool; a: P; b: P }
function buildFromDraft(d: Draft): CanvasElement | null {
  const { a, b, tool } = d;
  const dx = b.x - a.x, dy = b.y - a.y;
  const moved = Math.hypot(dx, dy) > 6;
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(dx), h = Math.abs(dy);
  switch (tool) {
    case 'frame': return createElement('frame', x, y, moved ? { width: Math.max(w, 60), height: Math.max(h, 60) } : {});
    case 'ellipse': case 'triangle': return createElement(tool, x, y, moved ? { width: Math.max(w, 16), height: Math.max(h, 16) } : {});
    case 'line': return createElement('line', a.x, a.y, { points: [0, 0, moved ? dx : 200, moved ? dy : 0] });
    case 'dimension': return createElement('dimension', a.x, a.y, { points: [0, 0, moved ? dx : 200, moved ? dy : 0] });
    case 'callout': return moved ? createElement('callout', b.x, b.y, { target: [a.x - b.x, a.y - b.y] }) : createElement('callout', a.x + 120, a.y - 60, { target: [-120, 60] });
    case 'text': case 'math': case 'table': return createElement(tool, a.x, a.y);
    default: return null;
  }
}

type EditTarget =
  | { kind: 'el'; id: string; field: 'text' | 'title' | 'label' | 'latex' | 'cell'; row?: number; col?: number }
  | { kind: 'proj'; key: 'header' | 'title' | 'date' | 'author' };
interface Editing { target: EditTarget; multiline: boolean; value: string; rect: Box; fontSize: number; fontFamily: string; color: string; placeholder?: string }
interface Guide { x1: number; y1: number; x2: number; y2: number }

/** distance from a point to a polyline (for the eraser) */
function distToPoly(el: CanvasElement, p: P): number {
  if (el.type !== 'poly') return Infinity;
  let best = Infinity;
  const n = el.points.length / 2;
  for (let i = 0; i < n - 1 + (el.closed ? 1 : 0); i++) {
    const j = (i + 1) % n;
    const ax = el.x + el.points[i * 2], ay = el.y + el.points[i * 2 + 1], bx = el.x + el.points[j * 2], by = el.y + el.points[j * 2 + 1];
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
    const t = clamp(((p.x - ax) * dx + (p.y - ay) * dy) / L, 0, 1);
    best = Math.min(best, Math.hypot(p.x - (ax + dx * t), p.y - (ay + dy * t)));
  }
  return best;
}

/* ───────────────────────── Component ───────────────────────── */
export default function BlueprintCanvas(props: Props) {
  const { elements, board, project, selectedIds, tool, snap, panMode, locked, playing, onPlayEnd, pen, cameraMode, shots, onShots, sheets, fontTick, clips, motion, onPose, revealAnims, onContext, onSelect, onCommit, onCreate, onRemove, onProject, onView, onDropFiles, handleRef } = props;
  const palette = resolvePalette(board);
  const snapStep = board.minor / 2;
  /* motion editing: the group's pieces are shown in the pose of the chosen frame, the previous frame is a faint ghost */
  const clip = motion ? clips.find((c) => c.id === motion.clipId) : undefined;
  const framePose = clip && motion ? clip.frames[motion.frame] ?? {} : null;
  const prevPose = clip && motion && motion.frame > 0 ? clip.frames[motion.frame - 1] ?? {} : null;
  const posed = (e: CanvasElement, pose: Record<string, { dx: number; dy: number; drot: number }> | null): CanvasElement => {
    const q = pose?.[e.id];
    return q && clip && e.groupId === clip.groupId ? { ...e, x: e.x + q.dx, y: e.y + q.dy, rotation: e.rotation + q.drot } : e;
  };
  const shown = clip ? elements.map((e) => posed(e, framePose)) : elements;
  const ghosts = clip && prevPose ? elements.filter((e) => e.groupId === clip.groupId).map((e) => posed(e, prevPose)) : [];
  const motionDim = (e: CanvasElement) => !!clip && e.groupId !== clip.groupId;
  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const trRef = useRef<Konva.Transformer>(null);
  const camTrRef = useRef<Konva.Transformer>(null);
  const uiRef = useRef<Konva.Layer>(null);
  const decorRef = useRef<Konva.Layer>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [view, setView] = useState<CanvasView>({ x: 80, y: 120, scale: 1 });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [marquee, setMarquee] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [panning, setPanning] = useState(false);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [stroke, setStroke] = useState<number[] | null>(null);
  const [eraseIds, setEraseIds] = useState<string[]>([]);
  const [shotSel, setShotSel] = useState<string | null>(null);
  const elementsRef = useRef(elements);
  const viewRef = useRef(view);
  const dragStart = useRef<{ pos: Map<string, P> } | null>(null);
  const renderMode = useRef<RenderMode>('board');
  const pendingEdit = useRef<string | null>(null);
  const skipCommit = useRef(false);
  const panRef = useRef<{ sx: number; sy: number; vx: number; vy: number } | null>(null);
  const syncTimer = useRef<number | null>(null);
  const guideKey = useRef('');
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const clipsRef = useRef(clips);
  const revealRef = useRef(revealAnims);
  useEffect(() => { elementsRef.current = shown; });
  useEffect(() => { clipsRef.current = clips; revealRef.current = revealAnims; });
  useEffect(() => { onView(view); }, [view, onView]);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  /** Smooth navigation: the stage is moved directly (no React render per mouse move); state catches up afterwards. */
  const applyView = useCallback((v: CanvasView, now = false) => {
    viewRef.current = v;
    const st = stageRef.current;
    if (st) { st.scale({ x: v.scale, y: v.scale }); st.position({ x: v.x, y: v.y }); st.batchDraw(); }
    if (syncTimer.current) window.clearTimeout(syncTimer.current);
    if (now) setView(v); else syncTimer.current = window.setTimeout(() => setView(viewRef.current), 140);
  }, []);

  useEffect(() => {
    const mv = (e: MouseEvent) => {
      const p = panRef.current;
      if (p) applyView({ ...viewRef.current, x: p.vx + e.clientX - p.sx, y: p.vy + e.clientY - p.sy });
    };
    const up = (e: MouseEvent) => { if (e.button === 1 && panRef.current) { panRef.current = null; setPanning(false); applyView(viewRef.current, true); } };
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
    return () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); };
  }, [applyView]);

  const interactive = tool === 'select' && !panMode && !locked && !playing && !cameraMode && !(motion && motion.frame === 0);
  const drawing = (DRAW_TOOLS.includes(tool) || tool === 'pencil') && !panMode && !locked && !playing && !cameraMode;
  const sv = useCallback((v: number) => (snap ? Math.round(v / snapStep) * snapStep : v), [snap, snapStep]);
  const worldPos = (): P => stageRef.current?.getRelativePointerPosition() ?? { x: 0, y: 0 };
  const groupIds = (el: CanvasElement) => (el.groupId ? elementsRef.current.filter((x) => x.groupId === el.groupId).map((x) => x.id) : [el.id]);

  /** Measurement tool magnet: snap to corners / edge midpoints of existing elements (hold Alt to disable). */
  const magnet = (p: P): P | null => {
    const r = 10 / viewRef.current.scale;
    let best: P | null = null, bd = r;
    for (const el of elementsRef.current) {
      const b = bboxOf(el);
      const pts: P[] = [{ x: b.x, y: b.y }, { x: b.x + b.w / 2, y: b.y }, { x: b.x + b.w, y: b.y }, { x: b.x, y: b.y + b.h / 2 },
        { x: b.x + b.w, y: b.y + b.h / 2 }, { x: b.x, y: b.y + b.h }, { x: b.x + b.w / 2, y: b.y + b.h }, { x: b.x + b.w, y: b.y + b.h }];
      for (const q of pts) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = q; } }
    }
    return best;
  };
  const pt = (p: P, useMagnet: boolean, alt: boolean): P => {
    if (useMagnet && !alt) { const m = magnet(p); if (m) return m; }
    return { x: sv(p.x), y: sv(p.y) };
  };
  const ortho = (a: P, b: P): P => (Math.abs(b.x - a.x) > Math.abs(b.y - a.y) ? { x: b.x, y: a.y } : { x: a.x, y: b.y });

  /* ── transformers ── */
  const sel = shown.filter((e) => selectedIds.includes(e.id));
  const single = sel.length === 1 ? sel[0] : null;
  const usesHandles = !!single && (single.type === 'line' || single.type === 'dimension' || single.type === 'callout');
  useEffect(() => {
    const st = stageRef.current, tr = trRef.current;
    if (!st || !tr) return;
    const nodes = usesHandles || !interactive ? [] : sel.filter((e) => !e.locked).map((e) => st.findOne('#' + e.id)).filter((n): n is Konva.Node => !!n);
    tr.nodes(nodes);
    tr.getLayer()?.batchDraw();
  });
  useEffect(() => {
    const st = stageRef.current, tr = camTrRef.current;
    if (!st || !tr) return;
    const n = cameraMode && shotSel ? st.findOne('#shot-' + shotSel) : undefined;
    tr.nodes(n ? [n] : []);
    tr.getLayer()?.batchDraw();
  });

  /* ── in-place editing (double-click) ── */
  const createTextIn = (c: CanvasElement, p: P) => {
    const cb = bboxOf(c), w = clamp(Math.round(cb.w - 32), 80, 260);
    const x = clamp(Math.round(p.x - w / 2), cb.x + 8, Math.max(cb.x + 8, cb.x + cb.w - w - 8));
    const el = createElement('text', x, Math.round(p.y - 10), { text: '', width: w, autoWidth: true });
    pendingEdit.current = el.id;
    onCreate(el);
  };
  const beginEdit = (el: CanvasElement, wp?: P) => {
    const s = el.style;
    const base = { fontSize: s.fontSize, fontFamily: s.fontFamily, color: s.color ?? s.stroke ?? palette.ink };
    const b = bboxOf(el);
    const mk = (target: EditTarget, rest: Omit<Editing, 'target' | 'fontSize' | 'fontFamily' | 'color'> & Partial<Pick<Editing, 'fontSize' | 'fontFamily'>>) => setEditing({ ...base, ...rest, target });
    switch (el.type) {
      case 'text':
        mk({ kind: 'el', id: el.id, field: 'text' }, { multiline: true, value: el.text, rect: { x: el.x, y: el.y, w: Math.max(b.w + 24, 150), h: b.h } }); break;
      case 'callout':
        mk({ kind: 'el', id: el.id, field: 'text' }, { multiline: true, value: el.text, rect: { x: el.x, y: el.y, w: el.width, h: textHeight(el.text, el.width, s.fontSize) } }); break;
      case 'frame': {
        const p = wp ?? { x: el.x + 10, y: el.y + 10 };
        if (el.title && p.y < el.y + el.headerHeight) mk({ kind: 'el', id: el.id, field: 'title' }, { multiline: false, value: el.title, placeholder: 'Title', rect: { x: el.x, y: el.y, w: el.width, h: el.headerHeight } });
        else createTextIn(el, p);
        break;
      }
      case 'rect': case 'ellipse': case 'triangle': createTextIn(el, wp ?? { x: el.x + el.width / 2, y: el.y + el.height / 2 }); return;
      case 'dimension': {
        const [x1, y1, x2, y2] = el.points;
        const mx = el.x + (x1 + x2) / 2, my = el.y + (y1 + y2) / 2;
        mk({ kind: 'el', id: el.id, field: 'label' }, { multiline: false, value: el.label, placeholder: 'auto (measured)', rect: { x: mx - 100, y: my - s.fontSize, w: 200, h: s.fontSize * 2 } }); break;
      }
      case 'math':
        mk({ kind: 'el', id: el.id, field: 'latex' }, { multiline: true, value: el.latex, fontSize: 14, fontFamily: MONO, rect: { x: el.x, y: el.y + b.h + 6, w: Math.max(300, b.w), h: 64 } }); break;
      case 'table': {
        const cols = Math.max(1, ...el.rows.map((r) => r.length)), cw = el.width / cols;
        const col = clamp(Math.floor(((wp?.x ?? el.x) - el.x) / cw), 0, cols - 1), row = clamp(Math.floor(((wp?.y ?? el.y) - el.y) / el.rowHeight), 0, el.rows.length - 1);
        mk({ kind: 'el', id: el.id, field: 'cell', row, col }, { multiline: false, value: el.rows[row]?.[col] ?? '', rect: { x: el.x + col * cw, y: el.y + row * el.rowHeight, w: cw, h: el.rowHeight } }); break;
      }
      default: return;
    }
    skipCommit.current = false;
  };
  const beginProject = (key: 'header' | 'title' | 'date' | 'author', sh: Sheet) => {
    if (!interactive) return;
    const layout = sheetLayout(sheetMeta(project, sh));
    if (!layout.block) return;
    const b = { ...layout.block, x: layout.block.x + sh.x, y: layout.block.y + sh.y }, ink = palette.ink;
    if (key === 'header') {
      setEditing({ target: { kind: 'proj', key }, multiline: false, value: project.header, placeholder: 'Header', fontSize: fitFont(project.header || 'ADD A HEADER', b.w - 16, 26 * layout.k, 8, 0.7), fontFamily: SANS, color: ink, rect: { x: b.x, y: b.y, w: b.w, h: layout.headerH } });
    } else {
      const i = ['title', 'date', 'author'].indexOf(key);
      setEditing({ target: { kind: 'proj', key }, multiline: false, value: project[key], placeholder: key === 'author' ? 'Your name' : key === 'date' ? 'Date' : 'Project title', fontSize: fitFont(project[key] || 'xxxxxxxx', b.w - layout.labelW - 16, 14 * layout.k, 7), fontFamily: MONO, color: ink, rect: { x: b.x + layout.labelW, y: b.y + layout.headerH + i * layout.rowH, w: b.w - layout.labelW, h: layout.rowH } });
    }
    skipCommit.current = false;
  };
  useEffect(() => {
    if (!pendingEdit.current) return;
    const el = elements.find((e) => e.id === pendingEdit.current);
    if (el) { pendingEdit.current = null; beginEdit(el); }
  });
  useEffect(() => { if (editing) { taRef.current?.focus(); taRef.current?.select(); } }, [editing]);

  const commitEdit = () => {
    if (skipCommit.current) { skipCommit.current = false; return; }
    const ed = editing, ta = taRef.current;
    if (!ed || !ta) return;
    const v = ta.value;
    setEditing(null);
    if (ed.target.kind === 'proj') { onProject({ [ed.target.key]: v }); return; }
    const t = ed.target, el = elementsRef.current.find((x) => x.id === t.id);
    if (!el) return;
    if (t.field === 'text' && el.type === 'text' && v.trim() === '') { onRemove([el.id]); return; }
    let next: CanvasElement;
    if (t.field === 'cell' && el.type === 'table') {
      const rows = el.rows.map((r) => [...r]);
      const row = rows[t.row ?? 0] ?? [];
      while (row.length <= (t.col ?? 0)) row.push('');
      row[t.col ?? 0] = v; rows[t.row ?? 0] = row;
      next = { ...el, rows };
    } else next = patchElement(el, { [t.field]: v });
    onCommit([next], `edit:${el.id}`);
  };

  /* ── pointer interaction ── */
  const onWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const st = stageRef.current;
    if (!st) return;
    const v = viewRef.current;
    if (e.evt.ctrlKey || e.evt.metaKey) {
      const p = st.getPointerPosition() ?? { x: size.w / 2, y: size.h / 2 };
      const ns = clamp(v.scale * Math.exp(-e.evt.deltaY * 0.0022), MIN_ZOOM, MAX_ZOOM);
      const wx = (p.x - v.x) / v.scale, wy = (p.y - v.y) / v.scale;
      applyView({ scale: ns, x: p.x - wx * ns, y: p.y - wy * ns });
    } else applyView({ ...v, x: v.x - (e.evt.shiftKey ? e.evt.deltaY : e.evt.deltaX), y: v.y - (e.evt.shiftKey ? 0 : e.evt.deltaY) });
  };

  const eraseAt = (p: P) => {
    const r = 8 / viewRef.current.scale;
    const hits = elementsRef.current.filter((e) => e.type === 'poly' && e.smooth && !e.locked && distToPoly(e, p) < r + e.style.strokeWidth / 2).map((e) => e.id);
    if (hits.length) setEraseIds((cur) => Array.from(new Set([...cur, ...hits])));
  };

  const onDown = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (e.evt.button !== 0 || panMode || editing || locked || playing || cameraMode) return;
    const p = worldPos();
    if (tool === 'pencil') { if (pen.eraser) eraseAt(p); else setStroke([p.x, p.y]); return; }
    if (DRAW_TOOLS.includes(tool)) { const a = pt(p, tool === 'dimension', e.evt.altKey); setDraft({ tool, a, b: a }); return; }
    if (tool === 'select' && e.target === e.target.getStage()) {
      setMarquee({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
      if (!e.evt.shiftKey) onSelect([]);
    }
  };
  const onMove = (e: Konva.KonvaEventObject<MouseEvent>) => {
    const p = worldPos();
    if (stroke) {
      const lx = stroke[stroke.length - 2], ly = stroke[stroke.length - 1];
      if (Math.hypot(p.x - lx, p.y - ly) >= 2.5 / viewRef.current.scale) setStroke([...stroke, p.x, p.y]);
    } else if (tool === 'pencil' && pen.eraser && e.evt.buttons === 1) eraseAt(p);
    if (draft) {
      let q = pt(p, draft.tool === 'dimension', e.evt.altKey);
      if (LINE_TOOLS.includes(draft.tool) && e.evt.shiftKey) q = ortho(draft.a, q);
      setDraft({ ...draft, b: q });
    }
    if (marquee) setMarquee({ ...marquee, x1: p.x, y1: p.y });
  };
  const finishStroke = () => {
    const pts = stroke;
    setStroke(null);
    if (!pts || pts.length < 4) return;
    let q = pts;
    if (pen.sketchy) { // hand-drawn wobble
      q = pts.map((v, i) => v + (Math.sin(i * 12.9898 + pts[0]) * 43758.5453 % 1) * 1.6 - 0.8);
    }
    const xs = q.filter((_, i) => i % 2 === 0), ys = q.filter((_, i) => i % 2 === 1);
    const x0 = Math.min(...xs), y0 = Math.min(...ys);
    onCreate(createElement('poly', x0, y0, {
      points: q.map((v, i) => Math.round((v - (i % 2 === 0 ? x0 : y0)) * 10) / 10), closed: false, smooth: true,
      style: { ...(pen.color ? { stroke: pen.color } : {}), strokeWidth: pen.size, dash: 'solid' },
    }));
  };
  const onUp = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (stroke) finishStroke();
    if (eraseIds.length) { onRemove(eraseIds); setEraseIds([]); }
    if (draft) {
      const el = buildFromDraft(draft);
      if (el) { if (['text', 'callout', 'frame', 'math'].includes(el.type)) pendingEdit.current = el.id; onCreate(el); }
      setDraft(null);
    }
    if (marquee) {
      const r = { x: Math.min(marquee.x0, marquee.x1), y: Math.min(marquee.y0, marquee.y1), w: Math.abs(marquee.x1 - marquee.x0), h: Math.abs(marquee.y1 - marquee.y0) };
      setMarquee(null);
      if (r.w < 3 && r.h < 3) return;
      const hit0 = elementsRef.current.filter((el) => !el.locked && intersects(bboxOf(el), r));
      const hits = Array.from(new Set(hit0.flatMap(groupIds)));
      onSelect(e.evt.shiftKey ? Array.from(new Set([...selectedIds, ...hits])) : hits);
    }
  };
  const onStageDbl = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (!interactive || e.target !== e.target.getStage()) return;
    const p = worldPos();
    const hit = [...elementsRef.current].reverse().find((el) => isContainer(el) && intersects(bboxOf(el), { x: p.x, y: p.y, w: 1, h: 1 }));
    if (hit) beginEdit(hit, p);
  };

  const elDown = (el: CanvasElement, e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (!interactive || ('button' in e.evt && e.evt.button !== 0)) return;
    const shift = 'shiftKey' in e.evt && e.evt.shiftKey, alt = 'altKey' in e.evt && e.evt.altKey;
    const ids = alt || motion ? [el.id] : groupIds(el);
    if (shift) {
      const all = ids.every((i) => selectedIds.includes(i));
      onSelect(all ? selectedIds.filter((i) => !ids.includes(i)) : Array.from(new Set([...selectedIds, ...ids])));
    } else if (alt || !selectedIds.includes(el.id)) onSelect(ids);
  };
  /** double-click: first picks the single item inside a group, then edits it */
  const onElDbl = (el: CanvasElement, e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (!interactive || motion) return;
    e.cancelBubble = true;
    if (el.groupId && !(selectedIds.length === 1 && selectedIds[0] === el.id)) { onSelect([el.id]); return; }
    beginEdit(el, worldPos());
  };
  const onCtx = (e: Konva.KonvaEventObject<PointerEvent>) => {
    e.evt.preventDefault();
    if (!interactive) return;
    let n: Konva.Node | null = e.target;
    while (n && n.name() !== 'el') n = n.getParent();
    const id = n?.id();
    const el = id ? elementsRef.current.find((x) => x.id === id) : undefined;
    if (!el) { onSelect([]); return; }
    if (!selectedIds.includes(el.id)) onSelect(groupIds(el));
    onContext({ x: e.evt.clientX, y: e.evt.clientY });
  };

  const elDragStart = (el: CanvasElement) => {
    const st = stageRef.current;
    if (!st) return;
    const ids = selectedIds.includes(el.id) ? selectedIds : [el.id];
    const pos = new Map<string, P>();
    ids.forEach((id) => { const n = st.findOne('#' + id); if (n) pos.set(id, { x: n.x(), y: n.y() }); });
    dragStart.current = { pos };
  };
  /** centers: the sheet, the quarter of the sheet you are in, and the box/shape you are inside */
  const centerSnap = (el: CanvasElement, node: Konva.Node, moving: Map<string, P>) => {
    const b0 = bboxOf(el), dx0 = node.x() - el.x, dy0 = node.y() - el.y;
    const cx = b0.x + dx0 + b0.w / 2, cy = b0.y + dy0 + b0.h / 2, area = b0.w * b0.h;
    const sh = sheetAt(sheets, { x: cx, y: cy }), W = sh.width, H = sh.height, lx = cx - sh.x, ly = cy - sh.y, th = 8 / viewRef.current.scale;
    const xt: { v: number; a: number; b: number }[] = [{ v: sh.x + W / 2, a: sh.y, b: sh.y + H }, { v: sh.x + (lx < W / 2 ? W / 4 : (3 * W) / 4), a: sh.y + (ly < H / 2 ? 0 : H / 2), b: sh.y + (ly < H / 2 ? H / 2 : H) }];
    const yt: { v: number; a: number; b: number }[] = [{ v: sh.y + H / 2, a: sh.x, b: sh.x + W }, { v: sh.y + (ly < H / 2 ? H / 4 : (3 * H) / 4), a: sh.x + (lx < W / 2 ? 0 : W / 2), b: sh.x + (lx < W / 2 ? W / 2 : W) }];
    let host: Box | null = null;
    for (const c of elementsRef.current) {
      if (c.id === el.id || moving.has(c.id) || !isContainer(c)) continue;
      const cb = bboxOf(c);
      if (cb.w * cb.h > area && cx >= cb.x && cx <= cb.x + cb.w && cy >= cb.y && cy <= cb.y + cb.h && (!host || cb.w * cb.h < host.w * host.h)) host = cb;
    }
    if (host) { xt.push({ v: host.x + host.w / 2, a: host.y, b: host.y + host.h }); yt.push({ v: host.y + host.h / 2, a: host.x, b: host.x + host.w }); }
    const bx = xt.filter((t) => Math.abs(t.v - cx) <= th).sort((p, q) => Math.abs(p.v - cx) - Math.abs(q.v - cx))[0];
    const by = yt.filter((t) => Math.abs(t.v - cy) <= th).sort((p, q) => Math.abs(p.v - cy) - Math.abs(q.v - cy))[0];
    if (bx) node.x(node.x() + bx.v - cx);
    if (by) node.y(node.y() + by.v - cy);
    const next: Guide[] = [...(bx ? [{ x1: bx.v, y1: bx.a, x2: bx.v, y2: bx.b }] : []), ...(by ? [{ x1: by.a, y1: by.v, x2: by.b, y2: by.v }] : [])];
    const key = JSON.stringify(next);
    if (key !== guideKey.current) { guideKey.current = key; setGuides(next); }
  };
  const elDragMove = (el: CanvasElement, e: Konva.KonvaEventObject<DragEvent>) => {
    const ds = dragStart.current, st = stageRef.current;
    if (!ds || !st) return;
    const node = e.target;
    if (snap) { node.position({ x: sv(node.x()), y: sv(node.y()) }); centerSnap(el, node, ds.pos); }
    const s0 = ds.pos.get(el.id);
    if (!s0) return;
    const dx = node.x() - s0.x, dy = node.y() - s0.y;
    ds.pos.forEach((p, id) => { if (id !== el.id) st.findOne('#' + id)?.position({ x: p.x + dx, y: p.y + dy }); });
  };
  const elDragEnd = () => {
    const ds = dragStart.current, st = stageRef.current;
    dragStart.current = null;
    if (guideKey.current) { guideKey.current = ''; setGuides([]); }
    if (!ds || !st) return;
    const updates: CanvasElement[] = [];
    ds.pos.forEach((_, id) => {
      const n = st.findOne('#' + id), cur = elementsRef.current.find((x) => x.id === id);
      if (n && cur) updates.push({ ...cur, x: n.x(), y: n.y() });
    });
    if (motion) { onPose(updates.map((u) => ({ id: u.id, x: u.x, y: u.y, rotation: u.rotation }))); return; }
    onCommit(updates);
  };
  const transformEnd = () => {
    const tr = trRef.current;
    if (!tr) return;
    const updates: CanvasElement[] = [];
    tr.nodes().forEach((n) => {
      const cur = elementsRef.current.find((x) => x.id === n.id());
      if (!cur) return;
      const sx = n.scaleX(), sy = n.scaleY();
      n.scale({ x: 1, y: 1 });
      updates.push(bake({ ...cur, x: n.x(), y: n.y(), rotation: n.rotation() }, sx, sy));
    });
    if (motion) { onPose(updates.map((u) => ({ id: u.id, x: u.x, y: u.y, rotation: u.rotation }))); return; }
    onCommit(updates);
  };

  /* ── camera shots (GIF only) ── */
  const updateShot = (id: string, p: Partial<CameraShot>) => onShots(shots.map((s) => (s.id === id ? { ...s, ...p } : s)));

  /* ── imperative API ── */
  const fitRegion = (b: Box) => {
    const s = clamp(Math.min((size.w - 220) / b.w, (size.h - 240) / b.h), MIN_ZOOM, 2);
    applyView({ scale: s, x: (size.w - b.w * s) / 2 - b.x * s, y: (size.h - b.h * s) / 2 - b.y * s + 16 }, true);
  };
  const fitView = () => {
    const sb = sheetsBox(sheets), c = contentBounds(elementsRef.current);
    if (!c) return fitRegion(sb);
    const x0 = Math.min(sb.x, c.x), y0 = Math.min(sb.y, c.y);
    fitRegion({ x: x0, y: y0, w: Math.max(sb.x + sb.w, c.x + c.w) - x0, h: Math.max(sb.y + sb.h, c.y + c.h) - y0 });
  };
  const zoomBy = (f: number) => {
    const v = viewRef.current, ns = clamp(v.scale * f, MIN_ZOOM, MAX_ZOOM);
    const wx = (size.w / 2 - v.x) / v.scale, wy = (size.h / 2 - v.y) / v.scale;
    applyView({ scale: ns, x: size.w / 2 - wx * ns, y: size.h / 2 - wy * ns }, true);
  };
  const getCenter = () => { const v = viewRef.current; return { x: (size.w / 2 - v.x) / v.scale, y: (size.h / 2 - v.y) / v.scale }; };
  const panBy = (dx: number, dy: number) => {
    const v0 = viewRef.current, t0 = performance.now(), dur = 240;
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / dur), e = 1 - (1 - u) ** 3;
      applyView({ ...v0, x: v0.x + dx * e, y: v0.y + dy * e }, u >= 1);
      if (u < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  const snapshot = (opts: { maxSize?: number; annotate?: boolean } = {}): Snapshot => {
    const st = stageRef.current!;
    const { maxSize = 1280, annotate = true } = opts;
    const sc = st.scaleX();
    const vp = { x0: -st.x() / sc, y0: -st.y() / sc, x1: (st.width() - st.x()) / sc, y1: (st.height() - st.y()) / sc };
    const ui = uiRef.current;
    ui?.visible(false);
    const layer = new Konva.Layer({ listening: false });
    if (annotate) {
      st.add(layer);
      const fs = 11 / sc;
      const tag = (x: number, y: number, text: string, fg: string) => {
        const l = new Konva.Label({ x, y });
        l.add(new Konva.Tag({ fill: 'rgba(0,0,0,0.72)' }));
        l.add(new Konva.Text({ text, fontSize: fs, fill: fg, padding: 2 / sc, fontFamily: 'monospace' }));
        layer.add(l);
      };
      const step = [50, 100, 200, 250, 500, 1000, 2000].find((s) => s * sc >= 100) ?? 5000;
      const xs: number[] = [], ys: number[] = [];
      for (let gx = Math.ceil(vp.x0 / step) * step; gx <= vp.x1; gx += step) xs.push(gx);
      for (let gy = Math.ceil(vp.y0 / step) * step; gy <= vp.y1; gy += step) ys.push(gy);
      const dash = [6 / sc, 6 / sc];
      xs.forEach((gx) => { layer.add(new Konva.Line({ points: [gx, vp.y0, gx, vp.y1], stroke: '#ff2d95', strokeWidth: 1 / sc, dash, opacity: 0.55 })); tag(gx + 2 / sc, vp.y0 + 2 / sc, String(gx), '#ffe600'); });
      ys.forEach((gy) => { layer.add(new Konva.Line({ points: [vp.x0, gy, vp.x1, gy], stroke: '#ff2d95', strokeWidth: 1 / sc, dash, opacity: 0.55 })); tag(vp.x0 + 2 / sc, gy + 2 / sc, String(gy), '#ffe600'); });
      if (xs.length * ys.length <= 30) xs.forEach((gx) => ys.forEach((gy) => tag(gx + 3 / sc, gy + 3 / sc + fs * 1.6, `${gx},${gy}`, '#ffffff')));
      elementsRef.current.forEach((el) => {
        const b = bboxOf(el);
        if (!intersects(b, { x: vp.x0, y: vp.y0, w: vp.x1 - vp.x0, h: vp.y1 - vp.y0 })) return;
        layer.add(new Konva.Rect({ x: b.x, y: b.y, width: b.w, height: b.h, stroke: '#00e5ff', strokeWidth: 1 / sc, dash: [4 / sc, 3 / sc] }));
        tag(b.x, b.y - fs * 1.7, el.id, '#00e5ff');
      });
    }
    const pr = Math.min(1, maxSize / Math.max(st.width(), st.height()));
    const dataUrl = st.toDataURL({ pixelRatio: pr, mimeType: 'image/png' });
    layer.destroy();
    ui?.visible(true);
    return { dataUrl, width: Math.round(st.width() * pr), height: Math.round(st.height() * pr), viewport: vp };
  };

  /**
   * Off-screen style rendering. All exports/previews run one after another (queue) so they never fight over the stage.
   * The stage is temporarily set to the region, each frame is drawn, then everything is restored.
   */
  const enqueue = <T,>(job: () => Promise<T>): Promise<T> => { const p = queue.current.then(job, job); queue.current = p.catch(() => undefined); return p; };
  const renderCore = (o: RenderOpts, onFrame: (cv: HTMLCanvasElement, i: number, n: number) => Promise<void> | void) => enqueue(async () => {
    const st = stageRef.current;
    if (!st) return;
    const w = Math.max(1, Math.round(o.region.w)), h = Math.max(1, Math.round(o.region.h));
    const prev = { w: st.width(), h: st.height(), x: st.x(), y: st.y(), s: st.scaleX() };
    const ui = uiRef.current, decor = decorRef.current;
    ui?.visible(false); decor?.visible(o.rulers);
    renderMode.current = o.background === 'solid' ? 'plain' : 'export';
    st.size({ width: w, height: h });
    try {
      const pr = Math.min(4, o.maxSide / Math.max(w, h));
      const n = o.animate ? Math.max(2, Math.round(o.duration * o.fps)) : 1;
      const full = { cx: o.region.x + w / 2, cy: o.region.y + h / 2, w };
      for (let i = 0; i < n; i++) {
        if (o.cancelled?.()) break;
        const t = i / o.fps;
        st.scale({ x: 1, y: 1 }); st.position({ x: -o.region.x, y: -o.region.y });
        if (o.animate) applyFrame(st, elementsRef.current, t, clipsRef.current); else resetFrame(st, elementsRef.current, clipsRef.current);
        if (o.animate && o.shots?.length) applyCamera(st, { w, h }, cameraAt(o.shots, t, full, o.camReturn ?? true));
        await onFrame(st.toCanvas({ pixelRatio: pr }) as HTMLCanvasElement, i, n);
        o.onProgress?.(i + 1, n);
        if (n > 1 && i % 2 === 1) await new Promise((r) => setTimeout(r, 0));
      }
    } finally {
      renderMode.current = 'board';
      resetFrame(st, elementsRef.current, clipsRef.current);
      st.size({ width: prev.w, height: prev.h }); st.scale({ x: prev.s, y: prev.s }); st.position({ x: prev.x, y: prev.y });
      ui?.visible(true); decor?.visible(true);
      st.batchDraw();
    }
  });

  const renderFrames: CanvasHandle['renderFrames'] = async (o) => {
    const out: HTMLCanvasElement[] = [];
    await renderCore(o, (cv) => { out.push(cv); });
    return out;
  };
  const exportImage: CanvasHandle['exportImage'] = async (o) => {
    let url: string | null = null;
    const w = Math.round(o.region.w), h = Math.round(o.region.h);
    await renderCore({ region: o.region, background: o.background, rulers: o.rulers, animate: false, fps: 1, duration: 0, maxSide: Math.min(o.scale * Math.max(w, h), 16000) }, (cv) => {
      url = cv.toDataURL(o.format === 'jpeg' ? 'image/jpeg' : 'image/png', 0.95);
    });
    return url;
  };
  const exportGif: CanvasHandle['exportGif'] = async (o) => {
    // gifenc ships ESM + UMD; depending on the bundler the functions are on the module or on `default`
    const mod = await import('gifenc');
    const lib = typeof mod.GIFEncoder === 'function' ? mod : (mod as unknown as { default: typeof mod }).default;
    const { GIFEncoder, quantize, applyPalette } = lib;
    const gif = GIFEncoder();
    await renderCore({ ...o, animate: true }, (cv) => {
      const { data, width, height } = cv.getContext('2d')!.getImageData(0, 0, cv.width, cv.height);
      const palette = quantize(data, 256);
      gif.writeFrame(applyPalette(data, palette), width, height, { palette, delay: Math.round(1000 / o.fps) });
    });
    gif.finish();
    return new Blob([gif.bytes() as unknown as BlobPart], { type: 'image/gif' });
  };

  /* live preview: plays once, then stops (also used for the "watch it being drawn" reveal) */
  useEffect(() => {
    if (!playing) return;
    const st = stageRef.current;
    if (!st) return;
    const base = elementsRef.current;
    const els = revealRef.current ? base.map((e) => (revealRef.current![e.id] ? { ...e, anim: revealRef.current![e.id] } : e)) : base;
    const dur = Math.max(1.5, totalDuration(els, clipsRef.current));
    let raf = 0;
    const t0 = performance.now();
    applyFrame(st, els, 0, clipsRef.current);
    const tick = (now: number) => {
      const t = (now - t0) / 1000;
      if (t >= dur) { onPlayEnd(); return; }
      applyFrame(st, els, t, clipsRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); resetFrame(st, els, clipsRef.current); st.batchDraw(); };
  }, [playing]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    handleRef.current = { snapshot, exportImage, renderFrames, exportGif, panBy, fitView, fitRegion, zoomBy, getCenter };
    return () => { handleRef.current = null; };
  });

  const cursor = panning ? 'grabbing' : panMode ? 'grab' : locked ? 'not-allowed' : drawing ? 'crosshair' : 'default';
  const acc = palette.accent;
  const inv = 1 / view.scale;

  const draftText = (d: Draft): string | null => {
    const dx = d.b.x - d.a.x, dy = d.b.y - d.a.y;
    if (LINE_TOOLS.includes(d.tool)) return formatMeasure(Math.hypot(dx, dy), d.tool === 'dimension' ? board.unit : 'px');
    if (BOX_TOOLS.includes(d.tool)) return `${Math.round(Math.abs(dx))} × ${Math.round(Math.abs(dy))} px`;
    return null;
  };
  const tagEl = (x: number, y: number, text: string) => (
    <Label x={x} y={y}>
      <Tag fill={acc} />
      <Text text={text} fontSize={12 * inv} fill={palette.dark ? '#111' : '#fff'} padding={4 * inv} fontFamily={MONO} />
    </Label>
  );

  const ink = palette.ink, bgc = palette.bg;
  const rows: [string, 'title' | 'date' | 'author', string][] = [['PROJECT', 'title', project.title], ['DATE', 'date', project.date], ['MADE BY', 'author', project.author]];
  const dbl = (fn: () => void) => ({ onDblClick: fn, onDblTap: fn });
  const renderBlock = (sh: Sheet) => {
    const layout = sheetLayout(sheetMeta(project, sh)), blk = layout.block;
    if (!blk) return null;
    return (
      <Group key={sh.id} x={sh.x + blk.x} y={sh.y + blk.y}>
        <Rect width={blk.w} height={blk.h} fill={alpha(bgc, 0.92)} stroke={alpha(ink, 0.9)} strokeWidth={1.5} />
        {layout.headerH > 0 && (
          <Group {...dbl(() => beginProject('header', sh))}>
            <Rect width={blk.w} height={layout.headerH} fill={alpha(ink, 0.12)} />
            <Text x={8} width={blk.w - 16} height={layout.headerH} verticalAlign="middle" wrap="none" ellipsis letterSpacing={1} fontStyle="bold" fontFamily={SANS}
              text={project.header || 'ADD A HEADER'} fontSize={fitFont(project.header || 'ADD A HEADER', blk.w - 16, 26 * layout.k, 8, 0.7)} fill={project.header ? ink : alpha(ink, 0.35)} />
          </Group>
        )}
        {project.showTitleBlock && (
          <>
            {layout.headerH > 0 && <Line points={[0, layout.headerH, blk.w, layout.headerH]} stroke={alpha(ink, 0.7)} strokeWidth={1.2} />}
            <Line points={[layout.labelW, layout.headerH, layout.labelW, blk.h]} stroke={alpha(ink, 0.6)} strokeWidth={1} />
            {rows.map(([lab, key, val], i) => (
              <Group key={key} y={layout.headerH + i * layout.rowH} {...dbl(() => beginProject(key, sh))}>
                {i > 0 && <Line points={[0, 0, blk.w, 0]} stroke={alpha(ink, 0.6)} strokeWidth={1} />}
                <Rect width={blk.w} height={layout.rowH} fill="rgba(0,0,0,0.004)" />
                <Text x={6} width={layout.labelW - 8} height={layout.rowH} verticalAlign="middle" text={lab} fontFamily={MONO} fontSize={Math.max(6, Math.round(10 * layout.k))} letterSpacing={0.5} fill={alpha(ink, 0.75)} />
                <Text x={layout.labelW + 6} width={blk.w - layout.labelW - 12} height={layout.rowH} verticalAlign="middle" wrap="none" ellipsis
                  text={val || '—'} fontFamily={MONO} fontSize={fitFont(val || 'xxxxxxxx', blk.w - layout.labelW - 16, 14 * layout.k, 7)} fill={val ? ink : alpha(ink, 0.35)} />
              </Group>
            ))}
          </>
        )}
      </Group>
    );
  };
  const penColor = pen.color ?? ink;

  return (
    <div
      ref={wrapRef} className="absolute inset-0 overflow-hidden" style={{ cursor }}
      onMouseDown={(e) => { if (e.button === 1) { e.preventDefault(); panRef.current = { sx: e.clientX, sy: e.clientY, vx: viewRef.current.x, vy: viewRef.current.y }; setPanning(true); } }}
      onAuxClick={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (locked) return;
        const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'));
        if (!files.length) return;
        stageRef.current?.setPointersPositions(e.nativeEvent);
        onDropFiles(files, worldPos());
      }}
    >
      <Stage
        ref={stageRef} width={size.w} height={size.h} x={view.x} y={view.y} scaleX={view.scale} scaleY={view.scale}
        draggable={panMode}
        onDragEnd={(e) => { if (e.target === e.target.getStage()) applyView({ ...viewRef.current, x: e.target.x(), y: e.target.y() }, true); }}
        onWheel={onWheel} onMouseDown={onDown} onMouseMove={onMove} onMouseUp={onUp} onDblClick={onStageDbl} onContextMenu={onCtx}
      >
        <Layer listening={false}>
          <Shape listening={false} sceneFunc={(ctx, shape) => drawBoard(ctx, shape, palette, board, sheets, renderMode.current)} />
        </Layer>

        <Layer ref={decorRef} listening={false}>
          <Shape listening={false} sceneFunc={(ctx, shape) => drawSheets(ctx, shape, palette, project, sheets, board.unit)} />
        </Layer>

        <Layer listening={!locked}>
          {sheets.map(renderBlock)}
        </Layer>

        <Layer listening={!locked}>
          {ghosts.map((el) => (
            <Group key={`ghost-${el.id}`} x={el.x} y={el.y} rotation={el.rotation} opacity={0.22} listening={false}><ElementBody el={el} t={palette} unit={board.unit} /></Group>
          ))}
          {shown.map((el) => (
            <Group
              key={`${el.id}-${fontTick}`} id={el.id} name="el" x={el.x} y={el.y} rotation={el.rotation}
              opacity={eraseIds.includes(el.id) ? 0.2 : motionDim(el) ? el.style.opacity * 0.3 : el.style.opacity}
              listening={!motionDim(el)} draggable={interactive && !el.locked}
              onMouseDown={(e) => elDown(el, e)} onTouchStart={(e) => elDown(el, e)}
              onDragStart={() => elDragStart(el)} onDragMove={(e) => elDragMove(el, e)} onDragEnd={elDragEnd}
              onDblClick={(e) => onElDbl(el, e)} onDblTap={(e) => onElDbl(el, e)}
            >
              <ElementBody el={el} t={palette} unit={board.unit} />
            </Group>
          ))}
        </Layer>

        <Layer ref={uiRef}>
          {guides.map((g, i) => <Line key={i} points={[g.x1, g.y1, g.x2, g.y2]} stroke={acc} strokeWidth={inv} dash={[6 * inv, 4 * inv]} listening={false} />)}

          {stroke && <Line points={stroke} stroke={penColor} strokeWidth={pen.size} tension={0.45} lineCap="round" lineJoin="round" listening={false} />}

          {draft && (LINE_TOOLS.includes(draft.tool) && draft.tool !== 'callout'
            ? <Line points={[draft.a.x, draft.a.y, draft.b.x, draft.b.y]} stroke={acc} strokeWidth={1.5 * inv} dash={[6 * inv, 4 * inv]} />
            : draft.tool === 'callout'
              ? <Arrow points={[draft.b.x, draft.b.y, draft.a.x, draft.a.y]} stroke={acc} fill={acc} strokeWidth={1.5 * inv} />
              : BOX_TOOLS.includes(draft.tool) &&
                <Rect x={Math.min(draft.a.x, draft.b.x)} y={Math.min(draft.a.y, draft.b.y)} width={Math.abs(draft.b.x - draft.a.x)} height={Math.abs(draft.b.y - draft.a.y)}
                  stroke={acc} strokeWidth={1.5 * inv} dash={[6 * inv, 4 * inv]} />)}
          {draft && draftText(draft) && tagEl(draft.b.x + 12 * inv, draft.b.y + 12 * inv, draftText(draft)!)}

          {marquee && (
            <Rect x={Math.min(marquee.x0, marquee.x1)} y={Math.min(marquee.y0, marquee.y1)} width={Math.abs(marquee.x1 - marquee.x0)} height={Math.abs(marquee.y1 - marquee.y0)}
              stroke={acc} strokeWidth={inv} dash={[4 * inv, 3 * inv]} fill={alpha(acc, 0.08)} />
          )}

          <Transformer
            ref={trRef} rotationSnaps={[0, 45, 90, 135, 180, 225, 270, 315]} rotationSnapTolerance={5}
            borderStroke={acc} anchorStroke={acc} anchorFill={palette.bg} anchorSize={9} borderDash={[4, 3]} anchorCornerRadius={0}
            resizeEnabled={!motion} boundBoxFunc={(o, n) => (n.width < 8 || n.height < 8 ? o : n)} onTransformEnd={transformEnd}
          />

          {single && interactive && (single.type === 'line' || single.type === 'dimension') && [0, 1].map((i) => (
            <Circle
              key={`${single.id}-h${i}`} x={single.x + single.points[i * 2]} y={single.y + single.points[i * 2 + 1]}
              radius={6 * inv} fill={acc} stroke="#000" strokeWidth={inv} draggable
              onDragMove={(e) => {
                const other = { x: single.x + single.points[(1 - i) * 2], y: single.y + single.points[(1 - i) * 2 + 1] };
                let q = pt({ x: e.target.x(), y: e.target.y() }, single.type === 'dimension', e.evt.altKey);
                if (e.evt.shiftKey) q = ortho(other, q);
                e.target.position(q);
                const pts = [...single.points] as typeof single.points;
                pts[i * 2] = q.x - single.x; pts[i * 2 + 1] = q.y - single.y;
                onCommit([{ ...single, points: pts }], `handle:${single.id}`);
              }}
            />
          ))}
          {single && interactive && single.type === 'callout' && (
            <Circle
              x={single.x + single.target[0]} y={single.y + single.target[1]} radius={6 * inv} fill={acc} stroke="#000" strokeWidth={inv} draggable
              onDragMove={(e) => {
                const q = { x: sv(e.target.x()), y: sv(e.target.y()) };
                e.target.position(q);
                onCommit([{ ...single, target: [q.x - single.x, q.y - single.y] }], `handle:${single.id}`);
              }}
            />
          )}

          {cameraMode && (
            <>
              {shots.length > 0 && <Line points={shots.flatMap((s) => [s.x + s.w / 2, s.y + s.h / 2])} stroke={acc} strokeWidth={1.5 * inv} dash={[3 * inv, 6 * inv]} listening={false} />}
              {shots.map((s, i) => (
                <Group key={s.id}>
                  <Rect
                    id={`shot-${s.id}`} x={s.x} y={s.y} width={s.w} height={s.h} draggable
                    stroke={acc} strokeWidth={2 * inv} dash={[8 * inv, 5 * inv]} fill={alpha(acc, shotSel === s.id ? 0.1 : 0.04)}
                    onMouseDown={() => setShotSel(s.id)}
                    onDragEnd={(e) => updateShot(s.id, { x: Math.round(e.target.x()), y: Math.round(e.target.y()) })}
                    onTransformEnd={(e) => { const n = e.target; const w = Math.round(n.width() * n.scaleX()); n.scale({ x: 1, y: 1 }); updateShot(s.id, { x: Math.round(n.x()), y: Math.round(n.y()), w, h: Math.round(w * (s.h / s.w)) }); }}
                  />
                  <Circle x={s.x + s.w / 2} y={s.y + s.h / 2} radius={4 * inv} fill={acc} listening={false} />
                  {tagEl(s.x, s.y - 24 * inv, `CAM ${i + 1}  ·  ${((sheets.find((x) => x.id === s.sheetId) ?? sheets[0]).width / s.w).toFixed(1)}×`)}
                </Group>
              ))}
              <Transformer ref={camTrRef} rotateEnabled={false} keepRatio flipEnabled={false} anchorCornerRadius={0}
                enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right']} borderStroke={acc} anchorStroke={acc} anchorFill={palette.bg} anchorSize={10}
                boundBoxFunc={(o, n) => (n.width < 60 ? o : n)} />
            </>
          )}
        </Layer>
      </Stage>

      {editing && (
        <textarea
          ref={taRef} defaultValue={editing.value} placeholder={editing.placeholder} wrap={editing.multiline ? 'soft' : 'off'} spellCheck={false}
          onBlur={commitEdit}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') { skipCommit.current = true; setEditing(null); }
            else if (e.key === 'Enter' && (!editing.multiline || e.ctrlKey || e.metaKey)) { e.preventDefault(); taRef.current?.blur(); }
          }}
          className="absolute z-10 resize-none outline-none"
          style={{
            left: view.x + editing.rect.x * view.scale, top: view.y + editing.rect.y * view.scale,
            width: Math.max(40, editing.rect.w * view.scale), height: Math.max(editing.fontSize * view.scale * 1.7, editing.rect.h * view.scale),
            fontSize: editing.fontSize * view.scale, fontFamily: editing.fontFamily, color: editing.color,
            lineHeight: editing.multiline ? 1.25 : `${Math.max(editing.fontSize * view.scale * 1.7, editing.rect.h * view.scale)}px`,
            background: alpha(palette.bg, 0.94), border: `1px dashed ${acc}`, padding: editing.multiline ? '0 2px' : '0 6px', overflow: 'hidden',
          }}
        />
      )}
    </div>
  );
}
