// District 2 set pieces: the Opera and the Metro. Called by name from beats or from shootable boxes.
import { damageEnemy, damagePlayer } from './combat.js';

const centre = (M, grp) => { const g = M.group(grp); const b = g?.boxes[0], d = g?.decos[0]; return b ? [b.x, b.y, b.z] : d ? [d.x, d.y, d.z] : [0, 0, 0]; };
const crushUnder = (M, p, r, dmg = 400) => { for (const e of M.sim.enemies) if (e.alive && !e.boss && (e.body.p[0] - p[0]) ** 2 + (e.body.p[2] - p[2]) ** 2 < r * r && e.body.p[1] < p[1]) damageEnemy(M.sim, e, dmg, { how: 'crush', up: 2 }); };
// a crash is loud: the bell meter jumps (the rule still counts a sound you didn't make with a gun)
const loud = (M, k) => { const s = M.sim; if (s.rule?.id === 'sound') s.noiseLvl = Math.min(1.2, s.noiseLvl + k); };

export const EVENTS = {
  // shoot the chain: the chandelier drops on the clones standing under it
  chandfall(M) {
    const c = centre(M, 'chand');
    M.groupAct('chand', 'fall'); M.groupAct('chandchain', 'remove');
    M.later(0.55, () => { crushUnder(M, [c[0], 20, c[2]], 4.2, 600); M.groupAct('chandrub', 'appear'); M.emit({ t: 'quake', p: [c[0], 0, c[2]], k: 1 }); M.emit({ t: 'shatter', p: [c[0], 0.5, c[2]], n: 60 }); loud(M, 0.5); });
  },
  // the doors to the backstage open when the hall is quiet again
  lobbyopen(M) { M.groupAct('l_door', 'open'); },
  // backstage: a sandbag on its rope — falls on whoever is under it
  ...Object.fromEntries([0, 1, 2, 3, 4].map((i) => ['bag' + i, (M) => { const c = centre(M, 'bag' + i); M.groupAct('bag' + i, 'fall'); M.later(0.35, () => { crushUnder(M, [c[0], c[1] + 2, c[2]], 2.2, 300); M.emit({ t: 'thud', p: [c[0], c[1] - 1, c[2]], big: true }); loud(M, 0.15); }); }])),
  // cut the backdrop's rope: it comes down and the stage is open below the gallery
  curtainfall(M) {
    M.groupAct('drop', 'fall'); M.emit({ t: 'quake', p: centre(M, 'drop'), k: 0.5 });
    M.flags.dropDown = true;
  },
  // the organ plays by itself: one chord breaks every glass in the hall and throws every clone in the seats
  organ(M) {
    const sim = M.sim, o = M.markById('s_organ')?.p || [0, 0, 0];
    M.emit({ t: 'organ', p: [...o] }); M.emit({ t: 'quake', p: [...o], k: 1.4 });
    for (const e of sim.enemies) if (e.alive && !e.boss) damageEnemy(sim, e, e.body.p[2] < o[2] - 12 ? 500 : 120, { how: 'sound', up: 7, dir: [0, 0, -1], knock: 12 });
    for (const g of ['gl0', 'gl1']) M.groupAct(g, 'fall');
    for (const i of [3, 4, 5, 6]) M.later(0.3 + (i - 3) * 0.25, () => M.groupAct('tier' + i, 'break'));
    loud(M, 1.2);
  },
  // the freight lift under the stage comes back to life
  liftopen(M) { for (const E of M.elevs) if (E.m.lock && E.m.space === M.space?.id) E.open = true; M.emit({ t: 'elev', moving: false, p: M.markById('s_pit')?.p || [0, 0, 0], ding: 1 }); },
  // a train comes out of the dark and smashes the car that blocks the station
  train(M) {
    const car = centre(M, 'car'), sim = M.sim;
    M.emit({ t: 'train', p: [...car] });
    M.later(2.6, () => {
      M.emit({ t: 'grp', id: 'train', act: 'appear' }); M.emit({ t: 'grp', id: 'train', act: 'slide', to: [car[0], 0, car[2] - 10.6], dur: 1.1 });
      M.later(4.5, () => M.emit({ t: 'grp', id: 'train', act: 'slide', back: 1, dur: 3 })); M.later(7.6, () => M.emit({ t: 'grp', id: 'train', act: 'remove' }));
      M.later(1.1, () => {
        M.groupAct('car', 'blast'); M.groupAct('carrub', 'appear'); M.emit({ t: 'quake', p: [...car], k: 1.6 }); M.emit({ t: 'shatter', p: [...car], n: 80 });
        for (const e of sim.enemies) if (e.alive && !e.boss && Math.abs(e.body.p[0] - car[0]) < 3.6 && e.body.p[2] < car[2] + 30 && e.body.p[2] > car[2] - 40) damageEnemy(sim, e, 999, { how: 'crush', up: 8, dir: [0, 0, 1], knock: 20 });
        for (const P of sim.players) if (P.alive && !P.down && Math.abs(P.body.p[0] - car[0]) < 3 && Math.abs(P.body.p[2] - car[2]) < 26 && P.body.p[1] < car[1] + 1) { damagePlayer(sim, P, 35, car, { how: 'crush' }); P.body.v[0] += Math.sign(P.body.p[0] - car[0] || 1) * 12; P.body.v[1] = 7; }
      });
    });
  },
  // tunnels: the old pipes burst; water runs along the floor and the dark is full of steam
  flood(M) {
    const p = M.markById('tn_tbm')?.p || [0, 0, 0];
    M.flags.flood = true; M.emit({ t: 'flood', p: [...p], r: 34, y: p[1] - 1.95, rise: 0.3 }); M.emit({ t: 'quake', p: [...p], k: 0.6 });
  },
};
