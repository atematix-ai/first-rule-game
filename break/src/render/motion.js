// Upgrade 11: motion blur (switch 'motion').
// Each pixel is smeared along the path it moved on screen since the last frame, as a film camera's shutter would
// record it: a 180° shutter at 24 frames a second, open for 1/48 s. The path is scaled from the real time between
// frames to that exposure, so the blur is the same at 30 or 120 fps; still shots are left exactly as they were
// (under half a pixel of motion the pixel is passed through untouched), and so are cuts (a teleport, a respawn,
// a cinematic cut: the frame after a jump is drawn sharp).
//  - High: the motion of the camera *and* of every object, from the scene's velocity buffer (the one the temporal
//    AA already uses). The particles write a mark there so the AA keeps their short flashes; that mark is taken
//    back out here, so a raindrop doesn't smear the wall behind it.
//  - Medium: no velocity buffer; the camera's own motion is rebuilt from the depth and last frame's camera.
//  - Low: off.
// The main subject stays sharp: the gun and hands (they move with the camera, so they have no motion of their
// own, and the background's blur never drags them along), and the aim point: the blur eases off toward the
// middle of the screen, so what you shoot at reads while the edges streak.
import * as THREE from 'three/webgpu';
import { Fn, uniform, uv, vec2, vec4, float, Loop, select, length, min, max, clamp, smoothstep, mix, getViewPosition, interleavedGradientNoise, screenCoordinate } from 'three/tsl';
import { defineUp } from './upgrades.js';

let GFX = null;
export const U_MOTION = defineUp('motion', '11 · Motion blur', { desc: 'Film-camera blur from camera and object motion; gun and aim point stay sharp; still frames untouched', onChange: () => GFX?.buildPost() });

const EXPOSURE = 1 / 48;          // 180° shutter at 24 fps
export const MB = { k: uniform(0), prevVP: uniform(new THREE.Matrix4()), curVP: uniform(new THREE.Matrix4()), size: uniform(new THREE.Vector2(1, 1)), aspect: uniform(1) };
const NEAR = 0.6;                 // metres: closer than this is the viewmodel (it's drawn scaled toward the eye)

// colNode: what to blur (sampled at offsets); depthNode: scene depth; velNode: the velocity buffer, or null
export function motionBlur(gfx, colNode, depthNode, velNode, n) {
  GFX = gfx;
  const projInv = uniform(gfx.cam.projectionMatrixInverse), camW = uniform(gfx.cam.matrixWorld);
  const viewDist = (u) => getViewPosition(u, depthNode.sample(u).r, projInv).z.negate();
  // the blur for the pixel at u, in UV (scaled to the film exposure, eased off toward the aim point, at most 48 px)
  const blurAt = (u) => {
    const vp = getViewPosition(u, depthNode.sample(u).r, projInv);
    // the camera's own part, from depth: where this surface was on screen last frame
    const wp = camW.mul(vec4(vp, 1));
    const a = MB.curVP.mul(wp), b = MB.prevVP.mul(wp);
    let v = a.xy.div(a.w).sub(b.xy.div(b.w)); // NDC per frame
    if (velNode) {
      // the velocity buffer, with the particles' mark taken out: they wrote (0.4, 0, 1) blended by their
      // strength k, so z holds k and xy = 0.4·k·x̂ + v·(1-k)
      const s = velNode.sample(u), kz = clamp(s.z, 0, 1);
      const vb = s.xy.sub(vec2(kz.mul(0.4), 0)).div(max(float(1).sub(kz), 1e-3));
      v = select(kz.greaterThan(0.9), v, vb); // under a solid particle: the camera's motion
    }
    const dC = length(u.sub(0.5).mul(vec2(MB.aspect, 1)));
    const b2 = v.mul(vec2(0.5, -0.5)).mul(MB.k).mul(mix(float(0.45), float(1), smoothstep(0.04, 0.32, dC)));
    const px = length(b2.mul(MB.size));
    const near = vp.z.negate().lessThan(NEAR);
    return { b: b2.mul(min(float(1), float(48).div(max(px, 1e-4)))), px: select(near, float(0), min(px, 48)) };
  };
  const vs = uniform(+(new URLSearchParams(location.search).get('mbview')) || 48); // debug: ?mbview=N, white = N px of blur
  gfx._mbView = Fn(() => { const k = blurAt(uv()).px.div(vs).min(1); return vec4(k, k, k, 1); })();
  return Fn(() => {
    const u = uv();
    const src = colNode.sample(u);
    const { b: b2, px: pxC } = blurAt(u);
    const out = vec4(0).toVar();
    const j = interleavedGradientNoise(screenCoordinate.xy).sub(0.5);
    const wsum = float(1).toVar(); out.assign(src);
    Loop(n, ({ i }) => {
      const t = float(i).add(0.5).add(j).div(n).sub(0.5);
      const q = u.add(b2.mul(t));
      const w = select(viewDist(q).lessThan(NEAR), float(0), float(1)); // never pull the gun into the background
      out.addAssign(colNode.sample(q).mul(w)); wsum.addAssign(w);
    });
    const blurred = out.div(wsum);
    return select(pxC.lessThan(0.5), src, blurred);
  })();
}

// before each frame: the camera now and a frame ago, and the exposure for this frame's time step
const _vp = new THREE.Matrix4(), _last = new THREE.Matrix4(), _lp = new THREE.Vector3(), _lq = new THREE.Quaternion(), _wp = new THREE.Vector3(), _wq = new THREE.Quaternion();
let have = false, hold = 0;
export function motionFrame(gfx) {
  const cam = gfx.cam; cam.updateMatrixWorld();
  _vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  const dt = Math.max(1 / 240, gfx.frameDt || 1 / 60);
  // a cut: moved more than 4 m, or turned more than 40°, since the last frame
  // (in world space: the camera hangs on the player's head, so its local position hardly ever changes)
  cam.getWorldPosition(_wp); cam.getWorldQuaternion(_wq);
  const cut = !have || _wp.distanceTo(_lp) > 4 || _wq.angleTo(_lq) > 0.7;
  MB.prevVP.value.copy(have ? _last : _vp); MB.curVP.value.copy(_vp);
  // the velocity buffer can lag a render behind a cut, so the next two renders after one stay sharp as well
  if (cut) hold = 3;
  MB.k.value = hold > 0 ? 0 : Math.min(2, EXPOSURE / dt); if (hold > 0) hold--;
  gfx.r.getDrawingBufferSize(MB.size.value); MB.aspect.value = MB.size.value.x / Math.max(1, MB.size.value.y);
  _last.copy(_vp); _lp.copy(_wp); _lq.copy(_wq); have = true;
}
export const MB_DEBUG = () => ({ k: MB.k.value, hold, have });
