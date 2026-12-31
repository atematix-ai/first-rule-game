// The person found in the city at night. Set free, they walk behind the team; clones can hurt them, a teammate can
// help them up or bandage them, and only somebody who really reaches the cinema's door joins the headquarters.
// Moved here (and only here) by whoever runs the Sim; a co-op client gets the same record through enc()/dec().
import { dist2xz } from './combat.js';

const DOWN = 45, q2 = (x) => Math.round(x * 100) / 100;
export class Guest {
  constructor(V, at, who = null) {
    this.V = V; this.id = 'guest'; this.isGuest = true; this.alive = true; this.hp = this.maxHp = 100; this.state = 1; // 1 walking with the team, 2 hurt on the ground, 3 home, 4 lost
    this.downT = 0; this.lead = who; this.pathT = 0; this.path = null; this.body = { p: [at[0], at[1], at[2]], v: [0, 0, 0], yaw: 0, onGround: true, h: 1.7, eye: 1.55, r: 0.34, speed: 0, sliding: false };
  }
  get down() { return this.state !== 1; }
  hurt(dmg, from) {
    if (this.state !== 1) return; const sim = this.V.sim; this.hp -= dmg * 0.7; sim.emit({ t: 'guesthurt', p: [...this.body.p], from });
    if (this.hp <= 0) { this.hp = 0; this.state = 2; this.downT = DOWN; this.body.v = [0, 0, 0]; this.body.speed = 0; sim.emit({ t: 'guestdown', p: [...this.body.p] }); }
  }
  up(who) { this.state = 1; this.hp = 50; this.lead = who; this.pathT = 0; this.V.sim.emit({ t: 'guestup', who, p: [...this.body.p] }); }
  step(dt) {
    const V = this.V, sim = V.sim, b = this.body, p = b.p; if (this.state === 2 && (this.downT -= dt) <= 0) { this.state = 4; sim.emit({ t: 'guestlost', p: [...p] }); } if (this.state !== 1) return;
    let L = sim.player(this.lead); if (!L || !L.alive || L.down) { L = null; for (const P of sim.players) if (P.alive && !P.down && (!L || dist2xz(P.body.p, p) < dist2xz(L.body.p, p))) L = P; }
    const H = V.home, hd = Math.sqrt(dist2xz(H.p, p)); if (hd < H.r) { this.state = 3; V.people = 1; sim.emit({ t: 'guesthome', p: [...p] }); return; }
    const go = !L ? null : hd < 14 || dist2xz(L.body.p, H.p) < 49 ? H.p : L.body.p, d = go ? Math.sqrt(dist2xz(go, p)) + Math.abs(go[1] - p[1]) * 2 : 0; b.speed = 0; b.v[0] = b.v[2] = 0;
    if (!go || (go !== H.p && d < (this.still ? 3.6 : 2.2))) { this.still = true; if (L) b.yaw = Math.atan2(-(L.body.p[0] - p[0]), -(L.body.p[2] - p[2])); return; } this.still = false;
    if ((this.pathT -= dt) <= 0) { this.pathT = 0.7; const t = sim.nav.path(p, go, { dropDown: 0.5 }) || sim.nav.path(p, go) || sim.nav.path(p, go, { jumpUp: 2.2 }); if (t) { this.path = t; this.pi = Math.min(1, t.length - 1); } }
    let left = (d > 9 ? 5.6 : d > 4.5 ? 4.6 : 2.6) * (this.hp < 50 ? 0.85 : 1) * dt; const sp = left / dt, T = this.path; if (!T) return;
    while (left > 0 && this.pi < T.length) {
      const w = T[this.pi], dx = w[0] - p[0], dz = w[2] - p[2], l = Math.hypot(dx, dz); if (l < 0.25) { if (p[1] - w[1] > 0.7 && this.pi < T.length - 1) { p[1] = Math.max(w[1], p[1] - 9 * dt); break; } this.pi++; continue; } // (a drop through the floor: down first, then on)
      const s = Math.min(l, left); p[0] += dx / l * s; p[2] += dz / l * s; left -= s; b.v[0] = dx / l * sp; b.v[2] = dz / l * sp; b.speed = sp; b.yaw = Math.atan2(-dx, -dz);
      const fy = sim.world.floorAt(p[0], p[2], 0.2, (p[1] - w[1] > 0.7 && l < 0.6 ? w[1] : Math.max(p[1], w[1])) + 0.6) ?? w[1]; p[1] += Math.max(-9 * dt, Math.min(9 * dt, fy - p[1]));
    }
  }
  enc() { const b = this.body; return [q2(b.p[0]), q2(b.p[1]), q2(b.p[2]), q2(b.yaw), q2(b.v[0]), q2(b.v[2]), Math.ceil(this.hp), this.state, this.state === 2 ? Math.ceil(this.downT) : 0]; }
  dec(a, b, k) { const o = this.body; for (let i = 0; i < 3; i++) o.p[i] = a[i] + (b[i] - a[i]) * k; o.yaw = a[3]; o.v = [a[4], 0, a[5]]; o.speed = Math.hypot(a[4], a[5]); [this.hp, this.state, this.downT] = a.slice(6); }
}
