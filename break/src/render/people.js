// People: the four friends and Abu Yassin, modelled in Blender (tools/blender/human.py -> assets/models/human.glb)
// on the clones' rig. Used for the allies in co-op and for the people living in the base.
// Animation: a target pose per frame (walk/run cycle locked to the ground speed so the feet don't slide,
// plus sit, talk, argue, work, cook, lean, stand, down) blended smoothly into the bones.
import * as THREE from 'three/webgpu';
import { attribute, vec3, float, mix, mx_noise_float, normalView, positionView, oneMinus, smoothstep, positionLocal } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BONES, BI, bindPos } from './actors.js';
import { defineUp, upOn } from './upgrades.js';
import { U_NORMALS, procBumpOn, lod } from './mats.js';
import { addSSS, U_SSS, SKIN, edgeThin } from './sss.js';

// colour, roughness, metalness, sheen (cloth) per slot; the jacket and accent follow the person
const BASE = { sclera: ['#e4ddd2', 0.12, 0, 0], iris: ['#4a2e1a', 0.08, 0, 0], mouth: ['#2a1210', 0.6, 0, 0], lash: ['#0e0a08', 0.7, 0, 0], seam: ['#000000', 0.8, 0, 0.3], skin: ['#b98a6a', 0.55, 0, 0], hair: ['#1c1410', 0.7, 0, 0.3], eye: ['#141010', 0.15, 0, 0], lip: ['#8a5048', 0.5, 0, 0], shirt: ['#d8d2c4', 0.85, 0, 0.6], pants: ['#2c3038', 0.85, 0, 0.6],
  shoes: ['#3a2a1e', 0.55, 0, 0], sole: ['#1a1716', 0.8, 0, 0], metal: ['#a0a4a8', 0.3, 1, 0], bag: ['#5a3e28', 0.6, 0, 0.2], scarf: ['#c8c0b0', 0.9, 0, 0.8], apron: ['#e6e2d8', 0.9, 0, 0.7], lens: ['#c8d8e0', 0.1, 0.6, 0] };
export const LOOK = {
  layla: { iris: '#3a2414', skin: '#c09272', jacket: ['#4a5a36', 0.8, 0, 0.6], accent: '#7fe07a', hair: '#2a1812', pants: '#3a3a3e', shoes: '#5a3a22' },
  salim: { skin: '#9a6a4a', jacket: ['#c8701e', 0.75, 0, 0.5], accent: '#ffb02e', hair: '#141010', pants: '#2c3a54', shoes: '#3a2a1e', scale: 1.06, build: 1.12 },
  nour: { iris: '#5a5a2e', skin: '#c89a7a', jacket: ['#3a5a6a', 0.8, 0, 0.5], accent: '#7fd8ff', hair: '#3a2416', pants: '#3a5a6a', scarf: '#d8d0b8', scale: 0.97 },
  yassin: { skin: '#a87a58', jacket: ['#7a2a36', 0.85, 0, 0.7], accent: '#ff6a8a', hair: '#181210', pants: '#2a2a30', shoes: '#d8d4cc', scale: 0.95, build: 0.92 },
  abu: { iris: '#2e2016', skin: '#9a7058', jacket: ['#1a2438', 0.8, 0, 0.6], accent: '#c8a050', hair: '#b8b4ac', pants: '#1e2430', metal: '#c8a050', scale: 1.0 },
};
// Character upgrade (switch "people"): version 2 of the model (tools/blender/human2.py) with a face, eyes, lids,
// fingers and clothes detail, extra face bones (jaw, lid, eyes), and skin weights blended across the elbows,
// knees, hips, shoulders and wrists so the joints bend instead of folding like a doll's. Off: the first model.
// Movement upgrade (switch "peoplemove"): feet planted by two-bone IK on a step cycle matched to speed, the
// pelvis bobbing, rolling and turning with each step, arms swinging against the legs, a steadied head,
// breathing, blinks, eyes that look around and at whoever they face, a jaw that moves when they talk.
const U_PEOPLE = defineUp('people', '13 Characters: faces and bodies', { desc: 'Faces with eyes, lids, lips and a nose; fingers; hair that frames the face; seams and folds; joints that bend smoothly.' });
const U_MOVE = defineUp('peoplemove', '14 Characters: movement', { desc: 'Feet that stay planted, hips that sway, arms in counter-swing, breathing, blinking, eyes and jaw that move.' });
let PARTS = null, PARTS2 = null, PIV = null;
async function loadParts(url, extra) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const G = await new GLTFLoader().loadAsync(url); G.scene.updateMatrixWorld(true); const parts = [];
  G.scene.traverse((o) => { if (!o.isMesh) return; const [bone, name, slot, who] = o.name.split('__'); if (!(bone in BI) && !(extra && bone in extra)) return; parts.push({ bone, name, slot, who, geo: o.geometry.clone().applyMatrix4(o.matrixWorld) }); });
  return parts;
}
// the extra face bones (version 2 only), children of the head, at the pivots Blender wrote out
const FACE = ['jaw', 'lid', 'eyeR', 'eyeL'];
export async function loadPeople(url = 'assets/models/human.glb') {
  try { PARTS = await loadParts(url); } catch (e) { console.warn('people model', e); }
  try {
    PIV = await (await fetch('assets/models/human2.json')).json();
    PARTS2 = await loadParts('assets/models/human2.glb', Object.fromEntries(FACE.map((f) => [f, 1])));
  } catch (e) { console.warn('people model v2', e); PARTS2 = null; }
  return !!PARTS;
}
const v2 = () => !!PARTS2 && upOn('people');
const FI = (name) => (name in BI ? BI[name] : BONES.length + FACE.indexOf(name));
// skin weights across a joint: [child bone, parent bone, the bone the child points at, reach before, reach after, radius, parent side too]
const JOINTS = [['foreR', 'armR', 'handR', 0.05, 0.05, 0.085, 1], ['foreL', 'armL', 'handL', 0.05, 0.05, 0.085, 1], ['shinR', 'thighR', 'footR', 0.06, 0.06, 0.1, 1], ['shinL', 'thighL', 'footL', 0.06, 0.06, 0.1, 1],
  ['thighR', 'hips', 'shinR', 0.07, 0.06, 0.13, 1], ['thighL', 'hips', 'shinL', 0.07, 0.06, 0.13, 1], ['armR', 'chest', 'foreR', 0.05, 0.06, 0.085, 0], ['armL', 'chest', 'foreL', 0.05, 0.06, 0.085, 0],
  ['handR', 'foreR', null, 0.025, 0.03, 0.06, 1], ['handL', 'foreL', null, 0.025, 0.03, 0.06, 1], ['head', 'neck', null, 0.02, 0.03, 0.07, 1]];
const JV = JOINTS.map(([c, p, e, rb, ra, lat, both]) => { const J = new THREE.Vector3(...bindPos[BI[c]]), E = e ? new THREE.Vector3(...bindPos[BI[e]]) : J.clone().sub(new THREE.Vector3(...bindPos[BI[p]])).normalize().add(J); return { c: BI[c], p: BI[p], J, ax: E.sub(J).normalize(), rb, ra, lat, both }; });
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function blendWeights(bi, pos, si, sw) {
  const V = new THREE.Vector3(), D = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    V.fromBufferAttribute(pos, i);
    for (const j of JV) {
      if (bi !== j.c && !(j.both && bi === j.p)) continue;
      D.copy(V).sub(j.J); const s = D.dot(j.ax), lat = D.addScaledVector(j.ax, -s).length();
      if (lat > j.lat || s < -j.rb * 2 || s > j.ra * 2) continue;
      const w = sstep(-j.rb, j.ra, s);
      si[i * 4] = j.c; si[i * 4 + 1] = j.p; sw[i * 4] = w; sw[i * 4 + 1] = 1 - w; break;
    }
  }
}
// skin is not one flat colour: warmer cheeks, nose, ears and lips, a little shadow round the eyes, darker hands' backs
function skinTone(C, p) {
  const g = (x, y, z, cx, cy, cz, s) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (s * s));
  const [x, y, z] = p; let red = 0, dark = 0;
  if (y > 1.6) {
    red += 0.55 * (g(x, y, z, 0.045, 1.71, -0.085, 0.022) + g(x, y, z, -0.045, 1.71, -0.085, 0.022)) + 0.5 * g(x, y, z, 0, 1.705, -0.12, 0.014) + 0.45 * (g(x, y, z, 0.082, 1.74, 0.01, 0.022) + g(x, y, z, -0.082, 1.74, 0.01, 0.022));
    dark += 0.5 * (g(x, y, z, 0.033, 1.742, -0.09, 0.016) + g(x, y, z, -0.033, 1.742, -0.09, 0.016)) + 0.25 * g(x, y, z, 0, 1.64, -0.07, 0.03);
  }
  C.r *= 1 + 0.12 * red - 0.22 * dark; C.g *= 1 - 0.05 * red - 0.25 * dark; C.b *= 1 - 0.06 * red - 0.22 * dark;
}
const GEO = {}, C = new THREE.Color();
function personGeo(who) {
  const two = v2(), key = who + (two ? '2' : '');
  if (GEO[key]) return GEO[key];
  const L = LOOK[who] || LOOK.layla, out = [];
  for (const P of (two ? PARTS2 : PARTS) || []) {
    if (P.who !== 'all' && P.who !== who) continue;
    if (who === 'abu' && P.slot === 'apron' && false) continue;
    let g = P.geo.index ? P.geo.toNonIndexed() : P.geo.clone();
    const n = g.attributes.position.count, slot = P.slot;
    if (L.build && L.build !== 1 && /^(chest|arm|fore|spine)/.test(P.bone) && slot !== 'skin') { const c = new THREE.Vector3(); g.computeBoundingBox(); g.boundingBox.getCenter(c); g.translate(-c.x * (P.bone === 'chest' || P.bone === 'spine' ? 0 : 1), 0, 0); g.scale(L.build, 1, L.build); g.translate(c.x * (P.bone === 'chest' || P.bone === 'spine' ? 0 : 1) * (1 + (L.build - 1) * 0.6), 0, 0); }
    let def = slot === 'jacket' ? L.jacket : slot === 'accent' ? [L.accent, 0.5, 0, 0.2] : BASE[slot] || BASE.shirt;
    if (slot === 'seam') def = [L.jacket[0], 0.85, 0, 0.4]; // seams, flaps, plackets: the jacket's own colour, darker
    C.set(L[slot] && typeof L[slot] === 'string' ? L[slot] : def[0]).convertSRGBToLinear();
    if (slot === 'seam') C.multiplyScalar(0.55);
    if (slot === 'hair' && P.name.startsWith('brow') && who === 'abu') C.set('#8a8680').convertSRGBToLinear();
    const col = new Float32Array(n * 3), mat = new Float32Array(n * 4);
    const isSkin = slot === 'skin' || slot === 'lip' ? 1 : 0, base = C.clone(), pa = g.attributes.position;
    for (let i = 0; i < n; i++) {
      if (two && isSkin) { C.copy(base); skinTone(C, [pa.getX(i), pa.getY(i), pa.getZ(i)]); }
      col[i * 3] = C.r; col[i * 3 + 1] = C.g; col[i * 3 + 2] = C.b; mat[i * 4] = def[1]; mat[i * 4 + 1] = def[2]; mat[i * 4 + 2] = def[3]; mat[i * 4 + 3] = isSkin;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('mat', new THREE.BufferAttribute(mat, 4));
    const bi = two ? FI(P.bone) : BI[P.bone], si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { si[i * 4] = bi; sw[i * 4] = 1; }
    if (two) blendWeights(bi, pa, si, sw);
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'mat', 'skinIndex', 'skinWeight'].includes(a)) g.deleteAttribute(a);
    out.push(g);
  }
  // a pistol in the right hand (allies only use it; hidden by scale 0 bone trick is overkill: it is always there, small)
  return (GEO[key] = mergeGeometries(out));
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
  m.emissiveNode = vec3(0.5, 0.12, 0.06).mul(rim.mul(M.w).mul(0.35)).mul(oneMinus(U_SSS)); // the old painted-on rim; upgrade 9 replaces it
  // upgrade 9: skin scatters red light under the surface and glows at thin rims; clothes soften a little
  addSSS(m, { w: mix(float(0.4), float(1), M.w), wrap: mix(float(0.25), float(SKIN.wrap), M.w), tint: mix(vec3(1, 1, 1), vec3(...SKIN.tint), M.w),
    thin: mix(float(0.1), edgeThin(), M.w), power: SKIN.power, distortion: mix(float(0.1), float(SKIN.distortion), M.w), scale: SKIN.scale });
  // upgrade 2 (normal detail): thread weave on cloth, fine pores on skin
  const thread = mx_noise_float(positionLocal.mul(420)).mul(0.5).add(0.5).mul(lod(420)), fold = mx_noise_float(positionLocal.mul(14)).mul(0.5).add(0.5).mul(lod(14));
  const pores = mx_noise_float(positionLocal.mul(260)).mul(0.5).add(0.5).mul(lod(260));
  m.normalNode = mix(normalView, procBumpOn(mix(thread.mul(0.001).add(fold.mul(0.012)), pores.mul(0.0003), M.w), float(1), normalView), U_NORMALS);
  return (MAT = m);
}

const POSES = {};
export class People {
  constructor(gfx) { this.g = gfx; this.root = new THREE.Group(); gfx.scene.add(this.root); this.map = new Map(); }
  make(id, who) {
    const bones = BONES.map(([name, , o]) => { const b = new THREE.Bone(); b.name = name; b.position.set(...o); return b; });
    BONES.forEach(([, p], i) => { if (p >= 0) bones[p].add(bones[i]); });
    const two = v2();
    if (two) { const hp = bindPos[BI.head]; for (const f of FACE) { const b = new THREE.Bone(); b.name = f; b.position.set(PIV[f][0] - hp[0], PIV[f][1] - hp[1], PIV[f][2] - hp[2]); bones[BI.head].add(b); bones.push(b); } }
    const mesh = new THREE.SkinnedMesh(personGeo(who), peopleMat());
    mesh.add(bones[0]); mesh.bind(new THREE.Skeleton(bones)); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    const holder = new THREE.Group(); holder.add(mesh); holder.scale.setScalar((LOOK[who]?.scale) || 1); this.root.add(holder);
    const A = { id, who, holder, mesh, two, B: Object.fromEntries(bones.map((b) => [b.name, b])), phase: Math.random() * 6, yaw: 0, pos: new THREE.Vector3(), seen: 0, t: Math.random() * 10, gest: 0, gestT: 0 };
    this.map.set(id, A); return A;
  }
  // list: [{ id, who, p:[x,y,z], yaw, v:[vx,vy,vz]?, pose, talk(0..1), at:[x,y,z] (look at), aim(pitch)?, down?, air? }]
  update(dt, list) {
    const live = new Set();
    for (const [id, A] of this.map) if (A.two !== v2()) { this.root.remove(A.holder); this.map.delete(id); } // the model switch flipped: rebuild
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
    const G = upOn('peoplemove') ? this.gait(A, o, dt, T, sp) : null;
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
    // movement upgrade: legs from the IK (no lag, or the planted foot would slide), the pelvis, the face
    const ikLegs = G && !o.air && pose !== 'sit' && pose !== 'down' && pose !== 'lean' && !(walk < 0.1 && !o.pose && !G.walking);
    if (ikLegs) { for (const n of ['thighR', 'shinR', 'footR', 'thighL', 'shinL', 'footL']) { B[n].rotation.set(G.legs[n], 0, 0); delete T[n]; } }
    if (G) { if (pose !== 'sit' && pose !== 'down') hipsY = G.walking ? G.hipsY : hipsY; this.face(A, o, dt, T); }
    const hr = G && G.walking && pose !== 'sit' && pose !== 'down' ? G.hipsRot : [0, 0, 0], kh = Math.min(1, dt * 10);
    B.hips.rotation.y += (hr[1] - B.hips.rotation.y) * kh; B.hips.rotation.z += (hr[2] - B.hips.rotation.z) * kh;
    for (const n in T) { const bn = B[n]; if (!bn) continue; bn.rotation.x += (T[n][0] - bn.rotation.x) * k; bn.rotation.y += (T[n][1] - bn.rotation.y) * k; bn.rotation.z += (T[n][2] - bn.rotation.z) * k; }
    B.hips.position.y += (hipsY - B.hips.position.y) * (G && G.walking ? 1 : Math.min(1, dt * 8));
    A.pitch = (A.pitch || 0) + (pitchH - (A.pitch || 0)) * Math.min(1, dt * 6);
    H.rotation.set(A.pitch, A.yaw, roll, 'YXZ');
  }
  // A step cycle matched to the ground speed: one cycle is two steps, so a foot in stance moves back under the
  // body exactly as fast as the body moves forward (it stays put on the ground). Feet are placed by two-bone IK.
  gait(A, o, dt, T, sp) {
    const TAU = Math.PI * 2, run = Math.min(1, Math.max(0, (sp - 2.2) / 3.5)), g = Math.min(1, sp / 0.9), walking = sp > 0.15;
    const S = 0.5 + Math.min(1, sp / 7) * 0.9, beta = 0.62 - 0.24 * run, lift = 0.07 + 0.12 * run;
    if (walking) A.ph2 = ((A.ph2 || 0) + sp * dt / (2 * S)) % 1;
    const ph = A.ph2 || 0, half = S * beta, legs = {}, n = {}, sw = {};
    let hipsY = 0.935 - 0.06 * run;
    for (const [side, off] of [['R', 0], ['L', 0.5]]) {
      const u = (ph + off) % 1; let z, y, pitch = 0;
      if (u < beta) { z = -half + (u / beta) * 2 * half; y = 0; sw[side] = 0; }
      else { const v = (u - beta) / (1 - beta), e = v * v * (3 - 2 * v); z = half - 2 * half * e; y = lift * Math.sin(Math.PI * v); pitch = -0.55 * Math.sin(Math.PI * v) * (1 - v) + 0.35 * Math.sin(Math.PI * v) * v; sw[side] = Math.sin(Math.PI * v); }
      z *= g; y *= g; pitch *= g; n[side] = half > 0 ? z / half : 0;
      // two-bone IK in the leg's plane: hip joint 4 cm under the hips bone, thigh 0.44, shin 0.43, ankle 4 cm up
      const L1 = 0.44, L2 = 0.43, dy = (0.04 + y) - (hipsY - 0.04), dz = z, d = Math.min(L1 + L2 - 1e-3, Math.max(0.2, Math.hypot(dy, dz)));
      const phi = Math.atan2(-dz, -dy), alpha = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
      const knee = Math.PI - Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2))));
      legs['thigh' + side] = phi + alpha; legs['shin' + side] = -knee; legs['foot' + side] = -(phi + alpha - knee) + pitch;
    }
    // the pelvis: highest over the planted foot when walking, lowest when running; turns toward the forward leg, drops on the swing side
    const bob = Math.cos(4 * Math.PI * (ph - beta / 2));
    hipsY += g * (run > 0.5 ? -0.035 * bob : 0.018 * bob * (1 - run) - 0.03 * bob * run);
    const twist = -(0.1 + 0.08 * run) * n.R * g, rollZ = (-0.055 * sw.R + 0.055 * sw.L) * g * (1 - 0.5 * run);
    // arms swing against the legs, elbows bend more when running; the chest turns against the pelvis
    const k = (0.42 + 0.35 * run) * g;
    T.armR = [k * n.R, 0, -0.1 - 0.05 * run]; T.armL = [k * n.L, 0, 0.1 + 0.05 * run];
    T.foreR = [0.22 + 1.0 * run + 0.25 * Math.max(0, k * n.R), 0, 0]; T.foreL = [0.22 + 1.0 * run + 0.25 * Math.max(0, k * n.L), 0, 0];
    T.spine = [T.spine[0] * 0.6 + 0.1 * run * g, -twist * 0.4, -rollZ * 0.5]; T.chest = [T.chest[0], -twist * 0.7, -rollZ * 0.3];
    T.head = [T.head[0] - 0.09 * run * g, (T.head[1] || 0) + twist * 0.6, rollZ * 0.4]; // the head stays level and facing the way they go
    return { walking: walking && g > 0.05, hipsY, hipsRot: [0, twist, rollZ], legs };
  }
  // breathing, blinks, eyes that look around and at whoever they face, a jaw that moves when they talk (model 2 only)
  face(A, o, dt, T) {
    const B = A.B; T.chest[0] += Math.sin(A.t * 1.6) * 0.012;
    if (!A.two) return;
    A.blinkT = (A.blinkT ?? Math.random() * 3) - dt; if (A.blinkT < -0.14) A.blinkT = 1.8 + Math.random() * 4;
    const close = A.blinkT < 0 ? Math.sin(Math.PI * -A.blinkT / 0.14) : 0;
    A.sacT = (A.sacT ?? 0) - dt; if (A.sacT <= 0) { A.sacT = 0.6 + Math.random() * 2.2; A.sac = [(Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.15]; }
    let ey = A.sac[0], ex = A.sac[1];
    if (o.at) { const dx = o.at[0] - A.pos.x, dz = o.at[2] - A.pos.z; let a = Math.atan2(-dx, -dz) - A.yaw; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; ey = Math.max(-0.45, Math.min(0.45, a * 0.4)) + A.sac[0] * 0.3; ex = A.sac[1] * 0.4; }
    const ke = Math.min(1, dt * 30);
    for (const e of [B.eyeR, B.eyeL]) if (e) { e.rotation.y += (ey - e.rotation.y) * ke; e.rotation.x += (ex - e.rotation.x) * ke; }
    if (B.lid) B.lid.rotation.x = -0.08 - 0.9 * close + Math.min(0, ex) * 0.6;
    const talk = Math.max(o.talk || 0, o.pose === 'argue' ? 0.8 : o.pose === 'talk' ? 0.5 : 0);
    const open = talk > 0 ? talk * 0.16 * Math.abs(Math.sin(A.t * 9.3) * Math.sin(A.t * 2.7 + 1.1)) ** 0.6 : 0;
    if (B.jaw) B.jaw.rotation.x += (-open - B.jaw.rotation.x) * Math.min(1, dt * 25);
  }
  dispose() { this.g.scene.remove(this.root); }
}
const TMP = new THREE.Vector3();
