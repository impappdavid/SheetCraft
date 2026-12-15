'use client';

import { ArrowDownToLine, ArrowUpToLine, ChevronDown, ChevronUp, Copy, Lock, LockOpen, Plus, Trash2 } from 'lucide-react';
import type { AnimType, CanvasElement } from '@/types/canvas';
import { ANIM_DEFAULTS, ANIM_LABELS, allowedAnims } from '@/lib/animation';
import { FONT_STACKS, autoTextWidth, formatMeasure } from '@/lib/elements';
import { toHex, type Palette } from '@/lib/themes';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { BpSelect, BpSlider, ColorField, DecimalField, Field, FontSizeField, IconBtn, NumberField, panelCls, switchCls, textBtnCls } from './bp-ui';

export type OrderDir = 'front' | 'forward' | 'backward' | 'back';
interface Props {
  selected: CanvasElement[]; palette: Palette; unit: 'px' | 'mm' | 'cm' | 'in'; rightOffset: number;
  onPatch: (props: Record<string, unknown>, key?: string) => void;
  onOrder: (d: OrderDir) => void; onDuplicate: () => void; onDelete: () => void;
  /** set when the selection is one whole group → frame-by-frame animation */
  onAnimateGroup?: () => void;
}

const FONTS: [string, string][] = [
  [FONT_STACKS.mono, 'Mono'], [FONT_STACKS.sans, 'Sans'], [FONT_STACKS.condensed, 'Condensed'], [FONT_STACKS.serif, 'Serif'],
  [FONT_STACKS.architects, 'Architects Daughter'], [FONT_STACKS.patrick, 'Patrick Hand'], [FONT_STACKS.caveat, 'Caveat'], [FONT_STACKS.kalam, 'Kalam'],
  [FONT_STACKS.shadows, 'Shadows Into Light'], [FONT_STACKS.reenie, 'Reenie Beanie'], [FONT_STACKS.sharetech, 'Share Tech Mono'], [FONT_STACKS.elite, 'Special Elite'], [FONT_STACKS.courier, 'Courier Prime'],
];

/** What each type can really do. line = always-on stroke · optBorder = border you can add · bg = optional background. */
interface Caps { font?: boolean; size?: boolean; textColor?: string; line?: string; optBorder?: 'text' | 'image'; bg?: string }
const CAPS: Record<string, Caps> = {
  text: { font: true, size: true, textColor: 'Text color', optBorder: 'text', bg: 'Background' },
  callout: { font: true, size: true, textColor: 'Text color', line: 'Arrow', bg: 'Label background' },
  math: { size: true, textColor: 'Color', bg: 'Background' },
  dimension: { font: true, size: true, textColor: 'Text color', line: 'Line' },
  frame: { font: true, size: true, textColor: 'Title color', line: 'Border', bg: 'Background' },
  table: { font: true, size: true, textColor: 'Text color', line: 'Border', bg: 'Background' },
  rect: { line: 'Border', bg: 'Fill' }, ellipse: { line: 'Border', bg: 'Fill' }, triangle: { line: 'Border', bg: 'Fill' },
  poly: { line: 'Line', bg: 'Fill' }, line: { line: 'Line' }, image: { optBorder: 'image', bg: 'Background' },
};
const BOXED = ['frame', 'rect', 'ellipse', 'triangle', 'image'];
const EDITABLE = ['text', 'callout', 'math', 'dimension', 'frame', 'table', 'rect', 'ellipse', 'triangle'];

export default function PropertyInspector({ selected, palette, unit, rightOffset, onPatch, onOrder, onDuplicate, onDelete, onAnimateGroup }: Props) {
  if (!selected.length) return null;
  const el = selected[0];
  const single = selected.length === 1;
  const s = el.style;
  const locked = selected.every((e) => e.locked);
  const caps: Caps = selected.reduce<Caps>((a, e) => {
    const c = CAPS[e.type] ?? {};
    return { font: a.font || c.font, size: a.size || c.size, textColor: a.textColor ?? c.textColor, line: a.line ?? c.line, optBorder: a.optBorder ?? c.optBorder, bg: a.bg ?? c.bg };
  }, {});
  const allowed = selected.map((e) => allowedAnims(e.type)).reduce((a, b) => a.filter((t) => b.includes(t)));
  const anim = el.anim && allowed.includes(el.anim.type) ? el.anim : { type: 'none' as AnimType, start: 0, duration: 1 };
  const lenPx = single && el.type === 'dimension' ? Math.hypot(el.points[2] - el.points[0], el.points[3] - el.points[1]) : 0;
  const hasBorder = s.border === 'box' || s.border === 'text';
  const hasBg = s.fill !== undefined;

  return (
    <aside className={cn(panelCls, 'fixed top-20 z-30 max-h-[calc(100vh-170px)] w-64 space-y-3 overflow-y-auto overflow-x-hidden p-3 shadow-lg')} style={{ right: rightOffset }}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[10px] uppercase tracking-[0.12em] opacity-75">{single ? el.type : `${selected.length} elements`}</div>
          {single && <div className="truncate text-[10px] opacity-50">{el.id}</div>}
        </div>
        <div className="flex shrink-0 gap-1">
          <IconBtn icon={<Copy className="size-3.5" />} label="Duplicate (Ctrl+D)" side="bottom" className="size-7" onClick={onDuplicate} />
          <IconBtn icon={locked ? <Lock className="size-3.5" /> : <LockOpen className="size-3.5" />} label={locked ? 'Unlock element' : 'Lock element'} side="bottom" className="size-7" onClick={() => onPatch({ locked: !locked })} />
          <IconBtn icon={<Trash2 className="size-3.5" />} label="Delete" side="bottom" className="size-7" onClick={onDelete} />
        </div>
      </div>

      {single && EDITABLE.includes(el.type) && <p className="text-[10px] leading-snug opacity-60">Double-click it on the board to edit the text.</p>}
      {selected.length > 1 && selected.every((e) => e.groupId && e.groupId === selected[0].groupId) && <p className="text-[10px] leading-snug opacity-60">Group of {selected.length}. Double-click or Alt+click an item to select just that one. Right-click → Ungroup.</p>}

      {single && el.type === 'dimension' && (
        <Field label="Measured"><div className="border border-[color:var(--bp-line)] px-2 py-1.5 font-mono text-xs">{formatMeasure(lenPx, unit)}</div></Field>
      )}

      {single && BOXED.includes(el.type) && 'width' in el && 'height' in el && (
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-1.5">
          <Field label="Width"><NumberField value={Math.round(el.width)} min={8} suffix="px" onChange={(n) => onPatch({ width: n }, 'w')} /></Field>
          <span className="pb-1.5 text-xs opacity-60">×</span>
          <Field label="Height"><NumberField value={Math.round(el.height)} min={8} suffix="px" onChange={(n) => onPatch({ height: n }, 'h')} /></Field>
        </div>
      )}
      {single && (el.type === 'callout' || el.type === 'table') && <Field label="Width"><NumberField value={Math.round(el.width)} min={30} suffix="px" onChange={(n) => onPatch({ width: n }, 'w')} /></Field>}
      {single && el.type === 'text' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="tw-auto" className="text-xs font-normal">Automatic width</Label>
            <Switch id="tw-auto" className={switchCls} checked={!!el.autoWidth}
              onCheckedChange={(v) => onPatch(v ? { autoWidth: true } : { autoWidth: false, width: Math.round(autoTextWidth(el.text, el.style.fontSize)) })} />
          </div>
          {!el.autoWidth && <Field label="Width"><NumberField value={Math.round(el.width)} min={30} suffix="px" onChange={(n) => onPatch({ width: n }, 'w')} /></Field>}
        </div>
      )}

      <Separator className="bg-[color:var(--bp-line)]" />

      {caps.font && <Field label="Font"><BpSelect value={FONTS.some(([v]) => v === s.fontFamily) ? s.fontFamily : FONT_STACKS.mono} onChange={(v) => onPatch({ fontFamily: v })} options={FONTS} /></Field>}
      {(caps.size || caps.textColor) && (
        <div className="grid grid-cols-2 gap-2">
          {caps.size && <Field label="Size"><FontSizeField value={s.fontSize} onChange={(n) => onPatch({ fontSize: n })} /></Field>}
          {caps.textColor && <Field label={caps.textColor} className="min-w-0"><ColorField label={caps.textColor} value={toHex(s.color ?? s.stroke, palette.ink)} onChange={(c) => onPatch({ color: c }, 'color')} /></Field>}
        </div>
      )}

      {caps.line && (
        <>
          <Field label={caps.line}><ColorField label={`${caps.line} color`} value={toHex(s.stroke, palette.ink)} onChange={(c) => onPatch({ stroke: c }, 'stroke')} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Style"><BpSelect value={s.dash} onChange={(v) => onPatch({ dash: v })} options={[['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted']]} /></Field>
            <Field label={`Width · ${s.strokeWidth}`}><div className="pt-2.5"><BpSlider value={s.strokeWidth} min={0.5} max={10} step={0.5} onChange={(v) => onPatch({ strokeWidth: v }, 'sw')} /></div></Field>
          </div>
        </>
      )}

      {caps.optBorder && (
        <Field label="Border">
          {!hasBorder ? (
            <div className="flex gap-2">
              <Button type="button" variant="ghost" className={cn(textBtnCls, 'flex-1 gap-1')} onClick={() => onPatch({ border: 'box', stroke: toHex(s.stroke, palette.ink), strokeWidth: 2 })}><Plus className="size-3.5" /> {caps.optBorder === 'text' ? 'Box outline' : 'Add border'}</Button>
              {caps.optBorder === 'text' && <Button type="button" variant="ghost" className={cn(textBtnCls, 'flex-1 gap-1')} onClick={() => onPatch({ border: 'text', stroke: palette.accent, strokeWidth: 1.5 })}><Plus className="size-3.5" /> Text outline</Button>}
            </div>
          ) : (
            <div className="space-y-2">
              {caps.optBorder === 'text' && <BpSelect value={s.border ?? 'box'} onChange={(v) => onPatch({ border: v })} options={[['box', 'Around the text box'], ['text', 'Around the letters']]} />}
              <ColorField label="Border color" value={toHex(s.stroke, palette.ink)} onChange={(c) => onPatch({ stroke: c }, 'stroke')} />
              <div className="grid grid-cols-2 gap-2">
                <BpSelect value={s.dash} onChange={(v) => onPatch({ dash: v })} options={[['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted']]} />
                <div className="pt-1.5"><BpSlider value={s.strokeWidth} min={0.5} max={8} step={0.5} onChange={(v) => onPatch({ strokeWidth: v }, 'sw')} /></div>
              </div>
              <Button type="button" variant="ghost" className={textBtnCls} onClick={() => onPatch({ border: 'none' })}>Remove border</Button>
            </div>
          )}
        </Field>
      )}

      {caps.bg && (
        <Field label={caps.bg}>
          {!hasBg ? (
            <Button type="button" variant="ghost" className={cn(textBtnCls, 'w-full gap-1')} onClick={() => onPatch({ fill: palette.ink, fillOpacity: 0.2 })}><Plus className="size-3.5" /> Add {caps.bg.toLowerCase()}</Button>
          ) : (
            <div className="space-y-1.5">
              <ColorField label={`${caps.bg} color`} value={toHex(s.fill, palette.bg)} onChange={(c) => onPatch({ fill: c }, 'fill')} />
              <div className="pt-1"><BpSlider value={s.fillOpacity} min={0.05} max={1} step={0.05} onChange={(v) => onPatch({ fillOpacity: v }, 'fo')} /></div>
              <Button type="button" variant="ghost" className={textBtnCls} onClick={() => onPatch({ fill: 'none' })}>Remove</Button>
            </div>
          )}
        </Field>
      )}

      <Field label={`Opacity · ${Math.round(s.opacity * 100)}%`}><BpSlider value={s.opacity} min={0.1} max={1} step={0.05} onChange={(v) => onPatch({ opacity: v }, 'op')} /></Field>
      {single && el.type === 'image' && (
        <Field label="Blueprint filter"><BpSelect value={el.filter} onChange={(v) => onPatch({ filter: v })} options={[['none', 'None'], ['cyanotype', 'Cyanotype tint'], ['edges', 'Edge highlight'], ['invert', 'Invert']]} /></Field>
      )}

      <Separator className="bg-[color:var(--bp-line)]" />
      <Field label="Animation (plays in GIF export)">
        <BpSelect value={anim.type} options={ANIM_LABELS.filter(([t]) => t === 'none' || allowed.includes(t))}
          onChange={(v) => onPatch({ anim: v === 'none' ? undefined : { type: v as AnimType, start: anim.start, duration: ANIM_DEFAULTS[v as AnimType].duration } })} />
        {anim.type !== 'none' && (
          <div className="grid grid-cols-2 gap-2 pt-1">
            <Field label="Start"><DecimalField value={anim.start} suffix="s" onChange={(n) => onPatch({ anim: { ...anim, start: n } }, 'as')} /></Field>
            <Field label={anim.type === 'pulse' || anim.type === 'blink' ? 'Cycle' : 'Length'}><DecimalField value={anim.duration} min={0.2} suffix="s" onChange={(n) => onPatch({ anim: { ...anim, duration: n } }, 'ad')} /></Field>
          </div>
        )}
      </Field>

      {onAnimateGroup && (
        <Button type="button" variant="ghost" className={cn(textBtnCls, 'w-full')} onClick={onAnimateGroup}>Animate this drawing frame by frame…</Button>
      )}

      <Separator className="bg-[color:var(--bp-line)]" />
      <Field label="Layer">
        <div className="grid grid-cols-4 gap-1">
          <IconBtn icon={<ArrowDownToLine className="size-4" />} label="Send to back" className="size-8 w-full" onClick={() => onOrder('back')} />
          <IconBtn icon={<ChevronDown className="size-4" />} label="Backward" className="size-8 w-full" onClick={() => onOrder('backward')} />
          <IconBtn icon={<ChevronUp className="size-4" />} label="Forward" className="size-8 w-full" onClick={() => onOrder('forward')} />
          <IconBtn icon={<ArrowUpToLine className="size-4" />} label="Bring to front" className="size-8 w-full" onClick={() => onOrder('front')} />
        </div>
      </Field>
    </aside>
  );
}
