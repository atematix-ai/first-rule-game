// The stories people in the cinema ask for, and the notes left behind in the city (data/quests.json). Rules on
// plain data (shared by the browser save and the co-op server), and the part that lives inside a night.
// loop.q[id]: absent = not taken, 1..n = that step is next, n+1 = go back and tell them, n+2 = finished.
import { Rng } from './rng.js';
import { dist2xz } from './combat.js';

export const questOf = (D, id) => D.quests.quests.find((q) => q.id === id);
export function questState(D, loop, Q) {
  const n = loop.q?.[Q.id] || 0, k = Q.steps.length; return n === 0 ? (loop.day >= Q.day ? 'new' : 'shut') : n <= k ? 'on' : n === k + 1 ? 'back' : 'done';
}
// a finished story ends with a decision: loop.ch[id] = 'a' | 'b'. Its small effect lasts, and the cinema shows it
export const choiceOf = (D, loop, id) => { const c = loop.ch?.[id]; return c ? questOf(D, id)?.choice?.[c] || null : null; };
export const choiceFx = (D, loop, k) => { let v = 0; for (const id in loop.ch || {}) v += choiceOf(D, loop, id)?.fx?.[k] || 0; return v; };
export function cleanStory(D, o, l) {
  o.q = {}; for (const Q of D.quests.quests) { const n = l?.q?.[Q.id]; if (Number.isInteger(n) && n > 0) o.q[Q.id] = Math.min(n, Q.steps.length + 2); }
  o.ch = {}; for (const Q of D.quests.quests) if (o.q[Q.id] === Q.steps.length + 2) { const c = l?.ch?.[Q.id]; if (c === 'a' || c === 'b') o.ch[Q.id] = c; }
  o.notes = Array.isArray(l?.notes) ? D.quests.notes.map((n) => n.id).filter((id) => l.notes.includes(id)) : [];
}
// the step waiting in this place tonight, as "id:step"
export function tonight(D, loop, place) { for (const Q of D.quests.quests) { const n = loop.q?.[Q.id] || 0; if (n && Q.steps[n - 1]?.place === place) return Q.id + ':' + n; } return null; }
export const stepOf = (D, key) => { const [id, n] = String(key || '').split(':'), Q = questOf(D, id), s = Q?.steps[n - 1]; return s ? { Q, n: +n, S: s } : null; };
export const notesIn = (D, place, day) => { const L = D.quests.notes.filter((n) => n.place === place); return L.length ? [L[day % L.length], L[(day + 1) % L.length]] : []; };
// what a night changed: notes stay found whatever happened, a step counts only if the team came home
export function settleStory(D, o, r, gain) {
  let pay = 0; if (!r.story) return pay;
  for (const id of r.story.notes) if (D.quests.notes.some((n) => n.id === id) && !o.notes.includes(id)) { o.notes = D.quests.notes.map((n) => n.id).filter((x) => x === id || o.notes.includes(x)); gain.notes = (gain.notes || 0) + 1; pay += 15; }
  const T = r.won && stepOf(D, r.story.quest); if (T && o.q[T.Q.id] === T.n) { o.q[T.Q.id]++; gain.quest = T.Q.name; }
  return pay;
}

const HOLD_R = 8;
export class Tale {
  constructor(V, sim, place) {
    this.V = V; this.sim = sim; const M = sim.level.marks.filter((m) => m.t === 'task' && m.set !== (V.plan.raid ? 'cut' : V.plan.task)), r = new Rng((sim.opts.seed ?? 1) + ':tale' + V.day); r.shuffle(M);
    const T = stepOf(sim.D, sim.opts.quest), far = M.findIndex((m) => dist2xz(m.p, V.home.p) > 22 * 22), at = T && T.S.place === place ? M.splice(Math.max(0, far), 1)[0] : null;
    this.q = at ? { id: 'q', key: sim.opts.quest, Q: T.Q, S: T.S, p: [...at.p], st: 0, t: T.S.sec || 0, e: null } : null; // st 0 waiting, 1 running, 2 done
    this.notes = notesIn(sim.D, place, V.day).slice(0, M.length).map((N, i) => ({ id: N.id, N, p: [...M[i].p], got: false }));
  }
  // the one who carries it, with two rifles
  populate() { const q = this.q; if (q?.S.kind !== 'hunt') return; const e = this.V.put(q.S.type, [q.p[0], q.p[1] + 0.05, q.p[2]]); e.maxHp *= 1.8; e.hp = e.maxHp; e.home = [...q.p]; q.e = e.id; this.en = e; for (const s of [-1, 1]) this.V.put('guard', [q.p[0] + s, q.p[1] + 0.05, q.p[2] + 0.6]); }
  near(at) { const q = this.q; if (q && q.st === 0 && q.S.kind !== 'hunt') at('story', q, q.p); for (const n of this.notes) if (!n.got) at('note', n, n.p); }
  use(P, n) {
    const sim = this.sim; if (n.kind === 'note') { n.o.got = true; sim.emit({ t: 'note', who: P.id, id: n.o.id, p: [...n.o.p] }); return; }
    const q = this.q; if (q.S.pack) this.V.pack(q.S.pack, q.p); if (q.S.kind === 'take') { this.done(P.id); return; }
    q.st = 1; sim.emit({ t: 'storyon', who: P.id, p: [...q.p] });
  }
  done(who) { const q = this.q; q.st = 2; for (const P of this.sim.players) P.shards += 40; this.sim.emit({ t: 'storydone', who, key: q.key, p: [...q.p] }); }
  step(dt) {
    const q = this.q; if (!q || q.st === 2) return;
    if (this.en) { q.p = [...this.en.body.p]; if (!this.en.alive) this.done(null); return; }
    if (q.st !== 1) return; q.on = this.sim.players.some((P) => P.alive && !P.down && dist2xz(P.body.p, q.p) < HOLD_R * HOLD_R && Math.abs(P.body.p[1] - q.p[1]) < 3); if (!q.on) return;
    const half = q.S.sec / 2, was = q.t; q.t -= dt; if (was > half && q.t <= half && q.S.pack) this.V.pack(q.S.pack, q.p); if (q.t <= 0) this.done(null);
  }
  result() { return { quest: this.q?.st === 2 ? this.q.key : null, notes: this.notes.filter((n) => n.got).map((n) => n.id) }; }
}
