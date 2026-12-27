// District 5 — the System's heart. Six hand-laid spaces (sizes and places in data/districts/d5.json).
// Same contract as market.js: local frame, entrance at local (0,0,0), progress toward -z.
// The rule here changes every 30 s among the four stolen rules (no standing / no sound / no gravity /
// every hit returns); the sky takes the colour of the rule that is on.
// Shape sequence: a bridge that curls up into a loop -> a street hanging upside down -> a long
// industrial clone factory -> a small room that stretches into a corridor -> a vertical spine around
// a giant cable -> the spherical heart.

const PI = Math.PI;
function routeHelper(A) { let k = 0; return (x, y, z, o = {}) => A.mark('route', x, y, z, { k: k++, ...o }); }
const spawns = (A, tag, pts, y = 0, o = {}) => { for (const p of pts) A.mark('spawn', p[0], p[2] ?? y, p[1], { tag, ...o }); };
const VIO = '#5a4a78', DECK = '#3a3842';

// ---------------------------------------------------------------- 1 the folded bridge
// A city bridge that no longer lies flat: past the middle it bends up — gently, then steeply — and
// beyond the last lamp it stands straight up into the sky and curls back over your head. Cars are
// parked along the upright deck. You fight up the curve; at the top a tear in the deck lets you through.
export function c_bridge(A, sp, rng) {
  const W = 14, hw = W / 2;
  A.block(0, -1, -15, W, 1, 32, 'asphalt', { nav: 1, col: DECK, grp: 'bfold' });
  const segs = [[-31, -41, 0, 1.5], [-41, -51, 1.5, 4.5], [-51, -61, 4.5, 9], [-61, -71, 9, 15]];
  for (const [z0, z1, y0, y1] of segs) {
    A.ramp(0, y0, (z0 + z1) / 2, W, y1 - y0, z0 - z1, PI, 'asphalt', { col: DECK });
    for (const s of [-1, 1]) A.box(s * (hw + 0.2), (y1 + 1.2) / 2, (z0 + z1) / 2, 0.4, y1 + 1.2, z0 - z1, 'inv');
  }
  for (const s of [-1, 1]) A.box(s * (hw + 0.2), 0.6, -15, 0.4, 1.2, 32, 'inv', { grp: 'bfold' });
  A.deco('bridgerail', 0, 0, 0, { segs, hw });
  A.block(0, 14, -76.5, W, 1, 11, 'asphalt', { col: DECK }); // the last flat stretch before the deck stands up
  for (const s of [-1, 1]) A.box(s * (hw + 0.2), 15.6, -76.5, 0.4, 1.2, 11, 'inv');
  // the upright deck with its tear (x -3..3, y 15..19)
  A.box(-5, 37.5, -82.6, 4, 45, 1.2, 'asphalt', { col: DECK }); A.box(5, 37.5, -82.6, 4, 45, 1.2, 'asphalt', { col: DECK });
  A.box(0, 39.5, -82.6, 6, 41, 1.2, 'asphalt', { col: DECK });
  A.block(0, 14, -84, 6, 1, 3, 'asphalt', { col: DECK });
  A.deco('bridgeloop', 0, 15, -82, { w: W });
  A.deco('tear', 0, 15, -82, {});
  // cover: cars across the flat deck and the top, jersey barriers on the slope
  const car = (x, y, z, yaw, col) => { A.block(x, y, z, yaw ? 4.2 : 2, 1.4, yaw ? 2 : 4.2, 'paint', { col }); A.deco('car', x, y, z, { yaw: yaw ? PI / 2 : 0, col }); };
  car(-4, 0, -9, 0, '#8a2a2a'); car(3.5, 0, -14, 1, '#2a4a7a'); car(-2.5, 0, -22, 1, '#c8c0a8'); car(4.5, 0, -27, 0, '#2a2a2e');
  car(-4.5, 15, -74, 0, '#6a7a3a'); car(3, 15, -78, 1, '#c86a1a');
  for (const [x, z, y] of [[-3.5, -45, 0], [3.5, -56, 3.5], [-2.5, -65, 8]]) A.block(x, y, z, 3, 3.2, 0.7, 'concrete', { col: '#8a8a90' });
  for (const z of [-6, -20, -34, -48, -62]) for (const s of [-1, 1]) A.deco('pole', s * (hw - 0.3), 0, z, { yaw: s > 0 ? PI : 0 });
  for (let i = 0; i < 4; i++) A.light(0, 6 + i * 4, -8 - i * 18, 0xd8c0ff, 6, 26);
  // marks
  for (const [x, z] of [[0, -2], [1.5, -1.5], [-1.5, -1.5], [0, -0.5]]) A.mark('player', x, 0, z, { yaw: 0 });
  A.mark('checkpoint', 0, 0, -2, { yaw: 0, id: 'b0', r: 3 }); A.mark('checkpoint', 0, 0, -30, { yaw: 0, id: 'b1', r: 3 }); A.mark('checkpoint', 0, 15, -73, { yaw: 0, id: 'b2', r: 3 });
  A.mark('trig', 0, 0, -4, { id: 'b_in', r: 4 }); A.mark('trig', 0, 0, -30, { id: 'b_ramp', r: 5 }); A.mark('trig', 0, 15, -73, { id: 'b_land', r: 5, lvl: 1 });
  A.mark('goal', 0, 15, -76, { id: 'b_top' }); A.mark('goal', 0, 16, -83, { id: 'b_exit' });
  spawns(A, 'b_deck', [[-4, -24], [4, -28], [0, -30], [-5, -18]]);
  for (const [x, z, y] of [[-3, -46, 2.2], [3, -48, 3], [-3, -58, 7.3], [3, -60, 8.4], [0, -66, 11.5]]) A.mark('spawn', x, y, z, { tag: 'b_ramp' });
  spawns(A, 'b_land', [[-4, -79], [4, -80], [0, -81]], 15);
  spawns(A, 'b_air', [[-6, -20], [6, -40], [0, -58], [-5, -70]], 9);
  const R = routeHelper(A);
  R(0, 0, -2); R(0, 0, -14); R(0, 0, -30); R(0, 1.5, -41); R(0, 4.5, -51); R(0, 9, -61); R(0, 15, -71); R(0, 15, -78); R(0, 15, -84);
}

// ---------------------------------------------------------------- 2 the upside-down street
// A street of the market hangs upside down in the sky. You walk on its underside — pipes, the bottoms
// of drains, the basements of its buildings poking up — and its buildings hang below you, their neon
// signs reading the wrong way up. The rain falls upward. Ahead, the market's clock tower hangs from
// the sky, its red eye looking down. Twice the gravity lets go.
export function c_street(A, sp, rng) {
  const L = 84, hw = 6;
  A.block(0, -1, -L / 2 + 0.5, 12, 1, L + 1, 'concrete', { nav: 1, col: '#4a4652' });
  for (const s of [-1, 1]) A.box(s * (hw + 0.2), 2, -L / 2, 0.4, 4, L, 'inv');
  A.deco('underside', 0, 0, -L / 2, { len: L, w: 12 });
  for (let z = -6; z > -L; z -= 12) for (const s of [-1, 1]) { const w = rng.range(6, 9); A.deco('hangbldg', s * (hw + 2.6 + w / 2 + rng.range(0, 1.5)), -2.2 - rng.range(0, 1.5), z - rng.range(0, 4), { h: rng.range(14, 26), w, i: Math.round(rng.range(0, 9)), side: s }); }
  // cover: basements poking up through the road, upside-down stalls (legs in the air), overturned carts
  const base = (x, z, w, d) => { A.block(x, 0, z, w, 1.7, d, 'concrete', { col: '#6a6670' }); A.deco('rebar', x, 1.7, z, { w, d }); };
  base(-3.5, -12, 3, 2.4); base(3.5, -20, 2.6, 3); base(-2.5, -31, 3.2, 2.2); base(3, -42, 3, 2.6); base(-3.5, -52, 2.6, 3); base(2.5, -63, 3.4, 2.4); base(-3, -73, 3, 2.6);
  for (const [x, z] of [[2.5, -9], [-2, -25], [1.5, -36], [-1.5, -47], [3.5, -57], [-1, -68], [2, -77]]) { A.block(x, 0, z, 2.2, 1.1, 1.3, 'wood', { col: '#7a5a3a' }); A.deco('stallflip', x, 0, z, { i: (x * 7 + z) | 0 }); }
  A.deco('eyeflip', 0, 26, -110, {});
  for (let z = -10; z > -L; z -= 16) A.light(0, 4, z, 0xff5a9a, 5, 20);
  A.light(0, 18, -96, 0xff2a1a, 10, 50);
  A.mark('pit', 0, -10, 0, { y: -10, x0: -40, x1: 40, z0: 6, z1: -L - 6 });
  A.mark('checkpoint', 0, 0, -3, { yaw: 0, id: 's0', r: 3 }); A.mark('checkpoint', 0, 0, -38, { yaw: 0, id: 's1', r: 3 }); A.mark('checkpoint', 0, 0, -64, { yaw: 0, id: 's2', r: 3 });
  A.mark('trig', 0, 0, -3, { id: 's_in', r: 4 }); A.mark('trig', 0, 0, -36, { id: 's_mid', r: 6 }); A.mark('trig', 0, 0, -62, { id: 's_late', r: 6 });
  A.mark('goal', 0, 1, -80, { id: 's_eye' }); A.mark('goal', 0, 1, -L, { id: 's_exit' });
  spawns(A, 's_near', [[-3, -16], [3, -22], [0, -27], [-4, -29]]);
  spawns(A, 's_mid', [[-3, -46], [3, -50], [0, -55], [4, -44]]);
  spawns(A, 's_far', [[-3, -70], [3, -74], [0, -79], [-4, -82]]);
  spawns(A, 's_air', [[-4, -30], [4, -55], [0, -75]], 6);
  const R = routeHelper(A);
  for (const z of [-2, -14, -26, -38, -50, -60, -72, -84]) R(0, 0, z);
}

// ---------------------------------------------------------------- 3 the clone factory
// Long and straight: white tiles, red lines painted where faces will be. Two belts run the length of
// the hall and carry you (and the clones) forward. Over your head, thousands of unfinished clones hang
// on hooks. Four glass vats feed the lines: break them. At the end the floor itself rises.
export function c_factory(A, sp, rng) {
  const W = 24, hw = 12, H = 12, Lz = -100;
  A.block(0, -1, Lz / 2 + 0.5, W, 1, -Lz + 1, 'sterile', { nav: 1, col: '#e4e6ea' });
  for (const s of [-1, 1]) A.box(s * (hw + 0.3), H / 2, Lz / 2, 0.6, H, -Lz, 'sterile', { col: '#dfe2e6' });
  A.box(0, H / 2, Lz - 0.3, W, H, 0.6, 'sterile', { col: '#dfe2e6' });
  A.box(-7.5, H / 2, 1.3, 9, H, 0.6, 'sterile', { col: '#dfe2e6' }); A.box(7.5, H / 2, 1.3, 9, H, 0.6, 'sterile', { col: '#dfe2e6' }); A.box(0, 8, 1.3, 6, 8, 0.6, 'sterile', { col: '#dfe2e6' });
  A.box(0, H + 0.3, -45.5, W, 0.6, 93, 'sterile', { col: '#f0f2f4' });
  for (const s of [-1, 1]) A.box(s * 8, H + 0.3, -96, 8, 0.6, 8, 'sterile', { col: '#f0f2f4' });
  // the belts (they carry whatever stands on them toward -z)
  for (const s of [-1, 1]) {
    A.block(s * 6, 0, -45, 3.6, 0.3, 78, 'metal', { col: '#2a2a30' });
    A.mark('belt', s * 6, 0.3, -45, { x0: s * 6 - 1.8, x1: s * 6 + 1.8, z0: -6, z1: -84, v: [0, -3.2] });
    A.deco('belt', s * 6, 0, -45, { len: 78 });
  }
  A.deco('redlines', 0, 0.02, -45, { len: 84 });
  // machines between the belts and the walls (cover), presses over the belts
  for (const z of [-12, -30, -48, -66, -80]) for (const s of [-1, 1]) { A.block(s * 9.6, 0, z, 3, 3.2, 4, 'metal', { col: '#c8ccd2' }); A.deco('machine', s * 9.6, 0, z, { side: s }); }
  for (const z of [-18, -40, -62]) for (const s of [-1, 1]) A.deco('press', s * 6, 0, z, {});
  for (const [x, z] of [[-2, -20], [2, -34], [-2, -52], [2, -70]]) A.block(x, 0, z, 1.4, 1.2, 1.4, 'crate', { col: '#e8e8e8' });
  A.deco('clonehooks', 0, H - 0.4, -45, { len: 86, rows: [-9, -3, 3, 9] });
  // the four vats (shoot them)
  [[-10, -22], [10, -22], [-10, -58], [10, -58]].forEach(([x, z], i) => {
    A.box(x, 2.4, z, 3, 4.8, 3, 'inv', { shootOnly: 1, shoot: 'vat' + i, grp: 'vat' + i });
    A.deco('cvat', x, 0, z, { grp: 'vat' + i });
    A.mark('vat', x, 0, z, { id: 'vat' + i });
  });
  A.deco('halfclone', 9, 0, -88, { yaw: -PI / 2 }); A.block(9.5, 0, -88, 2.4, 3, 2.4, 'glasswall', { see: 1, col: '#c8e8ff' });
  // the end bay: its floor is a lift that rises through the ceiling
  A.mark('elev', 0, 0, -96, { top: 13, w: 8, lock: 1, plat: 1 });
  A.deco('liftframe', 0, 0, -96, { w: 8, h: 13 });
  for (let z = -8; z > -96; z -= 14) A.light(0, H - 1, z, 0xf4f6ff, 7, 22);
  A.light(0, 3, -88, 0xff3040, 4, 12);
  A.mark('checkpoint', 0, 0, -3, { yaw: 0, id: 'k0', r: 3 }); A.mark('checkpoint', 0, 0, -45, { yaw: 0, id: 'k1', r: 3 }); A.mark('checkpoint', 0, 0, -88, { yaw: 0, id: 'k2', r: 3 });
  A.mark('trig', 0, 0, -4, { id: 'k_in', r: 4 }); A.mark('trig', 0, 0, -86, { id: 'k_end', r: 6 }); A.mark('trig', 0, 13, -96, { id: 'k_top', r: 4, lvl: 1 });
  A.mark('goal', 0, 1, -96, { id: 'k_lift' });
  spawns(A, 'k_line', [[-6, -84], [6, -84], [-6, -80], [6, -80]], 0.3);
  spawns(A, 'k_side', [[-9.6, -36], [9.6, -42], [-9.6, -70], [9.6, -74]]);
  spawns(A, 'k_near', [[-3, -26], [3, -30], [0, -38], [-4, -44]]);
  spawns(A, 'k_back', [[-3, -78], [3, -82], [0, -90], [-5, -92]]);
  const R = routeHelper(A);
  R(0, 0, -2); R(0, 0, -14); R(0, 0, -26); R(0, 0, -40); R(0, 0, -55); R(0, 0, -70); R(0, 0, -84); R(0, 0, -96, { lift: 1 }); R(0, 13, -102);
}

// ---------------------------------------------------------------- 4 the room
// The lift opens on a small warm room: the old sofa, the television, a rug — the friends' room from
// before. A photo of the five on the cabinet; Adam's face in it glows. Then the walls fly away into the
// violet sky and the room stretches into a long corridor of doors.
export function c_room(A, sp, rng) {
  // shaft walls around the arriving lift (x -4..4, z +4..-4); the anteroom; the room; the corridor
  for (const s of [-1, 1]) A.box(s * 4.3, 1.8, -2, 0.6, 3.6, 12, 'plaster', { col: '#c8b890' });
  A.box(0, 1.8, 4.3, 8, 3.6, 0.6, 'plaster', { col: '#c8b890' });
  A.block(0, -0.6, -6, 8, 0.6, 4, 'wood', { col: '#7a5a3a' });
  A.box(0, 3.9, -2, 9.2, 0.6, 12.6, 'plaster', { col: '#d8ccb0' });
  A.box(-2.75, 1.8, -8.2, 3.5, 3.6, 0.4, 'plaster', { col: '#c8b890' }); A.box(2.75, 1.8, -8.2, 3.5, 3.6, 0.4, 'plaster', { col: '#c8b890' });
  // the room (9 x 9), its walls and ceiling fly
  A.block(0, -0.6, -12.7, 9.6, 0.6, 9.4, 'wood', { col: '#8a6a44' });
  for (const s of [-1, 1]) A.box(s * 4.95, 1.8, -12.7, 0.3, 3.6, 9.4, 'plaster', { col: '#e0c890', grp: 'roomwalls' });
  A.box(0, 1.8, -17.55, 9.6, 3.6, 0.3, 'plaster', { col: '#e0c890', grp: 'roomwalls' });
  A.box(0, 3.75, -12.7, 9.6, 0.3, 9.4, 'plaster', { col: '#f0e4c8', grp: 'roomwalls' });
  for (const s of [-1, 1]) A.box(s * 4.95, 2, -12.7, 0.2, 4, 9.4, 'inv');
  A.deco('roomset', 0, 0, -12.7, {});
  A.block(-3.2, 0, -14.5, 2.6, 0.85, 1, 'fabric', { col: '#7a3a2a' }); // the sofa
  A.block(3.6, 0, -12, 0.9, 0.9, 1.8, 'wood', { col: '#5a3a22' }); A.deco('oldtv', 3.6, 0.9, -12, { yaw: -PI / 2 });
  A.block(-3.8, 0, -9.6, 1.4, 1, 0.6, 'wood', { col: '#5a3a22' }); A.deco('photo5', -3.8, 1, -9.6, { yaw: PI * 0.75 });
  A.light(0, 3, -12.7, 0xffc070, 6, 12, { grp: 'roomwarm' });
  // the corridor of doors
  A.block(0, -0.6, -40, 4.6, 0.6, 44, 'tile', { col: '#b8c0c8' });
  for (const s of [-1, 1]) A.box(s * 2.45, 1.8, -40, 0.3, 3.6, 44, 'plaster', { col: '#c8ccd4' });
  A.box(0, 3.75, -40, 4.6, 0.3, 44, 'plaster', { col: '#d8dce4' });
  for (let z = -21; z > -60; z -= 5) for (const s of [-1, 1]) A.deco('doorway', s * 2.3, 0, z, { yaw: s * PI / 2, i: (z * s) & 7 });
  A.deco('doorway', 0, 0, -62.2, { end: 1 });
  for (let z = -22; z > -60; z -= 9) A.light(0, 3.2, z, 0xc8d8ff, 3, 10);
  A.mark('checkpoint', 0, 0, -6, { yaw: 0, id: 'r0', r: 3 }); A.mark('checkpoint', 0, 0, -30, { yaw: 0, id: 'r1', r: 3 });
  A.mark('trig', 0, 0, -10, { id: 'r_in', r: 3 }); A.mark('trig', -3, 0, -10.5, { id: 'r_photo', r: 2.2 }); A.mark('trig', 0, 0, -24, { id: 'r_hall', r: 3 });
  A.mark('goal', -3.8, 1.2, -9.6, { id: 'r_pic' }); A.mark('goal', 0, 1, -62, { id: 'r_exit' });
  for (let z = -26; z > -60; z -= 5) for (const s of [-1, 1]) A.mark('spawn', s * 1.6, 0, z, { tag: z > -42 ? 'r_doors' : 'r_doors2' });
  const R = routeHelper(A);
  R(0, 0, -3); R(0, 0, -7); R(-2.6, 0, -10.6); R(0, 0, -15); R(0, 0, -22); R(0, 0, -34); R(0, 0, -46); R(0, 0, -58); R(0, 0, -63);
}

// ---------------------------------------------------------------- 5 the spine
// A vertical shaft, 32 m across, around one cable as thick as a house. Floating slabs spiral up the
// cable in two and a half turns; each turn obeys one rule (no standing / no gravity / no sound / every
// hit returns). The heart's light shines from above. At the top the slabs below come apart and float.
export const SPINE = { c: -20, r: 9, n: 30, step: PI / 6, rise: 1 };
export function c_spine(A, sp, rng) {
  const { c, r, n, step, rise } = SPINE;
  const P = (i) => [Math.sin(i * step) * r, i * rise, c + Math.cos(i * step) * r];
  A.block(0, -0.6, -4.5, 3.4, 0.6, 11, 'steel', { col: '#8a7aa8' }); // the way in, across the gap
  for (const s of [-1, 1]) A.box(s * 1.8, 1.5, -4.5, 0.2, 3, 11, 'inv');
  A.box(0, 20, c, 6, 120, 6, 'inv'); A.deco('cable', 0, -40, c, { h: 130 });
  A.deco('shaft', 0, -30, c, { r: 16, h: 90 });
  const tier = (i) => Math.min(3, i >> 3), TC = ['#c8503a', '#3a8ac8', '#c8a03a', '#a8c8d8'];
  for (let i = 0; i <= n; i++) {
    const p = P(i), g = 'spT' + tier(i);
    A.block(p[0], p[1] - 0.5, p[2], 3.4, 0.5, 3.4, 'steel', { col: '#6a5a88', yaw: i * step, grp: i < 24 ? g : undefined });
    A.deco('slab', p[0], p[1], p[2], { yaw: i * step, col: TC[tier(i)], grp: i < 24 ? g : undefined });
    if (i < n) {
      const q = P(i + 1), dx = q[0] - p[0], dz = q[2] - p[2], len = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz), mx = (p[0] + q[0]) / 2, mz = (p[2] + q[2]) / 2, nx = dz / len, nz = -dx / len;
      A.ramp(mx, p[1], mz, 3, rise, len, yaw, 'glass', { col: TC[tier(i)], grp: i < 24 ? g : undefined });
      // invisible walls on both edges (a low rail of light shows the edge): no falling off while you fight
      for (const s of [-1, 1]) A.box(mx + nx * s * 1.75, p[1] + 1.6, mz + nz * s * 1.75, 0.2, 4.2, len + 0.6, 'inv', { yaw, grp: i < 24 ? g : undefined });
    }
  }
  // perches floating out in the shaft
  const isl = [[2.2, 6], [4.4, 14], [0.9, 22], [3.6, 28]];
  for (const [a, y] of isl) { const x = Math.sin(a) * 13.5, z = c + Math.cos(a) * 13.5; A.block(x, y - 0.5, z, 3, 0.5, 3, 'steel', { col: '#6a5a88' }); A.deco('slab', x, y, z, { col: '#8a7aa8' }); A.mark('spawn', x, y, z, { tag: 'sp_isl', perch: 1 }); }
  // the way out at the top, through the shaft wall
  A.block(0, 29.4, -33.5, 3.4, 0.6, 9, 'steel', { col: '#8a7aa8' }); for (const s of [-1, 1]) A.box(s * 1.8, 31.5, -33.5, 0.2, 3, 9, 'inv');
  A.deco('portal', 0, 30, -38, {});
  A.light(0, 60, c, 0xd8b8ff, 30, 90); A.light(0, 10, c, 0x8a6aff, 10, 30);
  A.mark('pit', 0, -12, 0, { y: -12, x0: -30, x1: 30, z0: 6, z1: -46 });
  A.mark('checkpoint', 0, 0, -3, { yaw: 0, id: 'sp0', r: 3 });
  for (const [k, i] of [[1, 8], [2, 16], [3, 24]]) { const p = P(i); A.mark('checkpoint', p[0], p[1], p[2], { yaw: 0, id: 'sp' + k, r: 2.4 }); }
  A.mark('checkpoint', 0, 30, -32, { yaw: PI, id: 'sp4', r: 3 });
  for (const [k, i] of [[1, 0], [2, 8], [3, 16], [4, 24]]) { const p = P(i); A.mark('trig', p[0], p[1], p[2], { id: 'sp_t' + k, r: 2.6, lvl: 1 }); }
  A.mark('trig', 0, 30, -31, { id: 'sp_top', r: 3, lvl: 1 });
  A.mark('goal', 0, 31, -38, { id: 'sp_exit' }); A.mark('goal', 0, 1, -11, { id: 'sp_up' });
  for (const [t, is] of [[1, [4, 6]], [2, [12, 14]], [3, [20, 22]], [4, [27, 29]]]) for (const i of is) { const p = P(i); A.mark('spawn', p[0], p[1], p[2], { tag: 'sp_t' + t }); }
  for (const [a, y] of [[1, 5], [3, 12], [5, 19], [2, 26]]) A.mark('spawn', Math.sin(a) * 11, y + 3, c + Math.cos(a) * 11, { tag: 'sp_air' });
  const R = routeHelper(A);
  R(0, 0, -2); R(0, 0, -8);
  for (let i = 0; i <= n; i++) { const p = P(i); R(p[0], p[1], p[2], { stair: 1 }); }
  R(0, 30, -33); R(0, 30, -38);
}

// ---------------------------------------------------------------- 6 the heart
// A sphere 48 m across, its inside a sky of circuits that takes the colour of the rule. A round floor
// crosses it; at its edge four corners of the four districts stand as cover (a market stall, an opera
// column, a container, a mirror). The System hangs in the middle: the heart.
export function c_heart(A, sp, rng) {
  const c = -28, R0 = 18;
  A.block(0, -0.6, -4.5, 4, 0.6, 10, 'steel', { col: '#8a7aa8' }); for (const s of [-1, 1]) A.box(s * 2.1, 1.5, -4.5, 0.2, 3, 10, 'inv');
  // a rim round the floor (open toward the way in): nobody falls out of the fight
  for (let k = 1; k < 24; k++) { const a = (k + 0.5) / 24 * PI * 2; if (k === 23) continue; A.box(Math.sin(a) * (R0 + 0.3), 1.2, c + Math.cos(a) * (R0 + 0.3), 4.8, 2.4, 0.3, 'inv', { yaw: a }); }
  A.deco('heartrim', 0, 0, c, { r: R0 + 0.3 });
  for (let k = 0; k < 4; k++) A.block(0, -1, c, 2 * R0, 1, 2 * R0 * 0.414, 'panel', { nav: 1, col: '#2a2236', yaw: k * PI / 4 });
  A.deco('sphere', 0, 4, c, { r: 24 });
  A.deco('heartfloor', 0, 0, c, { r: R0 });
  const corner = (a, kind) => { const x = Math.sin(a) * 12, z = c + Math.cos(a) * 12; return [x, z, kind]; };
  for (const [x, z, kind] of [corner(PI / 4, 'stall'), corner(3 * PI / 4, 'column'), corner(5 * PI / 4, 'container'), corner(7 * PI / 4, 'mirror')]) {
    if (kind === 'stall') { A.block(x, 0, z, 3, 1.2, 1.6, 'wood', { col: '#8a5a2a' }); A.deco('kiosk', x, 0, z, { yaw: Math.atan2(x, z - c) }); }
    if (kind === 'column') { A.block(x, 0, z, 1.6, 6, 1.6, 'marble', { col: '#e8e0d0' }); A.deco('column', x, 0, z, { h: 6 }); }
    if (kind === 'container') A.block(x, 0, z, 2.4, 2.6, 6, 'container', { col: '#c86a2a', yaw: Math.atan2(x, z - c) + PI / 2 });
    if (kind === 'mirror') { A.block(x, 0, z, 3.6, 3.2, 0.3, 'mirror', { col: '#b4c4d0', yaw: Math.atan2(x, z - c) }); A.deco('mirrorframe', x, 0, z, { w: 3.6, h: 3.2, yaw: Math.atan2(x, z - c) }); }
  }
  for (const [x, z] of [[-6, c + 9], [6, c + 9], [-9, c - 4], [9, c - 4]]) A.block(x, 0, z, 1.4, 1.1, 1.4, 'steel', { col: '#4a3a62' });
  // the engine under the back of the floor: it rises when the heart opens
  A.box(0, 3, c - 14, 2.4, 6, 2.4, 'inv', { off: 1, grp: 'engine', see: 1 }); A.deco('engine', 0, 0, c - 14, { grp: 'engine', off: 1 });
  A.mark('engine', 0, 0, c - 14, {}); A.mark('adam', 0, 0, c, {});
  A.mark('pit', 0, -8, 0, { y: -8, x0: -40, x1: 40, z0: 8, z1: -60 });
  A.mark('boss', 0, 7, c, { yaw: 0 }); A.mark('bossLow', 0, 7, c); A.mark('arena', 0, 0, c, { r: R0 - 1 });
  A.mark('checkpoint', 0, 0, -6, { yaw: 0, id: 'h0', r: 3 });
  A.mark('trig', 0, 0, -8, { id: 'h_in', r: 4 });
  spawns(A, 'h_rim', [[-13, c + 6], [13, c + 6], [-14, c - 6], [14, c - 6], [0, c - 15], [0, c + 14]]);
  const R = routeHelper(A); R(0, 0, -1); R(0, 0, -8);
  A.light(0, 12, c, 0xe8d8ff, 22, 50); A.light(0, 2, c - 14, 0xff3a3a, 5, 12);
}
