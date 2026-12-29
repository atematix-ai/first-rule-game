// Upgrades 28 and 29: the first-person arms and the guns, modelled in Blender (tools/blender/arms.py, guns.py) with
// their surface detail baked into one atlas each: colour, normal, and ao / roughness / metalness. Low quality takes
// the 512 px copies. Parts are named <group>__<part>.
import * as THREE from 'three/webgpu';
import { defineUp, upOn } from './upgrades.js';
defineUp('hands', '28 · الإيدان والأكمام', { desc: 'قفّازات كاملة بجلد وخياطة وثنيات عند المفاصل، وكمّ قماش بطيّات' });

export let ARMS = null, GUNS = null;
const TEX = {}; const mats = {};
async function geos(url) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const G = await new GLTFLoader().loadAsync(url), o = {}; G.scene.updateMatrixWorld(true);
  G.scene.traverse((m) => { if (m.isMesh) o[m.name] = m.geometry.clone().applyMatrix4(m.matrixWorld); }); return o;
}
export const texOf = (name) => TEX[name];
export async function atlas(name, low) {
  const L = new THREE.TextureLoader(), get = async (k) => { const t = await L.loadAsync(`assets/view/${low ? 's/' : ''}${name}_${k}.webp`); t.flipY = false; t.anisotropy = 4; if (k === 'col') t.colorSpace = THREE.SRGBColorSpace; return t; };
  const [col, nrm, orm] = await Promise.all(['col', 'nrm', 'orm'].map(get)); TEX[name] = { col, nrm, orm };
}
export async function loadBaked(low) {
  const one = async (name, set) => { try { const [g] = await Promise.all([geos(`assets/models/${name}.glb`), atlas(name, low)]); set(g); } catch (e) { console.warn('baked ' + name, e); } };
  await Promise.all([one('arms', (g) => { ARMS = g; }), one('guns', (g) => { GUNS = {}; for (const n in g) { const [w, p] = n.split('__'); (GUNS[w] ||= {})[p] = g[n]; } })]);
}
export function bakedMat(name) {
  if (mats[name]) return mats[name]; const t = TEX[name];
  const m = mats[name] = new THREE.MeshStandardNodeMaterial({ map: t.col, normalMap: t.nrm, roughnessMap: t.orm, metalnessMap: t.orm, aoMap: t.orm, roughness: 1, metalness: 1 }); m.aoMapIntensity = 0.9; return m;
}
defineUp('gunart', '29 · تفاصيل الأسلحة', { desc: 'أسلحة منحوتة بخامات محفورة: فولاذ مخدوش عند الحواف، ومقابض محببة، وخشب ونحاس، ومنزلق يتحرك مع الطلقة' });
// Puts the baked model over a gun built in code. The moving parts keep the record's own objects as anchors, so reloads,
// pumping and attachments work as before; the switch shows one model or the other.
export function sculpt(id, G, accent) {
  const B = GUNS?.[id]; if (!B || G.sculpt) return G; const m = bakedMat('guns'), old = [], neu = [];
  const mesh = (g, mt) => { const o = new THREE.Mesh(g, mt); o.userData.keep = true; o.castShadow = false; neu.push(o); return o; };
  const loose = new Set([G.mag, G.pump, G.barrels, G.drum, G.blade, G.bolt]);
  for (const c of G.gun.children) if (!loose.has(c)) old.push(c);
  G.gun.add(mesh(B.body, m)); if (B.glow) G.gun.add(mesh(B.glow, accent));
  if (B.slide) { G.slide = new THREE.Group(); G.slide.userData.keep = true; G.slide.add(mesh(B.slide, m)); if (B.slideglow) G.slide.add(mesh(B.slideglow, accent)); G.gun.add(G.slide); }
  for (const k of ['mag', 'pump']) if (B[k] && G[k]) {
    const a = G[k]; let h = a; if (a.isMesh) { h = new THREE.Group(); h.position.copy(a.position); h.rotation.copy(a.rotation); h.userData.keep = true; G.gun.remove(a); a.position.set(0, 0, 0); a.rotation.set(0, 0, 0); h.add(a); G.gun.add(h); G[k] = h; }
    old.push(...h.children); h.updateMatrix(); const o = mesh(B[k], m); o.matrixAutoUpdate = false; o.matrix.copy(h.matrix).invert(); h.add(o);
  }
  G.sculpt = (on) => { G.sculpted = on; for (const o of old) o.visible = !on; for (const o of neu) o.visible = on; };
  G.sculpt(upOn('gunart')); return G;
}
export const armsMat = () => bakedMat('arms');
