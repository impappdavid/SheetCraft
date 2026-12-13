'use client';

import { RotateCcw } from 'lucide-react';
import type { BoardSettings, BoardStyle, BoardUnit } from '@/types/canvas';
import { BOARD_COLORS, DEFAULT_BOARD, resolvePalette, toHex } from '@/lib/themes';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import Modal from './Modal';
import { BoardPreview } from './Previews';
import { BpSelect, ColorField, Field, primaryBtnCls, switchCls, textBtnCls } from './bp-ui';
import { useId } from 'react';

const STYLES: [BoardStyle, string][] = [['grid', 'Square grid'], ['dots', 'Dots'], ['crosses', 'Crosses'], ['lines', 'Ruled'], ['isometric', 'Isometric'], ['plain', 'Plain']];

function Tile({ style, bg, ink }: { style: BoardStyle; bg: string; ink: string }) {
  const id = useId().replace(/:/g, '');
  const pat: Record<BoardStyle, React.ReactNode> = {
    grid: <path d="M12 0H0V12" fill="none" stroke={ink} strokeOpacity=".35" />,
    dots: <circle cx="6" cy="6" r="1.1" fill={ink} fillOpacity=".7" />,
    crosses: <path d="M6 3V9M3 6H9" stroke={ink} strokeOpacity=".6" fill="none" />,
    lines: <path d="M0 11.5H12" stroke={ink} strokeOpacity=".4" fill="none" />,
    isometric: <path d="M0 0H12M0 10.4L12 0M0 10.4L12 20.8M0 20.8H12" stroke={ink} strokeOpacity=".35" fill="none" />,
    plain: null,
  };
  return (
    <svg width="100%" height="100%" aria-hidden>
      <defs><pattern id={id} width="12" height={style === 'isometric' ? 20.8 : 12} patternUnits="userSpaceOnUse">{pat[style]}</pattern></defs>
      <rect width="100%" height="100%" fill={bg} />{style !== 'plain' && <rect width="100%" height="100%" fill={`url(#${id})`} />}
    </svg>
  );
}

export default function BoardModal({ board, onChange, onClose }: { board: BoardSettings; onChange: (p: Partial<BoardSettings>) => void; onClose: () => void }) {
  const ink = resolvePalette(board).ink;
  return (
    <Modal title="Board settings" onClose={onClose}
      footer={<><Button type="button" variant="ghost" className={cn(textBtnCls, 'gap-1.5')} onClick={() => onChange(DEFAULT_BOARD)}><RotateCcw className="size-3.5" /> Reset</Button><Button type="button" className={primaryBtnCls} onClick={onClose}>Done</Button></>}>
      <BoardPreview board={board} />

      <Field label="Background">
        <div className="grid grid-cols-6 gap-1.5">
          {BOARD_COLORS.map(([c, n]) => (
            <button key={c} type="button" title={n} aria-label={n} onClick={() => onChange({ bg: c })}
              className={cn('h-7 border border-[color:var(--bp-line)]', toHex(board.bg).toLowerCase() === c && 'ring-2 ring-[color:var(--bp-accent)]')} style={{ background: c }} />
          ))}
        </div>
        <ColorField label="Custom background" value={toHex(board.bg)} onChange={(c) => onChange({ bg: c })} />
      </Field>

      <Field label="Style">
        <div className="grid grid-cols-3 gap-1.5">
          {STYLES.map(([s, n]) => (
            <button key={s} type="button" onClick={() => onChange({ style: s })} aria-pressed={board.style === s}
              className={cn('overflow-hidden border border-[color:var(--bp-line)] text-left text-[10px]', board.style === s && 'ring-2 ring-[color:var(--bp-accent)]')}>
              <div className="h-10"><Tile style={s} bg={toHex(board.bg)} ink={ink} /></div>
              <div className="px-1.5 py-1">{n}</div>
            </button>
          ))}
        </div>
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Grid size"><BpSelect value={String(board.minor)} onChange={(v) => onChange({ minor: Number(v) })} options={[['12', 'Fine · 12 / 48'], ['24', 'Normal · 24 / 96'], ['48', 'Large · 48 / 192']]} /></Field>
        <Field label="Unit"><BpSelect value={board.unit} onChange={(v) => onChange({ unit: v as BoardUnit })} options={[['px', 'Pixels'], ['mm', 'Millimeters'], ['cm', 'Centimeters'], ['in', 'Inches']]} /></Field>
      </div>
      <div className="flex items-center justify-between">
        <Label htmlFor="bp-vig" className="text-xs font-normal">Soft vignette</Label>
        <Switch id="bp-vig" className={switchCls} checked={board.vignette} onCheckedChange={(v) => onChange({ vignette: v })} />
      </div>
    </Modal>
  );
}
