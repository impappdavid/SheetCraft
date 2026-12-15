'use client';

import * as React from 'react';
import { HexColorPicker } from 'react-colorful';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/** Theme hooks: the page writes --bp-* variables to :root, so portaled popovers match the board colors too. */
export const panelCls = 'border border-[color:var(--bp-line)] bg-[color:var(--bp-panel)] text-[color:var(--bp-ink)] backdrop-blur-md';
export const popCls = cn(panelCls, 'rounded-none shadow-xl');
export const itemCls = 'rounded-none focus:bg-[color:var(--bp-dim)] focus:text-[color:var(--bp-ink)] data-[highlighted]:bg-[color:var(--bp-dim)] data-[highlighted]:text-[color:var(--bp-ink)]';
export const fieldCls = 'h-8 rounded-none border-[color:var(--bp-line)] bg-transparent px-2 text-xs text-[color:var(--bp-ink)] shadow-none placeholder:text-[color:var(--bp-ink)]/50 focus-visible:border-[color:var(--bp-accent)] focus-visible:ring-1 focus-visible:ring-[color:var(--bp-accent)]';
export const btnCls = 'size-9 shrink-0 rounded-none border border-[color:var(--bp-line)] bg-transparent text-[color:var(--bp-ink)] hover:bg-[color:var(--bp-dim)] hover:text-[color:var(--bp-ink)] disabled:opacity-35';
export const btnActiveCls = 'bg-[color:var(--bp-ink)] text-[color:var(--bp-bg)] hover:bg-[color:var(--bp-ink)] hover:text-[color:var(--bp-bg)]';
export const switchCls = 'rounded-none [&_[data-slot=switch-thumb]]:rounded-none data-checked:bg-[color:var(--bp-accent)]';
export const textBtnCls = 'h-8 rounded-none border border-[color:var(--bp-line)] bg-transparent px-3 text-xs text-[color:var(--bp-ink)] hover:bg-[color:var(--bp-dim)] hover:text-[color:var(--bp-ink)]';
export const primaryBtnCls = 'h-8 rounded-none border-0 bg-[color:var(--bp-accent)] px-3 text-xs font-semibold text-[#111] hover:bg-[color:var(--bp-accent)] hover:brightness-110 hover:text-[#111]';

export function Corners() {
  const c = 'pointer-events-none absolute size-3 border-[color:var(--bp-ink)]';
  return (
    <>
      <span className={cn(c, '-left-1.5 -top-1.5 border-l border-t')} /><span className={cn(c, '-right-1.5 -top-1.5 border-r border-t')} />
      <span className={cn(c, '-bottom-1.5 -left-1.5 border-b border-l')} /><span className={cn(c, '-bottom-1.5 -right-1.5 border-b border-r')} />
    </>
  );
}

interface IconBtnProps extends Omit<React.ComponentProps<typeof Button>, 'children'> {
  icon: React.ReactNode; label: string; active?: boolean; side?: 'top' | 'bottom' | 'left' | 'right';
}
/** Base UI style: the trigger is rendered *as* our Button via the `render` prop (no asChild). */
export const IconBtn = React.forwardRef<HTMLButtonElement, IconBtnProps>(function IconBtn({ icon, label, active, side = 'top', className, ...rest }, ref) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button ref={ref} type="button" variant="ghost" size="icon" aria-label={label} aria-pressed={active} className={cn(btnCls, active && btnActiveCls, className)} {...rest}>
            {icon}
          </Button>
        }
      />
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  );
});

export function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return <div className={cn('space-y-1', className)}><div className="text-[10px] uppercase tracking-[0.12em] opacity-70">{label}</div>{children}</div>;
}

export function BpSelect({ value, onChange, options, className, placeholder }: { value: string; onChange: (v: string) => void; options: [string, string][]; className?: string; placeholder?: string }) {
  return (
    <Select value={value} onValueChange={(v) => { if (v != null) onChange(String(v)); }} items={options.map(([v, l]) => ({ value: v, label: l }))}>
      <SelectTrigger className={cn(fieldCls, 'w-full justify-between data-[size=default]:h-8 data-[size=sm]:h-8', className)}><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent className={popCls} alignItemWithTrigger={false} side="bottom" align="start" sideOffset={4}>
        {options.map(([v, l]) => <SelectItem key={v} value={v} className={itemCls}>{l}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export function BpSlider({ value, min, max, step, onChange }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return <Slider value={[value]} min={min} max={max} step={step} onValueChange={(v) => onChange(Array.isArray(v) ? v[0] : (v as number))} className="py-1 [&_[data-slot=slider-thumb]]:rounded-none [&_[data-slot=slider-track]]:rounded-none [&_[data-slot=slider-range]]:rounded-none" />;
}

const SWATCHES = ['#ffffff', '#f4f8ff', '#ffd24a', '#ff9f43', '#ff5d73', '#ff2d95', '#b794f6', '#4fd1ff', '#4ade80', '#1a2b48', '#111111', '#9aa5b1'];
export function ColorField({ value, onChange, onClear, label }: { value: string; onChange: (hex: string) => void; onClear?: () => void; label: string }) {
  const [hex, setHex] = React.useState(value);
  React.useEffect(() => { setHex(value); }, [value]);
  return (
    <Popover>
      <PopoverTrigger aria-label={label} className="flex h-8 w-full items-center gap-2 rounded-none border border-[color:var(--bp-line)] px-2 text-xs hover:bg-[color:var(--bp-dim)]">
        <span className="size-4 rounded-none border border-[color:var(--bp-line)]" style={{ background: value }} />
        <span className="font-mono uppercase">{value}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className={cn(popCls, 'w-56 space-y-3 p-3')}>
        <HexColorPicker color={value} onChange={onChange} style={{ width: '100%', height: 140 }} />
        <Input value={hex} spellCheck={false} className={cn(fieldCls, 'font-mono uppercase')}
          onChange={(e) => { setHex(e.target.value); if (/^#[0-9a-f]{6}$/i.test(e.target.value)) onChange(e.target.value); }} />
        <div className="grid grid-cols-6 gap-1.5">
          {SWATCHES.map((c) => <button key={c} type="button" aria-label={c} onClick={() => onChange(c)} className="size-6 rounded-none border border-[color:var(--bp-line)]" style={{ background: c }} />)}
        </div>
        {onClear && <Button type="button" variant="ghost" className={cn(textBtnCls, 'w-full')} onClick={onClear}>No fill</Button>}
      </PopoverContent>
    </Popover>
  );
}

export function NumberField({ value, onChange, min = 1, max = 20000, suffix, className }: { value: number; onChange: (n: number) => void; min?: number; max?: number; suffix?: string; className?: string }) {
  const [t, setT] = React.useState(String(value));
  React.useEffect(() => { setT(String(value)); }, [value]);
  const commit = () => { const n = Math.round(Number(t)); if (Number.isFinite(n) && t !== '') onChange(Math.min(max, Math.max(min, n))); else setT(String(value)); };
  return (
    <div className={cn('relative', className)}>
      <Input inputMode="numeric" value={t} className={cn(fieldCls, suffix && 'pr-7')} onChange={(e) => setT(e.target.value.replace(/[^\d]/g, ''))}
        onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
      {suffix && <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] opacity-60">{suffix}</span>}
    </div>
  );
}

const SIZES = [8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64, 72, 96];
/** Editable combobox: type any size or pick a preset (self-contained list, no popover focus tricks). */
export function FontSizeField({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [open, setOpen] = React.useState(false);
  const [t, setT] = React.useState(String(value));
  const root = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { setT(String(value)); }, [value]);
  React.useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('mousedown', away);
    return () => window.removeEventListener('mousedown', away);
  }, [open]);
  const commit = () => { const n = Math.round(Number(t)); if (Number.isFinite(n) && n >= 4 && n <= 400) onChange(n); else setT(String(value)); };
  return (
    <div ref={root} className="relative">
      <div className="flex">
        <Input inputMode="numeric" value={t} aria-label="Font size" className={cn(fieldCls, 'rounded-r-none border-r-0')}
          onChange={(e) => setT(e.target.value.replace(/[^\d]/g, ''))} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
        <Button type="button" variant="ghost" size="icon" aria-label="Font size presets" aria-expanded={open} onClick={() => setOpen((o) => !o)}
          className="size-8 rounded-none border border-[color:var(--bp-line)] text-[color:var(--bp-ink)] hover:bg-[color:var(--bp-dim)] hover:text-[color:var(--bp-ink)]"><ChevronDown className="size-4" /></Button>
      </div>
      {open && (
        <div className={cn(popCls, 'absolute right-0 top-full z-50 mt-1 max-h-52 w-24 overflow-y-auto rounded-none p-1')}>
          {SIZES.map((s) => (
            <button key={s} type="button" onClick={() => { onChange(s); setOpen(false); }}
              className={cn('block w-full rounded-none px-2 py-1 text-left text-xs hover:bg-[color:var(--bp-dim)]', s === value && 'bg-[color:var(--bp-dim)] font-semibold')}>{s}</button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Decimal number box (e.g. seconds): type 1.5, press Enter or leave the field. */
export function DecimalField({ value, onChange, min = 0, max = 600, suffix, className }: { value: number; onChange: (n: number) => void; min?: number; max?: number; suffix?: string; className?: string }) {
  const [t, setT] = React.useState(String(value));
  React.useEffect(() => { setT(String(value)); }, [value]);
  const commit = () => { const n = parseFloat(t.replace(',', '.')); if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, Math.round(n * 100) / 100))); else setT(String(value)); };
  return (
    <div className={cn('relative', className)}>
      <Input inputMode="decimal" value={t} className={cn(fieldCls, suffix && 'pr-6')} onChange={(e) => setT(e.target.value.replace(/[^\d.,]/g, ''))}
        onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
      {suffix && <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] opacity-60">{suffix}</span>}
    </div>
  );
}
