// Ranks from experience, and which outfits a record has opened. Pure: the browser asks it for the local save,
// the co-op server for its own copy (a client can only name an outfit, the server decides if it is open).
import { featOf, featTier } from './feats.js';
export function rankOf(D, xp = 0) {
  const R = D.ranks.ranks; let i = 0; while (i + 1 < R.length && xp >= R[i + 1].xp) i++;
  const nx = R[i + 1]; return { i, name: R[i].name, next: nx ? nx.xp : null, k: nx ? (xp - R[i].xp) / (nx.xp - R[i].xp) : 1 };
}
// rec = { loop, done, endings } (single-player save or server profile)
export function fitOpen(D, rec, id) {
  const f = D.ranks.fits.find((x) => x.id === id); if (!f) return false; const n = f.need, L = rec.loop || {};
  return rankOf(D, L.xp).i >= (n.rank || 0) && (L.best || 0) >= (n.day || 0) && Object.keys(rec.done || {}).length >= (n.done || 0) && (rec.endings || []).length >= (n.end || 0) && (!n.feat || featTier(D, L, n.feat) >= 3);
}
export function needText(D, id) { const n = D.ranks.fits.find((x) => x.id === id).need; return n.rank ? `رتبة «${D.ranks.ranks[n.rank].name}»` : n.day ? `اصمد حتى النهار ${n.day}` : n.done ? `أنهِ ${n.done === 1 ? 'الحيّ الأول' : n.done + ' أحياء'}` : n.end ? 'أكمل القصة' : n.feat ? `أكمل تحدي «${featOf(D, n.feat).name}» إلى آخره` : ''; }

// Colours laid over an outfit: "night~2.0.5.1" is the outfit "night" with a jacket, trousers, trim and hair colour from the
// lists in data/ranks.json (0 keeps the outfit's own). A client may only name positions in those lists.
export const DYES = ['jacket', 'pants', 'accent', 'hair'];
export function dyeOf(D, a) { const v = DYES.map((k, i) => { const n = Number(a?.[i]); return Number.isInteger(n) && n > 0 && n <= D.ranks.dye[k].length ? n : 0; }); return v.some(Boolean) ? '~' + v.join('.') : ''; }
export function fitClean(D, rec, str) { const [id, d] = String(str).split('~'); return fitOpen(D, rec, id) ? id + dyeOf(D, (d || '').split('.')) : null; }
