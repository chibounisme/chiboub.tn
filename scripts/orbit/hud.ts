import { clamp, domain, lerp, radius, route, smooth, type Flight } from './course.ts';
import { tau, type Camera } from './scene.ts';

const mint = '#82ffdf';
const amber = '#ffca79';
const white = '#f8f7ed';
const faded = '#b3c5d7';
const pad = (n: number) => String(n).padStart(2, '0');

export function instruments(c: CanvasRenderingContext2D, game: Flight, cam: Camera, w: number, h: number, touch: boolean) {
  c.clearRect(0, 0, w, h);
  const compact = w < 650;
  const inset = compact ? 18 : clamp(w * 0.035, 26, 62);
  const top = compact ? 32 : 42;
  const bottom = h - (compact ? 34 : 46);
  const scale = clamp(h / 830, 0.91, 1.35);
  const middle = compact ? Math.min(w / 2, (w - 118) / 2) : w / 2;
  const pitch = compact ? Math.min(18, (w - 142) / 10) : 25 * scale;
  const slot = (i: number) => middle + pitch * (i - 4.5);
  const text = (s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center', font = '600') => {
    c.fillStyle = color;
    c.textAlign = align;
    c.font = font + ' ' + size + 'px ' + (font === 'bold' ? '"Courier New", monospace' : 'Arial, sans-serif');
    c.fillText(s, x, y);
  };
  c.save();
  c.textBaseline = 'middle';
  const shade = c.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, '#010817c9');
  shade.addColorStop(0.16, '#03091700');
  shade.addColorStop(0.76, '#03091700');
  shade.addColorStop(1, '#010817ee');
  c.fillStyle = shade;
  c.fillRect(0, 0, w, h);
  c.shadowColor = '#021124';
  c.shadowBlur = 5;
  if (!compact) {
    text('TN   /   216', inset, top - 7, 13 * scale, mint, 'left', 'bold');
    text('HOME SIGNAL', inset, top + 11, 11 * scale, white, 'left');
  }
  if (game.endless) {
    text('FREE FLIGHT    /    ' + pad(game.count), middle, top, 14 * scale, mint, 'center', 'bold');
  } else {
    for (let i = 0; i < domain.length; i++) {
      const active = game.count === i;
      const received = game.count > i;
      let x = slot(i);
      let y = top;
      const fly = i === game.count - 1 && game.points && !cam.reduced ? 1 - smooth(game.since / 0.82) : 0;
      if (fly) {
        const [gx, gy] = cam.project(game.lastX, game.lastY, 0);
        x = lerp(x, gx * h, fly) + 55 * Math.sin(fly * Math.PI);
        y = lerp(y, gy * h, fly);
      }
      c.globalAlpha = active || received ? 1 : 0.49;
      let color = received ? mint : faded;
      if (active) color = amber;
      text(domain[i]!, x, y, (compact ? 16 : 20 * scale) + 17 * fly, color, 'center', 'bold');
      c.fillStyle = color;
      c.fillRect(slot(i) - pitch * 0.32, top + 15, pitch * 0.64, active ? 2 : 1);
    }
    c.globalAlpha = 1;
  }
  if (game.home) {
    c.restore();
    return;
  }
  const [chapter, name] = route[game.stage]!;
  const [x, y, factor] = cam.project(game.gateX, game.gateY, game.z);
  const gx = x * h;
  const gy = y * h;
  const size = radius * h * factor;
  const key = game.locked ? mint : amber;
  const [rx, ry] = cam.project(game.x, game.y, game.z);
  if (!game.locked) {
    const dx = gx - rx * h;
    const dy = gy - ry * h;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const a = rx * h;
    const b = ry * h;
    c.beginPath();
    c.moveTo(a, b);
    c.lineTo(gx - dx * size / d, gy - dy * size / d);
    c.setLineDash([2, 5]);
    c.strokeStyle = '#ecf8ffc2';
    c.lineWidth = 1.25;
    c.stroke();
    c.setLineDash([]);
    c.beginPath();
    c.arc(a, b, 5, 0, tau);
    c.stroke();
    c.fillStyle = white;
    c.fillRect(a - 1, b - 1, 2, 2);
  }
  c.globalAlpha = smooth((game.z - 1.1) / 4);
  const glyph = game.endless ? '✦' : domain[game.count]!;
  const r = clamp(size * 0.61, 11, 25 * scale);
  c.fillStyle = '#04101eb3';
  c.beginPath();
  c.arc(gx, gy, r, 0, tau);
  c.fill();
  text(glyph, gx, gy + 1, r * 1.22, key, 'center', 'bold');
  c.globalAlpha = 1;
  const message = game.since < 1.65;
  if (message) {
    const result = game.accuracy > 0.74 ? 'Centred' : 'Received';
    const value = game.points ? result + '  +' + game.points : 'Missed  ·  Try this ring again';
    c.globalAlpha = smooth(game.since * 6) * smooth((1.65 - game.since) * 3.2);
    text(value, w / 2, Math.max(80, h * 0.21), 16 * scale, game.points ? mint : amber);
    c.globalAlpha = 1;
  }
  if (game.time < 9 && !game.endless && !message) {
    c.globalAlpha = smooth(game.time * 2.5) * smooth(9 - game.time);
    const hint = touch ? 'Touch a ring to steer' : 'Point at a ring or steer with WASD or arrows';
    const goal = game.time < 3.7 ? 'Fly through ten rings to send a signal home' : hint;
    text(goal, w / 2, h * 0.23, compact ? Math.min(14, w / 23) : 18 * scale, white);
    c.globalAlpha = 1;
  }
  const title = pad(game.stage + 1) + '   /   ' + chapter!.toUpperCase();
  text(title, inset, bottom - 12, 12 * scale, mint, 'left', 'bold');
  text(name!, inset, bottom + 10, (compact ? 17 : 22) * scale, white, 'left');
  text('SCORE', w - inset, bottom - 12, 11 * scale, faded, 'right', 'bold');
  text(String(game.score).padStart(5, '0'), w - inset, bottom + 11, 22 * scale, white, 'right', 'bold');
  if (!compact) {
    const tip = touch ? 'HOLD A SECOND FINGER TO BOOST' : 'HOLD SPACE TO BOOST';
    text(game.thrust > 0.1 ? 'THRUST  ' + Math.round(game.thrust * 100) + '%' : tip, w / 2, bottom + 11, 12 * scale, faded, 'center', 'bold');
    c.fillStyle = '#627c93';
    c.fillRect(w / 2 - 62, bottom - 9, 124, 2);
    c.fillStyle = mint;
    c.fillRect(w / 2 - 62, bottom - 9, 124 * game.thrust, 2);
  }
  c.restore();
}
