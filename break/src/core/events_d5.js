// District 5 set pieces: the System's heart. Called by name from beats or from shootable boxes.
import { damageEnemy } from './combat.js';

const hitNear = (M, p, r, dmg, o = {}) => { for (const e of M.sim.enemies) if (e.alive && !e.boss && Math.hypot(e.body.p[0] - p[0], e.body.p[2] - p[2]) < r && (o.dy == null || Math.abs(e.body.p[1] - p[1]) < o.dy)) damageEnemy(M.sim, e, dmg, { how: o.how || 'crush', up: o.up ?? 4 }); };
const say = (M, key) => { const L = M.sim.D.story?.lines?.[key]; if (L) M.emit({ t: 'say', key, who: L.who, text: L.ar }); };
// the district's rule: the four stolen rules in turn (the sky shows which is on)
const shift = (M, cycle, period) => { const s = M.sim; s.ruleHold = false; s.ruleBase = { id: 'shift', cycle, period }; s.shiftI = 0; s.shiftT = 0; s.shiftWarn = false; s.setRule(cycle[0]); };
const hold = (M, id) => { const s = M.sim; s.ruleHold = true; s.setRule(id); M.emit({ t: 'spinerule', id }); };
// a ticker runs every step until it returns true
const tick = (M, fn) => (M.tickers ||= []).push(fn);

function vat(M, i, b) {
  const k = 'vat' + i; if (M.flags[k + 'gone']) return; M.flags[k + 'gone'] = true;
  const m = M.marks.find((x) => x.t === 'vat' && x.id === k), p = m ? m.p : [0, 0, 0];
  M.groupAct(k, 'break'); M.emit({ t: 'shatter', p: [p[0], p[1] + 2, p[2]], big: true }); M.emit({ t: 'spill', p: [...p] }); M.emit({ t: 'quake', p, k: 0.5 });
  hitNear(M, p, 5, 400, { how: 'glass', dy: 3 });
  M.flags.vats = (M.flags.vats || 0) + 1;
  { const next = M.marks.find((x) => x.t === 'vat' && !M.flags[x.id + 'gone']); if (next && M.goal?.id?.startsWith('vat')) { M.goal = { text: M.goal.text, p: next.p, id: next.id }; M.emit({ t: 'goal', text: M.goal.text }); } }
  if (M.flags.vats === 1) say(M, 'd5_vat_salim');
  if (M.flags.vats >= 2) M.flags.vats2 = true;
  if (M.flags.vats >= 4 && !M.flags.vatsdone) {
    M.flags.vatsdone = true; M.emit({ t: 'linesstop' });
    for (const E of M.elevs) if (E.m.lock) E.open = true;
    M.later(1, () => say(M, 'd5_vats_layla'));
  }
}

export const EVENTS = {
  rules_bridge(M) { shift(M, ['still', 'lowgrav'], 20); },
  rules_all(M) { shift(M, ['still', 'sound', 'lowgrav', 'reflect'], 30); },
  // the flat deck behind folds up into the sky; anyone still on it is thrown to the top
  bridgefold(M) {
    const cp = M.markById('b2'); if (cp) M.sim.checkpoint = cp;
    for (const id of ['b0', 'b1']) { const m = M.markById(id); if (m) m.off = true; }
    for (const P of M.sim.players) if (P.alive && cp && P.body.p[2] > cp.p[2] + 30) { M.sim.placeAt(P, cp); M.emit({ t: 'pulledup', who: P.id }); }
    M.groupAct('bfold', 'rise'); M.emit({ t: 'bridgefold' }); M.emit({ t: 'quake', p: cp ? cp.p : [0, 0, 0], k: 1.1 });
    hitNear(M, cp ? [cp.p[0], cp.p[1], cp.p[2] + 55] : [0, 0, 0], 30, 999, { how: 'fall' });
  },
  rainup(M) { M.emit({ t: 'rainup', on: true }); },
  rainoff(M) { M.emit({ t: 'rainup', on: false }); },
  // gravity lets go: everything falls up for a moment, then slams back down. Repeats while you are on the street
  gravflip(M) {
    const s = M.sim; if (M.flipping) return; M.flipping = true;
    const was = s.rule?.id, wasHold = s.ruleHold; s.ruleHold = true; s.setRule('lowgrav');
    s.M.gravity = s.M0.gravity * -0.32; s.g = 23 * -0.32;
    M.emit({ t: 'gravflip', on: true });
    for (const P of s.players) if (P.alive && P.body.onGround) { P.body.v[1] = 3; P.body.onGround = false; }
    for (const e of s.enemies) if (e.alive && !e.boss) { e.body.v[1] = 3; e.body.onGround = false; e.flail = 3; }
    for (const pr of s.props || []) if (pr.v) pr.v[1] = 4;
    M.later(1.5, () => { s.M.gravity = s.M0.gravity * 1.2; s.g = 23 * 1.2; M.emit({ t: 'gravflip', on: false }); });
    M.later(3.2, () => { s.ruleHold = wasHold; s.setRule(was); M.flipping = false; });
    M.flipN = (M.flipN || 0) + 1;
    if (M.flipN < 3) M.later(22, () => { if (M.space?.id === 'street') EVENTS.gravflip(M); });
  },
  // the lines overload if the vats hold out too long: the lift opens anyway
  vatsforce(M) { if (M.flags.vatsdone) return; for (let i = 0; i < 4; i++) if (!M.flags['vat' + i + 'gone']) vat(M, i); },
  vat0(M, b) { vat(M, 0, b); }, vat1(M, b) { vat(M, 1, b); }, vat2(M, b) { vat(M, 2, b); }, vat3(M, b) { vat(M, 3, b); },
  // the belts: whatever stands on them is carried toward the end of the hall
  lineson(M) {
    const belts = M.marks.filter((m) => m.t === 'belt'); M.emit({ t: 'lineson' });
    tick(M, (dt) => {
      if (M.space?.id !== 'factory') return true;
      const on = (b, m) => b.onGround && b.p[0] > m.x0 && b.p[0] < m.x1 && b.p[2] < m.z0 && b.p[2] > m.z1 && Math.abs(b.p[1] - m.p[1]) < 0.4;
      for (const m of belts) {
        for (const P of M.sim.players) if (P.alive && on(P.body, m)) { P.body.p[0] += m.v[0] * dt; P.body.p[2] += m.v[1] * dt; }
        for (const e of M.sim.enemies) if (e.alive && !e.boss && on(e.body, m)) { e.body.p[0] += m.v[0] * dt; e.body.p[2] += m.v[1] * dt; }
      }
      return false;
    });
  },
  // the warm room: the walls and the ceiling fly off into the violet sky; the light goes cold
  roomstretch(M) { M.groupAct('roomwalls', 'rise'); M.emit({ t: 'roomstretch' }); M.emit({ t: 'quake', p: M.markById('r0')?.p || [0, 0, 0], k: 0.4 }); },
  // the spine: every turn of the spiral obeys one rule
  spine_r1(M) { hold(M, 'still'); }, spine_r2(M) { hold(M, 'lowgrav'); }, spine_r3(M) { hold(M, 'sound'); }, spine_r4(M) { hold(M, 'reflect'); },
  // at the top the slabs below come apart and float away
  spinebreak(M) {
    const cp = M.markById('sp4'); if (cp) M.sim.checkpoint = cp;
    for (const id of ['sp0', 'sp1', 'sp2', 'sp3']) { const m = M.markById(id); if (m) m.off = true; }
    for (const P of M.sim.players) if (P.alive && cp && P.body.p[1] < cp.p[1] - 4) { M.sim.placeAt(P, cp); M.emit({ t: 'pulledup', who: P.id }); }
    for (let k = 0; k < 3; k++) M.later(0.4 + k * 0.7, () => M.groupAct('spT' + k, 'rise'));
    M.emit({ t: 'spinebreak' }); M.emit({ t: 'quake', p: cp ? cp.p : [0, 0, 0], k: 0.9 });
    EVENTS.rules_all(M);
  },
};
