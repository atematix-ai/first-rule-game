// Decorations for district 5 (the System's heart). Same contract as decos.js: primitives in a local frame
// (origin at the mark, +z toward the player, +y up), coloured per vertex. Any kind can be replaced by
// final art through data/slots.json -> deco_<kind>.
import * as THREE from 'three/webgpu';

const PI = Math.PI;
const DECK = '#3a3842', VIO = '#b890ff', WHITE = '#eef0f2', RED = '#ff3040';
const SIGNS = ['عطارة', 'فول وطعمية', 'حلاقة', 'ذهب', 'أقمشة', 'هواتف', 'كشري', 'صيدلية', 'مكوجي', 'عصير'];
const NEON = ['#ff4fa0', '#3fe0ff', '#ffd040', '#7aff6a', '#ff7a2a'];

export const DECO5 = {
  // the bridge's handrails following the deck up the bend
  bridgerail(K, o) {
    const hw = o.hw || 7, segs = [[1, -31, 0, 0], ...(o.segs || []), [-71, -82, 15, 15]];
    for (const [z0, z1, y0, y1] of segs) for (const s of [-1, 1]) {
      K.tube([[s * hw, y0 + 1.05, z0], [s * hw, y1 + 1.05, z1]], 0.06, 'paintm', '#9aa0a8', 6);
      K.tube([[s * hw, y0 + 0.55, z0], [s * hw, y1 + 0.55, z1]], 0.04, 'paintm', '#9aa0a8', 6);
      const n = Math.max(1, Math.round((z0 - z1) / 2.5));
      for (let i = 0; i <= n; i++) { const t = i / n; K.box(0.08, 1.05, 0.08, s * hw, y0 + (y1 - y0) * t + 0.52, z0 + (z1 - z0) * t, 'paintm', '#7a8088'); }
      K.tube([[s * hw, y0 - 0.2, z0], [s * hw, y1 - 0.2, z1]], 0.22, 'concrete', '#5a5862', 4); // the deck's edge
    }
    for (let z = -2; z > -31; z -= 6) K.box(0.18, 0.02, 2.4, 0, 0.02, z, 'paint', '#d8d0a0'); // lane dashes
  },
  // above the tear the deck goes on straight up, then curls back over your head; cars stay parked on it
  bridgeloop(K, o) {
    const w = o.w || 14, R = 22, y0 = 45;
    for (let i = 0; i < 20; i++) {
      const a0 = i / 20 * PI * 0.85, a1 = (i + 1) / 20 * PI * 0.85, am = (a0 + a1) / 2;
      const p = (a) => [y0 + Math.sin(a) * R, R - Math.cos(a) * R];
      const [ya, za] = p(a0), [yb, zb] = p(a1), len = Math.hypot(yb - ya, zb - za) + 0.2;
      K.box(w, 0.9, len, 0, (ya + yb) / 2, (za + zb) / 2 - 0.6, 'asphalt', DECK, -(PI / 2 - am));
      for (const s of [-1, 1]) K.box(0.3, 1.2, len, s * w / 2, (ya + yb) / 2, (za + zb) / 2 - 0.6, 'concrete', '#5a5862', -(PI / 2 - am));
    }
    // cars parked on the upright deck (noses up), lane dashes, lamps sticking out sideways
    const cols = ['#8a2a2a', '#2a4a7a', '#c8c0a8', '#2a2a2e', '#6a7a3a', '#c86a1a'];
    [[-4.5, 8], [3, 13], [-1.5, 19], [4.5, 25], [-3.5, 31], [1.5, 38], [-5, 42]].forEach(([x, y], i) => {
      K.box(2, 4.2, 1.4, x, y, 0.9, 'paint', cols[i % cols.length]); K.box(1.8, 2.2, 1.0, x, y - 0.2, 1.9, 'glass', '#1a2028');
      for (const s of [-1, 1]) for (const t of [-1, 1]) K.cyl(0.36, 0.36, 0.25, 10, x + s * 1.0, y + t * 1.35, 0.5, 'paintm', '#1a1a1a', 0, 0, PI / 2);
    });
    for (let y = 5; y < 44; y += 4) K.box(0.18, 2.4, 0.04, 0, y, 0.62, 'paint', '#d8d0a0');
    for (const [s, y] of [[-1, 12], [1, 22], [-1, 34]]) { K.box(0.12, 0.12, 5, s * (w / 2 - 0.5), y, 3, 'paintm', '#2e3236'); K.box(0.5, 0.3, 0.3, s * (w / 2 - 0.5), y, 5.4, 'glow', '#ffd9a0'); }
  },
  // the tear in the upright deck: torn edges, bent bars, a violet glow behind
  tear(K) {
    for (const [x, y, r] of [[-3, 0.6, 0.5], [-3.2, 2.4, -0.4], [3.1, 1.2, 0.6], [2.9, 3.4, -0.3], [-1.6, 4.1, 0.2], [1.4, 4.2, -0.5]]) K.box(1.6, 0.5, 1.3, x, y, 0, 'asphalt', DECK, 0, 0, r);
    for (const [x, y] of [[-2.8, 1.5], [2.8, 2.6], [-0.5, 4]]) K.tube([[x, y, 0], [x * 0.8, y + 0.4, 0.8], [x * 0.7, y + 0.2, 1.4]], 0.04, 'paintm', '#6a4a3a', 5);
    K.box(6, 4, 0.05, 0, 2, -0.8, 'glow', '#4a2a7a');
  },
  car(K, o) {
    const c = o.col || '#8a2a2a';
    K.box(2, 0.7, 4.2, 0, 0.55, 0, 'paint', c); K.box(1.8, 0.62, 2.2, 0, 1.2, -0.2, 'paint', c);
    K.box(1.82, 0.5, 2.0, 0, 1.2, -0.2, 'glass', '#1a2028');
    for (const s of [-1, 1]) for (const t of [-1, 1]) K.cyl(0.36, 0.36, 0.25, 12, s * 1.0, 0.36, t * 1.35, 'paintm', '#1a1a1a', 0, 0, PI / 2);
    for (const s of [-1, 1]) { K.box(0.4, 0.15, 0.05, s * 0.7, 0.7, 2.11, 'glow', '#fff0c0'); K.box(0.4, 0.15, 0.05, s * 0.7, 0.7, -2.11, 'glow', '#ff3020'); }
  },
  // the underside of a street, now the floor: pipes, cable trays, the bottoms of drains
  underside(K, o) {
    const L = o.len || 80, w = o.w || 12;
    for (const x of [-4.6, -4.1, 4.4]) K.tube([[x, 0.12, L / 2], [x, 0.12, -L / 2]], 0.12, 'paintm', '#6a5a4a', 6);
    K.tube([[2.6, 0.18, L / 2], [2.6, 0.18, -L / 2]], 0.18, 'paintm', '#3a4a3a', 8);
    for (let z = L / 2 - 4; z > -L / 2; z -= 9) { K.cyl(0.6, 0.7, 0.2, 12, -1.2, 0.1, z, 'paintm', '#2a2a2e'); K.box(1.2, 0.06, 0.06, -1.2, 0.21, z, 'paintm', '#5a5a5e'); }
    for (let z = L / 2 - 2; z > -L / 2; z -= 3) K.box(0.6, 0.06, 0.12, 4.2, 0.03, z, 'paintm', '#4a4a4e');
    for (const s of [-1, 1]) { K.box(0.4, 1.6, L, s * (w / 2 + 0.2), -0.8, 0, 'concrete', '#3a3640'); K.box(0.3, 0.3, L, s * (w / 2 - 0.15), 0.15, 0, 'concrete', '#5a5662'); }
  },
  // a market building — the world hangs it upside down under the street (roll PI): its sign reads wrong-way up
  hangbldg(K, o, A) {
    const h = o.h || 18, w = o.w || 7, s = o.side || 1, i = o.i || 0, cols = ['#b89a6a', '#c8a888', '#9a8a7a', '#a87a5a', '#c8b898'];
    K.box(w, h, w, 0, -h / 2, 0, 'plaster', cols[i % cols.length]);
    for (let y = -2.5; y > -h + 1; y -= 3) for (let z = -w / 2 + 1.2; z < w / 2 - 0.8; z += 1.8) { const lit = ((y * 3 + z * 7 + i) | 0) % 3 === 0; K.box(0.06, 1.3, 0.9, -s * (w / 2 + 0.03), y, z, lit ? 'glow' : 'glass', lit ? '#ffc070' : '#1a1e28'); }
    K.box(0.5, 0.3, w + 0.4, -s * (w / 2 + 0.2), -h + 0.15, 0, 'concrete', '#8a8478'); // the roof's parapet, now at the bottom
    for (let y = -4; y > -h + 2; y -= 6) K.box(0.9, 0.12, 1.6, -s * (w / 2 + 0.45), y - 0.7, 0.6, 'paintm', '#5a5a5e'); // balconies
    const col = NEON[i % NEON.length];
    K.box(0.12, 1.2, 4, -s * (w / 2 + 0.3), -3, 0, 'paintm', '#1a1a1e');
    K.text(A, SIGNS[i % SIGNS.length], 3.6, 0.9, -s * (w / 2 + 0.38), -3, 0, col, -s * PI / 2, 'neon', PI);
    K.box(0.04, 0.05, 4.2, -s * (w / 2 + 0.38), -2.35, 0, 'glow', col); K.box(0.04, 0.05, 4.2, -s * (w / 2 + 0.38), -3.65, 0, 'glow', col);
  },
  // the top of a basement through the road: broken concrete, bent rebar
  rebar(K, o) {
    const w = o.w || 3, d = o.d || 2.4;
    for (let k = 0; k < 6; k++) { const x = (((k * 37) % 10) / 10 - 0.5) * w * 0.8, z = (((k * 53) % 10) / 10 - 0.5) * d * 0.8, hh = 0.5 + ((k * 7) % 5) * 0.15; K.tube([[x, 0, z], [x + 0.05, hh, z], [x + 0.25, hh + 0.15, z + 0.1]], 0.025, 'paintm', '#6a4a3a', 4); }
    K.box(w * 0.4, 0.25, d * 0.3, w * 0.2, 0.1, d * 0.2, 'concrete', '#5a5660', 0.2, 0.3, 0.1);
  },
  // a market stall standing on its roof: legs in the air, its goods stuck to the board
  stallflip(K, o) {
    for (const s of [-1, 1]) for (const t of [-1, 1]) K.cyl(0.05, 0.05, 1.0, 6, s * 0.95, 1.6, t * 0.5, 'paintm', '#3a3a3a');
    const cols = ['#d84a2a', '#e8a030', '#6aa83a', '#c8c040'];
    for (let k = 0; k < 7; k++) K.ball(0.12, (k % 4 - 1.5) * 0.4, 1.15, ((k * 3) % 3 - 1) * 0.3, 'paint', cols[(k + (o.i || 0)) % 4], 6);
    K.box(2.4, 0.04, 1.5, 0, 2.12, 0, 'fabric', '#2f6a8a');
  },
  // the market's clock tower hanging from the sky, its red eye at the bottom looking down at you
  eyeflip(K) {
    K.cyl(4.5, 3.2, 60, 10, 0, 34, 0, 'brick', '#6a5040');
    K.cyl(3.6, 3.6, 2, 10, 0, 5, 0, 'stone', '#8a7a68');
    K.add(new THREE.CircleGeometry(2.6, 32), 'glow', '#ffe0b0', 0, 8, 3.65, 0, 0, PI);
    for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2; K.box(0.15, 0.5, 0.05, Math.sin(a) * 2.2, 8 + Math.cos(a) * 2.2, 3.7, 'paintm', '#2a2a2a', 0, 0, -a); }
    K.ball(3, 0, 1, 0, 'glow', '#ff2a1a', 20);
    K.add(new THREE.TorusGeometry(1.3, 0.25, 8, 24), 'paintm', '#1a0a08', 0, 1.2, 2.75);
    K.ball(0.8, 0, 1.2, 2.6, 'paintm', '#0a0404', 12);
    for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2; K.box(0.4, 7, 0.4, Math.sin(a) * 4, 3, Math.cos(a) * 4, 'stone', '#5a4a3a', Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4); }
  },
  // a production belt: rollers at its edges, hazard stripes along its sides
  belt(K, o) {
    const L = o.len || 78;
    for (let z = L / 2; z > -L / 2; z -= 1.2) for (const s of [-1, 1]) K.cyl(0.12, 0.12, 0.2, 8, s * 1.86, 0.18, z, 'paintm', '#8a8a90', 0, 0, PI / 2);
    for (let z = L / 2 - 0.5; z > -L / 2; z -= 1.6) K.box(3.4, 0.01, 0.12, 0, 0.31, z, 'paintm', '#4a4a52');
    for (const s of [-1, 1]) for (let z = L / 2; z > -L / 2; z -= 1) K.box(0.08, 0.3, 0.5, s * 1.84, 0.15, z, 'paint', (z | 0) % 2 ? '#e8c020' : '#1a1a1a');
  },
  // red lines painted on the floor: the outlines of faces, one after another
  redlines(K, o) {
    const L = o.len || 84;
    for (let z = L / 2 - 6; z > -L / 2; z -= 12) {
      const pts = []; for (let k = 0; k <= 24; k++) { const a = k / 24 * PI * 2; pts.push([Math.sin(a) * 1.4, 0, z + Math.cos(a) * 2]); }
      K.tube(pts, 0.04, 'glow', '#d02030', 24);
      for (const s of [-1, 1]) K.box(0.6, 0.01, 0.08, s * 0.5, 0, z - 0.5, 'glow', '#d02030');
      K.box(0.9, 0.01, 0.08, 0, 0, z + 0.9, 'glow', '#d02030');
    }
  },
  machine(K, o) {
    const s = o.side || 1;
    K.box(0.05, 1.2, 1.6, -s * 1.53, 1.9, 0, 'glow', '#2a3a4a'); K.add(new THREE.RingGeometry(0.25, 0.3, 20), 'glow', RED, -s * 1.56, 1.9, 0, 0, -s * PI / 2, 0);
    for (const z of [-1.2, 1.2]) K.cyl(0.15, 0.15, 8.8, 8, s * 0.6, 7.6, z, 'paintm', '#9aa0a8');
    K.box(3.1, 0.12, 4.1, 0, 3.26, 0, 'paintm', '#8a8e96'); K.box(0.05, 0.1, 3, -s * 1.53, 0.4, 0, 'glow', '#e8c020');
  },
  // a press over a belt: two posts, a head, a red light
  press(K) {
    for (const s of [-1, 1]) K.box(0.4, 4.6, 0.6, s * 2.1, 2.3, 0, 'paintm', '#b8bcc4');
    K.box(4.6, 0.8, 1.2, 0, 4.6, 0, 'paintm', '#9aa0a8'); K.box(2.6, 0.2, 1.0, 0, 3.1, 0, 'metal', '#5a5e66'); K.cyl(0.18, 0.18, 1.2, 8, 0, 3.8, 0, 'metal', '#c8ccd2');
    K.ball(0.14, 0, 5.1, 0.55, 'glow', RED, 8);
  },
  // overhead rails, unfinished clones hanging from hooks all the way down the hall
  clonehooks(K, o) {
    const L = o.len || 86;
    for (const x of o.rows || [-9, 0, 9]) {
      K.box(0.2, 0.25, L, x, 0, 0, 'paintm', '#8a8e96');
      for (let z = L / 2 - 0.8; z > -L / 2; z -= 1.6) {
        const k = ((z * 13 + x * 7) | 0) & 7, c = k === 0 ? '#c8a890' : '#e8e8ec';
        K.box(0.03, 0.8, 0.03, x, -0.5, z, 'paintm', '#5a5e66');
        K.ball(0.14, x, -1.05, z, 'paint', c, 8);
        K.box(0.42, 0.62, 0.22, x, -1.55, z, 'paint', c);
        for (const s of [-1, 1]) K.box(0.13, 0.75, 0.13, x + s * 0.11, -2.25, z, 'paint', c);
        for (const s of [-1, 1]) K.box(0.1, 0.6, 0.1, x + s * 0.28, -1.6, z, 'paint', c);
        if (k === 3) K.box(0.2, 0.02, 0.01, x, -1.05, z + 0.141, 'glow', '#d02030');
      }
    }
  },
  // a glass vat: a pale liquid, a half-made clone floating inside, steel rings
  cvat(K) {
    K.cyl(1.45, 1.45, 4.4, 20, 0, 2.2, 0, 'glasswall', '#c8e8ff');
    K.cyl(1.35, 1.35, 3.6, 20, 0, 1.9, 0, 'glow', '#5a8a6a');
    K.ball(0.16, 0, 2.6, 0, 'paint', '#e8e8ec', 8); K.box(0.42, 0.6, 0.22, 0, 2.05, 0, 'paint', '#e8e8ec');
    for (const y of [0.1, 4.3]) K.cyl(1.6, 1.6, 0.25, 20, 0, y, 0, 'paintm', '#8a8e96');
    K.tube([[0, 4.4, 0], [0, 6, 0], [1.5, 7, 0], [1.5, 11.6, 0]], 0.18, 'paintm', '#8a8e96', 8);
  },
  // the clone they never finished. A scarf round its neck — like Nour's
  halfclone(K) {
    K.ball(0.16, 0, 1.75, 0, 'paint', '#e8e0d8', 10); K.box(0.42, 0.62, 0.22, 0, 1.25, 0, 'paint', '#e8e0d8');
    for (let y = 0.1; y < 0.9; y += 0.12) K.box(0.4, 0.02, 0.2, 0, y, 0, 'glow', '#d02030');
    K.add(new THREE.TorusGeometry(0.14, 0.06, 6, 14).rotateX(PI / 2), 'fabric', '#d8d0c0', 0, 1.55, 0);
    for (let k = 0; k < 6; k++) K.box(0.04, 0.04, 0.04, Math.sin(k) * 0.15, 1.55, Math.cos(k) * 0.15, 'paint', '#1a1a1a');
    K.box(0.05, 0.1, 0.01, 0, 1.8, 0.16, 'glow', '#d02030');
    K.cyl(0.9, 0.9, 0.2, 16, 0, 3.1, 0, 'paintm', '#8a8e96'); K.cyl(0.9, 0.9, 0.2, 16, 0, 0, 0, 'paintm', '#8a8e96');
  },
  // the friends' room: rug, coffee table, cushions on the sofa, a lamp, a shelf of cassettes
  roomset(K) {
    K.box(4.6, 0.02, 3.2, -0.4, 0.01, -0.6, 'fabric', '#8a2a2a'); K.box(4.0, 0.025, 2.6, -0.4, 0.015, -0.6, 'fabric', '#c89a3a');
    K.box(1.4, 0.45, 0.7, -0.6, 0.22, -0.4, 'wood', '#6a4a2a');
    K.box(0.3, 0.12, 0.2, -0.8, 0.5, -0.3, 'paint', '#e8e8e8'); K.cyl(0.05, 0.05, 0.12, 8, -0.3, 0.51, -0.5, 'glass', '#c8a040');
    for (const x of [-4.2, -3.4, -2.6]) K.box(0.7, 0.4, 0.25, x, 1.0, -2.3, 'fabric', '#c87a4a'); // cushions on the sofa (at -3.2, -1.8)
    for (const s of [-1, 1]) K.box(0.25, 0.55, 1, -3.2 + s * 1.3, 0.6, -1.8, 'fabric', '#6a2a1a');
    K.box(2.6, 0.7, 0.25, -3.2, 1.2, -2.35, 'fabric', '#7a3a2a');
    K.cyl(0.03, 0.05, 1.6, 6, 3.8, 0.8, -4, 'paintm', '#3a3a3a'); K.cyl(0.35, 0.22, 0.35, 12, 3.8, 1.7, -4, 'glow', '#ffd080');
    K.box(0.4, 1.6, 1.2, 4.2, 0.8, 3, 'wood', '#5a3a22');
    for (let k = 0; k < 9; k++) K.box(0.25, 0.16, 0.08, 4.0, 0.5 + (k % 3) * 0.45, 2.6 + ((k / 3) | 0) * 0.35, 'paint', ['#d84a2a', '#2a6ad8', '#e8c030'][k % 3]);
  },
  oldtv(K) {
    K.box(0.9, 0.7, 0.6, 0, 0.35, 0, 'paint', '#4a3a2a'); K.box(0.66, 0.5, 0.02, -0.08, 0.38, 0.31, 'glow', '#8ab0c8');
    K.box(0.12, 0.5, 0.02, 0.36, 0.38, 0.31, 'paintm', '#2a2a2a');
    K.tube([[0, 0.7, 0], [-0.3, 1.2, -0.1]], 0.01, 'paintm', '#aaaaaa', 3); K.tube([[0, 0.7, 0], [0.3, 1.25, -0.1]], 0.01, 'paintm', '#aaaaaa', 3);
  },
  // the photo of the five. Adam's face shines
  photo5(K) {
    K.box(0.62, 0.46, 0.04, 0, 0.3, 0, 'wood', '#3a2a1a'); K.box(0.54, 0.38, 0.01, 0, 0.3, 0.025, 'paint', '#c8b898');
    const C = ['#3a5a8a', '#8a3a3a', '#3a7a4a', '#c8a040', '#e8e0ff'];
    for (let k = 0; k < 5; k++) { K.ball(0.035, -0.2 + k * 0.1, 0.38, 0.035, k === 4 ? 'glow' : 'paint', k === 4 ? '#fff4c0' : '#d8b898', 6); K.box(0.07, 0.12, 0.01, -0.2 + k * 0.1, 0.26, 0.035, 'paint', C[k]); }
    K.box(0.04, 0.3, 0.2, 0, 0.15, -0.12, 'wood', '#3a2a1a', 0.4);
  },
  // a door in the corridor wall: some shut, some ajar with cold light behind
  doorway(K, o) {
    if (o.end) { K.box(4.6, 0.3, 0.3, 0, 3.4, 0, 'paintm', '#5a5e66'); for (const s of [-1, 1]) K.box(0.3, 3.6, 0.3, s * 2.15, 1.8, 0, 'paintm', '#5a5e66'); K.box(4, 3.2, 0.05, 0, 1.6, -0.3, 'glow', '#8a6aff'); return; }
    const i = o.i || 0, open = i % 3 === 0;
    for (const s of [-1, 1]) K.box(0.12, 2.3, 0.14, s * 0.62, 1.15, 0.08, 'wood', '#e8e4dc'); K.box(1.36, 0.12, 0.14, 0, 2.3, 0.08, 'wood', '#e8e4dc');
    if (open) { K.box(1.1, 2.2, 0.05, -0.1, 1.1, 0.45, 'wood', ['#7a5a3a', '#5a6a7a', '#8a3a2a'][i % 3], 0, 0.9); K.box(1.1, 2.2, 0.02, 0, 1.1, -0.02, 'glow', '#c8d8ff'); }
    else { K.box(1.1, 2.2, 0.05, 0, 1.1, 0.03, 'wood', ['#7a5a3a', '#5a6a7a', '#8a3a2a'][i % 3]); K.ball(0.05, 0.42, 1.05, 0.08, 'paintm', '#c8a040', 6); }
  },
  // the cable: as thick as a house, banded, violet light running up it
  cable(K, o) {
    const h = o.h || 120;
    K.cyl(3.4, 3.4, h, 24, 0, h / 2, 0, 'rubble', '#2a2236');
    for (let y = 2; y < h; y += 5) K.add(new THREE.TorusGeometry(3.45, 0.14, 6, 32).rotateX(PI / 2), 'glow', VIO, 0, y, 0);
    for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2; K.box(0.1, h, 0.1, Math.sin(a) * 3.42, h / 2, Math.cos(a) * 3.42, 'glow', '#6a4ab8'); }
    for (let y = 10; y < h; y += 17) K.cyl(3.6, 3.6, 0.8, 24, 0, y, 0, 'paintm', '#4a4a56');
  },
  // the shaft: no wall, only rings and ribs of light — the folded city shows through
  shaft(K, o) {
    const r = o.r || 16, h = o.h || 90;
    for (let y = 0; y < h; y += 7) K.add(new THREE.TorusGeometry(r, 0.12, 6, 64).rotateX(PI / 2), 'glow', '#5a3a9a', 0, y, 0);
    for (let k = 0; k < 24; k++) { const a = k / 24 * PI * 2; if (Math.abs(Math.cos(a) - 1) < 0.02) continue; K.box(0.18, h, 0.18, Math.sin(a) * r, h / 2, Math.cos(a) * r, 'paintm', '#3a2a5a'); }
  },
  // a floating slab: an edge of light in the colour of its rule, a small glowing keel underneath
  slab(K, o) {
    const c = o.col || VIO;
    for (const [x, z, w, d] of [[0, 1.7, 3.4, 0.08], [0, -1.7, 3.4, 0.08], [1.7, 0, 0.08, 3.4], [-1.7, 0, 0.08, 3.4]]) K.box(w, 0.08, d, x, 0.02, z, 'glow', c);
    K.cyl(0.9, 0.1, 1.4, 6, 0, -1.2, 0, 'paintm', '#3a2a5a'); K.ball(0.18, 0, -1.9, 0, 'glow', c, 8);
  },
  portal(K) { for (const s of [-1, 1]) K.box(0.4, 4.4, 0.4, s * 2, 2.2, 0, 'paintm', '#4a3a6a'); K.box(4.4, 0.4, 0.4, 0, 4.4, 0, 'paintm', '#4a3a6a'); K.box(3.6, 4, 0.05, 0, 2, -0.2, 'glow', '#d8b8ff'); },
  // the heart's sphere: a cage of circuit lines, latitude rings and meridians; the sky shows between
  sphere(K, o) {
    const r = o.r || 24;
    for (let k = -5; k <= 5; k++) { const a = k / 6 * PI / 2, rr = Math.cos(a) * r; K.add(new THREE.TorusGeometry(rr, 0.1, 5, 64).rotateX(PI / 2), 'glow', '#7a5ac8', 0, Math.sin(a) * r, 0); }
    for (let m = 0; m < 16; m++) {
      const b = m / 16 * PI * 2, pts = []; for (let k = 0; k <= 16; k++) { const a = -PI / 2 + k / 16 * PI; pts.push([Math.cos(a) * Math.sin(b) * r, Math.sin(a) * r, Math.cos(a) * Math.cos(b) * r]); }
      K.tube(pts, 0.08, 'glow', '#5a3aa8', 24);
    }
    // circuit traces between the rings
    for (let k = 0; k < 40; k++) { const b = k * 2.4, a = ((k * 37) % 20 - 10) / 20 * PI * 0.8, x = Math.cos(a) * Math.sin(b) * (r - 0.1), y = Math.sin(a) * (r - 0.1), z = Math.cos(a) * Math.cos(b) * (r - 0.1); K.ball(0.25, x, y, z, 'glow', '#e8d8ff', 6); }
  },
  heartfloor(K, o) {
    const r = o.r || 18;
    for (const rr of [3, 7, 11, 15, r - 0.3]) K.add(new THREE.RingGeometry(rr - 0.08, rr + 0.08, 64).rotateX(-PI / 2), 'glow', '#6a4ab8', 0, 0.02, 0);
    for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2; K.box(0.08, 0.01, r - 3, Math.sin(a) * (r + 3) / 2, 0.02, Math.cos(a) * (r + 3) / 2, 'glow', '#4a3a8a', 0, a, 0); }
    K.add(new THREE.CircleGeometry(2.4, 8).rotateX(-PI / 2), 'paintm', '#1a1426', 0, 0.03, 0);
    K.add(new THREE.RingGeometry(2.3, 2.5, 8).rotateX(-PI / 2), 'glow', '#d8b8ff', 0, 0.04, 0);
  },
  // the low rim of light round the heart's floor
  heartrim(K, o) { const r = o.r || 18; K.add(new THREE.TorusGeometry(r, 0.08, 6, 96).rotateX(PI / 2), 'glow', '#d8b8ff', 0, 0.9, 0); for (let k = 0; k < 48; k++) { const a = k / 48 * PI * 2; if (Math.cos(a) > 0.985) continue; K.box(0.06, 0.9, 0.06, Math.sin(a) * r, 0.45, Math.cos(a) * r, 'paintm', '#5a4a7a'); } },
  // the engine: a column of turning rings with a red core; it rises out of the floor when the heart opens
  engine(K) {
    K.cyl(1.1, 1.3, 6.2, 16, 0, 3.1, 0, 'metal', '#3a3440');
    K.cyl(0.6, 0.6, 5, 12, 0, 3, 0, 'glow', '#ff3030');
    for (let y = 0.8; y < 6; y += 1.1) K.add(new THREE.TorusGeometry(1.6, 0.18, 6, 24).rotateX(PI / 2 + (y % 2 - 0.5) * 0.3), 'paintm', '#8a7a9a', 0, y, 0);
    for (let k = 0; k < 4; k++) { const a = k / 4 * PI * 2 + 0.4; K.box(0.3, 6.4, 0.3, Math.sin(a) * 1.9, 3.2, Math.cos(a) * 1.9, 'paintm', '#5a4a6a'); }
    K.add(new THREE.RingGeometry(2, 2.6, 24).rotateX(-PI / 2), 'glow', RED, 0, 0.05, 0);
  },
};
