// Paused games as files, so that an online game can go on after weeks or months. No DOM and no network here.
//
// The host's file holds the whole game, encrypted (AES-GCM): nobody can read the others' cards and missions in
// it, nor change anything. The key is inside too, once for each guest, locked with a secret that only that
// guest's file has: the game opens when at least one guest is back, and a seat opens only with its own file.
// All the files of a pause carry the same hash (SHA-256) of the host's file. Each guest's file also has the
// fingerprint of what that player could see, to compare with the first position sent when the game goes on.
import { generateMap } from './map.js';

const enc = new TextEncoder(), GAME = 'borderdice', V = 1;
const HEX = /^[0-9a-f]{64}$/, B64 = /^[A-Za-z0-9_-]+$/;
const toB64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const fromB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
// the same text for the same content, whatever the order of the keys
const canon = (x) => (Array.isArray(x) ? `[${x.map((y) => canon(y ?? null)).join()}]` : x && typeof x === 'object' ? `{${Object.keys(x).filter((k) => x[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canon(x[k])}`).join()}}` : JSON.stringify(x));
async function sha(x) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(canon(x)))), (b) => b.toString(16).padStart(2, '0')).join(''); }
const keyOf = (bytes) => crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
async function lock(key, bytes, about) { const iv = random(12); return { iv: toB64(iv), data: toB64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(about) }, await keyOf(key), bytes))) }; }
async function unlock(key, box, about) { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(box.iv), additionalData: enc.encode(about) }, await keyOf(key), fromB64(box.data))); }

export const canPause = () => !!globalThis.crypto?.subtle;
const mapPrint = (cfg) => sha(generateMap(cfg.seed, cfg.size, cfg.blocked).territories.map((t) => [t.adj, t.continent]));
// what a player could see; names and the clock do not count
export function printOf(view) { const { played, frames, saga, players, ...v } = JSON.parse(JSON.stringify(view)); return sha({ ...v, players: players.map(({ name, ...p }) => p) }); }

const headOf = (f) => ({ game: f.game, v: f.v, room: f.room, at: f.at, round: f.round, cfg: f.cfg, map: f.map, players: f.players });
const bodyOf = (f) => ({ ...headOf(f), sealed: f.sealed, locks: f.locks, ...(f.key && { key: f.key }) });
const aboutSeat = (f, seat) => `${f.room}/${f.at}/${seat}`;

// players: [{ name, kind, level, style, army }], the host first; guests: the seats of the other people; view(seat)
export async function makePause({ room, cfg, players, state, guests, view, at = Date.now() }) {
  const head = { game: GAME, v: V, room, at, round: state.round || 1, cfg, map: await mapPrint(cfg), players }, key = random(32), locks = {}, secrets = {};
  for (const k of guests) { const s = random(32); secrets[k] = toB64(s); locks[k] = await lock(s, key, aboutSeat(head, k)); }
  const host = { ...head, sealed: await lock(key, enc.encode(JSON.stringify(state)), canon(head)), locks, ...(!guests.length && { key: toB64(key) }) }; // alone with the computers: nobody else can open it
  const hash = await sha(bodyOf(host)), files = {};
  for (const k of guests) files[k] = { kind: 'player', ...head, seat: k, secret: secrets[k], seen: await printOf(view(k)), hash };
  return { host: { kind: 'host', ...host, hash }, files };
}

// a file chosen by the user, or received: null unless it is whole. `clean` checks settings and players
export async function readPause(data, clean) {
  try {
    const f = typeof data === 'string' ? JSON.parse(data) : data;
    if (f.game !== GAME || f.v !== V || !['host', 'player'].includes(f.kind) || !HEX.test(f.hash) || !HEX.test(f.map) || !/^[A-Z2-9]{8}$/.test(f.room) || !Number.isInteger(f.at) || !Number.isInteger(f.round) || !clean(f)) return null;
    const box = (b) => b && B64.test(b.iv) && B64.test(b.data);
    if (f.kind === 'player') return Number.isInteger(f.seat) && f.seat > 0 && f.seat < f.players.length && B64.test(f.secret) && HEX.test(f.seen) ? f : null;
    if (!box(f.sealed) || !f.locks || typeof f.locks !== 'object' || !Object.values(f.locks).every(box) || (f.key != null && !B64.test(f.key))) return null;
    return (await sha(bodyOf(f))) === f.hash ? f : null;
  } catch { return null; }
}
export const sameMap = async (f) => (await mapPrint(f.cfg)) === f.map; // false if the game now draws that map in another way
// the key of the game, or null if the secret is not the one of that seat
export async function openLock(f, seat, secret) { try { return await unlock(fromB64(secret), f.locks[seat], aboutSeat(f, seat)); } catch { return null; } }
export async function openGame(f, key) { return JSON.parse(new TextDecoder().decode(await unlock(key || fromB64(f.key), f.sealed, canon(headOf(f))))); }
export const passOf = ({ sealed, key, ...f }) => f; // what a host keeps to let players in later
