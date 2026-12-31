// The Guardians: living people the Rule Engine drives through a chip. Unlike the clones they fight like a trained
// squad: hide behind real cover, lean out in turns while the others keep heads down, send one round the side,
// call to each other, fall back when hurt, and are patched up by their medic. Knocked out, they fall asleep.
import { steerTo, faceTo, enemyShot } from './enemies.js';
import { dist2xz } from './combat.js';

const CROUCH = 1.15;
export const bark = (sim, e, k) => { const S = (sim.barkT ||= {}); if (sim.time - (S[k] ?? -9) < 4 || sim.time - (S.any ?? -9) < 1.4) return; S[k] = S.any = sim.time; sim.emit({ t: 'bark', e: e.id, k, p: [...e.body.p] }); };
const mates = (sim, e) => sim.enemies.filter((o) => o.alive && o.def.human && o !== e && dist2xz(o.body.p, e.body.p) < 900);
const burning = (sim, p) => sim.zones.some((z) => (z.kind === 'fire' || z.kind === 'burn') && dist2xz(z.p, p) < (z.r + 0.8) ** 2);
// a place where a crouching body cannot be seen but a standing one (or one step to the side) can shoot
function cover(sim, e, T, back = false) {
  const tp = T.body.p, b = e.body, eye = [tp[0], tp[1] + (T.body.eye || 1.5), tp[2]], see = (x, y, z) => sim.world.los(x, y, z, eye[0], eye[1], eye[2]); let best = null, bs = -1e9, c0 = b.p, rad = 10;
  if (back) { const dx = b.p[0] - tp[0], dz = b.p[2] - tp[2], l = Math.hypot(dx, dz) || 1; c0 = [b.p[0] + dx / l * 10, b.p[1], b.p[2] + dz / l * 10]; }
  else if (e.role === 'flank') { const a = Math.atan2(b.p[0] - tp[0], b.p[2] - tp[2]) + 1.1 * (e.flankSide || 1); c0 = [tp[0] + Math.sin(a) * 12, tp[1], tp[2] + Math.cos(a) * 12]; rad = 7; }
  for (let i = 0; i < 12; i++) {
    const c = sim.nav?.randomNear(c0, rad, sim.rng, 3); if (!c) continue; const d = Math.sqrt(dist2xz(c, tp)); let s = -Math.abs(d - (back ? 24 : 15)) * 0.6 - Math.sqrt(dist2xz(c, b.p)) * 0.25, side = 0;
    if (d < 6) s -= 12; if (burning(sim, c)) s -= 30;
    if (!see(c[0], c[1] + 0.95, c[2])) {
      s += 9; if (see(c[0], c[1] + 1.6, c[2])) s += 6;
      else { const nx = -(tp[2] - c[2]) / d, nz = (tp[0] - c[0]) / d; for (const k of [1, -1]) if (see(c[0] + nx * k * 1.1, c[1] + 1.6, c[2] + nz * k * 1.1)) { side = k; s += 5; break; } }
    } else if (back) s -= 8;
    for (const o of sim.enemies) if (o !== e && o.alive && o.cov && dist2xz(o.cov.p, c) < 6) s -= 6;
    if (s > bs) { bs = s; best = { p: c, side }; }
  }
  return best || { p: [...b.p], side: 0 };
}
const height = (e, h) => { e.body.h = h; };
// hide, lean out when it is this one's turn, shoot, hide again
function fight(sim, e, T, d, los, dt, shoot, turns = 1) {
  const tp = T.body.p, b = e.body; e.covT = (e.covT || 0) - dt; e.gt = (e.gt || 0) - dt;
  if (!e.cov || burning(sim, b.p) || (e.covT <= 0 && e.gph !== 'peek') || (d < 5 && e.covT < 6)) { e.cov = cover(sim, e, T, e.hurtBack); e.covT = 7 + sim.rng.next() * 5; e.gph = 'move'; if (e.role === 'flank') bark(sim, e, 'flank'); }
  const C = e.cov;
  if (e.gph === 'move') {
    height(e, 1.8); steerTo(sim, e, C.p, e.hurtBack ? 1.15 : 1, false); faceTo(e, los ? tp : e.path?.[e.pi] || C.p, dt, 7);
    if (los && d < e.def.range * 0.7) shoot(0.5); // on the move: wild shots, to keep heads down
    if (dist2xz(C.p, b.p) < 1) { e.gph = 'hide'; e.gt = 0.4 + sim.rng.next() * 0.9; } else if (e.covT < 1) { e.cov = null; }
    return;
  }
  if (e.gph === 'hide') {
    height(e, CROUCH); steerTo(sim, e, C.p, 0.6, false); faceTo(e, tp, dt, 6);
    if (e.gt <= 0) { const up = mates(sim, e).filter((o) => o.gph === 'peek').length; if (up < turns + (mates(sim, e).length > 3 ? 1 : 0)) { e.gph = 'peek'; e.gt = 1.5 + sim.rng.next() * 1.1; e.vol = 0; if (e.seeT > 5) { e.cov = null; bark(sim, e, 'push'); } else bark(sim, e, 'cover'); } else e.gt = 0.25; }
    return;
  }
  height(e, 1.8); const nx = -(tp[2] - C.p[2]) / (d || 1), nz = (tp[0] - C.p[0]) / (d || 1); steerTo(sim, e, C.side ? [C.p[0] + nx * C.side * 1.1, C.p[1], C.p[2] + nz * C.side * 1.1] : C.p, 0.8, false); faceTo(e, tp, dt, 9);
  if (los && d < e.def.range && e.gt < 1.7) shoot(1); if (e.gt <= 0) { e.gph = 'hide'; e.gt = 0.7 + sim.rng.next() * 1.1; }
}
function volley(sim, e, T, dt, acc) { // short aimed bursts
  if (e.burst > 0) { e.burstT -= dt; if (e.burstT <= 0) { enemyShot(sim, e, T, { accMult: acc, speed: 80 }); e.burst--; e.burstT = e.def.burstGap; } return; }
  if (e.atkT <= 0) { e.burst = e.def.burst; e.burstT = 0; e.atkT = e.def.rate * (0.8 + sim.rng.next() * 0.4) / sim.mods.aggro; }
}
function falter(sim, e) { if (e.last) e.hurtBack = false; else if (!e.hurtBack && e.hp < e.maxHp * 0.4) { e.hurtBack = true; e.cov = null; bark(sim, e, 'hurt'); } else if (e.hurtBack && e.hp > e.maxHp * 0.75) e.hurtBack = false; }
export const GUARDS = {
  guard(sim, e, T, d, los, dt) { falter(sim, e); fight(sim, e, T, d, los, dt, (acc) => volley(sim, e, T, dt, acc)); },
  // the breacher: heavy vest, shotgun. Walks in while the rifles cover him, then hides to reload
  warden(sim, e, T, d, los, dt) {
    const tp = T.body.p; e.shells ??= 4;
    if (e.shells <= 0) { e.relT = (e.relT || 2.8) - dt; if (e.relT <= 0) { e.shells = 4; e.relT = 0; e.cov = null; height(e, 1.8 * e.scale); return; } if (e.relT > 2.7) bark(sim, e, 'reload'); if (!e.cov) e.cov = cover(sim, e, T, true); steerTo(sim, e, e.cov.p, 1, false); if (dist2xz(e.cov.p, e.body.p) < 1) height(e, CROUCH); faceTo(e, tp, dt, 5); return; }
    height(e, 1.8 * e.scale); faceTo(e, los ? tp : e.path?.[e.pi] || tp, dt, 5);
    if (e.tele > 0) { e.tele -= dt; e.want = [e.want[0] * 0.8, e.want[1] * 0.8]; if (e.tele <= 0) { for (let i = -2; i <= 2; i++) enemyShot(sim, e, T, { yawOff: i * 0.055, speed: 70 }); e.shells--; e.atkT = e.def.rate / sim.mods.aggro; } return; }
    if (los && d < e.def.range && e.atkT <= 0) { e.tele = 0.45; sim.emit({ t: 'windup', e: e.id, kind: 'shotgun' }); return; }
    if (d > 6.5 || !los) steerTo(sim, e, tp, 1, false); else { e.zig += dt * 1.6; const s = Math.sin(e.zig) * 2.4; e.want = [Math.cos(e.yaw) * s, -Math.sin(e.yaw) * s]; }
  },
  // the medic: stays behind whoever is hurt and patches them up; a pistol for himself
  medic(sim, e, T, d, los, dt) {
    let pat = null, w = 0.85; for (const o of mates(sim, e)) if (o.hp / o.maxHp < w) { w = o.hp / o.maxHp; pat = o; }
    if (pat && d > 6) { const q = pat.body.p, near = dist2xz(q, e.body.p) < 5; if (near) { height(e, CROUCH); e.want = [0, 0]; pat.hp = Math.min(pat.maxHp, pat.hp + e.def.heal * dt); if (sim.tick % 30 === 0) sim.emit({ t: 'mend', e: pat.id, p: [...q] }); bark(sim, e, 'mend'); } else { height(e, 1.8); steerTo(sim, e, q, 1.1, false); } faceTo(e, q, dt, 6); return; }
    fight(sim, e, T, d, los, dt, (acc) => volley(sim, e, T, dt, acc), 2);
  },
};
