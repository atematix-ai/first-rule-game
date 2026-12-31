// Upgrade 48 (switch 'beams'): light you can see in the air.
//  - low quality had only the lamp cones. Now, in one step after the frame is drawn: a drifting ground mist that thickens low
//    down and in the distance, the glow of the four nearest lamps in it (the exact integral along the view ray, brighter under
//    the lamp than above it, stopped by whatever stands in front), and the moon's or sun's rays, broken by what covers it;
//  - medium and high march real shadows through the air already (upgrade 10): their lamps now throw light down, not all round,
//    and the mist lies low;
//  - everywhere: light fanning out of open shops onto the pavement, and slow searchlights over the roofs at night.
import * as THREE from 'three/webgpu';
import { If, atan, clamp, cos, dot, exp, float, fract, getViewPosition, instancedBufferAttribute, length, max, mix, normalize, normalWorld, oneMinus, positionGeometry, positionWorld, cameraPosition, screenUV, sin, smoothstep, sqrt, step, texture, time, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { defineUp, upOn } from './upgrades.js';
import { FAST, LP, LC } from './fast.js';
import { waves } from './waters.js';
import { SK } from './real.js';
let G = null; const SEEN = [];
export const U_BEAM = defineUp('beams', '48 · أشعة وضباب', { desc: 'ضباب منخفض يتحرّك، ومصابيح تضيء الهواء تحتها، وأشعة القمر والشمس، وضوء المحلات على الرصيف، وكشّافات فوق الأسطح ليلًا', onChange: (on) => { for (const o of SEEN) o.visible = on; if (FAST.on) G?.buildPost(); } });
export const beamReset = () => { SEEN.length = 0; SWEEP = null; };
const show = (o) => { SEEN.push(o); o.visible = upOn('beams'); return o; };

// ---- low quality: the air, from the frame's depth ----
export const A = { dens: uniform(0), y0: uniform(0), pi: uniform(new THREE.Matrix4()), cw: uniform(new THREE.Matrix4()), cp: uniform(new THREE.Vector3()), sun: uniform(new THREE.Vector3()), sunK: uniform(0) };
const AIR = { night_rain: 0.035, opera_night: 0.03, port_night: 0.028, tower_night: 0.012, port_day: 0.006, dusty_day: 0.012, grey_day: 0.02, tower_dusk: 0.012, core: 0.022 };
let floorY = 0; const AC = LC.map(() => uniform(new THREE.Color())); // the lamps' colours, none stronger than 6: a lamp next to you must not fill the street
export function airFrame(gfx, world) { // before the frame
  const cam = gfx.cam, id = world?.skyId; A.dens.value = (AIR[id] ?? 0.02) * (world?.look?.fogDensity > 0.025 ? 1.6 : 1); A.pi.value.copy(cam.projectionMatrixInverse); A.cw.value.copy(cam.matrixWorld); A.cp.value.copy(cam.position);
  for (let i = 0; i < AC.length; i++) { const c = LC[i].value, m = Math.max(c.r, c.g, c.b); const L = LP[i].value, d = Math.hypot(L.x - cam.position.x, L.y - cam.position.y, L.z - cam.position.z); AC[i].value.copy(c).multiplyScalar((m > 6 ? 6 / m : 1) * Math.min(1, Math.max(0, (d - 2) / 5))); }
  const f = cam.position.y - 1.7; floorY += (f - floorY) * (Math.abs(f - floorY) > 6 ? 1 : 0.05); A.y0.value = floorY;
  _s.copy(SK.sun.value).normalize().multiplyScalar(200).add(cam.position).project(cam); const ahead = _s.z < 1 && _s.z > -1, off = Math.max(Math.abs(_s.x), Math.abs(_s.y)); A.sun.value.set(_s.x * 0.5 + 0.5, 0.5 - _s.y * 0.5, 0); A.sunK.value = ahead ? Math.max(0, 1 - Math.max(0, off - 0.7) / 0.7) : 0;
}
const _s = new THREE.Vector3();
// light it adds (rgb) and how much the mist covers (a), for one point of the screen; worked out small in nightglow.js
export const mistCol = () => vec3(SK.lo).mul(1.1).add(vec3(SK.glow).mul(0.22)).add(0.012);
export const beamOwner = (gfx) => { G = gfx; };
export function quickAir(p, c) {
  const u = screenUV, d = p.getTextureNode('depth').sample(u).r, wp = A.cw.mul(vec4(getViewPosition(u, d, A.pi), 1)).xyz, v = wp.sub(A.cp), dist = length(v), dir = v.div(dist.max(1e-3)), L = dist.min(60);
  // mist: density falls off with height above the street (2.6 m), closed form along the ray; its thick and thin places drift
  const H = 2.6, s = dir.y.div(H), ks = s.abs().max(0.002).mul(s.sign().add(0.5).sign()), rise = exp(clamp(A.cp.y.sub(A.y0).div(H).negate(), -4, 1)).mul(oneMinus(exp(clamp(ks.mul(L).negate(), -12, 3)))).div(ks);
  const mid = A.cp.add(dir.mul(L.mul(0.6).min(22))), n = texture(waves(), mid.xz.div(38).add(vec2(time.mul(0.006), time.mul(0.004)))).level(0).w, fogK = oneMinus(exp(rise.mul(A.dens).mul(smoothstep(0.25, 0.8, n).mul(1.1).add(0.12)).negate()));
  let lamps = vec3(0); for (let i = 0; i < 4; i++) {
    const o = LP[i].xyz.sub(A.cp), b = dot(o, dir), h = sqrt(max(dot(o, o).sub(b.mul(b)), 0.06)), I = atan(L.sub(b).div(h)).sub(atan(b.negate().div(h))).div(h), q = dir.mul(clamp(b, 0, L)).sub(o), down = smoothstep(-0.2, 0.75, q.y.negate().div(length(q).max(0.05)));
    lamps = lamps.add(vec3(AC[i]).mul(I.div(h.mul(h).mul(0.22).add(1)).mul(mix(float(0.35), float(1.5), down)).mul(clamp(oneMinus(dot(o, o).mul(LP[i].w).mul(0.16)), 0, 1))));
  }
  // rays: how much of the sky's light is seen on the way to the sun, 7 looks at a small copy of the frame
  const to = A.sun.xy.sub(u), ray = to.mul(1 / 5), j = fract(sin(dot(u, vec2(1291.7, 733.3))).mul(4371.3)); const R = float(0).toVar(); If(A.sunK.greaterThan(0.01), () => { for (let i = 0; i < 5; i++) R.addAssign(max(dot(c.sample(u.add(ray.mul(float(i).add(j.mul(0.6))))).level(3.4).rgb, vec3(0.34)).min(2).sub(0.35), 0)); });
  const rays = vec3(SK.sunC).mul(R.mul(1 / 5)).mul(oneMinus(smoothstep(0.05, 0.6, length(to.mul(vec2(1.6, 1))))).pow(1.5)).mul(A.sunK).mul(0.3);
  return vec4(vec3(0).add(lamps.div(lamps.x.max(lamps.y).max(lamps.z).mul(0.035).add(1)).mul(A.dens.mul(0.32).mul(n.mul(0.9).add(0.5)))).add(rays), fogK.mul(0.7));
}

// ---- light fanning out of a shop (instanced with the shopfront; z = 1 m out per unit) ----
export function spillGeo() { // four sheets hanging from the window's top and leaning out, so the fan has depth from every side
  const P = [], U = []; for (let k = 0; k < 4; k++) { const z = 0.7 + k * 0.75, a = [[-0.5, 0.42, 0.05], [0.5, 0.42, 0.05], [0.5 + 0.05 * k, -0.5, z], [-0.5 - 0.05 * k, -0.5, z]]; for (const i of [0, 3, 2, 0, 2, 1]) { P.push(...a[i]); U.push(i === 0 || i === 3 ? 0 : 1, i < 2 ? 1 : 0); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals(); return g;
}
export function spillMat(geo, glow) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), C = instancedBufferAttribute(geo.getAttribute('iA')), e = uv().x, y = uv().y;
  const edge = smoothstep(0, 0.16, e).mul(smoothstep(1, 0.84, e)), bars = sin(e.mul(C.w.mul(6.283))).mul(0.18).add(0.82), dust = texture(waves(), vec2(positionWorld.x.add(positionWorld.z), positionWorld.y).div(7).add(vec2(time.mul(0.01), time.mul(-0.014)))).w;
  m.colorNode = C.xyz.mul(edge.mul(bars).mul(smoothstep(0, 0.35, y).mul(0.6).add(0.4)).mul(smoothstep(1, 0.8, y)).mul(dust.mul(0.9).add(0.4)).mul(0.045 * glow)); return m;
}
export const spillMesh = (mesh) => { mesh.frustumCulled = true; show(mesh); };

// ---- searchlights ----
let SWEEP = null; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3();
export function searchlights(world, cx, cz) {
  if (!['night_rain', 'opera_night', 'port_night', 'tower_night'].includes(world.skyId) || world.sim.level.data.id === 'd2') return;
  const n = 4, g = new THREE.CylinderGeometry(9, 0.7, 170, FAST.on ? 10 : 20, 1, true); g.translate(0, 85, 0); const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const face = normalWorld.dot(normalize(positionWorld.sub(cameraPosition))).abs(), up = positionGeometry.y.div(170); m.colorNode = mix(vec3(0.62, 0.74, 1), vec3(1, 0.86, 0.66), 0.25).mul(face.pow(1.8)).mul(oneMinus(up).pow(1.7)).mul(smoothstep(0.02, 0.12, up)).mul(0.13);
  const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.renderOrder = 3; o.userData.at = Array.from({ length: n }, (_, i) => { const a = i * 1.7 + 0.6, r = 105 + i * 22; return [cx + Math.sin(a) * r, 6, cz - Math.cos(a) * r, i * 2.1]; }); world.root.add(show(o)); SWEEP = o; beamTick(0);
}
export function beamTick(t) {
  if (!SWEEP?.visible) return; SWEEP.userData.at.forEach(([x, y, z, f], i) => { E.set(Math.sin(t * 0.13 + f) * 0.5, 0, Math.cos(t * 0.1 + f * 1.7) * 0.55); SWEEP.setMatrixAt(i, M.compose(V.set(x, y, z), Q.setFromEuler(E), ONE)); }); SWEEP.instanceMatrix.needsUpdate = true;
}
