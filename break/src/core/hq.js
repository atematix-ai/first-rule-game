// The headquarters: stations that the store pays for, and what each level gives. Pure rules on plain data, shared
// by the single-player save and the co-op server, like gear.js. (Data: data/hq.json.)
import { choiceFx } from './story.js';
export const MAXLV = 3;
export const lv = (loop, id) => loop.hq?.[id] || 0;
export const stationOf = (D, id) => D.hq.stations.find((s) => s.id === id);
export const fxOf = (D, loop, id, k) => lv(loop, id) * (stationOf(D, id).fx[k] || 0);
export function cleanHq(D, h) { const o = {}; for (const s of D.hq.stations) { const n = h?.[s.id]; o[s.id] = Number.isInteger(n) ? Math.max(0, Math.min(MAXLV, n)) : 0; } return o; }
// a cost after the workshop's saving (never below one of anything that was asked for)
export const cheaper = (D, loop, need) => { const f = 1 - fxOf(D, loop, 'forge', 'off'), o = {}; for (const k in need) o[k] = Math.max(1, Math.ceil(need[k] * f)); return o; };
export const costOf = (D, loop, id) => stationOf(D, id)?.need[lv(loop, id)] || null;
// what the survivors bring in while the team fights: after every day that was won
export function dayIncome(D, loop) { const P = D.hq.people; return { food: fxOf(D, loop, 'kitchen', 'food') + choiceFx(D, loop, 'food'), scrap: Math.min(P.scrapMax, loop.people * P.scrapPer) }; }
