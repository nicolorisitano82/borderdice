// The story of a finished war, as plain data: what happened and when, in words. Everything comes from
// the game itself: the position at every turn (`frames`) and the events the engine noted (`saga`).
// print.js turns it into a newspaper or a treaty.
import { mapOf, countOf, pointsOf, NEUTRAL } from './engine.js';
import { worldOf } from './map.js';
import { isArmy } from './armies.js';
import { seasOf } from './seas.js';

// Italian needs the article to agree: "i Romani", "gli Spartani"
const IT = { romans: 'i Romani', spartans: 'gli Spartani', vikings: 'i Vichinghi', mongols: 'i Mongoli', samurai: 'i Samurai', ottomans: 'gli Ottomani', napoleon: 'i Napoleonici', british: 'i Britannici', germans: 'i Tedeschi', italians: 'gli Italiani', soviets: 'i Sovietici', americans: 'gli Americani', chinese: 'i Cinesi', partisans: 'i Partigiani' };
const EN = { romans: 'Romans', spartans: 'Spartans', vikings: 'Vikings', mongols: 'Mongols', samurai: 'Samurai', ottomans: 'Ottomans', napoleon: 'Napoleonic French', british: 'British', germans: 'Germans', italians: 'Italians', soviets: 'Soviets', americans: 'Americans', chinese: 'Chinese', partisans: 'Partisans' };
// `of` the army: nominative, "of the", "to/in the hands of", and for a signature
function forms(army, name, it) {
  if (!isArmy(army)) return it ? { the: `le truppe di ${name}`, of: `delle truppe di ${name}`, to: `alle truppe di ${name}`, by: `per ${name}`, lead: '' } : { the: `${name}'s troops`, of: `${name}'s troops`, to: `${name}'s troops`, by: `for ${name}`, lead: '' };
  if (!it) { const n = `the ${EN[army]}`; return { the: n, of: n, to: n, by: `for ${n}`, lead: `leading ${n}` }; }
  const [art, n] = IT[army].split(' '), gli = art === 'gli';
  return { the: IT[army], of: `${gli ? 'degli' : 'dei'} ${n}`, to: `${gli ? 'agli' : 'ai'} ${n}`, by: `per ${IT[army]}`, lead: `alla testa ${gli ? 'degli' : 'dei'} ${n}` };
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export function tellStory(v, lang = 'en') {
  const it = lang === 'it', map = mapOf(v), L = (a, b) => (it ? a : b), name = (o) => (o ? (it && o.it) || o.name : '');
  const who = v.players.map((p) => { const n = p.kind === NEUTRAL ? L("l'esercito neutrale", 'the neutral army') : p.name; return { name: n, neutral: p.kind === NEUTRAL, army: isArmy(p.army) ? p.army : null, color: p.color, ...forms(p.army, n, it) }; });
  const w = who[v.winner], frames = v.frames || [], saga = v.saga || [], place = (t) => name(map.territories[t]);
  const owners = (f) => f.b.map((x) => Math.floor(x / 1000)), land = (f) => { const n = v.players.map(() => 0); for (const o of owners(f)) if (o >= 0) n[o]++; return n; };
  const di = (p) => (p.neutral ? "dell'esercito neutrale" : `di ${p.name}`);
  const facts = [], add = (round, weight, title, text) => facts.push({ round, weight, title, text });

  const first = frames[0]?.p; if (who[first]) add(1, 2, L('La guerra comincia', 'War breaks out'), L(`${cap(who[first].name)} apre le ostilità. ${v.players.length} eserciti si contendono ${map.playable} territori.`, `${cap(who[first].name)} makes the first move. ${v.players.length} armies fight for ${map.playable} territories.`));
  let firsts = 0;
  for (const e of saga) {
    const p = who[e.p], q = who[e.q]; if (!p || !q) continue;
    if (e.k === 'battle') add(e.r, 7, L(`${place(e.to)}, la grande battaglia`, `The battle of ${place(e.to)}`), L(`Cadono ${e.la + e.ld} armate in un solo assalto: ${e.la} ${di(p)}, ${e.ld} ${di(q)}. ${e.taken ? 'La piazza è presa.' : 'La piazza resiste.'}`, `${e.la + e.ld} armies fall in a single assault: ${e.la} of ${p.name}, ${e.ld} of ${q.name}. ${e.taken ? 'The place is taken.' : 'The place holds.'}`));
    if (e.k === 'stand' && !saga.some((x) => x.k === 'battle' && x.r === e.r && x.to === e.to && x.la === e.la)) add(e.r, 6, L(`L'eroica difesa: ${place(e.to)}`, `The heroic stand: ${place(e.to)}`), L(`${cap(q.name)} respinge ${p.name}, che lascia sul campo ${e.la} armate contro ${e.ld}.`, `${cap(q.name)} throws back ${p.name}, who loses ${e.la} armies against ${e.ld}.`));
    if (e.k === 'naval' && seasOf(map).zones[e.z]) { const sea = name(seasOf(map).zones[e.z]), won = e.taken ? p : q; add(e.r, 7, L(`Cannoni in mare: ${sea}`, `Guns at sea: ${sea}`), L(`Le flotte di ${p.name} e di ${q.name} si affrontano: ${e.la + e.ld} unità a picco. Le acque restano ${di(won)}.`, `The fleets of ${p.name} and ${q.name} meet: ${e.la + e.ld} vessels go down. The waters belong to ${won.name}.`)); }
    if (e.k === 'truce' && !firsts++) add(e.r, 4, L('Strette di mano', 'Hands are shaken'), L(`${p.name} e ${q.name} firmano la tregua fino al giro ${e.n}.`, `${p.name} and ${q.name} sign a truce until round ${e.n}.`));
    if (e.k === 'betray') add(e.r, 9, L('Tradimento!', 'Betrayal!'), L(`${p.name} straccia la tregua con ${q.name}. Le cancellerie insorgono: per tre giri nessuno firmerà più nulla con chi tradisce.`, `${p.name} tears up the truce with ${q.name}. Outrage in every capital: for three rounds nobody will sign anything with the traitor.`));
    if (e.k === 'out') add(e.r, 8, L(`Cadono ${q.the}`, `The fall of ${q.the}`), L(`${cap(p.name)} travolge l'ultima guarnigione ${di(q)}, che consegna la spada e le carte.`, `${cap(p.name)} overruns the last garrison of ${q.name}, who hands over sword and cards.`));
  }
  const held = new Set(); // continents taken whole, and by whom: the first two times
  for (const f of frames.slice(1)) { const o = owners(f); for (const c of map.continents) { const mine = c.territories.filter((t) => !map.territories[t].blocked), q = o[mine[0]]; if (held.size < 2 && who[q] && !who[q].neutral && mine.every((t) => o[t] === q) && !held.has(c.id)) { held.add(c.id); add(f.r, 5 - held.size * 0.5, L(`${name(c)} in mano ${who[q].to}`, `${name(c)} falls to ${who[q].to}`), L(`${cap(who[q].name)} ne completa la conquista: ${c.bonus} armate in più a ogni turno.`, `${cap(who[q].name)} completes the conquest: ${c.bonus} more armies every turn.`)); } } }
  const rounds = [...new Map(frames.map((f) => [f.r, land(f)])).entries()];
  let lead = 0;
  for (let i = rounds.length - 1; i >= 0; i--) if (rounds[i][1].some((n, p) => p !== v.winner && n >= rounds[i][1][v.winner])) { lead = rounds[i + 1]?.[0] || 0; break; }
  if (lead > 1) add(lead, 6, L('La svolta', 'The turning point'), L(`${cap(w.the)} passano in testa e non lasceranno più il primato.`, `${cap(w.the)} take the lead and will not lose it again.`));
  const n = countOf(v, v.winner), lost = v.players.reduce((a, p) => a + p.st.losses, 0), R = v.round;
  const why = v.why === 'points' ? L(`${w.name} prevale ai punti, ${pointsOf(v, v.winner)} in tutto, dopo ${R} giri di guerra`, `${w.name} prevails on points, ${pointsOf(v, v.winner)} in all, after ${R} rounds of war`) : v.why === 'last' ? L(`${w.name} è l'ultimo nome rimasto sul campo dopo ${R} giri`, `${w.name} is the last one standing after ${R} rounds`) : L(`${w.name} raggiunge l'obiettivo dopo ${R} giri e ${lost} armate perdute`, `${w.name} reaches the goal after ${R} rounds and ${lost} armies lost`);
  const keep = facts.map((f, i) => ({ ...f, i })).sort((a, b) => b.weight - a.weight || a.i - b.i).slice(0, 6).sort((a, b) => a.round - b.round || a.i - b.i);
  return {
    lang, map, who, winner: v.winner, round: R, lost, land: n, total: map.playable, why, real: !!worldOf(v.seed),
    place: worldOf(v.seed) ? name({ name: worldOf(v.seed).en, it: worldOf(v.seed).it }) : L(`Terre di ${v.seed}`, `Lands of ${v.seed}`), facts: keep.map(({ round, title, text }) => ({ round, title, text })),
    owner: v.owner, curve: [...rounds.map(([, x]) => x), v.players.map((_, p) => countOf(v, p))], table: v.players.map((p, i) => ({ land: countOf(v, i), kills: p.st.kills, losses: p.st.losses, won: p.st.won })),
  };
}
