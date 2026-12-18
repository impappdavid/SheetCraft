/**
 * Local image-generation adapter (server-side only).
 *  - Automatic1111 / Forge (start with --api)  -> http://127.0.0.1:7860
 *  - ComfyUI                                     -> http://127.0.0.1:8188 (desktop app: :8000)
 * Only localhost URLs are ever contacted. Without a server the caller gets a clear message.
 */
export type Provider = 'a1111' | 'comfyui';
export interface GenOpts { provider?: 'auto' | Provider; url?: string; checkpoint?: string }
export interface ImageServerStatus { available: boolean; provider: Provider | null; url: string | null; checkpoints: string[]; checkpoint: string | null }

const A1111 = process.env.A1111_URL ?? 'http://127.0.0.1:7860';
const COMFY = process.env.COMFYUI_URL ?? 'http://127.0.0.1:8188';
const ENV_CKPT = process.env.COMFYUI_CHECKPOINT;
const STYLE = 'blueprint technical drawing, white wireframe line art on deep cyanotype blue background, engineering schematic, fine hatching, no text, ';
const NEG = 'photograph, color, text, watermark, blurry, low quality';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const snap64 = (v: number) => Math.max(256, Math.min(1024, Math.round(v / 64) * 64));
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);
function localOrigin(u: string | undefined): string | null {
  if (!u) return null;
  try { const x = new URL(u); return /^https?:$/.test(x.protocol) && LOCAL.has(x.hostname) ? x.origin : null; } catch { return null; }
}
async function getJson<T>(url: string, ms = 2000): Promise<T | null> {
  try { const r = await fetch(url, { signal: AbortSignal.timeout(ms) }); return r.ok ? ((await r.json()) as T) : null; } catch { return null; }
}

async function probe(provider: Provider, url: string): Promise<ImageServerStatus | null> {
  if (provider === 'a1111') {
    const opts = await getJson<{ sd_model_checkpoint?: string }>(`${url}/sdapi/v1/options`);
    if (!opts) return null;
    const models = (await getJson<{ title: string }[]>(`${url}/sdapi/v1/sd-models`)) ?? [];
    return { available: true, provider, url, checkpoints: models.map((m) => m.title), checkpoint: opts.sd_model_checkpoint ?? null };
  }
  if (!(await getJson(`${url}/system_stats`))) return null;
  type Info = { CheckpointLoaderSimple?: { input?: { required?: { ckpt_name?: [string[]] } } } };
  const info = await getJson<Info>(`${url}/object_info/CheckpointLoaderSimple`, 4000);
  const list = info?.CheckpointLoaderSimple?.input?.required?.ckpt_name?.[0] ?? [];
  return { available: true, provider, url, checkpoints: list, checkpoint: null };
}

export async function serverStatus(o: GenOpts = {}): Promise<ImageServerStatus> {
  const custom = localOrigin(o.url);
  const want = o.provider ?? 'auto';
  const tries: [Provider, string][] = [];
  if (want === 'auto' || want === 'a1111') { if (custom) tries.push(['a1111', custom]); tries.push(['a1111', A1111]); }
  if (want === 'auto' || want === 'comfyui') { if (custom) tries.push(['comfyui', custom]); tries.push(['comfyui', COMFY], ['comfyui', 'http://127.0.0.1:8000']); }
  for (const [p, u] of tries) { const s = await probe(p, u); if (s) return s; }
  return { available: false, provider: null, url: null, checkpoints: [], checkpoint: null };
}

export async function generate(prompt: string, width: number, height: number, o: GenOpts = {}): Promise<string> {
  const st = await serverStatus(o);
  if (!st.available || !st.provider || !st.url) throw new Error('No local image server found. Start ComfyUI or Automatic1111 (with --api), then try again. Open the AI chat → Image server for help.');
  const pick = (o.checkpoint && st.checkpoints.includes(o.checkpoint) ? o.checkpoint : undefined)
    ?? (ENV_CKPT && st.checkpoints.includes(ENV_CKPT) ? ENV_CKPT : undefined) ?? st.checkpoints[0] ?? st.checkpoint ?? undefined;
  const xl = !!pick && /xl|pony|illustrious/i.test(pick);
  const W = snap64(xl ? width * 2 : width), H = snap64(xl ? height * 2 : height);
  const full = STYLE + prompt;

  if (st.provider === 'a1111') {
    const r = await fetch(`${st.url}/sdapi/v1/txt2img`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: full, negative_prompt: NEG, width: W, height: H, steps: 25, cfg_scale: 7, ...(pick ? { override_settings: { sd_model_checkpoint: pick } } : {}) }),
    });
    if (!r.ok) throw new Error(`Automatic1111 error ${r.status}`);
    const j = (await r.json()) as { images?: string[] };
    if (!j.images?.[0]) throw new Error('Automatic1111 returned no image');
    return `data:image/png;base64,${j.images[0]}`;
  }

  if (!pick) throw new Error('ComfyUI has no checkpoint installed. Put a Stable Diffusion .safetensors file in ComfyUI/models/checkpoints and press Refresh.');
  const wf = {
    '3': { class_type: 'KSampler', inputs: { seed: Math.floor(Math.random() * 1e9), steps: 25, cfg: 7, sampler_name: 'euler', scheduler: 'normal', denoise: 1, model: ['4', 0], positive: ['6', 0], negative: ['7', 0], latent_image: ['5', 0] } },
    '4': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: pick } },
    '5': { class_type: 'EmptyLatentImage', inputs: { width: W, height: H, batch_size: 1 } },
    '6': { class_type: 'CLIPTextEncode', inputs: { text: full, clip: ['4', 1] } },
    '7': { class_type: 'CLIPTextEncode', inputs: { text: NEG, clip: ['4', 1] } },
    '8': { class_type: 'VAEDecode', inputs: { samples: ['3', 0], vae: ['4', 2] } },
    '9': { class_type: 'SaveImage', inputs: { filename_prefix: 'blueprint', images: ['8', 0] } },
  };
  const q = await fetch(`${st.url}/prompt`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: wf }) });
  if (!q.ok) throw new Error(`ComfyUI rejected the workflow (${q.status}). Use a Stable Diffusion 1.5 / SDXL checkpoint.`);
  const { prompt_id } = (await q.json()) as { prompt_id: string };
  type Hist = Record<string, { outputs?: Record<string, { images?: { filename: string; subfolder: string; type: string }[] }> }>;
  for (let i = 0; i < 240; i++) {
    await sleep(1000);
    const h = (await (await fetch(`${st.url}/history/${prompt_id}`)).json()) as Hist;
    const out = h[prompt_id]?.outputs;
    const img = out ? Object.values(out).flatMap((x) => x.images ?? [])[0] : undefined;
    if (img) {
      const r = await fetch(`${st.url}/view?filename=${encodeURIComponent(img.filename)}&subfolder=${encodeURIComponent(img.subfolder)}&type=${img.type}`);
      return `data:image/png;base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
    }
  }
  throw new Error('ComfyUI timed out');
}
