'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, LayoutGrid, Mic, Paperclip, RefreshCw, Send, Square, Sparkles, X } from 'lucide-react';
import type { ChatMessage } from '@/types/canvas';
import { VOICE_LANGS, type VoiceEngine } from '@/lib/useVoice';
import { RECOMMENDED } from '@/lib/ollama';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { BpSelect, IconBtn, fieldCls, panelCls, switchCls, textBtnCls } from './bp-ui';

interface Props {
  open: boolean; onOpen: (o: boolean) => void;
  messages: ChatMessage[]; busy: boolean; locked: boolean;
  onSend: (text: string, withSnapshot: boolean) => void; onCancel: () => void; onRearrange: () => void;
  withSnap: boolean; onWithSnap: (v: boolean) => void;
  animateAi: boolean; onAnimateAi: (v: boolean) => void;
  textModel: string; drawModel: string; models: string[]; onTextModel: (m: string) => void; onDrawModel: (m: string) => void; onRefreshModels: () => void;
  engine: VoiceEngine; onEngine: (e: VoiceEngine) => void; lang: string; onLang: (l: string) => void;
  attachments: string[]; onAttach: (files: File[]) => void; onRemoveAttachment: (i: number) => void;
}

function ModelPicker({ label, hint, value, models, suggestions, onChange }: { label: string; hint: string; value: string; models: string[]; suggestions: string[]; onChange: (m: string) => void }) {
  const options: [string, string][] = Array.from(new Set([value, ...models])).filter(Boolean).map((m) => [m, m]);
  const installed = (m: string) => models.some((x) => x === m || x.startsWith(`${m}:`) || m.startsWith(`${x}:`));
  return (
    <div className="space-y-1">
      <div className="text-[10px] uppercase tracking-[0.12em] opacity-70">{label}</div>
      {models.length > 0 ? <BpSelect value={value} onChange={onChange} options={options} /> : <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder="model name" className={fieldCls} />}
      <p className="text-[10px] leading-snug opacity-60">{hint}</p>
      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px]">
        {suggestions.map((m) => (
          <button key={m} type="button" title={installed(m) ? 'installed: click to use' : `not installed: ollama pull ${m}`} onClick={() => onChange(m)} className="underline-offset-2 hover:underline">
            {installed(m) ? '✓ ' : '⬇ '}{m}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function ChatDrawer(p: Props) {
  const [draft, setDraft] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [p.messages, p.open]);
  const ready = (draft.trim() || p.attachments.length) && !p.busy && !p.locked;
  const submit = () => { if (ready) { p.onSend(draft.trim() || 'Draw what is in the attached picture.', p.withSnap); setDraft(''); } };
  const lastUser = [...p.messages].reverse().find((m) => m.role === 'user');

  return (
    <aside className={cn(panelCls, 'fixed right-0 top-0 z-50 flex h-full w-[380px] max-w-[92vw] flex-col transition-transform duration-200')}
      style={{ transform: p.open ? 'translateX(0)' : 'translateX(105%)' }} aria-hidden={!p.open} inert={!p.open}>
      <div className="flex items-center justify-between border-b border-[color:var(--bp-line)] p-3">
        <div className="text-[10px] uppercase tracking-[0.12em] opacity-75">AI console · local Ollama</div>
        <IconBtn icon={<X className="size-4" />} label="Close" side="left" className="size-7" onClick={() => p.onOpen(false)} />
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overflow-x-hidden">
        <div className="space-y-3 border-b border-[color:var(--bp-line)] p-3">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1 space-y-3">
              <ModelPicker label="Model for text & answers" hint="Fast, text only. Used for notes, equations, layout." value={p.textModel} models={p.models} suggestions={RECOMMENDED.text} onChange={p.onTextModel} />
              <ModelPicker label="Model for drawing & pictures" hint="Needs vision. Used for “draw …” and when you attach a picture." value={p.drawModel} models={p.models} suggestions={RECOMMENDED.draw} onChange={p.onDrawModel} />
            </div>
            <IconBtn icon={<RefreshCw className="size-4" />} label="Refresh installed models" side="left" className="size-8" onClick={p.onRefreshModels} />
          </div>
          <p className="text-[10px] leading-snug opacity-60">Common drawings (house, bicycle, dog, rocket…) come instantly from the built-in library, with no model at all.</p>
          <div className="grid grid-cols-2 gap-2">
            <BpSelect value={p.engine} onChange={(v) => p.onEngine(v as VoiceEngine)} options={[['browser', 'Browser speech'], ['whisper', 'Local Whisper']]} />
            <BpSelect value={p.lang} onChange={p.onLang} options={VOICE_LANGS} />
          </div>
          <p className="text-[10px] leading-snug opacity-60">The language is used for dictation and the AI answers in it. {p.engine === 'browser' ? 'Brave has no browser speech; choose Local Whisper there.' : ''}</p>
        </div>

        <div className="space-y-2 px-3">
          <div className="text-[10px] uppercase tracking-[0.12em] opacity-70">Quick actions</div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" className={cn(textBtnCls, 'gap-1.5')} disabled={p.busy || p.locked} onClick={p.onRearrange}><LayoutGrid className="size-3.5" /> Rearrange</Button>
          </div>
          <div className="flex items-center gap-2"><Switch id="bp-reveal" className={switchCls} checked={p.animateAi} onCheckedChange={p.onAnimateAi} /><Label htmlFor="bp-reveal" className="flex items-center gap-1.5 text-[11px] font-normal"><Sparkles className="size-3.5" /> Watch the AI draw and type</Label></div>
        </div>

        <div ref={log} className="space-y-3 px-3 pb-3 text-[13px]">
          {!p.messages.length && <p className="opacity-70">Try: “draw me a bicycle”, “write facts about black holes”, attach a photo and say “draw this”, or hold the mic and say “write Newton’s gravity formula”. Press ↑ to reuse your last request.</p>}
          {p.messages.map((m) => (
            <div key={m.id} className={m.role === 'user' ? 'text-right' : ''}>
              <div className={cn('inline-block max-w-full whitespace-pre-wrap break-words border border-[color:var(--bp-line)] px-2.5 py-1.5 text-left', m.role === 'user' && 'bg-[color:var(--bp-dim)]', m.error && 'text-red-400')}>
                {m.via === 'voice' && <Mic className="mr-1.5 inline size-3 -translate-y-px opacity-70" aria-label="spoken" />}{m.text}
              </div>
              {!!m.actions?.length && (
                <details className="mt-1 text-[11px] opacity-80"><summary className="cursor-pointer">{m.actions.length} tool action(s)</summary>
                  <ul className="ml-4 list-disc">{m.actions.map((a, i) => <li key={i}>{a}</li>)}</ul>
                </details>
              )}
              {m.snapshotUrl && (
                <details className="mt-1 text-[11px] opacity-80"><summary className="cursor-pointer">what the AI saw</summary>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.snapshotUrl} alt="Canvas snapshot sent to the vision model" className="mt-1 w-full border border-[color:var(--bp-line)]" />
                </details>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-2 border-t border-[color:var(--bp-line)] p-3">
        {p.locked && <p className="text-[11px] text-[color:var(--bp-accent)]">The board is locked. Unlock it to let the AI draw.</p>}
        <div className="flex items-center gap-2">
          <Switch id="bp-snap" className={switchCls} checked={p.withSnap} onCheckedChange={p.onWithSnap} />
          <Label htmlFor="bp-snap" className="flex items-center gap-1.5 text-[11px] font-normal"><Camera className="size-3.5" /> Attach canvas screenshot (not for drawings)</Label>
        </div>
        {p.attachments.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {p.attachments.map((a, i) => (
              <div key={i} className="relative size-14 border border-[color:var(--bp-line)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a} alt="attachment" className="size-full object-cover" />
                <button type="button" aria-label="Remove picture" onClick={() => p.onRemoveAttachment(i)} className="absolute -right-1.5 -top-1.5 grid size-4 place-items-center bg-[color:var(--bp-ink)] text-[color:var(--bp-bg)]"><X className="size-3" /></button>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2">
          <IconBtn icon={<Paperclip className="size-4" />} label="Attach a picture for the AI to draw from" side="top" className="size-10" disabled={p.locked} onClick={() => file.current?.click()} />
          <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { const f = Array.from(e.target.files ?? []); if (f.length) p.onAttach(f); e.target.value = ''; }} />
          <Textarea value={draft} placeholder="Type a command… (paste a picture here to attach it)" rows={2} onChange={(e) => setDraft(e.target.value)}
            onPaste={(e) => { const f = Array.from(e.clipboardData.items).filter((i) => i.type.startsWith('image/')).map((i) => i.getAsFile()).filter((x): x is File => !!x); if (f.length) { e.preventDefault(); p.onAttach(f); } }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
              else if (e.key === 'ArrowUp' && !draft && lastUser) { e.preventDefault(); setDraft(lastUser.text); }
            }}
            className="max-h-40 min-h-[44px] resize-none rounded-none border-[color:var(--bp-line)] bg-transparent text-xs text-[color:var(--bp-ink)] shadow-none placeholder:text-[color:var(--bp-ink)]/50 focus-visible:border-[color:var(--bp-accent)] focus-visible:ring-1 focus-visible:ring-[color:var(--bp-accent)]" />
          {p.busy
            ? <Button type="button" size="icon" variant="ghost" aria-label="Cancel" className="size-10 shrink-0 rounded-none border border-[color:var(--bp-line)] text-[color:var(--bp-ink)] hover:bg-[color:var(--bp-dim)] hover:text-[color:var(--bp-ink)]" onClick={p.onCancel}><Square className="size-4" /></Button>
            : <Button type="button" size="icon" aria-label="Send" disabled={!ready} className="size-10 shrink-0 rounded-none bg-[color:var(--bp-accent)] text-[#111] hover:bg-[color:var(--bp-accent)] hover:brightness-110" onClick={submit}><Send className="size-4" /></Button>}
        </div>
      </div>
    </aside>
  );
}
