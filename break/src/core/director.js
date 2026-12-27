// Directors: the arena wave director (phase 3) and the encounter + pacing director (districts).
// Pacing rule enforced here: if nothing happened for `idleEvent` seconds, spawn a side event near the players.
import { spawnEnemy } from './enemies.js';
import { dist2xz } from './combat.js';
import { giveWeapon } from './weapons.js';

export class ArenaDirector {
  constructor(sim, cfg) {
    this.sim = sim; this.cfg = cfg; this.wave = 0; this.queue = []; this.t = 3; this.state = 'rest'; this.spawned = 0;
  }
  composition(n) {
    const C = this.cfg.waves, k = n - 1;
    if (C[k]) return { ...C[k] };
    const base = 6 + Math.floor(n * 1.6);
    const mix = { runner: Math.round(base * 0.55), gunner: Math.round(base * 0.45) };
    if (n % 4 === 0) mix.brute = 1 + Math.floor(n / 8);
    return mix;
  }
  step(dt) {
    const S = this.sim; this.t -= dt;
    const alive = S.enemies.filter((e) => e.alive).length;
    if (this.state === 'rest' && this.t <= 0) {
      this.wave++; const mix = this.composition(this.wave);
      const mult = S.mods.spawn; this.queue = [];
      for (const [type, n] of Object.entries(mix)) for (let i = 0; i < Math.max(1, Math.round(n * (type === 'brute' ? 1 : mult))); i++) this.queue.push(type);
      S.rng.shuffle(this.queue); this.state = 'fight'; this.t = 0; this.total = this.queue.length;
      S.emit({ t: 'wave', n: this.wave, total: this.total });
      if (mix.brute) S.emit({ t: 'moment', what: 'brute' });
    }
    if (this.state === 'fight') {
      const cap = 10 + 3 * S.players.length;
      if (this.queue.length && this.t <= 0 && alive < cap) {
        const grp = Math.min(this.queue.length, 2 + S.rng.int(0, 2));
        const spot = this.pickSpawn();
        for (let i = 0; i < grp; i++) { const type = this.queue.shift(); const p = [spot[0] + (S.rng.next() - 0.5) * 3, spot[1] + 0.05, spot[2] + (S.rng.next() - 0.5) * 3]; spawnEnemy(S, type, p, { aware: true, wave: this.wave }); }
        this.t = 1.8 + S.rng.next() * 1.4;
      }
      if (!this.queue.length && alive <= 0) {
        this.state = 'rest'; this.t = this.cfg.rest;
        S.emit({ t: 'waveclear', n: this.wave });
        const rw = this.cfg.rewards[this.wave];
        if (rw) this.reward(rw);
      }
    }
  }
  reward(rw) {
    const S = this.sim;
    for (const P of S.players) {
      if (rw.weapon) giveWeapon(S, P, rw.weapon);
      if (rw.power) { P.pw[rw.power].owned = true; P.pw[rw.power].cd = 0; }
    }
    S.emit({ t: 'reward', what: rw.weapon || rw.power || rw.what });
  }
  pickSpawn() {
    const S = this.sim, marks = S.level.marks.filter((m) => m.t === 'spawn');
    let best = null, bs = -1e9;
    for (const m of marks) {
      let s = S.rng.next() * 4;
      for (const P of S.players) {
        if (!P.alive) continue;
        const d = Math.sqrt(dist2xz(m.p, P.body.p)); s += Math.min(d, 26) - (d < 12 ? 30 : 0);
        const fx = -Math.sin(P.body.yaw), fz = -Math.cos(P.body.yaw), dot = ((m.p[0] - P.body.p[0]) * fx + (m.p[2] - P.body.p[2]) * fz) / (d || 1);
        if (dot > 0.5 && d < 25) s -= 6; // prefer spawning outside the player's view
      }
      if (s > bs) { bs = s; best = m; }
    }
    return best.p;
  }
}
