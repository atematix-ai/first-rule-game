// People: the four friends and Abu Yassin, modelled in Blender (tools/blender/human.py -> assets/models/human.glb)
// on the clones' rig. Used for the allies in co-op and for the people living in the base.
// Animation: a target pose per frame (walk/run cycle locked to the ground speed so the feet don't slide,
// plus sit, talk, argue, work, cook, lean, stand, down) blended smoothly into the bones.
import * as THREE from 'three/webgpu';
import { attribute, vec3, float, mix, mx_noise_float, normalView, positionView, oneMinus, smoothstep, positionLocal } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BONES, BI } from './actors.js';

// colour, roughness, metalness, sheen (cloth) per slot; the jacket and accent follow the person
const BASE = { skin: ['#b98a6a', 0.55, 0, 0], hair: ['#1c1410', 0.7, 0, 0.3], eye: ['#141010', 0.15, 0, 0], lip: ['#8a5048', 0.5, 0, 0], shirt: ['#d8d2c4', 0.85, 0, 0.6], pants: ['#2c3038', 0.85, 0, 0.6],
  shoes: ['#3a2a1e', 0.55, 0, 0], sole: ['#1a1716', 0.8, 0, 0], metal: ['#a0a4a8', 0.3, 1, 0], bag: ['#5a3e28', 0.6, 0, 0.2], scarf: ['#c8c0b0', 0.9, 0, 0.8], apron: ['#e6e2d8', 0.9, 0, 0.7], lens: ['#c8d8e0', 0.1, 0.6, 0] };
export const LOOK = {
  layla: { skin: '#c09272', jacket: ['#4a5a36', 0.8, 0, 0.6], accent: '#7fe07a', hair: '#2a1812', pants: '#3a3a3e', shoes: '#5a3a22' },
  salim: { skin: '#9a6a4a', jacket: ['#c8701e', 0.75, 0, 0.5], accent: '#ffb02e', hair: '#141010', pants: '#2c3a54', shoes: '#3a2a1e', scale: 1.06, build: 1.12 },
  nour: { skin: '#c89a7a', jacket: ['#3a5a6a', 0.8, 0, 0.5], accent: '#7fd8ff', hair: '#3a2416', pants: '#3a5a6a', scarf: '#d8d0b8', scale: 0.97 },
  yassin: { skin: '#a87a58', jacket: ['#7a2a36', 0.85, 0, 0.7], accent: '#ff6a8a', hair: '#181210', pants: '#2a2a30', shoes: '#d8d4cc', scale: 0.95, build: 0.92 },
  abu: { skin: '#9a7058', jacket: ['#1a2438', 0.8, 0, 0.6], accent: '#c8a050', hair: '#b8b4ac', pants: '#1e2430', metal: '#c8a050', scale: 1.0 },
};
let PARTS = null;
export async function loadPeople(url = 'assets/models/human.glb') {
  try {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const G = await new GLTFLoader().loadAsync(url); G.scene.updateMatrixWorld(true); const parts = [];
    G.scene.traverse((o) => { if (!o.isMesh) return; const [bone, name, slot, who] = o.name.split('__'); if (!(bone in BI)) return; parts.push({ bone, name, slot, who, geo: o.geometry.clone().applyMatrix4(o.matrixWorld) }); });
    PARTS = parts;
  } catch (e) { console.warn('people model', e); }
  return !!PARTS;
}
const GEO = {}, C = new THREE.Color();
function personGeo(who) {
  if (GEO[who]) return GEO[who];
  const L = LOOK[who] || LOOK.layla, out = [];
  for (const P of PARTS || []) {
    if (P.who !== 'all' && P.who !== who) continue;
    if (who === 'abu' && P.slot === 'apron' && false) continue;
    let g = P.geo.index ? P.geo.toNonIndexed() : P.geo.clone();
    const n = g.attributes.position.count, slot = P.slot;
    if (L.build && L.build !== 1 && /^(chest|arm|fore|spine)/.test(P.bone) && slot !== 'skin') { const c = new THREE.Vector3(); g.computeBoundingBox(); g.boundingBox.getCenter(c); g.translate(-c.x * (P.bone === 'chest' || P.bone === 'spine' ? 0 : 1), 0, 0); g.scale(L.build, 1, L.build); g.translate(c.x * (P.bone === 'chest' || P.bone === 'spine' ? 0 : 1) * (1 + (L.build - 1) * 0.6), 0, 0); }
    const def = slot === 'jacket' ? L.jacket : slot === 'accent' ? [L.accent, 0.5, 0, 0.2] : BASE[slot] || BASE.shirt;
    C.set(L[slot] && typeof L[slot] === 'string' ? L[slot] : def[0]).convertSRGBToLinear();
    const col = new Float32Array(n * 3), mat = new Float32Array(n * 4);
    const isSkin = slot === 'skin' || slot === 'lip' ? 1 : 0;
    for (let i = 0; i < n; i++) { col[i * 3] = C.r; col[i * 3 + 1] = C.g; col[i * 3 + 2] = C.b; mat[i * 4] = def[1]; mat[i * 4 + 1] = def[2]; mat[i * 4 + 2] = def[3]; mat[i * 4 + 3] = isSkin; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('mat', new THREE.BufferAttribute(mat, 4));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(n * 4).fill(0).map((_, i) => (i % 4 === 0 ? BI[P.bone] : 0)), 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(n * 4).fill(0).map((_, i) => (i % 4 === 0 ? 1 : 0)), 4));
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'mat', 'skinIndex', 'skinWeight'].includes(a)) g.deleteAttribute(a);
    out.push(g);
  }
  // a pistol in the right hand (allies only use it; hidden by scale 0 bone trick is overkill: it is always there, small)
  return (GEO[who] = mergeGeometries(out));
}
let MAT = null;
function peopleMat() {
  if (MAT) return MAT;
  const m = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.7, metalness: 0, sheen: 1, sheenRoughness: 0.6 });
  const M = attribute('mat', 'vec4'), vc = attribute('color', 'vec3');
  // cloth: a fine weave and soft folds; skin: a warm rim where light would pass through (ears, edges)
  const weave = mx_noise_float(positionLocal.mul(160)).mul(0.08).add(mx_noise_float(positionLocal.mul(9)).mul(0.1)).add(0.94);
  m.colorNode = vc.mul(mix(weave, float(1), M.w));
  m.roughnessNode = M.x; m.metalnessNode = M.y;
  m.sheenNode = vc.mul(M.z).mul(0.8);
  const rim = oneMinus(normalView.dot(positionView.normalize().negate()).abs()).pow(3);
  m.emissiveNode = vec3(0.5, 0.12, 0.06).mul(rim.mul(M.w).mul(0.35));
  return (MAT = m);
}

const POSES = {};
export class People {
  constructor(gfx) { this.g = gfx; this.root = new THREE.Group(); gfx.scene.add(this.root); this.map = new Map(); }
  make(id, who) {
    const bones = BONES.map(([name, , o]) => { const b = new THREE.Bone(); b.name = name; b.position.set(...o); return b; });
    BONES.forEach(([, p], i) => { if (p >= 0) bones[p].add(bones[i]); });
    const mesh = new THREE.SkinnedMesh(personGeo(who), peopleMat());
    mesh.add(bones[0]); mesh.bind(new THREE.Skeleton(bones)); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    const holder = new THREE.Group(); holder.add(mesh); holder.scale.setScalar((LOOK[who]?.scale) || 1); this.root.add(holder);
    const A = { id, who, holder, mesh, B: Object.fromEntries(bones.map((b) => [b.name, b])), phase: Math.random() * 6, yaw: 0, pos: new THREE.Vector3(), seen: 0, t: Math.random() * 10, gest: 0, gestT: 0 };
    this.map.set(id, A); return A;
  }
  // list: [{ id, who, p:[x,y,z], yaw, v:[vx,vy,vz]?, pose, talk(0..1), at:[x,y,z] (look at), aim(pitch)?, down?, air? }]
  update(dt, list) {
    const live = new Set();
    for (const o of list) { let A = this.map.get(o.id); if (!A) { A = this.make(o.id, o.who); A.pos.set(...o.p); A.yaw = o.yaw || 0; } live.add(o.id); this.animate(A, o, dt); }
    for (const [id, A] of this.map) if (!live.has(id)) { this.root.remove(A.holder); this.map.delete(id); }
  }
  animate(A, o, dt) {
    const H = A.holder, B = A.B; A.t += dt;
    const k = Math.min(1, dt * 12);
    A.pos.lerp(TMP.set(...o.p), Math.min(1, dt * 20)); H.position.copy(A.pos);
    let dy = (o.yaw ?? A.yaw) - A.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; A.yaw += dy * Math.min(1, dt * 8);
    const v = o.v || [0, 0, 0], sp = Math.hypot(v[0], v[2]);
    // stride locked to ground speed: the phase moves by distance, so a planted foot stays planted
    const stride = 1.5 + Math.min(1, sp / 7) * 0.9; A.phase += sp * dt / stride * Math.PI;
    const run = Math.min(1, sp / 6), walk = Math.min(1, sp / 1.8), s = Math.sin(A.phase), c = Math.cos(A.phase);
    const br = Math.sin(A.t * 1.7) * 0.025;
    const T = {}; const set = (n, x = 0, y = 0, z = 0) => (T[n] = [x, y, z]);
    set('spine', 0.12 * run + br, s * 0.1 * run, 0); set('chest', br * 0.6, -s * 0.16 * run, 0); set('neck', 0, 0, 0); set('head', 0, 0, 0);
    set('armR', -s * 0.7 * walk, 0, -0.1); set('armL', s * 0.7 * walk, 0, 0.1);
    set('foreR', 0.25 + 0.8 * run + Math.max(0, -s) * 0.3 * walk, 0, 0); set('foreL', 0.25 + 0.8 * run + Math.max(0, s) * 0.3 * walk, 0, 0);
    set('thighR', s * 0.75 * walk, 0, 0); set('thighL', -s * 0.75 * walk, 0, 0);
    set('shinR', -Math.max(0, c) * 1.2 * walk - 0.05, 0, 0); set('shinL', -Math.max(0, -c) * 1.2 * walk - 0.05, 0, 0);
    set('footR', 0.2 * walk * c, 0, 0); set('footL', -0.2 * walk * c, 0, 0);
    let hipsY = 0.95 + Math.abs(s) * 0.04 * run - 0.03 * run, roll = 0, pitchH = 0;
    // idle weight shift: one hip drops, the other knee bends a little (no one stands like a post)
    if (walk < 0.1 && !o.pose) { const w = Math.sin(A.t * 0.35 + A.id.length) * 0.5 + 0.5; T.thighR[2] = -0.04 * w; T.shinR[0] = -0.12 * w; T.spine[2] = 0.03 * w; hipsY -= 0.01 * w; }
    const pose = walk > 0.3 ? null : o.pose;
    const talk = o.talk || 0, g = Math.sin(A.t * 3.1) * 0.5 + 0.5, g2 = Math.sin(A.t * 1.9 + 1);
    if (pose === 'sit') {
      hipsY = 0.5; set('thighR', 1.45, 0, -0.06); set('thighL', 1.45, 0, 0.06); set('shinR', -1.4, 0, 0); set('shinL', -1.5, 0, 0); set('footR', 0, 0, 0); set('footL', 0, 0, 0);
      set('spine', 0.18 + br, 0, 0); set('armR', 0.5, 0, -0.15); set('armL', 0.5, 0, 0.15); set('foreR', 0.9, 0, 0); set('foreL', 0.9, 0, 0); T.head[0] = 0.1;
    } else if (pose === 'work') {
      set('spine', 0.35 + br, 0, 0); set('chest', 0.12, Math.sin(A.t * 0.7) * 0.1, 0); set('armR', 0.9 + Math.sin(A.t * 5) * 0.12, 0, -0.1); set('armL', 0.8, 0, 0.2); set('foreR', 1.0, 0, 0); set('foreL', 1.2, 0, 0); T.head[0] = 0.35;
    } else if (pose === 'cook') {
      set('spine', 0.18 + br, 0, 0); set('armR', 0.8 + Math.sin(A.t * 2.4) * 0.15, Math.cos(A.t * 2.4) * 0.2, -0.1); set('foreR', 1.1, 0, 0); set('armL', 0.4, 0, 0.1); set('foreL', 1.5, 0, 0); T.head[0] = 0.3;
    } else if (pose === 'lean') {
      set('spine', -0.12, 0, 0.04); set('armR', 0.4, 0, -0.5); set('armL', 0.4, 0, 0.5); set('foreR', 1.9, 0.5, 0); set('foreL', 1.9, -0.5, 0); set('thighR', 0.1, 0, 0); set('shinR', -0.2, 0, 0); set('thighL', -0.15, 0, 0.12); T.head[0] = -0.05; roll = 0;
    } else if (pose === 'down') {
      hipsY = 0.18; pitchH = -1.35; set('armR', 1.2, 0, -0.6); set('armL', 0.3, 0, 0.9); set('thighR', 0.3, 0, 0); set('shinR', -0.6, 0, 0);
    }
    if (talk > 0 || pose === 'talk' || pose === 'argue') { // hands speak: a beat every second, bigger when arguing, a point at whoever they argue with
      const big = pose === 'argue' ? 1 : 0.55, on = Math.max(talk, pose === 'talk' || pose === 'argue' ? 0.35 : 0);
      A.gestT -= dt; if (A.gestT <= 0) { A.gestT = 0.6 + Math.random() * 0.9; A.gest = Math.random(); }
      if (pose !== 'sit' && pose !== 'work' && pose !== 'cook') {
        T.armR = [0.5 * on * big + A.gest * 0.6 * on + g * 0.25 * on, 0, -0.25 - 0.3 * on * g2 * big]; T.foreR = [1.1 * on + g * 0.4 * on, 0, 0];
        if (pose === 'argue' && A.gest > 0.55) { T.armR = [1.45, 0, -0.1]; T.foreR = [0.1, 0, 0]; }
        T.armL = [0.3 * on + (1 - A.gest) * 0.4 * on, 0, 0.2 + 0.2 * on]; T.foreL = [0.9 * on + g * 0.3 * on, 0, 0];
      } else { T.foreR[0] += g * 0.3 * on; T.armR[0] += A.gest * 0.3 * on; }
      T.head[0] += Math.sin(A.t * 4.3) * 0.06 * on; T.head[1] = (A.gest - 0.5) * 0.25 * on; T.chest[1] += g2 * 0.05 * on;
    }
    if (o.aim != null && pose !== 'down') { set('armR', Math.PI / 2 + o.aim, 0, 0); set('foreR', 0.05, 0, 0); set('armL', Math.PI / 2 + o.aim - 0.1, 0, 0.55); set('foreL', 0.5, 0, 0); T.chest[1] -= 0.3; T.neck[1] = 0.25; }
    if (o.air) { set('thighR', 0.9, 0, 0); set('thighL', 0.4, 0, 0); set('shinR', -1.4, 0, 0); set('shinL', -1.0, 0, 0); }
    // look at someone: head and a little of the chest turn toward them
    if (o.at) { const dx = o.at[0] - A.pos.x, dz = o.at[2] - A.pos.z; let a = Math.atan2(-dx, -dz) - A.yaw; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; a = Math.max(-1.1, Math.min(1.1, a)); T.head[1] += a * 0.6; T.neck[1] = (T.neck[1] || 0) + a * 0.25; T.chest[1] += a * 0.15; }
    for (const n in T) { const bn = B[n]; bn.rotation.x += (T[n][0] - bn.rotation.x) * k; bn.rotation.y += (T[n][1] - bn.rotation.y) * k; bn.rotation.z += (T[n][2] - bn.rotation.z) * k; }
    B.hips.position.y += (hipsY - B.hips.position.y) * Math.min(1, dt * 8);
    A.pitch = (A.pitch || 0) + (pitchH - (A.pitch || 0)) * Math.min(1, dt * 6);
    H.rotation.set(A.pitch, A.yaw, roll, 'YXZ');
  }
  dispose() { this.g.scene.remove(this.root); }
}
const TMP = new THREE.Vector3();
