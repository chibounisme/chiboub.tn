import soundtrack from './media/tide.mp3';

export function flightClock(signal: AbortSignal) {
  let audio: AudioContext | undefined;
  let track: Promise<AudioBuffer> | undefined;
  let buffer: AudioBuffer | undefined;
  let source: AudioBufferSourceNode | undefined;
  let playing = false;
  let audible = false;
  let offset = 0;

  function time() {
    if (!playing) return offset;
    return offset + (source ? source.context.currentTime : performance.now() / 1000);
  }

  function sync(seconds: number) {
    source?.stop();
    source?.disconnect();
    source = undefined;
    offset = seconds;
    if (!playing) return;
    if (audio?.state === 'running' && audible && buffer && seconds < buffer.duration) {
      source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(audio.destination);
      offset -= audio.currentTime;
      source.start(0, seconds);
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
        const context = new AudioContext();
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
