'use client';

import { Crosshair, Magnet, MessageSquare, Play, Redo2, Square, Undo2, Video } from 'lucide-react';
import type { Box } from '@/types/canvas';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Corners, IconBtn } from './bp-ui';

/* ── vertical bar, left center: undo / redo · snap · fit ── */
export function EditBar(p: { canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void; snap: boolean; onSnap: () => void; onFit: () => void; locked: boolean; hasAnim: boolean; playing: boolean; onPlay: () => void; cameraMode: boolean; onCamera: () => void }) {
  return (
    <div className="fixed left-4 top-1/2 z-30 -translate-y-1/2">
      <div className="relative flex flex-col items-center gap-1 border border-dashed border-[color:var(--bp-line)] bg-[color:var(--bp-panel)] p-1 backdrop-blur-md">
        <Corners />
        <IconBtn icon={<Undo2 size={16} />} label="Undo (Ctrl+Z)" side="right" className="size-8" disabled={!p.canUndo || p.locked} onClick={p.onUndo} />
        <IconBtn icon={<Redo2 size={16} />} label="Redo (Ctrl+Shift+Z)" side="right" className="size-8" disabled={!p.canRedo || p.locked} onClick={p.onRedo} />
        <span className="my-1 h-px w-5 bg-[color:var(--bp-line)]" />
        <IconBtn icon={<Magnet size={16} />} label="Snap to grid" side="right" className="size-8" active={p.snap} onClick={p.onSnap} />
        <IconBtn icon={<Crosshair size={16} />} label="Fit the whole sheet on screen" side="right" className="size-8" onClick={p.onFit} />
        <span className="my-1 h-px w-5 bg-[color:var(--bp-line)]" />
        <IconBtn icon={p.playing ? <Square size={14} /> : <Play size={16} />} label={p.hasAnim ? (p.playing ? 'Stop the animation' : 'Play the animation') : 'No animation yet: select an item and pick one in the panel'} side="right" className="size-8" active={p.playing} disabled={!p.hasAnim} onClick={p.onPlay} />
        <IconBtn icon={<Video size={16} />} label="Camera for the GIF: add points to glide and zoom between" side="right" className="size-8" active={p.cameraMode} onClick={p.onCamera} />
      </div>
    </div>
  );
}

/* ── AI button, top right ── */
export function ChatButton({ open, busy, right, onClick }: { open: boolean; busy: boolean; right: number; onClick: () => void }) {
  return (
    <Button type="button" onClick={onClick} aria-expanded={open} style={{ right }}
      className={cn('fixed top-4 z-40 h-9 gap-2 rounded-none border border-[color:var(--bp-line)] bg-[color:var(--bp-panel)] px-3 text-xs text-[color:var(--bp-ink)] backdrop-blur-md hover:bg-[color:var(--bp-dim)] hover:text-[color:var(--bp-ink)]',
        open && 'bg-[color:var(--bp-ink)] text-[color:var(--bp-bg)] hover:bg-[color:var(--bp-ink)] hover:text-[color:var(--bp-bg)]')}>
      <MessageSquare className={cn('size-4', busy && 'animate-pulse')} /> AI chat
    </Button>
  );
}
