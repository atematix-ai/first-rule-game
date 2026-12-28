// Upgrade effects that need their own per-tick logic (the rest are one-line hooks where they act:
// djump/dash3 in sim.addPlayer, slideshot in weapons, kickboom in doKick, reloadkill/cdkill/headdash/
// overkill in sim.onKill, vamp in pickups, longrule/combo/double in powers).
import { ignite } from './enemies.js';
import { dist2xz } from './combat.js';

export function stepUps(sim, P, inp, dt) {
  const b = P.body, U = P.ups, pr = inp._p || {};
  // ground slam: slide in the air -> dive, and the landing throws everyone round you into the air
  if (U.has('slam')) {
    if (!P.slamming && !b.onGround && pr.crouch && b.airTime > 0.12) { P.slamming = true; b.v[0] *= 0.3; b.v[2] *= 0.3; b.v[1] = -30; sim.emit({ t: 'slamdive', who: P.id }); }
    if (P.slamming && b.onGround) {
      P.slamming = false;
      sim.explode([b.p[0], b.p[1] + 0.3, b.p[2]], 5, 55, P.id, 'groundslam', 14);
      for (const e of sim.enemies) if (e.alive && dist2xz(e.body.p, b.p) < 36 && Math.abs(e.body.p[1] - b.p[1]) < 2) { e.body.v[1] = 9; e.body.onGround = false; e.state = 'air'; }
      sim.emit({ t: 'groundslam', who: P.id, p: [...b.p] });
    }
  }
  // wall jump: jump in the air next to a wall (after any air jumps are spent)
  if (U.has('walljump')) {
    P.wallT = Math.max(0, (P.wallT || 0) - dt);
    if (b.jumpBuf > 0 && !b.onGround && P.wallT <= 0 && b.airTime > 0.08) {
      let best = null;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
        const h = sim.world.raycast(b.p[0], b.p[1] + 1.0, b.p[2], dx, 0, dz, 0.85);
        if (h && Math.abs(h.ny) < 0.3 && (!best || h.t < best.t)) best = h;
      }
      if (best) {
        b.v[0] = best.nx * 8 + b.v[0] * 0.3; b.v[2] = best.nz * 8 + b.v[2] * 0.3; b.v[1] = 9.5;
        b.jumpBuf = 0; P.wallT = 0.3; b.dash = Math.max(b.dash, 1);
        sim.emit({ t: 'walljump', who: P.id, p: [best.x, best.y, best.z] });
      }
    }
  }
  // the Guard's aura: while sliding or dashing, clones standing next to you catch fire
  if (U.has('aura') && (b.sliding || b.dashT > 0) && sim.tick % 4 === 0) {
    for (const e of sim.enemies) if (e.alive && !e.boss && e.st.burn <= 0 && dist2xz(e.body.p, b.p) < 3.4 * 3.4 && Math.abs(e.body.p[1] - b.p[1]) < 2) {
      if (Math.hypot(e.body.v[0], e.body.v[2]) < 2.5) ignite(sim, e, P.id); else e.st.heat = Math.min(1, e.st.heat + 0.25);
    }
  }
}
