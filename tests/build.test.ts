import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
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
import { grid, islands, placement, sun } from '../scripts/orbit/geometry.ts';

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
    const model = assets.find((name) => /^archipelago-.*\.glb$/.test(name));
    const portable = assets.find((name) => /^portable-.*\.glb$/.test(name));
    const score = assets.find((name) => name.endsWith('.mp3'));
    expect(scene).toContain('/assets/' + model);
    expect(scene).toContain('/assets/' + portable);
    const light = assets.find((name) => /^irradiance-.*\.bin$/.test(name));
    expect(scene).toContain('/assets/' + light);
    expect(player).toContain('/assets/' + score);
    expect(assets.some((name) => /\.(mp4|webm|mov)$/.test(name))).toBe(false);
    const bytes = await readFile(join(root, 'dist/assets', model!));
    expect(bytes.toString('ascii', 0, 4)).toBe('glTF');
    const jsonEnd = 20 + bytes.readUInt32LE(12);
    const gltf = bytes.toString('utf8', 20, jsonEnd);
    const binary = bytes.subarray(jsonEnd + 8);
    type Span = { byteOffset: number; byteLength: number };
    type Texture = { index: number };
    const modelData = JSON.parse(gltf) as {
      accessors: { count: number; bufferView: number }[];
      bufferViews: (Span & { extensions?: { EXT_meshopt_compression: Span } })[];
      meshes: { primitives: { attributes: { POSITION: number; NORMAL: number }; indices: number; material: number }[] }[];
      nodes: { name: string; mesh?: number; extras?: { falls?: number[][]; instances?: number[][] } }[];
      materials: { pbrMetallicRoughness: { baseColorTexture: Texture }; normalTexture: Texture; emissiveTexture?: Texture }[];
      textures: { source: number }[];
      images: { name?: string; mimeType: string; bufferView: number; extras: { width: number } }[];
    };
    expect(modelData).toMatchObject({
      skins: [{ joints: { length: 17 } }],
      animations: [{ name: 'Breach', channels: { length: 34 } }],
    });
    expect(modelData.nodes.filter((node) => node.mesh !== undefined).map((node) => node.name).sort())
      .toEqual([...islands, 'Fir', 'Humpback', 'Sky'].sort());
    const part = (name: string) => modelData.nodes.find((node) => node.name === name)!;
    const primitive = (name: string) => modelData.meshes[part(name).mesh!]!.primitives[0]!;
    const count = (name: string) => modelData.accessors[primitive(name).attributes.POSITION]!.count;
    const image = (texture: Texture) => modelData.images[modelData.textures[texture.index]!.source]!;
    expect(modelData.images).toHaveLength(20);
    expect(modelData.images.every(({ extras }) => Number.isInteger(extras.width) && extras.width > 0)).toBe(true);
    const relief = image(modelData.materials[primitive('Island').material]!.normalTexture);
    expect(relief).toMatchObject({ name: 'Relief', mimeType: 'image/jpeg', extras: { width: 2048 } });
    const sky = modelData.materials[primitive('Sky').material]!;
    expect(count('Sky')).toBe(3);
    const dawn = image(sky.pbrMetallicRoughness.baseColorTexture);
    expect(dawn).toMatchObject({ name: 'Dawn', mimeType: 'image/jpeg', extras: { width: 4096 } });
    const skyView = modelData.bufferViews[dawn.bufferView]!;
    const panorama = binary.subarray(skyView.byteOffset, skyView.byteOffset + skyView.byteLength);
    expect(panorama.equals(await readFile(join(root, 'scripts/orbit/sky.jpg')))).toBe(true);
    expect(image(sky.normalTexture)).toMatchObject({ name: 'Shoreline', mimeType: 'image/png', extras: { width: 512 } });
    expect(sky.emissiveTexture).toBeUndefined();
    const falls = part('Sky').extras!.falls!;
    expect(falls).toHaveLength(1);
    expect(falls[0]).toHaveLength(6);
    const baked = await readFile(join(root, 'dist/assets', light!));
    expect(orbit.querySelector('#download')?.getAttribute('data-mb')).toBe(((bytes.length + baked.length) / 1e6).toFixed(1));
    const mobile = await readFile(join(root, 'dist/assets', portable!));
    expect(orbit.querySelector('#download')?.getAttribute('data-compact')).toBe(((mobile.length + baked.length) / 1e6).toFixed(1));
    expect(mobile.length).toBeLessThan(bytes.length);
    const mobileEnd = 20 + mobile.readUInt32LE(12);
    const smaller = JSON.parse(mobile.toString('utf8', 20, mobileEnd)) as typeof modelData;
    const mobileBinary = mobile.subarray(mobileEnd + 8);
    expect(smaller.nodes).toEqual(modelData.nodes);
    expect(smaller.accessors).toEqual(modelData.accessors);
    expect(smaller.images.map(({ extras }) => extras.width)).toEqual(
      modelData.images.map(({ extras: { width } }) => width <= 1024 ? width : Math.max(1024, width / 2)),
    );
    function block(data: Buffer, view: typeof modelData.bufferViews[number]) {
      const { byteOffset, byteLength } = view.extensions?.EXT_meshopt_compression ?? view;
      return data.subarray(byteOffset, byteOffset + byteLength);
    }
    expect(block(binary, modelData.bufferViews[relief.bufferView]!).equals(await readFile(join(root, 'scripts/orbit/relief.jpg')))).toBe(true);
    for (const [i, view] of modelData.bufferViews.entries()) {
      if (modelData.images.some((image) => image.bufferView === i && image.extras.width > 1024)) continue;
      expect(block(binary, view).equals(block(mobileBinary, smaller.bufferViews[i]!))).toBe(true);
    }
    // A same-size reorder silently assigns lighting to the wrong cliffs.
    const layout = createHash('sha256').update(JSON.stringify([islands, grid, sun]));
    let staticVertices = 0;
    for (const name of [...islands, 'Fir']) {
      const instances = part(name).extras!.instances!;
      expect(instances.length).toBeGreaterThan(0);
      expect(instances.every((row) => row.length === 9 && row.every(Number.isFinite))).toBe(true);
      if (name === 'Fir') continue;
      const { attributes, indices } = primitive(name);
      for (const i of [attributes.POSITION, attributes.NORMAL, indices]) {
        const view = modelData.bufferViews[modelData.accessors[i]!.bufferView]!;
        layout.update(block(binary, view));
      }
      for (const row of instances) {
        layout.update(new Float32Array(placement(row).elements));
        const start = staticVertices * 4;
        staticVertices += count(name);
        const bounce = baked.subarray(start, staticVertices * 4);
        expect(bounce.some((value, j) => j % 4 !== 3 && value > 0)).toBe(true);
      }
    }
    const probes = grid.width * grid.height * grid.depth * 6;
    expect(baked.byteLength).toBe((staticVertices + probes) * 4);
    // At the top corner of the grid, +Y receives more blue sky light than −Y.
    const faceSize = grid.width * grid.height;
    const skyBlue = (face: number) => baked[(staticVertices + (face + 1) * faceSize - 1) * 4 + 2]!;
    expect(skyBlue(2)).toBeGreaterThan(skyBlue(3));
    expect(layout.update(baked).digest('hex')).toBe('dec6a856f6871af0fe84b9d8de748ae2284a5158b01d02b1be03393b8b331e62');
    const whale = primitive('Humpback');
    expect(count('Humpback')).toBe(120644);
    expect(modelData.accessors[whale.indices]!.count / 3).toBe(219982);
    expect(Object.keys(whale.attributes).sort()).toEqual([
      'JOINTS_0', 'NORMAL', 'POSITION', 'TANGENT', 'TEXCOORD_0', 'WEIGHTS_0', '_DETAIL',
    ]);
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
