// The armies of history a player can lead: only a look, with a symbol in one colour. In a game each
// army belongs to one player. Symbols are SVG paths on a 24 by 24 square, drawn for this game;
// where two outlines of the same path overlap there is a hole.
const star = (x, y, r, k = 0.4) => 'M' + Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5, q = i % 2 ? r * k : r; return `${(x + q * Math.sin(a)).toFixed(2)} ${(y - q * Math.cos(a)).toFixed(2)}`; }).join('L') + 'Z';
const disc = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

export const ARMIES = {
  romans: ['M2.5 11.5A9.5 9.5 0 0 1 21.5 11.5H18.3A6.3 6.3 0 0 0 5.7 11.5Z', 'M7 11.5A5 5 0 0 1 17 11.5V17.5L14 22V14.5H10V22L7 17.5Z'],
  spartans: [disc(12, 12, 11) + 'M10.5 4.5H13.5L19.3 18.5H15.9L12 8.9L8.1 18.5H4.7Z'],
  vikings: ['M1 13.5C3 13.5 4 15.5 5.5 16H18.5C20 15.5 21 13.5 23 13.5C23 18.5 19.5 22 16 22H8C4.5 22 1 18.5 1 13.5Z', 'M4.5 2.5H19.5L18.3 14H5.7ZM8.6 2.5V14H10.6V2.5ZM13.4 2.5V14H15.4V2.5Z'],
  mongols: ['M7 .8C8 3 10 3.5 13 5C18.4 7.6 18.4 10 16.9 12C18.4 14 18.4 16.4 13 19C10 20.5 8 21 7 23.2L5 22.2C6 19 9 17.8 11.3 16.5C14 14.9 14 13.5 13.2 12C14 10.5 14 9.1 11.3 7.5C9 6.2 6 5 5 1.8Z', 'M5 2H6.5V22H5Z', 'M.5 11.1H19V8.6L23.8 12L19 15.4V12.9H.5Z'],
  samurai: ['M1 3C6 5 18 5 23 3V7.2H1Z', 'M4 10H20V12.8H4Z', 'M5 7.2H8V22H5Z', 'M16 7.2H19V22H16Z'],
  ottomans: ['M14.5 2.5A10 10 0 1 0 14.5 21.5A9.7 9.7 0 0 1 14.5 2.5Z', star(17.6, 12, 5)],
  napoleon: ['M.8 16.5C4 14 5 5.5 12 3.5C19 5.5 20 14 23.2 16.5C18 20.5 6 20.5 .8 16.5Z' + disc(12, 11, 3.2), disc(12, 11, 1.5)],
  british: ['M2.5 8L7.3 12L12 6L16.7 12L21.5 8L19.5 17H4.5Z', 'M4.5 18.5H19.5V21.5H4.5Z', 'M11 1H13V2.4H14.4V4.2H13V6H11V4.2H9.6V2.4H11Z'],
  germans: ['M9.8 1.5H14.2V9.8H22.5V14.2H14.2V22.5H9.8V14.2H1.5V9.8H9.8Z', 'M8.2 1.5V8.2H1.5V6.5H6.5V1.5Z', 'M15.8 1.5V8.2H22.5V6.5H17.5V1.5Z', 'M8.2 22.5V15.8H1.5V17.5H6.5V22.5Z', 'M15.8 22.5V15.8H22.5V17.5H17.5V22.5Z'],
  italians: ['M1.5 16.5C6 14.4 18 14.4 22.5 16.5C22.5 20 17.5 22 12 22C6.5 22 1.5 20 1.5 16.5Z', 'M6 13.9C6 8.6 8.5 6.5 11.7 6.5C15 6.5 17.5 8.6 17.5 13.9C14 13.2 9.5 13.2 6 13.9Z', 'M12.5 5.3C13.5 1 19.8 0 22.5 3.8C24.4 7 23.4 11.4 21 14C21.2 11.2 20.6 9.4 19 8.3C17.6 6 15.2 5 12.5 5.3Z'],
  soviets: [star(12, 12.8, 12)],
  americans: ['M2.5 3.5C6 3.8 9 3 12 1.5C15 3 18 3.8 21.5 3.5C22 12 19.5 19 12 22.8C4.5 19 2 12 2.5 3.5Z' + 'M4 9.2V10.6H20V9.2ZM6.6 12V16.8L8.6 18.8V12ZM11 12V20.6H13V12ZM15.4 12V18.8L17.4 16.8V12Z'],
  chinese: [star(8.6, 12, 8.6), star(18, 4, 3.1), star(21, 9, 3.1), star(21, 15, 3.1), star(18, 20, 3.1)],
  partisans: ['M.5 21.5L8 8.5L12.3 15.5L15.3 11.5L23.5 21.5Z', star(16.8, 5.6, 5)],
};
export const ARMY_KEYS = Object.keys(ARMIES);
export const isArmy = (a) => typeof a === 'string' && Object.hasOwn(ARMIES, a);

// Everybody gets what they asked for, unless somebody before them has it; the others get one at random.
export function dealArmies(wishes, rand = Math.random) {
  const out = wishes.map((w, i) => (isArmy(w) && wishes.indexOf(w) === i ? w : null));
  out.forEach((a, i) => { if (!a) { const free = ARMY_KEYS.filter((k) => !out.includes(k)); out[i] = free[Math.floor(rand() * free.length)]; } });
  return out;
}
export const svgOf = (a) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" fill-rule="evenodd">${ARMIES[a].map((d) => `<path d="${d}"/>`).join('')}</svg>`;
// a laurel wreath, open at the top
export const LAUREL = (() => {
  const leaf = (x, y, a) => `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(0)})" d="M0 0C4 -5 4 -12 0 -18C-4 -12 -4 -5 0 0Z"/>`;
  let out = '';
  for (const side of [-1, 1]) for (let i = 0; i < 10; i++) { const a = Math.PI - (0.12 + i * 0.25), x = 60 + side * 46 * Math.sin(a), y = 60 - 46 * Math.cos(a), turn = side * ((a * 180) / Math.PI - 90); out += leaf(x, y, turn - side * 32) + leaf(x, y, turn + side * 32); }
  return `<svg viewBox="-8 -8 136 136" aria-hidden="true" fill="currentColor">${out}</svg>`;
})();
// on a canvas, centred on x, y
export function drawArmy(g, a, x, y, size) {
  g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 24, size / 24);
  for (const d of ARMIES[a]) g.fill(new Path2D(d), 'evenodd');
  g.restore();
}
