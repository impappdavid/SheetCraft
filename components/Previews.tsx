'use client';

import { useId } from 'react';
import type { BoardSettings, BoardUnit, ProjectMeta } from '@/types/canvas';
import { sheetLayout } from '@/lib/project';
import { alpha, resolvePalette } from '@/lib/themes';

const PPU: Record<BoardUnit, number> = { px: 1, mm: 96 / 25.4, cm: 96 / 2.54, in: 96 };
const fmt = (px: number, u: BoardUnit) => (u === 'px' ? `${px} px` : `${(px / PPU[u]).toFixed(1)} ${u}`);

/** Live miniature of the sheet: size, title block (top-right) and rulers. */
export function SheetPreview({ project, board }: { project: ProjectMeta; board: BoardSettings }) {
  const p = resolvePalette(board), L = sheetLayout(project);
  const VW = 392, VH = 230, k = Math.min(300 / project.width, 150 / project.height);
  const w = project.width * k, h = project.height * k, x0 = (VW - w) / 2, y0 = (VH - h) / 2 + 4;
  const ticks = (n: number, len: number, horizontal: boolean) => Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * len; return horizontal ? `M${x0 + t} ${y0 - 7}v${i % 5 === 0 ? 5 : 3}` : `M${x0 - 7} ${y0 + t}h${i % 5 === 0 ? 5 : 3}`; }).join('');
  return (
    <svg viewBox={`0 0 ${VW} ${VH}`} className="w-full border border-[color:var(--bp-line)]" style={{ background: p.bg }} role="img" aria-label="Sheet preview">
      <rect x={x0} y={y0} width={w} height={h} fill={alpha(p.ink, 0.04)} stroke={p.ink} strokeWidth={1.5} />
      {project.showRulers && (
        <>
          <path d={ticks(20, w, true) + ticks(Math.max(4, Math.round(20 * (h / w))), h, false)} stroke={alpha(p.ink, 0.6)} fill="none" strokeWidth={0.8} />
          <text x={VW / 2} y={y0 - 12} textAnchor="middle" fontSize={9} fill={p.ink} fontFamily="monospace">{fmt(project.width, board.unit)}</text>
          <text x={x0 - 12} y={VH / 2} textAnchor="middle" fontSize={9} fill={p.ink} fontFamily="monospace" transform={`rotate(-90 ${x0 - 12} ${VH / 2})`}>{fmt(project.height, board.unit)}</text>
        </>
      )}
      {L.block && (
        <g>
          <rect x={x0 + L.block.x * k} y={y0 + L.block.y * k} width={L.block.w * k} height={L.block.h * k} fill={alpha(p.bg, 0.9)} stroke={p.ink} strokeWidth={0.8} />
          {L.headerH > 0 && <rect x={x0 + L.block.x * k} y={y0 + L.block.y * k} width={L.block.w * k} height={L.headerH * k} fill={alpha(p.ink, 0.2)} />}
          {project.showTitleBlock && [0, 1, 2].map((i) => <line key={i} x1={x0 + L.block!.x * k} x2={x0 + (L.block!.x + L.block!.w) * k} y1={y0 + (L.block!.y + L.headerH + i * L.rowH) * k} y2={y0 + (L.block!.y + L.headerH + i * L.rowH) * k} stroke={alpha(p.ink, 0.6)} strokeWidth={0.6} />)}
        </g>
      )}
      <text x={x0 + w / 2} y={y0 + h / 2 + 3} textAnchor="middle" fontSize={11} fill={alpha(p.ink, 0.7)} fontFamily="monospace">{project.width} × {project.height} px</text>
    </svg>
  );
}

/** Live miniature of the board background (style, grid size, color, vignette) with sample drawing. */
export function BoardPreview({ board }: { board: BoardSettings }) {
  const id = useId().replace(/:/g, ''), p = resolvePalette(board);
  const m = board.minor * 0.8, M = m * 4;
  const pat = {
    grid: <><path d={`M${m} 0H0V${m}`} fill="none" stroke={p.minor} /><path d={`M${M} 0H0V${M}`} fill="none" stroke={p.major} /></>,
    lines: <><path d={`M0 ${m}H${m}`} stroke={p.minor} fill="none" /></>,
    dots: <circle cx={m / 2} cy={m / 2} r={1.2} fill={alpha(p.ink, 0.45)} />,
    crosses: <path d={`M${m / 2 - 3} ${m / 2}h6M${m / 2} ${m / 2 - 3}v6`} stroke={alpha(p.ink, 0.5)} fill="none" />,
    isometric: <path d={`M0 0H${m}M0 ${m * 0.866}L${m / 2} 0L${m} ${m * 0.866}`} stroke={p.minor} fill="none" />,
    plain: null,
  }[board.style];
  const tile = board.style === 'grid' ? M : board.style === 'isometric' ? m * 0.866 * 2 : m;
  return (
    <svg viewBox="0 0 392 230" className="w-full border border-[color:var(--bp-line)]" role="img" aria-label="Board preview">
      <defs>
        <pattern id={`p${id}`} width={tile} height={board.style === 'isometric' ? m * 0.866 : tile} patternUnits="userSpaceOnUse">{pat}</pattern>
        <radialGradient id={`v${id}`} cx="50%" cy="40%" r="75%"><stop offset="0" stopColor="#fff" stopOpacity="0.06" /><stop offset="1" stopColor="#000" stopOpacity={p.dark ? 0.18 : 0.07} /></radialGradient>
      </defs>
      <rect width="392" height="230" fill={p.bg} />
      {board.style !== 'plain' && <rect width="392" height="230" fill={`url(#p${id})`} />}
      {board.vignette && <rect width="392" height="230" fill={`url(#v${id})`} />}
      <rect x="40" y="30" width="312" height="170" fill="none" stroke={p.ink} strokeWidth="1.5" />
      <rect x="70" y="62" width="90" height="60" fill="none" stroke={p.ink} strokeWidth="1.5" />
      <ellipse cx="240" cy="95" rx="42" ry="30" fill={alpha(p.ink, 0.15)} stroke={p.ink} strokeWidth="1.5" />
      <text x="70" y="150" fontSize="13" fill={p.ink} fontFamily="monospace">Sample text</text>
      <line x1="70" y1="170" x2="320" y2="170" stroke={p.accent} strokeWidth="1.5" strokeDasharray="5 3" />
    </svg>
  );
}
