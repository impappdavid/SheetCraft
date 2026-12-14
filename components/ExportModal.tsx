'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { CameraShot, CanvasHandle, ProjectMeta, Sheet } from '@/types/canvas';
import { exportPlan } from '@/lib/project';
import { cameraDuration } from '@/lib/animation';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import Modal from './Modal';
import { BpSelect, DecimalField, Field, primaryBtnCls, switchCls, textBtnCls } from './bp-ui';

export interface ExportSettings { format: 'png' | 'jpeg' | 'gif'; scale: number; gifSize: number; bg: 'board' | 'solid'; rulers: boolean; fps: number; seconds: number; camReturn: boolean; frame: string }
export const DEFAULT_EXPORT: ExportSettings = { format: 'png', scale: 2, gifSize: 1800, bg: 'board', rulers: false, fps: 24, seconds: 0, camReturn: true, frame: '' };

interface Props {
  canvas: { current: CanvasHandle | null }; project: ProjectMeta; sheets: Sheet[]; shots: CameraShot[]; hasAnim: boolean; animSeconds: number; activeId: string;
  settings: ExportSettings; onSettings: (s: ExportSettings) => void; progress: { done: number; total: number } | null;
  onClose: () => void; onSave: () => void;
}

/** Vertical export dialog with a live preview (GIFs loop). Choose which canvas to export. */
export default function ExportModal({ canvas, sheets, shots, hasAnim, animSeconds, activeId, settings: s, onSettings, progress, onClose, onSave }: Props) {
  const [frames, setFrames] = useState<HTMLCanvasElement[]>([]);
  const [rendering, setRendering] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null);
  const gif = s.format === 'gif';
  const frame = s.frame && (s.frame === 'all' ? sheets.length > 1 : sheets.some((x) => x.id === s.frame)) ? s.frame : activeId;
  const plan = exportPlan(sheets, shots, frame === 'all' && !gif ? activeId : frame, s.rulers);
  const { region } = plan;
  const canGif = hasAnim || plan.shots.length > 0;
  const auto = Math.max(animSeconds, cameraDuration(plan.shots, s.camReturn));
  const seconds = s.seconds || auto || 2;
  const set = (p: Partial<ExportSettings>) => onSettings({ ...s, ...p });
  const key = JSON.stringify(plan.shots) + JSON.stringify(region);

  // preview: re-rendered (debounced) whenever something that changes the picture changes
  useEffect(() => {
    let dead = false;
    const t = setTimeout(async () => {
      setRendering(true);
      try {
        const fps = Math.min(s.fps, 12);
        const out = await canvas.current?.renderFrames({
          region, background: s.bg, rulers: s.rulers, animate: gif && canGif, fps, duration: Math.min(seconds, 12), maxSide: 480,
          shots: gif ? plan.shots : undefined, camReturn: s.camReturn, cancelled: () => dead,
        });
        if (!dead && out?.length) setFrames(out);
      } finally { if (!dead) setRendering(false); }
    }, 300);
    return () => { dead = true; clearTimeout(t); };
  }, [s.format, s.bg, s.rulers, s.fps, s.seconds, s.camReturn, key, hasAnim]); // eslint-disable-line react-hooks/exhaustive-deps

  // loop the preview
  useEffect(() => {
    const c = cv.current;
    if (!c || !frames.length) return;
    c.width = frames[0].width; c.height = frames[0].height;
    const ctx = c.getContext('2d')!;
    let i = 0;
    ctx.drawImage(frames[0], 0, 0);
    if (frames.length < 2) return;
    const id = setInterval(() => { i = (i + 1) % frames.length; ctx.drawImage(frames[i], 0, 0); }, 1000 / Math.min(s.fps, 12));
    return () => clearInterval(id);
  }, [frames, s.fps]);

  const longest = Math.max(region.w, region.h);
  const outScale = gif ? Math.min(4, s.gifSize / longest) : Math.min(s.scale, 16000 / longest);
  const out = `${Math.round(region.w * outScale)} × ${Math.round(region.h * outScale)} px`;
  const busy = !!progress;
  const frameOptions: [string, string][] = [...sheets.map((x) => [x.id, `${x.name} · ${x.width} × ${x.height}`] as [string, string]), ...(gif && sheets.length > 1 ? [['all', 'All canvases (camera tours them)'] as [string, string]] : [])];

  return (
    <Modal title="Export" onClose={onClose} locked={busy}
      footer={<><Button type="button" variant="ghost" className={textBtnCls} disabled={busy} onClick={onClose}>Cancel</Button>
        <Button type="button" className={primaryBtnCls} disabled={busy || (gif && !canGif)} onClick={onSave}>
          {busy ? `Rendering ${progress!.done} / ${progress!.total}…` : gif ? 'Save GIF' : 'Save image'}</Button></>}>
      <div className="relative grid min-h-40 place-items-center border border-[color:var(--bp-line)] bg-black/20 p-2">
        <canvas ref={cv} className="max-h-64 max-w-full" style={{ aspectRatio: `${region.w} / ${region.h}` }} />
        {rendering && <span className="absolute right-2 top-2 flex items-center gap-1 bg-[color:var(--bp-panel)] px-1.5 py-0.5 text-[10px]"><Loader2 className="size-3 animate-spin" /> preview</span>}
        {gif && <span className="absolute bottom-2 left-2 bg-[color:var(--bp-panel)] px-1.5 py-0.5 text-[10px]">loops · {seconds}s</span>}
      </div>

      {sheets.length > 1 && <Field label="Which canvas?"><BpSelect value={frame} onChange={(v) => set({ frame: v })} options={frameOptions} /></Field>}

      <Field label="Format">
        <div className="grid grid-cols-3 gap-1.5">
          {(['png', 'jpeg', 'gif'] as const).map((f) => (
            <button key={f} type="button" aria-pressed={s.format === f} onClick={() => set({ format: f })}
              className={cn('h-8 border border-[color:var(--bp-line)] text-xs uppercase hover:bg-[color:var(--bp-dim)]', s.format === f && 'bg-[color:var(--bp-ink)] text-[color:var(--bp-bg)] hover:bg-[color:var(--bp-ink)]')}>{f === 'jpeg' ? 'jpg' : f}</button>
          ))}
        </div>
      </Field>

      {gif ? (
        <>
          {!canGif && <p className="text-[11px] leading-snug text-[color:var(--bp-accent)]">Nothing moves yet. Select an item and pick an animation, add a camera point, or animate a drawing frame by frame.</p>}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Quality"><BpSelect value={String(s.gifSize)} onChange={(v) => set({ gifSize: Number(v) })} options={[['1200', 'Standard · 1200 px'], ['1800', 'High · 1800 px'], ['2400', 'Max · 2400 px']]} /></Field>
            <Field label="Frames per second"><BpSelect value={String(s.fps)} onChange={(v) => set({ fps: Number(v) })} options={[['10', '10 (small file)'], ['15', '15'], ['20', '20'], ['24', '24'], ['30', '30 (smoothest)']]} /></Field>
          </div>
          <Field label={`Length (auto ${auto || 2}s)`}><DecimalField value={s.seconds} min={0} max={60} suffix="s" onChange={(n) => set({ seconds: n })} /></Field>
          {plan.shots.length > 0 && frame !== 'all' && (
            <div className="flex items-center justify-between">
              <Label htmlFor="ex-ret" className="text-xs font-normal">Camera returns to the full view</Label>
              <Switch id="ex-ret" className={switchCls} checked={s.camReturn} onCheckedChange={(v) => set({ camReturn: v })} />
            </div>
          )}
        </>
      ) : (
        <Field label="Quality"><BpSelect value={String(s.scale)} onChange={(v) => set({ scale: Number(v) })} options={[['1', 'Standard · 1×'], ['2', 'High · 2×'], ['3', 'Very high · 3×'], ['4', 'Max · 4×']]} /></Field>
      )}

      <Field label="Background"><BpSelect value={s.bg} onChange={(v) => set({ bg: v as ExportSettings['bg'] })} options={[['board', 'Board + grid'], ['solid', 'Solid color']]} /></Field>
      <div className="flex items-center justify-between">
        <Label htmlFor="ex-ruler" className="text-xs font-normal">Include rulers (the measurements)</Label>
        <Switch id="ex-ruler" className={switchCls} checked={s.rulers} onCheckedChange={(v) => set({ rulers: v })} />
      </div>
      <div className="border-t border-[color:var(--bp-line)] pt-3 text-xs">Output <span className="ml-2 font-mono">{out}</span></div>
    </Modal>
  );
}
