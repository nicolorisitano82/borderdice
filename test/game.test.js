// Borderdice: map generator, rules, hidden information, and whole games played by the computer.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { rngFrom, generateMap, clampSize, cleanSeed, validSeed, newSeed, SEED_MAX, SIZE_MAX, WORLD_KEYS, sizeFor } from '../public/map.js';
import { newGame, apply, viewFor, setValue, setsIn, winChance, seededRandom, countOf, armiesOf, incomeOf, missionProgress, mapOf, isSafe, pointsOf, eventsFor, truceOf, allied, truceBar, breakCost } from '../public/engine.js';
import { chooseAction, autoAction, answerTruce } from '../public/ai.js';
import { dailyConfig, dailyDice, dailyResult, numberOf, validDay, streakOf } from '../public/daily.js';
import { cleanNick, validNick, uniqueNick } from '../public/nick.js';
import { parseAnnouncement } from '../public/lobby.js';
import { makePause, readPause, openLock, openGame, printOf, sameMap } from '../public/pause.js';

// --- maps ---
for (const size of [18, 24, 42, 67, SIZE_MAX]) for (const seed of ['AAAAAA', 'RISK22', 'ZZ9ZZ9']) {
  const m = generateMap(seed, size);
  assert.equal(m.territories.length, size);
  assert.equal(new Set(m.territories.map((t) => t.name)).size, size, 'names are unique');
  for (const t of m.territories) {
    assert.ok(t.adj.length >= 1 && t.loops[0].length > 8);
    for (const o of t.adj) assert.ok(m.territories[o].adj.includes(t.id), 'borders go both ways');
    for (const [x, y] of t.loops[0]) assert.ok(x > 0 && y > 0 && x < m.W && y < m.H);
  }
  const seen = new Set([0]);
  for (const t of seen) for (const o of m.territories[t].adj) seen.add(o);
  assert.equal(seen.size, size, 'every territory can be reached');
  assert.equal(m.continents.reduce((n, c) => n + c.territories.length, 0), size);
  assert.ok(m.continents.every((c) => c.territories.length >= 3 && c.bonus >= 2));
}
{ // same seed, same map, also when generated again from scratch
  const again = await import('../public/map.js?again');
  assert.equal(JSON.stringify(again.generateMap('RISK22', 42)), JSON.stringify(generateMap('RISK22', 42)));
  const src = readFileSync(new URL('../public/map.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
  assert.ok(!/Math\.(sin|cos|tan|atan2?|pow|exp|log\w*|hypot|cbrt|random)\b|\*\*/.test(src), 'only arithmetic that is exact everywhere');
  assert.equal(clampSize(10, 6), 30);
  assert.equal(clampSize(500, 2), SIZE_MAX);
}
{ // seeds are free text, and a seed somebody wrote down must keep its map: if this hash changes, every shared seed breaks
  const m = generateMap('20270101', 42);
  assert.equal(createHash('sha256').update(JSON.stringify([m.territories, m.continents, m.routes])).digest('hex').slice(0, 16), '7656f5da2616607f');
  for (const s of ['1', '-42', 'casa di Ada', 'a/b?&=#', '<b>x</b>', 'città 🏰', '地図', '__proto__']) { assert.ok(validSeed(s), s); assert.equal(generateMap(s, 24).territories.length, 24); }
  assert.notEqual(JSON.stringify(generateMap('ada', 24).territories), JSON.stringify(generateMap('Ada', 24).territories));
  assert.equal(cleanSeed('  casa \n di\u202e Ada  '), 'casa di Ada');
  assert.equal([...cleanSeed('🏰'.repeat(50))].length, SEED_MAX);
  assert.equal(SEED_MAX, 12);
  assert.ok(validSeed(newSeed()) && validSeed('x'.repeat(12)));
  for (const bad of ['', ' ', ' a', 'a  b', 'x'.repeat(13), 20270101, null, undefined, {}]) assert.ok(!validSeed(bad));
}

// --- sets of cards (size 42: card % 3 = infantry, cavalry, artillery; 42 and 43 are jokers) ---
assert.equal(setValue([2, 5, 8], 42), 4);
assert.equal(setValue([0, 3, 6], 42), 6);
assert.equal(setValue([1, 4, 7], 42), 8);
assert.equal(setValue([0, 1, 2], 42), 10);
assert.equal(setValue([0, 3, 42], 42), 12);
assert.equal(setValue([0, 1, 42], 42), 0);
assert.equal(setValue([0, 42, 43], 42), 0);
assert.equal(setValue([0, 0, 0], 42), 0);
assert.equal(setsIn([0, 1, 2], 42, new Array(42).fill(1), 1)[0].value, 16, 'two more for each territory you hold');

// --- odds: one against one, 15 of 36; three dice each favour the defender ---
assert.ok(Math.abs(winChance(1, 1) - 15 / 36) < 1e-12);
assert.ok(winChance(3, 3) < 0.35 && winChance(20, 5) > 0.95 && winChance(200, 150) > 0);

// --- rules ---
const human = (n) => Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'human' }));
{
  const rng = seededRandom('setup'), s = newGame({ seed: 'AAAAAA', size: 42, players: human(3) }, rng);
  assert.deepEqual([0, 1, 2].map((p) => countOf(s, p)), [14, 14, 14]);
  assert.equal(s.pool, 3);
  const first = s.turn, t = s.owner.indexOf(first);
  assert.throws(() => apply(s, (first + 1) % 3, { type: 'place', t }), /err.turn/);
  assert.throws(() => apply(s, first, { type: 'place', t: s.owner.indexOf((first + 1) % 3) }), /err.notYours/);
  for (const n of [0, -1, 1.5, 4, '1', NaN]) assert.throws(() => apply(s, first, { type: 'place', t, n }), /err.pool/);
  for (const bad of [null, {}, { type: 'place', t: 99 }, { type: 'place', t: '__proto__' }]) assert.throws(() => apply(s, first, bad));
  apply(s, first, { type: 'place', t, n: 3 });
  assert.equal(s.turn, (first + 1) % 3, 'three armies each, in turn');
  while (s.phase === 'setup') apply(s, s.turn, { type: 'place', t: s.owner.indexOf(s.turn), n: s.pool });
  assert.deepEqual([0, 1, 2].map((p) => armiesOf(s, p)), [35, 35, 35]);
  assert.equal(s.turn, first);
  assert.equal(s.pool, incomeOf(s, first));
}
const ready = (n = 3, opt = {}) => newGame({ seed: 'AAAAAA', size: 42, players: human(n), autoSetup: true, ...opt }, seededRandom('r' + n));
// dice that always favour the attacker or the defender: attack dice are rolled first
const fixed = (list) => { let i = 0; return () => (list[i++ % list.length] - 0.5) / 6; };
{
  const s = ready(), me = s.turn, foe = (me + 1) % 3, map = mapOf(s);
  s.owner.fill(me); s.armies.fill(1); s.players.forEach((p) => { p.mission = { k: 'all' }; });
  const to = 0, from = map.territories[0].adj[0], far = map.territories.find((t) => t.id !== to && !t.adj.includes(to)).id;
  const last = map.territories.find((t) => t.id !== to && t.id !== from && t.id !== far).id;
  s.owner[to] = foe; s.owner[last] = (me + 2) % 3; s.armies[from] = 6; s.armies[to] = 2; s.armies[far] = 5; s.phase = 'attack'; s.pool = 0; s.round = 5;
  s.players[foe].cards = [3, 4];
  assert.throws(() => apply(s, me, { type: 'attack', from: far, to }), /err.notNear/);
  // equal dice: the defender wins
  apply(s, me, { type: 'attack', from, to }, fixed([4]));
  assert.deepEqual([s.armies[from], s.armies[to]], [4, 2]);
  s.armies[from] = 6;
  const ev = apply(s, me, { type: 'attack', from, to }, fixed([6, 6, 6, 1, 1]));
  assert.ok(ev.some((e) => e.k === 'battle' && e.taken) && ev.some((e) => e.k === 'out' && e.p === foe));
  assert.deepEqual(s.players[me].cards, [3, 4], 'the cards of an eliminated player');
  assert.deepEqual(s.pending, { from, to, min: 3, max: 5 });
  assert.throws(() => apply(s, me, { type: 'occupy', n: 2 }), /err.pool/);
  assert.throws(() => apply(s, me, { type: 'end' }), /err.occupy/);
  apply(s, me, { type: 'occupy', n: 4 });
  assert.deepEqual([s.armies[from], s.armies[to]], [2, 4]);
  apply(s, me, { type: 'end' });
  assert.equal(s.players[me].cards.length, 3, 'one card after a turn with a conquest');
  assert.equal(s.turn, (me + 2) % 3, 'eliminated players are skipped');
}
{ // missions: destroying somebody already destroyed by others becomes a land mission
  const s = ready(4), me = s.turn;
  s.players[me].mission = { k: 'kill', p: (me + 1) % 4 };
  s.players[(me + 1) % 4].alive = false; s.players[(me + 1) % 4].killedBy = (me + 2) % 4;
  assert.equal(missionProgress(s, me, s.players[me].mission).need, 24);
  s.players[(me + 1) % 4].killedBy = me;
  assert.deepEqual(missionProgress(s, me, s.players[me].mission), { have: 1, need: 1 });
  for (let n = 3; n <= 6; n++) for (let k = 0; k < 20; k++) newGame({ seed: 'AAAAAA', size: 42, players: human(n), autoSetup: true }, seededRandom(`m${n}${k}`)).players.forEach((p, i) => assert.ok(p.mission && !(p.mission.k === 'kill' && p.mission.p === i)));
}
{ // nobody sees other players' cards and missions, nor the deck
  const s = ready(3); s.players.forEach((p, i) => { p.cards = [i]; });
  for (const seat of [0, null]) {
    const v = viewFor(s, seat);
    assert.ok(!('deck' in v) && !('discard' in v) && !('frames' in v));
    v.players.forEach((p, i) => { assert.equal(p.hand, 1); assert.equal(p.cards === null, i !== seat); assert.equal(p.mission === null, i !== seat); });
  }
}
{ // two players: the neutral army never moves
  const s = ready(2);
  assert.deepEqual(s.players.map((p) => p.kind), ['human', 'human', 'neutral']);
  const first = s.turn;
  for (let k = 0; k < 4; k++) { while (s.phase === 'reinforce') apply(s, s.turn, { type: 'place', t: s.owner.indexOf(s.turn), n: s.pool }); apply(s, s.turn, { type: 'end' }); assert.ok(s.turn < 2); }
  assert.equal(s.turn, first);
}

{ // nobody is eliminated before the end of the fourth round
  const s = ready(3), me = s.turn, foe = (me + 1) % 3, map = mapOf(s);
  const to = 0, from = map.territories[0].adj[0];
  s.owner.fill((me + 2) % 3); s.owner[to] = foe; s.owner[from] = me; s.armies[from] = 9; s.armies[to] = 1; s.phase = 'attack'; s.pool = 0;
  s.players.forEach((p) => { p.mission = { k: 'all' }; });
  for (const round of [1, 4]) { s.round = round; assert.ok(isSafe(s, to)); assert.throws(() => apply(s, me, { type: 'attack', from, to }), /err.safe/); }
  assert.ok(chooseAction(viewFor(s, me), me, () => 0.5).to !== to);
  s.round = 5;
  apply(s, me, { type: 'attack', from, to }, fixed([6, 6, 6, 1]));
  assert.ok(!s.players[foe].alive);
  const two = ready(2); two.owner.fill(0); two.owner[3] = 2; two.round = 1;
  assert.ok(!isSafe(two, 3), 'the neutral army is not protected');
}
// --- time limit ---
const pass = (s, rng) => { if (s.phase === 'reinforce') { s.phase = 'attack'; s.pool = 0; } return apply(s, s.turn, { type: 'end' }, rng); };
const timed = (opt) => ready(3, { missions: false, ...opt });
{ // the round is completed, then the points decide; a territory is worth the territories it borders
  const s = timed({ limit: 30 }), map = mapOf(s), first = s.turn;
  assert.equal(pointsOf(s, 0) + pointsOf(s, 1) + pointsOf(s, 2), map.territories.reduce((n, t) => n + t.adj.length, 0));
  pass(s); assert.equal(s.endRound, 0);
  s.played = 30 * 60000;
  assert.ok(pass(s).some((e) => e.k === 'time' && e.n === 1));
  assert.equal(s.phase, 'reinforce', 'everybody plays the same number of turns');
  assert.notEqual(s.turn, first);
  s.armies[s.owner.indexOf(0)]++; // no tie here: that is the next test
  const best = [0, 1, 2].sort((a, b) => pointsOf(s, b) - pointsOf(s, a) || armiesOf(s, b) - armiesOf(s, a))[0];
  pass(s);
  assert.deepEqual([s.phase, s.winner, s.why], ['over', best, 'points']);
}
{ // a complete tie: one more round, only between those players
  const s = timed({ limit: 15 }), map = mapOf(s), a = s.turn, b = (a + 1) % 3, c = (a + 2) % 3;
  const [x, y] = [2, 3, 4, 5].map((n) => map.territories.filter((t) => t.adj.length === n).map((t) => t.id)).find((l) => l.length >= 2);
  s.owner.fill(c); s.armies.fill(1); s.owner[x] = a; s.owner[y] = b; s.played = 1e9;
  s.players[c].kind = 'neutral'; // holds the rest of the map, but is not in the running
  pass(s); const ev = pass(s);
  assert.ok(ev.some((e) => e.k === 'tie'));
  assert.deepEqual([s.phase, s.only.slice().sort(), s.round, s.endRound], ['reinforce', [a, b].sort(), 2, 2]);
  s.armies[x] += 5; pass(s); pass(s);
  assert.deepEqual([s.phase, s.winner], ['over', a]);
}
{ // tournament ending: the last player of the last round rolls first, with 4, then 5, 6, 7 and no more
  const high = fixed([6, 6]), s = timed({ limit: 30, ending: 'dice' });
  s.played = 1e9;
  const got = [];
  for (let k = 0; k < 20; k++) { const c = pass(s, high).find((e) => e.k === 'close'); got.push(c ? c.n : 0); }
  assert.deepEqual(got, [0, 0, 0, 0, 0, 4, 4, 4, 5, 5, 5, 6, 6, 6, 7, 7, 7, 7, 7, 7]);
  s.taken = 3;
  assert.ok(pass(s, fixed([1, 1])).some((e) => e.k === 'noClose') && s.phase !== 'over', 'three conquests: no roll');
  s.taken = 2;
  pass(s, fixed([3, 4]));
  assert.deepEqual([s.phase, s.why], ['over', 'points']);
}
{ // from the second deck on, an elimination ends a timed game
  const s = timed({ limit: 30 }), me = s.turn, foe = (me + 1) % 3, map = mapOf(s), to = 0, from = map.territories[0].adj[0];
  s.owner.fill(me); s.owner[to] = foe; s.owner[map.territories.find((t) => t.id !== to && t.id !== from).id] = (me + 2) % 3;
  s.armies.fill(2); s.armies[to] = 1; s.round = 9; s.phase = 'attack'; s.pool = 0; s.reshuffled = true;
  apply(s, me, { type: 'attack', from, to }, fixed([6, 1]));
  assert.deepEqual([s.phase, s.winner, s.why], ['over', me, 'points']);
}

// --- optional rules ---
for (const size of [18, 42, 90]) for (const seed of ['20270101', 'AAAAAA', 'RISK22']) { // impassable territories
  const m = generateMap(seed, size, true), plain = generateMap(seed, size), out = m.territories.filter((t) => t.blocked).map((t) => t.id);
  assert.ok(out.length >= 1 && out.length <= Math.round(size / 10) && m.playable === size - out.length, `${seed}/${size}: ${out.length} blocked`);
  const free = m.territories.filter((t) => !t.blocked), seen = new Set([free[0].id]);
  for (const t of seen) for (const o of m.territories[t].adj) { assert.ok(!out.includes(o)); seen.add(o); }
  assert.equal(seen.size, m.playable, 'the rest stays connected');
  assert.ok(m.continents.every((c) => c.territories.length >= 3 && !c.territories.some((t) => out.includes(t))));
  assert.ok(plain.territories.every((t) => !t.blocked), 'the plain map is not touched');
  assert.equal(generateMap(seed, size, true), m);
}
{
  const s = ready(3, { blocked: true }), out = mapOf(s).territories.filter((t) => t.blocked).map((t) => t.id);
  assert.ok(out.every((t) => s.owner[t] === -1 && s.armies[t] === 0 && !s.deck.includes(t)));
  assert.equal(s.deck.length, mapOf(s).playable + 2);
  assert.throws(() => apply(s, s.turn, { type: 'place', t: out[0], n: 1 }), /err.notYours/);
}
{ // capitals: one each, public, and whoever holds them all wins
  const s = ready(4, { capitals: true }), me = s.turn;
  assert.ok(s.capitals.every((t, i) => s.owner[t] === i) && new Set(s.capitals).size === 4);
  assert.deepEqual(missionProgress(s, me, s.players[me].mission), { have: 1, need: 4 });
  const to = s.capitals[(me + 1) % 4], from = mapOf(s).territories[to].adj[0];
  for (const t of s.capitals) if (t !== to) s.owner[t] = me;
  s.owner[from] = me; s.armies[from] = 9; s.armies[to] = 1; s.phase = 'attack'; s.pool = 0; s.round = 4;
  assert.throws(() => apply(s, me, { type: 'attack', from, to }), /err.safe/, 'capitals are safe in the first rounds');
  s.round = 5;
  apply(s, me, { type: 'attack', from, to }, fixed([6, 6, 6, 1]));
  if (s.pending) apply(s, me, { type: 'occupy', n: s.pending.max });
  assert.deepEqual([s.phase, s.winner], ['over', me]);
  assert.deepEqual(ready(2, { capitals: true }).capitals.map((t) => t == null), [false, false, true], 'the neutral army has none');
}
{ // fog: only the armies next to yours, in the position and in the events
  const s = ready(3, { fog: true }), map = mapOf(s), v = viewFor(s, 0);
  s.owner.fill(1); s.owner[0] = 0;
  const near = map.territories[0].adj, far = map.territories.filter((t) => t.id && !near.includes(t.id)).map((t) => t.id), w = viewFor(s, 0);
  assert.deepEqual(w.hidden, far);
  assert.ok(far.every((t) => w.armies[t] === 0) && near.every((t) => w.armies[t] === s.armies[t]));
  assert.ok(v.hidden.every((t) => v.owner[t] !== 0));
  assert.equal(viewFor(s, null).hidden.length, 42, 'spectators see no armies');
  const a = far.find((t) => map.territories[t].adj.some((o) => far.includes(o))), b = map.territories[a].adj.find((o) => far.includes(o));
  const ev = [{ k: 'place', p: 1, t: a, n: 7 }, { k: 'battle', p: 1, q: 2, from: a, to: b, la: 3, taken: true }, { k: 'battle', p: 1, q: 2, from: a, to: b, taken: false }, { k: 'move', p: 1, from: a, to: b, n: 4 }, { k: 'place', p: 1, t: near[0], n: 1 }];
  assert.deepEqual(eventsFor(s, 0, ev), [{ k: 'took', p: 1, q: 2, to: b }, ev[4]]);
  s.pending = { from: a, to: b, min: 1, max: 9 }; s.turn = 1;
  assert.equal(viewFor(s, 0).pending, null);
  s.phase = 'over'; s.winner = 1; assert.equal(viewFor(s, 0).hidden.length, 0, 'all is shown at the end');
  assert.equal(eventsFor(ready(3), 0, ev), ev);
}
{ // production centres: three armies, and only there more than one reinforcement
  const s = ready(3, { centres: true }), me = s.turn, [a, b, c] = s.owner.flatMap((o, t) => (o === me ? [t] : []));
  s.pool = 9;
  assert.throws(() => apply(s, me, { type: 'place', t: a, n: 2 }), /err.centre/);
  apply(s, me, { type: 'place', t: a, n: 1 });
  assert.throws(() => apply(s, me, { type: 'place', t: a, n: 1 }), /err.centre/);
  apply(s, me, { type: 'build', t: b });
  assert.deepEqual([s.pool, s.centres], [5, [b]]);
  assert.throws(() => apply(s, me, { type: 'build', t: b }), /err.build/);
  assert.throws(() => apply(s, me, { type: 'build', t: s.owner.indexOf((me + 1) % 3) }), /err.notYours/);
  apply(s, me, { type: 'place', t: b, n: 3 });
  assert.throws(() => apply(s, me, { type: 'build', t: c }), /err.build/, 'not enough armies');
  apply(s, me, { type: 'place', t: b, n: 2 });
  assert.equal(s.phase, 'attack');
  const one = ready(3, { centres: true }), p = one.turn; // nowhere left to put them: the rest is lost
  one.owner.fill((p + 1) % 3); one.owner[5] = p; one.pool = 3;
  apply(one, p, { type: 'place', t: 5, n: 1 });
  assert.deepEqual([one.phase, one.pool], ['attack', 0]);
  assert.throws(() => apply(ready(3), ready(3).turn, { type: 'build', t: 0 }));
}

// --- whole games: they finish, and armies and cards always add up ---
const styles = ['balanced', 'aggressive', 'cautious'];
const lengths = [];
for (const [n, size, missions, extra = {}] of [[3, 42, true, { fog: true, blocked: true, centres: true }], [4, 42, false, { capitals: true }], [6, 60, false, { capitals: true, blocked: true, centres: true }], [2, 24, false, { capitals: true, centres: true }], [2, 18, true], [3, 42, true], [4, 42, true], [6, 42, true], [5, 60, true], [6, 90, true], [3, 24, false]]) for (let g = 0; g < 2; g++) {
  const rng = seededRandom(`game${n}/${size}/${g}`);
  const limit = size < 42 || extra.capitals ? 0 : 30, ending = g ? 'dice' : 'round';
  const s = newGame({ seed: 'GAME2' + 'AB'[g], size, missions, limit, ending, ...extra, players: Array.from({ length: n }, (_, i) => ({ name: 'C' + i, kind: 'computer', level: 1 + ((i + g) % 5), style: styles[i % 3] })) }, rng);
  let steps = 0;
  while (s.phase !== 'over' && steps++ < 60000) {
    if (s.round >= 6) s.played = 30 * 60000; // time is up during the sixth round
    apply(s, s.turn, chooseAction(viewFor(s, s.turn), s.turn, rng), rng);
    assert.equal(s.deck.length + s.discard.length + s.players.reduce((k, p) => k + p.cards.length, 0), mapOf(s).playable + 2);
    assert.ok(s.armies.every((a, t) => a >= 1 || s.pending?.to === t || s.owner[t] === -1));
  }
  assert.equal(s.phase, 'over', `${n} players on ${size} territories: the game ends`);
  if (limit && ending === 'round') assert.ok(s.round <= 7, 'a timed game ends with its round');
  lengths.push(`${n}p/${size}:${s.round}`);
  assert.equal(JSON.stringify(JSON.parse(JSON.stringify(s))), JSON.stringify(s), 'the state is plain JSON');
}
{ // a player out of time: the turn is completed for them
  const s = ready(3), me = s.turn;
  for (let k = 0; k < 50 && s.turn === me; k++) apply(s, me, autoAction(viewFor(s, me), me));
  assert.notEqual(s.turn, me);
}

// --- armies ---
{
  const { ARMY_KEYS, ARMIES, isArmy, dealArmies } = await import('../public/armies.js');
  assert.ok(ARMY_KEYS.length >= 6 && !isArmy('constructor') && !isArmy(null));
  for (const k of ARMY_KEYS) assert.ok(ARMIES[k].every((d) => /^[MLHVCAaZ\d. -]+$/.test(d)), k);
  for (let i = 0; i < 200; i++) {
    const wishes = Array.from({ length: 6 }, () => [undefined, '', 'nobody', 'romans', 'vikings', 'soviets'][Math.floor(Math.random() * 6)]), got = dealArmies(wishes);
    assert.equal(new Set(got).size, 6); assert.ok(got.every(isArmy));
    wishes.forEach((w, k) => { if (isArmy(w) && wishes.indexOf(w) === k) assert.equal(got[k], w, 'the first who asks gets it'); });
  }
  const s = newGame({ seed: 'A', size: 24, players: [{ kind: 'human', army: 'samurai' }, { kind: 'human', army: 'samurai' }] });
  assert.equal(s.players[0].army, 'samurai'); assert.ok(isArmy(s.players[1].army) && s.players[1].army !== 'samurai'); assert.equal(s.players[2].army, undefined, 'not the neutral one');
  assert.equal(viewFor(s, 1).players[0].army, 'samurai');
}

// --- a fair deal: at most half of a continent each ---
for (const [seed, size, blocked] of [['equo1', 24], ['equo2', 24, true], ['equo3', 30], ['equo4', 42], ['equo5', 42, true], ['equo6', 60, true], ['equo7', 90], ['@europe', 60], ['@asia', 60, true], ['@oceania', 33], ['@southam', 42, true]]) for (let k = 0; k < 60; k++) {
  const n = 2 + (k % (size < 30 ? 3 : 5)), s = newGame({ seed, size, blocked: !!blocked, autoSetup: true, players: Array.from({ length: n }, () => ({ kind: 'computer' })) });
  for (const c of mapOf(s).continents) { const open = c.territories.filter((t) => s.owner[t] >= 0); s.players.forEach((_, p) => assert.ok(open.filter((t) => s.owner[t] === p).length <= Math.max(1, Math.floor(open.length / 2)), `${s.seed} ${s.size} ${n}`)); }
  const held = s.players.map((_, p) => countOf(s, p)); assert.ok(Math.max(...held) - Math.min(...held) <= 1);
}
// --- a set number of rounds, with both endings ---
for (const ending of ['round', 'dice']) for (let k = 0; k < 6; k++) {
  const rng = seededRandom(ending + k), s = newGame({ seed: 'giri' + k, size: 42, missions: false, autoSetup: true, rounds: 8, ending, players: Array.from({ length: 4 }, () => ({ kind: 'computer', level: 2 })) }, rng);
  for (let i = 0; s.phase !== 'over' && i < 20000; i++) apply(s, s.turn, chooseAction(viewFor(s, s.turn), s.turn, rng), rng);
  assert.ok(s.phase === 'over' && s.why === 'points' && s.round >= 8 && s.round <= (ending === 'round' ? 10 : 60), `${ending} ${s.round} ${s.why}`);
}

// --- the story of the war ---
{
  const { tellStory } = await import('../public/story.js'), { ARMY_KEYS } = await import('../public/armies.js'); let kinds = new Set();
  for (let k = 0; k < 14; k++) {
    const n = 2 + (k % 5), rng = seededRandom('storia' + k), s = newGame({ seed: k % 3 ? 'storia' + k : '@europe', size: 36, missions: k % 2 === 0, autoSetup: true, truces: true, blocked: k % 4 === 0, rounds: k % 2 ? 9 : 0, players: Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'computer', level: 3, army: ARMY_KEYS[(k + i) % ARMY_KEYS.length] })) }, rng);
    for (let i = 0; s.phase !== 'over' && i < 20000; i++) { const o = s.offers?.[0]; if (o) apply(s, o.b, answerTruce(viewFor(s, o.b), o.b, o.a, rng), rng); else apply(s, s.turn, chooseAction(viewFor(s, s.turn), s.turn, rng), rng); }
    assert.equal(s.phase, 'over'); const v = JSON.parse(JSON.stringify(viewFor(s, 0))); assert.ok(Array.isArray(v.saga)); for (const e of v.saga) kinds.add(e.k);
    for (const lang of ['it', 'en']) {
      const x = tellStory(v, lang), all = JSON.stringify([x.facts, x.why, x.who, x.place]);
      assert.ok(x.facts.length >= 1 && x.facts.length <= 6 && !/undefined|null,|NaN/.test(all.replace(/"army":null/g, '')), all); assert.ok(x.facts.every((f, i) => !i || f.round >= x.facts[i - 1].round));
      assert.equal(x.curve.at(-1)[v.winner], x.land);
    }
    delete v.saga; for (const p of v.players) delete p.army; assert.ok(tellStory(v, 'it').facts.length >= 1, 'a game saved by an older version');
  }
  assert.ok(['battle', 'stand', 'truce', 'out'].every((k) => kinds.has(k)), [...kinds].join());
}

// --- the strongest level plays better than the middle one: one against three, where chance would give 15 wins ---
{
  let won = 0;
  for (let g = 0; g < 60; g++) {
    const rng = seededRandom('strong' + g), me = g % 4, s = newGame({ seed: 'S' + g, size: 42, missions: g % 2 > 0, autoSetup: true, players: Array.from({ length: 4 }, (_, i) => ({ name: 'C' + i, kind: 'computer', level: i === me ? 5 : 3 })) }, rng);
    let n = 0; while (s.phase !== 'over' && n++ < 60000) apply(s, s.turn, chooseAction(viewFor(s, s.turn), s.turn, rng), rng);
    assert.equal(s.phase, 'over'); if (s.winner === me) won++;
  }
  assert.ok(won >= 21, `level 5 won ${won} of 60`);
}

// --- special forces ---
{
  const arms = await import('../public/arms.js'), { seasOf } = await import('../public/seas.js'), { generateMap, WORLD_KEYS } = await import('../public/map.js');
  // the sea zones: joined together, named, each with a coast, always the same for a seed
  for (const seed of [...WORLD_KEYS.map((k) => '@' + k), 'mare', 'porto', 'isola']) {
    const m = generateMap(seed, 42), { owner, zones } = seasOf(m), met = new Set([0]);
    for (const a of met) for (const b of zones[a].adj) { met.add(b); assert.ok(zones[b].adj.includes(a)); }
    assert.equal(met.size, zones.length, `${seed}: one sea`); assert.equal(new Set(zones.map((z) => z.name)).size, zones.length);
    assert.ok(zones.length >= 4 && zones.every((z) => z.coast.length && z.room >= 3 && z.name && z.it));
    assert.ok(owner.every((z, i) => z < 0 || m.cells[i] < 0));
  }
  assert.equal(seasOf(generateMap('mare', 42)).zones.map((z) => z.name + z.coast).join(), seasOf({ ...generateMap('mare', 42) }).zones.map((z) => z.name + z.coast).join());
  const start = (opt = {}) => { const s = newGame({ seed: '@europe', size: 60, missions: false, autoSetup: true, special: true, players: human(3), ...opt }, seededRandom('arms')); s.round = 9; s.first = 0; s.turn = 0; s.pool = 50; return s; };
  const dice = (...d) => () => (d.length > 1 ? d.shift() : d[0]) / 6 - 0.01; // these numbers, then the last one again
  const s = start(), Z = arms.zonesOf(s), z = Z.findIndex((x) => x.coast.some((t) => s.owner[t] === 0) && x.coast.some((t) => s.owner[t] === 1)), port = Z[z].coast.find((t) => s.owner[t] === 0), shore = Z[z].coast.find((t) => s.owner[t] === 1 && !mapOf(s).territories[port].adj.includes(t));
  const no = (x, a, why) => assert.throws(() => apply(x, x.turn, a, dice(1)), { message: why });
  // buying
  apply(s, 0, { type: 'buy', what: 'tank', t: port }); no(s, { type: 'buy', what: 'tank', t: port }, 'err.oneUnit'); no(s, { type: 'buy', what: 'plane', t: shore }, 'err.oneUnit'); no(s, { type: 'buy', what: 'laser', t: port }, 'err.bad');
  apply(s, 0, { type: 'buy', what: 'plane', t: port }); for (let i = 0; i < 3; i++) apply(s, 0, { type: 'buy', what: i ? 'ship' : 'sub', z }); no(s, { type: 'buy', what: 'ship', z }, 'err.port');
  assert.equal(s.pool, 50 - 3 - 4 - 5 - 8);
  apply(s, 0, { type: 'place', t: port, n: s.pool }); assert.equal(s.phase, 'attack');
  // submarines are secret, until the end
  assert.deepEqual([viewFor(s, 0).arms.sea[z][0], viewFor(s, 1).arms.sea[z][0], viewFor(s, null).arms.sea[z][0]], [[2, 1], [2, 0], [2, 0]]);
  assert.deepEqual(eventsFor(s, 1, [{ k: 'buy', p: 0, what: 'sub', z }, { k: 'sail', p: 0, z, y: z, n: 0, m: 1 }, { k: 'sail', p: 0, z, y: z, n: 1, m: 1 }]), [{ k: 'sail', p: 0, z, y: z, n: 1, m: 0 }]);
  assert.ok(winChance(5, 5, true) > winChance(5, 5) + 0.1);
  // an aircraft: once a turn, never the last army, shot down by another one
  s.armies[shore] = 2; s.arms.plane[shore] = 1;
  const far = arms.inRange(s, 0, port);
  if (far.lands.includes(shore)) { const ev = apply(s, 0, { type: 'strike', from: port, to: shore }, dice(6)); assert.deepEqual([ev[0].n, ev[0].down, s.armies[shore], s.arms.plane[port]], [1, true, 1, 0]); no(s, { type: 'strike', from: port, to: shore }, 'err.plane'); }
  // ships of an enemy stop a landing; a battle clears the sea
  s.arms.sea[z][1] = [1, 1]; no(s, { type: 'land', z, from: port, to: shore, n: 2 }, 'err.blockade');
  apply(s, 0, { type: 'naval', z, q: 1 }, seededRandom('sea')); assert.ok([0, 1].some((p) => !(s.arms.sea[z][p][0] + s.arms.sea[z][p][1])), 'fought to the end');
  // a landing: submarines first, then the beach; nobody comes back
  s.arms.sea[z] = [[2, 0], [0, 1], [0, 0]]; s.arms.spent[z] = 0; s.arms.moved[z] = [0, 0]; s.armies[port] = 10; s.armies[shore] = 1;
  no(s, { type: 'land', z, from: port, to: shore, n: 7 }, 'err.hold');
  const safe = s.round; s.round = 1; s.owner.forEach((o, t) => { if (o === 1 && t !== shore) s.owner[t] = 2; }); no(s, { type: 'land', z, from: port, to: shore, n: 3 }, 'err.notNear'); s.round = safe;
  const ev = apply(s, 0, { type: 'land', z, from: port, to: shore, n: 6 }, dice(6, 6, 6, 6, 1));
  assert.deepEqual([ev[0].k, ev[0].n, ev[0].m, ev[1].taken, s.owner[shore], s.armies[shore], s.armies[port]], ['ambush', 1, 3, true, 0, 3, 4]);
  assert.ok(ev.some((e) => e.k === 'out') && !s.arms.sea[z][1][1], 'whoever loses the last territory loses the fleet');
  assert.equal(arms.carriers(s, 0, z), 0); no(s, { type: 'sail', z, to: Z[z].adj[0], ships: 1 }, 'err.sailed'); // that ship has worked
  // sailing once a turn, and carrying armies home
  s.arms.sea[z][0] = [2, 1]; s.arms.spent[z] = 0; const y = Z[z].adj[0];
  apply(s, 0, { type: 'sail', z, to: y, ships: 1, subs: 1 }); no(s, { type: 'sail', z: y, to: z, ships: 1 }, 'err.sailed');
  const t2 = [...arms.ferries(s, 0, port).keys()].find((t) => !mapOf(s).territories[port].adj.includes(t)); s.armies[port] = 9;
  if (t2 != null) { no(s, { type: 'fortify', from: port, to: t2, n: 4 }, 'err.hold'); apply(s, 0, { type: 'fortify', from: port, to: t2, n: 3 }); assert.equal(s.turn, 2); }
  // in the last move tanks and aircraft go along, unless left behind or the destination has one
  for (const [opt, has, want] of [[{}, 0, [0, 0, 1, 1]], [{ tank: false }, 0, [1, 0, 0, 1]], [{ plane: false }, 0, [0, 1, 1, 0]], [{ tank: false, plane: false }, 0, [1, 1, 0, 0]], [{}, 1, [1, 0, 1, 1]]]) {
    const w = start(), ter = mapOf(w).territories, from = ter.findIndex((x, i) => w.owner[i] === 0 && x.adj.some((j) => w.owner[j] === 0)), to = ter[from].adj.find((j) => w.owner[j] === 0);
    w.phase = 'fortify'; w.armies[from] = 5; w.arms.tank[from] = w.arms.plane[from] = 1; w.arms.tank[to] = has;
    apply(w, 0, { type: 'fortify', from, to, n: 1, ...opt }); assert.deepEqual([w.arms.tank[from], w.arms.plane[from], w.arms.tank[to], w.arms.plane[to]], want);
  }
  // without the rule nothing changes, and computers finish their games with no limit
  assert.ok(!('arms' in newGame({ seed: 'A', size: 42, players: human(3) }))); no(ready(3), { type: 'buy', what: 'tank', t: 0 }, 'err.bad');
  for (let g = 0; g < 6; g++) {
    const rng = seededRandom('war' + g), w = newGame({ seed: ['@oceania', 'guerra' + g][g % 2], size: 42, missions: g > 2, special: true, fog: g === 1, centres: g === 2, truces: g === 3, blocked: g === 5, autoSetup: true, players: Array.from({ length: 2 + (g % 4) }, (_, i) => ({ name: 'C' + i, kind: 'computer', level: 2 + (i % 4) })) }, rng);
    let n = 0;
    while (w.phase !== 'over' && n++ < 60000) { apply(w, w.turn, chooseAction(viewFor(w, w.turn), w.turn, rng), rng); assert.ok(w.arms.sea.every((x) => x.every(([a, b]) => a >= 0 && b >= 0 && a + b <= arms.FLEET))); }
    assert.equal(w.phase, 'over'); assert.equal(JSON.stringify(JSON.parse(JSON.stringify(w))), JSON.stringify(w));
  }
}

// --- updates of the desktop app ---
{
  const { newer, offerOf } = await import('../public/update.js');
  assert.ok(newer('1.12.0', '1.9.3') && newer('v2.0.0', '1.99.99') && newer('1.2.1', '1.2') && !newer('1.2', '1.2.0') && !newer('1.11.1', '1.12.0'));
  const names = ['Borderdice-mac.dmg', 'Borderdice-mac.dmg.sha256'], rel = (x = {}) => ({ tag_name: 'v1.13.0', assets: names.map((name) => ({ name, size: 3.9e6 })), ...x });
  assert.deepEqual(offerOf(rel(), '1.12.0', false), { version: '1.13.0', mb: '3.9' });
  for (const [r, v, w] of [[rel(), '1.13.0', false], [rel(), '1.12.0', true], [rel({ assets: [{ name: names[0] }] }), '1.12.0', false], [rel({ tag_name: 'v1.13.0/../x' }), '1.12.0', false], [rel({ prerelease: true }), '1.12.0', false], [{ message: 'rate limit' }, '1.12.0', false], [null, '1.12.0', false]]) assert.equal(offerOf(r, v, w), null);
}

// --- music ---
{
  const { FANFARE } = await import('../public/music.js');
  assert.ok(FANFARE.length > 10 && FANFARE.every((n) => n.step >= 0 && n.step + n.len <= 48 && n.vel > 0 && n.vel <= 1.1));
  const src = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  assert.equal(src('../public/main.js').match(/VERSION = '(.+?)'/)[1], JSON.parse(src('../package.json')).version);
  const { createScore, STEPS } = await import('../public/music.js'), VOICES = ['strings', 'bass', 'horn', 'flute', 'pluck', 'timpani', 'snare', 'cymbal'];
  const song = (seed, heat) => { const s = createScore(rngFrom(seed)); return Array.from({ length: 64 }, () => s.bar(heat)); };
  for (let seed = 1; seed <= 40; seed++) for (const heat of [0, 0.35, 1]) for (const bar of song(seed, heat)) for (const n of bar) {
    assert.ok(VOICES.includes(n.voice) && n.step >= 0 && n.step < STEPS && n.len > 0 && n.vel > 0 && n.vel <= 1.1, JSON.stringify(n));
    if (n.voice === 'horn' || n.voice === 'flute') assert.ok(n.note >= 50 && n.note <= 84, `the tune stays in range: ${n.note}`);
    if (n.voice === 'bass' || n.voice === 'timpani') assert.ok(n.note >= 30 && n.note <= 60, `low notes: ${n.note}`);
  }
  const size = (heat) => song(7, heat).flat().length;
  assert.ok(size(0) < size(0.35) && size(0.35) < size(1), 'more instruments in battle');
  assert.ok(!song(7, 0).flat().some((n) => n.voice === 'snare'), 'no drums when calm');
  assert.deepEqual(song(3, 1), song(3, 1)); assert.notDeepEqual(song(3, 1), song(4, 1));
}

// --- the challenge of the day ---
{
  const dayAfter = (k) => new Date(Date.UTC(2027, 0, 1 + k)).toISOString().slice(0, 10);
  assert.equal(numberOf('2027-01-01'), 1); assert.equal(numberOf('2028-01-01'), 366); assert.ok(!validDay('2026-12-31') && !validDay('x') && validDay('2027-05-09'));
  const play = (day) => {
    const c = dailyConfig(day), s = newGame({ ...c, players: [{ kind: 'human', level: 4 }, ...c.foes] }, dailyDice(day, 'start'));
    while (s.phase !== 'over' && s.players[0].alive) apply(s, s.turn, chooseAction(viewFor(s, s.turn), s.turn, dailyDice(day, s.seq, 'mind')), dailyDice(day, s.seq));
    return [s, dailyResult(s), c];
  };
  for (let k = 0; k < 14; k++) {
    const day = dayAfter(k), [s, r, c] = play(day), again = JSON.parse(JSON.stringify(dailyConfig(day)));
    assert.deepEqual(again, c, 'the same for everybody'); assert.equal(s.owner.length, c.size);
    assert.ok(s.round <= c.rounds + 3 && r.trend.length >= 1 && r.trend.length <= s.round, `${day}: ${r.trend.length} marks, ${s.round} rounds`);
    assert.equal(r.won, s.winner === 0); assert.ok(r.place >= 1 && r.place <= c.foes.length + 1 && (r.how !== 'place' || r.place > 1));
    if (k < 2) assert.deepEqual(play(day)[1], r, 'the same moves, the same game');
  }
  const done = { '2027-02-27': 1, '2027-02-28': 1, '2027-03-01': 1 };
  assert.equal(streakOf(done, '2027-03-01'), 3); assert.equal(streakOf(done, '2027-03-02'), 3); assert.equal(streakOf(done, '2027-03-03'), 0);
}

// --- truces ---
{
  const start = (n = 4) => newGame({ seed: 'PACT', size: 42, missions: false, autoSetup: true, truces: true, players: Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'human' })) }, seededRandom('pact'));
  assert.equal(start(2).truces, null, 'not with two players');
  const s = start(), me = s.turn, [x, y, z] = [1, 2, 3].map((k) => (me + k) % 4), rng = seededRandom('p');
  const ev = apply(s, x, { type: 'offer', to: y, n: 2 }, rng); // not their turn
  assert.equal(eventsFor(s, z, ev).length, 0); assert.equal(eventsFor(s, y, ev).length, 1);
  assert.equal(viewFor(s, z).offers.length, 0); assert.equal(viewFor(s, y).offers.length, 1); assert.ok(!('made' in viewFor(s, y)));
  assert.throws(() => apply(s, y, { type: 'offer', to: x, n: 1 }, rng), /err.offered/);
  assert.throws(() => apply(s, z, { type: 'answer', to: x, yes: true }, rng), /err.noOffer/);
  assert.throws(() => apply(s, x, { type: 'offer', to: z, n: 9 }, rng), /err.bad/);
  apply(s, me, { type: 'offer', to: z, n: 1 }, rng);
  apply(s, y, { type: 'answer', to: x, yes: true }, rng); apply(s, z, { type: 'answer', to: me, yes: true }, rng);
  assert.ok(allied(s, x, y) && allied(s, me, z) && !allied(s, me, x));
  assert.equal(truceOf(s, x).until, 3); assert.equal(truceBar(s, me, x), 'err.oneTruce');
  const map = mapOf(s), near = (a, b) => map.territories.flatMap((t) => (s.owner[t.id] === a ? t.adj.filter((o) => s.owner[o] === b).map((o) => [t.id, o]) : []))[0];
  const [from, to] = near(me, z); s.armies[from] += 5;
  const before = s.pool, cost = breakCost(s, me), saved = JSON.parse(JSON.stringify(s));
  apply(s, me, { type: 'place', t: from, n: s.pool }, rng);
  assert.throws(() => apply(s, me, { type: 'attack', from, to }, rng), /err.truce/);
  assert.throws(() => apply(s, me, { type: 'break' }, rng), /err.phase/);
  apply(saved, me, { type: 'break' }, rng); // the other way: betray first, then attack
  assert.equal(saved.pool, before - cost); assert.equal(truceBar(saved, me, z), 'err.traitor');
  apply(saved, me, { type: 'place', t: from, n: saved.pool }, rng); apply(saved, me, { type: 'attack', from, to }, rng);
  for (let k = 0; k < 400 && s.round < 3; k++) apply(s, s.turn, autoAction(viewFor(s, s.turn), s.turn), rng);
  assert.ok(!allied(s, me, z) && allied(s, x, y)); assert.equal(truceBar(s, me, z), 'err.restTruce', 'agreed in round 1 for 1 more: over after round 2, a pause in round 3');
  for (let k = 0; k < 400 && s.round < 4; k++) apply(s, s.turn, autoAction(viewFor(s, s.turn), s.turn), rng);
  assert.equal(s.truces.length, 0); assert.equal(truceBar(s, me, z), null);
}
{ // whole games between computers that make, keep and break truces
  let made = 0, broken = 0;
  for (let g = 0; g < 12; g++) {
    const n = 3 + (g % 4), rng = seededRandom('peace' + g), s = newGame({ seed: 'PEACE' + g, size: 42, truces: true, autoSetup: true, missions: g % 2 === 0, fog: g % 3 === 0, players: Array.from({ length: n }, (_, i) => ({ kind: 'computer', level: 2 + ((g + i) % 4), style: ['balanced', 'aggressive', 'cautious'][i % 3] })) }, rng);
    for (let k = 0; k < 60000 && s.phase !== 'over'; k++) {
      const ev = apply(s, s.turn, chooseAction(viewFor(s, s.turn), s.turn, rng), rng);
      for (const o of s.offers.slice()) ev.push(...apply(s, o.b, answerTruce(viewFor(s, o.b), o.b, o.a, rng), rng));
      made += ev.filter((e) => e.k === 'truce').length; broken += ev.filter((e) => e.k === 'betray').length;
      for (const e of ev) if (e.k === 'battle') assert.ok(!allied(s, e.p, e.q));
      assert.ok(s.truces.every((x) => s.players[x.a].alive && s.players[x.b].alive && x.until >= s.round));
    }
    assert.equal(s.phase, 'over', `game ${g} with truces ends`);
  }
  assert.ok(made > 10 && broken > 0, `${made} truces, ${broken} broken`);
}

// --- real maps ---
assert.equal(WORLD_KEYS.length, 6);
for (const key of WORLD_KEYS) {
  const seed = `@${key}`, m = generateMap(seed, 42), n = sizeFor(seed);
  assert.ok(validSeed(seed) && m.size === n && m.territories.length === n && n >= 30, 'room for six players');
  assert.equal(generateMap(seed, 60), m, 'the size asked for does not matter');
  assert.equal(new Set(m.territories.map((t) => t.name)).size, n);
  assert.ok([...m.territories, ...m.continents].every((t) => t.name && t.it));
  for (const t of m.territories) {
    assert.ok(t.adj.length >= 1 && t.adj.every((o) => m.territories[o].adj.includes(t.id)), t.name);
    assert.equal(t.pieces.flat().length, t.loops.length, 'every outline belongs to a piece of land');
  }
  const seen = new Set([0]);
  for (const t of seen) for (const o of m.territories[t].adj) seen.add(o);
  assert.equal(seen.size, n, 'every territory can be reached');
  assert.ok(m.continents.every((c) => c.territories.length >= 3 && c.borders >= 1));
  for (const blocked of [false, true]) { // a whole game between computers
    const rng = seededRandom(key + blocked), s = newGame({ seed, size: 42, blocked, limit: 0, autoSetup: true, players: Array.from({ length: 4 }, () => ({ kind: 'computer', level: 3 })) }, rng);
    assert.equal(s.owner.length, n);
    for (let k = 0; k < 60000 && s.phase !== 'over'; k++) { const r = apply(s, s.turn, chooseAction(viewFor(s, s.turn), s.turn, rng), rng); assert.ok(!r?.error, r?.error); }
    assert.equal(s.phase, 'over', `${key} ends`);
  }
}
{ const m = generateMap('@europe', 0), id = (n) => m.territories.find((t) => t.name === n), near = (a, b) => id(a).adj.includes(id(b).id);
  assert.ok(near('Portugal', 'Castile') && near('Northwest Italy', 'Switzerland') && near('Southern England', 'Brittany and Normandy') && !near('Portugal', 'Aquitaine')); }

// --- nicknames ---
assert.equal(cleanNick('  Ada\u202e \u200b  Byron\n'), 'Ada Byron');
assert.equal([...cleanNick('x'.repeat(40))].length, 24);
assert.ok(!validNick(' a ') && validNick('Al') && !validNick('\u200b\u200b'));
assert.equal(uniqueNick('Ada', ['Bob'], () => 'zzzzz'), 'Ada');
assert.equal(uniqueNick('Ada', ['aDA'], () => 'zzzzz'), 'Ada-zzzzz');
assert.equal(uniqueNick('x'.repeat(24), ['x'.repeat(24)], () => 'zzzzz').length, 24);

// --- announcements of public rooms: only well-formed ones of this game ---
{
  const now = Math.floor(Date.now() / 1000), lobby = { tag: 'test-lobby', prefix: 'test/room/', readInfo: (c) => (validSeed(c.seed) ? { seed: c.seed } : null) };
  const read = (content, tag = 'test-lobby') => parseAnnouncement({ kind: 30078, pubkey: 'x', created_at: now, tags: [['d', 'test/room/ABCDEFGH'], ['t', tag], ['expiration', String(now + 100)]],
    content: JSON.stringify({ v: 1, code: 'ABCDEFGH', lang: 'it', name: 'Ada', status: 'open', ...content }) }, now, lobby);
  assert.equal(read({ seed: '20270101' }).seed, '20270101');
  assert.equal(read({ seed: 'x'.repeat(13) }), null);
  assert.equal(read({ seed: 'a', code: 'AAAAAAAA' }), null);
  assert.equal(read({ seed: 'a' }, 'other'), null);
}

// --- pause files: the same hash for everybody, and nothing can be read or changed on one's own ---
{
  const rng = seededRandom('pause'), players = ['Ada', 'Bob', 'Cleo'].map((name) => ({ name, kind: 'human', level: 3, style: 'balanced', army: null })), cfg = { seed: 'PAUSE', size: 24, blocked: false };
  const s = newGame({ ...cfg, autoSetup: true, special: true, truces: true, players }, rng);
  for (let k = 0; k < 120; k++) apply(s, s.turn, chooseAction(viewFor(s, s.turn), s.turn, rng), rng);
  const state = JSON.parse(JSON.stringify(s)), { host, files } = await makePause({ room: 'ABCDEFGH', cfg, players, state, guests: [1, 2], view: (k) => viewFor(s, k) }), yes = () => true, copy = (x) => JSON.parse(JSON.stringify(x));
  assert.ok(host.hash === files[1].hash && host.hash === files[2].hash && !files[0]);
  assert.ok(!JSON.stringify(host).includes('"mission"') && !host.key, 'the host cannot read the game alone');
  const read = await readPause(JSON.stringify(host, null, 2), yes);
  assert.ok(read && await sameMap(read) && await readPause(files[1], yes));
  for (const k of [1, 2]) assert.deepEqual(await openGame(read, await openLock(read, k, files[k].secret)), state, 'one guest is enough to open it');
  assert.equal(await openLock(read, 2, files[1].secret), null, 'a file opens its own seat only');
  for (const change of [(f) => { f.round++; }, (f) => { f.players[1].name = 'Eve'; }, (f) => { f.cfg.size = 42; }, (f) => { f.sealed.data = (f.sealed.data[0] === 'A' ? 'B' : 'A') + f.sealed.data.slice(1); }, (f) => { f.locks[1] = f.locks[2]; }, (f) => { f.key = 'AAAA'; }, (f) => { delete f.map; }]) { const f = copy(host); change(f); assert.equal(await readPause(f, yes), null, String(change)); }
  const again = copy(state); again.players[1].name = 'Bobby'; again.played = 9e9;
  assert.equal(await printOf(viewFor(again, 1)), files[1].seen, 'the same position, also with another name');
  for (const change of [(x) => { x.armies[3]++; }, (x) => { x.owner[0] = (x.owner[0] + 1) % 3; }, (x) => { x.players[1].cards.push(5); }, (x) => { x.players[0].cards.push(5); }]) { const x = copy(state); change(x); assert.notEqual(await printOf(viewFor(x, 1)), files[1].seen, String(change)); }
  const alone = await makePause({ room: 'ABCDEFGH', cfg, players, state, guests: [], view: () => null });
  assert.deepEqual(await openGame(await readPause(alone.host, yes), null), state);
  assert.equal(await readPause('{', yes), null);
}

console.log('game.test.js: all tests passed (rounds: ' + lengths.join(' ') + ')');
