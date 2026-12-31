// Upgrade 35: rain that stops at a roof (switch 'shelter').
// A picture of the level from above, one number per 0.5-1 m cell: the height of the highest solid thing there. A drop
// below that height is folded to nothing in the vertex stage, so no rain falls inside a hall or under a bridge, and
// the drops under cover cost nothing to fill. Built once per rainy level from the same boxes the player walks on, and
// again when a piece of the place falls, opens or appears (the slabs over the clock square).
import * as THREE from 'three/webgpu';
import { texture, uniform, vec2, step, mix, float } from 'three/tsl';
import { defineUp } from './upgrades.js';
const U = defineUp('shelter', '35 · المطر يقف تحت السقف', { desc: 'لا تسقط القطرات داخل المباني ولا تحت الأسقف' });
export function coverMap(parts, gone = new Set()) {
  const B = parts.filter((b) => !b.visualOnly && !b.sign && b.mat !== 'inv' && b.mat !== 'rail' && b.hx > 0.25 && b.hz > 0.25); if (!B.length) return null;
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; const ext = B.map((b) => { const c = Math.abs(Math.cos(b.yaw || 0)), s = Math.abs(Math.sin(b.yaw || 0)), ex = b.hx * c + b.hz * s, ez = b.hx * s + b.hz * c; x0 = Math.min(x0, b.x - ex); x1 = Math.max(x1, b.x + ex); z0 = Math.min(z0, b.z - ez); z1 = Math.max(z1, b.z + ez); return [ex, ez]; });
  const cell = Math.max(0.5, (x1 - x0) / 1024, (z1 - z0) / 1024), W = Math.ceil((x1 - x0) / cell), H = Math.ceil((z1 - z0) / cell), a = new Float32Array(W * H).fill(-1e4);
  B.forEach((b, i) => {
    if (b.grp && gone.has(b.grp)) return;
    const [ex, ez] = ext[i], c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0), top = b.y + b.hy;
    for (let j = Math.max(0, Math.floor((b.z - ez - z0) / cell)); j <= Math.min(H - 1, Math.floor((b.z + ez - z0) / cell)); j++) for (let k = Math.max(0, Math.floor((b.x - ex - x0) / cell)); k <= Math.min(W - 1, Math.floor((b.x + ex - x0) / cell)); k++) {
      const dx = x0 + (k + 0.5) * cell - b.x, dz = z0 + (j + 0.5) * cell - b.z; if (Math.abs(dx * c - dz * s) <= b.hx && Math.abs(dx * s + dz * c) <= b.hz && top > a[j * W + k]) a[j * W + k] = top;
    }
  });
  return { a, W, H, x0, z0, cell };
}
// 1 where a drop at world (x, y, z) is under the open sky, 0 under a roof
export function skyOver(parts) { // upgrade 51: the same picture for any number of points; .top: the height of the surface there
  const O = openSky(parts, null), f = (p) => (O.at ? mix(float(1), step(O.at(p.xz), p.y), U) : float(1)); f.top = O.at; f.change = (...a) => O.change(...a); return f;
}
export function openSky(parts, p) {
  const gone = new Set(parts.filter((b) => b.grp && b.off).map((b) => b.grp)), M = coverMap(parts, gone); if (!M) return { node: float(1), change() { } };
  const t = new THREE.DataTexture(M.a, M.W, M.H, THREE.RedFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  const at = (q) => texture(t, vec2(q.x.sub(M.x0).div(M.W * M.cell), q.y.sub(M.z0).div(M.H * M.cell))).level(0).r, top = p ? at(p.xz) : float(0);
  return { at, node: p ? mix(float(1), step(top, p.y), U) : float(1), change(id, act) { if (act === 'appear') gone.delete(id); else gone.add(id); clearTimeout(this.T); this.T = setTimeout(() => { M.a.set(coverMap(parts, gone).a); t.needsUpdate = true; }, 400); } };
}
