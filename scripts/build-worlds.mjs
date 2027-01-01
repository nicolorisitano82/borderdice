// Draw the real maps of public/worlds.js from Natural Earth (public domain) and scripts/atlas.mjs.
// Run it only after changing the atlas; the result is part of the repository.
//
// usage: node scripts/build-worlds.mjs ne_10m_admin_1_states_provinces.geojson
//   from https://github.com/nvkelso/natural-earth-vector/tree/master/geojson
import { readFileSync, writeFileSync } from 'node:fs';
import { ATLAS } from './atlas.mjs';
import { RLE } from '../public/map.js';

const world = JSON.parse(readFileSync(process.argv[2], 'utf8')).features;
const MARGIN = 7, CELLS = 36000, N4 = [[1, 0], [0, 1], [-1, 0], [0, -1]], RAD = Math.PI / 180;

function selector(text) {
  const [, c, , names, , box] = /^([A-Z]{3})(:([^[]+))?(\[(.+)\])?$/.exec(text) || [];
  if (!c) throw new Error(`bad selector ${text}`);
  const want = names?.split('|'), feats = world.filter(({ properties: p }) => p.adm0_a3 === c && (!want || [p.name, p.region, p.geonunit].some((n) => want.includes(n))));
  if (!feats.length) console.warn(`  nothing matches ${text}`);
  for (const n of want || []) if (!feats.some(({ properties: p }) => [p.name, p.region, p.geonunit].includes(n))) console.warn(`  no region ${n} in ${c}`);
  return { feats, box: box?.split(',').map(Number) };
}
// Lambert azimuthal equal-area: sizes stay true, which is what matters for room on the map
function projection([lon0, lat0]) {
  const s0 = Math.sin(lat0 * RAD), c0 = Math.cos(lat0 * RAD);
  return {
    to([lon, lat]) { const l = (lon - lon0) * RAD, s = Math.sin(lat * RAD), c = Math.cos(lat * RAD), k = Math.sqrt(2 / Math.max(1e-6, 1 + s0 * s + c0 * c * Math.cos(l))); return [k * c * Math.sin(l), -k * (c0 * s - s0 * c * Math.cos(l))]; },
    from([x, y]) { y = -y; const r = Math.hypot(x, y) || 1e-9, c = 2 * Math.asin(Math.min(1, r / 2)), lat = Math.asin(Math.cos(c) * s0 + (y * Math.sin(c) * c0) / r) / RAD; let lon = lon0 + Math.atan2(x * Math.sin(c), r * c0 * Math.cos(c) - y * s0 * Math.sin(c)) / RAD; return [lon, lat]; },
  };
}
// longitudes are compared on the side of the box: -179 is 181 in a box that ends at 190
const within = ([lon, lat], [w, s, e, n]) => { let l = lon; while (l < w) l += 360; while (l - 360 >= w) l -= 360; return l <= e && lat >= s && lat <= n; };

function build(key, A) {
  const P = projection(A.at), terrs = A.zones.flatMap(([, , list], z) => list.map(([en, it, ...sel]) => ({ en, it, z, sel: sel.map(selector) })));
  const id = (name) => { const i = terrs.findIndex((t) => t.en === name); if (i < 0) throw new Error(`${key}: no territory ${name}`); return i; };
  // polygons inside the clip box, projected; the frame is the land that is used
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const t of terrs) for (const s of t.sel) s.polys = s.feats.flatMap(({ geometry: g }) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)).filter((rings) => rings[0].some((p) => within(p, A.clip) && (!s.box || within(p, s.box)))).map((rings) => rings.map((r) => r.map((p) => {
    const q = P.to(p); if (within(p, A.clip) && (!s.box || within(p, s.box))) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); } return q;
  })));
  const k = Math.sqrt(CELLS / ((x1 - x0) * (y1 - y0))), W = Math.ceil((x1 - x0) * k) + 2 * MARGIN, H = Math.ceil((y1 - y0) * k) + 2 * MARGIN;
  const gx = (x) => (x - x0) * k + MARGIN, gy = (y) => (y - y0) * k + MARGIN, terr = new Int16Array(W * H).fill(-1);
  const size = terrs.length, geo = (i) => P.from([((i % W) + 0.5 - MARGIN) / k + x0, (Math.floor(i / W) + 0.5 - MARGIN) / k + y0]);
  terrs.forEach((t, n) => {
    for (const s of t.sel) for (const rings of s.polys) for (let y = 0; y < H; y++) {
      const cuts = [];
      for (const r of rings) for (let i = 0; i < r.length - 1; i++) { const ay = gy(r[i][1]), by = gy(r[i + 1][1]), Y = y + 0.5; if ((ay > Y) !== (by > Y)) { const ax = gx(r[i][0]), bx = gx(r[i + 1][0]); cuts.push(ax + ((Y - ay) / (by - ay)) * (bx - ax)); } }
      cuts.sort((a, b) => a - b);
      for (let c = 0; c + 1 < cuts.length; c += 2) for (let x = Math.max(0, Math.ceil(cuts[c] - 0.5)); x + 0.5 < cuts[c + 1] && x < W; x++) { const i = y * W + x; if (terr[i] < 0 && (!s.box || within(geo(i), s.box)) && within(geo(i), A.clip)) terr[i] = n; }
    }
    if (!terr.includes(n)) { // smaller than a cell: start from its largest island
      const big = t.sel.flatMap((s) => s.polys).map((r) => r[0]).sort((a, b) => b.length - a.length)[0]; if (!big) throw new Error(`${key}: ${t.en} is nowhere`);
      const m = big.reduce((a, p) => [a[0] + p[0] / big.length, a[1] + p[1] / big.length], [0, 0]); terr[Math.floor(gy(m[1])) * W + Math.floor(gx(m[0]))] = n;
    }
  });
  const near = (i) => N4.map(([dx, dy]) => i + dy * W + dx).filter((j) => j >= 0 && j < terr.length);
  const parts = (v) => { const seen = new Set(), out = []; for (let i = 0; i < terr.length; i++) if (terr[i] === v && !seen.has(i)) { const c = [i]; seen.add(i); for (const a of c) for (const b of near(a)) if (terr[b] === v && !seen.has(b)) { seen.add(b); c.push(b); } out.push(c); } return out.sort((a, b) => b.length - a.length); };
  const give = (cells) => { const n = new Map(); for (const i of cells) for (const j of near(i)) if (terr[j] >= 0 && !cells.includes(j)) n.set(terr[j], (n.get(terr[j]) || 0) + 1); const to = [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? -1; for (const i of cells) terr[i] = to; };
  for (const c of parts(-1).slice(1)) if (c.length < 14) give(c); // ponds
  const tidy = () => { for (let n = 0; n < size; n++) for (const c of parts(n).slice(1)) { const meets = c.some((i) => near(i).some((j) => terr[j] >= 0 && terr[j] !== n)); if (meets) give(c); else if (c.length < 12) for (const i of c) terr[i] = -1; } };
  tidy();
  const borders = () => { const m = new Map(); for (let i = 0; i < terr.length - W; i++) for (const j of [i + 1, i + W]) if (terr[i] >= 0 && terr[j] >= 0 && terr[i] !== terr[j]) { const p = Math.min(terr[i], terr[j]) * 100 + Math.max(terr[i], terr[j]); m.set(p, (m.get(p) || 0) + 1); } return new Set([...m].filter(([, n]) => n >= 3).map(([p]) => p)); };
  const before = borders(), touch = (a, b) => before.has(Math.min(a, b) * 100 + Math.max(a, b));
  // the badge with the armies must fit: small countries grow, into the sea or into larger neighbours
  const badge = 0.0269 * Math.max(W, 1.6 * H), least = 1.15 * badge * badge, area = new Array(size).fill(0), big = new Array(size).fill(0);
  for (const v of terr) if (v >= 0) area[v]++;
  for (let round = 0; round < 400; round++) for (let n = 0; n < size; n++) {
    if (big[n] >= least) continue;
    const body = parts(n)[0]; big[n] = body.length; if (big[n] >= least) continue;
    const mx = body.reduce((a, i) => a + (i % W), 0) / body.length, my = body.reduce((a, i) => a + Math.floor(i / W), 0) / body.length, edge = new Set(body.flatMap(near).filter((j) => terr[j] !== n));
    let best = -1, bd = Infinity;
    for (const j of edge) {
      const x = j % W, y = Math.floor(j / W), v = terr[j]; if (x < 4 || y < 4 || x >= W - 4 || y >= H - 4) continue;
      let ok = v < 0 || area[v] > Math.max(least * 1.15, area[n] * 1.3);
      for (let dy = -2; dy <= 2 && ok; dy++) for (let dx = -2; dx <= 2; dx++) { const o = terr[(y + dy) * W + x + dx], close = Math.abs(dx) + Math.abs(dy) < 2; if (o >= 0 && o !== n && o !== v && !touch(o, n) && (v < 0 || close)) { ok = false; break; } }
      const d = Math.hypot(x - mx, y - my) + (v < 0 ? 0 : 0.5); if (ok && d < bd) { bd = d; best = j; }
    }
    if (best < 0) continue;
    if (terr[best] >= 0) area[terr[best]]--;
    terr[best] = n; area[n]++;
  }
  tidy();
  const after = borders(), name = (p) => `${terrs[Math.floor(p / 100)].en} / ${terrs[p % 100].en}`;
  for (const p of before) if (!after.has(p)) console.log(`  lost border: ${name(p)}`);
  for (const p of after) if (!before.has(p)) console.log(`  new border: ${name(p)}`);
  // sea routes: between the two nearest points of the coasts
  const coast = terrs.map(() => []); for (let i = W; i < terr.length - W; i++) if (terr[i] >= 0 && near(i).some((j) => terr[j] < 0)) coast[terr[i]].push(i);
  terrs.forEach((_, n) => { const main = new Set(parts(n)[0]), c = coast[n].filter((i) => main.has(i)); if (c.length) coast[n] = c; }); // routes leave from the main land
  const sea = A.sea.map((text) => {
    const [a, b] = text.split('>').map(id); let best = Infinity, r;
    for (const i of coast[a]) for (const j of coast[b]) { const d = Math.hypot((i % W) - (j % W), Math.floor(i / W) - Math.floor(j / W)); if (d < best) { best = d; r = [a, b, i % W, Math.floor(i / W), j % W, Math.floor(j / W)]; } }
    for (let s = 1; s < best * 2; s++) { const q = s / (best * 2), v = terr[Math.floor(r[3] + 0.5 + (r[5] - r[3]) * q) * W + Math.floor(r[2] + 0.5 + (r[4] - r[2]) * q)]; if (v >= 0 && v !== a && v !== b) { console.log(`  route ${text} crosses ${terrs[v].en}`); break; } }
    if (after.has(Math.min(a, b) * 100 + Math.max(a, b))) console.log(`  route ${text}: already neighbours`);
    return r;
  });
  const small = area.map((a, n) => [terrs[n].en, a]).filter(([, a]) => a < least * 0.9);
  console.log(`${key}: ${size} territories, ${A.zones.length} zones, ${W}x${H}, least ${Math.round(least)}${small.length ? ', small: ' + small.map((s) => s.join(' ')).join(', ') : ''}`);
  return { en: A.en, it: A.it, W, H, zones: A.zones.map(([en, it, l]) => [en, it, l.length]), names: terrs.map((t) => [t.en, t.it]), sea, cells: RLE.pack(terr) };
}

const out = Object.entries(ATLAS).map(([k, A]) => [k, build(k, A)]);
writeFileSync(new URL('../public/worlds.js', import.meta.url), `// Generated by scripts/build-worlds.mjs from Natural Earth (public domain). Do not edit by hand.\nexport const WORLDS = {\n${out.map(([k, m]) => `  ${k}: ${JSON.stringify(m)},`).join('\n')}\n};\n`);
