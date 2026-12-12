import soundtrack from './media/tide.mp3';
import { LENGTH } from './motion.ts';

export function flightClock(signal: AbortSignal) {
  let audio: AudioContext | undefined;
  let track: Promise<AudioBuffer> | undefined;
  let buffer: AudioBuffer | undefined;
  let source: { node: AudioBufferSourceNode; gain: AudioParam } | undefined;
  let playing = false;
  let audible = false;
  let offset = 0;

  function time() {
    if (!playing) return offset;
    return Math.min(LENGTH, offset + (source ? source.node.context.currentTime : performance.now() / 1000));
  }

  function sync(seconds: number) {
    if (source) {
      const { node, gain } = source;
      const now = node.context.currentTime;
      gain.setTargetAtTime(0, now, 0.003);
      node.stop(node.context.state === 'running' ? now + 0.024 : now);
      source = undefined;
    }
    offset = seconds;
    if (!playing) return;
    if (audio?.state === 'running' && audible && buffer && seconds < buffer.duration) {
      const node = audio.createBufferSource();
      const level = audio.createGain();
      level.gain.value = 0;
      level.gain.setTargetAtTime(1, audio.currentTime, 0.003);
      node.buffer = buffer;
      node.connect(level);
      level.connect(audio.destination);
      node.onended = () => level.disconnect();
      source = { node, gain: level.gain };
      offset -= audio.currentTime;
      node.start(0, seconds);
    } else offset -= performance.now() / 1000;
  }

  async function load(context: AudioContext) {
    const response = await fetch(soundtrack, { signal });
    if (!response.ok) throw new Error('Score unavailable');
    return context.decodeAudioData(await response.arrayBuffer());
  }

  async function sound(enabled: boolean) {
    audible = enabled;
    if (!enabled) return sync(time());
    try {
      if (!audio) {
        const context = new AudioContext({ sampleRate: 48000 });
        audio = context;
        context.onstatechange = () => {
          if (playing && audible && buffer && (context.state === 'running') !== !!source) sync(time());
        };
      }
      track ??= load(audio);
      [buffer] = await Promise.all([track, audio.resume()]);
      if (!signal.aborted && audible && !source) sync(time());
    } catch {
      track = undefined;
      audible = false;
      throw new Error('Could not start sound');
    }
  }

  function play(running: boolean, seconds = time()) {
    playing = running;
    sync(seconds);
    if (playing && audible && audio && audio.state !== 'running') void audio.resume().catch(() => {});
  }

  signal.addEventListener('abort', () => {
    play(false);
    void audio?.close();
  }, { once: true });

  return { time, play, sound };
}
