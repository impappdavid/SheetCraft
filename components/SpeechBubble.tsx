'use client';

import { AlertTriangle, Check, Loader2, Mic } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface AiStatus { text: string; kind: 'info' | 'ok' | 'error' }
interface Props { listening: boolean; interim: string; status: AiStatus | null }

/** Square status bubble, top center. Shows live speech while talking, then only the AI's status (never the prompt). */
export default function SpeechBubble({ listening, interim, status }: Props) {
  const text = listening ? interim || 'Listening…' : interim ? interim : status?.text;
  if (!text) return null;
  const kind = listening || interim ? 'info' : status?.kind ?? 'info';
  return (
    <div role="status" aria-live="polite"
      className={cn('fixed left-1/2 top-4 z-40 flex max-w-[min(420px,70vw)] -translate-x-1/2 items-center gap-2 border border-[color:var(--bp-line)] bg-[color:var(--bp-panel)] px-3 py-2 text-xs leading-snug text-[color:var(--bp-ink)] shadow-lg backdrop-blur-md',
        kind === 'error' && 'border-red-400 text-red-300')}>
      {listening ? <Mic className="size-3.5 shrink-0 animate-pulse text-[#e0245e]" />
        : kind === 'error' ? <AlertTriangle className="size-3.5 shrink-0" />
          : kind === 'ok' ? <Check className="size-3.5 shrink-0" />
            : <Loader2 className="size-3.5 shrink-0 animate-spin" />}
      <span className="min-w-0 break-words">{text}</span>
    </div>
  );
}
