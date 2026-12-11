import { clamp, lerp, randomSource, smooth } from './course.ts';
import { tau } from './scene.ts';

export function secret(intro: HTMLElement) {
  const text = intro.lastChild as Text;
  const last = text.splitText(text.length - 1);
  const dot = document.createElement('span');
  dot.className = 'orbit-dot';
  last.replaceWith(dot);
  dot.append(last);
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-label', 'Play Home Signal with sound. Press Space or tap.');
  button.className = 'orbit-trigger';
  const hint = document.createElement('span');
  hint.textContent = 'Space or tap to launch';
  hint.className = 'orbit-whisper';
  button.append(hint);
  dot.append(button);
  return { dot, button };
}

interface Glyph {
  value: string;
  font: string;
  color: string;
  x: number;
  y: number;
  delay: number;
  orbit: number;
}

export class Transition {
  private glyphs: Glyph[] = [];
  private origin: DOMRect;
  private pad: DOMRect;
  private width: number;
  private height: number;

  constructor(page: HTMLElement, dot: HTMLElement, seed: number, w: number, h: number) {
    const rand = randomSource(seed);
    this.width = w;
    this.height = h;
    this.origin = dot.getBoundingClientRect();
    this.pad = page.querySelector('nav a[aria-current]')!.getBoundingClientRect();
    const rect = document.createRange();
    const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const el = node.parentElement!;
      if (!node.nodeValue?.trim() || el.closest('button, .orbit-dot, a[href^="#"]')) continue;
      const bounds = el.getBoundingClientRect();
      if (bounds.bottom < 0 || bounds.top > h) continue;
      const css = getComputedStyle(el);
      const font = css.fontWeight + ' ' + css.fontSize + ' ' + css.fontFamily;
      for (let i = 0; i < node.nodeValue.length; i++) {
        const value = node.nodeValue[i]!;
        if (value === ' ') continue;
        rect.setStart(node, i);
        rect.setEnd(node, i + 1);
        const box = rect.getBoundingClientRect();
        if (box.bottom < 0 || box.top > h) continue;
        const punct = /[.,;:·’]/.test(value);
        this.glyphs.push({
          value, x: box.left, y: box.top + box.height * 0.54, font, color: css.color,
          delay: (punct ? 0 : 0.037) + rand() * 0.045, orbit: rand(),
        });
      }
      if (el.matches('li, a[target="_blank"]')) {
        const bullet = el.matches('li');
        this.glyphs.push({
          x: bullet ? bounds.left - 16 : bounds.right - 10, y: bounds.top + (bullet ? 14 : bounds.height / 2),
          value: bullet ? '•' : '↗', color: css.color, font, delay: 0.04, orbit: rand(),
        });
      }
    }
  }

  draw(c: CanvasRenderingContext2D, portal: Float32Array, p: number) {
    const { width: w, height: h, origin, pad } = this;
    c.clearRect(0, 0, w, h);
    const startX = clamp(origin.x + 2, 12, w - 12);
    const startY = clamp(origin.bottom - 3, 12, h - 12);
    const move = smooth((p - 0.18) / 0.41);
    const x = lerp(startX, w / 2, move);
    const y = lerp(startY, h * 0.46, move);
    const size = 1.5 + Math.min(w, h) * (smooth(p / 0.27) * 0.033 + move * 0.086);
    const r = size + Math.max(w, h) * 1.47 * clamp((p - 0.53) / 0.26) ** 3;
    portal[0] = (x - w / 2) / h;
    portal[1] = 0.5 - y / h;
    portal[2] = r / h;
    portal[3] = Math.max(0.0001, p);
    if (p >= 0.85) return;
    c.save();
    c.textBaseline = 'middle';
    const bend = smooth((p - 0.09) / 0.31);
    c.strokeStyle = '#edf0da';
    c.globalAlpha = 1 - bend;
    c.lineWidth = 1.3;
    c.beginPath();
    c.moveTo(pad.x, pad.bottom - 10);
    c.quadraticCurveTo(lerp(pad.x, x + 230, bend), lerp(pad.bottom - 10, y - 150, bend),
      lerp(pad.right, x, bend), lerp(pad.bottom - 10, y, bend));
    c.stroke();
    const span = Math.hypot(w, h);
    for (const g of this.glyphs) {
      const a = g.x - startX;
      const b = g.y - startY;
      const distance = Math.hypot(a, b);
      const t = smooth((p - 0.04 - g.delay - distance / span * 0.21) / 0.395);
      if (t === 1) continue;
      const theta = Math.atan2(b, a) - t * t * (4.8 + 1.6 * g.orbit);
      const d = lerp(distance, size * (1 + g.orbit), t);
      const ripple = Math.sin(distance * 0.024 - p * 35) * 6 * Math.sin(Math.PI * t);
      const u = lerp(startX, x, t) + (d + ripple) * Math.cos(theta);
      const v = lerp(startY, y, t) + (d + ripple) * Math.sin(theta) * (1 - 0.65 * t);
      c.globalAlpha = 1 - smooth((t - 0.65) / 0.35);
      c.fillStyle = t < 0.2 ? g.color : '#fff0bb';
      if (t < 0.38) {
        c.font = g.font;
        c.fillText(g.value, u, v);
      } else {
        c.strokeStyle = g.orbit > 0.3 ? '#ffc578' : '#fff9e4';
        c.beginPath();
        c.moveTo(u, v);
        const size = t * t * 23 + 2;
        c.lineTo(u + Math.sin(theta) * size, v - Math.cos(theta) * size * (1 - 0.65 * t));
        c.stroke();
      }
    }
    if (p > 0.43) {
      c.translate(x, y);
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 244; i++) {
        const d = ((i * 0.618 + p * 2.6) % 1) ** 4;
        const length = d * span * 0.71;
        const angle = i * tau * 0.382 + p * 0.68;
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        c.globalAlpha = smooth((p - 0.43) / 0.19) * smooth((0.85 - p) / 0.15) * smooth(d * 9) * 0.7;
        c.strokeStyle = i % 5 === 0 ? '#ffc385' : '#7cd8ff';
        c.beginPath();
        c.moveTo(dx * length, dy * length);
        c.lineTo(dx * length * 1.32, dy * length * 1.32);
        c.stroke();
      }
    }
    c.restore();
  }
}
