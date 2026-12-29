// A lighter copy of a model for far away: vertices that share a small cube become one, and triangles that
// collapse are dropped. Colours, skin weights and every other attribute come from the vertex kept.
// Upgrade 21 (switch 'farlite'): people and copies beyond a few metres, and the guns in people's hands, use it. At those
// sizes the picture is the same; the work for the graphics card is several times less.
import * as THREE from 'three';
import { defineUp, upOn } from './upgrades.js';
defineUp('farlite', '21 · نماذج أخفّ للبعيد', { desc: 'الأشخاص البعيدون بتفاصيل أقل، لتشغيل أسرع' });
const DONE = new WeakMap();
export function lite(geo, cell) {
  let L = DONE.get(geo); if (L) return L; const T = geo.userData.uvkey ? geo.attributes.uv : null; // a model with a picture: do not join points from different parts of it
  const P = geo.attributes.position, N = geo.attributes.normal, ix = geo.index, n = ix ? ix.count : P.count, at = (i) => (ix ? ix.getX(i) : i), map = new Map(), keep = [], sum = [], tris = [], C = geo.attributes.color, key = (v) => { const q = (x) => Math.round(x / cell), o = N ? (Math.abs(N.getY(v)) > 0.7 ? 1 : 0) + (N.getZ(v) > 0 ? 2 : 0) + (N.getX(v) > 0 ? 4 : 0) : 0; return q(P.getX(v)) + ',' + q(P.getY(v)) + ',' + q(P.getZ(v)) + ',' + o * (cell > 0.02 ? 0 : 1) + (C ? ',' + Math.round((C.getX(v) + 3 * C.getY(v) + 7 * C.getZ(v)) * 6) : '') + (T ? ',' + Math.round(T.getX(v) * 24) + ',' + Math.round(T.getY(v) * 24) : ''); };
  const pos = new Map(), cube = (v) => [0, 1, 2].map((a) => Math.round(P.getComponent(v, a) / cell)).join();
  const id = (v) => { const k = key(v); let i = map.get(k); if (i == null) { i = keep.length; map.set(k, i); keep.push(v); sum.push([0, 0, 0, 0, 0, 0, 0]); } const s = sum[i]; s[0]++; if (N) { s[4] += N.getX(v); s[5] += N.getY(v); s[6] += N.getZ(v); } return i; };
  const mean = (v) => { const k = cube(v); let m = pos.get(k); if (!m) pos.set(k, (m = [0, 0, 0, 0])); m[0]++; m[1] += P.getX(v); m[2] += P.getY(v); m[3] += P.getZ(v); };
  for (let i = 0; i < n; i++) mean(at(i));
  for (let i = 0; i < n; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2), A = cube(a), B = cube(b), D = cube(c); if (A === B || B === D || A === D) continue; tris.push(id(a), id(b), id(c)); }
  const g = new THREE.BufferGeometry(); for (const [name, a] of Object.entries(geo.attributes)) { const T = a.array.constructor, s = a.itemSize, out = new T(keep.length * s); keep.forEach((v, i) => { for (let k = 0; k < s; k++) out[i * s + k] = a.array[(a.isInterleavedBufferAttribute ? v * a.data.stride + a.offset : v * s) + k]; }); g.setAttribute(name, new a.constructor(out, s, a.normalized)); }
  keep.forEach((v, i) => { const m = pos.get(cube(v)), s = sum[i], l = Math.hypot(s[4], s[5], s[6]) || 1; g.attributes.position.setXYZ(i, m[1] / m[0], m[2] / m[0], m[3] / m[0]); if (N) g.attributes.normal.setXYZ(i, s[4] / l, s[5] / l, s[6] / l); });
  g.setIndex(tris); DONE.set(geo, g); return g;
}
// swap one mesh between its full and light geometry; a band of 1.5 m keeps it from flickering at the edge
export function lod(mesh, d, near, cell) {
  const full = (mesh.userData.full ||= mesh.geometry), was = mesh.geometry !== full, far = upOn('farlite') && d > near + (was ? -1.5 : 0); if (far !== was) mesh.geometry = far ? lite(full, cell) : full;
}
