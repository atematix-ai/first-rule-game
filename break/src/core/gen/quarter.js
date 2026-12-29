// The quarter behind the cinema, searched at night. Origin = the cinema's back door; the street runs to -z.
// Six places you can walk into, each with its own floor plan and its own kind of loot:
//   the pharmacy (left, near)   the grocery (right, near)   the flats, two floors (left, middle)
//   the workshop (right, middle) the school (left, far)      the checkpoint yard (right, far)
// The layout is hand-laid and never random; only what is inside the drawers changes from night to night.
// Marks: loot{kind,place}  task{set}  den{} patrol{k}  dropzone{}  secret{id}  home{}
export const PI = Math.PI, H = 3.4, T = 0.3;

// a wall along x or z with doorways and broken windows cut out. gaps: [centre, 'd'|'w', width?]
export function wall(A, axis, at, from, to, y, mat, gaps = [], o = {}) {
  if (mat.includes('#')) { const k = mat.indexOf('#'); o = { ...o, col: mat.slice(k) }; mat = mat.slice(0, k); } // 'plaster#aabbcc': one paint colour for the whole wall
  const seg = (a, b, y0, h) => { if (b - a < 0.05) return; axis === 'x' ? A.box((a + b) / 2, y0 + h / 2, at, b - a, h, T, mat, o) : A.box(at, y0 + h / 2, (a + b) / 2, T, h, b - a, mat, o); };
  let p = from;
  for (const [c, k, w = k === 'd' ? 1.8 : 1.7] of [...gaps].sort((a, b) => a[0] - b[0])) {
    const a = c - w / 2, b = c + w / 2; seg(p, a, y, H); A.deco('gapframe', axis === 'x' ? c : at, y, axis === 'x' ? at : c, { yaw: axis === 'x' ? 0 : PI / 2, w, k, t: T, up: 'street' });
    if (k === 'd') seg(a, b, y + 2.4, H - 2.4); else { seg(a, b, y, 1.0); seg(a, b, y + 2.3, H - 2.3); }
    p = b;
  }
  seg(p, to, y, H);
}
// four walls, a floor finish and a ceiling; upper = metres of building above
export function house(A, x0, x1, z0, z1, y, mat, g, o = {}) {
  wall(A, 'x', z1 - T / 2, x0, x1, y, mat, g.s); wall(A, 'x', z0 + T / 2, x0, x1, y, mat, g.n);
  wall(A, 'z', x0 + T / 2, z0 + T, z1 - T, y, mat, g.w); wall(A, 'z', x1 - T / 2, z0 + T, z1 - T, y, mat, g.e);
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
  if (y === 0) A.box(cx, 0.01, cz, w - T * 2, 0.02, d - T * 2, (o.floor || 'tile') + '_in', { nav: 0 });
  if (!o.open) A.box(cx, y + H + 0.15, cz, w, T, d, 'concrete', { nav: 0 });
  if (o.upper) A.box(cx, y + H + 0.3 + o.upper / 2, cz, w, o.upper, d, 'facade', { nav: 0 });
  A.deco('housetrim', cx, y, cz, { w, d, h: H, tall: o.open ? 0 : o.upper || 0, up: 'street' });
  if (!o.open) for (let x = x0 + 3; x < x1 - 1.5; x += 5.5) for (let z = z0 + 3; z < z1 - 1.5; z += 5.5) A.deco('strip', x, y + H - 0.01, z, { lit: Math.abs(Math.sin(x * 7.3 + z * 3.1)) > 0.86, up: 'street' });
}
export function loot(A, kind, x, z, yaw, place, y = 0) {
  const S = { crate: [1, 0.8, 0.8], drawer: [1.1, 0.9, 0.55], fridge: [0.8, 1.8, 0.75], shelf: [1.8, 1.9, 0.5], cabinet: [1.0, 1.9, 0.45], register: [0.6, 1.25, 0.6], toolbox: [1.1, 0.95, 0.6], locker: [0.9, 1.95, 0.55], safe: [0.8, 0.95, 0.75], drop: [1.4, 0.9, 1.0] }[kind];
  if (kind !== 'drop') A.box(x, y + S[1] / 2, z, S[0], S[1], S[2], 'inv', { yaw, nav: 0 });
  A.mark('loot', x, y, z, { kind, yaw, place, size: S });
}

export function c_quarter(A, sp, rng) {
  A.block(0, -1, -40, 64, 1, 92, 'asphalt', { nav: 1 });
  // the edge of the searchable quarter: tall fronts all round, no way out but the cinema door
  for (const s of [-1, 1]) for (const [z, d] of [[-10, 24], [-34, 24], [-58, 24], [-78, 16]]) A.box(s * 31, 7 + rng.range(0, 3), z, 4, 14 + rng.range(0, 3), d, 'facade');
  A.box(0, 8, -85, 66, 16, 4, 'facade');
  for (const s of [-1, 1]) A.box(s * 17.5, 6, 3.6, 30, 12, 3, 'plaster', { col: '#7a5a48' });
  A.box(0, 8.1, 3.6, 5, 7.8, 3, 'plaster', { col: '#7a5a48' }); A.box(0, 2.1, 4.6, 5, 4.2, 0.6, 'wood', { col: '#4a2a1a' });
  A.deco('neon', 0, 4.9, 2.05, { yaw: PI, text: 'سينما النصر', col: '#ffb050' }); A.light(0, 4, 0, 0xffc070, 9, 12);
  A.mark('home', 0, 0, 0.4, { r: 4.5 });

  // ---- 1. the pharmacy: counter, shelves, a doctor's room, and a store hidden behind a cabinet
  house(A, -23, -7, -22, -8, 0, 'plaster', { e: [[-11, 'd'], [-15, 'w'], [-18.5, 'w']], w: [[-19.5, 'd']], s: [], n: [[-12, 'w']] }, { upper: 7 });
  wall(A, 'z', -15.5, -21.7, -8.3, 0, 'plaster', [[-17.5, 'd', 1.5]]); wall(A, 'x', -13.2, -22.7, -15.65, 0, 'plaster', [[-20.4, 'd', 1.5]]);
  A.block(-11.2, 0, -14.2, 0.8, 1.05, 5.4, 'wood', { nav: 0 }); A.block(-9.8, 0, -20.3, 3, 1.9, 0.6, 'metal', { nav: 0 }); // counter, a stand
  A.block(-19.4, 0, -18, 2.1, 0.75, 1.0, 'metal', { col: '#c8d0d4', nav: 0 }); // the examination table
  loot(A, 'cabinet', -15.1, -10.2, -PI / 2, 'clinic'); loot(A, 'cabinet', -15.1, -13.2, -PI / 2, 'clinic'); loot(A, 'register', -11.2, -10.8, PI / 2, 'clinic');
  loot(A, 'drawer', -22.3, -15.4, PI / 2, 'clinic'); loot(A, 'cabinet', -18, -21.3, 0, 'clinic');
  // the hidden store: its only way in is behind the loose panel in the doctor's room
  A.box(-20.4, 1.2, -13.2, 1.5, 2.4, 0.5, 'inv', { grp: 'secret0', see: 1 }); A.mark('secret', -20.4, 0, -13.2, { id: 'secret0', yaw: 0 });
  loot(A, 'safe', -22.1, -9.2, PI / 2, 'clinic'); loot(A, 'cabinet', -18, -8.6, PI, 'clinic');
  A.deco('neon', -6.9, 3.0, -13, { yaw: PI / 2, text: 'صيدلية', col: '#5affa0' }); A.light(-6, 3, -13, 0x5affa0, 5, 8); A.light(-11, 2.8, -15, 0xcfe8ff, 5, 8);

  // ---- 2. the grocery: three aisles and a cold room at the back
  house(A, 7, 23, -22, -8, 0, 'plaster', { w: [[-15, 'd', 2.6], [-10.5, 'w'], [-19.5, 'w']], e: [[-10, 'd']], s: [], n: [[15, 'w']] }, { upper: 9 });
  wall(A, 'z', 18.2, -21.7, -8.3, 0, 'plaster', [[-15, 'd', 1.6]]);
  for (const z of [-11.4, -18.6]) A.block(13, 0, z, 6.5, 1.8, 0.7, 'metal', { nav: 0 }); A.block(9, 0, -19.4, 1, 1.05, 3, 'wood', { nav: 0 });
  loot(A, 'shelf', 12, -8.7, PI, 'shop'); loot(A, 'shelf', 14.8, -21.3, 0, 'shop'); loot(A, 'shelf', 13, -15, 0, 'shop'); loot(A, 'register', 9, -17.4, -PI / 2, 'shop');
  loot(A, 'fridge', 20.4, -21.2, 0, 'shop'); loot(A, 'fridge', 21.6, -21.2, 0, 'shop'); loot(A, 'crate', 21.8, -14, 0.2, 'shop'); loot(A, 'crate', 20, -9.2, 1.4, 'shop');
  A.deco('neon', 6.9, 3.0, -11, { yaw: -PI / 2, text: 'بقالة', col: '#ffd040' }); A.light(6, 3, -12, 0xffd070, 5, 8); A.light(20.5, 2.8, -15, 0xa8d8ff, 5, 7);

  // ---- 3. the flats: two floors, a stair inside, a way out over the grocery alley
  house(A, -23, -7, -46, -30, 0, 'brick', { e: [[-38, 'd'], [-33, 'w'], [-43, 'w']], w: [[-33, 'd']], s: [], n: [] }, { open: 1, floor: 'wood' });
  wall(A, 'z', -14, -45.7, -30.3, 0, 'plaster', [[-36, 'd'], [-43, 'd']]); wall(A, 'x', -39.6, -13.85, -7.3, 0, 'plaster', []);
  // the stair climbs toward -z along the back wall; its opening is left out of the upper floor
  A.ramp(-21.6, 0, -40.2, 1.9, H + 0.3, 7, 0, 'wood_in', { nav: 1 });
  A.block(-13.45, H, -38, 12.9, 0.3, 16, 'wood_in', { nav: 1 }); A.block(-21.45, H, -33.35, 3.1, 0.3, 6.7, 'wood_in', { nav: 1 }); A.block(-21.45, H, -44.85, 3.1, 0.3, 2.3, 'wood_in', { nav: 1 });
  A.box(-20.1, H + 0.8, -40.2, 0.1, 1.0, 7, 'metal', { nav: 0 });
  house(A, -23, -7, -46, -30, H + 0.3, 'brick', { e: [[-33, 'w'], [-37, 'w'], [-43, 'w']], w: [], s: [[-11, 'w']], n: [[-16, 'w']] }, { upper: 6 });
  wall(A, 'x', -37.6, -19.4, -7.3, H + 0.3, 'plaster', [[-12, 'd'], [-17.5, 'd']]);
  loot(A, 'fridge', -8.2, -31, PI, 'flats'); loot(A, 'drawer', -12.6, -31.2, PI, 'flats'); loot(A, 'drawer', -13.4, -45.2, 0, 'flats'); loot(A, 'shelf', -9.2, -45.3, 0, 'flats'); loot(A, 'drawer', -16.4, -30.8, PI, 'flats');
  loot(A, 'drawer', -8, -31.6, -PI / 2, 'flats', H + 0.3); loot(A, 'shelf', -15, -30.8, PI, 'flats', H + 0.3); loot(A, 'cabinet', -9, -45.4, 0, 'flats', H + 0.3); loot(A, 'safe', -13.6, -45.2, 0, 'flats', H + 0.3); loot(A, 'fridge', -18.4, -45.2, 0, 'flats', H + 0.3);
  A.light(-10, 2.6, -34, 0xffa860, 6, 8); A.light(-13, 6, -41, 0xffb878, 6, 8);

  // ---- 4. the workshop: a big shutter door, a car on the lift, tool walls
  house(A, 7, 23, -46, -30, 0, 'brick', { w: [[-37, 'd', 4]], e: [[-43, 'd']], s: [[19, 'w']], n: [] }, { upper: 4, floor: 'concrete' });
  A.prop('car', 14, 0, -36.5, { yaw: PI / 2 }); A.block(20.6, 0, -32.4, 3.6, 0.95, 1.1, 'metal', { nav: 0 }); A.block(10, 0, -44.6, 4, 0.95, 1.1, 'wood', { nav: 0 });
  loot(A, 'toolbox', 17, -30.9, PI, 'garage'); loot(A, 'toolbox', 22.2, -36, -PI / 2, 'garage'); loot(A, 'crate', 8.4, -31.6, 0.3, 'garage'); loot(A, 'toolbox', 14, -45, 0, 'garage'); loot(A, 'crate', 20.4, -40.2, 0.9, 'garage');
  A.prop('barrel', 8.2, 0, -42); A.prop('barrel', 18.6, 0, -44.8); A.light(14, 3, -38, 0xffe0b0, 9, 11);
  A.deco('neon', 6.9, 3.4, -41.5, { yaw: -PI / 2, text: 'ورشة', col: '#ff7a3a' });

  // ---- 5. the school: a corridor and three classrooms
  house(A, -23, -7, -74, -56, 0, 'plaster', { e: [[-65, 'd', 2.4], [-59, 'w'], [-71, 'w']], s: [[-20, 'd']], w: [], n: [] }, { upper: 4 });
  wall(A, 'z', -12, -73.7, -56.3, 0, 'plaster', [[-59.5, 'd'], [-65, 'd'], [-71, 'd']]); for (const z of [-62, -68]) wall(A, 'x', z, -22.7, -12.15, 0, 'plaster', z === -68 ? [[-21, 'd']] : []);
  for (const z of [-59, -65, -71]) for (const x of [-19.2, -16.2]) { A.block(x, 0, z, 1.3, 0.75, 0.7, 'wood', { nav: 0 }); A.block(x, 0, z + 1.6, 1.3, 0.75, 0.7, 'wood', { nav: 0 }); }
  loot(A, 'locker', -7.9, -57.2, -PI / 2, 'school'); loot(A, 'drawer', -22.2, -59.4, PI / 2, 'school'); loot(A, 'shelf', -17, -61.4, 0, 'school'); loot(A, 'drawer', -22.2, -65, PI / 2, 'school'); loot(A, 'cabinet', -13, -73.3, 0, 'school'); loot(A, 'shelf', -18, -73.2, 0, 'school');
  A.light(-9.5, 2.8, -65, 0xbfd8ff, 6, 9);

  // ---- 6. the checkpoint: a fenced yard, a tower, the lockers and the arms safe inside the hut
  for (const [x, z, w, d] of [[7.4, -59.5, 0.4, 7], [7.4, -71.5, 0.4, 7], [15.5, -75, 16.5, 0.4], [10.5, -56, 6.2, 0.4], [20.5, -56, 5.8, 0.4]]) A.block(x, 0, z, w, 2.2, d, 'concrete', { nav: 0 });
  for (const [x, z, a] of [[10.5, -61, 0.2], [10.5, -69.5, -0.2], [5, -66, 1.5]]) A.block(x, 0, z, 3.4, 1.05, 0.9, 'fabric', { yaw: a, col: '#7a6a4a', nav: 0 });
  house(A, 15, 23.4, -73, -63, 0, 'concrete', { w: [[-68, 'd']], s: [[20, 'w']], n: [], e: [] }, { upper: 0.4 });
  loot(A, 'locker', 22.7, -65, -PI / 2, 'post'); loot(A, 'locker', 22.7, -66.4, -PI / 2, 'post'); loot(A, 'locker', 16.4, -72.4, 0, 'post'); loot(A, 'safe', 22.3, -72, -PI / 2, 'post'); loot(A, 'crate', 12, -58, 0.4, 'post'); loot(A, 'crate', 13, -73.6, 0.1, 'post');
  A.light(12, 5, -64, 0xff5a4a, 14, 14); A.light(19, 2.8, -68, 0xffe8c0, 6, 8); A.deco('pole', 9, 0, -57.4, {}); A.prop('barrel', 13.6, 0, -71);

  // ---- the street: burnt cars, low walls, lamps (some still lit)
  for (const [x, z, a] of [[-3.4, -14, 0.2], [3.2, -27, -0.4], [-2.6, -44, 1.2], [2.8, -60, 0.1], [14, -51.6, 1.5]]) A.prop('car', x, 0, z, { yaw: a });
  for (const [x, z, a] of [[1.6, -36, 0.4], [-3.2, -52, -0.2], [-16, -51, 0.1], [3.4, -70, 0.5]]) A.block(x, 0, z, 3, 1.05, 0.5, 'concrete', { yaw: a, nav: 0 });
  for (const [x, z, on] of [[-5.8, -5, 1], [5.8, -25, 1], [-5.8, -48, 0], [5.8, -54, 1], [-5.8, -76, 1], [26, -26, 1], [-26, -52, 1]]) { A.deco('pole', x, 0, z, { yaw: x > 0 ? PI : 0 }); if (on) A.light(x - Math.sign(x) * 1.2, 5.8, z, 0xffb060, 11, 13); }
  loot(A, 'crate', -27, -40, 0.2, 'street'); loot(A, 'crate', 27, -20, 1.2, 'street'); loot(A, 'crate', -4.6, -79.5, 0.5, 'street'); loot(A, 'toolbox', 27.4, -60, -PI / 2, 'street');
  for (const [x, z] of [[0, -33], [-2, -78], [25.6, -50], [-25.8, -27]]) A.mark('dropzone', x, 0, z, {});
  for (const [x, z] of [[0, -33], [-2, -78], [25.6, -50], [-25.8, -27]]) A.mark('loot', x, 0, z, { kind: 'drop', yaw: 0.4, place: 'street', size: [1.4, 0.9, 1] });

  // ---- tonight's side job: three places for each kind (radio parts, antennas to cut), and where a survivor may hide
  for (const [set, L] of Object.entries({
    radio: [[-17.2, 0, -20], [-16.4, H + 0.3, -44], [20.8, 0, -44.6]], cut: [[25.8, 0, -36], [-25.8, 0, -61], [10.2, 0, -73]], save: [[-21, 0, -72.4], [21.6, 0, -11.4], [-9, H + 0.3, -36.6]],
  })) L.forEach(([x, y, z], k) => A.mark('task', x, y, z, { set, k }));

  // where the clones are when the night starts, and the streets they walk
  for (const [x, z, y = 0] of [[-20, -19], [-12.5, -20], [15, -13], [20.6, -18], [-10, -36], [-17, -34], [-11, -42, H + 0.3], [12, -41], [19, -38], [-9.6, -70], [-17, -64], [-20, -70], [12, -66], [19, -70], [17, -66], [11, -59]]) A.mark('den', x, y, z, {});
  [[0, -22], [0, -40], [0, -52], [-18, -52], [-25.6, -44], [-25.6, -27], [-14, -27], [0, -52], [18, -52], [25.6, -44], [25.6, -27], [14, -27], [0, -64], [0, -76], [-14, -78], [14, -78]].forEach(([x, z], k) => A.mark('patrol', x, 0, z, { k, loop: k < 7 ? 0 : k < 12 ? 1 : 2 }));
  for (const [x, z] of [[-25.6, -78], [25.6, -79], [0, -80], [-25.6, -52], [25.6, -52]]) A.mark('spawn', x, 0, z, { tag: 'edge' });
  A.mark('player', 0, 0, -1, { yaw: 0 }); A.mark('player', 1.4, 0, 0.6, { yaw: 0 }); A.mark('player', -1.4, 0, 0.6, { yaw: 0 }); A.mark('player', 0, 0, 1.2, { yaw: 0 }); A.mark('checkpoint', 0, 0, 0.4, { yaw: 0, r: 2 });
}
