import { smooth } from './course.ts';
import { tau, type Batch, type Camera } from './scene.ts';

// Reuse the flight geometry on PCs with hardware acceleration disabled.
// The six distant skies are stills from the same shaders in space.ts.
export function software(canvas: HTMLCanvasElement, skies: HTMLImageElement[]) {
  const c = canvas.getContext('2d', { alpha: false })!;
  const order: number[] = [];
  function draw(batch: Batch, cam: Camera, glow: boolean) {
    const a = batch.data;
    const w = canvas.width;
    const h = canvas.height;
    const cos = Math.cos(cam.roll);
    const sin = Math.sin(cam.roll);
    order.length = 0;
    const stride = glow ? 48 : 24;
    for (let i = 0; i < batch.length; i += stride) {
      let visible = true;
      for (let j = i; j < i + stride; j += 8) {
        const d = a[j + 2]! + cam.depth;
        if (d < 0.2) {
          visible = false;
          break;
        }
        const k = cam.focal * h / d;
        const x = a[j]! - cam.x;
        const y = a[j + 1]! - cam.y;
        a[j] = w / 2 + k * (x * cos - y * sin);
        a[j + 1] = 0.435 * h - k * (x * sin + y * cos);
      }
      if (visible) order.push(i);
    }
    if (!glow) order.sort((i, j) => (a[j + 2]! + a[j + 10]! + a[j + 18]!) - (a[i + 2]! + a[i + 10]! + a[i + 18]!));
    c.globalCompositeOperation = glow ? 'lighter' : 'source-over';
    for (const i of order) {
      const x = a[i]!;
      const y = a[i + 1]!;
      const gain = glow ? 165 : 255;
      const rgb = 'rgb(' + Math.round(a[i + 3]! * gain) + ',' + Math.round(a[i + 4]! * gain) + ',' + Math.round(a[i + 5]! * gain) + ')';
      c.fillStyle = rgb;
      c.beginPath();
      if (glow && a[i + 7] === -1) {
        const cx = (x + a[i + 16]!) / 2;
        const cy = (y + a[i + 17]!) / 2;
        const r = Math.max(0.6, Math.abs(cx - x));
        if (r > 3) {
          const flare = c.createRadialGradient(cx, cy, 0, cx, cy, r);
          flare.addColorStop(0, rgb);
          flare.addColorStop(1, '#000');
          c.fillStyle = flare;
        }
        c.arc(cx, cy, r, 0, tau);
      } else {
        c.moveTo(x, y);
        c.lineTo(a[i + 8]!, a[i + 9]!);
        c.lineTo(a[i + 16]!, a[i + 17]!);
        if (glow) c.lineTo(a[i + 32]!, a[i + 33]!);
      }
      c.fill();
    }
    c.globalCompositeOperation = 'source-over';
  }

  return {
    paint(cam: Camera, opaque: Batch, light: Batch) {
      const w = canvas.width;
      const h = canvas.height;
      c.fillStyle = '#101310';
      c.fillRect(0, 0, w, h);
      c.save();
      const [x, y, r, p] = cam.portal;
      if (p && p < 0.85) {
        c.beginPath();
        c.arc(w / 2 + x! * h, h / 2 - y! * h, r! * h, 0, tau);
        c.strokeStyle = '#ffcf8f';
        c.lineWidth = 3;
        c.stroke();
        c.clip();
        c.fillStyle = '#020312';
        c.fillRect(0, 0, w, h);
        c.globalAlpha = smooth((p - 0.44) / 0.21);
      }
      const sky = skies[cam.stage]!;
      if (sky.naturalWidth) {
        const sw = sky.naturalWidth;
        const sh = sky.naturalHeight;
        const size = Math.max(h, w * sh / sw) * 1.18;
        c.translate(w / 2 - cam.pan * h, h / 2 + cam.tilt * h);
        c.rotate(-cam.roll * 0.5);
        c.drawImage(sky,
          -size * sw / sh / 2, -size / 2, size * sw / sh, size);
      }
      c.restore();
      draw(opaque, cam, false);
      draw(light, cam, true);
    },
    dispose() {
      canvas.width = 1;
    },
  };
}
