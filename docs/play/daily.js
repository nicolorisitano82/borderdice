// The challenge of the day: everybody gets the same map, the same start and the same dice, worked out
// from the date alone. No server: the result stays on this device and is shared as a few lines of text.
import { rngFrom, hashSeed, sizeFor } from './map.js';
import { pointsOf, countOf } from './engine.js';

const FIRST = Date.UTC(2027, 0, 1);
// the date where the player is, as "2027-01-31"
export const dayOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const numberOf = (day) => Math.round((Date.parse(`${day}T00:00:00Z`) - FIRST) / 864e5) + 1;
export const validDay = (day) => typeof day === 'string' && /^\d{4}-\d\d-\d\d$/.test(day) && numberOf(day) >= 1;

// Harder as the week goes on, and a real map on Tuesdays, Thursdays and Saturdays.
const BIG = ['@africa', '@northam', '@europe', '@asia'], MIDDLE = ['@oceania', '@southam'];
const WEEK = [
  { size: 36, foes: 3, level: 5, rounds: 12, goal: 'missions', blocked: true, centres: true },  // Sunday
  { size: 24, foes: 2, level: 1, rounds: 8, goal: 'missions' },
  { maps: MIDDLE, foes: 2, level: 2, rounds: 10, goal: 'missions' },
  { size: 30, foes: 3, level: 3, rounds: 10, goal: 'capitals', blocked: true },
  { maps: MIDDLE, foes: 3, level: 3, rounds: 10, goal: 'missions', fog: true },
  { size: 36, foes: 3, level: 4, rounds: 10, goal: 'missions', centres: true },
  { maps: BIG, foes: 3, level: 4, rounds: 12, goal: 'missions' },
];
const STYLES = ['balanced', 'aggressive', 'cautious'];
export function dailyConfig(day) {
  const n = numberOf(day), w = WEEK[new Date(`${day}T00:00:00Z`).getUTCDay()], rand = rngFrom(hashSeed(`daily/${day}`));
  const seed = w.maps ? w.maps[Math.floor(n / 7) % w.maps.length] : day.replaceAll('-', '');
  return {
    daily: day, seed, size: sizeFor(seed, w.size), rounds: w.rounds, missions: w.goal === 'missions', capitals: w.goal === 'capitals', level: w.level,
    fog: !!w.fog, blocked: !!w.blocked, centres: !!w.centres, truces: false, autoSetup: true, limit: 0, ending: 'round', even: day > '2027-01-02', // the first two days were dealt before this rule
    foes: Array.from({ length: w.foes }, () => ({ kind: 'computer', level: w.level, style: STYLES[Math.floor(rand() * 3)] })),
  };
}
// The dice of each action depend on the day and on how many actions came before: reloading the page
// does not change them, and who plays the same way gets the same game.
export const dailyDice = (day, step, what = 'dice') => rngFrom(hashSeed(`${day}/${step}/${what}`));

// How the player in the first seat did: won, out, or a place on points. `trend` has a mark for each round.
export function dailyResult(s) {
  const me = s.players[0], real = s.players.flatMap((p, i) => (p.kind !== 'neutral' ? [i] : []));
  const how = !me.alive ? 'out' : s.winner === 0 ? (s.why === 'points' ? 'points' : s.why) : s.why === 'points' ? 'place' : 'beaten';
  const place = 1 + real.filter((i) => i !== 0 && (i === s.winner || pointsOf(s, i) > pointsOf(s, 0))).length;
  const starts = new Map(); // territories when each of their turns began
  for (const f of s.frames) if (f.p === 0 && !starts.has(f.r)) starts.set(f.r, f.b.filter((x) => Math.floor(x / 1000) === 0).length);
  const land = [...starts.values(), countOf(s, 0)];
  const trend = land.slice(1).map((n, i) => Math.sign(n - land[i]));
  return { how, won: s.winner === 0, place, round: s.round, points: pointsOf(s, 0), land: countOf(s, 0), trend: trend.slice(0, 20) };
}
export const trendText = (trend) => trend.map((x) => (x > 0 ? '🟩' : x < 0 ? '🟥' : '🟨')).join('');
// days in a row with a finished challenge, up to today (or yesterday, while today's is still to play)
export function streakOf(results, today) {
  const back = (day, k) => new Date(Date.parse(`${day}T00:00:00Z`) - k * 864e5).toISOString().slice(0, 10);
  let n = 0;
  for (let k = results[today] ? 0 : 1; results[back(today, k)]; k++) n++;
  return n;
}
