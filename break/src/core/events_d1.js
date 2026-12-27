// District 1 set-piece events, called by name from the beat script ({do:'event', id}).
// Each one changes collision (groups), spawns zones and tells the renderer what to animate.
import { damageEnemy } from './combat.js';

const centre = (M, grp) => { const g = M.group(grp); const b = g?.boxes[0], d = g?.decos[0]; return b ? [b.x, b.y, b.z] : d ? [d.x, d.y, d.z] : [0, 0, 0]; };

export const EVENTS = {
  // the Eye of the Market falls behind the players and seals the way back
  archfall(M) {
    M.groupAct('arch', 'fall'); M.groupAct('archrub', 'appear');
    M.emit({ t: 'quake', p: centre(M, 'arch'), k: 0.9 });
  },
  // awnings burn in a chain from the entrance toward the exit; the exit gate opens
  clothfire(M) {
    const order = [0, 1, 2, 3, 4, 5, 6, 7];
    order.forEach((i, n) => M.later(n * 0.75, () => M.burnAwning('aw' + i, null)));
    M.later(0.4, () => M.groupAct('c_gate', 'open'));
    M.emit({ t: 'quake', p: centre(M, 'aw0'), k: 0.4 });
  },
  // the tram's charge cracks the fountain, the square floods, the tram slides, the gate opens
  tramcharge(M) {
    const f = centre(M, 'fountain');
    M.emit({ t: 'thunder' });
    M.groupAct('fountain', 'break'); M.flags.flood = true; M.emit({ t: 'flood', p: f, r: 30 });
    M.groupAct('tramA', 'remove'); M.groupAct('tramB', 'appear'); M.emit({ t: 'grp', id: 'tram', act: 'slide' });
    M.later(1.2, () => M.groupAct('t_gate', 'open'));
    for (const e of M.sim.enemies) if (e.alive && Math.hypot(e.body.p[0] - f[0], e.body.p[2] - f[2]) < 11) damageEnemy(M.sim, e, 80, { how: 'shock' });
  },
  // from the roofs: the Guard on his tower burns a row of clones that stood still (a look at the power you will steal)
  glimpse(M) {
    const b = M.marks.find((m) => m.t === 'boss');
    M.emit({ t: 'glimpse', p: b ? [...b.p] : [0, 0, -400] });
  },
  roofcollapse(M) {
    M.groupAct('roofX', 'fall');
    M.emit({ t: 'quake', p: centre(M, 'roofX'), k: 1 });
    M.sim.checkpoint = M.markById('r4') || M.sim.checkpoint;
  },
  // the spice dust goes up: the roof is blown off and the rain falls inside
  dustblast(M) {
    const m = M.markById('blast');
    M.sim.explode([...m.p], 7, 220, M.sim.players[0]?.id, 'dust', 14, 0);
    for (const e of M.sim.enemies) if (e.alive && e.space !== 'x' && Math.abs(e.body.p[2] - m.p[2]) < 18 && Math.abs(e.body.p[0] - m.p[0]) < 18) damageEnemy(M.sim, e, 400, { how: 'dust', up: 6 });
    M.groupAct('roof5', 'blast'); M.flags.openRoof = true;
    M.emit({ t: 'dustblast', p: [...m.p] }); M.emit({ t: 'quake', p: [...m.p], k: 1.2 });
  },
};
