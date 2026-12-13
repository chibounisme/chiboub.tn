import { execFile } from 'node:child_process';
import {
  cp,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';
import { grid, islands, landmarks } from '../scripts/orbit/geometry.ts';

it('builds readable pages with valid assets and removes deleted posts on rebuild', async () => {
  const project = resolve(import.meta.dirname, '..');
  const root = await mkdtemp(join(tmpdir(), 'chiboub-static-'));
  const run = () =>
    promisify(execFile)(process.execPath, ['scripts/build.ts'], {
      cwd: root,
      maxBuffer: 1024 * 1024,
    });
  try {
    for (const path of [
      'src',
      'scripts',
      'public',
      'vite.config.ts',
      'tsconfig.json',
      'package.json',
    ]) {
      await cp(join(project, path), join(root, path), { recursive: true });
    }
    await symlink(
      join(project, 'node_modules'),
      join(root, 'node_modules'),
      'dir',
    );
    const post = join(root, 'src/content/blog/integration-post.mdx');
    await cp(join(project, 'tests/fixtures/article.mdx'), post);
    await cp(join(project, 'public/favicon.svg'), join(root, 'src/content/blog/integration.svg'));
    await writeFile(post, await readFile(post, 'utf8') + '\nimport illustration from \'./integration.svg\';\n\n<img src={illustration} alt="Imported illustration" width="100" height="100" loading="lazy" />\n');
    await run();
    const pages = [
      { path: 'index.html', stylesheets: 1 },
      { path: 'blog/index.html', stylesheets: 1 },
      { path: 'cv/index.html', stylesheets: 1 },
      { path: 'blog/integration-post/index.html', stylesheets: 1 },
      { path: 'about/index.html', stylesheets: 0 },
      { path: '404.html', stylesheets: 1 },
    ];
    for (const { path, stylesheets } of pages) {
      const html = await readFile(join(root, 'dist', path), 'utf8');
      const doc = new DOMParser().parseFromString(html, 'text/html');
      expect(
        doc.querySelector('main')?.textContent?.trim().length,
      ).toBeGreaterThan(10);
      expect(doc.querySelector('#root, canvas')).toBeNull();
      expect(doc.scripts).toHaveLength(0);
      expect(doc.querySelector('[href*="/orbit"]')).toBeNull();
      expect(doc.querySelector('link[rel="preconnect"]')).toBeNull();
      const preloads = [...doc.querySelectorAll('link[rel="preload"]')].map(
        (link) => ({
          href: link.getAttribute('href'),
          as: link.getAttribute('as'),
          srcSet: link.getAttribute('imagesrcset'),
          sizes: link.getAttribute('imagesizes'),
        }),
      );
      expect(preloads).toEqual(
        path === '404.html'
          ? [
              {
                href: null,
                as: 'image',
                srcSet: doc.querySelector('main img')?.getAttribute('srcset'),
                sizes: '(max-width: 620px) calc(100vw - 48px), 580px',
              },
            ]
          : [],
      );
      for (const resource of doc.querySelectorAll('link[rel="stylesheet"]')) {
        expect(resource.getAttribute('href')).toMatch(/^\/assets\//);
      }
      expect(doc.querySelectorAll('link[rel="stylesheet"]')).toHaveLength(
        stylesheets,
      );
      expect(
        doc.querySelector('meta[name="description"]')?.getAttribute('content'),
      ).toBeTruthy();
      // Every local link, image, stylesheet, and favicon resolves without client routing.
      for (const element of doc.querySelectorAll('[href], [src]')) {
        const url = element.getAttribute('href') ?? element.getAttribute('src');
        if (!url?.startsWith('/') || url.startsWith('//')) continue;
        const target = url.split('#')[0] ?? '';
        if (!target) continue;
        const file = target.endsWith('/') ? target + 'index.html' : target;
        const resolved = join(root, 'dist', decodeURIComponent(file.slice(1)));
        // MDX fixture's /about link intentionally tests the legacy alias.
        await expect(
          readFile(
            target === '/about' ? join(resolved, 'index.html') : resolved,
          ),
        ).resolves.toBeDefined();
      }
      for (const image of doc.querySelectorAll('img[srcset]')) {
        for (const candidate of image.getAttribute('srcset')!.split(',')) {
          const url = candidate.trim().split(/\s+/)[0]!;
          await expect(
            readFile(join(root, 'dist', url.slice(1))),
          ).resolves.toBeDefined();
        }
      }
    }
    const article = new DOMParser().parseFromString(
      await readFile(
        join(root, 'dist/blog/integration-post/index.html'),
        'utf8',
      ),
      'text/html',
    );
    expect(article.querySelector('pre code')?.textContent).toContain(
      'const message',
    );
    expect(
      article.querySelector('meta[property="og:url"]')?.getAttribute('content'),
    ).toBe('https://chiboub.tn/blog/integration-post/');
    const assets = await readdir(join(root, 'dist/assets'));
    expect(assets).toEqual(expect.arrayContaining([
      expect.stringMatching(/^rock-404-[\w-]+\.webp$/),
      expect.stringMatching(/^rock-404-small-[\w-]+\.webp$/),
      expect.stringMatching(/^integration-[\w-]+\.svg$/),
    ]));
    const orbit = new DOMParser().parseFromString(
      await readFile(join(root, 'dist/orbit/index.html'), 'utf8'),
      'text/html',
    );
    expect(orbit.querySelector('meta[name="robots"]')?.getAttribute('content')).toContain('noindex');
    expect(orbit.querySelector('article, nav')).toBeNull();
    expect(orbit.querySelector('h1')?.textContent).toBe('Reverse Tide');
    expect(orbit.querySelectorAll('canvas:not([hidden])')).toHaveLength(1);
    expect(orbit.querySelector('video, source')).toBeNull();
    const styles = orbit.querySelectorAll('link[rel="stylesheet"]');
    expect(styles).toHaveLength(1);
    const orbitCss = await readFile(join(root, 'dist', styles[0]!.getAttribute('href')!), 'utf8');
    expect(orbitCss).toContain('100dvh');
    expect(orbitCss).toMatch(/#orbit\{[^}]*position:fixed/);
    expect(orbitCss).toMatch(/canvas[^{]*\{[^}]*width:100%[^}]*height:100%/);
    expect(orbitCss).not.toContain('object-fit:cover');
    expect(orbitCss).toContain('env(safe-area-inset-top');
    expect(orbit.scripts).toHaveLength(1);
    const script = orbit.scripts[0]!;
    expect(script.type).toBe('module');
    expect(script.getAttribute('src')).toMatch(/^\/assets\/main-[\w-]+\.js$/);
    const player = await readFile(join(root, 'dist', script.getAttribute('src')!), 'utf8');
    const world = assets.find((name) => /^world-.*\.js$/.test(name));
    expect(world).toBeDefined();
    expect(player).toContain(`./${world}`);
    const scene = await readFile(join(root, 'dist/assets', world!), 'utf8');
    expect(scene).toContain('three.js authors');
    expect(scene).toContain('Arseny Kapoulkine');
    const model = assets.find((name) => name.endsWith('.glb'));
    const score = assets.find((name) => name.endsWith('.mp3'));
    expect(scene).toContain('/assets/' + model);
    const light = assets.find((name) => /^irradiance-.*\.bin$/.test(name));
    expect(scene).toContain('/assets/' + light);
    expect(player).toContain('/assets/' + score);
    expect(assets.some((name) => /\.(mp4|webm|mov)$/.test(name))).toBe(false);
    const bytes = await readFile(join(root, 'dist/assets', model!));
    expect(bytes.toString('ascii', 0, 4)).toBe('glTF');
    const gltf = bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12));
    const modelData = JSON.parse(gltf) as {
      accessors: { count: number }[];
      meshes: { primitives: { attributes: { POSITION: number }; indices: number }[] }[];
      nodes: { name: string; mesh?: number; extras?: { swarm?: number[][]; instances?: number[][] } }[];
    };
    expect(modelData).toMatchObject({
      skins: [{ joints: { length: 17 } }],
      animations: [{ name: 'Breach' }],
    });
    const part = (name: string) => modelData.nodes.find((node) => node.name === name);
    const primitive = (name: string) => modelData.meshes[part(name)!.mesh!]!.primitives[0]!;
    const count = (name: string) => modelData.accessors[primitive(name).attributes.POSITION]!.count;
    const staticVertices = [...landmarks, ...islands].reduce((sum, name) =>
      sum + count(name) * (part(name)!.extras?.instances?.length ?? 1), 0);
    const probes = grid.width * grid.height * grid.depth * 6;
    const baked = await readFile(join(root, 'dist/assets', light!));
    expect(baked.byteLength).toBe((staticVertices + probes) * 4);
    expect(baked.subarray(0, staticVertices * 4).some((value, i) => i % 4 !== 3 && value > 0)).toBe(true);
    // At the top corner of the grid, +Y receives more blue sky light than −Y.
    const faceSize = grid.width * grid.height;
    const skyBlue = (face: number) => baked[(staticVertices + (face + 1) * faceSize - 1) * 4 + 2]!;
    expect(skyBlue(2)).toBeGreaterThan(skyBlue(3));
    expect(modelData.accessors[primitive('Humpback').indices]!.count / 3).toBeGreaterThan(200000);
    expect(part('Bell')).toBeUndefined();
    expect(part('Eclipse')?.mesh).toBeTypeOf('number');
    expect(part('Sky')?.extras?.swarm?.at(-1)).toHaveLength(8);
    expect(part('Fir')?.extras?.instances?.[0]).toHaveLength(9);
    expect(gltf).not.toMatch(/"uri"\s*:/);
    for (const name of assets.filter((name) => name.endsWith('.css'))) {
      const css = await readFile(join(root, 'dist/assets', name), 'utf8');
      expect(css).not.toMatch(/@font-face|url\(\s*['"]?https?:\/\//);
    }
    const sitemap = await readFile(join(root, 'dist/sitemap.xml'), 'utf8');
    expect(sitemap).toContain('/blog/integration-post/');
    expect(sitemap).toContain('<loc>https://chiboub.tn/cv/</loc>');
    expect(sitemap).not.toContain('/orbit/');
    expect(await readFile(join(root, 'dist/CNAME'), 'utf8')).toContain(
      'chiboub.tn',
    );
    await rm(post);
    await run();
    expect(await readdir(join(root, 'dist/assets'))).not.toEqual(expect.arrayContaining([
      expect.stringMatching(/^integration-[\w-]+\.svg$/),
    ]));
    await expect(
      readFile(join(root, 'dist/blog/integration-post/index.html')),
    ).rejects.toMatchObject({ code: 'ENOENT' });
    expect(
      await readFile(join(root, 'dist/sitemap.xml'), 'utf8'),
    ).not.toContain('integration-post');
    const oversized = join(root, 'public/oversized.webp');
    const lastGoodHtml = await readFile(join(root, 'dist/index.html'), 'utf8');
    await writeFile(oversized, Buffer.alloc(80 * 1024 + 1));
    await expect(run()).rejects.toThrow(
      /Image budget exceeded: oversized.webp/,
    );
    expect(await readFile(join(root, 'dist/index.html'), 'utf8')).toBe(lastGoodHtml);
    await expect(readdir(join(root, '.build'))).rejects.toMatchObject({ code: 'ENOENT' });
    await rm(oversized);
    await writeFile(
      post,
      '---\ntitle: Broken\ndate: not-a-date\n---\nInvalid post',
    );
    await expect(run()).rejects.toThrow();
    expect(await readFile(join(root, 'dist/index.html'), 'utf8')).toBe(lastGoodHtml);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}, 60000);
