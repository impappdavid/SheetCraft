import type { NextRequest } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HOST = process.env.OLLAMA_HOST ?? 'http://127.0.0.1:11434';

/** Same-origin pass-through to the local Ollama daemon (avoids CORS / OLLAMA_ORIGINS entirely). */
async function proxy(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  try {
    const res = await fetch(`${HOST}/${path.join('/')}`, {
      method: req.method,
      headers: { 'content-type': 'application/json' },
      body: req.method === 'GET' ? undefined : await req.text(),
      signal: req.signal,
      cache: 'no-store',
    });
    return new Response(res.body, {
      status: res.status,
      headers: { 'content-type': res.headers.get('content-type') ?? 'application/json' },
    });
  } catch {
    return Response.json({ error: `Cannot reach Ollama at ${HOST}. Start it with "ollama serve".` }, { status: 502 });
  }
}
export const GET = proxy;
export const POST = proxy;
