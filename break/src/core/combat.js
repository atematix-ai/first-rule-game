// Shared combat maths: rays against enemies, damage, knockback, statuses, pickups.
import { raySphere, rayCapsuleY } from './physics.js';

// Hit volumes of an enemy (feet at e.body.p): body capsule + head sphere.
export function hitVolumes(e, at) {
  const s = e.scale, p = at || e.body.p, r = 0.3 * s * (e.def.id === 'brute' ? 1.25 : 1);
  if (e.def.orb) return { body: [p[0], p[1] - e.def.orb * 0.55, p[1] + e.def.orb * 0.55, p[2], e.def.orb * 0.62], head: [p[0], p[1] - 99, p[2], 0.01] };
  if (e.def.fly) return { body: [p[0], p[1] + 0.15, p[1] + 0.45, p[2], 0.32 * s + 0.15], head: [p[0], p[1] + 0.3, p[2], 0.18] };
  const h = e.body.h;
  return { body: [p[0], p[1] + r, p[1] + h * 0.8 - r * 0.5, p[2], r], head: [p[0] + e.lean[0] * 0.25, p[1] + h * 0.9, p[2] + e.lean[1] * 0.25, 0.15 * s] };
}

// Closest enemy along a ray before maxT. Returns {e, t, head} or null. skip: Set of ids to ignore.
export function rayEnemies(sim, o, d, maxT, skip) {
  let best = null;
  for (const e of sim.enemies) {
    if (!e.alive || e.spawnT > 0 || (skip && skip.has(e.id))) continue;
    const p = sim.rewind?.get(e.id) || e.body.p; // sim.rewind: co-op server only (where the shooter saw this enemy)
    // quick reject: distance from ray to enemy centre
    const cx = p[0] - o[0], cy = p[1] + 1 - o[1], cz = p[2] - o[2];
    const along = cx * d[0] + cy * d[1] + cz * d[2]; if (along < -2 || along > maxT + 2) continue;
    const px = cx - d[0] * along, py = cy - d[1] * along, pz = cz - d[2] * along;
    if (px * px + py * py + pz * pz > 9 * e.scale * e.scale) continue;
    const V = hitVolumes(e, p);
    const th = raySphere(o[0], o[1], o[2], d[0], d[1], d[2], V.head[0], V.head[1], V.head[2], V.head[3]);
    const tb = rayCapsuleY(o[0], o[1], o[2], d[0], d[1], d[2], V.body[0], V.body[1], V.body[2], V.body[3], V.body[4]);
    let t = -1, head = false;
    if (th >= 0 && (tb < 0 || th <= tb + 0.05)) { t = th; head = true; } else if (tb >= 0) t = tb;
    if (t >= 0 && t < maxT && (!best || t < best.t)) best = { e, t, head };
  }
  return best;
}

// Ray against players (for enemy projectiles). Returns {P, t} or null.
export function rayPlayers(sim, o, d, maxT, rad = 0.1) {
  let best = null; const G = sim.scav?.guest;
  for (const P of G ? [...sim.players, G] : sim.players) {
    if (!P.alive || P.down) continue;
    const b = P.body;
    const t = rayCapsuleY(o[0], o[1], o[2], d[0], d[1], d[2], b.p[0], b.p[1] + 0.4, b.p[1] + b.h - 0.3, b.p[2], b.r + rad);
    if (t >= 0 && t < maxT && (!best || t < best.t)) best = { P, t };
  }
  return best;
}

// Apply damage to an enemy. info: {by, w, dir, knock, up, head, p, how, status}
export function damageEnemy(sim, e, dmg, info = {}) {
  if (!e.alive || e.spawnT > 0) return 0;
  if (e.invuln) { sim.emit({ t: 'immune', e: e.id, p: info.p }); return 0; }
  if (e.type === 'engine' && !info.by) return 0; // only a player's choice breaks the engine
  if (e.link && info.how !== 'link') { const B = e.link; if (B.alive && !B.invuln) { B.hp = Math.max(1, B.hp - dmg); B.flash = 0.1; B.hitT = 0; sim.emit({ t: 'linkhit', e: e.id, b: B.id, p: info.p || [e.body.p[0], e.body.p[1] + 2, e.body.p[2]], to: [B.body.p[0], B.body.p[1] + 2.4, B.body.p[2]], dmg }); } }
  if (e.reflectAll && info.how !== 'link') {
    if (info.how === 'burn') dmg *= 0.25;
    else {
      const P = info.by != null ? sim.player(info.by) : null;
      if (P && P.alive && !P.down && !['rule', 'fall', 'wave', 'orbit'].includes(info.how)) { P.reflAcc = (P.reflAcc || 0) + dmg * 0.35; if (P.reflAcc >= 4) { damagePlayer(sim, P, P.reflAcc, [...e.body.p], { how: 'reflect' }); P.reflAcc = 0; } }
      sim.emit({ t: 'reflect', e: e.id, p: info.p || [e.body.p[0], e.body.p[1] + 2, e.body.p[2]], to: P ? [P.body.p[0], P.body.p[1] + 1.4, P.body.p[2]] : null, boss: true });
      if (!e.hinted && P) { e.hinted = true; sim.emit({ t: 'mirrorhint' }); }
      return 0;
    }
  }
  // the twin's mirror skin turns the first hit back, then cracks
  if (e.def.reflectFirst && !e.cracked && info.by != null && info.how !== 'burn') {
    e.cracked = true; const P = sim.player(info.by);
    if (P && P.alive && !P.down) damagePlayer(sim, P, Math.min(30, dmg * 0.5), [...e.body.p], { how: 'reflect' });
    sim.emit({ t: 'reflect', e: e.id, p: info.p || [e.body.p[0], e.body.p[1] + 1.2, e.body.p[2]], to: P ? [P.body.p[0], P.body.p[1] + 1.4, P.body.p[2]] : null, crack: true });
    return 0;
  }
  // the mirror district: a closed shell sends most of the hit back to whoever fired it. A kick cracks it open.
  if (e.shell && sim.rule?.id === 'reflect' && info.by != null && !['rule', 'burn', 'share', 'echo', 'reflect', 'fall', 'orbit'].includes(info.how)) {
    const R = sim.rule;
    if (info.how === 'melee' || info.how === 'kick' || info.w === 'kick' || info.melee) { e.shell = false; e.shellT = (R.on ?? 2.4) + 0.01; sim.emit({ t: 'shell', e: e.id, on: false, crack: true }); }
    else {
      const P = sim.player(info.by);
      if (P && P.alive && !P.down) { P.reflAcc = (P.reflAcc || 0) + dmg * (R.back ?? 0.3); if (P.reflAcc >= 4) { damagePlayer(sim, P, P.reflAcc, [...e.body.p], { how: 'reflect' }); P.reflAcc = 0; } }
      sim.emit({ t: 'reflect', e: e.id, p: info.p || [e.body.p[0], e.body.p[1] + 1.2, e.body.p[2]], to: P ? [P.body.p[0], P.body.p[1] + 1.4, P.body.p[2]] : null });
      dmg *= R.through ?? 0.25;
    }
  }
  // shield bearer blocks frontal hits
  if (e.shieldHp > 0 && info.dir && !info.ignoreShield) {
    const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
    const facing = -(info.dir[0] * fx + info.dir[2] * fz); // >0 if shot comes from the front
    if (facing > Math.cos(e.def.shieldArc / 2)) {
      e.shieldHp -= dmg * (info.shieldMult || 1); e.flash = 0.06;
      sim.emit({ t: 'block', e: e.id, p: info.p, w: info.w });
      if (e.shieldHp <= 0) sim.emit({ t: 'shieldbreak', e: e.id, p: [...e.body.p] });
      return 0;
    }
  }
  if (e.links && e.links.length && !info.ignoreLink) dmg *= 1 - (sim.D.enemies.list.find((x) => x.id === 'pylon')?.reduce ?? 0.8);
  if (info.head) dmg *= (e.def.headMult || 1) * (info.headMult || 1);
  if (!e.aware && e.st.silence > 0) dmg *= sim.D.powers.list.find((x) => x.id === 'silence').unawareMult;
  if (e.def.backMult && info.dir && info.how !== 'rule') { const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw); if (info.dir[0] * fx + info.dir[2] * fz > 0.35) { dmg *= e.def.backMult; info.back = true; } }
  dmg *= sim.mods.playerDmg;
  e.hp -= dmg; if (e.boss && e.hp < 1) e.hp = 1; e.flash = 0.08; e.lastHitBy = info.by; e.hitT = 0;
  sim.onHit?.(e, dmg, info);
  if (info.dir && info.knock) {
    const k = info.knock * (e.def.id === 'brute' ? 0.25 : 1) / Math.max(0.6, e.scale);
    e.body.v[0] += info.dir[0] * k; e.body.v[2] += info.dir[2] * k; e.body.v[1] += (info.up || 0) / Math.max(0.6, e.scale);
    if (k > 7 || info.up > 3) { e.state = 'air'; e.airT = 0; e.body.onGround = false; e.spin = (sim.rng.next() - 0.5) * 10; }
    else if (k > 2.5) { e.stagger = Math.max(e.stagger, 0.18 + k * 0.02); }
  }
  if (!e.aware) alertEnemy(sim, e, info.by);
  const killed = e.hp <= 0;
  sim.emit({ t: 'hit', e: e.id, p: info.p || [e.body.p[0], e.body.p[1] + 1.2, e.body.p[2]], dmg: Math.round(dmg), head: !!info.head, back: !!info.back, kill: killed, w: info.w, who: info.by, how: info.how });
  if (killed) killEnemy(sim, e, info, -e.hp);
  return dmg;
}

export function killEnemy(sim, e, info = {}, overkill = 0) {
  if (!e.alive) return;
  e.alive = false; e.deadT = 0;
  const v = [...e.body.v];
  if (info.dir) { const k = Math.min(18, 4 + (info.knock || 0) * 0.6); v[0] += info.dir[0] * k; v[1] += 2 + (info.up || 0) * 0.5; v[2] += info.dir[2] * k; }
  sim.emit({ t: 'kill', e: e.id, type: e.type, p: [...e.body.p], v, by: info.by, head: !!info.head, how: info.how || info.w, scale: e.scale, burning: e.st.burn > 0, h: e.body.h });
  sim.stats.kills++;
  sim.onKill?.(e, info, overkill);
  // drops
  const D = sim.D.weapons.ammoDrop;
  dropPickup(sim, 'shard', e.body.p, e.def.shards || 3);
  const needHp = sim.players.some((P) => P.alive && P.hp < P.maxHp * 0.5);
  if (needHp && sim.rng.chance(0.45)) dropPickup(sim, 'health', e.body.p, 1);
  else if (sim.rng.chance(D.chance)) dropPickup(sim, 'ammo', e.body.p, 1);
}

export function dropPickup(sim, kind, p, n) {
  for (let i = 0; i < (kind === 'shard' ? Math.min(n, 6) : n); i++) {
    const a = sim.rng.next() * 6.283, s = 1.5 + sim.rng.next() * 2.5;
    sim.pickups.push({ id: sim.nextId++, kind, amt: kind === 'shard' ? Math.ceil(n / Math.min(n, 6)) : 1, p: [p[0], p[1] + 1, p[2]], v: [Math.cos(a) * s, 3 + sim.rng.next() * 3, Math.sin(a) * s], t: 0 });
  }
}

export function alertEnemy(sim, e, by) {
  if (e.aware) return;
  e.aware = true; e.alertT = 0;
  e.target = by && sim.player(by) ? by : nearestPlayer(sim, e.body.p)?.id;
  sim.emit({ t: 'alert', e: e.id, p: [...e.body.p] });
  // tell friends nearby
  const R = sim.D.enemies.squad.alertRadius;
  for (const o of sim.enemies) if (o.alive && !o.aware && o !== e && dist2(o.body.p, e.body.p) < R * R && !(o.st.silence > 0)) { o.aware = true; o.alertT = -0.3 - sim.rng.next() * 0.4; o.target = e.target; }
}

export function nearestPlayer(sim, p, needLos = false) {
  let best = null, bd = 1e9;
  for (const P of sim.players) {
    if (!P.alive || P.down) continue;
    const d = dist2(P.body.p, p); if (d < bd) { if (needLos && !sim.world.los(p[0], p[1] + 1.5, p[2], P.body.p[0], P.body.p[1] + 1.5, P.body.p[2])) continue; bd = d; best = P; }
  }
  return best;
}

// Damage to a player. from: world position of the source (for direction indicator)
export function damagePlayer(sim, P, dmg, from, info = {}) {
  if (P.isStruct) return sim.night?.hitStruct(P.s, dmg, from); if (P.isGuest) return P.hurt(dmg * sim.mods.enemyDmg, from);
  if (!P.alive || P.down || P.invuln > 0 || sim.opts.god) return;
  dmg *= sim.mods.enemyDmg * ((P.mercyT || 0) > 0 ? 0.5 : 1) * ((P.guardT || 0) > sim.time ? 0.4 : 1);
  if (P.armor > 0) { const k = Math.min(P.armor, dmg * sim.D.loot.use.armorSoak); P.armor -= k; dmg -= k; if (P.armor <= 0) { P.armor = 0; sim.emit({ t: 'platebreak', who: P.id }); } }
  P.hp -= dmg; P.regenT = 0; P.hurtT = 0;
  sim.emit({ t: 'pdmg', who: P.id, dmg, from, how: info.how });
  if (P.hp <= 0) {
    P.hp = 0;
    const others = sim.players.filter((o) => o !== P && o.alive && !o.down);
    if (others.length) { P.down = true; P.downT = sim.D.balance.player.downedTime; P.reviveP = 0; sim.emit({ t: 'pdown', who: P.id }); }
    else { P.alive = false; P.respawnT = sim.D.balance.player.respawnTime; sim.stats.deaths++; sim.emit({ t: 'pdeath', who: P.id }); for (const o of sim.players) if (o.down) { o.down = false; o.alive = false; o.respawnT = P.respawnT; } }
  }
}

export const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
export const dist2xz = (a, b) => (a[0] - b[0]) ** 2 + (a[2] - b[2]) ** 2;
