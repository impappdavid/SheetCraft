export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Fully-local speech-to-text fallback. Forwards recorded audio to any OpenAI-compatible
 * Whisper server running on localhost (e.g. faster-whisper-server / speaches, LocalAI).
 */
const URL_ = process.env.WHISPER_URL ?? 'http://127.0.0.1:8000/v1/audio/transcriptions';
const MODEL = process.env.WHISPER_MODEL ?? 'Systran/faster-whisper-small';

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof Blob)) return Response.json({ error: 'No audio received' }, { status: 400 });
    const out = new FormData();
    out.set('file', file, 'speech.webm');
    out.set('model', MODEL);
    out.set('response_format', 'json');
    const lang = form.get('language');
    if (typeof lang === 'string' && lang) out.set('language', lang);
    const r = await fetch(URL_, { method: 'POST', body: out });
    if (!r.ok) return Response.json({ error: `Whisper server answered ${r.status}` }, { status: 502 });
    const j = (await r.json()) as { text?: string };
    return Response.json({ text: j.text ?? '' });
  } catch {
    return Response.json({ error: `Cannot reach a local Whisper server at ${URL_}` }, { status: 502 });
  }
}
