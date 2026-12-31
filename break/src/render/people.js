// People: the four friends and Abu Yassin, modelled in Blender (tools/blender/human.py -> assets/models/human.glb)
// on the clones' rig. Used for the allies in co-op and for the people living in the base.
// Animation: a target pose per frame (walk/run cycle locked to the ground speed so the feet don't slide,
// plus sit, talk, argue, work, cook, lean, stand, down) blended smoothly into the bones.
import { foot } from './contact.js';
import * as THREE from 'three/webgpu';
import { normalWorld, attribute, vec3, vec4, float, mix, mx_noise_float, normalView, positionView, oneMinus, smoothstep, positionLocal, texture, normalMap, uv, select } from 'three/tsl';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { gunModel } from './view.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BONES, BI, bindPos } from './actors.js';
import { defineUp, upOn } from './upgrades.js';
import { liveMove, liveTrunk } from './livemove.js';
import { U_NORMALS, procBumpOn, lod } from './mats.js';
import { lod as swap } from './lite.js';
import { addSSS, U_SSS, SKIN, edgeThin } from './sss.js';
import { atlas, texOf } from './baked.js';

// colour, roughness, metalness, sheen (cloth) per slot; the jacket and accent follow the person
const BASE = { kit: ['#3a4046', 0.62, 0.15, 0], kit2: ['#22262a', 0.7, 0, 0], strap: ['#1a1b1c', 0.9, 0, 0.3], pouch: ['#33372f', 0.92, 0, 0.5], visor: ['#0c1014', 0.08, 0.3, 0], chip: ['#ff5040', 0.3, 0, 0], white: ['#c8ccc8', 0.8, 0, 0.4], sclera: ['#e4ddd2', 0.12, 0, 0], iris: ['#4a2e1a', 0.08, 0, 0], mouth: ['#2a1210', 0.6, 0, 0], lash: ['#0e0a08', 0.7, 0, 0], seam: ['#000000', 0.8, 0, 0.3], skin: ['#b98a6a', 0.55, 0, 0], hair: ['#1c1410', 0.7, 0, 0.3], eye: ['#141010', 0.15, 0, 0], lip: ['#8a5048', 0.5, 0, 0], shirt: ['#d8d2c4', 0.85, 0, 0.6], pants: ['#2c3038', 0.85, 0, 0.6],
  shoes: ['#3a2a1e', 0.55, 0, 0], sole: ['#1a1716', 0.8, 0, 0], metal: ['#a0a4a8', 0.3, 1, 0], bag: ['#5a3e28', 0.6, 0, 0.2], scarf: ['#c8c0b0', 0.9, 0, 0.8], apron: ['#e6e2d8', 0.9, 0, 0.7], lens: ['#c8d8e0', 0.1, 0.6, 0] };
export const LOOK = {
  adam: { model: 'yassin', bare: 'pack', iris: '#3a2414', skin: '#b48a6a', jacket: ['#c8ccc4', 0.8, 0, 0.5], accent: '#7affe0', hair: '#1c120e', pants: '#34424e', shoes: '#2a2a2c', scale: 0.98 },
  layla: { iris: '#3a2414', skin: '#c09272', jacket: ['#4a5a36', 0.8, 0, 0.6], accent: '#7fe07a', hair: '#2a1812', pants: '#3a3a3e', shoes: '#5a3a22' },
  salim: { skin: '#9a6a4a', jacket: ['#c8701e', 0.75, 0, 0.5], accent: '#ffb02e', hair: '#141010', pants: '#2c3a54', shoes: '#3a2a1e', scale: 1.06, build: 1.12 },
  nour: { iris: '#5a5a2e', skin: '#c89a7a', jacket: ['#3a5a6a', 0.8, 0, 0.5], accent: '#7fd8ff', hair: '#3a2416', pants: '#3a5a6a', pants4: '#2c3440', scarf: '#d8d0b8', scale: 0.97 },
  yassin: { skin: '#a87a58', jacket: ['#7a2a36', 0.85, 0, 0.7], accent: '#ff6a8a', hair: '#181210', pants: '#2a2a30', shoes: '#d8d4cc', scale: 0.95, build: 0.92 },
  // the Guardians: ordinary people under the helmet, in the colours of the Rule Engine
  guardA: { model: 'salim', skin: '#a87c5c', jacket: ['#2e343a', 0.8, 0, 0.5], accent: '#ff3b2f', hair: '#181210', pants: '#262b30', shoes: '#17181a', wear: 'guard' },
  guardB: { model: 'yassin', skin: '#c49a7c', jacket: ['#343a34', 0.8, 0, 0.5], accent: '#ff3b2f', hair: '#3a2818', pants: '#2b302a', shoes: '#17181a', wear: 'guard', scale: 0.98 },
  guardC: { model: 'layla', skin: '#8a5e42', jacket: ['#30343c', 0.8, 0, 0.5], accent: '#ff3b2f', hair: '#120e0c', pants: '#282c34', shoes: '#17181a', wear: 'guard', scale: 0.98 },
  warden: { model: 'salim', skin: '#b08a6c', jacket: ['#3c3630', 0.85, 0, 0.4], accent: '#ffb02e', hair: '#1c1612', pants: '#2a2622', shoes: '#141414', wear: 'heavy', scale: 1.07, build: 1.16 },
  medic: { model: 'nour', skin: '#c89c80', jacket: ['#4a5054', 0.8, 0, 0.5], accent: '#7fe07a', hair: '#2a1c12', pants: '#33383c', shoes: '#1a1a1c', scarf: '#d8dcd8', wear: 'medic', scale: 0.97 },
  nurse: { model: 'nour', skin: '#a87854', jacket: ['#c8d0cc', 0.8, 0, 0.5], accent: '#c0392b', hair: '#1c1410', pants: '#5a6a70', scarf: '#5a7a86', scale: 0.96 },
  nour0: { model: 'nour', bare: 'scarf', iris: '#5a5a2e', skin: '#c89a7a', jacket: ['#3a5a6a', 0.8, 0, 0.5], accent: '#7fd8ff', hair: '#3a2416', pants: '#3a5a6a', pants4: '#2c3440', scarf: '#d8d0b8', scale: 0.97 }, // without her scarf (one scene)
  trader: { model: 'abu', skin: '#8a5e44', jacket: ['#5a2a30', 0.85, 0, 0.7], accent: '#d4a017', hair: '#4a443c', pants: '#3a3026', scale: 0.98, build: 1.1 },
  smith: { model: 'salim', skin: '#7a4e36', jacket: ['#4a4038', 0.85, 0, 0.4], accent: '#ff7a2a', hair: '#8a857c', pants: '#2c2a28', scale: 1.02, build: 1.15 },
  surv0: { model: 'layla', skin: '#b88a6a', jacket: ['#6a4a5a', 0.85, 0, 0.6], accent: '#c8a0b0', hair: '#1a1210', pants: '#3a3640', scale: 0.96 },
  surv1: { model: 'abu', skin: '#a07a60', jacket: ['#5a5a4a', 0.85, 0, 0.6], accent: '#a89a7a', hair: '#c8c4bc', pants: '#3a3a34', scale: 0.97 },
  surv2: { model: 'yassin', skin: '#c09a7a', jacket: ['#3a5a4a', 0.85, 0, 0.6], accent: '#8fe0a8', hair: '#2a1c14', pants: '#4a4a52', scale: 0.93 },
  surv3: { model: 'nour', skin: '#8a5c40', jacket: ['#8a6a3a', 0.85, 0, 0.6], accent: '#ffcf6a', hair: '#120e0c', pants: '#34424e', scarf: '#8a4a3a', scale: 0.94 },
  surv4: { model: 'salim', skin: '#b08868', jacket: ['#44505a', 0.85, 0, 0.6], accent: '#8aa0b0', hair: '#9a968e', pants: '#38342e', scale: 0.99, build: 1.05 },
  surv5: { model: 'layla', skin: '#a8785a', jacket: ['#7a7a8a', 0.85, 0, 0.6], accent: '#7fd8ff', hair: '#3a2416', pants: '#2e3a44', scale: 0.86 },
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
const U_READ = defineUp('peoplelight', '18 · إضاءة الشخصيات', { desc: 'حافة ضوء باردة وارتداد خفيف من الأرض، فيظهر الناس بوضوح في الليل.' });
// Version 3 (switch "human3"): sculpted heads, a different one per person, fused clothes with folds and seams, and a
// baked atlas (tools/blender/human3.py). Same rig, same movement, same colours per person.
defineUp('human3', '30 · الناس: وجوه وملابس', { desc: 'وجوه منحوتة تختلف من شخص لآخر، وشعر بخصلات، وملابس بثنيات وخياطة' });
// Version 4 (switch "realhuman"): real human anatomy. Eleven people built from the free MakeHuman body, each with their own
// bones, face, skin, hair and clothes (tools/people/build.py -> assets/people). Files load when a person first appears.
defineUp('realhuman', '31 · أشخاص حقيقيون', { desc: 'أجسام ووجوه بشرية كاملة: بشرة وعيون وشعر وملابس مصوّرة، وعتاد للحرّاس على مقاس الجسم' });
const REALS = ['layla', 'salim', 'nour', 'yassin', 'abu', 'adam', 'manA', 'manB', 'womanC', 'womanD', 'manE'], CASTING = { guardA: 'manA', guardB: 'manB', guardC: 'womanC', warden: 'manA', medic: 'womanC', nour0: 'nour', nurse: 'womanD', trader: 'manE', smith: 'manE', surv0: 'layla', surv1: 'abu', surv2: 'yassin', surv3: 'womanD', surv4: 'salim', surv5: 'layla', adam: 'adam' };
// Upgrade 32 (switch "newfaces"): the leader and Salim with other, European faces, hair and eyes. Residents who shared
// their old faces keep them.
defineUp('newfaces', '32 · ملامح ليلى وسليم', { desc: 'وجهان جديدان بملامح أجنبية: بشرة فاتحة وعيون ملوّنة وشعر أشقر وبنيّ' });
const FACES = { layla: ['layla2', { skin: '#d8ac90', hair: '#a8895e' }], salim: ['salim2', { skin: '#cf9f82', hair: '#7a5230' }] }, face2 = (who) => upOn('newfaces') && FACES[who.split('+')[0]];
// Upgrade 36 (switch "resfaces"): the residents no longer borrow the heroes' faces.
defineUp('resfaces', '36 · وجوه السكان', { desc: 'خمسة سكان بوجوههم هم، بدل وجوه الأبطال. يظهر عند دخول المقرّ' });
const RES = { surv0: ['resA', '#c79a7c'], surv1: ['resB', '#cfa58c'], surv2: ['resC', '#6a4630'], surv4: ['resD', '#c08e6c'], surv5: ['resE', '#8a6046'] };
const REAL = {}; let LOWQ = false, realFail = false, oldAsk = null;
defineUp('guardgear', '38 · عتاد الحرّاس', { desc: 'خوذة بسكك جانبية وسمّاعة وميكروفون، وسترة بأشرطة ومخازن وحزام وقراب وواقيات. يظهر عند دخول المكان' });
const GEAR2 = ['manA', 'manB', 'womanC'], gearOf = (m) => (GEAR2.includes(m) && upOn('guardgear') ? m + '2' : m);
const realOf = (who) => { const b = who.split('+')[0]; if (face2(who)) return FACES[b][0]; if (RES[b] && upOn('resfaces')) return RES[b][0]; return CASTING[b] ? gearOf(CASTING[b]) : (REALS.includes(b) ? b : 'layla'); };
export const loadWho = (list) => (upOn('people') && upOn('realhuman') ? Promise.all(list.map((w) => loadReal(realOf(w)))) : Promise.resolve()); // so nobody walks into a scene late
export function loadReal(m) {
  const pic = GEAR2.includes(m.slice(0, -1)) ? m.slice(0, -1) : m; // the fuller gear is on the same pictures
  return (REAL[m] ||= { ask: (async () => {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), L = new THREE.TextureLoader();
    const tex = async (k) => { const t = await L.loadAsync(`assets/people/${LOWQ ? 's/' : ''}${pic}_${k}.webp`); t.flipY = false; t.anisotropy = LOWQ ? 2 : 4; if (k === 'col') t.colorSpace = THREE.SRGBColorSpace; return t; };
    const [G, col, nrm, orm] = await Promise.all([new GLTFLoader().loadAsync(`assets/people/${m}.glb`), tex('col'), tex('nrm'), tex('orm')]);
    let mesh; G.scene.traverse((o) => { if (o.isSkinnedMesh) mesh = o; });
    Object.assign(REAL[m], { geo: mesh.geometry, bones: mesh.skeleton.bones.map((b) => [b.name, b.parent?.isBone ? b.parent.name : null, b.position.toArray()]), x: G.parser.json.extras, T: { col, nrm, orm }, ready: true });
  })().catch((e) => { console.warn('person ' + m, e); realFail = true; }) }).ask;
}
let PARTS = null, PARTS2 = null, PARTS3 = null, PIV2 = null, PIV3 = null;
async function loadParts(url, extra) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const G = await new GLTFLoader().loadAsync(url); G.scene.updateMatrixWorld(true); const parts = [];
  G.scene.traverse((o) => { if (!o.isMesh) return; const [bone, name, slot, who] = o.name.split('__'); if (!(bone in BI) && !(extra && bone in extra)) return; parts.push({ bone, name, slot, who, geo: o.geometry.clone().applyMatrix4(o.matrixWorld) }); });
  return parts;
}
// the extra face bones (version 2 only), children of the head, at the pivots Blender wrote out
const FACE = ['jaw', 'lid', 'eyeR', 'eyeL'];
export async function loadPeople(url, low = false) { LOWQ = low; if (!upOn('people') || !upOn('realhuman')) return loadOld();
  // armed Guardians must never be missing from the picture, so their files are in before anything starts; the others follow
  await Promise.all([realOf('layla'), gearOf('manA'), gearOf('manB'), gearOf('womanC')].map(loadReal)); (async () => { for (const m of [realOf('salim'), 'nour', 'yassin']) await loadReal(m); })(); return true;
}
const loadOld = () => (oldAsk ||= loadOlder('assets/models/human.glb', LOWQ)); // versions 1 to 3, only when a switch asks for them
async function loadOlder(url, low) {
  try { PARTS = await loadParts(url); } catch (e) { console.warn('people model', e); }
  try {
    PIV2 = await (await fetch('assets/models/human2.json')).json();
    PARTS2 = await loadParts('assets/models/human2.glb', Object.fromEntries(FACE.map((f) => [f, 1])));
  } catch (e) { console.warn('people model v2', e); PARTS2 = null; }
  try {
    PIV3 = await (await fetch('assets/models/human3.json')).json();
    [PARTS3] = await Promise.all([loadParts('assets/models/human3.glb', Object.fromEntries([...FACE, 'heads', 'top', 'legs'].map((f) => [f, 1]))), atlas('people', low)]);
  } catch (e) { console.warn('people model v3', e); PARTS3 = null; }
  return !!PARTS;
}
const ver = () => (upOn('people') && upOn('realhuman') && !realFail ? 4 : !oldAsk || !PARTS && !PARTS2 && !PARTS3 ? (loadOld(), 0) : !upOn('people') ? 1 : PARTS3 && upOn('human3') ? 3 : PARTS2 ? 2 : 1);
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
// version 3: garments and heads in one piece; the weights come from where a vertex is (bind pose, metres)
const LIP = 1.6815;
function autoWeights(P, pos, si, sw) {
  const ha = P.bone === 'heads', top = P.bone === 'top', mouth = ha && (P.name === 'skull' || P.name === 'beard'), skirt = P.bone === 'legs' && P.slot !== 'pants';
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), ax = Math.abs(x), W = [], s = x > 0 ? 'R' : 'L';
    if (ha) {
      const h = sstep(1.585, 1.655, y - 0.5 * z), c = sstep(-1.555, -1.51, -y) * (1 - h);
      const jw = mouth && y < LIP - 0.0001 ? sstep(0.02, 0.055, -z) * sstep(1.612, 1.638, y) * Math.max(1 - sstep(0.01, 0.0225, ax), 1 - sstep(LIP - 0.022, LIP, y)) : 0;
      W.push(['head', h * (1 - jw)], ['jaw', h * jw], ['neck', 1 - h - c], ['chest', c]);
    } else if (top) {
      const t = sstep(1.33, 1.45, y), a = sstep(0.146 - 0.011 * t, 0.152 + 0.073 * t, ax), f = 1 - sstep(1.14, 1.24, y), c = sstep(1.2, 1.36, y), h = 1 - sstep(0.98, 1.1, y);
      W.push(['arm' + s, a * (1 - f)], ['fore' + s, a * f], ['chest', (1 - a) * c], ['spine', (1 - a) * (1 - c) * (1 - h)], ['hips', (1 - a) * (1 - c) * h]);
    } else {
      const k = skirt ? 0.12 : 0.03, t = skirt ? (1 - sstep(0.72, 0.99, y)) * 0.8 : 1 - sstep(0.86, 0.97, y), r = sstep(-k, k, x), n = skirt ? 0 : 1 - sstep(0.41, 0.53, y);
      W.push(['hips', 1 - t], ['thighR', t * r * (1 - n)], ['thighL', t * (1 - r) * (1 - n)], ['shinR', t * r * n], ['shinL', t * (1 - r) * n]);
    }
    W.sort((a, b) => b[1] - a[1]); let sum = 0; for (let k = 0; k < 4; k++) sum += W[k][1];
    for (let k = 0; k < 4; k++) { si[i * 4 + k] = FI(W[k][0]); sw[i * 4 + k] = W[k][1] / sum; }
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
// what a Guardian wears, in bind pose (metres): helmet with visor and chip light, plate vest, pouches, pads, radio or aid bag
function kitParts(k) {
  const out = [], B = (bone, slot, geo, x, y, z, rx = 0, ry = 0, rz = 0) => { geo.rotateX(rx); geo.rotateY(ry); geo.rotateZ(rz); geo.translate(x, y, z); out.push({ bone, name: 'kit', slot, who: 'all', geo }); }, bx = (w, h, d, r = 0.012) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.2, h / 2.2, d / 2.2));
  const heavy = k === 'heavy', dome = new THREE.SphereGeometry(0.128, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.56); dome.scale(0.94, 1, 1.1);
  B('head', 'kit', dome, 0, 1.765, 0.012); B('head', 'kit2', new THREE.TorusGeometry(0.121, 0.008, 8, 28).scale(1, 1.12, 1), 0, 1.745, 0.012, Math.PI / 2); B('head', 'kit2', bx(0.09, 0.02, 0.05), 0, 1.79, -0.128, 0.3);
  for (const s of [-1, 1]) { B('head', 'kit2', bx(0.03, 0.075, 0.07, 0.014), s * 0.104, 1.728, 0.02); B('head', 'strap', bx(0.008, 0.1, 0.014, 0.003), s * 0.086, 1.68, -0.02, 0.3); } B('head', 'strap', bx(0.09, 0.012, 0.02, 0.004), 0, 1.628, -0.062);
  B('head', 'chip', bx(0.028, 0.012, 0.01, 0.003), 0.075, 1.8, -0.095, 0, -0.65);
  if (heavy) { const v = new THREE.CylinderGeometry(0.133, 0.13, 0.13, 24, 1, true, Math.PI * 0.68, Math.PI * 0.64); B('head', 'visor', v, 0, 1.71, 0.0); }
  else { for (const s of [-1, 1]) B('head', 'visor', new THREE.SphereGeometry(0.031, 14, 10).scale(1, 0.72, 0.5), s * 0.034, 1.745, -0.108); B('head', 'strap', bx(0.17, 0.02, 0.012, 0.004), 0, 1.748, -0.1); }
  const t = heavy ? 0.055 : 0.038; B('chest', 'kit', bx(0.33, 0.33, t, 0.022), 0, 1.36, -0.152); B('chest', 'kit', bx(0.32, 0.36, t, 0.022), 0, 1.36, 0.142); for (const s of [-1, 1]) { B('chest', 'strap', bx(0.055, 0.02, 0.3, 0.008), s * 0.11, 1.535, -0.005); B('spine', 'kit2', bx(0.03, 0.14, 0.24, 0.01), s * 0.178, 1.23, -0.005); }
  for (let i = 0; i < 3; i++) { B('spine', 'pouch', bx(0.078, 0.115, 0.045, 0.01), -0.09 + i * 0.09, 1.19, -0.17); B('spine', 'strap', bx(0.05, 0.02, 0.012, 0.003), -0.09 + i * 0.09, 1.232, -0.194); }
  B('hips', 'strap', new THREE.TorusGeometry(0.158, 0.02, 8, 26).scale(1, 0.82, 1), 0, 1.0, -0.005, Math.PI / 2); B('hips', 'pouch', bx(0.06, 0.13, 0.09, 0.012), -0.18, 0.95, 0.01);
  for (const s of ['R', 'L']) { const x = s === 'R' ? 1 : -1, kn = bindPos[BI['shin' + s]], th = bindPos[BI['thigh' + s]], ar = bindPos[BI['arm' + s]]; B('shin' + s, 'kit2', bx(0.1, 0.13, 0.04, 0.018), kn[0], kn[1] - 0.02, kn[2] - 0.075); if (heavy) { B('arm' + s, 'kit', bx(0.075, 0.13, 0.135, 0.028), ar[0] + x * 0.045, ar[1] - 0.03, ar[2]); B('thigh' + s, 'kit', bx(0.12, 0.2, 0.035, 0.016), th[0] + x * 0.01, th[1] - 0.2, th[2] - 0.095); } else B('arm' + s, 'accent', bx(0.012, 0.05, 0.06, 0.004), ar[0] + x * 0.058, ar[1] - 0.09, ar[2]); }
  if (k === 'medic') { B('chest', 'white', bx(0.27, 0.32, 0.12, 0.03), 0, 1.36, 0.215); B('chest', 'accent', bx(0.12, 0.035, 0.01, 0.003), 0, 1.38, 0.277); B('chest', 'accent', bx(0.035, 0.12, 0.01, 0.003), 0, 1.38, 0.277); }
  else { B('chest', 'pouch', bx(0.09, 0.15, 0.05, 0.012), 0.08, 1.4, 0.185); B('chest', 'kit2', new THREE.CylinderGeometry(0.004, 0.005, 0.26, 6), 0.11, 1.59, 0.19); }
  return out;
}
const GEO = {}, C = new THREE.Color();
// outfits (data/ranks.json): the same person in other cloth, named "layla+night"
let DYE = null;
export function addFits(list, dye) { DYE = dye; for (const w of ['layla', 'salim', 'nour', 'yassin']) for (const f of list) if (f.jacket) LOOK[w + '+' + f.id] = { ...LOOK[w], model: w, jacket: [f.jacket, LOOK[w].jacket[1], 0, LOOK[w].jacket[3]], pants: f.pants, accent: f.accent }; }
function personGeo(who) {
  dyed(who);
  const vr = ver(), two = vr > 1, three = vr === 3, key = who + vr + (vr === 4 && face2(who) ? 'f' : '');
  if (GEO[key]) return GEO[key]; if (vr === 4) return (GEO[key] = realGeo(who));
  const L = LOOK[who] || LOOK.layla, out = [];
  for (const P of [...((three ? PARTS3 : two ? PARTS2 : PARTS) || []), ...(L.wear ? kitParts(L.wear) : [])]) {
    if (P.who !== 'all' && P.who !== (L.model || who)) continue; if (L.bare && P.name.startsWith(L.bare)) continue;
    if (who === 'abu' && P.slot === 'apron' && false) continue;
    if (three && L.wear && P.bone === 'head' && P.name !== 'kit' && ['lens', 'metal', 'bag'].includes(P.slot)) continue; // goggles do not go over a helmet
    let g = P.geo.index ? P.geo.toNonIndexed() : P.geo.clone();
    const n = g.attributes.position.count, slot = three && P.who === 'abu' && P.slot === 'shirt' ? 'jacket' : P.slot;
    if (three && L.wear && slot === 'hair' && P.bone.startsWith('head')) { // hair pressed under the helmet
      const p = g.attributes.position; for (let i = 0; i < n; i++) { const x = p.getX(i), y = p.getY(i) - 1.765, z = p.getZ(i), r = Math.hypot(x, y, z), k = 0.116 / r; if (y > 0.02 && k < 1) p.setXYZ(i, x * k, 1.765 + y * k, z * k); }
    }
    if (three && L.build && L.build !== 1 && /^(chest|arm|fore|spine|top)/.test(P.bone)) { const p = g.attributes.position, q = g.attributes.normal, e = (L.build - 1) * 0.1; for (let i = 0; i < n; i++) p.setXYZ(i, p.getX(i) + q.getX(i) * e, p.getY(i), p.getZ(i) + q.getZ(i) * e); }
    if (!three && L.build && L.build !== 1 && /^(chest|arm|fore|spine)/.test(P.bone) && slot !== 'skin') { const c = new THREE.Vector3(); g.computeBoundingBox(); g.boundingBox.getCenter(c); g.translate(-c.x * (P.bone === 'chest' || P.bone === 'spine' ? 0 : 1), 0, 0); g.scale(L.build, 1, L.build); g.translate(c.x * (P.bone === 'chest' || P.bone === 'spine' ? 0 : 1) * (1 + (L.build - 1) * 0.6), 0, 0); }
    let def = slot === 'jacket' ? L.jacket : slot === 'accent' ? [L.accent, 0.5, 0, 0.2] : BASE[slot] || BASE.shirt;
    if (slot === 'seam') def = [L.jacket[0], 0.85, 0, 0.4]; // seams, flaps, plackets: the jacket's own colour, darker
    C.set(L[slot] && typeof L[slot] === 'string' ? L[slot] : def[0]).convertSRGBToLinear();
    if (slot === 'seam') C.multiplyScalar(0.55);
    if (slot === 'hair' && P.name.startsWith('brow') && who === 'abu') C.set('#8a8680').convertSRGBToLinear();
    const col = new Float32Array(n * 3), mat = new Float32Array(n * 4);
    const isSkin = slot === 'skin' || slot === 'lip' ? 1 : 0, base = C.clone(), pa = g.attributes.position;
    for (let i = 0; i < n; i++) {
      if (two && !three && isSkin) { C.copy(base); skinTone(C, [pa.getX(i), pa.getY(i), pa.getZ(i)]); }
      col[i * 3] = C.r; col[i * 3 + 1] = C.g; col[i * 3 + 2] = C.b; mat[i * 4] = def[1]; mat[i * 4 + 1] = def[2]; mat[i * 4 + 2] = def[3]; mat[i * 4 + 3] = isSkin;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('mat', new THREE.BufferAttribute(mat, 4));
    const auto = ['heads', 'top', 'legs'].includes(P.bone), bi = auto ? 0 : two ? FI(P.bone) : BI[P.bone], si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { si[i * 4] = bi; sw[i * 4] = 1; }
    if (auto) autoWeights(P, pa, si, sw); else if (two) blendWeights(bi, pa, si, sw);
    if (three && P.name === 'kit') g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).fill(-1), 2)); // no baked surface
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'mat', 'skinIndex', 'skinWeight', three ? 'uv' : ''].includes(a)) g.deleteAttribute(a);
    out.push(g);
  }
  // a pistol in the right hand (allies only use it; hidden by scale 0 bone trick is overkill: it is always there, small)
  return (GEO[key] = mergeGeometries(out));
}
// the model of version 4 in one person's colours: each vertex gets a tint for its picture (the cloth and hair pictures are
// neutral, half as bright as white; skin is shifted from the picture's own tone toward the person's)
// chosen colours over an outfit: "layla+night~2.0.5.1" (positions in data/ranks.json "dye"; 0 keeps the outfit's own)
function dyed(who) {
  if (!DYE || !who.includes('~') || LOOK[who]) return; const [a, d] = who.split('~'), base = LOOK[a] || LOOK[a.split('+')[0]] || LOOK.layla, [j, p, t, h] = d.split('.').map((n, i) => DYE[['jacket', 'pants', 'accent', 'hair'][i]][n - 1]);
  const dye = { ...(j ? { jacket: [j, ...base.jacket.slice(1)] } : {}), ...(p ? { pants: p, pants4: p } : {}), ...(t ? { accent: t } : {}), ...(h ? { hair: h } : {}) }; LOOK[who] = { ...base, model: base.model || who.split('+')[0], ...dye, dye };
}
function realGeo(who) {
  const L = { ...(LOOK[who] || LOOK.layla), ...(face2(who)?.[1]), ...(LOOK[who]?.dye) }, R = REAL[realOf(who)], src = R.geo, n = src.attributes.position.count, S = R.x.slots, sc = src.attributes.color, g = new THREE.BufferGeometry(), F = Float32Array;
  const g2 = L.wear && /^(manA|manB|womanC)2$/.test(realOf(who)), KIT = g2 && { heavy: ['#6e5f4a', '#1b1b1c', '#46403a'], medic: ['#8f9790', '#24292c', '#55606a'], guard: ['#7d7760', '#1c2023', '#434d59'] }[L.wear] || null; if (KIT && !L.dye) L.jacket = [KIT[2], ...L.jacket.slice(1)];
  const lin = (h) => { C.set(h).convertSRGBToLinear(); return [C.r, C.g, C.b]; }, two = (h) => lin(h).map((v) => v * 2), sk = lin(L.skin || BASE.skin[0]).map((v, i) => 1 + (Math.min(2, v / R.x.skin[i]) - 1) * 0.85), W = { jacket: L.jacket[0], pants: L.pants4 || L.pants, shoes: L.shoes, hair: L.hair, beard: L.hair, scarf: L.scarf, accent: L.accent, medx: '#c0392b', med: '#c8ccc8', kit: KIT?.[0] || L.kit, kit2: KIT?.[1], visor: KIT && '#a8481a' };
  const K = S.map((s) => ({ t: s === 'skin' ? sk : s === 'eye' ? [1, 1, 1] : s === 'plain' ? [0.7, 0.7, 0.7] : two(W[s] || (BASE[s] || BASE.shirt)[0]), m: s === 'skin' ? [0.52, 0, 0, 1] : s === 'eye' ? [0.1, 0, 0, 0] : s === 'jacket' ? [L.jacket[1], 0, L.jacket[3] * 0.5, 0] : s === 'visor' ? [0.08, 0.3, 0, 0] : s === 'beard' || s === 'hair' ? [0.6, 0, 0.1, 0] : s === 'kit2' || s === 'kit' ? [0.75, 0, 0.1, 0] : [(BASE[s] || BASE.shirt)[1], 0, (BASE[s] || BASE.shirt)[3] * 0.4, 0] }));
  const col = new F(n * 4), mat = new F(n * 4), slot = new Uint8Array(n); for (let i = 0; i < n; i++) { const k = K[(slot[i] = Math.round(sc.getY(i) * 255 / 16))]; col.set(k.t, i * 4); col[i * 4 + 3] = sc.getX(i); mat.set(k.m, i * 4); }
  const plain = (a, s) => { const o = new F(n * s); for (let i = 0; i < n; i++) for (let k = 0; k < s; k++) o[i * s + k] = a.getComponent(i, k); return new THREE.BufferAttribute(o, s); };
  g.setAttribute('position', src.attributes.position); g.setAttribute('normal', plain(src.attributes.normal, 3)); g.setAttribute('uv', plain(src.attributes.uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setAttribute('mat', new THREE.BufferAttribute(mat, 4));
  const si = new Uint16Array(n * 4); for (let i = 0; i < n * 4; i++) si[i] = src.attributes.skinIndex.array[i]; g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', plain(src.attributes.skinWeight, 4));
  const aid = [S.indexOf('med'), S.indexOf('medx')], ix = src.index.array; g.setIndex(L.wear === 'medic' ? [...ix] : [...ix].filter((_, i) => { const s = slot[ix[i - i % 3]]; return !aid.includes(s) && !(L.bare && S[s] === L.bare); })); g.userData.uvkey = true; return g;
}
const MAT = {};
function peopleMat(v = ver() === 3 ? 3 : 2, R = null) {
  if (MAT[v]) return MAT[v]; const T = R ? R.T : v === 3 ? texOf('people') : null, on = T && uv().x.greaterThanEqual(0), orm = T && texture(T.orm);
  const m = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.7, metalness: 0, sheen: 1, sheenRoughness: 0.6 });
  const M = attribute('mat', 'vec4'), px = R && texture(T.col), vc = R ? px.rgb.mul(mix(attribute('color', 'vec4').rgb, vec3(1), orm.b)) : T ? attribute('color', 'vec3').mul(select(on, texture(T.col).rgb.mul(2), vec3(1))) : attribute('color', 'vec3');
  // cloth: a fine weave and soft folds; skin: a warm rim where light would pass through (ears, edges)
  const weave = mx_noise_float(positionLocal.mul(160)).mul(0.08).add(mx_noise_float(positionLocal.mul(9)).mul(0.1)).add(0.94);
  m.colorNode = vc.mul(mix(weave, float(1), M.w));
  m.roughnessNode = T ? select(on, M.x.mul(0.4).add(orm.g.mul(0.6)), M.x) : M.x; m.metalnessNode = M.y; if (T) m.aoNode = select(on, orm.r, float(1));
  if (R) { m.side = THREE.DoubleSide; m.shadowSide = THREE.DoubleSide; m.colorNode = vec4(vc, px.a); m.alphaTest = 0.34; m.roughnessNode = M.x.mul(0.35).add(orm.g.mul(0.65)); m.aoNode = attribute('color', 'vec4').a; }
  m.userData.fast = R ? { color: vec4(vc.mul(attribute('color', 'vec4').a).mul(1.25).add(0.035), px.a), alpha: true, emissive: vc.mul(0.25) } : { color: vc.mul(1.25).add(0.035), emissive: vc.mul(0.25) };
  m.sheenNode = vc.mul(M.z).mul(0.8);
  const rim = oneMinus(normalView.dot(positionView.normalize().negate()).abs()).pow(3);
  // upgrade 18: a figure at night stays readable: a cool edge from the sky above and a little of the light bounced off the street
  const up = normalWorld.y.mul(0.5).add(0.5), edge = oneMinus(normalView.dot(positionView.normalize().negate()).abs()).pow(1.6);
  const read = vec3(0.34, 0.42, 0.55).mul(edge).mul(up.mul(0.8).add(0.2)).mul(0.09).add(vc.mul(vec3(1, 0.86, 0.7)).mul(up.oneMinus().mul(0.35).add(0.65)).mul(0.36)).mul(U_READ);
  m.emissiveNode = read.add(vec3(0.5, 0.12, 0.06).mul(rim.mul(M.w).mul(0.35)).mul(oneMinus(U_SSS))); // the old painted-on rim; upgrade 9 replaces it
  // upgrade 9: skin scatters red light under the surface and glows at thin rims; clothes soften a little
  addSSS(m, { w: mix(float(0.4), float(1), M.w), wrap: mix(float(0.25), float(SKIN.wrap), M.w), tint: mix(vec3(1, 1, 1), vec3(...SKIN.tint), M.w),
    thin: mix(float(0.1), edgeThin(), M.w), power: SKIN.power, distortion: mix(float(0.1), float(SKIN.distortion), M.w), scale: SKIN.scale });
  // upgrade 2 (normal detail): thread weave on cloth, fine pores on skin
  const thread = mx_noise_float(positionLocal.mul(420)).mul(0.5).add(0.5).mul(lod(420)), fold = mx_noise_float(positionLocal.mul(14)).mul(0.5).add(0.5).mul(lod(14));
  const pores = mx_noise_float(positionLocal.mul(260)).mul(0.5).add(0.5).mul(lod(260));
  if (R) { const nb = normalMap(texture(T.nrm)); m.normalNode = mix(nb, procBumpOn(mix(thread.mul(0.0004), pores.mul(0.00012), M.w), float(1), nb), U_NORMALS); }
  else if (T) { const nb = select(on, normalMap(texture(T.nrm)), normalView); m.normalNode = mix(nb, procBumpOn(mix(thread.mul(0.0007), pores.mul(0.0002), M.w), float(1), nb), U_NORMALS); }
  else m.normalNode = mix(normalView, procBumpOn(mix(thread.mul(0.001).add(fold.mul(0.012)), pores.mul(0.0003), M.w), float(1), normalView), U_NORMALS);
  return (MAT[v] = m);
}

const POSES = {}, W1 = new THREE.Vector3(), W2 = W1.clone(), W3 = W1.clone(), W4 = W1.clone(), W5 = W1.clone(), W6 = W1.clone(), W7 = W1.clone(), W8 = W1.clone(), W9 = W1.clone(), QG = new THREE.Quaternion(), QH = new THREE.Quaternion(), EG = new THREE.Euler(), DOWN = new THREE.Vector3(0, -1, 0);
export class People {
  constructor(gfx) { this.g = gfx; this.root = new THREE.Group(); gfx.scene.add(this.root); this.map = new Map(); }
  make(id, who) {
    if (ver() === 4) return this.makeReal(id, who);
    const bones = BONES.map(([name, , o]) => { const b = new THREE.Bone(); b.name = name; b.position.set(...o); return b; });
    BONES.forEach(([, p], i) => { if (p >= 0) bones[p].add(bones[i]); });
    const vr = ver(), two = vr > 1, PIV = vr === 3 ? PIV3 : PIV2;
    if (two) { const hp = bindPos[BI.head]; for (const f of FACE) { const b = new THREE.Bone(); b.name = f; b.position.set(PIV[f][0] - hp[0], PIV[f][1] - hp[1], PIV[f][2] - hp[2]); bones[BI.head].add(b); bones.push(b); } }
    const mesh = new THREE.SkinnedMesh(personGeo(who), peopleMat());
    mesh.add(bones[0]); mesh.bind(new THREE.Skeleton(bones)); mesh.castShadow = true; mesh.receiveShadow = true; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.7); // out of view = not drawn
    const holder = new THREE.Group(); holder.add(mesh); holder.scale.setScalar((LOOK[who]?.scale) || 1); this.root.add(holder);
    const A = { id, who, holder, mesh, vr, B: Object.fromEntries(bones.map((b) => [b.name, b])), phase: Math.random() * 6, yaw: 0, pos: new THREE.Vector3(), seen: 0, t: Math.random() * 10, gest: 0, gestT: 0 };
    A.lens = [Math.abs(bindPos[BI.foreR][1] - bindPos[BI.armR][1]), Math.abs(bindPos[BI.handR][1] - bindPos[BI.foreR][1])];
    this.map.set(id, A); return A;
  }
  makeReal(id, who) {
    const m = realOf(who), R = REAL[m]; if (!R?.ready) { loadReal(m); return null; } // drawn from the moment the files are in
    const by = {}, bones = R.bones.map(([n, p, o]) => { const b = (by[n] = new THREE.Bone()); b.name = n; b.position.set(...o); if (p) by[p].add(b); return b; });
    const mesh = new THREE.SkinnedMesh(personGeo(who), peopleMat('r:' + m, R)); mesh.add(bones[0]); mesh.bind(new THREE.Skeleton(bones)); mesh.castShadow = true; mesh.receiveShadow = true; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.7);
    const holder = new THREE.Group(); holder.add(mesh); holder.scale.setScalar(LOOK[who]?.scale || 1); this.root.add(holder);
    const rest = { R: [by.foreR.position.clone().normalize(), by.handR.position.clone().normalize()], L: [by.foreL.position.clone().normalize(), by.handL.position.clone().normalize()] };
    const A = { id, who, holder, mesh, m, vr: 4, B: by, rest, lid: R.x.lid, lens: [by.foreR.position.length(), by.handR.position.length()], phase: Math.random() * 6, yaw: 0, pos: new THREE.Vector3(), seen: 0, t: Math.random() * 10, gest: 0, gestT: 0 };
    this.map.set(id, A); return A;
  }
  // list: [{ id, who, p:[x,y,z], yaw, v:[vx,vy,vz]?, pose, talk(0..1), at:[x,y,z] (look at), aim(pitch)?, down?, air? }]
  update(dt, list) {
    const live = new Set(); if (!ver()) list = []; // an older model is still loading
    for (const [id, A] of this.map) if (A.vr !== ver() || (A.vr === 4 && A.m !== realOf(A.who))) { this.root.remove(A.holder); this.map.delete(id); } // the model switch flipped: rebuild
    for (const o of list) { let A = this.map.get(o.id); if (!A) { A = this.make(o.id, o.who); if (!A) continue; A.pos.set(...o.p); A.yaw = o.yaw || 0; } live.add(o.id); this.animate(A, o, dt); }
    for (const [id, A] of this.map) if (!live.has(id)) { this.root.remove(A.holder); this.map.delete(id); if (A.who.includes('~') && ![...this.map.values()].some((q) => q.who === A.who)) for (const k in GEO) if (k.startsWith(A.who)) { GEO[k].dispose(); delete GEO[k]; } } // colours that were only tried on
  }
  onEvent(ev) { if (ev.t === 'shot') { const A = this.map.get(ev.who); if (A) A.kick = 1; } else if (ev.t === 'eshot') { const A = this.map.get('g' + ev.e); if (A) A.kick = 1; } }
  muzzle(id) { const A = this.map.get(id); return A?.gun && A.holder.visible ? A.mz : null; }
  // the weapon in both hands: the gun is placed by where the person aims, then each arm reaches for its grip (two-bone IK)
  hold(A, o, dt) {
    const key = o.gun + JSON.stringify(o.mods || {}); if (A.gunKey !== key) { if (A.gun) A.holder.remove(A.gun.root); A.gunKey = key; A.gun = gunModel(o.gun, o.mods); if (A.gun) A.holder.add(A.gun.root); A.mz = new THREE.Vector3(); }
    if (A.gun?.sculpt && A.gun.sculpted !== upOn('gunart')) A.gun.sculpt(!A.gun.sculpted);
    const G = A.gun; if (!G) return; const low4 = A.vr === 4 && G.kind !== 'pistol' && G.kind !== 'melee' ? 0.045 : 0; const B = A.B, melee = G.kind === 'melee', pistol = G.kind === 'pistol';
    let pitch = o.aim || 0; if (o.at3) { const d = Math.hypot(o.at3[0] - A.pos.x, o.at3[2] - A.pos.z); pitch = Math.atan2(o.at3[1] + 1.1 - (A.pos.y + 1.4), Math.max(1, d)); }
    A.rdy = (A.rdy ?? 0) + ((o.ready || melee ? 1 : 0) - (A.rdy ?? 0)) * Math.min(1, dt * 9); A.kick = Math.max(0, (A.kick || 0) - dt * 9); const r = A.rdy;
    A.holder.updateMatrixWorld(true); B.chest.getWorldPosition(W1); A.holder.worldToLocal(W1);
    const y0 = W1.y + (pistol ? 0.13 : 0.1), pv = W2.set(0.07 + 0.06 * (pistol ? 0 : 1) + (A.M?.side || 0), y0 + (A.M?.up || 0), W1.z - 0.02), pt = pitch * (1 - r) - r * (pistol ? 0.75 : 0.55), yw = r * 0.5 + (A.M?.lag || 0);
    QG.setFromEuler(EG.set(pt, yw, -r * 0.25, 'YXZ')); const reach = pistol ? 0.42 - 0.12 * r : melee ? 0.34 : 0.27, off = W3.set(0, pistol ? 0 : -0.07, -reach + A.kick * 0.045).applyQuaternion(QG);
    G.root.position.copy(pv).add(off); G.root.quaternion.copy(QG); G.root.visible = true; G.root.updateMatrixWorld(true); A.mz.copy(G.muzzle || G.grip).applyMatrix4(G.gun.matrixWorld);
    this.arm(A, 'R', W4.copy(G.grip).applyMatrix4(G.gun.matrixWorld), 1); if (!melee || G.two) { W4.copy(G.fore || G.grip).applyMatrix4(G.gun.matrixWorld); W4.y -= low4; this.arm(A, 'L', W4, -1); };
  }
  arm(A, s, target, side) {
    const B = A.B, up = B['arm' + s], fo = B['fore' + s], ha = B['hand' + s], ch = up.parent, k = A.holder.scale.x, [a, b] = A.lens; ch.updateMatrixWorld();
    const t = ch.worldToLocal(W5.copy(target)), S = W6.copy(up.position), d = W7.copy(t).sub(S), l = Math.min(a + b - 0.004, Math.max(0.12, d.length())); d.normalize();
    // the hand's wrist sits 5 cm behind the grip point
    const l2 = Math.max(0.12, l - 0.05), cs = (a * a + l2 * l2 - b * b) / (2 * a * l2), sn = Math.sqrt(Math.max(0, 1 - cs * cs)), pole = W8.set(side * 0.55, -1, 0.25); pole.addScaledVector(d, -pole.dot(d)).normalize();
    const el = W9.copy(d).multiplyScalar(cs * a).addScaledVector(pole, sn * a); up.quaternion.setFromUnitVectors(A.rest?.[s][0] || DOWN, el.clone().normalize());
    const f = d.clone().multiplyScalar(l2).sub(el).normalize().applyQuaternion(QH.copy(up.quaternion).invert()); fo.quaternion.setFromUnitVectors(A.rest?.[s][1] || DOWN, f);
    ha.quaternion.identity(); ha.rotation.set(0.1, A.vr === 4 && s === 'L' && A.gun?.kind !== 'pistol' ? 1.1 : 0, 0); // the supporting palm lies under the barrel void k;
  }
  animate(A, o, dt) {
    const H = A.holder, B = A.B; A.t += dt; const far = this.g.cam ? this.g.cam.position.distanceTo(A.pos) : 0, near = [5, 9, 14][this.g.q?.detail ?? 2]; swap(A.mesh, far, near, A.vr === 4 ? 0.016 : 0.024); if (A.gun) A.gun.root.traverse((m) => { if (m.isMesh) swap(m, far, near, 0.011); });
    const k = Math.min(1, dt * 12);
    if (o.fast) A.pos.set(...o.p); else A.pos.lerp(TMP.set(...o.p), Math.min(1, dt * 20)); H.position.copy(A.pos);
    if (!o.air && far < 40) foot(A.pos);
    let dy = (o.yaw ?? A.yaw) - A.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; dy *= Math.min(1, dt * (o.fast ? 24 : 8)); A.yaw += dy;
    const v = o.v || [0, 0, 0], sp = Math.hypot(v[0], v[2]);
    const M = A.M = liveMove(A, o, dt, sp, dy); // upgrade 41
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
    if (o.set) { for (const n in o.set) T[n] = [...o.set[n]]; if (o.hips != null) hipsY = o.hips; if (talk > 0) { T.head = [...(T.head || [0, 0, 0])]; T.head[0] += Math.sin(A.t * 4.3) * 0.05 * talk; } } // a pose given joint by joint (the acted scenes)
    if (o.aim != null && pose !== 'down') { set('armR', Math.PI / 2 + o.aim, 0, 0); set('foreR', 0.05, 0, 0); set('armL', Math.PI / 2 + o.aim - 0.1, 0, 0.55); set('foreL', 0.5, 0, 0); T.chest[1] -= 0.3; T.neck[1] = 0.25; }
    if (o.gun) { for (const n of ['armR', 'foreR', 'handR', 'armL', 'foreL', 'handL']) delete T[n]; }
    if (o.hit) { T.chest[0] -= 0.25 * o.hit; T.spine[1] += 0.25 * o.hit; T.head[0] -= 0.2 * o.hit; } // a hit rocks the body
    if (o.air) { set('thighR', 0.9, 0, 0); set('thighL', 0.4, 0, 0); set('shinR', -1.4, 0, 0); set('shinL', -1.0, 0, 0); }
    // look at someone: head and a little of the chest turn toward them
    if (o.at) { const dx = o.at[0] - A.pos.x, dz = o.at[2] - A.pos.z; let a = Math.atan2(-dx, -dz) - A.yaw; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; a = Math.max(-1.1, Math.min(1.1, a)); T.head[1] += a * 0.6; T.neck[1] = (T.neck[1] || 0) + a * 0.25; T.chest[1] += a * 0.15; }
    // movement upgrade: legs from the IK (no lag, or the planted foot would slide), the pelvis, the face
    const cr = A.cr = (A.cr || 0) + ((o.crouch || 0) - (A.cr || 0)) * Math.min(1, dt * 10); // crouching: hips down, knees forward
    const ikLegs = G && !(cr > 0.05) && !o.air && pose !== 'sit' && pose !== 'down' && pose !== 'lean' && !(walk < 0.1 && !o.pose && !G.walking);
    if (ikLegs) { for (const n of ['thighR', 'shinR', 'footR', 'thighL', 'shinL', 'footL']) { B[n].rotation.set(G.legs[n], 0, 0); delete T[n]; } }
    if (G) { if (pose !== 'sit' && pose !== 'down') hipsY = G.walking ? G.hipsY : hipsY; this.face(A, o, dt, T); }
    hipsY -= liveTrunk(M, T, ikLegs || !!o.air);
    if (cr > 0.05 && !o.air && pose !== 'down') { const c1 = cr, fw = Math.sin(A.phase) * walk * 0.35; hipsY = 0.95 - 0.5 * c1; T.thighR = [1.75 * c1 + fw, 0, -0.1 * c1]; T.shinR = [-2.05 * c1, 0, 0]; T.footR = [0.3 * c1, 0, 0]; T.thighL = [0.75 * c1 - fw, 0, 0.1 * c1]; T.shinL = [-1.75 * c1, 0, 0]; T.footL = [1.0 * c1, 0, 0]; T.spine[0] += 0.3 * c1; T.head[0] -= 0.2 * c1; if (o.slide) { T.thighL = [1.35, 0, 0]; T.shinL = [-0.15, 0, 0]; T.spine[0] -= 0.75; hipsY = 0.36; } }
    const hr = G && G.walking && pose !== 'sit' && pose !== 'down' ? G.hipsRot : [0, 0, 0], kh = Math.min(1, dt * 10);
    B.hips.rotation.y += (hr[1] + M.hip - B.hips.rotation.y) * kh; B.hips.rotation.z += (hr[2] - B.hips.rotation.z) * kh;
    if (A.vr === 4) for (const n of ['spine', 'chest', 'neck', 'head']) if (T[n]) T[n][0] *= -1; // the poses mean "forward" by plus; on this rig forward is minus (the older models leaned back)
    for (const n in T) { const bn = B[n]; if (!bn) continue; bn.rotation.x += (T[n][0] - bn.rotation.x) * k; bn.rotation.y += (T[n][1] - bn.rotation.y) * k; bn.rotation.z += (T[n][2] - bn.rotation.z) * k; }
    B.hips.position.y += (hipsY - B.hips.position.y) * (G && G.walking ? 1 : Math.min(1, dt * 8));
    A.pitch = (A.pitch || 0) + (pitchH - (A.pitch || 0)) * Math.min(1, dt * 6);
    H.rotation.set(A.pitch + M.lean, A.yaw, roll + M.roll, 'YXZ');
    if (o.gun && pose !== 'down') this.hold(A, o, dt); else if (A.gun) A.gun.root.visible = false;
  }
  // A step cycle matched to the ground speed: one cycle is two steps, so a foot in stance moves back under the
  // body exactly as fast as the body moves forward (it stays put on the ground). Feet are placed by two-bone IK.
  gait(A, o, dt, T, sp) {
    const TAU = Math.PI * 2, run = Math.min(1, Math.max(0, (sp - 2.2) / 3.5)), g = Math.min(1, sp / 0.9), walking = sp > 0.15;
    const S = 0.5 + Math.min(1, sp / 7) * 0.9, beta = 0.62 - 0.24 * run, lift = 0.07 + 0.12 * run;
    if (walking) A.ph2 = ((A.ph2 || 0) + (A.M?.back || 1) * sp * dt / (2 * S) + 1) % 1;
    const ph = A.ph2 || 0, half = S * beta, legs = {}, n = {}, sw = {};
    let hipsY = 0.935 - 0.06 * run - (A.M?.bend || 0);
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
    if (A.vr < 2) return;
    A.blinkT = (A.blinkT ?? Math.random() * 3) - dt; if (A.blinkT < -0.14) A.blinkT = 1.8 + Math.random() * 4;
    const close = A.blinkT < 0 ? Math.sin(Math.PI * -A.blinkT / 0.14) : 0;
    A.sacT = (A.sacT ?? 0) - dt; if (A.sacT <= 0) { A.sacT = 0.6 + Math.random() * 2.2; A.sac = [(Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.15]; }
    let ey = A.sac[0], ex = A.sac[1];
    if (o.at) { const dx = o.at[0] - A.pos.x, dz = o.at[2] - A.pos.z; let a = Math.atan2(-dx, -dz) - A.yaw; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; ey = Math.max(-0.45, Math.min(0.45, a * 0.4)) + A.sac[0] * 0.3; ex = A.sac[1] * 0.4; }
    const ke = Math.min(1, dt * 30);
    for (const e of [B.eyeR, B.eyeL]) if (e) { e.rotation.y += (ey - e.rotation.y) * ke; e.rotation.x += (ex - e.rotation.x) * ke; }
    if (B.lid && A.vr === 4) B.lid.rotation.x = -A.lid * (0.06 + 0.94 * close) + Math.min(0, ex) * 0.4; else if (B.lid) B.lid.rotation.x = -0.08 - 0.9 * close + Math.min(0, ex) * 0.6;
    const talk = Math.max(o.talk || 0, o.pose === 'argue' ? 0.8 : o.pose === 'talk' ? 0.5 : 0);
    const open = talk > 0 ? talk * 0.16 * Math.abs(Math.sin(A.t * 9.3) * Math.sin(A.t * 2.7 + 1.1)) ** 0.6 : 0;
    if (B.jaw) B.jaw.rotation.x += (-open - B.jaw.rotation.x) * Math.min(1, dt * 25);
  }
  dispose() { this.g.scene.remove(this.root); }
}
const TMP = new THREE.Vector3();
