// A finished war on paper: the front page of a newspaper, or a treaty with signatures and seals.
// Drawn on a canvas by this file; the PDF is the picture inside the smallest PDF there is.
import { rngFrom } from './map.js';
import { drawArmy, LAUREL } from './armies.js';

const W = 1240, H = 1754; // A4 at 150 dots per inch
const INKS = { red: '#b23a2c', blue: '#2f67ab', green: '#37803f', yellow: '#b98a22', violet: '#74499c', white: '#857f70', neutral: '#777' };
const SIGNS = { red: '●', blue: '■', green: '▲', yellow: '◆', violet: '★', white: '✚', neutral: '–' };
const TEXT = 'Baskerville, "Libre Baskerville", Palatino, "Palatino Linotype", "Times New Roman", serif', HEAD = 'Didot, "Bodoni 72", "Bodoni MT", "Playfair Display", Georgia, serif', HAND = '"Snell Roundhand", "Savoye LET", "Segoe Script", "Brush Script MT", "Dancing Script", cursive';

function sheet(paper, edge) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), r = rngFrom(5); g.fillStyle = paper; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 26000; i++) { g.fillStyle = r() < 0.5 ? `rgba(90,60,20,${(r() * 0.07).toFixed(3)})` : `rgba(255,255,240,${(r() * 0.09).toFixed(3)})`; g.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2); }
  const v = g.createRadialGradient(W / 2, H / 2, 500, W / 2, H / 2, 1120); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, edge); g.fillStyle = v; g.fillRect(0, 0, W, H);
  return [c, g];
}
// writes a paragraph and returns where the next line would be; with `dry` it only measures
function wrap(g, text, x, y, w, lh, { just = false, dry = false } = {}) {
  let line = [];
  const out = (last) => {
    if (!dry) { const gap = (w - g.measureText(line.join('')).width) / (line.length - 1); if (just && !last && line.length > 3 && gap < lh * 0.75) { let q = x; for (const z of line) { g.fillText(z, q, y); q += g.measureText(z).width + gap; } } else g.fillText(line.join(' '), x, y, w); }
    y += lh; line = [];
  };
  for (const z of text.split(' ')) { if (line.length && g.measureText([...line, z].join(' ')).width > w) out(false); line.push(z); }
  if (line.length) out(true);
  return y;
}
// the largest size at which the text fits
function fit(g, text, w, font, max) { let z = max; for (; z > 12; z -= 2) { g.font = font(z); if (g.measureText(text).width <= w) break; } g.font = font(z); return z; }
function sign(g, p, x, y, size) { if (p.army) return drawArmy(g, p.army, x, y, size); g.save(); g.font = `${size * 0.8}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(SIGNS[p.color] || '●', x, y); g.restore(); }
function drawMap(g, s, x, y, w, h, tint) {
  const m = s.map, k = Math.min(w / m.W, h / m.H); g.save(); g.translate(x + (w - m.W * k) / 2, y + (h - m.H * k) / 2); g.scale(k, k); g.lineJoin = 'round';
  for (const t of m.territories) { g.beginPath(); for (const l of t.loops) { l.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](a, b)); g.closePath(); } g.fillStyle = tint(t.blocked ? -1 : s.owner[t.id]); g.fill('evenodd'); g.strokeStyle = '#2b2217'; g.lineWidth = 1.2 / k; g.stroke(); }
  g.restore();
}
const FOOT = 'Borderdice  ·  nicolorisitano82.github.io/borderdice';

export function newspaper(s) {
  const [c, g] = sheet('#eadfc3', 'rgba(110,75,25,.38)'), ink = '#221b12', it = s.lang === 'it', T = (a, b) => (it ? a : b), w = s.who[s.winner];
  const L = 70, R = W - 70, wide = R - L, rule = (y, h = 2) => g.fillRect(L, y, wide, h);
  g.fillStyle = g.strokeStyle = ink; g.font = `700 20px ${TEXT}`; g.fillText(new Date().toLocaleDateString(s.lang, { day: 'numeric', month: 'long', year: 'numeric' }), L, 62);
  g.textAlign = 'right'; g.fillText(T('EDIZIONE STRAORDINARIA', 'SPECIAL EDITION'), R, 62); g.textAlign = 'center';
  const paper = T('Corriere dei Confini', 'The Borders Courier'); fit(g, paper, wide, (z) => `900 ${z}px ${HEAD}`, 104); g.fillText(paper, W / 2, 158); rule(182, 5); rule(191, 1);
  g.font = `italic 23px ${TEXT}`; g.fillText(`${s.place}, ${T(`${s.total} territori`, `${s.total} territories`)}  ·  ${T(`giro ${s.round}`, `round ${s.round}`)}  ·  ${T('Prezzo: tre armate', 'Price: three armies')}`, W / 2, 222); rule(238, 1); rule(242, 4);
  const title = T(`Vittoria ${w.of}`, `Victory for ${w.of}`).toUpperCase(), z = fit(g, title, wide, (q) => `900 ${q}px ${HEAD}`, 120); g.fillText(title, W / 2, 264 + z * 0.86);
  let y = 264 + z * 0.86 + 54; fit(g, s.why, wide, (q) => `italic ${q}px ${TEXT}`, 34); g.fillText(s.why, W / 2, y); y += 24; rule(y, 1); y += 24;

  // what is below decides how tall the photograph can be
  const gap = 30, col = (wide - 2 * gap) / 3, rows = [];
  const fact = (f, x, top, dry) => { let q = top + 32; if (!dry) { g.font = `italic 700 19px ${TEXT}`; g.fillText(T(`GIRO ${f.round}`, `ROUND ${f.round}`), x, top); } g.font = `800 28px ${HEAD}`; q = wrap(g, f.title, x, q, col, 30, { dry }); g.font = `21px ${TEXT}`; return wrap(g, f.text, x, q + 2, col, 27, { just: true, dry }); };
  for (let i = 0; i < s.facts.length; i += 3) { const row = s.facts.slice(i, i + 3); rows.push({ row, h: Math.max(...row.map((f) => fact(f, 0, 0, true))) + 14 }); }
  const tableH = Math.max(190, 62 + s.who.length * 32), below = rows.reduce((a, r) => a + r.h, 0) + tableH + 250, h = Math.round(Math.max(330, Math.min(620, H - y - below)));

  const pw = 610, photo = document.createElement('canvas'); photo.width = pw; photo.height = h; const q = photo.getContext('2d', { willReadFrequently: true }); q.fillStyle = '#cbbd9a'; q.fillRect(0, 0, pw, h);
  const greys = ['#8d7f62', '#b0a27f', '#9d8f70', '#75684e', '#a59673', '#857857']; drawMap(q, s, 18, 18, pw - 36, h - 36, (p) => (p === s.winner ? '#3a2f20' : p < 0 ? '#c4b591' : greys[p % 6]));
  const px = q.getImageData(0, 0, pw, h).data; g.fillStyle = '#d9ccab'; g.fillRect(L, y, pw, h); g.fillStyle = ink; g.beginPath(); // halftone dots
  for (let j = 2; j < h; j += 5) for (let i = 2; i < pw; i += 5) { const a = (j * pw + i) * 4, l = (px[a] * 0.3 + px[a + 1] * 0.6 + px[a + 2] * 0.1) / 255, r = 3.3 * Math.sqrt(Math.max(0, 1 - l)); g.moveTo(L + i + r, y + j); g.arc(L + i, y + j, r, 0, 7); }
  g.fill(); g.globalAlpha = 0.28; g.drawImage(photo, L, y); g.globalAlpha = 1; g.lineWidth = 3; g.strokeRect(L, y, pw, h);
  g.font = `italic 20px ${TEXT}`; g.textAlign = 'left'; g.fillText(T(`Il fronte all'ora della resa: in scuro le terre ${w.of}.`, `The front at the hour of surrender: in dark, the lands of ${w.of}.`), L, y + h + 26, pw);

  const X = L + pw + 34, cw = R - X, mx = X + cw / 2, k = Math.min(1, (h - 190) / 320), my = y + 156 * k; // the winner
  g.strokeRect(X, y, cw, h); g.save(); g.translate(mx, my); for (let i = 0; i < 48; i++) { g.rotate(Math.PI / 24); g.fillRect(118 * k, -1.4, (i % 2 ? 16 : 28) * k, 2.8); } g.restore();
  g.beginPath(); g.arc(mx, my, 108 * k, 0, 7); g.fill(); g.fillStyle = '#eadfc3'; sign(g, w, mx, my, 140 * k); g.fillStyle = ink; g.textAlign = 'center';
  let yy = my + 148 * k + 50; fit(g, w.name, cw - 40, (f) => `900 ${f}px ${HEAD}`, 54); g.fillText(w.name, mx, yy); yy += 32; if (w.lead) { g.font = `italic 23px ${TEXT}`; g.fillText(w.lead, mx, yy, cw - 30); } yy += 40;
  const st = s.table[s.winner]; g.font = `22px ${TEXT}`;
  for (const [a, n] of [[T('Terre conquistate', 'Lands conquered'), st.won], [T('Armate abbattute', 'Armies destroyed'), st.kills], [T('Armate perdute', 'Armies lost'), st.losses]]) { if (yy > y + h - 10) break; g.textAlign = 'left'; g.fillText(a, X + 22, yy); g.textAlign = 'right'; g.fillText(String(n), R - 22, yy); yy += 31; }
  y += h + 46; rule(y, 3); rule(y + 8, 1); y += 46;

  g.textAlign = 'left'; const top = y;
  for (const { row, h: rh } of rows) { row.forEach((f, i) => fact(f, L + i * (col + gap), y, false)); y += rh; }
  for (const i of [1, 2]) g.fillRect(L + i * col + (i - 0.5) * gap, top - 18, 1, y - top);
  rule(y, 2); y += 38;

  const base = H - 100, gw = 640, gy = y + 16, gh = base - gy, most = Math.max(...s.curve.flat(), 1), at = (n) => base - (n / most) * (gh - 14), dash = [[10, 6], [3, 5], [14, 5, 3, 5], [20, 6], [6, 3]];
  g.font = `800 27px ${HEAD}`; g.fillText(T("L'andamento del fronte", 'How the front moved'), L, y); g.fillRect(L, base, gw, 2);
  const ends = []; let d = 0;
  s.who.forEach((p, i) => { const win = i === s.winner; g.beginPath(); s.curve.forEach((v, j) => g[j ? 'lineTo' : 'moveTo'](L + (j * (gw - 60)) / Math.max(1, s.curve.length - 1), at(v[i]))); g.setLineDash(win ? [] : dash[d++ % 5]); g.lineWidth = win ? 6 : 2.4; g.stroke(); g.setLineDash([]); if (s.table[i].land) ends.push([at(s.table[i].land), p]); });
  ends.sort((a, b) => a[0] - b[0]); let low = -1e9; for (const e of ends) low = e[0] = Math.max(e[0], low + 30); // no symbol over another, or under the line
  let high = base - 16; for (const e of ends.reverse()) { high = Math.min(e[0], high); sign(g, e[1], L + gw - 34, high, 28); high -= 30; }
  const tx = L + gw + 40; g.font = `800 27px ${HEAD}`; g.fillText(T('Bollettino delle armate', 'The armies, in numbers'), tx, y); g.font = `italic 18px ${TEXT}`; g.textAlign = 'right';
  const cols = [[R - 180, T('terre', 'lands')], [R - 82, T('abbattute', 'destroyed')], [R, T('perse', 'lost')]]; for (const [cx, n] of cols) g.fillText(n, cx, y + 32);
  s.who.forEach((p, i) => { const ty = y + 64 + i * 32, v = s.table[i]; g.textAlign = 'left'; sign(g, p, tx + 13, ty - 7, 25); g.font = `${i === s.winner ? 700 : 400} 21px ${TEXT}`; g.fillText(p.name, tx + 36, ty, 142); g.textAlign = 'right'; [v.land || '†', v.kills, v.losses].forEach((n, j) => g.fillText(String(n), cols[j][0], ty)); });
  rule(H - 74, 1); g.textAlign = 'center'; g.font = `italic 20px ${TEXT}`; g.fillText(FOOT, W / 2, H - 44);
  return c;
}

export async function treaty(s) {
  const [c, g] = sheet('#efe3c2', 'rgba(120,80,25,.5)'), ink = '#2c2013', gold = '#7d5d28', it = s.lang === 'it', T = (a, b) => (it ? a : b), w = s.who[s.winner], L = 150, R = W - 150, wide = R - L;
  g.strokeStyle = g.fillStyle = gold; g.lineWidth = 6; g.strokeRect(48, 48, W - 96, H - 96); g.lineWidth = 1.5; g.strokeRect(62, 62, W - 124, H - 124); g.strokeRect(70, 70, W - 140, H - 140);
  for (const [x, y] of [[59, 59], [W - 59, 59], [59, H - 59], [W - 59, H - 59]]) { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-16, -16, 32, 32); g.restore(); }
  const wreath = new Image(); wreath.src = 'data:image/svg+xml,' + encodeURIComponent(LAUREL.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg" width="420" height="420"').replace('currentColor', '#8d6a2c'));
  await wreath.decode(); g.drawImage(wreath, W / 2 - 105, 92, 210, 210); g.fillStyle = INKS[w.color]; g.beginPath(); g.arc(W / 2, 197, 52, 0, 7); g.fill(); g.fillStyle = '#fff'; sign(g, w, W / 2, 197, 66);
  g.fillStyle = ink; g.textAlign = 'center'; fit(g, T('ARMISTIZIO', 'ARMISTICE'), wide, (z) => `900 ${z}px ${HEAD}`, 112); g.fillText(T('ARMISTIZIO', 'ARMISTICE'), W / 2, 410);
  g.font = `italic 28px ${TEXT}`; let y = 460; for (const l of T([`Le potenze belligeranti, stremate da ${s.round} giri di guerra`, `e dalla perdita di ${s.lost} armate, convengono quanto segue.`], [`The warring powers, worn out by ${s.round} rounds of war`, `and by the loss of ${s.lost} armies, agree as follows.`])) { g.fillText(l, W / 2, y); y += 37; }
  const arts = [[T('Della vittoria', 'Of victory'), T(`A ${w.name}${w.lead ? `, ${w.lead},` : ''} è riconosciuta la vittoria, con ${s.land} territori su ${s.total}.`, `Victory is granted to ${w.name}${w.lead ? `, ${w.lead},` : ''} with ${s.land} territories out of ${s.total}.`)],
    ...s.facts.slice(-5).map((f) => [`${f.title}${/[!?]$/.test(f.title) ? '' : ','} ${T('giro', 'round')} ${f.round}`, f.text]), [T('Della concordia', 'Of concord'), T("I vinti conservano l'onore, i dadi e il diritto alla rivincita.", 'The defeated keep their honour, their dice and the right to a rematch.')]];
  const art = ([a, t], i, top, dry) => { g.font = `800 29px ${HEAD}`; let q = wrap(g, `Art. ${i + 1}  ·  ${a}`, L, top, wide, 34, { dry }); g.font = `25px ${TEXT}`; return wrap(g, t, L, q + 2, wide, 32, { just: true, dry }); };
  const sy = H - 340, free = sy - 70 - (y + 24), used = arts.reduce((a, x, i) => a + art(x, i, 0, true), 0), space = Math.max(4, Math.min(56, (free - used) / arts.length)); g.textAlign = 'left'; y += 24 + space / 2;
  arts.forEach((x, i) => { y = art(x, i, y, false) + space; });

  const all = s.who.filter((p) => !p.neutral), sw = wide / Math.max(3, all.length), x0 = W / 2 - (sw * all.length) / 2, seal = Math.min(46, sw * 0.3); g.textAlign = 'center'; g.font = `italic 24px ${TEXT}`; g.fillText(T(`Letto, approvato e sottoscritto. ${s.place}, giro ${s.round}.`, `Read, approved and signed. ${s.place}, round ${s.round}.`), W / 2, sy - 36, wide);
  all.forEach((p, i) => {
    const x = x0 + sw * (i + 0.5), cy = sy + 156, r = rngFrom(i + 3); g.save(); g.translate(x, sy + 48); g.rotate(-0.06 + r() * 0.08); g.fillStyle = '#1d2a55';
    const hand = (z) => `${z}px ${HAND}`, words = p.name.split(' '); // a long name is signed on two lines
    if (fit(g, p.name, sw * 0.86, hand, 52) < 30 && words.length > 1) { const half = Math.ceil(words.length / 2), two = [words.slice(0, half).join(' '), words.slice(half).join(' ')], z = fit(g, g.measureText(two[0]).width > g.measureText(two[1]).width ? two[0] : two[1], sw * 0.86, hand, 34); g.fillText(two[0], 0, -z * 0.95); g.fillText(two[1], 0, 0); } else g.fillText(p.name, 0, 0);
    g.restore();
    g.fillStyle = ink; g.fillRect(x - sw * 0.42, sy + 66, sw * 0.84, 1.5); fit(g, p.by, sw * 0.94, (z) => `${z}px ${TEXT}`, 20); g.fillText(p.by, x, sy + 92);
    g.fillStyle = INKS[p.color]; g.beginPath(); for (let k = 0; k <= 60; k++) { const a = (k / 60) * Math.PI * 2, q = seal * (1 + Math.sin(a * 5 + i * 2) * 0.065 + Math.sin(a * 9 + i) * 0.04); g[k ? 'lineTo' : 'moveTo'](x + q * Math.cos(a), cy + q * Math.sin(a)); }
    g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 8; g.shadowOffsetY = 3; g.fill(); g.shadowColor = 'transparent'; g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 3; g.beginPath(); g.arc(x, cy, seal * 0.75, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,255,255,.9)'; sign(g, p, x, cy, seal * 0.92);
  });
  g.fillStyle = ink; g.font = `italic 18px ${TEXT}`; g.fillText(FOOT, W / 2, H - 88);
  return c;
}

export const toJpeg = (canvas) => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/jpeg', 0.88));
// one A4 page with the JPEG as it is
export async function toPdf(jpeg) {
  const data = new Uint8Array(await jpeg.arrayBuffer()), parts = [], at = []; let n = 0;
  const put = (x) => { const u = typeof x === 'string' ? new TextEncoder().encode(x) : x; parts.push(u); n += u.length; }, obj = (i, body) => { at[i] = n; put(`${i} 0 obj\n${body}\nendobj\n`); };
  put('%PDF-1.4\n'); obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>'); obj(3, '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>');
  at[4] = n; put(`4 0 obj\n<</Type/XObject/Subtype/Image/Width ${W}/Height ${H}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${data.length}>>\nstream\n`); put(data); put('\nendstream\nendobj\n');
  const draw = 'q 595 0 0 842 0 0 cm /I Do Q'; obj(5, `<</Length ${draw.length}>>\nstream\n${draw}\nendstream`);
  const x = n; put(`xref\n0 6\n0000000000 65535 f \n${at.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
