// Upgrade 7: planar reflection (switch 'planar').
// The flat, shiny surfaces here are the floors you stand on: the wet market street and roofs at night, the opera's
// polished marble, the metro's glazed tiles, the steel decks, and the flood water. Each frame the scene is drawn
// once more, at half resolution, from the camera mirrored in the floor plane under the player (or the water's
// surface when the flood is up), clipped at that plane. The floor materials then take that true reflection:
//  - by Fresnel (Schlick, F0 4 %, water 2 %): faint at your feet, strong toward the horizon;
//  - bent by the surface's own bumps and ripples (the same normal the lighting uses);
//  - blurred by roughness (the mip chain of the reflection, sharp below roughness 0.05), fading out above 0.5;
//  - only where the surface really lies in that plane (flat, within 3-6 cm of it). Everywhere else nothing changes.
// It replaces the screen-space reflection on those pixels (high), which could only show what was on screen.
// Low quality: off (no extra render).
import * as THREE from 'three/webgpu';
import { texture, uniform, vec2, vec4, float, mix, smoothstep, oneMinus, abs, clamp, screenUV, positionWorld, normalWorldGeometry, normalViewGeometry, normalView, cameraPosition, output, roughness, metalness, normalize, mrt, pow } from 'three/tsl';
import { defineUp, upOn } from './upgrades.js';
import { FAST } from './fast.js';
import { STREET, U_STREET } from './wetstreet.js';

export const U_PLANAR = defineUp('planar', '7 · Planar reflection', { desc: 'True mirror reflections on flat shiny floors and water: Fresnel, rippled, blurred by roughness' });
const PL = { h: uniform(0), on: uniform(0), inRefl: uniform(0) };
export const U_MIRROR = () => PL.on.mul(U_PLANAR); // 1 while a true mirror of the floor is being drawn
const DUMMY = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); DUMMY.needsUpdate = true;
const RT = new THREE.RenderTarget(2, 2, { type: THREE.HalfFloatType });
RT.texture.name = 'planar'; RT.texture.minFilter = THREE.LinearMipmapLinearFilter; RT.texture.generateMipmaps = true;
const TEX = texture(RT.texture), VP = uniform(new THREE.Matrix4());
// low quality (upgrade 46): the mirror picture at this spot, looked up through the camera it was drawn with, so a picture one frame old
// still sits right. a: 1 where there is one
export function quickMirror(bend, lod) {
  const q = VP.mul(vec4(positionWorld, 1)), u = vec2(q.x.div(q.w), q.y.div(q.w).negate()).mul(0.5).add(0.5), k = PL.on.mul(oneMinus(PL.inRefl)).mul(U_STREET).mul(oneMinus(smoothstep(0.03, 0.06, abs(positionWorld.y.sub(PL.h)))));
  return vec4(TEX.sample(clamp(u.add(bend), 0.002, 0.998)).level(lod).rgb, k);
}

// a floor material takes the reflection (f0: reflectance at normal incidence)
export function addPlanar(m, f0 = 0.04) {
  const nG = normalViewGeometry, nB = normalView; // normalView here is the lit normal, bumps and ripples included
  const flat = smoothstep(0.9, 0.97, normalWorldGeometry.y);
  const inPlane = oneMinus(smoothstep(0.03, 0.06, abs(positionWorld.y.sub(PL.h))));
  const gloss = oneMinus(smoothstep(0.08, 0.5, roughness));
  const mask = U_PLANAR.mul(PL.on).mul(oneMinus(PL.inRefl)).mul(flat).mul(inPlane).mul(gloss);
  const cosT = clamp(normalize(cameraPosition.sub(positionWorld)).y, 0, 1);
  const wetK = U_STREET.mul(STREET.damp).mul(oneMinus(smoothstep(0.1, 0.36, roughness))), F = mix(float(f0).add(float(1 - f0).mul(pow(oneMinus(cosT), 5))), float(0.12).add(float(0.88).mul(pow(oneMinus(cosT), 3.2))), wetK.mul(f0 < 0.03 ? 0 : 1)); // upgrade 46: standing water in the street holds the lights from further up
  const bend = nB.xy.sub(nG.xy).mul(0.12); // the tilt of bumps and ripples shifts what they mirror
  const lod = clamp(roughness.sub(0.05).mul(9), 0, 5); // polished stays crisp, satin goes soft
  const refl = TEX.sample(screenUV.flipX().add(vec2(bend.x.negate(), bend.y))).level(lod);
  m.outputNode = vec4(mix(output.rgb, refl.rgb, F.mul(mask)), output.a);
  // high quality: tell the screen-space reflection to leave these pixels to the mirror (rough = 1 there)
  m.mrtNode = mrt({ mr: vec2(metalness, mix(roughness, float(1), mask)) });
}

// which plane: the floor the player stands on (held steady for 0.25 s, so stairs don't make it flicker), or the
// flood water when it is up near that floor
const T = { floor: 0, cand: null, held: 0 };
export function planarTrack(body, water, dt) {
  if (body?.onGround) {
    const y = body.p[1];
    if (T.cand == null || Math.abs(y - T.cand) > 0.01) { T.cand = y; T.held = 0; } else T.held += dt;
    if (T.held >= 0.25) T.floor = T.cand;
  }
  let h = T.floor;
  if (water?.visible) { const wy = water.position.y; if (wy > h - 2.5 && wy < h + 1) h = wy; }
  PL.h.value = h;
}

const vcam = new THREE.PerspectiveCamera();
const _n = new THREE.Vector3(0, 1, 0), _p = new THREE.Vector3(), _c = new THREE.Vector3(), _v = new THREE.Vector3(), _t = new THREE.Vector3(), _l = new THREE.Vector3();
const _r = new THREE.Matrix4(), _pl = new THREE.Plane(), _cp = new THREE.Vector4(), _q = new THREE.Vector4(), _sz = new THREE.Vector2();
// The oblique near plane wrecks the far plane, so three's own culling lets almost everything through: cull here
// with the plain mirrored frustum (to 120 m) and skip what would be under ~1.2 % of the view (the mirror is half
// resolution and mostly blurred or fogged there).
const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _vp = new THREE.Matrix4(), _s = new THREE.Sphere(), _cull = [];
function cullFor(scene, h, tiny = 0.012) {
  const cam0 = vcam.userData.plain; _vp.multiplyMatrices(cam0.projectionMatrix, vcam.matrixWorldInverse); _fr.setFromProjectionMatrix(_vp, vcam.coordinateSystem);
  scene.traverseVisible((o) => {
    if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
    if (o.frustumCulled === false) { if (tiny > 0.012 && o.material?.transparent) { o.visible = false; _cull.push(o); } return; } // the quick mirror skips rain and smoke
    const g = o.geometry; if (!g?.attributes?.position) return; if (!g.boundingSphere) g.computeBoundingSphere(); if (!(g.boundingSphere.radius >= 0)) return;
    _s.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
    const d = _s.center.distanceTo(vcam.position);
    // below the floor (clipped anyway), outside the mirrored view, or too small to matter in it
    if (_s.center.y + _s.radius < h || !_fr.intersectsSphere(_s) || _s.radius < d * tiny) { o.visible = false; _cull.push(o); }
  });
}
// before the frame: draw the mirrored view (same construction as three's ReflectorNode, oblique near plane)
export function planarRender(gfx, sun) {
  const quick = FAST.on, on = quick ? U_STREET.value > 0.5 && STREET.damp.value > 0.3 : !gfx.small && U_PLANAR.value > 0.5, cam = gfx.cam, r = gfx.r;
  if (quick && on && PL.on.value && !gfx.still && (gfx._mt = (gfx._mt || 0) + 1) % ((gfx.gov?.k ?? 1) < 0.85 ? 3 : 2)) return; // every other frame is enough, every third when the machine struggles
  const h = PL.h.value;
  cam.updateMatrixWorld(); _c.setFromMatrixPosition(cam.matrixWorld);
  if (!on || _c.y < h + 0.05) { PL.on.value = 0; return; }
  r.getDrawingBufferSize(_sz); const part = quick ? 0.3 : 0.5, w = Math.max(2, Math.round(_sz.x * part)), hh = Math.max(2, Math.round(_sz.y * part));
  if (RT.width !== w || RT.height !== hh) RT.setSize(w, hh);
  _p.set(_c.x, h, _c.z);
  _v.subVectors(_p, _c).reflect(_n).negate().add(_p);
  _r.extractRotation(cam.matrixWorld); _l.set(0, 0, -1).applyMatrix4(_r).add(_c);
  _t.subVectors(_p, _l).reflect(_n).negate().add(_p);
  vcam.position.copy(_v); vcam.up.set(0, 1, 0).applyMatrix4(_r).reflect(_n); vcam.lookAt(_t);
  vcam.near = cam.near; vcam.far = Math.min(cam.far, quick ? 400 : 160); vcam.layers.mask = cam.layers.mask; vcam.coordinateSystem = cam.coordinateSystem;
  vcam.updateMatrixWorld();
  const plain = vcam.userData.plain ||= new THREE.PerspectiveCamera(); plain.fov = cam.fov; plain.aspect = cam.aspect; plain.near = 0.1; plain.far = quick ? 90 : 120; plain.updateProjectionMatrix();
  const P = vcam.projectionMatrix; P.copy(cam.projectionMatrix); P.elements[8] *= -1; P.elements[12] *= -1; VP.value.multiplyMatrices(P, vcam.matrixWorldInverse);
  _pl.setFromNormalAndCoplanarPoint(_n, _p.set(_c.x, h + 0.03, _c.z)).applyMatrix4(vcam.matrixWorldInverse); // 3 cm up: the floor itself is cut away
  _cp.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant);
  _q.set((Math.sign(_cp.x) + P.elements[8]) / P.elements[0], (Math.sign(_cp.y) + P.elements[9]) / P.elements[5], -1, (1 + P.elements[10]) / P.elements[14]);
  _cp.multiplyScalar(1 / _cp.dot(_q));
  P.elements[2] = _cp.x; P.elements[6] = _cp.y; P.elements[10] = r.coordinateSystem === THREE.WebGPUCoordinateSystem ? _cp.z : _cp.z + 1; P.elements[14] = _cp.w;
  vcam.projectionMatrixInverse.copy(P).invert();
  // the gun and hands ride on the camera: not in the floor. The sun's shadow map is from this frame already.
  const hidden = cam.children.filter((o) => o.visible); hidden.forEach((o) => { o.visible = false; });
  const auto = sun?.shadow ? sun.shadow.autoUpdate : null; if (sun?.shadow) sun.shadow.autoUpdate = false;
  cullFor(gfx.scene, h, quick ? (upOn('lod') ? 0.045 : 0.03) : 0.012);
  TEX.value = DUMMY; PL.inRefl.value = 1;
  const prev = r.getRenderTarget(); r.setRenderTarget(RT); r.render(gfx.scene, vcam); r.setRenderTarget(prev);
  PL.inRefl.value = 0; TEX.value = RT.texture; PL.on.value = 1;
  if (sun?.shadow) sun.shadow.autoUpdate = auto; hidden.forEach((o) => { o.visible = true; });
  for (const o of _cull) o.visible = true; _cull.length = 0;
}
