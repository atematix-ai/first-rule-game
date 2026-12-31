// Upgrade 52 (switch 'lod'): the same picture for less work.
//  - what stands nearest is drawn first and the sky last, so nothing hidden is ever coloured in (it was: the sky came first);
//  - the city's small pieces are left out once they would be smaller than a couple of pixels (cityinst.js), and rooms behind
//    windows give way to plain lit glass a little earlier;
//  - things too small to see from here are skipped whole: loose props, wall trims, boxes;
//  - the mirror in the wet street skips what would be a dot in it (planar.js);
//  - low quality, and only where frames still come late at three quarters of the resolution: one costly effect at a time is
//    let go for this visit (not remembered), before the picture is made any coarser.
import * as THREE from 'three/webgpu';
import { defineUp, setUp, upOn } from './upgrades.js';
import { FAST } from './fast.js';
let W = null; const HID = new Set(), C = new THREE.Vector3();
defineUp('lod', '52 · نفس الصورة بجهد أقل', { desc: 'ترتيب الرسم من القريب إلى البعيد، وترك ما لا يُرى لصغره، لتشغيل أسرع', onChange: () => W && lodOrder(W) });
export function lodOrder(world) { // when a place opens
  W = world; const on = upOn('lod'); HID.forEach((o) => { o.layers.enable(0); }); HID.clear(); T = 0;
  if (world.sky) world.sky.renderOrder = on ? 900 : 0;
  world.g.cam.traverse((o) => { if (o.isMesh && !o.material?.transparent && (o.userData.ro ??= o.renderOrder) === 0) o.renderOrder = on ? -10 : 0; });
}
let T = 0;
export function lodTick(world, cam, dt) { // a few times a second: single things under about two pixels
  if (W !== world || !upOn('lod') || (T -= dt) > 0) return; T = 0.25; const px = 2 * 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(200, innerHeight * (FAST.on ? 0.7 : 1));
  world.root.traverse((o) => {
    if (!o.isMesh || o.userData.city || o.isInstancedMesh || o.isSkinnedMesh || o.frustumCulled === false || !o.geometry.attributes.position) return; const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
    const r = g.boundingSphere.radius; if (!(r < 3)) return; const d = C.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld).distanceTo(cam.position), out = r * 2 * o.matrixWorld.getMaxScaleOnAxis() < d * px;
    if (out !== HID.has(o)) { if (out) { HID.add(o); o.layers.disable(0); } else { HID.delete(o); o.layers.enable(0); } }
  });
}
const SHED = ['contact', 'beams', 'wetstreet', 'rainlens'];
export function shed(tell) { if (!FAST.on) return false; const id = SHED.find((x) => upOn(x)); if (!id) return false; setUp(id, false, false); tell?.(id); return true; }
