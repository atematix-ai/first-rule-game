// The Guard (district 1 boss). He lives by his own rule: he never stands still — he circles,
// charges, slams. Three phases, and the arena changes with each:
//   1  the stone ring around the tower (y=7)            slam wave, flame sweep, charge, summons
//   2  the ring falls away into the burning market below  + fire pools, leaps
//   3  he climbs the tower; on the clock dial the hands sweep backwards (jump the low one,
//      slide under the high one) while he fights at full speed
// Finale: at zero he finally stops — and his own rule burns him to pieces.
import { damagePlayer, damageEnemy, dist2, dist2xz, nearestPlayer } from './combat.js';
import { spawnEnemy } from './enemies.js';

const yawTo = (a, b) => Math.atan2(-(b[0] - a[0]), -(b[2] - a[2]));
const angD = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export class Boss {
  constructor(sim, M, id) {
    this.sim = sim; this.M = M; this.id = id;
    const B = sim.D.enemies.bosses.find((b) => b.id === id) || { hp: 5200, phases: [0.66, 0.33] };
    this.B = B; this.mk = (t) => M.marks.find((m) => m.t === t);
    const m = this.mk('boss'); this.ringY = m.p[1]; this.centre = [m.p[0], 0, m.p[2] - 0];
    const tower = M.marks.find((x) => x.t === 'hands'); this.top = tower.p[1]; this.centre = [tower.p[0], 0, tower.p[2]]; this.handR = tower.r;
    const def = { id: 'guard', name: B.name, hp: B.hp, glow: '#ff7a1a', scale: 2.1, headMult: 1.6, backMult: 2.2, shards: 60, boss: true };
    const hp = B.hp * sim.mods.enemyHp;
    const e = this.e = {
      id: 90000 + sim.nextId++, type: 'guard', def, scale: def.scale, hp, maxHp: hp, alive: true, aware: true, spawnT: 0, boss: true,
      body: { p: [...m.p], v: [0, 0, 0], r: 0.9, h: 3.8, onGround: false, stepH: 0.6, held: {} }, yaw: m.yaw ?? 0, want: [0, 0],
      st: { burn: 0, heat: 0, silence: 0, float: 0, mirror: 0, panic: 0 }, lean: [0, 0], flash: 0, hitT: 9, stagger: 0, still: 0, anim: 'idle', state: 'boss', airT: 0, spin: 0, tele: 0,
    };
    sim.enemies.push(e);
    this.phase = 1; this.mode = 'intro'; this.t = 0; this.cool = 2.5; this.atk = null; this.orbit = 1; this.invuln = true;
    this.waves = []; this.sweep = null; this.hands = null; this.dead = false; this.summons = 0;
    sim.emit({ t: 'boss', id, name: B.name, e: e.id, phase: 1 });
    M.emit({ t: 'say', key: 'd1_boss_guard_1', who: sim.D.story?.lines?.d1_boss_guard_1?.who, text: sim.D.story?.lines?.d1_boss_guard_1?.ar });
    M.goal = { text: 'اهزم الحارس', p: null, id: 'boss' };
    M.emit({ t: 'goal', text: M.goal.text });
  }
  get frac() { return Math.max(0, this.e.hp / this.e.maxHp); }
  target() { return nearestPlayer(this.sim, this.e.body.p); }

  step(dt) {
    const sim = this.sim, e = this.e; this.t += dt;
    if (this.dead) return;
    e.flash = Math.max(0, e.flash - dt); e.hitT += dt; e.stagger = Math.max(0, (e.stagger || 0) - dt);
    this.stepWaves(dt); this.stepSweep(dt); this.stepHands(dt); if (this.onTop) this.stepTopFall(); else if (this.phase === 1 && this.mode !== 'intro') this.stepRingFall(dt);
    e.invuln = this.invuln; // no damage while the arena is changing
    if (this.mode === 'fight') {
      if (this.phase === 1 && this.frac < this.B.phases[0]) return this.toFall();
      if (this.phase === 2 && this.frac < this.B.phases[1]) return this.toClimb();
      if (this.phase === 3 && e.hp <= 1.5) return this.toFinale();
    }
    switch (this.mode) {
      case 'intro': this.face(dt); if (this.t > 2.6) this.go('fight'); break;
      case 'fight': this.fight(dt); break;
      case 'fall': this.falling(dt); break;
      case 'climb': this.climbing(dt); break;
      case 'finale': this.finale(dt); break;
    }
    this.move(dt);
  }
  go(mode) { this.mode = mode; this.t = 0; this.invuln = mode !== 'fight'; this.e.invuln = this.invuln; }
  face(dt, p) { const P = p || this.target()?.body.p; if (!P) return; const want = yawTo(this.e.body.p, P); this.e.yaw += angD(this.e.yaw, want) * Math.min(1, dt * 6); }

  // ---------------------------------------------------------------- movement (he never stops)
  move(dt) {
    const e = this.e, b = e.body, sim = this.sim;
    if (this.jump) { // scripted leap: parabola to a point
      const J = this.jump; J.t += dt / J.dur; const t = Math.min(1, J.t);
      b.p = [J.a[0] + (J.b[0] - J.a[0]) * t, J.a[1] + (J.b[1] - J.a[1]) * t + Math.sin(t * Math.PI) * J.h, J.a[2] + (J.b[2] - J.a[2]) * t]; b.v = [0, 0, 0];
      if (t >= 1) { this.jump = null; b.onGround = true; sim.emit({ t: 'thud', p: [...b.p], big: true }); sim.emit({ t: 'quake', p: [...b.p], k: 0.7 }); J.done?.(); }
      return;
    }
    let wx = 0, wz = 0, sp = 4.2 + this.phase * 0.6;
    if (this.atk?.kind === 'charge' && this.atk.go) { wx = this.atk.dir[0]; wz = this.atk.dir[2]; sp = 17; }
    else if (this.atk && this.atk.kind !== 'sweep' && this.atk.kind !== 'summon') { wx = 0; wz = 0; sp = 0; }
    else if (this.mode === 'fight' || this.mode === 'intro') {
      const P = this.target(); if (P) {
        const dx = b.p[0] - P.body.p[0], dz = b.p[2] - P.body.p[2], d = Math.hypot(dx, dz) || 1;
        const want = this.phase === 3 ? 7 : 10, rad = (d - want) * -0.25;
        wx = (-dz / d) * this.orbit + dx / d * rad; wz = (dx / d) * this.orbit + dz / d * rad;
        // keep inside the arena disc of this phase
        const c = this.centre, cd = Math.hypot(b.p[0] - c[0], b.p[2] - c[2]), lim = this.phase === 1 ? 15 : this.phase === 2 ? 22 : 9.5, inner = this.phase === 1 ? 8.5 : this.phase === 2 ? 8 : 0;
        if (cd > lim) { wx -= (b.p[0] - c[0]) / cd * 2; wz -= (b.p[2] - c[2]) / cd * 2; }
        if (cd < inner + 0.6) { wx += (b.p[0] - c[0]) / cd * 2; wz += (b.p[2] - c[2]) / cd * 2; }
        if (sim.rng.chance(dt * 0.25)) this.orbit *= -1;
      }
    }
    const wl = Math.hypot(wx, wz); if (wl > 1e-3) { wx /= wl; wz /= wl; }
    b.v[0] += (wx * sp - b.v[0]) * Math.min(1, dt * 5); b.v[2] += (wz * sp - b.v[2]) * Math.min(1, dt * 5); b.v[1] -= sim.g * dt;
    sim.world.move(b, dt);
    if (this.atk?.kind !== 'charge' || !this.atk.go) this.face(dt);
    if (b.p[1] < -20) { b.p = [...this.mk('bossLow').p]; b.v = [0, 0, 0]; }
    // knocked off his stage (ring in phase 1, the dial in phase 3): he leaps straight back up
    const stageY = this.phase === 1 ? this.ringY : this.phase === 3 && this.onTop ? this.top : null;
    if (stageY != null && this.mode === 'fight' && !this.jump && b.p[1] < stageY - 2.5) {
      this.atk = null; this.sweep = null; const c = this.centre, a = Math.atan2(b.p[2] - c[2], b.p[0] - c[0]), r = this.phase === 1 ? 12 : 5;
      this.jump = { a: [...b.p], b: [c[0] + Math.cos(a) * r, stageY + 0.1, c[2] + Math.sin(a) * r], t: 0, dur: 1.1, h: 7, done: () => this.wave(9, 12, 20) }; sim.emit({ t: 'leap', e: e.id, p: [...b.p] });
    }
  }

  // ---------------------------------------------------------------- attacks
  fight(dt) {
    const sim = this.sim, e = this.e;
    if (this.atk) return this.runAttack(dt);
    this.cool -= dt * (this.phase === 3 ? 1.35 : 1);
    if (this.cool > 0) return;
    const P = this.target(); if (!P) return;
    const d = Math.sqrt(dist2xz(P.body.p, e.body.p));
    const opts = [['slam', d < 13 ? 3 : 1], ['sweep', d < 14 ? 2.5 : 0.5], ['charge', d > 6 ? 2.5 : 0.8], ['summon', this.summonsAlive() < 3 ? 1.2 : 0]];
    if (this.phase >= 2) opts.push(['leap', d > 9 ? 2 : 0.5]);
    let tot = opts.reduce((s, o) => s + o[1], 0), r = sim.rng.next() * tot, kind = 'slam';
    for (const [k, w] of opts) { r -= w; if (r <= 0) { kind = k; break; } }
    this.atk = { kind, t: 0 };
    sim.emit({ t: 'bossatk', kind, e: e.id });
  }
  summonsAlive() { return this.sim.enemies.filter((x) => x.alive && x.summonBy === this.e.id).length; }
  runAttack(dt) {
    const A = this.atk, sim = this.sim, e = this.e, P = this.target(); A.t += dt;
    const end = (cool) => { this.atk = null; this.cool = cool * (this.phase === 3 ? 0.7 : 1); e.anim = 'idle'; };
    switch (A.kind) {
      case 'slam': // wind up, then a ring wave runs out along the floor: jump it
        e.anim = A.t < 0.9 ? 'windup' : 'slam';
        if (A.t >= 0.9 && !A.done) { A.done = true; this.wave(18, 13, 24); sim.emit({ t: 'bossslam', p: [...e.body.p] }); }
        if (A.t > 1.5) end(1.4);
        break;
      case 'sweep': // a low jet of flame turns around him: jump over it or dash through
        e.anim = 'sweep';
        if (!A.start) { A.start = true; const a0 = P ? Math.atan2(P.body.p[2] - e.body.p[2], P.body.p[0] - e.body.p[0]) : 0; A.dir = sim.rng.sign(); this.sweep = { a: a0 - A.dir * 1.9, dir: A.dir, len: 15, h: 0.9, t: 0 }; sim.emit({ t: 'bosssweep', on: true }); }
        if (A.t > 0.6) this.sweep.a += A.dir * dt * 1.75;
        if (A.t > 2.9) { this.sweep = null; sim.emit({ t: 'bosssweep', on: false }); end(1.2); }
        break;
      case 'charge': // tells you where he is going, then runs and leaves fire; a wall stuns him
        if (!A.dir && P) { const dx = P.body.p[0] - e.body.p[0], dz = P.body.p[2] - e.body.p[2], dl = Math.hypot(dx, dz) || 1; A.dir = [dx / dl, 0, dz / dl]; e.yaw = yawTo(e.body.p, P.body.p); sim.emit({ t: 'windup', e: e.id, p: [...e.body.p], kind: 'charge' }); }
        e.anim = A.t < 0.7 ? 'windup' : 'charge';
        if (A.t >= 0.7 && !A.go && !A.stun) A.go = true;
        if (A.go) {
          if (sim.tick % 6 === 0) sim.zones.push({ id: sim.nextId++, kind: 'fire', p: [...e.body.p], r: 1.3, t: 3, dur: 3, owner: 'enemy', dps: 12 });
          for (const Q of sim.players) if (Q.alive && !Q.down && dist2xz(Q.body.p, e.body.p) < 2.0 ** 2 && Math.abs(Q.body.p[1] - e.body.p[1]) < 2.5 && !A.hit?.has(Q.id)) { (A.hit ||= new Set()).add(Q.id); damagePlayer(sim, Q, 28, e.body.p, { how: 'charge' }); Q.body.v[0] += A.dir[0] * 14; Q.body.v[2] += A.dir[2] * 14; Q.body.v[1] = 6; }
          { const c = this.centre, cd = Math.hypot(e.body.p[0] - c[0], e.body.p[2] - c[2]), lim = this.phase === 1 ? 15.5 : this.phase === 2 ? 23 : 9.5; // skids to a stop at the edge of his arena
            if (cd > lim && (e.body.p[0] - c[0]) * A.dir[0] + (e.body.p[2] - c[2]) * A.dir[2] > 0) { A.go = false; A.stun = A.t; e.stagger = 0.9; e.body.v[0] *= 0.2; e.body.v[2] *= 0.2; sim.emit({ t: 'thud', p: [...e.body.p], big: true }); } }
          if (A.go && e.body.hitWall && A.t > 0.9) { e.stagger = 1.6; sim.emit({ t: 'slam', e: e.id, p: [...e.body.p], n: [e.body.hitWall[0], 0, e.body.hitWall[1]], sp: 17 }); this.wave(8, 10, 18); A.stun = A.t; A.go = false; }
        }
        if (A.stun && A.t - A.stun > 1.6) end(1.0); else if (!A.stun && A.t > 2.1) end(1.0);
        break;
      case 'summon': {
        e.anim = 'roar';
        if (!A.done && A.t > 0.6) { A.done = true; this.summon(this.phase === 1 ? 3 : 4); }
        if (A.t > 1.3) end(0.8);
        break;
      }
      case 'leap': { // jumps to where you are; lands with a short wave
        e.anim = 'jump';
        if (!A.done && P) { A.done = true; const to = [P.body.p[0], P.body.p[1], P.body.p[2]]; this.jump = { a: [...e.body.p], b: to, t: 0, dur: 1.0, h: 6, done: () => this.wave(9, 12, 20) }; sim.emit({ t: 'leap', e: e.id, p: [...e.body.p] }); }
        if (A.t > 1.5) end(1.1);
        break;
      }
    }
  }
  summon(n) {
    const tag = this.phase === 1 ? 'k_ring' : this.phase === 2 ? 'k_low' : 'k_ring';
    const marks = this.M.tagged(tag); if (!marks.length) return;
    for (let i = 0; i < n; i++) {
      const m = marks[(this.summons++) % marks.length];
      if (this.phase === 3) { const a = this.sim.rng.next() * 6.28; const p = [this.centre[0] + Math.cos(a) * 9, this.top + 0.1, this.centre[2] + Math.sin(a) * 9]; const x = spawnEnemy(this.sim, 'runner', p, { aware: true }); x.summonBy = this.e.id; continue; }
      const x = spawnEnemy(this.sim, i === 0 && this.phase === 2 ? 'gunner' : 'runner', [...m.p], { aware: true }); x.summonBy = this.e.id;
    }
    this.sim.emit({ t: 'bossroar', e: this.e.id });
  }
  // expanding ring on the floor: hurts whoever is on the ground when it passes under them
  wave(rMax, speed, dmg) { this.waves.push({ p: [...this.e.body.p], r: 0.5, rMax, speed, dmg, hit: new Set() }); this.sim.emit({ t: 'bosswave', p: [...this.e.body.p], rMax, speed }); }
  stepWaves(dt) {
    for (const W of this.waves) {
      const r0 = W.r; W.r += W.speed * dt;
      for (const P of this.sim.players) {
        if (!P.alive || P.down || W.hit.has(P.id)) continue;
        const d = Math.sqrt(dist2xz(P.body.p, W.p)), dy = P.body.p[1] - W.p[1];
        if (d >= r0 - 0.4 && d <= W.r + 0.4 && dy < 0.7 && dy > -1.5) { W.hit.add(P.id); damagePlayer(this.sim, P, W.dmg, W.p, { how: 'wave' }); const k = (P.body.p[0] - W.p[0]) / (d || 1), q = (P.body.p[2] - W.p[2]) / (d || 1); P.body.v[0] += k * 8; P.body.v[2] += q * 8; P.body.v[1] = 7; }
      }
    }
    this.waves = this.waves.filter((W) => W.r < W.rMax);
  }
  stepSweep(dt) {
    const S = this.sweep; if (!S) return; const e = this.e;
    S.t += dt;
    for (const P of this.sim.players) {
      if (!P.alive || P.down) continue;
      const dx = P.body.p[0] - e.body.p[0], dz = P.body.p[2] - e.body.p[2], d = Math.hypot(dx, dz), dy = P.body.p[1] - e.body.p[1];
      if (d > S.len || d < 0.5 || dy > S.h || dy < -1.5) continue;
      const a = Math.atan2(dz, dx); if (Math.abs(angD(a, S.a)) * d > 0.9) continue;
      if ((P.sweepT || 0) > this.sim.time) continue; P.sweepT = this.sim.time + 0.45;
      damagePlayer(this.sim, P, 16, e.body.p, { how: 'fire' });
    }
  }
  // clock hands (phase 3): low hand = jump, high hand = slide
  stepHands(dt) {
    const H = this.hands; if (!H) return;
    for (const h of H) {
      h.a += h.w * dt;
      for (const P of this.sim.players) {
        if (!P.alive || P.down) continue;
        const dx = P.body.p[0] - this.centre[0], dz = P.body.p[2] - this.centre[2], d = Math.hypot(dx, dz);
        if (d < 1.4 || d > this.handR) continue;
        const a = Math.atan2(dz, dx); if (Math.abs(angD(h.a, a)) * d > 0.55) continue;
        const y0 = P.body.p[1] - this.top, y1 = y0 + P.body.h;
        if (y1 < h.y0 || y0 > h.y1) continue;
        if ((P.handT || 0) > this.sim.time) continue; P.handT = this.sim.time + 0.8;
        damagePlayer(this.sim, P, 20, P.body.p, { how: 'hand' });
        const tx = -Math.sin(h.a) * Math.sign(h.w), tz = Math.cos(h.a) * Math.sign(h.w); P.body.v[0] += tx * 11; P.body.v[2] += tz * 11; P.body.v[1] = 4;
        this.sim.emit({ t: 'handhit', who: P.id, p: [...P.body.p] });
      }
      for (const x of this.sim.enemies) if (x.alive && !x.boss) { const dx = x.body.p[0] - this.centre[0], dz = x.body.p[2] - this.centre[2], d = Math.hypot(dx, dz); if (d > 1.4 && d < this.handR && Math.abs(angD(h.a, Math.atan2(dz, dx))) * d < 0.5 && x.body.p[1] - this.top < h.y1) damageEnemy(this.sim, x, 200, { how: 'hand', dir: [-Math.sin(h.a), 0, Math.cos(h.a)], knock: 14, up: 4 }); }
    }
  }
  // what a bot (or a hint) should do right now to dodge: 'jump' | 'slide' | null
  threat(P) {
    for (const W of this.waves) { const d = Math.sqrt(dist2xz(P.body.p, W.p)); if (d - W.r > 0 && d - W.r < 1.6 && Math.abs(P.body.p[1] - W.p[1]) < 1) return 'jump'; }
    if (this.sweep) { const e = this.e, dx = P.body.p[0] - e.body.p[0], dz = P.body.p[2] - e.body.p[2], d = Math.hypot(dx, dz); if (d < this.sweep.len) { const a = Math.atan2(dz, dx), ahead = angD(this.sweep.a, a) * this.sweep.dir; if (ahead > 0 && ahead * d < 2.2) return 'jump'; } }
    if (this.hands) for (const h of this.hands) { const dx = P.body.p[0] - this.centre[0], dz = P.body.p[2] - this.centre[2], d = Math.hypot(dx, dz); if (d < 1.4 || d > this.handR) continue; const ahead = angD(h.a, Math.atan2(dz, dx)) * Math.sign(h.w); if (ahead > 0 && ahead * d < 2.6) return h.y0 > 0.8 ? 'slide' : 'jump'; }
    return null;
  }

  // ---------------------------------------------------------------- phase changes
  toFall() { // phase 1 -> 2: he slams the ring and it falls into the market below
    this.phase = 2; this.go('fall'); this.atk = null; this.sweep = null;
    const sim = this.sim, M = this.M, e = this.e;
    sim.emit({ t: 'bossphase', phase: 2 }); M.emit({ t: 'say', key: 'd1_boss_guard_2', who: sim.D.story?.lines?.d1_boss_guard_2?.who, text: sim.D.story?.lines?.d1_boss_guard_2?.ar });
    this.jump = { a: [...e.body.p], b: [this.centre[0], this.ringY + 0.1, this.centre[2] + 9], t: 0, dur: 0.9, h: 5, done: () => {
      this.wave(18, 16, 10);
      for (let i = 0; i < 8; i++) M.later(0.35 + i * 0.22, () => M.groupAct('ring' + i, 'fall'));
      M.later(0.4, () => M.groupAct('ringrail', 'fall'));
      M.later(2.4, () => { const low = this.mk('bossLow'); this.jump = { a: [...e.body.p], b: [...low.p], t: 0, dur: 0.6, h: 1, done: () => this.go('fight') }; sim.checkpoint = M.markById('k1') || sim.checkpoint; for (let i = 0; i < 5; i++) { const a = i * 1.26, r = 14 + (i % 2) * 6; sim.zones.push({ id: sim.nextId++, kind: 'fire', p: [this.centre[0] + Math.cos(a) * r, 0, this.centre[2] + Math.sin(a) * r], r: 2.2, t: 60, dur: 60, owner: 'enemy', dps: 10 }); } });
    } };
  }
  falling() {}
  toClimb() { // phase 2 -> 3: he climbs to the clock; the stair opens
    this.phase = 3; this.go('climb'); this.atk = null; this.sweep = null;
    const sim = this.sim, M = this.M, e = this.e;
    sim.emit({ t: 'bossphase', phase: 3 }); M.emit({ t: 'say', key: 'd1_boss_guard_3', who: sim.D.story?.lines?.d1_boss_guard_3?.who, text: sim.D.story?.lines?.d1_boss_guard_3?.ar });
    const top = this.mk('bossTop');
    this.jump = { a: [...e.body.p], b: [...top.p], t: 0, dur: 1.6, h: 18 };
    M.groupAct('stairgate', 'open');
    M.goal = { text: 'اصعد إلى الساعة', p: M.markById('k_stair')?.p, id: 'k_stair' }; M.emit({ t: 'goal', text: M.goal.text });
    M.addSpawner({ tag: 'k_stair', mix: { runner: 4 }, aware: true, trickle: 1.4 });
    for (const z of sim.zones) if (z.kind === 'fire' && z.t > 10) z.t = 3;
  }
  climbing(dt) {
    const k = this.M.markById('k_top');
    if (this.M.alivePlayers().some((P) => P.body.p[1] > this.top - 1 && dist2xz(P.body.p, k.p) < 12 * 12)) {
      this.sim.checkpoint = this.M.markById('k2') || this.sim.checkpoint;
      this.hands = [{ a: 0, w: -0.5, y0: 0.0, y1: 0.75 }, { a: Math.PI, w: -0.8, y0: 1.15, y1: 2.4 }];
      this.sim.emit({ t: 'hands', on: true }); this.M.goal = { text: 'اهزم الحارس', p: null, id: 'boss' }; this.M.emit({ t: 'goal', text: this.M.goal.text });
      this.go('fight'); this.cool = 1.5; this.onTop = true;
    }
  }
  // on the clock face a fall is not a death: the updraft of the burning market throws you back up (15 dmg)
  // phase 1 is fought on the ring: whoever drops into the market below is lifted back after a moment
  stepRingFall(dt) {
    const k0 = this.M.markById('k0'); if (!k0) return;
    for (const P of this.sim.players) {
      if (!P.alive || P.down) continue;
      if (P.body.p[1] < this.ringY - 3 && Math.hypot(P.body.p[0] - this.centre[0], P.body.p[2] - this.centre[2]) < 32) { P.ringFallT = (P.ringFallT || 0) + dt; if (P.ringFallT > 1.2) { P.ringFallT = 0; damagePlayer(this.sim, P, 10, P.body.p, { how: 'fall' }); this.sim.placeAt(P, k0); this.sim.emit({ t: 'pitfall', who: P.id }); } }
      else P.ringFallT = 0;
    }
  }
  stepTopFall() {
    const k2 = this.M.markById('k2'); if (!k2) return;
    for (const P of this.sim.players) if (P.alive && !P.down && P.body.p[1] < this.top - 5) { damagePlayer(this.sim, P, 15, P.body.p, { how: 'fall' }); this.sim.placeAt(P, k2); this.sim.emit({ t: 'pitfall', who: P.id }); }
  }
  toFinale() { // he stops. His own rule burns him.
    this.go('finale'); this.atk = null; this.sweep = null; this.waves = []; this.hands = null;
    this.e.hp = 1; this.e.anim = 'still'; this.e.body.v = [0, 0, 0];
    this.sim.emit({ t: 'bossfinale', e: this.e.id, p: [...this.e.body.p] }); this.sim.emit({ t: 'hands', on: false });
    for (const x of this.sim.enemies) if (x.alive && !x.boss) damageEnemy(this.sim, x, 999, { how: 'rule' });
  }
  finale(dt) {
    const e = this.e; e.st.heat = Math.min(1, this.t / 2.6); e.burnT = this.t;
    if (this.t > 2.6 && !this.dead) {
      this.dead = true; e.alive = false; e.deadT = 0; this.sim.stats.kills++;
      this.sim.emit({ t: 'kill', e: e.id, type: 'guard', p: [...e.body.p], v: [0, 4, 0], by: null, how: 'rule', scale: e.scale, burning: true, h: e.body.h, boss: true });
      this.sim.emit({ t: 'bossdead', id: this.id, p: [...e.body.p] });
    }
  }
}
