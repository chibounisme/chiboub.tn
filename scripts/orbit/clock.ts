import soundtrack from './media/tide.mp3';
import { FPS, LENGTH } from './motion.ts';

export function flightClock(signal: AbortSignal, interrupted: () => void) {
  let audio: AudioContext | undefined;
  let buffer: AudioBuffer | undefined;
  let source: { node: AudioBufferSourceNode; gain: AudioParam } | undefined;
  let position = 0;
  let origin: number | undefined;
  let latency = 0;

  function outputTime(context: AudioContext) {
    const now = context.currentTime;
    const stamp = context.getOutputTimestamp?.();
    if (stamp?.contextTime && stamp.performanceTime && context.state === 'running') {
      const age = (performance.now() - stamp.performanceTime) / 1000;
      const delay = now - stamp.contextTime - age;
      // Some outputs report zero or stale timestamps during a route change.
      if (age >= 0 && age < 0.1 && delay >= 0 && delay < 0.5) latency = delay;
    }
    return now - latency;
  }

  function time() {
    if (origin !== undefined) {
      const now = source && audio ? outputTime(audio) : performance.now() / 1000;
      position = Math.min(LENGTH, Math.max(position, now - origin));
    }
    return position;
  }

  function pause(seconds = time()) {
    origin = undefined;
    position = seconds;
    if (!source) return;
    const { node, gain } = source;
    source = undefined;
    const now = node.context.currentTime;
    gain.setTargetAtTime(0, now, 0.003);
    node.stop(node.context.state === 'running' ? now + 0.024 : now);
  }

  async function load(context: AudioContext, request: AbortSignal) {
    const response = await fetch(soundtrack, { signal: request });
    if (!response.ok) throw new Error('Score unavailable');
    const track = await context.decodeAudioData(await response.arrayBuffer());
    if (track.duration < LENGTH - 1 / FPS) throw new Error('Incomplete score');
    return track;
  }

  async function prepare(request: AbortSignal) {
    if (!audio || audio.state === 'closed') {
      const context = new AudioContext({ sampleRate: 48000 });
      audio = context;
      latency = 0;
      context.onstatechange = () => {
        if (context === audio && context.state !== 'running' && !signal.aborted) interrupted();
      };
    }
    const [, track] = await Promise.all([audio.resume(), buffer ?? load(audio, request)]);
    request.throwIfAborted();
    if (audio.state !== 'running') throw new Error('Sound interrupted');
    buffer = track;
  }

  function play(withSound: boolean) {
    pause();
    if (!withSound) {
      origin = performance.now() / 1000 - position;
      return;
    }
    if (!buffer || audio?.state !== 'running') throw new Error('Sound unavailable');
    const node = audio.createBufferSource();
    const level = audio.createGain();
    level.gain.value = 0;
    level.gain.setTargetAtTime(1, audio.currentTime, 0.003);
    node.buffer = buffer;
    node.connect(level);
    level.connect(audio.destination);
    node.onended = () => level.disconnect();
    const start = audio.currentTime;
    node.start(start, position);
    source = { node, gain: level.gain };
    origin = start - position;
  }

  signal.addEventListener('abort', () => {
    pause();
    if (audio && audio.state !== 'closed') void audio.close();
  }, { once: true });

  return { time, pause, prepare, play };
}
