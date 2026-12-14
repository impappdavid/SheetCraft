'use client';

import { Plus, Trash2 } from 'lucide-react';
import type { CameraShot, Sheet } from '@/types/canvas';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { DecimalField, IconBtn, panelCls, primaryBtnCls, textBtnCls } from './bp-ui';

/** GIF camera: drag/resize the yellow frames on the board, or type an exact zoom like 2.3×. */
export default function CameraPanel({ shots, sheets, onChange, onAdd, onDone }: { shots: CameraShot[]; sheets: Sheet[]; onChange: (s: CameraShot[]) => void; onAdd: () => void; onDone: () => void }) {
  const sheetOf = (s: CameraShot) => sheets.find((x) => x.id === s.sheetId) ?? sheets[0];
  const upd = (id: string, p: Partial<CameraShot>) => onChange(shots.map((s) => (s.id === id ? { ...s, ...p } : s)));
  /** typed zoom: keeps the center of the frame, changes its size */
  const setZoom = (s: CameraShot, z: number) => {
    const w = Math.round(sheetOf(s).width / Math.max(0.2, z)), h = Math.round(w * (s.h / s.w)), cx = s.x + s.w / 2, cy = s.y + s.h / 2;
    upd(s.id, { w, h, x: Math.round(cx - w / 2), y: Math.round(cy - h / 2) });
  };
  return (
    <div className={cn(panelCls, 'fixed bottom-24 left-1/2 z-30 w-[520px] max-w-[96vw] -translate-x-1/2 space-y-2 p-3 shadow-xl')}>
      <div className="flex items-center justify-between">
        <div className="text-[10px] uppercase tracking-[0.12em] opacity-75">Camera · only used in GIF export</div>
        <div className="flex gap-2">
          <Button type="button" className={cn(primaryBtnCls, 'gap-1')} onClick={onAdd}><Plus className="size-3.5" /> Add camera point</Button>
          <Button type="button" variant="ghost" className={textBtnCls} onClick={onDone}>Done</Button>
        </div>
      </div>
      {shots.length === 0 && <p className="text-[11px] leading-snug opacity-70">Add a camera point, then move and resize its frame on the board, or type the zoom. In the GIF the camera starts on the whole canvas, glides smoothly to each point in order, and can zoom back out.</p>}
      {shots.map((s, i) => (
        <div key={s.id} className="grid grid-cols-[auto_1fr_1fr_1fr_auto] items-end gap-2">
          <div className="pb-2 text-xs font-semibold">CAM {i + 1}</div>
          <div><div className="mb-1 text-[10px] uppercase tracking-[0.12em] opacity-70">Zoom</div><DecimalField value={Math.round((sheetOf(s).width / s.w) * 100) / 100} min={0.2} max={20} suffix="×" onChange={(z) => setZoom(s, z)} /></div>
          <div><div className="mb-1 text-[10px] uppercase tracking-[0.12em] opacity-70">Glide</div><DecimalField value={s.move} min={0.2} max={20} suffix="s" onChange={(n) => upd(s.id, { move: n })} /></div>
          <div><div className="mb-1 text-[10px] uppercase tracking-[0.12em] opacity-70">Stay</div><DecimalField value={s.hold} min={0} max={20} suffix="s" onChange={(n) => upd(s.id, { hold: n })} /></div>
          <IconBtn icon={<Trash2 className="size-4" />} label="Remove" className="size-8" onClick={() => onChange(shots.filter((x) => x.id !== s.id))} />
        </div>
      ))}
    </div>
  );
}
