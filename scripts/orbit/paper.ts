import { MASK, detailSize, inkTarget, type Anchor } from './motion.ts';

type Glyph = Anchor & { ch: string; width: number };
export type PageAnchor = Anchor & {
  letters: [Glyph, ...Glyph[]];
  style: CSSStyleDeclaration;
  node?: Text;
  index: number;
};

function context(width = 1, height = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  return ctx;
}

function typography(ctx: CanvasRenderingContext2D, style: CSSStyleDeclaration, fontSize = style.fontSize) {
  ctx.font = [style.fontStyle, style.fontWeight, fontSize, style.fontFamily].join(' ');
  if ('letterSpacing' in ctx) ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
}

function baseline(rect: DOMRect, metrics: TextMetrics, size: number) {
  const ascent = metrics.fontBoundingBoxAscent ?? size * 0.9;
  const descent = metrics.fontBoundingBoxDescent ?? size * 0.2;
  return rect.top + 0.5 * (rect.height + ascent - descent);
}

function letterAt(ctx: CanvasRenderingContext2D, range: Range, node: Text, index: number, style: CSSStyleDeclaration): Glyph {
  range.setStart(node, index);
  range.setEnd(node, index + 1);
  const rect = range.getBoundingClientRect();
  const ch = node.data.charAt(index);
  const metrics = ctx.measureText(ch);
  const top = metrics.actualBoundingBoxAscent ?? rect.height * 0.52;
  const bottom = metrics.actualBoundingBoxDescent ?? 0;
  return {
    ch,
    x: rect.left + rect.width * 0.5,
    y: baseline(rect, metrics, parseFloat(style.fontSize)) + (bottom - top) * 0.5,
    width: Math.max(1, (metrics.actualBoundingBoxLeft ?? 0) + (metrics.actualBoundingBoxRight ?? rect.width)),
    height: Math.max(1, top + bottom),
  };
}

function* candidates(visibleOnly: boolean, height: number) {
  const intro = document.querySelector('article > header > p:last-of-type');
  const bounds = visibleOnly && intro?.getBoundingClientRect();
  if (intro && (!bounds || (bounds.bottom > 0 && bounds.top < height))) yield intro;
  if (!visibleOnly) return;
  const rest = [];
  for (const el of document.querySelectorAll('main p, main li, main h4, main h2, main dd, main h1, main h3, main a, main span, main dt')) {
    if (el === intro) continue;
    const r = el.getBoundingClientRect();
    if (r.bottom > 0 && r.top < height) rest.push({ el, distance: Math.abs(r.top - height / 2) });
  }
  for (const { el } of rest.sort((a, b) => a.distance - b.distance)) yield el;
}

export function findAnchor(width: number, height: number, visibleOnly = false): PageAnchor {
  const fallback = { x: width * 0.5, y: height * 0.5, height: 10, width: 9, ch: 'o' };
  const center: PageAnchor = { ...inkTarget(fallback), letters: [fallback], index: -1, style: getComputedStyle(document.body) };
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return center;
  const range = document.createRange();
  for (const el of candidates(visibleOnly, height)) {
    const style = getComputedStyle(el);
    typography(ctx, style);
    for (const node of el.childNodes) {
      if (!(node instanceof Text)) continue;
      const word = node.data.indexOf('Boo ');
      const indexes = word >= 0 ? [word + 2] : [];
      if (visibleOnly || word < 0) {
        for (const m of node.data.matchAll(/[oO0]/g)) indexes.push(m.index);
      }
      for (const index of indexes) {
        const a = letterAt(ctx, range, node, index, style);
        if (visibleOnly && (a.x < 8 || a.x > width - 8 || a.y < 14 || a.y > height - 14)) continue;
        const letters: PageAnchor['letters'] = [a];
        if (word >= 0 && index === word + 2) {
          for (const offset of [-1, -2, 2, 3]) {
            const i = index + offset;
            if (!node.data[i] || !'Bot'.includes(node.data[i])) continue;
            const glyph = letterAt(ctx, range, node, i, style);
            if (Math.abs(glyph.y - a.y) < a.height * 0.8) letters.push(glyph);
          }
        }
        return { ...inkTarget(a), letters, style, node, index };
      }
    }
  }
  return center;
}

// Render both levels from the browser's line boxes. The small central crop
// keeps the original type sharp long after it has filled the viewport.
export function capturePage(width: number, height: number, ratio: number, anchor: PageAnchor, density: number) {
  const ctx = context(Math.ceil(width * ratio), Math.ceil(height * ratio));
  ctx.scale(ratio, ratio);
  ctx.fillStyle = getComputedStyle(document.documentElement).backgroundColor;
  ctx.fillRect(0, 0, width, height);
  const [w, h] = detailSize(width, height);
  const detail = context(w * density, h * density);
  detail.scale(density, density);
  detail.fillStyle = ctx.fillStyle;
  detail.fillRect(0, 0, w, h);
  detail.translate(w / 2 - anchor.x, h / 2 - anchor.y);
  const range = document.createRange();
  const tree = document.createTreeWalker(document.querySelector('body > div')!, NodeFilter.SHOW_TEXT);
  const markers = new Set();
  while (tree.nextNode()) {
    const node = tree.currentNode as Text;
    if (!node.data.trim()) continue;
    range.selectNodeContents(node);
    const rect = range.getBoundingClientRect();
    if (!rect.width || rect.bottom < 0 || rect.top > height) continue;
    const el = node.parentElement!;
    const style = getComputedStyle(el);
    const size = parseFloat(style.fontSize);
    typography(ctx, style);
    const lines = [...range.getClientRects()];
    let start = 0;
    for (const line of lines) {
      if (start >= node.length) break;
      let end = node.length;
      if (lines.length > 1) {
        let lo = start + 1;
        let hi = end;
        range.setStart(node, start);
        while (lo < hi) {
          const mid = Math.ceil((lo + hi) / 2);
          range.setEnd(node, mid);
          if (range.getBoundingClientRect().bottom <= line.bottom + 1) lo = mid;
          else hi = mid - 1;
        }
        end = lo;
      }
      const selected = node === anchor.node && start <= anchor.index && anchor.index < end;
      const prefix = selected ? node.data.slice(start, anchor.index).trimStart() : '';
      const text = node.data.slice(start, end).trim();
      start = end;
      if (!text || !line.width || line.top > height || line.bottom < 0) continue;
      const m = ctx.measureText(text);
      const y = baseline(line, m, size);
      const stretch = line.width / Math.max(1, m.width);
      let left = line.left;
      if (selected) {
        const advance = ctx.measureText(prefix).width + 0.5 * ctx.measureText(anchor.letters[0].ch).width;
        left = anchor.letters[0].x - stretch * advance;
      }
      const close = Math.abs(y - anchor.y) < h / 2 + size && line.right > anchor.x - w / 2 && line.left < anchor.x + w / 2;
      if (close) typography(detail, style);
      for (const out of close ? [ctx, detail] : [ctx]) {
        out.fillStyle = style.color;
        out.save();
        out.translate(left, y);
        out.scale(stretch, 1);
        out.fillText(text, 0, 0);
        out.restore();
      }
      if (style.textDecorationLine.includes('underline')) {
        ctx.fillStyle = style.textDecorationColor;
        ctx.fillRect(line.left, y + (parseFloat(style.textUnderlineOffset) || 4), line.width, 1);
      }
      if (el.matches('a[target="_blank"]') && end === node.length) {
        ctx.save();
        typography(ctx, style, (size * 0.85) + 'px');
        ctx.fillText(' ↗︎', line.right, y);
        ctx.restore();
      }
      if (el.matches('li') && !markers.has(el) && style.listStyleType === 'disc') {
        ctx.fillStyle = getComputedStyle(el, '::marker').color;
        ctx.beginPath();
        ctx.arc(line.left - size * 0.80, y - size * 0.33, size * 0.14, 0, Math.PI * 2);
        ctx.fill();
        markers.add(el);
      }
    }
  }
  const [mw, mh] = MASK;
  const atlas = context(mw * 3, mh * 3);
  atlas.drawImage(detail.canvas, (w - mw) * density / 2, (h - mh) * density / 2,
    mw * density, mh * density, 0, 0, mw * 3, mh * 3);
  const pixels = atlas.getImageData(0, 0, mw * 3, mh * 3).data;
  const mask = new Uint8Array(mw * 3 * mh * 3);
  for (let i = 0; i < mask.length; i++) mask[i] = pixels[i * 4 + 1]!;
  return { page: ctx.canvas, detail: detail.canvas, mask };
}

export function glyphBitmap(ch: string, style: CSSStyleDeclaration) {
  const ctx = context(232, 232);
  typography(ctx, style, '200px');
  ctx.fillText(ch, 12, 190);
  return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
}
