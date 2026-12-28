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
    this.folk = (D.base?.folk?.[this.stage] || []).filter((f) => f.who !== this.me && spots[f.spot]).map((f, i) => {
      const p = spots[f.spot], q = f.face && spots[f.face];
      const yaw = q ? Math.atan2(-(q[0] - p[0]), -(q[2] - p[2])) : (f.yaw ?? Math.PI);
      return { id: 'f' + i, who: f.who, p: [...p], yaw, pose: f.pose, talk: 0, at: q ? [...q] : null, home: [...p] };
    });
  }
  // the person the player is closest to turns their head to look (people notice you)
  update(dt, hud, inp) {
    const P = this.sim.player(this.pid), b = P.body;
    for (const f of this.folk) { f.talk = Math.max(0, f.talk - dt * 1.5); const d = Math.hypot(f.p[0] - b.p[0], f.p[2] - b.p[2]); f.look = d < 3.2 && !this.cur ? [b.p[0], b.p[1] + 1.6, b.p[2]] : null; }
    // talks: one at a time, each once
    if (!this.cur) for (const T of this.D.base?.talks || []) {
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
    this.people.update(dt, this.folk.map((f) => ({ id: f.id, who: f.who, p: f.p, yaw: f.yaw, pose: f.pose, talk: Math.min(1, f.talk), at: f.look || f.at })));
    // things to use
    let near = null;
    let label = '';
    for (const m of this.uses) { if (!this.actions[m.id] || Math.hypot(m.p[0] - b.p[0], m.p[2] - b.p[2]) >= (m.r || 2) || Math.abs(m.p[1] - b.p[1]) > 2.5) continue; const l = this.o.label ? this.o.label(m) : m.label; if (l) { near = m; label = l; } }
    if (hud) hud.extPrompt = near ? `[F] ${label}` : '';
    const use = !!inp?.use; if (use && !this.prevUse && near) this.actions[near.id]?.(near); this.prevUse = use;
  }
  dispose() { this.people.dispose(); }
}
