import { describe, expect, it, vi } from 'vitest';
import { renderPage } from '../src/render';
import { camera, duration, finale, prologue, type Vec } from '../scripts/orbit/camera';
import { choreograph } from '../scripts/orbit/choreography';
import { story } from '../scripts/orbit/story';
import { sculpture } from '../scripts/orbit/models';
import { dolly } from '../scripts/orbit/blocking';
import { mesh, stride } from '../scripts/orbit/mesh';
import { trace } from '../scripts/orbit/outlines';
import type { Layout } from '../scripts/orbit/type';

it('retains the counter and separate dot when tracing and extruding a printed glyph', () => {
  const width = 32;
  const data = new Uint8ClampedArray(4 * width * width);
  for (let i = 0; i < width * width; i++) {
    const r = Math.hypot(i % width - 15.5, Math.floor(i / width) - 18.5);
    const dot = Math.hypot(i % width - 15.5, Math.floor(i / width) - 3) < 2;
    if (dot || (r < 11 && r > 6)) data[i * 4 + 3] = 255;
  }
  const shape = trace({ data, width, height: width, colorSpace: 'srgb' }, width, 0, width);
  expect(shape.rings).toHaveLength(3);
  expect(shape.hole!.x).toBeCloseTo(0.5, 2);
  expect(shape.hole!.y).toBeCloseTo(13 / 32, 2);
  expect(shape.hole!.radius).toBeGreaterThan(0.165);
  const vertices = mesh([{ shape, x: 0, y: 0, em: 1, ink: 1 }], 0.62);
  expect(vertices.length % (stride * 3)).toBe(0);
  expect(vertices.every(Number.isFinite)).toBe(true);
  let back = 0;
  for (let i = 0; i < vertices.length; i += 3 * stride) {
    back = Math.min(back, vertices[i + 2]!, vertices[i + stride + 2]!, vertices[i + stride * 2 + 2]!);
    const side = (a: number, b: number) => {
      const u = i + stride * a;
      const v = i + stride * b;
      return (vertices[u]! - 0.5) * (vertices[v + 1]! - 13 / 32) -
        (vertices[v]! - 0.5) * (vertices[u + 1]! - 13 / 32);
    };
    const edges = [side(0, 1), side(1, 2), side(2, 0)];
    if (edges.every((d) => d > 0) || edges.every((d) => d < 0)) throw new Error('A triangle covers the opening');
  }
  expect(back).toBeCloseTo(-0.62);
});

function chapters() {
  const { html } = renderPage('/cv/', { css: '/assets/site.css' });
  const article = new DOMParser().parseFromString(html, 'text/html').querySelector('article')!;
  return { article, film: story(article) };
}

it('keeps every CV section on the printed pages and reaches the last bar on time', () => {
  const { article, film } = chapters();
  expect(film.map((scene) => scene.start)).toEqual([prologue, 32, 48, 60, 76, 88, 104, 120]);
  const print = film.map((chapter) => chapter.text).join(' ');
  for (const node of article.querySelectorAll('h1,h2,h3,h4,header p,span,li,dt,dd,article > p')) {
    const line = node.textContent.trim().replace(/\s+/g, '');
    expect(print.replace(/\s+/g, '')).toContain(line);
  }
  let clock = prologue;
  for (const chapter of film) {
    expect(chapter.start).toBe(clock);
    for (const shot of chapter.shots) {
      expect([shot.hero, shot.heading, ...shot.lines].every(Boolean)).toBe(true);
      clock += 4;
    }
  }
  expect(clock).toBe(finale);
  expect(duration - clock).toBe(12);
});

it('keeps both titles on the same camera rail throughout each handoff', () => {
  for (const [index, chapter] of chapters().film.entries()) {
    const { rig, groups } = sculpture(index);
    expect(groups.length).toBeGreaterThan(0);
    for (const { vertices } of groups) {
      expect(vertices.length % 30).toBe(0);
      expect(vertices.every(Number.isFinite)).toBe(true);
    }
    const move = dolly();
    for (let beat = 1; beat < chapter.shots.length; beat++) {
      for (const aspect of [390 / 844, 1, 16 / 9]) {
        for (const offset of [-0.5, 0, 0.5]) {
          const a = choreograph(index, beat - 1, 4 + offset, aspect);
          const b = choreograph(index, beat, offset, aspect);
          expect([a.eye, a.forward, a.lens, a.focus, a.motion]).toEqual([b.eye, b.forward, b.lens, b.focus, b.motion]);
          expect(a.model.every(Number.isFinite) && b.model.every(Number.isFinite)).toBe(true);
          const pose = move(rig, index, beat * 4 + offset, aspect);
          expect(pose?.view.elements.every(Number.isFinite)).toBe(true);
          expect(pose?.shade.elements.every(Number.isFinite)).toBe(true);
        }
      }
    }
  }
});

const layout: Layout = {
  x: 3, y: -6, height: 24, headX: -2.72, headWidth: 8.08, roleX: -5.52, roleY: -1.17,
  roleWidth: 2.47, radius: 0.152, spark: [-0.89, 0.4], dot: [0.25, 0.16],
};

describe.each([16 / 9, 4 / 3, 390 / 844, 320 / 800])('camera at aspect ratio %f', (aspect) => {
  it('starts and ends precisely on the document plane', () => {
    for (const t of [0, duration]) {
      const frame = camera(layout, aspect, t);
      expect(frame.eye[0]).toBeCloseTo(layout.x);
      expect(frame.eye[1]).toBeCloseTo(layout.y);
      expect(frame.eye[2] / frame.lens).toBeCloseTo(layout.height);
      expect(frame.forward[2]).toBeCloseTo(-1);
      expect(frame.right[0]).toBeCloseTo(1);
      expect(frame.up[1]).toBeCloseTo(1);
      expect(frame.mood).toBe(0);
      for (const [x, y, z, scale] of frame.layers) {
        expect(Math.hypot(x, y, z)).toBe(0);
        expect(scale).toBe(1);
      }
    }
  });

  it('clears both sides of the letter, then frames the full role during the reveal', () => {
    let passage = 0;
    let returnPath = Infinity;
    let widest = 0;
    for (let i = 0; i <= duration * 30; i++) {
      const t = i / 30;
      const { eye, right, forward, layers, lens } = camera(layout, aspect, t);
      if (eye[2] <= 0 && eye[2] >= -0.62) {
        if (t <= 13) passage = Math.max(passage, Math.hypot(eye[0], eye[1]));
        else returnPath = Math.min(returnPath, -eye[1] - 0.5);
      }
      if (t < 13.5 || (t > prologue && t < finale) || t > finale + 5.1) continue;
      const [x, y, z, scale] = layers[1]!;
      for (const edge of [-0.5, 0.5]) {
        const p = [
          x + scale * (layout.roleX + edge * layout.roleWidth) - eye[0],
          y + scale * layout.roleY - eye[1], z - eye[2],
        ];
        const dot = (v: Vec) => v.reduce((sum, value, j) => sum + value * p[j]!, 0);
        widest = Math.max(widest, Math.abs(lens * dot(right) / (dot(forward) * aspect)));
      }
    }
    expect(passage).toBeGreaterThan(0);
    expect(passage).toBeLessThan(layout.radius);
    expect(Number.isFinite(returnPath)).toBe(true);
    expect(returnPath).toBeGreaterThan(0);
    expect(widest).toBeLessThan(0.46);
  });
});

it('honours reduced motion and restores the original CV, scroll and focus after Escape', async () => {
  document.body.innerHTML = '<div><article><header><p>Test.</p></header></article></div>';
  const page = document.querySelector('div')!;
  const original = page.innerHTML;
  const restore = vi.fn();
  vi.stubGlobal('scrollTo', restore);
  vi.stubGlobal('scrollY', 137);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => frames.push(fn));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  Object.defineProperty(Range.prototype, 'getBoundingClientRect', { configurable: true, value: () => new DOMRect() });
  const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');
  await import('../scripts/orbit/main');
  const button = document.querySelector('button')!;
  button.focus();
  button.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
  expect(page.inert).toBe(true);
  expect(document.documentElement.classList.contains('orbit-light')).toBe(true);
  expect(context).not.toHaveBeenCalled();
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
  frames.shift()!(performance.now() + 500);
  expect(document.querySelector('canvas')).toBeNull();
  expect(page.inert).toBe(false);
  expect(page.innerHTML).toBe(original);
  expect(restore).toHaveBeenCalledWith(0, 137);
  expect(document.activeElement).toBe(button);
  Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect');
});
