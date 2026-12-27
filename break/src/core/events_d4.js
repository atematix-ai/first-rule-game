// District 4 set pieces: the Glass Tower. Called by name from beats or from shootable boxes.
import { damageEnemy } from './combat.js';

const centre = (M, grp) => { const g = M.group(grp); const b = g?.boxes[0], d = g?.decos[0]; return b ? [b.x, b.y, b.z] : d ? [d.x, d.y, d.z] : [0, 0, 0]; };
const spaceAt = (M, id) => M.sim.level.spaces.find((s) => s.id === id)?.at || [0, 0, 0];
const hitNear = (M, p, r, dmg, o = {}) => { for (const e of M.sim.enemies) if (e.alive && !e.boss && !e.link && Math.hypot(e.body.p[0] - p[0], e.body.p[2] - p[2]) < r && (o.dy == null || Math.abs(e.body.p[1] - p[1]) < o.dy)) damageEnemy(M.sim, e, dmg, { how: o.how || 'crush', up: o.up ?? 4 }); };

export const EVENTS = {
  // shoot the clamp under the bridge: it drops with whoever stands on it
  bridgeA(M) {
    if (M.flags.brAdown) return; M.flags.brAdown = true;
    const c = centre(M, 'brA'); M.groupAct('brA', 'fall'); M.groupAct('brAclamp', 'remove');
    for (const e of M.sim.enemies) if (e.alive && !e.boss && Math.abs(e.body.p[2] - c[2]) < 2.2 && Math.abs(e.body.p[0] - c[0]) < 12.5 && e.body.p[1] > c[1] - 1) damageEnemy(M.sim, e, 90, { how: 'fall', up: 1 });
    M.emit({ t: 'shatter', p: c, big: true }); M.emit({ t: 'quake', p: c, k: 0.6 });
  },
  // shoot the clamp on the ceiling: the prism sculpture comes down through the bridge to the floor,
  // and the cable whips the right lift down to the bottom (it resets after a few seconds)
  prismfall(M) {
    const c = centre(M, 'prism'), at = spaceAt(M, 'atrium');
    M.groupAct('prism', 'fall'); M.groupAct('prismclamp', 'remove');
    M.later(0.5, () => { EVENTS.bridgeA(M); hitNear(M, [c[0], at[1], c[2]], 7, 400); M.emit({ t: 'shatter', p: [c[0], at[1], c[2]], big: true }); M.emit({ t: 'quake', p: c, k: 1.4 }); });
    for (const E of M.elevs) if (E.m.space === 'atrium' && E.y0 > at[1] + 1) E.broken = 6;
    M.emit({ t: 'creak', p: c });
  },
  // the sprinklers: water everywhere, the lights fail, red emergency lamps; the water shows the phantoms
  sprinklers(M) {
    M.flags.wet = true; const at = spaceAt(M, 'office');
    M.emit({ t: 'sprinkle', p: at, w: 56, d: 44, y: at[1] + 3.3 });
    for (const e of M.sim.enemies) if (e.alive && e.def.id === 'phantom') e.revealT = 60;
    M.sim.revealPhantoms = 60;
  },
  // every mirror in the maze breaks at once
  shatterall(M) {
    M.groupAct('mirrors', 'break'); const at = spaceAt(M, 'maze');
    M.emit({ t: 'shatter', p: [at[0], at[1] + 1.5, at[2] - 18], big: true, all: 1 }); M.emit({ t: 'quake', p: at, k: 0.8 });
    for (const e of M.sim.enemies) if (e.alive && !e.boss && Math.abs(e.body.p[0] - at[0]) < 19 && e.body.p[2] < at[2] && e.body.p[2] > at[2] - 37) { e.stagger = Math.max(e.stagger || 0, 1.2); damageEnemy(M.sim, e, 40, { how: 'glass' }); }
  },
  // the cooling fails and the fans turn the other way: the whole hall is pulled toward them
  coolfail(M) {
    const at = spaceAt(M, 'servers'), fan = [at[0] + 2, at[1], at[2] - 50];
    M.emit({ t: 'coolfail', p: fan });
    M.wind = { from: fan, toward: true, k: 15, period: 11, on: 10.9, kill: (e) => e.body.p[2] < fan[2] + 2.4 && Math.abs(e.body.p[0] - fan[0]) < 13 && Math.abs(e.body.p[1] - fan[1]) < 3, how: 'fan' };
    M.later(11, () => { if (M.wind?.from === fan) M.wind = null; M.emit({ t: 'coolback' }); });
  },
  // the facade's gusts: toward the void, every 7 s
  windon(M) { M.wind = { dir: [-1, 0], k: 7.5, period: 7, on: 1.4 }; },
  windoff(M) { M.wind = null; },
  // the last cradle's cable snaps at the top: it throws you onto the balcony
  cradlesnap(M, E) {
    M.emit({ t: 'cradlesnap', p: [E.m.p[0], E.y, E.m.p[2]] }); M.emit({ t: 'quake', p: [E.m.p[0], E.y, E.m.p[2]], k: 1.2 });
    for (const P of M.sim.players) if (P.alive && Math.abs(P.body.p[0] - E.m.p[0]) < 2 && Math.abs(P.body.p[2] - E.m.p[2]) < 2 && Math.abs(P.body.p[1] - E.y) < 1) { P.body.v[2] = -8.5; P.body.v[0] = -1.5; P.body.v[1] = 4.5; P.body.onGround = false; }
    const f3 = M.markById('f3'); if (f3) M.sim.checkpoint = f3;
    for (const id of ['f0', 'f1', 'f2']) { const m = M.markById(id); if (m) m.off = true; }
    // anyone still down on the ledges has no cradle any more: the others pull them up onto the balcony
    M.later(2.5, () => { for (const P of M.sim.players) if (P.alive && f3 && Math.hypot(P.body.p[0] - f3.p[0], P.body.p[2] - f3.p[2]) > 9) { M.sim.placeAt(P, f3); M.emit({ t: 'pulledup', who: P.id }); } });
  },
};
// the four steam valves in the server hall: a jet along the aisle beside each valve
for (let i = 0; i < 4; i++) EVENTS['steam' + i] = (M) => {
  const c = centre(M, 'valve' + i), side = Math.sign(c[0] - spaceAt(M, 'servers')[0]) || 1;
  M.emit({ t: 'steam', p: c, len: 11, dir: [0, 0, -1] });
  for (const x of [c[0] - side * 2, c[0] + side * 2]) for (const e of M.sim.enemies) if (e.alive && !e.boss && Math.abs(e.body.p[0] - x) < 1.6 && e.body.p[2] < c[2] + 1 && e.body.p[2] > c[2] - 12) damageEnemy(M.sim, e, 220, { how: 'burn', up: 2 });
};
