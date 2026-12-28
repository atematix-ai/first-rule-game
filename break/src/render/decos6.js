// Decorations for the base (the Victory Cinema) and its square. Same contract as decos.js.
// o.stage = districts done (0..4): the place grows with it.
import * as THREE from 'three/webgpu';

const WOOD = '#5a3a26', DARKW = '#3a261a', BRASS = '#b08a3a', STEEL = '#5a6068';
const DCOL = ['#ff7a3a', '#ffcf6a', '#6ac8ff', '#bfe8ff', '#c8a0ff'];
const DNAME = ['السوق', 'الأوبرا', 'الميناء', 'البرج', 'القلب'];

export const DECO6 = {
  // a cinema side wall (local: x along the wall, +z into the room): wainscot, fabric panels, pilasters, sconces, cornice
  cinemawall(K, o) {
    const L = o.len || 30, h = o.h || 10, n = Math.round(L / 4);
    K.box(L, 1.3, 0.08, 0, 0.65, 0.04, 'wood', '#4a2a1a'); K.box(L, 0.08, 0.14, 0, 1.32, 0.07, 'wood', '#5a3a22'); K.box(L, 0.18, 0.1, 0, 0.09, 0.05, 'wood', '#2a1810');
    for (let i = 0; i < n; i++) {
      const x = -L / 2 + (i + 0.5) * (L / n);
      K.box(L / n - 0.5, h - 3.2, 0.05, x, 1.4 + (h - 3.2) / 2 + 0.2, 0.03, 'velvet', i % 2 ? '#4a0e14' : '#540f16');
      for (const yy of [1.5, h - 1.6]) K.box(L / n - 0.5, 0.06, 0.08, x, yy, 0.06, 'gold', '#a07a30');
      K.box(0.36, h - 1.4, 0.16, x - L / n / 2, 1.4 + (h - 1.4) / 2 - 0.1, 0.08, 'plaster', '#6a5040');
      K.box(0.5, 0.22, 0.24, x - L / n / 2, h - 0.6, 0.1, 'gold', '#a07a30');
    }
    K.box(L, 0.5, 0.4, 0, h - 0.25, 0.2, 'plaster', '#5a4030'); K.box(L, 0.08, 0.5, 0, h - 0.55, 0.25, 'gold', '#8a6428');
    for (const x of o.sconces || []) { K.box(0.2, 0.45, 0.06, x, 3.0, 0.04, 'gold', '#a07a30'); K.cyl(0.11, 0.16, 0.26, 10, x, 3.25, 0.2, o.lit ? 'glow' : 'glass', o.lit ? '#ffc070' : '#3a3026'); }
  },
  // a potted plant: a clay pot and fronds (thin bent cards)
  pottedplant(K, o) {
    const s = o.seed || 0; K.cyl(0.32, 0.24, 0.55, 12, 0, 0.275, 0, 'paint', '#8a4a2a'); K.cyl(0.34, 0.34, 0.06, 12, 0, 0.55, 0, 'paint', '#7a3a22');
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + s, r = 0.15 + (i % 3) * 0.08, l = 0.7 + ((i * 7 + s) % 4) * 0.12;
      const g = new THREE.PlaneGeometry(0.16, l * 0.8, 1, 3); const P = g.attributes.position; for (let j = 0; j < P.count; j++) P.setZ(j, Math.pow((P.getY(j) / (l * 0.8) + 0.5), 2) * 0.15);
      g.rotateX(-0.5); g.rotateY(-a + Math.PI / 2); g.translate(Math.cos(a) * (r + 0.2), 0.55 + l * 0.45, Math.sin(a) * (r + 0.2)); K.add(g, 'fabric', i % 2 ? '#4a7a3a' : '#5a8a42'); }
  },
  // the cinema screen; when the projector runs it shows the map of the districts (done bright, next lit, rest dark)
  screen(K, o, A) {
    const w = o.w || 14, h = o.h || 6.5, st = o.stage ?? 0;
    K.box(w + 0.6, h + 0.6, 0.2, 0, h / 2, -0.12, 'paint', '#111');
    K.box(w, h, 0.04, 0, h / 2, 0, st >= 1 ? 'face' : 'paint', st >= 1 ? '#5a6474' : '#c8c4b8');
    if (st < 1) return;
    for (let i = 0; i < 5; i++) {
      const x = (2 - i) * (w / 5.4), done = i < st, open = i === st;
      K.box(2.1, 1.5, 0.03, x, h * 0.58, 0.04, 'face', done ? DCOL[i] : open ? '#e8e0d0' : '#1e2228');
      K.text(A, DNAME[i], 2.0, 0.55, x, h * 0.58 - 1.15, 0.06, done || open ? '#fff0d0' : '#56606a', 0, 'neonsoft');
      if (i < 4) K.box(w / 5.4 - 2.1, 0.06, 0.03, x - w / 10.8, h * 0.58, 0.04, 'face', done ? '#ffe0a0' : '#2a2e34');
    }
    K.text(A, st >= 4 ? 'إلى قلب النظام' : 'الحيّ التالي', 4, 0.8, 0, h * 0.18, 0.06, '#ffe8c0', 0, 'neonsoft');
  },
  // a standing lamp with a fabric shade
  lamp(K, o) { K.cyl(0.03, 0.03, 1.5, 6, 0, 0.75, 0, 'paintm', '#222'); K.cyl(0.18, 0.18, 0.04, 10, 0, 0.02, 0, 'paintm', '#222'); K.cyl(0.14, 0.26, 0.3, 12, 0, 1.55, 0, 'fabric', '#c8a070', 0, 0, 0, true); K.ball(0.07, 0, 1.5, 0, 'glow', o.col || '#ffcf8a', 8); },
  // Nour's bench: a heavy table, a vice, tools on a pegboard, a laptop, and (from stage 1) a turret prototype
  bench(K, o) {
    const st = o.stage ?? 0;
    K.box(3.2, 0.12, 1.1, 0, 0.92, 0, 'wood', WOOD);
    for (const x of [-1.45, 1.45]) for (const z of [-0.45, 0.45]) K.box(0.08, 0.92, 0.08, x, 0.46, z, 'paintm', STEEL);
    K.box(3.0, 0.06, 0.9, 0, 0.3, 0, 'wood', DARKW);
    K.box(3.2, 1.6, 0.05, 0, 1.9, -0.6, 'wood', '#6a4a30'); // pegboard
    for (let i = 0; i < 7; i++) K.box(0.05, 0.3 + (i % 3) * 0.1, 0.04, -1.3 + i * 0.4, 2.1, -0.55, 'paintm', ['#c0392b', '#888', '#d4a017', '#888', '#2c7fb8', '#888', '#c0392b'][i]);
    K.box(0.5, 0.03, 0.36, 0.9, 0.99, 0.1, 'paintm', '#222'); K.box(0.5, 0.32, 0.02, 0.9, 1.15, -0.08, 'face', '#7fd8ff', -0.25); // laptop
    K.box(0.22, 0.2, 0.3, -1.2, 1.08, 0.3, 'paintm', '#3a5a7a'); // vice
    if (st >= 1) { K.cyl(0.2, 0.26, 0.18, 10, -0.2, 1.07, 0.05, 'paintm', '#4a4f56'); K.box(0.36, 0.22, 0.4, -0.2, 1.27, 0.05, 'paintm', '#5a626c'); K.cyl(0.04, 0.04, 0.5, 8, -0.2, 1.3, 0.36, 'paintm', '#222', Math.PI / 2); K.ball(0.05, -0.2, 1.4, -0.12, 'glow', '#7fd8ff', 6); }
    if (st >= 2) for (let i = 0; i < 3; i++) K.box(0.4, 0.3, 0.4, 1.9 + i * 0.1, 0.15 + i * 0.3, 0.2, 'crate', '#7a5a3a'); // scrap crates
  },
  // bulbs strung across the hall, sagging
  stringlights(K, o) {
    const w = o.w || 20, n = Math.round(w / 0.9);
    let prev = null;
    for (let i = 0; i <= n; i++) { const t = i / n, x = -w / 2 + t * w, y = -Math.sin(t * Math.PI) * 0.9; const p = [x, y, 0]; if (prev) K.seg(prev, p, 0.008, 'paintm', '#222', 3); prev = p; if (i % 1 === 0 && i > 0 && i < n) K.ball(0.06, x, y - 0.08, 0, 'glow', i % 3 ? '#ffd890' : '#ffb070', 6); }
  },
  // Abu Yassin's kitchen: a counter, a two-ring stove with a pot and a kettle, tea glasses, shelves of jars
  kitchen(K) {
    K.box(3.2, 0.9, 0.8, 0, 0.45, 0, 'paint', '#7a6a58'); K.box(3.3, 0.05, 0.86, 0, 0.92, 0, 'marble', '#d8d0c0');
    K.box(0.8, 0.12, 0.5, -0.8, 1.0, 0, 'paintm', '#2a2a2a'); for (const x of [-1.0, -0.6]) K.cyl(0.1, 0.1, 0.02, 10, x, 1.07, 0, 'glow', '#4a7aff');
    K.cyl(0.18, 0.16, 0.24, 12, -1.0, 1.2, 0, 'metal', '#a8a8a8'); K.cyl(0.1, 0.12, 0.2, 10, -0.6, 1.18, 0, 'paintm', '#8a2a1a'); K.seg([-0.5, 1.22, 0], [-0.38, 1.3, 0], 0.015, 'paintm', '#8a2a1a', 4);
    K.box(0.5, 0.02, 0.32, 0.6, 0.95, 0.05, 'gold', BRASS); for (let i = 0; i < 5; i++) K.cyl(0.025, 0.02, 0.08, 6, 0.42 + (i % 3) * 0.12, 1.0, -0.05 + Math.floor(i / 3) * 0.12, 'glass', '#c86a2a');
    for (const y of [1.6, 2.1]) { K.box(2.6, 0.04, 0.3, 0.2, y, -0.3, 'wood', WOOD); for (let i = 0; i < 6; i++) K.cyl(0.07, 0.07, 0.18, 8, -0.8 + i * 0.38, y + 0.11, -0.3, 'glass', ['#c89a3a', '#8a3a1a', '#d8c070', '#5a7a2a', '#c86a2a', '#e0d8c0'][i]); }
    K.cyl(0.18, 0.18, 0.7, 12, 1.45, 0.35, 0.3, 'paintm', '#2a5a8a'); // the gas bottle
  },
  // the old projector on the booth's rail: body, two film reels, the lens
  projector(K, o) {
    K.box(0.6, 0.5, 0.9, 0, 0.5, 0, 'paintm', '#3a3e44'); K.box(0.3, 0.6, 0.3, 0, 0.3 - 0.05, 0.1, 'paintm', '#2a2e34');
    for (const z of [-0.3, 0.35]) K.cyl(0.32, 0.32, 0.05, 16, 0.05, 1.0, z, 'paintm', '#6a6e74', 0, 0, Math.PI / 2);
    K.cyl(0.09, 0.11, 0.25, 12, 0, 0.55, -0.55, 'paintm', '#111', Math.PI / 2); K.cyl(0.07, 0.07, 0.02, 12, 0, 0.55, -0.68, o.on ? 'glow' : 'glass', o.on ? '#fff4d8' : '#222', Math.PI / 2);
  },
  // a beam of light from the origin to o.to (a soft additive cone, dust drifting in it)
  beam(K, o) {
    const to = o.to || [0, 0, -10], d = new THREE.Vector3(to[0] - o.x, to[1] - o.y, to[2] - o.z), L = d.length();
    const g = new THREE.CylinderGeometry(o.r1 ?? 0.08, o.r0 ?? 3.4, L, 28, 1, true); g.translate(0, -L / 2, 0); // apex at the origin
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize()));
    K.add(g, 'shaft', o.col || '#fff2d0');
  },
  // a cone of light under a lamp (street lamps, work lights)
  lampshaft(K, o) { const h = o.h || 5, r = o.r || 2.2; const g = new THREE.CylinderGeometry(0.15, r, h, 24, 1, true); g.translate(0, -h / 2, 0); K.add(g, 'shaft', o.col || '#ffd8a0'); },
  // the cinema front: a marquee over the door rimmed with bulbs, the name above (lit word by word with progress)
  cinemafront(K, o, A) {
    const st = o.stage ?? 0, w = o.w || 18;
    K.box(10, 0.5, 2.8, 0, 4.9, 1.4, 'paint', '#5a1a1e'); K.box(10, 1.3, 0.1, 0, 5.6, 2.8, 'paint', '#2a1a14');
    const bulbs = 44, lit = Math.round(bulbs * Math.min(1, st / 4));
    for (let i = 0; i < bulbs; i++) { const t = i / (bulbs - 1), x = -4.9 + t * 9.8; K.ball(0.07, x, 6.3, 2.86, i < lit ? 'glow' : 'glass', i < lit ? '#ffd890' : '#3a3026', 6); K.ball(0.07, x, 4.9, 2.86, i < lit ? 'glow' : 'glass', i < lit ? '#ffd890' : '#3a3026', 6); }
    K.text(A, st >= 1 ? 'الليلة: النسخ لا تنام' : 'مغلق', 8.4, 0.9, 0, 5.6, 2.9, st >= 1 ? '#ffe0a0' : '#5a4a3a', 0, 'neonsoft');
    // the name, two words: «سينما» lights after district 1, «النصر» after district 3 (flickers between)
    K.box(w, 3.2, 0.3, 0, 9.4, 0.15, 'paint', '#241814');
    K.text(A, 'سينما', 6.4, 2.4, 4.2, 9.4, 0.35, st >= 1 ? '#ff5a4a' : '#4a2a26', 0, st >= 1 ? 'neon' : 'neonsoft');
    K.text(A, 'النصر', 6.4, 2.4, -4.2, 9.4, 0.35, st >= 3 ? '#ffcf5a' : st >= 2 ? '#8a6a2a' : '#4a3a26', 0, st >= 2 ? 'neon' : 'neonsoft');
    for (const s of [-1, 1]) { K.box(1.6, 2.4, 0.06, s * 4.2, 2.2, 0.08, 'face', s > 0 ? '#c8503a' : '#3a7ab0'); K.box(1.8, 2.6, 0.05, s * 4.2, 2.2, 0.05, 'gold', BRASS); }
    K.box(5, 4.6, 0.12, 0, 2.3, 0.0, 'paint', '#1a120e'); // the door frame
  },
};
