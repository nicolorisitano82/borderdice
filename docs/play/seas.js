// The sea split into zones, for games with special forces. Whole numbers only, so a seed gives the same
// zones on every computer, and nothing here changes the land. On real maps the zones are placed by hand.
// name, Italian name, then one or more starting points; `dry`: outlines of land that the map leaves out.
const REAL = {
  europe: { dry: [[172, 12, 219, 0, 219, 190, 138, 190, 128, 166, 138, 155, 152, 153, 168, 148, 168, 134, 199, 134, 211, 76, 190, 62]], zones: [['Norwegian Sea', 'Mare di Norvegia', 58, 48], ['North Sea', 'Mare del Nord', 62, 88], ['Baltic Sea', 'Mar Baltico', 102, 86, 104, 60], ['Barents Sea', 'Mare di Barents', 128, 14], ['Atlantic Ocean', 'Oceano Atlantico', 20, 116, 5, 160], ['Western Mediterranean', 'Mediterraneo occidentale', 56, 162], ['Ionian Sea', 'Mar Ionio', 100, 176, 92, 148], ['Aegean Sea', 'Mar Egeo', 125, 172], ['Black Sea', 'Mar Nero', 152, 144]] },
  asia: { dry: [[0, 0, 44, 0, 74, 46, 63, 72, 63, 84, 46, 84, 46, 110, 38, 108, 36, 92, 9, 110, 12, 158, 0, 168]], zones: [['Arctic Ocean', 'Mar Glaciale Artico', 108, 18], ['Bering Sea', 'Mare di Bering', 180, 26], ['Sea of Okhotsk', 'Mare di Ochotsk', 161, 54, 180, 64], ['Sea of Japan', 'Mar del Giappone', 172, 92], ['East China Sea', 'Mar Cinese Orientale', 172, 122], ['South China Sea', 'Mar Cinese Meridionale', 154, 166], ['Celebes Sea', 'Mar di Celebes', 176, 177], ['Java Sea', 'Mar di Giava', 145, 196], ['Bay of Bengal', 'Golfo del Bengala', 106, 168], ['Arabian Sea', 'Mar Arabico', 50, 166]] },
  africa: { dry: [[146, 0, 198, 0, 198, 64, 178, 70, 160, 42, 147, 24]], zones: [['Mediterranean Sea', 'Mar Mediterraneo', 106, 9], ['Red Sea', 'Mar Rosso', 160, 52], ['Arabian Sea', 'Mar Arabico', 189, 96], ['Indian Ocean', 'Oceano Indiano', 176, 140], ['Mozambique Channel', 'Canale di Mozambico', 158, 168], ['Cape Sea', 'Mare del Capo', 146, 201], ['South Atlantic', 'Atlantico meridionale', 58, 166], ['Gulf of Guinea', 'Golfo di Guinea', 52, 112], ['North Atlantic', 'Atlantico settentrionale', 10, 24]] },
  northam: { dry: [[150, 227, 150, 220, 164, 210, 184, 207, 184, 227]], zones: [['Beaufort Sea', 'Mare di Beaufort', 82, 18], ['Hudson Bay', 'Baia di Hudson', 115, 76], ['Labrador Sea', 'Mare del Labrador', 152, 70], ['Gulf of Alaska', "Golfo dell'Alaska", 26, 74], ['Pacific Ocean', 'Oceano Pacifico', 24, 130], ['Gulf of Tehuantepec', 'Golfo di Tehuantepec', 60, 194], ['Gulf of Mexico', 'Golfo del Messico', 110, 175], ['Caribbean Sea', 'Mar dei Caraibi', 152, 203], ['Atlantic Ocean', 'Oceano Atlantico', 166, 142]] },
  southam: { dry: [[0, 0, 32, 0, 20, 14, 0, 20]], zones: [['Caribbean Sea', 'Mar dei Caraibi', 76, 8], ['Equatorial Atlantic', 'Atlantico equatoriale', 140, 32], ['South Atlantic', 'Atlantico meridionale', 152, 138], ['Argentine Sea', 'Mare Argentino', 100, 202], ['Chilean Sea', 'Mare del Cile', 24, 190], ['Peru Basin', 'Bacino del Perù', 20, 116], ['Panama Basin', 'Bacino di Panama', 9, 36]] },
  oceania: { zones: [['Timor Sea', 'Mare di Timor', 28, 46], ['Arafura Sea', 'Mare degli Arafura', 78, 46], ['Bismarck Sea', 'Mare di Bismarck', 106, 13], ['Coral Sea', 'Mar dei Coralli', 134, 62], ['Pacific Ocean', 'Oceano Pacifico', 190, 38], ['South Fiji Basin', 'Bacino delle Figi meridionali', 206, 104], ['Tasman Sea', 'Mar di Tasman', 142, 130], ['Great Australian Bight', 'Grande Baia Australiana', 62, 140], ['Indian Ocean', 'Oceano Indiano', 8, 128]] },
};
const PER = 5;     // on random maps, about one zone for every five territories on the coast
const NEAR = 8;    // starting points stay this close to the land, in cells
const SMALL = 60;  // smaller waters are lakes

const inside = (p, x, y) => { let on = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > y) !== (p[j + 1] > y) && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) on = !on; return on; };
const done = new WeakMap();
// { owner: the zone of each cell (-1: none), zones: [{ id, name, it, coast, adj, x, y, room }] }
export function seasOf(m) {
  if (done.has(m)) return done.get(m);
  const { W, H, cells } = m, N = W * H, real = m.real && REAL[m.seed.slice(1)];
  const near = (i, f) => { const x = i % W; if (x) f(i - 1); if (x < W - 1) f(i + 1); if (i >= W) f(i - W); if (i < N - W) f(i + W); };
  const wet = new Uint8Array(N); for (let i = 0; i < N; i++) wet[i] = cells[i] < 0 && !real?.dry?.some((p) => inside(p, (i % W) + 0.5, Math.floor(i / W) + 0.5)) ? 1 : 0;
  // steps of 5 straight and 7 sideways, so zones come out rounded
  const flood = (seeds) => {
    const d = new Int32Array(N).fill(1e9), o = new Int16Array(N).fill(-1), queue = [];
    seeds.forEach((list, z) => { for (const s of list) { d[s] = 0; o[s] = z; (queue[0] ||= []).push(s); } });
    for (let b = 0; b < queue.length; b++) for (const i of queue[b] || []) {
      if (d[i] !== b) continue;
      const x = i % W, y = Math.floor(i / W);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy, j = Y * W + X, n = b + (dx && dy ? 7 : 5);
        if ((!dx && !dy) || X < 0 || Y < 0 || X >= W || Y >= H || !wet[j] || n >= d[j] || (dx && dy && (!wet[y * W + X] || !wet[Y * W + x]))) continue;
        d[j] = n; o[j] = o[i]; (queue[n] ||= []).push(j);
      }
    }
    return { d, o };
  };
  let seeds;
  if (real) { // each point as given, or the nearest water
    const snap = (x, y) => { let b = -1, bd = 1e9; for (let i = 0; i < N; i++) if (wet[i]) { const q = ((i % W) - x) ** 2 + (Math.floor(i / W) - y) ** 2; if (q < bd) { bd = q; b = i; } } return b; };
    seeds = real.zones.map(([, , ...p]) => p.flatMap((x, k) => (k % 2 ? [] : [snap(x, p[k + 1])])));
  } else {
    const seen = new Uint8Array(N), waters = [], coast = new Set();
    for (let i = 0; i < N; i++) if (wet[i] && !seen[i]) { const q = [i]; seen[i] = 1; for (const k of q) near(k, (j) => { if (wet[j] && !seen[j]) { seen[j] = 1; q.push(j); } }); if (q.length >= SMALL) waters.push(q); }
    for (const q of waters) for (const i of q) near(i, (j) => { if (cells[j] >= 0) coast.add(cells[j]); });
    const shore = waters.flat().filter((i) => m.sea[i] <= NEAR), want = Math.max(waters.length, Math.round(coast.size / PER));
    let at = waters.map((q) => q.find((i) => m.sea[i] <= NEAR));
    while (at.length < want) { const { d } = flood(at.map((s) => [s])); let best = shore[0]; for (const i of shore) if (d[i] < 1e9 && d[i] > d[best]) best = i; at.push(best); }
    for (let k = 0; k < 6; k++) { // each starting point to the middle of its own waters
      const { o } = flood(at.map((s) => [s])), sum = at.map(() => [0, 0, 0]);
      for (const i of shore) if (o[i] >= 0) { const s = sum[o[i]]; s[0] += i % W; s[1] += Math.floor(i / W); s[2]++; }
      const best = at.map((s) => [1e9, s]);
      for (const i of shore) { const z = o[i]; if (z < 0) continue; const dx = (i % W) - Math.floor(sum[z][0] / sum[z][2]), dy = Math.floor(i / W) - Math.floor(sum[z][1] / sum[z][2]), q = dx * dx + dy * dy; if (q < best[z][0]) best[z] = [q, i]; }
      at = best.map((b) => b[1]);
    }
    seeds = at.map((s) => [s]);
  }
  const owner = flood(seeds).o, zones = seeds.map((_, id) => ({ id, name: real ? real.zones[id][0] : '', it: real ? real.zones[id][1] : '', adj: new Set(), touch: new Map(), x: 0, y: 0, room: 0 }));
  for (let i = 0; i < N; i++) if (owner[i] >= 0) near(i, (j) => { const z = zones[owner[i]]; if (cells[j] >= 0) z.touch.set(cells[j], (z.touch.get(cells[j]) || 0) + 1); else if (owner[j] >= 0 && owner[j] !== owner[i]) z.adj.add(owner[j]); });
  // fleets stand where there is most room
  const edge = new Int32Array(N).fill(1e9), q = [];
  for (let i = 0; i < N; i++) { const x = i % W; let on = owner[i] < 0 || !x || x === W - 1 || i < W || i >= N - W; near(i, (j) => { if (owner[j] !== owner[i]) on = true; }); if (on) { edge[i] = 0; q.push(i); } }
  for (const i of q) near(i, (j) => { if (edge[j] > edge[i] + 1) { edge[j] = edge[i] + 1; q.push(j); } });
  for (let i = 0; i < N; i++) { const z = zones[owner[i]]; if (z && edge[i] > z.room) { z.room = edge[i]; z.x = (i % W) + 0.5; z.y = Math.floor(i / W) + 0.5; } }
  const taken = new Set();
  for (const z of zones) {
    const by = [...z.touch].filter(([t]) => !m.territories[t].blocked).sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([t]) => t);
    if (!real) { // the sea of the land it washes most; the next ones are gulfs, named after a territory
      const c = by.map((t) => m.continents[m.territories[t].continent].name).find((n) => !taken.has(n)), t = by.map((i) => m.territories[i].name).find((n) => !taken.has(n)), n = c || t || '';
      taken.add(n); z.name = c ? `Sea of ${n}` : `Gulf of ${n}`; z.it = c ? `Mare di ${n}` : `Golfo di ${n}`;
    }
    z.coast = by.sort((a, b) => a - b); z.adj = [...z.adj].sort((a, b) => a - b); delete z.touch;
  }
  const out = { owner, zones };
  done.set(m, out);
  return out;
}
