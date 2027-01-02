// The looks of the map: colours, sea and materials. Only drawing lives here: a look never changes the rules,
// the colours of the players stay the same, and every look keeps the continents readable (shores and sides).
export const STYLES = ['classic', 'antique', 'war', 'radar', 'atlas', 'wood'];

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, t) => { const B = rgb(b); return '#' + rgb(a).map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const dice = (s) => () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) | 0; return ((s ^ (s >>> 13)) >>> 0) / 4294967296; }; // the same stains every time

// --- tools for the painters: the canvas is measured in map cells ---
const trace = (g, loops) => { for (const l of loops) { l.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); } };
function coast(g, m, width, color) { g.beginPath(); for (const t of m.territories) trace(g, t.loops); g.lineJoin = 'round'; g.lineWidth = width; g.strokeStyle = color; g.stroke(); }
function shores(g, m, tints, width, paper, t) { // the shallows take the continent's colour
  g.lineJoin = 'round'; g.lineWidth = width;
  for (const o of m.territories) { g.beginPath(); trace(g, o.loops); g.strokeStyle = mix(tints[o.continent % tints.length], paper, t); g.stroke(); }
}
function stains(g, m, rnd, color, n, strength) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * m.W, y = rnd() * m.H, r = (0.05 + rnd() * 0.14) * m.W, q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, color); q.addColorStop(1, color + '00'); g.globalAlpha = strength * rnd(); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  g.globalAlpha = 1;
}
const fill = (g, m, color) => { g.fillStyle = color; g.fillRect(0, 0, m.W, m.H); };
// names of the seas, as large as their waters allow; gives back the room they take
function write(g, names, font, color, max) {
  const boxes = []; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const { text, x, y, room } of names) {
    g.font = font.replace('$', '10'); const size = Math.min(max, (room * 1.9 * 10) / (g.measureText(text).width || 1));
    if (!text || size < 2.1) continue;
    g.font = font.replace('$', String(size)); g.fillText(text, x, y); boxes.push([x, y, g.measureText(text).width / 2, size / 2]);
  }
  return boxes;
}
// the widest free water, for a compass or a stamp
function open(m, boxes) {
  let best = null;
  for (let y = 2; y < m.H; y += 2) for (let x = 2; x < m.W; x += 2) {
    let d = Math.min(m.sea[y * m.W + x], x - 2, y - 2, m.W - x - 2, m.H - y - 2);
    for (const [bx, by, bw, bh] of boxes) d = Math.min(d, Math.hypot(Math.max(0, Math.abs(x - bx) - bw), Math.max(0, Math.abs(y - by) - bh)) - 1);
    if (!best || d > best[2]) best = [x, y, d];
  }
  return best && best[2] > 4 ? best : null;
}

// back: behind the table; paper, wash: how much the colour of the owner fades into the paper; dim: what the
// territories out of play turn to; rim: a band inside each border; line: borders; ribbon: between continents
export const LOOKS = {
  classic: { back: '#0e2c35', frame: '#0a1f27', paper: '#1d3b40', wash: 0.2, dim: '#1d3b40', line: '#0b1c22', ribbon: '#f4ead0', buoy: '#f4ead0', glow: '#6d6448', zone: 'rgba(214,240,245,.62)', off: 'rgba(8,22,28,.38)', here: 'rgba(255,226,140,.38)', reach: 'rgba(120,225,245,.2)' },
  antique: {
    back: '#2a1b10', frame: '#4a2d16', paper: '#f0dfb4', wash: 0.4, dim: '#a58c5e', line: '#4a2c12', ribbon: '#5b2c10', buoy: '#6a3a1a', glow: '#000000', zone: 'rgba(90,50,20,.6)', off: 'rgba(90,55,25,.28)', here: 'rgba(196,110,30,.4)', reach: 'rgba(70,120,140,.26)',
    rim: [1.5, 0.8], font: '700 $px "Hoefler Text", Georgia, serif', names: true,
    grain(g, n, rnd) { g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(110,70,30,${rnd() * 0.2})`; const r = 1 + rnd() * 2; g.fillRect(rnd() * n, rnd() * n, r, r); } },
    sea(g, m, tints, names, rnd) {
      fill(g, m, '#e0c999'); stains(g, m, rnd, '#a87838', 40, 0.16); stains(g, m, rnd, '#fff2cf', 30, 0.28);
      const spot = open(m, names.map((z) => [z.x, z.y, z.room, 4]));
      if (spot) { g.strokeStyle = 'rgba(120,70,30,.26)'; g.lineWidth = 0.12; for (let a = 0; a < 32; a++) { g.beginPath(); g.moveTo(spot[0], spot[1]); g.lineTo(spot[0] + Math.cos((a * Math.PI) / 16) * 400, spot[1] + Math.sin((a * Math.PI) / 16) * 400); g.stroke(); } }
      for (let k = 5; k > 1; k--) coast(g, m, k * 1.5, k % 2 ? '#b99a66' : '#dcc594');
      shores(g, m, tints, 3, '#e0c999', 0.25);
      write(g, names, 'italic $px "Hoefler Text", Georgia, serif', '#6b3f1a', 5.5);
      if (spot) {
        const r = Math.min(13, spot[2] * 0.85); g.save(); g.translate(spot[0], spot[1]); g.lineWidth = 0.14; g.strokeStyle = '#4a2c12';
        for (let k = 0; k < 16; k++) { g.rotate(Math.PI / 8); const l = r * (k % 4 === 3 ? 1 : k % 2 ? 0.7 : 0.46); for (const [s, c] of [[1, '#6a2c16'], [-1, '#ecd9a9']]) { g.beginPath(); g.moveTo(0, -l); g.lineTo(s * r * 0.11, -r * 0.13); g.lineTo(0, 0); g.closePath(); g.fillStyle = c; g.fill(); g.stroke(); } }
        g.restore();
      }
      g.strokeStyle = '#4a2c12'; g.lineWidth = 0.6; g.strokeRect(1.2, 1.2, m.W - 2.4, m.H - 2.4); g.lineWidth = 0.18; g.strokeRect(2.2, 2.2, m.W - 4.4, m.H - 4.4);
    },
  },
  war: {
    back: '#20241c', frame: '#383d2e', paper: '#e6dfc4', wash: 0.34, dim: '#8b8c74', line: '#26281f', ribbon: '#14150f', buoy: '#2b2d22', glow: '#000000', zone: 'rgba(35,45,35,.62)', off: 'rgba(40,46,34,.3)', here: 'rgba(200,120,30,.36)', reach: 'rgba(50,100,130,.24)',
    square: true, font: '700 $px "American Typewriter", "Courier New", monospace', names: true, stamp: true,
    grain(g, n) { g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); g.strokeStyle = 'rgba(30,32,20,.3)'; g.lineWidth = n / 50; const s = n / 16; g.beginPath(); for (let x = -n; x < n * 2; x += s) { g.moveTo(x, -2); g.lineTo(x + n + 4, n + 2); } g.stroke(); },
    sea(g, m, tints, names, rnd, words) {
      fill(g, m, '#b6c1ad'); stains(g, m, rnd, '#6d7b62', 30, 0.14);
      shores(g, m, tints, 3.2, '#b6c1ad', 0.15);
      g.strokeStyle = 'rgba(40,50,40,.34)'; g.lineWidth = 0.12; g.beginPath();
      for (let x = 10; x < m.W; x += 10) { g.moveTo(x, 0); g.lineTo(x, m.H); } for (let y = 10; y < m.H; y += 10) { g.moveTo(0, y); g.lineTo(m.W, y); } g.stroke();
      const boxes = write(g, names, '700 $px "American Typewriter", "Courier New", monospace', '#48563f', 4), spot = words.secret && open(m, boxes);
      if (spot) {
        const s = Math.min(6, spot[2] * 0.5); g.save(); g.translate(spot[0], spot[1]); g.rotate(-0.14); g.strokeStyle = g.fillStyle = 'rgba(165,38,28,.78)';
        g.font = `700 ${s}px "American Typewriter", "Courier New", monospace`; const w = g.measureText(words.secret).width; g.lineWidth = s * 0.11; g.strokeRect(-w / 2 - s * 0.4, -s * 0.8, w + s * 0.8, s * 1.5); g.fillText(words.secret, 0, 0); g.restore();
      }
    },
  },
  radar: {
    back: '#020a09', frame: '#06201c', paper: '#04100f', wash: 0.66, dim: '#020807', line: '#06201c', ribbon: '#e9fff8', buoy: '#8fffe0', glow: '#3fae93', zone: 'rgba(120,255,215,.5)', off: 'rgba(60,255,190,.07)', here: 'rgba(255,226,140,.34)', reach: 'rgba(80,255,210,.16)',
    rim: [1.5, 1], neon: true, font: '800 $px Menlo, Consolas, monospace', names: true,
    sea(g, m, tints, names) {
      fill(g, m, '#04100f'); const x = m.W / 2, y = m.H / 2, R = Math.hypot(x, y);
      if (g.createConicGradient) { const q = g.createConicGradient(-1.1, x, y); q.addColorStop(0, 'rgba(60,255,190,.3)'); q.addColorStop(0.0005, 'rgba(60,255,190,0)'); q.addColorStop(0.84, 'rgba(60,255,190,0)'); q.addColorStop(1, 'rgba(60,255,190,.3)'); fill(g, m, q); }
      g.strokeStyle = 'rgba(60,255,190,.2)'; g.lineWidth = 0.16; for (let r = 12; r < R; r += 14) { g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); }
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, m.H); g.moveTo(0, y); g.lineTo(m.W, y); g.stroke();
      shores(g, m, tints, 2.6, '#04100f', 0.35);
      write(g, names, '600 $px Menlo, Consolas, monospace', 'rgba(120,255,210,.62)', 3.6);
    },
  },
  atlas: {
    back: '#244a5c', frame: '#f2f5f3', paper: '#ffffff', wash: 0.13, dim: '#b9c4c6', line: '#ffffff', ribbon: '#3f3d49', buoy: '#3c7d99', glow: '#000000', zone: 'rgba(30,90,125,.55)', off: 'rgba(90,120,130,.3)', here: 'rgba(255,190,60,.5)', reach: 'rgba(40,130,190,.24)',
    ring: '#ffffff', names: true,
    sea(g, m, tints, names) {
      fill(g, m, '#cfe6ef'); for (const [w, c] of [[12, '#c3e0eb'], [8.5, '#b4d8e6'], [5.500, '#a5cfe0']]) coast(g, m, w, c);
      shores(g, m, tints, 2.8, '#ffffff', 0.1);
      write(g, names, 'italic 500 $px Georgia, serif', '#2f6f8c', 5);
    },
  },
  wood: {
    back: '#170c06', frame: '#2a160a', paper: '#5a3519', wash: 0.16, dim: '#4a2c16', line: '#1d0f07', ribbon: '#f0cf8a', buoy: '#f0cf8a', glow: '#5a4320', zone: 'rgba(240,207,138,.5)', off: 'rgba(0,0,0,.3)', here: 'rgba(255,214,120,.36)', reach: 'rgba(150,210,220,.2)',
    rim: [0.8, 0.34, '#ffebc8'], ring: '#3a2010',
    grain(g, n, rnd) { g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); g.lineWidth = n / 130; for (let i = 0; i < 46; i++) { const y = rnd() * n, w = n * 0.03 * rnd(); g.strokeStyle = `rgba(40,20,5,${0.1 + rnd() * 0.25})`; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(n / 3, y + w, (n * 2) / 3, y - w, n, y); g.stroke(); } },
    sea(g, m, tints, names, rnd) {
      const { W, H } = m, q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#65401f'); q.addColorStop(1, '#4a2a13'); fill(g, m, q);
      for (let i = 0; i < 240; i++) { const y = rnd() * H; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(W * 0.3, y + rnd() * 3 - 1.5, W * 0.6, y + rnd() * 4 - 2, W, y + rnd() * 2 - 1); g.globalAlpha = 0.1 + rnd() * 0.25; g.strokeStyle = rnd() > 0.5 ? '#2a1507' : '#9a6838'; g.lineWidth = 0.1 + rnd() * 0.35; g.stroke(); }
      g.globalAlpha = 1; coast(g, m, 5, 'rgba(20,9,3,.35)'); shores(g, m, tints, 2.4, '#3a2010', 0.22);
    },
  },
};
export const lookOf = (id) => LOOKS[id] || LOOKS.classic;

export function paintSea(g, m, look, tints, names = [], words = {}) { g.save(); look.sea(g, m, tints, names, dice(7), words); g.restore(); }
export function paintGrain(look, n = 256) { const c = document.createElement('canvas'); c.width = c.height = n; look.grain(c.getContext('2d'), n, dice(11)); return c; }
