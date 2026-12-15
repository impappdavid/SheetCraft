'use client';

import { Circle, Hand, Lock, LockOpen, Mic, MousePointer2, MoveUpRight, Minus, Pencil, Ruler, Sigma, Square, Table2, Triangle, Type } from 'lucide-react';
import type { Tool } from '@/types/canvas';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { Corners, IconBtn } from './bp-ui';

interface Props {
  tool: Tool; onTool: (t: Tool) => void;
  locked: boolean; onToggleLock: () => void;
  listening: boolean; micDisabled: boolean; onMicDown: () => void; onMicUp: () => void;
}

export default function Toolbar(p: Props) {
  const sz = 18;
  const T = (tool: Tool, icon: React.ReactNode, label: string, always = false) => (
    <IconBtn icon={icon} label={label} active={p.tool === tool} disabled={p.locked && !always} onClick={() => p.onTool(tool)} />
  );
  const sep = <Separator orientation="vertical" className="mx-1 h-6 bg-[color:var(--bp-line)]" />;
  return (
    <div className="fixed bottom-4 left-1/2 z-30 max-w-[96vw] -translate-x-1/2">
      <div className="relative flex flex-wrap items-center justify-center gap-1.5 border border-dashed border-[color:var(--bp-line)] bg-[color:var(--bp-panel)] p-2 backdrop-blur-md">
        <Corners />
        <IconBtn icon={p.locked ? <Lock size={sz} /> : <LockOpen size={sz} />} label={p.locked ? 'Board locked: nothing can be added or moved (click to unlock)' : 'Lock the board'} active={p.locked} onClick={p.onToggleLock} />
        {sep}
        {T('select', <MousePointer2 size={sz} />, 'Select · double-click to edit text', true)}
        {T('pan', <Hand size={sz} />, 'Pan (or hold the mouse wheel / Space)', true)}
        {sep}
        {T('pencil', <Pencil size={sz} />, 'Pencil: draw freehand (color, size, eraser appear above)')}
        {sep}
        {T('frame', <Square size={sz} />, 'Box (double-click inside to write; group items with right-click)')}
        {T('ellipse', <Circle size={sz} />, 'Circle')}
        {T('triangle', <Triangle size={sz} />, 'Triangle')}
        {T('line', <Minus size={sz} />, 'Line (Shift = straight)')}
        {T('dimension', <Ruler size={sz} />, 'Measure (exact px · snaps to objects · Shift = straight · Alt = no snap)')}
        {T('callout', <MoveUpRight size={sz} />, 'Callout arrow (drag from target to label)')}
        {T('text', <Type size={sz} />, 'Text')}
        {T('math', <Sigma size={sz} />, 'Equation (KaTeX)')}
        {T('table', <Table2 size={sz} />, 'Table')}
        {sep}
        <IconBtn icon={<Mic size={sz} />} label="Push-to-talk: hold (or hold M) · tap to latch" disabled={p.micDisabled || p.locked}
          className={cn(p.listening && 'animate-pulse border-[#e0245e] bg-[#e0245e] text-white hover:bg-[#e0245e] hover:text-white')} style={{ touchAction: 'none' }}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); p.onMicDown(); }} onPointerUp={p.onMicUp} />
      </div>
    </div>
  );
}
