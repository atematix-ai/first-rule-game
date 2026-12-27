// Bot player for auto-play tests. Produces the same input object a human would.
// It keeps moving (the market rule burns anyone who stands still), aims with human-like lag and
// error, shoots, reloads, switches weapons for range, kicks, dashes and uses powers on groups.
import { aimDir } from './weapons.js';

export class Bot {
  constructor(sim, id, o = {}) {
    this.sim = sim; this.id = id; this.skill = o.skill ?? 0.7; this.goal = null; this.stuck = 0; this.last = null; this.t = 0;
    this.yaw = 0; this.pitch = 0; this.tgt = null; this.react = 0; this.strafe = 1; this.strafeT = 0; this.path = null; this.pi = 0; this.pathT = 0;
  }
  think(dt) {
    const S = this.sim, P = S.player(this.id), b = P.body; this.t += dt;
    const inp = { yaw: this.yaw, pitch: this.pitch, mz: 0, mx: 0 };
    if (!P.alive) return inp;
    if (P.down) return inp;
    // revive a downed friend
    const down = S.players.find((o) => o !== P && o.down);
    if (down && Math.hypot(down.body.p[0] - b.p[0], down.body.p[2] - b.p[2]) < 2.2) { inp.use = true; inp.mz = 0.2; return inp; }
    // ---- pick a target: nearest visible enemy
    this.react -= dt;
    if (this.react <= 0) {
      this.react = 0.25 + (1 - this.skill) * 0.35;
      let best = null, bd = 1e9;
      for (const e of S.enemies) {
        if (!e.alive || e.spawnT > 0) continue;
        const d = Math.hypot(e.body.p[0] - b.p[0], e.body.p[1] - b.p[1], e.body.p[2] - b.p[2]);
        if (d > 60 || d > bd) continue;
        if (!S.world.los(b.p[0], b.p[1] + b.eye, b.p[2], e.body.p[0], e.body.p[1] + e.body.h * 0.6, e.body.p[2])) continue;
        bd = d; best = e;
      }
      this.tgt = best; this.tgtD = bd;
    }
    const e = this.tgt && this.tgt.alive ? this.tgt : null;
    // ---- movement goal: down friend > keep distance band from target > wander
    let goal = down ? down.body.p : null;
    if (!goal && e) {
      const want = P.arsenal.cur === 'roar' ? 5 : 11;
      const dx = b.p[0] - e.body.p[0], dz = b.p[2] - e.body.p[2], dl = Math.hypot(dx, dz) || 1;
      const k = (dl - want) * -0.8;
      // circle + hold distance
      this.strafeT -= dt; if (this.strafeT <= 0) { this.strafe *= -1; this.strafeT = 1.2 + S.rng.next() * 1.8; }
      goal = [b.p[0] + dx / dl * k - dz / dl * 4 * this.strafe, b.p[1], b.p[2] + dz / dl * k + dx / dl * 4 * this.strafe];
    }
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
    if (Math.abs(goal[1] - b.p[1]) > 1 || Math.hypot(goal[0] - b.p[0], goal[2] - b.p[2]) > 10) {
      this.pathT -= dt;
      if (!this.path || this.pathT <= 0) { this.path = S.nav.path(b.p, goal, { jumpUp: 2.2 }); this.pi = 1; this.pathT = 0.8; }
      if (this.path && this.path.length > 1) {
        while (this.pi < this.path.length - 1 && Math.hypot(this.path[this.pi][0] - b.p[0], this.path[this.pi][2] - b.p[2]) < 1) this.pi++;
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
      const W = S.W[P.arsenal.cur];
      const d = this.tgtD;
      // fire when the crosshair is on the body (angular size shrinks with distance); semi-autos need a fresh press
      const tol = Math.atan(0.42 / Math.max(1, d)) * (1.6 - this.skill * 0.6) + (W.pellets > 1 ? 0.06 : 0);
      const want = err < tol && d < W.range * 0.9;
      inp.fire = want && (W.auto || !this.firedLast);
      this.firedLast = inp.fire;
      // weapon choice
      if (P.arsenal.owned.includes('roar')) inp.wslot = P.arsenal.owned.indexOf(d < 8 ? 'roar' : 'knock');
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
    if (ml > 0.2) {
      const f = aimDir(this.yaw, 0), r = [-f[2], 0, f[0]];
      const nx = mdx / ml, nz = mdz / ml;
      inp.mz = nx * f[0] + nz * f[2]; inp.mx = nx * r[0] + nz * r[2];
    }
    // stuck detection -> jump / dash / new goal
    if (this.last) { const m = Math.hypot(b.p[0] - this.last[0], b.p[2] - this.last[2]); this.stuck = m < 0.02 && ml > 0.5 ? this.stuck + dt : 0; }
    this.last = [...b.p];
    if (this.stuck > 0.2) inp.jump = (this.t % 0.5) < 0.25;
    if (this.stuck > 1.2) { this.goal = null; this.path = null; this.stuck = 0; this.strafe *= -1; }
    // panic: low hp or rule heat -> dash away
    if ((P.hp < 35 || P.heat > 0.5) && S.rng.chance(dt * 2)) inp.dash = true;
    if (S.rng.chance(dt * 0.3)) inp.crouch = true; // occasional slide
    return inp;
  }
}
const ang = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
