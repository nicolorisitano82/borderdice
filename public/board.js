// The 3D map: territories as raised pieces on the sea, armies as stacks with their number.
// Draws only when something changes, so a long game does not drain the battery.
import * as THREE from 'three';
import { CONTINENT_COLORS } from './mini.js';
import { lookOf, paintSea as paintWater, paintGrain } from './styles.js';
import { isArmy, drawArmy } from './armies.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const PLAYER_COLORS = { red: '#d64a3a', blue: '#3f86d8', green: '#45a25a', yellow: '#e9bd35', violet: '#9b64cc', white: '#e9e7de', neutral: '#7c898c' };
export const PLAYER_MARKS = { red: '●', blue: '■', green: '▲', yellow: '◆', violet: '★', white: '✚', neutral: '–' };
// outlines of the special forces, on a 24 x 24 grid
export const UNIT_ICONS = {
  tank: 'M2 15h20l-2 5H4zM6 10h9l2 4H5zM14 11l9-2v1.8L15.500 12.500z',
  plane: 'M11 2h2l1 7 8 4v2l-8-2-.6 5 2.600 2v1.500L12 20.500 8 21.500V20l2.600-2-.6-5-8 2v-2l8-4z',
  ship: 'M2 15h20l-3 6H5zM7 10h9v4H7zM10 5h3v4h-3z',
  sub: 'M5 12h4V7h5v5h3c3 0 5 2 5 3.500S20 19 17 19H6c-2 0-3-1-3.500-2L1 18v-5l1.500 1C3 13 4 12 5 12z',
};
// the fleets on the map, 180 x 116: a warship, and a submarine with the water over its belly
const SHAPES = {
  ship: 'M4 76H176L158 106Q156 110 150 110H32Q25 110 21 104ZM20 74V61L2 55V49L22 53H42V74ZM50 74V52H70V34H86V8H94V34H112V52H132V74ZM138 74V53H156L178 47V53L160 61V74Z',
  sub: 'M20 82L3 62V104L22 92Q32 108 52 108H138Q170 106 177 84Q172 62 140 60H116V36H92V10H76V18H84V36H72V60H52Q28 60 20 82Z',
};
const FLEET = { wide: 2.3, least: 46 }; // world units across, and never less than these pixels
const WIDTH = 26;      // world units across the map
const UP = 0.34;       // height of the land

export function createBoard(container, { onPick = () => {}, onHover = () => {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  container.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0e2c35');
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = 1.25; controls.minDistance = 6; controls.maxDistance = 60;
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
  scene.add(new THREE.HemisphereLight('#e8f4f2', '#1a3a40', 1.5));
  const sun = new THREE.DirectionalLight('#fff1d6', 2.1);
  sun.position.set(-9, 18, -8); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 12, bottom: -12, far: 50 });
  sun.shadow.bias = -0.0006;
  scene.add(sun);

  let look = lookOf(), dress = ''; // how the map is drawn: see styles.js
  let root = null, map = null, land = [], tokens = [], unit = 1, last = null, lastUi = {}, byContinent = false, hover = -1, insets = { left: 0, right: 0, top: 0, bottom: 0 };
  let dirty = true, marks = { id: '', list: [] };
  const held = new Map(); // territory -> what it still shows while an animation is on its way
  let lively = true;
  const anims = new Set(); // functions (now) => still running
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const px = (x) => (x - map.W / 2) * unit, pz = (y) => (y - map.H / 2) * unit;

  // --- number badges: one texture for each look, shared -------------------------------------------
  const badges = new Map();
  function badge(color, n, state, army) {
    const id = `${look.font || ''}${look.ring || ''}/${color}/${n}/${state}/${army}`;
    if (badges.has(id)) return badges.get(id);
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), light = ['white', 'yellow'].includes(color);
    g.beginPath(); if (look.square) g.rect(8, army ? 8 : 16, 112, army ? 112 : 98); else g.arc(64, 64, army ? 57 : 50, 0, 7); g.fillStyle = PLAYER_COLORS[color]; g.fill();
    g.lineWidth = 7; g.strokeStyle = state === 'sel' ? '#ffffff' : state === 'target' ? '#ffdf7a' : look.ring || 'rgba(8,24,30,.85)'; g.stroke();
    g.fillStyle = light ? '#10252b' : '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = (look.font || '800 $px "Avenir Next", "Helvetica Neue", sans-serif').replace('$', n > 99 ? 42 : 56); g.fillText(String(n), 64, army ? 43 : 55);
    if (army) drawArmy(g, army, 64, 90, 42); else { g.font = '700 27px sans-serif'; g.fillText(PLAYER_MARKS[color], 64, 94); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
    badges.set(id, mat);
    return mat;
  }

  // small signs next to the armies: a capital (a star in the colour of its first owner), a production centre
  const signs = new Map();
  function sign(kind, color = '') {
    const id = kind + color;
    if (signs.has(id)) return signs.get(id);
    const c = document.createElement('canvas'); c.width = c.height = 96;
    const g = c.getContext('2d'); g.lineJoin = 'round'; g.beginPath();
    if (kind === 'capital') {
      for (let i = 0; i < 10; i++) { const r = i % 2 ? 18 : 42, a = (i * Math.PI) / 5 - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](48 + Math.cos(a) * r, 50 + Math.sin(a) * r); }
      g.closePath(); g.lineWidth = 14; g.strokeStyle = '#081a20'; g.stroke(); g.lineWidth = 7; g.strokeStyle = '#ffdf7a'; g.stroke(); g.fillStyle = PLAYER_COLORS[color] || '#ffdf7a';
    } else if (UNIT_ICONS[kind]) { // a tank or an aircraft
      const p = new Path2D(UNIT_ICONS[kind]); g.scale(4, 4); g.lineWidth = 3.4; g.strokeStyle = '#081a20'; g.stroke(p); g.fillStyle = '#fff6d8'; g.fill(p); g.beginPath();
    } else { // a factory: saw-tooth roof and a chimney
      for (const [i, [x, y]] of [[12, 84], [12, 46], [32, 30], [32, 46], [52, 30], [52, 46], [66, 46], [68, 12], [80, 12], [84, 84]].entries()) g[i ? 'lineTo' : 'moveTo'](x, y);
      g.closePath(); g.lineWidth = 12; g.strokeStyle = '#081a20'; g.stroke(); g.fillStyle = '#ffdf7a';
    }
    g.fill();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }); signs.set(id, mat);
    return mat;
  }
  function showSigns(v) {
    const list = v ? [...(v.capitals || []).flatMap((t, i) => (t == null ? [] : [[t, 'capital', v.players[i].color, -1]])), ...(v.centres || []).map((t) => [t, 'centre', '', 1]), ...['tank', 'plane'].flatMap((k, i) => (v.arms?.[k] || []).flatMap((n, t) => (n ? [[t, k, '', i * 2 - 1, 1]] : [])))] : [], id = list.join();
    if (id === marks.id) return;
    for (const m of marks.list) m.removeFromParent();
    marks = { id, list: list.flatMap(([t, kind, color, side, low]) => {
      const k = tokens[t]; if (!k) return [];
      const m = new THREE.Sprite(sign(kind, color)), r = k.num.userData.size / 2.9;
      m.scale.setScalar(r * (low ? 2.1 : 1.9)); m.position.set(k.x + side * r * (low ? 1.25 : 1.6), UP + 0.3, k.z + r * (low ? 1.55 : -1.1)); m.renderOrder = 6; root.add(m); return [m];
    }) };
  }

  // --- the sea in zones, with the fleets ---
  let seas = null, water = null, fleets = { id: '', list: [] }, tinted = '';
  function zones(next) { // from seas.js, or null
    if (seas === next) return;
    if (water) { water.removeFromParent(); water.geometry.dispose(); water.material.map.dispose(); water.material.dispose(); water = null; }
    for (const f of fleets.list) f.removeFromParent();
    seas = next; fleets = { id: '', list: [] }; tinted = '';
    if (!seas || !map) return;
    berths = findBerths();
    const c = document.createElement('canvas'), k = 4; c.width = map.W * k; c.height = map.H * k;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    water = new THREE.Mesh(new THREE.PlaneGeometry(map.W * unit, map.H * unit), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    water.rotation.x = -Math.PI / 2; water.position.y = 0.012; water.renderOrder = 1; root.add(water); paintSea({});
  }
  function paintSea(ui) { // borders between zones, and a light on the ones that matter now
    const lit = ui.zones ? [...ui.zones] : [], id = `${ui.zone}/${lit}`;
    if (!water || tinted === id) return;
    tinted = id;
    const { W, H } = map, k = 4, c = water.material.map.image, g = c.getContext('2d'), own = seas.owner; g.clearRect(0, 0, c.width, c.height);
    for (let y = 0; y < H; y++) for (let x = 0; x < W;) {
      const z = own[y * W + x]; let n = 1; while (x + n < W && own[y * W + x + n] === z) n++;
      if (z < 0 && map.cells[y * W + x] < 0) { g.fillStyle = look.off; g.fillRect(x * k, y * k, n * k, k); } // land left out of the map
      else if (z >= 0 && (z === ui.zone || lit.includes(z))) { g.fillStyle = z === ui.zone ? look.here : look.reach; g.fillRect(x * k, y * k, n * k, k); }
      x += n;
    }
    g.strokeStyle = look.zone; g.lineWidth = 1.6; g.setLineDash([9, 7]); g.beginPath();
    const line = (pts) => { if (pts.length > 2) { g.moveTo(pts[0][0] * k, pts[0][1] * k); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0] * k, pts[i][1] * k); } };
    for (const pts of borders()) line(pts);
    g.stroke(); water.material.map.needsUpdate = true;
  }
  let drawn = null; // the borders as smooth lines, once for each map
  function borders() {
    if (drawn?.of === seas) return drawn.lines;
    const { W, H } = map, own = seas.owner, next = new Map(), add = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) { if (!next.has(p)) next.set(p, []); next.get(p).push(q); } }, at = (x, y) => y * (W + 1) + x;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const z = own[y * W + x]; if (z < 0) continue; if (x + 1 < W && own[y * W + x + 1] >= 0 && own[y * W + x + 1] !== z) add(at(x + 1, y), at(x + 1, y + 1)); if (y + 1 < H && own[(y + 1) * W + x] >= 0 && own[(y + 1) * W + x] !== z) add(at(x, y + 1), at(x + 1, y + 1)); }
    const lines = [], take = (a, b) => { next.set(a, next.get(a).filter((x) => x !== b)); next.set(b, next.get(b).filter((x) => x !== a)); };
    const walk = (p) => { while (next.get(p).length) { const pts = [p]; let a = p; while (next.get(a).length) { const b = next.get(a)[0]; take(a, b); pts.push(b); a = b; if (next.get(a).length !== 1) break; } const xy = pts.map((i) => [i % (W + 1), Math.floor(i / (W + 1))]); lines.push(xy.map((q, i) => { const s = xy.slice(Math.max(0, i - 3), i + 4); return i && i < xy.length - 1 ? [s.reduce((n, v) => n + v[0], 0) / s.length, s.reduce((n, v) => n + v[1], 0) / s.length] : q; })); } };
    for (const [p, l] of next) if (l.length !== 2) walk(p);
    for (const p of next.keys()) walk(p);
    drawn = { of: seas, lines };
    return lines;
  }
  const hulls = new Map();
  function hull(color, n, m, on) { // a fleet in the color of its player: ships above, submarines below, each with its number
    const id = `${color}/${n}/${m}/${on}`; if (hulls.has(id)) return hulls.get(id);
    const rows = [['ship', n], ['sub', m]].filter((r) => r[1]), c = document.createElement('canvas'); c.width = 256; c.height = 128 * rows.length;
    const g = c.getContext('2d'), pale = ['white', 'yellow'].includes(color); g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
    rows.forEach(([kind, k], i) => {
      const shape = new Path2D(SHAPES[kind]); g.save(); g.translate(10, i * 128 + 6);
      g.lineWidth = on ? 20 : 15; g.strokeStyle = on ? '#ffd45e' : '#ffffff'; g.stroke(shape);
      g.lineWidth = 7; g.strokeStyle = '#0b1c22'; g.stroke(shape); g.fillStyle = PLAYER_COLORS[color]; g.fill(shape);
      g.clip(shape); g.fillStyle = pale ? 'rgba(11,28,34,.3)' : 'rgba(0,0,0,.28)'; if (kind === 'ship') g.fillRect(0, 92, 180, 24);
      else { g.beginPath(); g.moveTo(0, 120); g.lineTo(0, 86); for (let x = 0; x < 180; x += 30) g.quadraticCurveTo(x + 15, x % 60 ? 78 : 94, x + 30, 86); g.lineTo(180, 120); g.fill(); }
      g.restore();
      if (!k || k < 0) return;
      g.beginPath(); g.arc(204, i * 128 + 66, 44, 0, 7); g.fillStyle = '#0b1c22'; g.fill(); g.lineWidth = 6; g.strokeStyle = on ? '#ffd45e' : '#ffffff'; g.stroke();
      g.fillStyle = '#ffffff'; g.font = '800 72px "Avenir Next", "Helvetica Neue", sans-serif'; g.fillText(String(k), 204, i * 128 + 70);
    });
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }); hulls.set(id, mat); return mat;
  }
  // where the fleets of each zone stand: on its water, away from the armies on the coast and from each other
  let berths = [];
  function findBerths() {
    const { W, H } = map, cells = seas.zones.map(() => []), out = [], lands = tokens.filter(Boolean);
    for (let i = 0; i < W * H; i++) if (seas.owner[i] >= 0) cells[seas.owner[i]].push(i);
    for (const Z of [...seas.zones].sort((a, b) => cells[a.id].length - cells[b.id].length)) { // small seas choose first
      let best = { n: -1e9, x: px(Z.x), z: pz(Z.y), free: 0 };
      for (const i of cells[Z.id]) {
        const cx = (i % W) + 0.5, cy = Math.floor(i / W) + 0.5, x = px(cx), z = pz(cy);
        let free = 2.6, apart = 3.4;
        for (const o of lands) free = Math.min(free, Math.hypot(o.x - x, o.z - z));
        for (const o of out) if (o) apart = Math.min(apart, Math.hypot(o.x - x, (o.z - z) * 1.15));
        const rim = Math.min(cx, W - cx, cy, H - cy) * unit, n = free + apart * 0.8 + Math.min(1.5, rim) * 0.9 + Math.min(1, map.sea[i] * unit) * 0.5 - Math.hypot(px(Z.x) - x, pz(Z.y) - z) * 0.04;
        if (n > best.n) best = { n, x, z, free };
      }
      out[Z.id] = best;
    }
    for (const a of out) a.free = Math.min(a.free, ...out.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, (a.z - b.z) * 1.15) / 2 + 0.55)); // and no wider than half the way to the next
    return out;
  }
  function showFleets(v, ui) {
    const list = seas && v?.arms ? seas.zones.flatMap((z) => { const here = (v.arms.sea[z.id] || []).map((f, p) => [p, ...f]).filter(([, a, b]) => a || b); return here.map(([p, a, b], i) => [z.id, v.players[p].color, a, b, i, here.length, ui.zone === z.id]); }) : [], id = list.join('/');
    if (fleets.id === id) return;
    for (const f of fleets.list) f.removeFromParent();
    fleets = { id, list: list.map(([z, color, a, b, i, of, on]) => { const m = new THREE.Sprite(hull(color, a, b, on)); m.userData = { z, i, of, rows: (a ? 1 : 0) + (b ? 1 : 0) }; m.renderOrder = 5; root.add(m); return m; }) };
    dirty = true;
  }
  // their size follows the zoom: on a small screen they never get too small to read
  function sizeFleets() {
    const tall = renderer.domElement.clientHeight; if (!tall) return;
    for (const m of fleets.list) {
      const { z, i, of, rows } = m.userData, b = berths[z], far = camera.position.distanceTo(new THREE.Vector3(b.x, 0.3, b.z)), pixel = (2 * far * Math.tan((camera.fov * Math.PI) / 360)) / tall;
      const room = Math.max(FLEET.wide, (b.free - 0.55) * 2), s = Math.max(FLEET.wide, Math.min(FLEET.wide * 1.7, FLEET.least * pixel, room)) * (of > 1 ? 0.8 : 1), lines = Math.ceil(of / 2), line = Math.floor(i / 2), here = line === lines - 1 && of % 2 ? 1 : 2;
      const w = (map.W * unit - s * Math.min(2, of)) / 2, h = (map.H * unit - s * lines) / 2, x = Math.max(-w, Math.min(w, b.x)), y = Math.max(-h, Math.min(h, b.z)); // all inside the table
      m.scale.set(s, (s * rows) / 2, 1); m.position.set(x + (here === 2 ? (i % 2) - 0.5 : 0) * s * 1.02, 0.3, y + (line - (lines - 1) / 2) * s * 1.1);
    }
  }

  function printed(m, names, words) { // the sea of the other looks: drawn with lines, as on paper
    const k = Math.min(8, 2048 / Math.max(m.W, m.H)), c = document.createElement('canvas'); c.width = Math.round(m.W * k); c.height = Math.round(m.H * k);
    const g = c.getContext('2d'); g.scale(k, k); paintWater(g, m, look, CONTINENT_COLORS, names, words);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    return tex;
  }
  // a band that runs inside the borders of a territory and fades away from them
  function rimOf(t, width) {
    const pos = [], col = [], way = t.loops[0].reduce((s, p, i, l) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1;
    for (const l of t.loops) {
      const n = l.length, side = l.map((p, i) => { const q = l[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || 1; return [(-dy / d) * way, (dx / d) * way]; });
      const deep = l.map((p, i) => { const a = side[(i + n - 1) % n], b = side[i], x = a[0] + b[0], y = a[1] + b[1], d = Math.hypot(x, y) || 1; return [p[0] + (x / d) * width, p[1] + (y / d) * width]; });
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        for (const [[x, y], a] of [[l[i], 1], [l[j], 1], [deep[j], 0], [l[i], 1], [deep[j], 0], [deep[i], 0]]) { pos.push(px(x), -pz(y), UP + 0.008); col.push(1, 1, 1, a); }
      }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: look.rim[2] || '#ffffff', vertexColors: true, transparent: true, opacity: look.rim[1], depthWrite: false, side: THREE.DoubleSide }));
  }

  function seaTexture(m) { // depth lines around the coasts, as on a nautical chart
    const k = 5, c = document.createElement('canvas'); c.width = m.W * k; c.height = m.H * k;
    const g = c.getContext('2d'), img = g.createImageData(c.width, c.height), d = m.sea;
    const tints = CONTINENT_COLORS.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      const fx = Math.min(m.W - 1.001, Math.max(0, x / k - 0.5)), fy = Math.min(m.H - 1.001, Math.max(0, y / k - 0.5)), i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, a = j * m.W + i;
      const s = (d[a] * (1 - u) + d[a + 1] * u) * (1 - v) + (d[a + m.W] * (1 - u) + d[a + m.W + 1] * u) * v;
      const near = Math.max(0, 1 - s / 13), line = [2.2, 4.6, 8].reduce((n, l, q) => n + Math.max(0, 1 - Math.abs(s - l) * 5) * (0.34 - q * 0.09), 0);
      const o = (y * c.width + x) * 4, t = near * near * 0.75, rgb = [18 + 42 * t + 120 * line, 58 + 62 * t + 110 * line, 70 + 58 * t + 100 * line];
      // the shallows take the continent's colour, so its extent is always visible
      const of = m.shore[Math.round(fy) * m.W + Math.round(fx)], tint = of >= 0 ? Math.max(0, Math.min(1, (2.6 - s) * 2)) * 0.9 : 0;
      for (let q = 0; q < 3; q++) img.data[o + q] = rgb[q] * (1 - tint) + (tint ? tints[of % tints.length][q] : 0) * tint;
      img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    return tex;
  }

  // style: one of styles.js; names, words: what the looks that write on the sea can write
  function setMap(m, { style = 'classic', names = [], words = {} } = {}) {
    const wear = `${style}/${names.map((n) => n.text)}/${words.secret}`;
    if (map === m && wear === dress) return;
    dress = wear; look = lookOf(style); scene.background.set(look.back);
    if (root) { scene.remove(root); root.traverse((o) => { if (o.isSprite) return; o.geometry?.dispose(); for (const mat of [o.material].flat()) { mat?.map?.dispose(); mat?.dispose(); } }); }
    zones(null); map = m; unit = WIDTH / (m.real ? Math.max(m.W, m.H * 1.6) : m.W); root = new THREE.Group(); scene.add(root); land = []; tokens = []; marks = { id: '', list: [] }; last = null; held.clear(); anims.clear(); fx.clear();
    const size = [m.W * unit, m.H * unit];
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshStandardMaterial({ map: look.sea ? printed(m, look.names ? names : [], words) : seaTexture(m), roughness: 0.85 }));
    sea.rotation.x = -Math.PI / 2; sea.receiveShadow = true; root.add(sea);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(size[0] + 0.7, 0.5, size[1] + 0.7), new THREE.MeshStandardMaterial({ color: look.frame, roughness: 0.6 }));
    frame.position.y = -0.27; root.add(frame);
    const ink = () => new THREE.LineBasicMaterial({ color: look.line, transparent: true, opacity: 0.75 }), edge = ink();
    const grain = look.grain ? new THREE.CanvasTexture(paintGrain(look)) : null;
    if (grain) { grain.colorSpace = THREE.SRGBColorSpace; grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.repeat.set(0.3, 0.3); grain.anisotropy = 8; }
    const path = (l, P) => { const p = new P(); l.forEach(([x, y], i) => p[i ? 'lineTo' : 'moveTo'](px(x), -pz(y))); return p; };
    for (const t of m.territories) {
      const shape = (t.pieces || [t.loops]).map(([out, ...holes]) => { const s = path(out, THREE.Shape); s.holes = holes.map((l) => path(l, THREE.Path)); return s; });
      const geo = new THREE.ExtrudeGeometry(shape, { depth: UP, bevelEnabled: false });
      const top = new THREE.MeshStandardMaterial({ color: '#8fa', roughness: 0.75, map: grain });
      const side = new THREE.MeshStandardMaterial({ color: new THREE.Color(CONTINENT_COLORS[t.continent % CONTINENT_COLORS.length]).multiplyScalar(0.75), roughness: 0.9 });
      const mesh = new THREE.Mesh(geo, [top, side]);
      mesh.rotation.x = -Math.PI / 2; mesh.castShadow = mesh.receiveShadow = true; mesh.userData.t = t.id;
      const border = look.neon ? ink() : edge; mesh.userData.border = border;
      if (look.rim) { mesh.userData.rim = rimOf(t, look.rim[0]); mesh.add(mesh.userData.rim); }
      for (const l of t.loops) {
        const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(l.map(([x, y]) => new THREE.Vector3(px(x), -pz(y), UP + 0.012))), border);
        mesh.add(line);
      }
      root.add(mesh); land.push(mesh);
      if (t.blocked) { // mountains: nobody passes
        const rock = new THREE.MeshStandardMaterial({ color: '#5b666a', roughness: 1, flatShading: true }), s = Math.max(0.3, Math.min(0.62, t.room * unit * 0.75));
        for (const [dx, dz, q] of [[0, 0, 1], [-0.75, 0.3, 0.62], [0.7, 0.35, 0.7], [0.15, -0.6, 0.55]]) { const peak = new THREE.Mesh(new THREE.ConeGeometry(s * q * 0.8, s * q * 1.7, 5), rock); peak.position.set(px(t.x) + dx * s, UP + s * q * 0.85, pz(t.y) + dz * s); peak.rotation.y = dx * 3; peak.castShadow = true; root.add(peak); }
      }
      const r = Math.max(0.24, Math.min(0.42, t.room * unit * 0.6));
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.06, 1, 28), new THREE.MeshStandardMaterial({ roughness: 0.45 }));
      stack.castShadow = true;
      const num = new THREE.Sprite(badge('neutral', 1, ''));
      num.renderOrder = 5; num.scale.setScalar(r * 2.9); num.userData.size = r * 2.9;
      root.add(stack, num); tokens.push({ stack, num, x: px(t.x), z: pz(t.y) });
    }
    if (m.fences) { // real maps: continents touch, so a light ribbon runs along the borders between them
      const pos = [], h = UP + 0.02, r = 0.045;
      for (const [[ax, ay], [bx, by]] of m.fences) {
        const x1 = px(ax), z1 = pz(ay), x2 = px(bx), z2 = pz(by), d = Math.hypot(x2 - x1, z2 - z1) || 1, ux = ((x2 - x1) / d) * r, uz = ((z2 - z1) / d) * r, nx = -uz, nz = ux;
        const a = [x1 - ux + nx, h, z1 - uz + nz], b = [x1 - ux - nx, h, z1 - uz - nz], c = [x2 + ux - nx, h, z2 + uz - nz], e = [x2 + ux + nx, h, z2 + uz + nz];
        pos.push(...a, ...b, ...c, ...a, ...c, ...e);
      }
      const ribbon = new THREE.BufferGeometry(); ribbon.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      root.add(new THREE.Mesh(ribbon, new THREE.MeshBasicMaterial({ color: look.ribbon, side: THREE.DoubleSide })));
    }
    // sea routes: a row of buoys
    const pts = m.routes.flatMap((r) => { const n = Math.max(2, Math.round(r.d / 1.5)); return Array.from({ length: n + 1 }, (_, i) => [r.ax + ((r.bx - r.ax) * i) / n, r.ay + ((r.by - r.ay) * i) / n]); });
    const buoys = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 10), new THREE.MeshStandardMaterial({ color: look.buoy, emissive: look.glow }), pts.length);
    pts.forEach(([x, y], i) => buoys.setMatrixAt(i, new THREE.Matrix4().makeTranslation(px(x), 0.04, pz(y))));
    root.add(buoys);
    fit();
  }

  // camera above the map, slightly tilted, centred in the part of the screen the panels leave free
  // the whole map, unless the player has zoomed or moved it: then the view is theirs
  let framed = null;
  const refit = () => { const c = renderer.domElement, far = framed && framed.at.length() * 0.02; if (!framed || framed.wide !== c.clientWidth > c.clientHeight || (camera.position.distanceTo(framed.at) < far && controls.target.distanceTo(framed.to) < far)) fit(); else dirty = true; };
  function fit() {
    if (!map) return;
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    const fw = Math.max(0.3, 1 - (insets.left + insets.right) / w), fh = Math.max(0.3, 1 - (insets.top + insets.bottom) / h);
    const tan = Math.tan((camera.fov * Math.PI) / 360), H = map.H * unit;
    const dist = Math.max((map.W * unit * 0.5) / (tan * camera.aspect * fw), (H * 0.5) / (tan * fh)) * 1.01;
    const perPx = (2 * dist * tan) / h, dx = ((insets.right - insets.left) / 2) * perPx, dz = ((insets.bottom - insets.top) / 2) * perPx;
    controls.target.set(dx, 0, dz);
    controls.maxDistance = dist * 1.5;
    camera.position.set(dx, dist * 0.94, dz + dist * 0.34);
    controls.update(); dirty = true;
    framed = { at: camera.position.clone(), to: controls.target.clone(), wide: w > h };
  }

  // v: { owner, armies, players } (or null: the map alone); ui: { from, to, targets, mine, dim }
  function update(v, ui = {}) {
    last = v; lastUi = ui;
    if (!map) return;
    const c = new THREE.Color();
    showSigns(v); paintSea(ui); showFleets(v, ui);
    const unseen = new Set(v?.hidden);
    map.territories.forEach((t, i) => {
      const was = v && held.get(i), owner = was ? was.owner : v?.owner[i];
      const own = v?.players[owner]?.color || null;
      const [top] = land[i].material, sel = ui.from === i || ui.to === i, target = ui.targets?.has(i);
      c.set(byContinent || !own ? CONTINENT_COLORS[t.continent % CONTINENT_COLORS.length] : PLAYER_COLORS[own]);
      if (t.blocked) c.set('#3c484c');
      const pure = c.getHex();
      if (look.sea || (!byContinent && own)) c.lerp(new THREE.Color(look.paper), look.wash);
      if (ui.targets && !target && !sel) c.lerp(new THREE.Color(look.dim), 0.38);
      top.color.copy(c);
      const { rim, border } = land[i].userData;
      if (rim && !look.rim[2]) rim.material.color.set(pure);
      if (look.neon) border.color.set(pure);
      top.emissive.set(sel ? '#5a5032' : target ? '#3a3212' : hover === i ? '#1c2a2a' : '#000000');
      const lift = sel ? 0.16 : target ? 0.07 : 0;
      land[i].position.y = lift;
      const k = tokens[i], fogged = !was && unseen.has(i), n = was ? was.armies : fogged ? 1 : v ? v.armies[i] : 0;
      k.stack.visible = k.num.visible = !!v && !!own && (n > 0 || !!was);
      if (!k.num.visible) return;
      const h = 0.07 + 0.055 * Math.min(9, Math.sqrt(n) * 1.5);
      k.stack.scale.y = h; k.stack.position.set(k.x, UP + lift + h / 2, k.z);
      k.stack.material.color.set(PLAYER_COLORS[own]).multiplyScalar(0.72);
      k.num.material = badge(own, fogged || n < 1 ? '?' : n, sel ? 'sel' : target ? 'target' : '', isArmy(v.players[owner].army) ? v.players[owner].army : '');
      k.num.position.set(k.x, UP + lift + h + 0.1, k.z);
    });
    renderer.shadowMap.needsUpdate = true; dirty = true;
  }

  // --- animations -----------------------------------------------------------------------------------
  // What happened is shown before its result: while the soldiers march, the territories involved keep
  // the look they had (`held`), and take the new one when the blow lands. Nothing here touches the
  // game: with animations off, reduced motion or a hidden tab everything is simply shown at once.
  const still = () => !lively || calm.matches || document.hidden;
  function animate(ms, step, done = () => {}, delay = 0) {
    if (still()) { step(1); done(); dirty = true; return; }
    const t0 = performance.now() + delay;
    anims.add((now) => { if (now < t0) return true; const k = Math.min(1, (now - t0) / ms); step(k); if (k < 1) return true; done(); return false; });
  }
  let holds = 0;
  function hold(...ts) {
    if (still() || !last) return () => {};
    const id = ++holds;
    for (const t of ts) held.set(t, { id, owner: last.owner[t], armies: last.armies[t] });
    return () => { for (const t of ts) if (held.get(t)?.id === id) held.delete(t); update(last, lastUi); };
  }
  const wait = new Map(); // territory -> when the blow on it lands: a move that follows starts after that
  const fx = new THREE.Group(); scene.add(fx);
  const pawn = new THREE.LatheGeometry([[0, 0], [0.17, 0], [0.17, 0.05], [0.09, 0.1], [0.07, 0.22], [0.11, 0.27], [0.1, 0.34], [0.05, 0.39], [0, 0.4]].map(([x, y]) => new THREE.Vector2(x, y)), 18);
  const cloth = new Map(), paint = (color) => { if (!cloth.has(color)) cloth.set(color, new THREE.MeshStandardMaterial({ color: PLAYER_COLORS[color] || '#fff', roughness: 0.4, emissive: PLAYER_COLORS[color] || '#fff', emissiveIntensity: 0.25 })); return cloth.get(color); };
  const soldier = (color, x, y, z) => { const m = new THREE.Mesh(pawn, paint(color)); m.position.set(x, y, z); m.scale.setScalar(SOLDIER); m.visible = false; fx.add(m); return m; };
  const cube = new THREE.BoxGeometry(0.09, 0.09, 0.09), hoop = new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2);
  const SOLDIER = 2, TOP = UP + 0.06, ease = (k) => 1 - (1 - k) ** 3;

  function ring(t, color, size = 1.5, delay = 0) {
    const mesh = new THREE.Mesh(hoop, new THREE.MeshBasicMaterial({ color: PLAYER_COLORS[color] || '#fff', transparent: true, depthWrite: false, opacity: 0 }));
    mesh.position.set(tokens[t].x, TOP + 0.02, tokens[t].z); fx.add(mesh);
    animate(560, (k) => { mesh.scale.setScalar(0.25 + ease(k) * size); mesh.material.opacity = (1 - k) * 0.95; }, () => { mesh.removeFromParent(); mesh.material.dispose(); }, delay);
  }
  const words = new Map();
  function word(text, color) { // "+3", "−2"
    const id = `${text}/${color}`;
    if (!words.has(id)) {
      const c = document.createElement('canvas'); c.width = 160; c.height = 96;
      const g = c.getContext('2d'); g.font = '800 68px "Avenir Next", "Helvetica Neue", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = 14; g.strokeStyle = '#081a20'; g.strokeText(text, 80, 50); g.fillStyle = color; g.fillText(text, 80, 50);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; words.set(id, tex);
    }
    return words.get(id);
  }
  function float(t, text, color, delay = 0) {
    if (still()) return;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: word(text, color), depthTest: false, transparent: true, opacity: 0 })), k = tokens[t];
    s.renderOrder = 7; s.scale.set(1.25, 0.75, 1); fx.add(s);
    animate(950, (p) => { s.position.set(k.x + 0.45, UP + 0.8 + ease(p) * 0.9, k.z - 0.25); s.material.opacity = p < 0.65 ? 1 : (1 - p) / 0.35; }, () => { s.removeFromParent(); s.material.dispose(); }, delay);
  }
  function burst(t, color, n, delay = 0) {
    if (still()) return;
    const mesh = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ color: PLAYER_COLORS[color] || '#fff' }), n), o = new THREE.Object3D(), k = tokens[t];
    const bits = Array.from({ length: n }, (_, i) => ({ a: (i / n) * 6.283 + Math.random() * 0.5, v: 0.6 + Math.random() * 0.9, h: 0.7 + Math.random() * 1.1 }));
    mesh.frustumCulled = false; mesh.visible = false; fx.add(mesh);
    animate(620, (p) => {
      mesh.visible = true;
      bits.forEach((b, i) => { o.position.set(k.x + Math.cos(b.a) * b.v * p, TOP + 0.2 + b.h * 4 * p * (1 - p), k.z + Math.sin(b.a) * b.v * p); o.rotation.set(p * 9, b.a + p * 7, 0); o.scale.setScalar(1.3 * (1 - p) + 0.001); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
      mesh.instanceMatrix.needsUpdate = true;
    }, () => { mesh.removeFromParent(); mesh.material.dispose(); mesh.dispose(); }, delay);
  }
  function pulse(t, by = 0.45) {
    const k = tokens[t]; if (!k) return;
    const s = k.num.userData.size;
    animate(380, (p) => k.num.scale.setScalar(s * (1 + by * Math.sin(p * Math.PI))), () => k.num.scale.setScalar(s));
  }
  // a file of soldiers hopping from one territory to another; `reach` < 1 stops them short, at the border
  function march(from, to, color, n, { ms, reach = 1, delay = 0, back = false }, done) {
    const a = tokens[from], b = tokens[to], dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1, hops = Math.max(2, Math.round(len / 0.8));
    const men = Array.from({ length: n }, (_, i) => ({ m: soldier(color, a.x, TOP, a.z), lag: i * 0.12, side: (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.3 })), span = 1 - (n - 1) * 0.12;
    const put = (k) => { for (const { m, lag, side } of men) { const q = Math.max(0, Math.min(1, (k - lag) / span)), w = Math.sin(q * Math.PI) ** 0.5; m.visible = k > lag; m.position.set(a.x + dx * q * reach - (dz / len) * side * w, TOP + Math.abs(Math.sin(q * hops * Math.PI)) * 0.3 + Math.sin(q * Math.PI) * 0.25, a.z + dz * q * reach + (dx / len) * side * w); } };
    const gone = () => { for (const { m } of men) m.removeFromParent(); };
    animate(ms, put, () => { done(); if (back) animate(260, (k) => put(1 - k), gone); else gone(); }, delay);
  }

  // reinforcement: the new armies drop from above and the number grows when they land
  function place(t, n, color, ms = 340) {
    if (!tokens[t]) return;
    if (still() || anims.size > 60) return update(last, lastUi);
    const free = hold(t), k = tokens[t], many = Math.min(5, n);
    float(t, `+${n}`, '#ffdf7a', ms * 0.7);
    for (let i = 0; i < many; i++) {
      const a = (i / many) * 6.283, r = many > 1 ? 0.45 : 0, m = soldier(color, k.x + Math.cos(a) * r, 4, k.z + Math.sin(a) * r);
      animate(ms, (p) => { m.visible = true; m.position.y = TOP + 0.15 + (1 - p * p) * 3.4; m.scale.y = SOLDIER * (1 + 0.35 * (1 - p)); }, () => { m.removeFromParent(); if (i === many - 1) { free(); pulse(t); ring(t, color, 1.1); } }, i * 55);
    }
  }
  function raise(t, color) { if (tokens[t] && !still()) { pulse(t, 0.6); ring(t, color, 1.8); burst(t, 'yellow', 16); } } // a new production centre
  // moving armies, at the end of a turn or into a conquered territory
  function move(from, to, n, color) {
    if (!tokens[from] || !tokens[to]) return;
    const delay = Math.max(0, (wait.get(to) || 0) - performance.now()), free = delay ? () => {} : hold(from, to);
    march(from, to, color, Math.min(5, n), { ms: 620, delay }, () => { free(); pulse(to); ring(to, color, 1.1); });
  }
  // attack: soldiers charge the border, the blow lands, losses float up; the survivors go back or take the land
  function battle({ from, to, la = 0, ld = 0, taken, men = 3 }, color, foe) {
    if (!tokens[from] || !tokens[to]) return;
    const free = hold(from, to), ms = 430;
    arrow(from, to, color, 760);
    wait.set(to, performance.now() + ms + 120);
    march(from, to, color, Math.max(1, Math.min(3, men)), { ms, reach: taken ? 1 : 0.72, back: !taken }, () => {
      free();
      if (still()) return;
      if (ld) { burst(to, foe, Math.min(26, 8 + ld * 4)); float(to, `−${ld}`, '#ffb3a8'); }
      if (la) { burst(from, color, Math.min(26, 6 + la * 4)); float(from, `−${la}`, '#ffb3a8'); }
      if (!taken) return pulse(to, 0.25);
      pulse(to, 0.7); ring(to, color, 2.1); ring(to, color, 2.1, 130);
      const top = land[to]?.material[0], glow = new THREE.Color('#ffe9b0'), base = top?.emissive.clone();
      if (top) animate(520, (k) => top.emissive.copy(glow).lerp(base, ease(k)), () => update(last, lastUi));
    });
  }
  // an aircraft flies over its target and back; a fleet sails to the next zone; something blows up at sea
  const spot = (o) => (o.z != null ? berths[o.z] : tokens[o.t]);
  function unitSprite(kind, size) { const m = new THREE.Sprite(sign(kind)); m.scale.setScalar(size); m.renderOrder = 8; fx.add(m); return m; }
  function fly(from, to, n, down) {
    if (still() || (to.z != null && !seas)) return update(last, lastUi);
    const a = spot({ t: from }), b = spot(to), m = unitSprite('plane', 1.1), free = to.t != null ? hold(to.t) : () => {};
    animate(620, (k) => m.position.set(a.x + (b.x - a.x) * k, UP + 0.6 + Math.sin(k * Math.PI) * 1.4, a.z + (b.z - a.z) * k), () => {
      free(); blast(b, n ? 20 : 8); if (n) tell(b, `−${n}`);
      if (down) { m.removeFromParent(); blast({ x: b.x, z: b.z }, 26); return; }
      animate(520, (k) => m.position.set(b.x + (a.x - b.x) * k, UP + 0.6 + Math.sin(k * Math.PI) * 1.4, b.z + (a.z - b.z) * k), () => m.removeFromParent());
    });
  }
  function blast(p, n, delay = 0) {
    if (still()) return;
    const mesh = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ color: '#ffcf66' }), n), o = new THREE.Object3D(); mesh.frustumCulled = false; mesh.visible = false; fx.add(mesh);
    animate(620, (k) => { mesh.visible = true; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, r = 0.5 + (i % 3) * 0.35; o.position.set(p.x + Math.cos(a) * r * k, 0.3 + (1 + (i % 4)) * k * (1 - k), p.z + Math.sin(a) * r * k); o.scale.setScalar(1.5 * (1 - k) + 0.001); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); } mesh.instanceMatrix.needsUpdate = true; }, () => { mesh.removeFromParent(); mesh.material.dispose(); mesh.dispose(); }, delay);
  }
  function tell(p, text, color = '#ffb3a8') { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: word(text, color), depthTest: false, transparent: true })); s.renderOrder = 9; s.scale.set(1.25, 0.75, 1); fx.add(s); animate(950, (k) => { s.position.set(p.x + 0.4, 0.9 + ease(k) * 0.9, p.z - 0.25); s.material.opacity = k < 0.65 ? 1 : (1 - k) / 0.35; }, () => { s.removeFromParent(); s.material.dispose(); }); }
  function sail(z, y, kind, color) { if (still() || !seas) return; const a = spot({ z }), b = spot({ z: y }), m = new THREE.Sprite(hull(color, kind === 'ship' ? -1 : 0, kind === 'sub' ? -1 : 0, false)); m.scale.set(2.4, 1.2, 1); m.renderOrder = 8; fx.add(m); animate(700, (k) => m.position.set(a.x + (b.x - a.x) * ease(k), 0.35 + Math.abs(Math.sin(k * 9)) * 0.06, a.z + (b.z - a.z) * ease(k)), () => m.removeFromParent()); }
  function splash(z, n) { if (still() || !seas) return; const p = spot({ z }); blast(p, 24); blast(p, 16, 180); if (n) tell(p, `−${n}`); }
  function arrow(from, to, color, ms = 800) {
    const a = tokens[from], b = tokens[to];
    if (!a || !b || still()) return;
    const A = new THREE.Vector3(a.x, UP + 0.4, a.z), B = new THREE.Vector3(b.x, UP + 0.4, b.z), M = A.clone().lerp(B, 0.5);
    M.y += 0.8 + A.distanceTo(B) * 0.22;
    const geo = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(A, M, B), 30, 0.05, 8), n = geo.index.count;
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: PLAYER_COLORS[color] || '#fff', transparent: true }));
    mesh.renderOrder = 4; fx.add(mesh);
    animate(ms, (k) => { geo.setDrawRange(0, Math.floor((n * Math.min(1, k * 2)) / 3) * 3); mesh.material.opacity = k < 0.6 ? 0.8 : (1 - k) * 2; }, () => { mesh.removeFromParent(); geo.dispose(); mesh.material.dispose(); });
  }

  // --- pointer --------------------------------------------------------------------------------------
  const ray = new THREE.Raycaster(), at = new THREE.Vector2();
  function pick(e) {
    const r = renderer.domElement.getBoundingClientRect();
    at.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(at, camera);
    const t = ray.intersectObjects(land, false)[0]?.object.userData.t;
    if (t != null || !water) return t ?? -1;
    const p = ray.intersectObject(water, false)[0]?.point; if (!p) return -1;
    const x = Math.floor(p.x / unit + map.W / 2), y = Math.floor(p.z / unit + map.H / 2), z = seas.owner[y * map.W + x];
    return z >= 0 ? -2 - z : -1; // the sea zones are -2, -3, ...
  }
  function pickNear(e) { // a fleet drawn over the coast is still a fleet, unless the armies there are closer
    const r = renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3(), t = pick(e);
    const off = (p) => { v.copy(p).project(camera); return [r.left + ((v.x + 1) / 2) * r.width - e.clientX, r.top + ((1 - v.y) / 2) * r.height - e.clientY]; };
    for (const m of fleets.list) {
      const pixel = (2 * camera.position.distanceTo(m.position) * Math.tan((camera.fov * Math.PI) / 360)) / r.height, [x, y] = off(m.position);
      if (Math.abs(x) > m.scale.x / pixel / 2 || Math.abs(y) > m.scale.y / pixel / 2) continue;
      if (t >= 0 && tokens[t] && Math.hypot(...off(new THREE.Vector3(tokens[t].x, UP, tokens[t].z))) < Math.hypot(x, y)) continue;
      return -2 - m.userData.z;
    }
    return t;
  }
  let down = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, b: e.button }; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (down && down.b === 0 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7) onPick(pickNear(e), e);
    down = null;
  });
  const setHover = (t, e) => { if (t !== hover) { hover = t; renderer.domElement.style.cursor = t !== -1 ? 'pointer' : 'grab'; update(last, lastUi); } onHover(t, e); };
  renderer.domElement.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch' && !e.buttons) setHover(pickNear(e), e); });
  renderer.domElement.addEventListener('pointerleave', () => setHover(-1));
  controls.addEventListener('change', () => { dirty = true; });

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h); refit();
  }
  new ResizeObserver(resize).observe(container);
  resize();
  renderer.setAnimationLoop((now) => {
    controls.update();
    for (const f of [...anims]) { if (!f(now)) anims.delete(f); dirty = true; }
    if (dirty) { dirty = false; sizeFleets(); renderer.render(scene, camera); }
  });

  return {
    setMap, zones, fly, sail, splash, update, place, raise, move, battle, fit,
    lively(on) { lively = on; },
    get busy() { return anims.size + held.size; }, // for tests
    insets(next) { if (JSON.stringify(next) !== JSON.stringify(insets)) { insets = next; refit(); } },
    continents(on) { byContinent = on; update(last, lastUi); },
    whereSea(z) { const q = new THREE.Vector3(berths[z].x, 0.3, berths[z].z).project(camera), r = renderer.domElement.getBoundingClientRect(); return [r.left + ((q.x + 1) / 2) * r.width, r.top + ((1 - q.y) / 2) * r.height]; },
    // screen position of a territory (tests and labels)
    where(t) { const v = new THREE.Vector3(tokens[t].x, UP, tokens[t].z).project(camera), r = renderer.domElement.getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; },
  };
}
