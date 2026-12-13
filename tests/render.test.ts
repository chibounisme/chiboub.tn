import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, pagePaths } from '../src/render';
import * as posts from '../src/lib/posts';
import Article, { frontmatter } from './fixtures/article.mdx';
import rock from '../src/assets/rock-404.webp';

const assets = { css: '/assets/site.css' };
const parse = (path: string) =>
  new DOMParser().parseFromString(renderPage(path, assets).html, 'text/html');
beforeEach(() => {
  vi.spyOn(posts, 'getAllPosts').mockReturnValue([]);
  vi.spyOn(posts, 'getPostBySlug').mockReturnValue(undefined);
});

describe('static pages', () => {
  it.each(['/', '/blog/', '/cv/'])('matches the page title to the active link on %s', (path) => {
    const doc = parse(path);
    const active = doc.querySelectorAll('nav a[aria-current="page"]');
    expect(active).toHaveLength(1);
    expect(active[0]?.getAttribute('href')).toBe(path);
    expect(doc.title).toBe(active[0]?.textContent);
    expect(doc.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe(doc.title);
  });
  it('renders the complete homepage, native navigation, and no React runtime', () => {
    const doc = parse('/');
    expect(doc.querySelector('main')?.textContent).toContain(
      'I\'m Mohamed Chiboub',
    );
    expect(
      [...doc.querySelectorAll('nav a')].map((a) => a.textContent),
    ).toEqual(['About me', 'Blog', 'CV', 'GitHub', 'LinkedIn']);
    expect(
      [...doc.querySelectorAll('nav a[target="_blank"]')].map((a) => a.textContent),
    ).toEqual(['GitHub', 'LinkedIn']);
    expect(doc.querySelector('main h1, canvas, footer')).toBeNull();
    expect(doc.querySelector('main')?.id).toBe('main-content');
    expect(doc.scripts).toHaveLength(0);
    expect(pagePaths()).toEqual(['/', '/blog/', '/cv/']);
  });
  it('renders the CV as a standalone web page without downloads', () => {
    expect(renderPage('/cv', assets).status).toBe(200);
    const doc = parse('/cv/');
    expect(
      doc.querySelector('link[rel="canonical"]')?.getAttribute('href'),
    ).toBe('https://chiboub.tn/cv/');
    expect(doc.querySelector('main h1')?.textContent).toBe('Mohamed Chiboub');
    expect(doc.querySelector('main')?.textContent).toContain('Medius');
    expect(doc.querySelector('main a[target="_blank"]')?.textContent).toBe(
      'Medius Copilot for Expense',
    );
    expect(doc.querySelector('a[download], a[href$=".pdf"]')).toBeNull();
    expect(doc.scripts).toHaveLength(0);
  });
  it.each(['/orbit', '/orbit/'])('renders a standalone flight at %s', (path) => {
    const orbit = { script: '/assets/orbit.js', css: '/assets/orbit.css' };
    const result = renderPage(path, { ...assets, orbit });
    const doc = new DOMParser().parseFromString(result.html, 'text/html');
    expect(result.status).toBe(200);
    expect(doc.title).toBe('Reverse Tide');
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://chiboub.tn/orbit/');
    expect(doc.querySelector('meta[name="viewport"]')?.getAttribute('content')).toContain('viewport-fit=cover');
    expect(doc.querySelector('meta[name="robots"]')?.getAttribute('content')).toContain('noindex');
    expect(doc.querySelector('main[data-state="loading"] [role="status"]')?.textContent).toBe('Loading the scene');
    expect(doc.querySelector('#orbit > canvas[role="img"][aria-label]:not([hidden])')).not.toBeNull();
    expect(doc.querySelector('article, nav, a, video, source')).toBeNull();
    expect(doc.querySelector('link[rel="stylesheet"]')?.getAttribute('href')).toBe(orbit.css);
    expect(result.html).not.toContain(assets.css);
    expect(doc.scripts[0]?.getAttribute('src')).toBe(orbit.script);
    expect(renderPage('/cv/', { ...assets, orbit })).toEqual(renderPage('/cv/', assets));
  });
  it('renders a blog index without an introductory heading', () => {
    const doc = parse('/blog/');
    expect(doc.querySelector('main')?.textContent).toBe('Nothing here yet.');
    expect(doc.querySelector('h1')).toBeNull();
    expect(
      doc.querySelector('link[rel="canonical"]')?.getAttribute('href'),
    ).toBe('https://chiboub.tn/blog/');
  });
  it('redirects the legacy About URL without JavaScript', () => {
    const doc = parse('/about/');
    expect(
      doc.querySelector('meta[http-equiv="refresh"]')?.getAttribute('content'),
    ).toBe('0;url=/');
    expect(
      doc.querySelector('link[rel="canonical"]')?.getAttribute('href'),
    ).toBe('https://chiboub.tn/');
  });
  it.each(['/missing', '/blog/missing', '/blog/%zz'])(
    'renders a noindex 404 for %s',
    (path) => {
      expect(renderPage(path, assets).status).toBe(404);
      const doc = parse(path);
      expect(doc.querySelector('h1')?.textContent).toBe(
        'What are you doing here, jabroni?',
      );
      expect(doc.querySelector('main p')?.textContent).toBe(
        'This page doesn’t exist. Try the links above.',
      );
      expect(doc.querySelector('main img')?.getAttribute('src')).toBe(
        rock,
      );
      expect(doc.querySelector('main img')?.getAttribute('alt')).toContain(
        'pointing up toward the navigation links',
      );
      expect(doc.querySelector('main a')).toBeNull();
      expect(
        doc.querySelector('meta[name="robots"]')?.getAttribute('content'),
      ).toBe('noindex');
      expect(doc.querySelector('nav a[aria-current]')).toBeNull();
    },
  );
  it.each(['fixture', 'orbital notes'])(
    'renders article content and individual metadata for %s',
    (slug) => {
      const meta = { ...frontmatter, slug, tags: ['typescript'] };
      vi.mocked(posts.getAllPosts).mockReturnValue([meta]);
      vi.mocked(posts.getPostBySlug).mockImplementation((value) =>
        value === slug ? { meta, Component: Article } : undefined,
      );
      const path = `/blog/${encodeURIComponent(slug)}/`;
      expect(pagePaths()).toContain(path);
      const doc = parse(path);
      expect(doc.querySelector('h1')?.textContent).toBe(meta.title);
      expect(doc.querySelector('pre code')?.textContent).toContain(
        'const message',
      );
      expect(
        doc.querySelector('meta[property="og:type"]')?.getAttribute('content'),
      ).toBe('article');
      expect(
        doc.querySelector('meta[property="og:url"]')?.getAttribute('content'),
      ).toBe('https://chiboub.tn' + path);
      expect(
        doc.querySelector('meta[name="description"]')?.getAttribute('content'),
      ).toBe(meta.description);
      expect(doc.querySelector('article > a')).toBeNull();
      expect(doc.querySelector('article > header p')).toBeNull();
      expect(
        parse('/blog/').querySelector('main li a')?.getAttribute('href'),
      ).toBe(path);
    },
  );
  it('escapes metadata and supplies a description for posts without one', () => {
    vi.mocked(posts.getPostBySlug).mockReturnValue({
      meta: {
        ...frontmatter,
        title: '<script>alert(1)</script>',
        description: '',
        tags: [],
        slug: 'safe',
      },
      Component: Article,
    });
    const doc = parse('/blog/safe/');
    expect(doc.title).toBe('<script>alert(1)</script>');
    expect(
      doc.querySelector('meta[name="description"]')?.getAttribute('content'),
    ).toContain('an article by Mohamed Chiboub');
    expect(doc.scripts).toHaveLength(0);
  });
});
