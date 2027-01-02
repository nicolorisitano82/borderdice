// The table: owns the game state, plays the computer's turns and keeps the turn clock.
// Used for local games and by the host of a room. No DOM and no network here.
import { newGame, apply, viewFor } from './engine.js';
import { dailyDice } from './daily.js';
import { chooseAction, autoAction, answerTruce } from './ai.js';

const PACE = { setup: 140, place: 420, attack: 900, other: 520 };

// onChange(events) is called after every action; isAway(seat) says that a human is not connected
// and the computer moves for them; isAwaited(seat), that everything stops on their turn until they are back.
export function createTable({ onChange = () => {}, isAway = () => false, isAwaited = () => false } = {}) {
  let day = null; // the challenge of the day has its own dice, the same for everybody
  const dice = (what) => (day ? dailyDice(day, s ? s.seq : 'start', what) : undefined);
  let s = null, timer = null, clock = 0, deadline = 0, turnKey = '', paused = false, rest = null, closed = false, since = Date.now();

  // time played: not while paused, nor while the computer sleeps
  function count() { const n = Date.now(); if (s && !paused && !awaited() && s.phase !== 'over') s.played = (s.played || 0) + Math.min(90000, n - since); since = n; }
  const ticker = setInterval(count, 5000);

  // in the initial placement each group of three armies is a turn of its own
  const keyOf = () => (s.phase === 'setup' ? `setup/${s.turn}/${s.players[s.turn].left}` : `turn/${s.turns}`);
  const byComputer = () => s.players[s.turn].kind === 'computer' || isAway(s.turn);
  const awaited = () => s.players[s.turn].kind === 'human' && isAwaited(s.turn);
  const late = () => !!deadline && Date.now() >= deadline;

  function changed(ev) {
    if (closed) return;
    if (s.phase === 'over') deadline = 0;
    else if (s.phase !== 'setup' || s.pool === Math.min(3, s.players[s.turn].left)) {
      const k = keyOf();
      if (k !== turnKey) { turnKey = k; rest = null; deadline = clock && s.players[s.turn].kind === 'human' ? Date.now() + clock * 1000 : 0; }
    }
    onChange(ev);
    schedule();
    answer();
  }
  // computers think about a truce for a moment, whoever's turn it is
  let thinking = null;
  function answer() {
    if (thinking || closed || paused || !s.offers?.some((o) => s.players[o.b].kind === 'computer')) return;
    thinking = setTimeout(() => {
      thinking = null;
      const o = !closed && !paused && s.phase !== 'over' && s.offers.find((x) => s.players[x.b].kind === 'computer');
      if (o) changed(apply(s, o.b, answerTruce(viewFor(s, o.b), o.b, o.a)));
    }, 1300);
  }
  function schedule() {
    clearTimeout(timer);
    if (closed || paused || !s || s.phase === 'over') return;
    if (awaited()) { if (deadline && rest == null) rest = Math.max(0, deadline - Date.now()); return; } // the turn clock stops too
    if (rest != null) { deadline = Date.now() + rest; rest = null; }
    const auto = byComputer(), due = late();
    if (!auto && !due) { if (deadline) timer = setTimeout(schedule, Math.max(50, deadline - Date.now())); return; }
    const pace = s.phase === 'setup' ? PACE.setup : due ? 150 : s.phase === 'attack' ? PACE.attack : s.phase === 'reinforce' ? PACE.place : PACE.other;
    timer = setTimeout(() => {
      if (closed || paused || s.phase === 'over' || awaited() || !(byComputer() || late())) return schedule(); // somebody came back meanwhile
      const seat = s.turn, view = viewFor(s, seat);
      let ev;
      count();
      try { ev = apply(s, seat, late() && !byComputer() ? autoAction(view, seat) : chooseAction(view, seat, dice('mind')), dice()); }
      catch (e) { console.error('computer', e); ev = apply(s, seat, autoAction(view, seat), dice()); }
      changed(ev);
    }, pace);
  }

  return {
    get state() { return s; },
    get paused() { return paused; },
    // ms left to the player whose turn it is, or null without a clock
    left: () => (rest != null ? rest : deadline ? Math.max(0, deadline - Date.now()) : null),
    start(cfg, players) { day = cfg.daily || null; s = null; s = newGame({ ...cfg, players }, dice()); since = Date.now(); clock = cfg.clock || 0; paused = false; rest = null; turnKey = ''; changed([{ k: 'start' }]); },
    restore(state, cfg = {}) { day = cfg.daily || null; s = state; since = Date.now(); clock = cfg.clock || 0; turnKey = ''; changed([]); },
    act(seat, a) { count(); const ev = apply(s, seat, a, dice()); changed(ev); return ev; },
    view: (seat) => viewFor(s, seat),
    // a player gives up: the computer takes their place, so the others can go on
    replaceByComputer(seat) { const p = s?.players[seat]; if (!p || p.kind !== 'human') return; p.kind = 'computer'; p.level = 3; p.gaveUp = true; changed([{ k: 'gaveUp', p: seat }]); },
    rename(seat, name) { if (s?.players[seat]) s.players[seat].name = name; },
    pause(on) { // the turn clock waits too
      count();
      if (on && !paused && deadline && rest == null) rest = Math.max(0, deadline - Date.now());
      if (!on && rest != null) { deadline = Date.now() + rest; rest = null; }
      paused = on; changed([]);
    },
    wake() { count(); schedule(); },
    close() { closed = true; clearTimeout(timer); clearTimeout(thinking); clearInterval(ticker); },
  };
}
