export const domain = 'CHIBOUB.TN';
export const route = [
  ['Sup’Com', 'Tunis uplink'],
  ['Expensya', 'Dust rings'],
  ['CoaChess', 'Knight’s arc'],
  ['Medius', 'Agent formation'],
  ['Chiboub.tn', 'Event horizon'],
];
export const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function smooth(t: number) {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
}

export function seedOf(text: string) {
  let seed = 2166136261;
  for (const c of text) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
  return seed >>> 0;
}

export function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export const radius = 1.62;
export const width = 4.7;
export const height = 2.9;
export const step = 1 / 120;
export type Cue = 'unfold' | 'fold' | 'lock' | 'hit' | 'center' | 'miss' | 'warp' |
  'thrust' | 'pause' | 'resume' | 'home' | 'spark';

export class Flight {
  readonly endless: boolean;
  readonly cue: (event: Cue) => void;
  private readonly random: () => number;
  private remainder = 0;
  time = 0;
  distance = 0;
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  horizontal = 0;
  vertical = 0;
  aimX = 0;
  aimY = 0;
  pointer = false;
  boosting = false;
  thrust = 0;
  count = 0;
  missed = 0;
  score = 0;
  chain = 0;
  perfect = 0;
  accuracy = 0;
  gateX = 0;
  gateY = 0;
  gap = 39;
  z = this.gap;
  lastX = 0;
  lastY = 0;
  lastZ = 0;
  lastHit = -100;
  lastWarp = -100;
  locked = true;
  points = 0;

  constructor(seed: number, endless = false, cue: (event: Cue) => void = () => {}) {
    this.endless = endless;
    this.cue = cue;
    this.random = randomSource(seed);
  }

  get stage() { return Math.floor(this.count / 2) % route.length; }
  get home() { return this.count === domain.length && !this.endless; }
  get phase() { return (this.count % 2 + 1 - this.z / this.gap) * 0.5; }
  get speed() { return (9 + Math.min(6, this.count * 0.36)) * (1 + 0.78 * this.thrust); }
  get error() { return Math.hypot(this.gateX - this.x, this.gateY - this.y); }
  get since() { return this.time - this.lastHit; }
  get warp() { return 1 - smooth((this.time - this.lastWarp) / 1.3); }

  aim(x: number, y: number) {
    this.pointer = true;
    this.aimX = clamp(x, -width, width);
    this.aimY = clamp(y, -height, height);
  }

  release() {
    this.vertical = this.horizontal = 0;
    this.boosting = this.pointer = false;
  }

  advance(seconds: number) {
    this.remainder += clamp(seconds, 0, 0.12);
    while (this.remainder >= step - 1e-10) {
      this.tick();
      this.remainder -= step;
    }
  }

  private tick() {
    this.time += step;
    if (this.home) return;
    const wasFast = this.thrust > 0.1;
    this.thrust += (Number(this.boosting) - this.thrust) * step * 5;
    if (!wasFast && this.thrust > 0.1) this.cue('thrust');
    const gain = 7.2 + 2 * this.thrust;
    const dx = this.pointer ? clamp((this.aimX - this.x) * 1.2, -1, 1) : this.horizontal;
    const dy = this.pointer ? clamp((this.aimY - this.y) * 1.2, -1, 1) : this.vertical;
    this.vx += (dx * gain - this.vx) * step * 16;
    this.vy += (dy * gain - this.vy) * step * 16;
    this.x = clamp(this.x + this.vx * step, -width, width);
    this.y = clamp(this.y + this.vy * step, -height, height);
    const travel = this.speed * step;
    this.distance += travel;
    this.z -= travel;
    if (!this.locked && this.error < radius * 0.84) {
      this.locked = true;
      this.cue('lock');
    } else if (this.error > radius) this.locked = false;
    if (this.z > 0) return;
    this.lastX = this.gateX;
    this.lastY = this.gateY;
    this.lastZ = this.distance + this.z;
    this.lastHit = this.time;
    const error = this.error;
    this.accuracy = clamp(1 - error / radius);
    if (error <= radius) {
      this.count++;
      this.chain++;
      const centered = this.accuracy > 0.74;
      if (centered) this.perfect++;
      this.points = 100 + Math.round(this.accuracy * 100) + 10 * Math.min(this.chain, 10);
      this.score += this.points;
      this.cue(centered ? 'center' : 'hit');
      if (this.count % 2 === 0) {
        this.lastWarp = this.time;
        this.cue(this.home ? 'home' : 'warp');
      }
      if (this.home) {
        this.release();
        return;
      }
      const side = this.count % 2 === 0 ? -1 : 1;
      this.gateX = side * (1.7 + this.random() * 2.1);
      this.gateY = Math.sin(this.count * 2.19) * 1.95 + this.random() * 0.6 - 0.3;
      this.gap = 54;
    } else {
      this.missed++;
      this.chain = this.points = 0;
      this.gap = 36;
      this.cue('miss');
    }
    this.z += this.gap;
    this.locked = false;
  }
}
