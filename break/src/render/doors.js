// Upgrade 40: the gates of the districts are real doors. Two leaves with panels, ribs, hinges and handles; the bolt draws
// back, the lamp over them turns from red to green, then they swing away from you and stay open. The lock gate of the
// port is ribbed and striped but still rises. Collision is untouched: it opens on the same tick as before.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit } from './decos.js';
import { defineUp, upOn } from './upgrades.js';
const ALL = new Set();
const show = (G) => { const on = upOn('realdoors'); G.fancy.visible = on; for (const m of G.plain) m.visible = !on && !G.opened; };
defineUp('realdoors', '40 · أبواب حقيقية', { desc: 'بوّابات بضلفتين ومفصّلات ومقابض: ينسحب القفل ثم تنفتح أمامك بدل أن ترتفع', onChange: () => { for (const G of ALL) show(G); } });
const SPEC = { l_door: 'opera', c_gate: 'iron', t_gate: 'iron', gate: 'lock' };
function mesh(view, K, into) { const by = {}; for (const p of K.parts) (by[p.m] ||= []).push(p.g); for (const [k, L] of Object.entries(by)) { const m = new THREE.Mesh(mergeGeometries(L), view.dmat(k)); m.castShadow = k !== 'glow'; m.receiveShadow = true; into.add(m); } }
// one leaf: hinge at x 0, reaching to x = s * w
function leaf(kind, s, w, h, d) {
  const K = new Kit(), X = (x) => s * x;
  if (kind === 'opera') {
    K.box(w - 0.02, h, 0.14, X(w / 2), h / 2, 0, 'wood', '#4e2616');
    for (const z of [-1, 1]) {
      for (const [y, ph] of [[0.62, 0.86], [2.3, 2.1], [h - 0.72, 0.96]]) { K.box(w - 0.5, ph, 0.05, X(w / 2), y, z * 0.085, 'wood', '#6a3520'); K.box(w - 0.8, ph - 0.3, 0.05, X(w / 2), y, z * 0.115, 'wood', '#7c4128'); for (const q of [-1, 1]) { K.box(w - 0.5, 0.035, 0.03, X(w / 2), y + q * ph / 2, z * 0.115, 'paintm', '#b8893a'); K.box(0.035, ph, 0.03, X(w / 2) + q * (w - 0.5) / 2, y, z * 0.115, 'paintm', '#b8893a'); } }
      K.cyl(0.028, 0.028, 1.1, 10, X(w - 0.17), 1.45, z * 0.2, 'paintm', '#d0a048'); for (const q of [-0.5, 0.5]) K.box(0.07, 0.07, 0.16, X(w - 0.17), 1.45 + q, z * 0.13, 'paintm', '#d0a048');
      K.box(w - 0.08, 0.3, 0.02, X(w / 2), 0.17, z * 0.09, 'paintm', '#9a7434');
    }
  } else {
    K.box(w - 0.02, h, 0.1, X(w / 2), h / 2, 0, 'metal', '#59636a');
    for (const z of [-1, 1]) {
      for (const y of [0.09, h * 0.34, h * 0.64, h - 0.09]) K.box(w - 0.02, 0.18, 0.09, X(w / 2), y, z * 0.09, 'paintm', '#33393e'); for (const x of [0.09, w / 2, w - 0.1]) K.box(0.17, h, 0.08, X(x), h / 2, z * 0.09, 'paintm', '#33393e');
      for (let x = 0.25; x < w; x += 0.42) for (const y of [0.09, h * 0.34, h * 0.64, h - 0.09]) K.cyl(0.024, 0.028, 0.03, 6, X(x), y, z * 0.145, 'paintm', '#79828a', Math.PI / 2);
      for (let i = 0; i < Math.floor(w / 0.36); i++) K.box(0.17, 0.34, 0.02, X(0.22 + i * 0.36), h * 0.49, z * 0.056, 'paint', i % 2 ? '#c8891e' : '#1b1c1e', 0, 0, 0.5);
      for (let i = 1; i < 6; i++) K.box(0.03, h * 0.2, 0.03, X(w * 0.27 + (i - 3) * 0.17), h * 0.8, z * 0.085, 'paintm', '#1c1f22');
      K.box(0.07, 0.5, 0.07, X(w - 0.3), 1.2, z * 0.2, 'paintm', '#a8adb0'); for (const q of [-0.22, 0.22]) K.box(0.06, 0.06, 0.12, X(w - 0.3), 1.2 + q, z * 0.15, 'paintm', '#a8adb0');
    }
  }
  for (const y of [0.5, h / 2, h - 0.5]) K.cyl(0.07, 0.07, 0.36, 10, X(0.02), y, 0, 'paintm', kind === 'opera' ? '#b8893a' : '#23282c'); return K;
}
export function dressDoors(view) {
  ALL.clear();
  for (const [name, kind] of Object.entries(SPEC)) {
    const G = view.groups[name]; if (!G || G.fire || !G.size.x) continue; const w = G.size.x, h = G.size.y, d = G.size.z; if (d > w) continue; const F = G.fancy = new THREE.Group(); G.plain = [...G.obj.children];
    if (kind === 'lock') {
      const K = new Kit(); K.box(w, h, d * 0.7, 0, h / 2, 0, 'steel', '#4a5a6a'); const n = Math.round(w / 2.4);
      for (const z of [-1, 1]) { for (let i = 0; i <= n; i++) K.box(0.26, h, 0.36, (i / n - 0.5) * (w - 0.3), h / 2, z * d * 0.42, 'paintm', '#36434f'); for (let y = 1.6; y < h; y += 2.4) K.box(w, 0.22, 0.3, 0, y, z * d * 0.4, 'paintm', '#3d4b58'); for (let i = 0; i < w / 0.9; i++) K.box(0.42, 0.62, 0.05, -w / 2 + 0.45 + i * 0.9, 0.5, z * d * 0.63, 'paint', i % 2 ? '#d09a22' : '#1d1e20', 0, 0, 0.5); }
      mesh(view, K, F);
    } else {
      const top = kind === 'opera' ? '#3a1c10' : '#2b3034', K = new Kit(), g = 0.02; K.box(w + 0.5, 0.34, d + 0.25, 0, h + 0.17, 0, kind === 'opera' ? 'wood' : 'paintm', top); for (const s of [-1, 1]) K.box(0.26, h, d + 0.2, s * (w / 2 + 0.12), h / 2, 0, kind === 'opera' ? 'wood' : 'paintm', top); mesh(view, K, F);
      G.leaves = [-1, 1].map((s) => { const P = new THREE.Group(); P.position.x = s * (w / 2 - g); mesh(view, leaf(kind, -s, w / 2 - g, h, d), P); F.add(P); return P; });
      const B = new Kit(); if (kind === 'opera') B.box(1.5, 0.1, 0.1, 0, 1.9, 0.24, 'paintm', '#d0a048'); else { B.box(1.7, 0.2, 0.12, 0, h * 0.42, 0.24, 'paintm', '#8a9298'); B.box(0.4, 0.5, 0.2, 0, h * 0.42, 0.22, 'paintm', '#20252a'); } G.bolt = new THREE.Group(); mesh(view, B, G.bolt); F.add(G.bolt);
      G.lamps = ['#ff2a14', '#2aff6a'].map((c, i) => { const L = new Kit(); L.box(0.5, 0.12, 0.08, 0, h + 0.17, d / 2 + 0.16, 'glow', c); const o = new THREE.Group(); mesh(view, L, o); o.visible = !i; F.add(o); return o; });
    }
    G.obj.add(F); ALL.add(G); show(G);
  }
}
// opening: true while this file moves it (the leaves keep moving even when the switch is off, so a later switch-on is right)
export const swings = (G) => !!G.leaves && upOn('realdoors');
export function swing(G, t) {
  const b = Math.min(1, t / 0.35), k = Math.min(1, Math.max(0, (t - 0.3) / 1.7)), e = k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2, a = e * 1.72 + Math.sin(k * Math.PI * 3) * 0.02 * (1 - k); G.opened = true;
  G.bolt.position.x = b * 0.9; G.bolt.visible = b < 1; G.lamps[0].visible = b < 1; G.lamps[1].visible = b >= 1; G.leaves[0].rotation.y = a; G.leaves[1].rotation.y = -a; return k >= 1;
}
