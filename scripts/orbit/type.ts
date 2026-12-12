import { outlineReader } from './outlines.ts';
import { mesh, type Letter } from './mesh.ts';

export interface RowGlyph {
  value: string;
  family: string;
  style: string;
  em: number;
  x: number;
  baseline: number;
  width: number;
  ink: number;
  priority: number;
  underline?: boolean;
  subtitle?: boolean;
}

export interface Layout {
  x: number;
  y: number;
  height: number;
  headX: number;
  headWidth: number;
  roleX: number;
  roleY: number;
  roleWidth: number;
  radius: number;
  spark: [number, number];
  dot: [number, number];
}

export interface Page {
  layout: Layout;
  layers: Float32Array[];
  copy: ImageData;
  flecks: Float32Array;
  atName: boolean;
}

export function measure(page: HTMLElement, view: DOMRect) {
  const { height, left, top } = view;
  const rows = new Map<number, RowGlyph[]>();
  const pen = document.createElement('canvas').getContext('2d')!;
  const rect = document.createRange();
  const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const el = node.parentElement!;
    const text = node.nodeValue;
    if (!text?.trim() || el.closest('button, a[href^="#"]')) continue;
    const bounds = el.getBoundingClientRect();
    const subtitle = el.matches('article header h1 + p');
    if (!subtitle && (bounds.bottom < -80 || bounds.top > height + 80)) continue;
    const css = getComputedStyle(el);
    const em = parseFloat(css.fontSize);
    const family = css.fontFamily;
    const style = css.fontStyle + ' ' + css.fontWeight;
    pen.font = style + ' ' + em + 'px ' + family;
    const m = pen.measureText('Hg');
    const offset = ((m.fontBoundingBoxAscent || em * 0.9) - (m.fontBoundingBoxDescent || em * 0.22)) / 2;
    const ink = Number(css.color.match(/\d+/)?.[0] ?? 236) / 255;
    let priority = el.matches('h2,h3,h4,dt') ? 4 : 0;
    if (el.matches('h1')) priority = 12;
    let i = 0;
    let first: RowGlyph | undefined;
    for (const value of text) {
      const from = i;
      i += value.length;
      if (!value.trim()) continue;
      rect.setStart(node, from);
      rect.setEnd(node, i);
      const b = rect.getBoundingClientRect();
      if (!b.width || (!subtitle && (b.bottom < -80 || b.top > height + 80))) continue;
      const baseline = b.top + b.height / 2 + offset - top;
      const key = Math.round(baseline);
      if (!rows.has(key)) rows.set(key, []);
      const g = { value, subtitle, style, family, x: b.left - left, baseline, width: b.width, em, ink, priority, underline: css.textDecorationLine === 'underline' };
      rows.get(key)!.push(g);
      first ??= g;
    }
    if (first && el.matches('li, a[target="_blank"]')) {
      const bullet = el.matches('li');
      rows.get(Math.round(first.baseline))!.push({
        ...first, value: bullet ? '•' : '↗', em: em * 0.84,
        x: bullet ? first.x - 0.97 * em : bounds.right - left - em * 0.76, width: em * 0.72,
      });
    }
  }
  return [...rows.values()].sort((a, b) => a[0]!.baseline - b[0]!.baseline);
}

function paper(copy: RowGlyph[], width: number, height: number) {
  const c = document.createElement('canvas');
  const ratio = Math.min(2.5, 4096 / Math.max(width, height), Math.sqrt(3200000 / (width * height)));
  c.width = Math.round(width * ratio);
  c.height = Math.round(height * ratio);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.scale(c.width / width, c.height / height);
  for (const g of copy) {
    ctx.font = g.style + ' ' + g.em + 'px ' + g.family;
    ctx.fillStyle = g.ink > 0.76 ? '#ecece2' : '#a5aea1';
    ctx.fillText(g.value, g.x, g.baseline);
    if (g.underline) ctx.fillRect(g.x, g.baseline + 5, g.width + 0.3, 1);
  }
  return ctx.getImageData(0, 0, c.width, c.height);
}

export function typeset(rows: RowGlyph[][], w: number, h: number): Page | undefined {
  const read = outlineReader();
  const rank = (g: RowGlyph) => g.priority + (g.value.toLowerCase() === 'o' ? 2 : 0) - Math.abs(g.baseline / h - 0.38) * 5;
  const glyphs = rows.flat();
  const options = glyphs.filter((g) => !g.subtitle && g.baseline > 0 && g.baseline < h && /[oOabdepgq06DPA]/.test(g.value));
  // Prefer the last o in the title. On a scrolled page, take a visible heading.
  const chosen = options.reverse().sort((a, b) => rank(b) - rank(a)).find((g) =>
    (read(g.value, g.style, g.family, 420).hole?.radius ?? 0) > 0.064);
  if (!chosen) return;
  const hole = read(chosen.value, chosen.style, chosen.family, 420).hole!;
  const row = rows.findIndex((r) => r.includes(chosen));
  const s = chosen.em;
  const atName = chosen.priority === 12;
  const head = rows[row]!.filter((g) => g.priority === chosen.priority && g.value !== '•');
  if (!chosen.priority) {
    const gap = (i: number) => head[i]!.x - head[i - 1]!.x - head[i - 1]!.width > 0.15 * s;
    let from = head.indexOf(chosen);
    let to = from + 1;
    while (from > 0 && !gap(from)) from--;
    while (to < head.length && !gap(to)) to++;
    head.splice(to);
    head.splice(0, from);
  }
  const subtitle = glyphs.filter((g) => g.subtitle);
  if (!subtitle.length) return;
  const ox = chosen.x + s * hole.x;
  const oy = chosen.baseline - s * hole.y;
  const bounds = (line: RowGlyph[]) => {
    const x1 = Math.min(...line.map((g) => g.x));
    const x2 = Math.max(...line.map((g) => g.x + g.width));
    return { x: ((x1 + x2) / 2 - ox) / s, width: (x2 - x1) / s };
  };
  const a = bounds(head);
  const role = atName
    ? subtitle
    : subtitle.map((g) => {
        const ratio = s * 0.49 / g.em;
        return { ...g, em: g.em * ratio, x: ox - 1.28 * s + (g.x - subtitle[0]!.x) * ratio, baseline: oy + 1.42 * s, width: g.width * ratio };
      });
  const b = bounds(role);
  const roleY = (oy - role[0]!.baseline + 0.32 * role[0]!.em) / s;
  function dot(line: RowGlyph[], x: number, y: number): [number, number] {
    const i = line.find((g) => g.value === 'i') ?? line[Math.floor(line.length / 2)]!;
    return [(i.x + i.width / 2 - ox) / s - x, (oy - i.baseline + 0.66 * i.em) / s - y];
  }
  const layout = {
    x: (w / 2 - ox) / s, y: (oy - h / 2) / s, height: h / s,
    headX: a.x, headWidth: a.width, roleX: b.x, roleWidth: b.width,
    roleY, radius: hole.radius, spark: dot(head, 0, 0), dot: dot(role, b.x, roleY),
  };
  const toLetter = (g: RowGlyph, quality: number): Letter => ({
    x: (g.x - ox) / s, y: (oy - g.baseline) / s, em: g.em / s, ink: g.ink,
    shape: read(g.value, g.style, g.family, quality),
  });
  const letters = role.map((g) => toLetter(g, 330));
  const flecks: number[] = [];
  for (const letter of letters) {
    for (const ring of letter.shape.rings) {
      let from = ring.at(-1)!;
      for (const to of ring) {
        const dx = to[0] - from[0];
        const dy = to[1] - from[1];
        const n = Math.ceil(Math.hypot(dx, dy) * 245);
        for (let i = 0; i < n; i++) {
          flecks.push(letter.x + (from[0] + dx * i / n) * letter.em, letter.y + (from[1] + dy * i / n) * letter.em);
        }
        from = to;
      }
    }
  }
  const layers = [mesh(head.map((g) => toLetter(g, 420)), 0.62)];
  const i = letters[role.findIndex((g) => g.value === 'i')];
  const dots: Letter[] = [];
  if (i && i.shape.rings.length === 2) {
    const rings = i.shape.rings.map((ring) => {
      const ys = ring.map((p) => p[1]);
      return { ring, top: Math.max(...ys), bottom: Math.min(...ys) };
    }).sort((a, b) => b.top - a.top);
    const upper = rings[0]!;
    const stem = rings[1]!;
    if (upper.bottom > stem.top) {
      const xs = upper.ring.map((p) => p[0]);
      layout.dot = [
        i.x + (Math.min(...xs) + Math.max(...xs)) * i.em / 2 - b.x,
        i.y + (upper.top + upper.bottom) * i.em / 2 - roleY,
      ];
      dots.push({ ...i, shape: { rings: [upper.ring] } });
      i.shape = { rings: [stem.ring] };
    }
  }
  layers.push(mesh(letters, 0.32));
  if (dots.length) layers.push(mesh(dots, 0.32));
  const copy = glyphs.filter((g) => !head.includes(g) && !role.includes(g));
  return {
    layout,
    atName,
    copy: paper(copy, w, h),
    flecks: new Float32Array(flecks),
    layers,
  };
}
