// Night defence in the square before the cinema. Build phase: walk onto a pad and press F to build its
// tower or trap with the team's scrap. Then waves come for the door from the far street and the alleys.
// Every night has its own event (data/districts/night.json -> nights[n].event):
//   fog    the sleeping street: thick fog, fast clones and one heavy one
//   bell   every turret shot makes noise; enough noise calls an extra pack. Silence mines hush it
//   float  gravity is weak, clones drop from the sky, a pulse now and then lifts everything (barriers too)
//   mirror shelled clones send turret shots back, and grey copies of your friends (twins) join the last waves
import { spawnEnemy, ignite } from './enemies.js';
import { damageEnemy, dist2xz, dist2 } from './combat.js';
import { maybeElite, waveAt } from './endless.js';

const MELEE = new Set(['runner', 'brute', 'crawler', 'shield', 'phantom']);
export class NightDirector {
  constructor(sim, L, n) {
    this.sim = sim; this.cfg = L; this.day = L.loop ? sim.opts.day || 1 : 0; this.n = this.day ? Math.min(4, Math.ceil(this.day / 2)) : n; this.N = L.nights[n] || L.nights[1]; this.event = this.N.event;
    this.B = L.build; this.scrap = this.N.scrap + (sim.opts.scrap || 0);
    this.pads = sim.level.marks.filter((m) => m.t === 'pad').map((m) => ({ ...m, built: null }));
    this.structs = [];
    const dm = sim.level.marks.find((m) => m.t === 'door');
    const box = sim.level.parts.find((b) => b.struct === 'door');
    this.door = { id: 'door', kind: 'door', p: [dm.p[0], dm.p[1], dm.p[2]], hp: L.door.hp, maxHp: L.door.hp, box, alive: true };
    if (box) box.structRef = this.door;
    this.phase = 'build'; this.t = L.buildTime || 40; this.wave = 0; this.queue = []; this.noise = 0; this.pulseT = 28; this.result = null; this.shards = 0;
    const c = sim.opts.contract; this.waves = c ? c.n : this.N.waves.length; this.endless = c?.type === 'stand';
    sim.emit({ t: 'night', n, event: this.event, phase: 'build', t: this.t });
  }
  get alive() { return this.sim.enemies.filter((e) => e.alive).length; }
  scaleHp() { const np = this.sim.players.length; this.door.maxHp = this.door.hp = this.cfg.door.hp * (1 + 0.25 * (np - 1)) * (1 + (this.sim.opts.doorBonus || 0)) * (this.sim.opts.contract?.fx.door || 1); }
  // ---- building
  tryBuild(P) {
    if (this.result) return;
    let best = null, bd = 2.2 * 2.2;
    for (const pd of this.pads) { if (pd.built) continue; const d = dist2xz(pd.p, P.body.p); if (d < bd) { bd = d; best = pd; } }
    if (!best) return;
    const B = this.B[best.kind]; if (this.scrap < B.cost) { this.sim.emit({ t: 'nobuild', who: P.id, kind: best.kind, cost: B.cost }); return; }
    this.scrap -= B.cost; this.build(best, P.id);
  }
  build(pd, owner) {
    const sim = this.sim, B = this.B[pd.kind], p = [...pd.p], mult = sim.player(owner)?.char?.passive?.turretMult || 1;
    const s = { id: sim.nextId++, kind: pd.kind, p, hp: (B.hp || 1) * mult, maxHp: (B.hp || 1) * mult, alive: true, owner, cd: 0, t: 0, yaw: pd.yaw || 0, aim: 0, mult, pad: pd.i };
    const solid = { turret: [0.9, 1.4, 0.9], mirror: [3.2, 2.6, 0.3], barrier: [3.4, 1.3, 0.9] }[pd.kind];
    if (solid) s.box = sim.world.add({ x: p[0], y: p[1] + solid[1] / 2, z: p[2], hx: solid[0] / 2, hy: solid[1] / 2, hz: solid[2] / 2, yaw: s.yaw, mat: 'metal', struct: pd.kind, structRef: s, solid: true });
    if (pd.kind === 'mirror') { s.zone = { id: sim.nextId++, kind: 'mirrorwall', p: [p[0], p[1] + 1.3, p[2]], r: 2.6, t: 1e9, dur: 1e9, owner, d: [Math.sin(s.yaw), 0, Math.cos(s.yaw)], mult: 1.6, markTime: 5 }; sim.zones.push(s.zone); }
    pd.built = s; this.structs.push(s);
    sim.emit({ t: 'build', kind: pd.kind, p, sid: s.id, who: owner });
  }
  // a hit on a structure (enemy melee, enemy shots, reflected turret fire)
  hitStruct(s, dmg, from) {
    if (!s.alive || this.result) return;
    const k = s.kind === 'door' ? this.sim.L.tune?.door || 1 : 1;
    s.hp -= dmg * k * this.sim.mods.enemyDmg; s.hitT = this.sim.time;
    this.sim.emit({ t: 'shit', sid: s.id, kind: s.kind, p: [...s.p], dmg, hp: s.hp / s.maxHp });
    if (s.hp <= 0) {
      s.hp = 0; s.alive = false;
      if (s.kind === 'door') { this.lose(); return; }
      if (s.box) this.sim.world.remove(s.box); if (s.zone) s.zone.t = 0;
      const pd = this.pads.find((q) => q.built === s); if (pd) pd.built = null;
      this.sim.emit({ t: 'sbreak', sid: s.id, kind: s.kind, p: [...s.p] });
    }
  }
  // an enemy that hunts a structure gets a stand-in target the enemy code can treat like a player
  structTarget(e) {
    const s = e.tgtS; if (!s || !s.alive) { e.tgtS = null; return null; }
    const T = e._T ||= { isStruct: true, id: 'struct', alive: true, down: false, body: { p: [0, 0, 0], v: [0, 0, 0], yaw: 0, onGround: true, h: 1.8, eye: 1.6 } };
    T.s = s; T.body.p[0] = s.p[0]; T.body.p[1] = s.p[1]; T.body.p[2] = s.p[2] + (s.kind === 'door' ? 0.9 : 0); return T;
  }
  pickTarget(e) {
    // clones going for the door break whatever blocks their way first (a barrier or a turret within 2.6 m)
    if (e.tgtS === this.door || !e.tgtS) for (const s of this.structs) if (s.alive && (s.kind === 'barrier' || s.kind === 'turret' || s.kind === 'mirror') && dist2xz(s.p, e.body.p) < 2.6 * 2.6) { e.tgtS = s; return; }
    if (e.tgtS && !e.tgtS.alive) e.tgtS = MELEE.has(e.type) ? this.door : null;
  }
  // ---- the night's clock
  step(dt) {
    const sim = this.sim; if (this.result) return;
    if (!this.scaled) { this.scaled = true; this.scaleHp(); }
    for (const P of sim.players) if (P.alive && !P.down && P.inp?._p?.use) { this.tryBuild(P); if (this.phase === 'build' && dist2xz(P.body.p, this.door.p) < 6) this.t = Math.min(this.t, 0.5); }
    this.t -= dt;
    if (this.phase === 'build') {
      if (this.t <= 0) this.startWave();
    } else if (this.phase === 'wave') {
      this.spawnTick(dt);
      if (!this.queue.length && this.alive === 0) this.clearWave();
      else if (!this.queue.length && this.alive <= 4) { if ((this.fewT = (this.fewT || 0) + dt) > 12) this.stragglers(dt); } else this.fewT = 0;
    }
    for (const e of sim.enemies) if (e.alive && e.night) this.pickTarget(e);
    this.stepStructs(dt);
    this.stepEvent(dt);
  }
  startWave() {
    const sim = this.sim; this.wave++; this.phase = 'wave';
    const mix = this.day ? waveAt(this.N, this.wave - 1) : this.N.waves[this.wave - 1]; this.queue = [];
    for (const [type, n] of Object.entries(mix)) for (let i = 0; i < Math.max(1, Math.round(n * (type === 'brute' || type === 'twin' ? 1 : sim.mods.spawn))); i++) this.queue.push(type);
    sim.rng.shuffle(this.queue); this.spawnT = 0; this.total = this.queue.length; this.tolls = 0;
    sim.emit({ t: 'wave', n: this.wave, total: this.total, of: this.waves, night: this.n });
  }
  // the last few come to the fight; one that got lost behind a wall walks in from the street again, or the wave never ends
  stragglers(dt) {
    const sim = this.sim; for (const e of sim.enemies) {
      if (!e.alive || !e.night) continue; e.last = true; e.lostT = e.losT || e.hitT < 3 || (e.tgtS && dist2xz(e.tgtS.p, e.body.p) < 16) ? 0 : (e.lostT || 0) + dt; if (e.lostT < 18) continue;
      const m = sim.rng.pick(sim.level.marks.filter((q) => q.t === 'spawn')); e.body.p = [m.p[0], m.p[1] + 0.05, m.p[2]]; e.body.v = [0, 0, 0]; e.path = null; e.pathT = 0; e.lostT = 0;
    }
  }
  spawnTick(dt) {
    const sim = this.sim; this.spawnT -= dt;
    if (!this.queue.length || this.spawnT > 0 || this.alive >= 12 + 3 * sim.players.length) return;
    const spots = sim.level.marks.filter((m) => m.t === 'spawn'), m = sim.rng.pick(spots), grp = Math.min(this.queue.length, 2 + sim.rng.int(0, 2));
    for (let i = 0; i < grp; i++) this.spawnOne(this.queue.shift(), m);
    this.spawnT = 2.6 + sim.rng.next() * 1.8;
  }
  spawnOne(type, m) {
    const sim = this.sim; let p = [m.p[0] + (sim.rng.next() - 0.5) * 3, m.p[1] + 0.05, m.p[2] + (sim.rng.next() - 0.5) * 3], drop = false;
    if (this.event === 'float' && type !== 'wasp' && sim.rng.chance(0.45)) { const d = sim.rng.pick(sim.level.marks.filter((q) => q.t === 'drop')); p = [d.p[0] + (sim.rng.next() - 0.5) * 4, d.p[1] + 14, d.p[2] + (sim.rng.next() - 0.5) * 4]; drop = true; }
    const e = spawnEnemy(sim, type, p, { aware: true, wave: this.wave });
    if (this.N.hp > 1) e.hp = e.maxHp *= this.N.hp;
    if (this.day) maybeElite(sim, e, this.N.boss && type === 'brute' && this.day > 9 ? 1 : this.N.elite);
    e.night = true; e.tgtS = MELEE.has(type) && sim.rng.chance(type === 'brute' ? 0.9 : 0.6 + 0.05 * this.n) ? this.door : null;
    if (drop) { e.body.v[1] = -1; e.st.float = 1.2; e.floatY = p[1] - 6; }
    if (this.event === 'mirror' && (type === 'runner' || type === 'gunner') && sim.rng.chance(0.18)) e.shell = true;
    return e;
  }
  clearWave() {
    const sim = this.sim, last = this.wave >= this.waves && !this.endless;
    this.scrap += 40 + 10 * this.n; this.shards += 25;
    sim.emit({ t: 'waveclear', n: this.wave, night: this.n, last });
    if (last) { this.win(); return; }
    const D = this.door, mend = this.sim.L.tune?.mend || 0; if (mend && D.alive) D.hp = Math.min(D.maxHp, D.hp + D.maxHp * mend); // the people inside patch the door up between waves
    this.phase = 'build'; this.t = 20; sim.emit({ t: 'night', n: this.n, event: this.event, phase: 'build', t: this.t });
  }
  win() { this.result = 'won'; this.shards += 60 + 20 * this.n; this.sim.emit({ t: 'nightend', won: true, n: this.n, day: this.day, door: this.door.hp / this.door.maxHp }); }
  lose() { this.result = 'lost'; this.sim.emit({ t: 'nightend', won: false, n: this.n, day: this.day, door: 0 }); }
  // ---- towers and traps
  stepStructs(dt) {
    const sim = this.sim;
    for (const s of this.structs) {
      if (!s.alive) continue; s.cd -= dt; s.t += dt;
      const B = this.B[s.kind];
      if (s.kind === 'turret') {
        // a slow turn toward the nearest clone in range and sight, then short bursts
        let best = null, bd = (B.range * s.mult) ** 2;
        for (const e of sim.enemies) { if (!e.alive || e.spawnT > 0) continue; const d = dist2(e.body.p, s.p); if (d < bd && sim.world.los(s.p[0], s.p[1] + 1.45, s.p[2], e.body.p[0], e.body.p[1] + 1.1, e.body.p[2])) { bd = d; best = e; } }
        s.tgt = best?.id || null;
        if (best) {
          const want = Math.atan2(-(best.body.p[0] - s.p[0]), -(best.body.p[2] - s.p[2])); let da = want - s.aim; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; s.aim += da * Math.min(1, dt * 7);
          if (s.cd <= 0 && Math.abs(da) < 0.25) {
            s.cd = B.rate;
            const a = [s.p[0] - Math.sin(s.aim) * 0.6, s.p[1] + 1.45, s.p[2] - Math.cos(s.aim) * 0.6], b = [best.body.p[0], best.body.p[1] + 1.1, best.body.p[2]];
            if (best.shell) { this.hitStruct(s, B.dmg * 0.8, b); sim.emit({ t: 'reflect', p: b }); }
            else damageEnemy(sim, best, B.dmg * s.mult, { by: s.owner, how: 'turret', dir: [b[0] - a[0], 0, b[2] - a[2]].map((v, i, arr) => v / (Math.hypot(arr[0], arr[2]) || 1)), knock: 1.2 });
            sim.emit({ t: 'tshot', sid: s.id, a, b });
            if (this.event === 'bell' && !this.hushed(s.p)) this.noise += 1;
          }
        }
      } else if (s.kind === 'fire' || s.kind === 'float' || s.kind === 'silence') {
        if (s.cd > 0) continue;
        const hit = sim.enemies.filter((e) => e.alive && e.spawnT <= 0 && dist2xz(e.body.p, s.p) < B.r * B.r && Math.abs(e.body.p[1] - s.p[1]) < 2);
        if (!hit.length) continue;
        s.cd = B.cd;
        if (s.kind === 'fire') { for (const e of hit) ignite(sim, e, s.owner); sim.zones.push({ id: sim.nextId++, kind: 'fire', p: [...s.p], r: B.r, t: B.burn, dur: B.burn, dps: 0, friendly: true, owner: s.owner }); }
        if (s.kind === 'float') for (const e of sim.enemies) if (e.alive && !e.boss && dist2xz(e.body.p, s.p) < (B.r + 1) ** 2) { e.st.float = B.dur; e.floatY = e.body.p[1] + 3.5 + sim.rng.next(); e.floatBy = s.owner; e.body.v[1] = 6; e.body.onGround = false; e.tele = 0; e.charging = 0; e.burst = 0; }
        if (s.kind === 'silence') { sim.zones.push({ id: sim.nextId++, kind: 'silence', p: [...s.p], r: B.r, t: B.dur, dur: B.dur, owner: s.owner, stored: 0 }); s.cd = B.cd; }
        sim.emit({ t: 'trap', kind: s.kind, p: [...s.p], r: B.r, sid: s.id });
      }
    }
  }
  hushed(p) { return this.sim.zones.some((z) => z.kind === 'silence' && z.t > 0 && dist2xz(z.p, p) < (z.r + 6) ** 2); }
  stepEvent(dt) {
    const sim = this.sim;
    if (this.event === 'bell' && this.noise >= 90 && this.phase === 'wave' && (this.tolls || 0) < 2 + this.wave) { // the noise calls a pack (a few per wave at most)
      this.noise = 0; this.tolls = (this.tolls || 0) + 1; const m = sim.rng.pick(sim.level.marks.filter((q) => q.t === 'spawn'));
      for (let i = 0; i < 4; i++) this.spawnOne('runner', m);
      sim.emit({ t: 'belltoll', p: [...m.p] });
    }
    if (this.event === 'float' && this.phase === 'wave') {
      this.pulseT -= dt;
      if (this.pulseT <= 0) { // the gravity pulse: every clone and every barrier lifts for a few seconds
        this.pulseT = 26;
        for (const e of sim.enemies) if (e.alive) { e.st.float = 3; e.floatY = e.body.p[1] + 3; e.body.v[1] = 5; e.body.onGround = false; }
        for (const s of this.structs) if (s.alive && s.kind === 'barrier' && s.box) { s.box.solid = false; s.liftT = 4.5; }
        sim.emit({ t: 'gravpulse' });
      }
      for (const s of this.structs) if (s.liftT > 0) { s.liftT -= dt; if (s.liftT <= 0 && s.alive) s.box.solid = true; }
    }
  }
}
