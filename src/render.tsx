import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactNode } from 'react';
import Layout, { type Page } from './components/Layout';
import AboutPage from './pages/AboutPage';
import BlogPage from './pages/BlogPage';
import CvPage from './pages/CvPage';
import PostPage from './pages/PostPage';
import NotFoundPage from './pages/NotFoundPage';
import { getAllPosts, getPostBySlug } from './lib/posts';

export const siteUrl = 'https://chiboub.tn';
const siteDescription =
  'Mohamed Chiboub, AI engineer. Notes on building AI assistants and developer tools.';
export interface Assets {
  css: string;
  orbit?: { script: string; css?: string };
}

export function pagePaths() {
  return [
    '/',
    '/blog/',
    '/cv/',
    ...getAllPosts().map((post) => `/blog/${encodeURIComponent(post.slug)}/`),
  ];
}

export function renderPage(pathname: string, assets: Assets) {
  const path = pathname.replace(/\/+$/, '') || '/';
  const orbit = path === '/orbit' ? assets.orbit : undefined;
  let title = 'Page not found';
  let description = siteDescription;
  let canonical = siteUrl + '/404.html';
  let page: Page = 'not-found';
  let content: ReactNode = <NotFoundPage />;
  let published: string | undefined;
  let status = 404;
  const redirect = path === '/about';

  if (redirect) {
    return {
      html:
        '<!doctype html>' +
        renderToStaticMarkup(
          <html lang="en">
            <head>
              <meta charSet="UTF-8" />
              <meta
                name="viewport"
                content="width=device-width, initial-scale=1.0"
              />
              <title>About me</title>
              <meta name="description" content={siteDescription} />
              <link rel="canonical" href={siteUrl + '/'} />
              <meta httpEquiv="refresh" content="0;url=/" />
            </head>
            <body>
              <main>
                <a href="/">Continue to About me</a>
              </main>
            </body>
          </html>,
        ),
      status: 200,
    };
  }

  if (path === '/') {
    title = 'About me';
    canonical = siteUrl + '/';
    page = 'about';
    content = <AboutPage />;
    status = 200;
  } else if (path === '/blog') {
    title = 'Blog';
    canonical = siteUrl + '/blog/';
    description = 'Articles by Mohamed Chiboub about software development.';
    page = 'blog';
    content = <BlogPage />;
    status = 200;
  } else if (path === '/cv' || orbit) {
    title = 'CV';
    canonical = siteUrl + '/cv/';
    description =
      'Mohamed Chiboub’s CV. AI engineer working on Medius Copilot, AI agents and developer tools.';
    page = 'cv';
    content = <CvPage />;
    status = 200;
  } else if (path.startsWith('/blog/')) {
    let slug = '';
    try {
      slug = decodeURIComponent(path.slice('/blog/'.length));
    } catch {
      /* Invalid URLs render the 404 page. */
    }
    const post = getPostBySlug(slug);
    if (post) {
      title = post.meta.title;
      description =
        post.meta.description || `${title} — an article by Mohamed Chiboub.`;
      canonical = `${siteUrl}/blog/${encodeURIComponent(post.meta.slug)}/`;
      page = 'blog';
      content = <PostPage post={post} />;
      published = post.meta.date;
      status = 200;
    }
  }

  const html =
    '<!doctype html>' +
    renderToStaticMarkup(
      <html lang="en" className="bg-site-bg scheme-dark">
        <head>
          <meta charSet="UTF-8" />
          <meta
            name="viewport"
            content="width=device-width, initial-scale=1.0"
          />
          <title>{title}</title>
          <meta name="description" content={description} />
          <meta name="theme-color" content="#101310" />
          <link rel="canonical" href={canonical} />
          <meta property="og:title" content={title} />
          <meta property="og:description" content={description} />
          <meta property="og:url" content={canonical} />
          <meta
            property="og:type"
            content={published ? 'article' : 'website'}
          />
          {published && (
            <meta property="article:published_time" content={published} />
          )}
          {status === 404 && <meta name="robots" content="noindex" />}
          <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
          <link rel="stylesheet" href={assets.css} />
          {orbit && (
            <>
              <meta name="robots" content="noindex,nofollow" />
              {orbit.css && <link rel="stylesheet" href={orbit.css} />}
              <script type="module" src={orbit.script} />
            </>
          )}
        </head>
        <body className="font-sans text-base leading-[1.8] text-site-text selection:bg-site-accent selection:text-site-bg [&_:where(:focus-visible)]:outline-2 [&_:where(:focus-visible)]:outline-offset-5 [&_:where(:focus-visible)]:outline-site-accent [&_a]:decoration-1 [&_a]:underline-offset-5 [&_svg]:max-w-full">
          <Layout page={page}>{content}</Layout>
        </body>
      </html>,
    );
  return { html, status };
}
