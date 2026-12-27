// Enemies ("clones"): physics body + per-type AI. The squad director assigns roles each second.
import { damagePlayer, alertEnemy, nearestPlayer, damageEnemy, dist2, dist2xz } from './combat.js';

let EID = 1;
export function spawnEnemy(sim, type, p, o = {}) {
  const def = sim.D.enemies.list.find((x) => x.id === type); if (!def) throw new Error('enemy ' + type);
  const s = def.scale || 1, hpMult = sim.mods.enemyHp;
  const e = {
    id: EID++, type, def, scale: s, hp: def.hp * hpMult, maxHp: def.hp * hpMult, alive: true, aware: !!o.aware, spawnT: o.instant ? 0 : 0.75,
    body: { p: [...p], v: [0, 0, 0], r: 0.34 * s * (type === 'brute' ? 1.2 : 1), h: def.fly ? 0.6 : 1.8 * s, onGround: false, stepH: 0.55, held: {} },
    yaw: o.yaw ?? sim.rng.next() * 6.28, want: [0, 0], goal: null, path: null, pi: 0, pathT: 0, thinkT: sim.rng.next() * 0.2,
    state: 'hunt', role: null, slot: -1, atkT: 1 + sim.rng.next(), burst: 0, burstT: 0, tele: 0, stagger: 0, flash: 0, airT: 0, spin: 0,
    st: { burn: 0, heat: 0, silence: 0, float: 0, mirror: 0, panic: 0 }, still: 0, lean: [0, 0], home: [...p], target: null,
    shieldHp: def.shieldHp || 0, hitT: 9, zig: sim.rng.next() * 6, strafe: sim.rng.sign(), leapT: 1, anim: 'idle', alertT: 0, fly: !!def.fly,
    flyH: def.fly ? 2.5 + sim.rng.next() * 2.5 : 0, wave: o.wave ?? 0,
  };
  if (e.aware) e.target = nearestPlayer(sim, p)?.id;
  sim.enemies.push(e);
  sim.emit({ t: 'spawn', e: e.id, type, p: [...p], scale: s });
  return e;
}

const fwd = (yaw) => [-Math.sin(yaw), -Math.cos(yaw)];
const yawTo = (a, b) => Math.atan2(-(b[0] - a[0]), -(b[2] - a[2]));
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

export function stepEnemies(sim, dt) {
  const D = sim.D;
  for (const e of sim.enemies) {
    if (!e.alive) { e.deadT += dt; continue; }
    e.flash = Math.max(0, e.flash - dt); e.hitT += dt; e.kickT = Math.max(0, (e.kickT || 0) - dt);
    if (e.spawnT > 0) { e.spawnT -= dt; continue; }
    if (e.boss) continue;
    statusTick(sim, e, dt);
    if (!e.alive) continue;
    if (e.st.float > 0) { floatTick(sim, e, dt); continue; }
    if (e.state === 'air') { airTick(sim, e, dt); continue; }
    if (e.pinned) continue;
    if (e.frozen) { e.want = [0, 0]; moveBody(sim, e, dt); continue; }
    if (e.stagger > 0) { e.stagger -= dt; e.want = [0, 0]; }
    else think(sim, e, dt);
    moveBody(sim, e, dt);
  }
  // remove long-dead
  if (sim.tick % 60 === 0) sim.enemies = sim.enemies.filter((e) => e.alive || e.deadT < 3);
}

function statusTick(sim, e, dt) {
  const st = e.st;
  for (const k of ['silence', 'mirror', 'panic']) if (st[k] > 0) st[k] -= dt;
  if (st.burn > 0) {
    st.burn -= dt;
    const B = sim.P_burn;
    e.burnAcc = (e.burnAcc || 0) + B.burnDps * dt * (st.silence > 0 ? 1.3 : 1);
    if (e.burnAcc >= 8) { damageEnemy(sim, e, e.burnAcc, { by: e.burnBy, how: 'burn', p: [e.body.p[0], e.body.p[1] + 1, e.body.p[2]] }); e.burnAcc = 0; }
    if (!e.alive) return;
    st.panic = Math.max(st.panic, 0.3);
    // spread
    if (sim.tick % 15 === 0) {
      const R = B.spread * (st.silence > 0 ? sim.combo('pyre').spreadMult : 1);
      for (const o of sim.enemies) if (o !== e && o.alive && o.st.burn <= 0 && dist2(o.body.p, e.body.p) < R * R && sim.rng.chance(st.silence > 0 ? 0.9 : 0.35)) ignite(sim, o, e.burnBy);
    }
  }
}
export function ignite(sim, e, by) {
  if (!e.alive || e.def.id === 'pylon') return;
  const fresh = e.st.burn <= 0;
  e.st.burn = sim.P_burn.burnTime; e.burnBy = by; e.st.heat = 0;
  if (fresh) sim.emit({ t: 'ignite', e: e.id, p: [...e.body.p] });
  sim.checkCombos?.(e, 'burn', by);
}

function floatTick(sim, e, dt) {
  const b = e.body; e.st.float -= dt;
  const target = e.floatY ?? (b.p[1] + 4);
  b.v[1] += ((target - b.p[1]) * 3 - b.v[1] * 2) * dt * 3;
  b.v[0] *= 1 - dt * 1.5; b.v[2] *= 1 - dt * 1.5;
  e.spin = (e.spin || 0.6); e.airRot = (e.airRot || 0) + e.spin * dt;
  sim.world.move(b, dt);
  if (e.st.float <= 0) { e.state = 'air'; e.airT = 0; b.v[1] = -14; e.slamFall = true; }
}

function airTick(sim, e, dt) {
  const b = e.body; e.airT += dt;
  b.v[1] -= 23 * dt;
  const sp = Math.hypot(b.v[0], b.v[2]);
  const before = [...b.p];
  sim.world.move(b, dt);
  e.airRot = (e.airRot || 0) + e.spin * dt;
  // bowling: flying enemy hits others
  if (sp > 7) for (const o of sim.enemies) {
    if (o === e || !o.alive || o.spawnT > 0 || o.state === 'air') continue;
    if (dist2(o.body.p, b.p) < (o.body.r + b.r + 0.3) ** 2 && Math.abs(o.body.p[1] - b.p[1]) < 1.5) {
      const dl = Math.max(0.1, sp);
      damageEnemy(sim, o, 25 + sp * 3, { by: e.kickedBy || e.lastHitBy, dir: [b.v[0] / dl, 0, b.v[2] / dl], knock: sp * 0.7, up: 3, how: 'bowl' });
      damageEnemy(sim, e, 15, { by: e.kickedBy || e.lastHitBy, how: 'bowl' });
      b.v[0] *= 0.5; b.v[2] *= 0.5; sim.emit({ t: 'bowl', p: [...o.body.p] });
      if (!e.alive) return;
    }
  }
  if (b.hitWall && sp > 8.5) {
    const dmg = (sp - 7) * 9;
    sim.emit({ t: 'slam', e: e.id, p: [...b.p], n: [b.hitWall[0], 0, b.hitWall[1]], sp });
    damageEnemy(sim, e, dmg, { by: e.kickedBy || e.lastHitBy, how: 'slam' });
    b.v[0] *= -0.2; b.v[2] *= -0.2;
    if (!e.alive) return;
  }
  if (b.onGround) {
    if (e.slamFall) {
      e.slamFall = false; sim.emit({ t: 'thud', p: [...b.p], big: true });
      if (e.meteor) { const c = sim.combo('meteor'); e.meteor = false; sim.explode([b.p[0], b.p[1] + 0.5, b.p[2]], c.radius, c.dmg, e.floatBy, 'meteor', 12, 4); }
      if (e.vacuum) { const c = sim.combo('vacuum'), z = sim.vac?.[e.vacuum] || 1; e.vacuum = 0; sim.explode([b.p[0], b.p[1] + 0.5, b.p[2]], c.radius, c.dmgPer * Math.min(6, z), e.floatBy, 'vacuum', 16); }
      if (e.alive) damageEnemy(sim, e, sim.P_float.slam, { by: e.floatBy, how: 'fall' }); if (!e.alive) return;
    }
    b.v[0] *= 0.85; b.v[2] *= 0.85;
    if (sp < 2.5) { e.state = 'getup'; e.stagger = 0.45; e.airRot = 0; e.state = 'hunt'; sim.emit({ t: 'thud', p: [...b.p] }); }
  }
  if (b.fellOut) { e.hp = 0; damageEnemy(sim, e, 999, { how: 'fall' }); }
}

// ---------------------------------------------------------------- AI
function think(sim, e, dt) {
  const def = e.def;
  e.thinkT -= dt; e.atkT -= dt; e.leapT -= dt; e.alertT += dt;
  // perception
  if (!e.aware) {
    if (e.thinkT <= 0) {
      e.thinkT = 0.2;
      const P = nearestPlayer(sim, e.body.p);
      if (P) {
        const d2 = dist2(P.body.p, e.body.p), f = fwd(e.yaw), dl = Math.sqrt(d2);
        const facing = ((P.body.p[0] - e.body.p[0]) * f[0] + (P.body.p[2] - e.body.p[2]) * f[1]) / (dl || 1);
        const range = 45 * (P.char?.passive?.silentRadius && P.body.speed < 4 ? 0.7 : 1);
        if (dl < range && (facing > 0.2 || dl < 7) && sim.world.los(e.body.p[0], e.body.p[1] + 1.6, e.body.p[2], P.body.p[0], P.body.p[1] + 1.5, P.body.p[2])) alertEnemy(sim, e, P.id);
      }
      // idle wander
      if (!e.goal || dist2xz(e.goal, e.body.p) < 1) e.goal = sim.nav?.randomNear(e.home, 5, sim.rng) || e.home;
    }
    steerTo(sim, e, e.goal, 0.35);
    return;
  }
  if (e.alertT < 0) { e.want = [0, 0]; return; } // reaction delay
  let T = sim.player(e.target);
  if (!T || !T.alive || T.down) {
    T = nearestPlayer(sim, e.body.p); e.target = T?.id;
    if (!T) { // nobody to hunt (all players dead/respawning): keep pacing, never stand still
      if (!e.goal || dist2xz(e.goal, e.body.p) < 1.5) e.goal = sim.nav?.randomNear(e.body.p, 7, sim.rng) || e.home;
      steerTo(sim, e, e.goal, 0.5); return;
    }
  }
  const tp = T.body.p, d = Math.sqrt(dist2(tp, e.body.p));
  const losT = e.losT = (sim.tick + e.id) % 6 === 0 ? sim.world.los(e.body.p[0], e.body.p[1] + e.body.h * 0.9, e.body.p[2], tp[0], tp[1] + 1.5, tp[2]) : e.losT;
  e.seeT = losT ? 0 : (e.seeT || 0) + dt;
  const panic = e.st.panic > 0 && def.id !== 'brute';
  if (panic) { // run away from the fire / keep moving
    if (!e.panicGoal || dist2xz(e.panicGoal, e.body.p) < 2 || e.thinkT <= 0) { e.panicGoal = sim.nav?.randomNear(e.body.p, 8, sim.rng) || e.home; e.thinkT = 0.8; }
    steerTo(sim, e, e.panicGoal, 1.05); faceTo(e, tp, dt, 4);
    if (def.attack === 'burst' && losT) tryBurst(sim, e, T, dt, sim.P_burn.panicAcc);
    return;
  }
  BEH[def.id]?.(sim, e, T, d, losT, dt);
}

function faceTo(e, p, dt, rate = 8) { const y = yawTo(e.body.p, p); e.yaw += angDiff(e.yaw, y) * Math.min(1, dt * rate); }
// steer toward a world point using nav path when needed. speedK scales def.speed.
function steerTo(sim, e, goal, speedK = 1, faceMove = true) {
  if (!goal) { e.want = [0, 0]; return; }
  const b = e.body, sp = e.def.speed * speedK * (e.buff > 0 ? 1.3 : 1);
  let tx = goal[0], tz = goal[2];
  const direct = Math.abs(goal[1] - b.p[1]) < 0.6 && dist2xz(goal, b.p) < 64;
  if (!direct && sim.nav && !e.def.fly) {
    e.pathT -= 1 / 60;
    if (!e.path || e.pathT <= 0 || (e.pathGoal && dist2xz(e.pathGoal, goal) > 4)) {
      e.path = sim.nav.path(b.p, goal, { jumpUp: e.def.id === 'runner' ? 1.3 : 0.55 }); e.pi = 1; e.pathT = 0.7 + sim.rng.next() * 0.4; e.pathGoal = goal;
    }
    if (e.path && e.path.length > 1) {
      while (e.pi < e.path.length - 1 && dist2xz(e.path[e.pi], b.p) < 0.8) e.pi++;
      const w = e.path[Math.min(e.pi, e.path.length - 1)];
      tx = w[0]; tz = w[2];
      if (w[1] - b.p[1] > 0.5 && b.onGround && dist2xz(w, b.p) < 2.5) e.jump = Math.min(9, 5 + (w[1] - b.p[1]) * 2.4);
    }
  }
  const dx = tx - b.p[0], dz = tz - b.p[2], dl = Math.hypot(dx, dz);
  if (dl < 0.3) { e.want = [0, 0]; return; }
  const k = Math.min(1, dl / 1.5);
  e.want = [dx / dl * sp * k, dz / dl * sp * k];
  if (faceMove) e.yaw += angDiff(e.yaw, Math.atan2(-dx, -dz)) * 0.2;
}

function moveBody(sim, e, dt) {
  const b = e.body, def = e.def;
  // separation
  let sx = 0, sz = 0;
  for (const o of sim.enemies) {
    if (o === e || !o.alive) continue;
    const dx = b.p[0] - o.body.p[0], dz = b.p[2] - o.body.p[2], d2 = dx * dx + dz * dz, R = b.r + o.body.r + 0.35;
    if (d2 < R * R && d2 > 1e-6 && Math.abs(b.p[1] - o.body.p[1]) < 1.5) { const d = Math.sqrt(d2); sx += dx / d * (R - d) * 6; sz += dz / d * (R - d) * 6; }
  }
  const wx = e.want[0] + sx, wz = e.want[1] + sz;
  if (e.fly) {
    // hover at flyH above the ground under it
    const fl = sim.world.floorAt(b.p[0], b.p[2], 0.3, b.p[1] + 0.5) ?? 0;
    const ty = (e.flyTarget ?? fl + e.flyH);
    b.v[0] += (wx - b.v[0]) * Math.min(1, dt * 4); b.v[2] += (wz - b.v[2]) * Math.min(1, dt * 4); b.v[1] += ((ty - b.p[1]) * 2 - b.v[1]) * Math.min(1, dt * 3);
    sim.world.move(b, dt); b.onGround = false;
    return;
  }
  const acc = def.accel * dt;
  if (b.onGround) {
    const dvx = wx - b.v[0], dvz = wz - b.v[2], dl = Math.hypot(dvx, dvz);
    if (dl > acc) { b.v[0] += dvx / dl * acc; b.v[2] += dvz / dl * acc; } else { b.v[0] = wx; b.v[2] = wz; }
    if (e.jump) { b.v[1] = e.jump; b.onGround = false; e.jump = 0; }
  } else { b.v[0] += (wx - b.v[0]) * dt * 1.2; b.v[2] += (wz - b.v[2]) * dt * 1.2; }
  b.v[1] -= 23 * dt;
  sim.world.move(b, dt);
  e.jump = 0;
  const sp = Math.hypot(b.v[0], b.v[2]);
  // unstick: wants to move but is pinned against something -> hop sideways and re-plan
  if (Math.hypot(e.want[0], e.want[1]) > 1.5 && sp < 0.6 && b.onGround) {
    e.stuckT = (e.stuckT || 0) + dt;
    if (e.stuckT > 0.45) { e.stuckT = 0; const a = sim.rng.next() * 6.283; b.v[0] = Math.cos(a) * def.speed; b.v[2] = Math.sin(a) * def.speed; b.v[1] = 6; b.onGround = false; e.spot = null; e.path = null; e.goal = null; e.perch = e.def.id === 'sniper' ? null : e.perch; }
  } else e.stuckT = 0;
  // lean into movement (for visuals and head hitbox)
  const f = fwd(e.yaw);
  e.lean[0] += (b.v[0] / 12 - e.lean[0]) * Math.min(1, dt * 6); e.lean[1] += (b.v[2] / 12 - e.lean[1]) * Math.min(1, dt * 6);
  e.speed = sp;
  if (b.fellOut) damageEnemy(sim, e, 9999, { how: 'fall' });
}

// ---------------------------------------------------------------- attacks
function enemyShot(sim, e, T, o) {
  const from = [e.body.p[0] - Math.sin(e.yaw) * 0.4, e.body.p[1] + e.body.h * 0.78, e.body.p[2] - Math.cos(e.yaw) * 0.4];
  const tb = T.body;
  // lead the target a bit, add error
  const lead = o.lead ?? 0.12;
  const tgt = [tb.p[0] + tb.v[0] * lead, tb.p[1] + 1.15 + (sim.rng.next() - 0.5) * 0.4, tb.p[2] + tb.v[2] * lead];
  let dx = tgt[0] - from[0], dy = tgt[1] - from[1], dz = tgt[2] - from[2]; const dl = Math.hypot(dx, dy, dz);
  const err = (1 - (o.acc ?? e.def.acc ?? 0.7) * sim.mods.enemyAcc) * 0.16 * (1 + Math.hypot(tb.v[0], tb.v[2]) / 12) * (o.accMult ? 1 / o.accMult : 1);
  dx = dx / dl + (sim.rng.next() - 0.5) * err * 2; dy = dy / dl + (sim.rng.next() - 0.5) * err; dz = dz / dl + (sim.rng.next() - 0.5) * err * 2;
  const n = Math.hypot(dx, dy, dz), sp = o.speed ?? 55;
  sim.proj.push({ id: sim.nextId++, owner: 'enemy', src: e.id, kind: o.kind || 'bolt', p: from, v: [dx / n * sp, dy / n * sp, dz / n * sp], dmg: (o.dmg ?? e.def.dmg), life: 3, from, rad: o.rad, g: o.g || 0, blast: o.blast, fire: o.fire, hit: new Set() });
  sim.emit({ t: 'eshot', e: e.id, p: from, d: [dx / n, dy / n, dz / n], kind: o.kind || 'bolt' });
}
function tryBurst(sim, e, T, dt, accMult = 1) {
  if (e.burst > 0) { e.burstT -= dt; if (e.burstT <= 0) { enemyShot(sim, e, T, { accMult }); e.burst--; e.burstT = e.def.burstGap; } return; }
  if (e.atkT <= 0) { e.burst = e.def.burst || 1; e.burstT = 0; e.atkT = e.def.rate * (0.8 + sim.rng.next() * 0.5) / sim.mods.aggro; }
}
function melee(sim, e, T, dt, o = {}) {
  const d = Math.sqrt(dist2(T.body.p, e.body.p));
  if (e.tele > 0) {
    e.tele -= dt; e.anim = 'windup';
    if (e.tele <= 0) {
      e.anim = 'strike';
      if (d < (e.def.range + 0.6) && Math.abs(T.body.p[1] - e.body.p[1]) < 1.6) {
        damagePlayer(sim, T, e.def.dmg, [...e.body.p], { how: 'melee' });
        const k = o.knock || 4, dl = Math.max(0.1, d);
        T.body.v[0] += (T.body.p[0] - e.body.p[0]) / dl * k; T.body.v[2] += (T.body.p[2] - e.body.p[2]) / dl * k; T.body.v[1] += o.up || 1.5;
      }
      e.atkT = e.def.rate / sim.mods.aggro;
    }
    return true;
  }
  if (d < e.def.range && e.atkT <= 0) { e.tele = o.wind ?? 0.22; sim.emit({ t: 'windup', e: e.id }); return true; }
  return false;
}

const BEH = {
  runner(sim, e, T, d, los, dt) {
    const tp = T.body.p;
    if (melee(sim, e, T, dt)) { faceTo(e, tp, dt, 10); e.want = [e.want[0] * 0.9, e.want[1] * 0.9]; if (e.tele > 0) steerTo(sim, e, tp, 0.5, false); return; }
    let goal = tp;
    if (d < 9 && e.slot >= 0) {
      const a = e.slot / sim.D.enemies.squad.surroundSlots * Math.PI * 2 + T.body.yaw;
      goal = [tp[0] + Math.cos(a) * 1.4, tp[1], tp[2] + Math.sin(a) * 1.4];
    }
    // leap when in range
    if (los && d > 3 && d < 8 && e.leapT <= 0 && e.body.onGround && Math.abs(tp[1] - e.body.p[1]) < 2.5) {
      const tt = d / e.def.leap; const tx = tp[0] + T.body.v[0] * tt * 0.6, tz = tp[2] + T.body.v[2] * tt * 0.6;
      const dx = tx - e.body.p[0], dz = tz - e.body.p[2], dl = Math.hypot(dx, dz);
      e.body.v[0] = dx / dl * e.def.leap; e.body.v[2] = dz / dl * e.def.leap; e.body.v[1] = 4.5; e.body.onGround = false;
      e.leapT = 2.5 + sim.rng.next() * 2; sim.emit({ t: 'leap', e: e.id }); return;
    }
    steerTo(sim, e, goal, 1);
    // zigzag when approaching in the open
    if (los && d > 5) { e.zig += dt * 3.2; const f = fwd(e.yaw), s = Math.sin(e.zig) * 0.6 * e.def.speed; e.want[0] += -f[1] * s; e.want[1] += f[0] * s; }
    faceTo(e, d < 6 ? tp : e.body.p.map((v, i) => v + (i === 0 ? e.want[0] : i === 2 ? e.want[1] : 0)), dt, 8);
  },
  gunner(sim, e, T, d, los, dt) {
    const tp = T.body.p, sq = sim.D.enemies.squad;
    if (e.hp < e.maxHp * sq.retreatHp && !e.retreatDecided) { e.retreatDecided = true; e.retreat = sim.rng.chance(sq.retreatChance); if (e.retreat) e.spot = null; }
    e.spotT = (e.spotT || 0) - dt;
    if (!e.spot || e.spotT <= 0 || (!los && e.seeT > 2.5) || (e.spot && dist2xz(e.spot, e.body.p) < 1.2 && e.spotT < 1.5)) {
      e.spot = pickSpot(sim, e, T); e.spotT = 2.5 + sim.rng.next() * 2.5;
    }
    // strafe around the spot so the clone never stands still (and so the market rule never burns it)
    const s = e.spot, near = dist2xz(s, e.body.p) < 2.5;
    if (near) {
      e.strafeT = (e.strafeT || 0) - dt; if (e.strafeT <= 0) { e.strafe *= -1; e.strafeT = 0.8 + sim.rng.next() * 1.2; }
      const f = fwd(yawTo(e.body.p, tp)); const sp = e.def.speed * 0.55;
      e.want = [-f[1] * sp * e.strafe, f[0] * sp * e.strafe];
      // keep near the spot
      e.want[0] += (s[0] - e.body.p[0]) * 1.2; e.want[1] += (s[2] - e.body.p[2]) * 1.2;
    } else steerTo(sim, e, s, e.retreat ? 1.15 : 1, false);
    faceTo(e, los ? tp : (e.path?.[e.pi] || tp), dt, 6);
    if (los && d < e.def.range) tryBurst(sim, e, T, dt);
  },
  shield(sim, e, T, d, los, dt) {
    const tp = T.body.p;
    if (e.shieldHp <= 0) { // broken: becomes an angry brawler
      if (melee(sim, e, T, dt, { knock: 6 })) { faceTo(e, tp, dt, 8); return; }
      steerTo(sim, e, tp, 1.5); faceTo(e, tp, dt, 6); return;
    }
    if (melee(sim, e, T, dt, { knock: 10, up: 3, wind: 0.35 })) { faceTo(e, tp, dt, 6); return; }
    steerTo(sim, e, tp, 1, false); faceTo(e, tp, dt, 3.5);
  },
  sniper(sim, e, T, d, los, dt) {
    const tp = T.body.p;
    if (!e.perch || (e.moved && dist2xz(e.perch, e.body.p) < 1)) { if (!e.perch) e.perch = pickPerch(sim, e, T); e.moved = false; }
    if (dist2xz(e.perch, e.body.p) > 1.2) { steerTo(sim, e, e.perch, 1); e.tele = 0; e.laser = null; return; }
    // tiny sway so the rule does not cook it
    e.zig += dt * 2; const f = fwd(e.yaw); e.want = [-f[1] * Math.sin(e.zig) * 1.6, f[0] * Math.sin(e.zig) * 1.6];
    faceTo(e, tp, dt, 3);
    if (los && e.atkT <= 0 && e.tele <= 0) { e.tele = e.def.telegraph; sim.emit({ t: 'laser', e: e.id }); }
    if (e.tele > 0) {
      e.tele -= dt;
      // laser tracks target with lag
      const lp = e.laser || [tp[0], tp[1] + 1.4, tp[2]]; const k = Math.min(1, dt * 3.5);
      e.laser = [lp[0] + (tp[0] - lp[0]) * k, lp[1] + (tp[1] + 1.4 - lp[1]) * k, lp[2] + (tp[2] - lp[2]) * k];
      if (!los) { e.tele = 0; e.laser = null; e.atkT = 1; return; }
      if (e.tele <= 0) {
        const from = [e.body.p[0], e.body.p[1] + e.body.h * 0.92, e.body.p[2]], dd = [e.laser[0] - from[0], e.laser[1] - from[1], e.laser[2] - from[2]], dl = Math.hypot(...dd);
        sim.proj.push({ id: sim.nextId++, owner: 'enemy', src: e.id, kind: 'snipe', p: from, v: dd.map((v) => v / dl * 220), dmg: e.def.dmg, life: 1.2, from, rad: 0.15, hit: new Set() });
        sim.emit({ t: 'eshot', e: e.id, p: from, d: dd.map((v) => v / dl), kind: 'snipe' });
        e.laser = null; e.atkT = e.def.rate / sim.mods.aggro;
        if (e.def.relocate) { e.perch = pickPerch(sim, e, T, true); e.moved = true; }
      }
    }
  },
  grenadier(sim, e, T, d, los, dt) {
    const tp = T.body.p;
    if (!e.spot || (e.spotT = (e.spotT || 0) - dt) <= 0) { e.spot = pickSpot(sim, e, T, [14, 24]); e.spotT = 3 + sim.rng.next() * 2; }
    if (dist2xz(e.spot, e.body.p) > 2) steerTo(sim, e, e.spot, 1, false);
    else { e.zig += dt * 2; const f = fwd(e.yaw); e.want = [-f[1] * Math.sin(e.zig) * 2.2, f[0] * Math.sin(e.zig) * 2.2]; }
    faceTo(e, tp, dt, 5);
    if (d < e.def.range && e.atkT <= 0) {
      e.atkT = e.def.rate / sim.mods.aggro;
      // ballistic lob toward where the player will be
      const tt = 1.1, tx = tp[0] + T.body.v[0] * tt * 0.7, tz = tp[2] + T.body.v[2] * tt * 0.7;
      const from = [e.body.p[0], e.body.p[1] + 2.1, e.body.p[2]], g = 18;
      const v = [(tx - from[0]) / tt, (tp[1] + 0.2 - from[1] + 0.5 * g * tt * tt) / tt, (tz - from[2]) / tt];
      sim.proj.push({ id: sim.nextId++, owner: 'enemy', src: e.id, kind: 'firebomb', p: from, v, g, dmg: e.def.dmg, life: 4, from, rad: 0.25, blast: e.def.radius, fire: e.def.fireField, hit: new Set() });
      sim.emit({ t: 'eshot', e: e.id, p: from, d: [v[0] / 20, v[1] / 20, v[2] / 20], kind: 'lob' });
    }
  },
  brute(sim, e, T, d, los, dt) {
    const tp = T.body.p, b = e.body;
    if (e.charging > 0) {
      e.charging -= dt; const f = fwd(e.yaw); e.want = [f[0] * e.def.chargeSpeed, f[1] * e.def.chargeSpeed];
      if (dist2(tp, b.p) < 2.6 * 2.6 && !e.chargeHit) { e.chargeHit = true; damagePlayer(sim, T, e.def.dmg, [...b.p], { how: 'charge' }); T.body.v[0] += f[0] * 14; T.body.v[2] += f[1] * 14; T.body.v[1] += 6; sim.emit({ t: 'bump', p: [...tp] }); }
      if (b.hitWall && e.charging < e.chargeMax - 0.15) { e.charging = 0; e.stagger = 1.6; e.dazed = 1.6; sim.emit({ t: 'slam', e: e.id, p: [...b.p], n: [b.hitWall[0], 0, b.hitWall[1]], sp: 14, big: true }); }
      return;
    }
    if (e.slamTele > 0) {
      e.slamTele -= dt; e.want = [0, 0];
      if (e.slamTele <= 0) {
        sim.emit({ t: 'shock', p: [...b.p], r: e.def.slamRadius });
        for (const P of sim.players) if (P.alive && !P.down && dist2xz(P.body.p, b.p) < e.def.slamRadius ** 2 && P.body.onGround && Math.abs(P.body.p[1] - b.p[1]) < 1) { damagePlayer(sim, P, e.def.slam, [...b.p], { how: 'slam' }); const dl = Math.sqrt(dist2xz(P.body.p, b.p)) || 1; P.body.v[0] += (P.body.p[0] - b.p[0]) / dl * 9; P.body.v[2] += (P.body.p[2] - b.p[2]) / dl * 9; P.body.v[1] += 5; }
        e.atkT = e.def.rate / sim.mods.aggro;
      }
      return;
    }
    if (d < 4.5 && e.atkT <= 0) { e.slamTele = 0.7; sim.emit({ t: 'windup', e: e.id, kind: 'slam' }); return; }
    if (los && d > 7 && d < 18 && e.atkT <= 0 && b.onGround) {
      e.chargeTele = (e.chargeTele || 0) + dt; faceTo(e, tp, dt, 6); e.want = [0, 0];
      if (e.chargeTele === dt) sim.emit({ t: 'windup', e: e.id, kind: 'charge' });
      if (e.chargeTele > 0.65) { e.chargeTele = 0; e.charging = e.chargeMax = 1.3; e.chargeHit = false; e.atkT = e.def.rate / sim.mods.aggro; sim.emit({ t: 'charge', e: e.id }); }
      return;
    }
    steerTo(sim, e, tp, 1); faceTo(e, tp, dt, 3);
  },
};

// choose a firing spot: line of sight to the target, inside a distance band, near cover, away from friends
function pickSpot(sim, e, T, band = [11, 22]) {
  const tp = T.body.p; let best = null, bs = -1e9;
  let center = e.body.p, rad = 9;
  if (e.role === 'flank') {
    const a = T.body.yaw + Math.PI / 2 * e.flankSide + (sim.rng.next() - 0.5) * 0.6;
    center = [tp[0] - Math.sin(a) * 13, tp[1], tp[2] - Math.cos(a) * 13]; rad = 6;
  }
  if (e.retreat) { const dx = e.body.p[0] - tp[0], dz = e.body.p[2] - tp[2], dl = Math.hypot(dx, dz) || 1; center = [e.body.p[0] + dx / dl * 12, e.body.p[1], e.body.p[2] + dz / dl * 12]; }
  for (let i = 0; i < 10; i++) {
    const c = sim.nav ? sim.nav.randomNear(center, rad, sim.rng, 3) : [center[0] + (sim.rng.next() - 0.5) * rad, center[1], center[2] + (sim.rng.next() - 0.5) * rad];
    if (!c) continue;
    const d = Math.sqrt(dist2xz(c, tp));
    let s = -Math.abs(d - (band[0] + band[1]) / 2) * 0.5;
    if (d < band[0] * 0.7) s -= 20;
    if (sim.world.los(c[0], c[1] + 1.6, c[2], tp[0], tp[1] + 1.4, tp[2])) s += 10; else s -= 6;
    for (const o of sim.enemies) if (o !== e && o.alive && o.spot && dist2xz(o.spot, c) < 9) s -= 6;
    if (e.retreat) s += Math.sqrt(dist2xz(c, tp)) * 0.4;
    if (s > bs) { bs = s; best = c; }
  }
  return best || e.body.p;
}
function pickPerch(sim, e, T, other = false) {
  const perches = sim.level.marks.filter((m) => m.t === 'perch');
  if (!perches.length) return pickSpot(sim, e, T, [20, 40]);
  const options = perches.filter((m) => !other || dist2xz(m.p, e.body.p) > 9);
  return sim.rng.pick(options.length ? options : perches).p;
}

// Squad director: roles each second (suppress / flank / surround slots)
export function squadDirector(sim) {
  const byT = new Map();
  for (const e of sim.enemies) if (e.alive && e.aware && e.target) { if (!byT.has(e.target)) byT.set(e.target, []); byT.get(e.target).push(e); }
  for (const [, list] of byT) {
    const gun = list.filter((e) => e.def.id === 'gunner');
    gun.forEach((e, i) => { const role = i < 2 ? 'suppress' : 'flank'; if (e.role !== role) { e.role = role; e.spot = null; e.flankSide = i % 2 ? 1 : -1; } });
    const run = list.filter((e) => e.def.id === 'runner' || e.def.id === 'shield');
    const used = new Set();
    run.forEach((e) => { if (e.slot >= 0 && !used.has(e.slot)) { used.add(e.slot); return; } for (let s = 0; s < sim.D.enemies.squad.surroundSlots; s++) if (!used.has(s)) { e.slot = s; used.add(s); return; } e.slot = -1; });
  }
}
