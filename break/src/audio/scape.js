// The sound of being somewhere: footsteps that know the floor, clones and guards you can hear coming, a war far
// away over the roofs, murmuring voices. Listens to the world and changes nothing in it.
const KIND = { metal: 'metal', steel: 'metal', rail: 'metal', container: 'metal', paintm: 'metal', wood: 'wood', crate: 'wood', sterile: 'tile', tile: 'tile', glasswall: 'tile', glass: 'tile', stone: 'tile', marble: 'tile', sand: 'dirt', dirt: 'dirt', grass: 'dirt', carpet: 'soft', cloth: 'soft' };
const BED = { base: ['amb_hall', 0.4], scav: ['amb_street', 0.5], day: ['amb_square', 0.45], raid: ['amb_square', 0.4], night: ['amb_street', 0.5] }, OUT = new Set(['scav', 'day', 'raid', 'night']);
const PITCH = { 'ليلى': 1.25, 'سليم': 0.78, 'نور': 1.32, 'ياسين': 1.0, 'آدم': 0.95, 'أبو ياسين': 0.7 };
export class Soundscape {
  constructor(game) { this.g = game; this.a = game.audio; this.sim = game.sim; this.lv = game.o.level; this.far = 6 + Math.random() * 10; this.w = new Map(); this.t = 0; }
  floor(p) { const o = this.o ||= {}; this.sim.world.floorAt(p[0], p[2], 0.2, p[1] + 0.3, p[1] - 0.6, o); return o.box; }
  kind(p) { const b = this.floor(p), k = KIND[(b?.mat || '').replace(/_in$/, '')]; if (k) return k; return this.g.world.look?.rain && !this.g.inside ? 'wet' : 'stone'; }
  // a step under someone: yours is close and dry, another's comes from where they are
  step(p, me, big = 1) { const k = this.kind(p), id = k === 'stone' ? 'step' : 'step_' + k; this.a.play(id, me ? null : p, { vol: (me ? 0.24 : 0.5) * big, var: 0.15, max: me ? 2 : 6, rev: me ? 0 : 0.3, ref: 2.2, rate: big > 1.3 ? 0.7 : 1 }); }
  voice(who, text = '') { const r = PITCH[who]; if (!r) { this.a.play('sub_blip', null, { vol: 0.35, rev: 0 }); return; } const n = Math.min(7, 2 + Math.floor(text.length / 14)); let t = 0; for (let i = 0; i < n; i++) { setTimeout(() => this.a.play('vox' + (1 + Math.floor(Math.random() * 3)), null, { vol: 0.13, rate: r * (1 - i / n * 0.12), var: 0.09, rev: 0.25, max: 3 }), t); t += 110 + Math.random() * 90; } }
  update(dt) {
    if (!this.a.ready) return; this.t += dt; if (!this.bed) { this.bed = 1; const B = BED[this.lv]; if (B) this.a.amb(...B); }
    const me = this.sim.player(this.g.pid)?.body.p; if (!me) return;
    for (const e of this.sim.enemies) { // steps of whoever is near
      const p = e.body.p, d = Math.abs(p[0] - me[0]) + Math.abs(p[2] - me[2]); if (!e.alive || d > 24 || e.def?.fly) { this.w.delete(e.id); continue; }
      let q = this.w.get(e.id); if (!q) this.w.set(e.id, q = { p: [...p], s: 0 }); const m = Math.hypot(p[0] - q.p[0], p[2] - q.p[2]); q.p[0] = p[0]; q.p[2] = p[2]; if (m > 2) continue; q.s += m; const big = e.type === 'brute' ? 1.8 : 1, L = big > 1 ? 1.5 : 1.25; if (q.s > L) { q.s = 0; if (e.body.onGround !== false) this.step(p, false, big); }
    }
    if (OUT.has(this.lv) && (this.far -= dt) <= 0) { // somewhere across the city
      this.far = 9 + Math.random() * 20; const a = Math.random() * 6.28, p = [me[0] + Math.sin(a) * 70, 8, me[2] + Math.cos(a) * 70]; this.a.play(Math.random() < 0.72 ? 'far_shots' : 'far_boom', p, { vol: 0.8, ref: 22, var: 0.2, max: 2, rev: 1 });
    }
  }
}
