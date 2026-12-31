// Gear: guns with rarity and attachments, vests, backpacks, the store's grid, the workshop and the merchant.
// Pure functions on plain data. The browser runs them for the single-player save, the co-op server runs the
// same ones on its own copy of a player's record: a client can only name an action, never a result.
import { questOf, questState } from './story.js';
import { cheaper, costOf, lv, stationOf } from './hq.js';
import { perkCost, worldEvent } from './endless.js';
import { Rng } from './rng.js';

export const WEAR = { k: 'gun', a: 'gun', b: 'gun', c: 'gun', m: 'melee', vest: 'vest', pack: 'pack' };
const isMelee = (D, id) => D.weapons.list.find((w) => w.id === id)?.kind === 'melee';
// what an item is: its data row, whatever kind it is
export const defOf = (D, it) => ({ gun: D.gear.guns, mod: D.gear.mods, vest: D.gear.vests, pack: D.gear.packs })[it.k]?.[it.id];
export const nameOf = (D, it) => (it.k === 'gun' ? D.weapons.list.find((w) => w.id === it.id)?.name : defOf(D, it)?.name) || it.id;
export const rarOf = (D, it) => (it.k === 'mod' ? defOf(D, it).r : it.r || 0);
export const kgOf = (D, it) => (defOf(D, it)?.kg || 0) + Object.values(it.m || {}).reduce((a, m) => a + D.gear.mods[m].kg, 0);
export const priceOf = (D, it) => Math.round(defOf(D, it).price * (it.k === 'mod' ? 1 : D.gear.rarity[it.r || 0].price) + Object.values(it.m || {}).reduce((a, m) => a + D.gear.mods[m].price, 0));
export const sellOf = (D, it) => Math.max(1, Math.floor(priceOf(D, it) * D.gear.sell * (it.k === 'vest' ? 0.4 + 0.6 * (it.d ?? 0) / defOf(D, it).wear : 1)));
export const bagRoom = (D, P) => D.loot.bag + (P.gear?.pack ? D.gear.packs[P.gear.pack.id].room[P.gear.pack.r] : 0) + (P.gear?.pk?.back || 0);

// ---- tokens: how one find travels in a night bag ("gun:roar:2")
export const token = (it) => `${it.k}:${it.id}:${it.r || 0}`;
export function fromToken(D, t) { const [k, id, r] = String(t).split(':'), it = { k, id, r: Math.max(0, Math.min(3, r | 0)) }; if (!defOf(D, it) || !Object.hasOwn({ gun: D.gear.guns, mod: D.gear.mods, vest: D.gear.vests, pack: D.gear.packs }[k], id)) return null; if (k === 'gun') it.m = {}; if (k === 'vest') it.d = defOf(D, it).wear; if (k === 'mod') delete it.r; return it; }
export const rollRarity = (D, die, day = 1) => { const L = D.gear.rarity.map((r, i) => [i, r.w * (i ? 1 + Math.min(day, 30) * 0.05 * i : 1)]); return die.weighted(L, (x) => x[1])[0]; };

// ---- a gun's numbers with its rarity and attachments (the shared row in weapons.json is never touched)
export function gunStats(D, id, g) {
  const B = D.weapons.list.find((w) => w.id === id); if (!B || (!g?.r && !Object.keys(g?.m || {}).length)) return B;
  const W = { ...B, recoil: { ...B.recoil } }, dm = D.gear.rarity[g.r || 0].dmg; if (W.dmg) W.dmg *= dm; if (W.dps) W.dps *= dm;
  for (const m of Object.values(g.m || {})) {
    const f = D.gear.mods[m]?.fx; if (!f) continue;
    if (f.dmg) { if (W.dmg) W.dmg *= f.dmg; if (W.dps) W.dps *= f.dmg; } if (f.head) W.head *= f.head; if (f.recoil) { W.recoil.pitch *= f.recoil; W.recoil.yaw *= f.recoil; }
    if (f.spread) for (const k of ['spread', 'spreadMove', 'spreadAir']) if (W[k]) W[k] *= f.spread; if (f.mag) W.mag = Math.ceil(W.mag * f.mag); if (f.reload) W.reload *= f.reload;
    if (f.noise) W.quiet = f.noise; if (f.adsFov) W.adsFov = f.adsFov; if (f.adsSpread) W.adsSpread = f.adsSpread; if (f.burn) W.burn = f.burn; if (f.pierce) W.pierceN = f.pierce; if (f.shield) W.noShield = true;
  }
  return W;
}
// a player's carried gear -> P.guns, read by the weapon code through gunOf()
export function applyGear(sim, P, gear) { P.gear = gear; P.guns = {}; for (const id in gear.w) P.guns[id] = gunStats(sim.D, id, gear.w[id]); }

// ---- the store's grid
const fits = (D, L, it, x, y, skip) => { const [w, h] = defOf(D, it).size, [W, H] = D.gear.grid; if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x + w > W || y + h > H) return false; const wear = Object.values(L.wear); return L.gear.every((o) => { if (o === it || o.u === skip || wear.includes(o.u)) return true; const [a, b] = defOf(D, o).size; return x + w <= o.x || o.x + a <= x || y + h <= o.y || o.y + b <= y; }); };
function place(D, L, it) { const [W, H] = D.gear.grid; if (fits(D, L, it, it.x, it.y)) return true; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (fits(D, L, it, x, y)) { it.x = x; it.y = y; return true; } return false; }
function sort(D, L) { // biggest first, best first, same kinds together
  const wear = new Set(Object.values(L.wear)), g = L.gear.filter((i) => !wear.has(i.u)), K = ['gun', 'vest', 'pack', 'mod'], area = (i) => { const [w, h] = defOf(D, i).size; return w * h; };
  g.sort((a, b) => K.indexOf(a.k) - K.indexOf(b.k) || area(b) - area(a) || rarOf(D, b) - rarOf(D, a) || (a.id < b.id ? -1 : 1) || a.u - b.u); const was = g.map((i) => [i, i.x, i.y]); for (const i of g) i.x = i.y = -1; const T = { ...L, gear: L.gear.filter((i) => wear.has(i.u)) };
  for (const i of g) { if (!place(D, T, i)) { for (const [o, x, y] of was) { o.x = x; o.y = y; } return false; } T.gear.push(i); } return true;
}
// puts an item away; false when the grid is full
export function addItem(D, L, it) { const o = { ...it, u: L.nid, x: 0, y: 0 }; if (!place(D, L, o)) return false; L.nid++; L.gear.push(o); return o; }

// ---- records: fill in, repair, and carry over saves from before gear existed
export function newGear(L) { L.gear = [{ u: 1, k: 'gun', id: 'knock', r: 0, m: {}, x: 0, y: 0 }]; L.wear = { k: 1 }; L.nid = 2; L.shop = { day: 0, got: [] }; return L; }
export function cleanGear(D, L, l) {
  newGear(L); const seen = new Set([1]), G = Array.isArray(l?.gear) ? l.gear.slice(0, 200) : null;
  if (!G) { let i = 0; for (const w of Array.isArray(l?.weapons) ? l.weapons : []) { const it = fromToken(D, `gun:${w}:0`); if (!it || w === 'knock') continue; const o = addItem(D, L, it), s = isMelee(D, w) ? 'm' : ['a', 'b', 'c'][i++]; if (o && s && !L.wear[s]) L.wear[s] = o.u; } return L; }
  L.gear = []; L.nid = Number.isSafeInteger(l.nid) && l.nid > 2 && l.nid < 1e12 ? l.nid : 2;
  for (const q of G) {
    if (!q || !Number.isSafeInteger(q.u) || q.u < 1 || (q.u > 1 && seen.has(q.u))) continue; const it = fromToken(D, `${q.k}:${q.id}:${q.r | 0}`); if (!it || ((q.u === 1) !== (q.k === 'gun' && q.id === 'knock' && q.u === 1))) continue;
    if (q.u === 1 && L.gear.some((o) => o.u === 1)) continue; seen.add(q.u);
    it.u = q.u; it.x = Number.isInteger(q.x) ? q.x : -1; it.y = Number.isInteger(q.y) ? q.y : -1;
    if (it.k === 'gun' && q.m && typeof q.m === 'object') for (const s of D.gear.guns[it.id].mods) if (Object.hasOwn(D.gear.mods, String(q.m[s])) && D.gear.mods[q.m[s]].slot === s) it.m[s] = q.m[s];
    if (it.k === 'vest') it.d = Math.max(0, Math.min(defOf(D, it).wear, q.d | 0)); L.gear.push(it); L.nid = Math.max(L.nid, it.u + 1);
  }
  if (!L.gear.some((i) => i.u === 1)) L.gear.unshift({ u: 1, k: 'gun', id: 'knock', r: 0, m: {}, x: 0, y: 0 });
  L.wear = { k: 1 }; for (const s in WEAR) { if (s === 'k') continue; const it = L.gear.find((i) => i.u === l.wear?.[s]); if (it && it.u !== 1 && canWear(D, L, it, s) && !Object.values(L.wear).includes(it.u)) L.wear[s] = it.u; }
  const all = L.gear; L.gear = []; for (const i of all) { if (!Object.values(L.wear).includes(i.u) && !place(D, L, i)) continue; L.gear.push(i); }
  const sh = l.shop; if (sh && Number.isInteger(sh.day) && Array.isArray(sh.got)) L.shop = { day: sh.day, got: [...new Set(sh.got.filter((n) => Number.isInteger(n) && n >= 0 && n < 40))] };
  return L;
}
const canWear = (D, L, it, s) => { const need = WEAR[s]; if (it.k === 'gun') { if (need !== (isMelee(D, it.id) ? 'melee' : 'gun')) return false; return !Object.entries(L.wear).some(([k, u]) => k !== s && u !== it.u && L.gear.find((o) => o.u === u)?.id === it.id && L.gear.find((o) => o.u === u)?.k === 'gun'); } return it.k === need; };
export const worn = (L, s) => L.gear.find((i) => i.u === L.wear[s]) || null;

const fxStall = (D) => stationOf(D, 'stall').fx.cut;
// ---- the merchant: today's shelf comes from the day number, so every machine sees the same one
export function stockFor(D, day, stall = 0) {
  const r = new Rng('shop' + day), G = D.gear, out = [], guns = Object.keys(G.guns).filter((g) => g !== 'knock').slice(0, Math.min(11, 3 + day)), mods = Object.keys(G.mods);
  r.shuffle(guns); r.shuffle(mods);
  for (const id of guns.slice(0, 3 + stall)) out.push({ it: { k: 'gun', id, r: rollRarity(D, r, day), m: {} } });
  for (const id of mods.slice(0, 4 + stall)) out.push({ it: { k: 'mod', id } });
  out.push({ it: { k: 'vest', id: 'vest', r: rollRarity(D, r, day), d: G.vests.vest.wear } }); out.push({ it: { k: 'pack', id: 'pack', r: rollRarity(D, r, day) } });
  for (const k in G.goods) out.push({ good: k, n: { scrap: 5, parts: 2, food: 3, med: 2, armor: 1, ap: 12, fire: 12 }[k] });
  return out.map((o, i) => ({ ...o, i, price: o.it ? Math.round(priceOf(D, o.it) * (1 - stall * fxStall(D)) * (1 - (worldEvent(D, day)?.fx.price || 0))) : G.goods[o.good] * o.n }));
}

// ---- actions. a = {op, ...}; returns {ok, loop, bank} with fresh data, or {ok:false, why}
export function act(D, loop, bank, a) {
  const L = JSON.parse(JSON.stringify(loop)), G = D.gear, no = (why) => ({ ok: false, why, loop, bank }), yes = (x = {}) => ({ ok: true, loop: L, bank, ...x });
  if (!a || typeof a !== 'object') return no('bad'); const it = Number.isSafeInteger(a.u) ? L.gear.find((i) => i.u === a.u) : null, wearOf = (u) => Object.keys(L.wear).find((s) => L.wear[s] === u);
  const pay = (need) => { const c = { ...need }, sh = c.shard || 0; delete c.shard; if (bank < sh || Object.entries(c).some(([k, n]) => (L.stash[k] || 0) < n)) return false; bank -= sh; for (const k in c) L.stash[k] -= c[k]; return true; };
  switch (a.op) {
    case 'move': if (!it) return no('gone'); { const s = wearOf(it.u); if (s === 'k' || !fits(D, L, it, a.x, a.y)) return no('nofit'); if (s) delete L.wear[s]; it.x = a.x; it.y = a.y; return yes(); }
    case 'sort': return sort(D, L) ? yes() : no('nofit');
    case 'wear': {
      if (!it || it.u === 1) return no('gone'); let s = a.s; if (s == null) { const O = it.k === 'gun' && !isMelee(D, it.id) ? ['a', 'b', 'c'] : Object.keys(WEAR).filter((k) => WEAR[k] === (it.k === 'gun' ? 'melee' : it.k)), same = O.find((k) => worn(L, k)?.k === it.k && worn(L, k)?.id === it.id); s = same || O.find((k) => !L.wear[k]) || O[0]; }
      if (!Object.hasOwn(WEAR, String(s)) || s === 'k' || !canWear(D, L, it, s)) return no('noslot'); const from = wearOf(it.u), old = worn(L, s); if (old === it) return yes();
      if (from) delete L.wear[from]; L.wear[s] = it.u; if (old) { if (from && canWear(D, L, old, from)) L.wear[from] = old.u; else if (!place(D, L, old)) return no('full'); } return yes();
    }
    case 'off': { const s = it && wearOf(it.u); if (!s || s === 'k') return no('gone'); delete L.wear[s]; return place(D, L, it) ? yes() : no('full'); }
    case 'buy': {
      const day = L.day, S = stockFor(D, day, lv(L, 'stall')), o = S[a.i]; if (L.shop.day !== day) L.shop = { day, got: [] }; if (!Number.isInteger(a.i) || !o || L.shop.got.includes(a.i)) return no('sold'); if (bank < o.price) return no('poor');
      if (o.good) L.stash[o.good] = Math.min(9999, L.stash[o.good] + o.n); else if (!addItem(D, L, o.it)) return no('full'); bank -= o.price; L.shop.got.push(a.i); return yes();
    }
    case 'sell': { if (a.good != null) { const n = a.n; if (!Object.hasOwn(G.goods, String(a.good)) || !Number.isInteger(n) || n < 1 || L.stash[a.good] < n) return no('gone'); L.stash[a.good] -= n; bank += Math.max(n >= 3 ? 1 : 0, Math.floor(G.goods[a.good] * n * G.sell)); return yes(); }
      if (!it || it.u === 1) return no('gone'); bank += sellOf(D, it); const s = wearOf(it.u); if (s) delete L.wear[s]; L.gear = L.gear.filter((i) => i !== it); return yes(); }
    case 'scrap': { if (!it || it.u === 1) return no('gone'); const v = Math.max(1, Math.round(priceOf(D, it) / 22)); L.stash.scrap = Math.min(9999, L.stash.scrap + v); L.stash.parts = Math.min(9999, L.stash.parts + Math.floor(v / 4)); const s = wearOf(it.u); if (s) delete L.wear[s]; L.gear = L.gear.filter((i) => i !== it); return yes(); }
    case 'craft': { const R = G.recipes.find((r) => r.id === a.id); if (!R) return no('bad'); if (!pay(cheaper(D, L, R.need))) return no('poor'); for (const k in R.out || {}) L.stash[k] = Math.min(9999, L.stash[k] + R.out[k]); const k = ['mod', 'vest', 'pack'].find((x) => R[x]); if (k && !addItem(D, L, fromToken(D, `${k}:${R[k]}:0`))) return no('full'); return yes(); }
    case 'mod': { // an attachment onto a gun; what was there goes back to the grid
      const g = L.gear.find((i) => i.u === a.g); if (!it || it.k !== 'mod' || !g || g.k !== 'gun') return no('gone'); const s = G.mods[it.id].slot; if (!G.guns[g.id].mods.includes(s)) return no('noslot');
      const old = g.m[s]; g.m[s] = it.id; L.gear = L.gear.filter((i) => i !== it); if (old && !addItem(D, L, { k: 'mod', id: old })) return no('full'); return yes(); }
    case 'unmod': { if (!it || it.k !== 'gun' || !Object.hasOwn(it.m, String(a.s))) return no('gone'); const m = it.m[a.s]; delete it.m[a.s]; return addItem(D, L, { k: 'mod', id: m }) ? yes() : no('full'); }
    case 'up': { if (!it || it.k === 'mod') return no('gone'); if (it.r >= 3) return no('max'); if (!pay(cheaper(D, L, G.upgrade[it.r]))) return no('poor'); it.r++; return yes(); }
    case 'hq': { const S = stationOf(D, String(a.id)); if (!S) return no('bad'); const c = costOf(D, L, S.id); if (!c) return no('max'); if (!pay(c)) return no('poor'); L.hq[S.id] = lv(L, S.id) + 1; return yes(); }
    case 'perk': { const P = D.endless.perks.find((x) => x.id === a.id); if (!P) return no('bad'); const h = L.end.perks[P.id] || 0, c = perkCost(L, P.id); if (h >= D.endless.perkMax) return no('max'); if (L.end.seals < c) return no('poor'); L.end.seals -= c; L.end.perks[P.id] = h + 1; return yes(); }
    case 'quest': { // take a story on, or bring it back and be thanked
      const Q = questOf(D, String(a.id)); if (!Q) return no('bad'); const s = questState(D, L, Q); if (s === 'new') { L.q[Q.id] = 1; return yes({ quest: 'on' }); } if (s === 'done' && Q.choice && !L.ch[Q.id] && (a.c === 'a' || a.c === 'b')) { L.ch[Q.id] = a.c; return yes({ quest: 'choice' }); } if (s !== 'back') return no('bad'); // (a story finished before there were decisions may still take one)
      if (Q.choice && a.c !== 'a' && a.c !== 'b') return no('choose');
      const g = { ...Q.gift }; if (g.gear) { if (!addItem(D, L, fromToken(D, g.gear))) return no('nofit'); delete g.gear; } bank += g.shard || 0; delete g.shard; for (const k in g) L.stash[k] = Math.min(9999, (L.stash[k] || 0) + g[k]); L.q[Q.id]++; if (Q.choice) L.ch[Q.id] = a.c; return yes({ quest: 'end' });
    }
    case 'fix': { if (!it || it.k !== 'vest') return no('gone'); const w = defOf(D, it).wear; if (it.d >= w) return no('max'); if (!pay(cheaper(D, L, G.repair))) return no('poor'); it.d = w; return yes(); }
  }
  return no('bad');
}
