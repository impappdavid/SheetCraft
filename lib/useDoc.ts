import { useCallback, useRef, useState } from 'react';
import type { ProjectDoc } from '@/types/canvas';

/** Document state + undo/redo. `commit(fn, key)` coalesces rapid edits that share a key (typing, slider drags). */
export function useDoc(initial: ProjectDoc) {
  const [doc, setDoc] = useState<ProjectDoc>(initial);
  const docRef = useRef(doc);
  const past = useRef<ProjectDoc[]>([]);
  const future = useRef<ProjectDoc[]>([]);
  const last = useRef<{ key: string; t: number } | null>(null);

  const commit = useCallback((fn: (d: ProjectDoc) => ProjectDoc, key?: string) => {
    const cur = docRef.current;
    const next = fn(cur);
    if (next === cur) return;
    const now = Date.now();
    const coalesce = !!key && last.current?.key === key && now - last.current.t < 900;
    if (!coalesce) { past.current.push(cur); if (past.current.length > 100) past.current.shift(); }
    future.current = [];
    last.current = key ? { key, t: now } : null;
    docRef.current = next;
    setDoc(next);
  }, []);

  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(docRef.current);
    docRef.current = prev; last.current = null; setDoc(prev);
  }, []);
  const redo = useCallback(() => {
    const nxt = future.current.pop();
    if (!nxt) return;
    past.current.push(docRef.current);
    docRef.current = nxt; last.current = null; setDoc(nxt);
  }, []);
  const reset = useCallback((d: ProjectDoc) => {
    past.current = []; future.current = []; last.current = null;
    docRef.current = d; setDoc(d);
  }, []);

  return { doc, commit, undo, redo, reset, canUndo: past.current.length > 0, canRedo: future.current.length > 0 };
}
