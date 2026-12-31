// Mission runner for a district: walks the beat script in data/districts/<id>.json space by
// space, and owns everything a district adds on top of the arena sim:
//   groups (geometry that falls / opens / appears), shootable set pieces (signs, ropes,
//   junction boxes), zip lines, a freight lift, a chasing fire wall, a defence hold,
//   pits, weapon pickups, the pacing filler (never more than ~15 s without a fight),
//   objectives (near goal + far goal) and subtitles.
// Pure logic. Emits events; renderer/HUD/audio read `sim.mission` state.
import { spawnEnemy, ignite } from './enemies.js';
import { damageEnemy, damagePlayer, dist2, dist2xz } from './combat.js';
import { giveWeapon, switchWeapon } from './weapons.js';
import { EVENTS as E1 } from './events_d1.js';
import { EVENTS as E2 } from './events_d2.js';
import { EVENTS as E3 } from './events_d3.js';
import { EVENTS as E4 } from './events_d4.js';
import { EVENTS as E5 } from './events_d5.js';
import { Boss } from './boss.js';
import { BOSSES } from './bosses.js';
const EVENTS = { ...E1, ...E2, ...E3, ...E4, ...E5 };

export class Mission {
  constructor(sim, L) {
    this.sim = sim; this.L = L; this.def = L.data;
    this.spaces = this.def.spaces.map((s) => ({ id: s.id, name: s.name, beats: s.beats || [], ...(s.back ? { back: s.back } : {}) }));
    this.si = 0; this.bi = 0; this.wait = null; this.t = 0; this.beatT = 0;
    this.goal = null; this.far = this.def.far || null; this.say = []; this.calmT = 0; this.idleT = 0; this.fillers = 0;
    this.spawned = new Set(); this.spawners = []; this.kills0 = 0; this.hold = null; this.fw = null; this.boss = null; this.done = false;
    this.flags = {}; this.hit = {}; this.taken = null; this.zipUsed = false; this.cine = null; this.timeline = [];
    this.marks = L.marks; this.routes = {};
    for (const m of this.marks) if (m.t === 'route') (this.routes[m.space] ||= []).push(m);
    for (const k in this.routes) this.routes[k].sort((a, b) => a.k - b.k);
    // set pieces
    this.zips = this.marks.filter((m) => m.t === 'zip');
    this.pits = this.marks.filter((m) => m.t === 'pit');
    this.elevs = this.marks.filter((m) => m.t === 'elev').map((m) => this.makeElev(m));
    for (const b of sim.world.boxes) {
      if (b.sign) sim.shootables.set(b.id, { hit: (s) => this.dropSign(b) });
      if (b.rope) sim.shootables.set(b.id, { hit: (s, dmg, P) => this.burnAwning(b.rope, P?.id) });
      if (b.jbox) sim.shootables.set(b.id, { hit: (s, dmg, P) => this.shockPuddle(b.jbox, P?.id, b) });
      // generic: a box with shoot:'<event>' runs that set-piece event once when shot (chains, valves, cables)
      if (b.shoot) sim.shootables.set(b.id, { hit: (s, dmg, P) => { if (this.flags['shot_' + b.shoot] || b.dead) return; this.flags['shot_' + b.shoot] = true; b.dead = true; b.shootable = false; this.log('shot ' + b.shoot); EVENTS[b.shoot]?.(this, { by: P?.id }); this.emit({ t: 'set', id: b.shoot }); } });
    }
    // a chapter start (menu "continue" / tests): begin at a later space, at its first checkpoint
    const s0 = sim.opts.space ? Math.max(0, this.spaces.findIndex((s) => s.id === sim.opts.space)) : 0;
    if (s0 > 0) { const cp = this.marks.find((m) => m.t === 'checkpoint' && m.space === this.spaces[s0].id); if (cp) sim.checkpoint = cp; this.startCp = cp; }
    this.enterSpace(s0);
  }
  get space() { return this.spaces[this.si]; }
  mark(t, id) { return this.marks.find((m) => m.t === t && (m.id === id || m.tag === id) && (!id || true)); }
  markById(id) { return this.marks.find((m) => m.id === id); }
  tagged(tag) { return this.marks.filter((m) => m.tag === tag); }
  emit(e) { this.sim.emit(e); }
  log(what) { this.timeline.push([Math.round(this.sim.time * 10) / 10, this.space?.id, what]); }

  enterSpace(i) {
    this.si = i; this.bi = 0; this.wait = null; this.beatT = 0;
    if (i >= this.spaces.length) { this.done = true; this.emit({ t: 'mission', what: 'done' }); return; }
    this.keepUp(i); this.log('enter'); this.emit({ t: 'space', id: this.space.id, name: this.space.name, i });
  }

  // the opera's rule: the bell rang, a wave comes from the doors of this space that are out of sight
  toll(R) {
    const sp = this.space?.id, P = this.alivePlayers()[0]; if (!P) return;
    const marks = this.marks.filter((m) => m.t === 'spawn' && m.space === sp && !m.perch && dist2(m.p, P.body.p) > 8 * 8);
    if (!marks.length) return;
    this.tolls = (this.tolls || 0) + 1;
    const alive = this.sim.enemies.filter((e) => e.alive && !e.boss).length;
    if (alive >= (R.cap ?? 7)) return; // the hall is already full: the bell only wakes them
    const mix = {}; for (const [t, n] of R.wave || [['runner', 3]]) mix[t] = n;
    if (R.callerEvery && this.tolls % R.callerEvery === 0) mix.caller = 1;
    this.spawners.push({ b: { mix, aware: true }, marks, q: Object.entries(mix).flatMap(([t, n]) => Array(Math.round(n * this.sim.mods.spawn)).fill(t)), t: 0.6, every: 0.4 });
    if (!this.tolled) { this.tolled = true; this.emit({ t: 'say', key: 'd2_toll_first', who: this.sim.D.story?.lines?.d2_toll_first?.who, text: this.sim.D.story?.lines?.d2_toll_first?.ar }); }
  }
  // never respawn behind a running fire wall: take the nearest checkpoint or route point ahead of it
  safeSpawn(cp) {
    const F = this.fw; if (!F || F.stop || !cp) return null;
    const ahead = (p) => (p[0] - F.a[0]) * F.dir[0] + (p[2] - F.a[2]) * F.dir[2] - F.s;
    if (ahead(cp.p) > 8) return null;
    const sp = this.space.id, cand = this.marks.filter((m) => (m.t === 'checkpoint' || m.t === 'route') && m.space === sp && ahead(m.p) > 8).sort((a, b) => ahead(a.p) - ahead(b.p));
    const m = cand[0]; if (!m) return null;
    return { p: [m.p[0], m.p[1] + 0.1, m.p[2]], yaw: Math.atan2(-F.dir[0], -F.dir[2]) };
  }
  // ---------------------------------------------------------------- main step
  step(dt) {
    const sim = this.sim; this.t += dt; this.beatT += dt; this.calmT = Math.max(0, this.calmT - dt);
    if (this.cine) { this.cine.t += dt; if (this.cine.t >= this.cine.dur || this.cine.skip) { this.emit({ t: 'cineEnd', id: this.cine.id }); this.cine = null; } else return; }
    // triggers latch; the district runs toward -z, so a player who got past one (fell, jumped a gap) set it off too
    for (const m of this.trigs ||= this.marks.filter((x) => x.t === 'trig')) if (!this.hit[m.id] && this.alivePlayers().some((P) => (dist2xz(P.body.p, m.p) < (m.r || 4) ** 2 && Math.abs(P.body.p[1] - m.p[1]) < 3) || (m.space === this.space?.id && !this.boss && P.body.p[2] < m.p[2] - (m.r || 4) - 5 && Math.abs(P.body.p[0] - m.p[0]) < 30 && (!m.lvl || P.body.p[1] > m.p[1] - 2)))) this.hit[m.id] = this.sim.time;
    this.stepSpawners(dt); this.stepZip(dt); this.stepElevs(dt); this.stepFirewall(dt); this.stepPits(); this.stepWind(dt); this.stepHold(dt); this.stepTimers(dt);
    if (this.tickers?.length) this.tickers = this.tickers.filter((f) => !f(dt));
    this.boss?.step(dt); if (this.space.back) this.stepBack(dt); this.stepPast(dt);
    this.stepFiller(dt);
    // run beats until one blocks
    for (let guard = 0; guard < 20 && !this.done; guard++) {
      if (this.wait) { if (!this.waitDone(this.wait, dt)) break; this.wait = null; }
      const beats = this.space.beats;
      if (this.bi >= beats.length) { this.enterSpace(this.si + 1); continue; }
      const b = beats[this.bi++]; this.beatT = 0;
      this.run(b);
      if (this.cine) break; // a cinematic holds the script until it ends
    }
  }

  run(b) {
    const sim = this.sim;
    if (b.wait) { this.wait = { ...b, t0: sim.time, k0: sim.stats.kills }; return; }
    switch (b.do) {
      case 'goal': this.goal = { text: b.text, p: this.markById(b.at)?.p || null, id: b.at }; this.emit({ t: 'goal', text: b.text }); this.log('goal ' + b.at); break;
      case 'say': this.later(b.delay || 0, () => { const line = sim.D.story?.lines?.[b.line]; this.emit({ t: 'say', key: b.line, who: line?.who, text: line?.ar }); }); break;
      case 'spawn': this.addSpawner(b); break;
      case 'demo': this.demo(b); break;
      case 'event': if (this.flags['shot_' + b.id]) break; this.flags['shot_' + b.id] = true; this.log('event ' + b.id); EVENTS[b.id]?.(this, b); this.emit({ t: 'set', id: b.id }); break;
      case 'firewall': this.later(b.delay || 0, () => this.startFirewall(b)); break;
      case 'firewall_stop': if (this.fw) { this.fw.stop = true; this.emit({ t: 'fwstop' }); } this.fw = null; break;
      case 'hold': this.hold = { ...b, p: 0, wi: 0, trig: this.markById(b.trig) }; this.emit({ t: 'hold', on: true }); this.wait = { wait: 'hold' }; break;
      case 'pickup': { const m = this.markById(b.at); const k = { id: sim.nextId++, kind: 'weapon', w: b.weapon, p: [...m.p], v: [0, 0, 0], t: -999, fixed: true }; sim.pickups.push(k); this.taken = null; this.wait = { wait: 'taken', w: b.weapon }; this.emit({ t: 'wpickup', id: k.id, w: b.weapon, p: k.p }); break; }
      case 'reward': this.reward(b); break;
      case 'calm': this.calmT = b.s; break;
      case 'checkpoint': { const m = this.markById(b.at); if (m) sim.checkpoint = m; break; }
      case 'boss': this.boss = new (BOSSES[b.id] || Boss)(sim, this, b.id); this.wait = { wait: 'boss' }; this.log('boss');
        if (b.cine) { this.cine = { id: b.cine, t: 0, dur: sim.opts.fastCine ? 0.01 : b.cineDur || 4 }; this.emit({ t: 'cine', id: b.cine, dur: this.cine.dur }); } // he is already there when the camera finds him
        break;
      case 'cine': if (b.id.includes('{ending}')) b = { ...b, id: b.id.replace('{ending}', this.flags.endingBase || 'mine') }; this.cine = { id: b.id, t: 0, dur: sim.opts.fastCine ? 0.01 : b.dur || 8 }; this.emit({ t: 'cine', id: b.id, dur: this.cine.dur }); this.log('cine ' + b.id); break;
      case 'end': this.done = true; this.log('end'); this.emit({ t: 'mission', what: 'done' }); break;
    }
  }
  waitDone(w, dt) {
    const sim = this.sim, alive = this.alivePlayers();
    const past = this.pastT >= 8 && ['trig', 'clear', 'kills', 'height', 'route', 'zip'].includes(w.wait), timeout = past || (w.timeout && sim.time - w.t0 > w.timeout);
    if (past) return true;
    switch (w.wait) {
      case 'trig': { const m = this.markById(w.id); if (!m) return true; if (this.hit[w.id] != null) return true; return w.or === 'clear' ? this.cleared() && sim.time - w.t0 > 1 : false; }
      case 'clear': return timeout || (this.cleared() && this.spawners.length === 0);
      case 'kills': return sim.stats.kills - w.k0 >= w.n || timeout;
      case 'time': return sim.time - w.t0 >= w.s;
      case 'taken': return this.taken === w.w;
      case 'hold': return !this.hold;
      case 'boss': return !this.boss || this.boss.dead;
      case 'zip': return this.zipUsed || timeout;
      case 'flag': return !!this.flags[w.id] || timeout;
      case 'height': return alive.some((P) => P.body.p[1] > w.y && P.body.onGround) || timeout;
      case 'route': { const R = this.routes[this.def.spaces[this.si].id] || [], m = R[w.k]; return !m || alive.some((P) => dist2(P.body.p, m.p) < 16); }
    }
    return true;
  }
  alivePlayers() { return this.sim.players.filter((P) => P.alive && !P.down); }
  cleared() { for (const id of this.spawned) { const e = this.sim.enemies.find((x) => x.id === id); if (e && e.alive) return false; } return true; }
  later(s, fn) { if (s <= 0) fn(); else (this.timers ||= []).push({ t: this.sim.time + s, fn }); }
  stepTimers() { if (!this.timers?.length) return; const now = this.sim.time, due = this.timers.filter((x) => x.t <= now); this.timers = this.timers.filter((x) => x.t > now); for (const x of due) x.fn(); }

  // ---------------------------------------------------------------- spawning
  addSpawner(b) {
    const q = []; for (const [type, n] of Object.entries(b.mix)) for (let i = 0; i < Math.round(n * (type === 'brute' || b.perch ? 1 : this.sim.mods.spawn)); i++) q.push(type);
    this.sim.rng.shuffle?.(q);
    this.spawners.push({ b, q, t: b.delay || 0, every: b.trickle ?? 0.35 });
  }
  stepSpawners(dt) {
    for (const S of this.spawners) {
      S.t -= dt; if (S.t > 0) continue;
      const type = S.q.shift(); S.t = S.every;
      const marks = S.marks || this.tagged(S.b.tag); if (!marks.length) continue;
      const m = this.pickMark(marks, S.b.perch);
      const jitter = S.b.perch ? [0, 0] : [this.sim.rng.range(-0.8, 0.8), this.sim.rng.range(-0.8, 0.8)];
      const e = spawnEnemy(this.sim, type, [m.p[0] + jitter[0], m.p[1] + 0.05, m.p[2] + jitter[1]], { aware: S.b.aware !== false || type === 'sniper', yaw: this.yawToPlayer(m.p) });
      if (S.b.perch) { e.perch = [...m.p]; e.home = [...m.p]; }
      this.spawned.add(e.id);
    }
    this.spawners = this.spawners.filter((S) => S.q.length);
  }
  pickMark(marks, perch) {
    // perches: first free one; doors: prefer out of view and not too close
    const P = this.alivePlayers()[0]; if (!P) return marks[0];
    let best = marks[0], bs = -1e9;
    for (const m of marks) {
      const d = Math.sqrt(dist2(m.p, P.body.p)); let s = -Math.abs(d - 18) * 0.5 + this.sim.rng.next() * 3;
      if (d < 7) s -= 30;
      if (perch && this.sim.enemies.some((e) => e.alive && e.perch && dist2(e.perch, m.p) < 1)) s -= 50;
      if (s > bs) { bs = s; best = m; }
    }
    return best;
  }
  yawToPlayer(p) { const P = this.alivePlayers()[0]; if (!P) return 0; return Math.atan2(-(P.body.p[0] - p[0]), -(P.body.p[2] - p[2])); }
  demo(b) {
    const m = this.markById(b.at) || this.marks.find((x) => x.t === 'demo' && x.space === this.space.id);
    const e = spawnEnemy(this.sim, 'runner', m.p, { aware: false, yaw: m.yaw ?? 0, instant: true });
    e.frozen = true; e.demo = true; this.spawned.add(e.id);
  }

  // pacing: if nobody has fought for a while and the script is not in a calm beat, send a small
  // group from a door ahead. Keeps "no more than 20 s without action" true even when players dawdle.
  stepFiller(dt) {
    const sim = this.sim;
    if (this.calmT > 0 || this.cine || this.boss || this.hold || !this.alivePlayers().length) { this.idleT = 0; return; }
    const act = sim.activity(); this.idleT = act === 'combat' ? 0 : this.idleT + dt;
    if (this.idleT < (this.def.fillerAfter || 13)) return;
    this.idleT = 0;
    const sp = this.space.id, P = this.alivePlayers()[0];
    const doors = this.marks.filter((m) => m.t === 'spawn' && m.space === sp && dist2(m.p, P.body.p) > 100 && dist2(m.p, P.body.p) < 1600);
    if (!doors.length) return;
    this.fillers++; this.log('filler');
    this.addSpawner({ tag: null, mix: { runner: 2 + (this.fillers % 2) }, aware: true, _marks: doors });
    const S = this.spawners[this.spawners.length - 1]; S.b = { ...S.b, tag: '__filler' };
    this.fillerMarks = doors;
  }
  // tagged() also serves the filler's door list
  tagged(tag) { return tag === '__filler' ? this.fillerMarks || [] : this.marks.filter((m) => m.tag === tag); }

  // ---------------------------------------------------------------- rewards
  reward(b) {
    const sim = this.sim;
    for (const P of sim.players) {
      if (b.weapon) { giveWeapon(sim, P, b.weapon); switchWeapon(sim, P, b.weapon); }
      if (b.power) { P.pw[b.power].owned = true; P.pw[b.power].cd = 0; }
      if (b.up) { P.ups.add(b.up); if (b.up === 'djump') P.body.maxAirJumps = 1; if (b.up === 'dash3') P.body.dashMax = 3; }
    }
    sim.emit({ t: 'reward', what: b.weapon || b.power || b.up, kind: b.weapon ? 'weapon' : b.power ? 'power' : 'up' });
    this.log('reward ' + (b.weapon || b.power || b.up));
  }
  collectWeapon(P, k) { this.taken = k.w; this.reward({ weapon: k.w }); }

  // ---------------------------------------------------------------- groups & set pieces
  group(name) { return this.sim.level.groups[name]; }
  groupAct(name, act, o = {}) {
    const g = this.group(name); if (!g) return;
    let minx = 1e9, minz = 1e9, maxx = -1e9, maxz = -1e9;
    for (const b of g.boxes) {
      if (act === 'appear') { b.dead = false; b.solid = !b.shootOnly; } else if (act === 'fall' || act === 'open' || act === 'remove' || act === 'blast' || act === 'break' || act === 'rise') { b.dead = true; b.solid = false; }
      minx = Math.min(minx, b.minx); minz = Math.min(minz, b.minz); maxx = Math.max(maxx, b.maxx); maxz = Math.max(maxz, b.maxz);
    }
    if (g.boxes.length) this.sim.nav?.rebuildRect(minx, minz, maxx, maxz);
    this.emit({ t: 'grp', id: name, act, ...o });
  }
  dropSign(b) {
    if (b.dead) return; b.dead = true; b.solid = false; b.shootable = false;
    this.emit({ t: 'grp', id: b.grp, act: 'fall' }); this.emit({ t: 'thud', p: [b.x, b.miny - 2.4, b.z], big: true });
    for (const e of this.sim.enemies) if (e.alive && dist2xz(e.body.p, [b.x, 0, b.z]) < 2.6 ** 2 && e.body.p[1] < b.y) damageEnemy(this.sim, e, 160, { how: 'crush', up: 2 });
  }
  burnAwning(name, by) {
    if (this.flags['aw_' + name]) return; this.flags['aw_' + name] = true;
    this.groupAct(name, 'fall', { burn: 1 });
    const m = this.marks.find((x) => x.t === 'fire' && x.id === name); const g = this.group(name);
    const p = m ? m.p : g?.decos[0] ? [g.decos[0].x, 0, g.decos[0].z] : null;
    if (p) {
      const fy = this.sim.world.floorAt(p[0], p[2], 0.3, 50) ?? p[1];
      this.sim.zones.push({ id: this.sim.nextId++, kind: 'fire', p: [p[0], fy, p[2]], r: m?.r || 2.5, t: 6, dur: 6, owner: by, dps: 12, friendly: true });
      for (const e of this.sim.enemies) if (e.alive && dist2xz(e.body.p, p) < (m?.r || 2.5) ** 2) { damageEnemy(this.sim, e, 60, { by, how: 'crush' }); if (e.alive) ignite(this.sim, e, by); }
    }
  }
  shockPuddle(id, by, box) {
    if ((this.flags['jb_' + id] || 0) > this.sim.time) return;
    this.flags['jb_' + id] = this.sim.time + 6;
    const m = this.marks.find((x) => x.t === 'puddle' && x.id === id); if (!m) return;
    const r = this.flags.flood ? 12 : m.r, p = this.flags.flood ? [box.x * 0.3, m.p[1], m.p[2] + (this.markById('t_box')?.p[2] - m.p[2]) * 0.6] : m.p;
    this.sim.zones.push({ id: this.sim.nextId++, kind: 'shock', p: [...p], r, t: 3, dur: 3, owner: by, from: [box.x, box.y, box.z] });
    this.emit({ t: 'eshock', p: [...p], r, from: [box.x, box.y, box.z] });
  }

  // ---------------------------------------------------------------- zip line
  stepZip(dt) {
    const sim = this.sim;
    for (const P of sim.players) {
      if (!P.alive || P.down) { P.zip = null; continue; }
      if (P.zip) {
        const Z = P.zip, a = Z.m.p, b = Z.m.r2, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        Z.s += Math.min(16, 6 + Z.s * 2.4) * dt; const t = Math.min(1, Z.s / L);
        const sag = Math.sin(t * Math.PI) * 0.8;
        const np = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag, a[2] + (b[2] - a[2]) * t];
        P.body.v = [(np[0] - P.body.p[0]) / dt, (np[1] - P.body.p[1]) / dt, (np[2] - P.body.p[2]) / dt];
        P.body.p = np; P.body.onGround = false;
        if (t >= 1 || (P.inp?._p?.jump && t > 0.15)) { P.zip = null; P.body.v[1] = 3; P.body.v[0] *= 0.8; P.body.v[2] *= 0.8; sim.emit({ t: 'zipoff', who: P.id }); }
        continue;
      }
      for (const m of this.zips) if (dist2xz(P.body.p, m.p) < 1.7 ** 2 && Math.abs(P.body.p[1] - (m.p[1] - 0.2)) < 1.4) { P.zip = { m, s: 0 }; this.zipUsed = true; P.body.mantle = null; sim.emit({ t: 'zipon', who: P.id, p: [...m.p] }); break; }
    }
  }
  // ---------------------------------------------------------------- freight lift
  makeElev(m) {
    const w = m.w || 3, E = { m, y0: m.p[1], y1: m.p[1] + m.top, y: m.p[1], v: 0, wait: 0, empty: 0 };
    E.box = { hx: w / 2, hy: 0.15, hz: w / 2, c: 1, s: 0, solid: true, mat: 'metal', id: -9000 - this.sim.nextId++, elev: true };
    this.syncElev(E); this.sim.world.dyn.push(E.box);
    // glass cabs and cradles: side walls that ride with the deck (m.walls: sides among 'x-','x+','z-','z+'; m.wallH)
    E.walls = (m.walls || []).map((sd) => { const ax = sd[0] === 'x', sg = sd[1] === '+' ? 1 : -1, h = m.wallH || 2.4; const b = { hx: ax ? 0.06 : w / 2, hy: h / 2, hz: ax ? w / 2 : 0.06, c: 1, s: 0, solid: true, mat: 'inv', id: -9000 - this.sim.nextId++, elev: true, dx: ax ? sg * w / 2 : 0, dz: ax ? 0 : sg * w / 2 }; this.sim.world.dyn.push(b); return b; });
    this.syncElev(E);
    return E;
  }
  syncElev(E) { const b = E.box, p = E.m.p; b.x = p[0]; b.z = p[2]; b.y = E.y - 0.15; b.minx = p[0] - b.hx; b.maxx = p[0] + b.hx; b.minz = p[2] - b.hz; b.maxz = p[2] + b.hz; b.miny = E.y - 0.3; b.maxy = E.y; for (const w of E.walls || []) { w.x = p[0] + w.dx; w.z = p[2] + w.dz; w.y = E.y + w.hy; w.minx = w.x - w.hx; w.maxx = w.x + w.hx; w.minz = w.z - w.hz; w.maxz = w.z + w.hz; w.miny = E.y; w.maxy = E.y + 2 * w.hy; if (E.snapped && E.y <= E.y0 - 40) w.solid = false; } }
  stepElevs(dt) {
    for (const E of this.elevs) {
      if (E.m.lock && !E.open) continue;
      if (E.snapped) { // the cable is gone: it falls out of the world
        if (E.y > E.y0 - 40) { E.y -= 18 * dt; E.v = -18; this.syncElev(E); if (E.y <= E.y0 - 40) { E.box.solid = false; E.box.miny = E.box.maxy = -1e5; } }
        continue;
      }
      if (E.broken > 0) { // its cable was cut: it drops to the bottom, then the emergency brake resets it
        E.broken -= dt; if (E.y > E.y0) { E.y = Math.max(E.y0, E.y - 14 * dt); E.v = -14; this.syncElev(E); if (E.y === E.y0) { E.v = 0; this.emit({ t: 'thud', p: [E.m.p[0], E.y, E.m.p[2]], big: true }); } }
        continue;
      }
      const riders = this.sim.players.filter((P) => P.alive && Math.abs(P.body.p[0] - E.m.p[0]) < E.box.hx && Math.abs(P.body.p[2] - E.m.p[2]) < E.box.hz && Math.abs(P.body.p[1] - E.y) < 0.35);
      if (riders.length) { E.empty = 0; E.wait += dt; } else { E.wait = 0; E.empty += dt; }
      const target = riders.length && E.wait > 0.5 ? E.y1 : E.empty > 5 ? E.y0 : E.y;
      const dir = Math.sign(target - E.y), was = E.v;
      E.v = dir * 3.2; E.y += E.v * dt; if ((dir > 0 && E.y > target) || (dir < 0 && E.y < target)) { E.y = target; E.v = 0; }
      if (dir > 0) for (const P of riders) if (P.body.p[1] < E.y) P.body.p[1] = E.y;
      if (!!was !== !!E.v) this.emit({ t: 'elev', moving: !!E.v, p: [E.m.p[0], E.y, E.m.p[2]] });
      if (E.m.snap && E.y === E.y1 && riders.length) { E.snapT = (E.snapT || 0) + dt; if (E.snapT > 0.9) { E.snapped = true; this.flags['shot_' + E.m.snap] = true; this.log('event ' + E.m.snap); EVENTS[E.m.snap]?.(this, E); this.emit({ t: 'set', id: E.m.snap }); } }
      this.syncElev(E);
    }
  }
  // ---------------------------------------------------------------- fire wall chase
  startFirewall(b) {
    const a = this.markById(b.from).p, c = this.markById(b.to).p, L = Math.hypot(c[0] - a[0], c[2] - a[2]);
    this.fw = { a, dir: [(c[0] - a[0]) / L, 0, (c[2] - a[2]) / L], L, s: 0, speed: b.speed || 3 }; this.emit({ t: 'fwstart' }); this.log('firewall');
  }
  stepFirewall(dt) {
    const F = this.fw; if (!F || F.stop) return;
    const sim = this.sim, prog = (p) => (p[0] - F.a[0]) * F.dir[0] + (p[2] - F.a[2]) * F.dir[2];
    const lead = Math.min(...this.alivePlayers().map((P) => prog(P.body.p)), 1e9);
    const gap = lead - F.s, k = gap > 24 ? 2.2 : gap < 5 ? 0.75 : 1; // keeps pressure without being cheap
    F.s = Math.min(F.L, F.s + F.speed * k * dt);
    F.p = [F.a[0] + F.dir[0] * F.s, 0, F.a[2] + F.dir[2] * F.s];
    for (const P of sim.players) if (P.alive && !P.down && prog(P.body.p) < F.s) {
      P.fwAcc = (P.fwAcc || 0) + 26 * dt; if (P.fwAcc > 5) { damagePlayer(sim, P, P.fwAcc, F.p, { how: 'fire' }); P.fwAcc = 0; }
      P.body.v[0] += F.dir[0] * 30 * dt; P.body.v[2] += F.dir[2] * 30 * dt;
    }
    if (sim.tick % 12 === 0) for (const e of sim.enemies) if (e.alive && prog(e.body.p) < F.s - 0.5 && e.st.burn <= 0) ignite(sim, e, null);
  }
  // wind: gusts along a direction (the facade) or out through a breach (the dome). this.wind = {dir|from, k, period, on}
  stepWind(dt) {
    const W = this.wind; if (!W) return;
    W.t = (W.t || 0) + dt; const ph = W.t % W.period, gust = ph > W.period - W.on;
    if (gust && !W.was) this.emit({ t: 'gust', dir: W.dir, p: W.from });
    W.was = gust; if (!gust) return;
    const push = (b, k) => {
      let dx, dz; if (W.dir) { dx = W.dir[0]; dz = W.dir[1]; } else { dx = b.p[0] - W.from[0]; dz = b.p[2] - W.from[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; if (W.toward) { dx = -dx; dz = -dz; } }
      b.v[0] += dx * k * dt; b.v[2] += dz * k * dt;
    };
    for (const P of this.sim.players) if (P.alive && !P.down && (!W.space || P.space === W.space || true)) push(P.body, W.k * (P.body.onGround ? 1 : 0.6));
    for (const e of this.sim.enemies) if (e.alive && !e.boss) { push(e.body, W.k * 1.4); if (W.kill && W.kill(e)) damageEnemy(this.sim, e, 999, { how: W.how || 'fall' }); }
  }
  // reaching a new space means the one before is behind you: a fall or a death never sends anyone further back
  // than its last checkpoint, even when the way through missed the marks on the floor
  // somebody is already standing where the next space begins (they fell past a crane, jumped a gap): what this space
  // still waits for from its own ground can no longer come, so let the story catch up with them
  stepPast(dt) {
    const nx = this.spaces[this.si + 1]; if (!nx || this.boss || this.hold) { this.pastT = 0; return; }
    if (this.nxId !== nx.id) { this.nxId = nx.id; this.pastT = 0; this.nxM = this.marks.filter((m) => m.space === nx.id && (m.t === 'trig' || m.t === 'checkpoint')); }
    const at = this.alivePlayers().some((P) => this.nxM.some((m) => dist2xz(P.body.p, m.p) < (m.r || 4) ** 2 && Math.abs(P.body.p[1] - m.p[1]) < 3)); this.pastT = at ? (this.pastT || 0) + dt : this.pastT >= 8 ? this.pastT : 0;
  }
  // a space high above the one before it (data: back = metres): whoever fell all the way down is brought back up
  stepBack(dt) {
    const S = this.space, cp0 = this.sim.checkpoint, m = cp0?.space === S.id ? cp0 : this.marks.find((q) => q.t === 'checkpoint' && q.space === S.id); if (!m) return;
    for (const P of this.alivePlayers()) {
      P.lowT = !this.onLift(P) && P.body.p[1] < m.p[1] - S.back ? (P.lowT || 0) + dt : 0; if (P.lowT < 3) continue; P.lowT = 0;
      this.sim.placeAt(P, m); this.emit({ t: 'back', who: P.id });
    }
  }
  keepUp(i) {
    if (i < 1 || (this.startCp && this.startCp.space === this.spaces[i].id)) return; const o = this.spaces.map((s) => s.id), C = this.marks.filter((m) => m.t === 'checkpoint'), at = (m) => (m && m.space ? o.indexOf(m.space) : -1);
    const last = C.filter((m) => m.space === o[i - 1] && !m.off).pop(), now = this.sim.checkpoint; if (!last || at(now) >= i || (at(now) === i - 1 && C.indexOf(now) >= C.indexOf(last))) return; this.sim.checkpoint = last;
  }
  // a checkpoint counts only in the current space or one ahead (walking back never moves the respawn back)
  spaceOk(m) { const o = this.def.spaces.map((s) => s.id); return !this.space || o.indexOf(m.space) >= o.indexOf(this.space.id); }
  // solid ground close below: hopping off a lift near the bottom is not a fall into the void
  ground(b) { const f = this.sim.world.floorAt(b.p[0], b.p[2], b.r, b.p[1] + 0.3); return f != null && b.p[1] - f < 5; }
  onLift(P) { const p = P.body.p; return this.elevs.some((E) => Math.abs(p[0] - E.m.p[0]) < E.box.hx + 0.5 && Math.abs(p[2] - E.m.p[2]) < E.box.hz + 0.5 && p[1] > E.y - 1.5 && p[1] < E.y + 4); }
  // ---------------------------------------------------------------- falling off roofs
  stepPits() {
    const sim = this.sim;
    for (const m of this.pits) {
      const yv = m.y, x0 = Math.min(m.x0, m.x1), x1 = Math.max(m.x0, m.x1), z0 = Math.min(m.z0, m.z1), z1 = Math.max(m.z0, m.z1);
      const sp = sim.level.spaces.find((s) => s.id === m.space), o = sp.at;
      const inside = (p) => p[0] > x0 + o[0] && p[0] < x1 + o[0] && p[2] > z0 + o[2] && p[2] < z1 + o[2];
      for (const P of sim.players) if (P.alive && !P.down && P.body.p[1] < yv + o[1] && !P.body.onGround && inside(P.body.p) && !P.zip && !this.onLift(P) && !this.ground(P.body)) { damagePlayer(sim, P, 15, P.body.p, { how: 'fall' }); sim.placeAt(P, sim.checkpoint); sim.emit({ t: 'pitfall', who: P.id }); }
      for (const e of sim.enemies) if (e.alive && e.body.p[1] < yv + o[1] - 2 && !e.body.onGround && inside(e.body.p)) damageEnemy(sim, e, 999, { how: 'fall' });
    }
  }
  // ---------------------------------------------------------------- defence hold
  stepHold(dt) {
    const H = this.hold; if (!H) return;
    const sim = this.sim, m = H.trig, inZone = this.alivePlayers().some((P) => dist2xz(P.body.p, m.p) < m.r * m.r);
    if (inZone) H.p += dt;
    while (H.wi < H.waves.length && H.waves[H.wi].at <= H.p) { const w = H.waves[H.wi++]; this.addSpawner({ tag: w.tag, mix: w.mix, aware: true, perch: w.perch, trickle: w.trickle ?? 0.6 }); }
    H.frac = Math.min(1, H.p / H.time); H.inZone = inZone;
    if (sim.tick % 15 === 0) this.emit({ t: 'holdp', p: H.frac, inZone });
    if (H.p >= H.time) { this.hold = null; this.emit({ t: 'hold', on: false }); this.log('hold done'); }
  }
}
