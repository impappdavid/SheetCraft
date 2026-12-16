import 'katex/dist/katex.min.css';
import katex from 'katex';
import { toPng } from 'html-to-image';
import { useEffect, useState } from 'react';

/**
 * KaTeX -> bitmap. KaTeX produces HTML/CSS, which Konva (canvas) cannot draw directly,
 * so each formula is rasterised once (html-to-image inlines the same-origin KaTeX fonts)
 * and cached. The bitmap is drawn as a normal Konva image, so it also lands in PNG/JPG export.
 */
export interface KatexImage { image: HTMLImageElement; width: number; height: number }

const cache = new Map<string, Promise<KatexImage>>();
const sizes = new Map<string, { w: number; h: number }>();
let warmed = false;

export function mathSize(latex: string, fontSize: number): { w: number; h: number } {
  return sizes.get(`${latex}|${fontSize}`) ?? { w: Math.max(48, latex.length * fontSize * 0.5), h: fontSize * 2.2 };
}

export function renderLatex(latex: string, color: string, fontSize: number): Promise<KatexImage> {
  const key = `${latex}|${color}|${fontSize}`;
  let p = cache.get(key);
  if (!p) {
    p = doRender(latex, color, fontSize);
    cache.set(key, p);
    p.catch(() => cache.delete(key));
  }
  return p;
}

async function doRender(latex: string, color: string, fontSize: number): Promise<KatexImage> {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:fixed;left:-20000px;top:0;pointer-events:none;';
  const host = document.createElement('div');
  host.style.cssText = `display:inline-block;padding:4px 6px;white-space:nowrap;line-height:1.2;color:${color};font-size:${fontSize}px;`;
  host.innerHTML = katex.renderToString(latex, { displayMode: true, throwOnError: false, strict: 'ignore', output: 'html' });
  host.querySelectorAll<HTMLElement>('.katex-display').forEach((e) => { e.style.margin = '0'; });
  wrap.appendChild(host);
  document.body.appendChild(wrap);
  try {
    await new Promise((r) => setTimeout(r, 30));
    if (document.fonts) await document.fonts.ready;
    const rect = host.getBoundingClientRect();
    if (!warmed) { warmed = true; try { await toPng(host, { pixelRatio: 1 }); } catch { /* warm-up only */ } }
    const url = await toPng(host, { pixelRatio: 3 });
    const image = new Image();
    await new Promise<void>((res, rej) => { image.onload = () => res(); image.onerror = () => rej(new Error('KaTeX bitmap failed')); image.src = url; });
    sizes.set(`${latex}|${fontSize}`, { w: rect.width, h: rect.height });
    return { image, width: rect.width, height: rect.height };
  } finally {
    wrap.remove();
  }
}

export function useKatexImage(latex: string, color: string, fontSize: number): KatexImage | null {
  const [res, setRes] = useState<KatexImage | null>(null);
  useEffect(() => {
    let live = true;
    renderLatex(latex, color, fontSize).then((r) => { if (live) setRes(r); }).catch(() => { if (live) setRes(null); });
    return () => { live = false; };
  }, [latex, color, fontSize]);
  return res;
}
