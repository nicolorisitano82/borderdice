// The flat map, drawn on a canvas: previews, room cards, and the presentation page (no Three.js here).
export const CONTINENT_COLORS = ['#c98a6b', '#7fb08a', '#7fa3c9', '#cdb46a', '#a98bc4', '#6fb3ac', '#c98497', '#98a3ae', '#b39f7d', '#8fb56f', '#b07fae'];

import { lookOf, mix, paintSea } from './styles.js';

// A small flat drawing of a map (new game form, rooms list).
export function drawMini(canvas, m, style = 'classic') {
  const look = lookOf(style);
  const ratio = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth || 120, k = (w * ratio) / m.W;
  canvas.width = w * ratio; canvas.height = Math.round(m.H * k);
  const g = canvas.getContext('2d');
  g.scale(k, k); g.lineJoin = 'round';
  canvas.style.background = look.sea ? look.back : '';
  if (look.sea) paintSea(g, m, look, CONTINENT_COLORS);
  g.strokeStyle = look.sea ? look.buoy : 'rgba(244,234,208,.75)'; g.lineWidth = Math.max(0.7, 1 / k); g.setLineDash([1.6, 1.6]);
  for (const r of m.routes) { g.beginPath(); g.moveTo(r.ax, r.ay); g.lineTo(r.bx, r.by); g.stroke(); }
  g.setLineDash([]); g.strokeStyle = look.sea ? look.line : '#12303a'; g.lineWidth = Math.max(0.5, 0.9 / k);
  for (const t of m.territories) { // (the path holds holes and islands alike)
    g.beginPath();
    for (const l of t.loops) { l.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); }
    const c = t.blocked ? '#2b3b40' : CONTINENT_COLORS[t.continent % CONTINENT_COLORS.length];
    g.fillStyle = look.sea ? mix(c, look.paper, look.wash * 0.7) : c; g.fill('evenodd'); g.stroke();
  }
  if (!m.fences) return;
  g.strokeStyle = look.sea ? look.ribbon : 'rgba(244,234,208,.9)'; g.lineWidth = Math.max(0.8, 1.6 / k); g.lineCap = 'round'; g.beginPath(); // borders between zones
  for (const [a, b] of m.fences) { g.moveTo(...a); g.lineTo(...b); }
  g.stroke();
}
