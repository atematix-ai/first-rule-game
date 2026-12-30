// Upgrade 41: how people carry themselves. The step cycle (upgrade 14) stays; this adds what a body does round it:
// legs that go where the body goes (sideways and backwards too) while the chest keeps facing its target, a lean into
// speeding up, braking and turning, feet that stay put until a turn is big enough to step, knees that take a landing,
// breath that follows effort, and a weapon that lags a little behind the hands. Only looks: no speed or aim changes.
import { defineUp, upOn } from './upgrades.js';
defineUp('livemove', '41 · حركة أكثر حياة', { desc: 'خطوات جانبية وخلفية، وميل مع التسارع والدوران، وركبتان تمتصّان الهبوط، ونَفَس يعلو بعد الجري' });
const PI = Math.PI, wrap = (a) => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; }, cl = (v, m) => Math.max(-m, Math.min(m, v)), ease = (a, b, dt, r) => a + (b - a) * (1 - Math.exp(-dt * r));
const ZERO = { hip: 0, lean: 0, roll: 0, bend: 0, back: 1, lag: 0, up: 0, side: 0 };
// once per frame, before the step cycle. dyaw: how far the body turned this frame
export function liveMove(A, o, dt, sp, dyaw) {
  if (!upOn('livemove') || dt <= 0) { A.live = null; return ZERO; }
  const v = o.v || [0, 0, 0], L = A.live ||= { vx: v[0], vz: v[2], af: 0, ar: 0, w: 0, hip: 0, back: 1, feet: A.yaw, step: 0, from: 0, foot: 1, dip: 0, dv: 0, air: false, eff: 0, br: 0, lag: 0 };
  const s = Math.sin(A.yaw), c = Math.cos(A.yaw), h = Math.min(dt, 0.05), fw = -(v[0] * s + v[2] * c), rt = v[0] * c - v[2] * s;
  // acceleration in the body's own directions, smoothed: a server sends speeds in steps
  const ax = cl((v[0] - L.vx) / dt, 30), az = cl((v[2] - L.vz) / dt, 30); L.vx = v[0]; L.vz = v[2]; L.af = ease(L.af, -(ax * s + az * c), h, 7); L.ar = ease(L.ar, ax * c - az * s, h, 7); L.w = ease(L.w, cl(dyaw / dt, 6), h, 9);
  // where the legs point against the chest; past a right angle they walk backwards instead
  let want = 0; if (sp > 0.35) { let a = Math.atan2(-rt, fw); if (Math.abs(a) > (L.back < 0 ? 1.45 : 1.85)) { L.back = -1; a = wrap(a + PI); } else L.back = 1; want = cl(a, 1.1); } else L.back = 1;
  let bend = 0, lift = 0;
  if (sp > 0.35) { L.feet = A.yaw; L.step = 0; L.hip = ease(L.hip, want, h, 11); }
  else {
    let d = wrap(L.feet - A.yaw); // standing: the feet keep their place, then take one step round
    if (!L.step && Math.abs(d) > 0.62) { L.step = 1e-3; L.from = d; L.foot = d > 0 ? 1 : -1; }
    if (L.step) { L.step = Math.min(1, L.step + h / 0.36); const e = L.step * L.step * (3 - 2 * L.step); d = d * (1 - e); lift = Math.sin(PI * L.step) * 0.5; if (L.step >= 1) { L.step = 0; L.feet = A.yaw; d = 0; } }
    d = cl(d, 0.95); L.feet = wrap(A.yaw + d); L.hip = ease(L.hip, d, h, 22);
  }
  // landing: a spring in the knees, deeper the harder the fall
  if (o.air) { L.vy = v[1] || 0; L.air = true; } else if (L.air) { L.air = false; L.dv = Math.min(2.6, 0.9 + Math.abs(L.vy || 0) * 0.16); }
  L.dv += (-L.dip * 150 - L.dv * 17) * h; L.dip = Math.max(-0.04, L.dip + L.dv * h); bend = Math.max(0, L.dip);
  L.eff = ease(L.eff, sp > 4.5 ? 1 : 0, h, sp > 4.5 ? 0.35 : 0.14); L.br += h * (1.6 + 2.8 * L.eff); L.lag = ease(L.lag, cl(-L.w * 0.05, 0.16), h, 12);
  const k = sp > 0.35 ? 1 : 0.35, still = o.pose === 'sit' || o.pose === 'down' || o.pose === 'lean';
  if (still) { L.feet = A.yaw; L.hip = ease(L.hip, 0, h, 12); return { ...ZERO, breath: Math.sin(L.br) * 0.02, eff: L.eff }; }
  return { hip: L.hip, back: L.back, lean: cl(-L.af * 0.013, 0.15) * k, roll: cl(-L.ar * 0.012 + L.w * Math.min(6, sp) * 0.011, 0.15) * k, bend, lift, foot: L.foot, breath: Math.sin(L.br) * (0.012 + 0.05 * L.eff), eff: L.eff, lag: L.lag, up: Math.sin(L.br) * 0.004 * (1 + 2 * L.eff) + (sp > 0.35 ? Math.sin((A.ph2 || 0) * 4 * PI) * 0.007 * Math.min(1.6, sp / 3) : 0) - bend * 0.25, side: sp > 0.35 ? Math.sin((A.ph2 || 0) * 2 * PI) * 0.008 * Math.min(1.6, sp / 3) : 0 };
}
// after the poses are chosen: turn the trunk back over the turned pelvis, breathe, take the step, bend the knees
export function liveTrunk(M, T, walking) {
  if (M === ZERO) return 0; const add = (n, i, v) => { if (T[n]) T[n][i] += v; };
  add('spine', 1, -M.hip * 0.42); add('chest', 1, -M.hip * 0.58); add('spine', 0, (M.breath || 0) * 0.3 + M.bend * 0.9); add('chest', 0, (M.breath || 0) + (M.eff || 0) * 0.05); add('head', 0, -(M.breath || 0) * 0.8 - M.bend * 0.5 + M.lean * 0.7); add('head', 2, -M.roll * 0.8); if (!T.armR) return walking ? 0 : knees(M, T);
  add('armR', 2, -(M.breath || 0) * 0.5 - M.bend * 1.2); add('armL', 2, (M.breath || 0) * 0.5 + M.bend * 1.2); return walking ? 0 : knees(M, T);
}
function knees(M, T) {
  const b = M.bend * 3.4; for (const s of ['R', 'L']) { const up = M.lift && (s === 'R') === (M.foot > 0) ? M.lift : 0; if (T['thigh' + s]) { T['thigh' + s][0] += b + up; T['shin' + s][0] -= 2 * b + up * 1.9; T['foot' + s][0] += b + up * 0.7; } } return 0.87 * (1 - Math.cos(b));
}
