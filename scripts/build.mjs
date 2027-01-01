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
const DESC = 'Conquer a random world or a real continent, from Europe to Oceania: 2 to 6 players, online with friends or against the computer. Free, no account.';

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
// one page for each real map
const { WORLDS } = await import('../public/worlds.js'), { generateMap } = await import('../public/map.js'), { CONTINENT_COLORS } = await import('../public/mini.js');
const template = readFileSync(join(docs, 'map.html'), 'utf8'), slugOf = (key) => WORLDS[key].en.toLowerCase().replace(/ /g, '-'), slugs = Object.keys(WORLDS).map(slugOf);
for (const key of Object.keys(WORLDS)) {
  const slug = slugOf(key), m = generateMap(`@${key}`), name = WORLDS[key].en, zones = m.continents.map((c) => c.name), list = `${zones.slice(0, -1).join(', ')} and ${zones.at(-1)}`;
  let page = template;
  for (const [k, v] of Object.entries({
    '{{DESC}}': `Play a free strategy game on a real map of ${name}: ${m.size} territories in ${zones.length} zones, 2 to 6 players, online or against the computer. No account.`,
    '{{LEAD}}': `A world conquest dice game on the real map: ${m.size} territories in ${zones.length} zones: ${list}. For 2 to 6 players, online with friends or against the computer, free and without an account.`,
    '{{ZONES}}': m.continents.map((c, i) => `<section><h3><i style="background:${CONTINENT_COLORS[i]}"></i>${c.name} <small>+${c.bonus}</small></h3><p>${c.territories.map((t) => m.territories[t].name).join(', ')}</p></section>`).join(''),
    '{{MORE}}': Object.keys(WORLDS).filter((k) => k !== key).map((k) => `<a href="../${slugOf(k)}/">${WORLDS[k].en}</a>`).join(''), '{{NAME}}': name, '{{COUNT}}': String(m.size), '{{SLUG}}': slug, '{{KEY}}': key, '{{SITE}}': SITE,
    '{{JSONLD}}': json({ '@type': 'BreadcrumbList', itemListElement: [[NAME, '/'], [name, `/maps/${slug}/`]].map(([n, path], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: SITE + path })) }),
  })) page = must(page, k, v);
  mkdirSync(join(docs, 'maps', slug), { recursive: true }); writeFileSync(join(docs, 'maps', slug, 'index.html'), page);
}
rmSync(join(docs, 'map.html'));
writeFileSync(join(docs, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['/', '/rules/', '/play/', ...slugs.map((s) => `/maps/${s}/`)].map((p) => `  <url><loc>${SITE}${p}</loc></url>`).join('\n')}\n</urlset>\n`);

cpSync(join(root, 'LICENSE'), join(docs, 'LICENSE'));

let html = readFileSync(join(out, 'index.html'), 'utf8');
html = must(html, '<title>Borderdice</title>', `<title>${TITLE}</title>
  <link rel="canonical" href="${SITE}/play/">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${NAME}">
  <meta property="og:url" content="${SITE}/play/">
  <meta property="og:title" content="${TITLE}">
  <meta property="og:description" content="${DESC}">
  <meta property="og:image" content="${SITE}/share.jpg">
  <meta property="og:image:type" content="image/jpeg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Borderdice: conquer a new world every game. A 3D map with the armies of four players.">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" type="image/svg+xml" href="icons/icon.svg">
  <link rel="apple-touch-icon" href="icons/icon-192.png">
  <link rel="manifest" href="manifest.webmanifest">`);
html = must(html, '<script type="module" src="./main.js"></script>', '<script type="module" src="./main.js"></script>\n  <script>if (\'serviceWorker\' in navigator) navigator.serviceWorker.register(\'./sw.js\').catch(function () {});</script>');
writeFileSync(join(out, 'index.html'), html);
// the desktop app (src-tauri/) carries the same page: no service worker, its files are already on the computer
const desktop = join(root, 'desktop');
rmSync(desktop, { recursive: true, force: true }); cpSync(join(root, 'public'), desktop, { recursive: true }); cpSync(join(root, 'LICENSE'), join(desktop, 'LICENSE'));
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
