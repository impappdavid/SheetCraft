import { promises as fs } from 'fs';
import path from 'path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Projects live as files in a folder: <id>.blueprint.json (+ <id>.meta.json and <id>.thumb.jpg for the Open list). */
const DEFAULT_DIR = path.join(process.cwd(), 'projects');
const dirOf = (d?: string | null) => (d && d.trim() ? path.resolve(d.trim()) : DEFAULT_DIR);
const safeId = (s: string) => s.replace(/[^\w-]/g, '');
const fail = (e: unknown, status = 500) => Response.json({ error: e instanceof Error ? e.message : 'failed' }, { status });

export async function GET(req: Request) {
  const u = new URL(req.url), dir = dirOf(u.searchParams.get('dir')), id = u.searchParams.get('id');
  try {
    if (id) return new Response(await fs.readFile(path.join(dir, `${safeId(id)}.blueprint.json`), 'utf8'), { headers: { 'content-type': 'application/json' } });
    await fs.mkdir(dir, { recursive: true });
    const metas = (await fs.readdir(dir)).filter((f) => f.endsWith('.meta.json'));
    const items = await Promise.all(metas.map(async (f) => {
      try {
        const pid = f.replace('.meta.json', '');
        const meta = JSON.parse(await fs.readFile(path.join(dir, f), 'utf8')) as Record<string, unknown>;
        let thumb = '';
        try { thumb = `data:image/jpeg;base64,${(await fs.readFile(path.join(dir, `${pid}.thumb.jpg`))).toString('base64')}`; } catch { /* no preview */ }
        return { id: pid, ...meta, thumb };
      } catch { return null; }
    }));
    const list = items.filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => Number(b.updated ?? 0) - Number(a.updated ?? 0));
    return Response.json({ dir, items: list });
  } catch (e) { return fail(e); }
}

export async function POST(req: Request) {
  try {
    const b = (await req.json()) as { dir?: string; id: string; project: string; thumb?: string; meta: Record<string, unknown> };
    const dir = dirOf(b.dir), id = safeId(b.id);
    if (!id) return fail('missing id', 400);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, `${id}.blueprint.json`), b.project, 'utf8');
    await fs.writeFile(path.join(dir, `${id}.meta.json`), JSON.stringify({ ...b.meta, updated: Date.now() }), 'utf8');
    if (b.thumb) await fs.writeFile(path.join(dir, `${id}.thumb.jpg`), Buffer.from(b.thumb.replace(/^data:image\/\w+;base64,/, ''), 'base64'));
    return Response.json({ ok: true, dir });
  } catch (e) { return fail(e); }
}

export async function DELETE(req: Request) {
  try {
    const u = new URL(req.url), dir = dirOf(u.searchParams.get('dir')), id = safeId(u.searchParams.get('id') ?? '');
    if (!id) return fail('missing id', 400);
    await Promise.all(['.blueprint.json', '.meta.json', '.thumb.jpg'].map((x) => fs.unlink(path.join(dir, id + x)).catch(() => undefined)));
    return Response.json({ ok: true });
  } catch (e) { return fail(e); }
}
