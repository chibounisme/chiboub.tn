import { duration } from './camera.ts';

export const morse = [0, 4, 10, 14, 16, 20] as const;

const rate = 32000;
const tau = 2 * Math.PI;

function instruments(ctx: BaseAudioContext) {
  let seed = 216;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  }
  function sample(seconds: number, render: (time: number, i: number) => number) {
    const buffer = ctx.createBuffer(1, Math.round(seconds * rate), rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = render(i / rate, i);
    return buffer;
  }

  // Two-second loops keep the players' vibrato and tuning differences phase-continuous.
  function section(partials: number[], players: number, spread: number) {
    const wave = new Float32Array(2048);
    for (let i = 0; i < wave.length; i++) {
      let s = 0;
      for (let j = 0; j < partials.length; j++) s += partials[j]! * Math.sin(tau * i * (j + 1) / wave.length);
      wave[i] = s;
    }
    const buffer = ctx.createBuffer(2, rate * 2, rate);
    const l = buffer.getChannelData(0);
    const r = buffer.getChannelData(1);
    for (let j = 0; j < players; j++) {
      const side = j % 2 ? -0.68 : 0.68;
      const pitch = 220 + 0.5 * Math.round((j - players / 2) * spread);
      const vibrato = 4 + 0.5 * (j % 5);
      const origin = noise();
      for (let i = 0; i < l.length; i++) {
        const t = i / rate;
        const bend = 0.03 * Math.sin(tau * vibrato * t + origin) + 0.084 * Math.sin(tau * t * 0.5 + j);
        const y = wave[Math.floor((t * pitch + bend + origin) * 2048) & 2047]! / Math.sqrt(players * 1.8);
        l[i] = l[i]! + y * (1 + side);
        r[i] = r[i]! + y * (1 - side);
      }
    }
    return buffer;
  }
  const strings = section([1, 0.52, 0.34, 0.43, 0.13, 0.22, 0.085, 0.077, 0.042, 0.049, 0.078, 0.02], 9, 1.5);
  const horn = section([0.85, 1, 0.51, 0.3, 0.13, 0.07, 0.044, 0.033], 5, 1.1);
  const choir = section([0.65, 1, 0.33, 0.52, 0.24, 0.064, 0.018, 0, 0, 0.02, 0, 0.063, 0.13], 8, 1.2);
  const bass = sample(1.25, (t) => {
    const p = tau * 220 * t;
    return 1.07 * Math.sin(p) + 0.26 * Math.sin(p * 2) + 0.14 * Math.sin(p * 3);
  });
  const machine = sample(0.96, (t) => {
    const p = tau * 220 * t;
    const modulation = Math.exp(-t * 11) * 3.8;
    const growl = Math.sin(p + modulation * Math.sin(1.501 * p));
    return Math.tanh(1.3 * growl + 0.16 * Math.sin(3 * p)) * Math.exp(-4.6 * t);
  });

  const piano = sample(3.2, (t) => {
    const p = 220 * tau * t;
    const hammer = (0.33 * Math.sin(p * 4.02) + 0.11 * Math.sin(p * 7.09) + 0.055 * noise()) * Math.exp(-t * 36);
    return hammer + (0.5 * Math.sin(p) + 0.38 * Math.sin(p * 1.0021) + 0.12 * Math.sin(p * 0.9975)) * Math.exp(-t * 1.49) +
      (0.42 * Math.sin(2.0009 * p) + 0.2 * Math.sin(p * 3.005)) * Math.exp(-t * 4.74);
  });
  let prev = 0;
  const pluck = sample(1.95, (t) => {
    const p = tau * 220 * t;
    prev = prev * 0.81 + noise() * 0.19;
    const pick = prev * Math.exp(-t * 92);
    const string = 0.7 * Math.sin(p + 0.17) + 0.46 * Math.sin(p * 0.9964) + 0.47 * Math.sin(2.004 * p);
    return (string + 0.7 * Math.sin(p * 3.003) * Math.exp(-12 * t)) * Math.exp(-4.3 * t) + pick +
      Math.exp(-75 * t) * Math.sin(p * 6.31) * 0.28;
  });
  const drum = sample(2.1, (t) => {
    const pitch = tau * (49 * t - 1.72 * Math.exp(-t * 23) - 0.18 * Math.exp(-t * 185));
    const skin = 0.3 * Math.sin(1.53 * pitch) + 0.24 * Math.sin(2.17 * pitch) + 0.15 * Math.sin(pitch * 2.89);
    prev += 0.21 * (noise() - prev);
    return Math.tanh(1.6 * Math.sin(pitch) * Math.exp(-t * 4.3) + skin * Math.exp(-t * 7.5) +
      prev * Math.exp(-t * 26) + 0.45 * noise() * Math.exp(-t * 175));
  });
  const snap = sample(0.69, (t) => {
    const rim = Math.sin(tau * (172 * t - 0.41 * Math.exp(-64 * t)));
    prev += 0.46 * (noise() - prev);
    return 0.71 * rim * Math.exp(-26 * t) + (0.57 * noise() + 0.79 * prev) * Math.exp(-10.7 * t);
  });
  const hat = sample(0.56, (t) => {
    const z = noise();
    const high = z - prev;
    prev = z;
    return (high * 0.53 + 0.34 * Math.sin(7431 * tau * t)) * Math.exp(-19 * t);
  });
  const wood = sample(0.4, (t) => (Math.sin(tau * 656 * t) + 0.44 * Math.sin(tau * 1030 * t) +
    noise() * Math.exp(-90 * t)) * Math.exp(-52 * t));
  const scrape = sample(0.8, (t) => {
    const p = tau * (460 * t - 180 * t * t);
    prev += 0.32 * (noise() - prev);
    return (0.49 * Math.sin(p + 2.9 * Math.sin(3.66 * p)) + prev) * Math.exp(-4.8 * t);
  });
  const crash = sample(2.32, (t) => {
    prev += 0.68 * (noise() - prev);
    return (noise() - prev + 0.35 * Math.sin(tau * 2914 * t + 5 * Math.sin(12637 * t))) * Math.exp(-t * 2.91);
  });
  const wind = sample(2.7, () => {
    prev += 0.17 * (noise() - prev);
    return prev;
  });
  return { sample, strings, horn, choir, bass, piano, pluck, drum, snap, hat, wood, wind, noise, machine, scrape, crash };
}

const chords: Record<string, number[]> = {
  h: [38, 45, 54, 57, 63], d: [38, 45, 53, 60, 64], b: [34, 41, 53, 57, 62], c: [36, 43, 52, 55, 62],
  f: [29, 41, 53, 57, 60], g: [31, 43, 50, 58, 65], a: [33, 45, 52, 60, 64],
  A: [33, 45, 52, 61, 64], D: [38, 45, 54, 57, 64], G: [31, 43, 50, 59, 62],
  B: [35, 42, 50, 57, 66], s: [36, 43, 55, 62, 65],
};

// Each phrase spans two bars. The melody pairs eighth-note positions with MIDI pitches.
const phrases: [string, number, number[]][] = [
  ['dd', 0.33, [1, 62, 4, 69, 7, 72, 11, 64, 14, 62]],
  ['bs', 0.49, [1, 65, 5, 69, 8, 67, 12, 62, 14, 60]],
  ['gA', 0.7, [1, 74, 5, 69, 7, 70, 10, 73, 12, 76, 13, 81, 14, 85]],
  ['dc', 0.78, [0, 74, 3, 81, 7, 76, 10, 79, 14, 72]],

  ['bc', 0.91, [0, 62, 3, 69, 6, 72, 9, 67, 12, 64, 15, 60]],
  ['df', 0.83, [0, 65, 5, 69, 8, 72, 11, 76, 14, 77]],
  ['gb', 0.99, [0, 74, 3, 70, 6, 67, 8, 69, 12, 65, 14, 62]],
  ['sA', 0.86, [0, 67, 5, 72, 7, 74, 9, 73, 13, 69]],

  ['dd', 1, [0, 50, 3, 57, 6, 60, 9, 52, 11, 53, 14, 50]],
  ['bc', 0.9, [0, 58, 5, 62, 7, 65, 9, 64, 12, 67, 14, 60]],
  ['df', 1, [0, 62, 3, 69, 6, 72, 10, 76, 12, 77, 15, 72]],
  ['gA', 0.91, [0, 70, 3, 67, 5, 65, 7, 62, 9, 61, 11, 64, 13, 69]],

  ['da', 0.43, [0, 74, 2, 69, 4, 65, 7, 64, 10, 60, 11, 64, 14, 69]],
  ['bf', 0.56, [0, 70, 3, 65, 4, 62, 7, 69, 10, 60, 13, 69, 14, 72]],
  ['gA', 0.63, [0, 67, 2, 62, 4, 70, 6, 74, 8, 73, 10, 76, 12, 81, 14, 85]],

  ['bc', 0.92, [0, 74, 3, 69, 5, 72, 9, 79, 12, 76, 14, 72]],
  ['fa', 0.97, [0, 77, 6, 76, 8, 72, 12, 69, 15, 64]],
  ['db', 0.95, [0, 65, 3, 69, 6, 72, 9, 74, 13, 77]],
  ['gA', 1.04, [0, 79, 5, 77, 7, 74, 10, 73, 12, 69]],

  ['da', 0.44, [0, 62, 3, 69, 6, 72, 12, 64, 14, 60]],
  ['bg', 0.56, [0, 65, 4, 70, 7, 74, 10, 67, 13, 62]],
  ['cA', 0.74, [0, 64, 3, 67, 5, 72, 8, 73, 12, 76, 14, 81]],

  ['dd', 0.99, [0, 62, 3, 69, 6, 72, 8, 64, 11, 65, 12, 64, 14, 62]],
  ['bc', 0.94, [0, 58, 3, 62, 7, 65, 9, 67, 12, 72, 15, 67]],
  ['df', 1.06, [0, 62, 3, 69, 6, 74, 8, 77, 12, 76, 14, 72]],
  ['gA', 0.93, [0, 70, 3, 67, 6, 65, 8, 64, 11, 61, 13, 57]],

  ['hg', 0.45, [0, 62, 2, 63, 3, 66, 6, 67, 8, 70, 12, 67, 14, 63]],
  ['ba', 0.55, [0, 62, 3, 65, 7, 69, 8, 72, 13, 64, 15, 60]],
  ['gd', 0.66, [0, 62, 4, 67, 6, 70, 9, 69, 12, 65, 14, 64]],
  ['bA', 0.88, [0, 62, 4, 65, 6, 69, 9, 73, 12, 76, 14, 81]],

  ['DA', 1.13, [0, 74, 3, 81, 6, 85, 10, 76, 13, 73]],
  ['BG', 1.04, [0, 74, 6, 78, 9, 79, 13, 74, 15, 71]],
  ['DA', 1.17, [0, 69, 3, 74, 6, 78, 8, 81, 12, 85]],
  ['DD', 1.09, [0, 86, 6, 81, 10, 78, 13, 74]],
  ['GA', 0.61, [0, 62, 3, 69, 6, 71, 10, 64, 14, 61]],
  ['DD', 0.38, [0, 62, 1, 69, 2, 76, 5, 74]],
];

export function score(ctx: BaseAudioContext, start: number, length = duration) {
  const { sample, strings, horn, choir, bass, piano, pluck, drum, snap, hat, wood, wind, noise, machine, scrape, crash } = instruments(ctx);
  const mix = ctx.createGain();
  const master = ctx.createGain();
  const output = ctx.createGain();
  mix.connect(master).connect(output).connect(ctx.destination);
  master.gain.setValueAtTime(0, start);
  master.gain.linearRampToValueAtTime(1, start + 0.29);
  master.gain.setValueAtTime(1, start + length - Math.min(2.6, length * 0.23));
  master.gain.linearRampToValueAtTime(0, start + length - 0.07);

  const notes: { buffer: AudioBuffer; at: number; pitch: number; amp: number; len: number; pan: number; attack: number; tail: number }[] = [];
  function play(buffer: AudioBuffer, at: number, key: number, amp: number, len: number, pan = 0, attack = 0.002, tail = 0.08) {
    if (at >= length) return;
    const pitch = 2 ** ((key - 57) / 12);
    notes.push({ buffer, at, pitch, amp, len, pan, attack, tail });
  }

  phrases.forEach(([pair, dynamics, melody], i) => {
    const at = i * 4;
    if (at >= length) return;
    const first = i < 4;
    const agents = i >= 4 && i < 8;
    const march = i >= 8 && i < 12;
    const chess = i >= 12 && i < 15;
    const glass = i >= 15 && i < 19;
    const radio = i >= 19 && i < 22;
    const electric = i >= 22 && i < 26;
    const dawn = i >= 26 && i < 30;
    const peak = i >= 30 && i <= 33;
    const strong = agents || march || glass || electric || peak;
    const swell = chess || radio ? 0.4 : 1;
    const volume = dynamics * swell * (electric ? 0.68 : 1);
    const impulse = [3, 4, 8, 15, 22, 30, 33].includes(i);
    const pickup = [2, 3, 7, 14, 21, 29, 32].includes(i);

    for (let j = 0; j < 2; j++) {
      const bar = at + 2 * j;
      const shape = chords[pair[j]!]!;
      const root = shape[0]!;
      const hard = impulse && !j;
      if (strong && i !== 33) {
        const pedals = march ? [0, 0.375, 0.75, 1.25, 1.625] : [0, 0.75, 1.5];
        for (const tick of pedals) play(machine, bar + tick, root + 12, (march || electric ? 0.084 : 0.037) * dynamics, 0.17, 0, 0.006);
      }
      play(bass, bar, root, (strong ? 0.12 : 0.077) * dynamics, 1.93, 0, hard ? 0.035 : 0.18, 0.34);
      shape.forEach((pitch, k) => {
        if (k === 0) return;
        const early = hard ? 0.054 : 0.46;
        play(strings, bar + k * 0.009, pitch, volume * (0.047 - k * 0.005), 1.99, (k % 2 ? -1 : 1) * 0.25, early, 0.72);
        if ((dawn || peak || first || glass) && k > 1) play(choir, bar + 0.17, pitch, dynamics * 0.019, 1.81, 0, 0.72, 0.96);
      });
      if (strong || hard) play(horn, bar, root + 12, 0.057 * dynamics, hard ? 1.47 : 0.81, -0.22, 0.042, 0.27);
      if (dawn || radio || chess || first || i >= 34) {
        play(piano, bar + 0.03, root + 12, 0.094 * dynamics, 2.16, -0.33);
        play(pluck, bar + 0.76, shape[1]! + 12, 0.062 * dynamics, 1, -0.49);
      }
      if (strong || chess || i === 29) {
        const line = glass ? [1, 2, 3, 4, 3, 2] : [1, 3, 2, 4, 3, 2, 1, 3];
        for (const [pos, degree] of line.entries()) {
          const beat = bar + pos * 2 / line.length + noise() * 0.007;
          const pitch = shape[degree]! + (electric || chess || glass ? 12 : 0);
          const note = pos % 3 === 0 ? 0.077 : 0.042;
          const pan = 0.56 * Math.sin(pos * 2.4 + j);
          if (electric || chess) {
            play(electric ? machine : pluck, beat, pitch, dynamics * note, 0.24, pan);
            if (electric) play(pluck, beat + 0.126, pitch + 12, 0.026, 0.12, -pan);
          } else {
            play(strings, beat, pitch, dynamics * note, glass ? 0.16 : 0.092, pan, 0.025, 0.11);
            if (march) play(horn, beat + 0.128, pitch - 12, 0.047 * dynamics, 0.076, -pan, 0.013, 0.063);
          }
          if (march || electric || peak) play(bass, beat, root + 12, dynamics * note, 0.085, 0, 0.009);
        }
      }
    }

    for (let k = 0; k < melody.length; k += 2) {
      const tick = melody[k]!;
      const note = melody[k + 1]!;
      const time = at + tick * 0.25;
      const len = ((melody[k + 2] ?? 16) - tick) * 0.25;
      const pan = Math.sin((i + k) * 1.52) * 0.39;
      const level = (0.68 + 0.39 * dynamics) * (1 + noise() * 0.073);
      if (strong && i !== 33) {
        play(horn, time, note - (note > 60 ? 12 : 0), (electric ? 0.043 : 0.069) * level, len * 0.92, 0.14, 0.073, 0.25);
        play(strings, time + 0.02, note, (glass ? 0.051 : 0.037) * level, len * 0.92, -0.18, 0.11, 0.25);
      }
      if (dawn || peak) play(choir, time + 0.018, note - (peak ? 12 : 0), 0.049 * level, len, 0, 0.15, 0.35);
      if (dawn && len >= 0.7) play(pluck, time - 0.075, note - 1, 0.043 * level, 0.06, -pan, 0.002, 0.075);
      const chosen = chess || dawn || radio ? pluck : piano;
      play(chosen, time, note, (strong ? 0.064 : 0.118) * level, len + 0.56, pan);
      if (chess || radio || electric || first || dawn) {
        play(chosen, time + 0.376, note, 0.034 * level, len + 0.13, -pan * 2);
        if (radio) play(chosen, time + 0.758, note + 12, 0.028, 0.41, pan);
      }
    }

    if (strong && i !== 33) {
      let beats = [0, 3, 8, 11];
      if (agents) beats = [0, 3, 6.5, 8, 10, 11.5, 15];
      if (march) beats = [0, 1.5, 3, 5, 6.5, 8, 11, 12.5, 14];
      if (electric) beats = [0, 2, 4, 6, 8, 10, 12, 14];
      if (peak) beats = [0, 3, 6, 7, 8, 10.5, 11, 12, 14];
      for (const tick of beats) {
        const main = tick % 8 === 0;
        const beat = at + tick * 0.25;
        play(drum, beat, main ? 57 : 64 + noise() * 2.5, (main ? 0.28 : 0.156) * dynamics, 1.09, main ? 0 : 0.21);
        if (peak || march) play(drum, beat + 0.024, 74 + noise(), 0.116, 0.45, -0.47);
        if (electric) play(snap, beat + 0.125, 61, 0.067, 0.093, 0.47);
      }
      for (const tick of [4, 12]) {
        const time = at + tick * 0.25;
        if (agents || electric) play(snap, time + 0.008, 58, 0.205 * dynamics, 0.49, -0.14);
        if (march) play(scrape, time, 48, 0.081, 0.29, -0.29);
        play(drum, time, 73, 0.114 * dynamics, 0.46, 0.24);
      }
      if (electric || agents) {
        for (let tick = 1; tick < 16; tick += 2) {
          const beat = at + tick * 0.25 + 0.018;
          play(hat, beat, 55 + noise(), (tick % 4 === 1 ? 0.041 : 0.066) * dynamics, 0.15, 0.47 * noise());
          if (tick % 6 === 3) play(hat, beat + 0.124, 55 + noise(), 0.039, 0.07, -0.4);
        }
      }
    }
    if (i === 2) {
      for (const t of [0, 0.24, 1.38, 1.59, 2.39, 2.6]) play(drum, at + t, 53, 0.104, 0.58);
    }
    if (radio) {
      // The radio taps spell M C in Morse.
      for (const beat of morse) {
        const short = beat === 14 || beat === 20;
        play(bass, at + beat * 0.125, 69, 0.038, short ? 0.125 : 0.375, 0.68, 0.014, 0.017);
      }
    }
    if (impulse) play(crash, at + 0.018, 51, 0.104, 2.53, 0.17);
    if (i === 7 || i === 21 || i === 25) {
      for (let k = 0; k < 4; k++) play(scrape, at + 3 + 0.1875 * k, 56 - 5 * k, 0.082, 0.116, 0.22 * k - 0.31);
    }
    if (chess) {
      for (const beat of [0, 1.5, 3, 4, 6.5, 8, 11, 12, 14]) {
        play(wood, at + beat * 0.25, beat % 4 ? 57 : 49, 0.11, 0.4, Math.cos(beat * 0.8) * 0.7);
      }
    }
    if (i > 0 && i < 34) {
      play(drum, at, 50, (impulse ? 0.31 : 0.148) * dynamics, 2.2);
      play(wind, at - 0.43, 55, impulse ? 0.074 : 0.043, 0.44, 0.41, 0.42, 0.63);
    }
    if (pickup) {
      play(wind, at + 2.02, 52, 0.115, 2.03, -0.24, 1.96, 0.63);
      for (let k = 0; k < 7; k++) {
        play(drum, at + 3.006 + k / 8, 70 + k, 0.017 + k * 0.018, 0.18, k / 5 - 0.6);
      }
    }
  });

  const hall = ctx.createConvolver();
  const ir = ctx.createBuffer(2, Math.round(ctx.sampleRate * 2.35), ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = ir.getChannelData(channel);
    let wall = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / ctx.sampleRate;
      wall += 0.34 * (noise() - wall);
      data[i] = wall * Math.min(1, Math.max(0, (t - 0.024) * 32)) * Math.exp(-t * 2);
    }
  }
  hall.buffer = ir;
  const reflection = ctx.createGain();
  reflection.gain.value = 0.83;
  const room = ctx.createBiquadFilter();
  room.type = 'highpass';
  room.frequency.value = 185;
  mix.connect(room).connect(hall).connect(reflection).connect(master);

  if (length > 14.7) {
    let skin = 0;
    let crackle = 0;
    const paper = sample(0.38, (t) => {
      const grain = noise();
      crackle = crackle * 0.972 + (grain > 0.998 ? 1 : 0);
      skin += 0.42 * (grain - skin);
      const fold = Math.sin(12 * t + 0.6 * Math.sin(43 * t));
      return (grain - skin) * (0.19 + crackle) * fold * fold;
    });
    play(paper, 14.72, 49, 0.19, 0.47, -0.22);
    play(paper, 15.22, 59, 0.22, 0.28, 0.43);
    play(paper, 134.66, 57, 0.17, 0.29, 0.26);
    play(paper, 134.98, 46, 0.15, 0.49, -0.13);

    // Air arrives from the leading wing and drops in pitch as the bird passes.
    const passes = [[16, -0.72, 0.34], [48, -0.84, 0.42], [76, 0.74, 0.29], [104, -0.66, 0.38], [132, 0.81, 0.26]] as const;
    for (const [t, side, span] of passes) {
      const shift = 12 * Math.log2(0.34 / span);
      play(wind, t - span, 49 + shift, 0.16, span - 0.05, -side, span - 0.05, 0.26);
      play(wind, t - span * 0.3, 38 + shift, 0.22, span * 0.5, side, span * 0.45, span * 1.35);
      play(paper, t - 0.09, 61 + shift, 0.13, 0.19, side * 0.43);
    }
    for (const [t, side] of [[52, -0.65], [56, 0.63]] as const) {
      play(wind, t - 0.15, 32, 0.093, 0.12, side, 0.1, 0.04);
      play(wood, t + 0.017, 41 + side * 4, 0.081, 0.21, side);
    }

    let phase = 0;
    let frequency = 0;
    let bubble = 0;
    const water = sample(1.86, () => {
      const v = noise();
      if (v > 0.998) {
        frequency = 0.21 + 0.15 * noise();
        bubble = 0.28 + 0.16 * noise();
        phase = 0;
      }
      phase += frequency;
      frequency *= 1.00063;
      bubble *= 0.991;
      return v * 0.112 + bubble * Math.sin(phase);
    });
    play(water, 108.06, 55, 0.146, 0.87, 0.61, 0.62, 1.06);
    play(water, 109.51, 50, 0.128, 1.05, -0.32, 0.88, 1.31);
    play(wind, 108.18, 36, 0.081, 1.23, 0.14, 1.05, 2.22);
  }

  // Schedule the next bar before the current one ends. Offline rendering has no event loop.
  const bar = 2;
  const overlap = rate / 100;
  const offline = 'startRendering' in ctx;
  function schedule(from: number) {
    if (from >= length || ctx.state === 'closed') return;
    const count = Math.min(bar * rate + overlap, Math.round((length - from) * rate));
    const chunk = ctx.createBuffer(2, count, rate);
    const left = chunk.getChannelData(0);
    const right = chunk.getChannelData(1);
    for (const { buffer, at, pitch, amp, len, pan, attack, tail } of notes) {
      const begin = Math.round((at - from) * rate);
      const loop = buffer.numberOfChannels === 2;
      const size = Math.min((len + tail) * rate, loop ? Infinity : (buffer.length - 1) / pitch);
      const end = Math.min(count, Math.floor(begin + size));
      if (end <= 0 || begin >= count) continue;
      const l = buffer.getChannelData(0);
      const r = loop ? buffer.getChannelData(1) : l;
      const offset = loop ? Math.floor(((at * 0.617 + pitch) % 1) * l.length) : 0;
      const vl = amp * Math.sqrt(1 - pan);
      const vr = amp * Math.sqrt(1 + pan);
      for (let i = Math.max(0, begin); i < end; i++) {
        const n = i - begin;
        const t = n / rate;
        const fade = Math.min(1, (size - n) / (tail * rate));
        const gain = Math.min(t / attack, 1) * fade * fade;
        const p = n * pitch + offset;
        const j = Math.floor(p) % l.length;
        const k = j + 1 === l.length ? 0 : j + 1;
        const f = p - Math.floor(p);
        left[i] = left[i]! + vl * gain * (l[j]! * (1 - f) + l[k]! * f);
        right[i] = right[i]! + vr * gain * (r[j]! * (1 - f) + r[k]! * f);
      }
    }
    // Crossfade matching samples across resampler boundaries.
    for (let j = 0; j < count; j++) {
      const weight = Math.min(1, j / overlap, (bar * rate + overlap - j) / overlap);
      left[j] = 0.82 * weight * Math.tanh(left[j]!);
      right[j] = 0.82 * weight * Math.tanh(right[j]!);
    }
    const source = ctx.createBufferSource();
    source.buffer = chunk;
    source.connect(mix);
    if (!offline && from + 2 * bar < length) source.onended = () => schedule(from + 2 * bar);
    const when = Math.max(start + from, ctx.currentTime);
    source.start(when, when - (start + from));
  }
  const ahead = offline ? length : Math.min(length, bar * 2);
  for (let t = 0; t < ahead; t += bar) schedule(t);
  return output.gain;
}
