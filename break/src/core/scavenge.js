// The night search. The team leaves the cinema, searches drawers and safes for as long as it dares, and has
// to be back at the door before dawn. Everything here is decided by whoever runs the Sim (the browser alone,
// or the co-op server): what is in a drawer comes from a die the clients never see (opts.lootSeed).
import { bark } from './guards.js';
import { Rng } from './rng.js';
import { spawnEnemy } from './enemies.js';
import { dist2, dist2xz, nearestPlayer } from './combat.js';
import { RICH, bagKg, bagRoom, lootKg } from './daynight.js';
import { applyGear, fromToken, gunStats, kgOf, rollRarity, token } from './gear.js';
import { giveWeapon } from './weapons.js';
import { Tale } from './story.js';
import { maybeElite, promote } from './endless.js';
import { Guest } from './guest.js';
import { Raid } from './raid.js';

const REACH = 1.9, TASKS = { radio: { n: 3, time: 2.2, name: 'اجمع قطع الراديو' }, cut: { n: 3, time: 3.2, name: 'اقطع هوائيات النظام' }, save: { n: 1, time: 4, name: 'اعثر على الناجي المحاصر' }, raid: { n: 3, time: 0, name: 'استولِ على مواقع النظام' } };
export class Scavenge {
  constructor(sim, L) {
    this.sim = sim; this.L = L; this.day = sim.opts.day || 1; this.plan = L.plan; this.sight = this.plan.sight;
    const M = sim.level.marks, die = this.die = new Rng((sim.opts.lootSeed ?? sim.opts.seed ?? 1) + ':loot'), C = sim.D.loot.containers;
    this.home = M.find((m) => m.t === 'home'); this.time = L.time; this.t = L.time; this.phase = 'night'; this.result = null; this.signs = []; this.guest = null; this.turned = false; this.muffle = this.plan.look?.rain ? 0.65 : 1; this.out = 0; this.calling = false; this.alarm = 0;
    this.cs = M.filter((m) => m.t === 'loot').map((m, i) => ({ i, kind: m.kind, p: m.p, yaw: m.yaw || 0, size: m.size, place: m.place, C: C[m.kind], state: m.kind === 'drop' ? 3 : 0, items: null })); // state 0 closed, 1 empty, 2 things left, 3 not here
    this.secrets = M.filter((m) => m.t === 'secret').map((m) => ({ id: m.id, p: m.p, open: false, boxes: sim.level.groups[m.id].boxes }));
    const T = TASKS[this.plan.task]; let spots = M.filter((m) => m.t === 'task' && m.set === (this.plan.raid ? 'cut' : this.plan.task)); if (T.n === 1) spots = [die.pick(spots)];
    this.task = { id: this.plan.task, name: T.name, time: T.time, n: T.n, spots: spots.map((m) => ({ p: m.p, done: false })), done: false };
    this.bags = []; this.people = 0; this.waveT = 70; this.extraT = L.time * 0.62; this.extra = this.plan.extra; this.lateT = 0;
    this.nodes = M.filter((m) => m.t === 'patrol'); this.edges = M.filter((m) => m.t === 'spawn');
    sim.nav.eps = 1e-3;
    sim.onNoise = (p, r) => this.hear(p, r);
    this.tale = new Tale(this, sim, this.plan.place || 'quarter');
    this.raid = this.plan.raid ? new Raid(this, sim) : null;
    this.populate(M.filter((m) => m.t === 'den')); this.tale.populate(); this.raid?.populate();
  }
  types() { const d = this.day, o = [['runner', 6], ['gunner', 3]]; if (d > 1) o.push(['crawler', 2]); if (d > 2) o.push(['shield', 1.5]); if (d > 3) o.push(['wasp', 1.5]); if (d > 4) o.push(['phantom', 1.5]); if (d > 6) o.push(['twin', 1]); return o; }
  put(type, p, o = {}) { const e = spawnEnemy(this.sim, type, p, { instant: !o.aware, ...o }); e.maxHp *= this.plan.hp; e.hp = e.maxHp; e.sus = 0; e.night = false; maybeElite(this.sim, e, this.plan.elite); return e; }
  populate(dens) {
    const die = this.die, n = this.plan.clones, T = this.types(), type = () => die.weighted(T, (x) => x[1])[0]; die.shuffle(dens);
    const walkers = Math.ceil(n * 0.45);
    for (let i = 0; i < n; i++) {
      if (i < walkers) { const loop = i % 3, N = this.nodes.filter((m) => m.loop === loop), far = N.map((_, j) => j).filter((j) => Math.hypot(N[j].p[0], N[j].p[2]) > 34), k = far[Math.floor(i / 3) * 3 % far.length], at = N[k]; const e = this.put(type(), [at.p[0] + die.range(-1, 1), at.p[1], at.p[2] + die.range(-1, 1)]); e.patrol = N.map((m) => m.p); e.pk = k; }
      else { const d = dens[(i - walkers) % dens.length]; this.put(type(), [d.p[0] + (i - walkers >= dens.length ? 0.9 : 0), d.p[1] + 0.05, d.p[2]]); }
    }
    if (this.day > 3) this.put('brute', [...this.nodes[13].p]);
    // Guardian squads walk the streets together: two rifles, later a breacher and a medic
    const c = this.sim.opts.contract; if (c?.type === 'hunt') for (let i = 0; i < c.n + 1; i++) { const d = dens[(i * 3 + 1) % dens.length], E = this.sim.D.endless.elites, e = this.put(['runner', 'gunner', 'crawler', 'shield'][i % 4], [d.p[0] - 0.8, d.p[1] + 0.05, d.p[2]]); if (!e.elite) promote(this.sim, e, E[i % E.length].id); }
    const sq = this.day < 2 || this.plan.freed ? 0 : Math.min(this.plan.raid ? 2 : 4, 1 + Math.floor(this.day / 6)) + (this.plan.human || 0); for (let s = 0; s < sq; s++) { const N = this.nodes.filter((m) => m.loop === s % 3), far = N.map((_, j) => j).filter((j) => Math.hypot(N[j].p[0], N[j].p[2]) > 30); if (!far.length) continue; const k = far[(s * 5 + this.day) % far.length], at = N[k].p; ['guard', 'guard', ...(this.day > 3 ? ['warden'] : []), ...(this.day > 5 ? ['medic'] : [])].forEach((t, i) => { const e = this.put(t, [at[0] + (i % 2) * 1.3 - 0.6, at[1], at[2] + (i >> 1) * 1.3]); e.patrol = N.map((m) => m.p); e.pk = k; }); }
  }
  // a sound beyond what alerts at once: the clones in earshot come to look
  hear(p, r) { for (const e of this.sim.enemies) if (e.alive && !e.aware && dist2(e.body.p, p) < (r * 1.8) ** 2) { e.goal = [...p]; e.lookT = 9; e.goalT = 12; } }

  // something that should not be: an open drawer, a pulled panel, a fallen friend (see sense())
  sign(p, k, t = 200) { this.signs.push({ p: [...p], k, n: 0, end: this.sim.time + t }); if (this.signs.length > 40) this.signs.shift(); }

  // ---- the bag
  room(P) { return bagRoom(this.sim.D, P) - bagKg(this.sim.D, P.bag) - lootKg(this.sim.D, P.loot); }
  // is there anything in the bag worth putting down at the door? (two bandages stay with the player)
  load(P) { return P.loot?.length > 0 || Object.entries(P.bag || {}).some(([k, n]) => !this.sim.D.rounds[k] && n > (k === 'med' ? 2 : 0)); }
  // moves what fits; returns what does not
  give(P, items) {
    const D = this.sim.D, left = [], got = {};
    for (const [k, n] of items) {
      if (k.includes(':')) { // gear: weighs what it weighs; a gun you do not have, or a better one, is in your hands at once
        const it = fromToken(D, k); if (!it) continue; if (kgOf(D, it) > this.room(P) + 1e-6) { left.push([k, 1]); continue; } (P.loot ||= []).push(k); got[k] = 1;
        if (it.k === 'gun') { const G = P.gear || { w: {} }, own = P.arsenal.owned.includes(it.id); if (!own || (G.w[it.id]?.r || 0) < it.r) { applyGear(this.sim, P, { ...G, w: { ...G.w, [it.id]: { r: it.r, m: G.w[it.id]?.m || {} } } }); if (!own) { P.arsenal.st[it.id].mag = gunStats(D, it.id, P.gear.w[it.id]).mag; if (P.arsenal.owned.length < 8) giveWeapon(this.sim, P, it.id); } } }
        continue;
      }
      if (k === 'shard') { P.shards += n; got.shard = (got.shard || 0) + n; continue; }
      if (k === 'ammo') { for (const id of P.arsenal.owned) { const W = this.sim.W[id], S = P.arsenal.st[id]; if (W.reserve > 0) S.reserve = Math.min(W.reserve, S.reserve + Math.ceil(W.mag * 1.2 * n)); } got.ammo = (got.ammo || 0) + n; continue; }
      const kg = D.loot.items[k].kg, fit = Math.max(0, Math.min(n, Math.floor((this.room(P) + 1e-6) / kg)));
      if (fit) { P.bag[k] = (P.bag[k] || 0) + fit; got[k] = (got[k] || 0) + fit; } if (fit < n) left.push([k, n - fit]);
    }
    return { left, got };
  }
  roll(c) {
    const die = this.die, C = c.C, day = this.day + (this.plan.rich || 0) * RICH, L = this.sim.D.loot, out = [];
    for (let i = 0; i < C.rolls; i++) { const [k, , a, b] = die.weighted(C.table, (x) => x[1]); out.push([k, die.int(a, b)]); }
    if (C.weapon && die.chance(C.weapon)) out.push([token({ k: 'gun', id: die.pick(L.weapons.slice(0, Math.min(L.weapons.length, 3 + day))), r: rollRarity(this.sim.D, die, day) }), 1]);
    if (C.gear && die.chance(Math.min(0.95, C.gear * (1 + (this.plan.rich || 0) * 0.25)))) { const M = this.sim.D.gear.mods, w = die.next(); out.push([w < 0.12 ? token({ k: 'vest', id: 'vest', r: rollRarity(this.sim.D, die, day) }) : w < 0.24 ? token({ k: 'pack', id: 'pack', r: rollRarity(this.sim.D, die, day) }) : token({ k: 'mod', id: die.weighted(Object.keys(M), (id) => 4 - M[id].r) }), 1]); }
    return out;
  }
  // the nearest thing this player could use from where they stand (the screen uses the same answer for its hint)
  near(P) {
    const p = P.body.p; let best = null, bd = REACH * REACH; const at = (kind, o, q, r = REACH) => { if (Math.abs(q[1] - p[1]) > 1.6) return; const d = dist2xz(q, p); if (d < bd && d < r * r) { bd = d; best = { kind, o, time: 0 }; } };
    for (const c of this.cs) if (c.state === 0 || c.state === 2) at('loot', c, c.p);
    for (const s of this.secrets) if (!s.open) at('secret', s, s.p);
    if (!this.task.done && !this.raid) for (const s of this.task.spots) if (!s.done) at('task', s, s.p);
    if (this.guest?.state === 2) at('guest', this.guest, this.guest.body.p, 2.2);
    this.tale.near(at);
    if (!best && !this.raid && !this.calling && dist2xz(this.home.p, p) < this.home.r ** 2) best = { kind: 'home', o: this.home };
    if (best) best.time = best.kind === 'loot' ? (best.o.state === 2 ? 0.4 : best.o.C.time) : best.kind === 'secret' ? 1.5 : best.kind === 'task' ? this.task.time : best.kind === 'story' ? 2.5 : best.kind === 'note' ? 0.7 : best.kind === 'guest' ? 2 : 0.8;
    return best;
  }
  step(dt) {
    if (this.result) return; const sim = this.sim;
    for (const P of sim.players) {
      if (P.bag && !P.alive && !P.dropped) { P.dropped = true; if (this.raid && !P.mate) this.raid.falls++; const items = [...Object.entries(P.bag).filter(([, n]) => n > 0), ...(P.loot || []).map((t) => [t, 1])]; P.loot = []; if (items.length) { const b = { id: sim.nextId++, p: [...P.body.p], items, who: P.id }; this.bags.push(b); sim.emit({ t: 'bagdrop', who: P.id, p: b.p }); } P.bag = {}; }
      if (P.alive) P.dropped = false; this.use(P, dt);
    }
    this.tale.step(dt); this.stepBags(); this.guest?.step(dt); this.clock(dt); this.leave(dt); if (!this.result) this.raid?.step(dt);
    for (const c of this.cs) if (c.fall > 0) c.fall -= dt;
  }
  use(P, dt) {
    if (!P.bag) P.bag = {}; if (!P.inp?.use) P.useHold = false; const n = P.alive && !P.down && P.inp?.use ? this.near(P) : null, key = n ? n.kind + (n.o.i ?? n.o.id ?? this.task.spots.indexOf(n.o)) : null;
    if (!n || P.useKey !== key) { P.useP = 0; P.useKey = key; if (!n) return; }
    if (P.useHold) return; // one press, one thing: let go before the next
    const sim = this.sim; P.useP += dt / n.time;
    if (n.kind === 'loot' && n.o.C.noise > 15 && sim.tick % 60 === 0) sim.noise(n.o.p, n.o.C.noise, P.id, 'search');
    if (P.useP < 1) return; P.useP = 0; P.useKey = null; P.useHold = true;
    if (n.kind === 'loot') {
      const c = n.o; if (!c.items) { c.items = this.roll(c); if (c.C.noise <= 15) sim.noise(c.p, c.C.noise, P.id, 'search'); }
      const r = this.give(P, c.items); c.items = r.left; if (!c.state) this.sign(c.p, 'open'); c.state = r.left.length ? 2 : 1; sim.emit({ t: 'loot', who: P.id, i: c.i, kind: c.kind, got: r.got, full: r.left.length > 0, p: [...c.p] });
    } else if (n.kind === 'secret') { n.o.open = true; this.sign(n.o.p, 'open'); for (const b of n.o.boxes) { b.dead = true; b.solid = false; } const q = n.o.p; sim.nav.rebuildRect(q[0] - 1, q[2] - 1, q[0] + 1, q[2] + 1); sim.emit({ t: 'secret', who: P.id, id: n.o.id, p: [...q] }); }
    else if (n.kind === 'story' || n.kind === 'note') this.tale.use(P, n);
    else if (n.kind === 'guest') this.guest.up(P.id);
    else if (n.kind === 'task') {
      n.o.done = true; const T = this.task, k = T.spots.filter((s) => s.done).length; sim.emit({ t: 'taskp', who: P.id, id: T.id, k, n: T.n, p: [...n.o.p] });
      if (T.id === 'cut') this.pack(3, n.o.p); if (T.id === 'save') this.pack(5, n.o.p);
      if (k >= T.n) { T.done = true; if (T.id === 'save') this.guest = new Guest(this, n.o.p, P.id); const pay = { radio: 60, cut: 80, save: 50 }[T.id]; for (const Q of sim.players) Q.shards += pay; sim.emit({ t: 'taskdone', id: T.id, pay }); }
    } else if (n.kind === 'home' && this.load(P)) { // first the bag goes in; with an empty bag the same key goes home for the night
      const S = P.store ||= {}, keep = Math.min(2, P.bag.med || 0); let kg = 0; const kept = {}; for (const k in P.bag) { if (sim.D.rounds[k]) { if (P.bag[k] > 0) kept[k] = P.bag[k]; continue; } const m = P.bag[k] - (k === 'med' ? keep : 0); if (m > 0) { S[k] = (S[k] || 0) + m; kg += m * sim.D.loot.items[k].kg; } } P.bag = keep ? { med: keep, ...kept } : kept; // special rounds stay in the pockets
      for (const t of P.loot || []) { (P.kept ||= []).push(t); kg += lootKg(sim.D, [t]); } P.loot = []; sim.emit({ t: 'stored', who: P.id, kg, p: [...this.home.p] });
    } else if (n.kind === 'home') { this.calling = true; this.out = 0; sim.emit({ t: 'leaving', who: P.id }); }
  }
  stepBags() {
    const sim = this.sim; for (const b of [...this.bags]) { if (b.not) { const Q = sim.player(b.not); if (!Q || dist2(Q.body.p, b.p) > 9) b.not = null; } const P = sim.players.find((q) => q.id !== b.not && q.alive && !q.down && q.bag && dist2(q.body.p, b.p) < 1.7 ** 2 && this.room(q) >= 0.5); if (!P) continue; const r = this.give(P, b.items); if (!Object.keys(r.got).length) continue; b.items = r.left; sim.emit({ t: 'bagback', who: P.id, p: [...b.p] }); if (!b.items.length) this.bags = this.bags.filter((x) => x !== b); }
  }
  // leave something on the ground to make room (asked for by name; the count is always what is really there)
  drop(P, k) {
    if (!P.alive || P.down || this.result) return false; let items = null; const i = (P.loot || []).indexOf(k);
    if (i >= 0) { P.loot = P.loot.filter((_, j) => j !== i); items = [[k, 1]]; } else if (Object.hasOwn(P.bag || {}, k) && P.bag[k] > 0) { items = [[k, P.bag[k]]]; P.bag = { ...P.bag, [k]: 0 }; } if (!items) return false;
    if (this.bags.length > 30) this.bags.shift(); const b = { id: this.sim.nextId++, p: [...P.body.p], items, who: P.id, not: P.id }; this.bags.push(b); this.sim.emit({ t: 'bagdrop', who: P.id, p: b.p, by: P.id }); return true;
  }
  // what goes home with a player: what reached the door, and what is still on their back if the team made it
  haul(P, won) { return [...(P?.kept || []), ...(won ? P?.loot || [] : [])]; }
  // a hunting pack from the edge of the quarter that has walked far enough away to come in unseen
  pack(n, toward) {
    const sim = this.sim, far = this.edges.filter((m) => sim.players.every((P) => !P.alive || dist2xz(m.p, P.body.p) > 22 * 22)), m = this.die.pick(far.length ? far : this.edges), T = this.types();
    if (sim.enemies.filter((e) => e.alive).length > 26 + 4 * sim.players.length) return;
    for (let i = 0; i < Math.round(n * (sim.players.length > 1 ? sim.mods.spawn : 1)); i++) { const e = this.put(this.die.weighted(T, (x) => x[1])[0], [m.p[0] + this.die.range(-1.5, 1.5), 0.05, m.p[2] + this.die.range(-1.5, 1.5)], { aware: true }); e.hunt = true; if (this.guest && i % 3 === 0) e.tgtG = true; if (toward) e.goal = [...toward]; }
    this.alarm++; sim.emit({ t: 'pack', n, p: [...m.p] });
  }
  clock(dt) {
    const sim = this.sim, was = this.t; this.t -= dt; const at = (s) => was > s && this.t <= s;
    if (this.raid) { for (const s of [60, 30]) if (at(s)) sim.emit({ t: 'dawnwarn', s, raid: 1 }); if (this.t <= 0) this.end(false, 'late'); return; }
    const W = this.plan.turn; if (W && !this.turned && this.phase === 'night' && this.t <= this.time * (1 - W.at)) { this.turned = true; this.sight = W.sight / (this.plan.look.fogDensity > 0.025 ? 0.65 : this.plan.look.rain ? 0.85 : 1) * this.plan.sight; this.muffle = W.rain ? 0.65 : 1; sim.emit({ t: 'weather', id: W.id }); }
    if (this.phase === 'night') {
      for (const s of [120, 60, 30]) if (at(s)) sim.emit({ t: 'dawnwarn', s });
      if (at(this.extraT) && this.extra) {
        if (this.extra === 'drop') { const c = this.die.pick(this.cs.filter((x) => x.kind === 'drop')); c.state = 0; c.fall = 1.5; this.sim.emit({ t: 'supply', p: [...c.p], i: c.i }); this.hear(c.p, 14); for (let i = 0; i < 3; i++) { const e = this.put('gunner', [c.p[0] + i - 1, 0.05, c.p[2] + 2]); e.home = [...c.p]; } }
        else { this.pack(4 + Math.min(4, this.day >> 1)); sim.emit({ t: 'hunt' }); }
      }
      this.waveT -= dt; if (this.waveT <= 0) { this.waveT = this.t < 120 ? 38 : 60; this.pack(2 + (this.t < 120 ? 2 : 0)); }
      if (this.t <= 0) { this.phase = 'late'; this.t = this.L.late; this.waveT = 0; sim.emit({ t: 'dawn' }); }
    } else { this.waveT -= dt; if (this.waveT <= 0) { this.waveT = 12; this.pack(5); } if (this.t <= 0) this.end(false, 'late'); }
  }
  // the door opens for everyone together: all who are standing must be on the step for three seconds
  leave(dt) {
    if (!this.calling || this.result) return; const up = this.sim.players.filter((P) => P.alive && !P.down), inside = (P) => dist2xz(P.body.p, this.home.p) < this.home.r ** 2;
    if (!up.some(inside)) { this.calling = false; this.out = 0; this.sim.emit({ t: 'leaveoff' }); return; }
    if (up.every(inside) && !this.sim.players.some((P) => P.down)) { this.out += dt / 3; if (this.out >= 1) this.end(true); } else this.out = Math.max(0, this.out - dt);
  }
  end(won, why) { this.result = won ? 'won' : 'lost'; this.sim.emit({ t: 'scavend', won, why: why || null, day: this.day, people: won ? this.people : 0, ...(this.raid ? { raid: this.plan.place } : {}) }); }
}
// ---- how clones notice and lose people at night (only in this mode)
export function noticeAtNight(sim, e, P, dl, facing, los, dt) {
  const range = 24 * sim.scav.sight * (P.body.sliding || P.body.h < 1.5 ? 0.55 : P.body.speed > 7 ? 1.2 : 1) * (P.char?.passive?.silentRadius && P.body.speed < 4 ? 0.7 : 1) * (P.mate ? 0.6 : 1); // (a companion the computer plays keeps low)
  if (dl < 1.6 || (los && dl < range && (facing > 0.25 || dl < 3.5))) e.sus = (e.sus || 0) + dt * (0.6 + 2.6 * (1 - dl / range)); else e.sus = Math.max(0, (e.sus || 0) - dt * 0.5);
  if (e.sus > 0.35 && los) { e.goal = [...P.body.p]; e.lookT = 5; e.goalT = 8; }
  return e.sus >= 1;
}
export function loseTrail(sim, e) {
  if (e.hunt || e.boss || !(e.seeT > 8) || !e.body.onGround && !e.fly) return false; const P = nearestPlayer(sim, e.body.p); if (P && dist2(P.body.p, e.body.p) < 12 * 12) return false;
  e.aware = false; e.sus = 0; e.home = [...e.body.p]; e.goal = null; e.path = null; e.seeT = 0; e.search = 4; e.seek = P ? [...P.body.p] : [...e.body.p]; if (e.def.human) bark(sim, e, 'search'); sim.emit({ t: 'lost', e: e.id, p: [...e.body.p] }); return true;
}
// what a patrol makes of the place: an open drawer or a body it can see is worth a look round, and a body worth calling others
export function sense(sim, e) {
  if (e.search > 0 || e.fly) return; const V = sim.scav, b = e.body.p, f = [-Math.sin(e.yaw), -Math.cos(e.yaw)];
  for (const s of V.signs) {
    if (s.n >= 2 || s.end < sim.time || s.last === e.id) continue; const dx = s.p[0] - b[0], dz = s.p[2] - b[2], d = Math.hypot(dx, dz); if (d > 10 || Math.abs(s.p[1] - b[1]) > 2 || (d > 2 && (dx * f[0] + dz * f[1]) / d < 0.2) || !sim.world.los(b[0], b[1] + 1.6, b[2], s.p[0], s.p[1] + 1.1, s.p[2])) continue;
    s.n++; s.last = e.id; e.goal = [...s.p]; e.goalT = 8; e.lookT = 6; e.search = 4; e.seek = [...s.p]; if (s.k === 'body') { s.n = 2; V.hear(s.p, 8); } if (e.def.human) bark(sim, e, s.k === 'body' ? 'body' : 'open'); sim.emit({ t: 'wary', e: e.id, k: s.k, p: [...b] }); return;
  }
}
export function idleGoal(sim, e) {
  e.goalT = (e.goalT ?? 0) - 0.2; e.lookT = Math.max(0, (e.lookT || 0) - 0.2);
  if (e.goal && e.goalT > 0 && dist2xz(e.goal, e.body.p) > 1.4) return;
  if (e.search > 0) { e.search--; const c = sim.nav?.randomNear(e.seek, 8, sim.rng); if (c) { e.goal = c; e.goalT = 9; e.lookT = 3; return; } } // look behind things near where they last saw someone
  if (e.patrol) { e.pk = (e.pk + 1) % e.patrol.length; e.goal = e.patrol[e.pk]; e.goalT = 45; } else { e.goal = sim.nav?.randomNear(e.home, 4, sim.rng) || e.home; e.goalT = 7; }
}
