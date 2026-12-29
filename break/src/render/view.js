// First-person view: camera feel (recoil, shake, bob, landing dip, slide tilt, FOV kick) and the
// viewmodel (gun + gloved hands + kick boot), animated with springs. The viewmodel is a camera
// child scaled toward the eye so it never clips into walls (same projection, smaller in world).
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BUILD, dress } from './guns.js';
import { ARMS, armsMat, sculpt } from './baked.js';
import { defineUp, upOn } from './upgrades.js';
import { gunOf } from '../core/weapons.js';
import { addSSS, SKIN, edgeThin } from './sss.js';
import { color, mx_noise_float, positionLocal, normalLocal, vec3, float, max, abs, mix, smoothstep, uniform, time, sin, uv, oneMinus } from 'three/tsl';

const DEG = Math.PI / 180;
class Spring { constructor(k = 120, c = 14) { this.k = k; this.c = c; this.x = 0; this.v = 0; this.t = 0; } step(dt) { for (let n = Math.max(1, Math.ceil(dt * 60 - 0.01)), h = dt / n; n > 0; n--) { this.v += (-this.k * (this.x - this.t) - this.c * this.v) * h; this.x += this.v * h; } return this.x; } /* small steps: below 15 frames a second one big step blew up, and the gun with it */ kick(v) { this.v += v; } }

// ---- materials for guns and hands
defineUp('guns', '16 · نماذج الأسلحة', { desc: 'لكل سلاح نموذجه وقطعه المركّبة. عند الإطفاء تظهر الأسلحة الجديدة بشكل المسدّس كما كانت.' });
export function gunMats() {
  const metal = new THREE.MeshPhysicalNodeMaterial({ color: 0x2a2c30, metalness: 0.85, roughness: 0.32, clearcoat: 0.3 });
  const n = mx_noise_float(positionLocal.mul(90)).mul(0.5).add(0.5);
  // layered finish: dark coating, bare steel where edges rub (the rounded edges: the normal leaves the axes),
  // fine scratches along the barrel, fingerprints of oil (glossier patches)
  const edge = smoothstep(0.07, 0.22, oneMinus(max(max(abs(normalLocal.x), abs(normalLocal.y)), abs(normalLocal.z))));
  const scr = smoothstep(0.72, 0.8, mx_noise_float(positionLocal.mul(vec3(900, 900, 25))).mul(0.5).add(0.5));
  const wearM = edge.mul(mx_noise_float(positionLocal.mul(140)).mul(0.4).add(0.8)).add(scr.mul(0.35)).clamp(0, 1);
  metal.colorNode = mix(color(0x202227), color(0x7d838b), wearM.mul(0.75));
  metal.roughnessNode = mix(n.mul(0.15).add(0.3), float(0.16), wearM).sub(smoothstep(0.6, 0.75, mx_noise_float(positionLocal.mul(30)).mul(0.5).add(0.5)).mul(0.12));
  const poly = new THREE.MeshStandardNodeMaterial({ color: 0x1a1b1d, roughness: 0.7 });
  poly.colorNode = mix(color(0x191a1c), color(0x4a4c50), edge.mul(0.7)).mul(mx_noise_float(positionLocal.mul(500)).mul(0.06).add(0.97));
  poly.roughnessNode = mix(float(0.75), float(0.5), edge);
  const worn = new THREE.MeshPhysicalNodeMaterial({ color: 0x5e564c, metalness: 0.9, roughness: 0.34 });
  const accent = new THREE.MeshBasicNodeMaterial({}); accent.colorNode = color(0xff6a1a).mul(sin(time.mul(3)).mul(0.3).add(2.2));
  const glove = new THREE.MeshStandardNodeMaterial({ color: 0x222120, roughness: 0.85 });
  const sleeve = new THREE.MeshStandardNodeMaterial({ color: 0x3a3f45, roughness: 0.95 });
  sleeve.colorNode = color(0x3a3f45).mul(mx_noise_float(positionLocal.mul(220)).mul(0.08).add(0.95)).mul(sin(positionLocal.y.mul(90).add(mx_noise_float(positionLocal.mul(12)).mul(4))).mul(0.06).add(0.95));
  const skin = new THREE.MeshPhysicalNodeMaterial({ color: 0xb88262, roughness: 0.5, sheen: 0.4, sheenRoughness: 0.5 });
  skin.sheenColor = new THREE.Color(0xff9a7a);
  skin.colorNode = color(0xb88262).mul(mx_noise_float(positionLocal.mul(700)).mul(0.05).add(0.97));
  addSSS(skin, { ...SKIN, thin: edgeThin(0.8, 0.2) }); addSSS(sleeve, { w: 0.5, wrap: 0.25, thin: 0.1 }); // upgrade 9
  // leather: a fine grain, shinier where it is worn (pseudo-random patches), a seam-like darker mottling
  const leather = new THREE.MeshPhysicalNodeMaterial({ color: 0x2a211b, roughness: 0.6, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  const grain = mx_noise_float(positionLocal.mul(900)).mul(0.5).add(0.5), wear = smoothstep(0.55, 0.8, mx_noise_float(positionLocal.mul(60)).mul(0.5).add(0.5));
  leather.colorNode = mix(color(0x241c17), color(0x4a3a2e), wear.mul(0.6)).mul(grain.mul(0.15).add(0.92));
  leather.roughnessNode = mix(grain.mul(0.15).add(0.62), grain.mul(0.1).add(0.32), wear);
  const shell = new THREE.MeshStandardNodeMaterial({ color: 0xb3261e, roughness: 0.5 });
  const brass = new THREE.MeshPhysicalNodeMaterial({ color: 0xc8a050, metalness: 1, roughness: 0.25 });
  for (const m of [metal, poly, sleeve, skin, leather]) m.userData.fast = { flat: true, shine: m === metal ? 0.3 : 0 };
  return { metal, poly, worn, accent, glove, sleeve, skin, shell, brass, leather };
}
export const RB = (w, h, d, r = 0.008) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.2, h / 2.2, d / 2.2));
export const CY = (r1, r2, h, s = 16) => new THREE.CylinderGeometry(r1, r2, h, s);
export function part(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = false; return m; }
export function mergeGroup(g) { // merge children per material to keep draw calls low
  const byMat = new Map(); g.updateMatrixWorld(true);
  for (const c of [...g.children]) { if (!c.isMesh || c.userData.keep) continue; const geo = (c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone()).applyMatrix4(c.matrix); for (const a of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(a)) geo.deleteAttribute(a); if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2)); (byMat.get(c.material) || byMat.set(c.material, []).get(c.material)).push(geo); g.remove(c); }
  for (const [m, list] of byMat) g.add(new THREE.Mesh(mergeGeometries(list), m));
  return g;
}

// ---- weapon models (built in code; slot models/wpn_<id> can replace them later)
function buildKnock(M) {
  const g = new THREE.Group(), gun = new THREE.Group(); g.add(gun);
  gun.add(part(RB(0.045, 0.06, 0.24, 0.01), M.metal, 0, 0.03, -0.06));               // slide
  gun.add(part(RB(0.05, 0.07, 0.07, 0.01), M.metal, 0, 0.035, -0.205));              // muzzle brake block
  for (let i = 0; i < 3; i++) gun.add(part(RB(0.052, 0.012, 0.012, 0.003), M.poly, 0, 0.035, -0.185 - i * 0.02));
  gun.add(part(CY(0.012, 0.012, 0.03, 10), M.poly, 0, 0.035, -0.245, Math.PI / 2));    // bore
  gun.add(part(RB(0.04, 0.03, 0.2, 0.006), M.poly, 0, -0.01, -0.05));                 // frame
  gun.add(part(RB(0.038, 0.12, 0.05, 0.012), M.poly, 0, -0.07, 0.03, -0.25));          // grip
  gun.add(part(RB(0.03, 0.02, 0.05, 0.005), M.poly, 0, -0.035, -0.02));                // trigger guard
  gun.add(part(RB(0.008, 0.012, 0.02, 0.002), M.accent, 0.024, 0.04, -0.11));          // glow strip
  gun.add(part(RB(0.008, 0.012, 0.02, 0.002), M.accent, -0.024, 0.04, -0.11));
  gun.add(part(RB(0.012, 0.014, 0.012, 0.003), M.metal, 0, 0.068, 0.04));              // rear sight
  gun.add(part(RB(0.006, 0.012, 0.01, 0.002), M.accent, 0, 0.068, -0.2));             // front sight (glows)
  mergeGroup(gun);
  const mag = part(RB(0.03, 0.1, 0.04, 0.006), M.worn, 0, -0.08, 0.035, -0.25); mag.userData.keep = true; gun.add(mag);
  return { root: g, gun, mag, muzzle: new THREE.Vector3(0, 0.035, -0.26), grip: new THREE.Vector3(0, -0.07, 0.035), fore: new THREE.Vector3(0, -0.06, 0.0), kind: 'pistol' };
}
function buildRoar(M) {
  const g = new THREE.Group(), gun = new THREE.Group(); g.add(gun);
  gun.add(part(RB(0.06, 0.08, 0.2, 0.012), M.metal, 0, 0.0, 0.0));                     // receiver
  for (const x of [-0.017, 0.017]) gun.add(part(CY(0.017, 0.017, 0.42, 14), M.metal, x, 0.02, -0.3, Math.PI / 2)); // barrels
  gun.add(part(RB(0.075, 0.05, 0.05, 0.01), M.poly, 0, 0.02, -0.5));                    // muzzle cap
  for (const x of [-0.017, 0.017]) gun.add(part(CY(0.012, 0.012, 0.01, 10), M.accent, x, 0.02, -0.526, Math.PI / 2));
  gun.add(part(RB(0.055, 0.1, 0.12, 0.02), M.poly, 0, -0.07, 0.07, -0.35));            // grip
  gun.add(part(RB(0.05, 0.06, 0.18, 0.015), M.poly, 0, -0.03, 0.2, 0.15));             // short stock
  gun.add(part(RB(0.02, 0.03, 0.12, 0.004), M.accent, 0.032, 0.0, -0.02));             // glow strip
  for (let i = 0; i < 4; i++) gun.add(part(CY(0.011, 0.011, 0.045, 10), M.shell, -0.04, -0.005, -0.04 + i * 0.026, 0, 0, Math.PI / 2)); // side shells
  mergeGroup(gun);
  const pump = new THREE.Group(); pump.userData.keep = true; gun.add(pump);
  pump.add(part(RB(0.07, 0.05, 0.14, 0.015), M.poly, 0, -0.02, -0.25));
  for (let i = 0; i < 4; i++) pump.add(part(RB(0.074, 0.006, 0.01, 0.002), M.metal, 0, -0.02, -0.2 - i * 0.03));
  return { root: g, gun, pump, muzzle: new THREE.Vector3(0, 0.02, -0.54), grip: new THREE.Vector3(0, -0.07, 0.07), fore: new THREE.Vector3(0, -0.03, -0.25), kind: 'long' };
}

// the hands modelled in Blender (tools/blender/hands.py): fingerless leather gloves, bare fingertips,
// rubber knuckle pads, a wrist strap. Right hand closed on the grip, left hand under the forend.
let HANDS = null;
export async function loadHands(url = 'assets/models/hands.glb') {
  try {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const G = await new GLTFLoader().loadAsync(url); G.scene.updateMatrixWorld(true); const H = { R: {}, L: {} };
    G.scene.traverse((o) => { if (!o.isMesh) return; const [side, , slot] = o.name.split('__'); if (!H[side]) return; const g = o.geometry.clone().applyMatrix4(o.matrixWorld); for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a); (H[side][slot] ||= []).push(g.index ? g.toNonIndexed() : g); });
    HANDS = H;
  } catch (e) { console.warn('hands model', e); }
  return !!HANDS;
}
function buildArm(M, side) {
  const A = buildArmOld(M, side); if (!ARMS) return A;
  // upgrade 28: the baked glove and sleeve ride on the same two anchors; the switch shows one set or the other
  const s = side > 0 ? 'R' : 'L', m = armsMat(), put = (at, k) => { for (const n in ARMS) if (n.startsWith(k + '__')) { const o = new THREE.Mesh(ARMS[n], m); o.castShadow = false; at.add(o); } };
  const h0 = [...A.hand.children], f0 = A.fore; const h1 = new THREE.Group(), f1 = new THREE.Group(); put(h1, s); put(f1, 'S'); A.hand.add(h1); if (side < 0) { const h2 = A.pist = new THREE.Group(); put(h2, 'P'); h2.visible = false; h1.children.forEach((o) => { o.userData.long = true; }); h1.add(h2); }
  const holder = new THREE.Group(); A.root.remove(f0); holder.add(f0, f1); f0.position.set(0, 0, 0); f0.quaternion.identity(); A.root.add(holder); A.fore = holder;
  A.show = (on) => { for (const o of h0) o.visible = !on; f0.visible = !on; h1.visible = f1.visible = on; }; A.show(upOn('hands'));
  return A;
}
function buildArmOld(M, side) {
  const g = new THREE.Group();
  const hand = new THREE.Group(); g.add(hand);
  if (HANDS) {
    const H = HANDS[side > 0 ? 'R' : 'L'], mat = { glove: M.leather, skin: M.skin, pad: M.poly, strap: M.sleeve };
    for (const [slot, list] of Object.entries(H)) { const m = new THREE.Mesh(mergeGeometries(list), mat[slot] || M.glove); m.castShadow = false; hand.add(m); }
    const fore = part(new THREE.CapsuleGeometry(0.04, 0.32, 6, 14), M.sleeve, 0, 0.2, 0.01); fore.userData.keep = true; g.add(fore);
    const cuff = part(new THREE.CylinderGeometry(0.044, 0.044, 0.035, 16, 1, true), M.sleeve, 0, -0.16, 0); fore.add(cuff);
    return { root: g, hand, fore, model: true };
  }
  hand.add(part(RB(0.065, 0.085, 0.03, 0.012), M.glove, 0, 0, 0));             // palm
  for (let i = 0; i < 4; i++) hand.add(part(new THREE.CapsuleGeometry(0.0085, 0.035, 2, 6), M.glove, -0.024 + i * 0.016, -0.055, -0.014, 0.9, 0, 0));
  hand.add(part(new THREE.CapsuleGeometry(0.01, 0.03, 2, 6), M.glove, 0.036 * side, -0.01, -0.02, 0.4, 0, -0.9 * side));
  hand.add(part(RB(0.07, 0.03, 0.035, 0.01), M.glove, 0, 0.05, 0.002));          // cuff
  const fore = part(new THREE.CapsuleGeometry(0.03, 0.3, 4, 10), M.sleeve, 0, 0.2, 0.01); fore.userData.keep = true; g.add(fore);
  mergeGroup(hand);
  return { root: g, hand, fore };
}
function buildBoot(M) {
  const g = new THREE.Group();
  g.add(part(RB(0.13, 0.12, 0.3, 0.03), M.poly, 0, 0, -0.03));
  g.add(part(RB(0.14, 0.05, 0.32, 0.02), M.metal, 0, -0.07, -0.03));
  g.add(part(new THREE.CapsuleGeometry(0.07, 0.35, 4, 10), M.sleeve, 0, 0.25, 0.06, -0.2));
  mergeGroup(g); return g;
}

// a gun to put in a person's hands (allies, guards, the third-person body), dressed with its attachments
export function gunModel(id, mods = {}) { const M = GM ||= gunMats(), G = id === 'knock' ? buildKnock(M) : id === 'roar' ? buildRoar(M) : BUILD[id]?.(M); if (!G) return null; sculpt(id, G, M.accent); dress(M, G, id, mods || {}); G.root.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return G; }
let GM = null;
export class View {
  constructor(gfx, sim, pid, data) {
    this.g = gfx; this.sim = sim; this.pid = pid; this.D = data; const cam = gfx.cam;
    this.M = gunMats();
    this.vm = new THREE.Group(); this.vm.scale.setScalar(0.4); cam.add(this.vm); cam.near = 0.025; cam.updateProjectionMatrix();
    this.light = new THREE.PointLight(0xffe2c0, 0.6, 1.2, 2); this.light.position.set(0.1, 0.1, -0.1); this.vm.add(this.light);
    this.guns = { knock: sculpt('knock', buildKnock(this.M), this.M.accent), roar: sculpt('roar', buildRoar(this.M), this.M.accent) };
    this.rig = new THREE.Group(); this.vm.add(this.rig);
    for (const k in this.guns) { this.guns[k].root.visible = false; this.rig.add(this.guns[k].root); }
    this.armR = buildArm(this.M, 1); this.armL = buildArm(this.M, -1); this.vm.add(this.armR.root, this.armL.root);
    this.palm = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })); this.palm.visible = false; this.vm.add(this.palm);
    this.boot = buildBoot(this.M); this.boot.visible = false; this.vm.add(this.boot);
    // muzzle flash: two crossed glowing quads + a star
    const fm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const p = uv().sub(0.5), r = p.length().mul(2);
    fm.colorNode = vec3(1, 0.7, 0.35).mul(4); fm.opacityNode = oneMinus(smoothstep(0, 1, r)).mul(uniform(1));
    this.flashU = fm.opacityNode; this.flash = new THREE.Group();
    const q1 = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), fm), q2 = q1.clone(); q2.rotation.y = Math.PI / 2; const q3 = q1.clone(); q3.rotation.x = Math.PI / 2; q3.scale.setScalar(1.6);
    this.flash.add(q1, q2, q3); this.flash.visible = false; this.vm.add(this.flash); this.flashT = 0;
    // springs
    this.sp = { kz: new Spring(260, 22), krx: new Spring(240, 20), ky: new Spring(240, 20), land: new Spring(90, 11), swayX: new Spring(70, 10), swayY: new Spring(70, 10), roll: new Spring(60, 10), lower: new Spring(140, 18), camLand: new Spring(110, 12), fov: new Spring(90, 12), shakeRoll: new Spring(300, 14) };
    this.bob = 0; this.trauma = 0; this.cur = null; this.switchT = 0; this.kickT = 0; this.castT = 0; this.castCol = new THREE.Color(); this.reloadT = 0; this.pumpT = 0; this.shells = 0;
    this.lastYaw = 0; this.lastPitch = 0; this.roll = 0; this.t = 0;
    this.muzzleW = new THREE.Vector3();
  }
  first() { return { knock: buildKnock, roar: buildRoar }; } // (the store's pictures are drawn from these too)
  // the model of a gun is built the first time it is drawn, and dressed with this player's attachments
  model(id) { const P = this.sim.player(this.pid), key = upOn('guns') ? JSON.stringify(P?.gear?.w?.[id]?.m || {}) : 'off'; let G = this.guns[id]; if (!G && BUILD[id]) { G = this.guns[id] = sculpt(id, BUILD[id](this.M), this.M.accent); G.root.visible = false; this.rig.add(G.root); } if (G && G.key !== key) { G.key = key; dress(this.M, G, id, key === 'off' ? {} : JSON.parse(key)); } return G; }
  setWeapon(id) {
    this.model(id); if (!upOn('guns') && BUILD[id] && this.D.weapons.list.find((w) => w.id === id).kind !== 'melee') id = 'knock';
    if (this.cur === id) return; this.cur = id;
    for (const k in this.guns) this.guns[k].root.visible = k === id;
    if (!this.guns[id]) { this.guns.knock.root.visible = true; }
  }
  onEvent(ev) {
    if (ev.who !== this.pid) {
      // world events felt by the camera (explosions near you)
      if (ev.t === 'explode' || ev.t === 'shock') { const P = this.sim.player(this.pid); if (P) { const d = Math.hypot(ev.p[0] - P.body.p[0], ev.p[1] - P.body.p[1], ev.p[2] - P.body.p[2]); this.addTrauma(Math.max(0, 0.8 - d / 25)); } }
      return;
    }
    const W = gunOf(this.sim, this.sim.player(this.pid), ev.w || this.cur);
    switch (ev.t) {
      case 'shot': this.sp.kz.kick(W.kick.z * 60); this.sp.krx.kick(W.kick.rot * DEG * 60); this.sp.ky.kick(W.kick.up * 60); this.addTrauma(W.shake * 0.5); this.sp.fov.kick(W.fovKick * 8); this.flashT = Math.max(0.035, 0.05 * (W.flash || 1)); this.flash.rotation.z = Math.random() * 6; this.flash.scale.setScalar(0.7 + (W.flash || 1) * 0.5); if (W.quiet) this.flash.scale.multiplyScalar(0.35); if (W.pump) this.pumpT = 0.12; break;
      case 'reload': this.reloadT = 0.001; this.reloadDur = W.reloadEach ? W.reload * 1.2 : W.reload; break;
      case 'shell': this.shells++; this.shellT = 0; break;
      case 'reloaded': this.reloadT = 0; break;
      case 'switch': this.switchT = 0.28; this.pendingW = ev.w; break;
      case 'newweapon': this.switchT = 0.5; this.pendingW = ev.w; this.showcase = 1.2; break;
      case 'kick': this.kickT = 0.001; this.sp.camLand.kick(-1.2); break;
      case 'swing': this.swingT = 0.001; this.swingD = Math.min(0.5, 55 / W.rpm); this.swingS = -(this.swingS || 1); if (ev.hit || ev.wall) { this.addTrauma(W.shake); this.sp.fov.kick(W.fovKick * 6); } break;
      case 'jump': this.sp.land.kick(1.2); break;
      case 'land': { const k = Math.min(1, ev.v / 14); this.sp.land.kick(-4 * k); this.sp.camLand.kick(-3.2 * k); this.addTrauma(k * 0.25); break; }
      case 'dash': this.sp.fov.kick(70); this.sp.roll.kick(ev.dir ? -this.sideOf(ev.dir) * 3 : 0); break;
      case 'slide': this.sp.fov.kick(30); break;
      case 'mantle': this.sp.lower.kick(4); this.sp.camLand.kick(1.5); break;
      case 'power': this.castT = 0.001; this.castCol.set(this.D.powers.list.find((p) => p.id === ev.id)?.color || '#fff'); this.sp.fov.kick(20); break;
      case 'pdmg': this.addTrauma(Math.min(0.5, ev.dmg / 40)); this.sp.shakeRoll.kick((Math.random() - 0.5) * 3); break;
    }
  }
  sideOf(dir) { const P = this.sim.player(this.pid); const y = P.body.yaw; const rx = Math.cos(y), rz = -Math.sin(y); return dir[0] * rx + dir[1] * rz; }
  addTrauma(a) { this.trauma = Math.min(1, this.trauma + a); }
  // place camera + animate viewmodel. look = {yaw, pitch} straight from the mouse (no tick lag)
  update(dt, alpha, look) {
    const P = this.sim.player(this.pid); if (!P) return; const b = P.body, cam = this.g.cam, A = P.arsenal; this.t += dt;
    // ---- position (interpolated)
    const pp = b._pp || b.p;
    const x = pp[0] + (b.p[0] - pp[0]) * alpha, y = pp[1] + (b.p[1] - pp[1]) * alpha, z = pp[2] + (b.p[2] - pp[2]) * alpha;
    const sp = Math.hypot(b.v[0], b.v[2]);
    const ground = b.onGround && !b.sliding;
    this.bob += ground ? sp * dt * 0.9 : 0;
    const bobAmt = ground ? Math.min(1, sp / 8.6) : 0;
    const camLand = this.sp.camLand.step(dt);
    const eyeY = y + b.eye + Math.abs(Math.sin(this.bob)) * 0.035 * bobAmt + camLand * 0.06;
    cam.position.set(x, eyeY, z);
    // ---- rotation: look + recoil + shake + roll
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    const sh = this.trauma * this.trauma * (this.g.shakeK ?? 1), n = this.t * 30;
    const shY = (Math.sin(n * 1.1) + Math.sin(n * 2.3)) * 0.5 * sh * 0.05, shP = (Math.sin(n * 1.3 + 1) + Math.sin(n * 2.9)) * 0.5 * sh * 0.05;
    const right = [Math.cos(look.yaw), -Math.sin(look.yaw)];
    const lat = b.v[0] * right[0] + b.v[2] * right[1];
    const rollT = (b.sliding ? 0.09 : 0) + -lat * 0.004 + (P.down ? 0.4 : 0);
    this.roll += (rollT - this.roll) * Math.min(1, dt * 8);
    const roll = this.roll + this.sp.roll.step(dt) * 0.03 + this.sp.shakeRoll.step(dt) * 0.02 + Math.sin(n * 0.9) * sh * 0.04;
    cam.rotation.set(look.pitch + P.rec[0] + shP, look.yaw + P.rec[1] + shY, roll, 'YXZ');
    // ---- FOV
    const Wn = gunOf(this.sim, P, A.cur), ads = A.ads || 0, zoom = (Wn.adsFov ?? 60) - this.g.fovBase; this.aimK = 1 + ads * (Math.tan((this.g.fovBase + zoom) * DEG / 2) / Math.tan(this.g.fovBase * DEG / 2) - 1);
    const fovT = zoom * ads + (b.sliding ? 7 : 0) + Math.min(6, Math.max(0, sp - 8.6) * 0.6) + this.sp.fov.step(dt) * 0.15;
    this.g.fovKick += (fovT - this.g.fovKick) * Math.min(1, dt * (ads > 0 ? 18 : 10)); this.g.updateFov();
    // ---- viewmodel
    const want = A.cur; if (this.cur == null) this.setWeapon(want);
    if (this.switchT > 0) { this.switchT -= dt; if (this.switchT < 0.14 && this.pendingW) { this.setWeapon(this.pendingW); this.pendingW = null; } }
    if (this.gkey !== P.gear || this.gup !== upOn('guns')) { this.gkey = P.gear; this.gup = upOn('guns'); const c = this.pendingW || want; this.cur = null; this.setWeapon(c); }
    const G = this.guns[this.cur] || this.guns.knock;
    const dYaw = angDiff(this.lastYaw, look.yaw), dPitch = look.pitch - this.lastPitch; this.lastYaw = look.yaw; this.lastPitch = look.pitch;
    this.sp.swayX.t = Math.max(-0.08, Math.min(0.08, -dYaw / Math.max(dt, 1e-3) * 0.004)); this.sp.swayY.t = Math.max(-0.06, Math.min(0.06, dPitch / Math.max(dt, 1e-3) * 0.004));
    const swayX = this.sp.swayX.step(dt), swayY = this.sp.swayY.step(dt);
    const kz = this.sp.kz.step(dt), krx = this.sp.krx.step(dt), ky = this.sp.ky.step(dt), land = this.sp.land.step(dt);
    const sw = this.switchT > 0 ? Math.sin(Math.min(1, this.switchT / 0.28) * Math.PI) : 0;
    this.hideGun = !!G.scope && ads > 0.8; G.root.visible = !this.hideGun;
    this.sp.lower.t = (b.sliding ? 0.6 : 0) + (P.down ? 3 : 0) + (this.kickT > 0 ? 0.6 : 0) + (this.castT > 0 ? 0.8 : 0);
    const lower = this.sp.lower.step(dt);
    const still = 1 - ads * 0.85, breathe = Math.sin(this.t * 1.6) * 0.004 * still;
    const bx = Math.sin(this.bob) * 0.016 * bobAmt * still, by = -Math.abs(Math.cos(this.bob)) * 0.014 * bobAmt * still;
    const vy = Math.max(-1, Math.min(1, b.v[1] / 10));
    const base = G.kind === 'pistol' ? [0.24, -0.25, -0.5] : G.kind === 'melee' ? [0.26, -0.33, -0.42] : [0.23, -0.27, -0.44];
    if (ads > 0 && G.kind !== 'melee') { const e = ads * ads * (3 - 2 * ads), E = G.eye || { y: 0.07, z: 0 }, zz = G.kind === 'pistol' ? -0.46 : -0.3 - (E.z || 0); base[0] *= 1 - e; base[1] += (-E.y - base[1]) * e; base[2] += (zz - base[2]) * e; }
    const R = this.rig;
    R.position.set(base[0] + bx + swayX * 0.5, base[1] + by + breathe + swayY * 0.5 - sw * 0.35 - lower * 0.05 + land * 0.012 - vy * 0.02 + ky, base[2] + kz * 1.0 + (b.sliding ? 0.03 : 0));
    let rx = krx + swayY * 1.5 + vy * 0.05, ry = swayX * 1.5, rz = (b.sliding ? 0.35 : 0) + swayX * 0.8 - lat * 0.004;
    // reload animation
    let leftOff = null;
    if (A.reloading && this.reloadT >= 0) {
      this.reloadT += dt; const k = Math.min(1, this.reloadT / (this.reloadDur || 1));
      if (G.kind === 'pistol') {
        const s = Math.sin(k * Math.PI); rz += s * 0.7; rx += s * 0.35; R.position.y -= s * 0.05;
        if (G.mag) { G.mag.position.y = (G.magY ?? -0.08) - (k > 0.15 && k < 0.6 ? Math.min(0.2, (k - 0.15) * 1.2) : 0); G.mag.visible = !(k > 0.4 && k < 0.6); }
        leftOff = [0.02, -0.12 + (k < 0.5 ? -k * 0.2 : -(1 - k) * 0.2), 0.03];
      } else {
        rz += 0.55; rx += 0.12; R.position.x -= 0.03; if (G.mag) { G.mag.position.y = (G.magY ?? -0.08) - (k > 0.15 && k < 0.65 ? Math.min(0.24, Math.min(k - 0.15, 0.65 - k) * 1.3) : 0); } const ph = ((this.shellT ?? 0) / 0.5) % 1; this.shellT = (this.shellT ?? 0) + dt;
        leftOff = [-0.04, -0.06 + Math.sin(ph * Math.PI) * 0.03, 0.02 - Math.sin(ph * Math.PI) * 0.05];
      }
    } else if (G.mag) { G.mag.position.y = G.magY ?? -0.08; G.mag.visible = true; }
    if (this.pumpT > 0 || A.pumpT > 0) { this.pumpT = Math.max(0, this.pumpT - dt); const k = 1 - Math.max(this.pumpT, 0) / 0.12; if (G.pump) G.pump.position.z = Math.sin(Math.min(1, (this.t * 0 + k)) * Math.PI) * 0.07; }
    else if (G.pump) G.pump.position.z *= 0.8;
    // showcase a new weapon (turn it in the hand)
    if (this.showcase > 0) { this.showcase -= dt; const s = Math.sin(Math.min(1, this.showcase / 1.2) * Math.PI); ry += s * 0.9; rz -= s * 0.3; R.position.x -= s * 0.08; }
    // moving parts, and the swing of a hand weapon
    if (G.barrels) G.barrels.rotation.z -= A.spin * dt * 34; if (G.blade) { G.blade.rotation.y += dt * 9; G.blade.visible = A.st.disc.mag > 0; } if (G.drum) { G.drumA = (G.drumA || 0) + ((A.st.sticky.mag % 6) * Math.PI / 3 - (G.drumA || 0)) * Math.min(1, dt * 12); G.drum.rotation.z = G.drumA; } if (G.bolt) G.bolt.visible = !A.reloading && A.st.stake.mag > 0 && A.fireT < 0.25;
    if (G.kind === 'melee') {
      rx -= 0.5; rz -= 0.28; if (this.swingT > 0) { this.swingT += dt; const k = this.swingT / this.swingD; if (k >= 1) this.swingT = 0; else { const w = k < 0.22 ? k / 0.22 : 1 - (k - 0.22) / 0.78, hit = k < 0.22 ? k / 0.22 : 1, s = this.swingS, up = G.two ? 1 : 0; const e = Math.sin(w * Math.PI / 2); R.position.x -= e * (up ? 0.2 : 0.12 + 0.12 * s); R.position.y += e * (up ? 0.16 * (1 - 2 * hit * w) + 0.05 : 0.1); R.position.z -= e * 0.2; rx -= e * (up ? 1.35 : 0.9); rz += e * s * (up ? 0.1 : 1.0); ry += e * s * 0.5; } }
    }
    R.rotation.set(rx, ry, rz);
    // muzzle flash
    this.flash.visible = this.flashT > 0 && !this.hideGun; this.flashT -= dt;
    R.updateMatrix(); G.root.updateMatrix(); G.gun.updateMatrix();
    const mz = G.muzzle.clone().applyMatrix4(G.gun.matrix).applyMatrix4(G.root.matrix).applyMatrix4(R.matrix);
    this.flash.position.copy(mz); this.flash.quaternion.copy(R.quaternion);
    this.light.position.copy(mz); this.light.intensity = this.flash.visible ? 8 : 0.25;
    this.vm.updateMatrixWorld(); this.muzzleW.copy(mz).applyMatrix4(this.vm.matrixWorld);
    // hands follow grip points
    const gripW = G.grip.clone().applyMatrix4(G.gun.matrix).applyMatrix4(G.root.matrix).applyMatrix4(R.matrix);
    this.placeArm(this.armR, gripW, R.quaternion, 1);
    let foreW = G.fore.clone().applyMatrix4(G.gun.matrix).applyMatrix4(G.root.matrix).applyMatrix4(R.matrix);
    if (G.pump) foreW = new THREE.Vector3(0, -0.04, -0.25 + G.pump.position.z).applyMatrix4(G.gun.matrix).applyMatrix4(G.root.matrix).applyMatrix4(R.matrix);
    if (leftOff) foreW.add(new THREE.Vector3(...leftOff));
    // power cast: left hand thrusts forward with a glow
    if (this.castT > 0) {
      this.castT += dt; const k = this.castT / 0.45; if (k >= 1) this.castT = 0;
      const s = Math.sin(Math.min(1, k) * Math.PI);
      foreW = new THREE.Vector3(-0.16 + s * 0.06, -0.17 + s * 0.08, -0.34 - s * 0.16);
      this.palm.visible = true; this.palm.position.copy(foreW).add(new THREE.Vector3(0, 0.02, -0.04)); this.palm.scale.setScalar(0.08 + s * 0.12); this.palm.material.color.copy(this.castCol).multiplyScalar(4);
    }
    this.placeArm(this.armL, foreW, this.castT > 0 ? new THREE.Quaternion() : R.quaternion, -1);
    const two = G.kind === 'pistol' && !(this.castT > 0) && !leftOff, fit = this.armL.show && upOn('hands'); if (fit) { this.armL.pist.visible = two; for (const o of this.armL.pist.parent.children) if (o.userData.long) o.visible = !two; }
    if (this.armL.model && G.kind === 'pistol' && !(this.castT > 0) && !fit) { this.armL.hand.position.set(-0.03, 0.005, 0.0); this.armL.hand.rotation.set(0.2, -0.2, 1.25); } else if (this.armL.model) this.armL.hand.position.set(0, 0, 0);
    if (this.armR.show && this.handsOn !== upOn('hands')) { this.handsOn = upOn('hands'); this.armR.show(this.handsOn); this.armL.show(this.handsOn); }
    const ga = upOn('gunart'); if (G.sculpt && G.sculpted !== ga) G.sculpt(ga);
    if (G.slide) { const empty = A.st[this.cur]?.mag === 0 && !A.reloading ? 0.034 : 0, k = Math.max(empty, this.flashT > -0.06 ? 0.036 * Math.min(1, (this.flashT + 0.06) / 0.05) : 0); G.slide.position.z += (k - G.slide.position.z) * Math.min(1, dt * 45); }
    this.armR.root.visible = !this.hideGun; this.armL.root.visible = !this.hideGun && !(G.kind === 'melee' && !G.two && !(this.castT > 0)); if (!(this.castT > 0)) this.palm.visible = false;
    // kick boot
    if (this.kickT > 0) {
      this.kickT += dt; const k = this.kickT / 0.32; if (k >= 1) { this.kickT = 0; this.boot.visible = false; }
      else { const s = Math.sin(k * Math.PI); this.boot.visible = true; this.boot.position.set(0.02, -0.55 + s * 0.32, -0.25 - s * 0.35); this.boot.rotation.set(-0.3 + s * 0.6, 0, 0); }
    }
  }
  placeArm(arm, at, q, side) {
    // hand sits on the grip point with the gun's orientation; the sleeve runs back-down-out of frame
    arm.root.position.copy(at); arm.root.quaternion.copy(q);
    const dir = side > 0 ? new THREE.Vector3(0.28, -0.5, 0.82).normalize() : new THREE.Vector3(-0.45, -0.55, 0.7).normalize();
    arm.fore.position.copy(dir).multiplyScalar(arm.model ? (side > 0 ? 0.33 : 0.35) : 0.19);
    arm.fore.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    if (arm.model) arm.hand.rotation.set(0, 0, 0); else arm.hand.rotation.set(side > 0 ? -0.2 : 0.3, 0, side > 0 ? 0.1 : -0.5);
  }
}
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
