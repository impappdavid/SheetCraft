'use client';

import { Eraser, Pencil } from 'lucide-react';
import type { PenSettings } from '@/types/canvas';
import { toHex, type Palette } from '@/lib/themes';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { BpSlider, ColorField, IconBtn, panelCls, switchCls, textBtnCls } from './bp-ui';

/** Appears above the toolbar while the pencil is active. */
export default function PenBar({ pen, palette, onChange, onDone }: { pen: PenSettings; palette: Palette; onChange: (p: PenSettings) => void; onDone: () => void }) {
  return (
    <div className={cn(panelCls, 'fixed bottom-24 left-1/2 z-30 flex max-w-[96vw] -translate-x-1/2 flex-wrap items-center gap-4 p-2.5 shadow-xl')}>
      <div className="flex items-center gap-2">
        <IconBtn icon={<Pencil size={16} />} label="Draw" className="size-8" active={!pen.eraser} onClick={() => onChange({ ...pen, eraser: false })} />
        <IconBtn icon={<Eraser size={16} />} label="Eraser: drag over strokes to remove them" className="size-8" active={pen.eraser} onClick={() => onChange({ ...pen, eraser: true })} />
      </div>
      <div className="w-32">
        <ColorField label="Pen color" value={toHex(pen.color, palette.ink)} onChange={(c) => onChange({ ...pen, color: c })} />
      </div>
      <div className="w-36 space-y-1">
        <div className="text-[10px] uppercase tracking-[0.12em] opacity-70">Size · {pen.size}px</div>
        <BpSlider value={pen.size} min={1} max={24} step={1} onChange={(v) => onChange({ ...pen, size: v })} />
      </div>
      <div className="flex items-center gap-2">
        <Switch id="pen-sk" className={switchCls} checked={pen.sketchy} onCheckedChange={(v) => onChange({ ...pen, sketchy: v })} />
        <Label htmlFor="pen-sk" className="text-xs font-normal">Sketchy</Label>
      </div>
      <Button type="button" variant="ghost" className={textBtnCls} onClick={onDone}>Done</Button>
    </div>
  );
}
