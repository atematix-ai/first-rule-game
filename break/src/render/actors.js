// Clone visuals: porcelain mannequins with ball joints and a glowing face slit, built in code as one
// skinned mesh per clone (1 draw call), animated procedurally from the sim state (run cycle,
// wind-up, strike, aim, stagger, tumble, float, burning, spawn-in). Model slot: enemy_<type>.
import { foot } from './contact.js';
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U_NORMALS, procBumpOn, lod } from './mats.js';
import { lod as swap } from './lite.js';
import { shadowRecv } from './shadows.js';
import { addSSS } from './sss.js';
import { attribute, uniform, vec3, vec4, float, mix, smoothstep, color, mx_worley_noise_float, mx_noise_float, oneMinus, positionWorld, step, time, sin, max, hash, screenCoordinate, normalView, positionView } from 'three/tsl';

// bone: [name, parent, offset from parent]
export const BONES = [
  ['root', -1, [0, 0, 0]], ['hips', 0, [0, 0.95, 0]], ['spine', 1, [0, 0.14, 0]], ['chest', 2, [0, 0.24, 0]], ['neck', 3, [0, 0.21, 0]], ['head', 4, [0, 0.09, 0]],
  ['armR', 3, [0.2, 0.15, 0]], ['foreR', 6, [0, -0.29, 0]], ['handR', 7, [0, -0.26, 0]],
  ['armL', 3, [-0.2, 0.15, 0]], ['foreL', 9, [0, -0.29, 0]], ['handL', 10, [0, -0.26, 0]],
  ['thighR', 1, [0.1, -0.04, 0]], ['shinR', 12, [0, -0.44, 0]], ['footR', 13, [0, -0.43, 0]],
  ['thighL', 1, [-0.1, -0.04, 0]], ['shinL', 15, [0, -0.44, 0]], ['footL', 16, [0, -0.43, 0]],
];
export const BI = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
export const bindPos = []; BONES.forEach(([, p, o], i) => { bindPos[i] = p < 0 ? o : [bindPos[p][0] + o[0], bindPos[p][1] + o[1], bindPos[p][2] + o[2]]; });

// The body modelled in Blender (tools/blender/clone.py -> assets/models/clone.glb): parts named "<bone>__<part>",
// already in bind pose. Loaded once at boot; if it fails, the clones are built from primitives as before.
let MODEL = null;
export async function loadActorModels(url = 'assets/models/clone.glb') {
  try {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const G = await new GLTFLoader().loadAsync(url); G.scene.updateMatrixWorld(true); const parts = [];
    G.scene.traverse((o) => { if (!o.isMesh) return; const [bone, name, fl] = o.name.split('__'); if (!(bone in BI)) return; parts.push({ bone, name, glow: fl === 'g' ? 1 : 0, tone: fl === 'd' ? 1 : 0, geo: o.geometry.clone().applyMatrix4(o.matrixWorld) }); });
    if (parts.length) MODEL = parts;
  } catch (e) { console.warn('clone model', e); }
  for (const k in GEO) delete GEO[k];
  return !!MODEL;
}

function buildGeometry(type) {
  const parts = [];
  let PAINT = 0; // the paint of the parts added next (0: the clone's porcelain/graphite; see PAL in material())
  const add = (geo, bone, off = [0, 0, 0], glow = 0, rot) => {
    let g = geo.index ? geo.toNonIndexed() : geo; if (rot) g.rotateX(rot[0] || 0).rotateY(rot[1] || 0).rotateZ(rot[2] || 0);
    const b = bindPos[BI[bone]]; g.translate(b[0] + off[0], b[1] + off[1], b[2] + off[2]);
    skin(g, bone, glow, 0, PAINT);
  };
  const paint = (id, fn) => { const o = PAINT; PAINT = id; fn(); PAINT = o; };
  // a part already in bind pose; optional scale round its bone's pivot (thin / heavy builds)
  const addRaw = (geo, bone, glow, sx = 1, sy = 1, sz = sx, tone = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (sx !== 1 || sy !== 1 || sz !== 1) { const b = bindPos[BI[bone]]; g.translate(-b[0], -b[1], -b[2]); g.scale(sx, sy, sz); g.translate(b[0], b[1], b[2]); }
    skin(g, bone, glow, tone);
  };
  const skin = (g, bone, glow, tone = 0, pnt = 0) => {
    const n = g.attributes.position.count;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(n * 4).fill(0).map((_, i) => (i % 4 === 0 ? BI[bone] : 0)), 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(n * 4).fill(0).map((_, i) => (i % 4 === 0 ? 1 : 0)), 4));
    g.setAttribute('glow', new THREE.Float32BufferAttribute(new Array(n).fill(glow), 1));
    g.setAttribute('tone', new THREE.Float32BufferAttribute(new Array(n).fill(tone), 1));
    g.setAttribute('paint', new THREE.Float32BufferAttribute(new Array(n).fill(pnt), 1));
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'skinIndex', 'skinWeight', 'glow', 'tone', 'paint'].includes(a)) g.deleteAttribute(a);
    parts.push(g);
  };
  const S = (r, sx = 1, sy = 1, sz = 1, seg = 14) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)).scale(sx, sy, sz);
  const C = (r, len, seg = 10) => new THREE.CapsuleGeometry(r, len, 4, seg);
  // a turned shape from a profile of [radius, height] points (bottom to top); wave: a ripple round the hem (count, depth, below y)
  const L = (pts, seg = 24, wave) => {
    const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    if (wave) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (y > wave[2]) continue; const a = Math.atan2(z, x), k = 1 + wave[1] * Math.sin(a * wave[0]) * Math.min(1, (wave[2] - y) / 0.2); P.setX(i, x * k); P.setZ(i, z * k); } g.computeVertexNormals(); }
    return g;
  };
  if (type === 'wasp') { // a flying porcelain mask with two glass wings (wings ride the arm bones and flap)
    add(S(0.2, 1, 1.15, 0.45, 18), 'chest', [0, 0.05, 0]);
    add(new THREE.BoxGeometry(0.22, 0.03, 0.05), 'chest', [0, 0.1, -0.08], 1);
    add(new THREE.ConeGeometry(0.05, 0.22, 8).rotateX(Math.PI / 2), 'chest', [0, -0.02, 0.16]);
    for (const [s, k] of [['R', 1], ['L', -1]]) add(new THREE.BoxGeometry(0.5, 0.01, 0.2), 'arm' + s, [k * 0.25, 0, 0.02], 0.25);
    const g = mergeGeometries(parts); g.setAttribute('rest', g.attributes.position.clone()); return g;
  }
  if (type === 'pylon') { // a porcelain column with one eye; threads of light leave from the eye
    add(new THREE.CylinderGeometry(0.16, 0.24, 1.2, 10), 'hips', [0, -0.35, 0]);
    add(new THREE.CylinderGeometry(0.2, 0.16, 0.5, 10), 'chest', [0, 0, 0]);
    add(S(0.17, 1, 1, 1, 18), 'head', [0, 0.05, 0]);
    add(S(0.07, 1, 1, 0.5), 'head', [0, 0.06, -0.14], 1);
    for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(0.22, 0.02, 6, 20).rotateX(Math.PI / 2), 'spine', [0, i * 0.12 - 0.05, 0], 0.6);
    const g = mergeGeometries(parts); g.setAttribute('rest', g.attributes.position.clone()); return g;
  }
  const thin = type === 'runner' || type === 'phantom' || type === 'crawler' || type === 'mirror' || type === 'mimage', big = type === 'brute' || type === 'guard' || type === 'bell' || type === 'scale';
  const armK = thin ? 1.12 : 1;
  if (MODEL) {
    for (const P of MODEL) {
      const arm = /^(arm|fore|hand)/.test(P.bone), leg = /^(thigh|shin|foot)/.test(P.bone);
      if (type === 'gunner' && (P.bone === 'handR' || (P.bone === 'foreR' && P.name !== 'ball'))) continue;
      let sx = 1, sy = 1, sz = 1;
      if (big) { if (arm || leg) sx = sz = 1.3; if (P.bone === 'chest') { sx = 1.22; sz = 1.08; } }
      if (thin) { if (arm || leg) sx = sz = 0.88; if (arm && P.name !== 'ball') sy = armK; if (P.bone === 'chest') sx = 0.94; }
      addRaw(P.geo, P.bone, P.glow, sx, sy, sz, P.tone);
    }
    if (type === 'gunner') { // the gunner's forearm IS the gun
      add(new THREE.CylinderGeometry(0.045, 0.055, 0.3, 10), 'foreR', [0, -0.16, 0]);
      add(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 8), 'foreR', [0, -0.39, 0]);
      add(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 8), 'foreR', [0, -0.5, 0], 1);
    }
  }
  if (!MODEL) {
  // torso
  add(S(0.16, 1.05, 0.62, 0.72), 'hips', [0, 0.02, 0]);
  add(C(0.1, 0.08), 'spine', [0, 0.06, 0]);
  add(S(0.2, big ? 1.25 : 1, 0.85, 0.64, 18), 'chest', [0, 0.07, 0]);
  add(C(0.045, 0.08, 8), 'neck', [0, 0.04, 0]);
  // head: egg with a glowing slit across the face (front is -z)
  add(S(0.115, 0.95, 1.2, 1.02, 18), 'head', [0, 0.1, 0]);
  add(new THREE.BoxGeometry(0.17, 0.028, 0.04), 'head', [0, 0.115, -0.1], 1);
  // limbs with ball joints
  for (const s of ['R', 'L']) {
    add(S(0.062), 'arm' + s, [0, 0, 0]);
    add(C(0.043 * (big ? 1.4 : 1), 0.2 * armK), 'arm' + s, [0, -0.15 * armK, 0]);
    add(S(0.045), 'fore' + s, [0, 0, 0]);
    if (!(type === 'gunner' && s === 'R')) {
      add(C(0.037 * (big ? 1.4 : 1), 0.18 * armK), 'fore' + s, [0, -0.13 * armK, 0]);
      add(S(0.045, 0.8, 1.5, 0.55), 'hand' + s, [0, -0.05, 0]);
    } else {
      // the gunner's forearm IS the gun
      add(new THREE.CylinderGeometry(0.045, 0.055, 0.3, 10), 'foreR', [0, -0.16, 0]);
      add(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 8), 'foreR', [0, -0.39, 0]);
      add(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 8), 'foreR', [0, -0.5, 0], 1);
    }
    add(S(0.07), 'thigh' + s, [0, 0, 0]);
    add(C(0.066 * (big ? 1.3 : 1), 0.3), 'thigh' + s, [0, -0.22, 0]);
    add(S(0.055), 'shin' + s, [0, 0, 0]);
    add(C(0.05 * (big ? 1.3 : 1), 0.32), 'shin' + s, [0, -0.22, 0]);
    add(S(0.06, 0.85, 0.6, 1.9), 'foot' + s, [0, -0.03, -0.06]);
  }
  }
  if (big) { // shoulder plates + glowing heart on the back (weak point)
    paint({ guard: 2, scale: 3, bell: 5 }[type] || 0, () => { add(S(0.13, 1.2, 0.6, 1.1), 'armR', [0.03, 0.06, 0]); add(S(0.13, 1.2, 0.6, 1.1), 'armL', [-0.03, 0.06, 0]); });
    add(S(0.075, 1, 1, 0.5), 'chest', [0, 0.06, 0.12], 1);
  }
  if (type === 'caller') { // a porcelain robe and a hand bell
    add(new THREE.ConeGeometry(0.3, 0.9, 14), 'hips', [0, -0.35, 0]);
    add(new THREE.CylinderGeometry(0.02, 0.09, 0.12, 10), 'handR', [0, -0.12, 0], 0.8);
    add(S(0.03), 'handR', [0, -0.03, 0]);
    add(new THREE.TorusGeometry(0.12, 0.02, 6, 16).rotateX(Math.PI / 2), 'head', [0, 0.25, 0], 1);
  }
  if (type === 'phantom') { // long fingers, a hood, a face that is only the slit
    add(S(0.14, 1.05, 1.1, 1.2, 16), 'head', [0, 0.14, 0.03]);
    for (const s of ['R', 'L']) add(new THREE.ConeGeometry(0.025, 0.3, 6).rotateX(Math.PI), 'hand' + s, [0, -0.18, 0], 0.5);
  }
  if (type === 'crawler') { // spikes along the back, claws
    for (let i = 0; i < 4; i++) add(new THREE.ConeGeometry(0.035, 0.14, 6).rotateX(-0.6), 'spine', [0, 0.05 + i * 0.08, 0.12], 0.3);
    for (const s of ['R', 'L']) add(new THREE.ConeGeometry(0.03, 0.15, 6).rotateX(Math.PI), 'hand' + s, [0, -0.08, -0.03], 0.6);
  }
  if (type === 'twin') { // the twin wears your outline: a hood and a gun hand
    add(new THREE.BoxGeometry(0.07, 0.09, 0.32), 'handR', [0, -0.05, -0.1]);
    add(S(0.13, 1.05, 1.05, 1.1, 16), 'head', [0, 0.13, 0.03]);
  }
  if (type === 'bell') { // the Bell: a crimson singer's gown to the floor, for a head a bronze bell with no face — only a glowing mouth
    paint(5, () => {
      add(L([[0.47, -0.95], [0.45, -0.82], [0.39, -0.58], [0.3, -0.32], [0.22, -0.08], [0.17, 0.06], [0.15, 0.13]], 28, [9, 0.07, -0.75]), 'hips', [0, 0, 0]);
      for (const s of ['R', 'L']) add(L([[0.12, -0.36], [0.1, -0.28], [0.065, -0.12], [0.05, 0.0]], 14), 'fore' + s, [0, 0, 0]);
      add(L([[0.2, -0.05], [0.21, 0.02], [0.17, 0.12], [0.1, 0.16]], 18), 'chest', [0, 0.12, 0]); // a stole over the shoulders
    });
    paint(1, () => {
      add(L([[0.215, -0.005], [0.25, 0.0], [0.245, 0.025], [0.205, 0.065], [0.165, 0.12], [0.14, 0.18], [0.13, 0.24], [0.122, 0.28], [0.1, 0.31], [0.055, 0.325], [0.0, 0.33]], 28), 'head', [0, -0.02, 0]);
      for (const y of [0.05, 0.2]) add(new THREE.TorusGeometry(y > 0.1 ? 0.137 : 0.2, 0.008, 6, 28).rotateX(Math.PI / 2), 'head', [0, y - 0.02, 0]);
      add(new THREE.TorusGeometry(0.045, 0.012, 6, 14), 'head', [0, 0.33, 0]); // the crown loop
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; add(L([[0.035, -0.03], [0.04, -0.02], [0.03, 0.01], [0.0, 0.025]], 10), 'hips', [Math.sin(a) * 0.44, -0.86, Math.cos(a) * 0.44]); } // small bells on the hem
    });
    add(new THREE.TorusGeometry(0.22, 0.018, 6, 28).rotateX(Math.PI / 2), 'head', [0, -0.012, 0], 1);
    add(S(0.05), 'head', [0, -0.05, 0], 1);
    add(S(0.075, 1, 1, 0.5), 'chest', [0, 0.06, 0.13], 1);
  }
  if (type === 'mirror' || type === 'mimage') { // the Mirror: a black-glass gown hung with mirror shards, an oval mirror for a face, a crown of glass
    paint(8, () => add(L([[0.38, -0.97], [0.34, -0.7], [0.26, -0.4], [0.17, -0.1], [0.14, 0.08]], 20), 'hips', [0, 0, 0]));
    paint(4, () => {
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, l = 0.35 + ((i * 7) % 5) * 0.07; add(new THREE.BoxGeometry(0.06, l, 0.01).rotateZ(((i * 3) % 5 - 2) * 0.06).rotateX(-0.2).rotateY(a), 'hips', [Math.sin(a) * 0.29, -0.3 - l / 2, Math.cos(a) * 0.29]); }
      add(S(0.13, 0.8, 1.15, 0.3, 18), 'head', [0, 0.14, -0.03]);
      for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.3; add(new THREE.ConeGeometry(0.022, 0.14 + ((i + 1) % 3) * 0.07, 4), 'head', [Math.sin(a) * 0.13, 0.34 + Math.cos(a) * 0.03 - Math.abs(a) * 0.04, 0.02]); }
      for (const s of [1, -1]) add(new THREE.BoxGeometry(0.03, 0.22, 0.01).rotateZ(s * 0.5), 'chest', [s * 0.16, 0.18, -0.05]); // shards rising off the shoulders
    });
    add(new THREE.TorusGeometry(0.1, 0.008, 6, 24).scale(0.82, 1.15, 1), 'head', [0, 0.14, -0.075], 1); // the rim of the face
    add(S(0.06, 1, 1, 0.5), 'chest', [0, 0.06, 0.13], 1);
  }
  if (type === 'scale') { // the Scale: a navy harbour master's coat with brass, a brass yoke across the shoulders with a pan on chains at each end, a crane hook for a right hand
    paint(7, () => {
      add(L([[0.34, -0.55], [0.31, -0.35], [0.25, -0.1], [0.21, 0.05], [0.2, 0.12]], 22), 'hips', [0, 0, 0]);
      add(new THREE.CylinderGeometry(0.15, 0.14, 0.07, 18), 'head', [0, 0.19, 0]); add(S(0.15, 1.1, 0.35, 1.2, 18), 'head', [0, 0.23, 0.01]);
    });
    paint(3, () => {
      add(new THREE.CylinderGeometry(0.152, 0.152, 0.02, 18), 'head', [0, 0.165, 0]);
      add(new THREE.CylinderGeometry(0.14, 0.14, 0.012, 18, 1, false, Math.PI * 0.6, Math.PI * 0.8).scale(1, 1, 1.25), 'head', [0, 0.155, -0.04]); // the cap's peak
      for (let i = 0; i < 4; i++) add(S(0.014), 'chest', [0, 0.14 - i * 0.07, -0.14 + i * 0.004]);
      add(new THREE.BoxGeometry(1.0, 0.045, 0.06), 'chest', [0, 0.22, 0.02]);
      for (const x of [-0.5, 0.5]) { add(S(0.04), 'chest', [x, 0.22, 0.02]); add(L([[0.0, -0.19], [0.1, -0.18], [0.14, -0.15], [0.15, -0.13]], 22), 'chest', [x, 0, 0.02]); }
      add(new THREE.TorusGeometry(0.07, 0.022, 6, 12, Math.PI * 1.4), 'handR', [0, -0.1, 0]);
      add(S(0.042), 'chest', [0, 0.235, 0.02]); // the pivot
    });
    paint(6, () => { for (const x of [-0.5, 0.5]) for (const dx of [-0.1, 0, 0.1]) add(new THREE.CylinderGeometry(0.004, 0.004, 0.37, 4).rotateZ(-dx * 0.95), 'chest', [x + dx / 2, 0.03, 0.02]); });
    add(new THREE.TorusGeometry(0.15, 0.01, 6, 22).rotateX(Math.PI / 2), 'chest', [-0.5, -0.13, 0.02], 1); add(new THREE.TorusGeometry(0.15, 0.01, 6, 22).rotateX(Math.PI / 2), 'chest', [0.5, -0.13, 0.02], 1);
    add(S(0.06, 1, 1, 0.5), 'chest', [0, 0.06, 0.13], 1);
  }
  if (type === 'guard') { // the Guard: a red fire warden's helmet with a brass comb, a charcoal coat with glowing bands, red air tanks, a burning heart on his back (hit it: x2.2)
    paint(2, () => {
      add(S(0.14, 1.05, 0.75, 1.12, 20).translate(0, 0, 0), 'head', [0, 0.19, 0.01]);
      add(L([[0.29, -0.01], [0.27, 0.0], [0.17, 0.02]], 28).scale(1, 1, 1.18), 'head', [0, 0.15, 0.06]); // the brim, long at the back
      for (const x of [-0.1, 0.1]) add(new THREE.CylinderGeometry(0.058, 0.058, 0.34, 14), 'chest', [x, 0.06, 0.17]);
    });
    paint(3, () => {
      add(new THREE.BoxGeometry(0.035, 0.075, 0.3), 'head', [0, 0.28, 0.01]);
      add(new THREE.BoxGeometry(0.08, 0.1, 0.012), 'head', [0, 0.24, -0.145]); // the badge on the front
      for (const x of [-0.1, 0.1]) { add(S(0.058, 1, 0.5, 1), 'chest', [x, 0.23, 0.17]); add(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 8), 'chest', [x, 0.27, 0.17]); }
    });
    paint(6, () => {
      add(L([[0.35, -0.68], [0.32, -0.4], [0.25, -0.08], [0.21, 0.08], [0.2, 0.14]], 22), 'hips', [0, 0, 0]);
      for (const s of ['R', 'L']) add(L([[0.085, -0.3], [0.08, -0.2], [0.06, -0.02]], 12), 'fore' + s, [0, 0, 0]); // gauntlets
    });
    for (const y of [-0.6, -0.46]) add(new THREE.TorusGeometry(0.33 + (y + 0.6) * -0.12, 0.012, 4, 26).rotateX(Math.PI / 2), 'hips', [0, y, 0], 0.7);
    add(S(0.085, 1, 1, 0.6), 'chest', [0, 0.1, 0.21], 1);
    add(new THREE.BoxGeometry(0.06, 0.012, 0.01), 'head', [0, 0.24, -0.152], 1);
  }
  const g = mergeGeometries(parts);
  g.setAttribute('rest', g.attributes.position.clone());
  return g;
}

const GEO = {}, MAT = {};
function material(def) {
  const glowC = new THREE.Color(def.glow || '#ff3b2f');
  const m = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.24, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 });
  const U = uniform(new THREE.Vector4()).onObjectUpdate(({ object }) => object.userData.u);
  const U2 = uniform(new THREE.Vector4()).onObjectUpdate(({ object }) => object.userData.u2); // x shell (chrome), y cloak
  const EL = [[0, 0, 0], [0.75, 0.85, 0.95], [0.1, 0.75, 1], [1, 0.32, 0.04], [0.55, 0.12, 1]]; // an elite's own light (z of u2: which kind)
  let glowN = color(glowC); EL.forEach((q, i) => { if (i) glowN = mix(glowN, vec3(...q), step(U2.z.sub(i).abs(), 0.5)); }); const elite = step(0.5, U2.z);
  const rest = attribute('rest', 'vec3'), glow = attribute('glow', 'float'), tone = attribute('tone', 'float');
  const cr = mx_worley_noise_float(rest.mul(7.5));
  const crack = oneMinus(smoothstep(0.0, 0.05, cr.sub(0.08).abs()));
  const dmg = U.w; // 0..1 damage: cracks open and glow
  const n = mx_noise_float(rest.mul(5)).mul(0.5).add(0.5);
  // porcelain shells over a dark graphite body (joints, neck, waist, gloves, face glass)
  m.colorNode = mix(mix(vec3(0.82, 0.8, 0.76), vec3(0.95, 0.94, 0.9), n).mul(oneMinus(crack.mul(dmg.mul(0.8).add(0.15)))), vec3(0.05, 0.055, 0.065), tone);
  // paints for the bosses' costumes: colour, metalness, roughness, clearcoat
  const PAL = [
    [0.62, 0.38, 0.17, 1, 0.3, 0.2], // 1 bronze
    [0.5, 0.035, 0.025, 0.15, 0.25, 1], // 2 red lacquer
    [0.86, 0.62, 0.26, 1, 0.2, 0.3], // 3 brass
    [0.96, 0.97, 1.0, 1, 0.03, 0], // 4 mirror
    [0.3, 0.02, 0.055, 0, 0.8, 0], // 5 crimson velvet
    [0.045, 0.045, 0.05, 0, 0.7, 0], // 6 charcoal cloth
    [0.035, 0.06, 0.14, 0, 0.75, 0], // 7 navy wool
    [0.012, 0.012, 0.018, 0.6, 0.05, 1], // 8 black glass
  ];
  const pnt = attribute('paint', 'float');
  let pc = vec3(0, 0, 0), pm = float(0), pr = float(0), pcc = float(0);
  PAL.forEach((q, i) => { const k = step(pnt.sub(i + 1).abs(), 0.5); pc = pc.add(vec3(q[0], q[1], q[2]).mul(k)); pm = pm.add(k.mul(q[3])); pr = pr.add(k.mul(q[4])); pcc = pcc.add(k.mul(q[5])); });
  const has = step(0.5, pnt), weave = n.mul(0.35).add(0.82);
  m.colorNode = mix(m.colorNode, pc.mul(mix(weave, float(1), pm)).mul(oneMinus(crack.mul(dmg).mul(0.5))), has);
  m.clearcoatNode = mix(float(1), pcc, has);
  // upgrade 9: the costumes' velvet, cloth and wool take light in a little (the porcelain shells stay hard)
  const softK = [5, 6, 7].reduce((t, i) => t.add(step(pnt.sub(i).abs(), 0.5)), float(0)).mul(has);
  addSSS(m, { w: softK, wrap: 0.4, thin: 0.08 });
  const pulse = sin(time.mul(6)).mul(0.25).add(1);
  const burnC = vec3(1.0, 0.35, 0.05);
  m.emissiveNode = glowN.mul(glow.mul(6).mul(pulse))
    .add(glowN.mul(crack.mul(dmg.mul(3).add(elite.mul(1.1)))))
    .add(vec3(1, 0.9, 0.85).mul(U.x.mul(0.9)))
    .add(burnC.mul(U.y.mul(crack.mul(0.8).add(0.15)).mul(1.4)));
  // spawn-in: dissolve upward with a glowing edge
  const edge = positionWorld.y.sub(U.z);
  m.opacityNode = step(edge, 0);
  m.emissiveNode = m.emissiveNode.add(color(glowC).mul(smoothstep(-0.12, 0, edge).mul(8)));
  // chrome: the mirror district's shells (and the twin, always)
  const chrome = def.id === 'twin' ? float(1).sub(dmg.mul(0.6)) : U2.x;
  m.colorNode = mix(m.colorNode, vec3(0.92, 0.95, 1.0), chrome);
  m.metalnessNode = mix(mix(tone.mul(0.55), pm, has), float(1), chrome); m.roughnessNode = mix(mix(mix(float(0.24), float(0.32), tone), pr, has), float(0.03), chrome);
  // cloak: a screen-door fade with a cold rim (the phantom)
  const rim = oneMinus(normalView.dot(positionView.normalize().negate()).abs()).pow(3);
  m.opacityNode = m.opacityNode.mul(step(hash(screenCoordinate.xy), oneMinus(U2.y.mul(0.93))));
  m.emissiveNode = m.emissiveNode.add(vec3(0.6, 0.85, 1).mul(rim.mul(U2.y).mul(2.5))).add(vec3(0.7, 0.85, 1).mul(rim.mul(U2.x).mul(1.2))).add(glowN.mul(rim.mul(elite).mul(1.1)));
  // upgrade 2 (normal detail): the hairline cracks are grooves, the glaze has a faint orange peel, the graphite a fine grain
  const groove = oneMinus(smoothstep(0.0, 0.035, cr.sub(0.08).abs())).mul(lod(60));
  const peel = mx_noise_float(rest.mul(90)).mul(0.5).add(0.5).mul(lod(90));
  m.normalNode = mix(normalView, procBumpOn(peel.mul(mix(float(0.0004), float(0.001), tone)).sub(groove.mul(oneMinus(tone)).mul(0.005)), float(1), normalView), U_NORMALS);
  m.alphaTest = 0.5;
  m.userData.fast = { shine: 0.35, color: mix(mix(mix(vec3(0.88, 0.86, 0.82).mul(oneMinus(dmg.mul(0.35))), vec3(0.05, 0.055, 0.065), tone), pc, has), vec3(0.6, 0.66, 0.74), chrome),
    emissive: glowN.mul(glow.mul(6)).add(glowN.mul(dmg.mul(0.25).add(elite.mul(0.3)))).add(vec3(1, 0.9, 0.85).mul(U.x.mul(0.9))).add(burnC.mul(U.y.mul(0.4))).add(color(glowC).mul(smoothstep(-0.12, 0, edge).mul(8))).add(vec3(0.6, 0.85, 1).mul(U2.y.mul(0.3))) };
  return m;
}

const TMP = new THREE.Vector3();
export class Actors {
  constructor(gfx, sim) { this.g = gfx; this.sim = sim; this.map = new Map(); this.root = new THREE.Group(); gfx.scene.add(this.root); }
  make(e) {
    const t = e.type;
    if (!GEO[t]) GEO[t] = buildGeometry(t);
    if (!MAT[t]) MAT[t] = material(e.def);
    const bones = BONES.map(([name, , o]) => { const b = new THREE.Bone(); b.name = name; b.position.set(...o); return b; });
    BONES.forEach(([, p], i) => { if (p >= 0) bones[p].add(bones[i]); });
    const mesh = new THREE.SkinnedMesh(GEO[t], MAT[t]);
    mesh.add(bones[0]); mesh.bind(new THREE.Skeleton(bones));
    mesh.castShadow = true; shadowRecv(mesh); if (!GEO[t].boundingSphere) GEO[t].computeBoundingSphere(); mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), Math.max(3, GEO[t].boundingSphere.radius * 2)); // out of view = not drawn
    mesh.userData.u = new THREE.Vector4(0, 0, -100, 0); mesh.userData.u2 = new THREE.Vector4(0, 0, 0, 0);
    const holder = new THREE.Group(); holder.add(mesh); holder.scale.setScalar(e.scale);
    this.root.add(holder);
    const A = { e, holder, mesh, bones: Object.fromEntries(bones.map((b) => [b.name, b])), phase: Math.random() * 6, yaw: e.yaw, jolt: [0, 0], strike: 0, shoot: 0, pos: new THREE.Vector3(...e.body.p), tumble: 0, roll: 0 };
    this.map.set(e.id, A);
    return A;
  }
  onEvent(ev) {
    const A = this.map.get(ev.e); if (!A) return;
    if (ev.t === 'hit' && ev.p) { const d = TMP.set(A.e.body.p[0] - ev.p[0], 0, A.e.body.p[2] - ev.p[2]).normalize(); const k = Math.min(1, 0.25 + (ev.dmg || 10) / 60); A.jolt[0] += d.x * k; A.jolt[1] += d.z * k; }
    if (ev.t === 'eshot') A.shoot = 1;
    if (ev.t === 'windup') A.windKind = ev.kind || 'melee';
  }
  // world position of a bone (for muzzle flashes, shards, fire)
  bonePos(id, name, out = new THREE.Vector3()) { const A = this.map.get(id); if (!A) return null; return A.bones[name].getWorldPosition(out); }
  update(dt, alpha, camPos) {
    const sim = this.sim;
    for (const e of sim.enemies) {
      let A = this.map.get(e.id);
      if (e.def.noModel || e.def.human) continue;
      if (!A) { if (!e.alive) continue; A = this.make(e); }
      if (!e.alive) { if (A.holder.visible) { A.holder.visible = false; } continue; }
      this.animate(A, e, dt, alpha, camPos); if (!e.boss && camPos) swap(A.mesh, camPos.distanceTo(A.holder.position), [9, 15, 22][this.g.q?.detail ?? 2], 0.022);
    }
    // remove actors for enemies that left the list
    if (this.map.size > sim.enemies.length) { const ids = new Set(sim.enemies.map((e) => e.id)); for (const [id, A] of this.map) if (!ids.has(id)) { this.root.remove(A.holder); this.map.delete(id); } }
  }
  animate(A, e, dt, alpha, camPos) {
    const B = A.bones, b = e.body, H = A.holder;
    const pp = e._pp || b.p;
    H.position.set(pp[0] + (b.p[0] - pp[0]) * alpha, pp[1] + (b.p[1] - pp[1]) * alpha, pp[2] + (b.p[2] - pp[2]) * alpha);
    if (camPos && H.position.distanceToSquared(camPos) < 1600) foot(H.position, e.boss ? 1 : 0.42);
    // smooth yaw
    let dy = e.yaw - A.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; A.yaw += dy * Math.min(1, dt * 14);
    const sp = Math.hypot(b.v[0], b.v[2]);
    const air = e.state === 'air', flt = e.st.float > 0, burning = e.st.burn > 0;
    // tumble when knocked into the air / floating
    A.tumble = air || flt ? (e.airRot || 0) : A.tumble * Math.max(0, 1 - dt * 10);
    H.rotation.set(A.tumble * 0.9, A.yaw, Math.sin(A.tumble * 0.7) * 0.4 * (air || flt ? 1 : 0), 'YXZ');
    // uniforms: flash, burn glow, dissolve height, damage
    const u = A.mesh.userData.u;
    u.x = e.flash > 0 ? 1 : u.x * Math.max(0, 1 - dt * 20);
    u.y += ((burning ? 1 : e.st.heat * 0.6) - u.y) * Math.min(1, dt * 6);
    u.z = e.spawnT > 0 ? H.position.y - 0.1 + (1 - e.spawnT / 0.75) * 2.2 * e.scale : 1e4;
    u.w = 1 - Math.max(0, e.hp) / e.maxHp;
    const u2 = A.mesh.userData.u2; u2.z = e.elite ? ['iron', 'swift', 'ember', 'leech'].indexOf(e.elite) + 1 : 0; u2.x += ((e.shell ? 1 : 0) - u2.x) * Math.min(1, dt * 10); u2.y += ((e.cloak ? 1 : 0) - u2.y) * Math.min(1, dt * 6);
    // locomotion phase
    const stride = e.def.id === 'brute' ? 2.4 : 1.7;
    A.phase += sp * dt / stride * Math.PI;
    const run = Math.min(1, sp / 6), walk = Math.min(1, sp / 2);
    const ph = A.phase, s = Math.sin(ph), c = Math.cos(ph);
    // target pose (radians), starting from idle breathing
    const breathe = Math.sin(performance.now() * 0.002 + e.id) * 0.03;
    const T = {};
    const set = (n, x = 0, y = 0, z = 0) => (T[n] = [x, y, z]);
    const lean = e.def.id === 'runner' ? 0.35 : e.def.id === 'brute' ? 0.2 : 0.08;
    set('spine', lean * (0.4 + run * 0.6) + breathe, s * 0.12 * run, 0);
    set('chest', 0.05 * run + breathe, -s * 0.18 * run, 0);
    set('neck', -lean * 0.6, 0, 0); set('head', -0.1 * run, 0, 0);
    set('armR', -s * 0.9 * walk, 0, -0.12); set('armL', s * 0.9 * walk, 0, 0.12);
    set('foreR', 0.4 + 0.6 * run + Math.max(0, -s) * 0.4, 0, 0); set('foreL', 0.4 + 0.6 * run + Math.max(0, s) * 0.4, 0, 0);
    set('thighR', s * 0.85 * walk, 0, 0); set('thighL', -s * 0.85 * walk, 0, 0);
    set('shinR', -Math.max(0, c) * 1.3 * walk - 0.1, 0, 0); set('shinL', -Math.max(0, -c) * 1.3 * walk - 0.1, 0, 0);
    set('footR', 0.2 * walk * c, 0, 0); set('footL', -0.2 * walk * c, 0, 0);
    let hipsY = Math.abs(s) * 0.06 * run - 0.04 * run;
    // ---- overlays
    if (e.def.id === 'gunner' && e.aware) { // gun arm aims at the target
      const T0 = this.sim.player(e.target); let pitch = 0;
      if (T0) { const dx = T0.body.p[0] - b.p[0], dz = T0.body.p[2] - b.p[2], dyy = T0.body.p[1] + 1.1 - (b.p[1] + 1.45); pitch = Math.atan2(dyy, Math.hypot(dx, dz)); }
      set('armR', Math.PI / 2 + pitch + A.shoot * 0.35, 0, 0); set('foreR', 0, 0, 0);
      set('armL', 1.0, 0, 0.5); set('foreL', 1.4, 0, 0); T.chest[1] -= 0.35; T.neck[1] = 0.2;
    }
    if (e.tele > 0 && e.anim === 'windup' || e.slamTele > 0 || e.chargeTele > 0) { // wind-up: pull back
      set('armR', -1.1, 0, -0.3); set('armL', -1.1, 0, 0.3); set('foreR', 1.6, 0, 0); set('foreL', 1.6, 0, 0);
      T.spine[0] -= 0.25; T.chest[1] = 0.4; if (e.slamTele > 0) { set('armR', 2.8, 0, -0.2); set('armL', 2.8, 0, 0.2); T.spine[0] = -0.3; }
    }
    if (e.anim === 'strike' && e.atkT > e.def.rate * 0.7) { set('armR', 1.7, 0, -0.1); set('foreR', 0.1, 0, 0); T.spine[0] += 0.35; T.chest[1] = -0.5; }
    if (e.charging > 0) { T.spine[0] = 0.6; set('armR', -0.4, 0, -0.6); set('armL', -0.4, 0, 0.6); }
    if (e.stagger > 0) { T.spine[0] = -0.4; T.head[0] = -0.5; set('armR', 0.6, 0, -0.9); set('armL', 0.6, 0, 0.9); }
    if (air || flt) { // limp tumble / spread when floating
      const w = Math.sin(performance.now() * 0.01 + e.id);
      set('armR', 0.5 + w * 0.6, 0, -1.2 - (flt ? 0.3 : 0)); set('armL', 0.5 - w * 0.6, 0, 1.2 + (flt ? 0.3 : 0));
      set('thighR', 0.4 + w * 0.4, 0, -0.2); set('thighL', 0.3 - w * 0.4, 0, 0.2); set('shinR', -0.9, 0, 0); set('shinL', -0.6, 0, 0); hipsY = 0;
    } else if (!b.onGround) { set('thighR', 1.1, 0, 0); set('thighL', 0.6, 0, 0); set('shinR', -1.6, 0, 0); set('shinL', -1.2, 0, 0); set('armR', -0.6, 0, -0.5); set('armL', -0.6, 0, 0.5); }
    if (burning || e.st.panic > 0.2 && e.def.id !== 'brute') { // flailing
      const w = performance.now() * 0.02 + e.id;
      set('armR', 2.4 + Math.sin(w) * 0.6, 0, -0.4); set('armL', 2.4 + Math.cos(w) * 0.6, 0, 0.4); set('foreR', 1.2, 0, 0); set('foreL', 1.2, 0, 0); T.head[0] = -0.4;
    }
    if (e.spawnT > 0) { const k = e.spawnT / 0.75; T.spine[0] = 0.9 * k; T.head[0] = 0.6 * k; set('armR', 0, 0, -0.6 * k); set('armL', 0, 0, 0.6 * k); }
    const id = e.def.id;
    if (id === 'wasp') { const f = Math.sin(performance.now() * 0.06 + e.id) * 0.7; set('armR', 0, 0, f); set('armL', 0, 0, -f); T.spine[0] = 0.2 + run * 0.4; hipsY = 0; }
    if (id === 'pylon') { for (const n in T) T[n] = [0, 0, 0]; T.spine = [0, performance.now() * 0.002, 0]; hipsY = 0; }
    if (id === 'crawler' && !air && !flt) { // on all fours
      T.spine[0] = 1.25; T.chest[0] = 0.2; T.neck[0] = -1.1; T.head[0] = -0.3;
      set('armR', 1.5 - s * 0.7 * walk, 0, -0.1); set('armL', 1.5 + s * 0.7 * walk, 0, 0.1); set('foreR', 0.2, 0, 0); set('foreL', 0.2, 0, 0);
      set('thighR', 0.9 + s * 0.6 * walk, 0, 0); set('thighL', 0.9 - s * 0.6 * walk, 0, 0); set('shinR', -1.5, 0, 0); set('shinL', -1.5, 0, 0); hipsY = -0.45;
      if (e.crouchT > 0) { hipsY = -0.6; T.spine[0] = 1.45; }
    }
    if (id === 'caller' && e.ring > 0) { const w = Math.sin(performance.now() * 0.03); set('armR', 2.6 + w * 0.4, 0, -0.2); set('foreR', 0.3, 0, 0); T.head[0] = -0.3; }
    if (id === 'twin' && e.aware) { set('armR', Math.PI / 2 + A.shoot * 0.3, 0, 0); set('foreR', 0, 0, 0); set('armL', 1.2, 0, 0.6); set('foreL', 1.2, 0, 0); }
    // hit jolt (decays fast) bends the torso away from the hit
    const jl = A.jolt; jl[0] *= Math.max(0, 1 - dt * 9); jl[1] *= Math.max(0, 1 - dt * 9);
    const cy = Math.cos(A.yaw), sy = Math.sin(A.yaw); const lx = jl[0] * cy - jl[1] * sy, lz = jl[0] * sy + jl[1] * cy;
    T.spine[0] -= lz * 0.9; T.spine[2] = (T.spine[2] || 0) - lx * 0.9; T.head[0] -= lz * 0.5;
    A.shoot = Math.max(0, A.shoot - dt * 6);
    // apply with smoothing
    const k = Math.min(1, dt * (air ? 8 : 16));
    for (const n in T) { const bn = B[n]; bn.rotation.x += (T[n][0] - bn.rotation.x) * k; bn.rotation.y += (T[n][1] - bn.rotation.y) * k; bn.rotation.z += (T[n][2] - bn.rotation.z) * k; }
    B.hips.position.y += (0.95 + hipsY - B.hips.position.y) * Math.min(1, dt * 12);
  }
}

// one body on its own, not driven by the match: the fallen rulers and the crowd of the acted scenes
export function figure(def, scale = 1) {
  const t = def.id; GEO[t] ||= buildGeometry(t); MAT[t] ||= material(def);
  const bones = BONES.map(([name, , o]) => { const b = new THREE.Bone(); b.name = name; b.position.set(...o); return b; }); BONES.forEach(([, p], i) => { if (p >= 0) bones[p].add(bones[i]); });
  const mesh = new THREE.SkinnedMesh(GEO[t], MAT[t]); mesh.add(bones[0]); mesh.bind(new THREE.Skeleton(bones)); mesh.castShadow = true; mesh.frustumCulled = false; mesh.userData.u = new THREE.Vector4(0, 0, 1e4, 0); mesh.userData.u2 = new THREE.Vector4(0, 0, 0, 0);
  const holder = new THREE.Group(); holder.add(mesh); holder.scale.setScalar(scale); return { holder, mesh, bones: Object.fromEntries(bones.map((b) => [b.name, b])), p: [0, 0, 0] };
}
