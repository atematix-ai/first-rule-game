// Bosses of districts 2–5. A shared base (body, phases, orbit movement, leaps, ground rings,
// summons, bot threat hints, the finale where the boss's own rule kills it) and one subclass each.
// The district 1 Guard lives in boss.js (written first, kept as is).
import { damagePlayer, damageEnemy, dist2xz, nearestPlayer } from './combat.js';
import { spawnEnemy, enemyShot } from './enemies.js';

const yawTo = (a, b) => Math.atan2(-(b[0] - a[0]), -(b[2] - a[2]));
const angD = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const say = (M, key) => { const L = M.sim.D.story?.lines?.[key]; if (L) M.emit({ t: 'say', key, who: L.who, text: L.ar }); };

export class BaseBoss {
  constructor(sim, M, id, o = {}) {
    this.sim = sim; this.M = M; this.id = id;
    const B = sim.D.enemies.bosses.find((b) => b.id === id) || { hp: 6000, phases: [0.66, 0.33] };
    this.B = B; this.mk = (t) => M.marks.find((m) => m.t === t && m.space === M.space?.id) || M.marks.find((m) => m.t === t);
    const m = this.mk('boss'), ar = this.mk('arena');
    this.centre = ar ? [ar.p[0], ar.p[1], ar.p[2]] : [m.p[0], m.p[1], m.p[2]]; this.R = ar?.r || 20; this.floorY = this.centre[1];
    const def = { id, name: B.name, hp: B.hp, glow: o.glow || '#ffd080', scale: o.scale || 2.1, headMult: o.headMult ?? 1.6, backMult: o.backMult ?? 1.6, shards: 60, boss: true };
    const hp = B.hp * sim.mods.enemyHp;
    this.e = {
      id: 90000 + sim.nextId++, type: o.type || id, def, scale: def.scale, hp, maxHp: hp, alive: true, aware: true, spawnT: 0, boss: true,
      body: { p: [...m.p], v: [0, 0, 0], r: 0.9, h: o.h || 3.8, onGround: false, stepH: 0.6, held: {} }, yaw: m.yaw ?? 0, want: [0, 0],
      st: { burn: 0, heat: 0, silence: 0, float: 0, mirror: 0, panic: 0 }, lean: [0, 0], flash: 0, hitT: 9, stagger: 0, still: 0, anim: 'idle', state: 'boss', airT: 0, spin: 0, tele: 0,
    };
    sim.enemies.push(this.e);
    this.phase = 1; this.mode = 'intro'; this.t = 0; this.cool = 2.5; this.atk = null; this.orbit = 1; this.invuln = true;
    this.waves = []; this.dead = false; this.summons = 0; this.want = 10; this.speed = 4.2;
    sim.emit({ t: 'boss', id, name: B.name, e: this.e.id, phase: 1 });
    if (o.intro) say(M, o.intro);
    M.goal = { text: o.goal || 'اهزم ' + B.name, p: null, id: 'boss' }; M.emit({ t: 'goal', text: M.goal.text });
  }
  get frac() { return Math.max(0, this.e.hp / this.e.maxHp); }
  target() { return nearestPlayer(this.sim, this.e.body.p); }
  step(dt) {
    const e = this.e; this.t += dt;
    if (this.dead) return;
    e.flash = Math.max(0, e.flash - dt); e.hitT += dt; e.stagger = Math.max(0, (e.stagger || 0) - dt);
    this.stepWaves(dt); this.tick?.(dt);
    e.invuln = this.invuln;
    if (this.mode === 'fight') {
      if (this.phase === 1 && this.frac < this.B.phases[0]) return this.toPhase(2);
      if (this.phase === 2 && this.frac < this.B.phases[1]) return this.toPhase(3);
      if (this.phase === 3 && e.hp <= 1.5) return this.toFinale();
    }
    if (this.mode === 'intro') { this.face(dt); if (this.t > 2.6) this.go('fight'); }
    else if (this.mode === 'fight') { if (this.atk) this.runAttack(dt); else { this.cool -= dt * (this.phase === 3 ? 1.35 : 1); if (this.cool <= 0) this.pickAttack(); } }
    else if (this.mode === 'trans') { if (this.t > (this.transDur || 3)) this.go('fight'); }
    else if (this.mode === 'finale') this.finale(dt);
    this.move(dt);
  }
  go(mode) { this.mode = mode; this.t = 0; this.invuln = mode !== 'fight'; this.e.invuln = this.invuln; }
  face(dt, p) { const P = p || this.target()?.body.p; if (!P) return; this.e.yaw += angD(this.e.yaw, yawTo(this.e.body.p, P)) * Math.min(1, dt * 6); }
  pickAttack() {
    const opts = this.attacks(); let tot = opts.reduce((s, o) => s + o[1], 0), r = this.sim.rng.next() * tot, kind = opts[0][0];
    for (const [k, w] of opts) { r -= w; if (r <= 0) { kind = k; break; } }
    this.atk = { kind, t: 0 }; this.sim.emit({ t: 'bossatk', kind, e: this.e.id });
  }
  end(cool) { this.atk = null; this.cool = cool * (this.phase === 3 ? 0.7 : 1); this.e.anim = 'idle'; }
  goalPoint() { return this.target()?.body.p; }
  move(dt) {
    const e = this.e, b = e.body, sim = this.sim;
    if (this.jump) {
      const J = this.jump; J.t += dt / J.dur; const t = Math.min(1, J.t);
      b.p = [J.a[0] + (J.b[0] - J.a[0]) * t, J.a[1] + (J.b[1] - J.a[1]) * t + Math.sin(t * Math.PI) * J.h, J.a[2] + (J.b[2] - J.a[2]) * t]; b.v = [0, 0, 0];
      if (t >= 1) { this.jump = null; b.onGround = true; sim.emit({ t: 'thud', p: [...b.p], big: true }); sim.emit({ t: 'quake', p: [...b.p], k: 0.7 }); J.done?.(); }
      return;
    }
    let wx = 0, wz = 0, sp = this.speed + this.phase * 0.6;
    if (this.atk?.dash) { wx = this.atk.dash[0]; wz = this.atk.dash[2]; sp = this.atk.dashSp || 16; }
    else if (this.atk && !this.atk.walk) sp = 0;
    else if (this.mode === 'fight' || this.mode === 'intro') {
      const G = this.goalPoint(); if (G) {
        const dx = b.p[0] - G[0], dz = b.p[2] - G[2], d = Math.hypot(dx, dz) || 1, rad = (d - this.want) * -0.25;
        wx = (-dz / d) * this.orbit + dx / d * rad; wz = (dx / d) * this.orbit + dz / d * rad;
        if (sim.rng.chance(dt * 0.25)) this.orbit *= -1;
      }
    }
    const c = this.centre, cd = Math.hypot(b.p[0] - c[0], b.p[2] - c[2]), lim = this.R - 2;
    if (cd > lim) { wx -= (b.p[0] - c[0]) / cd * 2; wz -= (b.p[2] - c[2]) / cd * 2; if (this.atk?.dash && (b.p[0] - c[0]) * this.atk.dash[0] + (b.p[2] - c[2]) * this.atk.dash[2] > 0) this.atk.dash = null; }
    const wl = Math.hypot(wx, wz); if (wl > 1e-3) { wx /= wl; wz /= wl; }
    b.v[0] += (wx * sp - b.v[0]) * Math.min(1, dt * 5); b.v[2] += (wz * sp - b.v[2]) * Math.min(1, dt * 5); b.v[1] -= sim.g * dt;
    sim.world.move(b, dt);
    if (!this.atk?.dash && !this.blind) this.face(dt);
    if (b.p[1] < this.floorY - 20) { b.p = [...this.mk('bossLow').p]; b.v = [0, 0, 0]; }
  }
  leapTo(to, dur = 1, h = 6, done) { this.jump = { a: [...this.e.body.p], b: to, t: 0, dur, h, done }; this.sim.emit({ t: 'leap', e: this.e.id, p: [...this.e.body.p] }); }
  summonAt(tag, mix) {
    const marks = this.M.tagged(tag); if (!marks.length) return;
    for (const [type, n] of Object.entries(mix)) for (let i = 0; i < n; i++) { const m = marks[(this.summons++) % marks.length]; const x = spawnEnemy(this.sim, type, [...m.p], { aware: true }); x.summonBy = this.e.id; }
    this.sim.emit({ t: 'bossroar', e: this.e.id });
  }
  summonsAlive() { return this.sim.enemies.filter((x) => x.alive && x.summonBy === this.e.id).length; }
  // a ring that runs out along the floor. hi: a high ring (duck or slide under it) instead of a low one (jump it)
  wave(rMax, speed, dmg, o = {}) { const p = o.p || [this.e.body.p[0], Math.min(this.e.body.p[1], this.floorY + 0.3), this.e.body.p[2]]; this.waves.push({ p, r: o.r0 || 0.5, rMax, speed, dmg, hi: !!o.hi, hit: new Set(), kind: o.kind }); this.sim.emit({ t: 'bosswave', p, rMax, speed, hi: !!o.hi, kind: o.kind || this.id }); }
  stepWaves(dt) {
    for (const W of this.waves) {
      const r0 = W.r; W.r += W.speed * dt;
      for (const P of this.sim.players) {
        if (!P.alive || P.down || W.hit.has(P.id)) continue;
        const d = Math.sqrt(dist2xz(P.body.p, W.p)), dy = P.body.p[1] - W.p[1];
        if (d < r0 - 0.4 || d > W.r + 0.4) continue;
        const hitIt = W.hi ? dy > -1.5 && dy + P.body.h > 1.25 && dy < 3.2 : dy < 0.7 && dy > -1.5;
        if (!hitIt) continue;
        W.hit.add(P.id); damagePlayer(this.sim, P, W.dmg, W.p, { how: 'wave' });
        const k = (P.body.p[0] - W.p[0]) / (d || 1), q = (P.body.p[2] - W.p[2]) / (d || 1); P.body.v[0] += k * 8; P.body.v[2] += q * 8; P.body.v[1] = 6;
      }
      for (const x of this.sim.enemies) if (x.alive && !x.boss && !W.hit.has('e' + x.id)) { const d = Math.sqrt(dist2xz(x.body.p, W.p)); if (d >= r0 - 0.4 && d <= W.r + 0.4 && Math.abs(x.body.p[1] - W.p[1]) < 1) { W.hit.add('e' + x.id); damageEnemy(this.sim, x, 40, { how: 'wave', up: 3 }); } }
    }
    this.waves = this.waves.filter((W) => W.r < W.rMax);
  }
  threat(P) {
    for (const W of this.waves) { const d = Math.sqrt(dist2xz(P.body.p, W.p)); if (d - W.r > 0 && d - W.r < (W.hi ? 2.4 : 1.6) && Math.abs(P.body.p[1] - W.p[1]) < 1.2) return W.hi ? 'slide' : 'jump'; }
    return this.extraThreat?.(P) || null;
  }
  toFinale() {
    this.go('finale'); this.atk = null; this.waves = [];
    this.e.hp = 1; this.e.anim = 'still'; this.e.body.v = [0, 0, 0];
    this.sim.emit({ t: 'bossfinale', e: this.e.id, p: [...this.e.body.p], id: this.id });
    for (const x of this.sim.enemies) if (x.alive && !x.boss) damageEnemy(this.sim, x, 999, { how: 'rule' });
  }
  finale(dt) {
    const e = this.e; e.st.heat = Math.min(1, this.t / 2.6);
    if (this.t > (this.finaleDur || 2.8) && !this.dead) {
      this.dead = true; e.alive = false; e.deadT = 0; this.sim.stats.kills++;
      this.sim.emit({ t: 'kill', e: e.id, type: e.type, p: [...e.body.p], v: [0, 4, 0], by: null, how: 'rule', scale: e.scale, h: e.body.h, boss: true });
      this.sim.emit({ t: 'bossdead', id: this.id, p: [...e.body.p] });
    }
  }
}

// ---------------------------------------------------------------- District 2: the Bell
// Madame Nagham's rule: no sound. The Bell has no eyes. It hunts by ear.
//   1  in the dark cistern: loud shots tell it where you are (it turns and charges the sound);
//      the silent stake and kicks do not. Its back is open while it listens elsewhere (x2).
//      Toll: a low ring across the water — jump it.
//   2  it tears its own bell down; the bell lands in the middle as an island, the columns crack,
//      the water rises: the rings now run through the water — the high ground is safe.
//   3  the columns fall one by one; it sings: rapid rings, low (jump) and high (slide), alternating.
// Finale: at zero it opens its mouth for the last note — and its own rule silences it forever.
export class Bell extends BaseBoss {
  constructor(sim, M, id) {
    super(sim, M, id, { type: 'bell', glow: '#ffd080', scale: 2.2, backMult: 2.0, intro: 'd2_boss_bell_1', goal: 'اهزم الجرس' });
    this.heard = null; this.heardT = 0; this.want = 7; this.speed = 3.6; this.blind = true; this.fallen = 0;
    sim.onNoise = (p, r, by) => this.hear(p, r, by);
    this.waterY = this.floorY;
  }
  // a sound: the Bell turns to it. A quiet weapon (stake, kick, saw) makes no noise event at all.
  hear(p, r, by) {
    if (this.dead || r < 12) return;
    const P = this.sim.players.find((q) => q.id === by);
    const near = P && P.char?.id === 'nour' ? 1.3 : 1; // it hears her from further: the first hint of what she is
    this.heard = [...p]; this.heardT = 3.5 * near; this.heardBy = by;
  }
  goalPoint() { return this.heardT > 0 ? this.heard : this.wanderP || this.centre; }
  tick(dt) {
    this.heardT -= dt;
    if (this.heardT <= 0 && (!this.wanderP || this.sim.rng.chance(dt * 0.3))) { const a = this.sim.rng.next() * 6.28, r = this.sim.rng.range(4, this.R - 6); this.wanderP = [this.centre[0] + Math.cos(a) * r, this.floorY, this.centre[2] + Math.sin(a) * r]; }
    // anyone who comes close is heard by their steps
    for (const P of this.sim.players) if (P.alive && !P.down && dist2xz(P.body.p, this.e.body.p) < (P.body.speed > 6 ? 49 : 16)) { this.heard = [...P.body.p]; this.heardT = Math.max(this.heardT, 1.2); }
    // it faces what it hears; while it listens elsewhere its back is yours
    const G = this.goalPoint(); if (G) this.e.yaw += angD(this.e.yaw, yawTo(this.e.body.p, G)) * Math.min(1, dt * (this.heardT > 0 ? 5 : 1.5));
    if (this.phase === 3 && this.mode === 'fight') this.stepColumns(dt);
    // the water: whoever stands in it after phase 2 takes the rings through the water at any height under 1 m
  }
  attacks() {
    const P = this.heardT > 0 ? this.heard : null, d = P ? Math.sqrt(dist2xz(P, this.e.body.p)) : 99;
    if (this.phase === 1) return [['toll', 2.2], ['charge', P && d > 5 ? 2.6 : 0], ['choir', this.summonsAlive() < 3 ? 1.1 : 0], ['listen', P ? 0.3 : 1.6]];
    if (this.phase === 2) return [['toll', 2.2], ['charge', P && d > 5 ? 2 : 0], ['choir', this.summonsAlive() < 4 ? 1 : 0], ['leap', P ? 1.4 : 0.3]];
    return [['song', 3.2], ['toll', 1], ['charge', P && d > 5 ? 1.4 : 0], ['choir', this.summonsAlive() < 3 ? 0.8 : 0]];
  }
  runAttack(dt) {
    const A = this.atk, sim = this.sim, e = this.e; A.t += dt;
    switch (A.kind) {
      case 'listen': e.anim = 'idle'; A.walk = true; if (A.t > 1.6) this.end(0.6); break;
      case 'toll': // it strikes itself: a low ring rolls out — jump it
        e.anim = A.t < 0.8 ? 'windup' : 'slam';
        if (A.t >= 0.8 && !A.done) { A.done = true; this.wave(this.R + 2, 12, this.phase === 1 ? 20 : 24, { kind: 'toll' }); sim.emit({ t: 'bossslam', p: [...e.body.p] }); }
        if (A.t > 1.4) this.end(1.5);
        break;
      case 'charge': // toward the last sound; a column or the wall stops it dazed (back open)
        if (!A.dash && !A.stun && A.t < 0.1) { const G = this.heard || this.target()?.body.p; if (!G) return this.end(0.5); const dx = G[0] - e.body.p[0], dz = G[2] - e.body.p[2], dl = Math.hypot(dx, dz) || 1; A.dir = [dx / dl, 0, dz / dl]; e.yaw = yawTo(e.body.p, G); sim.emit({ t: 'windup', e: e.id, p: [...e.body.p], kind: 'charge' }); }
        e.anim = A.t < 0.75 ? 'windup' : 'charge';
        if (A.t >= 0.75 && !A.started) { A.started = true; A.dash = A.dir; A.dashSp = 15; }
        if (A.dash) {
          for (const Q of sim.players) if (Q.alive && !Q.down && dist2xz(Q.body.p, e.body.p) < 2.2 ** 2 && Math.abs(Q.body.p[1] - e.body.p[1]) < 2.5 && !A.hit?.has(Q.id)) { (A.hit ||= new Set()).add(Q.id); damagePlayer(sim, Q, 26, e.body.p, { how: 'charge' }); Q.body.v[0] += A.dir[0] * 13; Q.body.v[2] += A.dir[2] * 13; Q.body.v[1] = 6; }
          if (e.body.hitWall && A.t > 0.95) { A.dash = null; A.stun = A.t; e.stagger = 1.8; sim.emit({ t: 'slam', e: e.id, p: [...e.body.p], n: [e.body.hitWall[0], 0, e.body.hitWall[1]], sp: 15 }); this.wave(8, 10, 14, { kind: 'toll' }); this.crackNear(); }
        } else if (A.started && !A.stun) A.stun = A.t;
        if ((A.stun && A.t - A.stun > 1.6) || A.t > 2.6) this.end(1.1);
        break;
      case 'choir': // the choir in the walls answers: clones and a caller come down from the walkway
        e.anim = 'roar';
        if (!A.done && A.t > 0.6) { A.done = true; this.summonAt('c_rim', this.phase === 1 ? { runner: 2, caller: 1 } : this.phase === 2 ? { runner: 2, phantom: 1 } : { runner: 2, wasp: 1 }); }
        if (A.t > 1.3) this.end(0.9);
        break;
      case 'leap':
        e.anim = 'jump';
        if (!A.done) { A.done = true; const G = this.heard || this.target()?.body.p; if (G) this.leapTo([G[0], this.floorY, G[2]], 1.05, 7, () => this.wave(10, 12, 20, { kind: 'toll' })); }
        if (A.t > 1.6) this.end(1.2);
        break;
      case 'song': { // phase 3: a run of notes, low and high in turn
        e.anim = 'roar';
        const n = Math.floor((A.t - 0.5) / 0.95);
        if (A.t > 0.5 && n >= (A.n || 0) && n < 4) { A.n = n + 1; const hi = n % 2 === 1; this.wave(this.R + 2, 10, 18, { hi, kind: hi ? 'high' : 'toll' }); sim.emit({ t: 'bossnote', hi, p: [...e.body.p] }); }
        if (A.t > 4.6) this.end(1.6);
        break;
      }
    }
  }
  crackNear() { // a column it runs into cracks (and falls if already cracked)
    const g = this.sim.level.groups; let best = null, bd = 49;
    for (let i = 0; i < 12; i++) { const b = g['col' + i]?.boxes[0]; if (!b || b.dead) continue; const d = (b.x - this.e.body.p[0]) ** 2 + (b.z - this.e.body.p[2]) ** 2; if (d < bd) { bd = d; best = i; } }
    if (best != null) this.dropColumn(best);
  }
  dropColumn(i) {
    const M = this.M, g = this.sim.level.groups['col' + i]; if (!g || g.boxes[0]?.dead) return;
    M.groupAct('col' + i, 'fall'); M.later(0.9, () => M.groupAct('colrub' + i, 'appear'));
    const b = g.boxes[0]; this.sim.emit({ t: 'quake', p: [b.x, this.floorY, b.z], k: 0.9 }); this.sim.emit({ t: 'thud', p: [b.x, this.floorY, b.z], big: true });
    for (const x of this.sim.enemies) if (x.alive && !x.boss && (x.body.p[0] - b.x) ** 2 + (x.body.p[2] - b.z) ** 2 < 16) damageEnemy(this.sim, x, 300, { how: 'crush', up: 2 });
    for (const P of this.sim.players) if (P.alive && !P.down && (P.body.p[0] - b.x) ** 2 + (P.body.p[2] - b.z) ** 2 < 9) damagePlayer(this.sim, P, 25, [b.x, 0, b.z], { how: 'crush' });
    this.fallen++;
  }
  stepColumns(dt) { // phase 3: a column comes down every 7 s, with a warning crack 1.5 s before
    this.colT = (this.colT ?? 4) - dt;
    if (this.colT <= 1.5 && this.nextCol == null) { const left = []; for (let i = 0; i < 12; i++) if (!this.sim.level.groups['col' + i]?.boxes[0]?.dead) left.push(i); if (left.length > 4) { this.nextCol = left[Math.floor(this.sim.rng.next() * left.length)]; const b = this.sim.level.groups['col' + this.nextCol].boxes[0]; this.sim.emit({ t: 'crackwarn', p: [b.x, this.floorY, b.z] }); this.M.groupAct('col' + this.nextCol, 'break'); } else this.colT = 99; }
    if (this.colT <= 0 && this.nextCol != null) { this.dropColumn(this.nextCol); this.nextCol = null; this.colT = 7; }
  }
  extraThreat(P) { if (this.nextCol != null) { const b = this.sim.level.groups['col' + this.nextCol]?.boxes[0]; if (b && (P.body.p[0] - b.x) ** 2 + (P.body.p[2] - b.z) ** 2 < 12) return 'slide'; } return null; }
  toPhase(n) {
    const sim = this.sim, M = this.M; this.phase = n; this.go('trans'); this.atk = null; this.transDur = 3.4;
    sim.emit({ t: 'bossphase', phase: n });
    if (n === 2) {
      say(M, 'd2_boss_bell_2');
      // it tears its own bell down: the bell drops into the middle and stays there as an island
      this.leapTo([this.centre[0], this.floorY, this.centre[2] + 9], 0.9, 5, () => {
        this.wave(this.R, 14, 10, { kind: 'toll' });
        M.groupAct('bell', 'fall'); M.later(0.8, () => { M.groupAct('bellisle', 'appear'); sim.emit({ t: 'quake', p: [...this.centre], k: 1.3 }); for (const x of sim.enemies) if (x.alive && !x.boss && dist2xz(x.body.p, this.centre) < 16) damageEnemy(sim, x, 400, { how: 'crush' }); });
        for (const i of [1, 5, 9]) M.later(1.2 + i * 0.08, () => M.groupAct('col' + i, 'break'));
        M.later(1.5, () => { sim.emit({ t: 'flood', p: [...this.centre], r: this.R + 3, y: this.floorY + 0.03, rise: 0.55 }); M.flags.flood = true; });
      });
      for (const P of sim.players) if (P.alive && dist2xz(P.body.p, this.centre) < 5) { P.body.v[0] += (P.body.p[0] - this.centre[0]) * 3; P.body.v[2] += (P.body.p[2] - this.centre[2]) * 3; P.body.v[1] = 6; }
      M.goal = { text: 'اصعد فوق الماء — الحلقات تجري فيه', p: null, id: 'boss' }; M.emit({ t: 'goal', text: M.goal.text });
      M.later(6, () => { if (!this.dead) { M.goal = { text: 'اهزم الجرس', p: null, id: 'boss' }; M.emit({ t: 'goal', text: M.goal.text }); } });
    } else {
      say(M, 'd2_boss_bell_3'); this.colT = 3;
      this.leapTo([this.centre[0] + 9, this.floorY, this.centre[2]], 1.2, 6, () => this.wave(this.R, 12, 12, { kind: 'toll' }));
      M.goal = { text: 'الأعمدة تسقط — انخفض تحت النغمة العالية واقفز فوق المنخفضة', p: null, id: 'boss' }; M.emit({ t: 'goal', text: M.goal.text });
      M.later(7, () => { if (!this.dead) { M.goal = { text: 'اهزم الجرس', p: null, id: 'boss' }; M.emit({ t: 'goal', text: M.goal.text }); } });
    }
  }
  finale(dt) { // the last note: it opens its mouth to sing — and its own rule takes its voice and then the rest
    if (!this.fin) { this.fin = true; say(this.M, 'd2_boss_bell_end'); this.sim.emit({ t: 'bellsilence', p: [...this.e.body.p] }); }
    this.e.st.silence = 9; super.finale(dt);
  }
}

// ---------------------------------------------------------------- District 3: the Scale
// Hassan, the harbour master (Yassin's father). His rule: nothing falls. He stands on one of two
// pans hanging from a beam over the sea.
//   1  the pans hang level, a bridge between them. He throws containers (they land with a ring)
//      and casts his hook to pull you onto his pan. Low ring when he stamps: jump it.
//   2  he breaks the bridge: now the pans weigh. The pan with more weight on it sinks, the other
//      rises. He leaps from pan to pan. Mid-fight he sees Yassin: "Little sparrow?"
//   3  his rule takes everything: gravity almost gone. Containers fly faster, the hook pulls harder.
// Finale: at zero, nothing can hold him down — not even the chain of his own crane. He floats up,
// the shell cracks open, and Yassin catches the man inside.
export class Scale extends BaseBoss {
  constructor(sim, M, id) {
    super(sim, M, id, { type: 'scale', glow: '#7fd0ff', scale: 2.3, backMult: 1.8, intro: 'd3_boss_scale_1', goal: 'اهزم الميزان' });
    this.pans = { near: M.elevs.find((E) => E.m.pan === 'near'), far: M.elevs.find((E) => E.m.pan === 'far') };
    this.onPan = 'far'; this.crates = []; this.want = 8; this.speed = 3.4; this.balance = false;
    this.cp = M.markById('sc0');
  }
  panOf(p) { for (const k of ['near', 'far']) { const E = this.pans[k]; if (E && Math.abs(p[0] - E.m.p[0]) < E.box.hx + 0.3 && Math.abs(p[2] - E.m.p[2]) < E.box.hz + 0.3) return k; } return null; }
  goalPoint() { const P = this.target(); if (P && this.panOf(P.body.p) === this.onPan) return P.body.p; const E = this.pans[this.onPan]; return E ? [E.m.p[0], E.y, E.m.p[2]] : this.centre; }
  move(dt) {
    if (this.mode === 'finale') { const b = this.e.body; b.p[1] += (0.8 + this.t * 1.6) * dt; this.e.yaw += dt * 0.6; return; }
    super.move(dt);
    const E = this.pans[this.onPan], b = this.e.body; if (!E || this.jump) return;
    const lim = E.box.hx - 1.2; // stay on his pan
    for (const i of [0, 2]) { const c = E.m.p[i], d = b.p[i] - c; if (Math.abs(d) > lim) { b.p[i] = c + Math.sign(d) * lim; b.v[i] = 0; if (this.atk?.dash) this.atk.dash = null; } }
    if (b.p[1] < E.y - 3) { b.p = [E.m.p[0], E.y + 0.2, E.m.p[2]]; b.v = [0, 0, 0]; }
  }
  tick(dt) {
    // the balance: in phase 2 and 3 each pan sinks under its weight and the other rises (±5 m)
    if (this.balance && this.pans.near && this.pans.far) {
      let w = 0; for (const P of this.sim.players) if (P.alive && !P.down) { const k = this.panOf(P.body.p); if (k === 'near') w += 1; else if (k === 'far') w -= 1; }
      w += this.onPan === 'near' ? 1.5 : -1.5;
      const tgt = Math.max(-5, Math.min(5, -w * 2.4));
      for (const [k, E] of Object.entries(this.pans)) {
        const want = this.pans.near.y0 + (k === 'near' ? tgt : -tgt), dy = Math.max(-1.6 * dt, Math.min(1.6 * dt, want - E.y));
        if (Math.abs(dy) > 1e-4) { for (const P of this.sim.players) if (P.alive && this.panOf(P.body.p) === k && Math.abs(P.body.p[1] - E.y) < 0.4 && dy > 0) P.body.p[1] = E.y + dy; E.y += dy; E.v = dy / dt; this.M.syncElev(E); }
        else E.v = 0;
      }
    }
    if (this.cp && this.pans.near) this.cp.p[1] = this.pans.near.y + 0.2; // respawn on the near pan wherever it is
    // containers in the air
    for (const C of this.crates) {
      C.t += dt / C.dur;
      if (C.t >= 1 && !C.done) {
        C.done = true; const p = C.to;
        this.sim.emit({ t: 'bosscrateland', id: C.id, p: [...p] }); this.sim.emit({ t: 'quake', p: [...p], k: 0.8 }); this.sim.emit({ t: 'thud', p: [...p], big: true });
        for (const P of this.sim.players) if (P.alive && !P.down && Math.hypot(P.body.p[0] - p[0], P.body.p[2] - p[2]) < 3.6 && Math.abs(P.body.p[1] - p[1]) < 3) { damagePlayer(this.sim, P, 30, p, { how: 'crush' }); P.body.v[1] = 6; }
        for (const x of this.sim.enemies) if (x.alive && !x.boss && Math.hypot(x.body.p[0] - p[0], x.body.p[2] - p[2]) < 3.6) damageEnemy(this.sim, x, 300, { how: 'crush' });
        this.wave(8, 10, 12, { p: [p[0], p[1], p[2]], kind: 'crate' });
      }
    }
    this.crates = this.crates.filter((C) => !C.done);
  }
  attacks() {
    const P = this.target(), d = P ? Math.sqrt(dist2xz(P.body.p, this.e.body.p)) : 99, same = P && this.panOf(P.body.p) === this.onPan;
    const o = [['crate', 2.4], ['hook', d > 7 ? 2 : 0.4], ['slam', same ? 2.2 : 0.3], ['summon', this.summonsAlive() < 3 ? 1 : 0]];
    if (this.phase >= 2) o.push(['leap', !same ? 2.2 : 0.4]);
    return o;
  }
  runAttack(dt) {
    const A = this.atk, sim = this.sim, e = this.e, P = this.target(); A.t += dt;
    switch (A.kind) {
      case 'crate': { // he tears a container off the stack and throws it where you are
        e.anim = A.t < 0.7 ? 'windup' : 'slam';
        if (A.t >= 0.7 && !A.done && P) {
          A.done = true; const n = this.phase === 3 ? 3 : this.phase === 2 ? 2 : 1;
          for (let i = 0; i < n; i++) {
            const lead = i * 2.2, to = [P.body.p[0] + P.body.v[0] * 0.6 + (i ? sim.rng.range(-lead, lead) : 0), P.body.p[1], P.body.p[2] + P.body.v[2] * 0.6 + (i ? sim.rng.range(-lead, lead) : 0)];
            const fl = sim.world.floorAt(to[0], to[2], 0.5, to[1] + 2); to[1] = fl ?? to[1];
            const C = { id: sim.nextId++, from: [e.body.p[0], e.body.p[1] + 5, e.body.p[2]], to, t: 0, dur: (this.phase === 3 ? 1.0 : 1.4) + i * 0.25 };
            this.crates.push(C); sim.emit({ t: 'bosscrate', id: C.id, from: C.from, to: C.to, dur: C.dur });
          }
        }
        if (A.t > 1.5) this.end(1.3);
        break;
      }
      case 'hook': // the hook flies out; whoever it catches is pulled onto his pan
        e.anim = A.t < 0.6 ? 'windup' : 'sweep';
        if (A.t < 0.05 && P) sim.emit({ t: 'windup', e: e.id, p: [...e.body.p], kind: 'hook' });
        if (A.t >= 0.6 && !A.done) {
          A.done = true; const T = P;
          if (T && T.alive && !T.down && sim.world.los(e.body.p[0], e.body.p[1] + 3, e.body.p[2], T.body.p[0], T.body.p[1] + 1.2, T.body.p[2])) {
            const dx = e.body.p[0] - T.body.p[0], dz = e.body.p[2] - T.body.p[2], dl = Math.hypot(dx, dz) || 1, k = this.phase === 3 ? 22 : 16;
            T.body.v[0] = dx / dl * k; T.body.v[2] = dz / dl * k; T.body.v[1] = 6 + (e.body.p[1] - T.body.p[1]) * 0.5; damagePlayer(sim, T, 12, e.body.p, { how: 'hook' });
            sim.emit({ t: 'bosshook', from: [e.body.p[0], e.body.p[1] + 3, e.body.p[2]], to: [T.body.p[0], T.body.p[1] + 1.2, T.body.p[2]], hit: true });
          } else if (T) sim.emit({ t: 'bosshook', from: [e.body.p[0], e.body.p[1] + 3, e.body.p[2]], to: [T.body.p[0], T.body.p[1] + 1.2, T.body.p[2]], hit: false });
        }
        if (A.t > 1.2) this.end(1.2);
        break;
      case 'slam':
        e.anim = A.t < 0.8 ? 'windup' : 'slam';
        if (A.t >= 0.8 && !A.done) { A.done = true; this.wave(11, 12, 18, { kind: 'slam' }); sim.emit({ t: 'bossslam', p: [...e.body.p] }); }
        if (A.t > 1.4) this.end(1.2);
        break;
      case 'summon':
        e.anim = 'roar';
        if (!A.done && A.t > 0.6) { A.done = true; this.summonAt('sc_float', this.phase === 1 ? { gunner: 1, wasp: 1 } : { wasp: 2, gunner: 1 }); }
        if (A.t > 1.3) this.end(0.9);
        break;
      case 'leap': { // to the other pan (the one the players stand on)
        e.anim = 'jump';
        if (!A.done) { A.done = true; const k = this.onPan === 'near' ? 'far' : 'near', E = this.pans[k]; if (E) { this.onPan = k; const a = sim.rng.next() * 6.28; this.leapTo([E.m.p[0] + Math.cos(a) * 3, E.y + 0.1, E.m.p[2] + Math.sin(a) * 3], 1.4, 7, () => this.wave(11, 12, 16, { kind: 'slam' })); } }
        if (A.t > 2) this.end(1.2);
        break;
      }
    }
  }
  extraThreat(P) { for (const C of this.crates) if (C.t > 0.35 && Math.hypot(P.body.p[0] - C.to[0], P.body.p[2] - C.to[2]) < 4) return 'slide'; return null; }
  toPhase(n) {
    const sim = this.sim, M = this.M; this.phase = n; this.go('trans'); this.atk = null; this.transDur = 3;
    sim.emit({ t: 'bossphase', phase: n });
    if (n === 2) {
      say(M, 'd3_boss_scale_2'); M.later(2.4, () => say(M, 'd3_boss_yassin_2')); M.later(5.2, () => say(M, 'd3_boss_hint'));
      this.wave(14, 12, 10, { kind: 'slam' });
      M.later(0.6, () => { M.groupAct('pbridge', 'fall'); sim.emit({ t: 'quake', p: [...this.centre], k: 1.2 }); this.balance = true; });
      M.goal = { text: 'الكفّتان تميلان مع الوزن — اقفز بينهما', p: null, id: 'boss' }; M.emit({ t: 'goal', text: M.goal.text });
      M.later(7, () => { if (!this.dead) { M.goal = { text: 'اهزم الميزان', p: null, id: 'boss' }; M.emit({ t: 'goal', text: M.goal.text }); } });
    } else {
      say(M, 'd3_boss_scale_3');
      sim.ruleBase = { ...(sim.ruleBase || {}), id: 'lowgrav', grav: 0.16 }; sim.setRule('lowgrav'); sim.emit({ t: 'gravnear0' });
      for (let i = 0; i < 6; i++) M.later(0.4 + i * 0.3, () => M.groupAct('float' + i, 'rise'));
      M.goal = { text: 'لا جاذبية تقريبًا — كل طلقة تدفعك', p: null, id: 'boss' }; M.emit({ t: 'goal', text: M.goal.text });
      M.later(7, () => { if (!this.dead) { M.goal = { text: 'اهزم الميزان', p: null, id: 'boss' }; M.emit({ t: 'goal', text: M.goal.text }); } });
    }
  }
  finale(dt) {
    if (!this.fin) { this.fin = true; say(this.M, 'd3_boss_scale_end'); this.crates = []; this.finaleDur = 3.4; this.sim.emit({ t: 'scalefloat', p: [...this.e.body.p] }); }
    super.finale(dt);
    if (this.dead && !this.restored) { this.restored = true; const s = this.sim; s.ruleBase = { ...(s.ruleBase || {}), grav: s.D.balance.rules?.lowgrav?.grav ?? 0.38 }; s.setRule('lowgrav'); }
  }
}

// ---------------------------------------------------------------- District 4: the Mirror
// Councillor Rana's rule: every hit comes back. The Mirror cannot be hurt directly — whatever you do
// to her returns to you. Her reflections stand in six mirror panels around the dome: what you do to a
// reflection happens to her. A reflection breaks after a while and forms again in another panel.
//   1  three reflections. She throws fans of glass, sweeps a beam at chest height (slide), blinks.
//   2  the dome turns over: the city is above you. The reflections throw glass too; twins of you appear.
//   3  the dome cracks: the wind pulls toward the holes; glass rains from the ceiling (red circles).
// Finale: she strikes at you with everything — and it comes back to her.
export class Mirror extends BaseBoss {
  constructor(sim, M, id) {
    super(sim, M, id, { type: 'mirror', glow: '#bfe8ff', scale: 1.9, backMult: 1, intro: 'd4_boss_mirror_1', goal: 'اضرب انعكاساتها في المرايا — لا هي' });
    this.e.reflectAll = true; this.images = []; this.want = 9; this.speed = 3.6; this.imgN = 3; this.slots = M.tagged('dm_img'); this.rain = []; this.rainT = 3;
    for (let i = 0; i < this.imgN; i++) this.addImage();
    M.later(6, () => say(M, 'd4_boss_hint'));
  }
  addImage() {
    const used = new Set(this.images.filter((x) => x.alive).map((x) => x.slot)), free = this.slots.map((m, i) => i).filter((i) => !used.has(i));
    if (!free.length || this.mode === 'finale') return;
    const k = free[Math.floor(this.sim.rng.next() * free.length)], m = this.slots[k];
    const x = spawnEnemy(this.sim, 'mimage', [...m.p], { aware: true }); x.link = this.e; x.slot = k; x.hp = x.maxHp = this.e.maxHp * 0.07; x.armed = this.phase >= 2; x.spawnT = 0.6;
    this.images.push(x); this.sim.emit({ t: 'mimage', e: x.id, p: [...m.p] });
  }
  tick(dt) {
    for (const x of this.images) if (!x.alive && x.reformT == null) x.reformT = 4;
    for (const x of this.images) if (!x.alive && x.reformT > 0) { x.reformT -= dt; if (x.reformT <= 0) this.addImage(); }
    this.images = this.images.filter((x) => x.alive || x.reformT > 0);
    while (this.mode === 'fight' && this.images.filter((x) => x.alive || x.reformT > 0).length < this.imgN) this.addImage();
    // phase 3: glass rain from the cracked dome — a red circle, then the glass
    if (this.phase === 3 && this.mode === 'fight') {
      this.rainT -= dt;
      if (this.rainT <= 0) {
        this.rainT = 2.6;
        for (const P of this.sim.players) if (P.alive && !P.down) { const p = [P.body.p[0] + P.body.v[0] * 0.8 + this.sim.rng.range(-1.5, 1.5), this.floorY, P.body.p[2] + P.body.v[2] * 0.8 + this.sim.rng.range(-1.5, 1.5)]; this.rain.push({ p, t: 1.3 }); this.sim.emit({ t: 'glassmark', p, dur: 1.3 }); }
      }
    }
    for (const G of this.rain) { G.t -= dt; if (G.t <= 0 && !G.done) { G.done = true; this.sim.emit({ t: 'glassrain', p: G.p }); for (const P of this.sim.players) if (P.alive && !P.down && Math.hypot(P.body.p[0] - G.p[0], P.body.p[2] - G.p[2]) < 2.6) damagePlayer(this.sim, P, 22, G.p, { how: 'glass' }); for (const x of this.sim.enemies) if (x.alive && !x.boss && !x.link && Math.hypot(x.body.p[0] - G.p[0], x.body.p[2] - G.p[2]) < 2.6) damageEnemy(this.sim, x, 120, { how: 'glass' }); } }
    this.rain = this.rain.filter((G) => !G.done);
  }
  attacks() {
    const P = this.target(), d = P ? Math.sqrt(dist2xz(P.body.p, this.e.body.p)) : 99;
    const o = [['shards', 2.2], ['beam', 1.6], ['blink', d > 10 ? 1.4 : 0.5], ['swap', 0.8]];
    if (this.phase >= 2) o.push(['twins', this.summonsAlive() < Math.min(3, this.sim.players.length + 1) ? 1.2 : 0]);
    return o;
  }
  runAttack(dt) {
    const A = this.atk, sim = this.sim, e = this.e, P = this.target(); A.t += dt;
    switch (A.kind) {
      case 'shards': // a fan of glass knives
        e.anim = A.t < 0.6 ? 'windup' : 'shoot';
        if (A.t < 0.05) sim.emit({ t: 'windup', e: e.id, p: [...e.body.p], kind: 'shards' });
        if (A.t >= 0.6 && !A.done && P) { A.done = true; const n = this.phase === 3 ? 7 : 5; for (let i = 0; i < n; i++) enemyShot(sim, { ...e, def: { dmg: 8, acc: 0.95 } }, P, { kind: 'shard', speed: 34, yawOff: (i - (n - 1) / 2) * 0.13, dmg: 8, fromP: [e.body.p[0], e.body.p[1] + 2.6, e.body.p[2]] }); }
        if (A.t > 1.1) this.end(1.2);
        break;
      case 'beam': // a sweep of light at chest height: slide under it (phase 3: then a low one, jump it)
        e.anim = A.t < 0.8 ? 'windup' : 'shoot';
        if (A.t < 0.05) sim.emit({ t: 'windup', e: e.id, p: [...e.body.p], kind: 'beam' });
        if (A.t >= 0.8 && !A.b1) { A.b1 = true; this.wave(26, 13, 18, { hi: true, kind: 'beam' }); sim.emit({ t: 'bossnote', hi: true }); }
        if (this.phase === 3 && A.t >= 1.7 && !A.b2) { A.b2 = true; this.wave(26, 13, 16, { kind: 'beam' }); sim.emit({ t: 'bossnote', hi: false }); }
        if (A.t > (this.phase === 3 ? 2.2 : 1.4)) this.end(1.3);
        break;
      case 'blink': // she is suddenly next to you and strikes the floor
        if (!A.done && P) { A.done = true; const a = P.yaw ?? sim.rng.next() * 6.28, to = [P.body.p[0] + Math.sin(a) * 3.5, this.floorY, P.body.p[2] + Math.cos(a) * 3.5]; sim.emit({ t: 'blink', e: e.id, a: [...e.body.p], b: to }); e.body.p = to; e.body.v = [0, 0, 0]; }
        e.anim = A.t < 0.55 ? 'windup' : 'slam';
        if (A.t >= 0.55 && !A.s) { A.s = true; this.wave(9, 12, 16, { kind: 'slam' }); }
        if (A.t > 1.1) this.end(1.2);
        break;
      case 'swap': { // she and a reflection change places
        if (!A.done) { A.done = true; const x = this.images.filter((i) => i.alive)[Math.floor(sim.rng.next() * this.images.filter((i) => i.alive).length)]; if (x) { const a = [...e.body.p], b = [...x.body.p]; sim.emit({ t: 'blink', e: e.id, a, b }); sim.emit({ t: 'blink', e: x.id, a: b, b: a }); e.body.p = [b[0], this.floorY, b[2]]; x.body.p = [a[0], a[1], a[2]]; x.home = [...a]; } }
        if (A.t > 0.6) this.end(0.8);
        break;
      }
      case 'twins':
        e.anim = 'roar';
        if (!A.done && A.t > 0.5) { A.done = true; this.summonAt('dm_rim', { twin: Math.min(2, sim.players.length) }); }
        if (A.t > 1.2) this.end(1);
        break;
    }
  }
  extraThreat(P) { for (const G of this.rain) if (Math.hypot(P.body.p[0] - G.p[0], P.body.p[2] - G.p[2]) < 3) return 'slide'; return null; }
  toPhase(n) {
    const sim = this.sim, M = this.M; this.phase = n; this.go('trans'); this.atk = null; this.transDur = 3.2;
    sim.emit({ t: 'bossphase', phase: n });
    if (n === 2) {
      say(M, 'd4_boss_mirror_2'); this.imgN = 4; for (const x of this.images) x.armed = true;
      sim.emit({ t: 'domeflip' }); this.wave(22, 10, 10, { kind: 'slam' });
      M.later(4, () => say(M, 'd4_boss_hint2'));
    } else {
      say(M, 'd4_boss_mirror_3'); this.imgN = 4;
      for (let i = 0; i < 6; i++) M.later(0.3 * i, () => M.groupAct('pane' + i, 'fall'));
      sim.emit({ t: 'domecrack' }); sim.emit({ t: 'quake', p: [...this.centre], k: 1.2 });
      M.wind = { from: [...this.centre], k: 9, period: 6, on: 1.8 };
      M.goal = { text: 'القبة تتشقّق — الريح تسحبك نحو الحافّة', p: null, id: 'boss' }; M.emit({ t: 'goal', text: M.goal.text });
      M.later(7, () => { if (!this.dead) { M.goal = { text: 'اضرب انعكاساتها في المرايا — لا هي', p: null, id: 'boss' }; M.emit({ t: 'goal', text: M.goal.text }); } });
    }
  }
  finale(dt) {
    if (!this.fin) { this.fin = true; say(this.M, 'd4_boss_mirror_end'); this.rain = []; this.M.wind = null; this.finaleDur = 3.2; this.sim.emit({ t: 'mirrorstrike', p: [...this.e.body.p] }); }
    if (this.t > 1.4 && !this.shat) { this.shat = true; this.sim.emit({ t: 'mirrorshatter', p: [...this.e.body.p] }); }
    super.finale(dt);
  }
}

// ---------------------------------------------------------------- District 5: the System
// Adam's fear grown into a machine: the heart in the middle of the sphere. It has no body of its own;
// it borrows the four bosses'.
//   1  it changes the rule every 12 s (the sky shows which). Pulses (low rings), bolts the colour of the
//      rule, summons that suit the rule.
//   2  it wears the four masks: the Guard's ring of fire, the Bell's toll (low and high rings), the
//      Scale's containers, the Mirror's glass. Each mask brings its rule with it.
//   3  the heart opens. Adam is inside, on his knees. Three ways out, chosen by what you do:
//      - break the heart with your stolen powers   -> "the rule is mine" (you become the System)
//      - break the engine that rose from the floor -> "no rules" (the rules and Adam go out together)
//      - hold Adam (as you would lift a fallen friend) while the heart fights you -> "no one is left behind"
const RULE_OF = { guard: 'still', bell: 'sound', scale: 'lowgrav', mirror: 'reflect' };
export class System extends BaseBoss {
  constructor(sim, M, id) {
    super(sim, M, 'system', { type: 'system', glow: '#d8b8ff', scale: 2.6, headMult: 1, backMult: 1, h: 0.2, intro: 'd5_system_1', goal: 'اهزم النظام' });
    this.e.def.orb = 2.6; this.e.def.noModel = true; this.e.body.r = 2.2;
    this.speed = 2.4; this.crates = []; this.hover = 5.5; this.ang = 0;
    this.cycle = ['still', 'sound', 'lowgrav', 'reflect']; this.ri = 0; this.ruleT = 0; this.ruleEvery = 12;
    sim.ruleHold = true; sim.setRule(this.cycle[0]);
    this.e.body.p = [this.centre[0], this.floorY + this.hover, this.centre[2] - 6];
    this.adam = null; this.engine = null; this.holdK = 0; this.need = 9;
  }
  nextRule(id) {
    this.ri = (this.ri + 1) % this.cycle.length; const r = id || this.cycle[this.ri]; this.ruleT = 0;
    this.sim.setRule(r); this.sim.emit({ t: 'sysrule', id: r });
  }
  move(dt) { // it floats: a slow circle over the floor, breathing up and down
    const b = this.e.body, c = this.centre; this.ang += dt * (this.mode === 'finale' ? 0 : 0.18 + this.phase * 0.04);
    const rr = this.phase === 3 ? 3 : 6, y = this.floorY + this.hover + Math.sin(this.t * 1.3) * 0.6 + (this.phase === 3 ? 1 : 0);
    const want = [c[0] + Math.sin(this.ang) * rr, y, c[2] + Math.cos(this.ang) * rr];
    for (let i = 0; i < 3; i++) b.p[i] += (want[i] - b.p[i]) * Math.min(1, dt * 1.5);
    b.v = [0, 0, 0]; this.face(dt);
  }
  tick(dt) {
    const sim = this.sim, M = this.M;
    if (this.mode === 'fight' || this.mode === 'trans') { this.ruleT += dt; if (this.ruleT > this.ruleEvery) this.nextRule(); else if (this.ruleT > this.ruleEvery - 3 && !this.warned) { this.warned = true; sim.emit({ t: 'rulewarnshift', next: this.cycle[(this.ri + 1) % this.cycle.length] }); } if (this.ruleT < 1) this.warned = false; }
    // the Scale's containers
    for (const C of this.crates) {
      C.t += dt / C.dur;
      if (C.t >= 1 && !C.done) {
        C.done = true; const p = C.to;
        sim.emit({ t: 'bosscrateland', id: C.id, p: [...p] }); sim.emit({ t: 'quake', p: [...p], k: 0.8 }); sim.emit({ t: 'thud', p: [...p], big: true });
        for (const P of sim.players) if (P.alive && !P.down && Math.hypot(P.body.p[0] - p[0], P.body.p[2] - p[2]) < 3.4 && Math.abs(P.body.p[1] - p[1]) < 3) { damagePlayer(sim, P, 26, p, { how: 'crush' }); P.body.v[1] = 6; }
        for (const x of sim.enemies) if (x.alive && !x.boss && x.type !== 'engine' && Math.hypot(x.body.p[0] - p[0], x.body.p[2] - p[2]) < 3.4) damageEnemy(sim, x, 300, { how: 'crush' });
        this.wave(7, 10, 10, { p: [p[0], p[1], p[2]], kind: 'crate' });
      }
    }
    this.crates = this.crates.filter((C) => !C.done);
    // phase 3: hold Adam (use, close by) — the friends cover whoever holds him
    if (this.adam && !this.ending) {
      const A = this.adam, holders = sim.players.filter((P) => P.alive && !P.down && P.inp?.use && dist2xz(P.body.p, A.p) < 2.6 * 2.6 && Math.abs(P.body.p[1] - A.p[1]) < 2);
      if (holders.length) { this.holdK += dt * (1 + 0.3 * (holders.length - 1)); for (const P of holders) P.guardT = sim.time + 0.25; if (!A.held) { A.held = true; sim.emit({ t: 'adamhold', on: true }); if (!this.saidHold) { this.saidHold = true; say(M, 'd5_hold_salim'); M.later(3, () => say(M, 'd5_hold_layla')); } } }
      else { this.holdK = Math.max(0, this.holdK - dt * 0.35); if (A.held) { A.held = false; sim.emit({ t: 'adamhold', on: false }); } }
      A.k = this.holdK / this.need;
      if ((A.kT = (A.kT || 0) - dt) <= 0) { A.kT = 0.2; sim.emit({ t: 'adamk', k: A.k }); }
      if (this.holdK >= this.need) this.endWith('together');
      else if (this.engine && !this.engine.alive) this.endWith('free');
    }
  }
  attacks() {
    const o = [['pulse', 1.6], ['bolts', 2], ['summon', this.summonsAlive() < 2 + this.sim.players.length ? 1.1 : 0]];
    if (this.phase === 1) o.push(['flip', 0.9]);
    if (this.phase >= 2) o.push(['guard', 1.4], ['bell', 1.4], ['scale', 1.4], ['mirror', 1.4]);
    return o;
  }
  mask(who) { this.sim.emit({ t: 'sysmask', who, e: this.e.id }); if (this.sim.rule?.id !== RULE_OF[who]) this.nextRule(RULE_OF[who]); }
  runAttack(dt) {
    const A = this.atk, sim = this.sim, e = this.e, P = this.target(); A.t += dt;
    const floorP = [e.body.p[0], this.floorY + 0.3, e.body.p[2]];
    switch (A.kind) {
      case 'pulse':
        if (A.t < 0.05) sim.emit({ t: 'windup', e: e.id, p: [...e.body.p], kind: 'pulse' });
        if (A.t >= 0.7 && !A.done) { A.done = true; this.wave(22, 11, 11, { p: floorP, kind: 'pulse' }); }
        if (A.t > 1.2) this.end(1.5);
        break;
      case 'bolts': // a fan of bolts the colour of the rule
        if (A.t < 0.05) sim.emit({ t: 'windup', e: e.id, p: [...e.body.p], kind: 'bolts' });
        if (A.t >= 0.6 && !A.done && P) { A.done = true; const n = this.phase === 3 ? 7 : 5; for (let i = 0; i < n; i++) enemyShot(sim, { ...e, def: { dmg: 7, acc: 0.95 } }, P, { kind: 'shard', speed: 30, yawOff: (i - (n - 1) / 2) * 0.14, dmg: 7, fromP: [e.body.p[0], e.body.p[1], e.body.p[2]] }); }
        if (A.t > 1.1) this.end(1.2);
        break;
      case 'flip': // it changes the rule now
        if (!A.done) { A.done = true; this.nextRule(); sim.emit({ t: 'quake', p: [...this.centre], k: 0.6 }); this.wave(22, 12, 8, { p: floorP, hi: true, kind: 'rule' }); }
        if (A.t > 1) this.end(1.2);
        break;
      case 'summon': {
        if (!A.done && A.t > 0.5) {
          A.done = true; const r = sim.rule?.id;
          const mix = r === 'still' ? { runner: 3 } : r === 'sound' ? { phantom: 1, crawler: 2 } : r === 'lowgrav' ? { wasp: 3 } : { twin: 1, gunner: 1 };
          this.summonAt('h_rim', mix);
        }
        if (A.t > 1.2) this.end(1);
        break;
      }
      case 'guard': // the Guard's mask: a ring of fire runs out along the floor, then a second
        if (A.t < 0.05) this.mask('guard');
        if (A.t >= 0.8 && !A.d1) { A.d1 = true; this.wave(22, 10, 12, { p: floorP, kind: 'fire' }); }
        if (A.t >= 1.8 && !A.d2) { A.d2 = true; this.wave(22, 12, 10, { p: floorP, kind: 'fire' }); }
        if (A.t > 2.3) this.end(1.8);
        break;
      case 'bell': // the Bell's toll: low, high, low
        if (A.t < 0.05) this.mask('bell');
        for (const [k, at, hi] of [['b1', 0.8, false], ['b2', 1.6, true], ['b3', 2.4, false]]) if (A.t >= at && !A[k]) { A[k] = true; this.wave(22, 12, 9, { p: floorP, hi, kind: 'toll' }); sim.emit({ t: 'bossnote', hi }); }
        if (A.t > 2.9) this.end(1.8);
        break;
      case 'scale': // the Scale's containers, thrown where you stand
        if (A.t < 0.05) this.mask('scale');
        if (A.t >= 0.7 && !A.done) {
          A.done = true;
          for (const T of sim.players.filter((x) => x.alive && !x.down).slice(0, 3)) {
            const to = [T.body.p[0] + T.body.v[0] * 0.6, T.body.p[1], T.body.p[2] + T.body.v[2] * 0.6]; const fl = sim.world.floorAt(to[0], to[2], 0.5, to[1] + 2); to[1] = fl ?? to[1];
            const C = { id: sim.nextId++, from: [e.body.p[0], e.body.p[1] + 2, e.body.p[2]], to, t: 0, dur: 1.3 }; this.crates.push(C); sim.emit({ t: 'bosscrate', id: C.id, from: C.from, to: C.to, dur: C.dur });
          }
        }
        if (A.t > 1.6) this.end(1.3);
        break;
      case 'mirror': // the Mirror's glass: a fan of knives, then the beam at chest height (slide)
        if (A.t < 0.05) this.mask('mirror');
        if (A.t >= 0.6 && !A.done && P) { A.done = true; for (let i = 0; i < 7; i++) enemyShot(sim, { ...e, def: { dmg: 7, acc: 0.95 } }, P, { kind: 'shard', speed: 34, yawOff: (i - 3) * 0.12, dmg: 7, fromP: [e.body.p[0], e.body.p[1], e.body.p[2]] }); }
        if (A.t >= 1.3 && !A.b) { A.b = true; this.wave(22, 13, 12, { p: floorP, hi: true, kind: 'beam' }); sim.emit({ t: 'bossnote', hi: true }); }
        if (A.t > 1.8) this.end(1.3);
        break;
    }
  }
  extraThreat(P) { for (const C of this.crates) if (C.t > 0.35 && Math.hypot(P.body.p[0] - C.to[0], P.body.p[2] - C.to[2]) < 4) return 'slide'; return null; }
  toPhase(n) {
    const sim = this.sim, M = this.M; this.phase = n; this.go('trans'); this.atk = null; this.transDur = 3.2;
    sim.emit({ t: 'bossphase', phase: n });
    if (n === 2) {
      say(M, 'd5_system_2'); this.ruleEvery = 14; this.wave(22, 10, 10, { kind: 'pulse', p: [this.e.body.p[0], this.floorY + 0.3, this.e.body.p[2]] });
      M.later(3.5, () => say(M, 'd5_masks_yassin'));
    } else {
      // the heart opens: Adam inside; the engine rises from the floor
      this.transDur = 4.5; this.ruleEvery = 16; this.cycle = ['sound', 'lowgrav', 'reflect']; this.ri = 0; say(M, 'd5_system_3');
      const am = this.mk('adam'), em = this.mk('engine');
      this.adam = { p: am ? [...am.p] : [...this.centre], k: 0 }; sim.emit({ t: 'heartopen', p: [...this.adam.p] });
      M.groupAct('engine', 'appear');
      if (em) { const x = spawnEnemy(sim, 'engine', [em.p[0], em.p[1] + 3, em.p[2]], { aware: true }); x.hp = x.maxHp = this.e.maxHp * 0.2; x.spawnT = 1.2; x.body.h = 0.2; x.pinned = true; x.home = [...x.body.p]; this.engine = x; sim.emit({ t: 'enginerise', p: [...em.p], e: x.id }); }
      M.later(2.5, () => say(M, 'd5_choice'));
      M.later(6, () => say(M, 'd5_choice_nour'));
      M.goal = { text: 'القلب مفتوح', p: null, id: 'boss' }; M.emit({ t: 'goal', text: M.goal.text });
    }
  }
  // the three endings. 'mine' comes through the ordinary finale (the heart dies)
  endWith(kind) {
    if (this.ending) return; const sim = this.sim, M = this.M;
    this.ending = kind; this.go('finale'); this.atk = null; this.waves = []; this.crates = [];
    for (const x of sim.enemies) if (x.alive && !x.boss) damageEnemy(sim, x, 99999, { how: 'rule' });
    sim.ruleHold = true; sim.setRule(null);
    M.flags.endingBase = kind; M.flags.ending = kind; sim.stats.ending = kind;
    sim.emit({ t: 'ending', id: kind, p: [...this.e.body.p], adam: this.adam?.p });
    this.finaleDur = 4;
  }
  toFinale() {
    if (this.phase === 3 && !this.ending) { const pw = this.sim.lastPower?.id || 'burn'; this.ending = 'mine'; this.M.flags.endingBase = 'mine_' + pw; this.M.flags.ending = 'mine_' + pw; this.sim.stats.ending = 'mine_' + pw; this.sim.emit({ t: 'ending', id: 'mine', power: pw, p: [...this.e.body.p] }); this.sim.ruleHold = true; this.sim.setRule(null); }
    super.toFinale();
  }
  finale(dt) {
    if (!this.fin) { this.fin = true; say(this.M, this.ending === 'free' ? 'end_free' : this.ending === 'together' ? 'end_together_adam' : 'end_rule'); this.finaleDur = 4; }
    super.finale(dt);
  }
}

export const BOSSES = { bell: Bell, scale: Scale, mirror: Mirror, system: System };
