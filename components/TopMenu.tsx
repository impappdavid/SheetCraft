'use client';

import { useRef } from 'react';
import { Crop, Download, FilePlus2, FolderOpen, ImagePlus, Menu, Save, SlidersHorizontal, LayoutTemplate, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { itemCls, popCls } from './bp-ui';

interface Props {
  onNew: () => void; onOpen: () => void; onSave: () => void; onDownload: () => void; onOpenFile: () => void; onExport: () => void; onBoard: () => void; onProject: () => void;
  onUploadImages: (files: File[]) => void;
}

export default function TopMenu(p: Props) {
  const file = useRef<HTMLInputElement>(null);
  const lbl = 'text-[10px] uppercase tracking-[0.12em] font-normal opacity-70';
  return (
    <div className="fixed left-4 top-4 z-40">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button type="button" variant="ghost" size="icon" aria-label="Menu"
              className="size-8 rounded-none border border-dashed border-[color:var(--bp-ink)] bg-[color:var(--bp-panel)] text-[color:var(--bp-ink)] hover:bg-[color:var(--bp-dim)] hover:text-[color:var(--bp-ink)] aria-expanded:bg-[color:var(--bp-ink)] aria-expanded:text-[color:var(--bp-bg)]" />
          }
        >
          <Menu className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="bottom" sideOffset={6} className={cn(popCls, 'w-64 text-xs')}>
          <DropdownMenuGroup>
            <DropdownMenuLabel className={lbl}>Project</DropdownMenuLabel>
            <DropdownMenuItem className={itemCls} onClick={p.onNew}><FilePlus2 /> New project…</DropdownMenuItem>
            <DropdownMenuItem className={itemCls} onClick={p.onProject}><LayoutTemplate /> Project settings…</DropdownMenuItem>
            <DropdownMenuItem className={itemCls} onClick={p.onSave}><Save /> Save project</DropdownMenuItem>
            <DropdownMenuItem className={itemCls} onClick={p.onOpen}><FolderOpen /> Open project…</DropdownMenuItem>
            <DropdownMenuItem className={itemCls} onClick={p.onDownload}><Download /> Download project file</DropdownMenuItem>
            <DropdownMenuItem className={itemCls} onClick={p.onOpenFile}><Upload /> Open from a file…</DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator className="bg-[color:var(--bp-line)]" />
          <DropdownMenuGroup>
            <DropdownMenuLabel className={lbl}>Image</DropdownMenuLabel>
            <DropdownMenuItem className={itemCls} onClick={() => setTimeout(() => file.current?.click(), 0)}><ImagePlus /> Add image…</DropdownMenuItem>
            <DropdownMenuItem className={itemCls} onClick={p.onExport}><Crop /> Export image…</DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator className="bg-[color:var(--bp-line)]" />
          <DropdownMenuGroup>
            <DropdownMenuLabel className={lbl}>Board</DropdownMenuLabel>
            <DropdownMenuItem className={itemCls} onClick={p.onBoard}><SlidersHorizontal /> Board settings…</DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { const f = Array.from(e.target.files ?? []); if (f.length) p.onUploadImages(f); e.target.value = ''; }} />
    </div>
  );
}
