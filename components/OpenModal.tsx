'use client';

import { useCallback, useEffect, useState } from 'react';
import { FolderOpen, Loader2, Trash2 } from 'lucide-react';
import { deleteFromFolder, listProjects, type ProjectItem } from '@/lib/projectsApi';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import Modal from './Modal';
import { Field, IconBtn, fieldCls, textBtnCls } from './bp-ui';

/** Lists the projects in the project folder with preview, title and date. */
export default function OpenModal({ dir, onDir, onOpen, onClose }: { dir: string; onDir: (d: string) => void; onOpen: (id: string) => void; onClose: () => void }) {
  const [items, setItems] = useState<ProjectItem[] | null>(null);
  const [shown, setShown] = useState('');
  const [err, setErr] = useState('');
  const [draft, setDraft] = useState(dir);

  const load = useCallback(async (d: string) => {
    setItems(null); setErr('');
    try { const r = await listProjects(d); setItems(r.items); setShown(r.dir); } catch (e) { setErr(e instanceof Error ? e.message : 'Could not read the folder'); setItems([]); }
  }, []);
  useEffect(() => { void load(dir); }, [dir, load]);

  return (
    <Modal title="Open project" onClose={onClose}>
      <Field label="Project folder">
        <div className="flex gap-2">
          <Input value={draft} placeholder={shown || 'default: ./projects in this app'} className={fieldCls} onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') onDir(draft.trim()); }} />
          <Button type="button" variant="ghost" className={textBtnCls} onClick={() => onDir(draft.trim())}>Use</Button>
        </div>
        <p className="pt-1 text-[10px] leading-snug opacity-60">{shown ? `Showing: ${shown}` : ''} Leave empty for the default folder. Saving also uses this folder.</p>
      </Field>

      {err && <p className="text-xs text-red-400">{err}</p>}
      {!items && <div className="flex items-center gap-2 text-xs"><Loader2 className="size-4 animate-spin" /> Reading folder…</div>}
      {items && !items.length && !err && <p className="text-xs opacity-70">No saved projects in this folder yet. Use Menu → Save project.</p>}
      <div className="grid gap-2">
        {items?.map((it) => (
          <div key={it.id} className="flex gap-3 border border-[color:var(--bp-line)] p-2 hover:bg-[color:var(--bp-dim)]">
            <button type="button" className="flex min-w-0 flex-1 gap-3 text-left" onClick={() => onOpen(it.id)}>
              <div className="grid h-20 w-28 shrink-0 place-items-center overflow-hidden border border-[color:var(--bp-line)] bg-black/20">
                {it.thumb
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={it.thumb} alt="" className="max-h-full max-w-full object-contain" />
                  : <FolderOpen className="size-6 opacity-40" />}
              </div>
              <div className="min-w-0 space-y-0.5 text-xs">
                <div className="truncate text-sm font-semibold">{it.title || 'Untitled'}</div>
                <div className="opacity-70">{it.updated ? new Date(it.updated).toLocaleString() : it.date}</div>
                <div className="opacity-60">{it.sheets > 1 ? `${it.sheets} canvases · ` : ''}{it.width} × {it.height} px</div>
              </div>
            </button>
            <IconBtn icon={<Trash2 className="size-4" />} label="Delete this project" className="size-8 self-start"
              onClick={async () => { if (window.confirm(`Delete "${it.title || 'Untitled'}" from the folder?`)) { await deleteFromFolder(dir, it.id); void load(dir); } }} />
          </div>
        ))}
      </div>
    </Modal>
  );
}
