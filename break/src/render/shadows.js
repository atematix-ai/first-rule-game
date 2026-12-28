// Upgrade 6: soft shadows from the main light (switch 'shadows').
//  - Contact hardening: sharp where an object meets what it stands on, softer the further the shadow falls
//    from its caster (a light of finite size). The shadow map only allows depth comparisons here (WebGPU and
//    WebGL both bind it as a comparison texture), so the blocker search asks "is something more than 8 cm /
//    0.8 m / 3 m above me?" at a few points round the pixel; that gives the gap, the gap gives the penumbra
//    (about 3.5 cm of blur per metre of gap: a hazy sun, 2 degrees across), and a Vogel-disk filter of that
//    width does the rest.
//  - Objects shadow each other: clones, buildings, the bosses and the mission machinery also receive.
//  - The detail goes where the camera looks: the shadow box (a bit smaller than before, so its texels are
//    finer) sits ahead of the camera along its view instead of centred on it.
//  - No crawling edges: the box moves in whole shadow-map texels in the light's own frame, so a static
//    shadow never resamples differently from one frame to the next as you move.
import * as THREE from 'three/webgpu';
import { Fn, texture, vec2, float, uniform, screenCoordinate, interleavedGradientNoise, vogelDiskSample, clamp, max } from 'three/tsl';
import { defineUp, upOn } from './upgrades.js';

let WORLD = null;
defineUp('shadows', '6 · Soft shadows', { desc: 'Contact-hardening shadows, objects shadow each other, detail where you look, stable edges', onChange: (on) => WORLD && shadowSwitch(WORLD, on) });

const SH = { uvTexel: uniform(1 / 2048), mTexel: uniform(0.03), dpm: uniform(1 / 109), soft: uniform(0.035) };

function makeFilter(nSearch, nFilter) {
  return Fn(({ depthTexture, shadowCoord }) => {
    const cmp = (uv, z) => texture(depthTexture, uv).compare(z);
    const z = shadowCoord.z, phi = interleavedGradientNoise(screenCoordinate.xy).mul(6.28318530718);
    // blocker search, 8 texels round the pixel
    const Rs = SH.uvTexel.mul(8);
    let b1 = float(0), b2 = float(0), b3 = float(0);
    for (let i = 0; i < nSearch; i++) {
      const uv = shadowCoord.xy.add(vogelDiskSample(i, nSearch, phi).mul(Rs));
      b1 = b1.add(cmp(uv, z.sub(SH.dpm.mul(0.08))).oneMinus());
      b2 = b2.add(cmp(uv, z.sub(SH.dpm.mul(0.8))).oneMinus());
      b3 = b3.add(cmp(uv, z.sub(SH.dpm.mul(3.0))).oneMinus());
    }
    const any = max(b1, 0.5);
    const gap = float(0.15).add(b2.div(any).mul(1.2)).add(b3.div(any).mul(4.5)); // metres from receiver up to the blockers
    const rad = clamp(gap.mul(SH.soft).div(SH.mTexel), 0.6, 14).mul(SH.uvTexel);
    const phi2 = phi.add(1.7);
    let s = float(0);
    for (let i = 0; i < nFilter; i++) s = s.add(cmp(shadowCoord.xy.add(vogelDiskSample(i, nFilter, phi2).mul(rad)), z));
    return s.div(nFilter);
  });
}
const FILTER = { high: makeFilter(6, 12), mid: makeFilter(4, 8) };

// the world calls this once its sun exists; returns nothing, keeps what to restore
export function shadowSetup(W) {
  WORLD = W;
  const sun = W.sun; if (!sun || !sun.castShadow || !W.g.r.shadowMap.enabled) return; // low preset: no shadows at all
  const c = sun.shadow.camera;
  W.shadowHome = { half: c.right, pos: sun.position.clone(), tgt: sun.target.position.clone(), filter: sun.shadow.filterNode || null };
  shadowSwitch(W, upOn('shadows'));
}

export function shadowSwitch(W, on) {
  const sun = W.sun; if (!sun || !sun.castShadow || !W.shadowHome) return;
  const H = W.shadowHome, c = sun.shadow.camera, q = W.g.q;
  const half = on ? 24 : H.half;
  c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.updateProjectionMatrix();
  sun.shadow.filterNode = on ? (q.post === 'high' ? FILTER.high : FILTER.mid) : H.filter;
  sun.shadow.needsUpdate = true;
  SH.uvTexel.value = 1 / sun.shadow.mapSize.x; SH.mTexel.value = (2 * half) / sun.shadow.mapSize.x; SH.dpm.value = 1 / (c.far - c.near);
  if (!on && !W.night) { sun.position.copy(H.pos); sun.target.position.copy(H.tgt); }
  recvScan(W, on);
}
// receivers: everything that casts also receives (what was off before is marked, so off restores it). Run again
// now and then, for things a mission builds later (machinery, the System's halves)
export function recvScan(W, on = upOn('shadows')) {
  W.g.scene.traverse((o) => { if (!o.isMesh || !o.castShadow) return; if (!o.receiveShadow && !o.userData.recvUp) o.userData.recvUp = true; if (o.userData.recvUp && o.receiveShadow !== on) o.receiveShadow = on; });
}
// for meshes made later (clones as they spawn)
export function shadowRecv(mesh) { mesh.userData.recvUp = true; mesh.receiveShadow = upOn('shadows') && !!WORLD?.shadowHome; }

const _f = new THREE.Vector3(), _c = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
// per frame: put the box ahead of the camera and snap it to whole texels in the light's frame
export function shadowFollow(W, cam, off, dt = 0) {
  const sun = W.sun, c = sun.shadow.camera, half = c.right;
  // the light's direction stays what it was before this upgrade: at night presets the sun rises with the camera's
  // height (o.y + height). Only the height is eased (about 2 s), so a jump no longer swings every shadow.
  if (W.night) { const hy = Math.max(0, cam.position.y); W.shH = W.shH == null ? hy : W.shH + (hy - W.shH) * Math.min(1, dt * 0.5); off = [off[0], off[1] + W.shH, off[2]]; }
  cam.getWorldDirection(_f); _f.y = 0; if (_f.lengthSq() < 1e-6) _f.set(0, 0, -1); _f.normalize();
  _c.copy(cam.position).addScaledVector(_f, half * 0.35); _c.y = Math.max(0, cam.position.y - 1.6);
  _z.set(off[0], off[1], off[2]).normalize(); _x.crossVectors(UP, _z).normalize(); _y.crossVectors(_z, _x);
  const t = (2 * half) / sun.shadow.mapSize.x, px = _c.dot(_x), py = _c.dot(_y);
  _c.addScaledVector(_x, Math.round(px / t) * t - px).addScaledVector(_y, Math.round(py / t) * t - py);
  sun.target.position.copy(_c); sun.position.copy(_c).add(_z.multiplyScalar(Math.hypot(off[0], off[1], off[2])));
}
