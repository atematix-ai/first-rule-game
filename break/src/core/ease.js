// «Automatic» difficulty: the clones hit softer after you fall, and a little harder while you stay on your feet.
// Only how hard, how straight and how often they strike changes; never how many there are or how much they can take,
// so a fight never changes shape in the middle. Numbers: balance.json › ease. Whoever runs the Sim decides it, from
// what happened in the fight alone, so two machines given the same inputs agree.
export const cleanEase = (D, x) => { const E = D.balance.ease; x = +x; return Number.isFinite(x) && x > 0 ? Math.max(E.min, Math.min(E.max, x)) : E.start; };
export const isAuto = (sim) => sim.opts.difficulty === 'auto';
const move = (sim, d) => { sim.ease = cleanEase(sim.D, sim.ease + d); sim.setMods(); };
// laid over the multipliers of setMods()
export function easeMods(sim, m) { if (!isAuto(sim)) return; const e = sim.ease; m.enemyDmg *= e; m.enemyAcc *= Math.min(1.06, 0.5 + 0.5 * e); m.aggro *= Math.sqrt(e); }
export function easeEvent(sim, ev) {
  if (!isAuto(sim)) return; const E = sim.D.balance.ease;
  if (ev.t === 'pdown' || ev.t === 'pdeath') { const P = sim.player(ev.who); if (!P || P.mate) return; sim.calm = 0; move(sim, ev.t === 'pdown' ? -E.down : -(sim.players.length > 1 ? E.fall - E.down : E.fall)); }
  else if ((ev.t === 'nightend' || ev.t === 'scavend') && !ev.won) move(sim, -E.lost);
}
export function stepEase(sim) { // once a second
  if (!isAuto(sim) || sim.activity() !== 'combat') return; const H = sim.players.filter((P) => !P.mate && P.alive && !P.down); if (!H.length) return;
  const E = sim.D.balance.ease; sim.calm = (sim.calm || 0) + H.reduce((s, P) => s + P.hp / P.maxHp, 0) / H.length; if (sim.calm >= E.every) { sim.calm = 0; move(sim, E.rise); }
}
