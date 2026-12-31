// The client's copy of a co-op match. It is a normal Sim object that is never stepped: its contents come from
// the server's updates, so every view (world, clones, HUD, mission, night) draws it exactly as in single player.
//   - other players, clones, props: drawn INTERP seconds in the past, blended between two updates
//   - the local player: predicted at once, then corrected from the server's record (reconciliation)
import { Sim } from '../core/sim.js';
import { rayEnemies } from '../core/combat.js';
import { baseline, boxState, decMe, patch, E_FLAG, E_NUM, ST } from './replicate.js';
import { INTERP, packInput, unpackInput, PREDICTED } from './protocol.js';
import { predictTick, shadowSim } from './predict.js';
import { Guest } from '../core/guest.js';

const lerp = (a, b, k) => a + (b - a) * k;
const lerp3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const lerpAng = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
const far = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 6; // a teleport: do not slide across the map

// news about yourself that is worth showing before the picture catches up
const NOW = new Set(['hit', 'kill', 'pdmg', 'pdown', 'pdeath', 'prespawn', 'revive', 'pickup', 'power', 'nopower', 'cooldown', 'combo', 'newweapon', 'nobuild', 'catch', 'rulewarn']);
export class Replica {
  constructor(data, S) {
    this.D = data; this.S = S; this.pid = S.pid; this.seed = S.seed;
    const sim = this.sim = new Sim(data, { seed: S.seed, level: S.level, space: S.space, night: S.night, stage: S.stage, difficulty: S.diff, day: S.day, place: S.place, quest: S.quest, contract: S.contract, freed: S.freed, eased: S.eased });
    this.base = baseline(sim); sim.drainEvents(); sim.net = this;
    for (const p of S.players) { sim.addPlayer(p.id, p.char); if (p.fit) sim.player(p.id).fit = p.fit; }
    if (sim.night) sim.night.structs = [];
    if (sim.scav) sim.enemies.length = 0; // the server says who walks the streets
    sim.drainEvents();
    this.shadow = shadowSim(sim);
    this.tree = {}; this.me = {}; this.snaps = []; this.evq = []; this.clock = null; this.n = 0; this.pend = []; this.out = [];
    this.truth = null; this.err = [0, 0, 0]; this.touched = new Set();
    this.stat = { snaps: 0, corr: 0, corrMax: 0, corrN: 0, pend: 0 };
  }
  // back after a drop: the next update carries everything again
  reset() { this.tree = {}; this.me = {}; this.snaps = []; this.evq = []; this.clock = null; this.pend = []; this.out = []; this.truth = null; this.err = [0, 0, 0]; this.boxed = false; }
  get player() { return this.sim.player(this.pid); }

  // ---- an update from the server
  onSnap(m) {
    this.tree = patch(this.tree, m.w); this.me = patch(this.me, m.me); const T = this.tree; this.stat.snaps++;
    this.snaps.push({ t: T.t, w: T }); if (this.snaps.length > 40) this.snaps.shift();
    if (this.clock == null || Math.abs(T.t - this.clock) > 0.3) this.clock = T.t; else this.clock += (T.t - this.clock) * 0.1;
    this.applyNow(T, m.w);
    for (const ev of m.h || []) this.evq.push([T.t, { ...ev, quiet: true }]); // what already happened before this player arrived
    for (const ev of m.ev || []) this.evq.push([T.t, ev]);
    this.reconcile(m.a);
  }
  // things the local player collides with or is ruled by: used at once, not delayed
  applyNow(T, d) {
    const sim = this.sim; sim.time = T.t;
    if ((sim.rule?.id || null) !== T.rule) sim.setRule(T.rule);
    [sim.M.gravity, sim.M.jumpVel, sim.g] = T.grav; sim.noiseLvl = T.nl; sim.shiftT = T.sh; sim.shards = T.sd; sim.stats.ending = T.end;
    if (d?.bx || !this.boxed) {
      this.boxed = true; const B = sim.world.boxes;
      for (const i of this.touched) if (!T.bx[i]) { if (i < this.base.n) this.setBox(B[i], this.base.st[i]); this.touched.delete(i); }
      for (const k in T.bx) {
        const i = +k, b = T.bx[k];
        while (i >= B.length && b.n) { const [x, y, z, hx, hy, hz, yaw, mat, struct] = b.n; sim.world.add({ x, y, z, hx, hy, hz, yaw, mat, struct: struct || undefined, solid: true }); }
        if (B[i]) { this.setBox(B[i], b.s); this.touched.add(i); }
      }
    }
    if (T.ms && sim.mission) T.ms.el.forEach(([y, v], i) => { const E = sim.mission.elevs[i]; if (E && (E.y !== y || E.v !== v)) { E.y = y; E.v = v; sim.mission.syncElev(E); } });
    for (const id in T.pl) if (!sim.player(id)) { sim.addPlayer(id, T.pl[id].c); sim.drainEvents(); }
    for (const P of [...sim.players]) if (!T.pl[P.id]) sim.removePlayer(P.id);
    sim.drainEvents();
  }
  setBox(b, s) { b.solid = !!(s & 1); b.dead = !!(s & 2); b.shootable = !!(s & 4); }
  reconcile(ack) {
    const P = this.player; if (!P || !this.me.p) return; const b = P.body, old = this.truth;
    decMe(this.sim, P, this.me);
    while (this.pend.length && this.pend[0][0] <= ack) this.pend.shift();
    if (!this.sim.mission?.cine) for (const [n, inp] of this.pend) predictTick(this.shadow, P, { ...inp }, n, this.seed, 1 / 60);
    this.shadow.ev.length = 0; this.stat.pend = this.pend.length;
    if (old) {
      const e = [old[0] - b.p[0], old[1] - b.p[1], old[2] - b.p[2]], l = Math.hypot(...e);
      if (l > 0.002) { this.stat.corrN++; this.stat.corr += l; this.stat.corrMax = Math.max(this.stat.corrMax, l); }
      if (l > 4) this.err = [0, 0, 0]; else for (let i = 0; i < 3; i++) this.err[i] += e[i];
    }
    this.truth = [...b.p]; this.show(P);
  }
  // what is drawn = the true place + what is left of the last correction (fades in about a tenth of a second)
  show(P) { const b = P.body, t = this.truth, e = this.err; b.p = [t[0] + e[0], t[1] + e[1], t[2] + e[2]]; }

  // ---- one local tick: returns the events to show now
  tick(raw, dt) {
    const sim = this.sim, P = this.player, out = [];
    if (this.clock == null || !P || !this.me.p) return out;
    this.clock += dt; const rt = this.rt = this.clock - INTERP;
    const packed = packInput(raw), inp = unpackInput(packed); // predict with exactly what the server will read
    for (const p of sim.players) p.body._pp = [...p.body.p];
    for (const e of sim.enemies) e._pp = [...e.body.p];
    if (inp && this.pend.length < 180) {
      const n = ++this.n; this.out.push(packed); this.pend.push([n, inp]);
      if (!sim.mission?.cine) {
        P.body.p = this.truth; this.shadow.ev.length = 0;
        predictTick(this.shadow, P, { ...inp }, n, this.seed, dt);
        this.truth = [...P.body.p];
        for (const ev of this.shadow.ev) if (PREDICTED.has(ev.t)) { if (ev.t === 'shot') this.clip(ev); out.push(ev); }
        this.shadow.ev.length = 0;
      }
    }
    const f = Math.exp(-dt * 14); for (let i = 0; i < 3; i++) this.err[i] *= f;
    if (this.truth) this.show(P);
    this.view(rt, dt);
    // events wait until the picture reaches them, except those about the local player
    const keep = [];
    for (const q of this.evq) { const ev = q[1]; if (q[0] <= rt || (NOW.has(ev.t) && (ev.who === this.pid || ev.by === this.pid))) { this.local(ev); out.push(ev); } else keep.push(q); }
    this.evq = keep; return out;
  }
  // inputs waiting to be sent: {n: number of the first, i: [...], v: the moment on screen when they were made}
  takeInputs() { if (!this.out.length) return null; const i = this.out; this.out = []; return { t: 'i', n: this.n - i.length + 1, i, v: Math.round((this.rt ?? 0) * 1000) / 1000 }; }
  clip(ev) { ev.ends = ev.ends.map((q) => { const o = ev.p, d = [q[0] - o[0], q[1] - o[1], q[2] - o[2]], L = Math.hypot(...d) || 1; d[0] /= L; d[1] /= L; d[2] /= L; const h = rayEnemies(this.sim, o, d, L); return h ? [o[0] + d[0] * h.t, o[1] + d[1] * h.t, o[2] + d[2] * h.t, 2] : q; }); }
  local(ev) { if (ev.t === 'hit') { const e = this.sim.enemies.find((x) => x.id === ev.e); if (e) { e.flash = 0.08; e.hitT = 0; } } }

  // ---- fill the sim with the world as it was at time rt
  view(rt, dt) {
    const S = this.snaps; if (!S.length) return;
    while (S.length > 2 && S[1].t <= rt) S.shift();
    const A = S[0].w, B = (S[1] || S[0]).w, k = S[1] ? Math.max(0, Math.min(1, (rt - A.t) / Math.max(1e-6, B.t - A.t))) : 0, sim = this.sim;
    // players
    for (const P of sim.players) {
      if (P.id === this.pid) continue; const a = A.pl[P.id] || B.pl[P.id], b = B.pl[P.id] || a; if (!a) continue; const y = P.body;
      y.p = far(a.p, b.p) ? [...b.p] : lerp3(a.p, b.p, k); y.v = [...a.v]; y.yaw = lerpAng(a.y, b.y, k); y.pitch = lerp(a.pt, b.pt, k); y.onGround = !!a.g; y.sliding = !!a.sl; y.eye = a.ey; y.h = a.bh;
      P.hp = a.hp; P.maxHp = a.mh; P.alive = !!a.al; P.down = !!a.dn; P.downT = a.dt; P.reviveP = a.rv; P.arsenal.cur = a.w; P.kills = a.k; P.zip = a.z ? {} : null;
    }
    // clones
    const old = new Map(sim.enemies.map((e) => [e.id, e])), list = [];
    for (const id in A.en) {
      const a = A.en[id], b = B.en[id] || a; let e = old.get(+id);
      if (!e) { e = { id: +id, type: a.ty, def: a.df || this.D.enemies.list.find((x) => x.id === a.ty) || { id: a.ty, rate: 1 }, body: { p: [...a.p], v: [0, 0, 0], r: 0.34, h: a.bh }, st: {}, lean: [0, 0], flash: 0, hitT: 9, deadT: 0, fresh: true }; e.scale = a.sc ?? (e.def.scale || 1); e._pp = [...a.p]; e.elite = a.el; }
      const y = e.body; y.p = far(a.p, b.p) ? [...a.p] : lerp3(a.p, b.p, k); y.v = [...a.v]; y.onGround = !!a.g; y.h = a.bh; e.yaw = lerpAng(a.y, b.y, k); e.lean = a.ln; e.hp = a.h; e.maxHp = a.m; e.alive = !!a.al; e.state = a.s; e.anim = a.an; e.target = a.tg; e.linked = a.lk || null; e.airRot = lerp(a.ar || 0, b.ar || 0, k);
      for (const f of E_NUM) e[f] = a[f] || 0; for (const f of E_FLAG) e[f] = !!a[f]; for (const f of ST) e.st[f] = a['_' + f] || 0;
      e.flash = Math.max(0, e.flash - dt); e.hitT += dt; list.push(e);
    }
    sim.enemies.length = 0; sim.enemies.push(...list);
    // shots in the air, zones, pickups
    sim.proj = Object.keys(A.pj).map((id) => { const a = A.pj[id], b = B.pj[id] || a; return { id, kind: a.k, owner: a.o, p: b === a ? a.p.map((x, i) => x + (a.st ? 0 : a.v[i] * Math.max(0, rt - A.t))) : lerp3(a.p, b.p, k), v: a.v, stuck: !!a.st, W: this.sim.W[a.k], hit: new Set() }; });
    const zs = new Map(sim.zones.map((z) => [z.id, z]));
    sim.zones = Object.keys(A.zn).map((id) => { const a = A.zn[id], b = B.zn[id] || a, z = zs.get(+id) || { id: +id }; z.kind = a.k; z.p = lerp3(a.p, b.p, k); z.r = a.r; z.t = a.t; z.dur = a.du; z.owner = a.o; if (a.d) z.d = a.d; z.stored = a.st; return z; });
    const ks = new Map(sim.pickups.map((z) => [z.id, z]));
    sim.pickups = Object.keys(A.pk).map((id) => { const a = A.pk[id], b = B.pk[id] || a, z = ks.get(+id) || { id: +id, t: 0, v: [0, 0, 0] }; z.kind = a.k; z.w = a.w; z.amt = a.a; z.p = lerp3(a.p, b.p, k); z.t += dt; return z; });
    this.propById ||= new Map(sim.props.map((p) => [p.id, p]));
    for (const id in A.pr) { const a = A.pr[id], b = B.pr[id] || a, p = this.propById.get(+id); if (!p) continue; p.p = lerp3(a.p, b.p, k); p.rot = lerp(a.r, b.r, k); p.float = a.f ? 1 : 0; if (a.d && !p.dead) { p.dead = true; p.box.dead = true; } if (!p.dead) sim.syncProp(p); }
    if (A.ms) this.viewMission(A.ms, B.ms || A.ms, k);
    if (A.cx && sim.cx) [sim.cx.k, sim.cx.falls, sim.cx.over] = A.cx;
    if (A.nt && sim.night) this.viewNight(A.nt);
    if (A.sc && sim.scav) this.viewScav(A.sc, B.sc || A.sc, k);
    if (A.dr && sim.director) Object.assign(sim.director, { state: A.dr.state, t: A.dr.t, wave: A.dr.wave, queue: new Array(A.dr.q).fill(0) });
  }
  viewMission(a, b, k) {
    const M = this.sim.mission, sim = this.sim; M.si = a.si; M.done = !!a.done; M.zipUsed = !!a.zu; M.goal = a.goal; M.far = a.far ? { text: a.far } : null;
    M.fw = a.fw ? { ...a.fw, p: a.fw.p && b.fw?.p ? lerp3(a.fw.p, b.fw.p, k) : a.fw.p, s: b.fw ? lerp(a.fw.s, b.fw.s, k) : a.fw.s, stop: false } : null;
    M.hold = a.hold ? { trig: M.marks[a.hold.trig], p: b.hold ? lerp(a.hold.p, b.hold.p, k) : a.hold.p, time: a.hold.time } : null;
    M.wind = a.wind;
    if (!a.cine) M.cine = null; else { if (M.cine?.id !== a.cine.id) M.cine = { id: a.cine.id, dur: a.cine.dur }; M.cine.t = b.cine?.id === a.cine.id ? lerp(a.cine.t, b.cine.t, k) : a.cine.t; }
    if (!a.boss) { M.boss = null; return; }
    const O = a.boss, Q = b.boss || O, X = M.boss ||= {}; const e = sim.enemies.find((x) => x.id === O.e); if (e) X.e = e; X.e ||= { id: O.e, hp: 0, maxHp: 1, body: { p: [0, -99, 0], v: [0, 0, 0] } };
    X.dead = !!O.dead; X.mode = O.mode; X.phase = O.phase; X.ending = O.ending; X.handR = O.handR; X.centre = O.centre; X.top = O.top;
    X.waves = O.waves.map((w, i) => ({ p: w.p, r: Q.waves[i] && Q.waves[i].r >= w.r ? lerp(w.r, Q.waves[i].r, k) : w.r }));
    X.sweep = O.sweep ? { len: O.sweep.len, a: Q.sweep ? lerpAng(O.sweep.a, Q.sweep.a, k) : O.sweep.a } : null;
    X.hands = O.hands ? O.hands.map((h, i) => ({ ...h, a: Q.hands?.[i] ? lerpAng(h.a, Q.hands[i].a, k) : h.a })) : null;
  }
  viewScav(a, b, k) {
    const V = this.sim.scav; V.phase = a.ph; V.t = a.t; V.result = a.r; V.calling = !!a.call; V.out = a.out; V.task.done = !!a.tk;
    V.task.spots = a.ts.map(([x, y, z, d, pr, on], i) => Object.assign(V.task.spots[i] || {}, { p: [x, y, z], done: !!d, k: pr || 0, on: on || 0 }));
    V.turned = !!a.wx; if (V.raid && a.rd) [V.raid.cap, V.raid.falls] = a.rd;
    if (a.gu) (V.guest ||= new Guest(V, a.gu)).dec(a.gu, b.gu || a.gu, k); else V.guest = null;
    const tq = V.tale.q; if (tq) { tq.st = a.tl[0]; tq.t = a.tl[1]; tq.e = a.tl[2]; tq.on = !!a.tl[3]; if (tq.e != null) { const e = this.sim.enemies.find((x) => x.id === tq.e); if (e) tq.p = [...e.body.p]; } } V.tale.notes.forEach((n, i) => { n.got = !!a.tl[4 + i]; });
    V.secrets.forEach((s, i) => { s.open = !!a.sec[i]; }); for (const c of V.cs) c.state = a.cs[c.i] ?? (c.kind === 'drop' ? 3 : 0);
    V.bags = Object.keys(a.bg).map((id) => ({ id: +id, p: a.bg[id].p, who: a.bg[id].w }));
  }
  viewNight(a) {
    const N = this.sim.night; N.phase = a.phase; N.t = a.t; N.wave = a.wave; if (N.queue.length !== a.q) N.queue = new Array(a.q).fill(0); N.noise = a.noise; N.scrap = a.scrap; N.result = a.result; N.shards = a.shards; N.door.hp = a.dh; N.door.maxHp = a.dm;
    const old = new Map(N.structs.map((s) => [s.id, s])); for (const p of N.pads) p.built = null;
    N.structs = Object.keys(a.ss).map((id) => { const q = a.ss[id], s = old.get(+id) || { id: +id, kind: q.k, p: [...q.p] }; s.hp = q.hp; s.maxHp = q.mh; s.alive = !!q.al; s.yaw = q.y; s.aim = q.a; s.liftT = q.l; if (q.pd >= 0 && N.pads[q.pd]) N.pads[q.pd].built = s; return s; });
  }
}
