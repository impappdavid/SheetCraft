import { get, set } from 'idb-keyval';
import { useEffect, useState } from 'react';
import { nid } from './elements';

/** Pasted images live in IndexedDB (key `asset:<id>`), never in localStorage / the element JSON. */
const mem = new Map<string, string>();

export async function putAsset(id: string, dataUrl: string): Promise<void> {
  mem.set(id, dataUrl);
  await set(`asset:${id}`, dataUrl);
}
export async function getAsset(id: string): Promise<string | undefined> {
  const hit = mem.get(id);
  if (hit) return hit;
  const v = await get<string>(`asset:${id}`);
  if (v) mem.set(id, v);
  return v;
}

export async function fileToAsset(blob: Blob, maxSide = 2400): Promise<{ assetId: string; width: number; height: number }> {
  const bmp = await createImageBitmap(blob);
  const s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * s), h = Math.round(bmp.height * s);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
  const jpeg = blob.type === 'image/jpeg';
  const dataUrl = c.toDataURL(jpeg ? 'image/jpeg' : 'image/png', 0.92);
  const assetId = nid('a');
  await putAsset(assetId, dataUrl);
  return { assetId, width: w, height: h };
}

export async function dataUrlToAsset(dataUrl: string) {
  const blob = await (await fetch(dataUrl)).blob();
  return fileToAsset(blob);
}

/** Smaller JPEG copy for sending to the vision model. */
export async function downscaleDataUrl(dataUrl: string, maxSide: number): Promise<string> {
  const img = new Image();
  await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('image load failed')); img.src = dataUrl; });
  const s = Math.min(1, maxSide / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.88);
}

export function useAssetImage(assetId: string): HTMLImageElement | null {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    let live = true;
    if (!assetId) return;
    getAsset(assetId).then((url) => {
      if (!url || !live) return;
      const i = new Image();
      i.onload = () => { if (live) setImg(i); };
      i.src = url;
    });
    return () => { live = false; };
  }, [assetId]);
  return img;
}
