// Borderdice: rules engine. Italian-style world conquest (see RULES in text.js) on any generated map.
// The state is plain JSON; only the host (or the page, in a local game) owns it and rolls the dice.
// Everybody else gets viewFor(state, seat): the same state without other players' cards and missions.
import { generateMap, rngFrom, hashSeed, sizeFor } from './map.js';
import { dealArmies } from './armies.js';
import * as arms from './arms.js';

export const COLORS = ['red', 'blue', 'green', 'yellow', 'violet', 'white'];
export const NEUTRAL = 'neutral';
export const MAX_PLAYERS = 6;
export const HAND_LIMIT = 7;        // with this many cards a set must be traded
export const SET_VALUES = { artillery: 4, infantry: 6, cavalry: 8, mixed: 10, joker: 12 };
export const SAFE_ROUNDS = 4;        // nobody can be eliminated before the end of this round
export const LIMITS = [0, 15, 30, 45, 60, 90, 120];  // minutes of play, 0 = until somebody wins
export const ROUNDS = [8, 10, 12, 15, 20];             // or a fixed number of rounds, then the points decide
export const ENDINGS = ['round', 'dice'];            // when time is up: finish the round, or roll to close
const MANY = 3;                     // who conquers this many territories in a turn may not roll to close
const SYMBOLS = ['infantry', 'cavalry', 'artillery'];
const START_ARMIES = { 2: 40, 3: 35, 4: 30, 5: 25, 6: 20 };  // on 42 territories
const scale = (n, size) => Math.max(1, Math.round((n * size) / 42));

// cards: 0..size-1 show a territory, size and size+1 are the jokers
export const symbolOf = (card, size) => (card >= size ? 'joker' : SYMBOLS[card % 3]);

// armies for three cards, or 0 if they are not a set
export function setValue(cards, size) {
  if (!Array.isArray(cards) || cards.length !== 3 || new Set(cards).size !== 3) return 0;
  const sy = cards.map((c) => symbolOf(c, size)), plain = sy.filter((s) => s !== 'joker'), kinds = new Set(plain).size;
  if (plain.length === 3) return kinds === 1 ? SET_VALUES[plain[0]] : kinds === 3 ? SET_VALUES.mixed : 0;
  return plain.length === 2 && kinds === 1 ? SET_VALUES.joker : 0;
}
// every set in a hand, best first (with the 2 armies for each card of a territory you hold)
export function setsIn(cards, size, owner, seat) {
  const out = [];
  for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) for (let k = j + 1; k < cards.length; k++) {
    const set = [cards[i], cards[j], cards[k]], v = setValue(set, size);
    if (v) out.push({ cards: set, value: v + 2 * set.filter((c) => c < size && owner[c] === seat).length });
  }
  return out.sort((a, b) => b.value - a.value);
}

export const mapOf = (s) => generateMap(s.seed, s.size, !!s.blocked);
export const CENTRE_COST = 3;       // armies for a production centre
export const countOf = (s, seat) => s.owner.reduce((n, o) => n + (o === seat), 0);
export const armiesOf = (s, seat) => s.owner.reduce((n, o, t) => n + (o === seat ? s.armies[t] : 0), 0);
export const holdsContinent = (s, seat, c) => c.territories.every((t) => s.owner[t] === seat);
export function incomeOf(s, seat) {
  const land = Math.max(3, Math.floor(countOf(s, seat) / 3));
  return land + mapOf(s).continents.reduce((n, c) => n + (holdsContinent(s, seat, c) ? c.bonus : 0), 0);
}

// --- points: a territory is worth as many points as the territories it borders ---
export const pointsIn = (s, t) => mapOf(s).territories[t].adj.length;
export const pointsOf = (s, seat) => mapOf(s).territories.reduce((n, t) => n + (s.owner[t.id] === seat ? t.adj.length : 0), 0);
// in the first rounds nobody can attack the last territory of a player, nor a capital still in its owner's hands
export const isSafe = (s, t) => s.round <= SAFE_ROUNDS && s.players[s.owner[t]].kind !== NEUTRAL && (countOf(s, s.owner[t]) === 1 || s.capitals?.[s.owner[t]] === t);
// --- truces (when s.truces is a list): two players cannot attack each other until the end of a round ---
// One truce at a time each. Breaking it costs half of a turn's armies, and nobody deals with a traitor for a while.
export const TRUCE_ROUNDS = [1, 2, 3];
export const SHAME_ROUNDS = 3;
const OFFERS = 3;                   // offers each player can make in a round
const pairOf = (a, b) => `${Math.min(a, b)}-${Math.max(a, b)}`;
export const truceOf = (s, seat) => s.truces?.find((x) => x.a === seat || x.b === seat) || null;
export const allied = (s, a, b) => a !== b && !!s.truces?.some((x) => pairOf(x.a, x.b) === pairOf(a, b));
export const barred = (s, seat, t) => isSafe(s, t) || allied(s, seat, s.owner[t]); // territories you cannot attack now
export const breakCost = (s, seat) => Math.ceil(incomeOf(s, seat) / 2);
export const canBreak = (s, seat) => s.turn === seat && s.phase === 'reinforce' && !!truceOf(s, seat) && s.pool >= breakCost(s, seat);
// why two players cannot agree on a truce now, or null if they can
export function truceBar(s, a, b) {
  if (!s.truces || !plays(s.players[a]) || !plays(s.players[b]) || a === b || s.phase === 'setup' || s.phase === 'over' || s.players.filter(plays).length < 3) return 'err.noTruce';
  if (truceOf(s, a) || truceOf(s, b)) return 'err.oneTruce';
  if (s.shame[a] >= s.round || s.shame[b] >= s.round) return 'err.traitor';
  if (s.rest[pairOf(a, b)] >= s.round) return 'err.restTruce';
  return null;
}
// offers, answers and withdrawals: at any moment, also outside your turn
function deal(s, seat, a, ev) {
  const to = a.to;
  must(s.truces && int(to) && to >= 0 && to < s.players.length && to !== seat, 'err.bad');
  const drop = (x, y) => { const n = s.offers.length; s.offers = s.offers.filter((o) => o.a !== x || o.b !== y); return s.offers.length < n; };
  if (a.type === 'withdraw') return must(drop(seat, to), 'err.noOffer');
  if (a.type === 'answer') {
    const o = s.offers.find((x) => x.a === to && x.b === seat);
    must(o, 'err.noOffer');
    if (a.yes !== true) { drop(to, seat); ev.push({ k: 'refuse', p: seat, q: to }); return; }
    const no = truceBar(s, seat, to); must(!no, no);
    const until = s.round + o.n;
    s.truces.push({ a: to, b: seat, until });
    s.offers = s.offers.filter((x) => ![to, seat].includes(x.a) && ![to, seat].includes(x.b));
    ev.push({ k: 'truce', p: to, q: seat, n: until });
    return;
  }
  const no = truceBar(s, seat, to); must(!no, no);
  must(TRUCE_ROUNDS.includes(a.n), 'err.bad');
  must(!s.offers.some((o) => pairOf(o.a, o.b) === pairOf(seat, to)), 'err.offered');
  const made = s.made[seat]?.r === s.round ? s.made[seat].n : 0;
  must(made < OFFERS, 'err.offers');
  s.made[seat] = { r: s.round, n: made + 1 };
  s.offers.push({ a: seat, b: to, n: a.n });
  if (seat === s.turn) s.asked = s.turns;
  ev.push({ k: 'offer', p: seat, q: to, n: a.n });
}
function endTruces(s, which, ev) {
  for (const x of s.truces.filter(which)) { s.rest[pairOf(x.a, x.b)] = s.round; ev.push({ k: 'truceEnd', p: x.a, q: x.b }); }
  s.truces = s.truces.filter((x) => !which(x));
}
// --- production centres (when s.centres is a list): elsewhere only one army for each territory and turn ---
export const centreLimit = (s) => Math.round(mapOf(s).playable / 3);
export const canBuild = (s, seat, t) => !!s.centres && s.phase === 'reinforce' && s.owner[t] === seat && s.pool >= CENTRE_COST && !s.centres.includes(t) && s.centres.length < centreLimit(s);
// how many armies may go to one of your territories now
export function roomFor(s, t) {
  if (!s.centres || s.phase !== 'reinforce' || s.centres.includes(t)) return s.pool;
  return s.placed.includes(t) ? 0 : Math.min(1, s.pool);
}
// --- fog of war: you see the armies on your territories and on those next to them ---
const foggy = (s) => !!s.fog && s.phase !== 'over' && s.players.some((p) => p.kind === 'human');
function sightOf(s, seat) {
  const seen = new Set();
  if (seat != null) for (const t of mapOf(s).territories) if (s.owner[t.id] === seat) { seen.add(t.id); for (const o of t.adj) seen.add(o); }
  return seen;
}
// what a player hears of the events: nothing about armies they cannot see
export function eventsFor(s, seat, ev) {
  const hushed = (e) => ['offer', 'refuse'].includes(e.k) && e.p !== seat && e.q !== seat; // talks are private, truces are not
  if (ev.some(hushed)) ev = ev.filter((e) => !hushed(e));
  if (s.arms) ev = arms.heard(ev, seat);
  if (!foggy(s)) return ev;
  const seen = sightOf(s, seat);
  return ev.flatMap((e) => {
    if (e.p === seat || e.q === seat) return [e];
    if (e.k === 'place' || (e.k === 'buy' && e.t != null)) return seen.has(e.t) ? [e] : [];
    if (e.k === 'strike' && e.to != null) return seen.has(e.from) || seen.has(e.to) ? [e] : [];
    if (e.k === 'move' || e.k === 'occupy') return seen.has(e.from) || seen.has(e.to) ? [e] : [];
    if (e.k === 'battle' && !seen.has(e.from) && !seen.has(e.to)) return e.taken ? [{ k: 'took', p: e.p, q: e.q, to: e.to }] : [];
    return [e];
  });
}
// two dice end the game with this total or less, or 0 if the player in turn does not roll yet.
// The last player of the last round is the first to roll; the total grows by one each time round.
export function closingTotal(s, seat = s.turn) {
  if (s.ending !== 'dice' || !s.endRound) return 0;
  const step = s.round - s.endRound + (wraps(s, seat, nextSeat(s, seat)) ? 1 : 0);
  return step < 1 ? 0 : Math.min(7, 3 + step);
}

const shuffle = (a, rng) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// dice from the system's random generator, without bias
export const secureRandom = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
export const rollDice = (n, rng) => Array.from({ length: n }, () => 1 + Math.floor(rng() * 6)).sort((a, b) => b - a);

// --- missions ----------------------------------------------------------------------------------
export const missionTarget = (size) => scale(24, size);
function dealMissions(map, players, rng) {
  const size = map.playable, real = players.filter((p) => p.kind !== NEUTRAL);
  const pool = [{ k: 'land', n: missionTarget(size) }, { k: 'land2', n: scale(18, size) }];
  // pairs of continents worth between a third and a half of the map; three small ones count as "a + b + any other"
  const pairs = [];
  for (const a of map.continents) for (const b of map.continents) {
    if (a.id >= b.id) continue;
    const n = (a.territories.length + b.territories.length) / size;
    if (n >= 0.3 && n <= 0.48) pairs.push({ k: 'cont', c: [a.id, b.id], any: 0 });
    else if (n >= 0.18 && n < 0.3) pairs.push({ k: 'cont', c: [a.id, b.id], any: 1 });
  }
  pool.push(...shuffle(pairs, rng).slice(0, Math.max(4, real.length)));
  if (real.length > 2) players.forEach((p, i) => { if (p.kind !== NEUTRAL) pool.push({ k: 'kill', p: i }); });
  shuffle(pool, rng);
  return players.map((p, i) => {
    if (p.kind === NEUTRAL) return null;
    const at = pool.findIndex((m) => m.k !== 'kill' || m.p !== i);
    return at < 0 ? { k: 'land', n: missionTarget(size) } : pool.splice(at, 1)[0];
  });
}
// "destroy X" turns into "conquer N territories" when somebody else destroyed X
export function activeMission(s, seat, mission) {
  if (mission?.k === 'kill' && !s.players[mission.p].alive && s.players[mission.p].killedBy !== seat) return { k: 'land', n: missionTarget(mapOf(s).playable) };
  return mission;
}
export function missionProgress(s, seat, mission) { // { have, need }
  const m = activeMission(s, seat, mission), map = mapOf(s);
  if (!m || m.k === 'all') return { have: countOf(s, seat), need: map.playable };
  if (m.k === 'capitals') { const all = s.capitals.filter((t) => t != null); return { have: all.filter((t) => s.owner[t] === seat).length, need: all.length }; }
  if (m.k === 'land') return { have: countOf(s, seat), need: m.n };
  if (m.k === 'land2') return { have: s.owner.filter((o, t) => o === seat && s.armies[t] >= 2).length, need: m.n };
  if (m.k === 'kill') return { have: s.players[m.p].alive ? 0 : 1, need: 1 };
  const held = map.continents.filter((c) => holdsContinent(s, seat, c)).map((c) => c.id), named = m.c.filter((c) => held.includes(c)).length;
  return { have: named + Math.min(m.any, held.length - named), need: m.c.length + m.any };
}

// --- a new game -----------------------------------------------------------------------------------
// players: [{ name, kind: 'human' | 'computer', level, style }]
export function newGame({ seed, size, players, missions = true, autoSetup = false, limit = 0, ending = 'round', capitals = false, fog = false, blocked = false, centres = false, truces = false, special = false, rounds = 0, even = true }, rng = secureRandom) {
  if (!Array.isArray(players) || players.length < 2 || players.length > MAX_PLAYERS) throw new Error('2 to 6 players');
  size = sizeFor(seed, size, players.length);
  const map = generateMap(seed, size, !!blocked), lands = map.territories.filter((t) => !t.blocked).map((t) => t.id);
  const mk = (p, i) => ({ name: p.name || '', kind: p.kind, level: p.level || 3, style: p.style || 'balanced', color: COLORS[i], alive: true, killedBy: null, cards: [], mission: null, left: 0, st: { won: 0, lost: 0, kills: 0, losses: 0, sets: 0 } });
  const list = players.map(mk);
  if (players.length === 2) list.push({ ...mk({ kind: NEUTRAL }, 2), color: NEUTRAL }); // two players: a third army that only defends itself
  const s = {
    v: 1, id: Math.floor(rng() * 1e9).toString(36), seed: map.seed, size, missions: !!missions && !capitals, players: list, owner: new Array(size).fill(-1), armies: map.territories.map((t) => (t.blocked ? 0 : 1)), // owner -1: impassable
    blocked: !!blocked, fog: !!fog, centres: centres ? [] : null, placed: [], capitals: null,
    truces: truces && players.length > 2 ? [] : null, offers: [], rest: {}, shame: list.map(() => 0), made: list.map(() => null),
    phase: 'setup', turn: 0, first: 0, round: 0, pool: 0, conquered: false, pending: null, deck: [], discard: [], winner: null, seq: 0, frames: [],
    limit: LIMITS.includes(limit) ? limit : 0, ending: ENDINGS.includes(ending) ? ending : 'round', rounds, played: 0, endRound: rounds, taken: 0, // `played` (ms) is kept by the table
  };
  // a look only: its own chance, so the dice of the game do not change
  dealArmies(players.map((p) => p.army), rngFrom(hashSeed(`armies/${s.id}`))).forEach((a, i) => { list[i].army = a; });
  const dealt = shuffle(lands.slice(), rng);
  dealt.forEach((t, i) => { s.owner[t] = i % list.length; });
  if (even) evenOut(s, map, dealt);
  list.forEach((p, i) => { p.left = Math.max(3, scale(START_ARMIES[players.length], map.playable) - countOf(s, i)); });
  s.deck = shuffle([...lands, size, size + 1], rng);
  if (capitals) { s.capitals = pickCapitals(s, map, rng); list.forEach((p) => { if (p.kind !== NEUTRAL) p.mission = { k: 'capitals' }; }); }
  else if (missions) dealMissions(map, list, rng).forEach((m, i) => { list[i].mission = m; });
  else list.forEach((p) => { if (p.kind !== NEUTRAL) p.mission = { k: 'all' }; });
  // the neutral army, and everybody's when asked, is spread at random, more along the borders
  list.forEach((p, i) => { if (autoSetup || p.kind === NEUTRAL) spread(s, map, i, rng); });
  if (special) arms.newArms(s);
  s.first = s.turn = Math.floor(rng() * players.length);
  if (autoSetup) startTurn(s, s.turn, []);
  else s.pool = Math.min(3, list[s.turn].left);
  return s;
}
// Nobody starts with more than half of a continent: what is too much is swapped with somebody else's
// territory in another continent. Each swap removes an excess and makes none; no chance is involved.
function evenOut(s, map, dealt) {
  const home = [], cap = [], n = map.continents.map(() => s.players.map(() => 0));
  map.continents.forEach((c, k) => { const open = c.territories.filter((t) => s.owner[t] >= 0); cap[k] = Math.max(1, Math.floor(open.length / 2)); for (const t of open) { home[t] = k; n[k][s.owner[t]]++; } });
  for (const t of dealt) {
    const a = s.owner[t], k = home[t];
    if (n[k][a] <= cap[k]) continue;
    const u = dealt.find((x) => s.owner[x] !== a && home[x] !== k && n[k][s.owner[x]] < cap[k] && n[home[x]][a] < cap[home[x]]);
    if (u == null) continue;
    const b = s.owner[u], j = home[u];
    n[k][a]--; n[k][b]++; n[j][b]--; n[j][a]++; s.owner[t] = b; s.owner[u] = a;
  }
}
// one capital each, as far from the others as the deal allows
function pickCapitals(s, map, rng) {
  const far = new Array(map.size).fill(99), caps = [];
  s.players.forEach((p, i) => {
    if (p.kind === NEUTRAL) return caps.push(null);
    const mine = shuffle(map.territories.filter((t) => s.owner[t.id] === i).map((t) => t.id), rng);
    const t = mine.reduce((a, b) => (far[b] > far[a] ? b : a));
    caps.push(t);
    const dist = new Map([[t, 0]]);
    for (const [x, d] of dist) { far[x] = Math.min(far[x], d); for (const o of map.territories[x].adj) if (!dist.has(o)) dist.set(o, d + 1); }
  });
  return caps;
}
function spread(s, map, seat, rng) {
  const mine = map.territories.filter((t) => s.owner[t.id] === seat);
  const bag = mine.flatMap((t) => new Array(1 + t.adj.filter((o) => s.owner[o] !== seat).length + (s.capitals?.[seat] === t.id ? 6 : 0)).fill(t.id));
  for (const p = s.players[seat]; p.left > 0; p.left--) s.armies[bag[Math.floor(rng() * bag.length)]]++;
}

// --- turns ------------------------------------------------------------------------------------------
const plays = (p) => p.alive && p.kind !== NEUTRAL;
// `only`: the players still tied, in an extra round
function nextSeat(s, from) { for (let k = 1; k <= s.players.length; k++) { const i = (from + k) % s.players.length; if (plays(s.players[i]) && (!s.only || s.only.includes(i))) return i; } return from; }
// does going from one player to the next begin a new round?
const wraps = (s, from, to) => { const at = (i) => (i - s.first + s.players.length) % s.players.length; return at(to) <= at(from); };
const frame = (s) => { s.frames.push({ r: s.round, p: s.turn, b: s.owner.map((o, t) => o * 1000 + Math.min(999, s.armies[t])) }); if (s.frames.length > 600) s.frames.splice(1, 1); };
function startTurn(s, seat, ev) {
  s.turn = seat; s.phase = 'reinforce'; s.conquered = false; s.taken = 0; s.placed = []; s.pending = null; arms.newDay(s);
  s.pool = incomeOf(s, seat);
  s.turns = (s.turns || 0) + 1;
  if (!s.round) s.round = 1;
  if (s.truces) s.offers = s.offers.filter((o) => o.a !== seat); // an offer lasts until its author's next turn
  ev.push({ k: 'turn', p: seat, n: s.pool });
  frame(s);
  checkWin(s, ev);
}
function endTurn(s, ev) {
  if (s.conquered) {
    if (!s.deck.length) { s.deck = s.discard; s.discard = []; s.reshuffled = true; shuffle(s.deck, s.rng); }
    if (s.deck.length) { s.players[s.turn].cards.push(s.deck.pop()); ev.push({ k: 'card', p: s.turn }); }
  }
  if (s.limit && !s.endRound && s.played >= s.limit * 60000) {
    s.endRound = s.round + (s.ending === 'dice' ? 1 : 0); // with the dice, the round in progress is the last but one
    ev.push({ k: 'time', n: s.endRound });
  }
  const total = closingTotal(s), next = nextSeat(s, s.turn), wrap = wraps(s, s.turn, next);
  if (total && s.taken >= MANY) ev.push({ k: 'noClose', p: s.turn });
  else if (total) {
    const d = rollDice(2, s.rng), ok = d[0] + d[1] <= total;
    ev.push({ k: 'close', p: s.turn, d, n: total, ok });
    if (ok) return winOnPoints(s, ev);
  }
  if (wrap && s.ending === 'round' && s.endRound && s.round >= s.endRound) {
    if (winOnPoints(s, ev)) return;
    s.endRound = s.round + 1;
  }
  if (wrap) { s.round++; if (s.truces) endTruces(s, (x) => x.until < s.round, ev); }
  startTurn(s, nextSeat(s, s.turn), ev);
}
// Most points, then most armies. Still tied: one more round between those players only, or, when the
// dice closed the game, most cards, most territories and then chance.
function winOnPoints(s, ev) {
  const score = (i) => [pointsOf(s, i), armiesOf(s, i), ...(s.ending === 'dice' ? [s.players[i].cards.length, countOf(s, i)] : [])];
  let best = s.players.flatMap((p, i) => (plays(p) && (!s.only || s.only.includes(i)) ? [i] : []));
  for (let k = 0; k < score(0).length; k++) { const top = Math.max(...best.map((i) => score(i)[k])); best = best.filter((i) => score(i)[k] === top); }
  if (best.length > 1 && s.ending === 'round') { s.only = best; ev.push({ k: 'tie' }); return false; }
  win(s, best[Math.floor(s.rng() * best.length)], ev, 'points');
  return true;
}
function win(s, seat, ev, why) {
  s.phase = 'over'; s.winner = seat; s.why = why; s.pool = 0; s.pending = null;
  frame(s);
  ev.push({ k: 'win', p: seat, why });
}
// only the player whose turn it is can win
function checkWin(s, ev) {
  if (s.phase === 'over') return;
  const seat = s.turn, p = s.players[seat];
  if (s.players.filter(plays).length === 1) return win(s, seat, ev, 'last');
  const { have, need } = missionProgress(s, seat, p.mission);
  if (have >= need) win(s, seat, ev, 'mission');
}

export const int = (n) => Number.isInteger(n);
export const must = (ok, why) => { if (!ok) throw new Error(why); };

// Apply one action of the player in `seat`. Changes the state and returns the events to show.
// Error messages are keys of the page's translations (err.*).
// what will be told about the war when it is over (story.js): of the battles only the bloodiest, and the best defence
function note(s, r, ev) {
  const log = (s.saga ??= []), best = (k, e, n, z) => { const i = log.findIndex((x) => x.k === k); if (i >= 0 && log[i].n >= n) return; if (i >= 0) log.splice(i, 1); log.push({ k, r, p: e.p, q: e.q, to: e.to, la: e.la, ld: e.ld, taken: e.taken, n, ...(z != null && { z }) }); };
  for (const e of ev) {
    if (e.k === 'battle') { if (e.la + e.ld >= 6) best('battle', e, e.la + e.ld); if (!e.taken && e.la - e.ld >= 5) best('stand', e, e.la - e.ld); }
    if (['truce', 'betray'].includes(e.k) && log.length < 60) log.push({ k: e.k, r, p: e.p, q: e.q, n: e.n });
    if (e.k === 'naval' && e.la + e.ld >= 2) best('naval', { ...e, to: undefined }, e.la + e.ld, e.z);
    if (e.k === 'out') log.push({ k: 'out', r, p: e.by, q: e.p });
  }
}
export function apply(s, seat, a, rng = secureRandom) { const r = s.round, ev = step(s, seat, a, rng); note(s, r, ev); return ev; }
function step(s, seat, a, rng) {
  must(a && typeof a === 'object', 'err.bad');
  must(s.phase !== 'over', 'err.over');
  if (['offer', 'answer', 'withdraw'].includes(a.type)) { const ev = []; must(int(seat) && plays(s.players[seat]), 'err.bad'); deal(s, seat, a, ev); s.seq++; return ev; }
  must(seat === s.turn, 'err.turn');
  const map = mapOf(s), me = s.players[seat], ev = [], T = s.size;
  const terr = (t) => { must(int(t) && t >= 0 && t < T, 'err.bad'); return t; };
  // kept out of the JSON state: only needed while the action runs
  Object.defineProperty(s, 'rng', { value: rng, enumerable: false, configurable: true });
  switch (a.type) {
    case 'place': {
      must(s.phase === 'setup' || s.phase === 'reinforce', 'err.phase');
      must(s.phase === 'setup' || me.cards.length < HAND_LIMIT, 'err.mustTrade');
      const t = terr(a.t), n = a.n ?? 1;
      must(s.owner[t] === seat, 'err.notYours');
      must(int(n) && n >= 1 && n <= s.pool, 'err.pool');
      must(n <= roomFor(s, t), 'err.centre');
      s.armies[t] += n; s.pool -= n;
      ev.push({ k: 'place', p: seat, t, n });
      if (s.phase === 'setup') {
        me.left -= n;
        if (s.pool === 0) {
          let next = s.turn;
          for (let k = 1; k <= s.players.length; k++) { const i = (s.turn + k) % s.players.length; if (plays(s.players[i]) && s.players[i].left > 0) { next = i; break; } }
          if (s.players[next].left > 0) { s.turn = next; s.pool = Math.min(3, s.players[next].left); } else startTurn(s, s.first, ev);
        }
      } else {
        if (s.centres && !s.centres.includes(t)) s.placed.push(t);
        placed(s, seat);
        checkWin(s, ev); // "with at least two armies each"
      }
      break;
    }
    case 'build': {
      must(s.phase === 'reinforce', 'err.phase');
      must(me.cards.length < HAND_LIMIT, 'err.mustTrade');
      const t = terr(a.t);
      must(s.owner[t] === seat, 'err.notYours');
      must(canBuild(s, seat, t), 'err.build');
      s.centres.push(t); s.pool -= CENTRE_COST;
      ev.push({ k: 'build', p: seat, t });
      placed(s, seat);
      break;
    }
    case 'buy':
      must(s.arms, 'err.bad'); must(s.phase === 'reinforce', 'err.phase');
      must(me.cards.length < HAND_LIMIT, 'err.mustTrade');
      arms.buy(s, seat, a, ev);
      placed(s, seat);
      break;
    case 'strike': case 'sail': case 'naval': case 'land':
      must(s.arms, 'err.bad'); must(s.phase === 'attack', 'err.phase'); must(!s.pending, 'err.occupy');
      if (a.type === 'land') land(s, seat, a, ev); else arms[a.type](s, seat, a, ev);
      break;
    case 'break': {
      must(truceOf(s, seat), 'err.noOffer');
      must(s.phase === 'reinforce', 'err.phase');
      must(me.cards.length < HAND_LIMIT, 'err.mustTrade');
      must(canBreak(s, seat), 'err.break');
      const x = truceOf(s, seat), n = breakCost(s, seat);
      s.truces = s.truces.filter((y) => y !== x); s.offers = s.offers.filter((o) => o.a !== seat && o.b !== seat);
      s.pool -= n; s.shame[seat] = s.round + SHAME_ROUNDS;
      ev.push({ k: 'betray', p: seat, q: x.a === seat ? x.b : x.a, n });
      placed(s, seat);
      break;
    }
    case 'trade': {
      must(s.phase === 'reinforce', 'err.phase');
      must(!s.traded || s.traded !== s.turns || me.cards.length >= HAND_LIMIT, 'err.tradedOnce');
      must(Array.isArray(a.cards) && a.cards.length === 3 && a.cards.every((c) => me.cards.includes(c)), 'err.set');
      const v = setValue(a.cards, T);
      must(v > 0, 'err.set');
      const own = a.cards.filter((c) => c < T && s.owner[c] === seat).length, n = v + own * 2;
      me.cards = me.cards.filter((c) => !a.cards.includes(c));
      s.discard.push(...a.cards);
      s.pool += n; s.traded = s.turns; me.st.sets++;
      ev.push({ k: 'trade', p: seat, n, cards: a.cards.slice() });
      break;
    }
    case 'attack': {
      must(s.phase === 'attack', 'err.phase');
      must(!s.pending, 'err.occupy');
      const from = terr(a.from), to = terr(a.to);
      must(s.owner[from] === seat, 'err.notYours');
      must(s.owner[to] !== seat, 'err.ownTarget');
      must(map.territories[from].adj.includes(to), 'err.notNear');
      must(s.armies[from] > 1, 'err.oneArmy');
      must(!isSafe(s, to), 'err.safe');
      must(!allied(s, seat, s.owner[to]), 'err.truce');
      const dice = a.dice == null ? 3 : a.dice;
      must(int(dice) && dice >= 1 && dice <= 3, 'err.bad');
      // to the end: keep rolling while three dice are possible (or as many as at the start, if fewer)
      const floor = a.all ? Math.min(3, s.armies[from] - 1) : 0, tank = arms.hasTank(s, from), victim = s.owner[to];
      const b = assault(s, s.armies[from] - 1, to, { dice, all: !!a.all, floor, tank });
      s.armies[from] -= b.la;
      count(s, seat, victim, b);
      ev.push({ k: 'battle', p: seat, q: victim, from, to, ...b, ...(tank && { tank }) });
      if (!b.taken) break;
      arms.seized(s, from, to);
      const max = s.armies[from] - 1, min = Math.min(b.a.length, max);
      s.pending = { from, to, min, max };
      conquer(s, seat, to, ev);
      if (min === max) occupy(s, seat, max, ev);
      break;
    }
    case 'occupy': {
      must(s.pending, 'err.phase');
      must(int(a.n) && a.n >= s.pending.min && a.n <= s.pending.max, 'err.pool');
      occupy(s, seat, a.n, ev);
      break;
    }
    case 'endAttack':
      must(s.phase === 'attack', 'err.phase'); must(!s.pending, 'err.occupy');
      s.phase = 'fortify';
      break;
    case 'fortify': {
      must(s.phase === 'attack' || s.phase === 'fortify', 'err.phase'); must(!s.pending, 'err.occupy');
      const from = terr(a.from), to = terr(a.to);
      must(from !== to && s.owner[from] === seat && s.owner[to] === seat, 'err.notYours');
      const near = map.territories[from].adj.includes(to), ferry = near ? null : arms.ferries(s, seat, from).get(to);
      must(near || ferry, 'err.notNear');
      must(int(a.n) && a.n >= 1 && a.n < s.armies[from], 'err.pool');
      must(!ferry || a.n <= ferry.n, 'err.hold');
      s.armies[from] -= a.n; s.armies[to] += a.n;
      if (near) arms.moved(s, from, to, a); // tanks and aircraft go along where there is room for them, unless left behind
      ev.push({ k: 'move', p: seat, from, to, n: a.n, ...(ferry && { z: ferry.z }) });
      checkWin(s, ev);
      if (s.phase !== 'over') endTurn(s, ev);
      break;
    }
    case 'end':
      must(s.phase === 'attack' || s.phase === 'fortify', 'err.phase'); must(!s.pending, 'err.occupy');
      endTurn(s, ev);
      break;
    default: throw new Error('err.bad');
  }
  s.seq++;
  return ev;
}
// Dice until the territory falls or the attack stops; `n` armies can be lost. A tank adds one to the best die.
function assault(s, n, to, { dice = 3, all = true, floor = 1, tank = false }) {
  let la = 0, ld = 0, rolls = 0, A, D;
  do {
    A = rollDice(Math.min(dice, n - la), s.rng); D = rollDice(Math.min(3, s.armies[to]), s.rng);
    let x = 0, y = 0;
    for (let i = 0; i < Math.min(A.length, D.length); i++) if (A[i] + (tank && !i ? 1 : 0) > D[i]) y++; else x++; // ties: the defender wins
    s.armies[to] -= y; la += x; ld += y; rolls++;
  } while (all && s.armies[to] > 0 && n - la >= Math.max(1, floor));
  return { a: A, d: D, la, ld, rolls, taken: s.armies[to] === 0 };
}
function count(s, seat, victim, { la, ld }) { const me = s.players[seat].st, foe = s.players[victim].st; me.losses += la; me.kills += ld; foe.losses += ld; foe.kills += la; }
// a territory with no defenders left changes hands
function conquer(s, seat, to, ev) {
  const victim = s.owner[to], foe = s.players[victim], me = s.players[seat];
  s.owner[to] = seat; s.conquered = true; s.taken++; me.st.won++; foe.st.lost++;
  if (countOf(s, victim) > 0) return;
  foe.alive = false; foe.killedBy = seat;
  me.cards.push(...foe.cards); foe.cards = [];
  arms.disband(s, victim);
  ev.push({ k: 'out', p: victim, by: seat });
  if (s.truces) { const two = s.players.filter(plays).length < 3; s.offers = two ? [] : s.offers.filter((o) => o.a !== victim && o.b !== victim); endTruces(s, (x) => two || x.a === victim || x.b === victim, ev); } // between the last two there is no peace
  if (s.limit && s.ending === 'round' && s.reshuffled) s.sudden = true; // from the second deck on, an elimination ends the game
}
// a landing is fought to the end: whoever goes ashore does not come back
function land(s, seat, a, ev) {
  const to = a.to, victim = s.owner[to], n = arms.embark(s, seat, a, ev);
  if (n < 1) return;
  const b = assault(s, n, to, {});
  count(s, seat, victim, b);
  ev.push({ k: 'battle', p: seat, q: victim, from: a.from, to, z: a.z, n, ...b });
  if (!b.taken) return;
  arms.seized(s, null, to);
  s.armies[to] = n - b.la;
  conquer(s, seat, to, ev);
  settled(s, ev);
}
// on to the attack when no army is left, or none of those left has a place to go
function placed(s, seat) {
  if (s.pool > 0 && s.owner.some((o, t) => o === seat && (roomFor(s, t) > 0 || canBuild(s, seat, t)))) return;
  if (s.pool > 0 && arms.KINDS.some((k) => arms.placesFor(s, seat, k).length)) return;
  s.pool = 0; s.phase = 'attack';
}
function occupy(s, seat, n, ev) {
  const { from, to } = s.pending;
  s.armies[from] -= n; s.armies[to] = n; s.pending = null;
  ev.push({ k: 'occupy', p: seat, from, to, n });
  settled(s, ev);
}
function settled(s, ev) {
  checkWin(s, ev);
  if (s.sudden && s.phase !== 'over') { s.sudden = false; if (!winOnPoints(s, ev)) s.endRound = s.round + 1; }
}

// What one player (or a spectator, seat null) may know.
export function viewFor(s, seat) {
  const over = s.phase === 'over', { deck, discard, frames, saga, players, made, ...pub } = s;
  const seen = foggy(s) ? sightOf(s, seat) : null; // hidden armies are sent as 0, with their territories in `hidden`
  return {
    ...pub, owner: s.owner.slice(), armies: s.armies.map((n, t) => (!seen || seen.has(t) ? n : 0)), ...(s.arms && { arms: arms.armsFor(s, seat, seen) }), hidden: seen ? s.owner.flatMap((o, t) => (o >= 0 && !seen.has(t) ? [t] : [])) : [],
    pending: s.pending && (!seen || seat === s.turn) ? { ...s.pending } : null, centres: s.centres && s.centres.slice(), placed: (s.placed || []).slice(), capitals: s.capitals && s.capitals.slice(), me: seat,
    ...(s.truces && { truces: s.truces.map((x) => ({ ...x })), offers: s.offers.filter((o) => o.a === seat || o.b === seat).map((o) => ({ ...o })), rest: { ...s.rest }, shame: s.shame.slice() }), deckLeft: deck.length,
    players: players.map((p, i) => ({ ...p, st: { ...p.st }, cards: i === seat ? p.cards.slice() : null, hand: p.cards.length, mission: i === seat || over ? p.mission : null })),
    ...(over ? { frames, saga } : {}),
  };
}

// --- odds ---------------------------------------------------------------------------------------------
// chance that `a` attacking armies (one more stays behind) take a territory held by `d`
const LOSS = {};
export function losses(a, d, tank) { // probabilities of the attacker losing 0, 1, ... armies in one roll
  const id = a * 10 + d + (tank ? 100 : 0);
  if (LOSS[id]) return LOSS[id];
  const out = new Array(Math.min(a, d) + 1).fill(0), total = 6 ** (a + d), v = new Array(a + d);
  for (let i = 0; i < total; i++) {
    let x = i;
    for (let k = 0; k < a + d; k++) { v[k] = x % 6; x = Math.floor(x / 6); }
    const A = v.slice(0, a).sort((p, q) => q - p), D = v.slice(a).sort((p, q) => q - p);
    let lost = 0;
    for (let k = 0; k < out.length - 1; k++) if (A[k] + (tank && !k ? 1 : 0) <= D[k]) lost++;
    out[lost]++;
  }
  return (LOSS[id] = out.map((n) => n / total));
}
const ODDS = new Map();
export function winChance(a, d, tank = false) {
  if (a <= 0) return 0;
  if (d <= 0) return 1;
  if (a > 60 || d > 60) { const k = 60 / Math.max(a, d); a = Math.max(1, Math.round(a * k)); d = Math.max(1, Math.round(d * k)); }
  const id = a * 100 + d + (tank ? 1e5 : 0);
  if (ODDS.has(id)) return ODDS.get(id);
  const p = losses(Math.min(3, a), Math.min(3, d), tank), n = p.length - 1;
  let sum = 0;
  for (let k = 0; k <= n; k++) sum += p[k] * winChance(a - k, d - (n - k), tank);
  ODDS.set(id, sum);
  return sum;
}
// repeatable dice for tests
export const seededRandom = (seed) => rngFrom(hashSeed(seed));
