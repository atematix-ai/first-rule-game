// Decorations for districts 2-5, same contract as decos.js: built from primitives in a local frame
// (origin at the mark, +z toward the player, +y up), coloured per vertex, merged per material.
// Final art can replace any kind through data/slots.json -> deco_<kind>.
import * as THREE from 'three/webgpu';

const GOLD = '#d8b060', BRASS = '#a8803a', VELVET = '#7a1420', CREAM = '#e8dcc4';

export const DECO2 = {
  // generic shapes for one-off details: a box / ball centred on the mark
  box(K, o) { K.box(o.w || 1, o.h || 1, o.d || 1, 0, 0, 0, o.mat || 'paint', o.col || '#888'); },
  ball(K, o) { K.ball(o.r || 0.3, 0, 0, 0, o.mat || 'paint', o.col || '#888', 10); },
  // ------------------------------------------------------------ district 2: opera + metro
  // crystal chandelier: tiers of glowing drops round a brass stem. o.r = radius
  chandelier(K, o) {
    const r = o.r || 3, chain = o.chain ?? 4;
    K.cyl(0.06, 0.06, chain, 6, 0, chain / 2 + 1.2, 0, 'gold', BRASS);
    K.cyl(0.25, 0.4, 1.4, 12, 0, 0.6, 0, 'gold', GOLD);
    K.ball(0.5, 0, -0.2, 0, 'glow', '#ffe6b0', 12);
    for (let t = 0; t < 3; t++) {
      const rr = r * (1 - t * 0.28), y = t * 0.55;
      K.add(new THREE.TorusGeometry(rr, 0.07, 6, 32).rotateX(Math.PI / 2), 'gold', GOLD, 0, y, 0);
      const n = Math.round(rr * 6);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, L = 0.6 + (i % 3) * 0.25;
        K.add(new THREE.OctahedronGeometry(0.13).scale(0.7, 1.6, 0.7), 'glow', i % 4 ? '#fff1d6' : '#cfe8ff', Math.cos(a) * rr, y - L, Math.sin(a) * rr);
        K.seg([Math.cos(a) * rr, y, Math.sin(a) * rr], [Math.cos(a) * rr, y - L + 0.15, Math.sin(a) * rr], 0.012, 'gold', BRASS, 4);
      }
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + t * 0.4; K.seg([0, y + 0.6, 0], [Math.cos(a) * rr, y, Math.sin(a) * rr], 0.03, 'gold', GOLD, 5); }
    }
  },
  // marble column with a gilded capital and base
  column(K, o) {
    const h = o.h || 8, r = o.r || 0.5;
    K.cyl(r * 1.4, r * 1.5, 0.5, 16, 0, 0.25, 0, 'marble', CREAM);
    K.cyl(r, r * 1.08, h - 1.2, 20, 0, (h - 1.2) / 2 + 0.5, 0, 'marble', CREAM);
    K.cyl(r * 1.5, r * 1.1, 0.7, 16, 0, h - 0.35, 0, 'gold', GOLD);
    if (o.crack) for (let i = 0; i < 3; i++) K.box(0.04, h * 0.3, 0.02, Math.sin(i * 2.1) * r, h * (0.3 + i * 0.2), Math.cos(i * 2.1) * r, 'glow', '#ffcf7a', 0, i * 2.1, 0.3);
  },
  // gilded balustrade along +x, length o.w
  goldrail(K, o) {
    const w = o.w || 6, h = o.h || 1.0, n = Math.max(2, Math.round(w / 0.45));
    K.box(w, 0.12, 0.22, 0, h, 0, 'gold', GOLD);
    K.box(w, 0.1, 0.26, 0, 0.05, 0, 'marble', CREAM);
    for (let i = 0; i <= n; i++) { const x = -w / 2 + (i / n) * w; K.add(new THREE.LatheGeometry([[0.05, 0], [0.09, 0.2], [0.05, 0.45], [0.08, 0.7], [0.05, h - 0.05]].map(([a, b]) => new THREE.Vector2(a, b)), 8), 'marble', CREAM, x, 0.05, 0); }
  },
  // the cloakroom: rails of abandoned coats, each with its ticket
  coats(K, o) {
    const w = o.w || 5;
    K.seg([-w / 2, 2.1, 0], [w / 2, 2.1, 0], 0.03, 'gold', BRASS);
    for (const x of [-w / 2, w / 2]) K.seg([x, 0, 0], [x, 2.1, 0], 0.04, 'gold', BRASS);
    const cols = ['#2b2b33', '#5a3a2a', '#1f3a4a', '#6a1f2a', '#3a3a2a', '#8a7a62'];
    for (let i = 0; i < Math.round(w / 0.35); i++) {
      const x = -w / 2 + 0.25 + i * 0.35; if (x > w / 2 - 0.2) break;
      const c = cols[(i * 7) % cols.length], L = 1.0 + ((i * 13) % 5) * 0.08;
      K.box(0.12, L, 0.55, x, 2.05 - L / 2, 0, 'fabric', c, 0, 0, ((i * 5) % 3 - 1) * 0.05);
      K.box(0.005, 0.09, 0.06, x + 0.07, 1.86, 0.12, 'paint', '#f2ead8');
    }
  },
  // a tall red curtain (folds); o.w, o.h
  curtain(K, o) {
    const w = o.w || 10, h = o.h || 9, n = Math.round(w / 0.5);
    for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * (w / n); K.box(w / n * 0.9, h, 0.35, x, h / 2, Math.sin(i * 1.7) * 0.18, 'velvet', VELVET); }
    K.box(w + 0.6, 0.6, 0.6, 0, h + 0.3, 0, 'gold', GOLD);
    for (let i = 0; i < n; i += 2) K.box(0.12, 0.5, 0.1, -w / 2 + (i + 0.5) * (w / n), 0.3, 0.2, 'gold', GOLD);
  },
  // organ pipes in a gilded case: o.w wide
  organ(K, o) {
    const w = o.w || 12, n = Math.round(w / 0.55);
    K.box(w + 1, 2.2, 1.6, 0, 1.1, -0.3, 'wood', '#5a3a22');
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i + 0.5) * (w / n), c = Math.abs(i - n / 2) / (n / 2), h = 9 - c * 5 + (i % 2) * 0.8, r = 0.2 + (1 - c) * 0.08;
      K.cyl(r, r, h, 12, x, 2.2 + h / 2, 0, 'gold', GOLD);
      K.add(new THREE.ConeGeometry(r, 0.4, 12, 1, true).rotateX(Math.PI), 'gold', BRASS, x, 2.0, 0);
      K.box(r * 1.2, 0.12, 0.05, x, 2.9, r * 0.95, 'paint', '#1a1410');
    }
    K.box(w + 1.4, 0.5, 1.8, 0, 11.5, -0.3, 'gold', GOLD);
  },
  // a row of theatre seats along +x
  seats(K, o) {
    const n = o.n || 10, sp = 0.62;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * sp;
      K.box(0.52, 0.12, 0.5, x, 0.45, 0, 'velvet', VELVET);
      K.box(0.52, 0.7, 0.1, x, 0.8, 0.27, 'velvet', VELVET, -0.15, 0, 0);
      K.box(0.06, 0.6, 0.5, x - 0.3, 0.3, 0, 'gold', BRASS);
    }
  },
  // painted backdrop: the old city at sunrise
  backdrop(K, o) {
    const w = o.w || 12, h = o.h || 10;
    for (let i = 0; i < 8; i++) { const t = i / 8; K.box(w, h / 8, 0.05, 0, h * t + h / 16, 0, 'face', new THREE.Color().setRGB(0.42, 0.22 + t * 0.12, 0.12 + t * 0.26).getStyle()); }
    K.ball(1.4, w * 0.18, h * 0.3, 0.05, 'face', '#8a7a50', 16);
    for (let i = 0; i < 14; i++) { const x = -w / 2 + (i + 0.5) * (w / 14), bh = 1 + ((i * 7) % 5) * 0.6; K.box(w / 14 * 0.9, bh, 0.06, x, bh / 2, 0.08, 'paint', '#3a1e2a'); }
    K.add(new THREE.ConeGeometry(0.4, 1.6, 6), 'paint', '#3a1e2a', w * 0.3, 4.2, 0.08); // a minaret
    K.box(0.6, 3.4, 0.06, w * 0.3, 1.7, 0.08, 'paint', '#3a1e2a');
  },
  // a sandbag on a rope from the fly gallery
  sandbag(K, o) { const L = o.L || 4; K.seg([0, 0, 0], [0, -L, 0], 0.02, 'paint', '#c8b89a', 4); K.add(new THREE.SphereGeometry(0.35, 10, 8).scale(1, 1.3, 1), 'fabric', '#8a7a5a', 0, -L - 0.4, 0); },
  // the metro car: a body with lit windows; o.len, o.tip (overturned: lies on its side)
  metrocar(K, o) {
    const L = o.len || 14, W = 2.8, H = 3.2;
    K.box(W, H, L, 0, H / 2 + 0.4, 0, 'paintm', o.col || '#b8bfb8');
    K.box(W + 0.04, 0.35, L + 0.02, 0, 1.4, 0, 'paintm', '#2a6a4a');
    for (let i = 0; i < 6; i++) { const z = -L / 2 + 1.4 + i * (L - 2.8) / 5; for (const s of [-1, 1]) K.box(0.05, 1.0, 1.4, s * (W / 2 + 0.01), 2.4, z, o.dark ? 'paint' : 'glow', o.dark ? '#151a18' : '#d8ffe8'); }
    for (const z of [-L / 2 + 2, L / 2 - 2]) for (const x of [-0.8, 0.8]) K.cyl(0.45, 0.45, 0.3, 12, x, 0.45, z, 'metal', '#333', 0, 0, Math.PI / 2);
  },
  // the tunnel boring machine's head, half buried: a disc of cutters
  tbm(K, o) {
    const r = o.r || 4;
    K.cyl(r, r, 1.2, 32, 0, 0, 0, 'metal', '#5a5048', Math.PI / 2, 0, 0);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, rr = r * (0.3 + (i % 3) * 0.25); K.add(new THREE.ConeGeometry(0.2, 0.6, 6).rotateX(Math.PI / 2), 'metal', '#8a8070', Math.cos(a) * rr, Math.sin(a) * rr, 0.85); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; K.box(0.3, r * 2, 0.25, 0, 0, 0.65, 'paintm', '#c8a020', 0, 0, a); }
  },
  // tunnel ribs: a ring of concrete segments every few metres (o.r radius, along z)
  rib(K, o) { const r = o.r || 2.2; K.add(new THREE.TorusGeometry(r, 0.18, 6, 24, Math.PI * 1.15).rotateZ(-0.075 * Math.PI), 'concrete', '#8a8a84', 0, 0, 0); },
  // emergency lamp
  elamp(K, o) { K.box(0.4, 0.2, 0.15, 0, 0, 0, 'paint', '#222'); K.box(0.3, 0.12, 0.05, 0, 0, 0.08, 'glow', '#ff2a1a'); },
  // sleeping place of the choir: bedrolls, candles, a sign
  camp(K, o, A) {
    for (let i = 0; i < 4; i++) K.box(0.8, 0.15, 2.0, -1.5 + i * 1.0, 0.08, 0, 'fabric', ['#5a3a6a', '#2a4a6a', '#6a5a2a', '#6a2a2a'][i]);
    for (let i = 0; i < 6; i++) { K.cyl(0.04, 0.04, 0.2, 6, -1.8 + i * 0.7, 0.1, 1.3, 'paint', CREAM); K.ball(0.04, -1.8 + i * 0.7, 0.25, 1.3, 'glow', '#ffb050', 6); }
    if (A) { K.box(1.6, 0.7, 0.05, 0, 1.8, -1.2, 'paint', '#e8e0cf'); K.text(A, 'اششش', 1.5, 0.5, 0, 1.8, -1.17, '#111111', 0, 'neonsoft'); }
  },
  // the bell: o.r = mouth radius. Lathe profile of a church bell
  bell(K, o) {
    const r = o.r || 4, h = r * 1.5;
    const prof = [[r, 0], [r * 0.98, 0.08 * h], [r * 0.8, 0.2 * h], [r * 0.62, 0.45 * h], [r * 0.58, 0.75 * h], [r * 0.5, 0.92 * h], [r * 0.25, h], [0.01, h * 1.01]].map(([a, b]) => new THREE.Vector2(a, b));
    K.add(new THREE.LatheGeometry(prof, 40), 'gold', '#b8873a', 0, 0, 0);
    K.add(new THREE.TorusGeometry(r * 0.97, 0.12, 8, 40).rotateX(Math.PI / 2), 'gold', GOLD, 0, 0.1, 0);
    for (let i = 0; i < 2; i++) K.add(new THREE.TorusGeometry(r * (0.62 - i * 0.03), 0.06, 6, 40).rotateX(Math.PI / 2), 'gold', GOLD, 0, h * (0.45 + i * 0.12), 0);
    K.ball(r * 0.22, 0, r * 0.25, 0, 'gold', '#6a4a20', 12); // clapper
    if (o.chain) K.cyl(0.15, 0.15, o.chain, 8, 0, h + o.chain / 2, 0, 'metal', '#333');
  },
  // floating sheets of music on the cistern water
  sheets(K, o) { for (let i = 0; i < (o.n || 6); i++) { const a = i * 2.3, r = 1 + (i % 3); K.box(0.3, 0.01, 0.42, Math.cos(a) * r, 0, Math.sin(a) * r, 'paint', '#efe6d0', 0, a, 0); } },
  // conductor's stand with the baton and a score full of rests
  podium(K, o) { K.cyl(0.03, 0.03, 1.2, 6, 0, 0.6, 0, 'gold', BRASS); K.box(0.6, 0.04, 0.45, 0, 1.25, 0, 'wood', '#3a2618', -0.5, 0, 0); K.box(0.55, 0.01, 0.38, 0, 1.28, 0.01, 'paint', '#f2ead8', -0.5, 0, 0); K.seg([-0.2, 1.33, 0.05], [0.25, 1.36, -0.1], 0.008, 'paint', '#f8f8f0', 4); },
};
