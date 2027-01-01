// Background music, written and played by this file: no recordings. `createScore` composes an endless
// march one bar at a time (plain data, no browser needed); `createMusic` plays it with Web Audio.
// A theme is made up for every 8 bars and comes back varied, so the piece keeps its character without
// being a loop. `heat`, from 0 (calm) to 1 (battle), decides which instruments join in.

export const BPM = 88, STEPS = 16; // sixteenths in a bar
const STEP = 60 / BPM / 4;
export const BAR = STEP * STEPS;
const MINOR = [0, 2, 3, 5, 7, 8, 10];
// degrees of the minor scale; the fifth degree has a major chord, as in most marches in a minor key
const CHORDS = [
  [0, 0, 5, 2, 3, 0, 4, 0], [0, 5, 2, 6, 0, 5, 4, 4], [0, 3, 0, 4, 5, 2, 3, 4], [0, 6, 5, 4, 0, 6, 5, 4], [0, 2, 6, 3, 5, 3, 4, 0],
];
const KEYS = [0, 0, 5, 0, -2, 3, 0, 7]; // where each theme moves, from D
// one bar of melody: lengths in sixteenths, with the dotted figures of a march
const CELLS = [[6, 2, 8], [3, 1, 4, 8], [4, 4, 6, 2], [3, 1, 3, 1, 8], [8, 4, 4], [6, 2, 4, 4], [4, 3, 1, 8]];
const LONG = [[16], [12, 4], [8, 8]];
const SNARES = ['x..xx.x.x..xx.xx', 'x.xxx.x.x.xxxxx.', 'x...x.xxx...x.x.', 'x..xx..xx.xxx.x.'];

export function createScore(rand = Math.random) {
  const pick = (a) => a[Math.floor(rand() * a.length)];
  let n = 0, theme = null, old = null, at = 67;
  const chordAt = (key, deg) => [0, 2, 4].map((k) => { const d = deg + k; return 50 + key + MINOR[d % 7] + 12 * Math.floor(d / 7) + (deg === 4 && k === 2 ? 1 : 0); });
  const newTheme = (section) => {
    const a = pick(CELLS), b = pick(CELLS), c = pick(CELLS), end = pick(LONG);
    return { key: KEYS[section % KEYS.length], chords: pick(CHORDS), cells: [a, b, a, pick(LONG), a, c, b, end], turns: Array.from({ length: 24 }, () => pick([-2, -1, -1, 1, 1, 2, 3])), snare: pick(SNARES), fifth: rand() < 0.5 };
  };
  return {
    bar(heat = 0.35) {
      const i = n % 8, section = Math.floor(n / 8), notes = [], rest = section % 4 === 3; // every fourth theme is a pause for breath
      if (i === 0) {
        if (section % 4 === 2 && old) { theme = { ...old, snare: pick(SNARES) }; } // A B A' and the pause
        else { theme = newTheme(section); if (section % 4 === 0) old = theme; }
        at = 67 + theme.key;
      }
      const { key, chords, cells, turns } = theme, deg = chords[i], chord = chordAt(key, deg), root = chord[0] > 52 + 5 ? chord[0] - 12 : chord[0];
      const march = !rest && heat >= 0.3, battle = !rest && heat >= 0.7;
      const add = (voice, step, len, note, vel) => notes.push({ voice, step, len, note, vel });
      // strings: the chord held, in the position nearest to the middle
      for (const x of chord) { let y = x; while (y > 66) y -= 12; while (y < 54) y += 12; add('strings', 0, 16, y, march ? 0.55 : 0.5); }
      // low strings: a pulse that gets busier
      const pulse = battle ? [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15] : march ? [0, 4, 6, 8, 12, 14] : [0, 8];
      for (const s of pulse) add('bass', s, march ? 1.6 : 6, root - 12 + (s === 6 || s === 14 ? 7 : 0), (s % 8 === 0 ? 0.9 : 0.55) * (battle ? 1.15 : march ? 0.9 : 0.5));
      // the tune: chord notes on the beat, steps of the scale between them
      if (!(rest && i % 2) && !(i === 7 && !battle && rand() < 0.4)) {
        const scale = MINOR.map((x) => (x + key + 2) % 12), leading = (key + 1 + 12) % 12; // D is 2; C sharp is 1
        const inScale = (x) => { const p = ((x % 12) + 12) % 12; return deg === 4 ? p === leading || (scale.includes(p) && p !== (key + 12) % 12) : scale.includes(p); };
        const inChord = (x) => chord.some((c) => (((x - c) % 12) + 12) % 12 === 0);
        const near = (x, test) => { for (let d = 0; d < 12; d++) { if (test(x + d)) return x + d; if (test(x - d)) return x - d; } return x; };
        let step = 0;
        cells[i].forEach((len, k) => {
          let want = at + turns[(i % 4) * 3 + k] * 2;
          if (want > 76 + Math.min(0, key)) want -= 7; if (want < 60) want += 7;
          at = i === 7 && k === cells[i].length - 1 ? near(62 + key + (key < 0 ? 12 : 0), inChord) : near(want, step % 4 === 0 ? inChord : inScale);
          add(rest || !march ? 'flute' : 'horn', step, len * 0.92, at, battle ? 1 : march ? 0.75 : 0.65);
          if (battle && len >= 4) add('horn', step, len * 0.92, near(at - 4, inChord), 0.4);
          step += len;
        });
      }
      if (!march) for (const [k, s] of [2, 6, 10, 14].entries()) add('pluck', s, 2, chord[k % 3] + 12, 0.45);
      // drums
      if (march) {
        add('timpani', 0, 4, root - 12, battle ? 0.9 : 0.6);
        if (battle || i % 2) add('timpani', 8, 4, theme.fifth ? root - 5 - 12 + 12 : root - 12, 0.5);
        if (i % 4 === 3) for (const s of [12, 13, 14, 15]) add('timpani', s, 1, root - 12, 0.3 + (s - 12) * 0.12);
        const snare = theme.snare;
        for (let s = 0; s < 16; s++) if (snare[s] === 'x' && (battle || s % 2 === 0 || s % 4 === 3)) add('snare', s, 1, 0, (s % 8 === 4 ? 0.8 : s % 4 === 0 ? 0.55 : 0.28) * (battle ? 1 : 0.55));
        if (i === 7) for (let s = 8; s < 16; s += 0.5) add('snare', s, 1, 0, 0.1 + (s - 8) * 0.045); // a roll into the next theme
        if (battle && i === 0) add('cymbal', 0, 16, 0, 0.6);
      }
      n++;
      return notes;
    },
  };
}

// for the winner: three bars in D major, brass and drums
const tune = [[0, 3, 69], [3, 1, 69], [4, 4, 74], [8, 4, 78], [12, 3, 81], [15, 1, 78], [16, 6, 81], [22, 2, 79], [24, 4, 78], [28, 4, 76], [32, 15, 74]];
export const FANFARE = [
  ...tune.flatMap(([step, len, note]) => [{ voice: 'horn', step, len: len * 0.94, note, vel: 1 }, { voice: 'horn', step, len: len * 0.94, note: note - (note === 76 || note === 79 ? 3 : note === 74 ? 5 : 4), vel: 0.6 }]),
  ...[[0, [62, 66, 57]], [16, [62, 66, 57]], [24, [61, 64, 57]], [32, [62, 66, 57]]].flatMap(([step, notes], i, all) => notes.map((note) => ({ voice: 'strings', step, len: (all[i + 1]?.[0] ?? 46) - step, note, vel: 0.7 }))),
  ...[0, 4, 8, 12, 16, 24, 28, 32].map((step) => ({ voice: 'timpani', step, len: 4, note: step === 24 || step === 28 ? 45 : 38, vel: 0.85 })),
  ...Array.from({ length: 16 }, (_, i) => ({ voice: 'snare', step: 24 + i / 2, len: 1, note: 0, vel: 0.15 + i * 0.03 })),
  { voice: 'cymbal', step: 0, len: 16, note: 0, vel: 0.7 }, { voice: 'cymbal', step: 32, len: 15, note: 0, vel: 1 },
];

const hz = (note) => 440 * 2 ** ((note - 69) / 12);

// The instruments. `ctx` can also be an OfflineAudioContext: that is how the sound is checked.
export function createBand(ctx, out) {
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const hall = ctx.createConvolver(), len = Math.floor(ctx.sampleRate * 1.9), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0, low = 0; i < len; i++) { low += ((Math.random() * 2 - 1) - low) * 0.35; d[i] = low * (1 - i / len) ** 3; } }
  hall.buffer = ir;
  const wet = ctx.createGain(), mix = ctx.createDynamicsCompressor();
  wet.gain.value = 0.5; mix.threshold.value = -12; mix.ratio.value = 2.5; mix.attack.value = 0.01; mix.release.value = 0.25;
  hall.connect(wet).connect(mix); mix.connect(out);
  const bus = (level, send, pan = 0) => { const g = ctx.createGain(), s = ctx.createGain(), p = ctx.createStereoPanner(); g.gain.value = level; s.gain.value = send; p.pan.value = pan; g.connect(p); p.connect(mix); p.connect(s).connect(hall); return g; };
  const B = { strings: bus(0.075, 0.5, -0.15), bass: bus(0.2, 0.15, 0.1), horn: bus(0.13, 0.55, 0.2), flute: bus(0.16, 0.6, -0.25), pluck: bus(0.13, 0.4, 0.3), timpani: bus(0.55, 0.35), snare: bus(0.2, 0.25, -0.1), cymbal: bus(0.09, 0.4) };
  // attack, hold, release, and everything is thrown away at the end
  const shape = (t, a, hold, r, vel, to) => { const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + a); g.gain.setValueAtTime(vel, t + Math.max(a, hold)); g.gain.linearRampToValueAtTime(0, t + Math.max(a, hold) + r); g.connect(to); return [g, t + Math.max(a, hold) + r]; };
  const decay = (t, d, vel, to) => { const g = ctx.createGain(); g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(0.0005, t + d); g.connect(to); return [g, t + d]; };
  const osc = (type, f, t, end, to, detune = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(to); o.start(t); o.stop(end + 0.02); return o; };
  const filter = (type, f, q, to) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; x.connect(to); return x; };
  const hiss = (t, end, to) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.connect(to); s.start(t, Math.random()); s.stop(end + 0.02); };
  const play = {
    strings(t, d, f, v) { const [g, end] = shape(t, 0.35, d, 0.5, v, B.strings), lp = filter('lowpass', 1300, 0.3, g); osc('sawtooth', f, t, end, lp, -7); osc('sawtooth', f, t, end, lp, 6); },
    bass(t, d, f, v) { const [g, end] = shape(t, 0.012, d * 0.7, 0.12, v, B.bass), lp = filter('lowpass', 900, 1, g); lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(260, t + 0.2); osc('sawtooth', f, t, end, lp); osc('triangle', f, t, end, g); },
    horn(t, d, f, v) { const [g, end] = shape(t, 0.045, d, 0.14, v, B.horn), lp = filter('lowpass', 500, 0.8, g); lp.frequency.setValueAtTime(450, t); lp.frequency.linearRampToValueAtTime(1000 + 1100 * v, t + 0.09); lp.frequency.linearRampToValueAtTime(900, t + d + 0.1); osc('sawtooth', f, t, end, lp, -4); osc('sawtooth', f, t, end, lp, 5); osc('triangle', f, t, end, g); },
    flute(t, d, f, v) { const [g, end] = shape(t, 0.07, d, 0.18, v, B.flute), o = osc('triangle', f, t, end, g), lfo = ctx.createOscillator(), depth = ctx.createGain(); osc('sine', f * 2, t, end, filter('lowpass', 1500, 0.2, g)); lfo.frequency.value = 5; depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(7, t + 0.5); lfo.connect(depth).connect(o.detune); lfo.start(t); lfo.stop(end + 0.02); },
    pluck(t, d, f, v) { const [g, end] = decay(t, 0.45, v, B.pluck); osc('triangle', f, t, end, g); osc('sine', f * 2, t, end, g); },
    timpani(t, d, f, v) { const [g, end] = decay(t, 0.75, v, B.timpani), o = osc('sine', f, t, end, g); o.frequency.setValueAtTime(f * 1.5, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06); const [h, e2] = decay(t, 0.06, v * 0.5, B.timpani); hiss(t, e2, filter('lowpass', 500, 0.5, h)); },
    snare(t, d, f, v) { const [g, end] = decay(t, 0.13, v, B.snare); hiss(t, end, filter('highpass', 1500, 0.6, filter('lowpass', 6500, 0.3, g))); const [h, e2] = decay(t, 0.07, v * 0.6, B.snare); osc('triangle', 190, t, e2, h); },
    cymbal(t, d, f, v) { const [g, end] = decay(t, 2.2, v, B.cymbal); hiss(t, end, filter('highpass', 5000, 0.4, g)); },
  };
  return (notes, t0) => { for (const n of notes) play[n.voice](t0 + n.step * STEP, n.len * STEP, hz(n.note), n.vel); };
}

// Starts at the first tap or key (browsers ask for one), stops while the page is hidden.
// The ear hears loudness by ratios, so the volume is squared.
export function createMusic() {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  let ctx = null, out = null, march = null, band = null, score = null, next = 0, timer = 0, sleep = 0;
  let made = 0, clock = -1, movedAt = 0, kickedAt = 0, back = false; // is the sound really going on?
  let wanted = false, volume = 0.4, heat = 0.35, target = 0.35;
  const should = () => wanted && volume > 0 && !document.hidden;
  // iPhones stop the sound when the page leaves the screen, and may leave it stuck or silent afterwards, even if it
  // says "running". On return it is switched off and, after a pause, on again, as a person would do with the button:
  // without a tap Safari lets an old sound go on, but not a new one start. The first tap then makes a new one, to be sure.
  const iphone = !!navigator.audioSession && navigator.maxTouchPoints > 0;
  const stuck = (ms) => ctx.currentTime === clock && performance.now() - movedAt > ms;
  const resume = () => { if (ctx && should()) ctx.resume().catch(() => {}); };
  const kick = () => { kickedAt = performance.now(); ctx.suspend().catch(() => {}).then(resume); resume(); };
  const open = () => {
    const old = ctx;
    if (old) { ctx = null; old.onstatechange = null; old.close().catch(() => {}); }
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch {} // mixes with other apps, obeys the silent switch
    made++;
    const c = ctx = new AC(); clock = -1; movedAt = performance.now(); next = 0;
    out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination); march = ctx.createGain(); march.connect(out); band = createBand(ctx, march); score ??= createScore();
    c.onstatechange = () => { if (c === ctx && c.state !== 'running' && !sleep) resume(); };
  };
  const tick = () => {
    if (!should()) return;
    if (ctx.currentTime !== clock) { clock = ctx.currentTime; movedAt = performance.now(); }
    else if (stuck(1200) && performance.now() - kickedAt > 2000) kick();
    if (ctx.state !== 'running') return;
    if (next < ctx.currentTime) next = ctx.currentTime + 0.08;
    while (next < ctx.currentTime + 0.6) { heat += Math.max(-0.2, Math.min(0.35, target - heat)); band(score.bar(heat), next); next += BAR; }
  };
  const fade = (to, s) => { const g = out.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, s); };
  function update() {
    if (!AC) return;
    if (should()) {
      if (!ctx) {
        if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
        open();
      }
      clearTimeout(sleep); sleep = 0; resume();
      fade(volume * volume * 1.6, 0.12);
      if (!timer) timer = setInterval(tick, 150);
    } else if (ctx && !sleep) {
      fade(0, 0.08); sleep = setTimeout(() => { sleep = 0; clearInterval(timer); timer = 0; ctx.suspend().catch(() => {}); }, 450);
    }
  }
  const renew = () => { open(); update(); };
  const gesture = () => {
    if (!should()) return;
    if (ctx && (stuck(1000) || (back && iphone))) renew();
    else if (ctx?.state !== 'running') update();
    back = false;
  };
  for (const k of ['touchend', 'click', 'keydown']) addEventListener(k, gesture, { passive: true, capture: true });
  let away = false;
  const moved = () => {
    if (document.hidden) { away = true; update(); return; }
    if (!away) return;
    away = false;
    if (ctx && should()) { back = true; movedAt = performance.now(); clearTimeout(sleep); fade(0, 0.02); ctx.suspend().catch(() => {}); sleep = setTimeout(update, 500); } else update();
  };
  document.addEventListener('visibilitychange', moved); addEventListener('focus', moved);
  addEventListener('pageshow', (e) => { if (e.persisted) { away = true; moved(); } });
  return {
    get state() { return { playing: should() && ctx?.state === 'running', heat, volume, text: !ctx ? 'off' : `${ctx.state} ${ctx.currentTime.toFixed(1)}s #${made}${navigator.audioSession ? ` ${navigator.audioSession.state || ''}` : ''}` }; },
    play(on) { if (wanted !== on) { wanted = on; update(); } },
    volume(v) { volume = Math.max(0, Math.min(1, v)); update(); },
    mood(x) { target = x; },
    // the march makes way for the fanfare
    fanfare() { if (!ctx || ctx.state !== 'running' || !should()) return; const g = ctx.createGain(), t = ctx.currentTime; march.gain.cancelScheduledValues(t); march.gain.setTargetAtTime(0, t, 0.1); g.connect(out); createBand(ctx, g)(FANFARE, t + 0.35); const end = t + 0.35 + BAR * 3; march.gain.setTargetAtTime(1, end, 0.5); setTimeout(() => g.disconnect(), (BAR * 3 + 4) * 1000); },
  };
}
