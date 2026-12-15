'use client';

import { useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { IconBtn, panelCls } from './bp-ui';

/** Square, vertically long modal (title · scrollable body · footer). */
export default function Modal({ title, onClose, children, footer, locked = false }: { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; locked?: boolean }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !locked) onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose, locked]);
  return (
    <div className="fixed inset-0 z-[45] grid place-items-center bg-black/55 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget && !locked) onClose(); }}>
      <section role="dialog" aria-label={title} className={cn(panelCls, 'flex max-h-[94vh] w-[440px] max-w-full flex-col bg-[color:var(--popover)] shadow-2xl')}>
        <header className="flex items-center justify-between border-b border-[color:var(--bp-line)] px-4 py-3">
          <h2 className="text-xs uppercase tracking-[0.14em]">{title}</h2>
          <IconBtn icon={<X className="size-4" />} label="Close" side="left" className="size-7" disabled={locked} onClick={onClose} />
        </header>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden p-4">{children}</div>
        {footer && <footer className="flex items-center justify-end gap-2 border-t border-[color:var(--bp-line)] px-4 py-3">{footer}</footer>}
      </section>
    </div>
  );
}
