// Borderdice, the page: home with the rooms, waiting room, the game itself.
import { t, getLang, setLang, applyStatic, onLangChange } from './i18n.js';
import { createChat } from './chat.js';
import { cleanNick, validNick, NICK_MAX } from './nick.js';
import { GAME_NAME, RULES } from './text.js';
import { generateMap, newSeed, cleanSeed, SEED_MAX, clampSize, worldOf, WORLD_KEYS, minSize, PRESETS, SIZE_MAX, continentCount } from './map.js';
import * as arms from './arms.js';
import { seasOf } from './seas.js';
import { symbolOf, setValue, setsIn, winChance, incomeOf, countOf, armiesOf, holdsContinent, missionProgress, activeMission, COLORS, HAND_LIMIT, LIMITS, ROUNDS, pointsIn, pointsOf, isSafe, closingTotal, mapOf, eventsFor, canBuild, roomFor, CENTRE_COST, barred, allied, truceOf, truceBar, canBreak, breakCost, TRUCE_ROUNDS, SHAME_ROUNDS } from './engine.js';
import { createBoard, PLAYER_COLORS, PLAYER_MARKS } from './board.js';
import { drawMini, CONTINENT_COLORS } from './mini.js';
import { STYLES } from './styles.js';
import { installButton } from './install.js';
import { createTable } from './table.js';
import { ARMY_KEYS, isArmy, svgOf, LAUREL } from './armies.js';
import { createMusic } from './music.js';
import { dayOf, numberOf, validDay, dailyConfig, dailyResult, trendText, streakOf } from './daily.js';

const $ = (id) => document.getElementById(id);
// el('button.primary', { onclick }, children...): text children are always plain text
function el(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.'), e = document.createElement(name);
  if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === 'style') e.style.cssText = v; else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat().filter((k) => k != null && k !== false));
  return e;
}
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } },
  set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
let toastTimer;
function toast(text, ms = 3600) { const e = $('toast'); e.textContent = text; e.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => e.classList.remove('show'), ms); }
const dark = (color) => ['white', 'yellow'].includes(color);
// a player's colour with the symbol of their army (games saved before the armies, and the neutral one, have a plain sign)
const mark = ({ color, army }, sign = PLAYER_MARKS[color]) => { const e = el(`span.mark${dark(color) ? '.dark' : ''}`, { style: `background:${PLAYER_COLORS[color]}`, 'aria-hidden': 'true' }, isArmy(army) ? '' : sign); if (isArmy(army)) { e.innerHTML = svgOf(army); e.title = t('army.' + army); } return e; };
const PAGE_TITLE = document.title; // as published, for search engines
$('gameName').textContent = GAME_NAME;

// --- dialogs --------------------------------------------------------------------------------------
const dlg = $('dlg');
let dlgKind = null;
function openDialog(kind, nodes, { wide = false, modal = false } = {}) {
  dlgKind = kind; dlg.classList.toggle('wide', wide); dlg.dataset.modal = modal ? '1' : '';
  $('dlgBody').className = ''; $('dlgBody').replaceChildren(...nodes.filter(Boolean));
  if (!dlg.open) dlg.showModal();
}
const closeDialog = () => { if (dlg.open) dlg.close(); dlgKind = null; };
dlg.addEventListener('cancel', (e) => { if (dlg.dataset.modal) e.preventDefault(); });
dlg.addEventListener('close', () => { if (!dlg.open) dlgKind = null; }); // the event comes late: another one may be open already
dlg.addEventListener('click', (e) => { if (e.target === dlg && !dlg.dataset.modal) closeDialog(); });
const head = (text) => el('div.panehead', {}, el('h2', {}, text), el('button.quiet', { type: 'button', onclick: closeDialog, 'aria-label': t('ui.close') }, '×'));

function showRules() {
  const secs = RULES[getLang()].map(([title, html], i) => { const d = el('details', { open: i === 0 }, el('summary', {}, title)), b = el('div'); b.innerHTML = html; d.append(b); return d; }); // our own text
  openDialog('rules', [head(t('ui.rules')), el('div.rules', {}, secs)]);
}

// --- nickname: 2 to 24 characters, no account, kept on this device -------------------------------------
const NICK_KEY = 'borderdice.nick';
let nick = cleanNick(store.get(NICK_KEY) || '');
if (!nick) { try { nick = cleanNick(localStorage.getItem('tridchess.name') || ''); } catch {} } // the one used in Tri-D Chess, when it is on the same site
if (!validNick(nick)) nick = '';
function renderNick() { const b = $('nickChip'); b.textContent = nick || t('nick.none'); b.title = t(nick ? 'nick.change' : 'nick.none'); b.classList.toggle('none', !nick); }
function askNick(then) {
  const input = el('input', { id: 'nickIn', value: nick, autocomplete: 'nickname', spellcheck: false, placeholder: t('nick.ph') }), err = el('p.note', { role: 'alert', style: 'color:var(--bad)' });
  input.addEventListener('input', () => { const c = [...input.value]; if (c.length > NICK_MAX) input.value = c.slice(0, NICK_MAX).join(''); err.textContent = ''; });
  const form = el('form', { style: 'display:grid;gap:12px', onsubmit: (e) => {
    e.preventDefault();
    if (!validNick(input.value)) { err.textContent = t('nick.short'); input.focus(); return; }
    nick = cleanNick(input.value); store.set(NICK_KEY, nick); renderNick(); closeDialog();
    if (then) then(); else net?.rename(nick);
  } }, el('label', { htmlFor: 'nickIn', className: 'label' }, t('nick.label')), input, err, el('p.note', {}, t('nick.rules')), el('div.row', {}, el('button.primary', { type: 'submit' }, t('nick.save'))));
  openDialog('nick', [head(t('nick.title')), form]);
  input.focus(); input.select();
}
// another name for this room only: the saved nickname stays as it is, and comes back when this is left empty
function askRoomNick() {
  const now = room?.seats[room.you]?.name; if (now == null) return;
  const input = el('input', { id: 'roomNickIn', value: now === nick ? '' : now, autocomplete: 'off', spellcheck: false, placeholder: nick, maxLength: NICK_MAX * 2 }), err = el('p.note', { role: 'alert', style: 'color:var(--bad)' });
  input.addEventListener('input', () => { err.textContent = ''; });
  const form = el('form', { style: 'display:grid;gap:12px', onsubmit: (e) => {
    e.preventDefault();
    const name = cleanNick(input.value) || nick;
    if (!validNick(name)) { err.textContent = t('nick.short'); input.focus(); return; }
    closeDialog(); if (name !== now) net.rename(name);
  } }, el('label', { htmlFor: 'roomNickIn', className: 'label' }, t('nick.room')), input, err, el('p.note', {}, t('nick.roomNote', { n: nick })), el('div.row', {}, el('button.primary', { type: 'submit' }, t('nick.save'))));
  openDialog('nick', [head(t('nick.room')), form]);
  input.focus(); input.select();
}
// the army one would like to lead: '' = any. In a room the host's page sees to it that there are no two alike.
const ARMY_KEY = 'borderdice.army';
let army = isArmy(store.get(ARMY_KEY)) ? store.get(ARMY_KEY) : '';
function askArmy(color, now, taken, then, any = true) { // taken: army -> who has it
  const one = (a) => { const who = taken.get(a), b = el('button.army', { type: 'button', disabled: !!who, 'aria-pressed': String(a === now), onclick: () => { closeDialog(); then(a); } }, mark({ color, army: a }, '?'), el('span', {}, t('army.' + (a || 'any')), who && el('small', {}, who))); return b; };
  openDialog('army', [head(t('army.title')), el('p.note', {}, t('army.note')), el('div.armies', {}, any && one(''), ARMY_KEYS.map(one))], { wide: true });
}
function setArmy(a) { army = a; store.set(ARMY_KEY, a || null); }
const armyBtn = (color, a, label, onclick) => el('button.armybtn', { type: 'button', title: `${t('army.title')}: ${t('army.' + (a || 'any'))}`, 'aria-label': `${label}, ${t('army.title')}: ${t('army.' + (a || 'any'))}`, onclick }, mark({ color, army: a }, '?'));
const withNick = (f) => (nick ? f() : askNick(f));
$('nickChip').onclick = () => askNick();

// --- screens ---------------------------------------------------------------------------------------
let screen = 'home', ready = false;
function show(name) {
  screen = name; if (name !== 'game') gloryEnd?.(false);
  for (const s of ['home', 'wait', 'game']) $(s).hidden = s !== name;
  document.body.className = document.body.className.replace(/\bat-\w+/, '') + ` at-${name}`;
  if (name === 'home') { net?.listen(true); renderResume(); if (ready) renderDaily(); requestAnimationFrame(drawPreview); mapBehind(); } else net?.listen(false);
  layout(); playMusic();
}
// --- music: during a game; the button, its little panel and the M key -------------------------------------------------
const music = createMusic(), sound = { on: true, vol: 40, ...store.get('borderdice.music') };
const NOTE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>';
function playMusic() { music.volume(sound.vol / 100); music.play(sound.on && screen === 'game'); }
function renderMusic() {
  const b = $('btnMusic'), name = t(sound.on ? 'mu.on' : 'mu.off', { n: sound.vol });
  b.innerHTML = `${NOTE}${sound.on ? '' : '<path d="M3 3l18 18"/>'}</svg>`; b.title = name; b.setAttribute('aria-label', name); b.classList.toggle('off', !sound.on);
  $('musicOn').checked = sound.on; $('musicVol').value = sound.vol; $('musicPct').textContent = `${sound.vol}%`;
}
const VERSION = '1.20.0';
let stateTimer = 0; // version and state of the sound, to understand problems on other people's devices
const musicState = () => { $('musicState').textContent = `${VERSION} · ${music.state.text}`; };
$('musicPop').addEventListener('toggle', (e) => { clearInterval(stateTimer); if (e.newState === 'open') { musicState(); stateTimer = setInterval(musicState, 300); } });
function setMusic(next) { Object.assign(sound, next); store.set('borderdice.music', sound); renderMusic(); playMusic(); }
$('musicOn').onchange = (e) => setMusic({ on: e.target.checked });
$('musicVol').oninput = (e) => setMusic({ vol: +e.target.value, on: true }); // moving the slider also turns it on
$('musicPop').addEventListener('beforetoggle', (e) => {
  if (e.newState !== 'open') return;
  const r = $('btnMusic').getBoundingClientRect(), s = $('musicPop').style, low = r.top > innerHeight / 2;
  s.right = `${Math.max(8, innerWidth - r.right)}px`; s.top = low ? 'auto' : `${r.bottom + 8}px`; s.bottom = low ? `${innerHeight - r.top + 8}px` : 'auto';
});
document.addEventListener('keydown', (e) => { if (gloryEnd && ['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); gloryEnd(true); } });
document.addEventListener('keydown', (e) => { if (screen === 'game' && e.key.toLowerCase() === 'm' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.('input:not([type=range],[type=checkbox]), textarea, select')) setMusic({ on: !sound.on }); });
const board = createBoard($('board'), { onPick: (id) => pick(id), onHover: tip });

// keep the map in the part of the screen that is free
function layout() {
  if (screen !== 'game') { board.insets({ left: 0, right: 0, top: 0, bottom: 0 }); return; }
  const bar = $('bar').offsetHeight || 120, narrow = innerWidth <= 820, mid = innerWidth <= 1080;
  document.documentElement.style.setProperty('--barh', bar + 'px');
  board.insets(narrow ? { left: 0, right: 0, top: $('strip').offsetHeight + 12, bottom: bar + 66 } : { left: mid ? 228 : 236, right: mid ? 20 : 226, top: 20, bottom: bar + 20 });
}
addEventListener('resize', layout);

// --- maps: random ones have a seed, real ones a name ---
const placeName = (o) => (getLang() === 'it' && o.it) || o.name || o.en;
const worldName = (seed) => { const w = worldOf(seed); return w && placeName(w); };
const mapText = (seed, size) => (worldOf(seed) ? t('seed.real', { n: worldName(seed), t: size }) : t('seed.is', { s: seed, t: size }));
const sizeText = (seed, size) => (worldOf(seed) ? `${worldName(seed)}: ${t('new.zonesOf', { t: size, c: worldOf(seed).zones.length })}` : t('new.sizeOf', { t: size, c: continentCount(size) }));

// --- new game form -----------------------------------------------------------------------------------
// what a room or a game is played for, and with which optional rules
const goalText = (c) => t(c.capitals ? 'new.capitals' : c.missions ? 'new.missions' : 'new.domination');
const extrasText = (c) => ['fog', 'blocked', 'centres', 'special', 'truces'].filter((k) => c[k]).map((k) => t('new.' + k)).concat(c.wait ? t('new.waitTag') : []);
// "45 min" or "10 rounds" and how it ends, for a room with a set length
const lengthText = (c) => (c.limit || c.rounds ? [c.limit ? t('new.min', { n: c.limit }) : t('day.rounds', { n: c.rounds }), t(c.ending === 'dice' ? 'new.endDice' : 'new.endRound')] : []);
const FORM_KEY = 'borderdice.form';
const form = { where: 'online', size: 42, world: '', seed: newSeed(), players: 3, goal: '1', setup: '0', clock: '120', absent: 'computer', limit: '0', ending: 'round', fog: false, blocked: false, centres: false, special: false, truces: false, style: 'classic', title: '', fill: true, public: true, seats: COLORS.map((_, i) => ({ kind: i ? 'computer' : 'human', level: 3, style: ['balanced', 'aggressive', 'cautious'][i % 3] })), ...store.get(FORM_KEY) };
form.seed = newSeed(); if (!worldOf(form.world)) form.world = ''; if (!STYLES.includes(form.style)) form.style = 'classic';
const formSeed = () => form.world || form.seed;
function drawPreview() { if (screen === 'home' && $('preview').clientWidth) drawMini($('preview'), generateMap(formSeed(), form.size, form.blocked), form.style); }
// the map in a style: each player picks their own before the game, and it stays until the end
const dressed = (map, style) => board.setMap(map, { style, names: style === 'classic' ? [] : seasOf(map).zones.map((z) => ({ text: placeName(z), x: z.x, y: z.y, room: z.room })), words: { secret: t('style.secret') } });
const NET_STYLE = 'borderdice.netstyle';
let previewTimer, behindTimer;
function mapBehind() { if (screen === 'home') { dressed(generateMap(formSeed(), form.size, form.blocked), form.style); board.zones(null); board.update(null); } } // the chosen map is also the background
function renderForm() {
  document.body.dataset.where = form.where;
  form.size = clampSize(form.size, form.players);
  document.body.dataset.map = form.world ? 'real' : 'random';
  $('world').replaceChildren(el('option', { value: '' }, t('new.random')), el('optgroup', { label: t('new.real') }, WORLD_KEYS.map((k) => el('option', { value: '@' + k }, sizeText('@' + k, worldOf('@' + k).names.length)))));
  $('world').value = form.world;
  renderStyles();
  if (document.activeElement !== $('seed')) $('seed').value = form.seed; // not under the fingers of who is typing
  $('size').min = minSize(form.players); $('size').max = SIZE_MAX; $('size').value = form.size;
  $('sizeOut').textContent = t('new.sizeOf', { t: form.size, c: continentCount(form.size) });
  $('sizeNote').textContent = minSize(form.players) > 18 ? t('new.minSize', { n: form.players, t: minSize(form.players) }) : '';
  $('presets').replaceChildren(...Object.entries(PRESETS).map(([k, n]) => el('button', { type: 'button', disabled: n < minSize(form.players), 'aria-pressed': String(form.size === n), onclick: () => setForm({ size: n }) }, t('size.' + k))));
  $('players').replaceChildren(...[2, 3, 4, 5, 6].map((n) => el('button', { type: 'button', 'aria-pressed': String(form.players === n), onclick: () => setForm({ players: n }) }, String(n))));
  for (const b of $('where').children) b.setAttribute('aria-pressed', String(b.dataset.v === form.where));
  const select = (opts, v, set, label) => { const s = el('select', { 'aria-label': label, onchange: () => { set(s.value); setForm({}); } }, opts.map(([x, n]) => el('option', { value: x }, n))); s.value = v; return s; };
  const wishes = form.seats.slice(0, form.players).map((s, i) => (i ? s.army : army) || ''), shown = wishes.map((a, i) => (isArmy(a) && wishes.indexOf(a) === i ? a : ''));
  const seatName = (i) => (form.seats[i].kind === 'human' && !i && nick ? nick : t('new.seat', { n: i + 1 }));
  $('seats').replaceChildren(...form.seats.slice(0, form.players).map((s, i) => {
    const label = t('new.seat', { n: i + 1 });
    return el('div.seat', {}, armyBtn(COLORS[i], shown[i], label, () => askArmy(COLORS[i], shown[i], new Map(shown.flatMap((a, j) => (a && j !== i ? [[a, seatName(j)]] : []))), (a) => { if (i) s.army = a; else setArmy(a); setForm({}); })), select([['human', i === 0 && nick ? nick : t('kind.human')], ['computer', t('kind.computer')]], s.kind, (v) => { s.kind = v; }, label),
      s.kind === 'computer' && select([1, 2, 3, 4, 5].map((n) => [n, t('level.' + n)]), s.level, (v) => { s.level = +v; }, label), s.kind === 'computer' && select(['balanced', 'aggressive', 'cautious'].map((n) => [n, t('style.' + n)]), s.style, (v) => { s.style = v; }, label));
  }));
  $('trucesField').hidden = form.players < 3;
  $('neutralNote').hidden = form.players !== 2;
  $('clock').replaceChildren(...[0, 60, 90, 120, 180].map((n) => el('option', { value: n }, n ? t('new.sec', { n }) : t('new.noClock'))));
  $('limit').replaceChildren(el('option', { value: '0' }, t('new.noLimit')), el('optgroup', { label: t('new.byRounds') }, ROUNDS.map((n) => el('option', { value: `r${n}` }, t('day.rounds', { n })))), el('optgroup', { label: t('new.byTime') }, LIMITS.filter(Boolean).map((n) => el('option', { value: n }, t('new.min', { n })))));
  for (const k of ['goal', 'setup', 'clock', 'absent', 'limit', 'ending']) $(k).value = form[k];
  $('endingField').hidden = $('limitNote').hidden = form.limit === '0';
  $('limitNote').textContent = t((form.limit[0] === 'r' ? 'new.r' : 'new.') + (form.ending === 'dice' ? 'diceNote' : 'roundNote'));
  for (const k of ['fog', 'blocked', 'centres', 'special', 'truces']) $(k).checked = form[k];
  if (document.activeElement !== $('title')) $('title').value = form.title;
  $('absentNote').textContent = t(form.absent === 'wait' ? 'new.waitNote' : 'new.subNote');
  $('fill').checked = form.fill; $('public').checked = form.public;
  $('go').textContent = t(form.where === 'online' ? 'new.host' : 'new.start');
  clearTimeout(previewTimer); previewTimer = setTimeout(drawPreview, 60);
  clearTimeout(behindTimer); behindTimer = setTimeout(mapBehind, 450);
}
function renderStyles() { for (const s of document.querySelectorAll('.styles')) { s.replaceChildren(...STYLES.map((k) => el('option', { value: k }, t('style.' + k)))); s.value = form.style; } }
function setForm(p) { Object.assign(form, p); const { seed, ...keep } = form; store.set(FORM_KEY, keep); renderForm(); }
$('size').oninput = (e) => setForm({ size: +e.target.value });
$('reroll').onclick = () => setForm({ seed: newSeed() });
$('seed').maxLength = SEED_MAX;
$('seed').oninput = (e) => { const seed = cleanSeed(e.target.value); if (seed && !e.isComposing) setForm(worldOf(seed) ? { world: seed } : { seed }); };
$('style').onchange = (e) => setForm({ style: e.target.value });
$('waitStyle').onchange = (e) => { setForm({ style: e.target.value }); if (room) renderWait(); };
$('world').onchange = (e) => setForm({ world: e.target.value });
$('seed').onchange = (e) => { if (form.world) return; const seed = cleanSeed(e.target.value) || newSeed(); setForm({ seed }); e.target.value = seed; }; // left empty: a random one
$('seed').onkeydown = (e) => { if (e.key === 'Enter') e.target.blur(); };
$('seedCopy').onclick = () => copyMap(form.seed, form.size);
$('title').oninput = (e) => { if (!e.isComposing) setForm({ title: cleanNick(e.target.value) }); };
$('where').onclick = (e) => { const b = e.target.closest('button'); if (b) setForm({ where: b.dataset.v }); };
for (const k of ['goal', 'setup', 'clock', 'absent', 'limit', 'ending']) $(k).onchange = (e) => setForm({ [k]: e.target.value });
for (const k of ['fill', 'public', 'fog', 'blocked', 'centres', 'special', 'truces']) $(k).onchange = (e) => setForm({ [k]: e.target.checked });
$('go').onclick = () => {
  const cfg = { seed: formSeed(), size: worldOf(form.world)?.names.length ?? form.size, missions: form.goal === '1', capitals: form.goal === '2', fog: form.fog, blocked: form.blocked, centres: form.centres, special: form.special, truces: form.truces && form.players > 2, autoSetup: form.setup === '1', ...(form.limit[0] === 'r' ? { limit: 0, rounds: +form.limit.slice(1) } : { limit: +form.limit, rounds: 0 }), ending: form.ending };
  if (form.where === 'online') { if (!net) return toast(t('net.unavailable')); withNick(() => { askNotify(); net.host({ ...cfg, title: form.title, max: form.players, clock: +form.clock, fill: form.fill, public: form.public, wait: form.absent === 'wait' }); }); return; }
  let n = 0;
  startLocal(cfg, form.seats.slice(0, form.players).map((s, i) => ({ ...s, army: i ? s.army : army, name: s.kind === 'human' ? (i === 0 && nick ? nick : t('new.seat', { n: i + 1 })) : `Computer ${++n}` })));
};
const tab = (v) => { $('home').dataset.tab = v; $('tabRooms').setAttribute('aria-selected', String(v === 'rooms')); $('tabNew').setAttribute('aria-selected', String(v === 'new')); drawPreview(); };
$('tabRooms').onclick = () => tab('rooms'); $('tabNew').onclick = () => tab('new');

// --- paused games: one file for each player, also kept in this browser (see pause.js) ---
const PAUSE_KEY = 'borderdice.pauses';
const pauses = () => store.get(PAUSE_KEY) || {};
function keepPause(f, yes = true) { const all = pauses(); if (yes) all[f.room] = f; else delete all[f.room]; store.set(PAUSE_KEY, Object.keys(all).length ? all : null); renderResume(); return pauses()[f.room]?.hash === f.hash; }
const pauseText = (f) => `${new Date(f.at).toLocaleDateString(getLang(), { day: 'numeric', month: 'long', year: 'numeric' })}, ${t('pan.round', { n: f.round })}: ${f.players.map((p) => p.name).join(', ')}`;
const pauseFile = (f) => new File([JSON.stringify(f, null, 1)], `borderdice-${f.room}-${f.kind === 'host' ? 'host' : f.players[f.seat].name.replace(/[^\p{L}\p{N}]+/gu, '-')}.json`, { type: 'application/json' });
function savePause(f) { const file = pauseFile(f), a = el('a', { href: URL.createObjectURL(file), download: file.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
function dropPause(f) { openDialog('drop', [head(t('ps.dropQ')), el('p', {}, t('ps.dropText')), el('div.row', {}, el('button.danger', { type: 'button', onclick: () => { keepPause(f, false); closeDialog(); } }, t('home.drop')), el('button', { type: 'button', onclick: () => savePause(f) }, t('ps.file')), el('button', { type: 'button', onclick: closeDialog }, t('ui.close')))]); }
function showPaused(f) {
  const kept = keepPause(f), file = pauseFile(f), can = !!navigator.canShare?.({ files: [file] });
  openDialog('paused', [head(t('ps.title')), el('p', {}, t(f.kind === 'host' ? 'ps.doneHost' : 'ps.doneGuest', { n: f.players[0].name })), el('p', {}, t(kept ? 'ps.kept' : 'ps.notKept')), el('p.note', {}, t('ps.hash'), ' ', el('code.hash', {}, f.hash)),
    el('div.row', {}, el('button.primary', { type: 'button', onclick: () => savePause(f) }, t('ps.file')), can && el('button', { type: 'button', onclick: () => navigator.share({ files: [file] }).catch(() => {}) }, t('day.share')), el('button', { type: 'button', onclick: closeDialog }, t('ui.close')))]);
}
function usePause(f) {
  if (!net) return toast(t('net.unavailable'));
  keepPause(f); askNotify();
  if (f.kind === 'host') return net.resume(f);
  room = null; $('waitTitle').textContent = t('wait.title', { c: f.room }); net.join(f.room, false, f); setUrl(f.room); show('wait'); renderWait();
}
$('pauseOpen').onclick = () => $('pauseIn').click();
$('pauseIn').onchange = async (e) => {
  const file = e.target.files[0]; if (!file) return;
  const text = file.size < 8e6 ? await file.text() : ''; e.target.value = '';
  if (!net) return toast(t('net.unavailable'));
  const f = await readPauseFile(text);
  if (f) usePause(f); else toast(t('ps.bad'), 6000);
};
// the question, and who has answered
function showPausing(p) {
  const names = (k) => room?.seats[k]?.name || '', host = p.you === 0, asked = p.need.includes(p.you) && !p.yes.includes(p.you), b = (key, f, cls = '') => el(`button${cls}`, { type: 'button', onclick: f }, t(key));
  openDialog('pause', [el('h2', {}, t(host ? 'ps.asking' : 'ps.asked', { n: names(0) })), el('p', {}, t('ps.explain')), el('ul.votes', {}, p.need.map((k) => el('li', {}, mark(G?.view?.players[k] || { color: COLORS[k] }), ' ', names(k), ' ', el('b', {}, t(p.yes.includes(k) ? 'ps.yes' : 'ps.waiting'))))),
    el('div.row', {}, asked && b('ps.accept', () => net.pauseOk(true), '.primary'), asked && b('ps.refuse', () => net.pauseOk(false)), host && b('ps.cancel', () => net.unpause()))], { modal: true });
}

const reopen = () => (net.saved()?.pass ? net.reopen() : withNick(() => net.reopen())); // a paused game has its names already
function renderResume() {
  const box = $('resume'), rows = [], local = store.get(LOCAL_KEY), room = net?.saved();
  if (room) rows.push(el('div', {}, el('button.primary', { type: 'button', onclick: reopen }, t('home.reopen', { c: roomName(room.cfg, room.code) })), el('button.quiet', { type: 'button', onclick: () => { net.forget(); renderResume(); } }, t('home.drop'))));
  for (const f of Object.values(pauses()).sort((a, b) => b.at - a.at)) if (f.room !== room?.code) rows.push(el('div.paused', {}, el('span', {}, el('b', {}, t('ps.title')), ' ', pauseText(f)), el('button.primary', { type: 'button', onclick: () => usePause(f) }, t('ps.back')), el('button', { type: 'button', onclick: () => savePause(f) }, t('ps.file')), el('button.quiet', { type: 'button', onclick: () => dropPause(f) }, t('home.drop'))));
  if (local?.state) rows.push(el('div', {}, el('button.primary', { type: 'button', onclick: resumeLocal }, t('home.continue')), el('button.quiet', { type: 'button', onclick: () => { store.set(LOCAL_KEY, null); renderResume(); } }, t('home.drop'))));
  box.replaceChildren(...rows); box.hidden = !rows.length;
}

// --- rooms list ----------------------------------------------------------------------------------------
// Cards are kept and updated in place: the list does not flicker and the focus stays where it is.
// a room is its code; the host may add a nickname, shown first
const roomName = (c, code) => (c?.title ? `“${c.title}” (${code})` : code);
let rooms = [], relays = 0, roomState = '';
const openedAt = Date.now(), cards = new Map();
const sizeClass = (n) => (n <= 32 ? 'small' : n <= 50 ? 'medium' : n <= 70 ? 'large' : 'huge');
const fold = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
// minimaps are drawn only for the cards in sight, one at a time, while the page is idle
const idle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 800 }) : (f) => setTimeout(f, 30);
const queue = []; let drawing = false;
function drawNext() { const c = queue.shift(); if (!c) { drawing = false; return; } if (c.isConnected && c.clientWidth) { try { drawMini(c, generateMap(c.dataset.seed, +c.dataset.size, c.dataset.blocked === 'true')); } catch {} } idle(drawNext); }
const seen = new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { seen.unobserve(e.target); queue.push(e.target); if (!drawing) { drawing = true; idle(drawNext); } } });
function roomCard(code) {
  const canvas = el('canvas', { 'aria-hidden': 'true' }), who = el('div.who'), by = el('div.meta'), pips = el('div.pips'), meta = el('div.meta'), btn = el('button', { type: 'button' });
  const li = el('li.room', {}, canvas, el('div', { style: 'min-width:0' }, who, by, pips, meta), btn);
  return { li, set(r) {
    const open = !r.live && r.n < r.max, map = `${r.seed}/${r.size}/${r.blocked}`;
    if (canvas.dataset.map !== map) { Object.assign(canvas.dataset, { map, seed: r.seed, size: r.size, blocked: r.blocked }); seen.observe(canvas); }
    li.classList.toggle('live', !open);
    who.textContent = r.title || r.name || code;
    by.textContent = r.title ? [r.name, code].filter(Boolean).join(' · ') : ''; by.hidden = !r.title;
    pips.replaceChildren(...Array.from({ length: r.max }, (_, i) => el(`i${i < r.n ? '.on' : ''}`)), el('span', {}, r.live ? t('rooms.live') : r.n < r.max ? t('rooms.seats', { n: r.n, m: r.max }) : t('rooms.full')));
    const min = Math.floor((Date.now() / 1000 - r.since) / 60);
    meta.textContent = [worldName(r.seed), t('rooms.terr', { n: r.size }), goalText(r), ...extrasText(r), ...lengthText(r), r.clock ? t('rooms.secs', { n: r.clock }) : t('rooms.noClock'), r.lang.toUpperCase(), min < 1 ? t('rooms.now') : t('rooms.min', { n: min })].filter(Boolean).join(' · ');
    btn.textContent = t(open ? 'rooms.join' : 'rooms.watch'); btn.className = open ? 'primary' : '';
    btn.setAttribute('aria-label', `${btn.textContent}: ${who.textContent}`);
    btn.onclick = () => enter(code, !open);
  } };
}
const isOpen = (r) => !r.live && r.n < r.max;
function renderRooms() {
  if (screen !== 'home') return;
  const q = fold($('roomSearch').value.trim()), size = $('roomSize').value;
  const hit = rooms.filter((r) => (!size || sizeClass(r.size) === size) && (!q || fold(`${r.title} ${r.name} ${r.code} ${worldName(r.seed) || ''}`).includes(q)));
  const counts = { '': hit.length, open: hit.filter(isOpen).length }; counts.live = hit.length - counts.open;
  for (const b of $('roomState').children) { b.setAttribute('aria-pressed', String(b.dataset.v === roomState)); b.querySelector('b').textContent = counts[b.dataset.v] || ''; }
  // rooms you can join first, the ones about to start on top; then games to watch
  const list = hit.filter((r) => !roomState || (roomState === 'open') === isOpen(r)).sort((a, b) => isOpen(b) - isOpen(a) || (isOpen(a) ? (a.max - a.n) - (b.max - b.n) : 0) || b.since - a.since || (a.code < b.code ? -1 : 1));
  const codes = new Set(list.map((r) => r.code));
  for (const [c, k] of cards) if (!codes.has(c)) { k.li.remove(); cards.delete(c); }
  list.forEach((r, i) => {
    if (!cards.has(r.code)) cards.set(r.code, roomCard(r.code));
    const k = cards.get(r.code); k.set(r);
    if ($('rooms').children[i] !== k.li) $('rooms').insertBefore(k.li, $('rooms').children[i] || null);
  });
  for (const g of $('rooms').querySelectorAll('.ghost')) g.remove();
  const waiting = !rooms.length && Date.now() - openedAt < 4000;
  if (waiting) $('rooms').append(el('li.ghost'), el('li.ghost'));
  $('roomsCount').textContent = rooms.length || '';
  $('relay').textContent = t(relays ? 'rooms.relays' : waiting ? 'rooms.connecting' : 'rooms.offline'); $('relay').classList.toggle('on', relays > 0);
  const msg = list.length || waiting ? [] : rooms.length ? [t('rooms.none'), el('button', { type: 'button', onclick: clearFilters }, t('rooms.clear'))] : [t('rooms.empty')];
  $('roomsMsg').replaceChildren(...msg);
  $('quick').disabled = !rooms.some(isOpen); $('quick').title = $('quick').disabled ? t('rooms.quickNone') : '';
}
function clearFilters() { $('roomSearch').value = ''; $('roomSize').value = ''; roomState = ''; renderRooms(); }
$('roomSearch').oninput = $('roomSize').onchange = renderRooms;
$('roomState').onclick = (e) => { const b = e.target.closest('button'); if (b) { roomState = b.dataset.v; renderRooms(); } };
setInterval(renderRooms, 15000); setTimeout(renderRooms, 4200);
$('quick').onclick = () => { const r = rooms.filter(isOpen).sort((a, b) => (a.max - a.n) - (b.max - b.n) || a.since - b.since)[0]; if (r) enter(r.code); };
const readCode = () => { const c = $('code').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (/^[A-Z2-9]{8}$/.test(c)) return c; toast(t('rooms.badCode')); return null; };
$('codeForm').onsubmit = (e) => { e.preventDefault(); const c = readCode(); if (c) enter(c); };
$('codeWatch').onclick = () => { const c = readCode(); if (c) enter(c, true); };
function enter(code, watch = false) {
  if (!net) return toast(t('net.unavailable'));
  const file = !watch && pauses()[code];
  if (file) return usePause(file);
  const go = () => { askNotify(); room = null; $('waitTitle').textContent = t('wait.title', { c: code }); net.join(code, watch); setUrl(code, watch); show('wait'); renderWait(); };
  if (watch) go(); else withNick(go);
}
function setUrl(code, watch) {
  const u = new URL(location.href); for (const k of ['room', 'watch', 'seed', 'size']) u.searchParams.delete(k);
  if (code) u.searchParams.set(watch ? 'watch' : 'room', code);
  history.replaceState(null, '', u);
}

// --- waiting room ------------------------------------------------------------------------------------------
let room = null;
const PUBLIC_URL = 'https://nicolorisitano82.github.io/borderdice/play/';
// links that open each network with the message ready
const socials = (text, url, E = encodeURIComponent) => ({ WhatsApp: `https://wa.me/?text=${E(text + ' ' + url)}`, Telegram: `https://t.me/share/url?url=${E(url)}&text=${E(text)}`, X: `https://x.com/intent/post?text=${E(text)}&url=${E(url)}`, Threads: `https://www.threads.net/intent/post?text=${E(text + ' ' + url)}`, Facebook: `https://www.facebook.com/sharer/sharer.php?u=${E(url)}` });
const pageUrl = () => (/^(127\.|\[::1\]|(tauri\.)?localhost)/.test(location.host) ? PUBLIC_URL : location.origin + location.pathname);
const inviteUrl = () => `${pageUrl()}?room=${net.code}`;
// a link that opens the new game form on this very map
// share the game itself: phones have their own sheet with every app, elsewhere a list of networks
function shareGame() {
  const url = pageUrl(), text = t('share.game', { g: GAME_NAME }), native = typeof navigator.share === 'function';
  const list = () => openDialog('share', [el('h2', {}, t('share.title')), el('p', {}, text), el('div.links', {},
    ...Object.entries(socials(text, url)).map(([name, href]) => el('a', { href, target: '_blank', rel: 'noopener noreferrer', onclick: closeDialog }, name)),
    el('button', { type: 'button', onclick: () => navigator.clipboard?.writeText(url).then(() => { closeDialog(); toast(t('wait.copied')); }, () => {}) }, t('wait.copy'))), el('button', { type: 'button', onclick: closeDialog }, t('ui.close'))]);
  if (native && matchMedia('(pointer: coarse)').matches) navigator.share({ title: GAME_NAME, text, url }).catch((e) => { if (e.name !== 'AbortError') list(); });
  else list();
}
$('shareGame').onclick = shareGame;
installButton($('install'), { t, el, head, openDialog, closeDialog, toast });
const copyMap = (seed, size) => navigator.clipboard?.writeText(`${pageUrl()}?${new URLSearchParams({ seed, size })}`).then(() => toast(t('seed.copied')), () => {});
const seedLine = (v) => el('p.seedline', {}, el('span', {}, mapText(v.seed, v.size)), el('button', { type: 'button', onclick: () => copyMap(v.seed, v.size) }, t('wait.copy')));
function renderWait() {
  const host = net.role === 'host';
  for (const id of ['waitBody', 'waitStyleField', 'invite']) $(id).hidden = !room;
  $('waitStart').hidden = !host; $('waitStart').textContent = t('wait.start'); $('waitNameField').hidden = true;
  if (!room) { $('waitNote').textContent = ''; $('waitStatus').textContent = t(pauses()[net.code]?.kind === 'player' ? 'ps.waitHost' : 'wait.connecting', { n: pauses()[net.code]?.players[0].name }); return; }
  const c = room.cfg, again = !!room.resume; // again: a paused game, with its own players and nobody else
  $('waitTitle').textContent = c.title || t('wait.title', { c: net.code });
  $('waitNameField').hidden = !host || again; if (document.activeElement !== $('waitName')) $('waitName').value = c.title;
  $('waitNote').textContent = (c.title ? t('wait.title', { c: net.code }) + '. ' : '') + t(again ? 'ps.room' : c.public ? 'wait.public' : 'wait.private');
  $('waitInfo').textContent = [sizeText(c.seed, c.size), goalText(c), ...extrasText(c), ...lengthText(c), c.clock ? t('rooms.secs', { n: c.clock }) : t('rooms.noClock')].join(' · ');
  $('waitSeed').textContent = worldOf(c.seed) ? '' : mapText(c.seed, c.size);
  $('waitReroll').hidden = again || !host || !!worldOf(c.seed);
  drawMini($('waitMap'), generateMap(c.seed, c.size, c.blocked), form.style);
  $('waitSeats').replaceChildren(...Array.from({ length: again ? room.seats.length : c.max }, (_, i) => {
    const s = room.seats[i];
    if (!s) return el('li.seat.free', {}, t(c.fill ? 'wait.fill' : 'wait.free'));
    const tags = [i === 0 && t('wait.hostTag'), i === room.you && t('wait.you'), !s.on && t(again ? 'ps.absent' : 'wait.off')].filter(Boolean).join(', ');
    return el('li.seat', {}, i === room.you && !again ? armyBtn(COLORS[i], s.army, s.name, () => askArmy(COLORS[i], s.army, new Map(room.seats.flatMap((x, j) => (x.army && j !== i ? [[x.army, x.name]] : []))), (a) => { setArmy(a); net.army(a); }, false)) : mark({ color: COLORS[i], army: s.army }), el('span.nm', {}, s.name, tags && el('small', {}, ` ${tags}`)), i === room.you && !again && el('button', { type: 'button', onclick: askRoomNick }, t('nick.edit')), host && !again && i > 0 && el('button', { type: 'button', 'aria-label': t('wait.kick', { n: s.name }), title: t('wait.kick', { n: s.name }), onclick: () => net.kick(i) }, '×'));
  }));
  const guests = room.seats.filter((s, i) => i && s.kind === 'human'), absent = again ? guests.filter((s) => !s.on).map((s) => s.name) : [];
  const enough = again ? (c.wait ? !absent.length : !guests.length || absent.length < guests.length) : room.seats.length > 1 || c.fill;
  if (again) $('waitStart').textContent = absent.length && enough ? t('ps.goWithout', { n: absent.join(', ') }) : t('ps.go');
  $('waitStart').disabled = !enough;
  $('waitStatus').textContent = [room.lost ? t('net.lost') : again && host ? (absent.length ? t(enough ? 'ps.someMissing' : c.wait ? 'ps.needAll' : 'ps.needOne', { n: absent.join(', ') }) : t('ps.allHere')) : host ? (enough ? '' : t('wait.need')) : room.you == null ? t('wait.watching') : t('wait.host', { n: room.seats[0].name }), room.watchers ? t('wait.watchers', { n: room.watchers }) : ''].filter(Boolean).join(' ');
  const url = inviteUrl(), text = t('share.msg', { g: GAME_NAME, t: c.size, c: roomName(c, net.code) });
  const to = socials(text, url);
  for (const a of document.querySelectorAll('[data-sh]')) Object.assign(a, { href: to[a.dataset.sh], target: '_blank', rel: 'noopener noreferrer' });
  $('shNative').hidden = typeof navigator.share !== 'function';
  $('shNative').onclick = () => navigator.share({ title: GAME_NAME, text, url }).catch(() => {});
  $('shCopy').onclick = () => navigator.clipboard?.writeText(url).then(() => toast(t('wait.copied')), () => {});
}
$('waitName').onchange = (e) => { net.configure({ title: e.target.value }); setForm({ title: cleanNick(e.target.value) }); };
$('waitName').onkeydown = (e) => { if (e.key === 'Enter') e.target.blur(); };
$('waitReroll').onclick = () => net.configure({ seed: newSeed() });
$('waitStart').onclick = () => net.start();
$('waitLeave').onclick = () => net.leave();

// --- the game ---------------------------------------------------------------------------------------------
// G: what is on screen. `act` sends an action to whoever owns the game (this page or the host).
let G = null; // { mode: 'local' | 'net', view, map, deadline, log, act }
let sel = {}, amount = 1, qty = 1, sent = false, sentTimer = null, showMission = true, picked = new Set(), contView = false;
const myTurn = () => G && !G.replay && G.view.me === G.view.turn && G.view.phase !== 'over' && G.view.me != null;
const nameOf = (i) => { const p = G.view.players[i]; return p.kind === 'neutral' ? t('p.neutral') : p.name; };
const terr = (i) => { const o = G.map.territories[i]; return o ? placeName(o) : ''; };
const seaName = (z) => { const o = arms.zonesOf(G.view)[z]; return o ? placeName(o) : ''; };
const foesOf = (i, v = G.view) => G.map.territories[i].adj.filter((o) => v.owner[o] !== v.turn);
const friendsOf = (i, v = G.view) => G.map.territories[i].adj.filter((o) => v.owner[o] === v.turn);

function begin(mode, act) { gloryEnd?.(false); G = { mode, act, view: null, map: null, deadline: 0, log: [], replay: null }; sel = {}; picked.clear(); qty = 1; showMission = true; document.body.classList.remove('replaying'); $('replay').hidden = true; closeDialog(); show('game'); }
function receive(view, ev = [], left = null) {
  const before = G.view, map = mapOf(view);
  const mine = (v) => v && v.me != null && v.turn === v.me && v.phase !== 'over';
  G.view = view; G.deadline = left == null ? 0 : Date.now() + left; G.end = view.limit ? Date.now() + Math.max(0, view.limit * 60000 - (view.played || 0)) : 0; sent = false; clearTimeout(sentTimer);
  if (G.map !== map) { G.map = map; dressed(map, G.style); }
  board.zones(view.arms ? seasOf(map) : null);
  if (view.phase !== 'reinforce' || view.turn !== view.me) building = buying = false;
  if (typeof buying === 'string' && !arms.placesFor(view, view.me, buying).length) buying = false;
  if (!before || before.turn !== view.turn || before.phase !== view.phase || before.turns !== view.turns) sel = {};
  if (view.pending) { sel = {}; amount = view.pending.max; }
  else if (sel.zone != null) sel = view.arms && arms.fleetOf(view, view.turn, sel.zone).some(Boolean) ? { zone: sel.zone } : {};
  else if (sel.fly != null) { if (!arms.canFly(view, view.turn, sel.fly)) sel = {}; }
  else if (sel.from != null && (view.owner[sel.from] !== view.turn || view.armies[sel.from] < 2)) sel = {};
  else if (sel.to != null && view.phase === 'attack' && view.owner[sel.to] === view.turn) sel = {};
  for (const c of picked) if (!view.players[view.me]?.cards?.includes(c)) picked.delete(c);
  for (const e of ev) onEvent(e, view);
  music.mood(view.phase === 'attack' ? 1 : view.phase === 'over' ? 0 : 0.35);
  if (mine(view) && !mine(before)) { say(t('n.turn')); notify(t('n.turn'), 'turn'); }
  render();
  if (view.phase === 'over' && before?.phase !== 'over') { if (before) setTimeout(glory, 1400, G); else showResult(); }
}
const okSeat = (n) => Number.isInteger(n) && n >= 0 && n < G.view.players.length, okTerr = (n) => Number.isInteger(n) && n >= 0 && n < G.map.size;
function onEvent(e, v) {
  if (!['start', 'time', 'tie'].includes(e.k) && !okSeat(e.p)) return;
  for (const k of ['t', 'from', 'to']) if (k in e && !okTerr(e[k])) return;
  for (const k of ['z', 'y']) if (k in e && (!v.arms || !Number.isInteger(e[k]) || !arms.zonesOf(v)[e[k]])) return;
  if (e.k === 'buy' && !arms.KINDS.includes(e.what)) return;
  const color = v.players[e.p]?.color, x = (o = {}) => ({ p: e.p == null ? '' : nameOf(e.p), n: e.n, d: Array.isArray(e.d) ? e.d.slice(0, 2).join(' + ') : '', a: terr(e.from ?? e.t), b: terr(e.to), x: e.la, y: e.ld, m: e.m, ...(e.z != null && { z: seaName(e.z), ...(e.y != null && { y: seaName(e.y) }) }), ...(e.k === 'buy' && { u: t('u.1' + e.what) }), q: okSeat(e.q) ? nameOf(e.q) : '', ...o });
  const key = { turn: 'log.turn', place: 'log.place', trade: 'log.trade', card: 'log.card', move: e.z != null ? 'log.ferry' : 'log.move', buy: e.z != null ? 'log.buySea' : 'log.buyLand', strike: e.z != null ? (e.n ? 'log.strikeSea' : 'log.strikeNone') : 'log.strike', sail: 'log.sail', naval: e.taken ? 'log.navalWon' : e.ld === (Array.isArray(e.d) ? e.d[0] + e.d[1] : -1) ? 'log.navalEven' : 'log.navalLost', ambush: 'log.ambush', out: 'log.out', win: 'log.win', gaveUp: 'log.gaveUp', build: 'log.build', took: 'log.took', offer: 'log.offer', refuse: 'log.refuse', truce: 'log.truce', truceEnd: 'log.truceEnd', betray: 'log.betray', start: 'log.start', time: v.ending === 'dice' ? 'log.timeDice' : 'log.time', tie: 'log.tie', noClose: 'log.noClose', close: e.ok ? 'log.closed' : 'log.close' }[e.k] || (e.k === 'battle' ? (e.z != null ? (e.taken ? 'log.landed' : 'log.landFail') : e.taken ? 'log.taken' : 'log.battle') : null);
  if (e.k === 'out') { e = { ...e, p: e.by, q: e.p }; if (!okSeat(e.p)) return; }
  if (key) { G.log.push({ text: t(key, x({ p: e.p == null ? '' : nameOf(e.p), q: okSeat(e.q) ? nameOf(e.q) : '' })), turn: e.k === 'turn' }); if (G.log.length > 400) G.log.shift(); if (e.k !== 'place') say(G.log.at(-1).text); }
  const count = (n) => (Number.isInteger(n) && n > 0 ? n : 1);
  if (e.k === 'place') board.place(e.t, count(e.n), color, v.phase === 'setup' ? 260 : 340);
  if (e.k === 'move' || e.k === 'occupy') board.move(e.from, e.to, count(e.n), color);
  if (e.k === 'battle') { board.battle({ from: e.from, to: e.to, la: +e.la || 0, ld: +e.ld || 0, taken: !!e.taken, men: Array.isArray(e.a) ? e.a.length : 1 }, color, v.players[e.q]?.color); showDice(e); }
  if (e.k === 'build') board.raise(e.t, color);
  if (e.k === 'buy') { if (e.t != null) board.raise(e.t, color); else board.splash(e.z, 0); }
  if (e.k === 'strike') { board.fly(e.from, e.to != null ? { t: e.to } : { z: e.z }, +e.n || 0, !!e.down); if (e.down) G.log.push({ text: t('log.down', x()) }); if (e.p === v.me || e.q === v.me) toast(G.log.at(-1).text); }
  if (e.k === 'card' && e.p === v.me) { const hand = v.players[v.me].cards, c = hand?.at(-1); if (c != null) toast(t('card.got', { c: t('card.' + symbolOf(c, v.size)) + (c < v.size ? `, ${terr(c)}` : ''), n: hand.length }), 5500); }
  if (e.k === 'sail') board.sail(e.z, e.y, e.n ? 'ship' : 'sub', G.view.players[e.p].color);
  if (e.k === 'naval' || e.k === 'ambush') { board.splash(e.z, e.k === 'naval' ? (+e.la || 0) + (+e.ld || 0) : +e.n || 0); toast(G.log.at(-1).text, 4500); }
  if (e.k === 'close') showClosing(e);
  if (e.k === 'time' || e.k === 'tie') toast(G.log.at(-1).text);
  if (['truce', 'truceEnd', 'betray'].includes(e.k) || (e.k === 'refuse' && e.q === v.me)) toast(G.log.at(-1).text, 5000);
  if (e.k === 'offer' && e.q === v.me) notify(G.log.at(-1).text, 'truce');
  if (e.k === 'trade' && e.p !== v.me) toast(t('log.trade', x()));
  if (e.k === 'out') toast(t('log.out', x({ p: nameOf(e.p), q: nameOf(e.q) })));
}
let sayTimer, sayBuf = [];
function say(text) { sayBuf.push(text); clearTimeout(sayTimer); sayTimer = setTimeout(() => { $('live').textContent = sayBuf.slice(-4).join('. '); sayBuf = []; }, 250); }

const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
let diceTimer;
// two dice at the end of a turn: do they close the game?
function showClosing(e) {
  $('dice').replaceChildren(el('div.side', {}, el('span.nm', {}, nameOf(e.p)), el('div.d', {}, (Array.isArray(e.d) ? e.d : []).slice(0, 2).map((n) => el('span.die', { style: 'background:#fff' }, (PIPS[n] || []).map((p) => el('i', { style: `background:#10252b;grid-area:${Math.ceil(p / 3)}/${((p - 1) % 3) + 1}` })))))), el('div.mid', {}, t(e.ok ? 'dice.closed' : 'dice.open', { n: e.n })));
  $('dice').classList.add('show'); clearTimeout(diceTimer); diceTimer = setTimeout(() => $('dice').classList.remove('show'), 2600);
}
function showDice(e) {
  const side = (seat, dice, lost) => { const color = G.view.players[seat]?.color || 'neutral', ink = ['white', 'yellow'].includes(color) ? '#10252b' : '#fff';
    return el('div.side', {}, el('span.nm', {}, mark(G.view.players[seat] || { color }), nameOf(seat)), el('div.d', {}, (Array.isArray(dice) ? dice : []).slice(0, 3).map((n) => el('span.die', { style: `background:${PLAYER_COLORS[color]}` }, (PIPS[n] || []).map((p) => el('i', { style: `background:${ink};grid-area:${Math.ceil(p / 3)}/${((p - 1) % 3) + 1}` }))))), el('span.loss', {}, lost ? t('dice.loss', { n: lost }) : '\u00a0')); };
  if (!okSeat(e.q)) return;
  $('dice').replaceChildren(side(e.p, e.a, e.la), el('div.mid', {}, [e.taken && t('dice.taken', { b: terr(e.to) }), e.rolls > 1 && t('dice.rolls', { n: e.rolls })].filter(Boolean).join(' · ')), side(e.q, e.d, e.ld));
  $('dice').classList.add('show'); clearTimeout(diceTimer); diceTimer = setTimeout(() => $('dice').classList.remove('show'), 2600);
}

function act(a) {
  if (!myTurn() || sent) return;
  sent = true; clearTimeout(sentTimer); sentTimer = setTimeout(() => { sent = false; render(); }, 4000); // online: wait for the host's answer
  G.act(a);
}
// a territory was touched (on the map or in the list)
function pick(i) {
  if (screen !== 'game' || !myTurn() || G.view.pending) return;
  const v = G.view;
  if (i <= -2) return pickSea(-2 - i);
  if (i < 0) { if (v.phase === 'attack' || v.phase === 'fortify') { sel = {}; render(); } return; }
  if (G.map.territories[i].blocked) return toast(t('err.blocked'));
  const mine = v.owner[i] === v.me;
  if (v.phase === 'setup' || v.phase === 'reinforce') {
    if (!mine) return toast(t('err.notYours'));
    if (v.phase === 'reinforce' && v.players[v.me].cards.length >= HAND_LIMIT) return toast(t('err.mustTrade'));
    if (building) { if (!canBuild(v, v.me, i)) return toast(t('err.build')); building = false; return act({ type: 'build', t: i }); }
    if (typeof buying === 'string') { if (arms.isNaval(buying)) return toast(t('err.port')); if (!arms.canBuy(v, v.me, buying, i)) return toast(t('err.oneUnit')); const what = buying; buying = false; return act({ type: 'buy', what, t: i }); }
    const room = roomFor(v, i);
    if (!room) return toast(t('err.centre'));
    return act({ type: 'place', t: i, n: Math.min(room, qty || room) });
  }
  if (v.phase === 'attack' && sel.fly != null) {
    if (mine) sel = {};
    else { const from = sel.fly; if (!arms.inRange(v, v.me, from).lands.includes(i)) return toast(t(barred(v, v.me, i) ? (isSafe(v, i) ? 'err.safe' : 'err.truce') : 'err.range')); return act({ type: 'strike', from, to: i }); }
  }
  if (v.phase === 'attack' && sel.zone != null) { // ships: an enemy coast to land on, or another port to leave from
    const z = sel.zone, ports = arms.portsOf(v, v.me, z).sort((a, b) => v.armies[b] - v.armies[a]);
    if (arms.landings(v, v.me, z).includes(i)) { const port = sel.port ?? ports[0]; sel = { zone: z, port, to: i }; amount = Math.min(v.armies[port] - 1, arms.carriers(v, v.me, z) * arms.HOLD); return render(); }
    if (mine && sel.to != null && ports.includes(i)) { sel = { ...sel, port: i }; return render(); }
    sel = {};
  }
  if (v.phase === 'attack') {
    if (mine) { if (v.armies[i] < 2 && arms.canFly(v, v.me, i)) sel = { fly: i }; else if (v.armies[i] < 2) toast(t('err.oneArmy')); else sel = sel.from === i ? {} : { from: i }; }
    else if (isSafe(v, i)) toast(t('err.safe'));
    else if (barred(v, v.me, i)) toast(t('err.truce'));
    else if (sel.from == null) { // an enemy first: attack from the strongest neighbour
      const best = G.map.territories[i].adj.filter((o) => v.owner[o] === v.me && v.armies[o] > 1).sort((a, b) => v.armies[b] - v.armies[a])[0];
      if (best != null) sel = { from: best, to: i }; else toast(t('err.notNear'));
    } else if (!G.map.territories[sel.from].adj.includes(i)) toast(t('err.notNear'));
    else if (sel.to === i) return act({ type: 'attack', from: sel.from, to: i });
    else sel = { from: sel.from, to: i };
  } else {
    if (!mine) return toast(t('err.notYours'));
    if (sel.from != null && sel.from !== i && movesOf(sel.from).includes(i)) { sel = { from: sel.from, to: i }; amount = mostTo(sel.from, i); }
    else if (v.armies[i] < 2) toast(t('err.oneArmy'));
    else sel = sel.from === i ? {} : { from: i };
  }
  render();
}
// where armies can move at the end of a turn: next door, or across a sea with ships of yours
const movesOf = (i, v = G.view) => [...new Set([...friendsOf(i, v), ...arms.ferries(v, v.turn, i).keys()])];
const mostTo = (from, to, v = G.view) => Math.min(v.armies[from] - 1, G.map.territories[from].adj.includes(to) ? Infinity : arms.ferries(v, v.turn, from).get(to)?.n || 0);
// a sea zone was touched
function pickSea(z) {
  const v = G.view; if (!v.arms || !arms.zonesOf(v)[z]) return;
  if (v.phase === 'reinforce' && typeof buying === 'string') {
    if (!arms.isNaval(buying)) return toast(t('err.oneUnit'));
    if (v.players[v.me].cards.length >= HAND_LIMIT) return toast(t('err.mustTrade'));
    if (!arms.canBuy(v, v.me, buying, z)) return toast(t('err.port'));
    const what = buying; if (v.pool - arms.COST[what] < arms.COST[what]) buying = false; return act({ type: 'buy', what, z });
  }
  if (v.phase === 'attack') {
    if (sel.fly != null) { if (!arms.inRange(v, v.me, sel.fly).zones.includes(z)) return toast(t('err.range')); return act({ type: 'strike', from: sel.fly, z }); }
    if (sel.zone != null && sel.zone !== z && arms.zonesOf(v)[sel.zone].adj.includes(z) && arms.canSail(v, v.me, sel.zone).some(Boolean)) {
      if (!arms.roomIn(v, v.me, z)) return toast(t('err.fleet'));
      sel = { zone: sel.zone, sail: z }; return render();
    }
    if (arms.fleetOf(v, v.me, z).some(Boolean)) { sel = sel.zone === z && sel.to == null && sel.sail == null ? {} : { zone: z }; return render(); }
  }
  toast(`${seaName(z)}: ${fleetsText(v, z)}`); // just a look
}
const fleetText = ([a, b]) => [a && t('sea.ships', { n: a }), b && t('sea.subs', { n: b })].filter(Boolean).join(', ');
const fleetsText = (v, z) => v.players.flatMap((_, p) => (arms.fleetOf(v, p, z).some(Boolean) ? [`${nameOf(p)} ${fleetText(arms.fleetOf(v, p, z))}`] : [])).join(' · ') || t('sea.empty');
// with the fog, armies you cannot see are a question mark
const armiesAt = (v, i) => (v.hidden?.includes(i) ? '?' : String(v.armies[i]));
const armiesText = (v, seat) => { const n = armiesOf(v, seat); return v.hidden?.some((t) => v.owner[t] === seat) ? (n ? `${n}+` : '?') : String(n); };
const signsOf = (v, i) => [...(v.capitals?.includes(i) ? [t('tip.capital', { n: nameOf(v.capitals.indexOf(i)) })] : []), ...(v.centres?.includes(i) ? [t('tip.centre')] : []), ...['tank', 'plane'].filter((k) => v.arms?.[k][i]).map((k) => t('u.' + k))];
let buying = false; // the special forces: true while choosing, then the kind to place
let building = false; // the next touch builds a production centre
function tip(i, e) {
  const box = $('tip');
  if (i === -1 || screen !== 'game' || !e || (i < 0 && !G.view.arms)) { box.hidden = true; return; }
  const v = G.replay ? G.replay.view : G.view;
  if (i < 0) { box.replaceChildren(el('b', {}, seaName(-2 - i)), v.arms ? fleetsText(v, -2 - i) : ''); box.hidden = false; box.style.left = Math.min(innerWidth - 250, e.clientX + 16) + 'px'; box.style.top = Math.min(innerHeight - 80, e.clientY + 16) + 'px'; return; }
  const T = G.map.territories[i], c = G.map.continents[T.continent];
  box.replaceChildren(el('b', {}, placeName(T)), T.blocked ? t('tip.blocked') : `${nameOf(v.owner[i])} · ${armiesAt(v, i)}`, el('br'), `${placeName(c)} (+${c.bonus})`, ...signsOf(v, i).flatMap((x) => [el('br'), x]), ...(v.limit || v.rounds ? [el('br'), t('pt.worth', { n: pointsIn(v, i) })] : []));
  box.hidden = false;
  box.style.left = Math.min(innerWidth - 250, e.clientX + 16) + 'px'; box.style.top = Math.min(innerHeight - 80, e.clientY + 16) + 'px';
}

function drawBoard() {
  const v = G.replay ? G.replay.view : G.view, on = myTurn();
  let targets = null, ui = {};
  if (on) {
    if (v.pending) ui = { from: v.pending.from, to: v.pending.to };
    else if (typeof buying === 'string') { const at = new Set(arms.placesFor(v, v.me, buying)); ui = arms.isNaval(buying) ? { zones: at, targets: new Set() } : { targets: at }; }
    else if (sel.fly != null) { const r = arms.inRange(v, v.me, sel.fly); ui = { from: sel.fly, targets: new Set(r.lands), zones: new Set(r.zones) }; }
    else if (sel.zone != null) { const go = arms.canSail(v, v.me, sel.zone).some(Boolean) && sel.to == null; ui = { zone: sel.zone, from: sel.port, to: sel.to, zones: new Set(sel.sail != null ? [sel.sail] : go ? arms.zonesOf(v)[sel.zone].adj.filter((z) => arms.roomIn(v, v.me, z) > 0) : []), targets: new Set(sel.sail != null ? [] : sel.to != null ? arms.portsOf(v, v.me, sel.zone) : arms.landings(v, v.me, sel.zone)) }; }
    else if (v.phase === 'attack' && sel.from != null) targets = new Set(foesOf(sel.from).filter((o) => !barred(v, v.me, o)));
    else if (v.phase === 'fortify' && sel.from != null) targets = new Set(movesOf(sel.from));
    else if (v.phase === 'setup' || v.phase === 'reinforce') targets = new Set(v.owner.flatMap((o, i) => (o === v.me && (building ? canBuild(v, v.me, i) : roomFor(v, i) > 0) ? [i] : [])));
    else targets = new Set(v.owner.flatMap((o, i) => (o === v.me && v.armies[i] > 1 && (v.phase === 'fortify' ? movesOf(i) : foesOf(i)).length) || (o === v.me && v.phase === 'attack' && arms.canFly(v, v.me, i)) ? [i] : []));
    if (targets) ui = { ...sel, targets, ...(v.arms && v.phase === 'attack' && sel.from == null && { zones: new Set(arms.zonesOf(v).flatMap((z) => (arms.fleetOf(v, v.me, z.id).some(Boolean) ? [z.id] : []))) }) };
  }
  if (shownCont != null) ui = { targets: new Set(G.map.continents[shownCont]?.territories) };
  board.update(v, ui);
}
function render() {
  if (!G?.view) return;
  const v = G.replay ? G.replay.view : G.view;
  drawBoard();
  renderStrip(v); renderLegend(v); renderSecret(); renderBar(); renderTruces();
  layout();
}
// "12 terr.", and only "12t" on phones
const unit = (key, n) => { const w = t(key).toLowerCase(); return el('span.unit', { 'data-s': w[0] }, el('span', {}, ` ${w.slice(0, n)}${w.length > n ? '.' : ''}`)); };
function renderStrip(v) {
  $('strip').replaceChildren(...v.players.map((p, i) => {
    const off = G.mode === 'net' && room?.seats[i] && !room.seats[i].on;
    const note = !p.alive ? t('p.out') : p.gaveUp ? t('p.auto') : off ? t('p.away') : i === v.me && G.mode === 'net' ? t('wait.you') : '';
    return el(`li.pl${v.turn === i && v.phase !== 'over' ? '.turn' : ''}${p.alive ? '' : '.out'}`, { 'aria-current': v.turn === i ? 'true' : null }, mark(p), el('span.nm', { title: nameOf(i) + (note ? ` (${note})` : '') }, nameOf(i), note && el('small', {}, ` ${note}`)), el('span.time', { id: v.turn === i ? 'time' : null }),
      el('span.nums', {}, el('span', { title: t('p.terr') }, el('b', {}, String(countOf(v, i))), unit('p.terr', 4)), el('span', { title: t('p.armies') }, el('b', {}, armiesText(v, i)), unit('p.armies', 3)), p.kind !== 'neutral' && el('span', { title: t('p.cards') }, el('b', {}, String(p.hand ?? 0)), unit('p.cards', 9)), (v.limit || v.rounds) > 0 && p.kind !== 'neutral' && el('span', { title: t('p.points') }, el('b', {}, String(pointsOf(v, i))), unit('p.points', 3))), pactText(v, i) && el('span.pact', { title: pactText(v, i) }, pactText(v, i, innerWidth <= 640)));
  }), ...((v.limit || v.rounds) && v.phase !== 'over' && !G.replay ? [el('li', { id: 'gameTime' })] : []));
  tickClock();
}
// --- truces: offers can be made and answered at any moment ---
const friendOf = (v, i) => { const x = truceOf(v, i); return x ? (x.a === i ? x.b : x.a) : null; };
const pactText = (v, i, short = false) => (!G.replay && v.truces && friendOf(v, i) != null ? t(short ? 'tr.short' : 'tr.with', { q: nameOf(friendOf(v, i)), n: truceOf(v, i).until }) : '');
let truceFor = 2; // rounds
const answerBtns = (from) => [el('button.primary', { type: 'button', onclick: () => G.deal({ type: 'answer', to: from, yes: true }) }, t('tr.yes')), el('button', { type: 'button', onclick: () => G.deal({ type: 'answer', to: from, yes: false }) }, t('tr.no'))];
function renderTruces() {
  const v = G.view, on = !!v.truces && !G.replay && v.phase !== 'over', offers = on && v.me != null ? v.offers.filter((o) => o.b === v.me) : [];
  $('btnTruces').hidden = !on; $('btnTruces').textContent = t('tr.title') + (offers.length ? ` (${offers.length})` : '');
  const o = offers[0], key = o && dlgKind !== 'truces' ? `${o.a}/${o.n}/${getLang()}` : '';
  if ($('offer').dataset.key !== key) { // kept while it does not change: the buttons do not lose the focus
    $('offer').dataset.key = key; $('offer').hidden = !key;
    $('offer').replaceChildren(...(key ? [el('p', { id: 'offerText' }, mark(v.players[o.a]), ' ', t('tr.asks', { p: nameOf(o.a), n: v.round + o.n })), el('div.row', {}, answerBtns(o.a))] : []));
  }
  if (dlgKind === 'truces') { if (on) $('truceBody')?.replaceChildren(...truceNodes()); else closeDialog(); }
}
function truceNodes() {
  const v = G.view, me = v.me, playing = me != null && v.players[me].alive, others = v.players.flatMap((p, i) => (p.alive && p.kind !== 'neutral' && i !== me ? [i] : []));
  const row = (i) => {
    const mine = v.offers.find((o) => o.a === me && o.b === i), theirs = v.offers.find((o) => o.a === i && o.b === me), bar = playing && truceBar(v, me, i);
    const side = !playing ? [] : allied(v, me, i) ? [el('button.danger', { type: 'button', disabled: !canBreak(v, me) || v.players[me].cards.length >= HAND_LIMIT, onclick: () => { act({ type: 'break' }); } }, t('tr.break', { n: breakCost(v, me) }))]
      : theirs ? answerBtns(i) : mine ? [el('span.note', {}, t('tr.waiting')), el('button', { type: 'button', onclick: () => G.deal({ type: 'withdraw', to: i }) }, t('tr.withdraw'))]
      : bar ? [el('span.note', {}, t(bar))] : [el('button.primary', { type: 'button', onclick: () => G.deal({ type: 'offer', to: i, n: truceFor }) }, t('tr.offer'))];
    return el('li', {}, mark(v.players[i]), el('div', {}, el('b', {}, nameOf(i)), el('small', {}, theirs ? t('tr.asks', { p: nameOf(i), n: v.round + theirs.n }) : pactText(v, i) || (v.shame[i] >= v.round ? t('tr.shame', { n: v.shame[i] }) : t('tr.free')))), el('div.row', {}, side));
  };
  return [playing && !truceOf(v, me) && el('div.field', {}, el('span.label', {}, t('tr.length')), el('div.seg', { role: 'group', 'aria-label': t('tr.length') }, TRUCE_ROUNDS.map((n) => el('button', { type: 'button', 'aria-pressed': String(truceFor === n), onclick: () => { truceFor = n; renderTruces(); } }, t('tr.until', { n: v.round + n }))))),
    el('ul.truces', {}, others.map(row)), el('p.note', {}, t('tr.rules', { n: SHAME_ROUNDS }))].filter(Boolean);
}
function tickGame() {
  const e = $('gameTime'), v = G?.view; if (!e || !v) return;
  const total = closingTotal(v), left = Math.max(0, Math.ceil((G.end - Date.now()) / 1000));
  const text = v.only ? 'pt.extra' : v.rounds && v.round < v.rounds ? 'pt.rounds' : total ? 'pt.closing' : v.endRound && v.round >= v.endRound && v.ending === 'round' ? 'pt.last' : v.endRound && v.round === v.endRound ? 'pt.lastDice' : v.endRound ? (v.round > v.endRound ? 'pt.lastDice' : 'pt.beforeLast') : left ? 'pt.left' : v.ending === 'dice' ? 'pt.beforeLast' : 'pt.last';
  if (G.mode === 'local' && table?.paused && text === 'pt.left' && e.textContent) return;
  e.classList.toggle('last', text !== 'pt.left');
  e.replaceChildren(el('b', {}, t(text, { n: text === 'pt.rounds' ? v.round : total, m: v.rounds, t: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` })));
}
const awaited = () => G?.mode === 'net' && !!room?.cfg.wait && room.seats[G.view.turn]?.kind === 'human' && !room.seats[G.view.turn].on; // the turn of somebody who is not connected, in a room that waits
function tickClock() {
  tickGame();
  const e = $('time'); if (!e || !G) return;
  if (!G.deadline || G.replay || awaited()) { e.textContent = ''; return; }
  const s = Math.max(0, Math.ceil((G.deadline - Date.now()) / 1000));
  e.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; e.classList.toggle('low', s <= 15);
}
setInterval(tickClock, 500);
function contRows(v) {
  return G.map.continents.map((c, i) => {
    const who = v.players.findIndex((_, s) => holdsContinent(v, s, c)), n = v.me == null ? null : c.territories.filter((x) => v.owner[x] === v.me).length;
    return el(`div.cont${who >= 0 ? '.held' : ''}`, { title: who >= 0 ? nameOf(who) : '', 'data-c': i }, el('i', { style: `background:${CONTINENT_COLORS[i % CONTINENT_COLORS.length]}` }), el('span', {}, placeName(c), who >= 0 && mark(v.players[who])), el('span', {}, n == null ? String(c.territories.length) : `${n}/${c.territories.length}`), el('b', {}, `+${c.bonus}`));
  });
}
const renderLegend = (v) => $('legend').replaceChildren(...contRows(v));
// pointing at a continent in the legend shows it on the map
let shownCont = null;
const showCont = (c) => { if (c === shownCont || !G?.view) return; shownCont = c; drawBoard(); };
$('legend').addEventListener('pointerover', (e) => { const r = e.target.closest('.cont'); showCont(r ? +r.dataset.c : null); });
$('legend').addEventListener('pointerleave', () => showCont(null));

// --- mission and cards
const ICONS = { infantry: '<circle cx="12" cy="5" r="3"/><path d="M7 21v-9a5 5 0 0 1 10 0v9h-3v-5h-4v5z"/>', cavalry: '<path d="M6 21c0-5 2-6 4-8l-4 1-2-3 7-6V2l3 2c5 1 6 6 5 17z"/>', artillery: '<path d="M3 13 17 5l2 4-9 5z"/><circle cx="9" cy="16" r="5"/>', joker: '<path d="m12 2 3 7 7 .6-5.300 4.700L18.400 22 12 17.800 5.600 22l1.700-7.700L2 9.600 9 9z"/>' };
function cardFace(c, v, clickable) {
  const sy = symbolOf(c, v.size), own = c < v.size && v.owner[c] === v.me, svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'currentColor'); svg.setAttribute('aria-hidden', 'true'); svg.innerHTML = ICONS[sy];
  return el(`button.tc${own ? '.own' : ''}${picked.has(c) ? '.on' : ''}`, { type: 'button', disabled: !clickable, 'aria-pressed': String(picked.has(c)), onclick: () => { if (picked.has(c)) picked.delete(c); else if (picked.size < 3) picked.add(c); render(); } }, svg, el('b', {}, t('card.' + sy)), c < v.size ? terr(c) : '');
}
function missionText(m, v) {
  const conts = (ids) => ids.map((c) => G.map.continents[c] && placeName(G.map.continents[c])).join(t('m.and'));
  const plain = (x) => (x.k === 'land' || x.k === 'land2' ? t('m.' + x.k, { n: x.n }) : x.k === 'cont' ? t('m.cont', { c: conts(x.c) }) + (x.any ? t('m.any') : '') : x.k === 'capitals' ? t('m.capitals') : x.k === 'kill' ? t('m.kill', { n: nameOf(x.p) }) : t('m.all'));
  return { now: (seat) => { const a = activeMission(v, seat, m); return a === m || a.k === m.k ? plain(m) : t('m.killNow', { t: plain(a), n: nameOf(m.p) }); }, plain: plain(m) };
}
const canTrade = (v) => myTurn() && v.phase === 'reinforce' && (v.traded !== v.turns || v.players[v.me].cards.length >= HAND_LIMIT);
function secretNodes() {
  const v = G.view, me = v.me != null && v.players[v.me];
  if (!me || !me.cards) return [];
  const { have, need } = missionProgress(v, v.me, me.mission), trade = canTrade(v), sets = trade ? setsIn(me.cards, v.size, v.owner, v.me) : [];
  const now = [...picked], val = now.length === 3 ? setValue(now, v.size) : 0, own = now.filter((c) => c < v.size && v.owner[c] === v.me).length * 2;
  return [
    el('div.panehead', {}, el('h3', {}, t('m.title')), el('button.quiet', { type: 'button', style: 'padding:2px 8px;font-size:13px', onclick: () => { showMission = !showMission; render(); } }, t(showMission ? 'm.hide' : 'm.show'))),
    showMission && el('p', {}, missionText(me.mission, v).now(v.me)),
    showMission && el('div.prog', { role: 'img', 'aria-label': t('m.progress', { a: have, b: need }) }, el('i', { style: `width:${Math.min(100, (have / need) * 100)}%` })), showMission && el('span.note', {}, t('m.progress', { a: have, b: need })),
    el('h3', {}, `${t('card.title')} (${me.cards.length})`),
    !me.cards.length ? el('p.note', {}, t('card.none')) : !showMission ? el('p.note', {}, t('card.hidden')) : el('div.cards', {}, me.cards.map((c) => cardFace(c, v, trade && sets.length > 0))),
    showMission && sets.length > 0 && el('p.note', {}, now.length < 3 ? t('card.pick') : val ? t('card.set', { n: val + own }) : t('card.noSet')),
    showMission && sets.length > 0 && el('div.row', { style: 'display:flex;gap:6px' }, el('button.primary', { type: 'button', disabled: !val, onclick: () => act({ type: 'trade', cards: now }) }, t('b.trade')), el('button', { type: 'button', onclick: () => { picked = new Set(sets[0].cards); render(); } }, t('card.best'))),
  ].filter(Boolean);
}
function renderSecret() {
  const nodes = secretNodes();
  $('secret').style.display = nodes.length && !G.replay ? '' : 'none'; $('btnMission').style.display = nodes.length ? '' : 'none';
  $('btnMission').textContent = `${t('pan.mission')} (${G.view?.players[G.view.me]?.cards?.length ?? 0})`;
  $('secretBody').replaceChildren(...nodes);
  if (dlgKind === 'mission') $('dlgBody').replaceChildren(el('div', { style: 'display:grid;gap:10px' }, secretNodes()), el('button', { type: 'button', onclick: closeDialog }, t('ui.close')));
}

// --- what to do now
function renderBar() {
  const v = G.view, on = myTurn(), bar = $('bar'), name = nameOf(v.turn);
  const btn = (key, f, cls = '', extra = {}) => el(`button${cls && '.' + cls}`, { type: 'button', disabled: sent, onclick: f, ...extra }, t(key));
  const slider = (min, max) => { amount = Math.min(max, Math.max(min, amount)); const out = el('output', {}, String(amount)), s = el('input', { type: 'range', min, max, value: amount, 'aria-label': t('p.armies'), oninput: () => { amount = +s.value; out.textContent = s.value; } }); s.value = amount; return [s, out]; };
  let text = '', acts = [];
  bar.classList.toggle('mine', on);
  if (v.phase === 'over') { text = overTitle(v); acts = [btn('over.back', showResult, 'primary', { disabled: false })]; }
  else if (G.daily) { text = dailyText(G.daily); acts = [btn('over.back', showResult, 'primary', { disabled: false })]; }
  else if (!on) {
    text = room?.lost && G.mode === 'net' ? t('net.lost') : awaited() ? t('do.awaited', { n: name }) : t('do.waitPh', { n: name, p: t('ph.' + v.phase) });
    if (G.mode === 'local' && v.players.every((p) => p.kind !== 'human')) acts = [btn(table.paused ? 'b.resume' : 'b.pause', () => { table.pause(!table.paused); }, '', { disabled: false })];
  } else if (v.pending) {
    const { from, to, min, max } = v.pending;
    text = t('do.occupy', { a: terr(from), b: terr(to) }); acts = [...slider(min, max), btn('b.move', () => act({ type: 'occupy', n: amount }), 'primary')];
  } else if (v.phase === 'setup' || v.phase === 'reinforce') {
    const hand = v.players[v.me].cards.length, sets = canTrade(v) && setsIn(v.players[v.me].cards, v.size, v.owner, v.me).length;
    text = v.phase === 'reinforce' && hand >= HAND_LIMIT ? t('do.mustTrade', { n: hand }) : buying === true ? t('do.arms', { n: v.pool }) : buying ? t(arms.isNaval(buying) ? 'do.buySea' : 'do.buyLand', { u: t('u.' + buying), n: arms.COST[buying] }) : building ? t('do.build', { n: CENTRE_COST }) : t(v.centres && v.phase === 'reinforce' ? 'do.placeCentres' : 'do.place', { n: v.pool });
    acts = [el('span.note', {}, t('b.qty')), el('div.seg', { role: 'group', 'aria-label': t('b.qty') }, [1, 3, 5, 0].map((n) => el('button', { type: 'button', 'aria-pressed': String(qty === n), onclick: () => { qty = n; render(); } }, n ? String(n) : t('b.allQty')))), el('span.grow')];
    if (buying) acts = [...(buying === true ? arms.KINDS.map((k) => { const b = btn('u.' + k, () => { buying = k; render(); }, '', { disabled: sent || !arms.placesFor(v, v.me, k).length }); b.append(el('b', {}, ` ${arms.COST[k]}`)); return b; }) : []), el('span.grow'), btn('b.cancel', () => { buying = buying === true ? false : true; render(); }, 'quiet')];
    else if (!building && v.phase === 'reinforce' && hand < HAND_LIMIT && v.arms && arms.KINDS.some((k) => arms.placesFor(v, v.me, k).length)) acts.push(btn('b.arms', () => { buying = true; render(); }, '', { title: t('new.specialNote') }));
    if (buying) ; else if (building || v.owner.some((_, i) => canBuild(v, v.me, i))) acts.push(btn(building ? 'b.cancel' : 'b.build', () => { building = !building; render(); }, '', { title: t('new.centresNote') }));
    if (sets && !buying) acts.push(btn('b.trade', () => { picked = new Set(setsIn(v.players[v.me].cards, v.size, v.owner, v.me)[0].cards); showMission = true; if (getComputedStyle($('secret')).display === 'none') openPanel('mission'); render(); }));
  } else if (v.phase === 'attack' && sel.fly != null) {
    text = t('do.fly', { a: terr(sel.fly) }); acts = [el('span.grow'), btn('b.cancel', () => { sel = {}; render(); }, 'quiet')];
  } else if (v.phase === 'attack' && sel.zone != null) {
    const z = sel.zone, f = arms.fleetOf(v, v.me, z), [n, m] = arms.canSail(v, v.me, z), stop = btn('b.cancel', () => { sel = sel.to != null || sel.sail != null ? { zone: z } : {}; render(); }, 'quiet');
    if (sel.to != null) {
      const most = Math.min(v.armies[sel.port] - 1, arms.carriers(v, v.me, z) * arms.HOLD), say = (k) => t('do.land', { a: terr(sel.port), b: terr(sel.to), n: k, y: armiesAt(v, sel.to), p: v.hidden?.includes(sel.to) ? '?' : Math.min(99, Math.round(winChance(k, v.armies[sel.to]) * 100)) });
      const [range, out] = slider(1, most), set = range.oninput; range.oninput = () => { set(); bar.querySelector('.say').textContent = say(amount); };
      const ports = arms.portsOf(v, v.me, z);
      text = say(amount); acts = [range, out, btn('b.land', () => act({ type: 'land', z, from: sel.port, to: sel.to, n: amount }), 'primary'), ports.length > 1 && el('button', { type: 'button', onclick: () => { sel = { ...sel, port: ports[(ports.indexOf(sel.port) + 1) % ports.length] }; amount = 99; render(); } }, t('b.port', { a: terr(sel.port) })), stop].filter(Boolean);
    } else if (sel.sail != null) {
      const y = sel.sail, room = arms.roomIn(v, v.me, y), go = (a, b) => () => act({ type: 'sail', z, to: y, ships: a, subs: b });
      text = t('do.sail', { a: seaName(z), b: seaName(y) });
      acts = [n + m <= room && btn('b.sailAll', go(n, m), 'primary'), n > 0 && n + m > 1 && btn('b.sailShip', go(1, 0)), m > 0 && n + m > 1 && btn('b.sailSub', go(0, 1)), stop].filter(Boolean);
    } else {
      const foes = v.players.flatMap((p, q) => (q !== v.me && p.alive && !allied(v, v.me, q) && arms.fleetOf(v, q, z)[0] ? [q] : []));
      text = `${t('do.zone', { z: seaName(z), f: fleetText(f) })} ${t(foes.length ? 'do.zoneBlock' : 'do.zoneGo')}`;
      acts = [...foes.map((q) => el('button.primary', { type: 'button', disabled: sent, onclick: () => act({ type: 'naval', z, q }) }, t('b.naval', { p: nameOf(q), n: Math.min(99, Math.round(arms.navalChance(f, arms.fleetOf(v, q, z)) * 100)) }))), el('span.grow'), stop];
    }
  } else if (v.phase === 'attack') {
    if (sel.to != null) {
      const x = v.armies[sel.from], y = v.armies[sel.to];
      text = t('do.ready', { a: terr(sel.from), b: terr(sel.to), x, y, p: Math.min(99, Math.round(winChance(x - 1, y, arms.hasTank(v, sel.from)) * 100)) });
      acts = [btn('b.attack', () => act({ type: 'attack', ...sel }), 'primary'), btn('b.all', () => act({ type: 'attack', ...sel, all: true }), '', { title: t('b.allTip') }), btn('b.cancel', () => { sel = {}; render(); }, 'quiet')];
    } else text = sel.from != null ? t('do.target', { a: terr(sel.from) }) : t('do.attack');
    if (sel.to == null && sel.from != null && arms.canFly(v, v.me, sel.from)) acts.push(btn('b.fly', () => { sel = { fly: sel.from }; render(); }));
    if (sel.to == null) acts.push(el('span.grow'), btn('b.toFortify', () => act({ type: 'endAttack' })), btn('b.end', () => act({ type: 'end' })));
  } else {
    if (sel.to != null) { text = t('do.fortN', { a: terr(sel.from), b: terr(sel.to) }); const by = G.map.territories[sel.from].adj.includes(sel.to) ? arms.along(v, sel.from, sel.to) : []; acts = [...slider(1, mostTo(sel.from, sel.to)), ...(by.length ? [el('div.takes', {}, by.map((k) => el('label.check.along', {}, el('input', { type: 'checkbox', checked: sel[k] !== false, onchange: (e) => { sel[k] = e.target.checked; } }), el('span', {}, t('b.along.' + k)))))] : []), btn('b.move', () => act({ type: 'fortify', ...sel, n: amount }), 'primary'), btn('b.cancel', () => { sel = {}; render(); }, 'quiet')]; }
    else { text = sel.from != null ? t('do.fortTo', { a: terr(sel.from) }) : t('do.fortify'); acts = [el('span.grow'), btn('b.end', () => act({ type: 'end' }), 'primary')]; }
  }
  const order = ['reinforce', 'attack', 'fortify'], at = order.indexOf(v.phase);
  // the same controls are kept while only numbers change, so the focus is not lost
  const old = document.activeElement?.closest?.('#bar') ? [...bar.querySelectorAll('button')].indexOf(document.activeElement) : -1;
  bar.replaceChildren(...[at >= 0 && el('div.steps', {}, order.map((p, i) => el(`span${i === at ? '.on' : i < at ? '.done' : ''}`, {}, t('ph.' + p)))), v.phase === 'setup' && el('div.steps', {}, el('span.on', {}, t('ph.setup'))), el('div.say', {}, text), acts.length > 0 && el('div.acts', {}, acts)].filter(Boolean));
  if (old >= 0) (bar.querySelectorAll('button')[old] || bar.querySelector('button'))?.focus();
}
document.addEventListener('keydown', (e) => {
  if (screen !== 'game' || dlg.open || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key === 'Escape') { sel = {}; buying = building = false; render(); }
  if (e.key === 'Enter' && !e.target.closest('button')) $('bar').querySelector('button.primary')?.click();
});

// --- panels ------------------------------------------------------------------------------------------------------
function statsTable(v) {
  const cols = [...(v.limit || v.rounds ? [['p.points', (p, i) => (p.kind === 'neutral' ? '–' : pointsOf(v, i))]] : []), ['p.terr', (p, i) => countOf(v, i)], ['p.armies', (p, i) => armiesText(v, i)], ['p.income', (p, i) => (p.alive && p.kind !== 'neutral' ? incomeOf(v, i) : '–')], ['p.won', (p) => p.st.won], ['p.lost', (p) => p.st.lost], ['p.kills', (p) => p.st.kills], ['p.losses', (p) => p.st.losses], ['p.sets', (p) => p.st.sets]];
  return el('div.scroll', {}, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, t('p.name')), cols.map(([k]) => el('th', {}, t(k))))), el('tbody', {}, v.players.map((p, i) => el('tr', {}, el('td', {}, mark(p), ' ', nameOf(i)), cols.map(([, f]) => el('td', {}, String(f(p, i)))))))));
}
function openPanel(kind) {
  if (kind === 'rules') return showRules();
  if (!G?.view) return;
  const v = G.view, open = (k) => el('button', { type: 'button', onclick: () => openPanel(k) }, t('pan.' + k));
  if (kind === 'mission') { openDialog('mission', []); renderSecret(); }
  if (kind === 'menu') openDialog('menu', [head(`${GAME_NAME} · ${t('pan.round', { n: v.round || 1 })}`), el('div.menu', {}, open('list'), open('stats'), open('log'), open('cont'),
    el('button', { type: 'button', onclick: () => { board.fit(); closeDialog(); } }, t('pan.view')), el('button', { type: 'button', 'aria-pressed': String(contView), onclick: () => { contView = !contView; board.continents(contView); closeDialog(); } }, t('pan.contView')),
    G.mode === 'net' && net.canPause() && el('button', { type: 'button', onclick: () => { closeDialog(); net.pause(); } }, t('ps.menu')),
    G.mode === 'net' && room?.you != null && el('button', { type: 'button', onclick: askRoomNick }, t('nick.room')),
    el('button', { type: 'button', onclick: showRules }, t('ui.rules')), el('button', { type: 'button', onclick: () => setHc(!document.body.classList.contains('hc')) }, t('pan.hc')),
    el('button', { type: 'button', 'aria-pressed': String(!store.get('borderdice.still')), onclick: () => { setStill(!store.get('borderdice.still')); closeDialog(); } }, t(store.get('borderdice.still') ? 'pan.animOn' : 'pan.animOff')),
    el('button', { type: 'button', onclick: () => { setLang(getLang() === 'it' ? 'en' : 'it'); closeDialog(); } }, getLang() === 'it' ? 'English' : 'Italiano'), el('button.danger', { type: 'button', onclick: askLeave }, t('pan.leave'))), seedLine(v)]);
  if (kind === 'truces') { openDialog('truces', [head(t('tr.title')), el('div', { id: 'truceBody', style: 'display:grid;gap:14px;grid-template-columns:minmax(0,1fr)' }, truceNodes())]); renderTruces(); }
  if (kind === 'stats') openDialog('stats', [head(t('pan.stats')), statsTable(v)], { wide: true });
  if (kind === 'log') openDialog('log', [head(t('pan.log')), el('ul.loglist', {}, G.log.slice(-150).reverse().map((l) => el(`li${l.turn ? '.t' : ''}`, {}, l.text)))]);
  if (kind === 'cont') openDialog('cont', [head(t('pan.cont')), el('div', { style: 'display:grid;gap:6px' }, contRows(v))]);
  if (kind === 'list') openDialog('list', [head(t('pan.list')), el('p.note', {}, t('a.listHelp')), ...G.map.continents.map((c) => el('div', {}, el('h3', {}, `${placeName(c)} (+${c.bonus})`), el('div.terrs', {}, c.territories.map((i) => el('button', { type: 'button', 'aria-label': t('a.terr', { n: terr(i), c: placeName(c), p: nameOf(v.owner[i]), a: armiesAt(v, i) }) + signsOf(v, i).map((x) => ', ' + x).join(''), onclick: () => { closeDialog(); pick(i); $('bar').querySelector('button')?.focus(); } }, mark(v.players[v.owner[i]]), terr(i), ...signsOf(v, i).map((x) => el('small', {}, x)), el('b', {}, armiesAt(v, i))))))), ...(v.arms ? [el('div', {}, el('h3', {}, t('sea.title')), el('div.terrs', {}, arms.zonesOf(v).map((z) => el('button', { type: 'button', onclick: () => { closeDialog(); pick(-2 - z.id); $('bar').querySelector('button')?.focus(); } }, el('span', {}, placeName(z), el('small', {}, ` ${fleetsText(v, z.id)}`))))))] : []) ], { wide: true });
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-open]'); if (b) openPanel(b.dataset.open); });
function setHc(on) { document.body.classList.toggle('hc', on); store.set('borderdice.hc', on); }
setHc(!!store.get('borderdice.hc'));
function setStill(on) { board.lively(!on); store.set('borderdice.still', on); }
setStill(!!store.get('borderdice.still'));
function askLeave() {
  const over = G.view.phase === 'over' || !!G.daily, why = G.cfg?.daily ? 'day.leave' : G.mode === 'local' ? 'leave.local' : net.role === 'host' ? 'leave.host' : net.role === 'guest' ? 'leave.guest' : 'leave.spect';
  if (over) return leaveGame();
  openDialog('leave', [head(t('leave.q')), el('p', {}, t(why)), el('div.row', {}, el('button.danger', { type: 'button', onclick: leaveGame }, t('wait.leave')), el('button', { type: 'button', onclick: closeDialog }, t('leave.stay')))]);
}
function leaveGame() {
  closeDialog();
  if (G?.mode === 'net') return net.leave();
  table?.close(); table = null; G = null; show('home');
}

// --- the end, and the replay -------------------------------------------------------------------------------------------
// several people on one screen: say who won, "you" would be ambiguous
const overTitle = (v) => (v.winner === v.me && !(G.mode === 'local' && v.players.filter((p) => p.kind === 'human').length > 1) ? t('over.you') : t(v.why === 'points' ? 'over.winPoints' : 'over.win', { n: nameOf(v.winner) }));
// The triumph of the winner: banners, a laurel wreath, confetti and a fanfare; then the result. A tap skips it.
let gloryEnd = null;
function glory(game) {
  if (G !== game || G.view?.phase !== 'over') return;
  const v = G.view, w = v.players[v.winner], sign = () => (isArmy(w.army) ? svgOf(w.army) : PLAYER_MARKS[w.color]), ink = dark(w.color) ? '#10252b' : '#fff';
  const still = store.get('borderdice.still') || matchMedia('(prefers-reduced-motion: reduce)').matches, drop = (tag) => { const e = el(tag); e.innerHTML = sign(); return e; };
  const box = el(`div${still ? '.still' : ''}`, { id: 'glory', style: `--c:${PLAYER_COLORS[w.color]};--ink:${ink}`, onclick: () => gloryEnd?.(true) });
  const wreath = el('div.wreath'); wreath.innerHTML = LAUREL;
  const bits = still ? [] : Array.from({ length: innerWidth < 640 ? 45 : 80 }, (_, i) => { const e = i % 5 ? el('i') : drop('i'); e.style.cssText = `left:${(Math.random() * 100).toFixed(1)}%;animation-delay:${(Math.random() * 2.4).toFixed(2)}s;animation-duration:${(2.6 + Math.random() * 2).toFixed(2)}s;--s:${Math.round(Math.random() * 120 - 60)}px;${i % 5 ? `background:${['var(--c)', '#f0b944', '#fff'][i % 3]}` : 'color:#f0b944'}`; return e; });
  box.append(el('div.rays'), ...['l', 'r'].map((s) => { const b = el(`div.banner.${s}`); b.append(drop('span')); return b; }), ...bits,
    el('div.hero', { role: 'status' }, el('div.medal', {}, wreath, drop('div.sign')), el('h2', {}, overTitle(v)), isArmy(w.army) && el('p', {}, t('army.' + w.army))));
  const timer = setTimeout(() => gloryEnd?.(true), still ? 2500 : 6000);
  gloryEnd = (show) => { gloryEnd = null; clearTimeout(timer); box.remove(); if (show && G === game && G.view.phase === 'over') showResult(); };
  closeDialog(); document.body.append(box); music.fanfare();
}
function showResult() {
  if (!G?.view || (G.view.phase !== 'over' && !G.daily)) return;
  if (G.daily) return showDaily();
  const v = G.view, w = v.players[v.winner], host = G.mode === 'local' || net.role === 'host', m = (i) => missionText(v.players[i].mission, v);
  const again = (fresh) => { closeDialog(); const next = fresh ? { seed: newSeed() } : {}; if (G.mode === 'net') net.start(next); else startLocal({ ...G.cfg, ...next }, G.cfg.players); };
  openDialog('over', [head(overTitle(v)),
    el('p', {}, mark(w), ' ', v.why === 'points' ? t('over.points', { n: pointsOf(v, v.winner) }) : v.why === 'last' ? t('over.last') : t('over.mission', { m: m(v.winner).now(v.winner) })),
    el('div.row', {}, host && !worldOf(v.seed) && el('button.primary', { type: 'button', onclick: () => again(true) }, t('over.newMap')), host && el(worldOf(v.seed) ? 'button.primary' : 'button', { type: 'button', onclick: () => again(false) }, t('over.again')),
      !host && net.role === 'guest' && el('button.primary', { type: 'button', onclick: (e) => { net.again(); e.target.disabled = true; e.target.textContent = t('over.asked'); } }, t('over.ask')),
      v.frames?.length > 1 && el('button', { type: 'button', onclick: startReplay }, t('over.replay')), v.phase === 'over' && v.frames?.length > 1 && el('button', { type: 'button', onclick: () => showPrint() }, t('pr.title')), el('button', { type: 'button', onclick: closeDialog }, t('over.map')), el('button', { type: 'button', onclick: leaveGame }, t('over.home'))),
    seedLine(v), statsTable(v), v.missions && el('div', {}, el('h3', {}, t('over.missions')), el('ul', {}, v.players.flatMap((p, i) => (p.mission ? [el('li', { style: 'margin-top:5px' }, mark(p), ` ${nameOf(i)}: ${m(i).plain}`)] : []))))], { wide: true });
  $('dlgBody').className = 'win';
}
// The war on paper: a newspaper or a treaty, to keep or to share. Made here, sent nowhere.
let printed = null; // { view, lang, paper: {canvas, jpeg, pdf, url}, treaty: … }
async function showPrint(kind = store.get('borderdice.print') === 'treaty' ? 'treaty' : 'paper') {
  const v = G?.view; if (v?.phase !== 'over') return;
  store.set('borderdice.print', kind);
  const tabs = el('div.seg', {}, ['paper', 'treaty'].map((k) => el('button', { type: 'button', 'aria-pressed': String(k === kind), onclick: () => showPrint(k) }, t('pr.' + k)))), hold = el('div.sheet', {}, el('p.note', {}, t('pr.wait'))), row = el('div.row');
  openDialog('print', [head(t('pr.title')), tabs, hold, row, el('p.note', {}, t('pr.note'))], { wide: true });
  try {
    const P = await import('./print.js'), lang = getLang();
    if (printed?.view !== v || printed.lang !== lang) { for (const k of ['paper', 'treaty']) if (printed?.[k]) URL.revokeObjectURL(printed[k].url); printed = { view: v, lang, story: (await import('./story.js')).tellStory(v, lang) }; }
    const mine = printed;
    if (!mine[kind]) { await new Promise((r) => setTimeout(r, 30)); const jpeg = await P.toJpeg(await (kind === 'paper' ? P.newspaper : P.treaty)(mine.story)); mine[kind] = { jpeg, pdf: await P.toPdf(jpeg), url: URL.createObjectURL(jpeg) }; }
    if (!hold.isConnected) return; // closed, or the other one was chosen meanwhile
    const { jpeg, pdf, url } = mine[kind], base = `borderdice-${t('pr.' + kind).toLowerCase()}-${dayOf()}`, file = new File([jpeg], `${base}.jpg`, { type: 'image/jpeg' });
    const save = (blob, name) => { const a = el('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
    const b = (key, f, cls = '') => el(`button${cls}`, { type: 'button', onclick: f }, t(key)), can = !!navigator.canShare?.({ files: [file] });
    hold.replaceChildren(el('img', { src: url, alt: `${t('pr.' + kind)}: ${mine.story.why}` }));
    row.replaceChildren(...[can && b('day.share', () => navigator.share({ files: [file] }).catch((e) => { if (e.name !== 'AbortError') toast(t('pr.fail')); }), '.primary'), b('pr.jpeg', () => save(jpeg, `${base}.jpg`), can ? '' : '.primary'), b('pr.pdf', () => save(pdf, `${base}.pdf`)), b('over.back', showResult)].filter(Boolean));
  } catch (e) { console.error(e); if (hold.isConnected) hold.replaceChildren(el('p', {}, t('pr.fail'))); }
}
let rpTimer = null;
function startReplay() {
  closeDialog(); $('dice').classList.remove('show');
  $('rpAt').max = G.view.frames.length - 1; $('replay').hidden = false; document.body.classList.add('replaying');
  frameAt(0); playReplay(true);
}
function frameAt(k) {
  const f = G.view.frames[k];
  G.replay = { view: { ...G.view, turn: f.p, me: null, phase: 'attack', centres: null, truces: null, arms: null, owner: f.b.map((x) => Math.floor(x / 1000)), armies: f.b.map((x) => x % 1000) } };
  for (const [i, p] of (G.replay.view.players = G.view.players.map((x) => ({ ...x }))).entries()) { p.alive = G.replay.view.owner.includes(i); p.hand = 0; }
  $('rpAt').value = k; $('rpText').textContent = t('rp.turn', { a: k + 1, b: G.view.frames.length, n: nameOf(f.p) });
  render();
}
function playReplay(on) {
  clearInterval(rpTimer); rpTimer = null; $('rpPlay').textContent = t(on ? 'rp.stop' : 'rp.play');
  if (on) rpTimer = setInterval(() => { const k = +$('rpAt').value + 1; if (!G?.replay || k >= G.view.frames.length) playReplay(false); else frameAt(k); }, 650);
}
function endReplay() { playReplay(false); $('replay').hidden = true; document.body.classList.remove('replaying'); if (G) { G.replay = null; render(); } }
$('rpPlay').onclick = () => { if (!rpTimer && $('rpAt').value === $('rpAt').max) frameAt(0); playReplay(!rpTimer); };
$('rpAt').oninput = () => { playReplay(false); frameAt(+$('rpAt').value); };
$('rpClose').onclick = () => { endReplay(); showResult(); };

// --- games on this screen ------------------------------------------------------------------------------------------------
const LOCAL_KEY = 'borderdice.local';
let table = null, holder = null; // holder: the person holding the device, when several share it
function openLocal(cfg) {
  table?.close(); endReplay(); begin('local', (a) => { const seat = table.state.turn; try { table.act(seat, a); } catch (e) { sent = false; toast(t(e.message)); } });
  G.deal = (a) => { const seat = G.view.me; if (seat != null) try { table.act(seat, a); } catch (e) { toast(t(e.message)); } };
  G.cfg = cfg; G.style = cfg.style || 'classic'; room = null; holder = null;
  const t0 = table = createTable({ onChange: (ev) => {
    if (table !== t0) return;
    const s = t0.state, people = s.players.flatMap((p, i) => (p.kind === 'human' ? [i] : []));
    const ended = s.phase === 'over' || (cfg.daily && !s.players[0].alive);
    store.set(cfg.daily ? DAILY_GAME : LOCAL_KEY, ended ? null : { cfg, state: s });
    if (cfg.daily && ended && !G.daily) { G.daily = endDaily(cfg, s); if (s.phase !== 'over') setTimeout(() => { if (table === t0) { t0.pause(true); showDaily(); } }, 1400); }
    const shared = people.length > 1, seat = !shared ? people[0] ?? null : people.includes(s.turn) ? s.turn : null;
    // the placement goes round quickly and shows no secrets: no need to hand over the device each time
    const ask = shared && seat != null && s.phase !== 'setup' && s.phase !== 'over' && holder !== seat;
    if (shared && s.phase === 'setup') showMission = false;
    receive(t0.view(ask ? null : seat), eventsFor(s, ask ? null : seat, ev));
    if (!ask) return;
    openDialog('pass', [el('h2', {}, t('pass.title', { n: s.players[seat].name })), el('p', {}, t('pass.text')), el('button.primary.big', { type: 'button', onclick: () => { holder = seat; showMission = true; closeDialog(); receive(t0.view(seat)); } }, t('pass.go', { n: s.players[seat].name }))], { modal: true });
  } });
}

// --- the challenge of the day ------------------------------------------------------------------------------------------
const DAILY_GAME = 'borderdice.dailyGame', DAILY_KEY = 'borderdice.daily'; // the game in progress; the results, by day
const results = () => store.get(DAILY_KEY) || {};
const asked = new URLSearchParams(location.search).get('daily'); // an older one can be played again, but does not count
const today = () => (validDay(asked) && asked < dayOf() ? asked : dayOf());
const dayText = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(getLang(), { day: 'numeric', month: 'long' });
// the first game of the day is the one that counts
function endDaily(cfg, s) {
  const r = dailyResult(s), all = results();
  if (cfg.counts && !all[cfg.daily]) { all[cfg.daily] = r; store.set(DAILY_KEY, Object.fromEntries(Object.entries(all).sort().slice(-400))); return r; }
  return { ...r, practice: true };
}
const dailyText = (r) => t(r.how === 'out' ? 'day.out' : r.how === 'beaten' ? 'day.beaten' : r.how === 'points' ? 'day.points' : r.how === 'place' ? 'day.place' : 'day.won', { n: r.round, p: r.points, k: r.place });
const shareDaily = (day, r) => {
  const icon = r.won ? '🏆' : r.how === 'out' ? '💀' : r.how === 'place' ? ['🥈', '🥉'][r.place - 2] || '🏁' : '⚔️';
  const text = `${GAME_NAME} #${numberOf(day)} · ${dayText(day)}\n${icon} ${dailyText(r)}\n${trendText(r.trend)}\n${pageUrl()}?daily`;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) navigator.share({ text }).catch(() => {});
  else navigator.clipboard?.writeText(text).then(() => toast(t('day.copied')), () => {});
};
function startDaily() {
  const day = today(), { foes, ...c } = dailyConfig(day), cfg = { ...c, counts: day === dayOf() };
  startLocal(cfg, [{ kind: 'human', name: nick || t('chat.me'), army }, ...foes.map((f, i) => ({ ...f, name: `Computer ${i + 1}` }))]);
}
const savedDaily = () => { const sv = store.get(DAILY_GAME); return sv?.state && sv.cfg.daily === today() ? sv : null; };
function resumeDaily() { const sv = savedDaily(); if (!sv) return startDaily(); try { openLocal(sv.cfg); table.restore(sv.state, sv.cfg); } catch (e) { console.error(e); store.set(DAILY_GAME, null); leaveGame(); } }
const trendRow = (r) => el('p.trend', { role: 'img', 'aria-label': t('day.trend', { a: r.trend.filter((x) => x > 0).length, b: r.trend.filter((x) => x < 0).length }) }, trendText(r.trend));
function renderDaily() {
  const day = today(), c = dailyConfig(day), r = results()[day], sv = savedDaily(), run = streakOf(results(), dayOf());
  const what = [worldOf(c.seed) ? sizeText(c.seed, c.size) : t('rooms.terr', { n: c.size }), t('day.foes', { n: c.foes.length, l: t('level.' + c.level) }), goalText(c), ...extrasText(c), t('day.rounds', { n: c.rounds })].join(' · ');
  const b = (key, f, cls = '') => el(`button${cls}`, { type: 'button', onclick: f }, t(key));
  $('daily').replaceChildren(el('div', {}, el('h2', {}, t('day.title')), el('p.note', {}, `#${numberOf(day)} · ${dayText(day)}${run > 1 ? ` · ${t('day.streak', { n: run })}` : ''}`)),
    el('div', {}, r ? el('p', {}, el('b', {}, dailyText(r))) : el('p', {}, what), r ? trendRow(r) : el('p.note', {}, t('day.same'))),
    el('div.row', {}, sv ? b('day.continue', resumeDaily, '.primary') : r ? b('day.share', () => shareDaily(day, r), '.primary') : b('day.play', startDaily, '.primary'), !sv && r && b('day.again', startDaily)));
}
setInterval(() => { if (screen === 'home') renderDaily(); }, 60000);
function showDaily() {
  const r = G?.daily, v = G?.view, day = G?.cfg.daily; if (!r) return;
  openDialog('over', [head(`${t('day.title')} #${numberOf(day)}`), el('p', { style: 'font-size:20px' }, el('b', {}, dailyText(r))),
    r.how === 'beaten' && el('p', {}, mark(v.players[v.winner]), ' ', t('over.mission', { m: missionText(v.players[v.winner].mission, v).now(v.winner) })),
    trendRow(r), el('p.note', {}, t(r.practice ? 'day.practice' : 'day.tomorrow')),
    el('div.row', {}, el('button.primary', { type: 'button', onclick: () => shareDaily(day, r) }, t('day.share')), el('button', { type: 'button', onclick: () => { closeDialog(); startDaily(); } }, t('day.again')),
      v.frames?.length > 1 && el('button', { type: 'button', onclick: startReplay }, t('over.replay')), v.phase === 'over' && v.frames?.length > 1 && el('button', { type: 'button', onclick: () => showPrint() }, t('pr.title')), el('button', { type: 'button', onclick: closeDialog }, t('over.map')), el('button', { type: 'button', onclick: leaveGame }, t('over.home'))),
    statsTable(v)], { wide: true });
}
function startLocal(cfg, players) { cfg = { ...cfg, style: form.style }; openLocal({ ...cfg, players }); table.start(cfg, players); }
function resumeLocal() { const sv = store.get(LOCAL_KEY); if (!sv?.state) return; try { openLocal(sv.cfg); table.restore(sv.state, sv.cfg); } catch (e) { console.error(e); store.set(LOCAL_KEY, null); leaveGame(); } }

// --- notifications: only while the page is in the background --------------------------------------------------------------
let unseen = 0;
function askNotify() { try { if (typeof Notification === 'function' && Notification.permission === 'default') Notification.requestPermission()?.catch?.(() => {}); } catch {} }
function notify(body, tag) {
  if (G?.mode === 'local' || (!document.hidden && document.hasFocus())) return;
  document.title = `(${++unseen}) ${GAME_NAME}`;
  if (typeof Notification !== 'function' || Notification.permission !== 'granted') return;
  try { const n = new Notification(GAME_NAME, { body, tag }); n.onclick = () => { focus(); n.close(); }; } catch {}
}
const back = () => { if (!document.hidden) { unseen = 0; document.title = PAGE_TITLE; } };
document.addEventListener('visibilitychange', back); addEventListener('focus', back);

// --- network -----------------------------------------------------------------------------------------------------------------
let net = null, readPauseFile = null;
const chat = createChat({ t, onLangChange, send: (d) => net?.chat(d) });
const on = {
  rooms(list, n) { rooms = list; relays = n; renderRooms(); },
  room(r, reason) {
    room = r;
    if (!r) {
      chat.show(false); chat.clear(); setUrl(null); G = null; endReplay(); closeDialog(); show('home');
      if (reason !== 'unload') toast(t('net.r.' + reason));
      return;
    }
    chat.show(r.you != null && r.seats.length > 1);
    if (!r.started) { if (screen !== 'wait') show('wait'); renderWait(); } else if (G?.view) render();
  },
  game(view, ev, left) {
    if (!G || G.mode !== 'net' || ev.some((e) => e.k === 'start')) { endReplay(); begin('net', (a) => net.act(a)); const kept = store.get(NET_STYLE); G.style = !ev.some((e) => e.k === 'start') && kept?.code === net.code && STYLES.includes(kept.style) ? kept.style : form.style; store.set(NET_STYLE, { code: net.code, style: G.style }); G.deal = (a) => net.act(a); if (ev.length) notify(t('n.start'), 'start'); }
    receive(view, ev, left);
    if (view.phase === 'over' && pauses()[net.code]) keepPause({ room: net.code }, false); // that game is finished
    if (view.phase === 'over' && ev.length) notify(t('n.over'), 'over');
  },
  chat(d, from) { if (chat.receive(d, from) && d.t === 'chat') notify(`${from.name}: ${String(d.text).slice(0, 140)}`, 'chat'); },
  error(key) { sent = false; toast(t(key)); if (G?.view) render(); },
  notice(key, vars) { const s = t(key, vars); toast(s, key === 'nick.clash' ? 7000 : undefined); chat.system(s); },
  pausing(p, by) {
    if (p) { const first = dlgKind !== 'pause'; showPausing(p); if (first && p.you) notify(t('ps.asked', { n: room?.seats[0].name }), 'pause'); return; }
    if (dlgKind === 'pause') { closeDialog(); toast(by ? t('ps.refused', { n: by }) : t('ps.off')); }
  },
  paused: showPaused,
  again(n) { toast(t('net.again', { n }), 6000); },
};

// --- start --------------------------------------------------------------------------------------------------------------------
for (const b of document.querySelectorAll('.lang')) b.onclick = () => setLang(getLang() === 'it' ? 'en' : 'it');
function translate() {
  applyStatic();
  for (const b of document.querySelectorAll('.lang')) b.textContent = getLang() === 'it' ? 'EN' : 'IT';
  renderNick(); renderMusic(); renderForm(); renderRooms(); renderResume(); renderDaily();
  if (screen === 'wait') renderWait(); if (screen === 'game') render();
}
onLangChange(translate);
tab('rooms');
ready = true; translate(); show('home');
{ // ?seed=…&size=…: the form on that map, with as many players as it can hold
  const q = new URLSearchParams(location.search), seed = cleanSeed(q.get('seed')), size = Math.round(+q.get('size')) || form.size;
  if (worldOf(seed)) { tab('new'); setForm({ world: seed }); }
  else if (seed) { let players = form.players; while (players > 2 && minSize(players) > size) players--; tab('new'); setForm({ world: '', seed, size, players }); }
}
addEventListener('beforeunload', () => net?.unload());
try {
  const { createNet, readPauseFile: read } = await import('./net.js'); readPauseFile = read; // games on this screen work without it
  net = createNet({ on, getNick: () => nick, getArmy: () => army, getLang });
  net.listen(screen === 'home'); renderResume();
  const q = new URLSearchParams(location.search), code = (q.get('room') || q.get('watch') || '').toUpperCase();
  if (/^[A-Z2-9]{8}$/.test(code)) { if (net.saved()?.code === code) reopen(); else enter(code, !q.get('room')); }
} catch (e) { console.error(e); $('relay').textContent = t('net.unavailable'); }
if (window.__TAURI__) import('./update.js').then((u) => onLangChange(u.startUpdates({ version: VERSION, t, el, head, openDialog, closeDialog, toast, store, button: $('updates'), atHome: () => screen === 'home' && !dlg.open }))).catch(console.error); // the desktop app
if (new URLSearchParams(location.search).has('rules')) showRules();
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.BORDERDICE = { music, get G() { return G; }, get table() { return table; }, get net() { return net; }, board, pick, act }; // for tests
