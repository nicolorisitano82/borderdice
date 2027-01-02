// Special forces (an optional rule): tanks and aircraft on land, ships and submarines in the sea zones of
// seas.js. Everything is in s.arms, or null when the rule is off. Part of the engine: plain data, no page.
import { mapOf, barred, allied, rollDice, must, int } from './engine.js';
import { seasOf } from './seas.js';
import { rngFrom, hashSeed } from './map.js';

export const COST = { tank: 3, plane: 4, ship: 4, sub: 5 }; // in armies, while reinforcing
export const KINDS = Object.keys(COST);
export const FLEET = 3;             // vessels of a player in one zone
export const HOLD = 3;              // armies on a ship
export const RANGE = 2;             // territories an aircraft reaches
export const isNaval = (what) => what === 'ship' || what === 'sub';
const SHIP_HITS = 4, DEEP_HITS = 5, SUB_HITS = 5, BOMB_HITS = 4, FLAK_HITS = 5, SINK_HITS = 6; // or more, on a die

const fresh = (s) => Object.assign(s.arms, { flown: [], moved: s.arms.sea.map(() => [0, 0]), spent: s.arms.sea.map(() => 0), bought: 0 });
export function newArms(s) {
  s.arms = { tank: s.owner.map(() => 0), plane: s.owner.map(() => 0), sea: zonesOf(s).map(() => s.players.map(() => [0, 0])) }; // sea: for each zone and player, ships and submarines
  fresh(s);
}
export const newDay = (s) => { if (s.arms) fresh(s); };
export const zonesOf = (s) => seasOf(mapOf(s)).zones;
export const fleetOf = (s, seat, z) => s.arms.sea[z][seat];
const size = ([a, b]) => a + b;
const foe = (s, seat, q) => q !== seat && s.players[q].alive && !allied(s, seat, q);
const onCoast = (s, seat, z) => zonesOf(s)[z].coast.some((t) => s.owner[t] === seat);

// --- what can be done now: used by the rules, by the page and by the computer ---
export function canBuy(s, seat, what, at) {
  if (!s.arms || s.phase !== 'reinforce' || !COST[what] || s.pool < COST[what]) return false;
  return isNaval(what) ? !!zonesOf(s)[at] && onCoast(s, seat, at) && size(fleetOf(s, seat, at)) < FLEET : s.owner[at] === seat && !s.arms[what][at];
}
export const placesFor = (s, seat, what) => (!s.arms ? [] : (isNaval(what) ? zonesOf(s).map((z) => z.id) : s.owner.map((_, t) => t)).filter((at) => canBuy(s, seat, what, at)));
// an aircraft flies once a turn: enemy territories within its range, and the sea next to its base
export const canFly = (s, seat, t) => !!s.arms && s.phase === 'attack' && !s.pending && s.owner[t] === seat && !!s.arms.plane[t] && !s.arms.flown.includes(t);
export function inRange(s, seat, from) {
  const map = mapOf(s), far = new Map([[from, 0]]);
  for (const [t, d] of far) if (d < RANGE) for (const o of map.territories[t].adj) if (!far.has(o)) far.set(o, d + 1);
  return { lands: [...far.keys()].filter((t) => s.owner[t] >= 0 && s.owner[t] !== seat && !barred(s, seat, t)), zones: zonesOf(s).filter((z) => z.coast.includes(from)).map((z) => z.id) };
}
// vessels that can still leave a zone, and ships that can still land armies, in this turn
export const canSail = (s, seat, z) => { const [a, b] = fleetOf(s, seat, z), [x, y] = s.arms.moved[z]; return s.phase === 'attack' && !s.pending && s.turn === seat ? [Math.max(0, a - x - s.arms.spent[z]), Math.max(0, b - y)] : [0, 0]; };
export const roomIn = (s, seat, z) => FLEET - size(fleetOf(s, seat, z));
export const blockers = (s, seat, z) => s.players.flatMap((_, q) => (foe(s, seat, q) && fleetOf(s, q, z)[0] > 0 ? [q] : [])); // enemy ships keep others from landing
export const carriers = (s, seat, z) => (s.arms && !blockers(s, seat, z).length ? Math.max(0, fleetOf(s, seat, z)[0] - s.arms.spent[z]) : 0);
export const landings = (s, seat, z) => (s.phase === 'attack' && !s.pending && carriers(s, seat, z) > 0 && portsOf(s, seat, z).length ? zonesOf(s)[z].coast.filter((t) => s.owner[t] !== seat && !barred(s, seat, t)) : []);
export const portsOf = (s, seat, z) => zonesOf(s)[z].coast.filter((t) => s.owner[t] === seat && s.armies[t] > 1);
// the zones that join two of your territories at the end of a turn, and how many armies can cross
export const ferries = (s, seat, from) => { const out = new Map(); if (s.arms) for (const z of zonesOf(s)) { const n = z.coast.includes(from) ? carriers(s, seat, z.id) * HOLD : 0; if (n) for (const t of z.coast) if (t !== from && s.owner[t] === seat && n > (out.get(t)?.n || 0)) out.set(t, { z: z.id, n }); } return out; };

// --- a battle at sea, to the end: submarines fire first, then the ships ---
function volley(ships, subs, them, rng) { // hits of one side: on ships first, then on submarines
  const d = (n) => rollDice(n, rng);
  return { torpedoes: d(subs).filter((x) => x >= SUB_HITS).length, guns: (a) => { const onShips = Math.min(a, them[0] || (them[1] ? 0 : a)); return [d(onShips).filter((x) => x >= SHIP_HITS).length, d(a - onShips).filter((x) => x >= DEEP_HITS).length]; } };
}
function fight(a, b, rng) { // changes both fleets
  const lose = (f, n) => { const k = Math.min(f[0], n); f[0] -= k; f[1] = Math.max(0, f[1] - (n - k)); };
  for (let r = 0; r < 200 && size(a) && size(b); r++) {
    const A = volley(a[0], a[1], b, rng), B = volley(b[0], b[1], a, rng);
    lose(a, B.torpedoes); lose(b, A.torpedoes);
    const x = volley(a[0], 0, b, rng).guns(a[0]), y = volley(b[0], 0, a, rng).guns(b[0]);
    b[0] = Math.max(0, b[0] - x[0]); b[1] = Math.max(0, b[1] - x[1]); a[0] = Math.max(0, a[0] - y[0]); a[1] = Math.max(0, a[1] - y[1]);
  }
}
const CHANCES = new Map();
// how often the first fleet is the one left, from many battles with dice of their own: the same everywhere
export function navalChance(a, b) {
  const id = [...a, ...b].join();
  if (!CHANCES.has(id)) { const rng = rngFrom(hashSeed(`naval/${id}`)); let won = 0; for (let i = 0; i < 3000; i++) { const x = [...a], y = [...b]; fight(x, y, rng); if (size(x)) won++; } CHANCES.set(id, won / 3000); }
  return CHANCES.get(id);
}
// keeps the counts of this turn possible after losses
function trim(s, z) { const [a, b] = fleetOf(s, s.turn, z), A = s.arms, m = A.moved[z]; m[1] = Math.min(m[1], b); A.spent[z] = Math.min(A.spent[z], a); m[0] = Math.min(m[0], a - A.spent[z]); }

// --- the land rules tell what happens to territories ---
export const hasTank = (s, t) => !!s.arms?.tank[t];
export function seized(s, from, to) { // what stood there is destroyed; the tank that led the attack goes in
  if (!s.arms) return;
  s.arms.tank[to] = s.arms.plane[to] = 0;
  if (from != null && s.arms.tank[from]) { s.arms.tank[from] = 0; s.arms.tank[to] = 1; }
}
// what can go along with armies moving by land; the player may leave it behind with tank: false, plane: false
export const along = (s, from, to) => (s.arms ? ['tank', 'plane'].filter((k) => s.arms[k][from] && !s.arms[k][to]) : []);
export function moved(s, from, to, a = {}) { for (const k of along(s, from, to)) if (a[k] !== false) { s.arms[k][from] = 0; s.arms[k][to] = 1; } }
export function disband(s, seat) { if (s.arms) for (const z of s.arms.sea) z[seat] = [0, 0]; }

// --- actions ---
const zone = (s, z) => { must(int(z) && !!zonesOf(s)[z], 'err.bad'); return z; };
export function buy(s, seat, a, ev) {
  must(KINDS.includes(a.what), 'err.bad');
  const sea = isNaval(a.what), at = sea ? zone(s, a.z) : a.t;
  must(sea || (int(at) && at >= 0 && at < s.size), 'err.bad');
  must(s.pool >= COST[a.what], 'err.cost');
  must(canBuy(s, seat, a.what, at), sea ? 'err.port' : 'err.oneUnit');
  if (sea) fleetOf(s, seat, at)[a.what === 'ship' ? 0 : 1]++; else s.arms[a.what][at] = 1;
  s.pool -= COST[a.what]; s.arms.bought++;
  ev.push({ k: 'buy', p: seat, what: a.what, n: COST[a.what], ...(sea ? { z: at } : { t: at }) });
}
export function strike(s, seat, a, ev) {
  must(int(a.from) && canFly(s, seat, a.from), 'err.plane');
  const near = inRange(s, seat, a.from), me = s.players[seat];
  if (a.z != null) { // over the sea: submarines are looked for first
    must(near.zones.includes(zone(s, a.z)), 'err.range');
    const d = rollDice(2, s.rng), here = s.players.map((_, q) => q).filter((q) => foe(s, seat, q) && size(fleetOf(s, q, a.z))).sort((x, y) => size(fleetOf(s, y, a.z)) - size(fleetOf(s, x, a.z)) || x - y), q = here[0];
    let n = 0;
    if (q != null) for (const x of d) { const f = fleetOf(s, q, a.z); if (x >= SINK_HITS && size(f)) { f[f[1] ? 1 : 0]--; n++; } }
    s.arms.flown.push(a.from);
    ev.push({ k: 'strike', p: seat, q: q != null && (n || fleetOf(s, q, a.z)[0]) ? q : null, from: a.from, z: a.z, d, n });
    return;
  }
  must(int(a.to) && near.lands.includes(a.to), 'err.range');
  const q = s.owner[a.to], d = rollDice(2, s.rng), n = Math.min(s.armies[a.to] - 1, d.filter((x) => x >= BOMB_HITS).length);
  s.armies[a.to] -= n; me.st.kills += n; s.players[q].st.losses += n; s.arms.flown.push(a.from);
  const down = !!s.arms.plane[a.to] && rollDice(1, s.rng)[0] >= FLAK_HITS; // an aircraft based there may shoot it down
  if (down) s.arms.plane[a.from] = 0;
  ev.push({ k: 'strike', p: seat, q, from: a.from, to: a.to, d, n, down });
}
export function sail(s, seat, a, ev) {
  const z = zone(s, a.z), y = zone(s, a.to), n = a.ships ?? 0, m = a.subs ?? 0, [x, w] = canSail(s, seat, z);
  must(zonesOf(s)[z].adj.includes(y), 'err.notNear');
  must(int(n) && int(m) && n >= 0 && m >= 0 && n + m > 0 && n <= x && m <= w, 'err.sailed');
  must(roomIn(s, seat, y) >= n + m, 'err.fleet');
  const f = fleetOf(s, seat, z), g = fleetOf(s, seat, y), mv = s.arms.moved[y];
  f[0] -= n; f[1] -= m; g[0] += n; g[1] += m; mv[0] += n; mv[1] += m;
  ev.push({ k: 'sail', p: seat, z, y, n, m });
}
export function naval(s, seat, a, ev) {
  const z = zone(s, a.z), f = fleetOf(s, seat, z), q = a.q;
  must(size(f) > 0, 'err.noFleet');
  must(int(q) && q >= 0 && q < s.players.length && q !== seat && fleetOf(s, q, z)[0] > 0, 'err.noShips'); // hidden submarines cannot be looked for this way
  must(!allied(s, seat, q), 'err.truce');
  const g = fleetOf(s, q, z), x = [...f], y = [...g];
  fight(f, g, s.rng); trim(s, z);
  ev.push({ k: 'naval', p: seat, q, z, a: x, d: y, la: size(x) - size(f), ld: size(y) - size(g), taken: size(f) > 0 });
}
// Armies on the ships of a zone, before they fight on the beach. Returns how many get there.
export function embark(s, seat, a, ev) {
  const z = zone(s, a.z), n = a.n, me = s.players[seat];
  must(!blockers(s, seat, z).length, 'err.blockade');
  must(carriers(s, seat, z) > 0, 'err.noShips');
  must(landings(s, seat, z).includes(a.to), 'err.notNear');
  must(portsOf(s, seat, z).includes(a.from), 'err.notNear');
  must(int(n) && n >= 1 && n < s.armies[a.from] && n <= carriers(s, seat, z) * HOLD, 'err.hold');
  const f = fleetOf(s, seat, z), used = Math.ceil(n / HOLD), m = s.arms.moved[z];
  m[0] -= Math.min(m[0], used); s.arms.spent[z] += used; s.armies[a.from] -= n;
  let left = n, ships = used;
  s.players.forEach((p, q) => { // submarines lie in wait
    if (!foe(s, seat, q) || !ships) return;
    const hit = Math.min(ships, rollDice(fleetOf(s, q, z)[1], s.rng).filter((x) => x >= SUB_HITS).length), lost = Math.min(left, hit * HOLD);
    if (!hit) return;
    ships -= hit; f[0] -= hit; left -= lost; me.st.losses += lost; p.st.kills += lost;
    ev.push({ k: 'ambush', p: q, q: seat, z, n: hit, m: lost });
  });
  trim(s, z);
  return left;
}

// --- what others may know: submarines are never shown, only what they do ---
export function armsFor(s, seat, seen) {
  const A = s.arms, open = s.phase === 'over', see = (list) => list.map((n, t) => (!seen || seen.has(t) ? n : 0));
  return { ...A, tank: see(A.tank), plane: see(A.plane), sea: A.sea.map((z) => z.map(([a, b], q) => [a, open || q === seat ? b : 0])), flown: A.flown.slice(), moved: A.moved.map((x) => (seat === s.turn ? x.slice() : [x[0], 0])), spent: A.spent.slice(), bought: seat === s.turn ? A.bought : 0 };
}
export function heard(ev, seat) {
  if (!ev.some((e) => e.p !== seat && ((e.k === 'buy' && e.what === 'sub') || (e.k === 'sail' && e.m)))) return ev;
  return ev.flatMap((e) => (e.p === seat ? [e] : e.k === 'buy' && e.what === 'sub' ? [] : e.k === 'sail' && e.m ? (e.n ? [{ ...e, m: 0 }] : []) : [e]));
}
