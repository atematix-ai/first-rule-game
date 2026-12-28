// Stolen rules (powers), their zones, statuses and combos. Also the district rule that applies
// to everyone (district 1: whoever stands still burns).
import { damageEnemy, damagePlayer, dist2, dist2xz, alertEnemy } from './combat.js';
import { ignite } from './enemies.js';
import { aimDir } from './weapons.js';

export function makePowers(D, owned = []) {
  const S = {}; for (const p of D.powers.list) S[p.id] = { owned: owned.includes(p.id), cd: 0 };
  return S;
}

export function stepPowers(sim, P, inp, dt) {
  const pr = inp._p, keys = { p1: 'burn', p2: 'silence', p3: 'float', p4: 'mirror' };
  for (const k in P.pw) P.pw[k].cd = Math.max(0, P.pw[k].cd - dt);
  for (const [key, id] of Object.entries(keys)) if (pr[key]) cast(sim, P, id);
}

export function cast(sim, P, id) {
  const S = P.pw[id], def = sim.D.powers.list.find((x) => x.id === id);
  if (!S || !S.owned) { sim.emit({ t: 'nopower', who: P.id, id }); return false; }
  if (S.cd > 0) { sim.emit({ t: 'cooldown', who: P.id, id }); return false; }
  const durMult = P.ups.has('longrule') ? 1.4 : 1;
  // two rules (upgrade): the first cast leaves a quick second one; the second pays the full wait
  if (P.ups.has('double') && !S.dbl) { S.cd = 0.5; S.dbl = true; } else { S.cd = def.cooldown; S.dbl = false; }
  const b = P.body, eye = [b.p[0], b.p[1] + b.eye, b.p[2]], d = aimDir(b.yaw, b.pitch);
  let at = eye;
  if (def.range) {
    const h = sim.world.raycast(eye[0], eye[1], eye[2], d[0], d[1], d[2], def.range);
    at = h ? [h.x + h.nx * 0.2, h.y + h.ny * 0.2, h.z + h.nz * 0.2] : [eye[0] + d[0] * def.range, eye[1] + d[1] * def.range, eye[2] + d[2] * def.range];
    // zones sit on the floor under the aim point
    if (def.cast === 'zone' || def.cast === 'dome') { const fy = sim.world.floorAt(at[0], at[2], 0.3, at[1] + 0.5); if (fy != null) at[1] = fy; }
  }
  const z = { id: sim.nextId++, kind: id, p: at, r: def.radius || def.width || 3, t: (def.duration || 1) * durMult, dur: (def.duration || 1) * durMult, owner: P.id, stored: 0, d: [d[0], 0, d[2]] };
  if (id === 'float') {
    for (const e of sim.enemies) if (e.alive && dist2(e.body.p, at) < z.r * z.r) floatEnemy(sim, e, z, def);
    for (const pr of sim.props) if (!pr.dead && dist2(pr.p, at) < z.r * z.r) { pr.float = z.t; pr.floatY = pr.p[1] + def.lift + sim.rng.next() * 2; pr.floatBy = P.id; }
  }
  if (id === 'mirror') { z.mult = def.reflectMult; z.markTime = def.markTime; z.r = 2.2; }
  sim.zones.push(z);
  sim.emit({ t: 'power', who: P.id, id, p: at, r: z.r, dur: z.t, zid: z.id }); sim.lastPower = { who: P.id, id };
  sim.stats.powers = (sim.stats.powers || 0) + 1;
  return true;
}
function floatEnemy(sim, e, z, def) {
  e.st.float = z.t; e.floatY = e.body.p[1] + def.lift + sim.rng.next() * 1.5; e.floatBy = z.owner; e.body.v[1] = 6; e.body.onGround = false;
  e.spin = (sim.rng.next() - 0.5) * 2; e.tele = 0; e.charging = 0; e.burst = 0;
  checkCombos(sim, e, 'float', z.owner);
}

export function stepZones(sim, dt) {
  const PB = sim.P_burn, keep = [];
  for (const z of sim.zones) {
    z.t -= dt;
    if (z.kind === 'burn') {
      for (const e of sim.enemies) {
        if (!e.alive || e.spawnT > 0 || dist2xz(e.body.p, z.p) > z.r * z.r || Math.abs(e.body.p[1] - z.p[1]) > 4) continue;
        e.st.panic = Math.max(e.st.panic, 0.35);
        const still = e.st.float > 0 || e.stagger > 0 || e.pinned || e.hitT < 0.3 || e.tele > 0 || Math.hypot(e.body.v[0], e.body.v[2]) < PB.stillSpeed; // a hit or a wind-up plants the feet
        e.st.heat += dt / PB.heatTime * (still ? 1 : PB.moveHeat ?? 0.3); // moving only slows the burn, it does not stop it
        if (e.st.heat >= 1) ignite(sim, e, z.owner);
      }
    } else if (z.kind === 'silence') {
      for (const e of sim.enemies) if (e.alive && dist2(e.body.p, z.p) < z.r * z.r) { if (e.st.silence <= 0) checkCombos(sim, e, 'silence', z.owner); e.st.silence = 0.3; }
      // vacuum combo: floating enemies inside get pulled to the centre
      for (const e of sim.enemies) if (e.alive && e.st.float > 0 && e.vacuum === z.id) { const k = dt * 3; e.body.p[0] += (z.p[0] - e.body.p[0]) * k; e.body.p[2] += (z.p[2] - e.body.p[2]) * k; e.floatY = z.p[1] + 3.5; }
      if (z.t <= 0) releaseSilence(sim, z);
    } else if (z.kind === 'mirror') {
      const P = sim.player(z.owner); if (P) { const f = aimDir(P.body.yaw, 0); z.d = [f[0], 0, f[2]]; z.p = [P.body.p[0] + f[0] * 0.8, P.body.p[1] + 1.2, P.body.p[2] + f[2] * 0.8]; }
      for (const e of sim.enemies) if (e.alive && dist2(e.body.p, z.p) < 2.2 * 2.2 && e.anim === 'windup') { e.tele = 0; e.stagger = 0.6; const dx = e.body.p[0] - z.p[0], dz = e.body.p[2] - z.p[2], dl = Math.hypot(dx, dz) || 1; e.body.v[0] += dx / dl * 9; e.body.v[2] += dz / dl * 9; }
    } else if (z.kind === 'shock') {
      if (sim.tick % 6 === 0) for (const e of sim.enemies) if (e.alive && !e.boss && dist2xz(e.body.p, z.p) < z.r * z.r && e.body.onGround && Math.abs(e.body.p[1] - z.p[1]) < 1.2) { damageEnemy(sim, e, 9, { by: z.owner, how: 'shock' }); e.stagger = Math.max(e.stagger, 0.35); }
    } else if (z.kind === 'fire') {
      // enemy fire field: hurts players standing in it
      if (sim.tick % 10 === 0) for (const P of sim.players) if (P.alive && !P.down && dist2xz(P.body.p, z.p) < z.r * z.r && Math.abs(P.body.p[1] - z.p[1]) < 1.2) damagePlayer(sim, P, z.dps / 6, z.p, { how: 'fire' });
      if (z.friendly && sim.tick % 10 === 0) for (const e of sim.enemies) if (e.alive && dist2xz(e.body.p, z.p) < z.r * z.r) ignite(sim, e, z.owner);
    }
    if (z.t > 0) keep.push(z); else sim.emit({ t: 'zoneEnd', zid: z.id, kind: z.kind });
  }
  sim.zones = keep;
  // combos that run every tick
  for (const e of sim.enemies) {
    if (!e.alive) continue;
    if (e.sun && e.st.burn > 0 && e.st.mirror > 0 && sim.tick % 6 === 0) {
      let tgt = null, bd = 144; for (const o of sim.enemies) if (o !== e && o.alive) { const d2 = dist2(o.body.p, e.body.p); if (d2 < bd) { bd = d2; tgt = o; } }
      if (tgt) { damageEnemy(sim, tgt, sim.combo('sun').beamDps * 0.1, { by: e.burnBy, how: 'sun' }); sim.emit({ t: 'sunbeam', a: [e.body.p[0], e.body.p[1] + 1.2, e.body.p[2]], b: [tgt.body.p[0], tgt.body.p[1] + 1.2, tgt.body.p[2]] }); if (sim.rng.chance(0.2)) ignite(sim, tgt, e.burnBy); }
    }
  }
}
function releaseSilence(sim, z) {
  const def = sim.D.powers.list.find((x) => x.id === 'silence');
  const dmg = Math.min(def.releaseMax, 30 + z.stored * def.storePerShot);
  sim.emit({ t: 'boom', p: z.p, r: z.r, dmg });
  for (const e of sim.enemies) if (e.alive && dist2(e.body.p, z.p) < z.r * z.r) {
    const dx = e.body.p[0] - z.p[0], dz = e.body.p[2] - z.p[2], dl = Math.hypot(dx, dz) || 1;
    damageEnemy(sim, e, dmg, { by: z.owner, how: 'boom', dir: [dx / dl, 0, dz / dl], knock: def.releaseKnock, up: 4 });
  }
}

// When an enemy gets a new status, fire any combo it now qualifies for (once per enemy per combo).
export function checkCombos(sim, e, got, by) {
  if (!e.alive) return;
  const st = e.st, has = { burn: st.burn > 0, silence: st.silence > 0, float: st.float > 0, mirror: st.mirror > 0 }; has[got] = true;
  const n = Object.values(has).filter(Boolean).length;
  e.combos = e.combos || new Set();
  const amp = sim.players.find((P) => P.id === by)?.ups.has('combo') ? 1.6 : 1;
  const fire = (id) => { if (e.combos.has(id)) return false; e.combos.add(id); sim.emit({ t: 'combo', id, e: e.id, p: [...e.body.p], by }); sim.stats.combos = (sim.stats.combos || 0) + 1; return true; };
  if (n >= 3 && fire('shatter')) { const c = sim.combo('shatter'); damageEnemy(sim, e, 9999, { by, how: 'shatter' }); sim.explode(e.body.p, c.radius, c.dmg * amp, by, 'shatter', 14); return; }
  if (has.float && has.burn && fire('meteor')) e.meteor = true;
  if (has.silence && has.burn) fire('pyre');
  if (has.float && has.mirror) { if (fire('orbit')) e.orbit = true; }
  if (has.silence && has.float && fire('vacuum')) { const z = sim.zones.find((z) => z.kind === 'silence' && dist2(z.p, e.body.p) < z.r * z.r * 1.2); if (z) { e.vacuum = z.id; z.vac = (z.vac || 0) + 1; } }
  if (has.mirror && has.burn && fire('sun')) e.sun = true;
  if (has.silence && has.mirror && fire('echo')) e.echo = true;
}

// District rule applied to everyone in the level (players and clones).
export function stepDistrictRule(sim, dt) {
  // the System's heart cycles through the four stolen rules; the sky shows which one is on
  const RB = sim.ruleBase;
  if (RB?.id === 'shift' && !sim.mission?.cine && !sim.ruleHold) {
    sim.shiftT = (sim.shiftT || 0) + dt;
    if (sim.shiftT > (RB.period || 30)) { sim.shiftT = 0; sim.shiftI = ((sim.shiftI || 0) + 1) % RB.cycle.length; sim.setRule(RB.cycle[sim.shiftI]); }
    if (sim.shiftT > (RB.period || 30) - 4 && !sim.shiftWarn) { sim.shiftWarn = true; sim.emit({ t: 'rulewarnshift', next: RB.cycle[((sim.shiftI || 0) + 1) % RB.cycle.length] }); }
    if (sim.shiftT < 1) sim.shiftWarn = false;
  }
  const R = sim.rule; if (!R) return;
  if (R.id === 'sound') { // every loud shot fills the bell; when it is full it rings and calls a wave
    sim.tollCd -= dt;
    sim.noiseLvl = Math.max(0, sim.noiseLvl - (R.decay ?? 0.06) * dt);
    if (sim.noiseLvl >= 1 && sim.tollCd <= 0 && !sim.mission?.boss) {
      sim.noiseLvl = 0.2; sim.tollCd = R.cooldown ?? 8;
      for (const e of sim.enemies) if (e.alive && !e.aware && e.st.silence <= 0) { const P = sim.players.find((p) => p.alive); if (P) alertEnemy(sim, e, P.id); }
      sim.mission?.toll?.(R);
      sim.emit({ t: 'toll' });
    }
    return;
  }
  if (R.id === 'reflect') { // mirror shells open and close on every clone; a hit on a closed shell comes back
    for (const e of sim.enemies) {
      if (!e.alive || e.boss || e.spawnT > 0) continue;
      if (e.shellT === undefined) e.shellT = sim.rng.range(0, R.cycle ?? 6);
      e.shellT += dt; const c = R.cycle ?? 6, on = (R.on ?? 2.4);
      const was = e.shell; e.shell = (e.shellT % c) < on;
      if (e.shell !== was) sim.emit({ t: 'shell', e: e.id, on: e.shell });
    }
    return;
  }
  if (R.id === 'still') {
    for (const P of sim.players) {
      if (!P.alive || P.down) { P.heat = 0; continue; }
      const sp = Math.hypot(P.body.v[0], P.body.v[2]);
      const still = sp < R.stillSpeed && !P.body.mantle && P.safeT <= 0;
      const prev = P.heat;
      P.heat = still ? Math.min(1.25, P.heat + dt / R.playerHeatTime) : Math.max(0, P.heat - dt * R.cool);
      if (prev < 0.35 && P.heat >= 0.35) sim.emit({ t: 'rulewarn', who: P.id });
      if (P.heat >= 1) { P.ruleAcc = (P.ruleAcc || 0) + R.dps * dt; if (P.ruleAcc >= 4) { damagePlayer(sim, P, P.ruleAcc, P.body.p, { how: 'rule' }); P.ruleAcc = 0; } }
    }
    for (const e of sim.enemies) {
      if (!e.alive || e.spawnT > 0 || e.def.id === 'pylon' || e.boss) continue;
      if (e.demo && !sim.players.some((P) => P.alive && dist2(P.body.p, e.body.p) < 15 * 15)) continue;
      const still = e.stagger > 0 || e.pinned || (e.body.onGround && Math.hypot(e.body.v[0], e.body.v[2]) < R.stillSpeed);
      e.still = still ? e.still + dt : Math.max(0, e.still - dt * 2);
      if (e.still > R.enemyHeatTime && e.st.burn <= 0) { ignite(sim, e, null); sim.emit({ t: 'rulekill', e: e.id }); }
    }
  }
}

// Explosions shared by weapons, combos, barrels and enemy bombs.
export function explode(sim, p, r, dmg, by, how, knock = 10, fire = 0) {
  sim.emit({ t: 'explode', p: [...p], r, how });
  const enemyOwned = by === 'enemy';
  for (const e of sim.enemies) {
    if (!e.alive || enemyOwned) continue;
    const d = Math.sqrt(dist2(e.body.p.map((v, i) => i === 1 ? v + 1 : v), p)); if (d > r) continue;
    const k = 1 - d / r * 0.6, dx = e.body.p[0] - p[0], dz = e.body.p[2] - p[2], dl = Math.hypot(dx, dz) || 1;
    damageEnemy(sim, e, dmg * k, { by, how, dir: [dx / dl, 0, dz / dl], knock: knock * k, up: 4 * k, ignoreShield: true });
    if (how === 'meteor' || how === 'barrel') ignite(sim, e, by);
  }
  if (enemyOwned) for (const P of sim.players) {
    if (!P.alive || P.down) continue; const d = Math.sqrt(dist2([P.body.p[0], P.body.p[1] + 1, P.body.p[2]], p)); if (d > r) continue;
    damagePlayer(sim, P, dmg * (1 - d / r * 0.6), p, { how });
  }
  for (const pr of sim.props) { if (pr.dead) continue; const d = Math.sqrt(dist2(pr.p, p)); if (d < r * 1.3 && d > 0.01) { pr.v[0] += (pr.p[0] - p[0]) / d * knock * 0.8; pr.v[1] += 5; pr.v[2] += (pr.p[2] - p[2]) / d * knock * 0.8; if (pr.hp != null && how !== 'barrel' || d < r * 0.7) sim.damageProp(pr, dmg * 0.5, by); } }
  if (fire) sim.zones.push({ id: sim.nextId++, kind: 'fire', p: [...p], r: Math.min(fire, r), t: 4, dur: 4, owner: by, dps: enemyOwned ? 14 : 0, friendly: !enemyOwned });
  sim.noise(p, 40, by);
}
