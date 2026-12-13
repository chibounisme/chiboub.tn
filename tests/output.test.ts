import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { expect, it } from 'vitest';
import { checkOutput } from '../scripts/check-output';

const page = (body = '<img src="/image.svg" alt="" width="100" height="100">') =>
  `<!doctype html><html><head><link rel="stylesheet" href="/assets/site.css"></head><body>${body}</body></html>`;
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"></svg>';

async function fixture(run: (root: string) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), 'chiboub-output-'));
  try {
    await mkdir(join(root, 'assets'));
    await writeFile(join(root, 'index.html'), page());
    await writeFile(join(root, 'assets/site.css'), 'body{color:red}');
    await writeFile(join(root, 'image.svg'), svg);
    await run(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

it('accepts local resources, relative URLs, query strings, and native links', () => fixture(async (root) => {
  await mkdir(join(root, 'about'));
  await writeFile(join(root, 'about/index.html'), page('<img src="../image.svg?v=1" alt="" width="100" height="100"><a href="/?v=2#main">Home</a><a href="https://example.com">Elsewhere</a><a href="mailto:hello@example.com">Email</a>'));
  await writeFile(join(root, 'assets/site.css'), 'body{background:url(../image.svg)}');
  await expect(checkOutput(root)).resolves.toBeUndefined();
}));

it.each([
  ['missing asset', 'index.html', page('<img src="/missing.webp" alt="" width="100" height="100">'), 'Missing local target'],
  ['missing page', 'index.html', page('<a href="/missing/">Missing</a>'), 'Missing local target'],
  ['missing responsive variant', 'index.html', page('<img src="/image.svg" srcset="/image.svg 100w, /missing.svg 200w" sizes="100px" alt="" width="100" height="100">'), 'Missing local target'],
  ['missing responsive sizes', 'index.html', page('<img src="/image.svg" srcset="/image.svg 100w" alt="" width="100" height="100">'), 'needs sizes'],
  ['missing dimensions', 'index.html', page('<img src="/image.svg" alt="">'), 'positive width/height'],
  ['zero dimensions', 'index.html', page('<img src="/image.svg" alt="" width="0" height="100">'), 'positive width/height'],
  ['missing alternative text', 'index.html', page('<img src="/image.svg" width="100" height="100">'), 'Images need'],
  ['remote asset', 'index.html', page('<img src="https://example.com/image.webp" alt="" width="100" height="100">'), 'External or inline asset'],
  ['inline asset', 'index.html', page('<img src="data:image/svg+xml,test" alt="" width="100" height="100">'), 'External or inline asset'],
  ['script element', 'index.html', page('<script>alert(1)</script>'), 'Executable content'],
  ['event handler', 'index.html', page('<button onclick="alert(1)">Click</button>'), 'Executable content'],
  ['script URL', 'index.html', page('<a href="javascript:alert(1)">Click</a>'), 'Executable content'],
  ['SVG script', 'image.svg', '<svg><script>alert(1)</script></svg>', 'Executable content'],
  ['SVG image reference', 'image.svg', '<svg><image href="/missing.webp" /></svg>', 'Missing local target'],
  ['remote SVG reference', 'image.svg', '<svg><use href="https://example.com/icons.svg#icon" /></svg>', 'External or inline asset'],
  ['unlisted movie', 'stray.mp4', 'unused', 'Unexpected published file'],
  ['published script', 'app.js', 'alert(1)', 'Unexpected published file'],
  ['source map', 'site.css.map', '{}', 'Unexpected published file'],
  ['unused asset', 'unused.svg', svg, 'Unreferenced published asset'],
  ['CSS growth', 'assets/site.css', '/*' + 'x'.repeat(32 * 1024) + '*/', 'CSS budget exceeded'],
  ['web font', 'assets/site.css', '@font-face{font-family:test;src:url(/font.woff2)}', 'Downloaded fonts'],
  ['CSS import', 'assets/site.css', '@import "https://example.com/style.css";', 'unresolved CSS imports'],
  ['missing CSS image', 'assets/site.css', 'body{background:url(../missing.webp)}', 'Missing local target'],
])('rejects %s before publication', async (_name, file, content, error) => {
  await fixture(async (root) => {
    await writeFile(join(root, file), content);
    await expect(checkOutput(root)).rejects.toThrow(error);
  });
});

it('allows only the bundled module on the Orbit page', () => fixture(async (root) => {
  const orbit = { file: 'assets/orbit.js' };
  const script = '<script type="module" src="/assets/orbit.js"></script>';
  await mkdir(join(root, 'orbit'));
  await writeFile(join(root, orbit.file), 'export {}');
  const path = join(root, 'orbit/index.html');
  await writeFile(path, page(script));
  await expect(checkOutput(root, orbit)).resolves.toBeUndefined();
  await writeFile(join(root, 'index.html'), page(script));
  await expect(checkOutput(root, orbit)).rejects.toThrow('Executable content');
  await writeFile(join(root, 'index.html'), page());
  await writeFile(path, page(script + '<script>alert(1)</script>'));
  await expect(checkOutput(root, orbit)).rejects.toThrow('Executable content');
}));

it('allows only the bundled Orbit scene and score, even with a movie in the manifest', () => fixture(async (root) => {
  const orbit = { file: 'assets/orbit.js', assets: ['assets/scene.glb', 'assets/irradiance.bin', 'assets/score.mp3'] };
  for (const file of orbit.assets) await writeFile(join(root, file), 'asset');
  await expect(checkOutput(root)).rejects.toThrow('Unexpected published file');
  await expect(checkOutput(root, orbit)).resolves.toBeUndefined();
  orbit.assets.push('assets/flight.mp4');
  await writeFile(join(root, 'assets/flight.mp4'), 'movie');
  await expect(checkOutput(root, orbit)).rejects.toThrow('Unexpected published file');
}));

it('limits compressed HTML size', () => fixture(async (root) => {
  await writeFile(join(root, 'index.html'), page(randomBytes(100 * 1024).toString('hex')));
  await expect(checkOutput(root)).rejects.toThrow('HTML budget exceeded');
}));

it('exempts only Orbit from HTML, CSS and image budgets, including nested assets', () => fixture(async (root) => {
  await mkdir(join(root, 'orbit'));
  const sheet = '<link rel="stylesheet" href="/assets/flight.css">';
  const css = 'body{background:url(./ocean.webp)}';
  await writeFile(join(root, 'orbit/index.html'), page(sheet + randomBytes(100 * 1024).toString('hex')));
  await writeFile(join(root, 'assets/flight.css'), css + '/*' + 'x'.repeat(40 * 1024) + '*/');
  await writeFile(join(root, 'assets/ocean.webp'), Buffer.alloc(1024 * 1024));
  await writeFile(join(root, 'about.html'), page('<a href="/orbit/">Orbit</a>'));
  await expect(checkOutput(root)).resolves.toBeUndefined();
  await writeFile(join(root, 'about.html'), page(sheet));
  await expect(checkOutput(root)).rejects.toThrow('Image budget exceeded');
  await writeFile(join(root, 'assets/ocean.webp'), 'small');
  await expect(checkOutput(root)).rejects.toThrow('CSS budget exceeded');
  await writeFile(join(root, 'assets/flight.css'), 'body{background:url(https://example.com/ocean.webp)}');
  await writeFile(join(root, 'about.html'), page());
  await expect(checkOutput(root)).rejects.toThrow('External or inline asset');
}));
