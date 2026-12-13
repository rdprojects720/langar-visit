// Runs after `vite build`: writes robots.txt and sitemap.xml into dist/ with your real site address.
// Address comes from SITE_URL (e.g. https://langar.example.com) or, if not set, https://<project id from .firebaserc>.web.app
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let site = (process.env.SITE_URL || '').trim();
if (!site) {
  try {
    const rc = JSON.parse(readFileSync(join(root, '..', '.firebaserc'), 'utf8'));
    const id = rc.projects && rc.projects.default;
    if (id && !id.startsWith('your-')) site = `https://${id}.web.app`;
  } catch { /* no .firebaserc */ }
}
const dist = join(root, 'dist');
if (!existsSync(dist)) process.exit(0);
if (!site) {
  // no address known: still ship a valid robots.txt (otherwise Hosting would answer /robots.txt with the app page)
  writeFileSync(join(dist, 'robots.txt'), 'User-agent: *\nAllow: /\nDisallow: /api/\n');
  console.warn('seo: wrote robots.txt only. Set SITE_URL (or the project id in .firebaserc) to also get sitemap.xml');
  process.exit(0);
}
site = site.replace(/\/+$/, '');

// Only the public login page is listed. Everything behind the login is private and marked noindex.
const today = new Date().toISOString().slice(0, 10);
writeFileSync(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${site}/</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>1.0</priority></url>
</urlset>
`);
writeFileSync(join(dist, 'robots.txt'), `User-agent: *
Allow: /
Disallow: /api/

Sitemap: ${site}/sitemap.xml
`);
console.log(`seo: wrote robots.txt and sitemap.xml for ${site}`);
