// District 2 — the Opera and the Metro. Six hand-laid spaces (sizes and places in data/districts/d2.json).
// Same contract as market.js: local frame, entrance at local (0,0,0), progress toward -z.
// The rule here is "no sound": loud shots fill the bell meter; when it rings a wave comes.
// Shape sequence (no two alike in a row): symmetric grand hall -> narrow vertical shaft ->
// raked auditorium -> long two-lane platform hall -> branching tubes -> giant cylinder.

const PI = Math.PI;
const CREAM = '#e8dcc4', GOLDC = '#d8b060', DARK = '#2a2420';
function along(A, ax, az, bx, bz, y, w, h, mat, o = {}) {
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
  return A.box((ax + bx) / 2, y + h / 2, (az + bz) / 2, w, h, L, mat, { yaw: Math.atan2(dx, dz), ...o });
}
function routeHelper(A) { let k = 0; return (x, y, z, o = {}) => A.mark('route', x, y, z, { k: k++, ...o }); }
const spawns = (A, tag, pts, y = 0, o = {}) => { for (const p of pts) A.mark('spawn', p[0], p[2] ?? y, p[1], { tag, ...o }); };

// ---------------------------------------------------------------- 1 the opera lobby
// A symmetric gilded hall: two staircases to a U-shaped balcony, a crystal chandelier over the
// middle. Clones stand guard, unaware: kick them, stake them, or drop the chandelier on them.
export function o_lobby(A, sp, rng) {
  const { w = 36, d = 42, h = 16 } = sp.size, hw = w / 2;
  A.block(0, -1, -d / 2, w + 1, 1, d + 6, 'marble', { nav: 1, col: '#efe4cc' });
  A.box(-hw - 0.5, h / 2, -d / 2, 1, h, d + 6, 'marble', { col: '#c9b89c' }); A.box(hw + 0.5, h / 2, -d / 2, 1, h, d + 6, 'marble', { col: '#c9b89c' });
  A.box(0, h / 2, 3.5, w + 2, h, 1, 'marble', { col: '#c9b89c' });
  A.box(-(hw + 3.5) / 2, h / 2, -d - 0.5, hw - 1.5, h, 1, 'marble', { col: '#c9b89c' }); A.box((hw + 3.5) / 2, h / 2, -d - 0.5, hw - 1.5, h, 1, 'marble', { col: '#c9b89c' });
  A.box(0, (h + 5) / 2, -d - 0.5, 5, h - 5, 1, 'marble', { col: '#c9b89c' });
  A.box(0, 2.5, -d - 0.6, 5, 5, 0.4, 'wood', { grp: 'l_door', col: '#5a2a1a' }); // the inner doors, shut until the hall is quiet
  A.box(0, h + 0.5, -d / 2, w + 2, 1, d + 6, 'marble', { col: '#4a3a2c' });
  // the U balcony at 5.5 m
  const by = 5.5;
  A.block(-hw + 2.5, by - 0.5, -d / 2 - 3, 5, 0.5, d - 6, 'marble', { col: CREAM }); A.block(hw - 2.5, by - 0.5, -d / 2 - 3, 5, 0.5, d - 6, 'marble', { col: CREAM });
  A.block(0, by - 0.5, -d + 2.5, w - 10, 0.5, 5, 'marble', { col: CREAM });
  for (const s of [-1, 1]) { A.box(s * (hw - 5.1), by + 0.5, -17, 0.25, 1, 18, 'inv'); A.box(s * (hw - 5.1), by + 0.5, -33.2, 0.25, 1, 8, 'inv'); }
  A.box(0, by + 0.5, -d + 5.1, w - 10, 1, 0.25, 'inv');
  for (const s of [-1, 1]) {
    A.deco('goldrail', s * (hw - 5.1), by, -17, { yaw: PI / 2, w: 18 }); A.deco('goldrail', s * (hw - 5.1), by, -33.2, { yaw: PI / 2, w: 8 });
    // a grand staircase each side: up toward -z, a landing turns onto the balcony
    A.ramp(s * 8, 0, -19, 3.2, by, 14, PI, 'marble', { col: CREAM, nav: 1 });
    A.block(s * 9.9, by - 0.5, -27.6, 6.2, 0.5, 3.2, 'marble', { col: CREAM });
    A.deco('goldrail', s * 6.3, by / 2 - 0.05, -19, { yaw: PI / 2, w: 15, h: 1, roll: Math.atan2(by, 14) });
    A.box(s * 6.3, by / 2 + 0.5, -19, 0.2, by + 1, 14, 'inv', { see: 1 });
    for (let i = 0; i < 6; i++) { const z = -6 - i * 6; A.deco('column', s * (hw - 5.4), by, z, { h: h - by, r: 0.42 }); A.deco('column', s * (hw - 0.9), 0, z, { h: by, r: 0.5 }); A.block(s * (hw - 0.9), 0, z, 1, by - 0.5, 1, 'inv'); }
    // tall moonlit windows high on the side walls
    for (let i = 0; i < 4; i++) { A.deco('box', s * (hw - 0.02), 11, -9 - i * 9, { w: 0.06, h: 4.5, d: 2.2, col: '#7f98d8', mat: 'glow' }); A.deco('box', s * (hw - 0.06), 11, -9 - i * 9, { w: 0.08, h: 4.7, d: 0.12, col: '#2a2016', mat: 'paint' }); }
  }
  A.deco('goldrail', 0, by, -d + 5.1, { w: w - 10 });
  // the chandelier on a chain: shoot the chain and it drops on whoever stands under it
  A.deco('chandelier', 0, 9, -21, { grp: 'chand', r: 3.6, chain: h - 10.4 });
  A.box(0, 13.6, -21, 0.7, 3, 0.7, 'inv', { shootOnly: 1, shoot: 'chandfall', grp: 'chandchain' });
  for (const [x, z, w2] of [[-2, -19, 3], [2.2, -22.5, 2.6], [0, -21, 2]]) A.block(x, 0, z, w2, 1.1, 2.2, 'rubble', { grp: 'chandrub', off: 1, yaw: rng.range(-0.6, 0.6) });
  // the cloakroom: coats on their hooks, tickets still on them. The last programme on the floor.
  A.block(-hw + 1.6, 0, -12, 2.2, 1.1, 8, 'wood', { col: '#5a3a22' }); A.deco('coats', -hw + 0.7, 0, -12, { yaw: PI / 2, w: 7.5 });
  A.mark('story', -hw + 1.6, 1.2, -12, { what: 'coats' });
  A.deco('sheets', 3, 0.02, -8, { n: 5 }); A.mark('story', 3, 0.1, -8, { what: 'programmes' });
  // cover: velvet benches and a ticket booth
  for (const [x, z] of [[-4, -10], [4, -10], [-4, -31], [4, -31]]) A.block(x, 0, z, 3, 0.8, 1, 'velvet', { col: '#7a1420' });
  A.block(0, 0, -34, 4, 2.2, 2, 'wood', { col: '#4a2a18' }); A.deco('kiosk', 0, 0, -34, { yaw: 0 });
  A.mark('player', 0, 0, 1.5, { yaw: 0 }); A.mark('player', 1.3, 0, 2.5, { yaw: 0 }); A.mark('player', -1.3, 0, 2.5, { yaw: 0 }); A.mark('player', 0, 0, 3, { yaw: 0 });
  A.mark('checkpoint', 0, 0, 1.5, { yaw: 0, id: 'l0', r: 3 }); A.mark('checkpoint', 0, 0, -26, { yaw: 0, id: 'l1', r: 3 });
  A.mark('goal', -5, 1, -7, { id: 'l_stake' }); A.mark('goal', 0, 9, -21, { id: 'l_chand' }); A.mark('goal', 0, 1, -d - 2, { id: 'l_exit' });
  A.mark('trig', 0, 0, -12, { id: 'l_mid', r: 5 }); A.mark('trig', 0, 0, -30, { id: 'l_far', r: 6 });
  spawns(A, 'l_floor', [[-6, -15], [6, -14], [-9, -24], [9, -26], [0, -28]]);
  spawns(A, 'l_under', [[-1.2, -20.5], [1.4, -21.5], [0, -22.6], [0.3, -19.4]]);
  for (const [x, z] of [[-hw + 2.5, -16], [hw - 2.5, -22], [-6, -d + 2.5], [6, -d + 2.5]]) A.mark('perch', x, by, z, { tag: 'l_bal' });
  spawns(A, 'l_door', [[-2, -d + 0.8], [2, -d + 0.8], [-hw + 2, -d + 2], [hw - 2, -d + 2]]);
  const R = routeHelper(A);
  for (const [x, z] of [[0, -6], [-4.5, -12], [-4.5, -17], [0, -26], [0, -36], [0, -d - 0.5], [0, -d - 3.5]]) R(x, 0, z);
  A.light(0, 7.5, -21, 0xffd9a0, 60, 26); A.light(0, 4, -40, 0xffb070, 14, 12);
  for (const s of [-1, 1]) { A.light(s * (hw - 1), 4, -10, 0xffc080, 12, 11); A.light(s * (hw - 1), 4, -30, 0xffc080, 12, 11); A.light(s * (hw - 3), 9, -24, 0x9fb8ff, 10, 14); }
}

// ---------------------------------------------------------------- 2 backstage: the fly tower
// A narrow vertical shaft. Stairs spiral up the walls past hanging sandbags (shoot the rope: it
// falls on the clone below); the counterweight lift is the fast way up. From the fly gallery you
// cut the backdrop: it falls and opens the stage, and a line runs from the gallery down to it.
export function o_back(A, sp, rng) {
  const { w = 14, d = 14, h = 26 } = sp.size, hw = w / 2;
  A.block(0, -1, -d / 2 - 0.5, w + 1, 1, d + 3, 'wood', { nav: 1, col: '#6a5a4a' });
  A.box(-hw - 0.5, h / 2, -d / 2, 1, h, d + 2, 'brick'); A.box(hw + 0.5, h / 2, -d / 2, 1, h, d + 2, 'brick');
  A.box(-(hw + 2) / 2 - 0.5, h / 2, 0.5, hw - 2, h, 1, 'brick'); A.box((hw + 2) / 2 + 0.5, h / 2, 0.5, hw - 2, h, 1, 'brick'); A.box(0, (h + 5) / 2, 0.5, 6, h - 5, 1, 'brick');
  A.box(0, h + 0.5, -d / 2, w + 2, 1, d + 2, 'roofwood');
  // back wall: solid above the proscenium; the backdrop fills the opening until it is cut
  A.box(0, (h + 16) / 2, -d - 0.5, w + 2, h - 16, 1, 'brick');
  A.box(-hw + 0.5, 8, -d - 0.5, 1, 16, 1, 'brick'); A.box(hw - 0.5, 8, -d - 0.5, 1, 16, 1, 'brick');
  A.box(0, 7.5, -d - 0.3, w - 2, 15, 0.5, 'inv', { grp: 'drop' }); A.deco('backdrop', 0, 0, -d - 0.05, { grp: 'drop', w: w - 2, h: 15 });
  A.block(0, 0, -d + 1.6, 5, 0.4, 0.6, 'wood'); A.block(0, 0, -d + 1.0, 5, 0.8, 0.6, 'wood'); // steps up to the stage level
  // the spiral of stairs and landings up the walls
  A.ramp(-hw + 1.25, 0, -5.5, 2.5, 4, 9, PI, 'wood', { nav: 1 });
  A.block(-hw + 2.5, 3.5, -d + 2, 5, 0.5, 4, 'metal');
  A.ramp(2, 4, -d + 1.25, 2.5, 4, 8, PI / 2, 'wood', { nav: 1 });
  A.block(hw - 1.25, 7.5, -d + 2.5, 2.5, 0.5, 5, 'metal');
  A.ramp(hw - 1.25, 8, -4.75, 2.5, 4, 8.5, 0, 'wood', { nav: 1 });
  A.block(hw - 3.25, 11.5, -1.5, 6.5, 0.5, 3, 'metal');
  A.ramp(-3, 12, -1.25, 2.5, 4, 7, -PI / 2, 'wood', { nav: 1 });
  A.block(-hw + 1.25, 15.5, -d / 2, 2.5, 0.5, d, 'metal'); // the fly gallery
  A.block(-3, 15.5, -7, 3.2, 0.5, 2.6, 'metal'); // bridge to the counterweight lift
  A.mark('elev', 0, 0, -7, { top: 16, w: 3 }); A.deco('podium', 3, 0, -10, { yaw: -0.5 });
  // railings (see-through collision so nobody walks off a landing by accident)
  A.box(-hw + 2.55, 17, -d / 2 + 1.5, 0.15, 1, d - 3, 'inv', { see: 1 }); A.deco('goldrail', -hw + 2.55, 16, -d / 2 + 1.5, { yaw: PI / 2, w: d - 3 });
  // sandbags on ropes: shoot one, it drops on whoever is under it
  for (const [i, x, z, y] of [[0, -2, -3, 1.6], [1, 3.5, -5, 1.6], [2, -4, -10, 1.6], [3, 2.5, -11, 9.4], [4, -1, -2.5, 13.4]]) {
    A.box(x, y + 0.6, z, 0.8, 1.2, 0.8, 'inv', { drop: 1, grp: 'bag' + i }); A.deco('sandbag', x, 24, z, { grp: 'bag' + i, L: 24 - y - 1.2 });
  }
  // the rope that holds the backdrop: shoot it from the gallery
  A.box(-hw + 1, 17, -d + 0.4, 0.5, 2, 0.5, 'inv', { shootOnly: 1, shoot: 'curtainfall' });
  // costume racks and masks along the walls
  A.deco('coats', hw - 0.6, 0, -3, { yaw: -PI / 2, w: 4 }); A.block(hw - 0.6, 0, -3, 0.8, 2.2, 4, 'inv', { see: 1 });
  A.mark('story', hw - 1, 1.5, -3, { what: 'costumes' });
  for (let i = 0; i < 5; i++) A.deco('ball', -hw + 0.6, 2 + i * 0.4, -8 - i * 0.5, { r: 0.18, col: '#f2ead8', mat: 'paint' });
  // the line from the gallery over the stage
  A.mark('zip', -hw + 1.25, 16.6, -d + 0.8, { id: 'b_zip', r2: [-3, 1.6, -d - 10] }); A.deco('zipline', -hw + 1.25, 18.5, -d + 0.8, { to: [-3, 3.5, -d - 10] });
  A.mark('checkpoint', 0, 0, -1, { yaw: 0, id: 'b0', r: 3 }); A.mark('checkpoint', -hw + 1.25, 16, -6, { yaw: PI, id: 'b1', r: 3 });
  A.mark('trig', 0, 0, -2, { id: 'b_in', r: 4 }); A.mark('trig', -hw + 1.25, 16, -8, { id: 'b_top', r: 4 });
  A.mark('goal', 0, 1, -7, { id: 'b_lift' }); A.mark('goal', -hw + 1, 17, -d + 0.4, { id: 'b_rope' });
  spawns(A, 'b_floor', [[4, -6], [-3, -9], [5, -12]]);
  spawns(A, 'b_mid', [[-hw + 2.5, -d + 2, 4], [hw - 1.25, -d + 2.5, 8], [hw - 3.5, -1.5, 12]]);
  spawns(A, 'b_top', [[-hw + 1.25, -2, 16], [-hw + 1.25, -11, 16]]);
  const R = routeHelper(A);
  R(0, 0, -2); R(0, 0, -7, { lift: 1 }); R(0, 16, -7); R(-hw + 1.25, 16, -7); R(-hw + 1.25, 16, -d + 1, { zip: 1 });
  A.light(0, 22, -7, 0xcfe0ff, 30, 24); A.light(-hw + 2, 17, -10, 0xcfe0ff, 10, 10); A.light(hw - 2, 9, -11, 0xcfe0ff, 10, 10); A.light(0, 3, -3, 0xffd0a0, 8, 9);
}

// ---------------------------------------------------------------- 3 the great stage
// A raked auditorium seen from the stage: tiers of red seats climb away from you, boxes on the
// sides, organ pipes behind. Hold the stage while waves pour down the aisles; then the organ
// plays by itself — the blast of sound breaks every glass and the seats collapse.
export function o_stage(A, sp, rng) {
  const { w = 32, tiers = 9 } = sp.size, hw = w / 2;
  const SY = 1.2; // stage floor
  A.block(0, -1, -5, w + 1, 1, 10, 'wood', { nav: 1, col: '#4a3020' }); A.block(0, -1, -30, w + 1, 1, 34, 'wood', { nav: 1, col: '#4a3020' });
  A.block(0, 0, -4.1, w - 10, SY, 11.8, 'wood', { col: '#7a5236' }); // the stage (its back runs under the proscenium into the backstage)
  // the orchestra pit, 1.5 m down, with the freight lift's shaft in the middle (unlocked at the end)
  for (const s of [-1, 1]) { A.block(s * 4.75, -2.5, -11.5, 6.5, 1, 3, 'wood', { nav: 1, col: '#2a1a10' }); A.block(s * 12, -1.5, -11.5, 8, 1.5, 3, 'wood', { col: '#2a1a10' }); }
  for (const s of [-1, 1]) A.box(s * 1.75, -2.75, -11.5, 0.3, 2.5, 3.4, 'concrete'); A.box(0, -2.75, -9.85, 3.5, 2.5, 0.3, 'concrete'); A.box(0, -2.75, -13.15, 3.5, 2.5, 0.3, 'concrete');
  A.mark('elev', 0, -1.5, -11.5, { top: -10.5, w: 3, lock: 1 });
  A.box(-hw - 0.5, 9, -22, 1, 18, 48, 'velvet', { col: '#6a1a24' }); A.box(hw + 0.5, 9, -22, 1, 18, 48, 'velvet', { col: '#6a1a24' });
  A.box(0, 9, -46.5, w + 2, 18, 1, 'velvet', { col: '#6a1a24' }); A.box(0, 18.5, -22, w + 2, 1, 48, 'roofwood');
  A.box(-(hw + 7.5) / 2 - 0.5, 9, -0.5, hw - 6.5, 18, 1, 'velvet', { col: '#4a1218' }); A.box((hw + 7.5) / 2 + 0.5, 9, -0.5, hw - 6.5, 18, 1, 'velvet', { col: '#4a1218' });
  // tiers of seats rising away from the stage
  for (let i = 0; i < tiers; i++) {
    const z = -14.5 - i * 3, y = 0.45 * (i + 1);
    A.block(0, 0, z, w, y, 3, 'wood', { col: '#3a2418', grp: i >= 3 && i <= 6 ? 'tier' + i : undefined });
    for (const s of [-1, 1]) A.deco('seats', s * 8.2, y, z + 0.4, { n: 14, grp: i >= 3 && i <= 6 ? 'tier' + i : undefined });
  }
  // the boxes on the sides
  for (const s of [-1, 1]) {
    A.block(s * (hw - 1.75), 5.5, -28, 3.5, 0.5, 28, 'wood', { col: '#5a1820' });
    A.deco('goldrail', s * (hw - 3.5), 6, -28, { yaw: PI / 2, w: 28 }); A.box(s * (hw - 3.5), 6.5, -28, 0.2, 1, 28, 'inv', { see: 1 });
    A.deco('curtain', s * 9.5, 1.2, -10.2, { w: 4, h: 14 }); A.block(s * 9.5, 1.2, -10.3, 4, 13, 0.6, 'inv');
    A.deco('organ', s * 11.5, 0, -1.6, { w: 6 }); A.block(s * 11.5, 0, -1.6, 7, 2.2, 1.8, 'inv');
    A.deco('chandelier', s * 7, 13, -26, { r: 2, chain: 4.5, grp: 'gl' + (s > 0 ? 1 : 0) });
  }
  A.deco('curtain', 0, 15.2, -10.2, { w: 15, h: 2.4 });
  A.deco('podium', 3, -1.5, -11, { yaw: PI }); A.mark('story', 3, -0.2, -11, { what: 'score' });
  // stage props for cover
  for (const [x, z, w2, h2] of [[-5, -3, 2.2, 1.6], [5, -6, 1.6, 2.4], [-2, -8, 3, 1.1], [3, -1.5, 1.2, 1.2]]) A.block(x, SY, z, w2, h2, 1.2, 'crate', { yaw: rng.range(-0.3, 0.3) });
  A.prop('barrel', -7, SY, -2); A.prop('barrel', 7, SY, -8);
  A.mark('checkpoint', -3, SY, -6, { yaw: PI, id: 's0', r: 4 });
  A.mark('trig', -3, SY, -6, { id: 's_land', r: 6 }); A.mark('trig', 0, SY, -5, { id: 's_hold', r: 7 });
  A.mark('goal', 0, SY + 1, -5, { id: 's_stage' }); A.mark('goal', 0, -1, -11.5, { id: 's_pit' }); A.mark('goal', 9, SY + 2, -1, { id: 's_organ' });
  spawns(A, 's_aisle', [[-5, -41, 4], [5, -41, 4], [0, -43, 4.05], [-12, -36, 3.6], [12, -36, 3.6]]);
  spawns(A, 's_side', [[-hw + 1, -16, 0.9], [hw - 1, -16, 0.9]]);
  for (const [x, z] of [[-hw + 1.75, -20], [hw - 1.75, -24], [-hw + 1.75, -34], [hw - 1.75, -38]]) A.mark('perch', x, 6, z, { tag: 's_box' });
  spawns(A, 's_air', [[-6, -30, 9], [6, -30, 9], [0, -38, 10]]);
  const R = routeHelper(A);
  R(-3, SY, -6); R(0, SY, -5); R(0, SY, -9); R(0, -1.5, -11.5, { lift: 1 });
  A.light(0, 12, -4, 0xffe0c0, 40, 18); A.light(-8, 8, -4, 0xff3020, 20, 14); A.light(8, 8, -4, 0xff3020, 20, 14);
  A.light(0, 10, -26, 0xffb070, 22, 24); A.light(0, 8, -40, 0xff6040, 14, 16); A.light(0, 1, -11.5, 0xffd090, 8, 7);
}

// ---------------------------------------------------------------- 4 the opera metro station
// A long hall: two platforms with the tracks between, an overturned car lying across them. Lane
// war between the platforms; the tracks are the flank. Then a train comes and you clear the tracks.
export function o_metro(A, sp, rng) {
  const { len = 64, half = 11 } = sp.size, TY = -1.2;
  A.block(0, -1, -2, half * 2 + 1, 1, 8, 'tile', { nav: 1 }); // the concourse where the lift arrives
  for (const s2 of [-1, 1]) A.block(s2 * 7, -1, -len / 2 - 3, 8, 1, len - 6, 'tile', { nav: 1, col: '#c8c0b0' }); // the two platforms
  A.block(0, TY - 1, -len / 2 - 3, 6, 1, len - 6, 'asphalt', { nav: 1 }); // the track bed between them
  for (const s2 of [-1, 1]) A.box(s2 * (half + 0.5), 3.5, -len / 2 + 1, 1, 7, len + 4, 'subway', { col: s2 < 0 ? '#9fc8a8' : '#e8e8e0' });
  A.box(0, 7.5, -34.5, half * 2 + 2, 1, 61, 'concrete'); for (const s2 of [-1, 1]) A.box(s2 * 6.9, 7.5, -0.25, 10.6, 1, 7.5, 'concrete'); A.box(0, 7.5, 2.25, 3.2, 1, 2.5, 'concrete'); // a hole for the lift shaft
  A.box(0, 3.5, 3.5, half * 2 + 2, 7, 1, 'subway', { col: '#e8e8e0' });
  A.box(-(half + 3) / 2 - 0.5, 3.5, -len - 0.5, half - 2, 7, 1, 'concrete'); A.box((half + 3) / 2 + 0.5, 3.5, -len - 0.5, half - 2, 7, 1, 'concrete'); A.box(0, 5.2, -len - 0.5, 6, 3.6, 1, 'concrete'); // the tunnel mouth
  // the overturned car across the tracks and half of each platform
  A.block(0, TY, -30, 15, 1.8 - TY, 3.2, 'inv', { grp: 'car' }); A.deco('metrocar', 0, TY + 1.6, -32, { grp: 'car', len: 15, roll: PI / 2, yaw: PI / 2, dark: 1, col: '#9aa49a' });
  for (const [x, z, w2] of [[-1.5, -31.8, 2.5], [1.8, -28.4, 2]]) A.block(x, TY, z, w2, 1.2, 1.4, 'rubble', { grp: 'carrub', off: 1 });
  // the train that comes later (a group that slides in along the tracks)
  A.deco('metrocar', 0, TY + 0.05, -len - 12, { grp: 'train', len: 18, col: '#d8dcd8', off: 1 });
  // columns, benches, a maintenance cart, the choir's camp
  for (let z = -8; z > -len; z -= 8) for (const s of [-1, 1]) { A.block(s * 3.6, 0, z, 0.8, 7, 0.8, 'subway', { col: '#e8e8e0' }); }
  for (const [x, z] of [[-8, -14], [8, -20], [-8, -44], [8, -50], [-8.5, -24], [8.5, -38]]) A.block(x, 0, z, 2.4, 0.9, 0.8, 'metal');
  A.block(0, TY, -16, 2, 1.4, 3, 'metal', { col: '#c8a020' }); A.block(0, TY, -47, 2, 1.4, 3, 'metal', { col: '#c8a020' });
  A.deco('camp', 7.5, 0, -56, { yaw: -PI / 2 }); A.mark('story', 7.5, 0.5, -56, { what: 'choir' });
  // flickering green strips along the platforms
  for (let z = -6; z > -len; z -= 6) for (const s of [-1, 1]) A.deco('box', s * 7, 6.9, z, { w: 0.25, h: 0.08, d: 3.2, col: '#bfffd0', mat: 'glow' });
  A.mark('checkpoint', 0, 0, -1, { yaw: 0, id: 'm0', r: 3 }); A.mark('checkpoint', -7, 0, -36, { yaw: 0, id: 'm1', r: 3 });
  A.mark('trig', -7, 0, -10, { id: 'm_in', r: 5 }); A.mark('trig', -7, 0, -36, { id: 'm_mid', r: 5 }); A.mark('trig', 0, TY, -58, { id: 'm_end', r: 5 });
  A.mark('goal', 0, 1, -30, { id: 'm_car' }); A.mark('goal', -8.5, 0.9, -24, { id: 'm_arc' }); A.mark('goal', 0, TY + 1, -len - 1, { id: 'm_tunnel' });
  spawns(A, 'm_far', [[7, -40], [8, -46], [6, -52], [8, -34]]);
  spawns(A, 'm_near', [[7, -12], [8, -18], [-8, -22]]);
  spawns(A, 'm_track', [[0, -40, TY], [0, -46, TY], [0, -52, TY], [0, -24, TY]]);
  spawns(A, 'm_back', [[-8, -58], [-7, -62], [8, -60]]);
  for (const [x, z] of [[8.5, -32], [-8.5, -48], [8.5, -54]]) A.mark('perch', x, 0, z, { tag: 'm_lane' });
  const R = routeHelper(A);
  for (const [x, y, z] of [[0, 0, -2], [-7, 0, -10], [-7, 0, -26], [-7, 0, -36], [-7, 0, -50], [-2.5, TY, -58], [0, TY, -len - 1]]) R(x, y, z);
  for (let z = -10; z > -len; z -= 16) A.light(-7, 6, z, 0x9fffc0, 14, 14), A.light(7, 6, z - 8, 0x9fffc0, 14, 14);
  A.light(0, 3, -len, 0xff2a1a, 10, 12);
}

// ---------------------------------------------------------------- 5 the tunnels
// Branching tubes in the dark: two routes round a junction where the head of a boring machine is
// stuck in the wall. Red emergency lamps only; crawlers on the ceiling, phantoms in the dark.
// Then the pipes burst and the water rises.
export function o_tunnel(A, sp, rng) {
  const H = 4, X = 11.4;
  A.block(0, -1, -27.5, 24, 1, 64, 'concrete', { nav: 1, col: '#6a6a64' }); A.box(0, H + 0.5, -27.5, 24, 1, 64, 'concrete', { col: '#4a4a46' });
  const wall = (x0, z0, x1, z1) => A.box((x0 + x1) / 2, H / 2, (z0 + z1) / 2, Math.max(0.6, Math.abs(x1 - x0)), H, Math.max(0.6, Math.abs(z1 - z0)), 'concrete', { col: '#7a7a72' });
  wall(-2.4, 4, -2.4, -12); wall(2.4, 4, 2.4, -12);              // entry tube
  wall(-X, -12, -2.4, -12); wall(2.4, -12, X, -12);              // first cross-tunnel, south side
  wall(-X, -12, -X, -42); wall(X, -12, X, -42);                  // outer walls of both branches
  A.box(0, H / 2, -27, 13.2, H, 18, 'concrete', { col: '#5a5a54' }); // the rock between the branches
  wall(-X, -42, -2.4, -42); wall(2.4, -42, X, -42);              // second cross-tunnel, north side
  wall(-2.4, -42, -2.4, -59); wall(2.4, -42, 2.4, -59);          // exit tube
  const ribs = (x0, z0, x1, z1, r) => { const L = Math.hypot(x1 - x0, z1 - z0); for (let t = 1.5; t < L; t += 4) A.deco('rib', x0 + (x1 - x0) * t / L, H / 2 - 0.2, z0 + (z1 - z0) * t / L, { yaw: Math.atan2(x1 - x0, z1 - z0), r }); };
  ribs(0, 2, 0, -12, 2.3); ribs(-9, -18, -9, -36, 2.3); ribs(9, -18, 9, -36, 2.3); ribs(0, -42, 0, -58, 2.3); ribs(-X, -15, X, -15, 2.9); ribs(-X, -39, X, -39, 2.9);
  for (const [x, z, yw] of [[-2.35, -6, PI / 2], [-X + 0.05, -24, PI / 2], [X - 0.05, -30, -PI / 2], [2.35, -50, -PI / 2], [-6, -12.05, 0], [6, -41.95, PI]]) { A.deco('elamp', x, 2.8, z, { yaw: yw }); A.light(x + Math.sin(yw) * 1.2, 2.6, z + Math.cos(yw) * 1.2, 0xff2a10, 8, 10); }
  // the boring machine's head stuck in the rock face you see as you enter the first cross-tunnel
  A.deco('tbm', 0, 2, -17.95, { r: 2.2 });
  A.deco('box', -9, 3.6, -27, { w: 0.35, h: 0.35, d: 18, col: '#6a6a60', mat: 'metal' }); A.deco('box', 9, 3.6, -27, { w: 0.35, h: 0.35, d: 18, col: '#6a6a60', mat: 'metal' });
  A.deco('ledger', -X + 0.8, 0, -24, { yaw: PI / 2 }); A.mark('story', -X + 0.8, 1, -24, { what: 'chalk' });
  for (let i = 0; i < 9; i++) A.deco('box', -X + 0.32, 1.4 + (i % 3) * 0.3, -21 - Math.floor(i / 3) * 0.9, { w: 0.02, h: 0.22, d: 0.5, col: '#e8e4d8', mat: 'paint' }); // chalk tallies: days counted
  A.mark('checkpoint', 0, 0, 1, { yaw: 0, id: 't0', r: 3 }); A.mark('checkpoint', 0, 0, -44, { yaw: 0, id: 't1', r: 3 });
  A.mark('trig', 0, 0, -13, { id: 'tn_fork', r: 4 }); A.mark('trig', 0, 0, -40, { id: 'tn_join', r: 5 }); A.mark('trig', 0, 0, -55, { id: 'tn_end', r: 4 });
  A.mark('goal', 0, 2, -17, { id: 'tn_tbm' }); A.mark('goal', 0, 1, -58, { id: 'tn_exit' });
  spawns(A, 'tn_l', [[-9, -22], [-9, -30], [-9, -35]]); spawns(A, 'tn_r', [[9, -22], [9, -30], [9, -35]]);
  spawns(A, 'tn_roof', [[-9, -20, 3.2], [9, -32, 3.2], [0, -50, 3.2], [-6, -15, 3.2], [6, -39, 3.2]]);
  spawns(A, 'tn_end', [[0, -52], [0, -56], [1, -54], [-6, -40], [6, -40]]);
  const R = routeHelper(A);
  for (const [x, z] of [[0, -6], [0, -15], [-9, -16], [-9, -30], [-9, -39], [0, -40], [0, -50], [0, -58]]) R(x, 0, z);
}

// ---------------------------------------------------------------- 6 the bell cistern (boss)
// A giant flooded cylinder with a ring of columns and a bronze bell hanging over the middle.
export function o_cistern(A, sp, rng) {
  const { R = 24, cols = 12, colR = 15 } = sp.size, cz = -R, H = 26;
  A.block(0, -1, cz, R * 2 + 2, 1, R * 2 + 2, 'stone', { nav: 1, col: '#8a8070' });
  for (let i = 0; i < 32; i++) { const a = (i / 32) * PI * 2, x = Math.cos(a) * (R + 0.6), z = cz + Math.sin(a) * (R + 0.6); if (Math.abs(x) < 3 && z > cz) continue; A.box(x, H / 2, z, 5, H, 1.2, 'stone', { yaw: -a + PI / 2, col: '#7a7060' }); }
  A.box(-3.4, H / 2, 0.6, 2, H, 1, 'stone'); A.box(3.4, H / 2, 0.6, 2, H, 1, 'stone'); A.box(0, (H + 4) / 2, 0.6, 5, H - 4, 1, 'stone');
  A.box(0, H + 0.5, cz, R * 2 + 4, 1, R * 2 + 4, 'stone', { col: '#4a4438' });
  // a raised walkway round the wall: the high ground when the water comes
  for (let i = 0; i < 24; i++) { const a = (i / 24) * PI * 2, x = Math.cos(a) * (R - 1.6), z = cz + Math.sin(a) * (R - 1.6); if (Math.abs(x) < 3.5 && z > cz) continue; A.block(x, 0, z, 6.2, 1.8, 3.4, 'stone', { yaw: -a + PI / 2, col: '#6a6050' }); }
  for (const s of [-1, 1]) A.ramp(s * 5.8, 0, -3.5, 2.6, 1.8, 3.4, s > 0 ? PI / 2 : -PI / 2, 'stone');
  // the ring of columns: they crack in phase 2 and fall one by one in phase 3
  for (let i = 0; i < cols; i++) {
    const a = (i / cols) * PI * 2 + 0.13, x = Math.cos(a) * colR, z = cz + Math.sin(a) * colR;
    A.block(x, 0, z, 1.7, H, 1.7, 'inv', { grp: 'col' + i }); A.deco('column', x, 0, z, { h: H, r: 0.8, grp: 'col' + i });
    A.block(x + Math.cos(a + 1.3) * 2.5, 0, z + Math.sin(a + 1.3) * 2.5, 6, 1.4, 1.8, 'rubble', { grp: 'colrub' + i, off: 1, yaw: -a });
  }
  // the bell (falls in phase 2 and becomes an island)
  A.deco('bell', 0, 10, cz, { grp: 'bell', r: 5, chain: H - 17.5 });
  A.block(0, 0, cz, 7, 2.6, 7, 'inv', { grp: 'bellisle', off: 1 }); A.deco('bell', 0, -2.2, cz, { grp: 'bellisle', r: 5, off: 1 });
  for (const s of [-1, 1]) A.ramp(0, 0, cz + s * 5.3, 3, 2.6, 3.6, s > 0 ? PI : 0, 'rubble', { grp: 'bellisle', off: 1 });
  A.deco('sheets', 6, 0.27, cz + 8, { n: 8 }); A.deco('sheets', -9, 0.27, cz - 6, { n: 6 }); A.mark('story', 6, 0.3, cz + 8, { what: 'sheets' });
  A.mark('boss', 0, 0, cz - 6, { yaw: 0 }); A.mark('bossLow', 0, 0, cz); A.mark('arena', 0, 0, cz, { r: R - 3 });
  A.mark('checkpoint', 0, 0, -3, { yaw: 0, id: 'c0', r: 3 });
  A.mark('trig', 0, 0, -6, { id: 'c_in', r: 5 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; A.mark('spawn', Math.cos(a) * (R - 1.6), 1.8, cz + Math.sin(a) * (R - 1.6), { tag: 'c_rim' }); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + 0.5; A.mark('spawn', Math.cos(a) * 9, 0, cz + Math.sin(a) * 9, { tag: 'c_in' }); }
  const R2 = routeHelper(A); R2(0, 0, -4); R2(0, 0, -10);
  A.light(0, 18, cz, 0xffd080, 40, 40); A.light(0, 3, cz, 0xffb050, 16, 18);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; A.light(Math.cos(a) * 20, 6, cz + Math.sin(a) * 20, 0xffa040, 14, 14); }
}
