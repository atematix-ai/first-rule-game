// District 3 — the Flying Port. Six hand-laid spaces (sizes and places in data/districts/d3.json).
// Same contract as market.js: local frame, entrance at local (0,0,0), progress toward -z.
// The rule here is "no gravity": jumps are ~1.8x higher and much longer, every shot in the air
// pushes you back, falls are slow. The port floats: below every edge there is only the sea, far down.
// Shape sequence: broken open quay -> grid of container towers -> long ship deck with a tower at
// the stern -> two thin crane booms in the sky -> deep stepped dry dock -> two hanging scale pans.

const PI = Math.PI;
const CC = ['#b8412e', '#2f6a8a', '#d0a030', '#3f7a4a', '#8a8f96', '#c8622a', '#6a4a7a', '#2a4a5a'];
const pick = (x, y, z) => CC[Math.abs(Math.round(x * 7 + z * 3 + y * 11)) % CC.length];
function routeHelper(A) { let k = 0; return (x, y, z, o = {}) => A.mark('route', x, y, z, { k: k++, ...o }); }
const spawns = (A, tag, pts, y = 0, o = {}) => { for (const p of pts) A.mark('spawn', p[0], p[2] ?? y, p[1], { tag, ...o }); };
// a 6 m shipping container: one solid box (ribbed steel, tinted) plus its door end as a decoration
function cont(A, x, y, z, yaw = 0, o = {}) {
  const b = A.block(x, y, z, 2.4, 2.6, 6, 'ribbed', { yaw, col: o.col || pick(x, y, z), ...o });
  A.deco('cdoor', x, y, z, { yaw, grp: o.grp, off: o.off, col: o.col || pick(x, y, z) });
  return b;
}
const pit = (A, y, x0, x1, z0, z1) => A.mark('pit', 0, y, 0, { y, x0, x1, z0, z1 });

// ---------------------------------------------------------------- 1 the floating quay
// A long wide quay broken into floating slabs. Warehouses on the right; on the left only air, and
// containers drifting up out of the sea like stepping stones. A strapped stack blocks the end.
export function p_quay(A, sp, rng) {
  const { len = 70, w = 20 } = sp.size, hw = w / 2;
  const slabs = [[2, -16], [-18.5, -34], [-37, -52], [-54.5, -74]];
  for (const [a, b] of slabs) { A.block(0, -3, (a + b) / 2, w, 3, a - b, 'concrete', { nav: 1, col: '#9a948a' }); A.deco('slabedge', 0, -3, (a + b) / 2, { w, d: a - b }); }
  pit(A, -8, -40, 40, 10, -80);
  // warehouses along the right edge: a wall with shutters (clones come out of them)
  A.box(hw + 3, 6, -36, 6, 12, 80, 'brick', { col: '#8a6a5a' }); A.box(hw + 0.2, 12.6, -36, 1, 1.2, 80, 'concrete', { col: '#5a5048' });
  for (let z = -6; z > -72; z -= 11) A.deco('shutter', hw - 0.05, 0, z, { yaw: -PI / 2, w: 4, h: 4 });
  // bollards and crates along the left edge
  for (let z = -4; z > -72; z -= 7) { if (z < -15 && z > -19) continue; A.block(-hw + 0.6, 0, z, 0.6, 0.8, 0.6, 'metal', { col: '#2a2a2a' }); A.deco('bollard', -hw + 0.6, 0, z); }
  for (const [x, z] of [[-4, -8], [5, -12], [-6, -26], [3, -29], [-2, -44], [6, -47], [-6, -57]]) A.block(x, 0, z, 1.6, 1.2, 1.6, 'crate', { yaw: rng.range(-0.4, 0.4) });
  cont(A, 3, 0, -22, 0.08); cont(A, -5, 0, -41, -0.1); cont(A, -5, 2.6, -41, 0.05); cont(A, 5, 0, -58, PI / 2);
  // floating containers over the sea on the left: a higher path that skips the fights on the quay
  for (const [x, y, z, yw] of [[-15, 2.5, -10, 0.3], [-18, 4.5, -22, -0.2], [-16, 6, -34, 0.5], [-19, 5, -46, 0.1], [-15, 3, -58, -0.3]]) cont(A, x, y, z, yw);
  // the strapped stack across the end of the quay
  for (const [x, y] of [[-6, 0], [-3, 0], [0, 0], [3, 0], [6, 0], [-4.5, 2.6], [-1.5, 2.6], [1.5, 2.6], [4.5, 2.6]]) cont(A, x, y, -64, 0, { grp: 'stackA', col: x % 3 === 0 ? '#b8412e' : '#2f6a8a' });
  A.box(0, 4, -60.7, 15, 0.25, 0.25, 'inv', { shootOnly: 1, shoot: 'stackrise' }); A.deco('box', 0, 4, -60.85, { w: 15, h: 0.18, d: 0.06, col: '#e8c040', mat: 'paint', grp: 'strap' });
  A.deco('crane', 14, 0, -66, { yaw: PI, h: 26, boom: 22 }); // a crane holding nothing, over the stack
  A.mark('checkpoint', 0, 0, 1, { yaw: 0, id: 'q0', r: 3 }); A.mark('checkpoint', 0, 0, -36, { yaw: 0, id: 'q1', r: 4 });
  A.mark('player', 0, 0, 1, { yaw: 0 }); A.mark('player', 1.5, 0, 1.5, { yaw: 0 }); A.mark('player', -1.5, 0, 1.5, { yaw: 0 }); A.mark('player', 0, 0, 2.5, { yaw: 0 });
  A.mark('trig', 0, 0, -6, { id: 'q_in', r: 6 }); A.mark('trig', 0, 0, -38, { id: 'q_mid', r: 7 }); A.mark('trig', 0, 0, -55, { id: 'q_end', r: 7 });
  A.mark('goal', -6, 1, -26, { id: 'q_gun' }); A.mark('goal', 0, 4, -61, { id: 'q_stack' }); A.mark('goal', 0, 1, -73, { id: 'q_exit' });
  spawns(A, 'q_a', [[-4, -24], [4, -27], [0, -31], [-6, -30]]);
  spawns(A, 'q_b', [[-3, -46], [4, -49], [0, -51], [6, -44]]);
  for (const [x, y, z] of [[-18, 7.1, -22], [-16, 8.6, -34], [-19, 7.6, -46]]) A.mark('perch', x, y, z, { tag: 'q_float' });
  for (let z = -6; z > -72; z -= 11) A.mark('spawn', hw - 1, 0, z, { tag: 'q_ware' });
  spawns(A, 'q_air', [[-12, -30, 6], [-8, -48, 7], [8, -40, 8]]);
  const R = routeHelper(A);
  for (const [x, z] of [[0, -4], [0, -15], [0, -20], [0, -33], [0, -38], [0, -51], [0, -56], [0, -60], [0, -68], [0, -73]]) R(x, 0, z);
  A.light(0, 8, -20, 0xfff0d8, 10, 30); A.light(0, 8, -55, 0xfff0d8, 10, 30);
}

// ---------------------------------------------------------------- 2 the container canyon
// A grid of container towers, one to four high, open to the sky: lanes at the bottom, a staircase
// of tops to the far end, where a gangway leads onto the ship.
export function p_stacks(A, sp, rng) {
  const H = [[2, 1, 0, 1, 3], [3, 2, 1, 2, 4], [4, 3, 2, 3, 4], [4, 4, 3, 4, 4], [4, 4, 4, 4, 4]];
  const xs = [-12, -6, 0, 6, 12], zs = [-6, -15, -24, -33, -42];
  A.block(0, -3, -22, 34, 3, 50, 'asphalt', { nav: 1, col: '#5a5650' });
  pit(A, -8, -40, 40, 6, -52);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) for (let k = 0; k < H[r][c]; k++) cont(A, xs[c], k * 2.6, zs[r], (r + c) % 2 ? 0.02 : -0.02, r === 0 ? { grp: 'loose' + c } : {});
  // the yard's painted lanes and a few loose things
  for (const [x, z] of [[-3, -10], [3, -19], [-9, -28], [9, -37]]) A.block(x, 0, z, 1.4, 1, 1.4, 'crate', { yaw: rng.range(-0.5, 0.5) });
  // the gangway from the last row of tops onto the ship
  A.block(0, 10.2, -49, 3, 0.2, 8, 'metal', { col: '#c8a020' }); A.deco('railing', -1.5, 10.4, -49, { yaw: PI / 2, w: 8 }); A.deco('railing', 1.5, 10.4, -49, { yaw: PI / 2, w: 8 });
  A.deco('crane', -18, 0, -24, { yaw: PI / 2, h: 22, boom: 18 });
  A.mark('checkpoint', 0, 0, 1, { yaw: 0, id: 'k0', r: 3 }); A.mark('checkpoint', 0, 7.8, -33, { yaw: 0, id: 'k1', r: 2 });
  A.mark('trig', 0, 0, -2, { id: 'k_in', r: 5 }); A.mark('trig', 0, 5.2, -24, { id: 'k_mid', r: 5, lvl: 1 });
  A.mark('goal', 0, 5.2, -24, { id: 'k_up' }); A.mark('goal', 0, 11, -49, { id: 'k_exit' });
  spawns(A, 'k_lane', [[-9, -11], [9, -11], [-3, -20], [3, -29], [-9, -38], [9, -38]]);
  for (const [c, r] of [[0, 2], [4, 3], [1, 4], [3, 4], [4, 1]]) A.mark('perch', xs[c], H[r][c] * 2.6, zs[r], { tag: 'k_top' });
  spawns(A, 'k_air', [[-10, -20, 12], [10, -30, 13], [0, -40, 15]]);
  const R = routeHelper(A);
  R(0, 0, -3); R(0, 0, -8); R(0, 2.6, -15); R(0, 5.2, -24); R(0, 7.8, -33); R(0, 10.4, -42); R(0, 10.4, -48); R(0, 10.4, -52);
  A.light(0, 14, -24, 0xfff0d8, 8, 34);
}

// ---------------------------------------------------------------- 3 the flying ship
// A cargo ship lifted out of the sea: a long deck with rows of containers and the bridge tower at
// the stern. Nour starts the engine on the bridge while the others hold.
export function p_ship(A, sp, rng) {
  const { len = 60, w = 14 } = sp.size, hw = w / 2;
  A.block(0, -1, -len / 2, w, 1, len + 2, 'deck', { nav: 1, col: '#5a7464' });
  for (const s of [-1, 1]) { A.box(s * (hw + 0.3), -5, -len / 2, 0.6, 10, len + 2, 'steel', { col: '#7a2a22' }); A.box(s * (hw + 0.05), 0.5, -len / 2, 0.15, 1, len, 'inv', { see: 1 }); A.deco('railing', s * hw, 0, -len / 2, { yaw: PI / 2, w: len }); }
  A.box(0, -5, 1.3, w, 10, 0.6, 'steel', { col: '#7a2a22' }); A.box(0, -5, -len - 1.3, w, 10, 0.6, 'steel', { col: '#7a2a22' });
  A.deco('hull', 0, -10, -len / 2, { len: len + 2, w });
  pit(A, -10, -30, 30, 6, -70);
  // rows of containers on the deck: cover and a second level
  for (const [x, y, z, yw] of [[-4, 0, -8, 0], [4, 0, -10, 0], [4, 2.6, -10, 0.03], [-3.8, 0, -20, 0], [-3.8, 2.6, -20, 0], [3.8, 0, -24, 0], [-4, 0, -33, 0], [4.2, 0, -36, 0], [4.2, 2.6, -36, 0], [-4, 0, -44, 0.05]]) cont(A, x, y, z, yw);
  // the bridge tower at the stern: three stepped decks, outside stairs zig-zag up the sides
  const T = 4, col = { col: '#e8e4dc' };
  A.block(0, 0, -52, 2 * T, 3, 12, 'panel', col); A.block(0, 3, -54, 2 * T, 3, 8, 'panel', col); A.block(0, 6, -56, 2 * T, 3, 4, 'panel', col);
  A.ramp(5.25, 0, -47, 2, 3, 6, PI, 'metal', { nav: 1 }); A.block(5.25, 2.8, -50, 2.5, 0.2, 4, 'metal');
  A.block(-5.25, 2.8, -47, 2.5, 0.2, 2, 'metal'); A.ramp(-5.25, 3, -51, 2, 3, 6, PI, 'metal', { nav: 1 }); A.block(-5.25, 5.8, -54, 2.5, 0.2, 4, 'metal');
  A.block(5.25, 5.8, -51, 2.5, 0.2, 2, 'metal'); A.ramp(5.25, 6, -55, 2, 3, 6, PI, 'metal', { nav: 1 }); A.block(5.25, 8.8, -57.5, 2.5, 0.2, 3, 'metal');
  for (const y of [1.5, 4.5, 7.5]) A.deco('box', 0, y, -46 - (y - 1.5) / 3 * 4 - 0.03, { w: 6, h: 1, d: 0.05, col: '#9fd0ff', mat: 'glow' });
  A.deco('box', 0, 9.6, -56, { w: 1.2, h: 1.2, d: 1.2, col: '#d8d8d8', mat: 'paintm' }); A.deco('dish', 2.5, 9, -57);
  const bz = -55;
  A.mark('story', 0, 9.2, bz - 1, { what: 'wheel' });
  A.mark('checkpoint', 0, 0, -2, { yaw: 0, id: 'h0', r: 3 }); A.mark('checkpoint', 0, 9, bz - 1, { yaw: 0, id: 'h1', r: 3 });
  A.mark('trig', 0, 0, -4, { id: 'h_in', r: 6 }); A.mark('trig', 0, 9, bz - 1, { id: 'h_bridge', r: 4.5 });
  A.mark('goal', 0, 10, bz - 1, { id: 'h_bridge' }); A.mark('goal', 0, 10, -62, { id: 'h_exit' });
  spawns(A, 'h_deck', [[0, -14], [-6, -27], [6, -30], [0, -40], [-5, -47], [5, -48]]);
  for (const [x, y, z] of [[4, 5.2, -10], [-3.8, 5.2, -20], [4.2, 5.2, -36]]) A.mark('perch', x, y, z, { tag: 'h_box' });
  spawns(A, 'h_air', [[-12, -20, 6], [12, -30, 8], [-10, -40, 7], [12, -46, 10]]);
  spawns(A, 'h_climb', [[-hw + 0.6, -16, 0], [hw - 0.6, -30, 0], [-hw + 0.6, -42, 0]]);
  // from the top of the bridge: a short gangplank to the crane boom
  A.block(0, 8.9, -60.5, 2.4, 0.2, 5, 'metal', { col: '#c8a020' });
  const R = routeHelper(A);
  for (const [x, y, z] of [[0, 0, -4], [0, 0, -16], [0, 0, -28], [0, 0, -40], [5.25, 0, -43], [5.25, 3, -50], [0, 3, -47], [-5.25, 3, -47], [-5.25, 6, -54], [0, 6, -51], [5.25, 6, -51], [5.25, 9, -57.5], [0, 9, -57], [0, 9, -62]]) R(x, y, z);
  A.light(0, 12, -20, 0xfff0d8, 10, 30); A.light(0, 14, -50, 0xfff0d8, 10, 24);
}

// ---------------------------------------------------------------- 4 the crane booms
// Two thin booms 22 m over the water, joined by two cross-beams; a lattice tower under each.
// Wasps come up from below, a sniper waits on the far boom. Halfway, the boom breaks behind you.
export function p_cranes(A, sp, rng) {
  const bw = 4, col = { col: '#d8a020' };
  A.block(-4, -0.6, -35, bw, 0.6, 32, 'steel', col);                         // boom A (low), from z -19 to -51
  A.block(-4, -0.6, -9, bw, 0.6, 20, 'steel', { ...col, grp: 'boomA0' });     // its first stretch (breaks behind you)
  A.block(5, 2.4, -32, bw, 0.6, 44, 'steel', col);                           // boom B (3 m higher), z -10 to -54
  for (const z of [-16, -36]) A.ramp(0.5, 0, z, 2.6, 3, 5, PI / 2, 'steel', { col: '#b88a1a' }); // cross-beams rising toward +x
  // see-through rails on both sides of both booms (gaps where the cross-beams join)
  const rail = (x, z0, z1, o = {}) => { A.box(x, 0.55 + (o.y || 0), (z0 + z1) / 2, 0.1, 1.1, Math.abs(z1 - z0), 'inv', { see: 1, ...o }); A.deco('railing', x, o.y || 0, (z0 + z1) / 2, { yaw: PI / 2, w: Math.abs(z1 - z0), grp: o.grp }); };
  rail(-6.05, 1, -19, { grp: 'boomA0' }); rail(-1.95, 1, -14.5, { grp: 'boomA0' }); rail(-1.95, -17.5, -19, { grp: 'boomA0' });
  rail(-6.05, -19, -51); rail(-1.95, -19, -34.5); rail(-1.95, -37.5, -51);
  rail(7.05, -10, -54, { y: 3 }); rail(2.95, -10, -14.5, { y: 3 }); rail(2.95, -17.5, -34.5, { y: 3 }); rail(2.95, -37.5, -52.5, { y: 3 });
  A.box(-4, 0.55, -51.05, bw, 1.1, 0.1, 'inv', { see: 1 }); A.box(5, 3.55, -9.95, bw, 1.1, 0.1, 'inv', { see: 1 });
  for (const [x, z, h] of [[-4, -26, 60], [5, -44, 63]]) { A.deco('lattice', x, -h, z, { h }); }
  A.deco('crane', 18, -60, -10, { yaw: -PI / 2, h: 70, boom: 30 }); A.deco('crane', -22, -60, -40, { yaw: PI / 2, h: 66, boom: 26 });
  for (const [x, y, z] of [[-4, -1, -20], [5, 2, -28], [-4, -1, -44]]) A.deco('hook', x + 1.6, y - 6, z, { L: 6 });
  pit(A, -10, -40, 40, 6, -60);
  // the cage lift down the far tower to the dry dock
  A.mark('elev', 5, 3, -55.5, { top: -30.4, w: 2.8 });
  A.mark('checkpoint', -4, 0, -1, { yaw: 0, id: 'c0', r: 2 }); A.mark('checkpoint', -4, 0, -24, { yaw: 0, id: 'c05', r: 2 }); A.mark('checkpoint', 5, 3, -30, { yaw: 0, id: 'c1', r: 2 });
  A.mark('trig', -4, 0, -4, { id: 'cr_in', r: 3 }); A.mark('trig', -4, 0, -22, { id: 'cr_mid', r: 3 }); A.mark('trig', 5, 3, -40, { id: 'cr_far', r: 3, lvl: 1 });
  A.mark('goal', 5, 4, -34, { id: 'cr_b' }); A.mark('goal', 5, 4, -55.5, { id: 'cr_lift' });
  for (const [x, y, z] of [[5, 3, -50], [-4, 0, -48]]) A.mark('perch', x, y, z, { tag: 'cr_far' });
  spawns(A, 'cr_air', [[-12, -14, -2], [12, -22, 1], [-10, -32, 2], [12, -40, 3], [0, -48, 6]]);
  spawns(A, 'cr_boom', [[-4, -34, 0], [-4, -40, 0], [5, -24, 3], [5, -46, 3]]);
  const R = routeHelper(A);
  for (const [x, y, z] of [[-4, 0, -4], [-4, 0, -14], [-4, 0, -24], [-4, 0, -36], [0.5, 1.5, -36], [5, 3, -36], [5, 3, -46], [5, 3, -55.5]]) R(x, y, z, z === -55.5 ? { lift: 1 } : {});
  A.light(0, 10, -20, 0xfff0d8, 8, 30); A.light(5, 10, -48, 0xfff0d8, 8, 24);
}

// ---------------------------------------------------------------- 5 the dry dock
// A deep basin with stepped concrete sides, keel blocks in rows, and at the far end the gate that
// holds the sea back. Over the gate, the sea itself hangs in the air in great drops.
export function p_dock(A, sp, rng) {
  const { w = 30, d = 50 } = sp.size, hw = w / 2;
  A.block(0, -1, -d / 2 + 2, w, 1, d + 4, 'concrete', { nav: 1, col: '#7a7670' });
  for (const s of [-1, 1]) {
    A.block(s * (hw + 2), 0, -d / 2 + 2, 4, 2.5, d + 4, 'concrete', { col: '#8a8680' });
    A.block(s * (hw + 6), 0, -d / 2 + 2, 4, 5, d + 4, 'concrete', { col: '#8a8680' });
    A.block(s * (hw + 10), 0, -d / 2 + 2, 4, 9, d + 4, 'concrete', { col: '#8a8680' });
    for (let z = -6; z > -d; z -= 12) { A.ramp(s * (hw + 2), 0, z, 4, 2.5, 3, s < 0 ? PI / 2 : -PI / 2, 'concrete', { col: '#8a8680' }); }
  }
  A.box(0, 4, 4.5, w + 24, 8, 1, 'concrete', { col: '#6a6660' });
  // keel blocks in two rows (cover), and a stranded tug
  for (let z = -8; z > -44; z -= 6) for (const x of [-5, 5]) A.block(x, 0, z, 1.8, 1.3, 2.4, 'concrete', { col: '#5a5650' });
  A.block(-9, 0, -30, 4, 3.4, 9, 'inv'); A.deco('tug', -9, 0, -30, { yaw: 0.12 });
  // the gate (opens in the event) and the ramp up beyond it to the scale
  A.box(0, 7, -d - 0.5, w + 24, 14, 1.4, 'steel', { col: '#4a5a6a', grp: 'gate' });
  A.ramp(0, 0, -d - 7, 6, 8, 12, PI, 'concrete', { col: '#8a8680' }); A.block(0, 7.5, -d - 15, 6, 0.5, 4, 'concrete');
  for (const s of [-1, 1]) A.box(s * 3.2, 4, -d - 7, 0.4, 8, 12, 'concrete', { col: '#6a6660' });
  for (const [x, y, z, r] of [[-10, 22, -d - 8, 6], [4, 26, -d - 14, 9], [16, 20, -d - 4, 5], [-3, 18, -d + 4, 3], [9, 30, -d - 2, 4]]) A.deco('blob', x, y, z, { r });
  A.mark('checkpoint', 0, 0, 0, { yaw: 0, id: 'dk0', r: 3 }); A.mark('checkpoint', 0, 0, -26, { yaw: 0, id: 'dk1', r: 4 });
  A.mark('trig', 0, 0, -6, { id: 'dk_in', r: 6 }); A.mark('trig', 0, 0, -38, { id: 'dk_far', r: 8 });
  A.mark('goal', 6, 1, -26, { id: 'dk_gun' }); A.mark('goal', 0, 3, -d, { id: 'dk_gate' }); A.mark('goal', 0, 8, -d - 15, { id: 'dk_exit' });
  spawns(A, 'dk_floor', [[-6, -20], [6, -24], [0, -30], [-8, -40], [8, -42]]);
  for (const s of [-1, 1]) for (const z of [-14, -30, -44]) A.mark('perch', s * (hw + 6), 5, z, { tag: 'dk_step' });
  spawns(A, 'dk_gate', [[-6, -47], [0, -47], [6, -47], [-10, -46], [10, -46]]);
  const R = routeHelper(A);
  for (const [x, y, z] of [[0, 0, -4], [0, 0, -16], [0, 0, -28], [0, 0, -40], [0, 0, -48], [0, 0, -52], [0, 4, -d - 7], [0, 8, -d - 15]]) R(x, y, z);
  A.light(0, 14, -14, 0xfff0d8, 10, 30); A.light(0, 14, -40, 0xfff0d8, 10, 30); A.light(0, 20, -d - 6, 0x80c8ff, 20, 30);
}

// ---------------------------------------------------------------- 6 the scale (boss)
// Two square pans hanging from one beam: the near pan, the far pan, a bridge between them that
// will fall. In phase 2 the pans move with the weight on them. Containers float around as islands.
export function p_scale(A, sp, rng) {
  const P = 7; // half size of a pan
  A.block(0, -0.4, -1, 4, 0.4, 8, 'metal', { col: '#c8a020' }); // the gangway from the dock ramp
  A.mark('elev', 0, 0, -12, { w: 2 * P, top: 0, lock: 1, pan: 'near' }); A.mark('elev', 0, 0, -38, { w: 2 * P, top: 0, lock: 1, pan: 'far' });
  A.block(0, -0.4, -25, 4, 0.4, 12, 'metal', { col: '#c8a020', grp: 'pbridge' });
  A.deco('beam', 0, 24, -25, { L: 34 });
  for (const z of [-12, -38]) A.deco('chains', 0, 0, z, { s: P, top: 24 });
  for (const s of [-1, 1]) A.deco('aframe', s * 10, -30, -25, { h: 55 });
  // floating containers around the pans: islands and cover
  for (const [x, y, z, yw, i] of [[-13, 2, -8, 0.4, 0], [13, 4, -16, -0.3, 1], [-14, 5, -32, 0.2, 2], [14, 2.5, -40, 0.6, 3], [0, 7, -25, PI / 2, 4], [-9, 8, -46, -0.2, 5]]) cont(A, x, y, z, yw, { grp: 'float' + i });
  pit(A, -16, -40, 40, 8, -60);
  A.mark('boss', 0, 0, -38, { yaw: 0 }); A.mark('bossLow', 0, 0.5, -38); A.mark('arena', 0, 0, -25, { r: 26 });
  A.mark('checkpoint', 0, 0, -8, { yaw: 0, id: 'sc0', r: 3 });
  A.mark('trig', 0, 0, -6, { id: 'sc_in', r: 5 });
  for (const [x, y, z] of [[-13, 4.6, -8], [13, 6.6, -16], [-14, 7.6, -32], [14, 5.1, -40], [-9, 10.6, -46]]) A.mark('spawn', x, y, z, { tag: 'sc_float' });
  for (const [x, z] of [[-5, -34], [5, -34], [-5, -42], [5, -42]]) A.mark('spawn', x, 0, z, { tag: 'sc_far' });
  const R = routeHelper(A); R(0, 0, -2); R(0, 0, -8);
  A.light(0, 20, -25, 0xfff0d8, 20, 40);
}
