import { clamp, randomSource, type Cue, type Flight } from './course.ts';

const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
type Wave = 'triangle' | 'sine' | 'sawtooth';
const chords = [
  [38, 53, 57, 60, 64], [34, 53, 57, 60, 62],
  [41, 53, 57, 60, 67], [36, 52, 55, 60, 62],
  [31, 50, 55, 58, 65], [34, 50, 53, 57, 60],
  [33, 52, 55, 60, 64], [38, 53, 57, 62, 64],
];
const motif = [74, 81, 77, 72, 74, 69, 72, 76, 79, 74];
const eighth = 0.375;

function bus(ctx: BaseAudioContext, out: AudioNode, level: number) {
  const gain = ctx.createGain();
  gain.gain.value = level;
  gain.connect(out);
  return gain;
}

export class Synth {
  readonly ctx: BaseAudioContext;
  readonly score: GainNode;
  readonly fx: GainNode;
  readonly master: GainNode;
  readonly hiss: AudioBuffer;
  private readonly random = randomSource(478);
  private readonly voices = new Set<AudioScheduledSourceNode>();
  private nextTime = 0;
  private tick = 0;
  private engine?: OscillatorNode;
  private thruster?: BiquadFilterNode;
  private rumble?: GainNode;
  private direction?: StereoPannerNode;
  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -13;
    limit.ratio.value = 5;
    limit.knee.value = 8;
    limit.attack.value = 0.003;
    limit.release.value = 0.18;
    limit.connect(ctx.destination);
    this.master = bus(ctx, limit, 0.76);
    this.score = bus(ctx, this.master, 0.64);
    this.fx = bus(ctx, this.master, 0.74);
    const echo = ctx.createDelay(0.8);
    echo.delayTime.value = 1.5 * eighth;
    this.score.connect(echo);
    echo.connect(bus(ctx, this.master, 0.19));
    echo.connect(bus(ctx, echo, 0.23));
    const reverb = ctx.createConvolver();
    const impulse = ctx.createBuffer(2, Math.round(ctx.sampleRate * 1.9), ctx.sampleRate);
    for (let i = 0; i < 2; i++) {
      const samples = impulse.getChannelData(i);
      for (let k = 0; k < samples.length; k++) samples[k] = (this.random() * 2 - 1) * (1 - k / samples.length) ** 3;
    }
    reverb.buffer = impulse;
    this.score.connect(reverb);
    this.fx.connect(bus(ctx, reverb, 0.25));
    reverb.connect(bus(ctx, this.master, 0.2));
    this.hiss = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const hiss = this.hiss.getChannelData(0);
    for (let k = 0; k < hiss.length; k++) hiss[k] = this.random() * 2 - 1;
  }

  volume(music: number, effects: number, mute: boolean, initial = false) {
    if (initial) {
      this.score.gain.value = clamp(music);
      this.fx.gain.value = clamp(effects);
      this.master.gain.value = mute ? 0 : 0.76;
      return;
    }
    const now = this.ctx.currentTime;
    this.score.gain.setTargetAtTime(clamp(music), now, 0.024);
    this.fx.gain.setTargetAtTime(clamp(effects), now, 0.024);
    this.master.gain.setTargetAtTime(mute ? 0 : 0.76, now, 0.012);
  }

  private endAt(node: AudioScheduledSourceNode, at: number) {
    this.voices.add(node);
    node.onended = () => this.voices.delete(node);
    node.stop(at);
  }

  stop() {
    for (const voice of this.voices) voice.stop();
    this.voices.clear();
  }

  private envelope(out: GainNode, at: number, duration: number, gain: number, pan: number, attack: number) {
    const v = this.ctx.createGain();
    v.gain.setValueAtTime(0, at);
    v.gain.linearRampToValueAtTime(gain, at + attack);
    v.gain.exponentialRampToValueAtTime(gain * 0.54, at + duration * 0.37);
    v.gain.exponentialRampToValueAtTime(0.00001, at + duration);
    const stereo = this.ctx.createStereoPanner();
    stereo.pan.value = pan;
    v.connect(stereo);
    stereo.connect(out);
    return v;
  }

  private tone(out: GainNode, at: number, wave: Wave, hz: number, duration: number, gain: number, pan = 0, to = hz, attack = 0.004) {
    const osc = this.ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(hz, at);
    if (to !== hz) osc.frequency.exponentialRampToValueAtTime(to, at + duration * 0.72);
    const env = this.envelope(out, at, duration, gain, pan, attack);
    if (wave === 'sawtooth') {
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 490;
      osc.connect(f).connect(env);
    } else osc.connect(env);
    osc.start(at);
    this.endAt(osc, at + duration + 0.01);
  }

  private noise(out: GainNode, at: number, hz: number, duration: number, gain: number, pan = 0) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.hiss;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = hz;
    f.Q.value = 0.73;
    src.connect(f).connect(this.envelope(out, at, duration, gain, pan, 0.002));
    src.start(at, this.random() * 0.12);
    this.endAt(src, at + duration);
  }

  start() {
    this.stop();
    const ctx = this.ctx;
    this.nextTime = ctx.currentTime;
    this.tick = 0;
    const direction = this.direction = ctx.createStereoPanner();
    direction.connect(this.fx);
    const rumble = this.rumble = bus(ctx, direction, 0);
    const engine = this.engine = ctx.createOscillator();
    engine.type = 'triangle';
    engine.frequency.value = 54;
    engine.connect(rumble);
    const airflow = ctx.createBufferSource();
    airflow.buffer = this.hiss;
    airflow.loop = true;
    const f = this.thruster = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 3.1;
    f.frequency.value = 209;
    airflow.connect(f).connect(bus(ctx, rumble, 4.8));
    for (const source of [engine, airflow]) {
      source.start();
      this.voices.add(source);
    }
  }

  schedule(game: Flight, horizon = this.ctx.currentTime + 0.18) {
    const now = this.ctx.currentTime;
    const activity = Math.min(1, Math.hypot(game.vx, game.vy) * 0.1);
    const boost = game.thrust;
    this.direction?.pan.setTargetAtTime(clamp(game.vx * 0.08, -0.68, 0.68), now, 0.13);
    this.rumble?.gain.setTargetAtTime(0.047 + boost * 0.074 + 0.026 * activity, now, 0.15);
    this.engine?.frequency.setTargetAtTime(51 + boost * 45 + activity * 8, now, 0.13);
    this.thruster?.frequency.setTargetAtTime(230 + boost * 920 + activity * 420, now, 0.12);
    if (this.nextTime < now - 0.02) this.nextTime = now + 0.008;
    while (this.nextTime < horizon) {
      const n = this.tick++;
      const i = n % 8;
      const chord = chords[Math.floor(n / 8) % chords.length]!;
      const bass = frequency(chord[0]!);
      const at = this.nextTime;
      const out = this.score;
      const stage = game.stage;
      if (i === 0) {
        this.tone(out, at, 'sine', bass, 3.65, 0.17, 0, bass * 0.995, 0.33);
        for (let j = 1; j < 5; j++) {
          const hz = frequency(chord[j]!);
          const pan = (j - 2.5) * 0.43;
          this.tone(out, at, 'sawtooth', hz * 0.993, 5.35, 0.041, pan, hz, 0.91);
          this.tone(out, at + 0.06, 'sine', hz * 1.005, 5.22, 0.057, -pan, hz, 1.24);
        }
      }
      if (i === 2 || i === 5 || (stage >= 2 && i === 7)) {
        const hz = frequency(motif[(Math.floor(n / 8) * 2 + (i === 5 ? 1 : 0)) % motif.length]!);
        this.bell(out, at, hz, 0.074, Math.sin(n * 0.4) * 0.38);
      }
      if (stage >= 1 && (i % 2 === 0 || stage === 3)) {
        const key = chord[[1, 3, 2, 4, 1, 2, 4, 3][i]!]!;
        this.tone(out, at, 'triangle', frequency(key + 12), 0.72, 0.071, Math.sin(n * 4.61) * 0.48, frequency(key + 12), 0.04);
      }
      if (stage >= 2 && (i === 0 || i === 4 || (stage === 4 && i === 6))) {
        this.tone(out, at, 'sine', 119, 0.56, 0.22, 0, 39, 0.014);
        this.noise(out, at, 760, 0.29, 0.086);
      }
      this.nextTime += eighth;
    }
  }

  private bell(out: GainNode, at: number, hz: number, level: number, pan: number) {
    this.tone(out, at, 'sine', hz, 1.47, level, pan, hz, 0.012);
    this.tone(out, at, 'sine', hz * 2.002, 0.73, level * 0.44, -pan, hz * 2, 0.009);
    this.tone(out, at, 'sine', hz * 3.007, 0.39, level * 0.12, pan, hz * 3, 0.009);
  }

  cue(event: Cue, pan = 0, index = 0, now = this.ctx.currentTime + 0.006) {
    const fx = this.fx;
    const keys = (notes: number[], delay: number, level: number) => {
      notes.forEach((key, i) => this.bell(fx, now + delay * i, frequency(key), level, pan));
    };
    const sweep = (time: number, from: number, to: number, duration: number, level: number) => {
      this.tone(fx, now + time, 'sine', from, duration, level, pan, to);
    };
    const rush = (delay: number, gain: number) => {
      for (let i = 0; i < 7; i++) {
        this.noise(fx, now + delay + 0.055 * i, 170 + 1800 * Math.sin(i * Math.PI / 6), 0.63, gain, i * 0.24 - 0.72);
      }
      sweep(delay + 0.15, 158, 36, 0.72, 0.26);
    };
    switch (event) {
      case 'unfold':
        this.bell(fx, now, 880, 0.078, -0.22);
        this.tone(fx, now, 'sawtooth', 46, 3.21, 0.25, 0, 187, 1.08);
        this.tone(fx, now, 'sine', 55, 3.23, 0.24, 0, 114, 1.12);
        for (let i = 0; i < 16; i++) {
          const at = now + 0.34 + 2.1 * (1 - (1 - i / 16) ** 1.92);
          this.bell(fx, at, frequency([50, 57, 62, 65, 69, 74, 77, 81][i % 8]! + 12 * Math.floor(i / 8)), 0.042, Math.sin(i * 0.59) * 0.83);
        }
        rush(2.46, 0.16);
        break;
      case 'fold':
        rush(0.23, 0.067);
        sweep(0, 274, 53, 1.39, 0.16);
        keys([81, 77, 74, 69, 62], 0.184, 0.09);
        break;
      case 'hit':
      case 'center': {
        const key = motif[(index + 9) % 10]!;
        keys(event === 'center' ? [key, key + 7, key + 12] : [key], 0.082, 0.107);
        this.noise(fx, now, 1380, 0.57, 0.19, pan);
        sweep(0, 129, 54, 0.56, 0.15);
        break;
      }
      case 'warp': rush(0, 0.108);
        break;
      case 'thrust': sweep(0, 57, 127, 0.67, 0.105);
        break;
      case 'miss': sweep(0, 361, 168, 0.51, 0.11);
        break;
      case 'lock': keys([79, 86], 0.091, 0.048);
        break;
      case 'home':
        rush(0.06, 0.085);
        keys([50, 57, 62, 65, 69, 74, 81, 77, 76, 74], 0.22, 0.124);
        this.tone(fx, now, 'sine', 73.4, 4, 0.19, 0, 73.4, 0.37);
        break;
      case 'pause': keys([77, 72], 0.07, 0.064);
        break;
      case 'resume': keys([72, 77], 0.07, 0.064);
        break;
      case 'spark': keys([74, 81], 0.08, 0.058);
        break;
    }
  }
}
