// Writes a page and a share card for every post, so that each one has its own address and
// its own preview on social sites. Those sites read the HTML without running JavaScript, so
// the preview tags have to be in the file.
//
//   node scripts/build-blog.mjs
//
// Run it after you add or edit a post, then commit what it writes:
//   blog/posts.json + blog/post.html  ->  blog/<slug>/index.html and blog/<slug>/card.png
//
// It needs Node 18 or later and Chrome (set CHROME to its path if it isn't found).

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SITE = 'https://deskofkyle.com';
const AUTHOR = 'Kyle Ryan';

const scripts = dirname(fileURLToPath(import.meta.url));
const blog = join(scripts, '..', 'blog');

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fill = (template, values) => template.replace(/{{(\w+)}}/g, (_, key) => values[key]);

function findChrome() {
  const found = [
    process.env.CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].find((path) => path && existsSync(path));
  if (!found) throw new Error('Chrome was not found. Set CHROME to its path and run this again.');
  return found;
}

function tags({ title, description, url, image, imageAlt, published }) {
  const meta = (key, name, content) => `<meta ${key}="${name}" content="${escape(content)}">`;
  const structured = {
    '@context': 'https://schema.org',
    '@type': published ? 'BlogPosting' : 'Blog',
    [published ? 'headline' : 'name']: title,
    description,
    url,
    image,
    author: { '@type': 'Person', name: AUTHOR, url: `${SITE}/` },
    ...(published && { datePublished: published }),
  };
  return [
    `<link rel="canonical" href="${url}">`,
    meta('name', 'description', description),
    meta('name', 'author', AUTHOR),
    meta('property', 'og:type', published ? 'article' : 'website'),
    meta('property', 'og:site_name', AUTHOR),
    meta('property', 'og:title', title),
    meta('property', 'og:description', description),
    meta('property', 'og:url', url),
    meta('property', 'og:image', image),
    meta('property', 'og:image:width', '1200'),
    meta('property', 'og:image:height', '630'),
    meta('property', 'og:image:alt', imageAlt),
    ...(published ? [meta('property', 'article:published_time', published)] : []),
    meta('name', 'twitter:card', 'summary_large_image'),
    `<script type="application/ld+json">${JSON.stringify(structured).replace(/</g, '\\u003c')}</script>`,
  ].join('\n    ');
}

const chrome = findChrome();
const cardTemplate = readFileSync(join(scripts, 'share-card.html'), 'utf8');

function drawCard(output, { above, title, below }) {
  const work = mkdtempSync(join(tmpdir(), 'share-card-'));
  try {
    const page = join(work, 'card.html');
    writeFileSync(page, fill(cardTemplate, {
      fonts: pathToFileURL(join(scripts, 'fonts')).href,
      size: title.length > 90 ? 60 : title.length > 60 ? 70 : title.length > 28 ? 84 : 112,
      above: escape(above),
      title: escape(title),
      below: escape(below),
    }));
    execFileSync(chrome, [
      '--headless', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=1200,630',
      ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []),
      `--user-data-dir=${join(work, 'profile')}`, `--screenshot=${output}`, pathToFileURL(page).href,
    ], { stdio: 'pipe' });
  } finally {
    rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  }
}

// Puts the tags between the two marker comments, so that running this again replaces them.
function withTags(html, title, block) {
  const marked = /<!-- share tags -->[\s\S]*?<!-- \/share tags -->/;
  if (!marked.test(html)) throw new Error('The page is missing its "share tags" comments.');
  return html
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${escape(title)}</title>`)
    .replace(marked, () => `<!-- share tags -->\n    ${block}\n    <!-- /share tags -->`);
}

const posts = JSON.parse(readFileSync(join(blog, 'posts.json'), 'utf8'));
const template = readFileSync(join(blog, 'post.html'), 'utf8');

for (const post of posts) {
  if (!existsSync(join(blog, 'posts', post.filename))) throw new Error(`blog/posts/${post.filename} is missing.`);
  const slug = post.filename.replace(/\.md$/, '');
  const url = `${SITE}/blog/${slug}/`;
  const folder = join(blog, slug);
  mkdirSync(folder, { recursive: true });
  drawCard(join(folder, 'card.png'), { above: AUTHOR, title: post.title, below: 'deskofkyle.com' });
  writeFileSync(join(folder, 'index.html'), withTags(template, `${post.title} - ${AUTHOR}`, tags({
    title: post.title,
    description: post.excerpt,
    url,
    image: `${url}card.png`,
    imageAlt: `${post.title}, by ${AUTHOR}`,
    published: post.date,
  })).replace('data-post=""', () => `data-post="${escape(post.filename)}"`));
  console.log(`blog/${slug}/`);
}

const home = join(blog, 'index.html');
const description = `Posts by ${AUTHOR} on technology, humanity, and art.`;
drawCard(join(blog, 'card.png'), { above: 'deskofkyle.com', title: AUTHOR, below: 'Technology, humanity, and art' });
writeFileSync(home, withTags(readFileSync(home, 'utf8'), `Blog - ${AUTHOR}`, tags({
  title: `${AUTHOR}'s blog`,
  description,
  url: `${SITE}/blog/`,
  image: `${SITE}/blog/card.png`,
  imageAlt: `${AUTHOR}'s blog`,
})));
console.log('blog/');
