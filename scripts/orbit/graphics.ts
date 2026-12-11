import { clamp, type Flight } from './course.ts';
import { renderer } from './renderer.ts';
import { software } from './software.ts';
import { World } from './world.ts';

export class Graphics {
  readonly world: World;
  readonly hud: CanvasRenderingContext2D;
  width = 0;
  height = 0;
  private screen = document.createElement('canvas');
  private display: ReturnType<typeof renderer>;
  private software = false;
  private scale = 1;
  private samples = 0;
  private seconds = 0;

  constructor(overlay: HTMLCanvasElement, seed: number, onLoss: () => void) {
    this.world = new World(seed);
    this.hud = overlay.getContext('2d')!;
    this.screen.setAttribute('aria-hidden', 'true');
    overlay.before(this.screen);
    this.fit();
    const gl = this.screen.getContext('webgl', { alpha: false, antialias: true, depth: true, stencil: false });
    if (gl) {
      try {
        // Red stores coastline coverage and green stores city lights from Natural Earth.
        const earth = new Image();
        earth.src = new URL('./earth.png', import.meta.url).href;
        this.display = renderer(gl, seed, earth);
        this.screen.addEventListener('webglcontextlost', () => {
          if (!this.screen.isConnected || this.software) return;
          this.display = this.fallback();
          onLoss();
        }, { once: true });
        return;
      } catch {
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    }
    this.display = this.fallback();
  }

  private fallback() {
    const skies = Array.from({ length: 6 }, (_, i) => {
      const sky = new Image();
      sky.src = new URL(`./sky-${i}.webp`, import.meta.url).href;
      return sky;
    });
    this.software = true;
    const fresh = document.createElement('canvas');
    fresh.setAttribute('aria-hidden', 'true');
    this.screen.replaceWith(fresh);
    this.screen = fresh;
    this.resize();
    return software(fresh, skies);
  }

  private resize() {
    const maxPixels = this.software ? 490000 : 1780000;
    const ratio = Math.min(devicePixelRatio || 1, Math.sqrt(maxPixels / (this.width * this.height)));
    this.screen.width = Math.max(1, Math.round(this.width * ratio * this.scale));
    this.screen.height = Math.max(1, Math.round(this.height * ratio * this.scale));
    this.world.cam.low = this.scale < 0.8 || this.software;
  }

  fit() {
    const { canvas } = this.hud;
    this.width = Math.max(1, canvas.clientWidth);
    this.height = Math.max(1, canvas.clientHeight);
    const ratio = Math.min(2, devicePixelRatio || 1, Math.sqrt(2800000 / (this.width * this.height)));
    canvas.width = Math.round(this.width * ratio);
    canvas.height = Math.round(this.height * ratio);
    this.hud.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.resize();
  }

  paint(game: Flight, launch: number, dt: number) {
    const { world } = this;
    if (dt > 0 && !this.software) {
      this.seconds += dt;
      this.samples++;
      if (this.seconds >= 1.45) {
        const fps = this.samples / this.seconds;
        let next = this.scale;
        if (fps < 48) next *= 0.81;
        if (fps > 58) next *= 1.08;
        next = clamp(next, 0.48, 1);
        if (Math.abs(next - this.scale) > 0.01) {
          this.scale = next;
          this.resize();
        }
        this.seconds = this.samples = 0;
      }
    }
    if (launch >= 1 && !world.cam.reduced) {
      world.cam.update(game, this.width / this.height, launch);
      world.opaque.length = world.light.length = 0;
    } else world.build(game, this.width / this.height, launch);
    this.display.paint(world.cam, world.opaque, world.light);
  }

  dispose() {
    this.display.dispose();
    this.screen.remove();
    this.screen.width = 1;
    this.hud.canvas.width = 1;
  }
}
