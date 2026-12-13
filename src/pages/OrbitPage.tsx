import { statSync } from 'node:fs';
import portrait from '../../scripts/orbit/media/coast-portrait.webp';
import coast from '../../scripts/orbit/media/coast.webp';
import { LENGTH } from '../../scripts/orbit/motion.ts';

interface OrbitProps {
  url: string;
  script: string;
  css: string;
}

export default function OrbitPage({ url, script, css }: OrbitProps) {
  const duration = `${Math.floor(LENGTH / 60)}:${String(LENGTH % 60).padStart(2, '0')}`;
  const light = statSync('scripts/orbit/media/irradiance.bin').size;
  const size = (name: string) => ((statSync(`scripts/orbit/media/${name}.glb`).size + light) / 1e6).toFixed(1);
  return (
    <html lang="en">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#09191f" />
        <meta name="color-scheme" content="dark" />
        <meta name="robots" content="noindex,nofollow" />
        <title>Reverse Tide</title>
        <meta name="description" content="At first light in an Alaskan inlet, a humpback whale dives, breaches and passes overhead." />
        <link rel="canonical" href={url} />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="preload" as="image" href={coast} media="(orientation: landscape)" fetchPriority="high" />
        <link rel="preload" as="image" href={portrait} media="(orientation: portrait)" fetchPriority="high" />
        <link rel="stylesheet" href={css} />
        <script type="module" src={script} />
      </head>
      <body>
        <main id="orbit" data-state="loading" aria-label="Reverse Tide" tabIndex={-1} aria-describedby="keys">
          <canvas
            role="img"
            aria-label="A humpback exhales in the dawn light. Its tail slips below the waves. A shadow rises, the whale breaches and lands on its side. Underwater, it passes overhead and its tail lets the light back in."
          />
          <p id="keys" hidden>Space pauses or resumes playback. M toggles sound. F toggles fullscreen when available.</p>
          <div id="curtain">
            <div id="caption">
              <h1>Reverse Tide</h1>
              <p id="notice">
                <time dateTime={`PT${LENGTH}S`}>{duration}</time>
                {' · '}
                <span>Contains motion</span>
                <span>Reduced camera motion</span>
              </p>
              <div id="choices">
                <button type="button" id="start" aria-describedby="notice" hidden>Play with sound</button>
                <button type="button" id="silent" aria-describedby="notice" hidden>Play muted</button>
              </div>
              <p id="progress">
                <span id="status" role="status">Loading the scene</span>
                <span id="download" data-mb={size('archipelago')} data-compact={size('portable')} aria-hidden="true" />
              </p>
            </div>
          </div>
          <div id="controls" role="group" aria-label="Playback controls" hidden>
            <p id="feedback" role="status" />
            <button type="button" id="play" aria-label="Pause" aria-keyshortcuts="Space">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path className="pause-icon" d="M8 5v14M16 5v14" strokeWidth="3" />
                <path className="play-icon" d="m6 4 13 8-13 8Z" fill="currentColor" stroke="none" />
              </svg>
              <span />
            </button>
            <button type="button" id="sound" aria-label="Unmute" aria-keyshortcuts="M">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M11 4 5.5 9H2v6h3.5l5.5 5z" />
                <path className="muted-icon" d="m16 9 6 6m0-6-6 6" />
                <path className="sound-icon" d="M15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14" />
              </svg>
              <span />
            </button>
            <button type="button" id="fullscreen" aria-label="Enter fullscreen" aria-keyshortcuts="F" hidden>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path className="expand-icon" d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5" />
                <path className="shrink-icon" d="M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5" />
              </svg>
            </button>
          </div>
        </main>
        <noscript>Enable JavaScript to play Reverse Tide.</noscript>
      </body>
    </html>
  );
}
