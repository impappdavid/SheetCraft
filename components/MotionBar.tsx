'use client';

import { Play, Plus, Trash2 } from 'lucide-react';
import type { MotionClip } from '@/types/canvas';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { DecimalField, IconBtn, panelCls, primaryBtnCls, switchCls, textBtnCls } from './bp-ui';

/** Frame-by-frame animation of one drawing: pick a frame, move / rotate its pieces, the previous frame shows as a ghost. */
export default function MotionBar({ clip, frame, onFrame, onAdd, onDelete, onUpdate, onPlay, onDone }: {
  clip: MotionClip; frame: number; onFrame: (i: number) => void; onAdd: () => void; onDelete: () => void;
  onUpdate: (p: Partial<MotionClip>) => void; onPlay: () => void; onDone: () => void;
}) {
  return (
    <div className={cn(panelCls, 'fixed bottom-24 left-1/2 z-30 w-[620px] max-w-[96vw] -translate-x-1/2 space-y-2.5 p-3 shadow-xl')}>
      <div className="flex items-center justify-between gap-2">
        <div className="text-[10px] uppercase tracking-[0.12em] opacity-75">Animate drawing · frame {frame + 1} of {clip.frames.length}</div>
        <div className="flex gap-2">
          <Button type="button" variant="ghost" className={cn(textBtnCls, 'gap-1')} onClick={onPlay}><Play className="size-3.5" /> Preview</Button>
          <Button type="button" className={primaryBtnCls} onClick={onDone}>Done</Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {clip.frames.map((_, i) => (
          <button key={i} type="button" aria-pressed={frame === i} onClick={() => onFrame(i)}
            className={cn('size-8 border border-[color:var(--bp-line)] text-xs hover:bg-[color:var(--bp-dim)]', frame === i && 'bg-[color:var(--bp-ink)] text-[color:var(--bp-bg)] hover:bg-[color:var(--bp-ink)]')}>{i + 1}</button>
        ))}
        <IconBtn icon={<Plus className="size-4" />} label="New frame (a copy of this one)" className="size-8" onClick={onAdd} />
        <IconBtn icon={<Trash2 className="size-4" />} label="Delete this frame" className="size-8" disabled={frame === 0 || clip.frames.length < 3} onClick={onDelete} />
      </div>

      <p className="text-[11px] leading-snug opacity-70">
        {frame === 0 ? 'Frame 1 is the original drawing. Pick frame 2 or later, then click a piece to move or rotate it. The faint copy is the previous frame.' : 'Click a piece of the drawing, then drag it or turn it with the handle. The faint copy is the previous frame.'}
      </p>

      <div className="grid grid-cols-[1fr_1fr_auto_auto] items-end gap-3">
        <div><div className="mb-1 text-[10px] uppercase tracking-[0.12em] opacity-70">Start at</div><DecimalField value={clip.start} suffix="s" onChange={(n) => onUpdate({ start: n })} /></div>
        <div><div className="mb-1 text-[10px] uppercase tracking-[0.12em] opacity-70">Seconds per frame</div><DecimalField value={clip.frameDur} min={0.05} max={10} suffix="s" onChange={(n) => onUpdate({ frameDur: n })} /></div>
        <div className="flex items-center gap-2 pb-1.5"><Switch id="mo-smooth" className={switchCls} checked={clip.smooth} onCheckedChange={(v) => onUpdate({ smooth: v })} /><Label htmlFor="mo-smooth" className="text-xs font-normal">Smooth</Label></div>
        <div className="flex items-center gap-2 pb-1.5"><Switch id="mo-loop" className={switchCls} checked={clip.loop} onCheckedChange={(v) => onUpdate({ loop: v })} /><Label htmlFor="mo-loop" className="text-xs font-normal">Loop</Label></div>
      </div>
    </div>
  );
}
