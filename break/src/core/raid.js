// The day attack: instead of waiting behind the door the team walks into a place the System holds, takes its three
// posts one after another (stand by a post with nobody of theirs near it), then brings down the captain who comes to
// take them back. A place that was freed stays quiet for the next nights, and that day's siege is weaker.
import { dist2xz } from './combat.js';

export const RAID = { r: 6, clear: 8, hold: 12, lives: 5, days: 3 };
export class Raid {
  constructor(V, sim) { this.V = V; this.sim = sim; this.cap = null; this.falls = 0; this.T = 0; this.packT = 75; for (const s of V.task.spots) { s.k = 0; s.on = 0; } }
  populate() { const V = this.V, day = V.day; for (const s of V.task.spots) ['guard', day > 3 ? 'warden' : 'gunner', ...(day > 13 ? ['guard'] : [])].forEach((t, i) => { const e = V.put(t, [s.p[0] + (i - 0.5) * 1.6, s.p[1] + 0.05, s.p[2] + 1.4]); e.home = [...s.p]; }); }
  step(dt) {
    const V = this.V, sim = this.sim, T = V.task; if (T.done) { if ((this.T += dt) > 3.5) V.end(true); return; }
    if (this.falls >= RAID.lives) { V.end(false, 'falls'); return; }
    if ((this.packT -= dt) <= 0) { this.packT = 75; V.pack(2); }
    if (this.cap != null) { const e = sim.enemies.find((x) => x.id === this.cap); if (!e || !e.alive) { T.done = true; const pay = 120; for (const P of sim.players) P.shards += pay; sim.emit({ t: 'taskdone', id: 'raid', pay }); } return; }
    for (const s of T.spots) {
      if (s.done) continue; const near = (q, r) => dist2xz(q, s.p) < r * r && Math.abs(q[1] - s.p[1]) < 3, n = sim.players.filter((P) => P.alive && !P.down && near(P.body.p, RAID.r)).length;
      if (!n) { s.on = 0; s.k = Math.max(0, s.k - dt * 0.03); continue; }
      if (!s.woke) { s.woke = true; V.pack(3, s.p); }
      if (sim.enemies.some((e) => e.alive && near(e.body.p, RAID.clear))) { s.on = 2; continue; }
      s.on = 1; s.k += dt / RAID.hold * (1 + 0.35 * (n - 1)); if (s.k < 1) continue;
      s.k = 1; s.on = 0; s.done = true; const k = T.spots.filter((q) => q.done).length; for (const P of sim.players) P.shards += 25; sim.emit({ t: 'taskp', id: 'raid', k, n: T.spots.length, p: [...s.p] });
      if (k === T.spots.length) this.captain();
    }
  }
  captain() {
    const V = this.V, sim = this.sim, far = V.edges.filter((m) => sim.players.every((P) => !P.alive || dist2xz(m.p, P.body.p) > 18 * 18)), m = V.die.pick(far.length ? far : V.edges);
    const e = V.put('warden', [m.p[0], 0.05, m.p[2]], { aware: true }); e.maxHp *= 3.5; e.hp = e.maxHp; e.hunt = true; this.cap = e.id;
    for (const s of [-1.4, 1.4]) { const g = V.put('guard', [m.p[0] + s, 0.05, m.p[2]], { aware: true }); g.hunt = true; } sim.emit({ t: 'captain', e: e.id, p: [...m.p] });
  }
}
