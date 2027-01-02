// How the computer uses special forces. Like the rest of its play it sees only its own view, so enemy
// submarines surprise it too. Each function returns an action, or null to go on with the usual ones.
import { winChance, barred, holdsContinent } from './engine.js';
import * as arms from './arms.js';

const best = (list, score) => { let b = null, s = 0; for (const x of list) { const n = score(x); if (n > s) { s = n; b = x; } } return b && { ...b, s }; };
// landings worth trying from a zone with `ships` of its own
function landing(v, seat, P, z, ships) {
  const Z = arms.zonesOf(v)[z], ports = arms.portsOf(v, seat, z);
  return best(ports.flatMap((from) => Z.coast.filter((to) => v.owner[to] !== seat && !barred(v, seat, to)).map((to) => ({ z, from, to }))), (x) => {
    const n = Math.min(ships * arms.HOLD, v.armies[x.from] - 1), p = winChance(n, v.armies[x.to]);
    x.n = n; x.p = p;
    if (P.map.territories[x.from].adj.includes(x.to) && v.armies[x.from] > n) return 0; // by land it can bring everybody
    return p * P.value(x.to) - P.foes(x.from).reduce((m, o) => Math.max(m, v.armies[o]), 0) / (v.armies[x.from] - n + 1) * 0.5;
  });
}
const fleetSize = ([a, b]) => a + b;

export function buying(v, seat, P, target, rng) {
  const { level, style } = P, most = v.pool > 14 ? 2 : 1;
  if (!v.arms || level < 2 || v.arms.bought >= most || v.pool < 5 || rng() > 0.35 + level * 0.1) return null;
  const mine = v.owner.flatMap((o, t) => (o === seat ? [t] : [])), have = (k) => v.arms[k].reduce((n, x, t) => n + (x && v.owner[t] === seat ? 1 : 0), 0), wants = [];
  const fleet = v.arms.sea.reduce((n, z) => n + fleetSize(z[seat]), 0);
  if (have('tank') + have('plane') + fleet > mine.length / 5) return null; // armies on the ground come first
  // where the next attack starts a tank is worth several armies
  if (target != null && arms.canBuy(v, seat, 'tank', target) && have('tank') < 1 + Math.floor(mine.length / 6)) wants.push({ s: 3 + (style === 'aggressive' ? 1.5 : 0), a: { what: 'tank', t: target } });
  if (have('plane') < 1 + Math.floor(mine.length / 9)) { // a base with many targets and few enemies at its borders
    const at = best(arms.placesFor(v, seat, 'plane').map((t) => ({ t })), ({ t }) => arms.inRange(v, seat, t).lands.length + v.armies[t] * 0.5 - P.foes(t).reduce((n, o) => n + v.armies[o], 0) * 0.4);
    if (at) wants.push({ s: 2.6 + (style === 'balanced' ? 0.8 : 0), a: { what: 'plane', t: at.t } });
  }
  for (const Z of arms.zonesOf(v)) {
    const z = Z.id, f = arms.fleetOf(v, seat, z), foes = v.players.reduce((n, p, q) => n + (q !== seat && p.alive ? arms.fleetOf(v, q, z)[0] : 0), 0);
    if (arms.canBuy(v, seat, 'ship', z)) {
      const go = landing(v, seat, P, z, f[0] + 1), held = f[0] ? landing(v, seat, P, z, f[0]) : null, block = arms.blockers(v, seat, z).length;
      if (go && go.p > 0.55) wants.push({ s: (go.s - (held?.s || 0)) * 0.75 - foes * 0.4 - f[0] * 0.5, a: { what: 'ship', z } });
      if (block && f[0] && foes <= 2) wants.push({ s: 2.2, a: { what: 'ship', z } });
    }
    if (level >= 3 && foes > 0 && arms.canBuy(v, seat, 'sub', z) && f[1] < 2) wants.push({ s: 1.2 + foes * 0.9 + (style === 'cautious' ? 0.9 : 0) - f[1], a: { what: 'sub', z } });
  }
  const pick = best(wants.filter((w) => v.pool - arms.COST[w.a.what] >= (level >= 4 ? 2 : 1)), (w) => w.s + (rng() - 0.5) * (6 - level) * 0.5);
  return pick && pick.s > 2.3 ? { type: 'buy', ...pick.a } : null;
}

export function fighting(v, seat, P, need, rng) {
  if (!v.arms) return null;
  const { level } = P, zones = arms.zonesOf(v);
  // aircraft first: they risk little and soften what will be attacked
  for (let t = 0; t < v.owner.length; t++) {
    if (!arms.canFly(v, seat, t)) continue;
    const near = arms.inRange(v, seat, t), ready = (o) => P.map.territories[o].adj.some((x) => v.owner[x] === seat && v.armies[x] > 2);
    const hit = best([...near.lands.map((to) => ({ to })), ...near.zones.map((z) => ({ z }))], (x) => (x.to != null
      ? (v.armies[x.to] > 1 ? Math.min(2, v.armies[x.to] - 1) + (ready(x.to) ? P.value(x.to) * 0.25 : 0) - (v.arms.plane[x.to] ? 1.2 : 0) + 0.1 : v.hidden?.includes(x.to) ? 0.3 : 0)
      : arms.blockers(v, seat, x.z).length ? 1.1 : 0) + (level < 3 ? rng() * 2 : 0));
    if (hit) return { type: 'strike', from: t, ...(hit.to != null ? { to: hit.to } : { z: hit.z }) };
  }
  for (const { id: z } of zones) { // clear the sea where it pays
    const f = arms.fleetOf(v, seat, z); if (!fleetSize(f)) continue;
    for (const q of arms.blockers(v, seat, z)) if (arms.navalChance(f, arms.fleetOf(v, q, z)) > need + (f[1] && !f[0] ? -0.12 : 0.02)) return { type: 'naval', z, q };
  }
  const go = best(zones.flatMap(({ id: z }) => (arms.landings(v, seat, z).length ? [landing(v, seat, P, z, arms.carriers(v, seat, z))] : [])).filter(Boolean), (x) => (x.p >= need + 0.06 && v.armies[x.from] - x.n >= (P.style === 'aggressive' ? 1 : 2) ? x.s : 0));
  if (go && go.s > 1.5) return { type: 'land', z: go.z, from: go.from, to: go.to, n: go.n };
  // idle vessels look for work in the next zone
  for (const Z of zones) {
    const [n, m] = arms.canSail(v, seat, Z.id); if (!n && !m) continue;
    const near = Z.adj.filter((y) => arms.roomIn(v, seat, y) > 0), here = landing(v, seat, P, Z.id, n)?.s || 0;
    if (m) { const to = best(near.map((y) => ({ y })), ({ y }) => arms.blockers(v, seat, y).length - arms.blockers(v, seat, Z.id).length); if (to) return { type: 'sail', z: Z.id, to: to.y, ships: 0, subs: Math.min(m, arms.roomIn(v, seat, to.y)) }; }
    if (n && level >= 3) { const to = best(near.filter((y) => !arms.blockers(v, seat, y).length).map((y) => ({ y })), ({ y }) => { const k = Math.min(n, arms.roomIn(v, seat, y)), x = landing(v, seat, P, y, k); return x && x.p > need ? x.s - here - 2 : 0; }); if (to) return { type: 'sail', z: Z.id, to: to.y, ships: Math.min(n, arms.roomIn(v, seat, to.y)), subs: 0 }; }
  }
  return null;
}
