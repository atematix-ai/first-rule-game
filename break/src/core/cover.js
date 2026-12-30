// Taking cover: one key puts your back to the nearest wall or low block. Behind something low you stay down
// and rise only while aiming or shooting; behind something tall you step out past the nearer edge while aiming
// and step back when you let go. The body really moves, so what you can shoot can also see and hit you.
// Part of the movement step: the co-op server and the client's prediction run this same code.
const REACH = 0.85, WALK = 3.1, STEP = 6.5;
export const coverState = () => ({ cov: 0, covX: 0, covZ: 0, covLow: 0, covOut: 0, covD: 0, covS: 0, covT: 0, duckT: 0 });
const wall = (b, world, x, z, nx, nz, y = 0.55, d = REACH) => world.raycast(x, b.p[1] + y, z, -nx, 0, -nz, b.r + d);
export function leaveCover(b) { b.cov = b.covOut = b.covS = b.covT = 0; }

function find(b, world) {
  const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw); let best = null, bs = 1e9;
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a), h = world.raycast(b.p[0], b.p[1] + 0.55, b.p[2], dx, 0, dz, b.r + REACH);
    if (!h || Math.abs(h.ny) > 0.3 || !h.box || h.box.ramp) continue; const nl = Math.hypot(h.nx, h.nz) || 1, nx = h.nx / nl, nz = h.nz / nl, face = -(nx * dx + nz * dz); if (face < 0.6) continue;
    const s = h.t - 0.35 * Math.max(0, fx * dx + fz * dz); if (s < bs) { bs = s; best = [nx, nz]; }
  }
  return best;
}
// true when the cover moved the body this tick (the usual run and friction are skipped)
export function stepCover(b, inp, world, dt, ev, who, wx, wz) {
  const pr = inp._p;
  if (!b.cov) {
    if (!pr.cover || !b.onGround || b.sliding || b.mantle) return false; const n = find(b, world); if (!n) { ev.push({ t: 'nocover', who }); return false; }
    b.cov = 1; [b.covX, b.covZ] = n; b.covOut = b.covS = b.covT = 0; ev.push({ t: 'cover', who, on: 1 });
  } else if (pr.cover || pr.jump || pr.dash || !b.onGround) { leaveCover(b); ev.push({ t: 'cover', who, on: 0 }); return false; }
  const nx = b.covX, nz = b.covZ, tx = nz, tz = -nx, aim = !!(inp.alt || inp.fire); // t = along the wall
  if (!b.covOut) {
    const h = wall(b, world, b.p[0], b.p[2], nx, nz); if (!h) { leaveCover(b); ev.push({ t: 'cover', who, on: 0 }); return false; }
    b.covLow = wall(b, world, b.p[0], b.p[2], nx, nz, 1.5, REACH + 0.3) ? 0 : 1;
    if (!aim && wx * nx + wz * nz > 0.6) b.covT += dt; else b.covT = 0; if (b.covT > 0.22) { leaveCover(b); ev.push({ t: 'cover', who, on: 0 }); return false; }
    if (aim && !b.covLow) { // which edge is nearer, the side the eyes are turned to first
      const rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw), pref = rx * tx + rz * tz >= 0 ? 1 : -1; let bd = 9, bs = 0;
      for (const s of [pref, -pref]) for (let d = 0.2; d <= 1.3; d += 0.1) {
        const x = b.p[0] + tx * s * d, z = b.p[2] + tz * s * d; if (wall(b, world, x, z, nx, nz)) continue;
        const D = d + b.r + 0.12; if (!world.raycast(b.p[0], b.p[1] + 0.9, b.p[2], tx * s, 0, tz * s, D + b.r) && D + (s === pref ? 0 : 0.35) < bd) { bd = D + (s === pref ? 0 : 0.35); bs = s; b.covD = D; } break;
      }
      if (bs) { b.covOut = bs; b.covS = 0; }
    }
    // stay against the wall, slide along it, stop at its ends
    let along = wx * tx + wz * tz, v = along * WALK * (aim ? 0.6 : 1); if (Math.abs(v) > 0.05) { const s = Math.sign(v), d = b.r * 0.5 + 0.05; if (!wall(b, world, b.p[0] + tx * s * d, b.p[2] + tz * s * d, nx, nz)) v = 0; }
    const gap = Math.max(-2.5, Math.min(2.5, (h.t - b.r - 0.05) * 9)); if (!b.covOut) { b.v[0] = tx * v - nx * gap; b.v[2] = tz * v - nz * gap; return true; }
  }
  const s = b.covOut, left = aim ? b.covD - b.covS : -b.covS; let go = Math.sign(left) * Math.min(STEP, Math.abs(left) / dt); if (Math.abs(left) < 1e-3) go = 0;
  b.covS += go * dt; b.v[0] = tx * s * go; b.v[2] = tz * s * go; if (!aim && b.covS <= 1e-3) { b.covOut = 0; b.covS = 0; } return true;
}
