'use client';

import { useEffect, useRef } from 'react';
import { ArrowDownToLine, ArrowUpToLine, Clapperboard, Copy, Group, Lock, LockOpen, Trash2, Ungroup } from 'lucide-react';
import { cn } from '@/lib/utils';
import { panelCls } from './bp-ui';

interface Props {
  at: { x: number; y: number };
  count: number; canUngroup: boolean; allLocked: boolean;
  onClose: () => void; onGroup: () => void; onUngroup: () => void; onDuplicate: () => void;
  onFront: () => void; onBack: () => void; onLock: () => void; onDelete: () => void;
  onMotion?: () => void;
}

/** Small square right-click menu (Group / Ungroup and friends). */
export default function ContextMenu(p: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) p.onClose(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') p.onClose(); };
    window.addEventListener('mousedown', away); window.addEventListener('keydown', esc); window.addEventListener('wheel', p.onClose, { passive: true });
    return () => { window.removeEventListener('mousedown', away); window.removeEventListener('keydown', esc); window.removeEventListener('wheel', p.onClose); };
  }, [p.onClose]); // eslint-disable-line react-hooks/exhaustive-deps

  const left = Math.min(p.at.x, (typeof window === 'undefined' ? 1200 : window.innerWidth) - 220);
  const top = Math.min(p.at.y, (typeof window === 'undefined' ? 800 : window.innerHeight) - 300);
  const Item = ({ icon, label, onClick, disabled, hint }: { icon: React.ReactNode; label: string; onClick: () => void; disabled?: boolean; hint?: string }) => (
    <button type="button" disabled={disabled} onClick={() => { onClick(); p.onClose(); }}
      className={cn('flex w-full items-center gap-2 px-2 py-1.5 text-left text-xs hover:bg-[color:var(--bp-dim)] disabled:opacity-35 disabled:hover:bg-transparent')}>
      <span className="grid w-4 place-items-center">{icon}</span><span className="flex-1">{label}</span>{hint && <kbd className="text-[10px] opacity-60">{hint}</kbd>}
    </button>
  );
  const sep = <div className="my-1 h-px bg-[color:var(--bp-line)]" />;
  return (
    <div ref={ref} role="menu" className={cn(panelCls, 'fixed z-[70] w-52 p-1 shadow-xl')} style={{ left, top }} onContextMenu={(e) => e.preventDefault()}>
      <Item icon={<Group className="size-3.5" />} label="Group" disabled={p.count < 2} onClick={p.onGroup} />
      <Item icon={<Ungroup className="size-3.5" />} label="Ungroup" disabled={!p.canUngroup} onClick={p.onUngroup} />
      <Item icon={<Clapperboard className="size-3.5" />} label="Animate drawing…" disabled={!p.onMotion} onClick={() => p.onMotion?.()} />
      {sep}
      <Item icon={<Copy className="size-3.5" />} label="Duplicate" hint="Ctrl D" onClick={p.onDuplicate} />
      <Item icon={<ArrowUpToLine className="size-3.5" />} label="Bring to front" onClick={p.onFront} />
      <Item icon={<ArrowDownToLine className="size-3.5" />} label="Send to back" onClick={p.onBack} />
      <Item icon={p.allLocked ? <LockOpen className="size-3.5" /> : <Lock className="size-3.5" />} label={p.allLocked ? 'Unlock' : 'Lock'} onClick={p.onLock} />
      {sep}
      <Item icon={<Trash2 className="size-3.5" />} label="Delete" hint="Del" onClick={p.onDelete} />
      <div className="px-2 pb-1 pt-1.5 text-[10px] leading-snug opacity-60">Alt+click picks one item inside a group.</div>
    </div>
  );
}
