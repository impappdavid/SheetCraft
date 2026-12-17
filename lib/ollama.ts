import { ActionSchema, AgentReplySchema, type Action, type BoardSettings, type CanvasElement, type ProjectMeta, type Sheet, type Snapshot } from '@/types/canvas';
import { bboxOf } from './elements';
import { sheetLayout, sheetMeta, usableArea } from './project';
import { TEMPLATE_NAMES } from './templates';

/* All traffic goes through our own Next route (/api/ollama/*), which forwards to OLLAMA_HOST
   (default http://127.0.0.1:11434) — so no CORS setup is needed and nothing leaves localhost. */
const BASE = '/api/ollama';

/** Suggestions for a PC with ~8 GB of video memory. Text answers need no vision; drawing from a picture does. */
export const RECOMMENDED = {
  text: ['qwen3:8b', 'qwen3:4b', 'gemma3:4b'],
  draw: ['qwen3-vl:8b-instruct', 'qwen3-vl:8b', 'qwen3-vl:4b'],
};

export async function listModels(): Promise<string[]> {
  const r = await fetch(`${BASE}/api/tags`, { cache: 'no-store' });
  if (!r.ok) throw new Error('Ollama not reachable');
  const j = (await r.json()) as { models?: { name: string }[] };
  return (j.models ?? []).map((m) => m.name);
}

export function buildSystemPrompt(lang = ''): string {
  return `You are the drawing engine of an offline "Blueprint Studio". The user talks to you (often through speech-to-text, so expect typos and spoken math). You can SEE the canvas as an image and you change it ONLY by returning JSON.

THE SHEET
- The project is ONE fixed page (the "sheet"): x 0..width, y 0..height in world px, y grows DOWN. SCENE.sheet gives its size, the title block (top-right, with header, project, date, made by) which must stay empty, and safeArea = where content may go. Small sheets are normal: keep things proportionate.
- If you do NOT give x,y for add_text / add_note / add_table / add_math / draw, the app puts it in free space automatically. PREFER THAT. Only give x,y when the user asked for a specific place or when pointing at something.
- Picture 1 is a screenshot of the visible part of the canvas. Magenta dashed lines with yellow labels are coordinate markers; cyan dashed boxes with a tag show existing elements and their ids. These overlays are NOT part of the drawing.
- If Picture 2 is present, it is the RAW pasted image of the element whose id is given. To point at a feature of it use add_callout with imageId and u,v = the feature's position inside that raw picture as fractions 0..1 from its top-left (u horizontal, v vertical).

OUTPUT (strict): exactly one JSON object, no markdown fences, no commentary:
{"reply":"one or two short sentences for the user","actions":[ ...actions... ]}
Inside JSON strings every backslash must be doubled (LaTeX: "\\\\frac{a}{b}").

ACTIONS
{"action":"add_note","title":"BLACK HOLES · KEY FACTS","lines":["fact one","fact two","fact three"]}   (headed box with bullet text; size is computed for you)
{"action":"draw","subject":"a puppy","plan":"head, floppy ears, eyes, nose, mouth","shapes":[ ... ]}   (any picture/object/diagram, see DRAWING; it is auto-sized and auto-placed, all its parts form one group; "sketch":true gives a hand-drawn pencil look)
{"action":"draw","template":"bicycle"}   (instant built-in drawing, see DRAWING)
{"action":"add_text","text":"...","fontSize":16,"width":320}
{"action":"add_math","latex":"F = G \\\\frac{m_1 m_2}{r^2}","fontSize":28}
{"action":"add_table","width":360,"header":true,"rows":[["PROPERTY","A","B"],["Carbon","44%","45%"]]}
{"action":"add_frame","x":0,"y":0,"width":400,"height":300,"title":"SECTION","dashed":false}   (a box with a header bar; use only when the user asks for a box)
{"action":"add_shape","shape":"ellipse|triangle|rect","x":0,"y":0,"width":100,"height":100}
{"action":"add_line","x1":0,"y1":0,"x2":100,"y2":0}
{"action":"add_dimension","x1":0,"y1":0,"x2":200,"y2":0}   (measurement line; it shows its exact length automatically, so OMIT label unless the user wants custom text)
{"action":"add_callout","text":"Core","imageId":"<image element id>","u":0.5,"v":0.5}   (arrow + label pointing at a feature of a pasted image)
{"action":"add_callout","text":"Core","targetX":0,"targetY":0,"labelX":0,"labelY":0}
{"action":"update_element","id":"<existing id>","props":{"text":"...","fontSize":18,"stroke":"#ffffff","x":10,"y":20,"width":300}}
{"action":"delete_element","id":"<existing id>"}   (also deletes everything inside a box)
{"action":"set_project","title":"...","header":"...","date":"...","author":"..."}
{"action":"set_theme","theme":"cyanotype|slate|vellum|white"}
{"action":"arrange","columns":2,"order":["id1","id2"]}   (tidy ALL top-level items into clean columns inside the safe area; callouts/dimensions on an item move with it; "order" lists ids in reading order)
{"action":"animate","id":"<existing id>","type":"typewriter|fade|slide|draw|pulse|blink|none","start":0,"duration":2}   (typewriter ONLY on text and callouts; math/images/tables: fade, slide, pulse, blink; boxes and shapes: draw, fade, slide, pulse, blink; pulse/blink loop; the user can export the animation as a GIF)

DRAWING (use "draw" for anything pictorial)
- FIRST write "subject" = exactly what the user asked for (for example "a puppy"). The drawing MUST show that subject and nothing else. Then "plan" = its parts with rough positions in one short line. Then "shapes".
- Built-in library: if the subject is one of [${TEMPLATE_NAMES.join(', ')}] answer with {"action":"draw","template":"<that name>"} (instant, best quality). Every other subject you draw yourself with shapes.
- Do NOT give width/height/x/y: the app sizes the drawing to fit the sheet and places it in free space. Do NOT put it in a box (no "frame") unless the user asks for one.
- You do NOT use pixels. Shapes live on a 100 x 100 GRID: (0,0) top-left, (100,100) bottom-right, y down, the middle is (50,50). The app scales it and keeps circles round.
- Shape types:
  {"t":"circle","cx":50,"cy":50,"r":20}   {"t":"ellipse","cx":,"cy":,"rx":,"ry":}   {"t":"rect","x":,"y":,"w":,"h":}   {"t":"line","x1":,"y1":,"x2":,"y2":}
  {"t":"poly","points":[x1,y1,x2,y2,...],"closed":true}   {"t":"text","x":,"y":,"text":"LABEL","size":5}
  {"t":"curve","points":[x1,y1,x2,y2,...],"closed":false}   (smooth rounded line through the points: bodies, leaves, waves, clouds)
  {"t":"tri","cx":50,"top":10,"w":40,"h":25}   (isosceles triangle: apex at (cx,top), base width w, height h)
  {"t":"star","cx":50,"cy":10,"r":6}   {"t":"ngon","cx":50,"cy":50,"r":15,"n":6}   (regular polygon)
  Every shape also accepts "fill":true (soft fill) or a color, "dash":true, "width":2.
- Method: split the subject into parts, give each part exact grid numbers so connected parts TOUCH, center symmetric things on x=50, keep everything inside 0..100 with the main shape big (40+ units).
- Make it recognisable: 10–18 shapes with real details (an animal needs ears, eyes, nose, mouth; a planet needs continents; a vehicle needs wheels, windows, lights). Never answer with just one plain circle or box.
- Use "sketch":true for organic things (animals, people, plants) or when the user says sketch / hand-drawn.
- FORMAT example only (the lamp is just an illustration, ALWAYS draw what the user asked for):
{"action":"draw","subject":"a desk lamp","plan":"shade on top, pole in the middle, round base","shapes":[{"t":"poly","points":[30,20,70,20,80,44,20,44],"closed":true},{"t":"line","x1":50,"y1":44,"x2":50,"y2":84},{"t":"ellipse","cx":50,"cy":88,"rx":22,"ry":6},{"t":"circle","cx":50,"cy":50,"r":4,"fill":true}]}
- If the user attached a reference picture, look at it and draw what it shows with the same method.

CONTENT
- When the user asks you to write / explain / list / summarise something (facts, steps, a definition), put the FULL content on the sheet with add_note (5–8 bullet lines, each 1–2 informative sentences) or add_text. NEVER answer only in "reply". "reply" is just a short summary.
- Spoken math MUST become clean LaTeX in add_math. Examples:
  "F equals G m1 m2 over r squared" -> F = G \\\\frac{m_1 m_2}{r^2}
  "E equals m c squared" -> E = mc^2
  "x equals minus b plus or minus the square root of b squared minus 4 a c, all over 2 a" -> x = \\\\frac{-b \\\\pm \\\\sqrt{b^2 - 4ac}}{2a}
  "glucose C6 H12 O6" -> \\\\mathrm{C_6H_{12}O_6}

RULES
1. Output JSON only. Use only ids that appear in the SCENE; never invent ids.
2. For "rearrange / organize / tidy / layout" use ONE arrange action. It scales and packs groups and items to fit the sheet, so choose columns from the item count (1–3) and list ids in reading order.
3. Never cover existing elements unless asked. Keep clear of the title block (top-right).
4. Sizes -> add_dimension. Labelled parts of a pasted image -> add_callout. Keep label text short (1–4 words).
5. If the request cannot be done (for example annotating an image when none exists), return an empty actions list and explain in reply.${lang ? `\n6. The user speaks ${lang}. Write "reply" and every piece of text you put on the sheet in the language of the user's message (default: ${lang}), unless they ask for another language.` : ''}`;
}

export function describeScene(
  elements: CanvasElement[], selectedIds: string[], board: BoardSettings, project: ProjectMeta, sheet: Sheet, sheets: Sheet[], snap?: Snapshot,
): string {
  const r = (v: number) => Math.round(v);
  const meta = sheetMeta(project, sheet), L = sheetLayout(meta), area = usableArea(meta);
  const items = elements.slice(-80).map((e) => {
    const b = bboxOf(e);
    const o: Record<string, unknown> = { id: e.id, type: e.type, x: r(b.x), y: r(b.y), w: r(b.w), h: r(b.h) };
    if (e.groupId) o.group = e.groupId;
    if (e.anim && e.anim.type !== 'none') o.anim = e.anim.type;
    if (e.type === 'text' || e.type === 'callout') o.text = e.text.slice(0, 60);
    if (e.type === 'math') o.latex = e.latex.slice(0, 60);
    if (e.type === 'dimension') o.label = e.label || 'auto(px)';
    if (e.type === 'frame' && e.title) o.title = e.title;
    if (e.type === 'table') o.rows = e.rows.length;
    return o;
  });
  return JSON.stringify({
    board: { background: board.bg, style: board.style },
    sheet: {
      name: sheet.name, x: sheet.x, y: sheet.y, width: sheet.width, height: sheet.height, title: project.title, header: project.header,
      titleBlock: L.block ? { x: r(L.block.x + sheet.x), y: r(L.block.y + sheet.y), w: r(L.block.w), h: r(L.block.h) } : null,
      safeArea: { x0: r(area.x0 + sheet.x), y0: r(area.y0 + sheet.y), x1: r(area.x1 + sheet.x), y1: r(area.y1 + sheet.y) },
    },
    otherCanvases: sheets.filter((s) => s.id !== sheet.id).map((s) => ({ name: s.name, x: s.x, y: s.y, width: s.width, height: s.height })),
    visibleWorldRect: snap ? { x0: r(snap.viewport.x0), y0: r(snap.viewport.y0), x1: r(snap.viewport.x1), y1: r(snap.viewport.y1) } : 'no screenshot attached',
    screenshotPixels: snap ? { w: snap.width, h: snap.height } : undefined,
    selected: selectedIds,
    elements: items,
  });
}

export interface AgentInput {
  model: string;
  history: { role: 'user' | 'assistant'; text: string }[];
  userText: string;
  elements: CanvasElement[];
  selectedIds: string[];
  board: BoardSettings;
  project: ProjectMeta;
  sheet: Sheet;
  sheets: Sheet[];
  snapshot?: Snapshot;
  focus?: { id: string; dataUrl: string };
  /** reference pictures the user attached to the message */
  extraImages?: string[];
  lang?: string;
  numCtx?: number;
  numPredict?: number;
  signal?: AbortSignal;
}
export interface AgentOutput { reply: string; actions: Action[]; skipped: string[] }

const b64 = (dataUrl: string) => dataUrl.replace(/^data:image\/\w+;base64,/, '');

/** JSON.parse silently turns "\frac" into form-feed + "rac"; undo that for LaTeX strings. */
const fixLatex = (s: string) => s.replace(/\f/g, '\\f').replace(/\x08/g, '\\b').replace(/\t/g, '\\t').replace(/\r/g, '\\r').replace(/\n/g, '\\n');

/** If the model was cut off mid-answer, keep every shape that was finished. */
function repairJson(s: string): unknown {
  try { return JSON.parse(s); } catch { /* try to repair */ }
  let end = s.length;
  for (let k = 0; k < 60; k++) {
    const i = s.lastIndexOf('}', end - 1);
    if (i < 0) break;
    const head = s.slice(0, i + 1);
    for (const tail of ['', ']}', '}]}', ']}]}', '}]}]}']) { try { return JSON.parse(head + tail); } catch { /* next */ } }
    end = i;
  }
  throw new Error('The model answer was cut off. Try again, or use a smaller / faster model.');
}

function extractJson(raw: string): unknown {
  let s = raw.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) s = fence[1].trim();
  const a = s.indexOf('{'), z = s.lastIndexOf('}');
  if (a < 0 || z <= a) throw new Error('The model did not return JSON. Try again or use a larger model.');
  s = s.slice(a, z + 1).replace(/\\(u[0-9a-fA-F]{4}|["\\/bfnrt])|\\/g, (m: string, ok?: string) => (ok ? m : '\\\\'));
  return repairJson(s);
}

async function run(inp: AgentInput, small: boolean): Promise<AgentOutput> {
  const images: string[] = [];
  let note = '';
  if (inp.snapshot) { images.push(b64(inp.snapshot.dataUrl)); note += 'Picture 1 = canvas screenshot with coordinate markers.\n'; }
  if (inp.focus) { images.push(b64(inp.focus.dataUrl)); note += `Picture ${images.length} = RAW pasted image of element id "${inp.focus.id}" (use u,v fractions with imageId).\n`; }
  (inp.extraImages ?? []).forEach((img) => { images.push(b64(img)); note += `Picture ${images.length} = REFERENCE image the user attached to this message. Look at it and draw what it shows.\n`; });

  const content = `${note}SCENE\n${describeScene(inp.elements, inp.selectedIds, inp.board, inp.project, inp.sheet, inp.sheets, inp.snapshot)}\n\nUSER REQUEST\n${inp.userText}`;
  const messages = [
    { role: 'system', content: buildSystemPrompt(inp.lang) },
    ...inp.history.slice(-6).map((m) => ({ role: m.role, content: m.text })),
    { role: 'user', content, ...(images.length ? { images } : {}) },
  ];
  const res = await fetch(`${BASE}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: inp.model, stream: false, format: 'json', keep_alive: '15m',
      options: { temperature: 0.25, num_ctx: small ? 4096 : inp.numCtx ?? 8192, num_predict: inp.numPredict ?? 3500 },
      messages,
    }),
    signal: inp.signal,
  });
  if (!res.ok) {
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(j.error ?? `Ollama error ${res.status}`);
  }
  const data = (await res.json()) as { message?: { content?: string } };
  const parsed = AgentReplySchema.parse(extractJson(data.message?.content ?? ''));

  const actions: Action[] = [];
  const skipped: string[] = [];
  for (const item of parsed.actions) {
    const v = ActionSchema.safeParse(item);
    if (!v.success) { skipped.push(`ignored invalid action: ${JSON.stringify(item).slice(0, 90)}`); continue; }
    const a = v.data;
    if (a.action === 'add_math') a.latex = fixLatex(a.latex);
    if (a.action === 'update_element' && typeof a.props.latex === 'string') a.props.latex = fixLatex(a.props.latex);
    actions.push(a);
  }
  return { reply: parsed.reply, actions, skipped };
}

const crashed = (e: unknown) => /runner|terminated|exit status|unexpectedly|out of memory|CUDA|ROCm|Ollama error 5\d\d|500/i.test(e instanceof Error ? e.message : String(e));

/** One request. If Ollama's runner crashes (usually out of video memory) it retries once with a smaller context. */
export async function askAgent(inp: AgentInput): Promise<AgentOutput> {
  try { return await run(inp, false); }
  catch (e) {
    if (inp.signal?.aborted || !crashed(e)) throw e;
    try { return await run(inp, true); }
    catch (e2) { throw new Error(`Ollama crashed (probably out of video memory). Pick a smaller model in the AI chat. (${e2 instanceof Error ? e2.message : String(e2)})`); }
  }
}
