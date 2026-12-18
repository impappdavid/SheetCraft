import { z } from 'zod';

/* ───────────────────────── Core scalar types ───────────────────────── */
export type ThemeId = 'cyanotype' | 'slate' | 'vellum' | 'white';
export type DashStyle = 'solid' | 'dashed' | 'dotted';
export type ImageFilter = 'none' | 'cyanotype' | 'invert' | 'edges';
export type Tool = 'select' | 'pan' | 'pencil' | 'frame' | 'ellipse' | 'triangle' | 'line' | 'dimension' | 'callout' | 'text' | 'math' | 'table';

export interface Box { x: number; y: number; w: number; h: number }
export type Pt4 = [number, number, number, number];

export type BoardStyle = 'grid' | 'dots' | 'crosses' | 'lines' | 'isometric' | 'plain';
export type BoardUnit = 'px' | 'mm' | 'cm' | 'in';
export interface BoardSettings { bg: string; style: BoardStyle; minor: number; vignette: boolean; unit: BoardUnit }

/** The project = one fixed sheet (0,0)-(width,height) with a header, a title block and rulers around it. */
export interface ProjectMeta {
  id: string;
  title: string; date: string; author: string; header: string;
  width: number; height: number;
  showHeader: boolean; showTitleBlock: boolean; showRulers: boolean;
}

/** `stroke` / `color` / `fill` left undefined => follow the board ink (fill: none). */
export interface ElementStyle {
  stroke?: string;
  strokeWidth: number;
  dash: DashStyle;
  fill?: string;
  fillOpacity: number;
  opacity: number;
  fontFamily: string;
  fontSize: number;
  color?: string;
  align: 'left' | 'center' | 'right';
  /** optional outline: around the box, or around the letters (text only) */
  border?: 'none' | 'box' | 'text';
}

export type AnimType = 'none' | 'typewriter' | 'fade' | 'slide' | 'draw' | 'pulse' | 'blink';
/** Per-element animation (times in seconds). pulse / blink repeat every `duration`. */
export interface Anim { type: AnimType; start: number; duration: number }

/* ───────────────────────── Elements (z-order = array order) ───────────────────────── */
interface BaseElement {
  id: string;
  name?: string;
  /** Elements sharing a groupId select and move together (right-click → Group / Ungroup). */
  groupId?: string;
  anim?: Anim;
  x: number;
  y: number;
  rotation: number;
  locked?: boolean;
  style: ElementStyle;
}
export interface FrameElement extends BaseElement { type: 'frame'; width: number; height: number; title?: string; headerHeight: number }
export interface ShapeElement extends BaseElement { type: 'rect' | 'ellipse' | 'triangle'; width: number; height: number }
/** polygon / polyline; `smooth` rounds the corners (used for pencil strokes and curves) */
export interface PolyElement extends BaseElement { type: 'poly'; points: number[]; closed: boolean; smooth?: boolean }
export interface LineElement extends BaseElement { type: 'line'; points: Pt4 }
/** label '' = auto: shows the measured length. Any text = custom override. */
export interface DimensionElement extends BaseElement { type: 'dimension'; points: Pt4; label: string }
export interface CalloutElement extends BaseElement { type: 'callout'; text: string; width: number; target: [number, number] }
/** autoWidth: the box grows with the text. Resizing it (or turning the switch off) makes the width custom. */
export interface TextElement extends BaseElement { type: 'text'; text: string; width: number; autoWidth?: boolean }
export interface MathElement extends BaseElement { type: 'math'; latex: string }
export interface ImageElement extends BaseElement { type: 'image'; assetId: string; width: number; height: number; filter: ImageFilter }
export interface TableElement extends BaseElement { type: 'table'; rows: string[][]; width: number; rowHeight: number; header: boolean }

export type CanvasElement =
  | FrameElement | ShapeElement | PolyElement | LineElement | DimensionElement | CalloutElement
  | TextElement | MathElement | ImageElement | TableElement;
export type ElementType = CanvasElement['type'];

/** GIF camera: the frame (x, y, width; height follows the sheet's aspect) the camera glides to. */
export interface CameraShot { id: string; x: number; y: number; w: number; h: number; sheetId?: string; move: number; hold: number }
export interface PenSettings { color?: string; size: number; sketchy: boolean; eraser: boolean }

/** One canvas (page) of the project. Several sit side by side on the infinite board. */
export interface Sheet { id: string; name: string; x: number; y: number; width: number; height: number }
/** Pose of one piece in a motion frame, relative to its original position. */
export interface Pose { dx: number; dy: number; drot: number }
export type FramePoses = Record<string, Pose>;
/** Frame-by-frame motion of one group. frames[0] is the original drawing. */
export interface MotionClip { id: string; groupId: string; start: number; frameDur: number; smooth: boolean; loop: boolean; frames: FramePoses[] }

export interface ProjectDoc { version: 1; board: BoardSettings; project: ProjectMeta; sheets: Sheet[]; camera: CameraShot[]; motion: MotionClip[]; elements: CanvasElement[] }
export interface ProjectFile extends ProjectDoc { assets: Record<string, string> }

/* ───────────────────────── Canvas <-> app contracts ───────────────────────── */
export interface CanvasView { x: number; y: number; scale: number }
export interface Snapshot {
  dataUrl: string; width: number; height: number;
  viewport: { x0: number; y0: number; x1: number; y1: number };
}
export interface RenderOpts {
  region: Box; background: 'board' | 'solid'; rulers: boolean;
  animate: boolean; fps: number; duration: number;
  /** longest side of the output in px */ maxSide: number;
  shots?: CameraShot[]; camReturn?: boolean;
  cancelled?: () => boolean; onProgress?: (done: number, total: number) => void;
}
export interface CanvasHandle {
  snapshot(opts?: { maxSize?: number; annotate?: boolean }): Snapshot;
  exportImage(opts: { format: 'png' | 'jpeg'; scale: number; region: Box; background: 'board' | 'solid'; rulers: boolean }): Promise<string | null>;
  /** Frames at preview resolution (animate=false → one still frame). */
  renderFrames(opts: RenderOpts): Promise<HTMLCanvasElement[]>;
  exportGif(opts: RenderOpts): Promise<Blob | null>;
  panBy(dx: number, dy: number): void;
  fitView(): void;
  fitRegion(b: Box): void;
  zoomBy(factor: number): void;
  getCenter(): { x: number; y: number };
}

export interface ChatMessage { id: string; role: 'user' | 'assistant'; text: string; actions?: string[]; snapshotUrl?: string; error?: boolean; via?: 'voice' | 'text' }

/* ───────────────────────── AI tool actions (validated with zod) ───────────────────────── */
const n = z.coerce.number(); // small local models sometimes emit numbers as strings
export const ThemeEnum = z.enum(['cyanotype', 'slate', 'vellum', 'white']);

const look = {
  fill: z.union([z.boolean(), z.string()]).nullish(),
  stroke: z.string().nullish(),
  width: n.nullish(),
  dash: z.boolean().nullish(),
};
/** Shapes of the `draw` action live on a small grid (default 100 x 100) so the model never has to think in pixels. */
export const ShapeSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('circle'), cx: n, cy: n, r: n, ...look }),
  z.object({ t: z.literal('ellipse'), cx: n, cy: n, rx: n, ry: n, ...look }),
  z.object({ t: z.literal('rect'), x: n, y: n, w: n, h: n, ...look }),
  z.object({ t: z.literal('line'), x1: n, y1: n, x2: n, y2: n, ...look }),
  z.object({ t: z.literal('poly'), points: z.array(n), closed: z.boolean().nullish(), ...look }),
  z.object({ t: z.literal('curve'), points: z.array(n), closed: z.boolean().nullish(), ...look }),
  z.object({ t: z.literal('tri'), cx: n, top: n, w: n, h: n, ...look }),
  z.object({ t: z.literal('star'), cx: n, cy: n, r: n, points: n.nullish(), inner: n.nullish(), ...look }),
  z.object({ t: z.literal('ngon'), cx: n, cy: n, r: n, n: n, ...look }),
  z.object({ t: z.literal('text'), x: n, y: n, text: z.string(), size: n.nullish(), ...look }),
]);
export type DrawShape = z.infer<typeof ShapeSchema>;

export const ActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('add_text'), text: z.string(), x: n.nullish(), y: n.nullish(), width: n.nullish(), fontSize: n.nullish() }),
  z.object({ action: z.literal('add_note'), title: z.string().nullish(), lines: z.array(z.string()).nullish(), text: z.string().nullish(), x: n.nullish(), y: n.nullish(), width: n.nullish(), bullets: z.boolean().nullish() }),
  z.object({ action: z.literal('add_math'), latex: z.string(), x: n.nullish(), y: n.nullish(), fontSize: n.nullish() }),
  z.object({ action: z.literal('add_frame'), x: n, y: n, width: n, height: n, title: z.string().nullish(), dashed: z.boolean().nullish() }),
  z.object({ action: z.literal('add_shape'), shape: z.enum(['ellipse', 'triangle', 'rect']), x: n, y: n, width: n, height: n }),
  z.object({ action: z.literal('add_line'), x1: n, y1: n, x2: n, y2: n }),
  z.object({ action: z.literal('add_dimension'), x1: n, y1: n, x2: n, y2: n, label: z.string().nullish() }),
  z.object({
    action: z.literal('add_callout'), text: z.string(),
    labelX: n.nullish(), labelY: n.nullish(), targetX: n.nullish(), targetY: n.nullish(),
    imageId: z.string().nullish(), u: n.nullish(), v: n.nullish(),
  }),
  z.object({ action: z.literal('add_table'), rows: z.array(z.array(z.coerce.string())), x: n.nullish(), y: n.nullish(), width: n.nullish(), header: z.boolean().nullish() }),
  z.object({
    action: z.literal('draw'), subject: z.string().nullish(), plan: z.string().nullish(), template: z.string().nullish(),
    title: z.string().nullish(), frame: z.boolean().nullish(), sketch: z.boolean().nullish(),
    x: n.nullish(), y: n.nullish(), width: n.nullish(), height: n.nullish(), grid: z.array(n).nullish(), shapes: z.array(z.unknown()).nullish(),
  }),
  z.object({ action: z.literal('update_element'), id: z.string(), props: z.record(z.string(), z.unknown()) }),
  z.object({ action: z.literal('delete_element'), id: z.string() }),
  z.object({ action: z.literal('set_theme'), theme: ThemeEnum }),
  z.object({ action: z.literal('set_project'), title: z.string().nullish(), header: z.string().nullish(), date: z.string().nullish(), author: z.string().nullish() }),
  z.object({ action: z.literal('arrange'), columns: n.nullish(), order: z.array(z.string()).nullish() }),
  z.object({ action: z.literal('animate'), id: z.string(), type: z.enum(['none', 'typewriter', 'fade', 'slide', 'draw', 'pulse', 'blink']), start: n.nullish(), duration: n.nullish() }),
]);
export type Action = z.infer<typeof ActionSchema>;

export const AgentReplySchema = z.object({
  reply: z.string().default(''),
  actions: z.array(z.unknown()).default([]),
});
