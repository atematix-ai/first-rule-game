// Bot player for auto-play tests. Produces the same input object a human would.
// It keeps moving (the market rule burns anyone who stands still), aims with human-like lag and
// error, shoots, reloads, switches weapons for range, kicks, dashes and uses powers on groups.
import { gunOf } from './weapons.js';
import { aimDir } from './weapons.js';
import { friendHurt } from './daynight.js';

export class Bot {
  constructor(sim, id, o = {}) {
    this.sim = sim; this.id = id; this.skill = o.skill ?? 0.7; this.ending = o.ending || 'mine'; this.lead = o.lead || null; this.goal = null; this.stuck = 0; this.last = null; this.t = 0;
    this.yaw = 0; this.pitch = 0; this.tgt = null; this.react = 0; this.strafe = 1; this.strafeT = 0; this.path = null; this.pi = 0; this.pathT = 0;
  }
  think(dt) {
    const S = this.sim, P = S.player(this.id), b = P.body; this.t += dt;
    const inp = { yaw: this.yaw, pitch: this.pitch, mz: 0, mx: 0 };
    if (!P.alive) return inp;
    if (P.down) return inp;
    const L = this.lead && S.player(this.lead); if (L) this.shadow(S, P, L, dt); // a companion of a single player
    // revive a downed friend
    const down = S.players.find((o) => o !== P && o.down);
    if (down && Math.hypot(down.body.p[0] - b.p[0], down.body.p[2] - b.p[2]) < 2.2) { inp.use = true; inp.mz = 0.2; return inp; }
    // the last choice (district 5): hold Adam, if that is the ending this bot plays for
    const SB = S.mission?.boss, adam = SB?.adam && !SB.ending && this.ending === 'together' ? SB.adam : null;
    if (adam && Math.hypot(adam.p[0] - b.p[0], adam.p[2] - b.p[2]) < 2) inp.use = true;
    // ---- pick a target: nearest visible enemy
    this.react -= dt;
    if (this.noProg > 3) this.levelT = this.t + 30;
    if (this.react <= 0) {
      this.react = 0.25 + (1 - this.skill) * 0.35;
      let best = null, bd = 1e9;
      for (const e of S.enemies) {
        if (!e.alive || e.spawnT > 0 || e.reflectAll) continue; if (L && S.scav && !e.aware && this.t > (this.hot || 0)) continue; // not the one who starts it
        if (e.type === 'engine' && this.ending !== 'free') continue;
        if (e.boss && SB?.adam && this.ending !== 'mine') continue;
        const d = Math.hypot(e.body.p[0] - b.p[0], e.body.p[1] - b.p[1], e.body.p[2] - b.p[2]) + (e.shell && this.skill > 0.5 ? 12 : 0);
        if (d > 60 || d > bd) continue;
        if (Math.abs(e.body.p[1] - b.p[1]) > 6 && this.t < (this.levelT || 0)) continue; // someone far above or below must not hold us here
        if (!S.world.los(b.p[0], b.p[1] + b.eye, b.p[2], e.body.p[0], e.body.p[1] + e.body.h * 0.6, e.body.p[2])) continue;
        bd = d; best = e;
      }
      // a set piece to shoot (the factory's vats): with no enemy in sight, aim at it
      const G = S.mission?.goal;
      if (!best && G?.p && G.id?.startsWith?.('vat') && !S.mission.flags[G.id + 'gone']) {
        const d = Math.hypot(G.p[0] - b.p[0], G.p[1] + 2 - b.p[1], G.p[2] - b.p[2]);
        if (d < 30) { best = this.fakeT ||= { alive: true, fake: true, def: { id: 'vat' }, body: { p: [0, 0, 0], v: [0, 0, 0], h: 3 } }; best.body.p = [G.p[0], G.p[1] + 0.6, G.p[2]]; bd = d; }
      }
      this.tgt = best; this.tgtD = bd;
    }
    const e = this.tgt && this.tgt.alive ? this.tgt : null;
    // ---- movement goal: down friend > keep distance band from target > wander
    let goal = down ? down.body.p : adam ? adam.p : null;
    if (!goal && e) {
      const want = P.arsenal.cur === 'roar' ? 5 : 11;
      const dx = b.p[0] - e.body.p[0], dz = b.p[2] - e.body.p[2], dl = Math.hypot(dx, dz) || 1;
      const k = (dl - want) * -0.8;
      // circle + hold distance
      this.strafeT -= dt; if (this.strafeT <= 0) { this.strafe *= -1; this.strafeT = 1.2 + S.rng.next() * 1.8; }
      goal = [b.p[0] + dx / dl * k - dz / dl * 4 * this.strafe, b.p[1], b.p[2] + dz / dl * k + dx / dl * 4 * this.strafe];
    }
    // mission: weapon on a stall > hold zone > the route (forced when the fire wall is close)
    const M = S.mission;
    if (M && !down) {
      const wk = S.pickups.find((k) => k.kind === 'weapon');
      const route = this.routeGoal(S, P, b);
      const fwClose = M.fw && !M.fw.stop && M.fw.p && ((b.p[0] - M.fw.a[0]) * M.fw.dir[0] + (b.p[2] - M.fw.a[2]) * M.fw.dir[2]) - M.fw.s < 9;
      const rw = this.route?.[this.ri], ridingLift = rw?.lift && Math.hypot(rw.p[0] - b.p[0], rw.p[2] - b.p[2]) < 2.2 && b.p[1] > rw.p[1] - 1;
      const narrow = rw?.stair && Math.hypot(rw.p[0] - b.p[0], rw.p[2] - b.p[2]) < 9 && Math.abs(rw.p[1] - b.p[1]) < 3;
      if (ridingLift || narrow) { goal = route; this.onRoute = true; } // never step off a lift (or a narrow path) to fight
      else if (wk) goal = wk.p;
      else if (M.hold && M.hold.trig) { const m = M.hold.trig; if (Math.hypot(m.p[0] - b.p[0], m.p[2] - b.p[2]) > m.r * 0.55) goal = m.p; }
      else if (M.boss && !M.boss.dead && M.boss.mode !== 'climb' && Math.hypot(M.boss.e.body.p[0] - b.p[0], M.boss.e.body.p[2] - b.p[2]) < 45) { if (!goal) goal = M.boss.e.body.p; } // find him, never wander off
      else if (M.boss && M.boss.mode === 'climb' || fwClose || (!goal && route)) { goal = route; this.onRoute = true; }
      if (!goal && route) goal = route;
    }
    // a night: build what the scrap allows (turrets first), then hold the square in front of the door
    const N = S.night;
    if (N && !down && !N.result) {
      if (L) { if (!e) { if (!this.goal || Math.hypot(this.goal[0] - b.p[0], this.goal[2] - b.p[2]) < 2) this.goal = S.nav.randomNear([0, 0, 12], 9, S.rng) || [0, 0, 12]; goal = this.goal; } } // building is the player's to decide
      else if (N.phase === 'build' || (!e && N.scrap >= 40)) {
        const pri = { turret: 0, fire: 1, mirror: 2, float: 3, silence: 4, barrier: 5 };
        const pd = N.pads.filter((q) => !q.built && N.B[q.kind].cost <= N.scrap).sort((a, c) => pri[a.kind] - pri[c.kind] || Math.hypot(a.p[0] - b.p[0], a.p[2] - b.p[2]) - Math.hypot(c.p[0] - b.p[0], c.p[2] - b.p[2]))[0];
        if (pd) { goal = pd.p; if (Math.hypot(pd.p[0] - b.p[0], pd.p[2] - b.p[2]) < 1.4) inp.use = (this.t * 4 | 0) % 2 === 0; }
        else if (N.phase === 'build') { goal = N.door.p; if (Math.hypot(N.door.p[0] - b.p[0], N.door.p[2] - b.p[2]) < 4) inp.use = (this.t * 4 | 0) % 2 === 0; }
      } else if (!e) { if (!this.goal || Math.hypot(this.goal[0] - b.p[0], this.goal[2] - b.p[2]) < 2) this.goal = S.nav.randomNear([0, 0, 12], 9, S.rng) || [0, 0, 12]; goal = this.goal; }
    }
    if (S.scav && !down) goal = (L ? this.follow(S, P, L, e) : S.scav.raid ? this.raidGoal(S, b, e) : this.scavGoal(S, P, b, inp, e)) || goal;
    const Q = P.bag?.med > 0 && !(P.medCd > 0) && !down && (!e || this.tgtD > 9) ? this.patient(S, P) : null; if (Q) { goal = Q.body.p; const dx = goal[0] - b.p[0], dz = goal[2] - b.p[2]; if (Math.hypot(dx, dz) < 2.2) { this.yaw = inp.yaw = Math.atan2(-dx, -dz); this.pitch *= 0.8; inp.pitch = this.pitch; if (friendHurt(S, P)) inp.heal = (this.t * 4 | 0) % 2 === 0; return inp; } }
    if (P.bag?.med > 0 && P.hp < P.maxHp * 0.45) inp.heal = (this.t * 4 | 0) % 2 === 0;
    if (!goal) {
      // pickups first, then wander between marks
      const pk = S.pickups.find((k) => Math.hypot(k.p[0] - b.p[0], k.p[2] - b.p[2]) < 14);
      if (pk) goal = pk.p;
      else {
        if (!this.goal || Math.hypot(this.goal[0] - b.p[0], this.goal[2] - b.p[2]) < 2) this.goal = S.nav.randomNear([0, 0, 0], 18, S.rng) || [0, 0, 0];
        goal = this.goal;
      }
    }
    // ---- steer (nav path when far or on another level)
    let tx = goal[0], tz = goal[2];
    const direct = this.onRoute && goal === this.routeP;
    const careful = direct && this.route?.[this.ri]?.stair; // narrow spiral: walk it, no jumps, slides or dashes
    this.onRoute = false;
    if ((!direct || Math.abs(goal[1] - b.p[1]) > 1.2) && (Math.abs(goal[1] - b.p[1]) > 1 || Math.hypot(goal[0] - b.p[0], goal[2] - b.p[2]) > (S.scav ? 1.2 : 10))) {
      this.pathT -= dt;
      if ((!this.path && !this.noWay && !(S.scav && this.pathT > 0)) || this.pathT <= 0) { this.path = (S.scav && S.nav.path(b.p, goal, { jumpUp: 1.2, dropDown: 0.5, maxIter: 9000 })) || S.nav.path(b.p, goal, { jumpUp: 2.2, maxIter: 9000 }); this.pi = 1; this.pathT = 0.8; this.noWay = !this.path; }
      if (this.path && this.path.length > 1) {
        while (this.pi < this.path.length - 1 && Math.hypot(this.path[this.pi][0] - b.p[0], this.path[this.pi][2] - b.p[2]) < 1 && (!S.scav || Math.abs(this.path[this.pi][1] - b.p[1]) < 1.5)) this.pi++;
        const w = this.path[this.pi]; tx = w[0]; tz = w[2];
        if (w[1] - b.p[1] > 0.5) inp.jump = b.onGround;
      }
    } else this.path = null;
    const mdx = tx - b.p[0], mdz = tz - b.p[2], ml = Math.hypot(mdx, mdz);
    // ---- aim: turn toward target with lag + error that shrinks with skill
    if (e) {
      const V = [e.body.p[0] + e.body.v[0] * 0.08, e.body.p[1] + e.body.h * (this.skill > 0.8 ? 0.82 : 0.6), e.body.p[2] + e.body.v[2] * 0.08];
      const ex = V[0] - b.p[0], ey = V[1] - (b.p[1] + b.eye), ez = V[2] - b.p[2];
      const wy = Math.atan2(-ex, -ez), wp = Math.atan2(ey, Math.hypot(ex, ez));
      const rate = 6 + this.skill * 10;
      this.yaw += ang(this.yaw, wy) * Math.min(1, dt * rate) + (S.rng.next() - 0.5) * (1 - this.skill) * 0.02;
      this.pitch += (wp - this.pitch) * Math.min(1, dt * rate);
      const err = Math.abs(ang(this.yaw, wy)) + Math.abs(wp - this.pitch);
      const W = gunOf(S, P, P.arsenal.cur);
      const d = this.tgtD;
      // fire when the crosshair is on the body (angular size shrinks with distance); semi-autos need a fresh press
      const tol = Math.atan(0.42 / Math.max(1, d)) * (1.6 - this.skill * 0.6) + (W.pellets > 1 ? 0.06 : 0);
      const want = err < tol && d < W.range * 0.9;
      inp.fire = want && (W.auto || !this.firedLast);
      this.firedLast = inp.fire;
      // weapon choice
      if (P.arsenal.owned.includes('roar')) inp.wslot = P.arsenal.owned.indexOf(d < 8 ? 'roar' : P.arsenal.owned.includes('saw') && d < 26 ? 'saw' : 'knock');
      if (P.gear) { const O = P.arsenal.owned, ok = (w) => O.includes(w) && (P.arsenal.st[w].mag > 0 || P.arsenal.st[w].reserve > 0), c = (d < 8 ? ['roar', 'hive', 'pulse', 'saw'] : ['pulse', 'saw', 'hive', 'stake']).find(ok); inp.wslot = O.indexOf(c || 'knock'); }
      // under "no sound": a careful player switches to the quiet weapons when the bell is filling up
      if (S.rule?.id === 'sound' && S.noiseLvl > 0.5) { const q = P.arsenal.owned.includes('stake') && d < 30 && this.skill > 0.5 ? 'stake' : P.arsenal.owned.includes('saw') ? 'saw' : null; if (q) inp.wslot = P.arsenal.owned.indexOf(q); }
      if (d < 2.2 && S.rng.chance(dt * 3)) inp.melee = true;
      // powers: burn when several enemies are bunched up
      if (P.pw.burn?.owned && P.pw.burn.cd <= 0) {
        let n = 0; for (const o of S.enemies) if (o.alive && Math.hypot(o.body.p[0] - e.body.p[0], o.body.p[2] - e.body.p[2]) < 8) n++;
        if (n >= 3 || e.def.id === 'brute') inp.p1 = true;
      }
    } else {
      const wy = ml > 0.1 ? Math.atan2(-mdx, -mdz) : this.yaw;
      this.yaw += ang(this.yaw, wy) * Math.min(1, dt * 5); this.pitch *= 0.9;
    }
    inp.yaw = this.yaw; inp.pitch = this.pitch;
    // convert world move to local (mz forward, mx right)
    // a gust: lean into the wind (a careful player steps toward the wall)
    const Wd = S.mission?.wind; let lean = null;
    if (Wd?.was && Wd.dir && this.skill > 0.4) lean = [-Wd.dir[0], -Wd.dir[1]];
    if (ml > 0.2 || lean) {
      const f = aimDir(this.yaw, 0), r = [-f[2], 0, f[0]];
      let nx = ml > 0.2 ? mdx / ml : 0, nz = ml > 0.2 ? mdz / ml : 0;
      if (lean) { nx = nx * 0.3 + lean[0]; nz = nz * 0.3 + lean[1]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; }
      inp.mz = nx * f[0] + nz * f[2]; inp.mx = nx * r[0] + nz * r[2];
    }
    // parkour: jump gaps and ledges on the way, slide under low obstacles, dodge boss attacks
    if (ml > 0.5 && b.onGround && !careful) {
      const nx = mdx / ml, nz = mdz / ml, qx = b.p[0] + nx * 1.5, qz = b.p[2] + nz * 1.5;
      const fl = S.world.floorAt(qx, qz, 0.25, b.p[1] + 0.5);
      const gy = goal[1];
      if ((fl == null || fl < b.p[1] - 1.4) && gy > b.p[1] - 3 && ml > 2.5 && !P.zip) inp.jump = true;
      else if (gy - b.p[1] > 0.6 && ml < 3) inp.jump = true;
      const q = S.world.query(qx - 0.5, qz - 0.5, qx + 0.5, qz + 0.5, []);
      if (!S.world.headClear(qx, qz, b.r, b.p[1] + 0.05, 1.8, q) && S.world.headClear(qx, qz, b.r, b.p[1] + 0.05, 0.95, q) && b.speed > 4.5) inp.crouch = true;
    }
    const th = S.mission?.boss?.threat?.(P);
    if (th === 'jump' && !careful) inp.jump = true; else if (th === 'slide' && !careful) { inp.crouch = true; if (b.speed < 4.5) inp.dash = true; }
    // stuck detection -> jump / dash / new goal
    if (this.last) { const m = Math.hypot(b.p[0] - this.last[0], b.p[2] - this.last[2]); this.stuck = m < 0.02 && ml > 0.5 ? this.stuck + dt : 0; }
    this.last = [...b.p];
    if (this.stuck > 0.2) inp.jump = (this.t % 0.5) < 0.25;
    if (this.stuck > 1.2) { this.goal = null; this.path = null; this.stuck = 0; this.strafe *= -1; }
    // panic: low hp or rule heat -> dash away
    if ((P.hp < 35 || P.heat > 0.5) && S.rng.chance(dt * 2) && !careful) inp.dash = true;
    if (L) { if (!e && L.body.h < 1.5 && !L.body.sliding) inp.crouch = true; } else if (S.rng.chance(dt * 0.3) && !inp.jump && !careful) inp.crouch = true; // occasional slide
    return inp;
  }
}
// next waypoint of the district route (all spaces in order). Re-syncs after a respawn.
Bot.prototype.routeGoal = function (S, P, b) {
  const M = S.mission;
  if (!this.route) { const order = M.def.spaces.map((s) => s.id); this.route = M.marks.filter((m) => m.t === 'route').sort((a, c) => order.indexOf(a.space) - order.indexOf(c.space) || a.k - c.k); this.ri = 0; }
  const R = this.route; if (!R.length) return null;
  if (this.lastP && Math.hypot(b.p[0] - this.lastP[0], b.p[1] - this.lastP[1], b.p[2] - this.lastP[2]) > 6) { // teleported (respawn / fell)
    let bi = this.ri, bd = 1e9; for (let i = 0; i <= Math.min(R.length - 1, this.ri + 1); i++) { const d = Math.hypot(R[i].p[0] - b.p[0], (R[i].p[1] - b.p[1]) * 2, R[i].p[2] - b.p[2]); if (d < bd) { bd = d; bi = i; } } this.ri = bi;
  }
  this.lastP = [...b.p];
  // lost (fell somewhere the path doesn't go on from): no progress for 6 s -> take the nearest route point again
  this.progT = (this.progT || 0) + 1 / 60;
  if (this.progT > 1) { this.progT = 0; const P0 = R[this.ri].p, d = Math.hypot(P0[0] - b.p[0], (P0[1] - b.p[1]) * 3, P0[2] - b.p[2]); if (this.bestD == null || d < this.bestD - 0.5 || this.bestRi !== this.ri) { this.bestD = d; this.bestRi = this.ri; this.noProg = 0; } else if (++this.noProg >= 6) { let bi = this.ri, bd = 1e9; for (let i = 0; i < R.length; i++) { const q = R[i].p, dy = q[1] - b.p[1], dd = Math.hypot(q[0] - b.p[0], dy * (dy > 1.5 ? 8 : 3), q[2] - b.p[2]); if (dd < bd) { bd = dd; bi = i; } } this.ri = bi; this.noProg = 0; this.bestD = null; this.lostFix = (this.lostFix || 0) + 1; } }
  // never run ahead of the story: stay inside the space the mission is in
  let maxI = R.length - 1; const sid = M.space?.id; if (sid) { let li = -1; for (let i = 0; i < R.length; i++) if (R[i].space === sid) li = i; if (li >= 0) maxI = li; }
  if (this.ri > maxI) this.ri = maxI;
  if (this.lostFix && this.ri < maxI) { /* walking back up a past space: route forward from here */ }
  while (this.ri < maxI) { const w = R[this.ri]; if (Math.hypot(w.p[0] - b.p[0], w.p[2] - b.p[2]) < (w.zip ? 1.2 : 1.8) && Math.abs(w.p[1] - b.p[1]) < 1.6) { if (w.lift && Math.abs(R[this.ri + 1].p[1] - b.p[1]) > 1.2 && Math.hypot(w.p[0] - b.p[0], w.p[2] - b.p[2]) < 1.8) { this.onLift = true; break; } this.ri++; } else break; }
  this.routeP = R[this.ri].p; return this.routeP;
};
// ---- a companion: hears its lead shoot, never gets left behind
Bot.prototype.shadow = function (S, P, L, dt) {
  if (L.arsenal?.fireT > 0 && S.W[L.arsenal.cur]?.kind !== 'melee' && L.inp?.fire) this.hot = this.t + 5;
  const p = P.body.p, q = L.body.p, d = Math.hypot(q[0] - p[0], q[2] - p[2]) + Math.abs(q[1] - p[1]) * 2; this.far = L.alive && !L.down && d > 34 ? (this.far || 0) + dt : 0;
  if (this.far > 5 && L.body.onGround) { const b = P.body, at = S.nav?.randomNear(q, 2.5, S.rng) || q; b.p = [at[0], at[1] + 0.05, at[2]]; b.v = [0, 0, 0]; this.far = 0; this.path = null; } // lost on the way: catches up out of sight
};
Bot.prototype.follow = function (S, P, L, e) {
  const V = S.scav, b = P.body, h = V.home.p; if (V.calling) return Math.hypot(h[0] - b.p[0], h[2] - b.p[2]) < 1.6 ? [...b.p] : h; if (!L.alive || L.down) return null;
  const q = L.body.p, d = Math.hypot(q[0] - b.p[0], q[2] - b.p[2]) + Math.abs(q[1] - b.p[1]) * 2; if (e && d < 16) return null;
  const n = S.players.indexOf(P); if (d < (this.rest ? 5 : 2.6 + n * 0.5)) { this.rest = true; return [...b.p]; } this.rest = false; return q;
};
// the friend or the rescued person close by who needs the bandage
Bot.prototype.patient = function (S, P) { const b = P.body.p, G = S.scav?.guest; let o = null, bd = 9; for (const Q of G?.state === 1 ? [...S.players, G] : S.players) { if (Q === P || !Q.alive || Q.down || Q.hp > Q.maxHp * 0.5 || P.hp / P.maxHp < Q.hp / Q.maxHp + 0.15) continue; const d = Math.hypot(Q.body.p[0] - b[0], Q.body.p[2] - b[2]) + Math.abs(Q.body.p[1] - b[1]) * 3; if (d < bd) { bd = d; o = Q; } } return o; };
// the day attack: the nearest post not yet taken, then the captain
Bot.prototype.raidGoal = function (S, b, e) {
  const V = S.scav, R = V.raid, D = (p) => Math.hypot(p[0] - b.p[0], p[2] - b.p[2]); if (R.cap != null) { const c = S.enemies.find((x) => x.id === R.cap); return e ? null : c?.body.p; }
  const s = V.task.spots.filter((x) => !x.done).sort((x, y) => D(x.p) - D(y.p))[0]; if (!s) return null; const d = D(s.p); if (e && this.tgtD < 22) return d < 5 ? (d > 3 ? s.p : [...b.p]) : null; return d < 3 ? [...b.p] : s.p;
};
// the night search: open the nearest thing worth opening, do tonight's job when it is close, be home in time
Bot.prototype.scavGoal = function (S, P, b, inp, e) {
  const V = S.scav; if (V.result) return null; const kg = P.bag ? Object.entries(P.bag).reduce((a, [k, n]) => a + n * (S.D.loot.items[k]?.kg || 0), 0) : 0, D = (p) => Math.hypot(p[0] - b.p[0], p[2] - b.p[2]) + Math.abs(p[1] - b.p[1]) * 6;
  const h = V.home.p, need = 25 + D(h) / 4, go = V.phase === 'late' || V.t < need || kg > S.D.loot.bag - 3 || V.calling || V.cs.every((c) => c.state) || (P.store && Object.values(P.store).reduce((a, n) => a + n, 0) > 60);
  this.skip ||= new Map(); for (const [k, t] of this.skip) if (this.t > t) this.skip.delete(k);
  let o = null, bd = 1e9; if (!go) { for (const c of V.cs) if (c.state === 0 && !this.skip.has(c)) { const d = D(c.p); if (d < bd) { bd = d; o = c; } } if (!V.task.done) for (const s of V.task.spots) if (!s.done && !this.skip.has(s) && D(s.p) * 0.8 < bd) { bd = D(s.p) * 0.8; o = s; } if (V.guest?.state === 2 && D(V.guest.body.p) < 40) { bd = 0; o = this.gst ||= { get p() { return V.guest.body.p; } }; } for (const s of V.secrets) if (!s.open && !this.skip.has(s) && D(s.p) < bd) { bd = D(s.p); o = s; } }
  const p = o ? o.p : h, d = Math.hypot(p[0] - b.p[0], p[2] - b.p[2]);
  if (this.scO !== o) { this.scO = o; this.scT = 0; } this.scT += 1 / 60; if (o && (this.scT > 25 || (this.scT > 2 && !this.path && D(o.p) > 3))) this.skip.set(o, this.t + 60);
  if (e && this.tgtD < 14 && !go && P.useP < 0.5) return null; // fight what is close
  const near = d < 1.75 && Math.abs(p[1] - b.p[1]) < 1.6 || !o && d < 3; if (near) { inp.use = (o ? this.scT : this.scT % 1.4) > 0.15; if (o) inp.crouch = true; }
  return near ? [...b.p] : p;
};
const ang = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
