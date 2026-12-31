// First steps: one short line at a time, only when the moment for it has come, gone as soon as it is done,
// and never shown twice (kept in this browser). It can be switched off or started over in the settings.
import { keyName } from '../input/keys.js';
import { gunOf } from '../core/weapons.js';
const KEY = 'set_tut'; let seen = new Set(), off = false;
try { const s = localStorage.getItem(KEY); off = s === 'off'; if (s && !off) seen = new Set(JSON.parse(s)); } catch { }
const keep = () => { try { localStorage.setItem(KEY, off ? 'off' : JSON.stringify([...seen])); } catch { } };
export const tutorOn = () => !off;
export function setTutor(on) { off = !on; seen = new Set(); keep(); }
const near = (g, d) => { const b = g.sim.player(g.pid).body.p; return g.sim.enemies.some((e) => e.alive && Math.hypot(e.body.p[0] - b[0], e.body.p[2] - b[2]) < d); };
// id, when it fits (g = the running game, P = the player), the line (k = key name), the event or test that ends it
const STEPS = [
  ['move', () => true, (k, t) => (t ? 'حرّك إبهامك الأيسر لتمشي، والأيمن لتنظر' : `تحرّك: ${k('f')} ${k('l')} ${k('b')} ${k('r')}، وانظر بالفأرة`), (g, P, s, dt) => (s.go = (s.go || 0) + (P.body.speed > 3 ? dt : 0)) > 1.2],
  ['jump', () => true, (k) => `قفزة: ${k('jump')}. وعند حافة عالية تتسلّقها`, 'jump'],
  ['shoot', (g, P) => near(g, 30) && !g.sim.L.base, (k, t) => (t ? 'أطلق النار بالزر الكبير' : 'أطلق النار بالزر الأيسر، وصوّب بالأيمن'), 'shot'],
  ['slide', (g, P) => P.body.speed > 6, (k) => `وأنت تركض: ${k('crouch')} للانزلاق. وأنت واقف: للانحناء`, 'slide'],
  ['dash', (g, P) => near(g, 16), (k) => `اندفع بعيدًا عن الضربة: ${k('dash')}`, 'dash'],
  ['kick', (g, P) => near(g, 3.5), (k) => `اركل القريب منك: ${k('melee')}`, 'kick'],
  ['reload', (g, P) => { const A = P.arsenal, W = gunOf(g.sim, P, A.cur); return W.mag > 3 && A.st[A.cur].mag < W.mag * 0.4 && !g.sim.L.base; }, (k) => `أعد التعبئة: ${k('reload')}`, 'reload'],
  ['cover', (g, P) => g.sim.time - P.hurtTime < 1.5 && P.body.onGround, (k) => `احتمِ بجدار أو حاجز: ${k('cover')}. التصويب يخرجك منه، وتركه يعيدك`, 'cover'],
  ['power', (g, P) => near(g, 14) && Object.values(P.pw).some((p) => p.owned && p.cd <= 0), (k, t, g, P) => { const i = ['burn', 'silence', 'float', 'mirror'].findIndex((x) => P.pw[x]?.owned); return t ? 'اضغط أيقونة القاعدة المسروقة لتستعملها' : `استعمل القاعدة المسروقة: ${k('p' + (i + 1))}`; }, 'power'],
  ['wswitch', (g, P) => P.arsenal.owned.length > 1, (k, t) => (t ? 'اضغط اسم السلاح لتغييره' : 'غيّر السلاح بالعجلة أو بالأرقام'), 'switch'],
  ['heal', (g, P) => P.bag?.med > 0 && P.hp < P.maxHp * 0.5, (k) => `داوِ نفسك: ${k('heal')}`, 'heal'],
  ['ammo', (g, P) => P.bag && Object.keys(g.sim.D.rounds).some((k) => P.bag[k] > 0) && near(g, 40), (k) => `بدّل نوع الذخيرة: ${k('ammo')}`, 'rounds'],
];
export class Tutor {
  constructor(game) { this.g = game; this.cur = null; this.t = 0; this.gap = 1.5; this.e = document.createElement('div'); this.e.className = 'tut'; document.getElementById('hud')?.append(this.e); }
  onEvent(ev) { const g = this.g; if (ev.t === 'pdmg' && ev.who === g.pid) g.sim.player(g.pid).hurtTime = g.sim.time; if (ev.who !== g.pid) return; for (const s of STEPS) if (s[3] === ev.t && !seen.has(s[0]) && !(ev.t === 'cover' && !ev.on)) this.done(s[0]); }
  done(id) { seen.add(id); keep(); if (this.cur?.[0] === id) { this.e.classList.add('ok'); this.cur = null; this.gap = 2.2; this.hide = 0.7; } }
  update(dt) {
    const g = this.g, P = g.sim.player(g.pid); if (off || !P) return;
    if (this.hide > 0 && (this.hide -= dt) <= 0) this.e.className = 'tut';
    if (g.sim.mission?.cine || !P.alive || P.down) { this.e.classList.remove('on'); return; }
    if (this.cur) { this.t += dt; this.e.classList.add('on'); if (typeof this.cur[3] === 'function' && this.cur[3](g, P, this.st, dt)) this.done(this.cur[0]); else if (this.t > 11) { this.e.className = 'tut'; (this.later ||= {})[this.cur[0]] = g.sim.time + 40; this.cur = null; this.gap = 3; } return; }
    this.gap -= dt; if (this.gap > 0) return; this.gap = 0.25;
    const s = STEPS.find((q) => !seen.has(q[0]) && !((this.later?.[q[0]] || 0) > g.sim.time) && q[1](g, P)); if (!s) return;
    const touch = document.body.classList.contains('touch'), names = { crouch: 'زر ⤓', jump: 'زر ⤒', dash: 'زر »', reload: 'زر ⟳', melee: 'زر ✕', heal: 'زر ✚', cover: 'زر ▙', ammo: 'اسم الذخيرة' };
    this.cur = s; this.t = 0; this.st = {}; this.e.textContent = s[2]((id) => (touch ? names[id] || '' : `[${keyName(id)}]`), touch, g, P); this.e.className = 'tut on';
  }
}
