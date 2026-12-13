import { LENGTH } from '../../scripts/orbit/motion.ts';

interface OrbitProps {
  url: string;
  script: string;
  css: string;
}

export default function OrbitPage({ url, script, css }: OrbitProps) {
  return (
    <html lang="en">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#030712" />
        <meta name="color-scheme" content="dark" />
        <meta name="robots" content="noindex,nofollow" />
        <title>Reverse Tide</title>
        <meta name="description" content="Glide over the sea at dawn, fly through island towers and dive alongside a humpback whale." />
        <link rel="canonical" href={url} />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="stylesheet" href={css} />
        <script type="module" src={script} />
      </head>
      <body>
        <main id="orbit" data-state="loading" aria-label="Reverse Tide">
          <canvas
            role="img"
            aria-label="A flight over the sea at dawn, through cliffs and underwater with a humpback whale. Drag to look around. Space pauses or resumes. M toggles sound. Tap to replay after the flight ends."
          />
          <div id="curtain">
            <div id="caption">
              <h1>Reverse Tide</h1>
              <p id="notice">{`0:${LENGTH} · Contains motion and lightning`}</p>
              <div id="choices">
                <p id="status" role="status">Loading the scene</p>
                <span id="download" aria-hidden="true" />
                <button type="button" id="start" aria-describedby="notice" hidden>Play with sound</button>
                <button type="button" id="silent" aria-describedby="notice" hidden>Play muted</button>
              </div>
            </div>
          </div>
          <div id="controls" role="group" aria-label="Flight controls" hidden>
            <button type="button" id="play" aria-label="Pause" aria-keyshortcuts="Space">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path className="pause-icon" d="M8 5v14M16 5v14" strokeWidth="3" />
                <path className="play-icon" d="m6 4 13 8-13 8Z" fill="currentColor" stroke="none" />
              </svg>
              <span>Replay</span>
            </button>
            <button type="button" id="sound" aria-label="Unmute" aria-keyshortcuts="M">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M11 4 5.5 9H2v6h3.5l5.5 5z" />
                <path className="muted-icon" d="m16 9 6 6m0-6-6 6" />
                <path className="sound-icon" d="M15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14" />
              </svg>
              <span>Unmute</span>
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
