import { duration } from './camera.ts';

export function score(ctx: BaseAudioContext, start: number) {
  const master = ctx.createGain();
  const mix = ctx.createGain();
  mix.connect(master).connect(ctx.destination);
  const level = master.gain;
  level.setValueAtTime(0, start);
  level.linearRampToValueAtTime(1, start + 0.34);
  level.setValueAtTime(1, start + 21.63);
  level.linearRampToValueAtTime(0, start + duration - 0.08);

  const noise = ctx.createBuffer(2, Math.round(ctx.sampleRate * 3.2), ctx.sampleRate);
  const ir = ctx.createBuffer(2, noise.length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const air = noise.getChannelData(channel);
    const room = ir.getChannelData(channel);
    for (let i = 0; i < air.length; i++) {
      const t = i / ctx.sampleRate;
      air[i] = Math.random() * 2 - 1;
      room[i] = air[i]! * Math.min(1, Math.max(0, (t - 0.023) * 17)) * Math.exp(-t * 2.24);
    }
  }
  const hall = ctx.createConvolver();
  hall.buffer = ir;
  const wet = ctx.createGain();
  wet.gain.value = 1.46;
  hall.connect(wet).connect(mix);
  const instruments = ctx.createGain();
  instruments.connect(mix);
  instruments.connect(hall);
  const delay = ctx.createDelay();
  delay.delayTime.value = 0.5625;
  const echo = ctx.createGain();
  echo.gain.value = 0.24;
  delay.connect(echo);
  echo.connect(instruments);
  echo.connect(delay);
  const keys = ctx.createGain();
  keys.connect(delay);
  keys.connect(instruments);

  function wave(harmonics: number[]) {
    return ctx.createPeriodicWave(new Float32Array(harmonics.length), new Float32Array(harmonics));
  }
  const felt = wave([0, 1, 0.36, 0.09, 0.052, 0.025, 0.006]);
  const strings = wave([0, 1, 0.34, 0.19, 0.094, 0.058, 0.026, 0.015, 0.009]);
  const glass = wave([0, 1, 0.32, 0.14, 0.034, 0.086, 0, 0.027]);
  function voice(note: number, shape: PeriodicWave, pan: number, bus: AudioNode) {
    const tone = ctx.createOscillator();
    tone.setPeriodicWave(shape);
    tone.frequency.value = 440 * 2 ** ((note - 69) / 12);
    const env = ctx.createGain();
    const pos = ctx.createStereoPanner();
    pos.pan.value = pan;
    tone.connect(env).connect(pos).connect(bus);
    return { tone, gain: env.gain };
  }

  function key(time: number, note: number, strength: number, pan: number) {
    const t = start + time;
    const { tone, gain } = voice(note, felt, pan, keys);
    tone.detune.setValueAtTime(7, t);
    tone.detune.exponentialRampToValueAtTime(0.2, t + 0.17);
    gain.setValueAtTime(0, t);
    gain.linearRampToValueAtTime(strength, t + 0.006);
    gain.exponentialRampToValueAtTime(strength * 0.44, t + 0.25);
    gain.exponentialRampToValueAtTime(0.0001, t + 4.39);
    tone.start(t);
    tone.stop(t + 4.4);
    const bell = voice(note + 12.071, glass, -pan, keys);
    bell.gain.setValueAtTime(0, t);
    bell.gain.linearRampToValueAtTime(strength * 0.38, t + 0.008);
    bell.gain.exponentialRampToValueAtTime(strength * 0.08, t + 0.12);
    bell.gain.exponentialRampToValueAtTime(0.0001, t + 2.21);
    bell.tone.start(t);
    bell.tone.stop(t + 2.22);
  }

  const chords = [
    [38, 45, 54, 57, 64], [31, 43, 50, 59, 66], [35, 42, 50, 57, 64], [33, 45, 52, 59, 62],
    [31, 43, 50, 59, 66], [40, 47, 55, 62, 66], [33, 45, 52, 59, 61], [38, 45, 54, 57, 64],
  ];
  chords.forEach((voicing, bar) => {
    const level = [0.52, 0.67, 0.82, 0.88, 1.13, 0.85, 0.68, 0.49][bar]!;
    const swell = bar === 4 ? 0.38 : 1.13;
    voicing.forEach((note, i) => {
      const t = start + 3 * bar + 0.027 * i;
      const volume = level * (i === 0 ? 0.091 : 0.045 - 0.0033 * i);
      for (const side of [-1, 1]) {
        const pan = side * 0.238 * i;
        const { tone, gain } = voice(note, strings, pan, instruments);
        const bend = side * (1.42 + i * 2.1);
        tone.detune.setValueAtTime(-bend, t);
        tone.detune.linearRampToValueAtTime(bend, t + 3.12);
        gain.setValueAtTime(0, t);
        gain.linearRampToValueAtTime(volume, t + swell);
        gain.linearRampToValueAtTime(volume * 0.69, t + 2.89);
        gain.exponentialRampToValueAtTime(0.0001, t + 5.88);
        tone.start(t);
        tone.stop(t + 5.89);
      }
    });
  });

  for (const [at, pitch, volume, pan] of [
    [0.35, 57, 0.12, -0.23], [1.12, 64, 0.106, 0.21], [2.23, 66, 0.083, 0.34],
    [3.46, 59, 0.116, -0.28], [4.11, 62, 0.063, 0.17], [4.88, 69, 0.11, 0.44],
    [6.1, 54, 0.141, -0.41], [6.78, 62, 0.093, -0.11], [7.55, 69, 0.062, 0.26],
    [8.23, 76, 0.107, 0.06], [9.02, 64, 0.084, -0.35], [9.64, 71, 0.065, 0.47],
    [10.13, 76, 0.053, 0.37], [10.54, 81, 0.048, 0.12], [10.87, 83, 0.031, -0.33],
    [11.22, 88, 0.023, -0.45], [12.08, 43, 0.2, -0.08], [12.14, 62, 0.15, -0.42],
    [12.21, 69, 0.132, 0.14], [12.89, 71, 0.12, 0.44], [13.63, 74, 0.108, 0.17],
    [14.7, 81, 0.108, 0.06], [15.12, 55, 0.118, -0.33], [15.8, 66, 0.087, -0.17],
    [16.54, 71, 0.1, 0.43], [17.67, 69, 0.081, 0.24], [18.36, 64, 0.093, -0.18],
    [19.09, 61, 0.094, -0.38], [19.93, 57, 0.087, -0.07], [21.08, 50, 0.139, -0.19],
    [21.14, 57, 0.086, 0.21], [21.29, 66, 0.068, 0.38], [21.84, 74, 0.063, -0.12],
  ] as const) key(at, pitch, volume, pan);

  function breath(from: number, peak: number, end: number, high: number, volume: number) {
    const air = ctx.createBufferSource();
    air.buffer = noise;
    air.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.81;
    filter.frequency.setValueAtTime(75, start + from);
    filter.frequency.exponentialRampToValueAtTime(high, start + peak);
    filter.frequency.exponentialRampToValueAtTime(110, start + end);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, start + from);
    env.gain.linearRampToValueAtTime(volume, start + peak);
    env.gain.exponentialRampToValueAtTime(0.0001, start + end);
    air.connect(filter).connect(env).connect(instruments);
    air.start(start + from);
    air.stop(start + end);
  }
  const bass = voice(43, felt, 0, instruments);
  bass.gain.setValueAtTime(0, start + 11.58);
  bass.gain.linearRampToValueAtTime(0.126, start + 12.18);
  bass.gain.exponentialRampToValueAtTime(0.0001, start + 14.6);
  bass.tone.frequency.setValueAtTime(131, start + 11.58);
  bass.tone.frequency.exponentialRampToValueAtTime(49, start + 12.18);
  bass.tone.start(start + 11.58);
  bass.tone.stop(start + 14.61);

  breath(1.2, 5.71, 8.5, 980, 0.031);
  breath(6.1, 8.24, 9.6, 2800, 0.021);
  breath(8.9, 11.13, 12.51, 269, 0.178);
  breath(10.9, 12.11, 15.9, 2440, 0.069);
  breath(15.2, 17.37, 19.7, 540, 0.035);
  breath(17.7, 20.1, 23.2, 1570, 0.024);
  return mix.gain;
}
