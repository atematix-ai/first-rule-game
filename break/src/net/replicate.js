// State replication: the server turns its Sim into a plain tree of rounded values, sends only what changed
// since the last update, and the client rebuilds the same tree. Used by server/room.js and net/netsim.js.
import { applyGear } from '../core/gear.js';
const q3 = (x) => Math.round(x * 1000) / 1000, q2 = (x) => Math.round(x * 100) / 100;
const v2 = (a) => [q2(a[0]), q2(a[1]), q2(a[2])];

// ---- fields of an enemy that the screen, the HUD or the sound reads
export const E_NUM = ['spawnT', 'stagger', 'tele', 'slamTele', 'chargeTele', 'charging', 'atkT', 'crouchT', 'ring', 'shieldHp'];
export const E_FLAG = ['aware', 'frozen', 'shell', 'cloak', 'boss', 'invuln', 'reflectAll', 'cracked', 'demo', 'pinned'];
export const ST = ['burn', 'heat', 'silence', 'float', 'mirror', 'panic'];
function encEnemy(e) {
  const b = e.body, o = { ty: e.type, p: v2(b.p), v: b.v.map((x) => Math.round(x * 10) / 10), y: q2(e.yaw), h: q2(e.hp), m: q2(e.maxHp), al: e.alive ? 1 : 0, s: e.state, an: e.anim, g: b.onGround ? 1 : 0, bh: q2(b.h), tg: e.target ?? null, ln: [q2(e.lean[0]), q2(e.lean[1])] };
  if (e.scale !== (e.def.scale || 1)) o.sc = q2(e.scale);
  for (const k of E_NUM) if (e[k] > 0) o[k] = q2(e[k]);
  for (const k of E_FLAG) if (e[k]) o[k] = 1;
  for (const k of ST) if (e.st[k] > 0) o['_' + k] = q2(e.st[k]);
  if (e.elite) o.el = e.elite; if (e.linked?.length) o.lk = [...e.linked];
  if (e.airRot) o.ar = q2(e.airRot);
  if (e.boss) { o.df = {}; for (const k of ['id', 'name', 'scale', 'orb', 'fly', 'noModel', 'glow', 'rate']) if (e.def[k] !== undefined) o.df[k] = e.def[k]; }
  return o;
}
function encPlayer(P) {
  const b = P.body;
  return { c: P.char?.id || null, p: v2(b.p), v: b.v.map((x) => Math.round(x * 10) / 10), y: q2(b.yaw), pt: q2(b.pitch), g: b.onGround ? 1 : 0, sl: b.sliding ? 1 : 0, ey: q2(b.eye), bh: q2(b.h), hp: Math.ceil(P.hp), mh: P.maxHp, al: P.alive ? 1 : 0, dn: P.down ? 1 : 0, dt: P.down ? Math.ceil(P.downT) : 0, rv: P.down ? q2(P.reviveP) : 0, w: P.arsenal.cur, k: P.kills, z: P.zip ? 1 : 0 };
}
// the owner's full record, precise enough to replay their unconfirmed inputs on top of it
const BODY = ['onGround', 'coyote', 'jumpBuf', 'sliding', 'slideT', 'slideCd', 'dashT', 'dash', 'dashRech', 'dashMax', 'airJumps', 'maxAirJumps', 'stepDist', 'airTime', 'speed', 'h', 'wantH', 'eye', 'yaw', 'pitch', 'r', 'landed', 'cov', 'covX', 'covZ', 'covLow', 'covOut', 'covD', 'covS', 'covT', 'duckT'];
const ME = ['hp', 'maxHp', 'alive', 'down', 'downT', 'reviveP', 'respawnT', 'heat', 'invuln', 'shards', 'kills', 'wallT', 'slamming', 'hurtT', 'armor', 'medCd', 'useP', 'rd'];
const ARS = ['cur', 'fireT', 'reloadT', 'reloading', 'pumpT', 'spin', 'heat', 'vent', 'charge', 'switchT', 'kickT', 'beamT', 'discOut', 'buffered', 'ads', 'br'];
const q5 = (x) => (typeof x === 'number' ? (x === Infinity ? 'inf' : Math.round(x * 1e5) / 1e5) : x ?? null);
export function encMe(sim, P) {
  const b = P.body, A = P.arsenal, o = { p: b.p.map(q5), v: b.v.map(q5), rec: P.rec.map(q5), held: Object.keys(b.held).filter((k) => b.held[k]).join(), mt: b.mantle ? { a: b.mantle.a.map(q5), b: b.mantle.b.map(q5), t: q5(b.mantle.t) } : null, own: A.owned.join(), ups: [...P.ups].join(), z: P.zip ? [sim.mission.zips.indexOf(P.zip.m), q5(P.zip.s)] : null };
  for (const k of BODY) o['b_' + k] = q5(b[k]);
  for (const k of ME) o[k] = q5(P[k]);
  for (const k of ARS) o['a_' + k] = q5(A[k]);
  if (P.bag) o.bag = { ...P.bag }; if (P.store) o.store = { ...P.store };
  for (const w of A.owned) o['w_' + w] = [q5(A.st[w].mag), q5(A.st[w].reserve), +A.st[w].semi || 0];
  if (P.gear) o.gear = JSON.stringify(P.gear); if (P.loot) o.loot = [...P.loot]; if (P.kept) o.kept = P.kept.length;
  for (const k in P.pw) o['p_' + k] = [P.pw[k].owned ? 1 : 0, q2(P.pw[k].cd)];
  return o;
}
const un = (x) => (x === 'inf' ? Infinity : x);
export function decMe(sim, P, o) {
  const b = P.body, A = P.arsenal; b.p = [...o.p]; b.v = [...o.v]; P.rec = [...o.rec];
  b.held = {}; for (const k of o.held.split(',')) if (k) b.held[k] = true;
  b.mantle = o.mt ? { a: [...o.mt.a], b: [...o.mt.b], t: o.mt.t } : null;
  for (const k of BODY) if (o['b_' + k] !== null) b[k] = un(o['b_' + k]);
  for (const k of ME) if (o[k] !== null) P[k] = un(o[k]);
  for (const k of ARS) if (o['a_' + k] !== null) A[k] = un(o['a_' + k]);
  A.owned = o.own.split(','); for (const w of A.owned) { const s = o['w_' + w]; A.st[w].mag = un(s[0]); A.st[w].reserve = un(s[1]); A.st[w].semi = s[2] || 0; }
  if (o.gear && P.gearKey !== o.gear) { P.gearKey = o.gear; applyGear(sim, P, JSON.parse(o.gear)); } if (o.loot) P.loot = o.loot; P.keptN = o.kept || 0; b.ads = A.ads || 0;
  if (o.bag) P.bag = { ...o.bag }; if (o.store) P.store = { ...o.store };
  P.ups = new Set(o.ups.split(',').filter(Boolean));
  for (const k in P.pw) { const s = o['p_' + k]; if (s) { P.pw[k].owned = !!s[0]; P.pw[k].cd = s[1]; } }
  P.zip = o.z ? { m: sim.mission.zips[o.z[0]], s: o.z[1] } : null;
}

// ---- the shared world
export const boxState = (b) => (b.solid ? 1 : 0) | (b.dead ? 2 : 0) | (b.shootable ? 4 : 0);
// what the level looked like before anyone played: both sides build it from the same seed
export function baseline(sim) { return { n: sim.world.boxes.length, st: sim.world.boxes.map(boxState) }; }
export function encWorld(sim, base) {
  const T = { t: q3(sim.time), rule: sim.rule?.id || null, grav: [q3(sim.M.gravity), q3(sim.M.jumpVel), q3(sim.g)], nl: q2(sim.noiseLvl || 0), sh: q2(sim.shiftT || 0), sd: sim.shards || 0, end: sim.stats.ending || null, pl: {}, en: {}, pj: {}, zn: {}, pk: {}, pr: {}, bx: {} };
  for (const P of sim.players) T.pl[P.id] = encPlayer(P);
  for (const e of sim.enemies) T.en[e.id] = encEnemy(e);
  for (const p of sim.proj) T.pj[p.id ?? (p._nid ||= 'n' + sim.nextId++)] = { k: p.kind, o: p.owner, p: v2(p.p), v: v2(p.v), st: p.stuck ? 1 : 0 };
  for (const z of sim.zones) T.zn[z.id] = { k: z.kind, p: v2(z.p), r: q2(z.r), t: Math.round(Math.min(z.t, 1e6) * 10) / 10, du: Math.min(z.dur, 1e6), o: z.owner ?? null, d: z.d ? v2(z.d) : null, st: z.stored || 0 };
  for (const k of sim.pickups) T.pk[k.id] = { k: k.kind, w: k.w || null, a: k.amt || 0, p: v2(k.p) };
  for (const p of sim.props) if (p.dead || p.moved || p.float > 0 || p.airborne || Math.abs(p.v[0]) + Math.abs(p.v[1]) + Math.abs(p.v[2]) > 0.01) { p.moved = true; T.pr[p.id] = { p: v2(p.p), r: q2(p.rot), y: q2(p.yaw), f: p.float > 0 ? 1 : 0, d: p.dead ? 1 : 0 }; }
  const B = sim.world.boxes;
  for (let i = 0; i < B.length; i++) {
    const b = B[i], s = boxState(b);
    if (i >= base.n) { T.bx[i] = { s, n: [q2(b.x), q2(b.y), q2(b.z), b.hx, b.hy, b.hz, b.yaw, b.mat, b.struct || 0] }; continue; }
    if (s !== base.st[i]) T.bx[i] = { s };
  }
  const M = sim.mission;
  if (M) {
    const G = M.goal, F = M.fw, H = M.hold, C = M.cine, O = M.boss, o = T.ms = { si: M.si, done: M.done ? 1 : 0, zu: M.zipUsed ? 1 : 0 };
    o.goal = G ? { text: G.text, id: G.id ?? null, p: G.p ? v2(G.p) : null } : null;
    o.far = M.far?.text || null;
    o.fw = F && !F.stop ? { a: v2(F.a), dir: F.dir.map(q3), L: q2(F.L), s: q2(F.s), p: F.p ? v2(F.p) : null } : null;
    o.hold = H ? { trig: M.marks.indexOf(H.trig), p: q2(H.p), time: H.time } : null;
    o.cine = C ? { id: C.id, t: q2(C.t), dur: C.dur } : null;
    o.el = M.elevs.map((E) => [q3(E.y), q2(E.v)]);
    o.wind = M.wind ? { dir: M.wind.dir || null, from: M.wind.from ? v2(M.wind.from) : null, k: M.wind.k, period: M.wind.period, on: M.wind.on, toward: M.wind.toward ? 1 : 0, t: q2(M.wind.t || 0) } : null;
    if (O) o.boss = { e: O.e?.id ?? null, dead: O.dead ? 1 : 0, mode: O.mode || null, phase: O.phase || 1, ending: O.ending || null, waves: (O.waves || []).map((w) => ({ p: v2(w.p), r: q2(w.r) })), sweep: O.sweep ? { len: q2(O.sweep.len), a: q2(O.sweep.a) } : null, hands: O.hands ? O.hands.map((h) => ({ a: q3(h.a), y0: q2(h.y0), y1: q2(h.y1) })) : null, handR: O.handR ?? null, centre: O.centre ? v2(O.centre) : null, top: O.top ?? null };
  }
  const N = sim.night;
  if (N) T.nt = { phase: N.phase, t: Math.round(Math.max(0, N.t) * 10) / 10, wave: N.wave, q: N.queue.length, noise: q2(N.noise), scrap: N.scrap, result: N.result, shards: N.shards, dh: q2(N.door.hp), dm: q2(N.door.maxHp), ss: Object.fromEntries(N.structs.map((s) => [s.id, { k: s.kind, p: v2(s.p), hp: q2(s.hp), mh: q2(s.maxHp), al: s.alive ? 1 : 0, y: q2(s.yaw), a: q2(s.aim), l: s.liftT > 0 ? q2(s.liftT) : 0, pd: N.pads.findIndex((d) => d.built === s) }])) };
  if (sim.cx) T.cx = [sim.cx.k, sim.cx.falls, sim.cx.over];
  const V = sim.scav;
  if (V) {
    T.sc = { ph: V.phase, t: Math.round(Math.max(0, V.t) * 10) / 10, r: V.result, call: V.calling ? 1 : 0, out: q2(V.out), cs: {}, tk: V.task.done ? 1 : 0, ts: V.task.spots.map((s) => [...v2(s.p), s.done ? 1 : 0, ...(V.raid ? [q2(s.k || 0), s.on || 0] : [])]), sec: V.secrets.map((s) => (s.open ? 1 : 0)), bg: {} };
    T.sc.tl = [V.tale.q ? V.tale.q.st : 0, V.tale.q ? Math.ceil(V.tale.q.t) : 0, V.tale.q?.e ?? null, V.tale.q?.on ? 1 : 0, ...V.tale.notes.map((n) => (n.got ? 1 : 0))];
    if (V.turned) T.sc.wx = 1; if (V.raid) T.sc.rd = [V.raid.cap ?? null, V.raid.falls]; if (V.guest) T.sc.gu = V.guest.enc();
    for (const c of V.cs) if (c.state !== (c.kind === 'drop' ? 3 : 0)) T.sc.cs[c.i] = c.state;
    for (const b of V.bags) T.sc.bg[b.id] = { p: v2(b.p), w: b.who };
  }
  const D = sim.director;
  if (D) T.dr = { state: D.state, t: Math.round(Math.max(0, D.t) * 10) / 10, wave: D.wave, q: D.queue.length };
  return T;
}

// ---- deltas. A changed object is sent as only its changed keys; removed keys are listed under '-'. Arrays are whole.
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const same = (a, b) => { if (a === b) return true; if (Array.isArray(a) && Array.isArray(b)) { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false; return true; } if (isObj(a) && isObj(b)) { const k = Object.keys(a); if (k.length !== Object.keys(b).length) return false; for (const x of k) if (!(x in b) || !same(a[x], b[x])) return false; return true; } return false; };
export function diff(a, b) { // a -> b; undefined when equal
  let out; const set = (k, v) => { (out ||= {})[k] = v; };
  for (const k in b) {
    const x = a[k], y = b[k];
    if (isObj(x) && isObj(y)) { const d = diff(x, y); if (d) set(k, d); } else if (!(k in a) || !same(x, y)) set(k, isObj(y) ? { '=': y } : y);
  }
  let gone; for (const k in a) if (!(k in b)) (gone ||= []).push(k);
  if (gone) set('-', gone);
  return out;
}
export function patch(a, d) { // returns a new tree; untouched branches are shared, so old updates stay valid
  if (!d) return a; const o = { ...a };
  for (const k in d) {
    if (k === '-') { for (const g of d[k]) delete o[g]; continue; }
    const v = d[k]; o[k] = isObj(v) ? ('=' in v ? v['='] : patch(isObj(a[k]) ? a[k] : {}, v)) : v;
  }
  return o;
}

// ---- events: plain copies with rounded numbers (no live references)
export function encEvent(e, depth = 0) {
  if (typeof e === 'number') return Number.isFinite(e) ? q2(e) : null;
  if (e === null || typeof e !== 'object') return typeof e === 'function' ? undefined : e;
  if (depth > 4) return null;
  if (Array.isArray(e)) return e.map((x) => encEvent(x, depth + 1) ?? null);
  const o = {}; for (const k in e) { const v = encEvent(e[k], depth + 1); if (v !== undefined) o[k] = v; } return o;
}
