// Computer player. chooseAction(view, seat) returns one action at a time from what that seat may
// know (viewFor), so it never looks at other players' cards or missions.
import { mapOf, setsIn, winChance, countOf, holdsContinent, activeMission, isSafe, pointsIn, pointsOf, closingTotal, roomFor, canBuild, barred, allied, truceOf, truceBar, canBreak, HAND_LIMIT } from './engine.js';
import { hasTank, placesFor, isNaval, KINDS } from './arms.js';
import { buying, fighting } from './ai-arms.js';
import { strategist } from './ai-plan.js';

export const LEVELS = [1, 2, 3, 4, 5];
export const STYLES = ['balanced', 'aggressive', 'cautious'];
const NOISE = { 1: 6, 2: 3, 3: 1.2, 4: 0.4, 5: 0 };      // how much chance blurs its judgement
const COURAGE = { aggressive: 0.5, balanced: 0.62, cautious: 0.74 }; // winning chance it asks for
const KEEP = { aggressive: 1, balanced: 2, cautious: 3 };  // armies it likes to leave behind

const closing = (v) => v.endRound > 0 && v.round >= v.endRound - 1; // the end is near: points matter
function plan(v, seat) {
  const map = mapOf(v), level = v.players[seat].level, m = activeMission(v, seat, v.players[seat].mission);
  // how much each continent matters now: how close it is, how much it pays, whether the mission wants it
  const want = map.continents.map((c) => {
    const mine = c.territories.filter((t) => v.owner[t] === seat).length / c.territories.length;
    let w = mine * mine * 5 + (c.bonus / c.territories.length) * 2 - c.borders * 0.15;
    if (level >= 3 && m?.k === 'cont' && m.c.includes(c.id)) w += 4;
    return w;
  });
  const best = want.indexOf(Math.max(...want));
  const value = (t) => { // of taking an enemy territory
    const foe = v.owner[t], c = map.continents[map.territories[t].continent];
    let x = 1 + want[c.id] * 0.5 + (c.id === best ? 2 : 0);
    if (c.territories.every((o) => o === t || v.owner[o] === seat)) x += c.bonus * 1.4;
    if (level >= 3 && holdsContinent(v, foe, c)) x += c.bonus;
    const left = countOf(v, foe);
    if (level >= 4 && left <= 3 && v.players[foe].kind !== 'neutral') x += 2 + v.players[foe].hand * 1.2;
    if (m?.k === 'kill' && foe === m.p) x += 3.5;
    if (v.capitals?.includes(t) && level >= 2) x += 6; // an enemy's capital, or your own to take back
    if (v.centres?.includes(t)) x += 1.5;
    if ((v.limit || v.rounds) && level >= 2) x += pointsIn(v, t) * (closing(v) ? 1 : 0.15);
    // fewer borders to defend afterwards
    x += map.territories[t].adj.filter((o) => v.owner[o] === seat).length * 0.4;
    return x;
  };
  return { map, level, style: v.players[seat].style, mission: m, want, best, value, foes: (t) => map.territories[t].adj.filter((o) => v.owner[o] !== seat) };
}

export function chooseAction(v, seat, rng = Math.random) {
  const P = plan(v, seat), { map, level, style, value, foes } = P;
  const noise = () => (rng() - 0.5) * NOISE[level], S = level >= 4 && v.phase !== 'setup' ? strategist(v, seat, rng) : null; // the best two levels plan ahead
  const mine = map.territories.map((t) => t.id).filter((t) => v.owner[t] === seat);
  const top = (list, score) => { let b = null, bs = -Infinity; for (const x of list) { const s = score(x); if (s > bs) { bs = s; b = x; } } return [b, bs]; };
  // the best target next to a territory, were it to hold `n` armies
  const chance = (t, n) => { let b = { s: -1, to: null, p: 0 }; for (const o of foes(t)) { if (barred(v, seat, o)) continue; const p = winChance(n - 1, v.armies[o], hasTank(v, t)), s = p * value(o); if (s > b.s) b = { s, to: o, p }; } return b; };
  const threat = (t) => foes(t).reduce((n, o) => n + (v.armies[o] - 1) * (allied(v, seat, v.owner[o]) ? 0.25 : 1), 0) / (v.armies[t] + 1);

  if (v.pending) {
    if (S) return { type: 'occupy', n: S.enter(v.pending) };
    const { from, to, min, max } = v.pending, back = foes(from), ahead = foes(to);
    if (!back.length) return { type: 'occupy', n: max };
    if (!ahead.length) return { type: 'occupy', n: min };
    const keep = Math.min(max - min, KEEP[style] + (from === v.capitals?.[seat] ? 3 : 0) + (level >= 4 ? Math.floor(back.reduce((n, o) => Math.max(n, v.armies[o]), 0) / 3) : 0));
    return { type: 'occupy', n: chance(from, max).s > chance(to, max).s * 1.3 ? min : max - keep };
  }

  if (v.phase === 'setup' || v.phase === 'reinforce') {
    if (v.phase === 'reinforce') {
      const hand = v.players[seat].cards, sets = setsIn(hand, v.size, v.owner, seat);
      // good players wait for a richer set while the hand is short
      if (sets.length && v.traded !== v.turns && (hand.length >= 5 || sets[0].value >= (level >= 4 ? 8 : 4)) || hand.length >= HAND_LIMIT) return { type: 'trade', cards: sets[0].cards };
      if (v.truces) {
        // a truce that leaves nobody to attack, or that protects the player to destroy, is not worth keeping
        const pact = truceOf(v, seat), friend = pact && (pact.a === seat ? pact.b : pact.a);
        if (pact && canBreak(v, seat) && (!mine.some((t) => foes(t).some((o) => !barred(v, seat, o))) || (level >= 4 && P.mission?.k === 'kill' && P.mission.p === friend && countOf(v, friend) <= 4))) return { type: 'break' };
        if (!pact && level >= 2 && v.asked !== v.turns && rng() < 0.3) { // make peace with the neighbour that threatens most
          const near = v.players.map((_, i) => mine.reduce((n, t) => n + foes(t).reduce((k, o) => k + (v.owner[o] === i ? v.armies[o] : 0), 0), 0));
          const [to, n] = top(v.players.map((_, i) => i).filter((i) => i !== seat && !truceBar(v, seat, i) && !v.offers.some((o) => o.a === i || o.b === i) && !(P.mission?.k === 'kill' && P.mission.p === i)), (i) => near[i]);
          if (to != null && n > 0) return { type: 'offer', to, n: 1 + Math.floor(rng() * 3) };
        }
      }
    }
    const border = mine.filter((t) => foes(t).length), home = v.capitals?.[seat];
    const score = S ? (b) => S.reinforced(b, Math.min(v.pool, Math.max(1, roomFor(v, b)))) : (b) => {
      const c = map.continents[map.territories[b].continent];
      const attack = chance(b, v.armies[b] + v.pool).s;
      const defend = threat(b) * (holdsContinent(v, seat, c) ? 2.5 : 0.5) * (style === 'cautious' ? 1.5 : 1);
      return attack * (style === 'aggressive' ? 1.3 : 1) + defend + (b === home ? threat(b) * 2 : 0) + (v.phase === 'setup' ? P.want[c.id] * 0.6 - v.armies[b] * 0.25 : 0) + noise();
    };
    if (v.arms && v.phase === 'reinforce') { const a = buying(v, seat, P, border.length ? top(border, (b) => chance(b, v.armies[b] + v.pool - 3).s)[0] : null, rng); if (a) return a; }
    if (v.centres && v.phase === 'reinforce') { // build where the front is, then send everything there
      const [site] = top(border.filter((b) => canBuild(v, seat, b)), score), near = border.filter((b) => v.centres.includes(b)).length;
      if (site != null && near < 1 + Math.floor(mine.length / 7)) return { type: 'build', t: site };
      const open = mine.filter((b) => roomFor(v, b) > 0), list = [open.filter((b) => v.centres.includes(b) && foes(b).length), open.filter((b) => foes(b).length), open].find((l) => l.length);
      if (!list) { const site2 = mine.find((b) => canBuild(v, seat, b)); return site2 != null ? { type: 'build', t: site2 } : lastBuy(v, seat); }
      const [b] = top(list, score);
      return { type: 'place', t: b, n: roomFor(v, b) };
    }
    if (S && P.mission?.k === 'land2') { // two armies everywhere, when that is all it takes to win
      const alone = mine.filter((t) => v.armies[t] === 1);
      if (alone.length && mine.length - alone.length + Math.min(alone.length, v.pool) >= P.mission.n) return { type: 'place', t: alone[0], n: 1 };
    }
    const [t] = top(border.length ? border : mine, score);
    return { type: 'place', t, n: v.phase === 'setup' ? Math.min(v.pool, level >= 3 ? 3 : 1) : level >= 3 && v.pool > 8 ? Math.ceil(v.pool * 0.6) : level >= 2 ? v.pool : Math.min(v.pool, 2) };
  }

  if (v.phase === 'attack') {
    // ahead on points and about to roll to close the game: a third conquest would take the roll away
    if (level >= 4 && v.taken === 2 && closingTotal(v, seat) && v.players.every((p, i) => i === seat || p.kind === 'neutral' || pointsOf(v, i) < pointsOf(v, seat))) return { type: 'endAttack' };
    const extra = fighting(v, seat, P, COURAGE[style] - Math.min(0.12, v.round / 400), rng); if (extra) return extra;
    if (S) { const a = S.attack(); return a ? { type: 'attack', from: a.from, to: a.to, all: true } : { type: 'endAttack' }; }
    let best = { s: 0 };
    for (const from of mine) {
      if (v.armies[from] < 2) continue;
      for (const to of foes(from)) {
        if (barred(v, seat, to)) continue;
        const p = winChance(v.armies[from] - 1, v.armies[to], hasTank(v, from));
        // once the card is safe, attack only when it is worth more; with huge armies, get moving
        let need = COURAGE[style] + (v.conquered ? 0.1 : 0) - (v.armies[from] > 25 ? 0.12 : 0) - Math.min(0.12, v.round / 400);
        if (value(to) > 8) need -= 0.1;
        if (closing(v)) need -= 0.08; // little time left: territories are worth more than armies
        if (p < need || (v.armies[from] <= 3 && v.conquered)) continue;
        const s = p * value(to) + noise();
        if (s > best.s) best = { s, from, to };
      }
    }
    if (best.from != null && !(level === 1 && v.conquered && rng() < 0.5)) return { type: 'attack', from: best.from, to: best.to, all: true };
    return { type: 'endAttack' };
  }

  // one move: the largest army with nothing to do, a step towards the nearest border that needs it
  const shift = S?.shift(); if (shift) return { type: 'fortify', from: shift.from, to: shift.to, n: shift.n };
  const dist = new Map(), q = mine.filter((t) => foes(t).length);
  q.forEach((t) => dist.set(t, 0));
  for (let h = 0; h < q.length; h++) for (const o of map.territories[q[h]].adj) if (v.owner[o] === seat && !dist.has(o)) { dist.set(o, dist.get(q[h]) + 1); q.push(o); }
  const [from] = top(mine.filter((t) => v.armies[t] > 1 && !foes(t).length), (t) => v.armies[t] + noise());
  if (from != null && level > 1) {
    const [to] = top(map.territories[from].adj.filter((o) => v.owner[o] === seat && (dist.get(o) ?? 99) < (dist.get(from) ?? 99)), (o) => threat(o) + chance(o, v.armies[o]).s);
    let n = v.armies[from] - 1;
    if (P.mission?.k === 'land2' && n > 1) n--; // that mission wants two armies everywhere
    if (to != null) return { type: 'fortify', from, to, n };
  }
  return { type: 'end' };
}

// with production centres, armies that have no place to go can still become special forces
const lastBuy = (v, seat) => { for (const what of KINDS) { const [at] = placesFor(v, seat, what); if (at != null) return { type: 'buy', what, [isNaval(what) ? 'z' : 't']: at }; } throw new Error('nothing to do'); };

// Answer to an offer of a truce from player `from`.
export function answerTruce(v, seat, from, rng = Math.random) {
  const { level, style, mission } = plan(v, seat), map = mapOf(v), share = (i) => countOf(v, i) / map.playable;
  const yes = (() => {
    if (truceBar(v, seat, from)) return false;
    if (mission?.k === 'kill' && mission.p === from) return false;
    if (level >= 3 && share(from) > 0.4) return false;            // the strongest must be stopped
    const others = v.owner.some((o, t) => o === seat && map.territories[t].adj.some((n) => v.owner[n] !== seat && v.owner[n] !== from));
    if (!others) return false;                                     // nobody else left to attack
    return rng() < { cautious: 0.85, balanced: 0.65, aggressive: 0.4 }[style] + (share(seat) < share(from) ? 0.1 : 0);
  })();
  return { type: 'answer', to: from, yes };
}

// Used when a player's time runs out: finish what must be finished, then pass.
export function autoAction(v, seat) {
  if (v.pending || v.phase === 'setup' || v.phase === 'reinforce') return chooseAction(v, seat);
  return { type: 'end' };
}
