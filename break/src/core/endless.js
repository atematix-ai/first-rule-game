// After the story: contracts that never run out, events that move through the city, elite clones, and lasting
// skills bought with seals. Pure rules on plain data. A contract is worked out from the record (never sent in by
// a client), the simulation counts its goal, and settle() pays for it.
import { Rng } from './rng.js';

export const newEnd = () => ({ n: 0, wins: 0, seals: 0, perks: {}, best: 0, echo: {} });
const int = (x, hi) => (Number.isFinite(x) ? Math.max(0, Math.min(hi, Math.floor(x))) : 0);
export function cleanEnd(D, e) {
  const o = newEnd(); if (!e || typeof e !== 'object') return o;
  o.n = int(e.n, 1e6); o.wins = int(e.wins, 1e6); o.seals = int(e.seals, 1e6); o.best = int(e.best, 1e5);
  for (const p of D.endless.perks) { const v = int(e.perks?.[p.id], D.endless.perkMax); if (v) o.perks[p.id] = v; }
  for (const b of D.endless.bosses) { const v = int(e.echo?.[b.id], 1e6); if (v) o.echo[b.id] = v; } return o;
}
export const tierOf = (loop) => Math.min(20, Math.floor((loop.end?.wins || 0) / 3));
export const perkV = (D, loop, id) => (loop.end?.perks?.[id] || 0) * D.endless.perks.find((p) => p.id === id).v;
export const perkCost = (loop, id) => (loop.end?.perks?.[id] || 0) + 1;

// what is going on in the city these days (every machine works it out from the day number)
export function worldEvent(D, day) {
  const E = D?.endless; if (!E || day < E.from) return null; const k = Math.floor((day - E.from) / E.span), at = (i) => new Rng('world' + i).int(0, E.events.length - 1);
  let i = k ? at(k) : 1; if (k && i === at(k - 1)) i = (i + 1) % E.events.length; return E.events[i];
}
export const eliteBase = (day) => (day < 8 ? 0 : Math.min(0.12, (day - 7) * 0.01));

// three offers: a night in the city, a day at the door, a ruler's echo. Each harder and dearer than the one before.
export function contracts(D, loop) {
  const E = D.endless, e = loop.end || newEnd(), t = tierOf(loop), out = [];
  for (let s = 0; s < 3; s++) {
    const r = new Rng(`deal${e.n}:${s}`), T = E.types.filter((x) => x.level === ['scav', 'day', 'boss'][s]), ty = T[(e.n + (s === 1 ? 1 : 0)) % T.length], tier = t + s, k = Math.min(2, Math.floor(tier / 4));
    const M = r.shuffle(E.mods.filter((m) => (!m.only || m.only.includes(ty.id)) && !m.not?.includes(ty.id)).slice()).slice(0, Math.min(3, 1 + Math.floor(tier / 3))), P = E.pay, B = s === 2 ? E.bosses[e.n % E.bosses.length] : null;
    const pr = r.pick(D.city.places), guns = Object.keys(D.gear.guns).filter((g) => g !== 'knock'), w = r.next(), rar = Math.min(3, 1 + (r.chance(0.25 + tier * 0.05) ? 1 : 0) + (r.chance(tier * 0.05) ? 1 : 0));
    const n = ty.n[k], fx = { hp: 1 + tier * 0.06, dmg: 1 + tier * 0.03, elite: 0, count: 0, clones: 0, time: 1, sight: 1, door: 1, med: 0 };
    for (const f of [ty.fx || {}, ...M.map((m) => m.fx)]) for (const q in f) if (['hp', 'dmg', 'time', 'sight', 'door'].includes(q)) fx[q] *= f[q]; else fx[q] += f[q];
    const boss = B ? D.enemies.bosses.find((b) => b.id === B.id)?.name || B.id : '';
    out.push({ key: `${e.n}:${s}`, slot: s, type: ty.id, level: B ? B.level : ty.level, space: B?.space, boss: B?.id, place: ty.level === 'scav' ? pr.id : undefined, day: Math.min(30, 8 + tier), tier, n, mods: M.map((m) => m.id), fx,
      name: ty.name + (B ? `: ${boss}` : ''), d: ty.d.replace('{n}', n).replace('{boss}', boss), goal: ty.goal,
      pay: { shard: Math.round((P.base + P.tier * tier) * (1 + P.heat * M.length) * (B ? P.echo : 1)), seals: s === 2 ? 2 : 1, gear: w < 0.2 ? `vest:vest:${rar}` : w < 0.35 ? `pack:pack:${rar}` : `gun:${r.pick(guns)}:${rar}` } });
  }
  return out;
}
// the contract's rules laid over a night's or a day's plan
export function bendNight(pl, f = {}) { return { ...pl, clones: Math.max(6, Math.min(34, pl.clones + (f.clones || 0))), sight: pl.sight * (f.sight || 1), rich: (pl.rich || 0) + (f.rich || 0), elite: (pl.elite || 0) + (f.elite || 0), human: (pl.human || 0) + (f.human || 0) }; }
export function bendDay(pl, f = {}) { const waves = pl.waves.map((w) => { const o = {}; for (const k in w) o[k] = ['brute', 'medic', 'warden'].includes(k) ? w[k] : Math.max(1, Math.round(w[k] * (1 + (f.count || 0)))); if (f.human && !o.guard) o.guard = 1; return o; }); return { ...pl, waves, elite: (pl.elite || 0) + (f.elite || 0) }; }
// waves of a siege or a stand: the day's own waves, then the last of them growing for ever
export function waveAt(pl, i) { if (pl.waves[i]) return pl.waves[i]; const L = pl.waves[pl.waves.length - 1], g = 1 + 0.12 * (i - pl.waves.length + 1), o = {}; for (const k in L) o[k] = Math.min(k === 'runner' ? 60 : 14, Math.round(L[k] * g)); return o; }

// ---- elites: an ordinary clone made stronger, marked, and worth more
export function promote(sim, e, kind) {
  const L = sim.D.endless.elites, K = L.find((x) => x.id === kind) || L[0]; if (e.def.human || e.boss || e.def.static) return e;
  e.elite = K.id; e.def = { ...e.def, speed: e.def.speed * K.speed, dmg: (e.def.dmg || 0) * K.dmg, shards: (e.def.shards || 3) * 4 }; e.hp *= K.hp; e.maxHp *= K.hp; e.scale *= K.scale; e.body.r *= K.scale; e.body.h *= K.scale; return e;
}
// one die for everything about elites, so nothing else in the world shifts when they are off
export function maybeElite(sim, e, chance) {
  if (!(chance > 0) || e.def.human || e.fly) return; const r = sim.eliteDie ||= new Rng((sim.opts.lootSeed ?? sim.opts.seed ?? 1) + ':elite'); if (r.chance(chance)) promote(sim, e, r.pick(sim.D.endless.elites).id);
}
export function eliteDown(sim, e, by) {
  if (e.elite === 'ember') sim.zones.push({ id: sim.nextId++, kind: 'fire', p: [...e.body.p], r: 2.6, t: 5, dur: 5, dps: 12 });
  if (sim.scav) { const r = sim.eliteDie ||= new Rng((sim.opts.lootSeed ?? sim.opts.seed ?? 1) + ':elite'), M = Object.keys(sim.D.gear.mods); sim.scav.bags.push({ id: sim.nextId++, p: [...e.body.p], items: [[r.chance(0.35) ? `mod:${r.pick(M)}:0` : 'med', 1], ['parts', 1]], who: by || null }); }
  sim.emit({ t: 'elitedown', kind: e.elite, p: [...e.body.p], by });
}
export function contractKit(kit, c) { if (c.fx.med) { kit.bag.med = 0; kit.free = 0; } return kit; }
// ---- the running contract: counts its goal from the simulation's own events
export class Run {
  constructor(sim, c) { this.sim = sim; this.c = c; this.k = 0; this.falls = 0; this.over = null; this.t = 0; }
  get lives() { return this.c.boss ? Math.max(0, this.sim.D.endless.lives - this.falls) : null; }
  event(e) {
    if (this.over) return; const c = this.c;
    if (e.t === 'elitedown' && c.type === 'hunt') this.k = Math.min(c.n, this.k + 1);
    if (e.t === 'stored' && c.type === 'raid') { this.kg = (this.kg || 0) + e.kg; this.k = Math.floor(this.kg + 1e-6); }
    if (e.t === 'waveclear') this.k = e.n;
    if (e.t === 'pdeath' && c.boss) this.falls++;
  }
  met() { return this.c.boss ? !!this.sim.mission?.boss?.dead : this.k >= this.c.n; }
  // an echo ends when the ruler is down or the team is; the others end with their night or day
  step(dt) { if (this.over || !this.c.boss) return; const won = this.met(); if (won || this.lives <= 0) { this.t += dt; if (this.t > 3) this.end(won); } }
  end(won) { this.over = won ? 'won' : 'lost'; this.sim.emit({ t: 'cxend', won }); }
}
// ---- paying: part of settle(). `mine` = the contract came from this player's own board
export function settleContract(D, o, r, gain) {
  const c = r.contract, E = o.end; let pay = 0; if (c.type === 'stand') { E.best = Math.max(E.best, r.k || 0); pay += Math.max(0, (r.k || 0) - c.n) * D.endless.pay.wave; }
  if (r.won) { pay += c.pay.shard; E.seals = Math.min(1e6, E.seals + c.pay.seals); if (c.boss) E.echo[c.boss] = (E.echo[c.boss] || 0) + 1; gain.seals = c.pay.seals; if (!r.guest) E.wins++; }
  if (!r.guest) E.n++; return pay;
}
