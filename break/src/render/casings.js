// Upgrade 19: spent casings. Brass (or a red shell for the shotgun) leaves the gun on every shot, falls, bounces
// once or twice and lies there for a while. One instanced mesh, 90 at most; picture only.
import * as THREE from 'three/webgpu';
import { defineUp, upOn } from './upgrades.js';

defineUp('casings', '19 · فوارغ الطلقات', { desc: 'فارغ نحاسي يخرج من السلاح مع كل طلقة ويرتدّ على الأرض.' });
// weapon -> [length scale, red shell]
const KIND = { knock: [0.8, 0], roar: [1.9, 1], saw: [1.1, 0], rail: [2.2, 0], pulse: [1.25, 0], hive: [0.75, 0] };
const MAX = 90, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), EU = new THREE.Euler(), COL = [new THREE.Color(0xc89a45), new THREE.Color(0xa8281e)];
export class Casings {
  constructor(gfx, sim) {
    this.sim = sim; this.list = []; const m = new THREE.MeshStandardNodeMaterial({ color: 0xffffff, metalness: 0.25, roughness: 0.4 });
    this.mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0062, 0.0068, 0.028, 7), m, MAX); this.mesh.setColorAt(0, COL[0]); this.mesh.count = 0; this.mesh.frustumCulled = false; gfx.scene.add(this.mesh);
  }
  // from = the muzzle, yaw/pitch = where the gun points, v = the shooter's speed
  shot(w, from, yaw, v) {
    const K = KIND[w]; if (!K || !from.every((x) => Math.abs(x) < 1e4) || !upOn('casings')) return; if (this.list.length >= MAX) this.list.shift();
    const rx = Math.cos(yaw), rz = -Math.sin(yaw), bx = Math.sin(yaw), bz = Math.cos(yaw), r = () => Math.random() - 0.5, p = [from[0] + bx * 0.22 + rx * 0.03, from[1] + 0.02, from[2] + bz * 0.22 + rz * 0.03], out = 1.7 + Math.random() * 0.9;
    this.list.push({ p, v: [v[0] + rx * out + bx * 0.4 + r() * 0.5, 1.7 + Math.random() * 0.8, v[2] + rz * out + bz * 0.4 + r() * 0.5], r: [Math.random() * 6, Math.random() * 6], w: [r() * 50, r() * 50], t: 0, k: K[0], c: K[1], fl: this.sim.world.floorAt(p[0] + rx * 0.7, p[2] + rz * 0.7, 0.05, p[1]) ?? p[1] - 1.4 });
  }
  update(dt) {
    let i = 0; this.list = this.list.filter((o) => (o.t += dt) < 9);
    for (const o of this.list) {
      if (!o.rest) {
        o.v[1] -= 13 * dt; for (let a = 0; a < 3; a++) o.p[a] += o.v[a] * dt; o.r[0] += o.w[0] * dt; o.r[1] += o.w[1] * dt;
        if (o.p[1] < o.fl + 0.008) { o.p[1] = o.fl + 0.008; if (o.v[1] > -0.9) { o.rest = 1; o.r[0] = Math.PI / 2; } o.v[1] *= -0.32; o.v[0] *= 0.5; o.v[2] *= 0.5; o.w[0] *= 0.4; }
      }
      M.compose(V.set(...o.p), Q.setFromEuler(EU.set(o.r[0], 0, o.r[1])), S.set(1 + (o.k - 1) * 0.5, o.k, 1 + (o.k - 1) * 0.5).multiplyScalar(o.t > 8 ? 9 - o.t : 1)); this.mesh.setMatrixAt(i, M); this.mesh.setColorAt(i, COL[o.c]); i++;
    }
    if (!i && !this.mesh.count) return; this.mesh.count = i; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
  }
}
