// Third-person camera. Only a different place to look from: the simulation still aims from the player's eye, so
// nothing about the shooting changes (online too). The camera looks at the very point the eye is looking at, so
// the crosshair stays true. It slides in when a wall is behind it, swaps shoulder by itself when a wall covers
// the view on this side, comes closer when aiming, and goes to first person for a telescopic sight.
import * as THREE from 'three/webgpu';
import { People } from './people.js';
import { gunOf } from '../core/weapons.js';

const D = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3(), E = new THREE.Vector3(), T = new THREE.Vector3(), C = new THREE.Vector3(), Q = new THREE.Quaternion(), EU = new THREE.Euler();
export const TP = { on: false, side: 1 };
try { TP.on = localStorage.getItem('tp') === '1'; TP.side = localStorage.getItem('tpside') === '-1' ? -1 : 1; } catch { }
export function setTP(on) { TP.on = on; try { localStorage.setItem('tp', on ? '1' : '0'); } catch { } }
export function swapShoulder() { TP.side *= -1; try { localStorage.setItem('tpside', String(TP.side)); } catch { } }
export class ThirdCam {
  constructor(gfx, sim, pid, view) { this.g = gfx; this.sim = sim; this.pid = pid; this.view = view; this.people = new People(gfx); this.k = 0; this.side = TP.side; this.inv = 0.1; this.back = 2.6; this.auto = 1; this.hot = 0; }
  clear(a, b, r = 0.18) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1e-3, h = this.sim.world.raycast(a.x, a.y, a.z, dx / d, dy / d, dz / d, d + r); return h ? Math.max(0, Math.min(1, ((h.t ?? h.d) - r) / d)) : 1; }
  onEvent(ev) { if (ev.t === 'shot' && ev.who === this.pid) this.hot = 1.6; this.people.onEvent(ev); }
  update(dt, hide) {
    const sim = this.sim, P = sim.player(this.pid), cam = this.g.cam, b = P.body, ads = P.arsenal.ads || 0, scoped = this.view.guns[this.view.cur]?.scope && ads > 0.35;
    const want = TP.on && !hide && P.alive && !scoped ? 1 : 0; this.k += (want - this.k) * Math.min(1, dt * (want ? 9 : 14)); if (!want && this.k < 0.01) this.k = 0; if (want && this.k > 0.995) this.k = 1;
    this.view.vm.visible &&= this.k < 0.35; this.hot = Math.max(0, this.hot - dt); if (this.k <= 0) { this.people.update(dt, []); return; }
    E.copy(cam.position); Q.copy(cam.quaternion); D.set(0, 0, -1).applyQuaternion(Q); R.set(Math.cos(this.view.lastYaw), 0, -Math.sin(this.view.lastYaw)); U.set(0, 1, 0);
    // what the eye is looking at: the world, or a body in front of it
    const h = sim.world.raycast(E.x, E.y, E.z, D.x, D.y, D.z, 90); let far = h ? (h.t ?? h.d) : 90;
    for (const e of sim.enemies) { if (!e.alive) continue; const p = e.body.p, my = p[1] + e.body.h * 0.6, x = p[0] - E.x, y = my - E.y, z = p[2] - E.z, t = x * D.x + y * D.y + z * D.z; if (t < 1 || t > far) continue; const m = Math.hypot(x - D.x * t, z - D.z * t), v = Math.abs(y - D.y * t); if (m < e.body.r + 0.25 && v < e.body.h * 0.6) far = t; }
    this.inv += (1 / Math.max(2.5, far) - this.inv) * Math.min(1, dt * 14); T.copy(E).addScaledVector(D, 1 / this.inv);
    // the shoulder: the chosen side, or the other one while a wall blocks this one
    const lat = 0.56 - 0.1 * ads, up = 0.16 - 0.06 * ads, dist = 2.7 - 1.35 * ads, at = (s, o = C) => o.copy(E).addScaledVector(R, lat * s).addScaledVector(U, up);
    this.autoT = (this.autoT || 0) - dt; if (this.autoT <= 0) { this.autoT = 0.15; const f = (s) => { at(s); const k = this.clear(E, C, 0.2); return k * 2 + this.clear(C, V2.copy(C).addScaledVector(D, 3), 0.1); }; const a = f(TP.side), o = f(-TP.side); this.auto = a < 2 && o > a + 0.8 ? -1 : 1; }
    const cs = b.covOut ? Math.sign((R.x * b.covZ - R.z * b.covX) * b.covOut) || 1 : 0; // stepping out of cover: look past the edge it steps to
    this.side += ((cs || TP.side * this.auto) - this.side) * Math.min(1, dt * 8);
    at(this.side); C.sub(E).multiplyScalar(this.clear(E, C, 0.2)).add(E); V2.copy(C).addScaledVector(D, -dist);
    const free = this.clear(C, V2, 0.22) * dist; this.back = free < this.back ? free : this.back + (free - this.back) * Math.min(1, dt * 6); C.addScaledVector(D, -this.back);
    cam.position.lerp(C, this.k); EU.setFromQuaternion(Q, 'YXZ'); const roll = EU.z; cam.lookAt(T); cam.rotateZ(roll * 0.5); if (this.k < 1) cam.quaternion.slerp(Q, 1 - this.k); cam.updateMatrixWorld();
    // the body: hidden when the camera is pushed into it
    const near = cam.position.distanceTo(E) < 0.75, pp = b._pp || b.p, a = Math.min(1, this.alpha ?? 1), run = Math.hypot(b.v[0], b.v[2]) > 6.5 && this.hot <= 0 && ads < 0.2;
    this.people.update(dt, near || this.k < 0.35 ? [] : [person(sim, P, a, pp, { yaw: this.view.lastYaw, pitch: this.view.lastPitch, ready: run || P.arsenal.reloading })]);
    const m = this.people.muzzle(P.id); if (m && this.k > 0.35 && !near) this.view.muzzleW.copy(m);
  }
  dispose() { this.people.dispose(); }
}
const V2 = new THREE.Vector3();
// a player as People draws one: which gun is in hand, where it points, crouching, down
export function person(sim, q, alpha, pp = q.body._pp || q.body.p, o = {}) {
  const b = q.body, g = q.arsenal?.cur, W = g && sim.W[g];
  return { id: q.id, who: (q.char?.id || 'salim') + (q.fit ? '+' + q.fit : ''), p: [0, 1, 2].map((i) => pp[i] + (b.p[i] - pp[i]) * alpha), yaw: o.yaw ?? b.yaw, v: b.v, aim: q.down || sim.L.base ? null : (o.pitch ?? b.pitch) || 0, ready: o.ready, gun: q.down || !W || sim.L.base ? null : g, mods: q.gear?.w?.[g]?.m, pose: q.down ? 'down' : null, air: !b.onGround, crouch: b.sliding ? 0.75 : b.h < 1.5 ? 0.55 : 0, slide: b.sliding, fast: true };
}
