// District 1 — the Market. Six hand-laid spaces (sizes come from data/districts/d1.json).
// Each generator lays collision boxes + decorations + marks in its own local frame:
// entrance at local (0,0,0), progress toward -z. Randomness only varies dressing (signs,
// stalls, crates), never the core layout.
//
// Mark types used by the mission script (core/mission.js):
//   player, checkpoint{id}, spawn{tag}, perch{tag}, route (bot path, in order), trig{id,r},
//   goal{id}, zip{r2}, elev{top}, pit{y}, story (wordless story props for the camera tests)
// Box/deco option `grp` names a group the mission can drop, open, burn or reveal at runtime.
// `off:1` boxes start disabled (rubble that appears later). `see:1` boxes block movement but
// not bullets or sight (cloth walls). Material 'inv' is collision only (visual comes from a deco).

const PI = Math.PI;
function along(A, ax, az, bx, bz, y, w, h, mat, o = {}) {
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
  return A.box((ax + bx) / 2, y + h / 2, (az + bz) / 2, w, h, L, mat, { yaw: Math.atan2(dx, dz), ...o });
}
function routeHelper(A) { let k = 0; return (x, y, z, o = {}) => A.mark('route', x, y, z, { k: k++, ...o }); }

// Facades along a polyline, on both sides of a corridor. Chunky buildings with recesses,
// balconies, shutters, AC boxes and hanging signs, so no two metres of wall look the same.
function streetWalls(A, rng, pts, half, o = {}) {
  const hMin = o.hMin ?? 8, hMax = o.hMax ?? 14, depth = 6, mat = o.mat || 'plaster';
  for (let s = 0; s < pts.length - 1; s++) {
    const [ax, az] = pts[s], [bx, bz] = pts[s + 1];
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    const yaw = Math.atan2(dx, dz);
    for (const side of [-1, 1]) {
      const nx = -uz * side, nz = ux * side; // outward normal for this side
      let t = 0;
      while (t < L - 0.5) {
        const len = Math.min(L - t, rng.range(4, 8.5)), mid = t + len / 2;
        const rec = rng.chance(0.3) ? 0.7 : 0; // recessed storefront
        const off = half + depth / 2 + rec;
        const cx = ax + ux * mid + nx * off, cz = az + uz * mid + nz * off;
        const h = rng.range(hMin, hMax);
        A.box(cx, h / 2, cz, depth, h, len + 0.02, mat === 'plaster' && h >= 7 ? 'plasterwin' : mat, { yaw, shade: rng.next() });
        const fx = ax + ux * mid + nx * (half + rec), fz = az + uz * mid + nz * (half + rec); // facade centre on the street
        const fyaw = Math.atan2(-nx, -nz); // facing the street
        if (rng.chance(0.55)) A.deco('shutter', fx, 0, fz, { yaw: fyaw, w: Math.min(3.2, len - 0.8), h: 2.6, col: rng.int(0, 4) });
        if (rng.chance(0.5)) A.deco('balcony', fx, rng.pick([3.6, 4.2]), fz, { yaw: fyaw, w: Math.min(2.8, len - 1) });
        if (rng.chance(0.45)) A.deco('ac', fx + ux * rng.range(-1, 1), rng.range(2.6, 7), fz, { yaw: fyaw });
        if (mat !== 'plaster' && rng.chance(0.4)) A.deco('window', fx, rng.range(5.5, 8), fz, { yaw: fyaw, lit: rng.chance(0.4) });
        if (o.neon && rng.chance(0.35)) A.deco('neon', fx + nx * -0.05, rng.range(3.2, 5.5), fz + nz * -0.05, { yaw: fyaw, text: rng.pick(o.neon), col: rng.pick(['#3ef2ff', '#ff3ea5', '#ffe14a', '#7dff6a']) });
        t += len;
      }
      // corner pillar to close the joint with the next segment
      if (s < pts.length - 2) A.box(bx + nx * (half + depth / 2), hMax / 2, bz + nz * (half + depth / 2), depth, hMax, depth, mat, { yaw });
    }
  }
}

// ------------------------------------------------------------------ 1. زقاق البوابة
export function m_gate(A, sp, rng) {
  const { len = 72, half = 3.2 } = sp.size;
  const pts = [[0, 8], [0, -20], [-9, -31], [-9, -50], [0, -60], [0, -len]];
  A.block(-4, -1, -len / 2 + 4, 40, 1, len + 10, 'tile', { nav: 1 });
  streetWalls(A, rng, pts, half, { neon: ['شاي', 'عطور', 'ذهب', 'حلويات', 'موبايلات', 'فول', 'كشري'] });
  A.box(0, 6, 9.5, 12, 12, 1, 'plaster'); // the way the friends came in: a shuttered dead end
  A.deco('shutter', 0, 0, 8.9, { yaw: PI, w: 5.5, h: 4, col: 3 });
  // the Eye of the Market: a broken neon arch shaped like a huge eye. It falls behind you.
  A.deco('eyearch', 0, 0, -6, { grp: 'arch', w: half * 2 + 0.4, h: 7.5 });
  for (const [x, z, w] of [[-1.6, -6.4, 2.2], [1.4, -5.6, 2.6], [0, -6.9, 1.6]]) A.block(x, 0, z, w, 1.6 + rng.range(0, 0.8), 1.2, 'rubble', { grp: 'archrub', off: 1, yaw: rng.range(-0.4, 0.4) });
  // tea kiosk: still steaming cups — someone was here a minute ago
  A.block(2.3, 0, -11, 1.6, 1.05, 2.4, 'wood'); A.deco('kiosk', 2.3, 0, -11, { yaw: -PI / 2 }); A.mark('story', 2.3, 1.1, -11, { what: 'tea' });
  for (const [x, z, a] of [[-1.6, -14, 0.8], [1.8, -27, 2.2], [-7.5, -41, 1.1]]) A.deco('umbrella', x, 0, z, { yaw: a, tilt: 1.2, col: rng.int(0, 3) });
  // hanging signs over the street: shoot the chain, the board falls on whoever is under it
  for (const [x, z, s] of [[2.2, -16, 1], [-2.3, -22, -1], [-6.6, -38, -1], [-11.3, -45, 1], [2.4, -63, 1]]) A.box(x, 3.4, z, 0.35, 1.1, 1.8, 'inv', { sign: 1, grp: 'sign' + x + z, hang: s });
  // crates and stalls for cover in the long middle stretch
  for (const [x, z, w, d, y] of [[-7.6, -36, 1.4, 1.2, 1.1], [-10.6, -44, 1.2, 2.4, 1.0], [-7.8, -49, 1.6, 1.0, 1.3], [-1.5, -56, 1.2, 1.2, 1.2], [1.4, -66, 1.6, 1.2, 1.0]]) A.block(x, 0, z, w, y, d, 'crate', { yaw: rng.range(-0.3, 0.3) });
  A.prop('barrel', -10.7, 0, -38); A.prop('barrel', 2.2, 0, -58);
  A.deco('cart', -1.4, 0, -25, { yaw: 0.4 });
  A.mark('player', 0, 0, 3, { yaw: 0 }); A.mark('player', 1.2, 0, 4.5, { yaw: 0 }); A.mark('player', -1.2, 0, 4.5, { yaw: 0 }); A.mark('player', 0, 0, 6, { yaw: 0 });
  A.mark('checkpoint', 0, 0, 3, { yaw: 0, id: 'g0', r: 3 });
  A.mark('checkpoint', -9, 0, -33, { yaw: 0, id: 'g1', r: 3 });
  A.mark('checkpoint', -9, 0, -52, { yaw: -0.8, id: 'g2', r: 3 });
  A.mark('demo', 0, 0, -21, { yaw: PI });
  A.mark('trig', 0, 0, -16, { id: 'g_arch', r: 3.5 });
  A.mark('trig', -9, 0, -31, { id: 'g_bend', r: 4 });
  A.mark('trig', -9, 0, -48, { id: 'g_mid', r: 4 });
  A.mark('trig', 0, 0, -61, { id: 'g_end', r: 4 });
  A.mark('goal', 0, 1, -62, { id: 'g_gun' });
  A.mark('goal', 0, 1, -71, { id: 'g_exit' });
  for (const [x, z] of [[-9, -46], [-9, -50], [-8, -44]]) A.mark('spawn', x, 0, z, { tag: 'g_a' });
  for (const [x, z] of [[0, -66], [1, -70], [-1, -68], [-6, -57]]) A.mark('spawn', x, 0, z, { tag: 'g_b' });
  for (const [x, z] of [[-9, -33], [-8, -29], [-4, -24]]) A.mark('spawn', x, 0, z, { tag: 'g_back' });
  for (const [x, z] of [[-11.2, -42], [-6.8, -47], [2.3, -64]]) A.mark('perch', x, 4.2, z, { tag: 'g_bal' });
  const R = routeHelper(A);
  for (const [x, z] of [[0, -10], [0, -19], [-8.5, -32], [-9, -50], [0, -60], [0, -71]]) R(x, 0, z);
  A.light(0, 4, -8, 0x3ef2ff, 14, 14); A.light(2.3, 2.5, -11, 0xffb070, 10, 8); A.light(-9, 5, -40, 0xff3ea5, 18, 18); A.light(0, 5, -64, 0x3ef2ff, 16, 16);
}

// ------------------------------------------------------------------ 2. سوق القماش
export function m_cloth(A, sp, rng) {
  const { w = 44, d = 42 } = sp.size, hw = w / 2;
  A.block(0, -1, -d / 2, w + 4, 1, d + 4, 'tile', { nav: 1 });
  // outer walls with the entrance and exit gaps
  for (const s of [-1, 1]) {
    A.block(s * (hw + 0.5), 0, -d / 2, 1, 11, d + 2, 'plaster');
    A.block(s * (hw / 2 + 2.2), 0, 0.5, hw - 3.4, 11, 1, 'plaster'); A.block(s * (hw / 2 + 2.2), 0, -d - 0.5, hw - 3.4, 11, 1, 'plaster');
  }
  // gallery around the court (gunner perches) + the dome and its 30 m banner
  for (const [x, z, ww, dd] of [[0, -12.5, 14, 1.6], [0, -29.5, 14, 1.6], [-7.5, -21, 1.6, 18.6], [7.5, -21, 1.6, 18.6]]) A.block(x, 5.6, z, ww, 0.4, dd, 'wood');
  for (const [x, z] of [[-7.5, -12.5], [7.5, -12.5], [-7.5, -29.5], [7.5, -29.5]]) A.block(x, 0, z, 0.5, 5.6, 0.5, 'wood');
  A.deco('dome', 0, 32, -21, { r: 13 }); A.box(0, 31, -21, 26, 0.5, 26, 'inv'); // the covered hall keeps the rain out A.deco('banner', 0, 31.5, -21, { len: 30, w: 4.5 });
  // the maze: cloth walls (block movement, not bullets: you shoot at shadows) in four rows
  const rows = [[-6, [[-19, -8], [-4, 4], [9, 19]]], [-13, [[-19, -11], [-6, -0.5], [5, 15]]], [-30, [[-15, -5], [0.5, 6], [11, 19]]], [-36, [[-19, -9], [-4, 4], [8, 19]]]];
  for (const [z, segs] of rows) for (const [a, b] of segs) {
    for (let x = a; x < b - 0.2; x += 3) { const e = Math.min(b, x + 3); A.box((x + e) / 2, 1.3, z, e - x, 2.6, 0.12, 'inv', { see: 1 }); A.deco('clothwall', (x + e) / 2, 0, z, { w: e - x, h: 2.7, col: rng.int(0, 5) }); }
    A.block(a + 0.2, 0, z + 0.6, 1.3, 1.0, 1.0, 'wood'); // counter at the end of each run
  }
  // side lanes split by long racks
  for (const [x, z0, z1] of [[-14, -14, -29], [14, -14, -29], [-19, -22, -27], [19, -16, -21]]) A.box(x, 1.3, (z0 + z1) / 2, 0.12, 2.6, Math.abs(z1 - z0), 'inv', { see: 1, yaw: 0 }), A.deco('clothwall', x, 0, (z0 + z1) / 2, { w: Math.abs(z1 - z0), h: 2.7, yaw: PI / 2, col: rng.int(0, 5) });
  // awnings overhead, each held by a rope you can shoot: it drops, catches fire, burns the lane
  const aw = [[-12, 3.2, -9.5, 7, 5], [12, 3.6, -9.5, 7, 5], [-10, 4.2, -17, 6, 6], [10, 3.4, -17, 6, 6], [-11, 3.0, -26, 6, 6], [11, 4.4, -25, 6, 6], [-12, 3.4, -33, 7, 5], [12, 3.1, -33, 7, 5]];
  aw.forEach(([x, y, z, ww, dd], i) => {
    A.deco('awning', x, y, z, { grp: 'aw' + i, w: ww, d: dd, col: i % 3 });
    A.box(x + ww / 2 - 0.3, y + 0.2, z + dd / 2 - 0.3, 0.3, 0.5, 0.3, 'inv', { rope: 'aw' + i, grp: 'aw' + i, shootOnly: 1 });
    A.mark('fire', x, 0, z, { id: 'aw' + i, r: Math.min(ww, dd) / 2 + 0.5 });
  });
  // one low awning blocks the left lane: burn it to open a short cut
  A.deco('awning', -17, 1.9, -21, { grp: 'awlow', w: 4.4, d: 4, col: 0, low: 1 });
  A.box(-17, 1.2, -21, 4.4, 1.6, 0.3, 'inv', { grp: 'awlow', see: 1 });
  A.box(-15, 2.1, -19.3, 0.3, 0.4, 0.3, 'inv', { rope: 'awlow', grp: 'awlow', shootOnly: 1 });
  // wordless story: dye vats with hand prints, an unfinished wedding dress
  for (const [x, z, c] of [[-3, -20, 0], [3.2, -22, 1], [0, -25.5, 2]]) { A.block(x, 0, z, 1.6, 0.9, 1.6, 'inv'); A.deco('vat', x, 0, z, { col: c }); }
  A.deco('dress', 4.5, 0, -17, { yaw: -2.4 }); A.mark('story', 4.5, 1, -17, { what: 'dress' });
  A.prop('barrel', -17, 0, -10); A.prop('barrel', 17.5, 0, -27);
  A.mark('checkpoint', 0, 0, -2, { yaw: 0, id: 'c0', r: 3 }); A.mark('checkpoint', 0, 0, -21, { yaw: 0, id: 'c1', r: 4 });
  A.mark('trig', 0, 0, -4, { id: 'c_in', r: 4 }); A.mark('trig', 0, 0, -18, { id: 'c_court', r: 6 }); A.mark('trig', 0, 0, -31, { id: 'c_far', r: 9 });
  A.mark('goal', 0, 1, -21, { id: 'c_court' }); A.mark('goal', 0, 1, -41, { id: 'c_exit' });
  for (const [x, z] of [[-17, -9], [16, -10], [-3, -10], [7, -10]]) A.mark('spawn', x, 0, z, { tag: 'c_a' });
  for (const [x, z] of [[-17, -33], [17, -33], [0, -34], [-9, -27], [9, -27]]) A.mark('spawn', x, 0, z, { tag: 'c_b' });
  for (const [x, z] of [[-7.5, -18], [7.5, -24], [0, -12.5], [0, -29.5]]) A.mark('perch', x, 6, z, { tag: 'c_gal' });
  for (const [x, z] of [[-6, -40], [6, -40], [0, -39]]) A.mark('spawn', x, 0, z, { tag: 'c_exit' });
  A.mark('fw', 0, 0, 2, { id: 'c_fw0' }); A.mark('fw', 0, 0, -42, { id: 'c_fw1' });
  const R = routeHelper(A);
  for (const [x, z] of [[0, -3], [6.5, -4], [6.5, -9], [2, -11], [2, -15.5], [0, -20], [-2, -27], [-2, -32], [-6.5, -33.5], [-6.5, -38.5], [0, -40], [0, -43.5]]) R(x, 0, z);
  // exit gate: closed until the fire tunnel starts
  A.block(0, 0, -d - 0.5, 6.8, 5, 0.6, 'metal', { grp: 'c_gate' });
  A.light(0, 8, -21, 0xff4a2a, 26, 26); A.light(-12, 2.8, -17, 0x4a5aff, 10, 12); A.light(12, 2.8, -26, 0xffb030, 10, 12);
}

// ------------------------------------------------------------------ 3. ساحة الترام
export function m_tram(A, sp, rng) {
  const { R = 28, basin = 9.5 } = sp.size, cz = -R;
  A.block(0, -1.8, cz, R * 2 + 10, 1, R * 2 + 10, 'tile', { nav: 1 }); // basin floor at -0.8
  const N = 20;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 2 * PI, rm = (basin + R) / 2, wdt = 2 * R * Math.tan(PI / N) + 0.4;
    A.box(Math.cos(a) * rm, -0.4, cz + Math.sin(a) * rm, R - basin, 0.8, wdt, 'tile', { yaw: -a + PI / 2 + PI / 2, nav: 1 });
  }
  // steps down into the basin at four points
  for (const a of [0.4, 2.0, 3.6, 5.2]) { const r = basin - 0.55; A.box(Math.cos(a) * r, -0.6, cz + Math.sin(a) * r, 1.1, 0.4, 3.2, 'tile', { yaw: -a + PI }); }
  // fountain: stone drum + broken top. Event breaks it.
  A.block(0, -0.8, cz, 4.4, 1.2, 4.4, 'stone', { grp: 'fountain' }); A.deco('fountain', 0, -0.8, cz, { grp: 'fountain' });
  // the tram: off the rails, nose in the fountain, its lamps still on. Collision swaps when it slides.
  A.box(3.2, 0.9, cz - 2, 2.8, 3.4, 12, 'inv', { yaw: 0.55, grp: 'tramA' });
  A.box(1.0, 0.9, cz + 0.5, 2.8, 3.4, 12, 'inv', { yaw: 1.2, grp: 'tramB', off: 1 });
  A.deco('tram', 3.2, -0.8, cz - 2, { yaw: 0.55, grp: 'tram', board: 'B3' });
  A.block(5.6, -0.8, cz + 3.2, 1.2, 1.8, 0.8, 'metal'); A.deco('ebox', 5.6, 1.0, cz + 3.2, { yaw: 0.55 });
  A.mark('goal', 5.6, 1.2, cz + 3.2, { id: 't_box' });
  // facades ring with five alley mouths, balconies the gunners use
  const gapA = [PI / 2, -PI / 2, PI / 2 + PI * 0.3, -PI / 2 - PI * 0.32, -PI / 2 + PI * 0.3, PI / 2 - PI * 0.3]; // entrance (+z), exit (-z), four side alleys
  const inGap = (a) => gapA.some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < 0.13);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * 2 * PI; if (inGap(a)) continue;
    const r = R + 3, x = Math.cos(a) * r, z = cz + Math.sin(a) * r, h = rng.range(10, 17);
    A.box(x, h / 2, z, 6, h, 2 * r * Math.tan(PI / 36) + 0.3, rng.chance(0.5) ? 'brick' : 'plaster', { yaw: -a + PI / 2 + PI / 2, shade: rng.next() });
    const fx = Math.cos(a) * R, fz = cz + Math.sin(a) * R, fyaw = Math.atan2(Math.cos(a), Math.sin(a));
    if (i % 3 === 0) { A.block(Math.cos(a) * (R - 0.7), 4, cz + Math.sin(a) * (R - 0.7), 1.4, 0.3, 4, 'concrete', { yaw: -a + PI / 2 + PI / 2 }); A.deco('railing', Math.cos(a) * (R - 1.35), 4.3, cz + Math.sin(a) * (R - 1.35), { yaw: fyaw, w: 4 }); A.mark('perch', Math.cos(a) * (R - 0.7), 4.3, cz + Math.sin(a) * (R - 0.7), { tag: 't_bal' }); }
    else if (rng.chance(0.6)) A.deco('shutter', fx, 0, fz, { yaw: fyaw, w: 3, h: 2.6, col: rng.int(0, 4) });
    if (rng.chance(0.5)) A.deco('window', fx, rng.range(6, 10), fz, { yaw: fyaw, lit: rng.chance(0.5) });
  }
  // four side alleys (spawn pockets), the entrance passage and the exit street with one long ramp
  for (const g of gapA.slice(2)) {
    const x = Math.cos(g) * (R + 7), z = cz + Math.sin(g) * (R + 7), yaw = -g + PI;
    A.box(x, -0.5, z, 10, 1, 7, 'tile', { yaw, nav: 1 });
    for (const s of [-1, 1]) A.box(x + Math.cos(g + PI / 2) * 4 * s, 6, z + Math.sin(g + PI / 2) * 4 * s, 10, 12, 1, 'brick', { yaw });
    A.box(Math.cos(g) * (R + 11.5), 6, cz + Math.sin(g) * (R + 11.5), 1, 12, 8, 'brick', { yaw });
    A.mark('spawn', Math.cos(g) * (R + 6), 0, cz + Math.sin(g) * (R + 6), { tag: 't_alley' }); A.mark('spawn', Math.cos(g) * (R + 9), 0, cz + Math.sin(g) * (R + 9), { tag: 't_alley' });
  }
  A.block(0, -1, 2, 8, 1, 10, 'tile', { nav: 1 });
  const ez = cz - R; // north mouth
  A.block(0, -1, ez - 13, 8, 1, 26, 'tile', { nav: 1 });
  for (const s of [-1, 1]) A.block(s * 4.5, 0, ez - 12.75, 1, 11, 25.5, 'brick');
  A.ramp(0, 0, ez - 14, 3.2, 10, 22, PI, 'metal'); // up toward -z, top meets the first roof
  for (const s of [-1, 1]) A.block(s * 1.75, 0, ez - 14, 0.1, 1.0, 22, 'rail', { thin: 1, yaw: 0, rampRail: 1 });
  // poles with junction boxes over puddles: shoot the box, the puddle bites
  [[-12, -18], [-14, -38], [13, -40], [14, -16]].forEach(([x, z], i) => {
    A.block(x, 0, z, 0.3, 6.5, 0.3, 'metal'); A.deco('pole', x, 0, z, { lamp: 1 });
    A.box(x + 0.35, 3.0, z, 0.45, 0.6, 0.45, 'inv', { jbox: 'p' + i, shootOnly: 1, grp: 'jb' + i });
    A.mark('puddle', x * 0.6, -0.8, cz + (z - cz) * 0.6, { id: 'p' + i, r: 4.2 });
  });
  for (const [x, z] of [[-6, -14], [7, -44], [-18, -30], [18, -30]]) A.block(x, 0, z, 1.4, 1.2, 2.6, 'crate', { yaw: rng.range(0, PI) });
  for (const [x, z] of [[-4, -46], [9, -12], [-16, -22]]) A.prop('barrel', x, 0, z);
  // exit gate in the north mouth
  A.block(0, 0, ez - 1.6, 7, 6, 0.6, 'metal', { grp: 't_gate' });
  A.mark('checkpoint', 0, 0, -3, { yaw: 0, id: 't0', r: 3 }); A.mark('checkpoint', 7, 0, cz + 6, { yaw: 0, id: 't1', r: 4 });
  A.mark('trig', 0, 0, -6, { id: 't_in', r: 4 }); A.mark('trig', 5.6, 0, cz + 3.2, { id: 't_hold', r: 12 });
  A.mark('goal', 0, 1, ez - 2.5, { id: 't_exit' }); A.mark('goal', 0, 10.5, ez - 25, { id: 't_up' });
  A.mark('reward', 0, 0.4, cz - R + 2, { id: 't_saw' });
  for (const a of [-2.3, -0.9, 0.3]) A.mark('spawn', Math.cos(a) * 20, 0, cz + Math.sin(a) * 20, { tag: 't_ring' });
  const Rt = routeHelper(A);
  for (const [x, y, z] of [[0, 0, -4], [6, 0, -14], [7.5, 0, cz + 5.5], [12, 0, cz - 2], [10, 0, cz - 17], [0, 0, ez + 3], [0, 0, ez - 2.5], [0, 10, ez - 25.5]]) Rt(x, y, z);
  A.light(3, 3.5, cz + 2, 0xfff0a0, 30, 22, { spot: 1 }); A.light(-14, 6, cz - 4, 0xffa040, 22, 22); A.light(14, 6, cz - 12, 0xffa040, 22, 22); A.light(0, 6, cz - 20, 0xffa040, 18, 18);
}

// ------------------------------------------------------------------ 4. الأسطح
export function m_roofs(A, sp, rng) {
  // local y=0 is the first roof (10 m above the street). The street below is a pit.
  const roofs = [
    // x0, x1, z0, z1, top
    [-7, 7, 0, -14, 0], [-6, 9, -17.5, -30, 1.4], [-8, 6, -34, -48, 0.4], [-7, 7, -64, -76, -2.2], [-8, 8, -79.5, -96, -1.2],
  ];
  roofs.forEach(([x0, x1, z0, z1, y], i) => {
    const h = 10 + y + 1, cx = (x0 + x1) / 2, czz = (z0 + z1) / 2, W = x1 - x0, D = Math.abs(z1 - z0);
    const g = i === 4 ? { grp: 'roofX' } : {};
    if (i !== 4) A.block(cx, y - h, czz, W, h, D, i % 2 ? 'brick' : 'plaster', { shade: rng.next() });
    else {
      A.block(cx, y - 1, czz, W, 1, D, 'roofslab', { grp: 'roofX' });
      A.block(cx, -11, czz, W, 4, D, 'plaster'); // solid base under the apartment floor (top = -7)
      for (const s of [-1, 1]) A.block(cx + s * (W / 2 - 0.3), y - h, czz, 0.6, h - 1, D, 'plaster');
      A.block(cx, y - h, z0 - 0.3, W, h - 1, 0.6, 'plaster');
      for (const s of [-1, 1]) A.block(cx + s * (W / 4 + 1), y - h, z1 + 0.3, W / 2 - 2, h - 1, 0.6, 'plaster');
      A.block(cx, -4.4, z1 + 0.3, 4, 3.2, 0.6, 'plaster'); // lintel over the back door
    }
    for (const [px, pz, pw, pd] of [[x0 + 0.15, czz, 0.3, D], [x1 - 0.15, czz, 0.3, D]]) A.block(px, y, pz, pw, 0.7, pd, 'concrete', g);
  });
  // under roof 5: an apartment, then stairs down to the street lane
  A.deco('apartment', 0, -7, -88, {});
  A.ramp(0, -10, -100.5, 3, 3, 8, 0, 'wood', { nav: 1 });
  A.block(0, -11, -108, 8, 1, 8, 'tile', { nav: 1 });
  // dressing that is also play: AC units to slide under, tanks, dishes, cages, laundry lines
  A.block(-1.5, 1.4 + 1.15, -24, 6.5, 1.0, 1.4, 'metal'); A.deco('acbig', -1.5, 1.4 + 1.15, -24, {});
  A.block(-5.2, 1.4, -24, 1.6, 2.4, 1.4, 'concrete'); A.block(4.8, 1.4, -24, 6.6, 2.4, 1.4, 'concrete');
  A.block(-1, 0.4 + 1.15, -41, 5, 1.0, 1.2, 'metal'); A.deco('acbig', -1, 0.4 + 1.15, -41, {});
  A.block(-6.2, 0.4, -41, 3.6, 2.4, 1.2, 'concrete'); A.block(4, 0.4, -41, 4, 2.4, 1.2, 'concrete');
  for (const [x, z, y] of [[5, -4, 0], [-4.5, -10, 0], [6, -27, 1.4], [-5, -70, -2.2], [5, -72, -2.2], [-6, -90, -1.2]]) { A.block(x, y, z, 1.6, 0.5, 1.6, 'metal'); A.deco('tank', x, y + 0.5, z, { s: rng.range(0.9, 1.3) }); A.box(x, y + 1.6, z, 1.6, 2.2, 1.6, 'inv'); }
  for (let i = 0; i < 16; i++) { const r = roofs[i % 5]; A.deco('dish', rng.range(r[0] + 1, r[1] - 1), r[4], rng.range(r[3] + 1, r[2] - 1), { yaw: rng.range(0, 6.28), s: rng.range(0.6, 1.4) }); }
  A.deco('cage', -5, 0, -3, { open: 1 }); A.deco('cage', -3.4, 0, -2.4, { open: 1 }); A.mark('story', -4.2, 1, -2.7, { what: 'pigeons' });
  for (const [z, y] of [[-8, 0], [-36, 0.4], [-70, -2.2]]) A.deco('laundry', 0, y + 2.4, z, { w: 12 });
  // stair hut on roof 3 + zip line (a washing line) across the wide gap to roof 4
  A.block(-5, 0.4, -46, 3, 2.8, 3, 'plaster'); A.ramp(-1.8, 0.4, -46, 3.4, 2.8, 3.4, -PI / 2, 'metal');
  A.mark('zip', -5, 3.2 + 0.4, -47.4, { r2: [-3, -0.6, -64.5] }); A.deco('zipline', -5, 3.2 + 0.4 + 1.9, -47.4, { to: [-3, -0.6 + 1.9, -64.5] });
  // the sniper sits on a far water tower, its laser is the first thing you see
  A.block(11, -11, -57, 3, 21.5, 3, 'inv'); A.deco('watertower', 11, -11, -57, { h: 21.5 });
  A.mark('perch', 11, 10.5, -57, { tag: 'r_snipe' });
  for (const [x, z, y] of [[3, -25, 1.4], [6, -20, 1.4], [-4, -36, 0.4], [3, -44, 0.4], [-3, -66, -2.2], [4, -74, -2.2], [0, -94, -1.2], [-5, -84, -1.2], [5, -82, -1.2]]) A.mark('spawn', x, y, z, { tag: z > -31 ? 'r_a' : z > -50 ? 'r_b' : z > -77 ? 'r_c' : 'r_d' });
  A.mark('checkpoint', 0, 0, -3, { yaw: 0, id: 'r0', r: 3 }); A.mark('checkpoint', 0, 1.4, -19, { yaw: 0, id: 'r1', r: 3 }); A.mark('checkpoint', 0, 0.4, -36, { yaw: 0, id: 'r2', r: 3 }); A.mark('checkpoint', 0, -2.2, -66, { yaw: 0, id: 'r3', r: 3 });
  A.mark('checkpoint', 0, -7, -86, { yaw: 0, id: 'r4', r: 4 });
  A.mark('pit', 0, -6, -40, { y: -5.5, x0: -30, x1: 30, z0: 10, z1: -78 });
  A.mark('trig', 0, 0, -4, { id: 'r_in', r: 4 }); A.mark('trig', 0, -2.2, -68, { id: 'r_glimpse', r: 6 }); A.mark('trig', 0, -1.2, -88, { id: 'r_fall', r: 4.5 });
  A.mark('goal', -5, 3.6, -46, { id: 'r_zip' }); A.mark('goal', 0, -1, -88, { id: 'r_last' }); A.mark('goal', 0, -9, -107, { id: 'r_out' });
  A.mark('fw', 0, 0, 6, { id: 'r_fw0' }); A.mark('fw', 0, 0, -80, { id: 'r_fw1' });
  const Rr = routeHelper(A);
  for (const [x, y, z] of [[0, 0, -4], [0, 0, -13], [0, 1.4, -18.5], [-1.5, 1.4, -26], [0, 0.4, -35], [-1, 0.4, -43], [-1.8, 0.4, -44.5], [-5, 3.2, -46], [-3, -2.2, -66], [0, -2.2, -76], [0, -1.2, -81], [0, -1.2, -88], [0, -7, -93], [0, -7, -96.4], [0, -10, -104.5], [0, -10, -110]]) Rr(x, y, z, y === 3.2 ? { zip: 1 } : {});
  A.light(0, 3, -6, 0x8fb4ff, 10, 16); A.light(0, 3, -40, 0x8fb4ff, 10, 16); A.light(0, 1, -70, 0xff7a2a, 16, 18); A.light(0, -4, -88, 0xffc080, 12, 12);
}

// ------------------------------------------------------------------ 5. مخزن التوابل
export function m_spice(A, sp, rng) {
  // floor -> west mezzanine (L1, 4 m) by a ramp -> north mezzanine (L2, 8 m) by a second ramp; a freight
  // lift in the middle goes straight to L2. Snipers sit on high ledges (L3) you cannot reach, only shoot.
  const { w = 32, d = 32, h = 22 } = sp.size, hw = w / 2, cz = -d / 2, L1 = 4, L2 = 8, L3 = 12.5;
  A.block(0, -1, cz, w + 2, 1, d + 2, 'wood', { nav: 1 });
  A.block(0, -1, 5, 10, 1, 10, 'tile', { nav: 1 }); // the lane from the roofs
  for (const s of [-1, 1]) { A.block(s * (hw + 0.5), 0, cz, 1, h, d + 2, 'brick'); A.block(s * 4, 0, 5, 1, 8, 10, 'brick'); }
  A.block(-hw / 2 - 1.5, 0, 0.5, hw - 3, h, 1, 'brick'); A.block(hw / 2 + 1.5, 0, 0.5, hw - 3, h, 1, 'brick'); A.block(0, 4.5, 0.5, 3, h - 4.5, 1, 'brick');
  A.block(-hw / 2 - 1, 0, -d - 0.5, hw - 2, h, 1, 'brick'); A.block(hw / 2 + 1, 0, -d - 0.5, hw - 2, h, 1, 'brick'); A.block(0, L2 + 3, -d - 0.5, 2, h - L2 - 3, 1, 'brick');
  A.block(0, h, cz, w + 2, 0.6, d + 2, 'roofwood', { grp: 'roof5', ceil: 1 });
  A.block(-hw + 2.5, L1 - 0.3, -18, 5, 0.3, 28, 'wood'); // L1 west (z -4 .. -32)
  A.block(0, L2 - 0.3, -29.5, w, 0.3, 5, 'wood'); // L2 north
  A.block(hw - 2.5, L2 - 0.3, -16, 5, 0.3, 22, 'wood'); // L2 east (z -5 .. -27)
  A.ramp(-7, 0, -9.5, 3, L1, 8, -PI / 2, 'wood'); // floor -> L1, rising toward -x
  A.ramp(-hw + 1.5, L1, -23, 3, L2 - L1, 8, PI, 'wood'); // L1 -> L2, rising toward -z
  for (const [x, y, z, ww, dd] of [[-hw + 5.1, L1, -21, 0.2, 22], [-2, L2, -26.9, w - 14, 0.2], [hw - 5.1, L2, -14, 0.2, 18]]) A.block(x, y, z, ww, 1.0, dd, 'rail', { thin: 1 });
  for (const [x, z, ww, dd] of [[hw - 1.25, -11, 2.5, 6], [-hw + 1.25, -13, 2.5, 6], [8, -d + 1, 6, 2], [-9, -d + 1, 6, 2]]) A.block(x, L3 - 0.3, z, ww, 0.3, dd, 'wood');
  A.mark('elev', 0, 0, -25.3, { top: L2, w: 3.2 });
  const cols = ['red', 'yellow', 'green', 'orange'];
  for (const [x, z, s] of [[2, -10, 1.6], [8, -12, 1.4], [-3, -20, 1.8], [7, -21, 1.5], [10, -4, 1.2], [-4, -15, 1.1]]) { A.block(x, 0, z, s * 1.6, 1.0, s * 1.6, 'crate'); A.deco('pyramid', x, 1.0, z, { s, col: rng.pick(cols) }); A.box(x, 1.0 + s * 0.45, z, s * 1.1, s * 0.9, s * 1.1, 'inv'); }
  for (const [x, y, z] of [[-1, 0, -6], [5, 0, -7], [-9, 0, -20], [11, 0, -17], [-14, L1, -10], [-13, L1, -28], [13.5, L2, -12], [5, L2, -30], [-2, 0, -25], [12, 0, -28], [3, 0, -16]]) A.prop('sack', x, y, z);
  A.deco('calendar', hw - 0.05, 2.2, -4, { yaw: -PI / 2 }); A.deco('ledger', -hw + 2, L1, -26, {}); A.mark('story', hw - 0.5, 2.2, -4, { what: 'calendar' });
  A.mark('checkpoint', 0, 0, 3, { yaw: 0, id: 's0', r: 3 }); A.mark('checkpoint', -13.5, L1, -14, { yaw: PI, id: 's1', r: 3 });
  A.mark('trig', 0, 0, -3, { id: 's_in', r: 4 }); A.mark('trig', -13.5, L1, -14, { id: 's_l1', r: 5, lvl: 1 }); A.mark('trig', 0, L2, -29.5, { id: 's_top', r: 6, lvl: 1 });
  A.mark('goal', -11.5, L1 + 1, -9.5, { id: 's_lift' }); A.mark('goal', 0, L2 + 1, -d + 0.5, { id: 's_exit' });
  for (const [x, z] of [[-10, -28], [10, -6], [3, -22], [-12, -4], [12, -26]]) A.mark('spawn', x, 0, z, { tag: 's_floor' });
  for (const [x, y, z] of [[-hw + 2.5, L1, -18], [-hw + 2.5, L1, -28], [-hw + 2.5, L1, -6]]) A.mark('spawn', x, y, z, { tag: 's_l1' });
  for (const [x, y, z] of [[hw - 2.5, L2, -8], [hw - 2.5, L2, -22], [6, L2, -30], [-8, L2, -30]]) A.mark('perch', x, y, z, { tag: 's_l2' });
  for (const [x, y, z] of [[hw - 1.25, L3, -11], [-hw + 1.25, L3, -13], [8, L3, -d + 1], [-9, L3, -d + 1]]) A.mark('perch', x, y, z, { tag: 's_l3' });
  A.mark('dust', 0, 8, cz, { id: 'blast' });
  const Rs = routeHelper(A);
  for (const [x, y, z] of [[0, 0, 4], [0, 0, -4], [-2.5, 0, -9.5], [-11.8, L1, -9.5], [-14.5, L1, -14], [-14.5, L1, -18.6], [-14.5, L2, -27.5], [-2, L2, -29.5], [0, L2, -33.5]]) Rs(x, y, z);
  A.block(0, L2 - 0.3, -d - 5, 3, 0.3, 9, 'wood'); // start of the bridge toward the tower
  A.light(0, h - 2, cz, 0xffc070, 30, 30); A.light(-12, L1 + 2, -20, 0xff8a3a, 12, 12); A.light(12, L2 + 2, -12, 0xffd06a, 12, 12);
}

// ------------------------------------------------------------------ 6. برج الساعة (الزعيم)
export function m_clock(A, sp, rng) {
  const { ring = 18, low = 26, top = 28, tower = 6 } = sp.size, cz = -26, RY = 8;
  // bridge from the warehouse into the ring (local z 18 -> 8)
  A.block(0, RY - 0.3, 6, 3, 0.3, 28, 'wood'); for (const s of [-1, 1]) A.block(s * 1.6, RY, 6, 0.1, 1.0, 28, 'rail', { thin: 1 });
  // lower level: the burning market around the tower
  A.block(0, -1, cz, low * 2 + 6, 1, low * 2 + 6, 'tile', { nav: 1 });
  for (let i = 0; i < 28; i++) { const a = (i / 28) * 2 * PI, r = low + 2.5, hh = Math.abs(Math.atan2(Math.sin(a - PI / 2), Math.cos(a - PI / 2))) < 0.2 ? 6.4 : 16; A.box(Math.cos(a) * r, hh / 2, cz + Math.sin(a) * r, 4, hh, 2 * r * Math.tan(PI / 28) + 0.3, 'brick', { yaw: -a + PI }); }
  for (let i = 0; i < 9; i++) { const a = rng.range(0, 2 * PI), r = rng.range(ring - 4, low - 3); A.block(Math.cos(a) * r, 0, cz + Math.sin(a) * r, 2.6, 1.1, 1.4, 'wood', { yaw: a }); A.deco('stallburn', Math.cos(a) * r, 1.1, cz + Math.sin(a) * r, { yaw: a }); }
  // the tower and its stone foot
  for (let i = 0; i < 6; i++) A.box(0, top / 2, cz, (tower - 0.2) * 2, top, (tower - 0.2) * 2 * 0.28, 'inv', { yaw: i * PI / 6 }); // 6 crossed slabs = a dodecagon (corners at r = tower)
  A.deco('tower', 0, 0, cz, { r: tower, h: top });
  // the ring at y=7 in 8 slabs that fall one by one in phase 2
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * PI + PI / 8, rm = (tower + 0.6 + ring) / 2, wdt = 2 * ring * Math.tan(PI / 8) + 0.2;
    A.box(Math.cos(a) * rm, RY - 0.4, cz + Math.sin(a) * rm, ring - tower - 0.6, 0.8, wdt, 'stone', { yaw: -a + PI, grp: 'ring' + i, nav: 1 });
  }
  A.deco('ringrail', 0, RY, cz, { r: ring, grp: 'ringrail' });
  // spiral stair around the tower from the ground to the top (blocked by a fire gate until phase 3)
  const turns = 1.6, steps = 64;
  for (let k = 0; k < steps; k++) {
    const t = k / steps, a = PI / 2 + t * turns * 2 * PI, rise = top / steps, yt = (k + 1) * rise, r = tower + 1.25; // step k's top
    if (yt < 2.6) A.block(Math.cos(a) * r, 0, cz + Math.sin(a) * r, 2.4, yt, 1.6, 'stone', { yaw: -a + PI });
    else A.block(Math.cos(a) * r, yt - 0.3 - rise, cz + Math.sin(a) * r, 2.4, 0.3 + rise, 1.6, 'stone', { yaw: -a + PI });
  }
  const gateA = PI / 2 + (RY + 1.2) / top * turns * 2 * PI;
  A.box(Math.cos(gateA) * (tower + 1.25), RY + 2.6, cz + Math.sin(gateA) * (tower + 1.25), 2.6, 3.4, 0.4, 'inv', { yaw: -gateA, grp: 'stairgate' });
  A.deco('firegate', Math.cos(gateA) * (tower + 1.25), RY + 1.0, cz + Math.sin(gateA) * (tower + 1.25), { yaw: -gateA, grp: 'stairgate' });
  // the top: a horizontal dial whose hands sweep backwards; the 20 m clock face stands behind it
  const endA = (PI / 2 + turns * 2 * PI) % (2 * PI), holeA = endA - 0.85; // the stair comes up through a gap in the dial
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 2 * PI, da = Math.atan2(Math.sin(a - holeA), Math.cos(a - holeA)), hole = Math.abs(da) < 0.62;
    const r0 = hole ? 8.7 : tower - 0.2, r1 = 11.6, wdt = 2 * r1 * Math.tan(PI / 16) + 0.2;
    A.box(Math.cos(a) * (r0 + r1) / 2, top - 0.3, cz + Math.sin(a) * (r0 + r1) / 2, r1 - r0, 0.6, wdt, 'inv', { yaw: -a + PI, nav: 1 });
    A.box(Math.cos(a) * 11.8, top + 1.0, cz + Math.sin(a) * 11.8, 0.4, 2.0, wdt, 'inv', { yaw: -a + PI });
  }
  A.deco('dial', 0, top, cz, { r: 11.6, hole: holeA });
  A.deco('clockface', 0, top + 1, cz - 11.6, { r: 10 });
  A.mark('hands', 0, top, cz, { r: 10.5 });
  A.mark('boss', 0, RY, cz - 12, { yaw: 0 });
  A.mark('bossLow', 0, 0, cz - 15, {}); A.mark('bossTop', 0, top, cz - 4, {});
  A.mark('checkpoint', 0, RY, 4, { yaw: 0, id: 'k0', r: 3 }); A.mark('checkpoint', 0, 0, cz + 20, { yaw: PI, id: 'k1', r: 1, manual: 1 }); A.mark('checkpoint', 0, top, cz + 8, { yaw: PI, id: 'k2', r: 1, manual: 1 });
  A.mark('trig', 0, RY, -6, { id: 'k_in', r: 4 }); A.mark('trig', 0, top, cz + 8, { id: 'k_top', r: 5 });
  A.mark('goal', 0, RY + 1, cz, { id: 'k_boss' }); A.mark('goal', Math.cos(PI / 2) * (tower + 1.25), 1, cz + Math.sin(PI / 2) * (tower + 1.25), { id: 'k_stair' }); A.mark('goal', 0, top + 1, cz + 6, { id: 'k_top' });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * PI; A.mark('spawn', Math.cos(a) * 14, RY, cz + Math.sin(a) * 14, { tag: 'k_ring' }); A.mark('spawn', Math.cos(a) * 22, 0, cz + Math.sin(a) * 22, { tag: 'k_low' }); }
  for (let i = 0; i < 6; i++) { const t = (i + 1) / 7, a = PI / 2 + t * turns * 2 * PI; A.mark('spawn', Math.cos(a) * (tower + 1.25), t * top + 0.3, cz + Math.sin(a) * (tower + 1.25), { tag: 'k_stair' }); }
  const Rk = routeHelper(A);
  Rk(0, RY, 16); Rk(0, RY, 2); Rk(0, RY, -6);
  for (let k = 0; k <= 48; k++) { const t = k / 48, a = PI / 2 + t * turns * 2 * PI; Rk(Math.cos(a) * (tower + 1.25), t * top + 0.5, cz + Math.sin(a) * (tower + 1.25), { stair: 1 }); }
  Rk(0, top, cz + 8, { top: 1 });
  A.light(0, 12, cz, 0xff5a1a, 40, 40); A.light(0, top + 6, cz - 6, 0xfff4e0, 30, 30); A.light(0, 3, cz + 18, 0xff7a2a, 20, 22);
}
