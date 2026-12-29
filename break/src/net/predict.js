// One tick of a player's own movement and weapons. The server runs it for real; the client runs the same
// code early on its own copy ("prediction") so moving and shooting answer at once.
import { Rng, hashStr } from '../core/rng.js';
import { computeEdges, saveHeld, stepMover } from '../core/player.js';
import { stepWeapons } from '../core/weapons.js';
import { stepUps } from '../core/upgrades.js';

// spread and recoil dice depend only on the room, the player and the input number, so both sides roll the same
export const armsRng = (seed, pid, n) => new Rng(hashStr(seed + ':' + pid + ':' + n));

// A stand-in sim for prediction: it shares the real world, rules and numbers, but holds no enemies, props or
// zones, so nothing predicted can hurt, break or give anything. Only the server decides those.
export function shadowSim(sim) {
  const none = () => { }, s = Object.create(sim);
  Object.assign(s, { enemies: [], props: [], proj: [], zones: [], pickups: [], ev: [], stats: {}, shootables: new Map(), tick: 0, night: null, scav: null, mission: null, director: null });
  s.emit = (e) => s.ev.push(e); s.noise = none; s.explode = none; s.damageProp = none; s.onHit = none; s.onKill = none;
  return s;
}
export function predictTick(shadow, P, inp, n, seed, dt) {
  computeEdges(P.body, inp);
  if (P.alive && !P.down) {
    shadow.tick = n; shadow.rng = armsRng(seed, P.id, n); shadow.proj.length = 0;
    if (!P.zip) stepMover(P.body, inp, shadow.M, shadow.world, dt, shadow.ev, P.id);
    P.body.fellOut = false;
    stepUps(shadow, P, inp, dt);
    stepWeapons(shadow, P, inp, dt);
  } else { P.body.yaw = inp.yaw ?? P.body.yaw; P.body.pitch = inp.pitch ?? P.body.pitch; }
  saveHeld(P.body, inp);
}
