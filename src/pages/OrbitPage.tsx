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
        <meta name="description" content="A one-minute flight over an ocean that rises into the sky." />
        <link rel="canonical" href={url} />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="stylesheet" href={css} />
        <script type="module" src={script} />
      </head>
      <body>
        <main id="orbit" data-state="loading" aria-label="Reverse Tide">
          <video
            autoPlay
            muted
            playsInline
            preload="auto"
            disablePictureInPicture
            disableRemotePlayback
            aria-label="A continuous flight through cliffs, past a ringed planet and underwater with a humpback whale. Contains motion and lightning."
          />
          <canvas aria-hidden="true" hidden />
          <div id="curtain">
            <div id="beacon" aria-hidden="true">
              <svg viewBox="-80 -80 160 160" fill="none">
                <circle r="41" stroke="currentColor" strokeOpacity=".26" />
                <ellipse rx="72" ry="19" transform="rotate(-28)" stroke="currentColor" />
                <ellipse rx="53" ry="26" transform="rotate(54)" stroke="#92e5ff" strokeOpacity=".52" />
                <circle r="2.5" cx="63.57" cy="-33.8" fill="currentColor" />
                <circle r="2" cx="-31.15" cy="-42.88" fill="#a1edff" />
              </svg>
            </div>
            <div id="caption">
              <h1>Reverse Tide</h1>
              <p id="status" role="status">Loading</p>
              <button type="button" id="start" hidden>Play film</button>
            </div>
          </div>
          <div id="controls" role="group" aria-label="Film controls" hidden>
            <button type="button" id="play" aria-label="Pause" aria-keyshortcuts="Space">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path className="pause-icon" d="M8 5v14M16 5v14" strokeWidth="3" />
                <path className="play-icon" d="m6 4 13 8-13 8Z" fill="currentColor" stroke="none" />
              </svg>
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
