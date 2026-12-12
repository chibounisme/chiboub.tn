import { mesh, type Letter } from './mesh.ts';
import { outlineReader } from './outlines.ts';
import type { Shot } from './story.ts';

const sans = 'Arial, Helvetica, sans-serif';
const serif = 'Georgia, "Times New Roman", serif';
const code = '"Courier New", monospace';
const typefaces = [sans, code, serif, sans, sans, '"Arial Black", Arial, sans-serif', serif, serif];

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = 'white';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  return ctx;
}

function alpha(ctx: CanvasRenderingContext2D) {
  const { width, height } = ctx.canvas;
  const pixels = ctx.getImageData(0, 0, width, height).data;
  const data = new Uint8Array(width * height);
  for (let i = 0; i < data.length; i++) data[i] = pixels[4 * i + 3]!;
  return { data, width, height };
}

function wrap(text: string, limit: number) {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if (line && line.length + word.length >= limit) {
      lines.push(line);
      line = '';
    }
    line = line ? line + ' ' + word : word;
  }
  if (line) lines.push(line);
  return lines;
}

function balance(sentence: string) {
  const text = sentence.trim().replace(/\s+/g, ' ');
  if (text.length <= 29) return [text];
  const mid = 0.5 * text.length;
  const divider = text.includes(' · ') ? ' · ' : ' ';
  const spots = [...text.matchAll(new RegExp(divider, 'g'))].map((m) => m.index);
  const cut = spots.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0];
  return cut ? [text.slice(0, cut), text.slice(cut + divider.length)] : [text];
}

// The paper flying past the camera carries the complete section from the CV.
export function printSection(text: string) {
  const ctx = surface(1536, 512);
  const lines = wrap(text, 80);
  ctx.font = '500 30px ' + code;
  for (let i = 0; i < 14; i++) {
    ctx.fillText(lines[i % lines.length]!, 768, (i + 0.5) * 512 / 14, 1510);
  }
  return alpha(ctx);
}

export function typesetter(screenWidth: number, screenHeight: number) {
  const narrow = screenWidth < screenHeight * 0.86;
  const read = outlineReader();
  const pen = surface(2, 2);
  const height = narrow ? 0.77 : 0.49;
  const landscapeWidth = screenWidth > 1450 ? 1536 : 1024;
  const width = narrow ? 768 : landscapeWidth;
  const labels = surface(width, Math.round(height * width));
  const unit = width / 2;
  function caption(text: string, y: number, em: number, font: string, spacing = 0) {
    labels.font = font.replace('SIZE', em * unit + 'px');
    labels.letterSpacing = spacing * unit + 'px';
    labels.fillText(text, unit, unit * (height - y), unit * 1.93);
  }
  return (shot: Shot, chapter: number) => {
    const family = typefaces[chapter]!;
    const weight = chapter === 5 ? '900 italic' : 'normal 800';
    const style = chapter === 6 ? '700 italic' : weight;
    const capitals = [0, 4, 7].includes(chapter) || (chapter === 5 && shot.hero === 'Applied AI');
    const headline = capitals ? shot.hero.toUpperCase() : shot.hero;
    const words = narrow && headline.length > 11 ? wrap(headline, 11) : [headline];
    const tracking = family === code ? -0.024 : 0.008;
    pen.font = style + ' 224px ' + family;
    const advance = (s: string) => pen.measureText(s).width / 224 + s.length * tracking;
    const widest = Math.max(...words.map(advance));
    const reflow = shot.lines.length > 1 && chapter !== 5 && shot.hero !== '100+';
    const lines = narrow && reflow ? [shot.lines.join(' ')] : shot.lines;
    const text = narrow ? lines.flatMap(balance) : lines;
    const em = Math.min(1.88 / widest, (narrow ? 0.68 : 0.48) / words.length);
    const y = Math.max(0, text.length - 1) * (narrow ? 0.053 : 0.043);
    const letters: Letter[] = [];
    const mark = [0, 0, 0];
    for (const [i, word] of words.entries()) {
      const origin = -advance(word) / 2;
      const base = y + em * ((words.length - 1) * 0.48 - i * 0.96 - 0.335);
      let prefix = '';
      for (const char of word) {
        const x = origin + advance(prefix);
        prefix += char;
        if (!char.trim()) continue;
        const shape = read(char, style, family, 224);
        const ink = (x + advance(char) / 2) * em;
        letters.push({ x: x * em, y: base, em, ink, shape });
        if (shape.rings.length && (char === '?' || char === '→' || (headline === 'Arabic' && char === 'i'))) {
          const ring = shape.rings.reduce((a, b) => a.length < b.length ? a : b);
          const xs = ring.map((p) => p[0]);
          const ys = ring.map((p) => p[1]);
          mark[0] = (x + 0.5 * (Math.max(...xs) + Math.min(...xs))) * em;
          mark[1] = base + 0.5 * (Math.max(...ys) + Math.min(...ys)) * em;
          mark[2] = 0.73 * em * Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
        }
      }
    }
    labels.clearRect(0, 0, width, labels.canvas.height);
    const bound = em * (0.4 + (words.length - 1) * 0.48);
    const gap = narrow ? 0.158 : 0.114;
    const heading = chapter === 1 ? '[ ' + shot.heading.toUpperCase() + ' ]' : shot.heading.toUpperCase();
    const top = y + bound + gap;
    caption(heading, top, narrow ? 0.103 : 0.064, '700 SIZE ' + code, narrow ? 0.007 : 0.009);
    const measure = Math.min(labels.measureText(heading).width / width, 0.965);
    const banner = [0.5 - top / (height * 2), measure / 2, (narrow ? 0.079 : 0.055) / (height * 2)];
    const lineHeight = narrow ? 0.134 : 0.101;
    for (const [i, s] of text.entries()) {
      caption(s, y - bound - gap - i * lineHeight, narrow ? 0.106 : 0.078, '500 SIZE ' + sans);
    }
    return {
      vertices: mesh(letters, Math.min(0.33, 0.082 / em), true),
      labels: alpha(labels), height, mark, banner,
    };
  };
}
