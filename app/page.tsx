'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import type { Anim, BoardSettings, CameraShot, CanvasElement, CanvasHandle, CanvasView, ChatMessage, ImageElement, MotionClip, PenSettings, ProjectDoc, ProjectMeta, Tool } from '@/types/canvas';
import { DEFAULT_BOARD, alpha, mix, resolvePalette } from '@/lib/themes';
import { createElement, groupMembers, nid, patchElement, translate } from '@/lib/elements';
import { exportPlan, newProjectMeta, newSheet, newSheetId, sheetAt, sheetBox } from '@/lib/project';
import { useDoc } from '@/lib/useDoc';
import { executeActions, type ActionResult } from '@/lib/actions';
import { animated, buildReveal, cameraDuration, totalDuration } from '@/lib/animation';
import { askAgent, listModels } from '@/lib/ollama';
import { matchTemplate } from '@/lib/templates';
import { fileToAsset, getAsset } from '@/lib/assets';
import { downloadBlob, downloadDataUrl, exportProjectFile, importProjectFile, loadProject, parseProjectText, saveProject } from '@/lib/storage';
import { loadFromFolder, saveToFolder } from '@/lib/projectsApi';
import { loadGoogleFonts } from '@/lib/fonts';
import { VOICE_LANGS, useVoice } from '@/lib/useVoice';
import { TooltipProvider } from '@/components/ui/tooltip';
import Toolbar from '@/components/Toolbar';
import TopMenu from '@/components/TopMenu';
import BoardModal from '@/components/BoardModal';
import ProjectModal, { type ProjectDraft } from '@/components/ProjectModal';
import ExportModal, { DEFAULT_EXPORT, type ExportSettings } from '@/components/ExportModal';
import OpenModal from '@/components/OpenModal';
import PenBar from '@/components/PenBar';
import CameraPanel from '@/components/CameraPanel';
import MotionBar from '@/components/MotionBar';
import PropertyInspector, { type OrderDir } from '@/components/PropertyInspector';
import ChatDrawer from '@/components/ChatDrawer';
import ContextMenu from '@/components/ContextMenu';
import SpeechBubble, { type AiStatus } from '@/components/SpeechBubble';
import { ChatButton, EditBar } from '@/components/HudBars';
import { BpSelect, IconBtn, panelCls } from '@/components/bp-ui';
import { cn } from '@/lib/utils';

// Konva needs the browser canvas → client-only
const BlueprintCanvas = dynamic(() => import('@/components/BlueprintCanvas'), { ssr: false });

const FIRST_SHEET = { id: 's1', name: 'Canvas 1', x: 0, y: 0, width: 1800, height: 1200 };
const EMPTY: ProjectDoc = { version: 1, board: DEFAULT_BOARD, project: newProjectMeta(), sheets: [FIRST_SHEET], camera: [], motion: [], elements: [] };
const isTyping = (t: EventTarget | null) => { const e = t as HTMLElement | null; return !!e && (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.tagName) || e.isContentEditable); };
const scaleLabel = (s: number) => (s >= 1 ? `${+s.toFixed(2)} : 1` : `1 : ${+(1 / s).toFixed(2)}`);
const REARRANGE = 'Rearrange everything on this canvas into a clean, balanced layout with even spacing. Keep related items together. Use the arrange action.';
const DRAW_WORDS = /\b(draw|sketch|paint|doodle|illustrate)\b|rajzol|rajzold|fests/i;
const DRAWER_W = 380;
const resizeImage = (file: File, max = 896) => new Promise<string>((res, rej) => {
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => {
    const s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    const ctx = c.getContext('2d')!; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.88));
  };
  img.onerror = () => rej(new Error('image'));
  img.src = url;
});

function friendlyError(e: unknown): string {
  if (e instanceof DOMException && e.name === 'AbortError') return 'Cancelled.';
  const m = e instanceof Error ? e.message : String(e);
  if (/fetch failed|Failed to fetch|Cannot reach/i.test(m)) return 'Cannot reach Ollama on localhost:11434. Run `ollama serve` and make sure the model is pulled.';
  return m;
}

export default function Page() {
  const { doc, commit, undo, redo, reset, canUndo, canRedo } = useDoc(EMPTY);
  const [selected, setSelected] = useState<string[]>([]);
  const [tool, setTool] = useState<Tool>('select');
  const [snap, setSnap] = useState(true);
  const [locked, setLocked] = useState(false);
  const [withSnap, setWithSnap] = useState(true);
  const [animateAi, setAnimateAi] = useState(true);
  const [space, setSpace] = useState(false);
  const [view, setView] = useState<CanvasView>({ x: 0, y: 0, scale: 1 });
  const [activeId, setActiveId] = useState('s1');
  const [drawer, setDrawer] = useState(false);
  const [panel, setPanel] = useState<null | 'board' | 'project' | 'new'>(null);
  const [openList, setOpenList] = useState(false);
  const [dir, setDir] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [exportSettings, setExportSettings] = useState<ExportSettings>(DEFAULT_EXPORT);
  const [exporting, setExporting] = useState<{ done: number; total: number } | null>(null);
  const [pen, setPen] = useState<PenSettings>({ size: 3, sketchy: false, eraser: false });
  const [cameraMode, setCameraMode] = useState(false);
  const [motionEdit, setMotionEdit] = useState<{ clipId: string; frame: number } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [reveal, setReveal] = useState<Record<string, Anim> | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [attachments, setAttachments] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [textModel, setTextModel] = useState('qwen3:8b');
  const [drawModel, setDrawModel] = useState('qwen3-vl:8b-instruct');
  const [models, setModels] = useState<string[]>([]);
  const [fontTick, setFontTick] = useState(0);
  const [hydrated, setHydrated] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const canvas = useRef<CanvasHandle | null>(null);
  const abort = useRef<AbortController | null>(null);
  const openRef = useRef<HTMLInputElement>(null);
  const statusTimer = useRef<number | null>(null);
  const drawerMounted = useRef(false);
  const palette = useMemo(() => resolvePalette(doc.board), [doc.board]);
  const sheet = doc.sheets.find((s) => s.id === activeId) ?? doc.sheets[0];
  const motionClip = motionEdit ? doc.motion.find((c) => c.id === motionEdit.clipId) : undefined;

  const say = useCallback((text: string, kind: AiStatus['kind'] = 'info', clearMs = 0) => {
    if (statusTimer.current) window.clearTimeout(statusTimer.current);
    setStatus({ text, kind });
    if (clearMs) statusTimer.current = window.setTimeout(() => setStatus(null), clearMs);
  }, []);

  /* ── theme variables on :root (shadcn popovers/menus render in portals) + square corners everywhere ── */
  useEffect(() => {
    const r = document.documentElement.style, p = palette;
    const solid = mix(p.bg, p.ink, 0.08);
    const vars: Record<string, string> = {
      '--bp-ink': p.ink, '--bp-bg': p.bg, '--bp-panel': alpha(mix(p.bg, p.ink, 0.07), 0.93), '--bp-line': alpha(p.ink, 0.5), '--bp-dim': alpha(p.ink, 0.15), '--bp-accent': p.accent,
      '--background': p.bg, '--foreground': p.ink, '--popover': solid, '--popover-foreground': p.ink, '--card': solid, '--card-foreground': p.ink,
      '--primary': p.ink, '--primary-foreground': p.bg, '--secondary': alpha(p.ink, 0.15), '--secondary-foreground': p.ink,
      '--muted': alpha(p.ink, 0.15), '--muted-foreground': alpha(p.ink, 0.7), '--accent': alpha(p.ink, 0.16), '--accent-foreground': p.ink,
      '--border': alpha(p.ink, 0.45), '--input': alpha(p.ink, 0.45), '--ring': p.accent, '--radius': '0px',
    };
    Object.entries(vars).forEach(([k, v]) => r.setProperty(k, v));
    r.colorScheme = p.dark ? 'dark' : 'light';
    document.body.style.overflow = 'hidden';
    document.body.style.background = p.bg;
  }, [palette]);

  /* ── boot + autosave ── */
  useEffect(() => {
    (async () => {
      try { const d = await loadProject(); if (d) { reset(d); setActiveId(d.sheets[0].id); } } catch { /* start empty */ }
      setTextModel(localStorage.getItem('bp:textModel') ?? localStorage.getItem('bp:model') ?? 'qwen3:8b');
      setDrawModel(localStorage.getItem('bp:drawModel') ?? 'qwen3-vl:8b-instruct');
      setDir(localStorage.getItem('bp:dir') ?? '');
      setAnimateAi(localStorage.getItem('bp:reveal') !== '0');
      setHydrated(true);
      setTimeout(() => canvas.current?.fitView(), 100);
    })();
    void loadGoogleFonts().then(() => setFontTick((t) => t + 1));
  }, [reset]);
  useEffect(() => {
    if (!hydrated) return;
    const t = setTimeout(() => { saveProject(doc).catch(() => setToast('Autosave failed')); }, 500);
    return () => clearTimeout(t);
  }, [doc, hydrated]);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 4500); return () => clearTimeout(t); } }, [toast]);

  /* the canvas you are looking at is the "active" one (AI, camera and settings work on it) */
  useEffect(() => {
    const s = sheetAt(doc.sheets, { x: (window.innerWidth / 2 - view.x) / view.scale, y: (window.innerHeight / 2 - view.y) / view.scale });
    if (s && s.id !== activeId) setActiveId(s.id);
  }, [view, doc.sheets]); // eslint-disable-line react-hooks/exhaustive-deps

  /* opening the chat nudges the board so the canvas stays centered in the space that is left */
  useEffect(() => {
    if (!drawerMounted.current) { drawerMounted.current = true; return; }
    canvas.current?.panBy(drawer ? -DRAWER_W / 2 : DRAWER_W / 2, 0);
  }, [drawer]);

  const refreshModels = useCallback(() => { listModels().then(setModels).catch(() => { setModels([]); setToast('Ollama not reachable on localhost:11434'); }); }, []);
  useEffect(() => { refreshModels(); }, [refreshModels]);
  const changeTextModel = (m: string) => { setTextModel(m); localStorage.setItem('bp:textModel', m); };
  const changeDrawModel = (m: string) => { setDrawModel(m); localStorage.setItem('bp:drawModel', m); };
  const changeAnimate = (v: boolean) => { setAnimateAi(v); localStorage.setItem('bp:reveal', v ? '1' : '0'); };
  const changeDir = (d: string) => { setDir(d); localStorage.setItem('bp:dir', d); };

  /* ── editing helpers ── */
  const setBoard = (p: Partial<BoardSettings>) => commit((d) => ({ ...d, board: { ...d.board, ...p } }), 'board');
  const setProject = useCallback((p: Partial<ProjectMeta>) => commit((d) => ({ ...d, project: { ...d.project, ...p } }), 'project'), [commit]);
  const setShots = (camera: CameraShot[]) => commit((d) => ({ ...d, camera }), 'camera');
  const patchSelected = useCallback((props: Record<string, unknown>, key?: string) => {
    commit((d) => ({ ...d, elements: d.elements.map((e) => (selected.includes(e.id) ? patchElement(e, props) : e)) }), key);
  }, [commit, selected]);
  const commitMany = useCallback((updates: CanvasElement[], key?: string) => {
    const m = new Map(updates.map((u) => [u.id, u]));
    commit((d) => ({ ...d, elements: d.elements.map((e) => m.get(e.id) ?? e) }), key);
  }, [commit]);
  /** deleting any member of a group deletes the group */
  const removeIds = useCallback((ids: string[]) => {
    commit((d) => { const gone = groupMembers(d.elements, ids); return { ...d, elements: d.elements.filter((e) => !gone.has(e.id)) }; });
    setSelected((s) => s.filter((id) => !ids.includes(id)));
  }, [commit]);
  const remove = useCallback(() => { if (selected.length) removeIds(selected); }, [removeIds, selected]);
  const duplicate = useCallback(() => {
    const set = groupMembers(doc.elements, selected);
    const gmap = new Map<string, string>();
    const clones = doc.elements.filter((e) => set.has(e.id)).map((e) => {
      if (e.groupId && !gmap.has(e.groupId)) gmap.set(e.groupId, nid('g'));
      return { ...translate(e, 24, 24), id: nid(), groupId: e.groupId ? gmap.get(e.groupId) : undefined };
    });
    if (!clones.length) return;
    commit((d) => ({ ...d, elements: [...d.elements, ...clones] }));
    setSelected(clones.map((c) => c.id));
  }, [commit, doc.elements, selected]);
  const groupSelected = () => {
    if (selected.length < 2) return;
    const gid = nid('g');
    commit((d) => ({ ...d, elements: d.elements.map((e) => (selected.includes(e.id) ? { ...e, groupId: gid } : e)) }));
  };
  const ungroupSelected = () => commit((d) => ({ ...d, elements: d.elements.map((e) => (selected.includes(e.id) ? { ...e, groupId: undefined } : e)) }));
  const reorder = (dir2: OrderDir) => {
    commit((d) => {
      const ids = groupMembers(d.elements, selected);
      let els = [...d.elements];
      if (dir2 === 'front') els = [...els.filter((e) => !ids.has(e.id)), ...els.filter((e) => ids.has(e.id))];
      else if (dir2 === 'back') els = [...els.filter((e) => ids.has(e.id)), ...els.filter((e) => !ids.has(e.id))];
      else if (dir2 === 'forward') { for (let i = els.length - 2; i >= 0; i--) if (ids.has(els[i].id) && !ids.has(els[i + 1].id)) [els[i], els[i + 1]] = [els[i + 1], els[i]]; }
      else { for (let i = 1; i < els.length; i++) if (ids.has(els[i].id) && !ids.has(els[i - 1].id)) [els[i], els[i - 1]] = [els[i - 1], els[i]]; }
      return { ...d, elements: els };
    });
  };
  const sel = doc.elements.filter((e) => selected.includes(e.id));
  const selGroup = sel.length > 0 && sel[0].groupId && sel.every((e) => e.groupId === sel[0].groupId) ? sel[0].groupId : null;
  const toggleLockSel = () => { const all = sel.every((e) => e.locked); patchSelected({ locked: !all }); };
  const leaveModes = () => { setCameraMode(false); setMotionEdit(null); setPlaying(false); setReveal(null); };
  const toggleLock = () => { setLocked((l) => !l); setTool('select'); setSelected([]); setMenu(null); leaveModes(); };
  const chooseTool = (t: Tool) => { setTool(t); leaveModes(); if (t !== 'select') setSelected([]); };
  const toggleCamera = () => { const on = !cameraMode; leaveModes(); setCameraMode(on); setTool('select'); setSelected([]); };
  const addShot = () => {
    const c = canvas.current?.getCenter() ?? { x: sheet.x + sheet.width / 2, y: sheet.y + sheet.height / 2 };
    const w = Math.round(sheet.width * 0.4), h = Math.round(w * (sheet.height / sheet.width));
    setShots([...doc.camera, { id: nid('c'), x: Math.round(c.x - w / 2), y: Math.round(c.y - h / 2), w, h, sheetId: sheet.id, move: 1.2, hold: 1 }]);
  };

  /* ── frame-by-frame motion of a drawing ── */
  const startMotion = () => {
    if (!selGroup) return;
    const existing = doc.motion.find((c) => c.groupId === selGroup);
    let clip = existing;
    if (!clip) {
      clip = { id: nid('m'), groupId: selGroup, start: 0, frameDur: 0.4, smooth: true, loop: false, frames: [{}, {}] };
      const c0 = clip;
      commit((d) => ({ ...d, motion: [...d.motion, c0] }));
    }
    leaveModes(); setSelected([]); setMenu(null); setTool('select');
    setMotionEdit({ clipId: clip.id, frame: Math.min(1, clip.frames.length - 1) });
  };
  const updateClip = (patch: Partial<MotionClip>) => { if (motionEdit) commit((d) => ({ ...d, motion: d.motion.map((c) => (c.id === motionEdit.clipId ? { ...c, ...patch } : c)) }), 'motion'); };
  const addMotionFrame = () => {
    if (!motionEdit || !motionClip) return;
    const i = motionEdit.frame;
    updateClip({ frames: [...motionClip.frames.slice(0, i + 1), { ...motionClip.frames[i] }, ...motionClip.frames.slice(i + 1)] });
    setMotionEdit({ ...motionEdit, frame: i + 1 });
  };
  const deleteMotionFrame = () => {
    if (!motionEdit || !motionClip || motionEdit.frame === 0 || motionClip.frames.length < 3) return;
    updateClip({ frames: motionClip.frames.filter((_, i) => i !== motionEdit.frame) });
    setMotionEdit({ ...motionEdit, frame: motionEdit.frame - 1 });
  };
  const onPose = (updates: { id: string; x: number; y: number; rotation: number }[]) => {
    if (!motionEdit) return;
    commit((d) => ({
      ...d,
      motion: d.motion.map((c) => {
        if (c.id !== motionEdit.clipId) return c;
        const poses = Object.fromEntries(updates.map((u) => {
          const base = d.elements.find((e) => e.id === u.id);
          return [u.id, { dx: u.x - (base?.x ?? 0), dy: u.y - (base?.y ?? 0), drot: u.rotation - (base?.rotation ?? 0) }];
        }));
        return { ...c, frames: c.frames.map((f, i) => (i === motionEdit.frame ? { ...f, ...poses } : f)) };
      }),
    }), 'pose');
  };

  /* ── projects & canvases ── */
  const createProject = (d: ProjectDraft) => {
    const { unit, sheetName, width, height, ...meta } = d;
    const sh = { id: newSheetId(), name: sheetName || 'Canvas 1', x: 0, y: 0, width, height };
    commit(() => ({ version: 1, board: { ...doc.board, unit }, project: { ...meta, width, height }, sheets: [sh], camera: [], motion: [], elements: [] }));
    setSelected([]); setPanel(null); leaveModes(); setActiveId(sh.id);
    setTimeout(() => canvas.current?.fitView(), 60);
  };
  const editProject = (d: ProjectDraft) => {
    const { unit, sheetName, width, height, ...meta } = d;
    commit((s) => ({ ...s, board: { ...s.board, unit }, project: { ...s.project, ...meta, width, height }, sheets: s.sheets.map((x) => (x.id === sheet.id ? { ...x, name: sheetName, width, height } : x)) }), 'project');
  };
  const addSheet = (w: number, h: number) => {
    const sh = newSheet(doc.sheets, w, h);
    commit((d) => ({ ...d, sheets: [...d.sheets, sh] }));
    setActiveId(sh.id);
    setTimeout(() => canvas.current?.fitRegion(sheetBox(sh)), 60);
  };
  const deleteSheet = () => {
    if (doc.sheets.length < 2 || !window.confirm(`Delete "${sheet.name}" and everything on it?`)) return;
    const box = sheetBox(sheet);
    commit((d) => ({
      ...d, sheets: d.sheets.filter((s) => s.id !== sheet.id), camera: d.camera.filter((c) => c.sheetId !== sheet.id),
      elements: d.elements.filter((e) => { const cx = (e as { x: number }).x, cy = (e as { y: number }).y; return !(cx >= box.x && cx <= box.x + box.w && cy >= box.y && cy <= box.y + box.h); }),
    }));
    setActiveId(doc.sheets.find((s) => s.id !== sheet.id)!.id);
  };
  const jumpToSheet = (id: string) => { const s = doc.sheets.find((x) => x.id === id); if (s) { setActiveId(id); canvas.current?.fitRegion(sheetBox(s)); } };

  /* ── save / open (project folder) ── */
  const saveFolder = async () => {
    try {
      const text = await (await exportProjectFile(doc)).text(), first = doc.sheets[0];
      const thumb = await canvas.current?.exportImage({ format: 'jpeg', scale: 320 / Math.max(first.width, first.height), region: sheetBox(first), background: 'board', rulers: false });
      const where = await saveToFolder(dir, doc.project.id, text, thumb ?? '', { title: doc.project.title, date: doc.project.date, width: first.width, height: first.height, sheets: doc.sheets.length });
      setToast(`Saved to ${where}`);
    } catch (e) { setToast(`Could not save: ${e instanceof Error ? e.message : String(e)}`); }
  };
  const openFromFolder = async (id: string) => {
    try { const d = await parseProjectText(await loadFromFolder(dir, id)); reset(d); setActiveId(d.sheets[0].id); setSelected([]); leaveModes(); setOpenList(false); setTimeout(() => canvas.current?.fitView(), 100); }
    catch (e) { setToast(e instanceof Error ? e.message : 'Could not open that project'); }
  };
  const slug = (doc.project.title || 'blueprint').replace(/[^\w-]+/g, '-').toLowerCase();
  const download = async () => downloadBlob(await exportProjectFile(doc), `${slug}.blueprint.json`);
  const openFile = async (f: File) => {
    try { const d = await importProjectFile(f); reset(d); setActiveId(d.sheets[0].id); setSelected([]); leaveModes(); setTimeout(() => canvas.current?.fitView(), 100); }
    catch (e) { setToast(e instanceof Error ? e.message : 'Could not open file'); }
  };

  /* ── export (modal: preview + settings; GIF includes animations, motion and the camera) ── */
  const hasAnim = animated(doc.elements).length > 0 || doc.motion.some((c) => c.frames.length > 1);
  const animSeconds = totalDuration(doc.elements, doc.motion);
  const runExport = async () => {
    const s = exportSettings, gif = s.format === 'gif';
    const frame = s.frame && (s.frame === 'all' ? doc.sheets.length > 1 && gif : doc.sheets.some((x) => x.id === s.frame)) ? s.frame : activeId;
    const plan = exportPlan(doc.sheets, doc.camera, frame, s.rulers), region = plan.region;
    const base = `${slug}-${plan.name}-${Math.round(region.w)}x${Math.round(region.h)}`;
    setExporting({ done: 0, total: 1 });
    try {
      if (gif) {
        const blob = await canvas.current?.exportGif({
          region, background: s.bg, rulers: s.rulers, animate: true, fps: s.fps, duration: s.seconds || Math.max(animSeconds, cameraDuration(plan.shots, s.camReturn)) || 2,
          maxSide: s.gifSize, shots: plan.shots, camReturn: frame === 'all' ? true : s.camReturn, onProgress: (d, t) => setExporting({ done: d, total: t }),
        });
        if (blob) { downloadBlob(blob, `${base}.gif`); setExportOpen(false); }
      } else {
        const url = await canvas.current?.exportImage({ format: s.format as 'png' | 'jpeg', scale: s.scale, region, background: s.bg, rulers: s.rulers });
        if (url) { downloadDataUrl(url, `${base}.${s.format === 'jpeg' ? 'jpg' : 'png'}`); setExportOpen(false); } else setToast('Export failed');
      }
    } catch (e) { console.error('export', e); setToast(`Export failed: ${e instanceof Error ? e.message : String(e)}`); } finally { setExporting(null); }
  };
  const openExport = () => { setSelected([]); leaveModes(); setPanel(null); setExportOpen(true); };

  /* ── images ── */
  const addImages = useCallback(async (files: File[], at?: { x: number; y: number }) => {
    if (locked) { setToast('The board is locked. Unlock it first.'); return; }
    const c = at ?? canvas.current?.getCenter() ?? { x: 200, y: 200 };
    const created: CanvasElement[] = [];
    let off = 0;
    for (const f of files) {
      try {
        const a = await fileToAsset(f);
        const s = Math.min(1, 480 / Math.max(a.width, a.height));
        const w = Math.round(a.width * s), h = Math.round(a.height * s);
        created.push(createElement('image', Math.round(c.x - w / 2 + off), Math.round(c.y - h / 2 + off), { assetId: a.assetId, width: w, height: h }));
        off += 30;
      } catch { setToast('Could not read that image'); }
    }
    if (created.length) { commit((d) => ({ ...d, elements: [...d.elements, ...created] })); setSelected(created.map((e) => e.id)); setTool('select'); }
  }, [commit, locked]);
  const attach = async (files: File[]) => {
    const out: string[] = [];
    for (const f of files.slice(0, 3)) { try { out.push(await resizeImage(f)); } catch { setToast('Could not read that picture'); } }
    if (out.length) setAttachments((a) => [...a, ...out].slice(0, 3));
  };

  /* ── keyboard + paste ── */
  const modalOpen = exportOpen || !!panel || openList;
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isTyping(e.target) || modalOpen) return;
      const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (e.key === 'Escape') { setSelected([]); setTool('select'); setCameraMode(false); setMenu(null); return; }
      if (e.code === 'Space') { e.preventDefault(); setSpace(true); return; }
      if (locked || motionEdit) return;
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod && k === 'y') { e.preventDefault(); redo(); return; }
      if (mod && k === 's') { e.preventDefault(); void saveFolder(); return; }
      if (mod && k === 'd') { e.preventDefault(); duplicate(); return; }
      if (mod && k === 'g') { e.preventDefault(); if (e.shiftKey) ungroupSelected(); else groupSelected(); return; }
      if (mod && k === 'a') { e.preventDefault(); setSelected(doc.elements.map((x) => x.id)); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected.length) { e.preventDefault(); remove(); return; }
      if (e.key.startsWith('Arrow') && selected.length) {
        e.preventDefault();
        const d = e.shiftKey ? 1 : 10;
        const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0, dy = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0;
        commit((s) => { const ids = groupMembers(s.elements, selected); return { ...s, elements: s.elements.map((x) => (ids.has(x.id) ? translate(x, dx, dy) : x)) }; }, 'nudge');
      }
    };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') setSpace(false); };
    const paste = (e: ClipboardEvent) => {
      if (isTyping(e.target) || locked || modalOpen) return;
      const files = Array.from(e.clipboardData?.items ?? []).filter((i) => i.type.startsWith('image/')).map((i) => i.getAsFile()).filter((f): f is File => !!f);
      if (files.length) { e.preventDefault(); void addImages(files); return; }
      const text = e.clipboardData?.getData('text/plain')?.trim();
      if (text) {
        e.preventDefault();
        const c = canvas.current?.getCenter() ?? { x: 200, y: 200 };
        const el = createElement('text', Math.round(c.x - 120), Math.round(c.y - 20), { text });
        commit((d) => ({ ...d, elements: [...d.elements, el] })); setSelected([el.id]);
      }
    };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('paste', paste);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('paste', paste); };
  });

  /* ── AI: instant library drawings, otherwise canvas snapshot → Ollama → JSON actions → canvas (revealed live) ── */
  const finishActions = (actions: Parameters<typeof executeActions>[1], reply: string, extra: { actions: string[]; snapshotUrl?: string }) => {
    const before = new Set(doc.elements.map((e) => e.id));
    const box: { r?: ActionResult } = {};
    commit((d) => { box.r = executeActions(d, actions, d.sheets.find((s) => s.id === activeId) ?? d.sheets[0]); return box.r.doc; });
    const r = box.r;
    const news = (r?.doc.elements ?? []).filter((e) => !before.has(e.id));
    const changes = (r?.log ?? []).filter((l) => !l.includes('skipped')).length;
    setMessages((m) => [...m, { id: nid('m'), role: 'assistant', text: reply, actions: [...extra.actions, ...(r?.log ?? [])], snapshotUrl: extra.snapshotUrl }]);
    say(changes ? `Done · ${changes} change${changes > 1 ? 's' : ''}` : 'No changes made', 'ok', 4000);
    if (r?.needsFit) setTimeout(() => canvas.current?.fitView(), 80);
    if (animateAi && news.length) { setReveal(buildReveal(news)); setPlaying(true); }
  };

  const handleSend = useCallback(async (text: string, withSnapshot: boolean, via: 'voice' | 'text' = 'text') => {
    if (busy || !text.trim()) return;
    if (locked) { setToast('The board is locked. Unlock it first.'); return; }
    setMessages((m) => [...m, { id: nid('m'), role: 'user', text, via }]);

    // 1) common objects come straight from the built-in library: instant, no model
    const hit = attachments.length ? null : matchTemplate(text);
    if (hit) {
      finishActions([{ action: 'draw', template: hit.template.name, sketch: hit.sketch }], `Drew a ${hit.template.name} from the built-in library.`, { actions: [] });
      return;
    }

    const history = messages.filter((m) => !m.error).map((m) => ({ role: m.role, text: m.text }));
    setBusy(true); say('Thinking…');
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const isDraw = DRAW_WORDS.test(text) || attachments.length > 0;
      const imgs = doc.elements.filter((e): e is ImageElement => e.type === 'image');
      const focusEl = imgs.find((e) => selected.includes(e.id)) ?? (imgs.length === 1 && !isDraw ? imgs[0] : undefined);
      const snapshot = withSnapshot && (!isDraw || focusEl) ? canvas.current?.snapshot() : undefined; // drawing needs no screenshot: faster and lighter
      let focus: { id: string; dataUrl: string } | undefined;
      if (focusEl && snapshot) { const raw = await getAsset(focusEl.assetId); if (raw) focus = { id: focusEl.id, dataUrl: raw }; }
      const langName = VOICE_LANGS.find(([c]) => c === voice.lang)?.[1];
      const out = await askAgent({
        model: isDraw ? drawModel || textModel : textModel, history, userText: text, elements: doc.elements, selectedIds: selected, board: doc.board, project: doc.project,
        sheet, sheets: doc.sheets, snapshot, focus, extraImages: attachments, lang: langName && !/English/.test(langName) ? langName : undefined,
        numCtx: isDraw ? 6144 : 8192, numPredict: isDraw ? 2500 : 3500, signal: ctrl.signal,
      });
      setAttachments([]);
      say('Drawing…');
      finishActions(out.actions, out.reply || (out.actions.length ? 'Done.' : 'No changes.'), { actions: out.skipped, snapshotUrl: snapshot?.dataUrl });
    } catch (e) {
      const m = friendlyError(e);
      setMessages((x) => [...x, { id: nid('m'), role: 'assistant', text: m, error: true }]);
      if (m === 'Cancelled.') setStatus(null); else say(m, 'error', 8000);
    } finally { setBusy(false); abort.current = null; }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, locked, messages, doc, selected, textModel, drawModel, attachments, activeId, animateAi, commit, say]);

  const voice = useVoice((t) => void handleSend(t, withSnap, 'voice'), busy);
  const rightPad = drawer ? DRAWER_W + 16 : 16;
  const projectDraft: ProjectDraft = { ...doc.project, width: sheet.width, height: sheet.height, unit: doc.board.unit, sheetName: sheet.name };

  return (
    <TooltipProvider delay={250}>
      <main className="relative h-screen w-screen overflow-hidden font-mono text-[color:var(--bp-ink)]">
        <BlueprintCanvas
          elements={doc.elements} board={doc.board} project={doc.project} sheets={doc.sheets} selectedIds={selected} tool={tool} snap={snap} panMode={tool === 'pan' || space} locked={locked}
          playing={playing} onPlayEnd={() => { setPlaying(false); setReveal(null); }} revealAnims={reveal} pen={pen} cameraMode={cameraMode} shots={doc.camera} onShots={setShots}
          clips={doc.motion} motion={motionEdit} onPose={onPose} fontTick={fontTick} onContext={setMenu}
          onSelect={setSelected} onCommit={commitMany} onView={setView} handleRef={canvas} onRemove={removeIds} onProject={setProject}
          onCreate={(el) => {
            commit((d) => ({ ...d, elements: [...d.elements, el] }));
            if (tool === 'pencil' && el.type === 'poly') return; // keep drawing strokes
            setSelected([el.id]); setTool('select');
          }}
          onDropFiles={(files, at) => void addImages(files, at)}
        />

        <TopMenu onNew={() => setPanel('new')} onProject={() => setPanel('project')} onOpen={() => setOpenList(true)} onSave={() => void saveFolder()} onDownload={() => void download()}
          onOpenFile={() => openRef.current?.click()} onExport={openExport} onBoard={() => setPanel('board')} onUploadImages={(f) => void addImages(f)} />
        <input ref={openRef} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void openFile(f); e.target.value = ''; }} />

        <EditBar canUndo={canUndo} canRedo={canRedo} onUndo={undo} onRedo={redo} snap={snap} onSnap={() => setSnap((v) => !v)} onFit={() => canvas.current?.fitRegion(sheetBox(sheet))} locked={locked}
          hasAnim={hasAnim} playing={playing} onPlay={() => { setSelected([]); setReveal(null); setPlaying((v) => !v); }} cameraMode={cameraMode} onCamera={toggleCamera} />

        <Toolbar tool={tool} onTool={chooseTool} locked={locked} onToggleLock={toggleLock}
          listening={voice.listening} micDisabled={busy} onMicDown={voice.micDown} onMicUp={voice.micUp} />
        {tool === 'pencil' && !locked && <PenBar pen={pen} palette={palette} onChange={setPen} onDone={() => setTool('select')} />}
        {cameraMode && !locked && <CameraPanel shots={doc.camera} sheets={doc.sheets} onChange={setShots} onAdd={addShot} onDone={() => setCameraMode(false)} />}
        {motionEdit && motionClip && !locked && (
          <MotionBar clip={motionClip} frame={motionEdit.frame} onFrame={(i) => { setMotionEdit({ ...motionEdit, frame: i }); setSelected([]); }} onAdd={addMotionFrame} onDelete={deleteMotionFrame}
            onUpdate={updateClip} onPlay={() => { setSelected([]); setReveal(null); setPlaying(true); }} onDone={() => { setMotionEdit(null); setSelected([]); }} />
        )}

        <ChatButton open={drawer} busy={busy} right={rightPad} onClick={() => setDrawer((o) => !o)} />
        <SpeechBubble listening={voice.listening} interim={voice.interim} status={voice.err ? { text: voice.err, kind: 'error' } : status} />

        {!locked && !playing && !cameraMode && !motionEdit && tool !== 'pencil' && (
          <PropertyInspector selected={sel} palette={palette} unit={doc.board.unit} rightOffset={rightPad} onPatch={patchSelected} onOrder={reorder} onDuplicate={duplicate} onDelete={remove}
            onAnimateGroup={selGroup ? startMotion : undefined} />
        )}

        {menu && sel.length > 0 && (
          <ContextMenu at={menu} count={sel.length} canUngroup={sel.some((e) => e.groupId)} allLocked={sel.every((e) => e.locked)} onClose={() => setMenu(null)}
            onGroup={groupSelected} onUngroup={ungroupSelected} onDuplicate={duplicate} onFront={() => reorder('front')} onBack={() => reorder('back')} onLock={toggleLockSel} onDelete={remove}
            onMotion={selGroup ? startMotion : undefined} />
        )}

        <div className={cn(panelCls, 'fixed bottom-4 z-20 w-56')} style={{ right: rightPad }}>
          <div className="space-y-1 p-1.5">
            <BpSelect value={sheet.id} onChange={jumpToSheet} options={doc.sheets.map((s) => [s.id, s.name] as [string, string])} />
          </div>
          <table className="w-full border-collapse text-[11px] tracking-wider"><tbody>
            <tr><td className="border border-[color:var(--bp-line)] px-2 py-0.5">SIZE</td><td className="border border-[color:var(--bp-line)] px-2 py-0.5">{sheet.width} × {sheet.height} px</td></tr>
            <tr><td className="border border-[color:var(--bp-line)] px-2 py-0.5">SCALE</td><td className="border border-[color:var(--bp-line)] px-2 py-0.5">{scaleLabel(view.scale)}</td></tr>
          </tbody></table>
          <div className="flex border-t border-[color:var(--bp-line)]">
            <IconBtn icon={<Minus className="size-3.5" />} label="Zoom out" className="h-7 flex-1 border-0" onClick={() => canvas.current?.zoomBy(1 / 1.25)} />
            <IconBtn icon={<Plus className="size-3.5" />} label="Zoom in" className="h-7 flex-1 border-0" onClick={() => canvas.current?.zoomBy(1.25)} />
            <IconBtn icon={<span className="text-[10px] font-semibold">+ canvas</span>} label="Add another canvas to this project" className="h-7 flex-[2] border-0" onClick={() => addSheet(sheet.width, sheet.height)} />
          </div>
        </div>

        <ChatDrawer
          open={drawer} onOpen={setDrawer} messages={messages} busy={busy} locked={locked}
          onSend={(t, s) => void handleSend(t, s)} onCancel={() => abort.current?.abort()} onRearrange={() => void handleSend(REARRANGE, true)}
          withSnap={withSnap} onWithSnap={setWithSnap} animateAi={animateAi} onAnimateAi={changeAnimate}
          textModel={textModel} drawModel={drawModel} models={models} onTextModel={changeTextModel} onDrawModel={changeDrawModel} onRefreshModels={refreshModels}
          engine={voice.engine} onEngine={voice.setEngine} lang={voice.lang} onLang={voice.setLang}
          attachments={attachments} onAttach={(f) => void attach(f)} onRemoveAttachment={(i) => setAttachments((a) => a.filter((_, k) => k !== i))}
        />

        {panel === 'board' && <BoardModal board={doc.board} onChange={setBoard} onClose={() => setPanel(null)} />}
        {panel === 'project' && (
          <ProjectModal key={`edit-${sheet.id}`} mode="edit" initial={projectDraft} board={doc.board} hasContent={false} sheets={doc.sheets} activeId={sheet.id}
            onPick={jumpToSheet} onAddSheet={addSheet} onDeleteSheet={deleteSheet} onChange={editProject} onCreate={createProject} onClose={() => setPanel(null)} />
        )}
        {panel === 'new' && <ProjectModal key="new" mode="new" initial={{ ...newProjectMeta(), unit: 'cm', sheetName: 'Canvas 1' }} board={doc.board} hasContent={doc.elements.length > 0} onChange={editProject} onCreate={createProject} onClose={() => setPanel(null)} />}
        {openList && <OpenModal dir={dir} onDir={changeDir} onOpen={(id) => void openFromFolder(id)} onClose={() => setOpenList(false)} />}
        {exportOpen && (
          <ExportModal canvas={canvas} project={doc.project} sheets={doc.sheets} shots={doc.camera} hasAnim={hasAnim} animSeconds={animSeconds} activeId={sheet.id}
            settings={exportSettings} onSettings={setExportSettings} progress={exporting} onClose={() => setExportOpen(false)} onSave={() => void runExport()} />
        )}
        {toast && <div role="status" className={cn(panelCls, 'fixed bottom-24 left-1/2 z-[90] -translate-x-1/2 px-3 py-2 text-xs shadow-lg', modalOpen && 'bottom-8')}>{toast}</div>}
      </main>
    </TooltipProvider>
  );
}
