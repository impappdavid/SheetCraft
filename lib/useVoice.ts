import { useCallback, useEffect, useRef, useState } from 'react';

interface SRAlt { transcript: string }
interface SRResult { isFinal: boolean; 0: SRAlt }
interface SREvent { resultIndex: number; results: ArrayLike<SRResult> }
interface SR {
  lang: string; interimResults: boolean; continuous: boolean;
  start(): void; stop(): void;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type SRCtor = new () => SR;
const getSR = (): SRCtor | undefined => {
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export const VOICE_LANGS: [string, string][] = [['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['hu-HU', 'Magyar'], ['de-DE', 'Deutsch'], ['fr-FR', 'Français'], ['es-ES', 'Español']];
export type VoiceEngine = 'browser' | 'whisper';

/** Push-to-talk: hold the mic (or key M); a quick tap latches until the next tap. */
export function useVoice(onSend: (text: string) => void, busy: boolean) {
  const [engine, setEngine] = useState<VoiceEngine>('browser');
  const [lang, setLang] = useState('en-US');
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [err, setErr] = useState('');

  const active = useRef(false);
  const latched = useRef(false);
  const ignoreUp = useRef(false);
  const pressedAt = useRef(0);
  const latest = useRef('');
  const recRef = useRef<SR | null>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const sendRef = useRef(onSend);
  useEffect(() => { sendRef.current = onSend; });

  const finish = useCallback((text: string) => {
    active.current = false; setListening(false); setInterim('');
    if (text.trim()) sendRef.current(text.trim());
  }, []);

  const start = useCallback(async () => {
    if (active.current) return;
    active.current = true; setErr(''); setInterim(''); latest.current = ''; setListening(true);
    if (engine === 'browser') {
      const Ctor = getSR();
      if (!Ctor) { active.current = false; setListening(false); setErr('Web Speech API unavailable in this browser — use Local Whisper (AI console).'); return; }
      const r = new Ctor();
      r.lang = lang; r.interimResults = true; r.continuous = true;
      let fin = '';
      r.onresult = (e) => {
        let tmp = '';
        for (let i = e.resultIndex; i < e.results.length; i++) { const res = e.results[i]; if (res.isFinal) fin += res[0].transcript + ' '; else tmp += res[0].transcript; }
        latest.current = fin + tmp; setInterim(latest.current);
      };
      r.onerror = (e) => setErr(`Speech error: ${e.error}`);
      r.onend = () => finish(latest.current);
      recRef.current = r;
      try { r.start(); } catch { active.current = false; setListening(false); }
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const rec = new MediaRecorder(stream);
        const chunks: Blob[] = [];
        rec.ondataavailable = (e) => chunks.push(e.data);
        rec.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          active.current = false; setListening(false); setInterim('Transcribing locally…');
          try {
            const fd = new FormData();
            fd.set('file', new Blob(chunks, { type: rec.mimeType || 'audio/webm' }), 'speech.webm');
            fd.set('language', lang.slice(0, 2));
            const r = await fetch('/api/transcribe', { method: 'POST', body: fd });
            const j = (await r.json()) as { text?: string; error?: string };
            if (!r.ok) throw new Error(j.error ?? 'Transcription failed');
            finish(j.text ?? '');
          } catch (e) { setInterim(''); setErr(e instanceof Error ? e.message : 'Transcription failed'); }
        };
        mediaRef.current = rec; rec.start();
      } catch { active.current = false; setListening(false); setErr('Microphone permission denied.'); }
    }
  }, [engine, lang, finish]);

  const stop = useCallback(() => {
    if (engine === 'browser') recRef.current?.stop();
    else if (mediaRef.current?.state === 'recording') mediaRef.current.stop();
  }, [engine]);

  const micDown = useCallback(() => {
    if (busy) return;
    if (active.current && latched.current) { latched.current = false; ignoreUp.current = true; stop(); return; }
    pressedAt.current = Date.now(); void start();
  }, [busy, start, stop]);
  const micUp = useCallback(() => {
    if (ignoreUp.current) { ignoreUp.current = false; return; }
    if (!active.current) return;
    if (Date.now() - pressedAt.current > 400) stop(); else latched.current = true;
  }, [stop]);

  useEffect(() => {
    const typing = (t: EventTarget | null) => { const e = t as HTMLElement | null; return !!e && (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.tagName) || e.isContentEditable); };
    const down = (e: KeyboardEvent) => { if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !typing(e.target) && !busy) { pressedAt.current = Date.now(); void start(); } };
    const up = (e: KeyboardEvent) => { if (e.code === 'KeyM' && active.current && !latched.current) stop(); };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [start, stop, busy]);

  return { engine, setEngine, lang, setLang, listening, interim, err, clearErr: () => setErr(''), micDown, micUp };
}
