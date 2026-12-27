// District 4 — the Glass Tower. Six hand-laid spaces (sizes and places in data/districts/d4.json).
// Same contract as market.js: local frame, entrance at local (0,0,0), progress toward -z.
// The rule here is "every hit comes back": clones wear mirror shells that open and close; a shot on
// a closed shell returns to the shooter (a kick cracks it). You climb the tower floor by floor.
// Shape sequence: tall glass atrium with bridges -> wide low open office -> mirror maze ->
// parallel server aisles -> a narrow ledge outside, 200 m over the city -> the glass dome.

const PI = Math.PI;
function routeHelper(A) { let k = 0; return (x, y, z, o = {}) => A.mark('route', x, y, z, { k: k++, ...o }); }
const spawns = (A, tag, pts, y = 0, o = {}) => { for (const p of pts) A.mark('spawn', p[0], p[2] ?? y, p[1], { tag, ...o }); };
const GL = '#9cc8e4';
// a see-through glass wall (box) with its steel mullions (deco)
function glassWall(A, x, y, z, w, h, d, o = {}) {
  A.box(x, y + h / 2, z, w, h, d, 'glasswall', { see: 1, col: GL, ...o });
  A.deco('mullions', x, y, z, { w: Math.max(w, d), h, yaw: d > w ? PI / 2 : 0, grp: o.grp });
}
const rail = (A, x, y, z, w, d, o = {}) => A.box(x, y + 0.55, z, w, 1.1, d, 'glasswall', { see: 1, col: '#b8e0f4', ...o });

// ---------------------------------------------------------------- 1 the glass atrium
// A 30 m high void. Ground floor of white marble; two glass lifts; a U-shaped gallery at 8 m with a
// bridge across the middle; a gallery and the exit platform at 16 m. A sculpture of hanging glass
// prisms fills the void — its cable clamp glows on the ceiling. The left wall is glass: the city at dusk.
export function g_atrium(A, sp, rng) {
  const W = 32, D = 44, H = 30, hw = W / 2;
  A.block(0, -1, -D / 2, W, 1, D + 2, 'marble', { nav: 1, col: '#e6eaee' });
  glassWall(A, -hw - 0.3, 0, -D / 2, 0.6, H, D);
  A.box(hw + 0.3, H / 2, -D / 2, 0.6, H, D, 'panel', { col: '#eef2f6' });
  A.box(0, H / 2, 0.8, W, H, 0.6, 'panel', { col: '#e4eaf0' });
  A.box(-10, H / 2, -D - 0.3, 12, H, 0.6, 'panel', { col: '#e4eaf0' }); A.box(10, H / 2, -D - 0.3, 12, H, 0.6, 'panel', { col: '#e4eaf0' });
  A.box(0, 8, -D - 0.3, 8, 16, 0.6, 'panel', { col: '#e4eaf0' }); A.box(0, 24.75, -D - 0.3, 8, 10.5, 0.6, 'panel', { col: '#e4eaf0' });
  glassWall(A, 0, H, -D / 2, W, 0.4, D); // the skylight
  // level A (8 m): left, back and right galleries + a bridge across the middle
  A.block(-14, 7.6, -22, 4, 0.4, 36, 'marble', { col: '#dfe4ea' }); A.block(14, 7.6, -22, 4, 0.4, 36, 'marble', { col: '#dfe4ea' });
  A.block(0, 7.6, -42, W, 0.4, 4, 'marble', { col: '#dfe4ea' });
  rail(A, -11.95, 8, -6, 0.1, 4); rail(A, -11.95, 8, -16.25, 0.1, 8.5); rail(A, -11.95, 8, -31.75, 0.1, 16.5); // gaps: lift 1, bridge
  rail(A, 11.95, 8, -12.25, 0.1, 16.5); rail(A, 11.95, 8, -34, 0.1, 12); rail(A, 0, 8, -39.95, 23.8, 0.1); // gaps: bridge, lift 2
  A.block(0, 7.6, -22, 23.8, 0.4, 3, 'panel', { col: '#c8d0d8', grp: 'brA' }); rail(A, 0, 8, -20.45, 23.8, 0.1, { grp: 'brA' }); rail(A, 0, 8, -23.55, 23.8, 0.1, { grp: 'brA' });
  A.box(0, 7.25, -22, 1.4, 0.5, 1.4, 'inv', { shootOnly: 1, shoot: 'bridgeA', grp: 'brAclamp' }); A.deco('clamp', 0, 7.0, -22, { grp: 'brAclamp' });
  // level B (16 m): right gallery and the exit platform across the back
  A.block(14, 15.6, -21, 4, 0.4, 34, 'marble', { col: '#dfe4ea' }); A.block(0, 15.6, -41, W, 0.4, 6, 'marble', { col: '#dfe4ea' });
  rail(A, 11.95, 16, -14, 0.1, 20); rail(A, 11.95, 16, -33, 0.1, 10); rail(A, -2, 16, -37.95, 27.8, 0.1);
  A.block(0, 15.6, -45.3, 8, 0.4, 1.6, 'marble', { col: '#dfe4ea' });
  // glass lifts (left: ground -> 8; right: 8 -> 16) and their shafts' steel frames
  A.mark('elev', -10.3, 0, -10, { top: 8, w: 3, cab: 1, walls: ['x+', 'z-', 'z+'] }); A.mark('elev', 10.3, 8, -26, { top: 8, w: 3, cab: 1, walls: ['x-', 'z-', 'z+'] });
  A.deco('liftframe', -10.3, 0, -10, { h: 9 }); A.deco('liftframe', 10.3, 0, -26, { h: 17 });
  // the prism sculpture and the clamp that holds it
  A.deco('prisms', 0, 13, -23, { grp: 'prism' });
  A.box(0, H - 0.6, -23, 1.6, 1, 1.6, 'inv', { shootOnly: 1, shoot: 'prismfall', grp: 'prismclamp' }); A.deco('clamp', 0, H - 0.9, -23, { grp: 'prismclamp', big: 1 });
  // reception, benches, planters (ground-floor cover)
  A.block(0, 0, -7, 7, 1.1, 1.4, 'marble', { col: '#c8ccd0' }); A.deco('box', 0, 1.1, -7, { w: 7.2, h: 0.06, d: 1.6, col: '#202428', mat: 'glass' });
  for (const [x, z] of [[-6, -16], [6, -16], [-6, -30], [6, -30], [0, -36]]) { A.block(x, 0, z, 2.4, 0.9, 2.4, 'marble', { col: '#b0b6bc' }); A.deco('planter', x, 0.9, z); }
  for (const [x, z] of [[-4, -23], [4, -23]]) A.block(x, 0, z, 3, 0.5, 1, 'panel', { col: '#9aa4ae' });
  A.deco('eotm', hw - 0.02, 1.4, -10, { yaw: -PI / 2 });
  // marks
  for (const [x, z] of [[0, -2], [1.5, -1.5], [-1.5, -1.5], [0, -0.5]]) A.mark('player', x, 0, z, { yaw: 0 }); A.mark('checkpoint', 0, 0, -2, { yaw: 0, id: 'a0', r: 3 }); A.mark('checkpoint', -14, 8, -14, { yaw: PI, id: 'a1', r: 2 }); A.mark('checkpoint', 14, 16, -10, { yaw: PI, id: 'a2', r: 2 });
  A.mark('trig', 0, 0, -6, { id: 'a_in', r: 6 }); A.mark('trig', -14, 8, -12, { id: 'a_A', r: 5, lvl: 1 }); A.mark('trig', 14, 16, -12, { id: 'a_B', r: 6, lvl: 1 });
  A.mark('goal', -10.3, 1, -10, { id: 'a_lift' }); A.mark('goal', 10.3, 9, -26, { id: 'a_lift2' }); A.mark('goal', 0, H - 1.2, -23, { id: 'a_clamp' }); A.mark('goal', 0, 17, -44, { id: 'a_exit' });
  spawns(A, 'a_floor', [[-8, -20], [8, -20], [-6, -34], [6, -34], [0, -28], [-10, -38], [10, -38]]);
  spawns(A, 'a_galA', [[-14, -30], [14, -10], [14, -34], [-8, -42], [8, -42]], 8, { perch: 1 });
  spawns(A, 'a_galB', [[14, -30], [-8, -40], [6, -41], [14, -6]], 16, { perch: 1 });
  spawns(A, 'a_air', [[-4, -14], [4, -30], [0, -36]], 12);
  const R = routeHelper(A);
  for (const [x, y, z, o] of [[0, 0, -2], [-5, 0, -10], [-10.3, 0, -10, 1], [-14, 8, -10], [-14, 8, -26], [-14, 8, -42], [0, 8, -42], [14, 8, -40], [14, 8, -26], [10.3, 8, -26, 1], [14, 16, -26], [14, 16, -40], [4, 16, -41], [0, 16, -44.6]]) R(x, y, z, o ? { lift: 1 } : {});
  A.light(0, 26, -22, 0xe8f4ff, 34, 60); A.light(0, 6, -22, 0xd8ecff, 14, 30); A.light(-12, 12, -34, 0x9cc8ff, 8, 24);
}

// ---------------------------------------------------------------- 2 the open floor
// Very wide, the ceiling low enough to touch: 30 clusters of desks, every one with the same coffee
// cup in the same spot. The far wall is one screen: the System's eye. Left wall: glass, the city.
export function g_office(A, sp, rng) {
  const W = 56, D = 44, CH = 3.4, hw = W / 2;
  A.block(0, -1, -D / 2, W, 1, D + 2, 'carpet', { nav: 1, col: '#5a6470' });
  A.box(0, CH + 0.2, -D / 2, W, 0.4, D, 'panel', { col: '#dfe4ea' }); A.deco('ceilpanels', 0, CH, -D / 2, { w: W, d: D });
  A.box(-16, CH / 2, 0.3, 24, CH, 0.6, 'panel', { col: '#e4eaf0' }); A.box(16, CH / 2, 0.3, 24, CH, 0.6, 'panel', { col: '#e4eaf0' });
  glassWall(A, -hw - 0.3, 0, -D / 2, 0.6, CH, D);
  A.box(hw + 0.3, CH / 2, -D / 2, 0.6, CH, D, 'panel', { col: '#e4eaf0' });
  A.box(4, CH / 2, -D - 0.3, 44, CH, 0.6, 'panel', { col: '#d8dee4' }); A.box(-25, CH / 2, -D - 0.3, 6, CH, 0.6, 'panel', { col: '#d8dee4' });
  A.deco('eyescreen', 4, 0.15, -D + 0.02, { w: 30, h: 3 });
  for (const x of [-14, 0, 14]) for (const z of [-11, -33]) A.block(x, 0, z, 0.8, CH, 0.8, 'panel', { col: '#eef2f6' });
  // the desk clusters (two desks face to face with a glass divider); the centre aisle stays open
  let i = 0;
  for (const x of [-21, -14, -7, 7, 14, 21]) for (const z of [-7, -15, -22, -29, -37]) {
    A.block(x, 0, z, 3.4, 0.75, 1.6, 'wood', { col: '#d8d4cc' }); A.box(x, 1.05, z, 3.4, 0.6, 0.06, 'glasswall', { see: 1, col: '#c8e4f4' });
    A.deco('desks', x, 0.75, z, { i: i++ });
  }
  // the stairwell up (left back corner)
  for (const x of [-22.3, -17.7]) A.box(x, 5, -52.5, 0.6, 10, 17, 'panel', { col: '#c8ced4' });
  A.ramp(-20, 0, -51, 4, 6, 12, PI, 'concrete', { col: '#a8aeb4' }); A.block(-20, 5.6, -59, 4, 0.4, 4, 'concrete', { col: '#a8aeb4' });
  A.box(-20, 10.2, -52.5, 5.2, 0.4, 17, 'panel', { col: '#c8ced4' }); A.light(-20, 8.5, -55, 0xe8f2ff, 4, 12);
  // marks
  A.mark('checkpoint', 0, 0, -2, { yaw: 0, id: 'o0', r: 3 }); A.mark('checkpoint', -20, 0, -41, { yaw: PI, id: 'o1', r: 2 });
  A.mark('trig', 0, 0, -6, { id: 'o_in', r: 6 }); A.mark('trig', 0, 0, -24, { id: 'o_mid', r: 10 }); A.mark('trig', -20, 0, -42, { id: 'o_end', r: 5 });
  A.mark('goal', -20, 1, -44, { id: 'o_stairs' }); A.mark('goal', 4, 1.6, -43, { id: 'o_eye' });
  spawns(A, 'o_far', [[-24, -40], [-10, -41], [10, -41], [24, -40], [0, -40], [18, -26], [-18, -26]]);
  spawns(A, 'o_side', [[-25, -12], [25, -12], [-25, -30], [25, -30]]);
  spawns(A, 'o_near', [[-10, -4], [10, -4], [-18, -18], [18, -18]]);
  const R = routeHelper(A);
  for (const [x, z] of [[0, -3], [0, -18], [0, -33], [-3.5, -41], [-11, -41.5], [-20, -42], [-20, -46]]) R(x, 0, z);
  R(-20, 6, -58); R(-20, 6, -61);
  for (const x of [-18, 0, 18]) for (const z of [-11, -33]) A.light(x, CH - 0.3, z, 0xe8f2ff, 4, 14);
}

// ---------------------------------------------------------------- 3 the mirror maze
// A 9x9 maze of mirror panels (a different maze for each seed, always solvable, with loops so a
// fight never gets stuck in a dead end), and the kaleidoscope room in the middle. One panel
// reflects nothing. When the System notices you, every mirror breaks at once.
export function g_maze(A, sp, rng) {
  const N = 9, C = 4, X0 = -18, CH = 4.2;
  const cx = (c) => X0 + C / 2 + c * C, cz = (r) => -C / 2 - r * C;
  A.block(0, -1, -18, 36, 1, 38, 'marble', { nav: 1, col: '#d4d8dc' });
  A.box(0, CH + 0.2, -18, 36, 0.4, 36, 'panel', { col: '#f0f2f4' }); A.deco('ceilpanels', 0, CH, -18, { w: 36, d: 36, white: 1 });
  A.box(-18.3, CH / 2, -18, 0.6, CH, 36, 'panel', { col: '#e8ecf0' }); A.box(18.3, CH / 2, -18, 0.6, CH, 36, 'panel', { col: '#e8ecf0' });
  for (const s of [-1, 1]) { A.box(s * 10.5, CH / 2, 0.3, 15, CH, 0.6, 'panel', { col: '#e8ecf0' }); A.box(s * 10.5, CH / 2, -36.3, 15, CH, 0.6, 'panel', { col: '#e8ecf0' }); }
  // a perfect maze (iterative DFS from the entrance), then extra openings for loops; the centre room is open
  const Hw = [...Array(N - 1)].map(() => Array(N).fill(1)), Vw = [...Array(N)].map(() => Array(N - 1).fill(1));
  const key = (r, c) => r * N + c, seen = new Set([key(0, 4)]), st = [[0, 4]];
  while (st.length) {
    const [r, c] = st[st.length - 1];
    const nb = [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]].filter(([a, b]) => a >= 0 && a < N && b >= 0 && b < N && !seen.has(key(a, b)));
    if (!nb.length) { st.pop(); continue; }
    const [a, b] = nb[Math.floor(rng.next() * nb.length)];
    if (a !== r) Hw[Math.min(a, r)][c] = 0; else Vw[r][Math.min(b, c)] = 0;
    seen.add(key(a, b)); st.push([a, b]);
  }
  for (let r = 0; r < N - 1; r++) for (let c = 0; c < N; c++) if (rng.next() < 0.3) Hw[r][c] = 0;
  for (let r = 0; r < N; r++) for (let c = 0; c < N - 1; c++) if (rng.next() < 0.3) Vw[r][c] = 0;
  const inRoom = (r, c) => r >= 3 && r <= 5 && c >= 3 && c <= 5;
  for (let r = 2; r <= 5; r++) for (let c = 3; c <= 5; c++) if (inRoom(r, c) && inRoom(r + 1, c)) Hw[r][c] = 0;
  for (let r = 3; r <= 5; r++) for (let c = 3; c <= 4; c++) Vw[r][c] = 0;
  Hw[2][4] = 0; Hw[5][4] = 0; Vw[4][2] = 0; Vw[4][5] = 0; // the four doors of the kaleidoscope room
  let dead = 0, pi = 0;
  for (let r = 0; r < N - 1; r++) for (let c = 0; c < N; c++) if (Hw[r][c]) {
    const isDead = !dead && r >= 5 && c <= 2; if (isDead) dead = 1;
    A.box(cx(c), CH / 2 - 0.3, -(r + 1) * C, C, CH - 0.6, 0.25, 'mirror', { col: '#b4c4d0', grp: 'mirrors' });
    A.deco('mirrorframe', cx(c), 0, -(r + 1) * C, { w: C, h: CH - 0.6, grp: 'mirrors', dead: isDead, i: pi++ });
  }
  for (let r = 0; r < N; r++) for (let c = 0; c < N - 1; c++) if (Vw[r][c]) {
    A.box(X0 + (c + 1) * C, CH / 2 - 0.3, cz(r), 0.25, CH - 0.6, C, 'mirror', { col: '#b4c4d0', grp: 'mirrors' });
    A.deco('mirrorframe', X0 + (c + 1) * C, 0, cz(r), { w: C, h: CH - 0.6, yaw: PI / 2, grp: 'mirrors', i: pi++ });
  }
  A.deco('kaleido', 0, 0, -18);
  // the bot's road: breadth-first path entrance -> centre -> exit, one route mark per cell
  const path = (from, to) => {
    const prev = new Map([[key(...from), null]]), q = [from];
    while (q.length) {
      const [r, c] = q.shift(); if (r === to[0] && c === to[1]) break;
      const step = [[r + 1, c, r < N - 1 && !Hw[r][c]], [r - 1, c, r > 0 && !Hw[r - 1][c]], [r, c + 1, c < N - 1 && !Vw[r][c]], [r, c - 1, c > 0 && !Vw[r][c - 1]]];
      for (const [a, b, ok] of step) if (ok && !prev.has(key(a, b))) { prev.set(key(a, b), [r, c]); q.push([a, b]); }
    }
    const out = []; let cur = to; while (cur) { out.unshift(cur); cur = prev.get(key(...cur)); } return out;
  };
  const R = routeHelper(A); R(0, 0, 0.5);
  for (const [r, c] of [...path([0, 4], [4, 4]), ...path([4, 4], [8, 4]).slice(1)]) R(cx(c), 0, cz(r));
  R(0, 0, -36.8);
  A.block(0, -1, -38, 4, 1, 3, 'marble', { col: '#d4d8dc' });
  // marks
  A.mark('checkpoint', 0, 0, -1, { yaw: 0, id: 'z0', r: 2 }); A.mark('checkpoint', 0, 0, -16, { yaw: 0, id: 'z1', r: 2 });
  A.mark('trig', 0, 0, -2, { id: 'z_in', r: 3 }); A.mark('trig', 0, 0, -18, { id: 'z_mid', r: 5 });
  A.mark('goal', 0, 1.5, -18, { id: 'z_mid' }); A.mark('goal', 0, 1, -36, { id: 'z_exit' });
  const cells = []; for (let r = 1; r < N; r++) for (let c = 0; c < N; c++) if (!inRoom(r, c) && (r + c) % 3 === 0) cells.push([cx(c), cz(r)]);
  spawns(A, 'z_cells', cells);
  spawns(A, 'z_room', [[-4, -14], [4, -14], [-4, -22], [4, -22]]);
  spawns(A, 'z_back', [[-14, -30], [14, -30], [-6, -34], [6, -34]]);
  for (const [x, z] of [[-12, -8], [12, -8], [-12, -28], [12, -28], [0, -18]]) A.light(x, CH - 0.4, z, 0xf4f8ff, 4, 14);
}

// ---------------------------------------------------------------- 4 the server hall
// Seven narrow aisles between black racks full of blue lights, two cross aisles, and the cooling
// wall at the end: five fans as tall as a man. Steam valves on the rack ends.
export function g_servers(A, sp, rng) {
  const W = 30, D = 50, CH = 4.5, hw = W / 2;
  A.block(0, -1, -D / 2, W, 1, D + 2, 'steel', { nav: 1, col: '#3a4048' });
  A.box(0, CH + 0.2, -D / 2, W, 0.4, D, 'panel', { col: '#20262e' });
  A.box(-hw - 0.3, CH / 2, -D / 2, 0.6, CH, D, 'panel', { col: '#2a3038' }); A.box(hw + 0.3, CH / 2, -D / 2, 0.6, CH, D, 'panel', { col: '#2a3038' });
  A.block(-13, -1, -D - 1, 4, 1, 2, 'steel', { col: '#3a4048' });
  A.box(-9, CH / 2, 0.3, 12, CH, 0.6, 'panel', { col: '#2a3038' }); A.box(9, CH / 2, 0.3, 12, CH, 0.6, 'panel', { col: '#2a3038' });
  A.box(2, CH / 2, -D - 0.3, 26, CH, 0.6, 'panel', { col: '#2a3038' }); A.box(-13, CH / 2 + 1.5, -D - 0.3, 4, CH - 3, 0.6, 'panel', { col: '#2a3038' });
  A.deco('fanwall', 2, 0, -D + 0.3, { w: 26, h: CH });
  A.box(2, CH / 2, -D + 1.6, 26, CH, 0.2, 'inv', { see: 1 }); A.deco('grille', 2, 0, -D + 1.6, { w: 26, h: CH });
  A.box(-11, CH / 2, -D + 0.8, 0.3, CH, 1.6, 'panel', { col: '#2a3038' });
  // racks at x = ±2, ±6, ±10; gaps for the cross aisles
  let v = 0;
  for (const x of [-10, -6, -2, 2, 6, 10]) for (const [a, b] of [[-4, -16], [-20, -31], [-35, -46]]) {
    A.block(x, 0, (a + b) / 2, 1.2, 2.6, a - b, 'panel', { col: '#161a20' }); A.deco('rack', x, 0, (a + b) / 2, { len: a - b });
    if (a === -20 && (x === -6 || x === 6 || x === -10 || x === 10)) { A.box(x, 1.4, a + 0.4, 0.5, 0.5, 0.3, 'inv', { shootOnly: 1, shoot: 'steam' + v, grp: 'valve' + v }); A.deco('valve', x, 1.4, a + 0.2, { grp: 'valve' + v }); v++; }
  }
  A.deco('label', hw - 0.05, 1.3, -25, { yaw: -PI / 2, text: 'آدم', w: 0.9, h: 0.3, col: '#9fe8ff' });
  // marks
  A.mark('checkpoint', 0, 0, -2, { yaw: 0, id: 'v0', r: 2 }); A.mark('checkpoint', 0, 0, -33, { yaw: 0, id: 'v1', r: 2 });
  A.mark('trig', 0, 0, -3, { id: 'v_in', r: 3 }); A.mark('trig', 0, 0, -18, { id: 'v_mid', r: 6 }); A.mark('trig', 0, 0, -33, { id: 'v_end', r: 8 });
  A.mark('goal', 0, 1, -18, { id: 'v_cross' }); A.mark('goal', -13, 1, -50, { id: 'v_exit' });
  spawns(A, 'v_aisles', [[-12.5, -40], [-8, -42], [-4, -40], [0, -42], [4, -40], [8, -42], [12.5, -40]]);
  spawns(A, 'v_cross', [[-12.5, -26], [-8, -26], [8, -26], [12.5, -26]]);
  spawns(A, 'v_far', [[-4, -48], [4, -48], [0, -48]]);
  const R = routeHelper(A);
  for (const [x, z] of [[0, -2], [0, -10], [0, -18], [0, -26], [0, -33], [-8, -33], [-12.5, -36], [-13, -47.5], [-13, -51]]) R(x, 0, z);
  for (const z of [-10, -25, -40]) A.light(0, CH - 0.4, z, 0x4fa8ff, 6, 18);
}

// ---------------------------------------------------------------- 5 the facade
// Outside. A 3 m ledge along the tower's glass face, 200 m over the city; the wind comes in gusts.
// A window-cleaning cradle goes up a floor; two dead cradles hang as stepping stones; the last
// cradle's cable snaps at the top and throws you onto a balcony.
export function g_facade(A, sp, rng) {
  const lx = 0.5, lw = 3.4; // ledge centre x and width (wall at x = 2.2, the void at x < -1.2)
  A.box(3.2, -9, -44.5, 2, 62, 87, 'glasswall', { col: '#6a8aa8' }); A.deco('mullions', 2.2, -40, -44.5, { w: 87, h: 62, yaw: PI / 2, out: 1 });
  A.block(lx, -0.6, -10.5, lw, 0.6, 22, 'concrete', { nav: 1, col: '#c8ccd0' });
  A.block(lx, 7.4, -35, lw, 0.6, 19.6, 'concrete', { col: '#c8ccd0' });
  A.mark('elev', lx, 0, -23.5, { top: 8, w: 3, cradle: 1, walls: ['x-'], wallH: 1.1 });
  A.block(lx, 7.8, -48, 3, 0.4, 3, 'metal', { col: '#d8a020' }); A.deco('cradle', lx, 8.2, -48, {}); // dead cradles
  A.block(lx, 8.3, -53, 3, 0.4, 3, 'metal', { col: '#d8a020' }); A.deco('cradle', lx, 8.7, -53, { tilt: 0.12 });
  A.block(lx, 8.4, -61, lw, 0.6, 9, 'concrete', { col: '#c8ccd0' });
  A.mark('elev', lx, 9, -67.2, { top: 10, w: 3, cradle: 1, snap: 'cradlesnap', walls: ['x-'], wallH: 1.1 });
  A.block(-1.5, 13.4, -78, 7.4, 0.6, 14, 'concrete', { col: '#c8ccd0' }); // the balcony below the top
  A.box(-5.25, 14.55, -78, 0.2, 1.1, 14, 'glasswall', { see: 1, col: '#b8e0f4' });
  A.block(-1.5, 13.4, -88, 3, 0.6, 6, 'concrete', { col: '#c8ccd0' });
  A.deco('mop', lx - 1, 12, -40, {}); A.deco('farclock', -160, -120, -60, {}); A.deco('farship', -120, -30, 40, {});
  A.deco('tower2', -46, -60, -40, {}); // the tower opposite (snipers)
  A.mark('pit', 0, -10, 0, { y: -10, x0: -60, x1: 2, z0: 10, z1: -95 });
  // marks
  A.mark('checkpoint', lx, 0, -2, { yaw: 0, id: 'f0', r: 2 }); A.mark('checkpoint', lx, 8, -30, { yaw: 0, id: 'f1', r: 2 }); A.mark('checkpoint', lx, 9, -58, { yaw: 0, id: 'f2', r: 2 }); A.mark('checkpoint', -1.5, 14, -76, { yaw: 0, id: 'f3', r: 3 });
  A.mark('trig', lx, 0, -3, { id: 'f_in', r: 3 }); A.mark('trig', lx, 8, -30, { id: 'f_up', r: 3, lvl: 1 }); A.mark('trig', lx, 9, -58, { id: 'f_last', r: 3, lvl: 1 }); A.mark('trig', -1.5, 14, -78, { id: 'f_balc', r: 5, lvl: 1 });
  A.mark('goal', lx, 1, -23.5, { id: 'f_cradle' }); A.mark('goal', lx, 10, -67.2, { id: 'f_cradle2' }); A.mark('goal', -1.5, 15, -88, { id: 'f_exit' });
  spawns(A, 'f_ledge', [[lx, -14], [lx, -18], [lx, -38], [lx, -42]], 0);
  for (const [z, y] of [[-14, 0], [-18, 0], [-38, 8], [-42, 8], [-60, 9], [-63, 9]]) A.mark('spawn', lx, y, z, { tag: y ? 'f_ledge2' : 'f_ledge' });
  spawns(A, 'f_air', [[-8, -12], [-10, -30], [-8, -50], [-10, -70]], 6);
  spawns(A, 'f_tower', [[-41, -20], [-41, -45], [-41, -70]], 12, { perch: 1 });
  spawns(A, 'f_balc', [[-3, -82], [0, -84], [-4, -74]], 14);
  const R = routeHelper(A);
  R(lx, 0, -2); R(lx, 0, -12); R(lx, 0, -23.5, { lift: 1 }); R(lx, 8, -30); R(lx, 8, -44); R(lx, 8, -48); R(lx, 8.5, -53); R(lx, 9, -58); R(lx, 9, -67.2, { lift: 1 }); R(-1.5, 14, -76); R(-1.5, 14, -84); R(-1.5, 14, -90);
  A.light(-6, 10, -30, 0xffb070, 8, 40);
}

// ---------------------------------------------------------------- 6 the council dome
// A round glass dome on top of the tower; the city all around and below. A mirror throne at the back.
// Six mirror panels around the ring: the Mirror's reflections stand in them.
export function g_dome(A, sp, rng) {
  const c = -24, R0 = 20;
  A.block(0, -1, c, 46, 1, 46, 'marble', { nav: 1, col: '#eef0f2' });
  A.block(0, -1, -1.5, 4, 1, 4, 'marble', { col: '#eef0f2' });
  for (let i = 0; i < 24; i++) {
    const a = (i + 0.5) / 24 * PI * 2, x = Math.sin(a) * (R0 + 0.6), z = c + Math.cos(a) * (R0 + 0.6);
    if (i === 0 || i === 23) continue; // the door (toward +z)
    A.box(x, 2.5, z, 5.4, 5, 0.3, 'glasswall', { see: 1, col: '#b8dcf0', yaw: a, grp: i % 4 === 2 ? 'pane' + (i >> 2) : undefined });
  }
  A.deco('dome', 0, 0, c, { r: R0 + 0.6 });
  A.deco('throne', 0, 0, c - 17, {}); A.block(0, 0, c - 17, 3, 1.2, 2.4, 'mirror', { col: '#d0e0ea' });
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + PI / 6, x = Math.sin(a) * (R0 - 1.2), z = c + Math.cos(a) * (R0 - 1.2); A.deco('panelmirror', x, 0, z, { yaw: a }); A.mark('spawn', Math.sin(a) * (R0 - 3), 0, c + Math.cos(a) * (R0 - 3), { tag: 'dm_img' }); }
  for (const [x, z] of [[-8, c + 6], [8, c + 6], [-10, c - 8], [10, c - 8]]) A.block(x, 0, z, 1.6, 1.2, 1.6, 'mirror', { col: '#c8d8e4' });
  A.mark('pit', 0, -6, 0, { y: -6, x0: -40, x1: 40, z0: 10, z1: -60 });
  A.mark('boss', 0, 0, c - 12, { yaw: 0 }); A.mark('bossLow', 0, 0.5, c); A.mark('arena', 0, 0, c, { r: R0 - 1 });
  A.mark('checkpoint', 0, 0, -6, { yaw: 0, id: 'dm0', r: 3 });
  A.mark('trig', 0, 0, -6, { id: 'dm_in', r: 4 });
  spawns(A, 'dm_rim', [[-14, c + 8], [14, c + 8], [-15, c - 6], [15, c - 6]]);
  const R = routeHelper(A); R(0, 0, -1); R(0, 0, -6);
  A.light(0, 14, c, 0xfff0e0, 26, 50); A.light(0, 3, c - 17, 0xc8e8ff, 6, 12);
}
