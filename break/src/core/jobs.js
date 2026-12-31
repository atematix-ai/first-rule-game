// The mission board: three jobs for tonight or today, drawn from the day number, so every machine posts the same ones.
// What a player did is counted by the simulation (the server's own in co-op), never reported by a client.
import { Rng } from './rng.js';

export function jobsFor(D, day, phase) {
  const r = new Rng('job' + phase + day), t = Math.min(2, Math.floor((day - 1) / 5)), L = r.shuffle(D.hq.jobs[phase].filter((j) => day >= (j.day || 1)).slice());
  return L.slice(0, D.hq.jobs.count).map((j) => { const n = j.n ? j.n[t] : 0; return { id: j.id, key: j.key, n, max: j.max, name: j.name.replace('{n}', n), pay: Math.round(j.pay * (1 + 0.5 * t)) }; });
}
export const jobDone = (j, T) => (j.max != null ? (T[j.key] || 0) <= j.max : (T[j.key] || 0) >= j.n);
export const newTally = () => ({ kill: 0, human: 0, head: 0, melee: 0, loot: 0, safe: 0, kg: 0, secret: 0, heal: 0, build: 0, death: 0, mend: 0 });
// one event of the simulation, counted for the player who caused it
export function count(sim, e) {
  if (e.t === 'revive' && sim.tally[e.by]) sim.tally[e.by].mend++;
  const T = sim.tally[e.t === 'kill' ? e.by : e.who]; if (!T) return;
  switch (e.t) {
    case 'kill': T.kill++; if (sim.D.enemies.list.find((x) => x.id === e.type)?.human) T.human++; if (e.head) T.head++; if (sim.W[e.how]?.kind === 'melee' || e.how === 'kick') T.melee++; break;
    case 'loot': if (!e.full || Object.keys(e.got).length) T.loot++; if (e.kind === 'safe') T.safe++; break;
    case 'secret': T.secret++; break;
    case 'stored': T.kg += e.kg; break;
    case 'heal': T.heal++; if (e.to) T.mend++; break;
    case 'guestup': T.mend++; break;
    case 'build': T.build++; break;
    case 'pdown': case 'pdeath': T.death++; break;
  }
}
// the end of a run: whole-team numbers join the player's own
export function closeTally(sim, id) { const T = { ...newTally(), ...(sim.tally?.[id] || {}) }; T.left = Math.max(0, Math.floor(sim.scav?.phase === 'night' ? sim.scav.t : 0)); T.door = sim.night ? Math.round(sim.night.door.hp / sim.night.door.maxHp * 100) : 0; T.kg = Math.floor(T.kg + 1e-6); return T; }
