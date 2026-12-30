// Upgrade 37: mirrors that show the place you are in (switch 'roommirror').
// While a mirror is within reach, the view round the camera is drawn into a small cube, one side a frame, and the
// mirrors look it up along the reflected ray. Two cubes take turns, so a mirror never reads the one being drawn and
// always shows a finished picture. Low quality: off (no extra render); the mirrors keep the sky they had.
import * as THREE from 'three/webgpu';
import { cubeTexture, uniform, reflectVector, vec3, oneMinus } from 'three/tsl';
import { defineUp } from './upgrades.js';
const U = defineUp('roommirror', '37 · مرايا البرج الحقيقية', { desc: 'تعكس المرايا المكان والأعداء من حولك بدل سماء ثابتة. على الجودة المتوسطة والعالية' });
const READY = uniform(0), cams = [], NEAR = 24;
let rts = null, TEX = null, front = 0, side = -1, spots = [], wait = 0;
const make = () => { if (!rts) { rts = [0, 1].map(() => new THREE.CubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter })); for (const rt of rts) cams.push(new THREE.CubeCamera(0.15, 90, rt)); TEX = cubeTexture(rts[0].texture, reflectVector); } return TEX; };
export function roomMirror(m, tint) { // the mirror material: its metal goes dark as the true picture comes in
  const on = U.mul(READY), t = vec3(tint); m.colorNode = t.mul(oneMinus(on)); m.emissiveNode = make().rgb.min(6).mul(t).mul(on).mul(1.15); return m;
}
export function mirrorPlaces(parts) { spots = parts.filter((b) => !b.visualOnly && b.mat === 'mirror' || b.kind === 'panelmirror' || b.kind === 'throne').map((b) => [b.x, b.y, b.z]); side = -1; READY.value = 0; wait = 0; }
export function mirrorRender(gfx, sun) {
  if (gfx.small || U.value < 0.5 || !rts || !spots.length) return;
  const r = gfx.r, C = gfx.cam, e = C.matrixWorld.elements, back = 1 - front, cc = cams[back];
  if (side < 0) {
    if (wait-- > 0) return; wait = 0;
    if (!spots.some((s) => Math.hypot(s[0] - e[12], s[1] - e[13], s[2] - e[14]) < NEAR)) { READY.value = 0; wait = 6; return; }
    cc.position.set(e[12], e[13], e[14]); cc.updateMatrixWorld(true); if (cc.coordinateSystem !== r.coordinateSystem) { cc.coordinateSystem = r.coordinateSystem; cc.updateCoordinateSystem(); } side = 0;
  }
  const hidden = C.children.filter((o) => o.visible), auto = sun?.shadow ? sun.shadow.autoUpdate : null, prev = r.getRenderTarget(), face = r.getActiveCubeFace?.() ?? 0;
  for (const o of hidden) o.visible = false; if (sun?.shadow) sun.shadow.autoUpdate = false;
  const n = READY.value ? 1 : 6; // the first time all six at once, so a mirror is never half drawn
  for (let i = 0; i < n && side < 6; i++, side++) { r.setRenderTarget(rts[back], side); r.render(gfx.scene, cc.children[side]); }
  r.setRenderTarget(prev, face); if (sun?.shadow) sun.shadow.autoUpdate = auto; for (const o of hidden) o.visible = true;
  if (side >= 6) { side = -1; front = back; TEX.value = rts[front].texture; READY.value = 1; wait = 2; }
}
export const mirrorState = () => ({ rts: !!rts, side, front, spots: spots.length, wait, ready: READY.value, on: U.value }); // tools
