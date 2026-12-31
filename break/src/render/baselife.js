// Life in the base: the people at their places (by progress), the talks that start when you walk near,
// and the things you can use (the screen picks a district, Nour's bench opens the upgrades, the door
// starts the night). Visual + UI only; the base level itself is plain geometry from core/gen/base.js.
import { People } from './people.js';

export const NAMES = { layla: 'ليلى', salim: 'سليم', nour: 'نور', yassin: 'ياسين', abu: 'أبو ياسين' };
export class BaseLife {
  constructor(gfx, sim, D, pid, o) {
    this.sim = sim; this.D = D; this.pid = pid; this.o = o; this.stage = Math.max(1, Math.min(4, o.stage ?? 1)); this.me = o.char || 'layla';
    this.people = new People(gfx); this.done = new Set(o.heard || []); this.cur = null; this.prevUse = false; this.actions = o.actions || {};
    const spots = {}; for (const m of sim.level.marks) if (m.t === 'spot') spots[m.id] = m.p; this.spots = spots;
    this.uses = sim.level.marks.filter((m) => m.t === 'use');
    this.hq = o.hq || {}; this.done0 = o.hq?.done ?? this.stage; this.said = new Set(); this.C = D.chat || { roles: {}, survivors: [], lines: [] };
    this.folk = (D.base?.folk?.[this.stage] || []).filter((f) => f.who !== this.me && spots[f.spot]).map((f, i) => {
      const p = spots[f.spot], q = f.face && spots[f.face];
      const yaw = q ? Math.atan2(-(q[0] - p[0]), -(q[2] - p[2])) : (f.yaw ?? Math.PI);
      return { id: 'f' + i, who: f.who, p: [...p], yaw, pose: f.pose, talk: 0, at: q ? [...q] : null, home: [...p], hy: yaw, hp: f.pose, main: true, wait: 25 + i * 17 };
    });
    // the people who came after: whoever runs a station that is up, and the survivors who were brought home
    const add = (id, who, nm, spot, pose, face, wait) => { const p = spots[spot], q = spots[face]; if (!p) return; const yaw = q ? Math.atan2(-(q[0] - p[0]), -(q[2] - p[2])) : 0; this.folk.push({ id, who, nm, p: [...p], yaw, pose, talk: 0, at: null, home: [...p], hy: yaw, hp: pose, wait }); };
    for (const [k, R] of Object.entries(this.C.roles)) if (!R.st || this.hq[R.st] > 0) add('r' + k, k, R.name, R.spot, R.pose, R.face, 60 + this.folk.length * 11);
    // the hour of the day decides where the residents are: by day at work by the stations and the door, by night round the fire and the seats
    const lit = this.hq.city?.night === false, S0 = lit ? [['aisle3', 'stand', 'door'], ['rack', 'work', 'door'], ['door', 'stand', 'aisle3'], ['front', 'talk', 'aisle2'], ['kitchen2', 'work', 'kitchen'], ['aisle', 'stand', 'bench']] : [['aisle3', 'stand', 'door'], ['fire', 'sit', 'camp'], ['aisle2', 'stand', 'front'], ['front', 'talk', 'aisle2'], ['rack', 'lean', 'door'], ['aisle', 'stand', 'bench']], NP = Math.min(6, o.people || 0);
    this.lit = lit; for (let i = 0; i < NP; i++) add('s' + i, 'surv' + i, this.C.survivors[i], S0[i][0], S0[i][1], S0[i][2], 8 + i * 9);
    // neighbours who never left the street: they go from corner to corner (more of them by day)
    const T0 = [['st_cafe', 'talk', 'st_kiosk'], ['st_market', 'stand', 'st_wall'], ['st_corner', 'lean', 'st_cafe'], ['st_tram', 'stand', 'st_corner'], ['st_kiosk', 'stand', 'st_cafe']];
    (this.C.street || []).slice(0, lit ? 5 : 3).forEach((nm, i) => { const n0 = this.folk.length; add('t' + i, 'surv' + (5 - i), nm, ...T0[i], 6 + i * 7); if (this.folk.length > n0) this.folk[n0].street = true; });
    this.corners = ['st_cafe', 'st_corner', 'st_tram', 'st_market', 'st_kiosk', 'st_wall'].filter((k) => spots[k]);
    this.stops = ['aisle', 'aisle2', 'aisle3', 'front', 'rack', 'door', 'fire', 'seats', 'clinic'].filter((k) => spots[k]);
  }
  // a day in the base: now and then somebody walks to another corner, stays a while and comes back
  walk(f, dt) {
    if (f.path) {
      const q = f.path[f.pi], dx = q[0] - f.p[0], dz = q[2] - f.p[2], d = Math.hypot(dx, dz), b = this.sim.player(this.pid).body.p, near = Math.hypot(b[0] - f.p[0] - dx / (d || 1) * 0.6, b[2] - f.p[2] - dz / (d || 1) * 0.6) < 0.8, v = near ? 0 : 1.25;
      if (d < 0.12) { if (++f.pi >= f.path.length) { f.path = null; f.v = null; f.wait = f.away ? 14 + Math.random() * 20 : 40 + Math.random() * 60; f.pose = f.away ? 'stand' : f.hp; if (!f.away) f.yaw = f.hy; } return; }
      const s = Math.min(d, v * dt) / d; f.p[0] += dx * s; f.p[2] += dz * s; f.p[1] = this.sim.world.floorAt(f.p[0], f.p[2], 0.2, f.p[1] + 0.6) ?? q[1]; f.v = [dx / d * v, 0, dz / d * v]; f.yaw = Math.atan2(-dx, -dz); return;
    }
    if (this.cur || f.talk > 0 || (f.main && this.pendingTalk())) return; f.wait -= dt; if (f.wait > 0) return;
    const go = f.street ? this.corners : this.stops, to = f.away && !f.street ? f.home : this.spots[go[Math.floor(Math.random() * go.length)]]; if (!f.away && this.folk.some((o) => o !== f && Math.hypot(o.p[0] - to[0], o.p[2] - to[2]) < 1.2)) { f.wait = 5; return; }
    const path = this.sim.nav.path(f.p, to); f.away = !f.away; if (!path || path.length < 2) { f.away = false; f.wait = 60; return; } f.path = [...path.slice(1), [...to]]; f.pi = 0; f.pose = null; f.at = null;
  }
  pendingTalk() { return this.done0 > 0 && (this.D.base?.talks || []).some((T) => T.stage === this.stage && !this.done.has(T.id)); }
  // what somebody has to say right now: the lines that fit, each once, then round again
  line(f) {
    const n = this.done0, h = this.hq, day = this.o.day || 1, key = f.street ? 'street' : f.who.startsWith('surv') ? 'any' : f.who, L = this.C.lines.filter((l) => l.who === key && n >= (l.s0 ?? 0) && n <= (l.s1 ?? 9) && (!l.st || (h[l.st] || 0) >= l.lv) && day >= (l.day || 0) && (this.o.people || 0) >= (l.people || 0) && (!l.lost || this.o.lost) && (!l.ph || (l.ph === 'day') === !!this.lit) && (!l.by || l.by === f.nm) && (!l.ch || (h.ch || {})[l.ch.slice(0, -2)] === l.ch.slice(-1)));
    if (!L.length) return null; let R = L.filter((l) => !this.said.has(l.t)); if (!R.length) { for (const l of L) this.said.delete(l.t); R = L; } const l = R[Math.floor(Math.random() * R.length)]; this.said.add(l.t); return l.t;
  }
  // the person the player is closest to turns their head to look (people notice you)
  update(dt, hud, inp) {
    const P = this.sim.player(this.pid), b = P.body;
    for (const f of this.folk) { f.talk = Math.max(0, f.talk - dt * 1.5); const d = Math.hypot(f.p[0] - b.p[0], f.p[2] - b.p[2]); f.look = d < 3.2 && !this.cur ? [b.p[0], b.p[1] + 1.6, b.p[2]] : null; }
    // talks: one at a time, each once
    for (const f of this.folk) this.walk(f, dt);
    if (!this.cur && this.done0 > 0) for (const T of this.D.base?.talks || []) {
      if (T.stage !== this.stage || this.done.has(T.id) || (T.after && !this.done.has(T.after))) continue;
      const sp = this.spots[T.spot]; if (!sp || Math.hypot(sp[0] - b.p[0], sp[2] - b.p[2]) > T.r) continue;
      this.cur = { T, i: -1, t: 0 }; this.done.add(T.id); this.o.onHeard?.(T.id); break;
    }
    if (this.cur) {
      const C = this.cur; C.t -= dt;
      if (C.t <= 0) {
        C.i++; const L = C.T.lines[C.i];
        if (!L) this.cur = null;
        else {
          const [who, text] = L; C.t = Math.max(2.4, text.length * 0.075) + 0.35;
          hud?.onEvent({ t: 'say', who: NAMES[who] || who, text });
          const f = this.folk.find((q) => q.who === who), prev = C.T.lines[C.i - 1]?.[0], pf = prev && (prev === this.me ? { p: b.p } : this.folk.find((q) => q.who === prev));
          if (f) { f.talk = 1.6; f.lookAt = pf ? [pf.p[0], pf.p[1] + 1.6, pf.p[2]] : null; }
        }
      }
      if (this.cur) for (const f of this.folk) if (f.talk > 0 || C.T.lines.some((l) => l[0] === f.who)) { const sp = this.folk.find((q) => q.who === C.T.lines[C.i]?.[0]); f.look = sp && sp !== f ? [sp.p[0], sp.p[1] + 1.5, sp.p[2]] : f.lookAt; }
    }
    this.people.update(dt, this.folk.filter((f) => Math.hypot(f.p[0] - b.p[0], f.p[2] - b.p[2]) < 55).map((f) => ({ id: f.id, who: f.who, p: f.p, yaw: f.yaw, pose: f.pose === 'stand' ? null : f.pose, v: f.v, talk: Math.min(1, f.talk), at: f.look || f.at })));
    // things to use
    let near = null;
    let label = '';
    for (const m of this.uses) { if (!this.actions[m.id] || Math.hypot(m.p[0] - b.p[0], m.p[2] - b.p[2]) >= (m.r || 2) || Math.abs(m.p[1] - b.p[1]) > 2.5) continue; const l = this.o.label ? this.o.label(m) : m.label; if (l) { near = m; label = l; } }
    if (!near && !this.cur) { let bd = 2.1; for (const f of this.folk) { const d = Math.hypot(f.p[0] - b.p[0], f.p[2] - b.p[2]); if (d < bd && Math.abs(f.p[1] - b.p[1]) < 1.5) { bd = d; near = f; label = this.o.wants?.(f.who) ? `اسمع ما عند ${f.nm || NAMES[f.who]}` : `تحدّث إلى ${f.nm || NAMES[f.who]}`; } } }
    // the next gate of the story, marked on the way (also from inside the cinema)
    if (hud) { const c = this.hq.city, d = c && c.open.find((x) => !c.done.includes(x)), m = d && this.uses.find((u) => u.id === 'gate' && u.d === d); hud.extGoal = m ? { p: m.p, text: b.p[2] < 1 ? 'المدينة خلف باب السينما: بوابة الحيّ التالي' : 'بوابة الحيّ التالي' } : null; }
    if (hud) hud.extPrompt = near ? `[F] ${label}` : '';
    const use = !!inp?.use; if (use && !this.prevUse && near) { if (near.who && this.o.wants?.(near.who)) this.o.onQuest?.(near.who); else if (near.who) { const t = this.line(near); if (t) { hud?.onEvent({ t: 'say', who: near.nm || NAMES[near.who], text: t }); near.talk = Math.max(2, t.length * 0.05); this.o.onChat?.(near); } } else this.actions[near.id]?.(near); } this.prevUse = use;
  }
  dispose() { this.people.dispose(); }
}
