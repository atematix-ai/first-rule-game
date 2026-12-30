// The city outside the cinema, joined to the square with no door between: two boulevards, the avenue and two side
// streets make a loop, and at their ends stand the gates of the five districts and the ways into the night places.
// Local origin = the far edge of the square, +z leads away from the cinema, +x is west (see data/city.json for the map).
// sp.hq.city = { open:[], done:[], places:[], night } says what each gate shows; nothing here is random but the dressing.
const PI = Math.PI;
export const GATES = [
  { id: 'd1', x: -8, z: 37, yaw: PI / 2, name: 'السوق', col: '#ff8a3a', k: 'market' }, { id: 'd2', x: 78, z: 6, yaw: -PI / 2, name: 'الأوبرا والمترو', col: '#ffcf5a', k: 'opera' },
  { id: 'd3', x: -78, z: 6, yaw: PI / 2, name: 'الميناء', col: '#4ad0ff', k: 'port' }, { id: 'd4', x: 0, z: 104, yaw: PI, name: 'برج الزجاج', col: '#bfe8ff', k: 'tower' },
  { id: 'd5', x: -78, z: 68, yaw: PI / 2, name: 'قلب النظام', col: '#b07aff', k: 'core' },
];
export const DOORS = [
  { id: 'hospital', x: 64, z: 12, yaw: PI, name: 'المستشفى', col: '#ff6a5a' }, { id: 'port', x: -64, z: 0, yaw: 0, name: 'مخازن الميناء', col: '#5ad0ff' },
  { id: 'tower', x: 78, z: 68, yaw: -PI / 2, name: 'البنك', col: '#ffe08a' }, { id: 'lab', x: -64, z: 74, yaw: PI, name: 'المعسكر', col: '#9affc0' },
];
const SIGN = ['مقهى', 'خياط', 'حلاق', 'كتب', 'أحذية', 'خبز', 'عطور', 'ساعات', 'أقمشة', 'مفاتيح', 'صور', 'عصير'], NEON = ['#ffb050', '#5affc0', '#ff7a6a', '#8ad0ff', '#ffe070'];
const TONE = ['#a89378', '#8f8a80', '#9a7f6a', '#7f8a86', '#a88a72', '#b09a86'];
// a row of buildings along one side of a street, from a to b, its fronts on the line at `at`; `skip` leaves gaps for gates and doors
function row(A, rng, axis, at, out, a, b, skip = [], hi = [9, 17]) {
  let t = a, n = 0; const yaw = axis === 'x' ? (out > 0 ? PI : 0) : (out > 0 ? -PI / 2 : PI / 2), pos = (u, d) => (axis === 'x' ? [u, at + out * d] : [at + out * d, u]);
  while (t < b - 0.3) {
    const gap = skip.find(([c, w]) => t >= c - w / 2 - 0.01 && t < c + w / 2 - 0.01); if (gap) { t = gap[0] + gap[1] / 2; continue; }
    let len = Math.min(b - t, rng.range(6, 11)); for (const [c, w] of skip) if (c - w / 2 > t) len = Math.min(len, c - w / 2 - t); if (b - t - len < 3) len = Math.min(...skip.filter(([c, w]) => c - w / 2 > t).map(([c, w]) => c - w / 2 - t), b - t);
    const h = Math.round(rng.range(...hi)), back = rng.pick([0, 0, 0.5, 0.9]), d = 8, mid = t + len / 2, [cx, cz] = pos(mid, back + d / 2), M = rng.pick(['plasterwin', 'plasterwin', 'facade', 'brickwin']);
    A.box(cx, h / 2, cz, axis === 'x' ? len : d, h, axis === 'x' ? d : len, M, { shade: rng.next(), nav: 0, ...(M === 'plasterwin' ? { col: TONE[(n * 5 + Math.floor(rng.next() * 3)) % 6] } : {}) });
    const [cxr, czr] = pos(mid, back + d / 2 - 0.1); A.box(cxr, h + 0.2, czr, axis === 'x' ? len + 0.1 : d + 0.3, 0.4, axis === 'x' ? d + 0.3 : len + 0.1, 'concrete', { nav: 0 }); // the cornice
    const put = (kind, u, y, o = {}, off = 0) => { const [x, z] = pos(u, back - off); A.deco(kind, x, y, z, { yaw, ...o }); }, wide = len > 7.5;
    if (rng.chance(0.62)) { put('shutter', mid - (wide ? 1.9 : 0), 0, { w: Math.min(3.2, len - 2), h: 2.7, col: rng.int(0, 4) }); if (rng.chance(0.5)) put('neon', mid - (wide ? 1.9 : 0), 3.35, { text: SIGN[(n * 7 + rng.int(0, 11)) % 12], col: rng.pick(NEON) }); }
    if (wide) put('window', mid + 2.2, 1.7, { lit: rng.chance(0.3) });
    for (let y = 4.1; y < h - 2.5; y += 3.3) if (rng.chance(0.42)) put('balcony', mid + rng.pick([-1.8, 0, 1.8]) * (wide ? 1 : 0.4), y, { w: Math.min(2.8, len - 1.5) }); else if (rng.chance(0.3)) put('ac', mid + rng.range(-1.5, 1.5), y + 0.6);
    t += len; n++;
  }
}
// a pavement strip with its kerb
const walk = (A, x0, x1, z0, z1) => A.block((x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, 0.1, z1 - z0, 'concrete', { col: '#8f8b82' });
// everything drawn in the gate's own frame: +z looks out at the street, x along its width
function frame(A, g) {
  const c = Math.cos(g.yaw), s = Math.sin(g.yaw), at = (x, z) => [g.x + x * c + z * s, g.z - x * s + z * c];
  return { box: (x, y, z, w, h, d, m, o = {}) => { const [a, b] = at(x, z); return A.box(a, y + h / 2, b, w, h, d, m, { nav: 0, ...o, yaw: g.yaw + (o.yaw || 0) }); }, deco: (k, x, y, z, o = {}) => { const [a, b] = at(x, z); A.deco(k, a, y, b, { ...o, yaw: g.yaw + (o.yaw || 0) }); }, light: (x, y, z, ...r) => { const [a, b] = at(x, z); A.light(a, y, b, ...r); }, mark: (t, x, z, o) => { const [a, b] = at(x, z); A.mark(t, a, 0, b, o); } };
}
const DRESS = {
  market: (F) => { for (const s of [-1, 1]) { F.deco('awning', s * 6.6, 3.1, 1.2, { w: 3, d: 2.4, col: s > 0 ? 1 : 2 }); F.deco('umbrella', s * 6.8, 0, 3, { col: s > 0 ? 2 : 4, tilt: s }); F.deco('cart', s * 6.2, 0, 2.2, { yaw: s * 0.4 }); } },
  opera: (F) => { for (const x of [-5.4, 5.4]) F.deco('column', x, 0, 1.4, { h: 7.4, r: 0.45 }); F.deco('goldrail', -8, 0, 2, { w: 4 }); F.deco('goldrail', 8, 0, 2, { w: 4 }); },
  port: (F) => { F.box(-7.6, 0, 1.4, 3.4, 2.6, 2.5, 'ribbed', { col: '#a8452c' }); F.box(-7.4, 2.6, 1.2, 3.4, 2.6, 2.5, 'ribbed', { col: '#2f6a8a' }); F.box(7.4, 0, 1.4, 3, 2.6, 2.5, 'ribbed', { col: '#3a7a4a' }); for (const x of [-4.6, 4.6]) F.deco('bollard', x, 0, 3.4); },
  tower: (F) => { for (const x of [-7.4, 7.4]) { F.box(x, 0, -0.6, 4.2, 26, 1.2, 'paint', { col: '#16222a' }); F.deco('mullions', x, 13, 0.06, { w: 4.2, h: 26 }); } F.deco('planter', -4.8, 0.3, 2.6); F.deco('planter', 4.8, 0.3, 2.6); },
  core: (F) => { F.deco('eyearch', 0, 0, 1.6, { w: 9, h: 9.4 }); for (const x of [-7, 7]) F.deco('elamp', x, 0, 2.2); },
};
function gate(A, g, st) { // st: 'shut' | 'open' | 'done'
  const F = frame(A, g), w = 7, h = 6, lit = st === 'shut' ? '#5a2a28' : g.col, stone = g.k === 'opera' ? '#b8a888' : g.k === 'tower' ? '#6a7a86' : g.k === 'core' ? '#3a3050' : '#8a7660';
  for (const s of [-1, 1]) { F.box(s * (w / 2 + 0.8), 0, 0, 1.6, h + 1.6, 1.8, 'stone', { col: stone }); F.deco('box', s * (w / 2 + 0.02), h / 2, 0.93, { w: 0.09, h, d: 0.05, col: lit, mat: 'glow' }); }
  F.box(0, h, 0, w, 1.6, 1.8, 'stone', { col: stone }); F.box(0, h + 1.6, 0, w + 4.4, 0.4, 2.2, 'stone', { col: stone });
  F.deco('neon', 0, h + 0.8, 0.92, { text: g.name, s: 1.75, steady: 1, col: st === 'shut' ? '#8a7668' : g.col });
  // behind the arch: a dark passage. Shut = barred by the ruler's red lines; open = its light on the ground; done = the rule lies broken
  F.box(0, 0, -5.2, w + 3, h + 1.6, 0.4, 'paint', { col: '#07080b' }); for (const s of [-1, 1]) F.box(s * (w / 2 + 0.3), 0, -3, 0.6, h + 1.6, 4.4, 'paint', { col: '#121218' }); F.box(0, h, -3, w + 1, 0.4, 4.4, 'paint', { col: '#0c0c10' });
  if (st === 'shut') { F.box(0, 0, -0.2, w, h, 0.3, 'inv'); for (let i = 0; i < 9; i++) F.deco('box', -w / 2 + 0.4 + i * (w - 0.8) / 8, h / 2, -0.2, { w: 0.1, h, d: 0.1, col: '#2a2c30', mat: 'metal' }); for (const y of [1.2, 2.6, 4]) F.deco('box', 0, y, -0.05, { w, h: 0.05, d: 0.05, col: '#ff3a2a', mat: 'glow' }); F.light(0, 2.6, 1.6, 0xff4030, 5, 8); }
  else { F.box(0, 0, -2.2, w, h, 0.3, 'inv'); for (const [z, k] of [[-2.4, 0.92], [-3.6, 0.74], [-4.8, 0.56]]) { const W = w * k, HH = h * k; for (const s of [-1, 1]) F.deco('box', s * W / 2, HH / 2, z, { w: 0.07, h: HH, d: 0.07, col: g.col, mat: 'glow' }); F.deco('box', 0, HH, z, { w: W, h: 0.07, d: 0.07, col: g.col, mat: 'glow' }); } for (const [z, k] of [[-1, 0.5], [-2.6, 0.7], [-4, 0.9]]) F.deco('box', 0, 0.02, z, { w: (w - 1) * k, h: 0.02, d: 0.16, col: g.col, mat: 'glow' }); F.light(0, 3.4, 1.4, parseInt(g.col.slice(1), 16), 13, 13); }
  if (st === 'done') { for (const [x, z, a, l] of [[-2.2, 1.6, 0.5, 1.8], [1.2, 2.2, -0.7, 1.4], [2.8, 1.3, 1.3, 1]]) F.deco('box', x, 0.07, z, { w: l, h: 0.1, d: 0.1, col: '#3a3c40', mat: 'metal', yaw: a }); F.deco('box', 0, h + 1.62, 1.12, { w: 2.6, h: 0.5, d: 0.05, col: '#6fcf97', mat: 'glow' }); }
  DRESS[g.k](F); F.mark('use', 0, 2.2, { id: 'gate', d: g.id, r: 4.2 });
}
function door(A, g, open) {
  const F = frame(A, g), w = 3.4, h = 3; for (const s of [-1, 1]) F.box(s * (w / 2 + 0.3), 0, 0.1, 0.6, h + 0.6, 0.8, 'concrete'); F.box(0, h, 0.1, w, 0.6, 0.8, 'concrete'); F.box(0, 0, -0.4, w, h, 0.3, open ? 'paint' : 'ribbed', { col: open ? '#0b0d10' : '#5a5f62' });
  F.box(0, h + 0.6, -0.6, 8, 11 - h, 0.8, 'plaster', { col: '#8f8a80' }); for (const s of [-1, 1]) F.box(s * (w / 2 + 1.45), 0, -0.6, 1.75, h + 0.7, 0.8, 'plaster', { col: '#8f8a80' });
  F.deco('neon', 0, h + 1.25, -0.16, { text: g.name, s: 1.35, steady: 1, col: open ? g.col : '#7a7268' }); if (open) { F.deco('strip', 0, h - 0.02, 0, { lit: 1 }); F.light(0, 2.6, 1.4, parseInt(g.col.slice(1), 16), 7, 9); }
  F.mark('use', 0, 1.8, { id: 'place', d: g.id, r: 2.8 });
}
export function b_streets(A, sp, rng) {
  const C = sp.hq?.city || { open: ['d1'], done: [], places: [] }, st = (id) => (C.done.includes(id) ? 'done' : C.open.includes(id) ? 'open' : 'shut');
  // the ground: every street its own slab, no two of them overlapping
  const road = (x0, x1, z0, z1) => A.block((x0 + x1) / 2, -1, (z0 + z1) / 2, x1 - x0, 1, z1 - z0, 'asphalt', { nav: 1 });
  road(-86, 86, 0, 12); road(-16, 8, 12, 62); road(-86, 86, 62, 74); road(-8, 8, 74, 112); for (const s of [-1, 1]) road(s * 50 - 4, s * 50 + 4, 12, 62);
  // the fronts. South side of the first boulevard: left and right of the square; the opening is the square itself
  row(A, rng, 'x', 0, -1, 21, 86); row(A, rng, 'x', 0, -1, -86, -21, [[-64, 8]]);
  row(A, rng, 'x', 12, 1, 54, 86, [[64, 8]]); row(A, rng, 'x', 12, 1, 8, 46); row(A, rng, 'x', 12, 1, -46, -8); row(A, rng, 'x', 12, 1, -86, -54);
  row(A, rng, 'z', 8, 1, 20, 54, [], [10, 19]); row(A, rng, 'z', -8, -1, 20, 54, [[37, 11.4]], [10, 19]);
  for (const s of [-1, 1]) { row(A, rng, 'z', s * 46, -s, 20, 54, [], [8, 14]); row(A, rng, 'z', s * 54, s, 20, 54, [], [8, 14]); }
  row(A, rng, 'x', 62, -1, 54, 86); row(A, rng, 'x', 62, -1, 8, 46); row(A, rng, 'x', 62, -1, -46, -8); row(A, rng, 'x', 62, -1, -86, -54);
  row(A, rng, 'x', 74, 1, 8, 86); row(A, rng, 'x', 74, 1, -86, -8, [[-64, 8]]);
  for (const s of [-1, 1]) row(A, rng, 'z', s * 8, s, 82, 104, [], [14, 24]);
  // the ends of the boulevards, behind the gates
  for (const x of [-1, 1]) for (const z of [6, 68]) for (const s of [-1, 1]) A.box(x * 82, 6, z + s * 5.55, 7, 12, 1.6, 'brick', { nav: 0 });
  for (const g of GATES) gate(A, g, st(g.id)); for (const d of DOORS) door(A, d, C.places.includes(d.id));
  // pavements, lane marks, lamps
  for (const [z0, z1] of [[0, 1.8], [10.2, 12], [62, 63.8], [72.2, 74]]) for (const [x0, x1] of z0 < 1 ? [[21, 74], [-74, -21]] : z0 < 13 || z0 < 63 ? [[54, 74], [8, 46], [-46, -8], [-74, -54]] : [[8, 74], [-74, -8]]) walk(A, x0, x1, z0, z1);
  for (const s of [-1, 1]) { walk(A, s > 0 ? 6.2 : -8, s > 0 ? 8 : -6.2, 12, s > 0 ? 62 : 31); walk(A, s > 0 ? 6.2 : -8, s > 0 ? 8 : -6.2, 74, 100); } walk(A, -8, -6.2, 43, 62);
  for (const z of [6, 68]) for (let x = -72; x <= 72; x += 6) if (Math.abs(x) > 9 && Math.abs(Math.abs(x) - 50) > 5) A.deco('box', x, 0.012, z, { w: 2.4, h: 0.012, d: 0.16, col: '#b8b2a0', mat: 'paint' });
  for (let z = 15; z <= 98; z += 6) if (z < 60 || z > 76) A.deco('box', 0, 0.012, z, { w: 0.16, h: 0.012, d: 2.4, col: '#b8b2a0', mat: 'paint' });
  const lamp = (x, z, yaw, on = 1) => { A.deco('pole', x, 0, z, { yaw }); if (on) A.light(x + Math.cos(yaw) * 1.3, 5.8, z - Math.sin(yaw) * 1.3, 0xffb868, 11, 13); };
  for (const x of [30, 58, -30, -58]) { lamp(x, 10.4, PI / 2, Math.abs(x) < 40 || C.done.length > 1); lamp(x, 63.6, -PI / 2, C.done.length > 2 || x > 0); } for (const [z, on] of [[20, 1], [52, 1]]) { lamp(6.4, z, PI, on); lamp(-6.4, z + 5, 0, on); } lamp(-6.4, 80, 0, C.done.length > 2); lamp(-6.4, 95, 0, C.done.length > 2); for (const s of [-1, 1]) lamp(s * 50 + 3.4, 37, PI, C.done.length > 0);
  // what the people left in the streets: the way is always open on one side at least
  for (const [x, z, a, c] of [[27, 2.9, PI / 2, '#8a2a2a'], [40, 9, PI / 2 + 0.05, '#2f4a6a'], [-34, 3, PI / 2, '#c8b890'], [-26, 8.8, 1.2, '#4a5a4a'], [4.9, 28, 0.03, '#6a6a70'], [-4.8, 56, 0.3, '#8a5a2a'], [48, 30, 0.1, '#3a3a40'], [-52, 44, -0.08, '#7a3a2a'], [24, 65, PI / 2, '#2a5a4a'], [-30, 70.6, PI / 2 + 0.4, '#a8a49a'], [66, 70.8, PI / 2, '#5a2a3a']]) { A.deco('car', x, 0, z, { yaw: a, col: c }); A.box(x, 0.75, z, 2, 1.5, 4.2, 'inv', { yaw: a, nav: 0 }); }
  A.deco('tram', 4.1, 0, 84, { yaw: 0.06 }); A.box(4.1, 1.5, 84, 2.8, 3, 11.6, 'inv', { yaw: 0.06, nav: 0 });
  for (const [x, z, l, a] of [[14, 7, 4, 0.4], [-16, 5, 4, -0.3], [2.5, 46, 3.4, 0.2], [-50.5, 22, 3, 0.1], [36, 68.5, 4, -0.2], [-46, 66, 4, 0.5]]) A.block(x, 0, z, l, 1.05, 0.5, 'concrete', { yaw: a, nav: 0 });
  for (const [x, z] of [[12, 3.4], [-40, 8.6], [5, 40], [52.6, 50], [60, 65.4], [-20, 71]]) A.deco('litter', x, 0, z, { r: 2.6 });
  for (const [x, z, a] of [[32, 1.1, 0], [-12, 11.2, PI], [7.2, 33, -PI / 2], [-40, 63, 0]]) { A.deco('kiosk', x, 0, z, { yaw: a }); A.box(x, 1.25, z, a % PI ? 1.8 : 2.6, 2.5, a % PI ? 2.6 : 1.8, 'inv', { nav: 0 }); }
  A.deco('stringlights', 0, 7.5, 24, { w: 15.6 }); A.deco('stringlights', 0, 7.2, 31, { w: 15.6 }); A.deco('laundry', 50, 6.5, 26, { w: 8 }); A.deco('laundry', -50, 7, 33, { w: 8 }); A.deco('laundry', 0, 9, 58, { w: 15.6 });
  A.deco('watertower', 30, 14, 34, { h: 6 }); A.deco('crane', -96, 0, -14, { h: 26, boom: 24, yaw: 0.6 });
  // people of the cinema who come out by day stand here (baselife.js)
  for (const [id, x, z] of [['st_cafe', 12.5, 4.6], ['st_corner', -11, 9.2], ['st_tram', -4.6, 86], ['st_market', -4.4, 33.5], ['st_kiosk', 32, 3.2], ['st_wall', 6, 24]]) A.mark('spot', x, 0, z, { id });
}
