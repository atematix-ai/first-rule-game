// The city at night: door and window frames, building trim, and furniture for the hospital, station, stores, bank, press and lab.
// Same contract as decos.js. 'gapframe' and 'housetrim' belong to upgrade 17 (o.up = 'street'); the rest is plain furniture.
import * as THREE from 'three/webgpu';
const h01 = (a, b = 0) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
const STEEL = '#8d979b', DARK = '#23282b';
export const DECO7 = {
  // a frame round a doorway or a broken window; local x along the wall, z through it. o.w width, o.k 'd'|'w', o.t wall thickness
  gapframe(K, o) {
    const w = o.w, t = (o.t || 0.3) + 0.1, door = o.k === 'd', y0 = door ? 0 : 1.0, y1 = door ? 2.4 : 2.3, c = o.col || (h01(o.x, o.z) > 0.5 ? '#4a3426' : '#39434a'), m = 'paint';
    for (const s of [-1, 1]) K.box(0.1, y1 - y0, t, s * (w / 2 - 0.02), (y0 + y1) / 2, 0, m, c); K.box(w + 0.16, 0.12, t, 0, y1 + 0.02, 0, m, c);
    if (door) { K.box(w, 0.03, t, 0, 0.015, 0, 'metal', '#4a4e50'); if (w < 2.2 && h01(o.z, o.x) > 0.45) { K.box(w - 0.14, y1 - 0.1, 0.05, w / 2 - 0.08, y1 / 2, (w - 0.14) / 2 + t / 2, m, c, 0, Math.PI / 2, 0); K.box(0.05, 0.05, 0.16, w / 2 - 0.08, 1.05, w - 0.35 + t / 2, 'metal', '#b09a60'); } }
    else { K.box(w + 0.24, 0.07, t + 0.14, 0, y0 + 0.02, 0, 'concrete', '#a8a298'); K.box(0.05, y1 - y0, 0.06, (h01(o.x) - 0.5) * 0.2, (y0 + y1) / 2, 0, m, c);
      for (let i = 0; i < 5; i++) { const g = new THREE.BufferGeometry(), a = h01(o.x + i, o.z), sx = (i % 2 ? 1 : -1) * (w / 2 - 0.08), top = i > 2, L = 0.25 + a * 0.4, yy = top ? y1 - 0.05 : y0 + 0.06, k = top ? -1 : 1; g.setAttribute('position', new THREE.Float32BufferAttribute([sx, yy, 0, sx - Math.sign(sx) * L, yy, 0, sx, yy + k * L * 1.3, 0, sx, yy + k * L * 1.3, 0.01, sx - Math.sign(sx) * L, yy, 0.01, sx, yy, 0.01], 3)); K.add(g, 'glass', '#8fa6ad'); } }
  },
  // cornice, corner piers, drainpipes, wall units and roof clutter round a building. o.w,o.d plan, o.h wall top, o.up2 metres above
  housetrim(K, o) {
    const { w, d } = o, H = o.h, top = H + 0.3 + (o.tall || 0), r = (i) => h01(o.x + i * 3.1, o.z - i), col = '#8f887c', side = (n, f) => { for (const [ax, s] of [['x', 1], ['x', -1], ['z', 1], ['z', -1]]) f(ax === 'x' ? w : d, (x, y, out, bw, bh, bd, m, c) => (ax === 'x' ? K.box(bw, bh, bd, x * s, y, s * (d / 2 + out), m, c) : K.box(bd, bh, bw, s * (w / 2 + out), y, -x * s, m, c)), n++); };
    side(0, (L, put, n) => {
      put(0, H + 0.12, 0.1, L + 0.4, 0.26, 0.22, 'concrete', col); put(0, H + 0.29, 0.17, L + 0.55, 0.08, 0.36, 'concrete', '#a49c8e'); if (o.tall > 2) { put(0, top + 0.02, 0.12, L + 0.5, 0.3, 0.3, 'concrete', col); put(0, top + 0.45, 0, L, 0.6, 0.18, 'concrete', '#7c766b'); }
      put(L / 2 - 0.35, top / 2, 0.09, 0.09, top, 0.09, 'metal', '#5d5148'); for (let y = 1.2; y < top; y += 2.4) put(L / 2 - 0.35, y, 0.06, 0.2, 0.06, 0.14, 'metal', '#4a4038');
      if (o.tall > 3) for (let i = 0; i < Math.floor(L / 5); i++) if (r(n * 9 + i) > 0.55) { const x = -L / 2 + 2.5 + i * 5, y = H + 1.4 + Math.floor(r(i + n) * Math.max(1, (o.tall - 2) / 3)) * 3; put(x, y, 0.22, 0.85, 0.55, 0.4, 'paint', '#b9b7ae'); put(x + 0.12, y, 0.43, 0.42, 0.42, 0.03, 'paintm', '#2c2f31'); put(x - 0.3, y - 0.9, 0.05, 0.03, 1.4, 0.03, 'metal', '#444'); }
      put(0, H - 0.25, 0.08, L * 0.8, 0.035, 0.035, 'metal', '#222'); put(L * 0.1, H - 0.34, 0.08, L * 0.6, 0.025, 0.025, 'metal', '#2a2220');
    });
    if (o.tall > 0) { K.cyl(0.7, 0.7, 1.5, 14, w * 0.25, top + 1.1, -d * 0.2, 'paint', '#3a5a78'); K.box(1.6, 0.35, 1.6, w * 0.25, top + 0.2, -d * 0.2, 'metal', '#444'); K.box(2.2, 1.5, 2, -w * 0.25, top + 0.75, d * 0.15, 'concrete', '#8a8478'); K.seg([w * 0.1, top, d * 0.3], [w * 0.1, top + 3, d * 0.3], 0.03, 'metal', '#777'); for (const y of [2, 2.5, 2.9]) K.seg([w * 0.1 - 0.5, top + y, d * 0.3], [w * 0.1 + 0.5, top + y, d * 0.3], 0.015, 'metal', '#888'); }
  },
  // a ceiling strip light; o.lit
  strip(K, o) { K.box(0.16, 0.07, 1.5, 0, -0.04, 0, 'paint', '#c8ccca'); K.box(0.09, 0.04, 1.4, 0, -0.09, 0, o.lit ? 'glow' : 'paint', o.lit ? o.col || '#cfe6ea' : '#9aa09e'); K.seg([0, 0, 0.7], [0, 0.0, 2.4], 0.012, 'metal', '#333'); },
  // a hospital bed, 2 m along z, head at -z
  hbed(K, o) {
    for (const [x, z] of [[-0.4, -0.85], [0.4, -0.85], [-0.4, 0.85], [0.4, 0.85]]) { K.seg([x, 0.08, z], [x, 0.45, z], 0.025, 'metal', STEEL); K.cyl(0.06, 0.06, 0.04, 10, x, 0.06, z, 'metal', DARK, 0, 0, Math.PI / 2); }
    K.box(0.92, 0.06, 1.98, 0, 0.44, 0, 'metal', STEEL); K.box(0.86, 0.15, 1.9, 0, 0.54, 0, 'fabric', '#b9c4c2'); K.box(0.6, 0.1, 0.36, 0.03, 0.66, -0.7, 'fabric', '#dfe4e0', 0.12, 0.1, 0); K.box(0.9, 0.06, 0.95, 0.03, 0.63, 0.42, 'fabric', h01(o.x, o.z) > 0.5 ? '#4d7a78' : '#6d7f94', 0, 0.05, 0.02);
    for (const z of [-0.98, 0.98]) { K.box(0.9, 0.42, 0.04, 0, 0.72, z, 'paint', '#c3cbc8'); } for (const s of [-1, 1]) { K.seg([s * 0.47, 0.78, -0.5], [s * 0.47, 0.78, 0.35], 0.014, 'metal', '#a8b2b4'); for (const z of [-0.5, -0.07, 0.35]) K.seg([s * 0.47, 0.46, z], [s * 0.47, 0.78, z], 0.012, 'metal', '#a8b2b4'); }
    if (h01(o.z, o.x) > 0.4) { K.seg([0.75, 0.05, -0.8], [0.75, 1.9, -0.8], 0.014, 'metal', '#b4bcbe'); K.box(0.16, 0.26, 0.05, 0.68, 1.68, -0.8, 'glass', '#a8c4c0'); K.tube([[0.68, 1.55, -0.8], [0.62, 1.1, -0.74], [0.4, 0.75, -0.5]], 0.006, 'paint', '#d8d8d0', 10); for (const a of [0, 2.1, 4.2]) K.seg([0.75, 0.06, -0.8], [0.75 + Math.cos(a) * 0.24, 0.04, -0.8 + Math.sin(a) * 0.24], 0.014, 'metal', '#8a9294'); }
  },
  // the operating light over the table
  oplight(K) { K.seg([0, 0.5, 0], [0, 0, 0], 0.03, 'metal', STEEL); K.cyl(0.5, 0.56, 0.12, 20, 0, -0.06, 0, 'paint', '#d4dad8'); for (let i = 0; i < 6; i++) K.cyl(0.11, 0.11, 0.03, 12, Math.cos(i * 1.047) * 0.33, -0.13, Math.sin(i * 1.047) * 0.33, 'glow', '#e8f6ff'); },
  // a desk with what was on it when everyone left; o.w,o.d
  desk(K, o) {
    const w = o.w || 1.6, d = o.d || 0.8, c = o.col || '#6a4a30', r = h01(o.x, o.z), s = r > 0.5 ? 1 : -1; K.box(w, 0.05, d, 0, 0.735, 0, 'wood', c); K.box(0.42, 0.62, d - 0.1, s * (w / 2 - 0.24), 0.4, 0, 'wood', c); for (const y of [0.24, 0.44, 0.62]) K.box(0.12, 0.02, 0.03, s * (w / 2 - 0.24), y, d / 2 - 0.04, 'metal', '#b0a070'); K.box(0.05, 0.71, d - 0.08, -s * (w / 2 - 0.05), 0.355, 0, 'wood', c); K.box(w - 0.5, 0.35, 0.02, 0, 0.5, -d / 2 + 0.05, 'wood', c);
    if (o.lab || r > 0.3) { K.box(0.5, 0.34, 0.04, -s * 0.15, 1.0, -0.12, 'paint', DARK, -0.08, s * 0.25, 0); K.box(0.45, 0.29, 0.01, -s * 0.155, 1.0, -0.095, o.lab ? 'glow' : 'glass', o.lab ? '#1e5a50' : '#0c1012', -0.08, s * 0.25, 0); K.box(0.06, 0.14, 0.05, -s * 0.15, 0.81, -0.14, 'paint', DARK); K.box(0.42, 0.02, 0.15, -s * 0.12, 0.77, 0.14, 'paint', '#3a3e40', 0, s * 0.1, 0); }
    for (let i = 0; i < 5; i++) K.box(0.21, 0.004 + (i % 2) * 0.02, 0.29, s * 0.4 + (h01(i, r) - 0.5) * 0.5, 0.765 + i * 0.004, (h01(r, i) - 0.5) * 0.35, 'paint', '#d9d4c4', 0, h01(i) * 3, 0); K.cyl(0.04, 0.035, 0.09, 10, s * 0.25, 0.8, 0.22, 'paint', '#a04a3a');
    if (r < 0.75) DECO7.chair(K, { ...o, dz: d / 2 + 0.35, turn: r * 1.6 });
  },
  chair(K, o) { const z = o.dz || 0, a = o.turn || 0, c = Math.cos(a), s = Math.sin(a), P = (x, y, q) => [x * c + q * s, y, z - x * s + q * c]; const B = (w, h, d, x, y, q, m, col, rx = 0) => { const p = P(x, y, q); K.box(w, h, d, p[0], p[1], p[2], m, col, rx, a, 0); }; B(0.44, 0.07, 0.42, 0, 0.46, 0, 'fabric', '#3a4a56'); B(0.42, 0.46, 0.05, 0, 0.78, 0.2, 'fabric', '#3a4a56', 0.12); for (const [x, q] of [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]]) K.seg(P(x, 0.44, q), P(x * 1.15, 0, q * 1.2), 0.014, 'metal', '#555b5e'); },
  // a row of waiting seats along x; o.L
  waitrow(K, o) { const n = Math.max(2, Math.round((o.L || 3) / 0.6)); K.box(n * 0.6, 0.06, 0.08, 0, 0.36, 0, 'metal', '#5a6266'); for (const s of [-1, 1]) K.box(0.06, 0.36, 0.5, s * (n * 0.3 - 0.4), 0.18, 0, 'metal', '#5a6266'); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.6; K.box(0.52, 0.05, 0.46, x, 0.43, 0, 'paint', '#3f6f78'); K.box(0.52, 0.45, 0.05, x, 0.68, -0.22, 'paint', '#3f6f78', -0.18, 0, 0); } },
  // warehouse racking, 6.2 m along z: uprights, beams, boxes and drums on three levels
  racking(K, o) {
    const L = o.L || 6.2, W = 1.3, H = 2.7; for (const z of [-L / 2 + 0.05, 0, L / 2 - 0.05]) for (const x of [-W / 2 + 0.05, W / 2 - 0.05]) K.box(0.09, H, 0.09, x, H / 2, z, 'paintm', '#2f5f8a');
    for (let l = 0; l < 3; l++) { const y = 0.12 + l * 0.95; for (const x of [-W / 2 + 0.05, W / 2 - 0.05]) K.box(0.06, 0.12, L, x, y, 0, 'paintm', '#c8641e'); K.box(W - 0.1, 0.04, L - 0.1, 0, y + 0.07, 0, 'wood', '#7a6246');
      for (let i = 0; i < 5; i++) { const r = h01(o.x + i, o.z + l * 7), z = -L / 2 + 0.7 + i * (L - 1.4) / 4; if (r < 0.16) continue; if (r > 0.86) { for (const x of [-0.3, 0.3]) K.cyl(0.26, 0.26, 0.6, 14, x, y + 0.39, z, 'paintm', '#7a3a2a'); continue; } const h = 0.35 + r * 0.42, w = 0.75 + r * 0.35; K.box(w, h, 0.85, (r - 0.5) * 0.15, y + 0.09 + h / 2, z, 'crate', r > 0.5 ? '#a98458' : '#8f7350', 0, (r - 0.5) * 0.25, 0); K.box(w + 0.01, 0.05, 0.08, (r - 0.5) * 0.15, y + 0.1 + h, z, 'paint', '#c8b48a', 0, (r - 0.5) * 0.25, 0); } }
  },
  // a printing press, 3.4 long: frame, rollers, a web of paper still threaded
  press2(K, o) { for (const s of [-1, 1]) K.box(3.3, 1.7, 0.14, 0, 0.9, s * 0.85, 'paintm', '#2f4a42'); K.box(3.4, 0.2, 1.9, 0, 0.1, 0, 'metal', '#2a2e2e'); for (let i = 0; i < 7; i++) K.cyl(0.17 + (i % 3) * 0.06, 0.17 + (i % 3) * 0.06, 1.6, 16, -1.35 + i * 0.45, 0.75 + (i % 2) * 0.55, 0, 'metal', i % 2 ? '#a8adb0' : '#5a6064', Math.PI / 2, 0, 0); K.tube([[-1.8, 0.7, 0], [-0.9, 1.65, 0], [0.2, 1.2, 0], [1.1, 1.8, 0], [1.75, 1.0, 0]], 0.02, 'paint', '#d8d2c2', 20); K.box(0.9, 0.02, 1.3, 1.5, 1.28, 0, 'paint', '#d8d2c2', 0, 0, -0.75); for (const s of [-1, 1]) K.cyl(0.3, 0.3, 0.05, 18, 0.9, 0.95, s * 0.95, 'metal', '#8a4a30', Math.PI / 2, 0, 0); },
  // a glass-fronted lab bench unit / server cabinet; o.w,o.d,o.h
  cabinet3(K, o) { const { w, d, h } = o; K.box(w, h, d, 0, h / 2, 0, 'paint', '#3a4246'); const n = Math.round(d / 0.8); for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const z = -d / 2 + (i + 0.5) * d / n; K.box(0.03, h - 0.25, d / n - 0.08, s * (w / 2 + 0.01), h / 2, z, 'paintm', '#23292c'); for (let j = 0; j < 8; j++) K.box(0.02, 0.02, 0.05, s * (w / 2 + 0.035), 0.4 + j * (h - 0.7) / 8, z + (h01(i, j + o.x) - 0.5) * 0.4, 'glow', h01(j, i + s) > 0.8 ? '#ff5a3a' : '#3aa88a'); } },
  // a cold steel table with instruments
  steeltable(K, o) { const w = o.w || 2.2, d = o.d || 1.1; K.box(w, 0.05, d, 0, 0.92, 0, 'metal', '#a4adb0'); K.box(w - 0.1, 0.03, d - 0.1, 0, 0.3, 0, 'metal', '#7a8386'); for (const x of [-1, 1]) for (const z of [-1, 1]) K.box(0.05, 0.92, 0.05, x * (w / 2 - 0.06), 0.46, z * (d / 2 - 0.06), 'metal', '#8a9396'); for (let i = 0; i < 4; i++) K.cyl(0.05, 0.05, 0.16 + h01(i, o.x) * 0.12, 10, -w / 2 + 0.35 + i * 0.32, 1.04, h01(o.z, i) * 0.4 - 0.2, 'glass', i % 2 ? '#7acfc0' : '#c8a060'); K.box(0.34, 0.26, 0.3, w / 2 - 0.35, 1.08, 0.05, 'paint', '#dfe4e2'); },
  // sandbags stacked over a 3.4 x 0.9 barricade
  bags(K, o) { for (let r = 0; r < 4; r++) for (let i = 0; i < 7 - (r % 2); i++) for (const z of [-0.25, 0.25]) { const g = new THREE.SphereGeometry(0.3, 8, 6).scale(1, 0.48, 0.85); K.add(g, 'fabric', ['#8a7a56', '#7d6e4c', '#968663'][(i + r) % 3], -1.5 + i * 0.5 + (r % 2) * 0.25, 0.15 + r * 0.26, z, 0, h01(i, r) * 0.5, 0); } },
  // paper, dust and rubbish on a floor; o.r radius
  litter(K, o) { for (let i = 0; i < 16; i++) { const a = h01(o.x + i, o.z) * 6.28, r = Math.sqrt(h01(i, o.x - o.z)) * (o.r || 2.5), k = h01(i * 3, o.z); K.box(0.2 + k * 0.1, 0.004, 0.28, Math.cos(a) * r, 0.03 + i * 0.0006, Math.sin(a) * r, 'paint', k > 0.7 ? '#8a7f6a' : '#c9c3b2', 0, k * 6, 0); } },
};
