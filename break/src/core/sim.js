// Game simulation (pure logic). The host runs the full sim; renderer and audio only read it and
// consume its events. Same code runs in Node for auto-play tests.
import { World } from './physics.js';
import { Rng } from './rng.js';
import { buildLevel } from './level.js';
import { Nav } from './nav.js';
import { makeMover, stepMover, computeEdges, saveHeld } from './player.js';
import { gunOf, makeArsenal, stepWeapons, stepProjectiles } from './weapons.js';
import { stepEnemies, squadDirector, spawnEnemy } from './enemies.js';
import { makePowers, stepPowers, stepZones, stepDistrictRule, explode, checkCombos } from './powers.js';
import { ArenaDirector } from './director.js';
import { Mission } from './mission.js';
import { stepUps } from './upgrades.js';
import { NightDirector } from './night.js';
import { Scavenge } from './scavenge.js';
import { count, newTally } from './jobs.js';
import { EASED, dayPlan, nightPlan, placeOf, raidPlan, stepKit } from './daynight.js';
import { bendDay, bendNight, eliteBase, eliteDown, Run, worldEvent } from './endless.js';
import { cleanEase, easeEvent, easeMods, stepEase } from './ease.js';
import * as C from './combat.js';

export class Sim {
  constructor(data, opts = {}) {
    this.D = data; this.opts = opts; this.time = 0; this.tick = 0; this.nextId = 1;
    this.rng = new Rng(opts.seed || 1);
    this.world = new World(4);
    this.ev = []; this.players = []; this.enemies = []; this.proj = []; this.zones = []; this.pickups = []; this.props = [];
    this.shootables = new Map(); this.vac = {}; this.stats = { kills: 0, deaths: 0, shots: 0, hits: 0 };
    this.C = C;
    this.W = Object.fromEntries(data.weapons.list.map((w) => [w.id, w]));
    this.P_burn = data.powers.list.find((p) => p.id === 'burn');
    this.P_float = data.powers.list.find((p) => p.id === 'float');
    let L = data.levels[opts.level || 'arena'];
    // the survival loop: the day number picks the weather, the event and the waves (core/daynight.js)
    if (L.loop === 'day') { let pl = dayPlan(opts.day || 1); const we = opts.contract ? null : worldEvent(data, opts.day || 1); pl = bendDay({ ...pl, elite: eliteBase(opts.day || 1), world: we }, { ...(we?.fx || {}), ...(opts.contract?.fx || {}), ...(opts.eased ? { count: (we?.fx?.count || 0) + EASED } : {}) }); L = { ...data.levels.night, ...L, look: { ...L.look, ...pl.look }, plan: pl, nights: { 1: pl } }; }
    if (L.loop === 'night') { const at = placeOf(data, opts.place), we = opts.contract ? null : worldEvent(data, opts.day || 1), pl = bendNight({ ...(L.raid ? raidPlan(opts.day || 1, at) : nightPlan(opts.day || 1, at, opts.freed)), elite: eliteBase(opts.day || 1), world: we }, { ...(we?.fx || {}), ...(opts.contract?.fx || {}) }); L = { ...L, plan: pl, time: Math.round((L.time - at.far + (opts.extraTime || 0)) * (opts.contract?.fx.time || 1)), spaces: [{ id: at.id, gen: at.gen, at: [0, 0, 0], size: {} }], look: { ...L.look, ...pl.look } }; }
    if (L.base && opts.hq?.city?.night === false) L = { ...L, look: { ...L.look, sky: 'dusty_day', fogDensity: 0.006 } }; // the city before a day's defence: daylight outside
    // the base grows with progress (stage = districts done); a night picks its event and look
    if (L.base || L.nights) {
      const nt = L.nights?.[opts.night || 1];
      L = { ...L, ...(nt ? { look: { ...L.look, ...nt.look }, rule: nt.rule || L.rule } : {}), spaces: L.spaces.map((s) => ({ ...s, stage: opts.stage ?? 4, night: opts.night || 1, hq: opts.hq })) };
    }
    this.level = buildLevel(this.world, L, String(opts.seed || 1));
    let bmin = [1e9, 1e9, 1e9], bmax = [-1e9, -1e9, -1e9];
    for (const s of this.level.spaces) for (let i = 0; i < 3; i++) { bmin[i] = Math.min(bmin[i], s.bounds.min[i]); bmax[i] = Math.max(bmax[i], s.bounds.max[i]); }
    this.bounds = { min: bmin, max: bmax };
    this.nav = new Nav(this.world, this.bounds, L.loop === 'night'); if (L.base) { this.nav.eps = 1e-3; this.nav.maxIter = 60000; } // the streets of the city are long
    this.L = L; this.M0 = data.balance.move; this.M = { ...this.M0 }; this.g = 23;
    this.ruleBase = L.rule || null; this.rule = null; this.noiseLvl = 0; this.tollCd = 0;
    this.setRule(L.rule?.id === 'shift' ? L.rule.cycle[0] : L.rule?.id || null);
    this.checkpoint = this.level.marks.find((m) => m.t === 'player');
    for (const m of this.level.spaces.flatMap((s) => s.props)) this.addProp(m);
    this.ease = cleanEase(data, opts.ease); this.setMods();
    this.director = L.arena ? new ArenaDirector(this, L.arena) : null;
    this.mission = L.spaces.some((s) => s.beats) ? new Mission(this, this.level) : null;
    this.night = L.nights ? new NightDirector(this, L, L.loop ? 1 : opts.night || 1) : null;
    this.cx = opts.contract ? new Run(this, opts.contract) : null;
    this.scav = L.loop === 'night' ? new Scavenge(this, L) : null;
  }
  setMods() {
    const B = this.D.balance, d = B.difficulty[this.opts.difficulty || 'normal'], m = this.players.filter((P) => P.mate).length, n = Math.max(1, Math.min(4, this.players.length - Math.floor(m / 2)));
    this.mods = { enemyHp: d.enemyHp * B.coop.enemyHp[n - 1], enemyDmg: d.enemyDmg, enemyAcc: d.enemyAcc, aggro: d.aggro, spawn: d.spawn * B.coop.spawn[n - 1], playerDmg: 1 }; for (const k in this.L.tune || {}) if (k in this.mods) this.mods[k] *= this.L.tune[k]; easeMods(this, this.mods);
    const f = this.opts.contract?.fx; if (f) { this.mods.enemyHp *= f.hp; this.mods.enemyDmg *= f.dmg; }
  }
  combo(id) { return this.D.powers.combos.find((c) => c.id === id); }
  // district rules: the rule's numbers come from data/districts/*.json (or the shared table in balance.rules)
  setRule(id) {
    const prev = this.rule?.id;
    const base = id ? { id, ...(this.D.balance.rules?.[id] || {}), ...(this.ruleBase && this.ruleBase.id === id ? this.ruleBase : {}) } : null;
    this.rule = base;
    const gs = base?.id === 'lowgrav' ? base.grav ?? 0.4 : 1;
    this.M.gravity = this.M0.gravity * gs; this.M.jumpVel = this.M0.jumpVel * (gs < 1 ? 0.82 : 1); this.g = 23 * gs;
    this.noiseLvl = 0;
    if (prev !== id && this.tick > 0) this.emit({ t: 'rule', id, prev });
  }
  emit(e) { this.ev.push(e); easeEvent(this, e); if (this.tally) count(this, e); this.cx?.event(e); }
  drainEvents() { const e = this.ev; this.ev = []; return e; }
  player(id) { return this.players.find((p) => p.id === id); }

  addPlayer(id, charId) {
    const ch = this.D.chars?.find((c) => c.id === charId) || this.D.chars?.[this.players.length % 4];
    const starts = this.level.marks.filter((m) => m.t === 'player'), start = starts[this.players.length % starts.length];
    const P = {
      id, char: ch, maxHp: ch?.passive?.hp || this.D.balance.player.hp, alive: true, down: false, body: makeMover(this.M),
      arsenal: makeArsenal(this.D, this.opts.unlockAll ? this.D.weapons.list.map((w) => w.id) : [...new Set(['knock', ...(this.L.start?.weapons || []), ...(this.opts.loadout?.weapons || [])])].filter((w) => this.W[w])),
      pw: makePowers(this.D, this.opts.unlockAll ? ['burn', 'silence', 'float', 'mirror'] : [...new Set([...(this.L.start?.powers || []), ...(this.opts.loadout?.powers || [])])]),
      rec: [0, 0], ups: new Set([...(this.opts.ups || []), ...(this.L.start?.ups || []), ...(this.opts.loadout?.ups || [])]), regenT: 9, hurtT: 9, heat: 0, invuln: 1, safeT: 2, respawnT: 0, shards: 0, kills: 0,
    };
    P.hp = P.maxHp;
    P.body.p = [...start.p]; P.body.p[0] += (this.players.length % 2) * 1.4; P.body.yaw = start.yaw || 0;
    if (this.mission?.startCp) { const c = this.mission.startCp; P.body.p = [c.p[0] + (this.players.length % 2) * 1.2, c.p[1], c.p[2] + ((this.players.length >> 1) % 2) * 1.2]; P.body.yaw = c.yaw || 0; }
    if (P.ups.has('djump')) P.body.maxAirJumps = 1;
    if (P.ups.has('dash3')) P.body.dashMax = 3;
    this.players.push(P); this.setMods(); if (this.L.loop || this.cx) (this.tally ||= {})[id] = newTally();
    this.emit({ t: 'pjoin', who: id });
    return id;
  }
  removePlayer(id) { this.players = this.players.filter((p) => p.id !== id); this.setMods(); }
  input(id, inp) { const P = this.player(id); if (P) P.inp = inp; }

  step(dt) {
    this.time += dt; this.tick++;
    this.cx?.step(dt);
    // a live cinematic holds the world still (no rule heat, no attacks); only the mission clock runs
    if (this.mission?.cine) { this.mission.step(dt); return; }
    for (const P of this.players) this.stepPlayer(P, dt);
    stepEnemies(this, dt);
    if (this.tick % 60 === 0) { squadDirector(this); stepEase(this); }
    stepProjectiles(this, dt);
    stepZones(this, dt);
    stepDistrictRule(this, dt);
    this.stepProps(dt);
    this.stepPickups(dt);
    this.director?.step(dt);
    this.mission?.step(dt);
    this.night?.step(dt);
    this.scav?.step(dt);
    if (this.L.loop || this.cx) for (const P of this.players) if (P.bag) stepKit(this, P, dt);
    for (const P of this.players) saveHeld(P.body, P.inp || {});
  }
  stepPlayer(P, dt) {
    const inp = P.inp || {}; computeEdges(P.body, inp);
    P.invuln = Math.max(0, P.invuln - dt); P.safeT = Math.max(0, P.safeT - dt); P.hurtT += dt;
    if (!P.alive) {
      P.respawnT -= dt; if (P.respawnT <= 0) this.respawn(P); return;
    }
    if (P.down) {
      P.downT -= dt; P.body.v[0] *= 0.8; P.body.v[2] *= 0.8; this.world.move(P.body, dt);
      const helper = this.players.find((o) => o !== P && o.alive && !o.down && o.inp?.use && C.dist2(o.body.p, P.body.p) < 2.6 * 2.6);
      if (helper) { P.reviveP += dt / (this.D.balance.player.reviveTime / (helper.char?.passive?.reviveMult || 1)); P.reviver = helper.id; }
      else P.reviveP = Math.max(0, P.reviveP - dt * 0.5);
      if (P.reviveP >= 1) { P.down = false; P.hp = P.maxHp * 0.4 + (this.player(P.reviver)?.char?.passive?.reviveHeal || 0); P.invuln = 1.5; this.emit({ t: 'revive', who: P.id, by: P.reviver }); }
      else if (P.downT <= 0) { P.down = false; P.alive = false; P.respawnT = this.D.balance.player.respawnTime; this.emit({ t: 'pdeath', who: P.id }); this.stats.deaths++; }
      return;
    }
    if (!P.zip) stepMover(P.body, inp, this.M, this.world, dt, this.ev, P.id);
    if (P.body.fellOut) { P.body.fellOut = false; C.damagePlayer(this, P, 25, P.body.p); this.placeAt(P, this.checkpoint); }
    stepUps(this, P, inp, dt);
    this.stepArms(P, inp, dt);
    stepPowers(this, P, inp, dt);
    // regen
    P.regenT += dt; if (P.mercyT > 0) P.mercyT -= dt;
    const PB = this.D.balance.player;
    if (P.regenT > PB.regenDelay && P.hp < P.maxHp && P.heat < 1) P.hp = Math.min(P.maxHp, P.hp + PB.regenRate * (P.char?.passive?.regenMult || 1) * dt);
    // checkpoints
    for (const m of this.level.marks) if (m.t === 'checkpoint' && m !== this.checkpoint && !m.off && (this.mission?.spaceOk?.(m) ?? true) && C.dist2xz(m.p, P.body.p) < (m.r || 4) ** 2 && Math.abs(m.p[1] - P.body.p[1]) < 3) { this.checkpoint = m; this.emit({ t: 'checkpoint', id: m.id }); }
  }
  // the co-op server wraps this one call (lag compensation, per-input dice); single player uses it as is
  stepArms(P, inp, dt) { if (this.L.base) return; stepWeapons(this, P, inp, dt); }
  placeAt(P, m) { P.body.p = [...m.p]; P.body.v = [0, 0, 0]; P.body.yaw = m.yaw ?? P.body.yaw; P.body.mantle = null; P.body.cov = P.body.covOut = 0; }
  respawn(P) {
    P.alive = true; P.down = false; P.hp = P.maxHp; P.invuln = 2; P.safeT = 2.5; P.heat = 0;
    this.placeAt(P, this.mission?.safeSpawn?.(this.checkpoint) || this.checkpoint);
    for (const e of this.enemies) if (e.alive && C.dist2(e.body.p, P.body.p) < 64) { const dx = e.body.p[0] - P.body.p[0], dz = e.body.p[2] - P.body.p[2], dl = Math.hypot(dx, dz) || 1; e.body.v[0] += dx / dl * 14; e.body.v[2] += dz / dl * 14; e.body.v[1] = 4; e.state = 'air'; e.airT = 0; e.spin = 3; }
    const S = P.arsenal.st; for (const id in S) { const w = gunOf(this, P, id); S[id].mag = w.mag; if (w.reserve > 0) S[id].reserve = Math.max(S[id].reserve, Math.floor(w.reserve / 2)); }
    this.emit({ t: 'prespawn', who: P.id });
    // mercy: three deaths in 90 s means the fight is a wall, not a challenge. The perched ones pull back
    // and the player takes half damage for a while (no announcement: it should just feel winnable)
    (P.deathTimes ||= []).push(this.time); P.deathTimes = P.deathTimes.filter((t) => this.time - t < 90);
    if (P.deathTimes.length >= 3) {
      P.mercyT = 25; P.deathTimes = [];
      const far = this.enemies.filter((e) => e.alive && !e.boss && (e.perch || e.type === 'sniper' || e.type === 'grenadier')).sort((a, b) => C.dist2(b.body.p, P.body.p) - C.dist2(a.body.p, P.body.p));
      for (const e of far.slice(0, 2)) { e.alive = false; e.deadT = 0; this.emit({ t: 'retreat', e: e.id, p: [...e.body.p] }); }
    }
  }

  // ---- hooks used by combat
  onHit(e, dmg, info) {
    if (e.echo && info.how !== 'echo') { (this.echoes ||= []).push({ e, dmg, info: { ...info, how: 'echo', dir: null }, t: this.time + 0.35 }); }
    if (e.orbit && (info.w === 'knock' || info.w === 'saw' || info.w === 'roar' || info.w === 'rail' || info.how === 'orbit') && (info.bounce || 0) < 4) {
      let nx = null, bd = 225; for (const o of this.enemies) if (o !== e && o.alive && (o.st.float > 0 || o.st.mirror > 0) && !(info.chain || []).includes(o.id)) { const d2 = C.dist2(o.body.p, e.body.p); if (d2 < bd) { bd = d2; nx = o; } }
      if (nx) { this.emit({ t: 'orbitray', a: [e.body.p[0], e.body.p[1] + 1, e.body.p[2]], b: [nx.body.p[0], nx.body.p[1] + 1, nx.body.p[2]] }); C.damageEnemy(this, nx, dmg * 0.85, { by: info.by, how: 'orbit', bounce: (info.bounce || 0) + 1, chain: [...(info.chain || []), e.id] }); }
    }
    if (e.st.mirror > 0 && info.how !== 'share') {
      const PM = this.D.powers.list.find((p) => p.id === 'mirror');
      for (const o of this.enemies) if (o !== e && o.alive && o.st.mirror > 0 && C.dist2(o.body.p, e.body.p) < PM.shareRange ** 2) C.damageEnemy(this, o, dmg * PM.shareMult, { by: info.by, how: 'share' });
    }
  }
  onKill(e, info, overkill) {
    if (e.elite) eliteDown(this, e, info.by); this.scav?.sign(e.body.p, 'body', 90);
    const P = this.player(info.by); if (!P) return;
    P.kills++;
    if (P.ups.has('reloadkill')) { const S = P.arsenal.st[P.arsenal.cur], W = gunOf(this, P, P.arsenal.cur); S.mag = Math.min(W.mag, S.mag + Math.ceil(W.mag * 0.3)); }
    if (P.ups.has('cdkill')) for (const k in P.pw) P.pw[k].cd = Math.max(0, P.pw[k].cd - 1);
    if (P.ups.has('headdash') && info.head) P.body.dash = Math.min(P.body.dashMax || this.M.dashCharges, P.body.dash + 1);
    if (P.ups.has('overkill') && overkill > 20) this.explode(e.body.p, 3, overkill, P.id, 'overkill', 6);
  }
  noise(p, r, by, w) {
    r *= this.scav?.muffle ?? 1; // rain covers a sound
    for (const z of this.zones) if (z.kind === 'silence' && C.dist2(z.p, p) < z.r * z.r) { z.stored++; return; }
    if (this.rule?.id === 'sound' && !this.mission?.cine) { const R = this.rule; this.noiseLvl = Math.min(1.2, this.noiseLvl + (R.per?.[w] ?? R.perShot) * (r > 40 ? 1.4 : 1)); }
    for (const e of this.enemies) if (e.alive && !e.aware && e.st.silence <= 0 && C.dist2(e.body.p, p) < r * r) C.alertEnemy(this, e, by);
    this.onNoise?.(p, r, by);
  }
  explode(p, r, dmg, by, how, knock, fire) { explode(this, p, r, dmg, by, how, knock, fire); }
  checkCombos(e, got, by) { checkCombos(this, e, got, by); }

  // ---- props: barrels, crates, cars (float, kick, explode)
  addProp(m) {
    const K = { barrel: { r: 0.35, h: 1.0, hp: 18, explode: 1 }, crate: { r: 0.5, h: 1.0, hp: 60 }, car: { r: 1.1, h: 1.5, hp: 400, w: 2.0, d: 4.4 } }[m.kind] || { r: 0.5, h: 1, hp: 50 };
    const pr = { id: this.nextId++, kind: m.kind, p: [...m.p], v: [0, 0, 0], r: K.r, h: K.h, hp: K.hp, maxHp: K.hp, explosive: !!K.explode, yaw: m.yaw || 0, float: 0, rot: 0 };
    const hx = (K.w || K.r * 2) / 2, hz = (K.d || K.r * 2) / 2;
    pr.box = { prop: pr, hx, hy: K.h / 2, hz, c: Math.cos(pr.yaw), s: Math.sin(pr.yaw), solid: true, mat: m.kind, id: -pr.id };
    this.syncProp(pr); this.world.dyn.push(pr.box); this.props.push(pr);
  }
  syncProp(pr) { const b = pr.box, ex = Math.abs(b.c) * b.hx + Math.abs(b.s) * b.hz, ez = Math.abs(b.s) * b.hx + Math.abs(b.c) * b.hz; b.x = pr.p[0]; b.y = pr.p[1] + pr.h / 2; b.z = pr.p[2]; b.minx = b.x - ex; b.maxx = b.x + ex; b.minz = b.z - ez; b.maxz = b.z + ez; b.miny = pr.p[1]; b.maxy = pr.p[1] + pr.h; }
  damageProp(pr, dmg, by) {
    if (pr.dead) return; pr.hp -= dmg; this.emit({ t: 'prophit', id: pr.id, p: [...pr.p] });
    if (pr.hp <= 0) { pr.dead = true; pr.box.dead = true; this.emit({ t: 'propbreak', id: pr.id, kind: pr.kind, p: [...pr.p] }); if (pr.explosive) this.explode([pr.p[0], pr.p[1] + 0.5, pr.p[2]], 5, 130, by || 'world', 'barrel', 14, 4); }
  }
  stepProps(dt) {
    for (const pr of this.props) {
      if (pr.dead) continue;
      const sp = Math.hypot(...pr.v);
      if (pr.float > 0) { pr.float -= dt; pr.v[1] += ((pr.floatY - pr.p[1]) * 3 - pr.v[1] * 2) * dt * 3; pr.rot += dt; if (pr.float <= 0) { pr.v[1] = -16; pr.falling = true; } }
      else if (sp < 0.01 && !pr.airborne) continue;
      else pr.v[1] -= this.g * dt;
      pr.box.solid = false;
      const fy = this.world.floorAt(pr.p[0], pr.p[2], pr.r, pr.p[1] + 0.3) ?? -50;
      pr.box.solid = true;
      pr.p[0] += pr.v[0] * dt; pr.p[1] += pr.v[1] * dt; pr.p[2] += pr.v[2] * dt;
      if (pr.p[1] <= fy) {
        if (pr.falling || pr.v[1] < -9) { this.emit({ t: 'thud', p: [...pr.p], big: true }); for (const e of this.enemies) if (e.alive && C.dist2xz(e.body.p, pr.p) < (pr.r + 1.4) ** 2) C.damageEnemy(this, e, this.P_float.propSlam, { by: pr.floatBy || pr.kicked, how: 'crush' }); if (pr.explosive) this.damageProp(pr, 99, pr.floatBy); pr.falling = false; }
        pr.p[1] = fy; pr.v[1] = 0; pr.v[0] *= 0.82; pr.v[2] *= 0.82; pr.airborne = false;
      } else pr.airborne = true;
      // thrown props hit enemies
      if (sp > 8) for (const e of this.enemies) if (e.alive && C.dist2(e.body.p, pr.p) < (pr.r + 0.8) ** 2) { C.damageEnemy(this, e, sp * 6, { by: pr.kicked || pr.floatBy, how: 'crush', dir: [pr.v[0] / sp, 0, pr.v[2] / sp], knock: sp * 0.6 }); pr.v[0] *= 0.5; pr.v[2] *= 0.5; }
      this.syncProp(pr);
    }
  }
  stepPickups(dt) {
    const keep = [];
    const W = this.D.weapons.ammoDrop;
    for (const k of this.pickups) {
      if (k.kind === 'weapon') { // a weapon on a stall: walk into it
        const P = this.players.find((Q) => Q.alive && !Q.down && C.dist2(Q.body.p, k.p) < 2.2 * 2.2);
        if (P) { this.mission?.collectWeapon(P, k); this.emit({ t: 'pickup', who: P.id, kind: 'weapon', w: k.w, id: k.id }); continue; }
        keep.push(k); continue;
      }
      k.t += dt;
      let tgt = null, bd = W.magnetRange ** 2;
      if (k.t > 0.35) for (const P of this.players) { if (!P.alive || P.down) continue; const d2 = C.dist2(P.body.p, k.p); if (d2 < bd) { bd = d2; tgt = P; } }
      if (tgt) {
        const dx = tgt.body.p[0] - k.p[0], dy = tgt.body.p[1] + 1 - k.p[1], dz = tgt.body.p[2] - k.p[2], dl = Math.hypot(dx, dy, dz);
        if (dl < 1.1) { this.collect(tgt, k); continue; }
        const sp = 14 + k.t * 10; k.v = [dx / dl * sp, dy / dl * sp, dz / dl * sp];
      } else {
        k.v[1] -= 18 * dt;
        const fy = this.world.floorAt(k.p[0], k.p[2], 0.1, k.p[1] + 0.2);
        if (fy != null && k.p[1] + k.v[1] * dt <= fy + 0.15) { k.p[1] = fy + 0.15; k.v[1] = Math.abs(k.v[1]) * 0.3; k.v[0] *= 0.7; k.v[2] *= 0.7; }
      }
      k.p[0] += k.v[0] * dt; k.p[1] += k.v[1] * dt; k.p[2] += k.v[2] * dt;
      if (k.t < 40) keep.push(k);
    }
    this.pickups = keep;
  }
  collect(P, k) {
    if (k.kind === 'shard') { P.shards += k.amt; this.shards = (this.shards || 0) + k.amt; if (P.ups.has('vamp')) P.hp = Math.min(P.maxHp, P.hp + 2); }
    else if (k.kind === 'health') P.hp = Math.min(P.maxHp, P.hp + 22);
    else if (k.kind === 'ammo') { for (const id of P.arsenal.owned) { const w = this.W[id], S = P.arsenal.st[id]; if (w.reserve > 0) S.reserve = Math.min(w.reserve, S.reserve + Math.ceil(w.mag * 0.6)); } }
    this.emit({ t: 'pickup', who: P.id, kind: k.kind, amt: k.amt, id: k.id });
  }
  // what the players are doing right now (for pacing analysis)
  activity() {
    const near = this.enemies.some((e) => e.alive && e.aware && this.players.some((P) => P.alive && C.dist2(P.body.p, e.body.p) < 45 * 45));
    if (near || this.players.some((P) => P.hurtT < 3)) return 'combat';
    const sp = Math.max(0, ...this.players.map((p) => p.body.speed || 0));
    return sp > 2 ? 'move' : 'idle';
  }
}
