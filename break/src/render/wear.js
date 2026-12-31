// Upgrade 45 (switch 'wear'): what weather and use do to brick, road and iron, from CC0 scans (see CREDITS.txt).
//  - painted and bare metal: real rust breaking out in blooms and running down, dull and rough, never metal; scratches through
//    the paint to bright steel;
//  - the road: worn asphalt with tyre marks and cracks over the plain one, in wide patches so it never repeats the same way;
//  - brick: a second, older brick for the built city, and soot and salt on every brick wall.
// Low quality reads one or two small pictures for this, the others also take relief and roughness from them.
import * as THREE from 'three/webgpu';
import { cameraViewMatrix, float, max, mix, mx_noise_float, normalWorld, normalize, oneMinus, positionWorld, select, smoothstep, texture, vec2, vec3, vec4 } from 'three/tsl';
import { defineUp } from './upgrades.js';
import { FAST } from './fast.js';
export const U_WEAR = defineUp('wear', '45 · صدأ وخدوش وأسفلت قديم', { desc: 'صدأ حقيقي وخدوش على الحديد، وأسفلت بآثار العجلات والشقوق، وطوب قديم عليه سخام وأملاح' });
const MEAN = { street: [0.1376, 0.1262, 0.1404], brick2: [0.126, 0.0504, 0.0196] }; // from tools/bake_wear.py
const files = {}, L = new THREE.TextureLoader();
function pic(f, srgb) {
  if (files[f]) return files[f]; const t = files[f] = L.load(new URL(`../../assets/photo/${FAST.on ? 's/' : ''}${f}`, import.meta.url).href); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = FAST.on ? 2 : 6; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
const face = () => { const a = normalWorld.abs(), p = positionWorld; return select(a.y.greaterThan(max(a.x, a.z)), p.xz, select(a.x.greaterThan(a.z), p.zy, p.xy)); };
const bend = (d) => { // a picture's relief in the world's frame, for the lit normal
  const a = normalWorld.abs(), top = a.y.greaterThan(max(a.x, a.z)), side = a.x.greaterThan(a.z), T = select(top, vec3(1, 0, 0), select(side, vec3(0, 0, 1), vec3(1, 0, 0))), B = select(top, vec3(0, 0, 1), vec3(0, 1, 0)); return cameraViewMatrix.mul(vec4(T.mul(d.x).add(B.mul(d.y)), 0)).xyz;
};
// how much rust and which scratches at this spot. amount: how far gone this kind of iron is
function iron(amount) {
  const u = face().div(1.7), fine = texture(pic('wear_m.webp'), u), wide = texture(pic('wear_m.webp'), vec2(u.x.mul(0.17), u.y.mul(0.11)).add(0.31)).r; // wide: slow blooms, stretched downwards
  const rust = smoothstep(0.62, 0.95, wide.mul(0.75).add(fine.r.mul(0.55)).add(amount)); return { rust, scr: smoothstep(0.35, 0.8, fine.g).mul(oneMinus(rust)), h: fine.b, u };
}
const IRON = { container: 0.06, steel: 0.05, paintm: -0.02, deck: 0, metal: 0.1, rail: 0.12, ribbed: 0.04 };
export function addWear(m, name) {
  if (IRON[name] != null) {
    const I = iron(IRON[name]), k = I.rust.mul(U_WEAR), s = I.scr.mul(U_WEAR), c0 = m.colorNode, r0 = m.roughnessNode || float(m.roughness), m0 = m.metalnessNode || float(m.metalness), rc = texture(pic('rust_c.webp', 1), I.u.mul(1.13)).rgb;
    m.colorNode = mix(mix(c0, vec3(0.6, 0.59, 0.57), s.mul(0.8)), rc.mul(1.25), k); m.roughnessNode = mix(mix(r0, float(0.28), s), float(0.94), k); m.metalnessNode = mix(mix(m0, float(1), s), float(0.04), k); if (m.emissiveNode) m.emissiveNode = m.emissiveNode.mul(oneMinus(k)); return;
  }
  if (name === 'asphalt') {
    const u = face().div(5.2), c = texture(pic('street_c.webp', 1), u).rgb, s = texture(pic('street_n.jpg'), u), where = smoothstep(-0.28, 0.12, mx_noise_float(positionWorld.mul(0.11).add(4.4))).mul(U_WEAR), rel = c.div(vec3(...MEAN.street)), r0 = m.roughnessNode, dry = smoothstep(0.16, 0.5, r0);
    m.colorNode = mix(m.colorNode, m.colorNode.mul(0.35).add(vec3(0.05, 0.05, 0.052).mul(mix(float(0.55), float(1), dry))).mul(rel.mul(rel).min(2.4)), where); m.roughnessNode = mix(r0, mix(r0, s.b.max(0.3), dry), where);
    if (m.normalNode) m.normalNode = mix(m.normalNode, normalize(m.normalNode.add(bend(s.xy.mul(2).sub(1).mul(1.3)).mul(dry))), where); return;
  }
  if (name === 'brick' || name === 'brickwin') m.colorNode = mix(m.colorNode, m.colorNode.mul(soot()).add(salt()), U_WEAR);
}
const wideMask = () => texture(pic('wear_m.webp'), face().mul(vec2(0.083, 0.045))).level(FAST.on ? 4 : 5).r; // one slow look at the rust picture serves as the map of the stains
const soot = () => mix(float(1.12), float(0.6), smoothstep(0.15, 0.62, wideMask())), salt = () => vec3(0.09, 0.085, 0.078).mul(smoothstep(0.7, 0.92, oneMinus(wideMask())).mul(oneMinus(smoothstep(0.3, 2.6, positionWorld.y))));
// low quality: the surface's own colour, worn
export function wearFast(name, c) {
  if (IRON[name] != null) { const I = iron(IRON[name]); return mix(mix(c, vec3(0.5, 0.5, 0.49), I.scr.mul(0.7).mul(U_WEAR)), texture(pic('rust_c.webp', 1), I.u.mul(1.13)).rgb.mul(1.3), I.rust.mul(U_WEAR)); }
  if (name === 'asphalt') { const p = positionWorld.xz, rel = texture(pic('street_c.webp', 1), p.div(5.2)).rgb.div(vec3(...MEAN.street)), where = smoothstep(0.32, 0.6, texture(pic('wear_m.webp'), p.mul(0.013)).b).mul(U_WEAR); return c.mul(mix(vec3(1), rel.mul(rel).min(2.4), where)); }
  if (name === 'brick' || name === 'brickwin') return mix(c, c.mul(soot()).add(salt()), U_WEAR);
  return c;
}
// the built city's brick: the older one, tinted by its building
export const oldBrick = (tone, own) => mix(own, texture(pic('brick2_c.webp', 1), face().div(2.9)).rgb.div(vec3(...MEAN.brick2)).min(3).mul(tone).mul(soot()), U_WEAR);
