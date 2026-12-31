// Player weapons: hitscan, projectile, beam, disc, plus the kick. Pure logic; emits events.
import { rayEnemies, damageEnemy, dist2 } from './combat.js';
import { ignite } from './enemies.js';

const DEG = Math.PI / 180;
export function aimDir(yaw, pitch) { const cp = Math.cos(pitch); return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp]; }
function coneDir(d, ang, rng) {
  if (ang <= 0) return d;
  const a = ang * Math.sqrt(rng.next()), phi = rng.next() * Math.PI * 2;
  // orthonormal basis
  let ux = -d[2], uy = 0, uz = d[0]; let ul = Math.hypot(ux, uz); if (ul < 1e-5) { ux = 1; uz = 0; ul = 1; } ux /= ul; uz /= ul;
  const vx = d[1] * uz - d[2] * uy, vy = d[2] * ux - d[0] * uz, vz = d[0] * uy - d[1] * ux;
  const s = Math.sin(a), c = Math.cos(a), cs = Math.cos(phi) * s, sn = Math.sin(phi) * s;
  return [d[0] * c + ux * cs + vx * sn, d[1] * c + uy * cs + vy * sn, d[2] * c + uz * cs + vz * sn];
}

// this player's numbers for a gun: their rarity and attachments, or the shared row
export const gunOf = (sim, P, id) => P.guns?.[id] || sim.W[id];
export function makeArsenal(D, owned = ['knock']) {
  const A = { cur: owned[0], owned: [...owned], st: {}, fireT: 0, reloadT: 0, reloading: false, pumpT: 0, spin: 0, heat: 0, vent: 0, charge: 0, switchT: 0, kickT: 0, beamT: 0, discOut: 0, ads: 0, br: 0 };
  for (const w of D.weapons.list) A.st[w.id] = { mag: w.mag, reserve: w.reserve < 0 ? Infinity : w.reserve };
  return A;
}
export function giveWeapon(sim, P, id) {
  const A = P.arsenal; if (!A.owned.includes(id)) { A.owned.push(id); A.owned.sort((a, b) => sim.W[a].slot - sim.W[b].slot); }
  switchWeapon(sim, P, id); sim.emit({ t: 'newweapon', who: P.id, w: id });
}
export function switchWeapon(sim, P, id) {
  const A = P.arsenal; if (A.cur === id || !A.owned.includes(id)) return;
  A.cur = id; A.switchT = 0.28; A.br = 0; A.reloading = false; A.charge = 0; A.spin = 0;
  sim.emit({ t: 'switch', who: P.id, w: id });
}

export function stepWeapons(sim, P, inp, dt) {
  const A = P.arsenal, b = P.body, W = gunOf(sim, P, A.cur), S = A.st[A.cur], pr = inp._p;
  A.fireT = Math.max(0, A.fireT - dt); A.switchT = Math.max(0, A.switchT - dt); A.kickT = Math.max(0, A.kickT - dt); A.pumpT = Math.max(0, A.pumpT - dt);
  // recoil recovery
  const rc = W.recoil.recover; P.rec[0] -= P.rec[0] * Math.min(1, rc * dt * (inp.fire ? 0.35 : 1)); P.rec[1] -= P.rec[1] * Math.min(1, rc * dt);
  // aiming down the sights: tighter and steadier, slower feet
  const aim = inp.alt && !W.detonateAlt && W.ads !== false && !A.reloading && A.switchT <= 0 && !b.sliding;
  if (aim || A.ads > 0) { A.ads = aim ? Math.min(1, A.ads + dt / 0.16) : Math.max(0, A.ads - dt / 0.12); } b.ads = A.ads;
  if (pr.mode && W.modes) { S.semi = ((+S.semi || 0) + 1) % 3; A.br = 0; sim.emit({ t: 'mode', who: P.id, semi: S.semi }); } // 0 automatic, 1 single, 2 three-round bursts
  // switching
  if (inp.wslot != null && A.owned[inp.wslot] && A.owned[inp.wslot] !== A.cur) switchWeapon(sim, P, A.owned[inp.wslot]);
  if (pr.next || pr.prev) { const i = A.owned.indexOf(A.cur), n = A.owned.length; switchWeapon(sim, P, A.owned[(i + (pr.next ? 1 : -1) + n) % n]); }
  // special rounds: the key goes round the kinds that are in the bag, and back to plain ones
  if (pr.ammo && P.bag) { const L = Object.keys(sim.D.rounds).filter((k) => P.bag[k] > 0), i = L.indexOf(P.rd); P.rd = L[i + 1] || null; sim.emit({ t: 'rounds', who: P.id, id: P.rd, none: !L.length }); }
  // kick (always available)
  if (pr.melee && A.kickT <= 0) doKick(sim, P);
  // heat / spin for the saw
  if (W.id === 'saw') {
    if (A.vent > 0) { A.vent -= dt; A.heat = Math.max(0, A.heat - dt * 2); }
    else if (!inp.fire) { A.heat = Math.max(0, A.heat - dt * 1.4); }
    A.spin = inp.fire && A.vent <= 0 && !A.reloading ? Math.min(1, A.spin + dt / W.spinUp) : Math.max(0, A.spin - dt * 1.5);
  }
  // reload
  if (A.reloading) {
    A.reloadT -= dt;
    if (W.reloadEach && inp.fire && S.mag > 0) { A.reloading = false; }
    else if (A.reloadT <= 0) {
      if (W.reloadEach) { if (S.reserve > 0 && S.mag < W.mag) { S.mag++; S.reserve--; sim.emit({ t: 'shell', who: P.id }); A.reloadT = W.reload; if (S.mag >= W.mag || S.reserve <= 0) A.reloading = false; } else A.reloading = false; }
      else { const need = W.mag - S.mag, take = Math.min(need, S.reserve); S.mag += take; S.reserve -= take; A.reloading = false; sim.emit({ t: 'reloaded', who: P.id, w: W.id }); }
    }
  }
  if ((pr.reload || (S.mag <= 0 && !A.reloading && (inp.fire || A.fireT <= 0))) && !A.reloading && S.mag < W.mag && S.reserve > 0 && W.kind !== 'disc') {
    A.reloading = true; A.reloadT = W.reloadEach ? W.reload * 1.2 : W.reload; sim.emit({ t: 'reload', who: P.id, w: W.id }); A.charge = 0;
  }
  if (A.switchT > 0 || A.reloading && !W.reloadEach) { A.beamT = 0; A.br = 0; return; }
  // alt fire: detonate stickies
  if (W.id === 'sticky' && pr.alt) detonateStickies(sim, P);
  // ---- firing
  if (W.kind === 'melee') { if (inp.fire && A.fireT <= 0) { A.fireT = 60 / W.rpm; swing(sim, P, W); } return; }
  if (W.kind === 'beam') { if (inp.fire && S.mag > 0) fireBeam(sim, P, W, S, dt); else A.beamT = 0; return; }
  if (W.charge) { // rail: hold to charge, fires when full
    if (inp.fire && S.mag > 0 && A.fireT <= 0) { if (A.charge === 0) sim.emit({ t: 'charge', who: P.id }); A.charge += dt / W.charge; if (A.charge >= 1) { A.charge = 0; fire(sim, P, W, S); } }
    else A.charge = Math.max(0, A.charge - dt * 3);
    return;
  }
  if (S.semi === 2 && W.modes) { // one press, three rounds, then a breath
    if (pr.fire && !A.br) { if (S.mag > 0) A.br = 3; else sim.emit({ t: 'empty', who: P.id }); }
    if (A.br && S.mag <= 0) A.br = 0;
    if (A.br && A.fireT <= 0) { fire(sim, P, W, S); A.fireT *= 0.8; if (!--A.br) A.fireT += 0.16; }
    return;
  }
  const auto = W.auto && !S.semi, want = auto ? inp.fire : pr.fire || (inp.fire && A.buffered);
  if (!auto && pr.fire && A.fireT > 0) A.buffered = A.fireT < 0.12; // small input buffer for semi-auto
  if (want && A.fireT <= 0 && A.pumpT <= 0 && S.mag > 0 && A.vent <= 0) { A.buffered = false; if (W.reloadEach && A.reloading) A.reloading = false; fire(sim, P, W, S); }
  else if (want && S.mag <= 0 && pr.fire) sim.emit({ t: 'empty', who: P.id });
}

function fire(sim, P, W, S) {
  const A = P.arsenal, b = P.body;
  const rpm = W.rpmMax ? W.rpm + (W.rpmMax - W.rpm) * A.spin * A.spin : W.rpm;
  A.fireT = 60 / rpm; S.mag--; if (W.pump) A.pumpT = W.pump * 0.0;
  if (W.id === 'saw') { A.heat += 60 / rpm; if (A.heat >= W.heatMax) { A.vent = 1.2; sim.emit({ t: 'vent', who: P.id }); } }
  const eye = [b.p[0], b.p[1] + b.eye, b.p[2]];
  const yaw = b.yaw + P.rec[1], pitch = b.pitch + P.rec[0];
  const d = aimDir(yaw, pitch);
  const moving = Math.hypot(b.v[0], b.v[2]) / 8.6;
  let spread = W.spread + (W.spreadMove || 0) * moving + (b.onGround ? 0 : W.spreadAir || 0);
  if (b.sliding && P.ups.has('slideshot')) spread *= 0.2;
  if (S.semi) spread *= S.semi === 2 ? 0.7 : 0.55; if (A.ads > 0) spread *= 1 - (1 - (W.adsSpread ?? (W.pellets > 1 ? 0.72 : 0.45))) * A.ads;
  const ends = []; let R = null;
  if (P.rd && P.bag && W.kind === 'hitscan' && !W.charge) { if (P.bag[P.rd] > 0) { R = sim.D.rounds[P.rd]; P.bag[P.rd]--; } if (!(P.bag[P.rd] > 0)) { sim.emit({ t: 'rounds', who: P.id, id: null, out: P.rd }); P.rd = null; } }
  sim.stats.shots++;
  if (W.kind === 'hitscan') {
    const hitE = new Map();
    for (let k = 0; k < (W.pellets || 1); k++) {
      const dd = coneDir(d, spread * DEG, sim.rng);
      ends.push(traceShot(sim, P, W, eye, dd, hitE, R));
    }
    // knockback once per enemy (sum of pellets) so the shotgun launches
    for (const [e, n] of hitE) if (e.alive || e.state === 'air') { /* applied in traceShot via knock share */ }
  } else if (W.kind === 'projectile' || W.kind === 'disc') {
    const dd = coneDir(d, spread * DEG * 0.5, sim.rng);
    spawnProjectile(sim, P, W, eye, dd);
  }
  // recoil kick to view
  const steady = A.ads > 0 ? 1 - 0.25 * A.ads : 1;
  P.rec[0] += steady * W.recoil.pitch * DEG * (0.85 + sim.rng.next() * 0.3);
  P.rec[1] += steady * W.recoil.yaw * DEG * (sim.rng.next() * 2 - 1);
  sim.emit({ t: 'shot', who: P.id, w: W.id, p: eye, d, ends, spin: A.spin, q: W.quiet ? 1 : 0, ...(R ? { r: R.id } : {}) });
  if (!W.silent) sim.noise(eye, (W.id === 'roar' || W.id === 'rail' ? 45 : 32) * (W.quiet || 1), P.id, W.id);
  // low gravity: every shot pushes you back (rocket-jump by shooting the floor)
  if (sim.rule?.id === 'lowgrav') { const k = (W.push ?? Math.min(9, (W.dmg || 10) * (W.pellets || 1) / 22)) * (b.onGround ? 0.35 : 1); b.v[0] -= d[0] * k; b.v[1] -= d[1] * k; b.v[2] -= d[2] * k; if (d[1] < -0.5 && k > 2) b.onGround = false; }
}

// one hitscan ray, possibly piercing; returns end point [x,y,z,kind]
function traceShot(sim, P, W, o, d, hitE, R = null) {
  const maxR = W.range * 1.5;
  let wh = sim.world.raycast(o[0], o[1], o[2], d[0], d[1], d[2], maxR);
  let wallT = wh ? wh.t : maxR;
  const skip = new Set(); let last = null;
  for (let n = 0; n < (W.pierceAll ? 20 : (W.pierceN || 1) + (R?.pierce || 0)); n++) {
    const h = rayEnemies(sim, o, d, wallT, skip);
    if (!h) break;
    skip.add(h.e.id); last = h;
    const dist = h.t, fo = W.falloff ? falloff(dist, W.falloff) : 1;
    const p = [o[0] + d[0] * dist, o[1] + d[1] * dist, o[2] + d[2] * dist];
    const knock = (W.knock || 0) / (W.pellets || 1) * (W.pellets > 1 ? 1.6 : 1) * (dist < 6 ? 1.4 : 1);
    damageEnemy(sim, h.e, W.dmg * fo * (R ? R.dmg : 1), { by: P.id, w: W.id, dir: d, knock, up: W.pellets > 1 && dist < 5 ? 0.55 : 0, head: h.head, headMult: W.head * (P.char?.passive?.critMult || 1), p, how: W.id, ignoreShield: W.noShield || R?.shield });
    if (R?.burn && h.e.alive && !h.e.boss) ignite(sim, h.e, P.id);
    if (W.burn && h.e.alive && !h.e.boss && (P.loadN = (P.loadN || 0) + 1) % W.burn === 0) ignite(sim, h.e, P.id);
    hitE.set(h.e, (hitE.get(h.e) || 0) + 1);
    sim.stats.hits++;
    if (!W.pierceAll && n >= (W.pierceN || 1) + (R?.pierce || 0) - 1) return [...p, 2];
  }
  if (wh && W.pierceWalls && Math.min(wh.box.hx, wh.box.hz, wh.box.hy) * 2 <= W.pierceWalls) {
    sim.emit({ t: 'impact', p: [wh.x, wh.y, wh.z], n: [wh.nx, wh.ny, wh.nz], mat: wh.box.mat, w: W.id });
    const o2 = [wh.x + d[0] * 1.2, wh.y + d[1] * 1.2, wh.z + d[2] * 1.2];
    const wh2 = sim.world.raycast(o2[0], o2[1], o2[2], d[0], d[1], d[2], maxR);
    const h2 = rayEnemies(sim, o2, d, wh2 ? wh2.t : maxR, skip);
    if (h2) damageEnemy(sim, h2.e, W.dmg * 0.7, { by: P.id, w: W.id, dir: d, knock: W.knock, head: h2.head, headMult: W.head, how: W.id });
    wh = wh2;
  }
  if (wh) { sim.emit({ t: 'impact', p: [wh.x, wh.y, wh.z], n: [wh.nx, wh.ny, wh.nz], mat: wh.box.mat, w: W.id, box: wh.box.id }); onWorldHit(sim, wh, W, P); return [wh.x, wh.y, wh.z, 1]; }
  if (last) return [o[0] + d[0] * last.t, o[1] + d[1] * last.t, o[2] + d[2] * last.t, 2];
  return [o[0] + d[0] * maxR, o[1] + d[1] * maxR, o[2] + d[2] * maxR, 0];
}
function falloff(d, [a, b, m]) { return d <= a ? 1 : d >= b ? m : 1 - (1 - m) * (d - a) / (b - a); }
function onWorldHit(sim, h, W, P) {
  // shootable world things (hanging signs, gas tanks, ropes) live in sim.shootables keyed by box id
  if (h.box.prop) { sim.damageProp(h.box.prop, W.dmg, P?.id, h); return; }
  const s = sim.shootables.get(h.box.id); if (s) s.hit(sim, W.dmg, P, h);
}

function spawnProjectile(sim, P, W, o, d) {
  const pr = { id: sim.nextId++, kind: W.id, owner: P.id, p: [o[0] + d[0] * 0.6, o[1] + d[1] * 0.6 - 0.08, o[2] + d[2] * 0.6], v: [d[0] * W.speed, d[1] * W.speed, d[2] * W.speed], g: W.gravity || 0, dmg: W.dmg, life: W.kind === 'disc' ? 3.2 : 6, pierce: W.pierce || 1, hit: new Set(), bounces: W.bounces || 0, W, t: 0 };
  sim.proj.push(pr);
}

export function stepProjectiles(sim, dt) {
  const keep = [];
  for (const pr of sim.proj) {
    pr.t += dt; pr.life -= dt;
    if (pr.kind === 'sticky' && pr.stuck) { if (pr.stuckE) { const e = sim.enemies.find((x) => x.id === pr.stuckE); if (e && e.alive) pr.p = [e.body.p[0] + pr.off[0], e.body.p[1] + pr.off[1], e.body.p[2] + pr.off[2]]; else pr.stuckE = null; } if (pr.life <= 0) { explodeSticky(sim, pr); continue; } keep.push(pr); continue; }
    if (pr.owner === 'enemy') { if (stepEnemyShot(sim, pr, dt)) keep.push(pr); continue; }
    if (pr.kind === 'disc' && (pr.returning || pr.life < 1.6)) {
      const P = sim.player(pr.owner); if (!P) continue; pr.returning = true;
      const t = [P.body.p[0], P.body.p[1] + 1.2, P.body.p[2]], dx = t[0] - pr.p[0], dy = t[1] - pr.p[1], dz = t[2] - pr.p[2], dl = Math.hypot(dx, dy, dz);
      if (dl < 1.2) { const S = P.arsenal.st.disc; S.mag = Math.min(pr.W.mag, S.mag + 1); sim.emit({ t: 'catch', who: P.id }); continue; }
      const sp = pr.W.speed * 1.1; pr.v = [dx / dl * sp, dy / dl * sp, dz / dl * sp];
    }
    pr.v[1] -= pr.g * dt;
    const sp = Math.hypot(pr.v[0], pr.v[1], pr.v[2]), d = [pr.v[0] / sp, pr.v[1] / sp, pr.v[2] / sp], step = sp * dt;
    const wh = sim.world.raycast(pr.p[0], pr.p[1], pr.p[2], d[0], d[1], d[2], step);
    const eh = rayEnemies(sim, pr.p, d, wh ? wh.t : step, pr.hit);
    let alive = pr.life > 0;
    if (eh) {
      const e = eh.e, hp = [pr.p[0] + d[0] * eh.t, pr.p[1] + d[1] * eh.t, pr.p[2] + d[2] * eh.t];
      if (pr.kind === 'sticky') { pr.stuck = true; pr.stuckE = e.id; pr.off = [hp[0] - e.body.p[0], hp[1] - e.body.p[1], hp[2] - e.body.p[2]]; pr.p = hp; sim.emit({ t: 'stick', id: pr.id, p: hp }); keep.push(pr); continue; }
      pr.hit.add(e.id);
      damageEnemy(sim, e, pr.dmg, { by: pr.owner, w: pr.kind, dir: d, knock: pr.W.knock, head: eh.head, headMult: pr.W.head || 1, p: hp, how: pr.kind, pin: pr.W.pin });
      sim.stats.hits++;
      if (pr.kind !== 'disc' && pr.hit.size >= pr.pierce) { alive = false; }
    }
    if (alive && wh) {
      const hp = [wh.x, wh.y, wh.z];
      if (pr.kind === 'disc' && pr.bounces > 0 && !pr.returning) {
        const n = [wh.nx, wh.ny, wh.nz], dot = pr.v[0] * n[0] + pr.v[1] * n[1] + pr.v[2] * n[2];
        pr.v = [pr.v[0] - 2 * dot * n[0], pr.v[1] - 2 * dot * n[1], pr.v[2] - 2 * dot * n[2]]; pr.bounces--; pr.p = [hp[0] + n[0] * 0.05, hp[1] + n[1] * 0.05, hp[2] + n[2] * 0.05]; pr.hit.clear();
        sim.emit({ t: 'bounce', p: hp, n }); keep.push(pr); continue;
      }
      if (pr.kind === 'disc') { pr.returning = true; keep.push(pr); continue; }
      if (pr.kind === 'sticky') { pr.stuck = true; pr.p = hp; sim.emit({ t: 'stick', id: pr.id, p: hp }); keep.push(pr); continue; }
      sim.emit({ t: 'impact', p: hp, n: [wh.nx, wh.ny, wh.nz], mat: wh.box.mat, w: pr.kind, stake: pr.kind === 'stake' ? d : null });
      onWorldHit(sim, wh, pr.W, sim.player(pr.owner));
      alive = false;
    }
    if (alive) { pr.p[0] += pr.v[0] * dt; pr.p[1] += pr.v[1] * dt; pr.p[2] += pr.v[2] * dt; keep.push(pr); }
  }
  sim.proj = keep;
}
function detonateStickies(sim, P) { for (const pr of sim.proj) if (pr.kind === 'sticky' && pr.owner === P.id) pr.life = Math.min(pr.life, 0.001 + (pr.stuck ? 0 : 0.05)); }
function explodeSticky(sim, pr) { sim.explode(pr.p, pr.W.radius, pr.W.dmg, pr.owner, 'sticky', pr.W.knock); }

function stepEnemyShot(sim, pr, dt) {
  pr.life -= dt; if (pr.life <= 0) return false;
  const sp = Math.hypot(pr.v[0], pr.v[1], pr.v[2]), d = [pr.v[0] / sp, pr.v[1] / sp, pr.v[2] / sp], step = sp * dt;
  // mirror shields reflect
  if (!pr.reflected) for (const z of sim.zones) if ((z.kind === 'mirror' || z.kind === 'mirrorwall') && z.t > 0) { // a shot comes back once
    const dx = pr.p[0] - z.p[0], dz = pr.p[2] - z.p[2];
    if (dx * dx + dz * dz < z.r * z.r && (dx * z.d[0] + dz * z.d[2]) > 0) { reflectShot(sim, pr, z); return true; }
  }
  const wh = sim.world.raycast(pr.p[0], pr.p[1], pr.p[2], d[0], d[1], d[2], step);
  const { rayPlayers, damagePlayer } = sim.C;
  const ph = pr.reflected ? null : rayPlayers(sim, pr.p, d, wh ? wh.t : step, pr.rad || 0.08);
  if (ph) { damagePlayer(sim, ph.P, pr.dmg, pr.from, { how: pr.kind }); return false; }
  if (pr.reflected) { const eh = rayEnemies(sim, pr.p, d, wh ? wh.t : step, pr.hit); if (eh) { damageEnemy(sim, eh.e, pr.dmg, { by: pr.by, dir: d, knock: 4, how: 'reflect' }); return false; } }
  if (wh) { if (wh.box.structRef && !pr.reflected) sim.night?.hitStruct(wh.box.structRef, pr.dmg, pr.from); sim.emit({ t: 'impact', p: [wh.x, wh.y, wh.z], n: [wh.nx, wh.ny, wh.nz], mat: wh.box.mat, w: 'enemy' }); if (pr.blast) sim.explode([wh.x, wh.y, wh.z], pr.blast, pr.dmg, pr.reflected ? pr.by : 'enemy', pr.kind, 6, pr.reflected ? null : pr.fire); return false; }
  pr.p[0] += pr.v[0] * dt; pr.p[1] += pr.v[1] * dt; pr.p[2] += pr.v[2] * dt;
  if (pr.g) pr.v[1] -= pr.g * dt;
  return true;
}
function reflectShot(sim, pr, z) {
  const src = sim.enemies.find((e) => e.id === pr.src);
  const t = src && src.alive ? [src.body.p[0], src.body.p[1] + 1.2, src.body.p[2]] : [pr.p[0] - pr.v[0], pr.p[1], pr.p[2] - pr.v[2]];
  const dx = t[0] - pr.p[0], dy = t[1] - pr.p[1], dz = t[2] - pr.p[2], dl = Math.hypot(dx, dy, dz) || 1, sp = Math.hypot(...pr.v) * 1.3;
  pr.v = [dx / dl * sp, dy / dl * sp, dz / dl * sp]; pr.reflected = true; pr.dmg *= z.mult || 2; pr.by = z.owner; pr.hit = new Set();
  pr.owner = 'enemy'; pr.from = z.p; pr.harmless = true; sim.emit({ t: 'reflect', p: [...pr.p] });
  if (src) { src.st.mirror = z.markTime || 6; }
}

function fireBeam(sim, P, W, S, dt) {
  const A = P.arsenal, b = P.body; A.beamT += dt;
  S.mag = Math.max(0, S.mag - W.drain * dt);
  const eye = [b.p[0], b.p[1] + b.eye, b.p[2]], d = aimDir(b.yaw + P.rec[1], b.pitch + P.rec[0]);
  // pick target closest to the crosshair inside a cone
  let best = null, bs = Math.cos(9 * DEG);
  for (const e of sim.enemies) {
    if (!e.alive || e.spawnT > 0) continue;
    const ep = sim.rewind?.get(e.id) || e.body.p, c = [ep[0], ep[1] + e.body.h * 0.6, ep[2]], dx = c[0] - eye[0], dy = c[1] - eye[1], dz = c[2] - eye[2], dl = Math.hypot(dx, dy, dz);
    if (dl > W.range) continue; const s = (dx * d[0] + dy * d[1] + dz * d[2]) / dl;
    if (s > bs && sim.world.los(eye[0], eye[1], eye[2], c[0], c[1], c[2])) { bs = s; best = e; }
  }
  const chain = [];
  const ramp = 1 + Math.min(1, A.beamT / 1.5) * (W.dpsRamp - 1);
  if (best) {
    let cur = best; const done = new Set();
    for (let i = 0; i <= W.chain && cur; i++) {
      done.add(cur.id); chain.push([cur.body.p[0], cur.body.p[1] + cur.body.h * 0.6, cur.body.p[2]]);
      damageEnemy(sim, cur, W.dps * ramp * dt * (i ? 0.7 : 1), { by: P.id, w: 'arc', how: 'arc' });
      if (cur.def.fly) cur.stagger = Math.max(cur.stagger, W.stun);
      let nx = null, nd = W.chainRange * W.chainRange;
      for (const e of sim.enemies) if (e.alive && !done.has(e.id)) { const dd = dist2(e.body.p, cur.body.p); if (dd < nd) { nd = dd; nx = e; } }
      cur = nx;
    }
  } else {
    const wh = sim.world.raycast(eye[0], eye[1], eye[2], d[0], d[1], d[2], W.range);
    chain.push(wh ? [wh.x, wh.y, wh.z] : [eye[0] + d[0] * W.range, eye[1] + d[1] * W.range, eye[2] + d[2] * W.range]);
  }
  P.rec[0] += (sim.rng.next() - 0.5) * 0.002; P.rec[1] += (sim.rng.next() - 0.5) * 0.003;
  if (sim.tick % 3 === 0) sim.emit({ t: 'beam', who: P.id, p: eye, chain, hit: !!best });
  if (sim.tick % 20 === 0) sim.noise(eye, 25, P.id);
}

// a hand weapon: everything in front of the player, silent, and deadly from behind
function swing(sim, P, W) {
  const b = P.body, d = aimDir(b.yaw, b.pitch), eye = [b.p[0], b.p[1] + b.eye, b.p[2]], hit = [];
  for (const e of sim.enemies) {
    if (!e.alive || e.spawnT > 0) continue; const q = sim.rewind?.get(e.id) || e.body.p, dx = q[0] - b.p[0], dz = q[2] - b.p[2], dl = Math.hypot(dx, dz) || 0.01; if (dl > W.range + e.body.r || Math.abs(q[1] - b.p[1]) > 2) continue;
    if (dl > 0.9 && (dx * d[0] + dz * d[2]) / dl / Math.max(0.3, Math.hypot(d[0], d[2])) < W.cone) continue; if (!sim.world.los(eye[0], eye[1], eye[2], q[0], q[1] + e.body.h * 0.6, q[2])) continue;
    const sneak = !e.aware && !e.boss, dir = [dx / dl, 0, dz / dl]; if (W.breaksShield && e.shieldHp > 0) { e.shieldHp = 0; sim.emit({ t: 'shieldbreak', e: e.id, p: [...e.body.p] }); }
    damageEnemy(sim, e, W.dmg * (sneak ? W.sneak : 1), { by: P.id, w: W.id, dir, knock: W.knock, up: W.up, melee: true, how: 'melee', p: [q[0], q[1] + e.body.h * 0.65, q[2]] }); hit.push(e.id);
  }
  for (const pr of sim.props) { if (pr.dead) continue; const dx = pr.p[0] - b.p[0], dz = pr.p[2] - b.p[2], dl = Math.hypot(dx, dz) || 0.01; if (dl < W.range + pr.r && (dx * d[0] + dz * d[2]) / dl > 0.5) { sim.damageProp(pr, W.dmg * 0.5, P.id); hit.push('p' + pr.id); } }
  const wh = hit.length ? null : sim.world.raycast(eye[0], eye[1], eye[2], d[0], d[1], d[2], W.range); if (wh) sim.emit({ t: 'impact', p: [wh.x, wh.y, wh.z], n: [wh.nx, wh.ny, wh.nz], mat: wh.box.mat, w: W.id });
  sim.emit({ t: 'swing', who: P.id, w: W.id, hit: hit.length, wall: wh ? 1 : 0, p: eye, d }); if (wh) sim.noise(eye, 10, P.id, W.id);
}

function doKick(sim, P) {
  const K = sim.D.weapons.kick, A = P.arsenal, b = P.body;
  A.kickT = K.cooldown;
  const d = aimDir(b.yaw, Math.min(b.pitch, 0.25)), eye = [b.p[0], b.p[1] + 1.0, b.p[2]];
  const hit = [];
  const mult = (P.char?.passive?.kickMult || 1) * (b.sliding ? 1.3 : 1);
  for (const e of sim.enemies) {
    if (!e.alive || e.spawnT > 0) continue;
    const dx = e.body.p[0] - b.p[0], dz = e.body.p[2] - b.p[2], dy = e.body.p[1] - b.p[1];
    const dl = Math.hypot(dx, dz); if (dl > K.range + e.body.r || Math.abs(dy) > 1.6) continue;
    const f = (dx * d[0] + dz * d[2]) / Math.max(0.01, dl); if (f < K.cone && dl > 0.9) continue;
    const dir = [dx / (dl || 1), 0, dz / (dl || 1)];
    if (e.shieldHp > 0) { e.shieldHp = 0; sim.emit({ t: 'shieldbreak', e: e.id, p: [...e.body.p] }); }
    damageEnemy(sim, e, K.dmg * mult, { by: P.id, w: 'kick', dir, knock: K.knock * mult, up: K.up * (e.st.float > 0 ? 0.3 : 1), ignoreShield: true, how: 'kick', p: [e.body.p[0], e.body.p[1] + 1, e.body.p[2]] });
    e.kickedBy = P.id; e.kickT = 1.2;
    hit.push(e.id);
  }
  // kicking props
  for (const pr of sim.props) { if (pr.dead) continue; const dx = pr.p[0] - b.p[0], dz = pr.p[2] - b.p[2], dl = Math.hypot(dx, dz); if (dl < K.range + pr.r && (dx * d[0] + dz * d[2]) / (dl || 1) > 0.4) { pr.v[0] += dx / dl * 12; pr.v[2] += dz / dl * 12; pr.v[1] += 4; pr.kicked = P.id; hit.push('p' + pr.id); } }
  if (sim.D.weapons.kick && P.ups.has('kickboom') && hit.length) sim.explode([eye[0] + d[0] * 1.5, eye[1], eye[2] + d[2] * 1.5], 3, 40, P.id, 'kick', 10);
  sim.emit({ t: 'kick', who: P.id, hit: hit.length, p: eye, d });
}
