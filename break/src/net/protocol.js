// The wire format shared by the co-op server and the browser. No three.js, no DOM, no Node modules.
// Everything a client may say about play is an INPUT (buttons, stick, look angles). There is no message for
// position, damage, ammo, loot, money or mission progress: the server works those out itself.
export const VERSION = 8;
export const TICK = 60;            // simulation steps a second (same as single player)
export const SNAP_EVERY = 3;       // a state update every 3 ticks (20 a second)
export const INTERP = 0.1;         // other players and enemies are drawn this many seconds in the past
export const MAX_REWIND = 0.25;    // the furthest back a shot can be judged (lag compensation)
export const MAX_PLAYERS = 4;
export const GRACE = 90;           // seconds a dropped player's place is held
export const MAX_MSG = 4096;       // largest client message, bytes
export const LEVELS = ['d1', 'd2', 'd3', 'd4', 'd5', 'night', 'arena', 'scav', 'day', 'raid', 'deal'];
export const CHARS = ['layla', 'salim', 'nour', 'yassin'];

export const BUTTONS = ['jump', 'crouch', 'dash', 'fire', 'alt', 'melee', 'reload', 'use', 'p1', 'p2', 'p3', 'p4', 'next', 'prev', 'heal', 'mode', 'cover', 'ammo'];
const r = (x, k) => Math.round(x * k) / k;

// one tick of input -> [bits, mx, mz, yaw, pitch, weapon slot or -1]
export function packInput(i) {
  let b = 0; BUTTONS.forEach((k, n) => { if (i[k]) b |= 1 << n; });
  return [b, r(i.mx || 0, 100), r(i.mz || 0, 100), r(i.yaw || 0, 1e4), r(i.pitch || 0, 1e4), i.wslot ?? -1];
}
const num = (x, lo, hi) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : null);
// the inverse, trusting nothing: null when the shape is wrong, every number clamped to what a real pad can send
export function unpackInput(a) {
  if (!Array.isArray(a) || a.length !== 6) return null;
  const b = a[0]; if (!Number.isInteger(b) || b < 0 || b >= 1 << BUTTONS.length) return null;
  const mx = num(a[1], -1, 1), mz = num(a[2], -1, 1), yaw = num(a[3], -1e5, 1e5), pitch = num(a[4], -1.55, 1.55), ws = a[5];
  if (mx == null || mz == null || yaw == null || pitch == null || !Number.isInteger(ws) || ws < -1 || ws > 7) return null;
  const o = { mx, mz, yaw, pitch }; BUTTONS.forEach((k, n) => { o[k] = !!(b & (1 << n)); });
  if (ws >= 0) o.wslot = ws;
  return o;
}
// room codes: no letters that look like digits
export const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
export const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f\u007f<>&"'`\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 16);

// Events the local player already saw from their own prediction: the server's copy is dropped for them.
export const PREDICTED = new Set(['shot', 'reload', 'reloaded', 'shell', 'switch', 'kick', 'empty', 'vent', 'charge', 'jump', 'djump', 'land', 'slide', 'slidejump', 'dash', 'mantle', 'step', 'swing', 'mode', 'cover', 'nocover', 'rounds', 'walljump', 'slamdive', 'zipon', 'zipoff']);
