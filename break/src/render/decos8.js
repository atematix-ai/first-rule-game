// The headquarters' stations (phase 6). o.lv = the station's level 0..3: 0 is an empty corner with what it could become,
// then it fills up. Same contract as decos.js: origin at the mark, +z toward the person using it.
const ST = '#8d979b', DK = '#23282b', WD = '#5a3a26';
export const DECO8 = {
  // a bed behind a curtain, a cabinet with a red cross, a drip stand, then a lamp and a second bed
  clinic(K, o) {
    const n = o.lv || 0; K.box(3.4, 0.02, 2.4, 0, 0.012, 0, 'paint', n ? '#8a9a98' : '#4a463e');
    if (!n) { K.box(1.9, 0.3, 0.8, -0.4, 0.16, 0, 'fabric', '#6a6458'); K.box(0.5, 0.4, 0.4, 1.2, 0.2, -0.3, 'crate', '#7a5a3a'); K.box(0.18, 0.05, 0.05, 1.2, 0.3, -0.09, 'paint', '#a02a20'); K.box(0.05, 0.18, 0.05, 1.2, 0.3, -0.088, 'paint', '#a02a20'); return; }
    for (let b = 0; b < (n > 1 ? 2 : 1); b++) { const x = -0.95 + b * 1.35; for (const [i, j] of [[-0.4, -0.85], [0.4, -0.85], [-0.4, 0.85], [0.4, 0.85]]) K.cyl(0.02, 0.02, 0.45, 6, x + i, 0.23, j, 'metal', ST); K.box(0.9, 0.06, 1.9, x, 0.46, 0, 'metal', ST); K.box(0.86, 0.14, 1.84, x, 0.56, 0, 'fabric', '#c4cecb'); K.box(0.56, 0.1, 0.34, x, 0.67, -0.68, 'fabric', '#e6e9e4'); K.box(0.88, 0.05, 0.9, x, 0.64, 0.4, 'fabric', b ? '#5a7a86' : '#7a4a44'); }
    K.box(0.6, 1.7, 0.36, 1.45, 0.85, -0.95, 'paint', '#d4dad6'); K.box(0.54, 0.76, 0.02, 1.45, 1.22, -0.76, 'glass', '#a8c8c4'); K.box(0.2, 0.06, 0.02, 1.45, 0.45, -0.755, 'paint', '#b02a20'); K.box(0.06, 0.2, 0.02, 1.45, 0.45, -0.754, 'paint', '#b02a20');
    for (let i = 0; i < 6; i++) K.cyl(0.03, 0.03, 0.1, 8, 1.28 + (i % 3) * 0.16, 1.05 + (i > 2 ? 0.35 : 0), -0.8, 'glass', ['#a85a2a', '#e0e0d4', '#4a7a5a'][i % 3]);
    K.seg([-1.65, 2.1, -1.1], [-1.65, 2.1, 1.1], 0.015, 'metal', ST); K.box(0.03, 1.8, 2.1, -1.65, 1.2, 0, 'fabric', '#9ab4b0');
    if (n > 1) { K.seg([-0.3, 0, -0.9], [-0.3, 1.9, -0.9], 0.014, 'metal', ST); K.box(0.15, 0.24, 0.05, -0.38, 1.68, -0.9, 'glass', '#b8d4d0'); }
    if (n > 2) { K.seg([0.9, 2.6, -0.2], [0.9, 3.4, -0.2], 0.03, 'metal', ST); K.cyl(0.36, 0.42, 0.1, 16, 0.9, 2.55, -0.2, 'paint', '#d4dad8'); K.cyl(0.3, 0.3, 0.02, 16, 0.9, 2.49, -0.2, 'glow', '#eaf6ff'); }
  },
  // gun rack on the wall; fills up with the stage
  gunrack(K, o) {
    const n = o.n || 1; K.box(2.6, 2.0, 0.06, 0, 1.4, 0.03, 'wood', '#4a3222'); for (const y of [0.9, 1.5, 2.1]) K.box(2.5, 0.05, 0.14, 0, y - 0.14, 0.1, 'wood', WD);
    for (let i = 0; i < Math.min(6, n + 2); i++) { const y = 0.9 + (i % 3) * 0.6, x = i < 3 ? -0.62 : 0.62; K.box(0.55, 0.07, 0.05, x, y, 0.12, 'paintm', '#2a2e32'); K.cyl(0.013, 0.013, 0.42, 8, x + 0.46, y + 0.015, 0.12, 'paintm', '#1a1c1e', 0, 0, Math.PI / 2); K.box(0.26, 0.12, 0.045, x - 0.38, y - 0.03, 0.12, 'wood', i % 2 ? '#6a4024' : '#2c2f2c'); K.box(0.05, 0.16, 0.04, x + 0.02, y - 0.1, 0.12, 'paintm', '#1e2124'); }
    for (let i = 0; i < n; i++) K.box(0.42, 0.26, 0.3, -0.95 + i * 0.5, 0.13, 0.28, 'paintm', i % 2 ? '#4a5038' : '#3e4a42');
  },
  // the storeroom's shelves along the wall: they hold what the stash holds (o.g = goods), and empty as it is spent
  store(K, o) {
    const g = o.g || {}, fill = (k, per, max) => Math.min(max, Math.ceil((g[k] || 0) / per));
    for (const x of [-1.9, -0.63, 0.63, 1.9]) for (const z of [-0.3, 0.3]) K.box(0.05, 2, 0.05, x, 1, z, 'paintm', '#3a4246');
    for (const y of [0.12, 0.78, 1.42]) K.box(3.9, 0.04, 0.7, 0, y, 0, 'wood', WD);
    for (let i = 0, n = fill('scrap', 6, 8); i < n; i++) { const x = -1.68 + (i % 4) * 0.27, y = i < 4 ? 0.28 : 0.93; K.box(0.24, 0.26, 0.5, x, y, 0.02, 'crate', i % 2 ? '#8a6a44' : '#7a5a38'); K.seg([x - 0.06, y + 0.1, 0.1], [x + 0.08, y + 0.26, -0.1], 0.018, 'metal', '#7a7672'); }
    for (let i = 0, n = fill('parts', 2, 8); i < n; i++) { const x = -0.44 + (i % 4) * 0.29, y = i < 4 ? 0.26 : 0.92; K.box(0.25, 0.22, 0.46, x, y, 0, 'paintm', '#4a5a66'); K.cyl(0.07, 0.07, 0.03, 10, x, y + 0.125, 0.06, 'metal', '#a8a49a'); }
    for (let i = 0, n = fill('food', 1, 14); i < n; i++) K.cyl(0.055, 0.055, 0.13, 10, 0.78 + (i % 7) * 0.16, i < 7 ? 0.21 : 0.87, 0.12, 'metal', ['#a8402e', '#c89a3a', '#4a7a4a'][i % 3]);
    for (let i = 0, n = fill('med', 1, 6); i < n; i++) { const x = -1.66 + i * 0.3; K.box(0.24, 0.17, 0.3, x, 1.53, 0.08, 'paint', '#dfe2dc'); K.box(0.1, 0.03, 0.006, x, 1.53, 0.234, 'paint', '#b02a20'); K.box(0.03, 0.1, 0.006, x, 1.53, 0.235, 'paint', '#b02a20'); }
    for (let i = 0, n = fill('armor', 1, 6); i < n; i++) K.box(0.36, 0.42, 0.05, 0.5 + i * 0.2, 1.66, 0, 'paintm', '#3e4a42', 0.18);
  },
  // what was decided at the end of a story, kept on the wall: a frame each, with the thing itself in it
  decision(K, o) {
    const B = (w, h, x, y, m, c, z = 0.1, d = 0.02, rz = 0) => K.box(w, h, d, x, y, z, m, c, 0, 0, rz), PAPER = '#e8dfc8', BR = '#a07a30'; K.box(1.5, 1.24, 0.05, 0, 0, 0.03, 'wood', '#3a2618'); for (const s of [-1, 1]) { B(1.56, 0.06, 0, s * 0.62, 'gold', BR, 0.06, 0.05); B(0.06, 1.3, s * 0.75, 0, 'gold', BR, 0.06, 0.05); }
    const rows = (n, y0, dy, w, c) => { for (let i = 0; i < n; i++) B(w - (i * 7 % 3) * 0.08, 0.028, 0.02 * (i % 2), y0 - i * dy, 'paint', c, 0.095, 0.008); };
    switch (o.id) {
      case 'postera': B(0.8, 1.06, 0, 0, 'paint', '#7a2418', 0.07); B(0.8, 0.3, 0, -0.36, 'paint', '#e0b050', 0.08); K.ball(0.17, 0, 0.18, 0.08, 'paint', '#f0dcb0', 14); B(0.6, 0.08, 0, -0.34, 'paint', '#3a1410', 0.095); for (const s of [-1, 1]) for (let i = 0; i < 7; i++) B(0.07, 0.08, s * 0.55, 0.45 - i * 0.15, 'paint', PAPER, 0.07); break;
      case 'posterb': K.cyl(0.3, 0.34, 0.24, 24, 0, 0.05, 0.16, 'gold', '#b08a3a', Math.PI / 2); K.cyl(0.25, 0.25, 0.03, 24, 0, 0.05, 0.285, 'glass', '#a8d4e0', Math.PI / 2); K.cyl(0.36, 0.36, 0.05, 24, 0, 0.05, 0.08, 'metal', DK, Math.PI / 2); B(0.7, 0.09, 0, -0.46, 'gold', '#c8a050', 0.075); break;
      case 'namesa': B(1.34, 1.1, 0, 0, 'paint', '#1c2426', 0.06); for (const x of [-0.42, 0, 0.42]) for (let i = 0; i < 9; i++) B(0.34 - (i * 5 % 3) * 0.05, 0.035, x, 0.44 - i * 0.11, 'paint', (i + x * 10) % 4 ? PAPER : '#ffc860', 0.075, 0.008); break;
      case 'namesb': K.cyl(0.11, 0.11, 0.2, 16, 0, 0.12, 0.2, 'metal', ST); K.ball(0.115, 0, 0.23, 0.2, 'metal', '#6a7276', 14); K.seg([0, 0, 0.2], [0, -0.42, 0.12], 0.018, 'metal', DK); B(0.6, 0.18, 0, 0.47, 'glow', '#ff5040', 0.08); for (const s of [-1, 1]) for (let i = 1; i < 4; i++) B(0.03, 0.16 * i, s * (0.18 + i * 0.13), 0.12, 'glow', '#ffb060', 0.075); break;
      case 'cargoa': K.cyl(0.24, 0.24, 0.5, 20, 0, 0.12, 0.3, 'metal', '#6a7074', 0, 0, Math.PI / 2); for (const s of [-1, 1]) K.cyl(0.36, 0.36, 0.05, 20, s * 0.28, 0.12, 0.3, 'paintm', '#b8641e', 0, 0, Math.PI / 2); for (let i = 0; i < 7; i++) K.cyl(0.255, 0.255, 0.05, 18, -0.2 + i * 0.066, 0.12, 0.3, 'metal', i % 2 ? '#4a4e50' : '#8a8e90', 0, 0, Math.PI / 2); K.seg([0.1, -0.1, 0.3], [0.1, -1.3, 0.24], 0.02, 'metal', '#5a5e60'); break;
      case 'cargob': K.cyl(0.13, 0.13, 0.04, 18, -0.34, 0.3, 0.1, 'gold', '#c8963a', Math.PI / 2); K.cyl(0.07, 0.07, 0.045, 14, -0.34, 0.3, 0.1, 'wood', '#2a1a10', Math.PI / 2); B(0.72, 0.07, 0.1, 0.3, 'gold', '#c8963a', 0.1, 0.04); B(0.07, 0.16, 0.42, 0.21, 'gold', '#c8963a', 0.1, 0.04); B(0.07, 0.12, 0.3, 0.23, 'gold', '#c8963a', 0.1, 0.04); B(1.1, 0.56, 0, -0.24, 'paint', PAPER, 0.07); rows(6, -0.04, 0.08, 0.8, '#3a3028'); break;
      case 'pressa': B(0.92, 1.1, 0, 0, 'paint', PAPER, 0.07); B(0.78, 0.16, 0, 0.4, 'paint', '#1c1a18', 0.085); B(0.36, 0.34, -0.2, 0.06, 'paint', '#6a6458', 0.085); for (let i = 0; i < 5; i++) B(0.34, 0.028, 0.21, 0.2 - i * 0.07, 'paint', '#4a4438', 0.085); rows(5, -0.22, 0.07, 0.76, '#4a4438'); break;
      case 'pressb': B(1.3, 1.06, 0, 0, 'paint', '#d4c8a4', 0.07); for (let i = 0; i < 4; i++) { B(1.24, 0.03, 0, -0.38 + i * 0.26, 'paint', '#8a8068', 0.082); B(0.03, 1, -0.45 + i * 0.3, 0, 'paint', '#8a8068', 0.082); } K.tube([[-0.45, -0.4, 0.1], [-0.45, -0.12, 0.1], [-0.15, -0.12, 0.1], [-0.15, 0.14, 0.1], [0.45, 0.14, 0.1], [0.45, 0.4, 0.1]], 0.02, 'paint', '#c0301e'); K.ball(0.05, 0.45, 0.4, 0.1, 'glow', '#8fe0a8', 10); break;
      case 'tapesa': K.cyl(0.08, 0.36, 0.42, 24, 0, 0, 0.32, 'paintm', '#5a6a5c', Math.PI / 2); K.cyl(0.34, 0.34, 0.02, 24, 0, 0, 0.525, 'paint', '#1a1c1a', Math.PI / 2); K.ball(0.09, 0, 0, 0.5, 'gold', '#b08a3a', 12); break;
      case 'tapesb': B(0.94, 0.62, 0, 0.06, 'paint', '#d8d0bc', 0.1, 0.07); B(0.78, 0.3, 0, 0.14, 'paint', '#3a4a52', 0.14, 0.01); for (const s of [-1, 1]) { K.cyl(0.09, 0.09, 0.02, 16, s * 0.2, 0.12, 0.15, 'paint', PAPER, Math.PI / 2); K.cyl(0.035, 0.035, 0.025, 10, s * 0.2, 0.12, 0.155, 'paint', '#1a1a1a', Math.PI / 2); } B(0.5, 0.05, 0, -0.12, 'paint', '#a03a2a', 0.14, 0.01); K.cyl(0.04, 0.045, 0.16, 10, 0, -0.4, 0.14, 'paint', '#f0e6cc'); K.ball(0.028, 0, -0.29, 0.14, 'glow', '#ffb050', 8); break;
    }
  },
  // a banner for an ending this team has lived: the same cloth, a different sign and colour
  endbanner(K, o) {
    const c = { mine: ['#3a1450', '#ff5a4a'], free: ['#4a4238', '#f0ece0'], together: ['#1e4a52', '#ffc860'] }[o.id] || ['#444', '#ddd'];
    K.seg([-0.8, 0, 0.08], [0.8, 0, 0.08], 0.03, 'gold', '#a07a30'); K.box(1.36, 2.7, 0.03, 0, -1.4, 0.08, 'velvet', c[0]); K.box(1.36, 0.08, 0.035, 0, -2.7, 0.08, 'gold', '#a07a30');
    if (o.id === 'mine') { for (let i = 0; i < 3; i++) K.box(0.13, 0.36 + (i === 1 ? 0.16 : 0), 0.02, -0.3 + i * 0.3, -1.12, 0.105, 'paint', c[1]); K.box(0.78, 0.15, 0.02, 0, -1.42, 0.105, 'paint', c[1]); }
    else if (o.id === 'free') { K.box(0.36, 0.13, 0.02, -0.28, -1.2, 0.105, 'paint', c[1], 0, 0, 0.5); K.box(0.36, 0.13, 0.02, 0.28, -1.36, 0.105, 'paint', c[1], 0, 0, 0.5); }
    else for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + Math.PI / 2; K.ball(0.1, Math.cos(a) * 0.36, -1.3 + Math.sin(a) * 0.36, 0.1, 'paint', c[1], 12); }
  },
  // a radio desk: sets, dials, cables to an aerial; more sets and a map of lights as it grows
  radiodesk(K, o) {
    const n = o.lv || 0; K.box(2.2, 0.06, 0.8, 0, 0.75, 0, 'wood', WD); for (const x of [-1, 1]) K.box(0.08, 0.75, 0.7, x, 0.37, 0, 'wood', '#3a2618');
    if (!n) { K.box(0.5, 0.3, 0.3, 0.3, 0.93, -0.1, 'paintm', '#4a4238', 0, 0.3, 0.1); K.tube([[0.3, 0.9, 0.1], [0, 0.8, 0.25], [-0.5, 0.8, 0.1]], 0.012, 'paint', '#1a1a1a'); return; }
    for (let i = 0; i < n; i++) { const x = -0.7 + i * 0.7; K.box(0.62, 0.42, 0.36, x, 0.99, -0.14, 'paintm', ['#3a4a42', '#4a4438', '#38424e'][i]); K.box(0.26, 0.12, 0.01, x - 0.12, 1.08, 0.045, 'glow', ['#ffc46a', '#8fe0a8', '#7fc8ff'][i]); for (const j of [0, 1, 2]) K.cyl(0.03, 0.03, 0.03, 12, x - 0.18 + j * 0.13, 0.9, 0.055, 'metal', '#b8b4a4', Math.PI / 2); K.cyl(0.05, 0.05, 0.03, 14, x + 0.19, 1.07, 0.055, 'paintm', '#1a1c1c', Math.PI / 2); }
    K.seg([0.95, 0.78, -0.25], [0.95, 3.2, -0.25], 0.018, 'metal', ST); for (const y of [2.2, 2.6, 3.0]) K.seg([0.6, y, -0.25], [1.3, y, -0.25], 0.01, 'metal', ST);
    K.cyl(0.03, 0.05, 0.12, 10, 0.1, 0.84, 0.24, 'paintm', '#222'); K.seg([0.1, 0.9, 0.24], [0.1, 1.08, 0.18], 0.008, 'metal', ST); K.ball(0.035, 0.1, 1.1, 0.17, 'paintm', '#333');
    for (let i = 0; i < 4; i++) K.box(0.2, 0.003, 0.28, -0.5 + i * 0.13, 0.785 + i * 0.003, 0.2, 'paint', '#d8d2be', 0, i * 0.7, 0);
    if (n > 2) { K.box(2.0, 1.1, 0.05, 0, 2.0, -0.42, 'wood', '#3a4a3e'); for (let i = 0; i < 9; i++) K.ball(0.025, -0.85 + (i * 37 % 17) * 0.1, 1.6 + (i * 13 % 8) * 0.1, -0.38, 'glow', i % 3 ? '#ffb060' : '#ff5040', 6); }
  },
  // an anvil and a cold corner, then a furnace, a drill press, a wall of tools
  forge(K, o) {
    const n = o.lv || 0; K.box(0.5, 0.5, 0.5, 0, 0.25, 0.1, 'wood', '#4a3220'); K.box(0.6, 0.14, 0.2, 0, 0.62, 0.1, 'metal', '#6a7074'); K.box(0.28, 0.12, 0.16, 0, 0.52, 0.1, 'metal', '#5a6064'); K.cyl(0.001, 0.07, 0.26, 10, 0.42, 0.63, 0.1, 'metal', '#6a7074', 0, 0, -Math.PI / 2);
    if (!n) return;
    K.box(1.1, 0.9, 0.8, -1.4, 0.45, -0.2, 'brick', '#8a5a44'); K.box(0.6, 0.36, 0.05, -1.4, 0.62, 0.2, 'glow', '#ff7a2a'); K.box(0.76, 0.06, 0.12, -1.4, 0.84, 0.22, 'metal', DK); K.box(0.9, 1.0, 0.6, -1.4, 1.4, -0.28, 'metal', '#3a3634'); K.cyl(0.18, 0.18, 2.4, 12, -1.4, 3.0, -0.28, 'metal', '#4a4442');
    K.box(2.4, 1.2, 0.05, 0.6, 1.9, -0.6, 'wood', '#5a4430'); for (let i = 0; i < 4 + n * 2; i++) { const x = -0.4 + i * 0.24; K.box(0.035, 0.34 + (i % 3) * 0.08, 0.03, x, 1.95, -0.56, 'metal', '#9aa0a4'); K.box(0.12 - (i % 2) * 0.05, 0.07, 0.04, x, 2.16 + (i % 3) * 0.04, -0.555, 'metal', i % 2 ? '#a04030' : '#5a6066'); }
    if (n > 1) { K.box(0.5, 0.08, 0.5, 1.5, 0.04, 0, 'metal', '#3a5a4a'); K.cyl(0.05, 0.05, 1.7, 10, 1.5, 0.9, -0.15, 'metal', ST); K.box(0.34, 0.3, 0.5, 1.5, 1.7, 0, 'paintm', '#3a6a52'); K.cyl(0.02, 0.012, 0.3, 8, 1.5, 1.4, 0.15, 'metal', '#c8ccd0'); K.box(0.4, 0.05, 0.4, 1.5, 1.0, 0.08, 'metal', '#7a8286'); }
    if (n > 2) { K.box(1.4, 0.1, 0.6, 0.6, 0.9, -0.28, 'wood', WD); for (const x of [0, 1.2]) K.box(0.08, 0.85, 0.5, x, 0.43, -0.28, 'wood', '#3a2618'); for (let i = 0; i < 4; i++) K.box(0.24, 0.05, 0.1, 0.1 + i * 0.32, 0.98, -0.25, 'gold', '#b08a3a'); }
  },
  // the trader's corner: crates and a cloth, then an awning, shelves, lamps
  stall(K, o) {
    const n = o.lv || 0; K.box(2.6, 0.08, 0.8, 0, 0.92, 0.3, 'wood', '#6a4a30'); for (const x of [-0.9, 0.9]) K.box(0.7, 0.88, 0.7, x, 0.44, 0.3, 'crate', '#7a5a3a'); K.box(2.7, 0.5, 0.03, 0, 0.7, 0.72, 'fabric', '#7a2430');
    for (let i = 0; i < 4 + n * 2; i++) { const x = -1.1 + i * (2.2 / (3 + n * 2)); if (i % 3 === 0) K.cyl(0.05, 0.05, 0.16, 10, x, 1.04, 0.35, 'glass', '#a85a2a'); else if (i % 3 === 1) K.box(0.2, 0.12, 0.16, x, 1.02, 0.3, 'paintm', '#4a5a3e'); else K.box(0.16, 0.07, 0.22, x, 1.0, 0.38, 'fabric', '#c8b890'); }
    if (n) { for (const x of [-1.4, 1.4]) K.cyl(0.03, 0.03, 2.5, 8, x, 1.25, 0.7, 'wood', '#4a3220'); for (let i = 0; i < 7; i++) K.box(0.42, 0.03, 1.7, -1.26 + i * 0.42, 2.45, 0.05, 'fabric', i % 2 ? '#d8cfb8' : '#8a2a30', 0.42); K.ball(0.09, 0, 2.05, 0.4, 'glow', '#ffc070', 10); K.seg([0, 2.1, 0.4], [0, 2.42, 0.4], 0.008, 'paint', '#222'); }
    if (n > 1) for (const y of [1.1, 1.6, 2.1]) { K.box(2.4, 0.04, 0.3, 0, y, -0.7, 'wood', WD); for (let i = 0; i < 6; i++) K.box(0.22, 0.2 + (i * 7 + y * 10) % 3 * 0.05, 0.2, -0.95 + i * 0.38, y + 0.14, -0.7, i % 2 ? 'crate' : 'paintm', ['#8a6a44', '#4a5a4e', '#6a3a34'][(i + Math.round(y)) % 3]); }
    if (n > 2) { K.box(0.5, 0.4, 0.4, 0.95, 1.15, 0.2, 'gold', '#a07a30'); K.box(0.34, 0.08, 0.02, 0.95, 1.28, 0.41, 'glow', '#8fe0a8'); }
  },
  // the mission board: cork, three sheets under a lamp, string between pins
  jobboard(K) {
    K.box(1.9, 1.3, 0.05, 0, 1.6, 0.03, 'wood', '#3a2618'); K.box(1.76, 1.16, 0.02, 0, 1.6, 0.06, 'fabric', '#a07a4e'); for (let i = 0; i < 3; i++) { const x = -0.55 + i * 0.55; K.box(0.42, 0.58, 0.006, x, 1.62, 0.075, 'paint', '#e4dcc6', 0, 0, (i - 1) * 0.05); for (let l = 0; l < 4; l++) K.box(0.3 - (l % 2) * 0.08, 0.02, 0.003, x, 1.74 - l * 0.09, 0.08, 'paint', '#4a4238', 0, 0, (i - 1) * 0.05); K.ball(0.018, x, 1.88, 0.085, 'paint', '#b02a20', 6); }
    K.seg([-0.55, 1.88, 0.09], [0.55, 1.88, 0.09], 0.004, 'paint', '#b02a20', 3); K.seg([0, 2.3, 0.02], [0, 2.4, 0.3], 0.012, 'metal', '#222'); K.cyl(0.05, 0.14, 0.12, 12, 0, 2.36, 0.32, 'paintm', '#2a4a3e'); K.ball(0.04, 0, 2.31, 0.32, 'glow', '#ffd090', 8);
  },
  // what is left of each ruler, on a plinth along the stage: helmet, bell, scales, mirror
  trophies(K, o) {
    for (let i = 0; i < 4; i++) {
      const x = (i < 2 ? -7.2 + i * 1.8 : 1.8 + i * 1.8), on = i < (o.n || 0); K.box(0.7, 0.9, 0.7, x, 0.45, 0, 'stone', '#5a5248'); K.box(0.8, 0.07, 0.8, x, 0.93, 0, 'marble', '#b8b0a0'); if (!on) continue; K.box(0.3, 0.08, 0.02, x, 0.7, 0.36, 'gold', '#b08a3a');
      if (i === 0) { K.ball(0.24, x, 1.22, 0, 'gold', '#a8742c', 16); K.box(0.34, 0.09, 0.2, x, 1.2, 0.14, 'paint', '#1a0c08'); K.box(0.05, 0.14, 0.42, x, 1.46, 0, 'gold', '#8a2a1a'); }
      if (i === 1) { K.cyl(0.1, 0.26, 0.36, 18, x, 1.2, 0, 'gold', '#b88a3a'); K.cyl(0.29, 0.27, 0.05, 18, x, 1.01, 0, 'gold', '#a07830'); K.ball(0.05, x, 1.42, 0, 'gold', '#b88a3a'); K.seg([x + 0.02, 1.36, 0.14], [x + 0.13, 1.08, 0.25], 0.008, 'paint', '#1a120a', 3); }
      if (i === 2) { K.seg([x, 0.97, 0], [x, 1.55, 0], 0.02, 'gold', '#8a9aa8'); K.seg([x - 0.3, 1.44, 0], [x + 0.3, 1.56, 0], 0.014, 'gold', '#8a9aa8'); for (const s of [-1, 1]) { const y = 1.5 + s * 0.06; for (const q of [-0.08, 0.08]) K.seg([x + s * 0.3, y, 0], [x + s * 0.3 + q, y - 0.24, 0], 0.004, 'metal', '#aaa', 3); K.cyl(0.13, 0.07, 0.04, 14, x + s * 0.3, y - 0.26, 0, 'gold', '#7a8a98'); } }
      if (i === 3) { K.box(0.44, 0.6, 0.04, x, 1.3, 0, 'gold', '#a89a7a', -0.1); K.box(0.36, 0.52, 0.02, x, 1.3, 0.025, 'metal', '#dfe8ee', -0.1); K.seg([x - 0.1, 1.5, 0.05], [x + 0.12, 1.1, 0.04], 0.004, 'paint', '#334', 3); }
    }
  },
};
