// Decorations: every 'deco' part the level generators place (shutters, neon, the tram, the clock...)
// becomes plain geometry here, coloured per vertex so a whole district merges into a few draw calls.
// Local frame of every deco: origin at its mark, +z points out of the wall toward the player, +y up.
// Final art can replace any kind: data/slots.json -> deco_<kind> (a glTF placed at the same origin).
import * as THREE from 'three/webgpu';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const PAL = {
  paint: ['#4f7466', '#8a3f2f', '#3f5b80', '#9a8650', '#6a4f7a'],
  cloth: ['#b3262e', '#d99a1e', '#1f6f8b', '#6d2a8a', '#2f8a4f', '#e8e0cf'],
  awning: ['#c43b2a', '#2a7a9a', '#d8a21c'],
  spice: { red: '#b3361c', yellow: '#d9a21b', green: '#6a7f2a', orange: '#d56a1b' },
  dye: ['#1d2a7a', '#9a1622', '#d9a21b'],
};

// A tiny builder: shapes in deco-local space, each tagged with a material key and a colour.
export class Kit {
  constructor() { this.parts = []; this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.m4 = new THREE.Matrix4(); }
  add(g, mat, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    g = g.index ? g.toNonIndexed() : g;
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
    const n = g.attributes.position.count;
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    const c = new THREE.Color(col), arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    this.e.set(rx, ry, rz); this.q.setFromEuler(this.e); this.m4.compose(V(x, y, z), this.q, V(1, 1, 1)); g.applyMatrix4(this.m4);
    this.parts.push({ g, m: mat }); return g;
  }
  box(w, h, d, x, y, z, mat, col, rx, ry, rz) { return this.add(new THREE.BoxGeometry(w, h, d), mat, col, x, y, z, rx, ry, rz); }
  cyl(r0, r1, h, seg, x, y, z, mat, col, rx, ry, rz, open) { return this.add(new THREE.CylinderGeometry(r0, r1, h, seg, 1, !!open), mat, col, x, y, z, rx, ry, rz); }
  ball(r, x, y, z, mat, col, seg = 10) { return this.add(new THREE.SphereGeometry(r, seg, Math.max(4, seg >> 1)), mat, col, x, y, z); }
  // a rod between two points
  seg(a, b, r, mat, col, sides = 6) {
    const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); d.normalize();
    const g = new THREE.CylinderGeometry(r, r, L, sides, 1, true);
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d);
    g.applyQuaternion(q); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    return this.add(g, mat, col);
  }
  tube(pts, r, mat, col, seg = 32) { const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...p))); return this.add(new THREE.TubeGeometry(c, seg, r, 6, false), mat, col); }
  // a text plane from the neon atlas (cell uv remapped)
  text(atlas, str, w, h, x, y, z, col, ry = 0, mat = 'neon', rz = 0) {
    const g = new THREE.PlaneGeometry(w, h); if (rz) g.rotateZ(rz); const cell = atlas.cell(str), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (cell.c + uv.getX(i)) / atlas.cols, 1 - (cell.r + 1 - uv.getY(i)) / atlas.rows);
    return this.add(g, mat, col, x, y, z, 0, ry, 0);
  }
}

// Arabic shop names drawn once into one canvas atlas (fonts: OFL, see CREDITS.txt)
export class NeonAtlas {
  constructor() {
    this.cols = 4; this.rows = 8; this.cw = 512; this.ch = 160; this.map = new Map();
    this.canvas = document.createElement('canvas'); this.canvas.width = this.cols * this.cw; this.canvas.height = this.rows * this.ch;
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
  }
  cell(str) {
    if (!this.map.has(str)) { const i = this.map.size % (this.cols * this.rows); this.map.set(str, { c: i % this.cols, r: (i / this.cols) | 0 }); }
    return this.map.get(str);
  }
  async draw() {
    try { await Promise.all([document.fonts.load('120px Rakkas', 'شاي'), document.fonts.load('700 100px Plex', 'B3')]); } catch { }
    const x = this.canvas.getContext('2d'); x.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (const [s, { c, r }] of this.map) {
      const latin = /^[\x00-\x7f]+$/.test(s);
      x.save(); x.translate(c * this.cw + this.cw / 2, r * this.ch + this.ch / 2);
      x.font = latin ? '700 104px Plex, sans-serif' : '112px Rakkas, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = latin ? 'ltr' : 'rtl';
      let w = x.measureText(s).width; const k = Math.min(1, (this.cw - 40) / w); x.scale(k, 1);
      x.shadowColor = '#fff'; x.shadowBlur = 18; x.fillStyle = '#fff'; x.fillText(s, 0, 6); x.shadowBlur = 0; x.fillText(s, 0, 6);
      x.restore();
    }
    this.tex.needsUpdate = true;
  }
}

const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };

// ------------------------------------------------------------------ builders, one per deco kind
export const DECO = {
  shutter(K, o) {
    const w = o.w || 3, h = o.h || 2.6, col = PAL.paint[(o.col || 0) % 5];
    K.box(w, h, 0.06, 0, h / 2, 0.04, 'ribbed', col);
    K.box(w + 0.24, 0.32, 0.34, 0, h + 0.16, 0.17, 'paint', '#3a3733');
    K.box(w, 0.08, 0.1, 0, 0.12, 0.09, 'paintm', '#4a4a4a');
    K.box(0.12, 0.16, 0.06, w * 0.3, 0.3, 0.12, 'paintm', '#b08a3a'); // padlock
  },
  balcony(K, o) {
    const w = o.w || 2.6;
    K.box(w, 0.16, 1.1, 0, 0, 0.55, 'paint', '#8d8578');
    K.box(w, 0.05, 0.05, 0, 1.0, 1.08, 'paintm', '#2b2b2b');
    for (const s of [-1, 1]) K.box(0.05, 0.05, 1.1, s * w / 2, 1.0, 0.55, 'paintm', '#2b2b2b');
    for (let x = -w / 2; x <= w / 2 + 0.01; x += 0.22) K.box(0.025, 0.95, 0.025, x, 0.5, 1.08, 'paintm', '#2b2b2b');
    if (hash(o.x, o.z) > 0.5) { K.cyl(0.16, 0.12, 0.3, 8, w / 2 - 0.35, 0.23, 0.7, 'paint', '#8a4a2a'); K.ball(0.28, w / 2 - 0.35, 0.55, 0.7, 'paint', '#2f5a2a', 8); }
    if (hash(o.z, o.x) > 0.6) for (let i = 0; i < 3; i++) K.box(0.45, 0.6, 0.02, -w / 2 + 0.5 + i * 0.6, 0.75, 0.5, 'fabric', PAL.cloth[(i + ((o.x * 7) | 0)) % 6]);
  },
  ac(K) {
    K.box(0.85, 0.55, 0.32, 0, 0.275, 0.16, 'paint', '#c9c6bd');
    K.cyl(0.2, 0.2, 0.03, 16, 0.16, 0.28, 0.33, 'paintm', '#2c2c2c', Math.PI / 2);
    K.box(0.02, 1.6, 0.02, -0.3, -0.8, 0.1, 'paintm', '#555');
  },
  window(K, o) {
    K.box(1.3, 1.6, 0.1, 0, 0, 0.05, 'paint', '#3b2a1e');
    K.box(1.12, 1.42, 0.02, 0, 0, 0.1, o.lit ? 'glow' : 'glass', o.lit ? '#a8682a' : '#0b1016');
    K.box(0.05, 1.42, 0.04, 0, 0, 0.12, 'paint', '#3b2a1e'); K.box(1.12, 0.05, 0.04, 0, 0.2, 0.12, 'paint', '#3b2a1e');
    const c = PAL.paint[Math.abs((o.x * 3 + o.z) | 0) % 5];
    for (const s of [-1, 1]) K.box(0.6, 1.55, 0.04, s * 0.98, 0, 0.32, 'ribbed', c, 0, s * 1.0, 0);
  },
  neon(K, o, A) {
    const k = o.s || 1; K.box(2.5 * k, 0.92 * k, 0.08, 0, 0, 0.04, 'paint', '#161514');
    K.text(A, o.text || '؟', 2.35 * k, 0.73 * k, 0, 0.02 * k, 0.1, o.col || '#3ef2ff', 0, o.steady ? 'neonsoft' : 'neon');
    for (const [w, h, x, y] of [[2.5 * k, 0.03, 0, 0.47 * k], [2.5 * k, 0.03, 0, -0.47 * k], [0.03, 0.94 * k, 1.25 * k, 0], [0.03, 0.94 * k, -1.25 * k, 0]]) K.box(w, h, 0.03, x, y, 0.1, 'glow', new THREE.Color(o.col || '#3ef2ff').multiplyScalar(0.35));
  },
  eyearch(K, o) {
    const w = o.w || 7, h = o.h || 7.5, cy = h * 0.68, hw = w / 2 - 0.35;
    for (const s of [-1, 1]) { K.box(0.7, h, 0.7, s * (w / 2 + 0.2), h / 2, 0, 'paint', '#4a4038'); K.box(0.9, 0.3, 0.9, s * (w / 2 + 0.2), h + 0.15, 0, 'paint', '#2e2925'); }
    K.box(w + 1.2, 0.45, 0.45, 0, h + 0.45, 0, 'paintm', '#2a2622');
    const up = [], lo = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12, x = -hw + t * hw * 2, k = Math.sin(t * Math.PI); up.push([x, cy + k * h * 0.24, 0.1]); if (t < 0.78) lo.push([x, cy - k * h * 0.2, 0.1]); }
    K.tube(up, 0.1, 'glow', '#4fe8ff', 40); K.tube(lo, 0.1, 'glow', '#4fe8ff', 30);
    K.tube(up.map((p) => [p[0], p[1], -0.1]), 0.16, 'paintm', '#252525', 20);
    K.add(new THREE.TorusGeometry(0.95, 0.09, 8, 32), 'glow', '#ff3e6a', 0, cy, 0.12);
    K.add(new THREE.CircleGeometry(0.48, 24), 'glow', '#ff1a1a', 0, cy, 0.14);
    K.box(0.6, 0.2, 0.2, hw * 0.75, cy - h * 0.18, 0.1, 'paintm', '#252525', 0, 0, -0.7); // the broken end hangs
  },
  kiosk(K, o, A) {
    K.box(2.4, 2.4, 0.1, 0, 1.2, -0.78, 'paint', '#2f5a54');
    for (const s of [-1, 1]) K.box(0.1, 2.5, 0.1, s * 1.15, 1.25, 0.75, 'paintm', '#3a3a3a');
    K.box(2.9, 0.08, 2.0, 0, 2.5, 0.05, 'ribbed', '#8a2e22', 0.12);
    K.cyl(0.18, 0.22, 0.5, 12, 0.6, 1.3, 0.15, 'paintm', '#b08a3a'); K.cyl(0.03, 0.03, 0.2, 6, 0.6, 1.62, 0.15, 'paintm', '#b08a3a');
    for (let i = 0; i < 5; i++) K.cyl(0.04, 0.035, 0.1, 8, -0.8 + i * 0.16, 1.1, 0.4, 'glass', '#8a4a20');
    for (let i = 0; i < 4; i++) K.box(2.0, 0.03, 0.25, 0, 1.4 + i * 0.25, -0.62, 'paint', '#5a3a22');
    K.ball(0.07, 0, 2.3, 0.4, 'glow', '#ffcc80', 8);
    K.text(A, 'شاي', 1.3, 0.42, 0, 2.85, 0.95, '#ffe14a');
  },
  umbrella(K, o) {
    const t = (o.tilt || 1) * 0.12, col = PAL.cloth[(o.col || 0) % 6];
    K.cyl(0.03, 0.03, 2.5, 6, 0, 1.25, 0, 'paintm', '#777', t);
    K.add(new THREE.ConeGeometry(1.55, 0.5, 10, 1, true), 'fabric', col, 0, 2.5, Math.sin(t) * 1.25, t);
    K.cyl(0.25, 0.3, 0.12, 10, 0, 0.06, 0, 'paint', '#333');
  },
  cart(K) {
    K.box(1.7, 0.12, 1.0, 0, 0.75, 0, 'paint', '#6a4a2a');
    for (const s of [-1, 1]) K.box(1.7, 0.25, 0.05, 0, 0.9, s * 0.5, 'paint', '#2f5a8a');
    for (const s of [-1, 1]) K.cyl(0.38, 0.38, 0.06, 14, 0.2, 0.38, s * 0.56, 'paintm', '#2a2a2a', Math.PI / 2);
    for (const s of [-1, 1]) K.box(1.2, 0.05, 0.05, -1.3, 0.85, s * 0.35, 'paint', '#6a4a2a');
    K.cyl(0.32, 0.26, 0.55, 16, -0.3, 1.1, 0, 'paintm', '#9a9a9a'); K.cyl(0.33, 0.33, 0.04, 16, -0.3, 1.39, 0, 'paintm', '#b0b0b0');
    K.ball(0.08, 0.5, 1.3, 0, 'glow', '#ffd080', 8); K.cyl(0.01, 0.01, 0.4, 4, 0.5, 1.5, 0, 'paintm', '#333');
  },
  clothwall(K, o) {
    const w = o.w || 3, h = o.h || 2.7, sx = Math.max(4, Math.round(w * 4));
    K.cyl(0.03, 0.03, w, 6, 0, h, 0, 'paintm', '#5a5a5a', 0, 0, Math.PI / 2);
    for (const [k, dz, c] of [[1, 0, o.col || 0], [0.55, 0.09, (o.col || 0) + 2]]) {
      const g = new THREE.PlaneGeometry(w * k, h - 0.1, sx, 1), p = g.attributes.position, ph = hash(o.x + dz, o.z) * 6;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 3.1 + ph) * 0.12 + dz);
      g.computeVertexNormals(); K.add(g, 'fabric', PAL.cloth[c % 6], k < 1 ? w * 0.2 : 0, (h - 0.1) / 2 + (k < 1 ? 0.3 : 0), 0, 0, o.yawLocal || 0);
    }
  },
  awning(K, o) {
    const w = o.w || 6, d = o.d || 5, col = PAL.awning[(o.col || 0) % 3];
    const g = new THREE.PlaneGeometry(w, d, 10, 6); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, -Math.sin((p.getX(i) / w + 0.5) * Math.PI) * 0.3 - p.getZ(i) * 0.08);
    g.computeVertexNormals(); K.add(g, 'awning', col, 0, 0, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.cyl(0.04, 0.04, o.y, 6, sx * (w / 2 - 0.1), -o.y / 2, sz * (d / 2 - 0.1), 'paintm', '#3a3a3a');
    K.cyl(0.025, 0.025, 0.7, 5, w / 2 - 0.3, 0.45, d / 2 - 0.3, 'paint', '#8a6a3a');
    K.box(0.18, 0.28, 0.03, w / 2 - 0.3, 0.3, d / 2 - 0.18, 'glow', '#ffcf2a'); // the knot to shoot
  },
  dome(K, o) {
    const r = o.r || 13;
    K.add(new THREE.SphereGeometry(r, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), 'paintd', '#5e4f3e');
    K.cyl(r, r, 21, 28, 0, -10.5, 0, 'paintd', '#6b5a48', 0, 0, 0, true);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; K.box(1.4, 2.6, 0.1, Math.cos(a) * (r - 0.06), -4, Math.sin(a) * (r - 0.06), 'glow', '#2a3e5a', 0, -a + Math.PI / 2, 0); }
    K.cyl(1.6, 1.6, 0.3, 16, 0, r - 0.2, 0, 'glow', '#3a5a8a');
    // the hall ceiling around the drum (at the top of the outer walls, 11 m)
    for (const [w, d, x, z] of [[44, 9, 0, 17.5], [44, 9, 0, -17.5], [9, 26, 17.5, 0], [9, 26, -17.5, 0]]) K.box(w, 0.4, d, x, -21, z, 'paintd', '#3a3029');
  },
  banner(K, o) {
    const L = o.len || 30, w = o.w || 4.5;
    const g = new THREE.PlaneGeometry(w, L, 4, 20), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getY(i) * 0.4) * 0.4);
    g.computeVertexNormals(); K.add(g, 'fabric', '#7a1418', 0, -L / 2, 0);
    K.add(new THREE.TorusGeometry(1.2, 0.12, 8, 24), 'glow', '#ff3a2a', 0, -L + 4, 0.45); K.add(new THREE.CircleGeometry(0.5, 16), 'glow', '#ff2a1a', 0, -L + 4, 0.5);
  },
  vat(K, o) {
    K.cyl(0.8, 0.74, 0.9, 20, 0, 0.45, 0, 'paintm', '#5a5550');
    K.cyl(0.72, 0.72, 0.02, 20, 0, 0.86, 0, 'glass', PAL.dye[(o.col || 0) % 3]);
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + (o.col || 0); K.box(0.14, 0.18, 0.01, Math.cos(a) * 0.79, 0.55, Math.sin(a) * 0.79, 'paint', PAL.dye[(o.col || 0) % 3], 0, -a + Math.PI / 2, 0); }
  },
  dress(K) {
    K.cyl(0.03, 0.03, 1.0, 6, 0, 0.5, 0, 'paintm', '#444'); K.cyl(0.25, 0.25, 0.04, 12, 0, 0.02, 0, 'paintm', '#444');
    K.cyl(0.13, 0.19, 0.55, 12, 0, 1.45, 0, 'fabric', '#f2efe6');
    K.add(new THREE.ConeGeometry(0.7, 1.25, 18, 1, true, 0, Math.PI * 1.5), 'fabric', '#f2efe6', 0, 0.75, 0);
    K.ball(0.1, 0, 1.82, 0, 'paint', '#d8d2c6', 8);
  },
  fountain(K) {
    K.cyl(2.6, 2.7, 0.5, 8, 0, 1.45, 0, 'stone', '#c8bba3');
    K.cyl(2.25, 2.25, 0.04, 16, 0, 1.55, 0, 'water', '#24404a');
    K.cyl(0.32, 0.42, 1.8, 8, 0, 2.3, 0, 'stone', '#b8ab93'); K.cyl(1.1, 0.45, 0.35, 12, 0, 3.3, 0, 'stone', '#c8bba3');
  },
  tram(K, o, A) {
    const L = 11.6, t = 0.06; // nose dips into the fountain basin
    K.box(2.7, 1.25, L, 0, 0.95, 0, 'paintm', '#b8452c', t);
    K.box(2.74, 0.2, L + 0.02, 0, 1.55, 0, 'paint', '#e8dcc0', t);
    K.box(2.68, 0.95, L - 0.8, 0, 2.1, 0, 'glass', '#0c1218', t);
    for (let i = 0; i < 6; i++) K.box(2.7, 0.9, 0.12, 0, 2.1, -L / 2 + 1 + i * (L - 2) / 5, 'paintm', '#b8452c', t);
    for (let i = 0; i < 3; i++) K.box(2.6, 0.6, 1.2, 0, 2.15, -3 + i * 3.1, 'glow', i === 1 ? '#3a3020' : '#5a4a28', t);
    K.box(2.6, 0.28, L - 0.2, 0, 2.72, 0, 'paintm', '#d9cfb8', t);
    K.box(0.8, 0.5, 1.2, 0, 3.1, 0, 'paintm', '#2a2a2a', t); K.seg([0, 3.3, 0], [0, 4.2, 1.5], 0.04, 'paintm', '#333');
    for (const s of [-1, 1]) K.ball(0.16, s * 0.9, 1.15, L / 2 + 0.05, 'glow', '#fff2c0', 10);
    K.text(A, o.board || 'B3', 1.4, 0.45, 0, 2.55, L / 2 + 0.06, '#ffb030');
    for (const z of [-3.6, 3.6]) K.box(2.2, 0.55, 2.4, 0, 0.25, z, 'paintm', '#1d1d1d', t);
  },
  ebox(K) {
    K.box(0.5, 0.5, 0.02, 0, -0.5, 0.42, 'paint', '#e8c21c');
    K.ball(0.07, 0.4, -0.2, 0.42, 'glow', '#ff2a1a', 8);
    K.seg([0, 0, 0], [0, 3.6, -0.3], 0.05, 'paintm', '#1a1a1a');
  },
  pole(K, o) {
    K.cyl(0.08, 0.12, 6.5, 8, 0, 3.25, 0, 'paintm', '#2e3236');
    K.box(1.4, 0.08, 0.08, 0.7, 6.3, 0, 'paintm', '#2e3236'); K.box(0.5, 0.15, 0.3, 1.3, 6.2, 0, 'paintm', '#2e3236');
    K.box(0.4, 0.02, 0.22, 1.3, 6.12, 0, 'glow', '#ffd9a0');
    K.box(0.45, 0.6, 0.45, 0.35, 3.0, 0, 'paintm', '#5a6a5a');
    K.box(0.46, 0.08, 0.46, 0.35, 2.8, 0, 'paint', '#e8c21c'); K.ball(0.05, 0.6, 3.15, 0, 'glow', '#4fd2ff', 6);
  },
  railing(K, o) {
    const w = o.w || 4;
    K.box(w, 0.05, 0.05, 0, 1.0, 0, 'paintm', '#262626');
    for (let x = -w / 2; x <= w / 2 + 0.01; x += 0.25) K.box(0.025, 1.0, 0.025, x, 0.5, 0, 'paintm', '#262626');
  },
  apartment(K) {
    // a family that left in a hurry: food on the table, the TV still on, a photo of four kids
    K.box(14, 0.05, 14, 0, 0.03, 0, 'fabric', '#6a2a22');
    K.box(2.6, 0.5, 0.9, -4, 0.25, -3, 'fabric', '#3a4a6a'); K.box(2.6, 0.6, 0.2, -4, 0.7, -3.45, 'fabric', '#3a4a6a');
    K.box(1.6, 0.05, 0.9, -4, 0.45, -1.3, 'paint', '#5a3a22'); for (const [x, z] of [[-4.7, -1.7], [-3.3, -1.7], [-4.7, -0.9], [-3.3, -0.9]]) K.box(0.05, 0.45, 0.05, x, 0.22, z, 'paint', '#5a3a22');
    K.box(1.2, 0.7, 0.08, -4, 1.2, 1.6, 'glow', '#3a6a8a'); K.box(1.3, 0.8, 0.1, -4, 1.2, 1.65, 'paintm', '#111');
    K.box(1.8, 0.75, 1.0, 3.5, 0.38, -2, 'paint', '#6a4a2a'); for (let i = 0; i < 4; i++) K.cyl(0.12, 0.1, 0.04, 10, 3 + i * 0.35, 0.78, -2, 'paint', '#e8e4dc');
    K.box(2.0, 0.4, 1.6, 4, 0.2, 3, 'fabric', '#c8c0b0'); K.box(2.0, 0.9, 0.1, 4, 0.6, 3.8, 'paint', '#5a3a22');
    K.box(0.5, 0.35, 0.02, 0, 1.9, -6.9, 'paint', '#e8dcc0'); K.box(0.4, 0.26, 0.02, 0, 1.9, -6.88, 'glass', '#3a4a5a');
    K.ball(0.15, 2, 2.2, 0, 'glow', '#ffd8a0', 8);
  },
  acbig(K) {
    for (let i = 0; i < 3; i++) { K.cyl(0.55, 0.55, 0.08, 16, -2 + i * 2, 1.05, 0, 'paintm', '#1d1d1d'); K.box(0.12, 0.04, 1.0, -2 + i * 2, 1.1, 0, 'paintm', '#555', 0, i, 0); }
    for (const s of [-1, 1]) K.cyl(0.08, 0.08, 1.2, 8, s * 3.1, -0.6, 0.5, 'paintm', '#777');
  },
  tank(K, o) { const s = o.s || 1; K.cyl(0.62 * s, 0.62 * s, 1.25 * s, 16, 0, 0.63 * s, 0, 'paint', '#2c4f7a'); K.cyl(0.25 * s, 0.25 * s, 0.1, 12, 0, 1.3 * s, 0, 'paint', '#2c4f7a'); },
  dish(K, o) {
    const s = o.s || 1; K.cyl(0.03, 0.03, 0.9 * s, 6, 0, 0.45 * s, 0, 'paintm', '#888');
    K.add(new THREE.SphereGeometry(0.5 * s, 14, 5, 0, Math.PI * 2, 0, 0.62), 'paint', '#d0cfca', 0, 1.0 * s, 0.2 * s, -1.1);
    K.seg([0, 0.95 * s, 0.25 * s], [0, 1.15 * s, 0.75 * s], 0.015, 'paintm', '#888', 4);
  },
  cage(K, o) {
    const w = 1.2, h = 1.0, d = 0.8;
    for (const [x, z] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) K.box(0.03, h, 0.03, x, h / 2, z, 'paintm', '#6a6a6a');
    for (const y of [0.02, h]) { K.box(w, 0.03, 0.03, 0, y, -d / 2, 'paintm', '#6a6a6a'); K.box(w, 0.03, 0.03, 0, y, d / 2, 'paintm', '#6a6a6a'); K.box(0.03, 0.03, d, -w / 2, y, 0, 'paintm', '#6a6a6a'); K.box(0.03, 0.03, d, w / 2, y, 0, 'paintm', '#6a6a6a'); }
    for (let x = -w / 2; x < w / 2; x += 0.1) K.box(0.008, h, 0.008, x, h / 2, -d / 2, 'paintm', '#6a6a6a');
    if (o.open) K.box(0.5, 0.6, 0.02, w / 2 + 0.25, 0.4, d / 2 - 0.1, 'paintm', '#6a6a6a', 0, 0.9, 0);
    K.box(w, 0.02, d, 0, 0.03, 0, 'paint', '#8a7a5a');
  },
  laundry(K, o) {
    const w = o.w || 12; K.cyl(0.008, 0.008, w, 4, 0, 0, 0, 'paint', '#ddd', 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) K.cyl(0.04, 0.04, 2.4, 6, s * w / 2, -1.2, 0, 'paintm', '#555');
    for (let i = 0; i < 9; i++) { const x = -w / 2 + 0.8 + i * (w - 1.6) / 8, hw = 0.45 + hash(x, o.z) * 0.4, hh = 0.55 + hash(o.z, x) * 0.45; K.box(hw, hh, 0.02, x, -hh / 2, 0, 'fabric', PAL.cloth[(i * 3 + 1) % 6], 0, (hash(x, x) - 0.5) * 0.4, 0); }
  },
  zipline(K, o) {
    const to = o.to ? [o.to[0] - o.x, o.to[1] - o.y, o.to[2] - o.z] : [0, 0, -10];
    K.seg([0, 0, 0], to, 0.02, 'paintm', '#b0b0b0', 4);
    K.cyl(0.05, 0.05, 2.2, 6, 0, -1.1, 0, 'paintm', '#555'); K.cyl(0.05, 0.05, 2.2, 6, to[0], to[1] - 1.1, to[2], 'paintm', '#555');
    K.add(new THREE.TorusGeometry(0.16, 0.03, 6, 16), 'glow', '#ffd23a', 0, -0.35, -0.3); // the handle: grab here
  },
  watertower(K, o) {
    const h = o.h || 20;
    for (const [x, z] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) K.cyl(0.13, 0.16, h, 6, x, h / 2, z, 'paintm', '#3a3530');
    for (let y = 3; y < h; y += 4.5) { K.seg([-1.2, y, -1.2], [1.2, y + 3, 1.2], 0.05, 'paintm', '#3a3530'); K.seg([1.2, y, -1.2], [-1.2, y + 3, 1.2], 0.05, 'paintm', '#3a3530'); }
    K.box(3.2, 0.2, 3.2, 0, h - 0.1, 0, 'paintm', '#3a3530');
    K.cyl(1.4, 1.4, 2.0, 16, 0, h + 1.2, -0.3, 'paint', '#6b6b63'); K.add(new THREE.ConeGeometry(1.5, 0.8, 16), 'paint', '#4a4a44', 0, h + 2.6, -0.3);
  },
  pyramid(K, o) {
    const s = o.s || 1, c = PAL.spice[o.col] || '#b3361c';
    K.add(new THREE.ConeGeometry(0.85 * s, 0.95 * s, 4), 'spice', c, 0, 0.47 * s, 0, 0, Math.PI / 4, 0);
    K.cyl(0.03, 0.03, 0.4, 4, 0.2, 0.9 * s, 0, 'paint', '#e8e0cf'); K.box(0.25, 0.14, 0.01, 0.32, 1.05 * s, 0, 'paint', '#e8e0cf');
  },
  calendar(K) {
    K.box(0.6, 0.8, 0.01, 0, 0, 0.01, 'paint', '#ece6d6'); K.box(0.6, 0.15, 0.012, 0, 0.32, 0.012, 'paint', '#9a1622');
    for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) { const x = -0.24 + c * 0.095, y = 0.18 - r * 0.12; K.box(0.06, 0.008, 0.012, x, y, 0.014, 'paint', '#1a1a1a', 0, 0, 0.7); if (r * 6 + c < 19) K.box(0.06, 0.008, 0.012, x, y, 0.015, 'paint', '#1a1a1a', 0, 0, -0.7); }
  },
  ledger(K) {
    K.box(1.2, 0.06, 0.7, 0, 0.8, 0, 'paint', '#4a3020'); for (const [x, z] of [[-0.55, -0.3], [0.55, -0.3], [-0.55, 0.3], [0.55, 0.3]]) K.box(0.05, 0.8, 0.05, x, 0.4, z, 'paint', '#4a3020');
    K.box(0.45, 0.05, 0.32, 0, 0.86, 0, 'paint', '#ece6d6'); K.box(0.47, 0.03, 0.34, 0, 0.83, 0, 'paint', '#3a1a12');
    K.ball(0.06, 0.4, 1.05, -0.2, 'glow', '#ffc070', 6);
  },
  stallburn(K) {
    for (const [x, z] of [[-1.2, -0.6], [1.2, -0.6], [-1.2, 0.6], [1.2, 0.6]]) K.box(0.1, 1.8, 0.1, x, 0.9, z, 'paint', '#1c1714', 0, 0, (x > 0 ? 0.15 : -0.1));
    K.box(2.8, 0.06, 1.6, 0.1, 1.75, 0, 'paint', '#2a1e16', 0.25, 0, 0.2);
    for (let i = 0; i < 5; i++) K.box(0.2, 0.08, 0.2, -1 + i * 0.5, 0.06, (i % 2) * 0.4 - 0.2, 'glow', '#ff5a1a');
  },
  tower(K, o) {
    const r = o.r || 6, h = o.h || 28;
    K.add(new THREE.CylinderGeometry(r - 0.1, r + 0.4, h, 12), 'stone', '#a99a80', 0, h / 2, 0, 0, Math.PI / 12, 0);
    for (let y = 4; y < h; y += 6) K.add(new THREE.CylinderGeometry(r + 0.45, r + 0.45, 0.4, 12), 'stone', '#8a7d66', 0, y, 0, 0, Math.PI / 12, 0);
    for (let i = 0; i < 12; i++) for (const y of [6, 14, 22]) { const a = (i / 12) * Math.PI * 2; if ((i + y) % 3) continue; K.box(0.8, 1.6, 0.1, Math.cos(a) * (r + 0.32), y, Math.sin(a) * (r + 0.32), 'glow', '#ffb060', 0, -a + Math.PI / 2, 0); }
  },
  ringrail(K, o) {
    const r = o.r || 18;
    K.add(new THREE.TorusGeometry(r - 0.1, 0.05, 6, 96), 'paintm', '#2a2622', 0, 1.0, 0, Math.PI / 2);
    for (let i = 0; i < 64; i++) { const a = (i / 64) * Math.PI * 2; K.box(0.07, 1.0, 0.07, Math.cos(a) * (r - 0.1), 0.5, Math.sin(a) * (r - 0.1), 'paintm', '#2a2622'); }
  },
  firegate(K) { K.add(new THREE.PlaneGeometry(2.6, 3.6), 'fire', '#ff6a1a', 0, 1.7, 0); K.add(new THREE.PlaneGeometry(2.6, 3.6), 'fire', '#ff6a1a', 0, 1.7, 0, 0, Math.PI, 0); },
  dial(K, o) {
    const r = o.r || 11.6, hole = o.hole || 0, hw = 0.62, inner = 5.8;
    const mk = (r0, r1, a0, a1) => { const g = new THREE.RingGeometry(r0, r1, 48, 1, -a1, a1 - a0); g.rotateX(-Math.PI / 2); return g; };
    K.add(mk(inner, r, hole + hw, hole + Math.PI * 2 - hw), 'dialface', '#d8ceb4'); K.add(mk(8.7, r, hole - hw, hole + hw), 'dialface', '#d8ceb4');
    const under = mk(inner, r, hole + hw, hole + Math.PI * 2 - hw); under.rotateX(Math.PI); under.translate(0, -0.6, 0); K.add(under, 'stone', '#8a7d66');
    K.cyl(r, r, 0.6, 64, 0, -0.3, 0, 'stone', '#8a7d66', 0, 0, 0, true);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; K.box(i % 3 ? 0.25 : 0.5, 0.03, 1.4, Math.cos(a) * 10.4, 0.02, Math.sin(a) * 10.4, 'paint', '#2a2420', 0, -a, 0); }
    K.add(new THREE.TorusGeometry(r + 0.15, 0.05, 6, 96), 'paintm', '#2a2622', 0, 1.2, 0, Math.PI / 2);
    for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; K.box(0.06, 1.2, 0.06, Math.cos(a) * (r + 0.15), 0.6, Math.sin(a) * (r + 0.15), 'paintm', '#2a2622'); }
  },
  clockface(K, o) {
    const r = o.r || 10;
    K.add(new THREE.CircleGeometry(r, 64), 'face', '#ffe2a8', 0, r, 0);
    K.add(new THREE.TorusGeometry(r, 0.35, 8, 64), 'paintm', '#2a2420', 0, r, 0.05);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; K.box(0.35, i % 3 ? 1.0 : 1.8, 0.1, Math.sin(a) * (r - 1.3), r + Math.cos(a) * (r - 1.3), 0.08, 'paint', '#1d1814', 0, 0, -a); }
    K.box(0.8, r, 0.8, 0, r / 2, -0.5, 'stone', '#8a7d66');
  },
};

// hanging shop signs (collision boxes marked sign:1): a board on two chains
export function signDeco(K, b, A, rng) {
  const txt = ['عطور', 'ذهب', 'فول', 'شاي', 'حلويات'][(Math.abs(b.x * 7 + b.z) | 0) % 5];
  K.box(0.1, 1.0, 1.7, 0, 0, 0, 'paint', PAL.paint[(Math.abs(b.z) | 0) % 5]);
  for (const s of [-1, 1]) K.text(A, txt, 1.5, 0.5, s * 0.06, 0, 0, '#ffe8b0', s * Math.PI / 2, 'neonsoft');
  for (const s of [-1, 1]) K.seg([0, 0.5, s * 0.7], [-0.2 * (b.hang || 1), 1.6, s * 0.7], 0.012, 'paintm', '#333', 4);
}
