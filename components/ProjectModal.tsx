'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { BoardSettings, BoardUnit, ProjectMeta, Sheet } from '@/types/canvas';
import { PROJECT_PRESETS } from '@/lib/project';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import Modal from './Modal';
import { SheetPreview } from './Previews';
import { BpSelect, Field, NumberField, fieldCls, primaryBtnCls, switchCls, textBtnCls } from './bp-ui';

/** width / height / sheetName describe the canvas being created or edited. */
export interface ProjectDraft extends ProjectMeta { unit: BoardUnit; sheetName: string }
interface Props {
  mode: 'new' | 'edit'; initial: ProjectDraft; board: BoardSettings; hasContent: boolean;
  sheets?: Sheet[]; activeId?: string; onPick?: (id: string) => void; onAddSheet?: (w: number, h: number) => void; onDeleteSheet?: () => void;
  onChange: (d: ProjectDraft) => void; onCreate: (d: ProjectDraft) => void; onClose: () => void;
}

/** New project / project settings. The preview updates live (rulers on/off, size, title block). */
export default function ProjectModal({ mode, initial, board, hasContent, sheets = [], activeId, onPick, onAddSheet, onDeleteSheet, onChange, onCreate, onClose }: Props) {
  const [d, setD] = useState<ProjectDraft>(initial);
  const set = (p: Partial<ProjectDraft>) => { const n = { ...d, ...p }; setD(n); if (mode === 'edit') onChange(n); };
  const preset = PROJECT_PRESETS.find(([, w, h]) => w === d.width && h === d.height)?.[0] ?? 'Custom';
  return (
    <Modal title={mode === 'new' ? 'New project' : 'Project settings'} onClose={onClose}
      footer={mode === 'new'
        ? <><Button type="button" variant="ghost" className={textBtnCls} onClick={onClose}>Cancel</Button><Button type="button" className={primaryBtnCls} onClick={() => onCreate(d)}>Create project</Button></>
        : <Button type="button" className={primaryBtnCls} onClick={onClose}>Done</Button>}>
      <SheetPreview project={d} board={{ ...board, unit: d.unit }} />

      <Field label="Project title"><Input value={d.title} className={fieldCls} onChange={(e) => set({ title: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date"><Input value={d.date} className={fieldCls} onChange={(e) => set({ date: e.target.value })} /></Field>
        <Field label="Made by"><Input value={d.author} className={fieldCls} onChange={(e) => set({ author: e.target.value })} /></Field>
      </div>

      {mode === 'edit' && sheets.length > 0 && (
        <Field label={`Canvas (${sheets.length})`}>
          <BpSelect value={activeId ?? sheets[0].id} onChange={(v) => onPick?.(v)} options={sheets.map((s) => [s.id, `${s.name} · ${s.width} × ${s.height}`] as [string, string])} />
          <div className="flex gap-2 pt-1">
            <Button type="button" variant="ghost" className={cn(textBtnCls, 'flex-1 gap-1')} onClick={() => onAddSheet?.(d.width, d.height)}><Plus className="size-3.5" /> Add canvas</Button>
            <Button type="button" variant="ghost" className={cn(textBtnCls, 'flex-1 gap-1')} disabled={sheets.length < 2} onClick={onDeleteSheet}><Trash2 className="size-3.5" /> Delete this canvas</Button>
          </div>
        </Field>
      )}
      <Field label="Canvas name"><Input value={d.sheetName} className={fieldCls} onChange={(e) => set({ sheetName: e.target.value })} /></Field>

      <Field label="Canvas size (fixed)">
        <BpSelect value={preset} onChange={(v) => { const p = PROJECT_PRESETS.find(([n]) => n === v); if (p) set({ width: p[1], height: p[2] }); }}
          options={[...PROJECT_PRESETS.map(([n, w, h]) => [n, `${n} · ${w} × ${h}`] as [string, string]), ['Custom', 'Custom size']]} />
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 pt-1">
          <NumberField value={d.width} min={300} max={8000} suffix="px" onChange={(width) => set({ width })} />
          <span className="text-xs opacity-60">×</span>
          <NumberField value={d.height} min={300} max={8000} suffix="px" onChange={(height) => set({ height })} />
        </div>
      </Field>

      <Field label="Ruler & measure unit">
        <BpSelect value={d.unit} onChange={(v) => set({ unit: v as BoardUnit })} options={[['px', 'Pixels'], ['mm', 'Millimeters'], ['cm', 'Centimeters (1cm, 2cm…)'], ['in', 'Inches']]} />
      </Field>

      {([['showTitleBlock', 'Project / date / made by'], ['showRulers', 'Rulers around the canvas']] as const).map(([k, l]) => (
        <div key={k} className="flex items-center justify-between gap-2">
          <Label htmlFor={`pm-${k}`} className="text-xs font-normal">{l}</Label>
          <Switch id={`pm-${k}`} className={switchCls} checked={d[k]} onCheckedChange={(v) => set({ [k]: v } as Partial<ProjectDraft>)} />
        </div>
      ))}
      {mode === 'new' && hasContent && <p className="text-[11px] leading-snug text-[color:var(--bp-accent)]">This replaces the current board. Ctrl+Z brings it back.</p>}
    </Modal>
  );
}
