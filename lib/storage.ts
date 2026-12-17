import { get, set } from 'idb-keyval';
import type { BoardSettings, CameraShot, CanvasElement, MotionClip, ProjectDoc, ProjectFile, ProjectMeta, Sheet, ThemeId } from '@/types/canvas';
import { getAsset, putAsset } from './assets';
import { DEFAULT_BOARD, THEME_PRESETS } from './themes';
import { newProjectMeta } from './project';

const KEY = 'blueprint:project';

type Raw = { version?: number; board?: Partial<BoardSettings>; project?: Partial<ProjectMeta>; camera?: CameraShot[]; sheets?: Sheet[]; motion?: MotionClip[]; theme?: ThemeId; elements?: CanvasElement[] };
/** Accepts current docs and older ones that only had a `theme`. */
export function normalizeDoc(d: Raw): ProjectDoc {
  const base = d.board ? { ...DEFAULT_BOARD, ...d.board } : { ...DEFAULT_BOARD, bg: THEME_PRESETS[d.theme ?? 'cyanotype'] ?? DEFAULT_BOARD.bg };
  const elements = (d.elements ?? []).filter((e) => (e as { type: string }).type !== 'artboard'); // export frames were replaced by canvases
  const project = newProjectMeta(d.project);
  const sheets: Sheet[] = d.sheets?.length ? d.sheets : [{ id: 's1', name: 'Canvas 1', x: 0, y: 0, width: project.width, height: project.height }];
  const asp = sheets[0].height / sheets[0].width;
  const camera = (d.camera ?? []).map((c) => ({ ...c, h: c.h ?? Math.round(c.w * asp), sheetId: c.sheetId ?? sheets[0].id }));
  return { version: 1, board: base as BoardSettings, project, sheets, camera, motion: d.motion ?? [], elements };
}

export const saveProject = (doc: ProjectDoc) => set(KEY, doc);

export async function loadProject(): Promise<ProjectDoc | null> {
  const d = await get<Raw>(KEY);
  return d && d.version === 1 && Array.isArray(d.elements) ? normalizeDoc(d) : null;
}

export async function exportProjectFile(doc: ProjectDoc): Promise<Blob> {
  const ids = new Set<string>();
  doc.elements.forEach((e) => { if (e.type === 'image' && e.assetId) ids.add(e.assetId); });
  const assets: Record<string, string> = {};
  for (const id of ids) { const v = await getAsset(id); if (v) assets[id] = v; }
  const file: ProjectFile = { ...doc, assets };
  return new Blob([JSON.stringify(file)], { type: 'application/json' });
}

/** Parses the text of a .blueprint.json and restores its images. */
export async function parseProjectText(text: string): Promise<ProjectDoc> {
  const j = JSON.parse(text) as Raw & { assets?: Record<string, string> };
  if (j.version !== 1 || !Array.isArray(j.elements)) throw new Error('Not a valid .blueprint.json file');
  for (const [id, url] of Object.entries(j.assets ?? {})) await putAsset(id, url);
  return normalizeDoc(j);
}
export async function importProjectFile(file: File): Promise<ProjectDoc> { return parseProjectText(await file.text()); }

export function downloadDataUrl(url: string, name: string) {
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
}
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  downloadDataUrl(url, name);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
