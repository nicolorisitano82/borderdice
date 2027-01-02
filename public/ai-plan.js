// How the two strongest levels think: not one attack at a time but whole campaigns. A position gets a
// score, a campaign is a chain of attacks by one army, and it is worth starting only when the position
// it is expected to leave is better than the present one. Nothing here is known only to other players.
import { mapOf, losses, activeMission, barred, allied, missionProgress } from './engine.js';
import { hasTank } from './arms.js';

const INCOME = 3.2;      // how many turns of income count
const CARD = 1.9;       // what a card is worth, in armies
const UNSEEN = 3;       // armies expected under the fog

// chance to win with `a` attackers against `d`, and how many are left on average when it goes well
const MEMO = new Map();
function clash(a, d, tank) {
  if (d <= 0) return [1, a];
  if (a <= 0) return [0, 0];
  const k = Math.max(a, d) > 50 ? 50 / Math.max(a, d) : 1, x = Math.max(1, Math.round(a * k)), y = Math.max(1, Math.round(d * k)), [p, left] = solve(x, y, tank);
  return [p, p ? left / p / k : 0];
}
function solve(a, d, tank) { // [chance, armies left weighted with the chance]
  if (d <= 0) return [1, a];
  if (a <= 0) return [0, 0];
  const id = a * 100 + d + (tank ? 1e5 : 0); let r = MEMO.get(id);
  if (r) return r;
  const p = losses(Math.min(3, a), Math.min(3, d), tank), n = p.length - 1; r = [0, 0];
  for (let k = 0; k <= n; k++) { const [q, left] = solve(a - k, d - (n - k), tank); r[0] += p[k] * q; r[1] += p[k] * left; }
  MEMO.set(id, r); return r;
}

export function strategist(v, seat, rng = Math.random) {
  const { level, style } = v.players[seat], map = mapOf(v), T = map.territories, N = T.length, n = v.players.length;
  const owner = v.owner.slice(), armies = v.armies.slice(), hand = v.players.map((p) => p.hand ?? 0), m = activeMission(v, seat, v.players[seat].mission);
  for (const t of v.hidden || []) armies[t] = UNSEEN;
  const alive = v.players.map((p) => p.alive), real = v.players.map((p) => p.kind !== 'neutral');
  const ends = v.limit || v.rounds, late = v.endRound > 0 && v.round >= v.endRound - 1, points = ends ? (late ? 1.2 : 0.12) : 0;
  let conquered = !!v.conquered, budget = 0;
  const strength = new Float64Array(n), count = new Int32Array(n), score = new Float64Array(n), held = new Int32Array(n);
  // steps from the front, so that armies left behind walk towards it
  const dist = new Int32Array(N).fill(9), q = [];
  for (let t = 0; t < N; t++) if (owner[t] === seat && T[t].adj.some((o) => owner[o] !== seat)) { dist[t] = 0; q.push(t); }
  for (let h = 0; h < q.length; h++) for (const o of T[q[h]].adj) if (owner[o] === seat && dist[o] > dist[q[h]] + 1) { dist[o] = dist[q[h]] + 1; q.push(o); }

  // the more armies have piled up, the longer the war will be, and the more income counts
  const TURNS = INCOME * Math.max(1, (armies.reduce((a, b) => a + b, 0) / Math.max(1, alive.filter((x, i) => x && real[i]).length) / 30) ** 1.5);
  const danger = new Float64Array(n);
  function threat(t) { // the strongest neighbour that could come in
    danger.fill(0); let most = 0;
    for (const o of T[t].adj) { const p = owner[o]; if (p === owner[t] || p < 0 || !real[p]) continue; danger[p] += (armies[o] - 1) * (allied(v, seat, p) ? 0.3 : 1); if (danger[p] > most) most = danger[p]; }
    return most;
  }
  const land = (k) => Math.max(3, k / 3) + k * 0.25;
  const holds = (t) => { const x = (threat(t) + 1.5) / (armies[t] * 1.6 + 0.5); return 1 / (1 + x * x); };

  function worth() { // from -1 to 1; 10 when the game is won
    strength.fill(0); count.fill(0); score.fill(0); let firm = 0; // territories it can expect to keep
    for (let t = 0; t < N; t++) {
      const p = owner[t]; if (p < 0) continue;
      count[p]++; if (points) score[p] += T[t].adj.length;
      let a = armies[t];
      if (p === seat) { let front = false; for (const o of T[t].adj) if (owner[o] !== seat) { front = true; break; } if (!front) a = 1 + (a - 1) * Math.max(0.3, 0.72 - 0.07 * dist[t]); }
      strength[p] += a;
      if (p === seat) firm += dist[t] > 0 && a < armies[t] ? 1 : 1 - 1.2 * (1 - holds(t));
    }
    let goal = 0;
    for (const c of map.continents) {
      held.fill(0); let top = -1;
      for (const t of c.territories) { const p = owner[t]; if (p >= 0) { held[p]++; if (top < 0 || held[p] > held[top]) top = p; } }
      const size = c.territories.length, mine = held[seat] / size;
      if (m?.k === 'cont') goal += m.c.includes(c.id) ? mine * mine / (m.c.length + m.any) : 0;
      if (top < 0) continue;
      if (held[top] === size) {
        let safe = 0.75;
        if (top === seat) { safe = 1; for (const t of c.territories) if (T[t].adj.some((o) => owner[o] !== seat)) safe *= 0.25 + 0.75 * holds(t); }
        strength[top] += c.bonus * TURNS * safe;
      } else if (mine > 0.4) strength[seat] += c.bonus * mine * mine * mine * 0.9;
    }
    let sum = 0, best = 0, left = 0;
    for (let p = 0; p < n; p++) {
      if (!count[p]) { strength[p] = 0; continue; }
      if (real[p]) { left++; strength[p] += TURNS * land(p === seat ? firm : count[p] * 0.52) + CARD * hand[p]; }
      else strength[p] *= 0.5;
      sum += strength[p]; if (p !== seat && strength[p] > best) best = strength[p];
    }
    if (conquered) { strength[seat] += CARD; sum += CARD; }
    if (left === 1 && count[seat]) return 10;
    let w = strength[seat] / sum - 0.3 * best / sum;
    if (m?.k === 'land' || m?.k === 'land2') { const x = (m.k === 'land2' ? count[seat] * 0.4 + Math.min(m.n, pairs()) * 0.6 : count[seat]) / m.n; if (count[seat] >= m.n && (m.k === 'land' || ready())) return 10; w += 0.25 * x * x; }
    else if (m?.k === 'kill') { if (!count[m.p]) return 10; w += 0.25 * (1 - strength[m.p] / sum); }
    else if (m?.k === 'cont') { if (goal >= 0.999 * m.c.length / (m.c.length + m.any) && won()) return 10; w += 0.25 * goal; }
    if (v.capitals) { let c = 0, all = 0; v.capitals.forEach((t) => { if (t == null) return; all++; if (owner[t] === seat) c += t === v.capitals[seat] ? 0.4 + 0.6 * holds(t) : 1; }); if (c > all - 0.61 && v.capitals.every((t) => t == null || owner[t] === seat)) return 10; w += 0.2 * c / all; }
    if (v.centres) for (const t of v.centres) if (owner[t] === seat) w += 0.006;
    if (points) { let s = 0; for (let p = 0; p < n; p++) if (p !== seat && real[p]) s = Math.max(s, score[p]); w += points * (score[seat] - s) / (score[seat] + s + 1); }
    return w;
  }
  const pairs = () => { let k = 0; for (let t = 0; t < N; t++) if (owner[t] === seat && armies[t] >= 2) k++; return k; };
  const ready = () => pairs() >= m.n;
  const won = () => { const g = missionProgress({ ...v, owner, armies }, seat, m); return g.have >= g.need; };

  // what the army in `from` can hope for: the value, and the first attack of the best chain
  const nerve = { aggressive: 0.42, balanced: 0.5, cautious: 0.58 }[style] - Math.min(0.15, Math.max(0, v.round - 20) * 0.01);
  function campaign(from, depth, here = worth()) {
    let best = { w: depth === deep ? here - weary : here, to: null, p: 1 };
    if (depth <= 0 || armies[from] < 2 || budget <= 0) return best;
    const mine = armies[from], tank = hasTank(v, from), list = [];
    for (const to of T[from].adj) {
      if (owner[to] === seat || owner[to] < 0 || barred(v, seat, to)) continue;
      const [p, left] = clash(mine - 1, armies[to], tank); if (p < nerve) continue;
      const foe = owner[to], was = armies[to], had = conquered; let last = true;
      for (let t = 0; t < N && last; t++) if (t !== to && owner[t] === foe) last = false;
      budget--;
      owner[to] = seat; armies[to] = Math.max(1, left); armies[from] = 1; conquered = true;
      const cards = hand[foe]; if (last) { hand[seat] += cards; hand[foe] = 0; }
      const w = worth();
      owner[to] = foe; armies[to] = was; armies[from] = mine; conquered = had; if (last) { hand[seat] -= cards; hand[foe] = cards; }
      list.push({ to, p, left, foe, was, last, cards, w });
    }
    list.sort((a, b) => b.w - a.w);
    const wide = level >= 5 ? (depth > 4 ? 4 : 2) : 2;
    for (const x of list.slice(0, wide)) {
      const had = conquered;
      owner[x.to] = seat; armies[x.to] = Math.max(1, x.left); armies[from] = 1; conquered = true; if (x.last) { hand[seat] += x.cards; hand[x.foe] = 0; }
      const on = x.w >= 10 ? x.w : campaign(x.to, depth - 1, x.w).w;
      owner[x.to] = x.foe; conquered = had; if (x.last) { hand[seat] -= x.cards; hand[x.foe] = x.cards; }
      armies[x.to] = Math.max(1, x.was * 0.4); const lost = worth(); // it went wrong
      armies[x.to] = x.was; armies[from] = mine;
      const w = x.p * on + (1 - x.p) * lost;
      if (w > best.w) best = { w, to: x.to, p: x.p };
    }
    return best;
  }
  const deep = level >= 5 ? 6 : 2, each = level >= 5 ? 90 : 30, blur = level >= 5 ? 0 : 0.01;
  const look = (from, depth = deep) => { budget = each; return campaign(from, depth); };
  const noise = () => (rng() - 0.5) * blur;
  // a long war wears everybody out: little by little it accepts attacks that cost something
  const weary = Math.max(0, v.round - 20) * 0.003;
  const margin = { aggressive: 0, balanced: 0.001, cautious: 0.003 }[style] ?? 0;

  return {
    worth,
    // the best attack now, or null to stop
    attack() {
      const now = worth(); let best = { w: now + margin - weary };
      for (let t = 0; t < N; t++) if (owner[t] === seat && armies[t] > 1 && dist[t] === 0) { const x = look(t); if (x.to != null && x.w + noise() > best.w) best = { ...x, from: t }; }
      return best.to == null ? null : best;
    },
    // the value of having `k` more armies in a territory
    reinforced(t, k) { armies[t] += k; const w = look(t).w; armies[t] -= k; return w + noise(); },
    // after a conquest: how many go in
    enter({ from, to, min, max }) {
      let best = null; const a = armies[from], b = armies[to]; owner[to] = seat;
      for (const k of new Set([max, min, Math.max(min, max - 1), Math.max(min, max - 3), Math.round((min + max) / 2)])) {
        armies[from] = a - k; armies[to] = k; const w = Math.max(look(from).w, look(to).w); // one of the two goes on
        if (!best || w > best.w + 1e-9) best = { w, k };
      }
      armies[from] = a; armies[to] = b; return best.k;
    },
    // the last move of the turn, or null
    shift() {
      let best = { w: worth() + 0.0005 };
      for (let from = 0; from < N; from++) {
        if (owner[from] !== seat || armies[from] < 2) continue;
        const a = armies[from];
        for (const to of T[from].adj) {
          if (owner[to] !== seat) continue;
          const b = armies[to];
          for (const k of new Set([a - 1, Math.ceil((a - 1) / 2), ...(m?.k === 'land2' && a > 2 ? [a - 2] : [])])) { armies[from] = a - k; armies[to] = b + k; const w = worth(); if (w > best.w) best = { w, from, to, n: k }; }
          armies[from] = a; armies[to] = b;
        }
      }
      return best.from == null ? null : best;
    },
  };
}
