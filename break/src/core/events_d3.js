// District 3 set pieces: the Flying Port. Called by name from beats or from shootable boxes.
import { damageEnemy, damagePlayer } from './combat.js';

const centre = (M, grp) => { const g = M.group(grp); const b = g?.boxes[0], d = g?.decos[0]; return b ? [b.x, b.y, b.z] : d ? [d.x, d.y, d.z] : [0, 0, 0]; };
// the rule at work: whatever is cut loose floats away, and the clones standing on it go with it
const floatAway = (M, p, r, dmg = 60) => { for (const e of M.sim.enemies) if (e.alive && !e.boss && Math.hypot(e.body.p[0] - p[0], e.body.p[2] - p[2]) < r) { damageEnemy(M.sim, e, dmg, { how: 'float', up: 7 }); if (e.alive) e.st.float = Math.max(e.st.float, 5); } };

export const EVENTS = {
  // cut the strap: the stack across the quay lifts off and drifts into the sky
  stackrise(M) {
    const c = centre(M, 'stackA');
    M.groupAct('stackA', 'rise'); M.groupAct('strap', 'remove'); floatAway(M, c, 9, 80);
    M.emit({ t: 'quake', p: c, k: 0.5 }); M.emit({ t: 'creak', p: c });
  },
  // the bottom row of the container yard comes loose and floats up, one stack after another
  liftoff(M) {
    for (let c = 0; c < 5; c++) M.later(c * 0.5, () => { const p = centre(M, 'loose' + c); M.groupAct('loose' + c, 'rise'); floatAway(M, p, 4.5, 40); });
    M.emit({ t: 'creak', p: centre(M, 'loose2') });
  },
  // the engine starts: the ship lurches, everything loose on the deck slides and the clones go over the side
  shiplurch(M) {
    const sim = M.sim, sp = M.space?.id;
    M.emit({ t: 'quake', p: sim.players[0]?.body.p || [0, 0, 0], k: 1.5 }); M.emit({ t: 'lurch' });
    for (const e of sim.enemies) if (e.alive && !e.boss) { damageEnemy(sim, e, 90, { how: 'lurch', dir: [1, 0, 0], knock: 16, up: 4 }); if (e.alive) e.st.float = Math.max(e.st.float, 3); }
    for (const P of sim.players) if (P.alive && !P.down) { P.body.v[0] += 5; P.body.v[1] = 3; }
    void sp;
  },
  // the boom you came along breaks behind you
  boomdrop(M) { const c = centre(M, 'boomA0'); M.groupAct('boomA0', 'fall'); M.sim.checkpoint = M.markById('c05') || M.sim.checkpoint; for (const P of M.sim.players) if (P.alive && P.body.p[2] > c[2] - 10.5 && Math.abs(P.body.p[0] - c[0]) < 3 && P.body.p[1] > c[1] - 2) M.sim.placeAt(P, M.markById('c05')); M.emit({ t: 'quake', p: c, k: 1 }); M.emit({ t: 'creak', p: c }); },
  // the dock gate gives way: the sea comes in as a wall of slow water and sweeps the basin
  gateburst(M) {
    const sim = M.sim, g = centre(M, 'gate');
    M.groupAct('gate', 'open'); M.emit({ t: 'quake', p: g, k: 1.4 });
    const fy = g[1] - 7;
    M.emit({ t: 'flood', p: [g[0], fy, g[2] + 25], r: 32, y: fy + 0.05, rise: 0.9 }); M.flags.flood = true;
    for (let i = 0; i < 5; i++) M.later(0.3 + i * 0.35, () => {
      const zf = g[2] + 4 + i * 9;
      for (const e of sim.enemies) if (e.alive && !e.boss && e.body.p[1] < fy + 1.5 && Math.abs(e.body.p[2] - zf) < 5) damageEnemy(sim, e, 160, { how: 'water', dir: [0, 0, 1], knock: 14, up: 3 });
      for (const P of sim.players) if (P.alive && !P.down && P.body.p[1] < fy + 1.5 && Math.abs(P.body.p[2] - zf) < 5 && !P.waterHit) { P.waterHit = true; damagePlayer(sim, P, 15, [P.body.p[0], fy, zf - 3], { how: 'water' }); P.body.v[2] += 9; P.body.v[1] = 4; }
    });
    M.later(3, () => { for (const P of sim.players) P.waterHit = false; });
  },
};
