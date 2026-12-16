import type Konva from 'konva';
import type { Anim, AnimType, CameraShot, CanvasElement, ElementType, FramePoses, MotionClip } from '@/types/canvas';

export const ANIM_LABELS: [AnimType, string][] = [
  ['none', 'None'], ['typewriter', 'Typewriter (writing)'], ['fade', 'Fade in'], ['slide', 'Slide in'], ['draw', 'Draw outline'], ['pulse', 'Pulse (loop)'], ['blink', 'Blink (loop)'],
];
export const ANIM_DEFAULTS: Record<AnimType, { duration: number }> = {
  none: { duration: 1 }, typewriter: { duration: 2 }, fade: { duration: 1 }, slide: { duration: 1 }, draw: { duration: 1.5 }, pulse: { duration: 1 }, blink: { duration: 1 },
};
const COMMON: AnimType[] = ['fade', 'slide', 'pulse', 'blink'];
/** Only effects that really work for that kind of element. */
export function allowedAnims(type: ElementType): AnimType[] {
  switch (type) {
    case 'text': case 'callout': return ['typewriter', ...COMMON];
    case 'math': case 'image': case 'table': return COMMON;
    default: return ['draw', ...COMMON];
  }
}
export const isLooping = (t: AnimType) => t === 'pulse' || t === 'blink';
export const animated = (els: CanvasElement[]) => els.filter((e) => e.anim && e.anim.type !== 'none' && allowedAnims(e.type).includes(e.anim.type));

/** Length of the whole clip: every one-shot animation finished (+ hold), looping ones play twice. */
export function totalDuration(els: CanvasElement[], clips: MotionClip[] = []): number {
  let end = 0, any = false;
  for (const e of animated(els)) { any = true; end = Math.max(end, e.anim!.start + e.anim!.duration * (isLooping(e.anim!.type) ? 2 : 1)); }
  for (const c of clips) if (c.frames.length > 1) { any = true; end = Math.max(end, c.start + c.frames.length * c.frameDur * (c.loop ? 2 : 1)); }
  return any ? Math.max(2, Math.ceil((end + 0.5) * 2) / 2) : 0;
}

/** Timeline for the "watch it being drawn" effect after the AI adds things. */
export function buildReveal(news: CanvasElement[]): Record<string, Anim> {
  const out: Record<string, Anim> = {};
  const step = Math.min(0.14, 3.5 / Math.max(1, news.length));
  let t = 0;
  for (const e of news) {
    if (e.type === 'text' || e.type === 'callout') { const d = Math.max(0.5, Math.min(3, e.text.length / 38)); out[e.id] = { type: 'typewriter', start: t, duration: d }; t += d; }
    else if (e.type === 'math' || e.type === 'image' || e.type === 'table') { out[e.id] = { type: 'fade', start: t, duration: 0.5 }; t += 0.35; }
    else { out[e.id] = { type: 'draw', start: t, duration: 0.45 }; t += step; }
  }
  return out;
}

const c01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (p: number) => 1 - (1 - p) ** 3;
const fullText = (e: CanvasElement): string | null => (e.type === 'text' || e.type === 'callout' ? e.text : null);

function shapesOf(g: Konva.Group): Konva.Shape[] {
  return (g.find('Shape') as unknown as Konva.Shape[]).filter((n) => n.className !== 'Text' && n.className !== 'Image');
}
function pathLength(n: Konva.Shape): number {
  if (n.className === 'Line' || n.className === 'Arrow') {
    const p = (n as Konva.Line).points();
    let L = 0;
    for (let i = 2; i < p.length; i += 2) L += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
    return (n as Konva.Line).closed() ? L + Math.hypot(p[0] - p[p.length - 2], p[1] - p[p.length - 1]) : L;
  }
  const r = n.getSelfRect();
  return n.className === 'Ellipse' ? Math.PI * (r.width + r.height) * 0.78 : 2 * (r.width + r.height);
}

/** Puts one element back to its real, un-animated look. */
function restore(g: Konva.Group, e: CanvasElement) {
  g.x(e.x); g.y(e.y); g.rotation(e.rotation); g.scale({ x: 1, y: 1 }); g.opacity(e.style.opacity);
  const t = fullText(e);
  if (t != null) { const tn = g.findOne('Text') as Konva.Text | undefined; if (tn) tn.text(t); }
  shapesOf(g).forEach((n) => {
    const d0 = n.getAttr('_d0') as number[] | undefined;
    if (d0) { n.dash(d0); n.dashOffset(0); n.fillEnabled(true); }
  });
  (g.find('Text') as unknown as Konva.Text[]).forEach((n) => n.opacity(1));
}

/* ── frame-by-frame motion of a group ── */
const smooth = (u: number) => u * u * (3 - 2 * u);
function lerpPose(a: FramePoses, b: FramePoses, u: number): FramePoses {
  const out: FramePoses = {};
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const p = a[id] ?? { dx: 0, dy: 0, drot: 0 }, q = b[id] ?? { dx: 0, dy: 0, drot: 0 };
    out[id] = { dx: p.dx + (q.dx - p.dx) * u, dy: p.dy + (q.dy - p.dy) * u, drot: p.drot + (q.drot - p.drot) * u };
  }
  return out;
}
export function poseAt(c: MotionClip, t: number): FramePoses | null {
  const n = c.frames.length;
  if (n < 2) return null;
  const f = (t - c.start) / Math.max(0.05, c.frameDur);
  if (f < 0) return c.frames[0];
  const u = c.loop ? f % n : Math.min(f, n - 1);
  const i = Math.floor(u), j = c.loop ? (i + 1) % n : Math.min(i + 1, n - 1);
  return c.smooth && i !== j ? lerpPose(c.frames[i], c.frames[j], smooth(u - i)) : c.frames[i];
}
function applyClips(stage: Konva.Stage, els: CanvasElement[], clips: MotionClip[], t: number) {
  for (const c of clips) {
    const pose = poseAt(c, t);
    if (!pose) continue;
    for (const e of els) {
      if (e.groupId !== c.groupId) continue;
      const g = stage.findOne('#' + e.id) as Konva.Group | undefined, p = pose[e.id];
      if (g && p) { g.x(e.x + p.dx); g.y(e.y + p.dy); g.rotation(e.rotation + p.drot); }
    }
  }
}

export function resetFrame(stage: Konva.Stage, els: CanvasElement[], clips: MotionClip[] = []) {
  const ids = new Set(animated(els).map((e) => e.id));
  for (const c of clips) els.forEach((e) => { if (e.groupId === c.groupId) ids.add(e.id); });
  for (const e of els) { if (!ids.has(e.id)) continue; const g = stage.findOne('#' + e.id) as Konva.Group | undefined; if (g) restore(g, e); }
}

/** Draws the animation state at time `t` (seconds) directly on the Konva nodes. */
export function applyFrame(stage: Konva.Stage, els: CanvasElement[], t: number, clips: MotionClip[] = []) {
  resetFrame(stage, els, clips);
  for (const e of animated(els)) {
    const g = stage.findOne('#' + e.id) as Konva.Group | undefined;
    if (!g) continue;
    const a = e.anim!, raw = (t - a.start) / Math.max(0.05, a.duration), p = c01(raw);
    switch (a.type) {
      case 'typewriter': {
        const full = fullText(e), tn = g.findOne('Text') as Konva.Text | undefined;
        if (full != null && tn) tn.text(full.slice(0, Math.round(full.length * p)));
        break;
      }
      case 'fade': g.opacity(e.style.opacity * ease(p)); break;
      case 'slide': g.x(e.x - 70 * (1 - ease(p))); g.opacity(e.style.opacity * ease(p)); break;
      case 'draw':
        shapesOf(g).forEach((n) => {
          if (n.getAttr('_d0') === undefined) n.setAttr('_d0', n.dash() ?? []);
          const L = Math.max(1, pathLength(n));
          n.dash([L, L]); n.dashOffset(L * (1 - ease(p)));
          if (p < 1) n.fillEnabled(false);
        });
        (g.find('Text') as unknown as Konva.Text[]).forEach((n) => n.opacity(ease(p)));
        break;
      case 'pulse': {
        if (raw < 0) break;
        const s = 1 + 0.09 * (0.5 - 0.5 * Math.cos(2 * Math.PI * raw));
        const r = g.getClientRect({ skipTransform: true, skipStroke: true });
        g.scale({ x: s, y: s });
        g.x(e.x + (r.x + r.width / 2) * (1 - s)); g.y(e.y + (r.y + r.height / 2) * (1 - s));
        break;
      }
      case 'blink': if (raw >= 0 && raw % 1 >= 0.5) g.opacity(e.style.opacity * 0.2); break;
    }
  }
  applyClips(stage, els, clips, t);
  stage.batchDraw();
}

/* ───────────────────────── GIF camera (smooth glide between shots) ───────────────────────── */
export interface CamRect { cx: number; cy: number; w: number }
const LEAD = 0.4, RETURN = 1;
const smoother = (u: number) => u * u * u * (u * (u * 6 - 15) + 10);

export function cameraDuration(shots: CameraShot[], ret: boolean): number {
  return shots.length ? LEAD + shots.reduce((a, s) => a + s.move + s.hold, 0) + (ret ? RETURN : 0) : 0;
}

/** Camera view at time t: starts on `full`, glides to each shot (ease in/out), holds, optionally returns. */
export function cameraAt(shots: CameraShot[], t: number, full: CamRect, ret: boolean): CamRect {
  const to = (s: CameraShot): CamRect => ({ cx: s.x + s.w / 2, cy: s.y + s.h / 2, w: s.w });
  let at = LEAD, cur = full;
  if (t < LEAD) return full;
  const lerp = (a: CamRect, b: CamRect, u: number): CamRect => {
    const e = smoother(c01(u));
    return { cx: a.cx + (b.cx - a.cx) * e, cy: a.cy + (b.cy - a.cy) * e, w: Math.exp(Math.log(a.w) + (Math.log(b.w) - Math.log(a.w)) * e) };
  };
  for (const s of shots) {
    const dest = to(s);
    if (t < at + s.move) return lerp(cur, dest, (t - at) / Math.max(0.05, s.move));
    at += s.move;
    if (t < at + s.hold) return dest;
    at += s.hold; cur = dest;
  }
  if (ret && t < at + RETURN) return lerp(cur, full, (t - at) / RETURN);
  return ret ? full : cur;
}

/** Puts the stage into the camera's view for a region of the given size. */
export function applyCamera(stage: Konva.Stage, region: { w: number; h: number }, c: CamRect) {
  const z = region.w / c.w, rh = (c.w * region.h) / region.w;
  stage.scale({ x: z, y: z });
  stage.position({ x: -(c.cx - c.w / 2) * z, y: -(c.cy - rh / 2) * z });
}
