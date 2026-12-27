// Decorations for district 4 (the Glass Tower). Same contract as decos.js: primitives in a local frame
// (origin at the mark, +z toward the player, +y up), coloured per vertex. Any kind can be replaced by
// final art through data/slots.json -> deco_<kind>.
import * as THREE from 'three/webgpu';

const STEEL = '#8a949e', DARK = '#1a1e24', WHITE = '#eef2f6';

export const DECO4 = {
  // steel mullions over a glass wall: a grid of thin bars (w along x, h up)
  mullions(K, o) {
    const w = o.w || 10, h = o.h || 10, sx = o.out ? 3 : 2.4, sy = o.out ? 4 : 3.2;
    for (let x = -w / 2; x <= w / 2 + 0.01; x += sx) K.box(0.08, h, 0.14, x, h / 2, 0, 'paint', STEEL);
    for (let y = 0; y <= h + 0.01; y += sy) K.box(w, 0.08, 0.14, 0, y, 0, 'paint', STEEL);
  },
  clamp(K, o) { const s = o.big ? 1.4 : 1; K.box(1.2 * s, 0.5 * s, 1.2 * s, 0, 0, 0, 'metal', '#3a3e44'); K.box(0.7 * s, 0.12, 0.7 * s, 0, -0.3 * s, 0, 'glow', '#ff4030'); K.box(1.3 * s, 0.06, 1.3 * s, 0, 0.1, 0, 'glow', '#ff4030'); },
  // the steel frame of a glass lift shaft
  liftframe(K, o) { const h = o.h || 9; for (const [x, z] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) K.box(0.14, h, 0.14, x, h / 2, z, 'paint', STEEL); K.box(3.4, 0.3, 3.4, 0, h, 0, 'paint', STEEL); K.cyl(0.03, 0.03, h, 4, 0, h / 2, 0, 'metal', '#222'); },
  // the sculpture: twenty glass prisms on cables, a slow spiral
  prisms(K) {
    for (let i = 0; i < 22; i++) {
      const a = i * 0.9, r = 1 + i * 0.22, y = -i * 0.45 + 5, x = Math.cos(a) * r, z = Math.sin(a) * r, L = 1.4 + (i % 4) * 0.5;
      K.add(new THREE.CylinderGeometry(0.32, 0.32, L, 3), 'glass', i % 3 ? '#bfe4ff' : '#ffd8f0', x, y, z, 0, a, 0.2);
      K.seg([x, y + L / 2, z], [x, 17, z], 0.008, 'metal', '#222', 3);
    }
  },
  planter(K) { K.ball(0.9, 0, 0.6, 0, 'paint', '#3f7a4a', 8); K.ball(0.6, 0.5, 0.9, 0.3, 'paint', '#4f8a5a', 8); },
  // "employee of the month": twelve frames, the same face in every one
  eotm(K) {
    K.box(4.6, 3.2, 0.06, 0, 0.6, 0, 'paint', '#20242a'); K.box(4.2, 0.3, 0.02, 0, 2.0, 0.04, 'glow', '#ffd060');
    for (let i = 0; i < 12; i++) {
      const x = -1.65 + (i % 4) * 1.1, y = 1.25 - Math.floor(i / 4) * 0.82;
      K.box(0.86, 0.7, 0.02, x, y, 0.04, 'paint', '#d8dce0'); K.ball(0.17, x, y + 0.02, 0.06, 'paint', '#c89a78', 8); K.box(0.36, 0.14, 0.02, x, y + 0.2, 0.08, 'paint', '#2a2420'); K.box(0.5, 0.18, 0.02, x, y - 0.22, 0.06, 'paint', '#2a3a5a');
    }
  },
  // ceiling light panels on a grid
  ceilpanels(K, o) { const w = o.w || 20, d = o.d || 20; for (let x = -w / 2 + 3; x < w / 2 - 1; x += 6) for (let z = -d / 2 + 3; z < d / 2 - 1; z += 4) K.box(2.4, 0.04, 0.6, x, -0.02, z, 'glow', o.white ? '#f4f8ff' : '#dce8ff'); },
  // the wall screen: the System's eye, blue on black
  eyescreen(K, o) {
    const w = o.w || 20, h = o.h || 3;
    K.box(w, h, 0.08, 0, h / 2, 0, 'paint', '#06080c'); K.box(w - 0.3, h - 0.3, 0.02, 0, h / 2, 0.05, 'glow', '#0a1a2a');
    K.add(new THREE.TorusGeometry(h * 0.36, 0.08, 8, 40), 'glow', '#4fe8ff', 0, h / 2, 0.08); K.add(new THREE.CircleGeometry(h * 0.16, 24), 'glow', '#ff2a3a', 0, h / 2, 0.09);
    for (const s of [-1, 1]) K.box(w * 0.3, 0.05, 0.02, s * w * 0.3, h / 2, 0.08, 'glow', '#4fe8ff');
  },
  // a desk cluster: two monitors, two chairs, the same cup at the same spot
  desks(K) {
    for (const s of [-1, 1]) {
      K.box(0.7, 0.42, 0.04, -0.8, 0.32, s * 0.45, 'paint', '#141618'); K.box(0.66, 0.38, 0.01, -0.8, 0.32, s * 0.43, 'glow', '#4a7aa8'); K.box(0.7, 0.42, 0.04, 0.8, 0.32, s * 0.45, 'paint', '#141618');
      K.box(0.66, 0.38, 0.01, 0.8, 0.32, s * 0.43, 'glow', '#4a7aa8');
      for (const x of [-0.8, 0.8]) { K.box(0.5, 0.08, 0.5, x, -0.3, s * 1.2, 'fabric', '#3a3e46'); K.box(0.5, 0.6, 0.08, x, 0.0, s * 1.45, 'fabric', '#3a3e46'); K.cyl(0.04, 0.04, 0.4, 5, x, -0.55, s * 1.2, 'metal', '#222'); }
      K.cyl(0.045, 0.04, 0.11, 8, 1.3, 0.06, s * 0.6, 'paint', WHITE);
    }
  },
  mirrorframe(K, o) { // the frame of a maze mirror (the box is the glass): posts, a top rail, two glints on each face
    const w = o.w || 4, h = o.h || 3.6, ax = 0, X = (a, b) => [a, b, 0]; // the world turns the whole deco by o.yaw
    const bx = (sx, sy, sz, p) => K.box(ax ? sz : sx, sy, ax ? sx : sz, ...p, 'paint', '#9aa4ae');
    bx(w, 0.1, 0.32, X(0, h)); bx(0.1, h, 0.32, X(-w / 2 + 0.05, h / 2)); bx(0.1, h, 0.32, X(w / 2 - 0.05, h / 2));
    if (o.dead) { for (const s of [-1, 1]) K.box(ax ? 0.02 : w - 0.2, h - 0.2, ax ? w - 0.2 : 0.02, ...(ax ? [s * 0.14, h / 2, 0] : [0, h / 2, s * 0.14]), 'paint', '#0a0a0c'); return; }
    for (const s of [-1, 1]) for (const [u, L] of [[-0.6, 1.6], [-0.2, 0.9]]) { const g = new THREE.BoxGeometry(0.05, L, 0.01); g.rotateZ(0.6); if (ax) g.rotateY(Math.PI / 2); K.add(g, 'glow', '#cfe8ff', ...(ax ? [s * 0.14, h * 0.55, u * w / 2] : [u * w / 2, h * 0.55, s * 0.14])); }
  },
  // the kaleidoscope: a triangular mirror column and a ring of coloured lamps
  kaleido(K) {
    K.add(new THREE.CylinderGeometry(1.1, 1.1, 4.2, 3), 'mirror', '#e0ecf4', 0, 2.1, 0);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; K.ball(0.12, Math.cos(a) * 3.4, 3.9, Math.sin(a) * 3.4, 'glow', ['#ff4fd8', '#4fe8ff', '#ffd04f'][i % 3], 8); }
    K.add(new THREE.RingGeometry(3, 3.2, 6).rotateX(-Math.PI / 2), 'glow', '#4fe8ff', 0, 0.02, 0);
  },
  // the cooling wall: five big fans behind a grille
  fanwall(K, o) {
    const w = o.w || 26, h = o.h || 4.5, n = 5;
    K.box(w, h, 0.4, 0, h / 2, -0.2, 'paint', '#1a1e22');
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i + 0.5) * w / n, y = h / 2;
      K.add(new THREE.TorusGeometry(1.9, 0.12, 8, 32), 'metal', '#5a646e', x, y, 0.05); K.cyl(0.3, 0.3, 0.3, 12, x, y, 0.1, 'metal', '#3a3e44', Math.PI / 2, 0, 0);
      for (let b = 0; b < 7; b++) K.box(0.42, 1.7, 0.04, x, y, 0.12, 'metal', '#7a8490', 0.3, 0, b / 7 * Math.PI * 2), K.box(0.01, 0.01, 0.01, x, y, 0, 'metal', '#000');
    }
  },
  grille(K, o) { const w = o.w || 26, h = o.h || 4.5; for (let x = -w / 2; x <= w / 2; x += 0.4) K.box(0.03, h, 0.03, x, h / 2, 0, 'metal', '#5a646e'); for (let y = 0.4; y < h; y += 0.8) K.box(w, 0.04, 0.04, 0, y, 0, 'metal', '#5a646e'); },
  // a server rack row: dark panels with rows of blue lights (and a few red)
  rack(K, o) {
    const L = o.len || 10;
    for (const s of [-1, 1]) for (let z = -L / 2 + 0.3; z < L / 2 - 0.2; z += 0.6) for (let y = 0.3; y < 2.4; y += 0.25) if (((z * 7 + y * 13) | 0) % 3) K.box(0.01, 0.03, 0.05, s * 0.61, y, z, 'glow', ((z * 3 + y * 5) | 0) % 11 === 0 ? '#ff3040' : '#3fa8ff');
    K.box(1.24, 0.06, L, 0, 2.6, 0, 'metal', '#2a2e34');
  },
  valve(K) { K.cyl(0.12, 0.12, 0.4, 8, 0, 0, 0, 'metal', '#8a8f96', Math.PI / 2, 0, 0); K.add(new THREE.TorusGeometry(0.2, 0.04, 6, 14), 'paint', '#c83020', 0, 0, 0.22); },
  label(K, o, A) { const w = o.w || 1, h = o.h || 0.3; K.box(w * 1.1, h * 1.4, 0.3, 0, 0, -0.15, 'metal', '#3a3e44'); K.text(A, o.text || '؟', w, h, 0, 0, 0.02, o.col || '#9fe8ff'); },
  // a window-cleaning cradle (yellow) with its two cables going up out of sight
  cradle(K, o) {
    const t = o.tilt || 0;
    K.box(3, 1, 0.06, 0, 0.5, -1.47, 'paintm', '#d8a020', t); K.box(3, 1, 0.06, 0, 0.5, 1.47, 'paintm', '#d8a020', t); K.box(0.06, 1, 3, -1.47, 0.5, 0, 'paintm', '#d8a020', t);
    for (const x of [-1.3, 1.3]) K.seg([x, 1, 0], [x + 0.2, 40, 0], 0.025, 'metal', '#222', 4);
    K.box(0.4, 0.4, 0.6, 1.2, 0.2, 0, 'paint', '#3a3e44');
  },
  mop(K) { K.seg([0, 0, 0], [0, 8, 0], 0.01, 'metal', '#222', 3); K.seg([0, 0, 0], [0.1, -1.4, 0], 0.03, 'wood', '#8a6a4a', 5); K.box(0.5, 0.2, 0.12, 0.1, -1.5, 0, 'fabric', '#c8c0b0'); },
  // far landmarks: the broken clock tower of district 1 and the flying ship of district 3
  farclock(K) { K.box(14, 60, 14, 0, 30, 0, 'concrete', '#5a4a40'); K.add(new THREE.CircleGeometry(5, 24), 'glow', '#ffb070', 0, 52, 7.1); K.box(14, 10, 14, 4, 64, 2, 'concrete', '#4a3a30', 0.3, 0.2, 0.4); },
  farship(K) { K.box(10, 8, 50, 0, 0, 0, 'steel', '#8a2a22'); K.box(10.4, 2, 50, 0, 5, 0, 'steel', '#2a2e34'); K.box(8, 8, 6, 0, 10, -20, 'panel', '#e8e4dc'); },
  // the tower across the gap (snipers on its balconies)
  tower2(K) {
    K.box(12, 140, 30, 0, 70, 0, 'glass', '#3a5a78');
    for (let y = 8; y < 140; y += 12) { K.box(12.2, 0.6, 30.2, 0, y, 0, 'concrete', '#8a949e'); K.box(3, 0.4, 30, 6.5, y + 64 - 64, 0, 'concrete', '#8a949e'); }
    for (let y = 4; y < 140; y += 3.2) for (let z = -14; z < 15; z += 2.6) if (((y * 7 + z * 3) | 0) % 4 === 0) K.box(0.05, 1.4, 1.8, 6.03, y, z, 'glow', '#ffd8a0');
  },
  // the dome: a glass half-sphere with steel ribs
  dome(K, o) {
    const r = o.r || 20, H = 5;
    K.add(new THREE.SphereGeometry(r, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1), 'glasswall', '#b8dcf0', 0, H, 0);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, pts = []; for (let k = 0; k <= 10; k++) { const t = k / 10 * Math.PI / 2; pts.push([Math.sin(a) * Math.cos(t) * r, H + Math.sin(t) * r * 0.6, Math.cos(a) * Math.cos(t) * r]); } K.tube(pts, 0.1, 'paint', STEEL, 14); }
    K.add(new THREE.TorusGeometry(r, 0.25, 6, 48).rotateX(Math.PI / 2), 'paint', STEEL, 0, H, 0);
    K.add(new THREE.RingGeometry(r * 0.25, r * 0.95, 48).rotateX(-Math.PI / 2), 'glow', '#26303a', 0, 0.02, 0);
  },
  throne(K) { K.box(3.4, 6, 0.6, 0, 3, -1, 'mirror', '#d8e8f0'); K.box(0.4, 2, 2.4, -1.5, 2.2, 0, 'mirror', '#d8e8f0'); K.box(0.4, 2, 2.4, 1.5, 2.2, 0, 'mirror', '#d8e8f0'); K.add(new THREE.CircleGeometry(1.2, 6), 'glow', '#bfe8ff', 0, 5, -0.68); },
  // a tall mirror panel where the Mirror's reflection stands
  panelmirror(K) { K.box(3, 4.6, 0.12, 0, 2.3, 0, 'mirror', '#e8f2f8'); K.box(3.3, 0.15, 0.25, 0, 4.7, 0, 'metal', '#c8ccd0'); K.box(3.3, 0.15, 0.25, 0, 0.05, 0, 'metal', '#c8ccd0'); },
};
