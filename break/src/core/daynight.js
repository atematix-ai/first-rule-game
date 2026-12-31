// The survival loop, shared by single player and co-op: night = search the quarter, day = defend the cinema.
// A "loop" record is plain data {day, phase, stash, weapons, ...}. The browser keeps one in its save and the
// server keeps one per player; both change it only through settle(), at the end of a run. Quitting in the
// middle changes nothing, so a run can always be tried again and no crash can eat the stash.
import { Rng } from './rng.js';
import { cleanHq, dayIncome, fxOf } from './hq.js';
import { jobDone, jobsFor } from './jobs.js';
import { cleanEnd, newEnd, perkV, settleContract } from './endless.js';
import { choiceFx, cleanStory, settleStory } from './story.js';
import { cleanFeats, settleFeats } from './feats.js';
import { RAID } from './raid.js';
import { addItem, applyGear, bagRoom, cleanGear, fromToken, kgOf, newGear, priceOf, worn } from './gear.js';

export const GOODS = ['scrap', 'parts', 'food', 'med', 'armor', 'ap', 'fire'], ROUNDS = ['ap', 'fire'];
export const newLoop = () => newGear({ v: 2, day: 1, phase: 'night', stash: { scrap: 6, parts: 0, food: 1, med: 1, armor: 0, ap: 0, fire: 0 }, people: 0, best: 0, runs: 0, hq: {}, jobs: { day: 0, night: [], dayl: [] }, xp: 0, q: {}, ch: {}, notes: [], f: {}, raid: { day: 0, won: 0, held: {} }, end: newEnd() });
const int = (x, lo, hi, d) => (Number.isFinite(x) ? Math.max(lo, Math.min(hi, Math.floor(x))) : d);
// an old, damaged or hand-edited record becomes a usable one
export function cleanLoop(l, D) {
  const n = newLoop(); n.hq = cleanHq(D); n.jobs.day = 1; if (!l || typeof l !== 'object') return n;
  const o = { v: 2, day: int(l.day, 1, 9999, 1), phase: l.phase === 'day' ? 'day' : 'night', stash: {}, people: int(l.people, 0, 99, 0), best: int(l.best, 0, 9999, 0), runs: int(l.runs, 0, 1e9, 0) };
  for (const k of GOODS) o.stash[k] = int(l.stash?.[k], 0, 9999, 0);
  o.hq = cleanHq(D, l.hq); o.xp = int(l.xp, 0, 1e9, 0); const J = l.jobs, ids = (a, p) => (Array.isArray(a) ? [...new Set(a.filter((x) => D.hq.jobs[p].some((j) => j.id === x)))] : []); o.jobs = J && J.day === o.day ? { day: o.day, night: ids(J.night, 'night'), dayl: ids(J.dayl, 'day') } : { day: o.day, night: [], dayl: [] };
  o.end = cleanEnd(D, l.end); cleanStory(D, o, l); o.f = cleanFeats(D, l.f);
  const R = l.raid && typeof l.raid === 'object' ? l.raid : {}; o.raid = { day: int(R.day, 0, 9999, 0), won: int(R.won, 0, 9999, 0), held: {} }; for (const p of D.city.places) { const n = int(R.held?.[p.id], 0, 9999, 0); if (n) o.raid.held[p.id] = n; }
  return cleanGear(D, o, l); // (a version 1 record only had a list of weapon names)
}
// what this player carries out of the store tonight / today (a preview: nothing is taken until settle)
export function kitFor(D, loop, phase = loop.phase) {
  const K = D.loot.kit, U = D.loot.use, s = loop.stash;
  const X = (k) => choiceFx(D, loop, k); // what the finished stories left behind
  const kit = { bag: { med: Math.min(K.med, s.med), armor: Math.min(K.armor, s.armor) }, free: 0, meal: s.food >= U.mealFood, guns: {}, weapons: [], scrap: 0, parts: 0 };
  for (const k of ROUNDS) { const n = Math.min(K.rounds, s[k] || 0); if (n) kit.bag[k] = n; }
  for (const w of ['k', 'a', 'b', 'c', 'm']) { const g = worn(loop, w); if (g) { kit.guns[g.id] = { r: g.r, m: { ...g.m } }; if (w !== 'k') kit.weapons.push(g.id); } }
  const V = worn(loop, 'vest'), B = worn(loop, 'pack'); if (V && V.d > 0) kit.vest = { id: V.id, r: V.r }; if (B) kit.pack = { id: B.id, r: B.r };
  kit.free = Math.max(fxOf(D, loop, 'clinic', 'free'), kit.bag.med ? 0 : K.freeMed) + X('free'); kit.bag.med += kit.free; if (kit.meal) kit.mealHp = U.mealHp + fxOf(D, loop, 'kitchen', 'meal') + X('meal');
  kit.pk = { back: perkV(D, loop, 'back'), heal: perkV(D, loop, 'heal') + X('heal') }; kit.plate = perkV(D, loop, 'plate'); if (phase === 'day') kit.stock = perkV(D, loop, 'stock') + X('stock'); // skills bought with seals
  if (phase === 'day') kit.door = fxOf(D, loop, 'gate', 'door') + X('door'); else kit.time = fxOf(D, loop, 'radio', 'time') + X('time');
  if (phase === 'day') { kit.scrap = Math.min(s.scrap, Math.floor(U.scrapMax / U.scrapPer)); kit.parts = Math.min(s.parts, U.partMax); kit.people = loop.people; }
  return kit;
}
// powers won in the story come along
export const powersFor = (done = {}) => ['burn', 'silence', 'float', 'mirror'].filter((p, i) => done['d' + (i + 1)]);
// what a friend who comes along carries: more as the days get harder, never the player's own things
export const matesKit = (day) => ({ bag: { med: day > 5 ? 2 : 1 }, weapons: day > 3 ? ['pulse'] : [] });
export function equip(sim, P, kit, powers = []) {
  const L = sim.D.loot; P.bag = { ...kit.bag }; P.medCd = 0; P.armor = 0; P.loot = [];
  applyGear(sim, P, { w: kit.guns || {}, vest: kit.vest || null, pack: kit.pack || null, ...(kit.pk?.back || kit.pk?.heal ? { pk: kit.pk } : {}) });
  if (kit.vest) P.armor = sim.D.gear.vests[kit.vest.id].armor[kit.vest.r];
  P.armor += kit.plate || 0;
  for (const w of kit.weapons) if (sim.W[w] && !P.arsenal.owned.includes(w)) P.arsenal.owned.push(w);
  P.arsenal.owned.sort((a, b) => sim.W[a].slot - sim.W[b].slot);
  for (const id in P.guns) P.arsenal.st[id].mag = P.guns[id].mag;
  for (const p of powers) if (P.pw[p]) P.pw[p].owned = true;
  if (kit.meal) { P.maxHp += kit.mealHp || L.use.mealHp; P.hp = P.maxHp; }
}
export const lootKg = (D, list) => (list || []).reduce((a, t) => { const it = fromToken(D, t); return a + (it ? kgOf(D, it) : 0); }, 0);
export { bagRoom };
export const bagKg = (D, bag) => { let kg = 0; for (const k in bag) kg += (D.loot.items[k]?.kg || 0) * bag[k]; return kg; };
// the end of a run. r: {phase, won, bag, store: already at home, found: [gear tokens], people, guest: helping in someone else's loop}. Returns {loop, lines} where lines says what changed.
export function settle(D, loop, kit, r) {
  const o = JSON.parse(JSON.stringify(loop)), gain = {}; o.runs++;
  const add = (k, n) => { if (!n) return; const b = o.stash[k]; o.stash[k] = Math.max(0, Math.min(9999, b + n)); if (o.stash[k] !== b) gain[k] = (gain[k] || 0) + o.stash[k] - b; };
  add('med', -(kit.bag.med - kit.free)); add('armor', -(kit.bag.armor || 0)); for (const k of ROUNDS) add(k, -(kit.bag[k] || 0)); if (kit.meal) add('food', -D.loot.use.mealFood);
  if (r.phase === 'day') { add('scrap', -kit.scrap); add('parts', -kit.parts); }
  const out = r.phase === 'night' || r.phase === 'raid', kept = {}; for (const k of GOODS) kept[k] = r.won || !out ? int(r.bag?.[k], 0, 999, 0) : 0;
  if (r.phase === 'night') for (const k of GOODS) kept[k] += int(r.store?.[k], 0, 999, 0);
  if (r.phase !== 'night' || kit.free) kept.med = Math.max(0, kept.med - kit.free); // the free bandage is not a way to make bandages
  for (const k of GOODS) add(k, kept[k]);
  // gear carried home: into the grid, or taken apart for scrap when the grid is full
  for (const t of r.found || []) { const it = fromToken(D, t); if (!it) continue; const q = addItem(D, o, it); if (!q) { add('scrap', Math.max(1, Math.round(priceOf(D, it) / 22))); continue; } (gain.gear ||= []).push(t); const s = it.k === 'gun' ? (D.weapons.list.find((w) => w.id === it.id).kind === 'melee' ? ['m'] : ['a', 'b', 'c']) : it.k === 'mod' ? [] : [it.k], f = s.find((x) => !o.wear[x]); if (f && !(it.k === 'gun' && s.some((x) => worn(o, x)?.id === it.id))) o.wear[f] = q.u; }
  if (kit.vest) { const v = worn(o, 'vest'); if (v) v.d = Math.max(0, v.d - 1); }
  // the board: jobs count when the run was won, once each for this day; experience for everything that was done
  const T = r.tally || {}, key = r.phase === 'day' ? 'dayl' : 'night'; let pay = 0; if (o.jobs.day !== o.day) o.jobs = { day: o.day, night: [], dayl: [] };
  if (r.won && !r.guest && !r.contract && r.tally && r.phase !== 'raid') for (const j of jobsFor(D, o.day, r.phase)) if (!o.jobs[key].includes(j.id) && jobDone(j, T)) { o.jobs[key].push(j.id); pay += j.pay; (gain.jobs ||= []).push(j.name); }
  pay += settleFeats(D, o, r, T, gain);
  const tale = r.contract ? settleContract(D, o, r, gain) : settleStory(D, o, r, gain); pay += tale;
  const xp = Math.round(((T.kill || 0) * 2 + (T.human || 0) * 3 + (T.loot || 0) * 2 + (gain.jobs?.length || 0) * 25 + (r.won ? 40 + Math.min(60, (r.contract?.day || o.day) * 4) : 10)) * (1 + perkV(D, o, 'learn') + choiceFx(D, o, 'xp'))); o.xp = Math.min(1e9, o.xp + xp); gain.xp = xp;
  if (r.contract) return { loop: o, gain, pay }; // a contract never moves the calendar
  if (r.phase === 'raid') { // neither does an attack: once a day, before the siege
    if (r.won) { pay += 60 + Math.min(o.day, 30) * 6; add('parts', 3); gain.raid = placeOf(D, r.place).name; } if (r.guest) return { loop: o, gain, pay };
    o.raid.day = o.day; if (r.won) { o.raid.won = o.day; o.raid.held[placeOf(D, r.place).id] = o.day + RAID.days; } return { loop: o, gain, pay };
  }
  if (r.phase === 'day' && r.won) { const I = dayIncome(D, o); for (const k in I) add(k, I[k]); }
  if (r.phase === 'night') { if (r.won && r.people) { o.people = Math.min(99, o.people + r.people); gain.people = r.people; } if (!r.guest) o.phase = 'day'; }
  else if (r.guest) { /* the host's day, not this player's */ }
  else if (r.won) { o.best = Math.max(o.best, o.day); o.day++; o.phase = 'night'; }
  else o.phase = 'night'; // the day is lost: another night to gather more, then the same day again
  if (o.jobs.day !== o.day) o.jobs = { day: o.day, night: [], dayl: [] };
  return { loop: o, gain, pay };
}

// ---- the plan of a day: weather, event and waves from the day number alone, so every client agrees
// n: how much of a crowd suits that weather (the storm calls more of them, the glare blinds the towers, no weight makes them easy)
const WX = [
  { id: 'clear', event: 'none', name: 'شمس حارقة', d: 'لا مفاجآت. نسخ كثيرة تأتي من الشارع البعيد.', look: { sky: 'dusty_day', fogDensity: 0.007 } },
  { id: 'dust', event: 'fog', name: 'عاصفة ترابية', d: 'الغبار يخفي النسخ حتى تقترب.', look: { sky: 'dusty_day', fogDensity: 0.034 } },
  { id: 'storm', event: 'bell', n: 0.8, name: 'مطر وأجراس', d: 'ضجيج الأبراج يستدعي المزيد.', look: { sky: 'grey_day', fogDensity: 0.014, rain: true, wet: 1 } },
  { id: 'float', event: 'float', n: 1.2, name: 'نهار بلا وزن', d: 'الجاذبية تضعف، والنسخ تهبط من السماء.', look: { sky: 'grey_day', fogDensity: 0.009 }, rule: { id: 'lowgrav', grav: 0.5 } },
  { id: 'glare', event: 'mirror', n: 0.7, name: 'وهج المرايا', d: 'بعض النسخ يردّ طلقات الأبراج.', look: { sky: 'dusty_day', fogDensity: 0.005 } },
];
// a won attack takes some of them away from the door today
export const EASED = -0.2;
export const easedToday = (loop) => loop.phase === 'day' && loop.raid?.won === loop.day;
export const raidReady = (loop) => loop.phase === 'day' && loop.raid?.day !== loop.day;
export const isFreed = (loop, place) => (loop.raid?.held?.[place] || 0) >= loop.day;
export function dayPlan(day) {
  const open = WX.slice(0, day < 2 ? 1 : day < 4 ? 2 : day < 6 ? 3 : 5), pick = (d) => (d < 2 ? 0 : new Rng('wx' + d).int(0, 99));
  let i = pick(day) % open.length; if (day > 1 && open.length > 1 && open[i].id === dayPrev(day)) i = (i + 1) % open.length;
  const W = open[i], k = Math.min(day < 12 ? day : 12 + (day - 12) * 0.6, 24), r = new Rng('day' + day), n = Math.min(5, 3 + Math.floor((day - 1) / 4)), boss = day % 5 === 0, waves = [];
  for (let w = 0; w < n; w++) {
    const f = (0.75 + 0.2 * w) * (day > 4 ? W.n || 1 : 1), m = { runner: Math.round(Math.min(26, 13 + k * 0.75) * f) }, put = (from, id, c) => { if (day >= from && r.chance(0.72)) m[id] = Math.max(1, Math.round(c * f)); };
    put(1, 'gunner', Math.min(7, 2 + k * 0.4)); put(2, 'crawler', Math.min(8, 2 + k * 0.35)); put(3, 'shield', Math.min(4, 1 + k * 0.15)); put(4, 'wasp', Math.min(8, 2 + k * 0.3));
    put(5, 'grenadier', Math.min(3, k * 0.18)); put(6, 'phantom', Math.min(4, k * 0.2)); put(7, 'caller', Math.min(2, k * 0.1)); put(8, 'twin', Math.min(3, k * 0.12));
    if (day >= 4 && w > 0) { m.guard = Math.min(5, 1 + Math.floor(k / 7) + (w > 1 ? 1 : 0)); if (day >= 6 && w > 1) m.warden = 1; if (day >= 8 && w === n - 1) m.medic = 1; }
    if (w === n - 1 || (day > 6 && w > 1)) m.brute = Math.max(1, Math.round(Math.min(4, k * 0.2)));
    waves.push(m);
  }
  if (boss) waves[n - 1].brute = (waves[n - 1].brute || 0) + 1;
  return { ...W, day, boss, scrap: 70 + Math.min(day, 20) * 4, waves, hp: Math.min(3, 1 + 0.035 * Math.max(0, day - 6)) };
}
function dayPrev(day) { return dayPlan(day - 1).id; }
const withPlace = (p, o) => (p ? { ...o, place: p.id, where: p.name, far: p.far, rich: p.rich, clones: Math.min(30, o.clones + p.risk), look: { ...o.look, ...p.look, wet: o.look.wet } } : o);
// ---- the plan of a night: weather, how many clones walk the streets, tonight's extra
// where the team can go tonight: near places first, the rest by day or by story
export const placeOf = (D, id) => D.city.places.find((p) => p.id === id) || D.city.places[0];
// how rich the drawers are there: counts as this many days further on
export const RICH = 6;
export const placeOpen = (p, day, done = {}) => day >= p.day || !!(p.done && done[p.done]);
export function nightPlan(day, place = null, freed = false) {
  const pl = nightBase(day, place); if (freed) { pl.clones = Math.max(6, Math.round(pl.clones * 0.6)); pl.freed = true; } return pl;
}
export function raidPlan(day, place) { const pl = nightBase(day, place); return { ...pl, raid: true, name: 'هجوم النهار', task: 'raid', extra: null, turn: null, sight: 1.1, hp: Math.min(3, 1 + 0.03 * Math.max(0, day - 5)), clones: Math.min(15, 7 + Math.round(day / 4) + (place?.risk || 0)), look: { ...pl.look, sky: 'dusty_day', fogDensity: 0.009, rain: false, wet: 0, air: 0.15 } }; }
// weather that turns once, somewhere in the middle of the night: the sky everyone sees, how far clones see and hear
function turnOf(day, wet, fog) {
  const r = new Rng('turn' + day); if (day < 2 || !r.chance(0.6)) return null; const at = 0.35 + r.next() * 0.25, to = wet || fog ? r.pick(['clear', wet ? 'fog' : 'rain']) : r.pick(['rain', 'fog', 'rain']);
  return { at, id: to, rain: to === 'rain', fog: to === 'fog', fogDensity: to === 'fog' ? 0.032 : 0.017, sight: to === 'fog' ? 0.65 : to === 'rain' ? 0.85 : 1 };
}
function nightBase(day, place) {
  const r = new Rng('night' + day), wet = r.chance(0.5), fog = r.chance(0.35), turn = turnOf(day, wet, fog);
  return withPlace(place, { day, name: fog ? (wet ? 'ضباب ومطر' : 'ليل ضبابي') : wet ? 'ليل ممطر' : 'ليل صافٍ', look: { rain: wet, wet: wet ? 0.45 : 0, air: fog ? 0.4 : 0.22, fogDensity: fog ? 0.032 : 0.017, rainLater: !!turn?.rain }, turn, sight: fog ? 0.65 : wet ? 0.85 : 1,
    clones: Math.min(26, 11 + day), task: ['radio', 'cut', 'save'][(day - 1) % 3], extra: day < 2 ? null : r.pick(['drop', 'hunt', 'drop', null]), hp: Math.min(3, 1 + 0.05 * Math.max(0, day - 5)) });
}
// the friend (or the rescued person) in front of you who needs a bandage more than you do
export function friendHurt(sim, P) {
  const b = P.body, G = sim.scav?.guest, L = G && G.state === 1 ? [...sim.players, G] : sim.players; let best = null, bd = 2.6 * 2.6;
  for (const Q of L) { if (Q === P || !Q.alive || Q.down || Q.hp > Q.maxHp * 0.85 || Q.hp / Q.maxHp >= P.hp / P.maxHp) continue; const dx = Q.body.p[0] - b.p[0], dz = Q.body.p[2] - b.p[2], d = dx * dx + dz * dz; if (d < bd && Math.abs(Q.body.p[1] - b.p[1]) < 1.6 && (d < 0.4 || -Math.sin(b.yaw) * dx - Math.cos(b.yaw) * dz > 0.35 * Math.sqrt(d))) { bd = d; best = Q; } }
  return best;
}
// ---- bandage and armour, used by night and day alike (players without a bag are untouched)
export function stepKit(sim, P, dt) {
  const U = sim.D.loot.use, B = P.bag; P.medCd = Math.max(0, (P.medCd || 0) - dt); if (!P.alive || P.down) return;
  if (P.inp?._p?.heal) {
    const Q = friendHurt(sim, P);
    if (Q && P.medCd <= 0 && B.med > 0) { B.med--; P.medCd = U.medCd; Q.hp = Math.min(Q.maxHp, Q.hp + U.medHeal + (P.gear?.pk?.heal || 0)); sim.emit({ t: 'heal', who: P.id, to: Q.id, p: [...Q.body.p] }); }
    else if (P.hp >= P.maxHp - 1 || P.medCd > 0) { /* nothing to heal yet */ } else if (!(B.med > 0)) sim.emit({ t: 'nomed', who: P.id });
    else { B.med--; P.medCd = U.medCd; P.hp = Math.min(P.maxHp, P.hp + U.medHeal + (P.gear?.pk?.heal || 0)); sim.emit({ t: 'heal', who: P.id, p: [...P.body.p] }); }
  }
  if (!(P.armor > 0) && B.armor > 0 && P.hurtT > U.armorDelay) { B.armor--; P.armor = U.armorHp; sim.emit({ t: 'plate', who: P.id }); }
}
