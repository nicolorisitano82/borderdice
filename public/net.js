// Rooms for 2 to 6 players, peer to peer and with no game server:
// (Trystero over public Nostr relays to meet, WebRTC to play, lobby.js to list public rooms).
//
// The player who opens the room is the host: their page owns the state, rolls the dice and checks
// every action. Each player receives only what they may know (engine.js, viewFor). If the host's
// page is reloaded it can reopen the same room, and everybody finds their seat again.
//
// Protocol (one action "msg", JSON):
//   newcomer → all    {t:'hello', watch, name, army, token}   token: a secret that gives a seat back after a reconnection
//   host → each       {t:'room', cfg, seats:[{name,kind,level,style,army,on,id}], you, watchers, started}
//   host → each       {t:'game', view, ev, left}        after every action; `left` = ms on the turn clock
//   player → host     {t:'act', a}                      an action of engine.js; refused ones get {t:'err', m, view}
//   player → host     {t:'bye'} | {t:'rename', name} | {t:'army', a} | {t:'again'}     leaves for good | new nickname | would play again
//   host → each       {t:'closed'} | {t:'kicked'}
//   pause (pause.js): host → all {t:'pause', need, yes} or {t:'pause', off, by}; player → host {t:'pauseOk', yes};
//   host → player {t:'paused', file}; player → host {t:'pauseGot'}; once everybody has it, host → all {t:'pauseDone'}
//   game resumed from a file: the room message carries `resume` (the hash); player → host {t:'claim', seat, secret}
//   player → all      {t:'chat', text} | {t:'react', r}   see ./chat.js
import { joinRoom, selfId } from '@trystero-p2p/nostr';
import { schnorr } from '@noble/secp256k1';
import { createLobby } from './lobby.js';
import { cleanNick, validNick, uniqueNick, NICK_MAX } from './nick.js';
import { ARMY_KEYS, isArmy } from './armies.js';
import { createTable } from './table.js';
import { validSeed, SIZE_MIN, SIZE_MAX, sizeFor, worldOf } from './map.js';
import { MAX_PLAYERS, LIMITS, ROUNDS, eventsFor } from './engine.js';
import { zonesOf, FLEET } from './arms.js';
import { canPause, makePause, readPause, sameMap, openLock, openGame, passOf, printOf } from './pause.js';

const APP_ID = 'borderdice-v1';
const TOKEN_KEY = 'borderdice.token', ROOM_KEY = 'borderdice.room';
const AWAY_MS = 20000;      // a player who drops: then the computer moves for them until they are back
const KEEP_MS = 12 * 3600e3; // how long an interrupted room can be reopened
export const CODE_RE = /^[A-Z2-9]{8}$/;
export const CLOCKS = [0, 60, 90, 120, 180];
const within = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;

const randomCode = (n) => { const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => abc[b % abc.length]).join(''); };
function myToken() {
  try { const t = localStorage.getItem(TOKEN_KEY); if (/^[A-Z2-9]{24}$/.test(t)) return t; } catch {}
  const t = randomCode(24);
  try { localStorage.setItem(TOKEN_KEY, t); } catch {}
  return t;
}

const goodSize = (c) => (worldOf(c.seed) ? c.size === sizeFor(c.seed) : within(c.size, SIZE_MIN, SIZE_MAX));
// what a public room says about itself in the lobby
function readInfo(c) {
  if (!validSeed(c.seed) || !goodSize(c) || !within(c.max, 2, MAX_PLAYERS) || !within(c.n, 1, MAX_PLAYERS)) return null;
  return { seed: c.seed, size: c.size, max: c.max, n: Math.min(c.n, c.max), missions: c.missions !== false, clock: CLOCKS.includes(c.clock) ? c.clock : 0, limit: LIMITS.includes(c.limit) ? c.limit : 0, rounds: !c.limit && ROUNDS.includes(c.rounds) ? c.rounds : 0, ending: c.ending === 'dice' ? 'dice' : 'round', capitals: c.capitals === true, fog: c.fog === true, blocked: c.blocked === true, centres: c.centres === true, special: c.special === true, truces: c.truces === true, title: cleanNick(c.title), fill: c.fill === true, ...(c.wait === true && { wait: true }) }; // only when chosen: files of games paused before it existed keep their hash
}
// a room's settings as sent by its host
function readCfg(c) {
  const i = c && readInfo({ ...c, n: 1 });
  return i && { seed: i.seed, size: i.size, max: i.max, missions: i.missions, clock: i.clock, limit: i.limit, rounds: i.rounds, ending: i.ending, capitals: i.capitals, fog: i.fog, blocked: i.blocked, centres: i.centres, special: i.special, truces: i.truces, title: i.title, fill: i.fill, autoSetup: c.autoSetup === true, public: c.public === true, ...(i.wait && { wait: true }) };
}
// the settings and the players written in a pause file, cleaned in place
function cleanPause(f) {
  const c = readCfg(f.cfg);
  if (!c || !Array.isArray(f.players) || !within(f.players.length, 2, MAX_PLAYERS)) return false;
  f.cfg = c;
  f.players = f.players.map((p) => ({ name: cleanNick(p?.name), kind: p?.kind === 'computer' ? 'computer' : 'human', level: within(p?.level, 1, 5) ? p.level : 3, style: ['balanced', 'aggressive', 'cautious'].includes(p?.style) ? p.style : 'balanced', army: isArmy(p?.army) ? p.army : null }));
  return f.players[0].kind === 'human' && f.players.every((p) => p.name);
}
export const readPauseFile = (data) => readPause(data, cleanPause);
function goodArms(v) {
  const A = v.arms, n = zonesOf(v).length, list = (l, size, max) => Array.isArray(l) && l.length === size && l.every((x) => within(x, 0, max)), pair = (p) => list(p, 2, FLEET);
  return A && typeof A === 'object' && list(A.tank, v.size, 1) && list(A.plane, v.size, 1) && Array.isArray(A.sea) && A.sea.length === n && A.sea.every((z) => Array.isArray(z) && z.length === v.players.length && z.every(pair))
    && Array.isArray(A.flown) && A.flown.every((t) => within(t, 0, v.size - 1)) && Array.isArray(A.moved) && A.moved.length === n && A.moved.every(pair) && list(A.spent, n, FLEET);
}
// a guest draws what the host sends: refuse anything that could break the page
function goodView(v) {
  return v && validSeed(v.seed) && goodSize(v) && Array.isArray(v.players) && within(v.players.length, 2, MAX_PLAYERS) && v.players.every((p) => p && typeof p === 'object' && p.st && typeof p.st === 'object')
    && Array.isArray(v.owner) && v.owner.length === v.size && v.owner.every((o) => within(o, v.blocked === true ? -1 : 0, v.players.length - 1))
    && [v.truces, v.offers].every((l) => l == null || (Array.isArray(l) && l.every((x) => x && within(x.a, 0, v.players.length - 1) && within(x.b, 0, v.players.length - 1) && within(x.until ?? x.n, 1, 1e6))))
    && (!v.truces || (Array.isArray(v.offers) && Array.isArray(v.shame) && v.rest && typeof v.rest === 'object'))
    && [v.hidden, v.centres, v.placed, v.capitals].every((l) => l == null || (Array.isArray(l) && l.every((t) => t === null || within(t, 0, v.size - 1))))
    && (v.arms == null || goodArms(v))
    && (v.frames == null || (Array.isArray(v.frames) && v.frames.length <= 600 && v.frames.every((f) => f && within(f.r, 0, 1e6) && within(f.p, 0, v.players.length - 1) && Array.isArray(f.b) && f.b.length === v.size && f.b.every((x) => within(x, -1000, v.players.length * 1000)))))
    && (v.saga == null || (Array.isArray(v.saga) && v.saga.length <= 80 && v.saga.every((e) => e && within(e.r, 0, 1e6) && [e.p, e.q].every((p) => within(p, 0, v.players.length - 1)) && [e.la, e.ld, e.n].every((n) => n == null || within(n, 0, 1e6)) && (e.to == null || within(e.to, 0, v.size - 1)) && (e.z == null || within(e.z, 0, 99)))))
    && Array.isArray(v.armies) && v.armies.length === v.size && v.armies.every((a) => within(a, 0, 1e6)) && within(v.turn, 0, v.players.length - 1);
}

// on: { rooms(list, relays), room(room | null, reason), game(view, events, left), chat(data, from), error(key), notice(key, vars), again(name),
//       pausing({ need, yes, you } | null, by), paused(file) }
export function createNet({ on, getNick, getArmy = () => '', getLang }) {
  let link = null, msg = null, code = null, role = null; // role: 'host' | 'guest' | 'spectator'
  let host = null, joinTimer = null, wantWatch = false;  // guests: the host's peer id
  let cfg = null, seats = [], started = false, watchers = new Set(), banned = new Set(), table = null; // host only
  let asking = null;    // host: a pause waits for everybody: { need, yes, made, got, timer }
  let back = null;      // host: a game resumed from a file: { file, key, waiting }
  let mine = null;      // guest: { file, asked, checked } the file to come back with
  let next = null;      // guest: the file of a pause that is being made
  let info = null;      // the room as everybody sees it
  let list = [], relays = 0, announceTimer = null, away = new Map();
  const token = myToken();

  const lobby = createLobby({
    schnorr, lobby: { tag: 'borderdice-lobby', prefix: 'borderdice/room/', client: 'borderdice', readInfo },
    onRooms: (l) => { list = l; on.rooms(list, relays); }, onStatus: (s) => { relays = s.relays; on.rooms(list, relays); },
  });
  let listening = false;
  function listen(yes) { if (yes === listening) return; listening = yes; if (yes) lobby.listen(); else lobby.unlisten(); }

  const sendTo = (id, data) => { if (msg && id) msg.send(data, { target: id })?.catch?.(() => {}); };
  const seatOf = (id) => seats.findIndex((s) => s.id === id);
  // no two players with the same army: the wish if it is free, or else another one at random
  const freeArmy = (wish) => { const free = ARMY_KEYS.filter((a) => !seats.some((s) => s.army === a)); return free.includes(wish) ? wish : free[Math.floor(Math.random() * free.length)]; };
  const everyone = () => [...seats.filter((s) => s.id && s.id !== selfId).map((s) => s.id), ...watchers];

  // --- host ------------------------------------------------------------------------------------
  const roomFor = (you) => ({ t: 'room', cfg, seats: seats.map((s) => ({ name: s.name, kind: s.kind, level: s.level, style: s.style, army: s.army, on: s.kind === 'computer' || !!s.id, id: s.id })), you, watchers: watchers.size, started, ...(back && { resume: back.file.hash }) });
  function tellRoom() {
    for (const id of everyone()) { const k = seatOf(id); sendTo(id, roomFor(k < 0 ? null : k)); }
    info = { ...roomFor(0), code, role };
    on.room(info);
    save();
    clearTimeout(announceTimer);
    if (cfg.public) announceTimer = setTimeout(announce, 1200); // several people may arrive together
  }
  function announce() {
    if (role !== 'host') return;
    const humans = seats.length || 1;
    lobby.announce({ code, lang: getLang(), name: seats[0].name, live: started, seed: cfg.seed, size: cfg.size, max: cfg.max, n: humans, missions: cfg.missions, clock: cfg.clock, limit: cfg.limit, rounds: cfg.rounds || undefined, ending: cfg.ending, capitals: cfg.capitals, fog: cfg.fog, blocked: cfg.blocked, centres: cfg.centres, special: cfg.special, truces: cfg.truces, title: cfg.title || undefined, fill: cfg.fill, wait: cfg.wait || undefined }).catch(() => {});
  }
  function tellGame(ev = [], only = null) {
    const left = table.left();
    for (const id of only ? [only] : everyone()) { const k = seatOf(id); sendTo(id, { t: 'game', view: table.view(k < 0 ? null : k), ev: eventsFor(table.state, k < 0 ? null : k, ev), left }); }
    if (!only) { on.game(table.view(0), eventsFor(table.state, 0, ev), left); save(); }
  }
  let saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (role !== 'host' || back?.waiting) return; // until it starts, the file is all there is
      try { localStorage.setItem(ROOM_KEY, JSON.stringify({ at: Date.now(), code, cfg, started, seats: seats.map(({ id, ...s }) => s), state: table?.state || null, pass: back ? passOf(back.file) : null })); } catch {}
    }, 300);
  }
  const forget = () => { clearTimeout(saveTimer); try { localStorage.removeItem(ROOM_KEY); } catch {} };
  const newTable = () => createTable({ onChange: (ev) => tellGame(ev), isAway: (k) => !!seats[k]?.away, isAwaited: (k) => !!cfg.wait && seats[k]?.kind === 'human' && !seats[k].id });

  function hostMessage(d, id) {
    const k = seatOf(id);
    switch (d.t) {
      case 'hello': {
        if (k >= 0 || watchers.has(id)) return;
        const tk = typeof d.token === 'string' && /^[A-Z2-9]{24}$/.test(d.token) ? d.token : null;
        if (tk && banned.has(tk)) return sendTo(id, { t: 'kicked' });
        const old = tk ? seats.findIndex((s, i) => i > 0 && s.token === tk && s.kind === 'human' && !s.gone) : -1;
        if (old >= 0 && !d.watch) { // welcome back (also when the old connection has not dropped yet)
          const s = seats[old];
          clearTimeout(away.get(old)); away.delete(old);
          s.id = id; s.away = false;
          on.notice('net.back', { n: s.name });
        } else if (!d.watch && !started && !back && seats.length < cfg.max && tk && validNick(d.name)) {
          seats.push({ name: uniqueNick(d.name, seats.map((s) => s.name)), kind: 'human', token: tk, id, army: freeArmy(d.army) });
          on.notice('net.joined', { n: seats.at(-1).name });
        } else watchers.add(id);
        tellRoom();
        backIn(id);
        return;
      }
      case 'claim': return void claim(d, id);
      case 'pauseOk':
        if (!asking || asking.made || !asking.need.includes(k)) return;
        if (d.yes !== true) return endPause(seats[k].name);
        asking.yes.add(k); tellPause(); sealPause();
        return;
      case 'pauseGot':
        if (!asking?.made || !asking.need.includes(k)) return;
        asking.got.add(k); finishPause();
        return;
      case 'act':
        if (k < 1 || !started) return;
        if (asking) return sendTo(id, { t: 'err', m: 'err.paused', view: table.view(k), left: table.left() });
        try { table.act(k, d.a); } catch (e) { sendTo(id, { t: 'err', m: String(e.message).startsWith('err.') ? e.message : 'err.bad', view: table.view(k), left: table.left() }); }
        return;
      case 'rename':
        if (k < 1 || !validNick(d.name)) return;
        rename(k, d.name);
        return;
      case 'army': if (k > 0) setArmy(k, d.a); return;
      case 'again': if (k > 0 && table?.state?.phase === 'over') on.again(seats[k].name); return;
      case 'bye':
        if (watchers.delete(id)) return tellRoom();
        if (k > 0 && back?.waiting) { Object.assign(seats[k], { id: null, token: null }); return tellRoom(); }
        if (k > 0) removeSeat(k, 'net.leftFor');
        return;
      case 'chat': case 'react': if (k > 0) on.chat(d, { id, name: seats[k].name }); return;
    }
  }
  function backIn(id) { // what a person who has just come (back) needs; the others too, if they were waiting for them
    if (!started) return;
    table.wake(); tellGame([], cfg.wait ? null : id);
    if (asking) tellPause(id);
  }
  function setArmy(k, a) {
    if (started || back || !isArmy(a) || seats[k].army === a) return;
    if (!seats.some((s) => s.army === a)) seats[k].army = a; // taken a moment ago by somebody else: the room as it is goes out again
    tellRoom();
  }
  function rename(k, name) {
    if (back?.waiting) return;
    seats[k].name = uniqueNick(name, seats.filter((_, i) => i !== k).map((s) => s.name));
    if (started) { table.rename(k, seats[k].name); tellGame([]); }
    tellRoom();
  }
  // --- pause: everybody agrees, everybody gets a file, and only then the room closes ---
  function tellPause(only = null) {
    const d = { t: 'pause', need: asking.need, yes: [0, ...asking.yes] };
    for (const id of only ? [only] : everyone()) sendTo(id, d);
    if (!only) on.pausing({ ...d, you: 0 });
  }
  function endPause(by = null) {
    if (!asking) return;
    clearTimeout(asking.timer); asking = null;
    for (const id of everyone()) sendTo(id, { t: 'pause', off: true, by });
    on.pausing(null, by);
    table?.pause(false);
  }
  async function sealPause() {
    const a = asking;
    if (!a || a.made || a.need.some((k) => !a.yes.has(k))) return;
    a.made = { files: {} };
    try {
      const state = JSON.parse(JSON.stringify(table.state)), f = { cfg: { ...cfg, public: false }, players: seats.map((s, i) => ({ ...s, army: state.players[i].army || s.army })) };
      if (!cleanPause(f)) throw new Error('pause'); // written just as it will be read
      a.made = await makePause({ room: code, cfg: f.cfg, players: f.players, state, guests: a.need, view: table.view });
    } catch (e) { console.error(e); if (asking === a) { endPause(); on.error('ps.failed'); } return; }
    if (asking !== a) return;
    a.timer = setTimeout(() => { if (asking === a) { endPause(); on.error('ps.failed'); } }, 15000); // somebody did not get it: the game goes on
    for (const k of a.need) sendTo(seats[k].id, { t: 'paused', file: a.made.files[k] });
    finishPause();
  }
  function finishPause() {
    if (!asking?.made.host || asking.need.some((k) => !asking.got.has(k))) return;
    const file = asking.made.host;
    clearTimeout(asking.timer); asking = null;
    for (const id of everyone()) sendTo(id, { t: 'pauseDone' });
    leave('paused'); on.paused(file);
  }
  // somebody brings the file of a seat: the secret opens the lock of that seat and of no other
  async function claim(d, id) {
    const b = back, k = d.seat, s = seats[k];
    if (!b || !within(k, 1, seats.length - 1) || s.kind !== 'human' || typeof d.secret !== 'string' || d.secret.length > 64) return;
    const key = await openLock(b.file, k, d.secret);
    if (!key || back !== b || role !== 'host' || s.gone || !watchers.has(id)) { if (!key) sendTo(id, { t: 'pauseNo' }); return; }
    watchers.delete(id); b.key = key;
    clearTimeout(away.get(k)); away.delete(k);
    Object.assign(s, { id, away: false, token: typeof d.token === 'string' && /^[A-Z2-9]{24}$/.test(d.token) ? d.token : null });
    on.notice('net.back', { n: s.name });
    tellRoom();
    backIn(id);
  }
  async function startResumed() {
    const b = back;
    if (!b.key && !b.file.key) return on.error('ps.needOne');
    if (cfg.wait && seats.some((s) => s.kind === 'human' && !s.id)) return on.error('ps.needAll');
    if (b.busy) return; b.busy = true;
    let state;
    try { state = await openGame(b.file, b.key); } catch (e) { console.error(e); b.busy = false; return on.error('ps.bad'); }
    if (back !== b || role !== 'host') return;
    b.waiting = false; started = true; table = newTable();
    seats.forEach((s, i) => { if (i && s.kind === 'human') s.away = !s.id; });
    tellRoom(); table.restore(state, cfg);
  }

  function removeSeat(k, key) {
    endPause();
    const s = seats[k];
    clearTimeout(away.get(k)); away.delete(k);
    on.notice(key, { n: s.name });
    if (!started) { seats.splice(k, 1); for (const t of away.values()) clearTimeout(t); away.clear(); seats.forEach((x, i) => { if (i && x.kind === 'human' && !x.id) dropLater(i); }); }
    else { Object.assign(s, { id: null, gone: true, away: false, kind: 'computer', level: 3, style: 'balanced' }); table.replaceByComputer(k); }
    tellRoom();
  }
  function dropLater(k) {
    if (back?.waiting) return; // the seats of a paused game wait for as long as it takes
    const s = seats[k];
    away.set(k, setTimeout(() => {
      away.delete(k);
      if (s.id || seats[k] !== s) return;
      if (!started) return removeSeat(k, 'net.leftFor');
      if (cfg.wait) return on.notice('net.awaited', { n: s.name });
      s.away = true; on.notice('net.away', { n: s.name }); tellRoom(); table.wake();
    }, AWAY_MS));
  }

  // --- joiners -----------------------------------------------------------------------------------
  function guestMessage(d, id) {
    if (!host) {
      if (d.t === 'kicked') return leave('kicked');
      if (d.t !== 'room') return; // the first room message says who the host is
      if (mine && d.resume !== mine.file.hash) return leave('otherPause');
      host = id; clearTimeout(joinTimer);
    }
    if (d.t === 'chat' || d.t === 'react') {
      const s = info?.seats.find((x) => x.id === id);
      if (s) on.chat(d, { id, name: s.name });
      return;
    }
    if (id !== host) return;
    switch (d.t) {
      case 'room': {
        const c = readCfg(d.cfg);
        if (!c || !Array.isArray(d.seats) || d.seats.length > MAX_PLAYERS) return leave('bad');
        const first = !info;
        const people = d.seats.map((s) => ({ name: cleanNick(s?.name), kind: s?.kind === 'computer' ? 'computer' : 'human', level: within(s?.level, 1, 5) ? s.level : 3, style: String(s?.style || 'balanced'), army: isArmy(s?.army) ? s.army : null, on: !!s?.on, id: typeof s?.id === 'string' ? s.id : null }));
        const you = within(d.you, 0, people.length - 1) ? d.you : null;
        role = you == null ? 'spectator' : 'guest';
        info = { cfg: c, seats: people, you, watchers: within(d.watchers, 0, 999) ? d.watchers : 0, started: !!d.started, resume: typeof d.resume === 'string', code, role };
        if (mine && first && info.started) { mine.checked = true; if (you == null) on.notice('ps.late'); } // the game has moved on: nothing to compare
        if (mine && you == null && !wantWatch && !mine.asked) { mine.asked = true; sendTo(host, { t: 'claim', seat: mine.file.seat, secret: mine.file.secret, token }); }
        on.room(info);
        if (first && you != null && !info.started && isArmy(getArmy()) && people[you].army && people[you].army !== getArmy()) on.notice('army.clash', { a: getArmy() });
        if (first && you == null && !wantWatch && !mine) on.notice(info.resume ? 'ps.needFile' : 'net.fullWatching');
        // a suffix was added because the name was taken (any other difference is a nickname chosen for this room)
        if (first && you != null && !info.resume && /-[a-z2-9]{5}$/.test(people[you].name) && people[you].name !== cleanNick(getNick()) && people[you].name.startsWith([...cleanNick(getNick())].slice(0, NICK_MAX - 6).join('') + '-')) on.notice('nick.clash', { n: cleanNick(getNick()), e: people[you].name });
        return;
      }
      case 'err': on.error(typeof d.m === 'string' && d.m.startsWith('err.') ? d.m : 'err.bad'); // then show the real position again
      // falls through
      case 'game': {
        if (!goodView(d.view)) return;
        if (mine && !mine.checked && d.view.me === mine.file.seat) { // the first position must be the one I left
          const m = mine; m.checked = true;
          printOf(d.view).then((p) => { if (mine === m && p !== m.file.seen) leave('tampered'); else if (mine === m) on.notice('ps.same'); }, () => {});
        }
        d.view.players.forEach((p) => { p.name = cleanNick(p.name); if (!isArmy(p.army)) p.army = null; });
        on.game(d.view, Array.isArray(d.ev) ? d.ev.filter((e) => e && typeof e.k === 'string').slice(0, 20) : [], Number.isFinite(d.left) ? Math.max(0, d.left) : null);
        return;
      }
      case 'pause': {
        if (d.off) { next = null; on.pausing(null, typeof d.by === 'string' ? cleanNick(d.by) : null); return; }
        const seat = (l) => (Array.isArray(l) ? l.filter((k) => within(k, 0, (info?.seats.length || 0) - 1)) : []);
        if (info) on.pausing({ need: seat(d.need), yes: seat(d.yes), you: info.you });
        return;
      }
      case 'paused': {
        const from = host;
        readPauseFile(d.file).then((f) => { if (f?.kind === 'player' && f.room === code && f.seat === info?.you && host === from) { next = f; sendTo(host, { t: 'pauseGot' }); } });
        return;
      }
      case 'pauseDone': return endPaused();
      case 'pauseNo': return leave('otherPause');
      case 'kicked': return leave('kicked');
      case 'closed': return leave('closed');
    }
  }

  function endPaused() { const f = next; leave('paused'); if (f) on.paused(f); }

  // --- rooms --------------------------------------------------------------------------------------
  function open(c) {
    code = c;
    link = joinRoom({ appId: APP_ID }, c);
    msg = link.makeAction('msg');
    msg.onMessage = (d, { peerId }) => { if (d && typeof d === 'object') (role === 'host' ? hostMessage : guestMessage)(d, peerId); };
    link.onPeerJoin = (id) => { if (role !== 'host') sendTo(id, { t: 'hello', watch: wantWatch, name: cleanNick(getNick()), army: getArmy() || undefined, token }); };
    link.onPeerLeave = (id) => {
      if (role === 'host') {
        if (watchers.delete(id)) return tellRoom();
        const k = seatOf(id);
        if (k > 0) { seats[k].id = null; dropLater(k); tellRoom(); if (started && cfg.wait) { table.wake(); tellGame([]); } }
      } else if (id === host) { if (next) return endPaused(); on.pausing(null); host = null; on.room(info && { ...info, lost: true }); } // wait: the host may reopen the room
    };
  }
  function hostRoom(c, saved = null) {
    role = 'host'; asking = null; back = saved?.pass ? { file: saved.pass, key: null, waiting: !!saved.waiting } : null; cfg = c; started = false; watchers = new Set(); banned = new Set(); away = new Map();
    const taken = list.filter((r) => r.code !== saved?.code).map((r) => r.name).filter(Boolean);
    const nick = back ? cleanNick(saved.seats[0].name) : cleanNick(getNick()), name = uniqueNick(nick, cfg.public ? taken : []);
    if (name !== nick) on.notice('nick.clash', { n: nick, e: name });
    seats = saved ? saved.seats : [{ name, kind: 'human', token }];
    seats[0].id = selfId;
    for (const s of seats) if (!isArmy(s.army)) { s.army = null; s.army = freeArmy(s === seats[0] ? getArmy() : ''); }
    listen(false);
    open(saved?.code || randomCode(8));
    if (saved?.state) { started = true; seats.forEach((s, i) => { if (i && s.kind === 'human') s.away = !c.wait; }); table = newTable(); }
    else seats.forEach((s, i) => { if (i && s.kind === 'human') dropLater(i); });
    tellRoom();
    if (table) table.restore(saved.state, cfg);
  }
  function readSaved() {
    try {
      const r = JSON.parse(localStorage.getItem(ROOM_KEY) || 'null'), c = r && readCfg(r.cfg);
      if (!c || !CODE_RE.test(r.code) || Date.now() - r.at > KEEP_MS || !Array.isArray(r.seats) || !r.seats.length) return null;
      return { ...r, cfg: c, waiting: false };
    } catch { return null; }
  }
  function leave(reason = 'left') {
    if (!link) return;
    if (role === 'host') { for (const id of everyone()) sendTo(id, { t: 'closed' }); lobby.unannounce().catch(() => {}); if (reason !== 'unload') forget(); } else if (reason === 'left') sendTo(host, { t: 'bye' });
    clearTimeout(joinTimer); clearTimeout(announceTimer);
    for (const t of away.values()) clearTimeout(t);
    clearTimeout(asking?.timer); asking = back = mine = next = null;
    away.clear(); table?.close(); table = null;
    const old = link;
    link = msg = code = role = host = info = null; seats = []; started = false;
    setTimeout(() => { try { old.leave(); } catch {} }, 250); // let the last message go out
    on.room(null, reason);
  }

  return {
    get role() { return role; },
    get code() { return code; },
    listen,
    saved: readSaved,
    forget,
    host: (c) => hostRoom({ ...c, title: cleanNick(c.title), size: sizeFor(c.seed, c.size, c.max) }),
    reopen() { const r = readSaved(); if (r) hostRoom(r.cfg, r); },
    join(c, watch = false, file = null) {
      mine = file ? { file, asked: false, checked: false } : null; next = null;
      role = watch ? 'spectator' : 'guest'; wantWatch = watch; host = null; info = null;
      listen(false);
      open(c);
      if (!file) joinTimer = setTimeout(() => { if (!host) { lobby.hide(c); leave('noAnswer'); } }, 25000);
    },
    leave,
    // host: ask everybody for a pause, or take the question back
    canPause: () => role === 'host' && started && !!table?.state && table.state.phase !== 'over',
    pause() {
      if (role !== 'host' || !started || asking || !table?.state || table.state.phase === 'over') return;
      if (!canPause()) return on.error('ps.noCrypto');
      const need = seats.flatMap((s, i) => (i && s.kind === 'human' ? [i] : [])), off = need.find((k) => !seats[k].id);
      if (off != null) return on.notice('ps.missing', { n: seats[off].name });
      asking = { need, yes: new Set(), got: new Set(), made: null, timer: null };
      table.pause(true); tellPause(); sealPause();
    },
    unpause: () => endPause(),
    pauseOk(yes) { if (host) sendTo(host, { t: 'pauseOk', yes }); },
    // host: open the room of a paused game again; the players come back with their own files
    async resume(file) {
      if (link) return;
      if (!canPause()) return on.error('ps.noCrypto');
      if (!(await sameMap(file))) return on.error('ps.oldMap');
      if (link) return;
      hostRoom({ ...file.cfg, public: false }, { code: file.room, waiting: true, pass: file, seats: file.players.map((p, i) => ({ ...p, ...(!i && { token }) })) });
    },
    // host: start, or start again with the same people; `next` may change the map
    start(next = {}) {
      if (role !== 'host') return;
      if (back?.waiting) return void startResumed();
      back = null;
      Object.assign(cfg, next);
      seats = seats.filter((s) => s.kind === 'human'); // the computers are added again below
      const abc = ['balanced', 'aggressive', 'cautious'];
      if (cfg.fill) for (let n = 1; seats.length < cfg.max; n++) seats.push({ name: `Computer ${n}`, kind: 'computer', level: 3, style: abc[seats.length % 3], id: null });
      if (seats.length < 2) { on.error('net.needTwo'); return; }
      for (const t of away.values()) clearTimeout(t);
      away.clear();
      started = true; table?.close(); table = newTable();
      seats.forEach((s, i) => { if (i && s.kind === 'human' && !s.id) dropLater(i); });
      tellRoom();
      table.start(cfg, seats.map(({ name, kind, level, style, army }) => ({ name, kind, level, style, army })));
    },
    configure(next) { if (role === 'host' && !started && !back) { Object.assign(cfg, next, 'title' in next ? { title: cleanNick(next.title) } : {}); tellRoom(); } },
    kick(k) { const s = seats[k]; if (role !== 'host' || back?.waiting || !s || k < 1 || s.kind !== 'human') return; banned.add(s.token); sendTo(s.id, { t: 'kicked' }); removeSeat(k, 'net.removed'); },
    act(a) {
      if (role === 'host') { if (asking) return on.error('err.paused'); try { table.act(0, a); } catch (e) { on.error(e.message); } } else if (host) sendTo(host, { t: 'act', a });
    },
    again() { sendTo(host, { t: 'again' }); },
    army(a) { if (role === 'host') setArmy(0, a); else if (host) sendTo(host, { t: 'army', a }); },
    rename(name) { if (role === 'host') rename(0, name); else if (host) sendTo(host, { t: 'rename', name }); },
    // chat goes straight to every other player and spectator
    chat(data) { if (msg) msg.send(data)?.catch?.(() => {}); },
    unload() { if (role === 'host') { lobby.unannounce().catch(() => {}); } try { link?.leave(); } catch {} },
  };
}
