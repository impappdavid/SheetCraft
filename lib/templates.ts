/**
 * Built-in drawings on the 100×100 grid. Common requests ("draw me a bicycle") are matched
 * here first, so they appear instantly, look the same every time and never need the AI model.
 */
export interface Template { name: string; words: string[]; sketch: boolean; shapes: unknown[] }

const c = (cx: number, cy: number, r: number, more: object = {}) => ({ t: 'circle', cx, cy, r, ...more });
const l = (x1: number, y1: number, x2: number, y2: number, more: object = {}) => ({ t: 'line', x1, y1, x2, y2, ...more });
const r = (x: number, y: number, w: number, h: number, more: object = {}) => ({ t: 'rect', x, y, w, h, ...more });
const poly = (points: number[], more: object = {}) => ({ t: 'poly', points, closed: true, ...more });
const curve = (points: number[], closed = false, more: object = {}) => ({ t: 'curve', points, closed, ...more });
const e = (cx: number, cy: number, rx: number, ry: number, more: object = {}) => ({ t: 'ellipse', cx, cy, rx, ry, ...more });
const tri = (cx: number, top: number, w: number, h: number, more: object = {}) => ({ t: 'tri', cx, top, w, h, ...more });
const F = { fill: true };

export const TEMPLATES: Template[] = [
  { name: 'house', words: ['house', 'home', 'cottage', 'ház', 'haz', 'otthon'], sketch: false, shapes: [
    r(20, 45, 60, 40), poly([12, 45, 50, 15, 88, 45]), r(44, 60, 14, 25), r(26, 55, 12, 12), l(32, 55, 32, 67), l(26, 61, 38, 61), r(68, 22, 8, 16), l(5, 85, 95, 85)] },
  { name: 'christmas tree', words: ['christmas tree', 'xmas tree', 'fir tree', 'pine tree', 'tree', 'fenyő', 'karácsonyfa', 'fa'], sketch: false, shapes: [
    { t: 'star', cx: 50, cy: 8, r: 6, fill: true }, tri(50, 12, 34, 24), tri(50, 28, 48, 28), tri(50, 46, 62, 32), r(43, 78, 14, 14, F),
    c(46, 30, 2, F), c(55, 38, 2, F), c(44, 58, 2.2, F), c(58, 62, 2.2, F), c(50, 50, 2, F), l(15, 92, 85, 92)] },
  { name: 'rocket', words: ['rocket', 'spaceship', 'space ship', 'rakéta', 'raketa', 'űrhajó', 'urhajo'], sketch: true, shapes: [
    curve([50, 8, 64, 30, 66, 62, 58, 78, 42, 78, 34, 62, 36, 30], true), c(50, 38, 7), poly([36, 56, 20, 80, 36, 74]), poly([64, 56, 80, 80, 64, 74]),
    poly([43, 78, 57, 78, 54, 86, 46, 86]), poly([46, 86, 50, 98, 54, 86], F), l(36, 54, 64, 54), { t: 'star', cx: 14, cy: 22, r: 3 }, { t: 'star', cx: 86, cy: 34, r: 2.5 }, { t: 'star', cx: 18, cy: 58, r: 2 }] },
  { name: 'earth', words: ['earth', 'planet', 'globe', 'world', 'föld', 'bolygó', 'bolygo', 'földgömb'], sketch: false, shapes: [
    c(50, 50, 40), curve([44, 22, 56, 20, 62, 30, 58, 42, 64, 54, 56, 68, 46, 66, 42, 52, 36, 40, 38, 28], true, F),
    curve([20, 34, 30, 30, 34, 40, 28, 50, 30, 62, 24, 70, 18, 58, 16, 44], true, F), curve([66, 26, 78, 28, 84, 38, 78, 46, 70, 42], true, F),
    e(50, 50, 40, 10, { dash: true }), e(50, 50, 16, 40, { dash: true })] },
  { name: 'satellite', words: ['satellite', 'műhold', 'muhold'], sketch: false, shapes: [
    r(38, 38, 24, 24, F), r(6, 44, 28, 12), r(66, 44, 28, 12), l(13, 44, 13, 56), l(20, 44, 20, 56), l(27, 44, 27, 56), l(73, 44, 73, 56), l(80, 44, 80, 56), l(87, 44, 87, 56),
    l(34, 50, 38, 50), l(62, 50, 66, 50), curve([44, 38, 50, 28, 56, 38]), l(50, 28, 50, 18), c(50, 16, 2)] },
  { name: 'bicycle', words: ['bicycle', 'bike', 'cycle', 'bicikli', 'kerékpár', 'kerekpar'], sketch: false, shapes: [
    c(24, 66, 16), c(76, 66, 16), c(24, 66, 2, F), c(76, 66, 2, F), c(48, 66, 3.5), l(24, 66, 48, 66), l(48, 66, 40, 38), l(24, 66, 40, 38), l(40, 38, 66, 38), l(48, 66, 66, 38),
    l(66, 38, 76, 66), l(66, 38, 69, 28), l(62, 27, 76, 27), l(34, 35, 46, 35, { width: 4 }), l(44, 70, 52, 62)] },
  { name: 'car', words: ['car', 'auto', 'autó', 'vehicle', 'kocsi'], sketch: false, shapes: [
    poly([8, 60, 8, 48, 28, 44, 38, 30, 66, 30, 78, 44, 92, 48, 92, 60]), poly([32, 44, 40, 34, 50, 34, 50, 44]), poly([54, 44, 54, 34, 64, 34, 72, 44]),
    c(28, 62, 10), c(72, 62, 10), c(28, 62, 4, F), c(72, 62, 4, F), l(50, 34, 50, 58), r(86, 50, 4, 5, F), l(4, 74, 96, 74)] },
  { name: 'dog', words: ['dog', 'puppy', 'doggy', 'kutya', 'kutyus', 'kiskutya'], sketch: true, shapes: [
    c(50, 52, 26), curve([28, 40, 14, 38, 10, 60, 22, 66, 30, 52], true), curve([72, 40, 86, 38, 90, 60, 78, 66, 70, 52], true),
    c(40, 48, 3.2, F), c(60, 48, 3.2, F), e(50, 62, 14, 10), e(50, 59, 6, 4.5, F), curve([50, 63, 50, 70, 44, 74]), curve([50, 70, 56, 74]), curve([46, 76, 50, 84, 54, 76], true, F)] },
  { name: 'bear', words: ['bear', 'teddy', 'medve', 'maci', 'mackó', 'macko'], sketch: true, shapes: [
    c(50, 54, 28), c(28, 28, 10), c(72, 28, 10), c(28, 28, 5), c(72, 28, 5), c(40, 48, 2.8, F), c(60, 48, 2.8, F), e(50, 62, 12, 9), e(50, 58, 4, 3, F),
    curve([50, 61, 50, 66]), curve([44, 69, 50, 66, 56, 69])] },
  { name: 'cat', words: ['cat', 'kitten', 'kitty', 'macska', 'cica'], sketch: true, shapes: [
    c(50, 56, 26), poly([28, 40, 30, 14, 46, 32]), poly([72, 40, 70, 14, 54, 32]), e(40, 52, 3.5, 5, F), e(60, 52, 3.5, 5, F), poly([47, 60, 53, 60, 50, 64], F),
    l(50, 64, 50, 68), curve([50, 68, 44, 71]), curve([50, 68, 56, 71]), l(30, 62, 12, 58), l(30, 66, 12, 68), l(70, 62, 88, 58), l(70, 66, 88, 68)] },
  { name: 'fish', words: ['fish', 'hal', 'halacska'], sketch: true, shapes: [
    e(45, 50, 28, 18), poly([70, 50, 92, 34, 92, 66]), c(32, 46, 3, F), poly([40, 34, 52, 20, 58, 34]), curve([26, 40, 30, 50, 26, 60]), c(14, 36, 2.5), c(8, 28, 2), c(12, 20, 1.6)] },
  { name: 'flower', words: ['flower', 'rose', 'tulip', 'virág', 'virag', 'rózsa'], sketch: true, shapes: [
    l(50, 42, 50, 92), curve([50, 76, 66, 66, 72, 76, 58, 82], true), curve([50, 68, 34, 60, 28, 70, 42, 76], true),
    c(64, 34, 9), c(57, 46, 9), c(43, 46, 9), c(36, 34, 9), c(43, 22, 9), c(57, 22, 9), c(50, 34, 7, F), l(20, 92, 80, 92)] },
  { name: 'sun', words: ['sun', 'sunshine', 'nap', 'napocska'], sketch: false, shapes: [
    c(50, 50, 18, F), l(76, 50, 90, 50), l(72.5, 63, 84.6, 70), l(63, 72.5, 70, 84.6), l(50, 76, 50, 90), l(37, 72.5, 30, 84.6), l(27.5, 63, 15.4, 70),
    l(24, 50, 10, 50), l(27.5, 37, 15.4, 30), l(37, 27.5, 30, 15.4), l(50, 24, 50, 10), l(63, 27.5, 70, 15.4), l(72.5, 37, 84.6, 30)] },
  { name: 'apple', words: ['apple', 'alma'], sketch: true, shapes: [
    curve([50, 28, 66, 24, 80, 38, 78, 62, 66, 80, 54, 78, 50, 80, 46, 78, 34, 80, 22, 62, 20, 38, 34, 24], true), l(50, 28, 52, 14), curve([52, 18, 66, 10, 72, 18, 60, 24], true), curve([30, 40, 28, 52])] },
  { name: 'airplane', words: ['airplane', 'aeroplane', 'plane', 'jet', 'repülő', 'repulo', 'repülőgép'], sketch: false, shapes: [
    e(50, 50, 40, 8), poly([14, 48, 8, 30, 22, 30, 28, 46]), poly([44, 52, 62, 52, 38, 78, 28, 78]), poly([46, 48, 60, 48, 50, 30, 42, 30]),
    c(36, 49, 1.6, F), c(44, 49, 1.6, F), c(52, 49, 1.6, F), c(60, 49, 1.6, F), c(68, 49, 1.6, F), curve([78, 44, 86, 46, 84, 50])] },
  { name: 'boat', words: ['boat', 'ship', 'sailboat', 'hajó', 'hajo', 'csónak', 'csonak'], sketch: false, shapes: [
    poly([14, 60, 86, 60, 74, 78, 26, 78]), l(50, 60, 50, 14), poly([52, 16, 52, 56, 80, 56]), poly([48, 22, 48, 56, 26, 56]), poly([50, 14, 50, 22, 60, 18], F),
    curve([6, 84, 16, 80, 26, 84, 36, 80, 46, 84, 56, 80, 66, 84, 76, 80, 86, 84, 96, 80])] },
  { name: 'mountain', words: ['mountain', 'mountains', 'hill', 'hegy', 'hegyek'], sketch: false, shapes: [
    poly([4, 80, 36, 30, 56, 60, 68, 44, 96, 80]), poly([30, 40, 36, 30, 42, 40, 38, 38, 36, 42, 33, 38]), c(80, 20, 8), l(0, 80, 100, 80)] },
  { name: 'cloud', words: ['cloud', 'felhő', 'felho'], sketch: true, shapes: [
    curve([20, 64, 12, 54, 20, 44, 30, 44, 36, 32, 50, 28, 62, 34, 70, 44, 84, 46, 90, 58, 82, 66], true), l(30, 76, 26, 86), l(46, 76, 42, 86), l(62, 76, 58, 86)] },
  { name: 'mug', words: ['mug', 'cup', 'coffee', 'bögre', 'bogre', 'csésze', 'csesze', 'kávé'], sketch: false, shapes: [
    r(24, 30, 44, 50), e(46, 30, 22, 6), curve([68, 40, 84, 42, 86, 56, 68, 62]), curve([36, 22, 32, 14, 38, 8]), curve([50, 22, 46, 14, 52, 8]), e(46, 82, 32, 5)] },
];

/** Returns the template for a short drawing request, or null (longer / more complex requests go to the AI). */
export function matchTemplate(text: string): { template: Template; sketch: boolean } | null {
  const t = ` ${text.toLowerCase().replace(/[.,!?]/g, ' ')} `;
  if (!/\b(draw|sketch|paint|doodle|make|create|add|show|give)\b|rajzol|készíts|keszits|csinálj|csinalj/.test(t)) return null;
  if (t.trim().split(/\s+/).length > 10 || / (with|and|next to|beside|animated|moving|holding|under|above|behind|on top) |\bés\b|\bmellett\b|\bvel\b/.test(t)) return null;
  let best: { tpl: Template; len: number } | null = null;
  for (const tpl of TEMPLATES) for (const w of tpl.words) {
    if (new RegExp(`(^|[^a-záéíóöőúüű])${w}([^a-záéíóöőúüű]|$)`, 'i').test(t) && (!best || w.length > best.len)) best = { tpl, len: w.length };
  }
  if (!best) return null;
  const sketch = /\bsketch|hand[- ]?drawn|pencil|vázlat|vazlat/.test(t) ? true : /\b(clean|technical|precise|exact)\b/.test(t) ? false : best.tpl.sketch;
  return { template: best.tpl, sketch };
}
export const TEMPLATE_NAMES = TEMPLATES.map((x) => x.name);
export const findTemplate = (name: string) => {
  const n = name.toLowerCase().trim();
  return TEMPLATES.find((x) => x.name === n || x.words.includes(n));
};
