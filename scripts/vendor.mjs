// Copy the browser-side libraries, with their licences, into public/vendor: the browser cannot
// resolve npm names on its own, so index.html maps them to these files.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), vendor = join(root, 'public/vendor');
const copy = (from, to) => { mkdirSync(dirname(join(vendor, to)), { recursive: true }); cpSync(join(root, 'node_modules', from), join(vendor, to), { recursive: true, filter: (f) => !/\.(map|d\.mts)$/.test(f) }); };

rmSync(vendor, { recursive: true, force: true });
for (const f of ['build/three.module.js', 'examples/jsm/controls/OrbitControls.js', 'LICENSE']) copy(`three/${f}`, `three/${f}`);
for (const p of ['core', 'nostr']) { copy(`@trystero-p2p/${p}/dist`, `trystero-${p}`); copy(`@trystero-p2p/${p}/LICENSE`, `trystero-${p}/LICENSE`); }
for (const f of ['index.js', 'LICENSE']) copy(`@noble/secp256k1/${f}`, `noble-secp256k1/${f}`);
console.log('three.js + trystero → public/vendor');
