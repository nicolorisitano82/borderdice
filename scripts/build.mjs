// Build the static site in docs/, ready for GitHub Pages: the presentation page (website/) at the root
// and the game in play/, which is public/ as it is plus what makes it an installable app that also opens offline (manifest and service worker) and the tags for link previews.
//
// usage: node scripts/build.mjs [--site=https://example.org]
import { readFileSync, writeFileSync, cpSync, rmSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), docs = join(root, 'docs'), out = join(docs, 'play');
const SITE = (process.argv.find((a) => a.startsWith('--site='))?.split('=')[1] || 'https://nicolorisitano82.github.io/borderdice').replace(/\/+$/, '');
const NAME = 'Borderdice', TITLE = 'Play Borderdice online: world conquest with dice';
const DESC = 'Conquer a world that is different every game: choose how large the map is, 2 to 6 players, online with friends or against the computer. Free, no account.';

function must(s, a, b) { if (!s.includes(a)) throw new Error(`build: cannot find ${a}`); return s.split(a).join(b); }

if (!existsSync(join(root, 'public/vendor'))) throw new Error('build: public/vendor is missing, run npm install');
rmSync(docs, { recursive: true, force: true });
cpSync(join(root, 'website'), docs, { recursive: true });
cpSync(join(root, 'public'), out, { recursive: true });
writeFileSync(join(docs, '.nojekyll'), '');

// --- pages for people and search engines: structured data, the rules as a page, the sitemap ---
globalThis.location ??= { search: '' }; // text.js chooses a language when it loads, as in the browser
const { RULES } = await import('../public/text.js');
const json = (o) => JSON.stringify({ '@context': 'https://schema.org', ...o }).replace(/</g, '\\u003c');
const game = {
  '@type': ['VideoGame', 'WebApplication'], name: NAME, url: `${SITE}/`, description: DESC, image: `${SITE}/board.jpg`, inLanguage: ['en', 'it'], genre: ['Strategy', 'Board game'],
  gamePlatform: 'Web browser', operatingSystem: 'Any', applicationCategory: 'GameApplication', playMode: ['SinglePlayer', 'MultiPlayer'], numberOfPlayers: { '@type': 'QuantitativeValue', minValue: 2, maxValue: 6 },
  isAccessibleForFree: true, offers: { '@type': 'Offer', price: 0, priceCurrency: 'EUR' }, license: 'https://opensource.org/license/mit', author: { '@type': 'Person', name: 'Nicolò Risitano' }, sameAs: 'https://github.com/nicolorisitano82/borderdice',
};
writeFileSync(join(docs, 'index.html'), must(readFileSync(join(docs, 'index.html'), 'utf8'), '{{JSONLD}}', json(game)));
const idOf = (title) => title.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
let rules = readFileSync(join(docs, 'rules.html'), 'utf8');
for (const [k, v] of Object.entries({
  '{{SITE}}': SITE, '{{TOC}}': RULES.en.map(([h]) => `<li><a href="#${idOf(h)}">${h}</a></li>`).join(''), '{{RULES}}': RULES.en.map(([h, body]) => `<section id="${idOf(h)}"><h2>${h}</h2>${body}</section>`).join('\n'),
  '{{JSONLD}}': json({ '@type': 'BreadcrumbList', itemListElement: [[NAME, '/'], ['Rules', '/rules/']].map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + path })) }),
})) rules = must(rules, k, v);
rmSync(join(docs, 'rules.html')); mkdirSync(join(docs, 'rules')); writeFileSync(join(docs, 'rules/index.html'), rules);
writeFileSync(join(docs, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['/', '/rules/', '/play/'].map((p) => `  <url><loc>${SITE}${p}</loc></url>`).join('\n')}\n</urlset>\n`);

cpSync(join(root, 'LICENSE'), join(docs, 'LICENSE'));

let html = readFileSync(join(out, 'index.html'), 'utf8');
html = must(html, '<title>Borderdice</title>', `<title>${TITLE}</title>
  <link rel="canonical" href="${SITE}/play/">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${NAME}">
  <meta property="og:url" content="${SITE}/play/">
  <meta property="og:title" content="${TITLE}">
  <meta property="og:description" content="${DESC}">
  <meta property="og:image" content="${SITE}/board.jpg">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" type="image/svg+xml" href="icons/icon.svg">
  <link rel="apple-touch-icon" href="icons/icon-192.png">
  <link rel="manifest" href="manifest.webmanifest">`);
html = must(html, '<script type="module" src="./main.js"></script>', '<script type="module" src="./main.js"></script>\n  <script>if (\'serviceWorker\' in navigator) navigator.serviceWorker.register(\'./sw.js\').catch(function () {});</script>');
writeFileSync(join(out, 'index.html'), html);
writeFileSync(join(out, 'manifest.webmanifest'), JSON.stringify({
  name: NAME, short_name: NAME, id: './', start_url: './', scope: './', description: DESC, display: 'standalone', orientation: 'any', background_color: '#0e2c35', theme_color: '#0e2c35', categories: ['games', 'board'],
  icons: [192, 512].flatMap((s) => ['any', 'maskable'].map((purpose) => ({ src: `icons/icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose }))),
}, null, 2));

const walk = (dir, base) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name), `${base}${e.name}/`) : [`${base}${e.name}`])).sort();
const files = walk(out, './').filter((f) => !/LICENSE$/.test(f)), hash = createHash('sha256');
for (const f of files) hash.update(readFileSync(join(out, f)));
const assets = ['./', ...files.filter((f) => f !== './index.html')];
writeFileSync(join(out, 'sw.js'), `// Borderdice service worker, generated by scripts/build.mjs: the page also opens offline.
// The cache is named after the contents, so a new version replaces all the files together.
const CACHE = 'borderdice-${hash.digest('hex').slice(0, 12)}';
const ASSETS = ${JSON.stringify(assets)};
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('borderdice-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(req.mode === 'navigate' ? './' : req, { ignoreSearch: true })).then((hit) => hit || fetch(req)));
});
`);
console.log(`Borderdice → ${docs} (${files.length} files)`);
