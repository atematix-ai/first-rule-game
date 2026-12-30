// First-person movement controller: run, slide, jump (coyote + buffer), double jump (upgrade),
// dash, ledge mantle, crouch-walk, cover (cover.js). Pure logic. Emits events into sim.ev for camera/audio.
import { coverState, stepCover } from './cover.js';
export function makeMover(M) {
  return {
    p: [0, 0, 0], v: [0, 0, 0], r: M.radius, h: M.height, stepH: M.stepH, onGround: false,
    yaw: 0, pitch: 0, coyote: 0, jumpBuf: 0, sliding: false, slideT: 0, slideCd: 0,
    dashT: 0, dash: M.dashCharges, dashRech: 0, mantle: null, eye: M.eye, airJumps: 0, maxAirJumps: 0,
    stepDist: 0, held: {}, lastGroundY: 0, airTime: 0, speed: 0, ...coverState(),
  };
}

const fwd = (yaw) => [-Math.sin(yaw), -Math.cos(yaw)];
const right = (yaw) => [Math.cos(yaw), -Math.sin(yaw)];

export function stepMover(b, inp, M, world, dt, ev, who) {
  const pressed = (k) => inp._p[k];
  b.yaw = inp.yaw ?? b.yaw; b.pitch = inp.pitch ?? b.pitch;
  if (pressed('jump')) b.jumpBuf = M.jumpBuffer; else b.jumpBuf = Math.max(0, b.jumpBuf - dt);
  const [fx, fz] = fwd(b.yaw), [rx, rz] = right(b.yaw);
  let wx = fx * (inp.mz || 0) + rx * (inp.mx || 0), wz = fz * (inp.mz || 0) + rz * (inp.mx || 0);
  const wl = Math.hypot(wx, wz); if (wl > 1) { wx /= wl; wz /= wl; }

  // ---- mantle in progress
  if (b.mantle) {
    const m = b.mantle; m.t += dt / M.mantleTime; const t = Math.min(1, m.t);
    const e = t * t * (3 - 2 * t);
    b.p[0] = m.a[0] + (m.b[0] - m.a[0]) * e; b.p[2] = m.a[2] + (m.b[2] - m.a[2]) * e;
    b.p[1] = m.a[1] + (m.b[1] - m.a[1]) * Math.min(1, e * 1.6);
    if (t >= 1) { b.mantle = null; b.v[0] = fx * 5; b.v[2] = fz * 5; b.v[1] = 0; b.onGround = true; }
    return;
  }

  // ---- timers
  b.slideCd = Math.max(0, b.slideCd - dt);
  if (b.dash < M.dashCharges) { b.dashRech += dt; if (b.dashRech >= M.dashRecharge) { b.dash++; b.dashRech = 0; } }
  b.coyote = b.onGround ? M.coyote : Math.max(0, b.coyote - dt);
  if (b.onGround) { b.airJumps = b.maxAirJumps; b.airTime = 0; } else b.airTime += dt;

  const hs = Math.hypot(b.v[0], b.v[2]);
  // ---- dash
  if (pressed('dash') && b.dash > 0) {
    let dx = wx, dz = wz; if (wl < 0.1) { dx = fx; dz = fz; }
    const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
    b.v[0] = dx * M.dashSpeed; b.v[2] = dz * M.dashSpeed; b.v[1] = Math.max(b.v[1], 0.5);
    b.dashT = M.dashTime; b.dash--; b.dashRech = 0; ev.push({ t: 'dash', who, dir: [dx, dz] });
    if (b.sliding) endSlide(b, M);
  }
  // ---- slide start
  if (pressed('crouch') && !b.sliding && b.slideCd <= 0 && hs > 4 && (b.onGround || b.airTime < 0.05)) startSlide(b, M, ev, who);
  if (b.sliding) {
    b.slideT += dt;
    if (!inp.crouch || (b.slideT > M.slideTime && hs < M.slideMin) || hs < 2.5) endSlide(b, M);
  }
  // ---- cover, and walking low while the crouch key is held
  const cov = b.cov || pressed('cover') ? stepCover(b, inp, world, dt, ev, who, wx, wz) : false, up = inp.alt || inp.fire;
  b.duckT = inp.crouch && !b.sliding && b.onGround && (b.duckT > 0 || pressed('crouch') && hs < 4.4) && !cov ? b.duckT + dt : 0;
  const duck = cov ? b.covLow && !up && !b.covOut : b.duckT > 0.2;
  b.wantH = b.sliding ? M.slideHeight : duck ? M.duckHeight : M.height;
  // ---- accelerate
  if (b.dashT > 0) {
    b.dashT -= dt; b.v[1] -= M.gravity * 0.25 * dt;
    if (b.dashT <= 0) { const k = M.runSpeed * 1.25 / Math.max(1, Math.hypot(b.v[0], b.v[2])); if (k < 1) { b.v[0] *= k; b.v[2] *= k; } }
  } else if (cov) { /* the wall leads */ } else if (b.onGround) {
    const fr = b.sliding ? M.slideFriction : M.friction;
    // friction
    const sp = Math.hypot(b.v[0], b.v[2]);
    if (sp > 0) { const drop = sp * fr * dt; const ns = Math.max(0, sp - drop) / sp; b.v[0] *= ns; b.v[2] *= ns; }
    if (!b.sliding) accel(b, wx, wz, duck ? M.duckSpeed : b.ads > 0 ? M.runSpeed * (1 - 0.35 * b.ads) : M.runSpeed, M.groundAccel, dt);
    else accel(b, wx, wz, 2, 8, dt); // a little steering while sliding
  } else {
    accel(b, wx, wz, M.airSpeed, M.airAccel, dt);
    b.v[1] -= M.gravity * dt;
  }
  // ---- jump
  if (b.jumpBuf > 0 && (b.coyote > 0 || b.onGround)) {
    b.v[1] = M.jumpVel; b.jumpBuf = 0; b.coyote = 0; b.onGround = false;
    if (b.sliding) { b.v[0] *= 1.08; b.v[2] *= 1.08; endSlide(b, M); ev.push({ t: 'slidejump', who }); }
    ev.push({ t: 'jump', who });
  } else if (b.jumpBuf > 0 && !b.onGround && b.airJumps > 0 && !tryMantle(b, M, world, ev, who, fx, fz)) {
    b.v[1] = M.doubleJumpVel; b.jumpBuf = 0; b.airJumps--;
    if (wl > 0.1) { const s = Math.max(M.runSpeed, Math.hypot(b.v[0], b.v[2])); b.v[0] = wx * s; b.v[2] = wz * s; }
    ev.push({ t: 'djump', who });
  }
  // ---- height change (stand up blocked by ceiling)
  if (b.h !== b.wantH) {
    if (b.wantH > b.h && !world.headClear(b.p[0], b.p[2], b.r, b.p[1], b.wantH, world.query(b.p[0] - 1, b.p[2] - 1, b.p[0] + 1, b.p[2] + 1, []))) { /* stay low */ }
    else b.h = b.wantH;
  }
  const wasGround = b.onGround, vy = b.v[1];
  world.move(b, dt);
  if (b.landed && b.landed > 2) {
    ev.push({ t: 'land', who, v: b.landed });
    if (inp.crouch && !b.sliding && Math.hypot(b.v[0], b.v[2]) > 4) startSlide(b, M, ev, who);
  }
  // ---- mantle: moving into a wall while airborne (or pressing jump at a wall)
  if (!b.onGround && b.hitWall && (inp.mz > 0.3 || inp.jump) && vy < 4 && b.airTime > 0.05) tryMantle(b, M, world, ev, who, fx, fz);
  else if (b.onGround && b.hitWall && pressed('jump')) tryMantle(b, M, world, ev, who, fx, fz);
  // ---- footsteps
  b.speed = Math.hypot(b.v[0], b.v[2]);
  if (b.onGround && !b.sliding) { b.stepDist += b.speed * dt; if (b.stepDist > 2.3) { b.stepDist = 0; ev.push({ t: 'step', who, p: [...b.p] }); } }
  b.eye += ((b.sliding ? M.slideEye : duck || b.h < M.height && b.duckT > 0 ? M.duckEye : M.eye) - b.eye) * Math.min(1, dt * 14);
  if (b.sliding && wasGround && !b.onGround) endSlide(b, M);
}

function accel(b, wx, wz, maxS, acc, dt) {
  const wl = Math.hypot(wx, wz); if (wl < 1e-3) return;
  const dx = wx / wl, dz = wz / wl, target = maxS * wl;
  const cur = b.v[0] * dx + b.v[2] * dz, add = target - cur; if (add <= 0) return;
  const a = Math.min(add, acc * dt * maxS / 8.6);
  b.v[0] += dx * a; b.v[2] += dz * a;
}
function startSlide(b, M, ev, who) {
  b.sliding = true; b.slideT = 0;
  const sp = Math.hypot(b.v[0], b.v[2]) || 1, ns = Math.min(sp + M.slideBoost, 15);
  b.v[0] *= ns / sp; b.v[2] *= ns / sp; ev.push({ t: 'slide', who });
}
function endSlide(b, M) { b.sliding = false; b.slideCd = M.slideCooldown; }
function tryMantle(b, M, world, ev, who, fx, fz) {
  const qx = b.p[0] + fx * (b.r + M.mantleReach * 0.6), qz = b.p[2] + fz * (b.r + M.mantleReach * 0.6);
  const top = world.floorAt(qx, qz, b.r * 0.6, b.p[1] + M.mantleMaxUp, b.p[1] + 0.4);
  if (top == null) return false;
  const list = world.query(qx - 1, qz - 1, qx + 1, qz + 1, []);
  if (!world.headClear(qx, qz, b.r * 0.9, top, M.height * 0.95, list)) return false;
  // path above the player must be clear too
  if (!world.headClear(b.p[0], b.p[2], b.r * 0.9, b.p[1] + 0.2, (top - b.p[1]) + 1.0, list)) return false;
  b.mantle = { a: [...b.p], b: [qx, top, qz], t: 0 }; b.v[0] = b.v[1] = b.v[2] = 0; b.sliding = false;
  ev.push({ t: 'mantle', who, up: top - b.p[1] });
  return true;
}
const KEYS = ['jump', 'crouch', 'dash', 'fire', 'alt', 'melee', 'reload', 'use', 'heal', 'p1', 'p2', 'p3', 'p4', 'swap', 'next', 'prev', 'mode', 'cover', 'ammo'];
// Call once per tick before any system reads inp._p (pressed this tick), then saveHeld after.
export function computeEdges(b, inp) { const p = inp._p || (inp._p = {}); for (const k of KEYS) p[k] = !!inp[k] && !b.held[k]; return p; }
export function saveHeld(b, inp) { for (const k of KEYS) b.held[k] = !!inp[k]; }
