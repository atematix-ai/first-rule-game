// Decorations for districts 3-5 (port, glass tower, the System's core). Same contract as decos.js:
// primitives in a local frame (origin at the mark, +z toward the player, +y up), coloured per vertex.
// Final art can replace any kind through data/slots.json -> deco_<kind>.
import * as THREE from 'three/webgpu';

const YEL = '#d8a020', RUST = '#7a3a22', STEEL = '#5a646e';

export const DECO3 = {
  // ------------------------------------------------------------ district 3: the flying port
  // the door end of a container (the box itself is the collision box): bars, hinges, a stencil band
  cdoor(K, o) {
    const c = new THREE.Color(o.col || '#b8412e').multiplyScalar(0.7).getStyle();
    for (const z of [3.01, -3.01]) {
      K.box(2.36, 2.5, 0.04, 0, 1.3, z, 'paintm', c);
      for (const x of [-0.85, -0.3, 0.3, 0.85]) K.box(0.04, 2.4, 0.06, x, 1.3, z * 1.008, 'paintm', '#3a3a3a');
    }
    K.box(2.42, 0.1, 6.04, 0, 2.58, 0, 'paintm', c); K.box(2.42, 0.1, 6.04, 0, 0.05, 0, 'paintm', '#2a2a2a');
  },
  // the broken edge of a floating quay slab: rebar and a jagged lip underneath
  slabedge(K, o) {
    const w = o.w || 20, d = o.d || 16;
    for (const s of [-1, 1]) for (let i = 0; i < 10; i++) K.seg([-w / 2 + (i + 0.5) * w / 10, 0.2, s * d / 2], [-w / 2 + (i + 0.5) * w / 10 + 0.2, -0.6, s * (d / 2 + 0.4)], 0.03, 'paintm', '#5a3a2a', 4);
    K.add(new THREE.ConeGeometry(w * 0.35, 5, 7), 'concrete', '#7a746a', 0, -2.5, 0, Math.PI, 0, 0);
  },
  bollard(K) { K.cyl(0.22, 0.28, 0.75, 10, 0, 0.38, 0, 'paintm', '#2a2a2a'); K.cyl(0.32, 0.32, 0.08, 10, 0, 0.78, 0, 'paintm', '#2a2a2a'); },
  // a harbour crane: four legs, a cab, a long boom, a hook on a cable
  crane(K, o) {
    const h = o.h || 24, b = o.boom || 20;
    for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) K.box(0.5, h, 0.5, x, h / 2, z, 'paintm', YEL);
    for (let y = 4; y < h; y += 4) { K.box(4.4, 0.25, 0.25, 0, y, -2, 'paintm', YEL); K.box(4.4, 0.25, 0.25, 0, y, 2, 'paintm', YEL); K.box(0.25, 0.25, 4.4, -2, y, 0, 'paintm', YEL); K.box(0.25, 0.25, 4.4, 2, y, 0, 'paintm', YEL); }
    K.box(4, 3, 4, 0, h + 1.5, 0, 'paintm', '#e8e4dc'); K.box(3.6, 1.2, 0.05, 0, h + 2, 2.03, 'glow', '#9fd0ff');
    K.box(1.2, 1.2, b, 0, h + 3.5, -b / 2 + 2, 'paintm', YEL); K.box(1.2, 1.2, 8, 0, h + 3.5, 6, 'paintm', YEL); K.box(2.6, 2.4, 2.6, 0, h + 3.5, 9, 'concrete', '#6a6a6a');
    K.seg([0, h + 3, -b + 3], [0, h - 9, -b + 3], 0.04, 'paintm', '#222', 4); K.box(0.8, 0.9, 0.5, 0, h - 9.4, -b + 3, 'paintm', '#c83020');
  },
  // the hull of the flying ship below its deck: red below the line, dark above, a bulb at the bow
  hull(K, o) {
    const L = o.len || 60, w = o.w || 14;
    K.box(w + 0.6, 4, L, 0, 7.5, 0, 'steel', '#2a2e34'); K.box(w, 6, L - 2, 0, 2.5, 0, 'steel', '#8a2a22');
    K.add(new THREE.CylinderGeometry(w / 2, w / 2, 6, 16, 1, false, 0, Math.PI), 'steel', '#2a2e34', 0, 7.5, L / 2, 0, 0, 0);
    K.ball(2.4, 0, 1.5, L / 2 + 1, 'steel', '#8a2a22', 12);
    for (let z = -L / 2 + 4; z < L / 2; z += 6) K.box(0.08, 0.6, 0.6, w / 2 + 0.32, 8, z, 'paint', '#e8e4dc');
    K.cyl(1.6, 1.6, 0.4, 16, 0, 1, -L / 2 - 0.2, 'metal', '#8a7a50', Math.PI / 2, 0, 0); // the screw
  },
  // a lattice tower (crane leg) going down into the haze
  lattice(K, o) {
    const h = o.h || 60;
    for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) K.box(0.35, h, 0.35, x, h / 2, z, 'paintm', YEL);
    for (let y = 3; y < h; y += 3) for (const s of [-1, 1]) { K.seg([-1.5, y - 3, s * 1.5], [1.5, y, s * 1.5], 0.06, 'paintm', YEL, 4); K.seg([s * 1.5, y - 3, -1.5], [s * 1.5, y, 1.5], 0.06, 'paintm', YEL, 4); }
  },
  hook(K, o) { const L = o.L || 6; K.seg([0, L, 0], [0, 0.6, 0], 0.03, 'paintm', '#222', 4); K.box(0.7, 0.8, 0.4, 0, 0.4, 0, 'paintm', '#c83020'); K.add(new THREE.TorusGeometry(0.3, 0.07, 6, 12, Math.PI * 1.4), 'metal', '#555', 0, -0.2, 0); },
  tug(K) {
    K.box(3.6, 2.2, 8, 0, 1.1, 0, 'steel', '#2a4a6a'); K.box(3.8, 0.4, 8.2, 0, 2.3, 0, 'paintm', '#c83020');
    K.box(2.4, 2.4, 3, 0, 3.6, 0.8, 'paintm', '#e8e4dc'); K.box(2.2, 0.7, 0.05, 0, 4.2, 2.32, 'glass', '#203040'); K.cyl(0.4, 0.4, 1.6, 10, 0, 5.4, -0.4, 'paintm', '#2a2a2a');
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) K.add(new THREE.TorusGeometry(0.35, 0.12, 6, 12), 'paint', '#1a1a1a', s * 1.85, 1.4, -2.5 + i * 1.7, 0, Math.PI / 2, 0);
  },
  // a great drop of the sea hanging in the air
  blob(K, o) { const r = o.r || 4; K.add(new THREE.SphereGeometry(r, 24, 16).scale(1, 0.82, 1), 'water', '#2a6a8a', 0, 0, 0); K.ball(r * 0.25, r * 0.5, -r * 0.9, 0.3, 'water', '#2a6a8a', 10); },
  // the balance beam over the scale, with its pivot drum
  beam(K, o) { const L = o.L || 34; K.box(1.4, 1.8, L, 0, 0, 0, 'paintm', YEL); K.cyl(1.6, 1.6, 3.4, 20, 0, 0, 0, 'metal', '#5a5048', 0, 0, Math.PI / 2); for (const s of [-1, 1]) K.box(2.2, 2.2, 1.2, 0, -0.6, s * (L / 2 - 0.6), 'paintm', '#c83020'); },
  chains(K, o) { const s = o.s || 7, top = o.top || 24; for (const [x, z] of [[-s, -s], [s, -s], [-s, s], [s, s]]) K.seg([x, 0, z], [0, top, 0], 0.06, 'metal', '#3a3a3a', 4); },
  aframe(K, o) { const h = o.h || 50; for (const s of [-1, 1]) K.seg([0, 0, s * 12], [0, h, 0], 0.7, 'paintm', YEL, 6); K.box(1.2, 1.2, 10, 0, h * 0.45, 0, 'paintm', YEL); },
};
