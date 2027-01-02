// Map generator: the same seed and size give the same map on every device, so a room only has to
// share those two values. To stay identical across browsers it uses integer hashing, + - * / and
// Math.sqrt only (sin, pow, exp... may differ in the last bits between JavaScript engines).
//
// How: continents grow from scattered centres on a grid of cells, kept apart by a strip of sea;
// each one is divided into territories of similar area (geodesic Lloyd relaxation); the borders
// are traced along the grid and smoothed as a shared net, so neighbours always fit together;
// sea routes join the continents (a minimum spanning tree plus a few extra ones).
import { cleanText } from './nick.js';
import { WORLDS } from './worlds.js';

export const SIZE_MIN = 18;
export const SIZE_MAX = 90;
export const PRESETS = { small: 24, medium: 42, large: 60, huge: 84 };
// at least five territories each, or the game is over before it starts
export const minSize = (players) => Math.max(SIZE_MIN, players * 5);
export const clampSize = (size, players = 2) => Math.min(SIZE_MAX, Math.max(minSize(players), Math.round(Number(size)) || PRESETS.medium));
export const continentCount = (size) => Math.round(1.2 + size / 8.5);

const CELLS = 260;     // grid cells per territory
const GAP = 4;         // sea between continents, in cells
const MARGIN = 7;      // sea around the map

// --- deterministic randomness -----------------------------------------------------------------
export function hashSeed(s) {
  let h = 2166136261;
  for (const ch of String(s)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}
export function rngFrom(seed) {   // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
function noiseField(seed, step) { // smooth value noise, 0..1
  const at = (i, j) => {
    let h = Math.imul(i + 374761, 668265263) ^ Math.imul(j + 1274126, 2246822519) ^ seed;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  return (x, y) => {
    const fx = x / step, fy = y / step, i = Math.floor(fx), j = Math.floor(fy);
    const u = fx - i, v = fy - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
    const a = at(i, j) * (1 - su) + at(i + 1, j) * su, b = at(i, j + 1) * (1 - su) + at(i + 1, j + 1) * su;
    return a * (1 - sv) + b * sv;
  };
}

class Heap { // binary min-heap; ties resolved by value, so the order never depends on the engine
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  less(i, j) { return this.k[i] < this.k[j] || (this.k[i] === this.k[j] && this.v[i] < this.v[j]); }
  swap(i, j) { const { k, v } = this; [k[i], k[j]] = [k[j], k[i]]; [v[i], v[j]] = [v[j], v[i]]; }
  push(key, val) {
    this.k.push(key); this.v.push(val);
    let i = this.k.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (!this.less(i, p)) break; this.swap(i, p); i = p; }
  }
  pop() {
    const top = [this.k[0], this.v[0]], n = this.k.length - 1;
    this.swap(0, n); this.k.pop(); this.v.pop();
    for (let i = 0; ;) {
      let m = i; const l = 2 * i + 1, r = l + 1;
      if (l < n && this.less(l, m)) m = l;
      if (r < n && this.less(r, m)) m = r;
      if (m === i) break;
      this.swap(i, m); i = m;
    }
    return top;
  }
}

// --- names ------------------------------------------------------------------------------------
const HEADS = ['Al', 'Ar', 'Bel', 'Bor', 'Bran', 'Cal', 'Cor', 'Dal', 'Dor', 'El', 'Fal', 'Fen', 'Gal', 'Gor', 'Hal', 'Il', 'Kar', 'Kel', 'Lan', 'Lor', 'Mar', 'Mel', 'Mor', 'Nar', 'Nev', 'Or', 'Os', 'Pal', 'Per', 'Quer', 'Ral', 'Ros', 'Sar', 'Sel', 'Sol', 'Tal', 'Tor', 'Ul', 'Val', 'Ver', 'Vol', 'Zar', 'Zel'];
const MIDS = ['a', 'e', 'i', 'o', 'u', 'an', 'en', 'in', 'or', 'ar', 'av', 'ev', 'ad', 'ed', 'im', 'om', 'al', 'el'];
const TAILS = [['ia', 'aria', 'ania'], ['mark', 'gard', 'heim'], ['esh', 'ash', 'ur'], ['ona', 'ena', 'ola'], ['os', 'is', 'eus'], ['dal', 'vik', 'holm'], ['etto', 'ara', 'igo'], ['ya', 'ova', 'insk'], ['ir', 'oth', 'und'], ['aza', 'ila', 'oma'], ['wen', 'dor', 'lyn']];
const LANDS = ['ia', 'land', 'ea', 'ara', 'una', 'eth'];
function namer(rand) {
  const used = new Set();
  const pick = (a) => a[Math.floor(rand() * a.length)];
  return (tails) => {
    for (let n = 0; ; n++) {
      const name = pick(HEADS) + (rand() < 0.55 || n > 20 ? pick(MIDS) + pick(['l', 'n', 'r', 's', 't', 'd', 'm']) : '') + pick(tails);
      if (name.length <= 10 && !used.has(name) && !/(.)\1\1/.test(name)) { used.add(name); return name; }
    }
  };
}

const N4 = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const N8 = [...N4, [1, 1], [-1, 1], [-1, -1], [1, -1]];

// --- continents -----------------------------------------------------------------------------
function growContinents(rand, seed, size) {
  const K = continentCount(size);
  const weights = Array.from({ length: K }, () => 0.55 + rand());
  const sum = weights.reduce((a, b) => a + b, 0);
  const counts = weights.map((w) => Math.max(3, Math.floor((w / sum) * size)));
  for (let d = size - counts.reduce((a, b) => a + b, 0); d !== 0;) {
    const i = Math.floor(rand() * K);
    if (d > 0) { counts[i]++; d--; } else if (counts[i] > 3) { counts[i]--; d++; }
  }
  const total = size * CELLS / 0.5;
  const W = Math.round(Math.sqrt(total * 1.6)), H = Math.round(W / 1.6);
  // centres: pushed apart until each continent has room around it
  const R = counts.map((n) => Math.sqrt((n * CELLS) / 3.14159));
  const C = counts.map(() => [W * (0.1 + 0.8 * rand()), H * (0.1 + 0.8 * rand())]);
  for (let it = 0; it < 260; it++) {
    for (let i = 0; i < K; i++) {
      for (let j = i + 1; j < K; j++) {
        const dx = C[j][0] - C[i][0] || 0.1, dy = C[j][1] - C[i][1] || 0.1, d = Math.sqrt(dx * dx + dy * dy), want = (R[i] + R[j] + GAP) * 1.04;
        if (d >= want) continue;
        const f = ((want - d) / d) * 0.25;
        C[i][0] -= dx * f; C[i][1] -= dy * f; C[j][0] += dx * f; C[j][1] += dy * f;
      }
      const m = R[i] * 0.8 + MARGIN;
      C[i][0] = Math.min(W - m, Math.max(m, C[i][0])); C[i][1] = Math.min(H - m, Math.max(m, C[i][1]));
    }
  }
  const land = new Int16Array(W * H).fill(-1);
  const coarse = noiseField(seed ^ 0x51ed27, 17), fine = noiseField(seed ^ 0x9e3779, 6);
  const disc = [];
  for (let y = -GAP; y <= GAP; y++) for (let x = -GAP; x <= GAP; x++) if (x * x + y * y <= GAP * GAP) disc.push([x, y]);
  const inside = (x, y) => { // an uneven edge, so coasts do not end in straight lines
    const m = MARGIN + 10 * coarse(x + 500, y + 500);
    return x >= m && y >= m && x < W - m && y < H - m;
  };
  const clear = (x, y, c) => disc.every(([dx, dy]) => { const v = land[(y + dy) * W + x + dx]; return v < 0 || v === c; });
  // all continents grow together; a cell's turn depends on its distance, bent by the noise
  const heap = new Heap(), left = counts.map((n) => n * CELLS), M = W * H;
  const key = (x, y, c) => {
    const dx = x - C[c][0], dy = y - C[c][1];
    return (Math.sqrt(dx * dx + dy * dy) / R[c]) * (0.45 + 0.85 * coarse(x, y) + 0.3 * fine(x, y));
  };
  const seen = new Uint8Array(M * K);
  C.forEach(([x, y], c) => { const i = Math.floor(y) * W + Math.floor(x); seen[c * M + i] = 1; heap.push(0, c * M + i); });
  while (heap.size) {
    const v = heap.pop()[1], c = Math.floor(v / M), i = v % M, x = i % W, y = (i - x) / W;
    if (!left[c] || land[i] >= 0 || !inside(x, y) || !clear(x, y, c)) continue;
    land[i] = c; left[c]--;
    for (const [dx, dy] of N4) {
      const j = i + dy * W + dx;
      if (!seen[c * M + j]) { seen[c * M + j] = 1; heap.push(key(x + dx, y + dy, c), c * M + j); }
    }
  }
  // round off one-cell spikes and fill one-cell notches
  for (let pass = 0; pass < 3; pass++) {
    const src = land.slice();
    for (let y = MARGIN - 1; y < H - MARGIN + 1; y++) for (let x = MARGIN - 1; x < W - MARGIN + 1; x++) {
      const i = y * W + x;
      let n = 0, c = -1;
      for (const [dx, dy] of N8) { const v = src[i + dy * W + dx]; if (v >= 0) { n++; c = v; } }
      if (src[i] >= 0 && n <= 3) land[i] = -1;
      else if (src[i] < 0 && n >= 5 && clear(x, y, c)) land[i] = c;
    }
  }
  // lakes become land; then keep the largest piece of each continent
  const open = new Uint8Array(M), stack = [0];
  open[0] = 1;
  while (stack.length) {
    const i = stack.pop(), x = i % W, y = (i - x) / W;
    for (const [dx, dy] of N4) {
      const a = x + dx, b = y + dy, j = b * W + a;
      if (a >= 0 && b >= 0 && a < W && b < H && !open[j] && land[j] < 0) { open[j] = 1; stack.push(j); }
    }
  }
  for (let i = 0; i < M; i++) if (land[i] < 0 && !open[i]) land[i] = land[i - 1];
  const comp = new Int32Array(M).fill(-1), best = counts.map(() => [-1, 0]);
  for (let s = 0, id = 0; s < M; s++) {
    if (land[s] < 0 || comp[s] >= 0) continue;
    const c = land[s], q = [s];
    comp[s] = id;
    for (let h = 0; h < q.length; h++) for (const [dx, dy] of N4) { const j = q[h] + dy * W + dx; if (land[j] === c && comp[j] < 0) { comp[j] = id; q.push(j); } }
    if (q.length > best[c][1]) best[c] = [id, q.length];
    id++;
  }
  for (let i = 0; i < M; i++) if (land[i] >= 0 && comp[i] !== best[land[i]][0]) land[i] = -1;
  return { W, H, land, counts };
}

// --- territories -----------------------------------------------------------------------------
function splitContinents(rand, seed, { W, H, land, counts }) {
  const M = W * H, terr = new Int16Array(M).fill(-1), dist = new Float64Array(M);
  const rough = noiseField(seed ^ 0x2f6b1d, 5);
  let first = 0;
  for (let c = 0; c < counts.length; c++) {
    const n = counts[c], cells = [];
    for (let i = 0; i < M; i++) if (land[i] === c) cells.push(i);
    if (cells.length < n * CELLS * 0.45) return null;
    const avg = cells.length / n;
    // seeds as far as possible from each other
    const seeds = [cells[Math.floor(rand() * cells.length)]];
    const d2 = (i, j) => { const dx = (i % W) - (j % W), dy = Math.floor(i / W) - Math.floor(j / W); return dx * dx + dy * dy; };
    while (seeds.length < n) {
      let far = cells[0], fd = -1;
      for (const i of cells) { let m = Infinity; for (const s of seeds) m = Math.min(m, d2(i, s)); m *= 0.7 + 0.3 * rough(i % W, Math.floor(i / W)); if (m > fd) { fd = m; far = i; } }
      seeds.push(far);
    }
    const offset = new Array(n).fill(0);
    let area;
    for (let it = 0; it < 14; it++) {
      for (const i of cells) { terr[i] = -1; dist[i] = Infinity; }
      const heap = new Heap();
      seeds.forEach((s, k) => { dist[s] = offset[k]; terr[s] = first + k; heap.push(offset[k], s); });
      while (heap.size) {
        const [d, i] = heap.pop();
        if (d > dist[i]) continue;
        const x = i % W, y = (i - x) / W;
        for (let k = 0; k < 4; k++) {
          const j = i + N4[k][1] * W + N4[k][0];
          if (land[j] !== c) continue;
          const nd = d + 0.55 + 0.9 * rough(x + N4[k][0], y + N4[k][1]);
          if (nd < dist[j]) { dist[j] = nd; terr[j] = terr[i]; heap.push(nd, j); }
        }
      }
      area = new Array(n).fill(0);
      const sx = new Array(n).fill(0), sy = new Array(n).fill(0);
      for (const i of cells) { const k = terr[i] - first; area[k]++; sx[k] += i % W; sy[k] += Math.floor(i / W); }
      if (it === 13) break;
      const near = new Array(n).fill(Infinity);
      for (const i of cells) {
        const k = terr[i] - first, dx = (i % W) - sx[k] / area[k], dy = Math.floor(i / W) - sy[k] / area[k], d = dx * dx + dy * dy;
        if (d < near[k]) { near[k] = d; seeds[k] = i; }
      }
      for (let k = 0; k < n; k++) offset[k] = Math.max(-3, Math.min(3, offset[k] + 1.6 * (area[k] / avg - 1)));
      const low = Math.min(...offset);
      for (let k = 0; k < n; k++) offset[k] -= low;
    }
    if (Math.min(...area) < avg * 0.4) return null;
    first += n;
  }
  return terr;
}

// --- borders ----------------------------------------------------------------------------------
// Each border point belongs to every territory that touches it, and is smoothed only once.
// `fences` are the land borders between two zones, which only the real maps have.
function traceBorders(W, H, terr, size, contOf) {
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : terr[y * W + x]);
  const CW = W + 1;
  const px = new Map(), links = new Map(), fences = [];
  const fence = (t, o, a, b) => { if (t >= 0 && o >= 0 && contOf[t] !== contOf[o]) fences.push([a, b]); };
  const link = (a, b) => { (links.get(a) || links.set(a, []).get(a)).push(b); (links.get(b) || links.set(b, []).get(b)).push(a); };
  const edges = Array.from({ length: size }, () => new Map()); // per territory: corner -> [[corner, direction]]
  const add = (t, a, b, dir) => { const m = edges[t]; if (m.has(a)) m.get(a).push([b, dir]); else m.set(a, [[b, dir]]); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = at(x, y), c = y * CW + x, right = at(x + 1, y), below = at(x, y + 1);
    if (t >= 0) {
      if (at(x, y - 1) !== t) add(t, c, c + 1, 0);
      if (right !== t) add(t, c + 1, c + 1 + CW, 1);
      if (below !== t) add(t, c + 1 + CW, c + CW, 2);
      if (at(x - 1, y) !== t) add(t, c + CW, c, 3);
    }
    if (right !== t) { link(c + 1, c + 1 + CW); fence(t, right, c + 1, c + 1 + CW); }
    if (below !== t) { link(c + CW, c + 1 + CW); fence(t, below, c + CW, c + 1 + CW); }
  }
  for (const c of links.keys()) px.set(c, [c % CW, Math.floor(c / CW)]);
  for (let it = 0; it < 7; it++) {
    const next = new Map();
    for (const [c, n] of links) {
      const p = px.get(c), w = n.length === 2 ? 0.25 : 0.1;
      let x = p[0] * (1 - w * n.length), y = p[1] * (1 - w * n.length);
      for (const o of n) { const q = px.get(o); x += q[0] * w; y += q[1] * w; }
      next.set(c, [x, y]);
    }
    for (const [c, p] of next) px.set(c, p);
  }
  const signed = (l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  const loops = edges.map((m) => {
    const loops = [];
    while (m.size) {
      const start = m.keys().next().value, loop = [];
      let at = start, dir = -1;
      do {
        const out = m.get(at);
        // where two corners of the territory meet, turn right: stay along the same cell
        let pick = 0;
        if (out.length > 1 && dir >= 0) pick = Math.max(0, out.findIndex((o) => o[1] === (dir + 1) % 4));
        const [to, d] = out.splice(pick, 1)[0];
        if (!out.length) m.delete(at);
        loop.push(px.get(at));
        at = to; dir = d;
      } while (at !== start);
      loops.push(loop);
    }
    return loops.sort((a, b) => Math.abs(signed(b)) - Math.abs(signed(a))); // the outline first, then any holes and islands
  });
  return { loops, signed, fences: fences.map(([a, b]) => [px.get(a), px.get(b)]) };
}
// A country may have islands: each piece of land with its own holes. Holes run the other way round.
function piecesOf(loops, signed) {
  const way = signed(loops[0]) > 0, inside = ([x, y], l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const [ax, ay] = l[i], [bx, by] = l[j]; if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c; } return c; };
  const pieces = loops.filter((l) => signed(l) > 0 === way).map((l) => [l]);
  for (const l of loops) if (signed(l) > 0 !== way) (pieces.find((p) => inside(l[0], p[0])) || pieces[0]).push(l);
  return pieces;
}

// distance (in cells, chamfer) of every cell from the nearest one where `stop` is true
function distanceField(W, H, stop) {
  const d = new Float32Array(W * H);
  for (let i = 0; i < d.length; i++) d[i] = stop(i) ? 0 : 1e6;
  const relax = (i, x, y, list) => { for (const [dx, dy, w] of list) { const a = x + dx, b = y + dy; if (a >= 0 && b >= 0 && a < W && b < H) d[i] = Math.min(d[i], d[b * W + a] + w); } };
  const fwd = [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.4], [1, -1, 1.4]], back = [[1, 0, 1], [0, 1, 1], [1, 1, 1.4], [-1, 1, 1.4]];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) relax(y * W + x, x, y, fwd);
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) relax(y * W + x, x, y, back);
  return d;
}

// --- sea routes --------------------------------------------------------------------------------
function seaRoutes(W, terr, contOf, K) {
  const coast = contOf.map(() => []);
  for (let i = W; i < terr.length - W; i++) if (terr[i] >= 0 && N4.some(([dx, dy]) => terr[i + dy * W + dx] < 0)) coast[terr[i]].push(i);
  const cand = [];
  for (let a = 0; a < contOf.length; a++) for (let b = a + 1; b < contOf.length; b++) {
    if (contOf[a] === contOf[b] || !coast[a].length || !coast[b].length) continue; // (inland)
    let best = Infinity, pa = 0, pb = 0;
    for (const i of coast[a]) { const ix = i % W, iy = (i - ix) / W; for (const j of coast[b]) { const jx = j % W, dx = ix - jx, dy = iy - (j - jx) / W, d = dx * dx + dy * dy; if (d < best) { best = d; pa = i; pb = j; } } }
    const r = { a, b, d: Math.sqrt(best), ax: (pa % W) + 0.5, ay: Math.floor(pa / W) + 0.5, bx: (pb % W) + 0.5, by: Math.floor(pb / W) + 0.5 };
    const steps = Math.ceil(r.d * 2);
    let overLand = false;
    for (let k = 1; k < steps; k++) {
      const v = terr[Math.floor(r.ay + ((r.by - r.ay) * k) / steps) * W + Math.floor(r.ax + ((r.bx - r.ax) * k) / steps)];
      if (v >= 0 && v !== a && v !== b) { overLand = true; break; }
    }
    if (!overLand) cand.push(r);
  }
  cand.sort((p, q) => p.d - q.d || p.a - q.a || p.b - q.b);
  const side = (ax, ay, bx, by, x, y) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
  const cross = (p, q) => side(p.ax, p.ay, p.bx, p.by, q.ax, q.ay) * side(p.ax, p.ay, p.bx, p.by, q.bx, q.by) < 0
    && side(q.ax, q.ay, q.bx, q.by, p.ax, p.ay) * side(q.ax, q.ay, q.bx, q.by, p.bx, p.by) < 0;
  const routes = [], group = Array.from({ length: K }, (_, i) => i), uses = contOf.map(() => 0), pairs = new Map();
  const pairKey = (r) => contOf[r.a] * K + contOf[r.b];
  const take = (r) => { routes.push(r); uses[r.a]++; uses[r.b]++; pairs.set(pairKey(r), (pairs.get(pairKey(r)) || 0) + 1); };
  for (const r of cand) { // spanning tree
    const ga = group[contOf[r.a]], gb = group[contOf[r.b]];
    if (ga === gb || routes.some((o) => cross(o, r))) continue;
    take(r);
    for (let i = 0; i < K; i++) if (group[i] === gb) group[i] = ga;
  }
  if (group.some((g) => g !== group[0])) return null;
  const limit = Math.max(16, routes[routes.length - 1].d * 1.15), want = Math.round(K * 1.8);
  for (const strict of [true, false]) for (const r of cand) { // extra routes: new pairs of continents first
    if (routes.length >= want || r.d > limit) break;
    if (routes.includes(r) || uses[r.a] > 1 || uses[r.b] > 1 || (pairs.get(pairKey(r)) || 0) >= (strict ? 1 : 2) || routes.some((o) => cross(o, r))) continue;
    take(r);
  }
  return routes;
}

function attempt(seed, size) {
  const rand = rngFrom(seed);
  const grown = growContinents(rand, seed, size);
  const terr = splitContinents(rand, seed, grown);
  if (!terr) return null;
  return finish(grown, terr, size, namer(rand));
}

// From a grid of cells, each with its territory, to the map. `given`: a real map, which brings its own sea routes.
function finish({ W, H, counts }, terr, size, name, given = null) {
  const K = counts.length;
  const contOf = counts.flatMap((n, c) => new Array(n).fill(c));
  // land borders: a few cells at least, so what touches on screen is what counts
  const shared = new Map();
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const i = y * W + x, a = terr[i];
    if (a < 0) continue;
    for (const j of [i + 1, i + W]) { const b = terr[j]; if (b >= 0 && b !== a) { const k = Math.min(a, b) * size + Math.max(a, b); shared.set(k, (shared.get(k) || 0) + 1); } }
  }
  const adj = Array.from({ length: size }, () => new Set());
  for (const [k, n] of shared) { if (n < 3) continue; const a = Math.floor(k / size), b = k % size; adj[a].add(b); adj[b].add(a); }
  const routes = given ? given.sea.map(([a, b, ax, ay, bx, by]) => ({ a, b, d: Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by)), ax: ax + 0.5, ay: ay + 0.5, bx: bx + 0.5, by: by + 0.5 })) : seaRoutes(W, terr, contOf, K);
  if (!routes) return null;
  for (const r of routes) { adj[r.a].add(r.b); adj[r.b].add(r.a); }
  const seen = new Set([0]), q = [0];
  for (let h = 0; h < q.length; h++) for (const n of adj[q[h]]) if (!seen.has(n)) { seen.add(n); q.push(n); }
  if (seen.size !== size) return null;

  const { loops, signed, fences } = traceBorders(W, H, terr, size, contOf);
  // where the armies stand: the point farthest from the borders
  const inner = distanceField(W, H, (i) => { const x = i % W; return terr[i] < 0 || x === 0 || x === W - 1 || i < W || i >= W * (H - 1) || N4.some(([dx, dy]) => terr[i + dy * W + dx] !== terr[i]); });
  const spot = Array.from({ length: size }, () => [-1, 0]);
  for (let i = 0; i < terr.length; i++) if (terr[i] >= 0 && inner[i] > spot[terr[i]][0]) spot[terr[i]] = [inner[i], i];
  if (given) { // real countries come in all shapes: move the armies apart where they would overlap
    const R = 0.0142 * Math.max(W, 1.6 * H), cellsOf = contOf.map(() => []), far = (i, j) => { const dx = (i % W) - (j % W), dy = Math.floor(i / W) - Math.floor(j / W); return Math.sqrt(dx * dx + dy * dy); };
    for (let i = 0; i < terr.length; i++) if (terr[i] >= 0) cellsOf[terr[i]].push(i);
    for (let pass = 0; pass < 4; pass++) spot.forEach(([, at], t) => {
      const others = spot.flatMap(([, o], k) => (k !== t && far(o, at) < 6 * R ? [o] : []));
      const score = (i) => Math.min(inner[i], R) + 1.5 * Math.min(0, ...others.map((o) => far(i, o) - 2 * R));
      let best = at, top = score(at);
      for (const i of cellsOf[t]) { const s = score(i); if (s > top + 1e-9) { top = s; best = i; } }
      spot[t] = [inner[best], best];
    });
  }
  const pieces = given && loops.map((l) => piecesOf(l, signed));
  const continents = counts.map((n, c) => {
    const ids = contOf.flatMap((k, t) => (k === c ? [t] : []));
    const borders = ids.filter((t) => [...adj[t]].some((o) => contOf[o] !== c)).length;
    return { id: c, name: given ? '' : name(LANDS), territories: ids, borders, bonus: Math.max(2, Math.round(n * 0.35 + borders * 0.6)) };
  });
  const territories = contOf.map((c, t) => ({
    id: t, name: given ? '' : name(TAILS[c % TAILS.length]), continent: c, adj: [...adj[t]].sort((a, b) => a - b),
    x: (spot[t][1] % W) + 0.5, y: Math.floor(spot[t][1] / W) + 0.5, room: spot[t][0], loops: loops[t], ...(given && { pieces: pieces[t] }),
  }));
  if (given) { given.zones.forEach(([en, it], c) => Object.assign(continents[c], { name: en, it })); given.names.forEach(([en, it], t) => Object.assign(territories[t], { name: en, it })); }
  // which continent the water near a coast belongs to (-1 in the open sea)
  const shore = new Int8Array(W * H).fill(-1);
  let wave = [];
  for (let i = 0; i < terr.length; i++) if (terr[i] >= 0) { shore[i] = contOf[terr[i]]; wave.push(i); }
  for (let step = 0; step < 5; step++) {
    const next = [];
    for (const i of wave) for (const [dx, dy] of N4) { const j = i + dy * W + dx; if (j >= 0 && j < shore.length && shore[j] < 0) { shore[j] = shore[i]; next.push(j); } }
    wave = next;
  }
  return { W, H, cells: terr, territories, continents, routes, sea: distanceField(W, H, (i) => terr[i] >= 0), shore, ...(given && { fences }) };
}

// --- real maps ---------------------------------------------------------------------------------------
// They go by a seed of their own, "@europe", so rooms, links and saved games need nothing new.
// Cells are kept as pairs of characters: a territory (the first is the sea) and how many cells in a row.
const CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
export const RLE = {
  pack(terr) { let s = ''; for (let i = 0; i < terr.length;) { let n = 1; while (n < 63 && terr[i + n] === terr[i]) n++; s += CHARS[terr[i] + 1] + CHARS[n]; i += n; } return s; },
  unpack(s, size) { const terr = new Int16Array(size); for (let i = 0, k = 0; k < s.length; k += 2) { const v = CHARS.indexOf(s[k]) - 1, n = CHARS.indexOf(s[k + 1]); terr.fill(v, i, i + n); i += n; } return terr; },
};
export const WORLD_KEYS = Object.keys(WORLDS);
export const worldOf = (seed) => (typeof seed === 'string' && seed[0] === '@' && Object.hasOwn(WORLDS, seed.slice(1)) ? WORLDS[seed.slice(1)] : null);
// how many territories this seed really gives: a real map has its own number, whatever was asked for
export const sizeFor = (seed, size, players = 2) => worldOf(seed)?.names.length ?? clampSize(size, players);

const cache = new Map();
const keep = (id, map) => { cache.set(id, map); if (cache.size > 40) cache.delete(cache.keys().next().value); return map; };
// `blocked`: the same map with some impassable territories, also always the same for that seed
export function generateMap(seed, size, blocked = false) {
  const id = `${seed}/${worldOf(seed)?.names.length ?? size}`;
  if (blocked) return cache.get(id + '/blocked') || keep(id + '/blocked', withBlocked(generateMap(seed, size), id));
  if (cache.has(id)) return cache.get(id);
  const world = worldOf(seed);
  if (world) return keep(id, { seed, size: world.names.length, playable: world.names.length, real: true, ...finish({ W: world.W, H: world.H, counts: world.zones.map((z) => z[2]) }, RLE.unpack(world.cells, world.W * world.H), world.names.length, null, world) });
  for (let n = 0; n < 60; n++) {
    const m = attempt(hashSeed(`${id}/${n}`), size);
    if (!m) continue;
    return keep(id, { seed: String(seed), size, playable: size, ...m });
  }
  throw new Error(`no map for seed ${seed}, size ${size}`);
}

// About one territory in ten becomes impassable. The others stay connected, and every continent keeps
// at least three territories. Blocked ones keep their place in the list, but nothing borders them.
function withBlocked(m, id) {
  const rand = rngFrom(hashSeed(`${id}/blocked`)), want = Math.max(1, Math.round(m.size / 10)), out = new Set();
  const order = m.territories.map((t) => t.id);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const left = m.continents.map((c) => c.territories.length);
  const joined = () => {
    const seen = new Set([order.find((t) => !out.has(t))]);
    for (const t of seen) for (const o of m.territories[t].adj) if (!out.has(o)) seen.add(o);
    return seen.size === m.size - out.size;
  };
  for (const t of order) {
    if (out.size >= want) break;
    const c = m.territories[t].continent;
    if (left[c] <= 3 || m.territories[t].adj.some((o) => out.has(o))) continue;
    out.add(t);
    if (joined()) left[c]--; else out.delete(t);
  }
  const territories = m.territories.map((t) => ({ ...t, blocked: out.has(t.id), adj: out.has(t.id) ? [] : t.adj.filter((o) => !out.has(o)) }));
  const continents = m.continents.map((c) => {
    const ids = c.territories.filter((t) => !out.has(t)), borders = ids.filter((t) => territories[t].adj.some((o) => territories[o].continent !== c.id)).length;
    return { ...c, territories: ids, borders, bonus: Math.max(2, Math.round(ids.length * 0.35 + borders * 0.6)) };
  });
  const routes = m.routes.filter((r) => !out.has(r.a) && !out.has(r.b));
  return { ...m, playable: m.size - out.size, territories, continents, routes };
}

// A seed is any short text ("20270101", "casa di Ada"); capitals count. The same seed with another
// size is another map. Changing the generator changes the map of every seed: see the test.
export const SEED_MAX = 12;
export const cleanSeed = (s) => cleanText(s, SEED_MAX);
export const validSeed = (s) => typeof s === 'string' && s !== '' && cleanSeed(s) === s;
export function newSeed() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => abc[b % abc.length]).join('');
}
