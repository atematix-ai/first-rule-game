// The base: «سينما النصر», an abandoned cinema the four friends make into a home, and the square in
// front of it, where the clones come at night. The hall grows with progress (sp.stage = districts done):
// stage 1 a dusty camp and Nour's bench, 2 string lights and a split team, 3 Abu Yassin's kitchen and the
// balcony garden, 4 everything lit. The square (b_plaza) is shared by the base and the nights; with
// sp.defend it gets the build pads, the spawn mouths and the door the clones try to break.
const PI = Math.PI;
const WOOD = '#5a3a26', PLASTER = '#b8a68c', RED = '#6a1a1e';

export function b_hall(A, sp, rng) {
  const { w = 24, d = 34, h = 11 } = sp.size, hw = w / 2, st = sp.stage ?? 4, HQ = { clinic: 0, gate: 0, radio: 0, kitchen: 0, forge: 0, stall: 0, ...sp.hq };
  // the room: floor rakes down toward the screen (a ramp of rows), stage at the far end (-z)
  A.block(0, -1, -d / 2, w + 1, 1, d + 1, 'wood', { nav: 1, col: '#4a3222' });
  for (const s of [-1, 1]) A.box(s * (hw + 0.5), h / 2, -d / 2, 1, h, d + 1, 'paint', { col: '#2a1612' });
  A.box(0, h / 2, -d - 0.5, w + 2, h, 1, 'paint', { col: '#2a1612' });
  A.box(0, h + 0.5, -d / 2, w + 2, 1, d + 1, 'paint', { col: '#1a1210' });
  // the old cinema's walls: wood wainscot, crimson fabric panels between gilded pilasters, sconces, a cornice
  for (const s of [-1, 1]) A.deco('cinemawall', s * hw, 0, -d / 2, { yaw: -s * PI / 2, len: d, h, lit: st >= 1, sconces: [-12, -4, 4, 12] });
  for (const z of [-26, -10]) for (const s of [-1, 1]) A.light(s * (hw - 0.6), 3.2, z, 0xffb070, st >= 1 ? 6 : 2.5, 7);
  // front wall with the doorway to the square (z = 0)
  A.box(-(hw + 2) / 2 - 0.5, h / 2, 0.5, hw - 1, h, 1, 'brick'); A.box((hw + 2) / 2 + 0.5, h / 2, 0.5, hw - 1, h, 1, 'brick');
  A.box(0, (h + 4.2) / 2, 0.5, 4, h - 4.2, 1, 'brick');
  for (const s of [-1, 1]) A.deco('cinemawall', s * (hw + 2) / 2, 0, -0.02, { yaw: PI, len: hw - 2, h, lit: st >= 1, sconces: [s * -1.5] });
  // the stage and the screen
  A.block(0, 0, -d + 3, w - 2, 1.1, 5, 'wood', { col: '#3a261a' });
  for (let i = 0; i < 4; i++) A.block(0, 0, -d + 5.8 + i * 0.4, 5, 0.27 * (i + 1) > 1.1 ? 1.1 : 0.27 * (4 - i), 0.4, 'wood', { col: '#3a261a' });
  A.deco('screen', 0, 1.6, -d + 0.8, { w: 14, h: 6.5, stage: st });
  A.deco('curtain', -9.5, 1.1, -d + 1.2, { w: 5, h: 8.5 }); A.deco('curtain', 9.5, 1.1, -d + 1.2, { w: 5, h: 8.5 });
  A.mark('use', 0, 1.1, -d + 6.2, { id: 'screen', r: 3.2, label: 'الشاشة: اختر حيًّا' });
  // rows of red seats (some broken, some cleared away for the camp)
  for (let r = 0; r < 7; r++) {
    const z = -d + 10 + r * 2.6;
    for (const s of [-1, 1]) {
      if (st >= 1 && s === 1 && r >= 4) continue; // the camp took these rows
      A.deco('seats', s * 6, 0, z, { n: 9, yaw: 0, broken: (r * 3 + (s > 0 ? 1 : 0)) % 5 === 0 });
      A.box(s * 6, 0.5, z, 6, 1, 0.9, 'inv', { see: 1 });
    }
  }
  // the camp: bedrolls, a low table, a lamp; where they sleep
  A.deco('camp', 6, 0, -6, { yaw: PI / 2 });
  A.deco('lamp', 4.2, 0, -4.2, { col: '#ffcf8a' }); A.light(4.2, 1.6, -4.2, 0xffb070, 10, 9, { grp: 'roomwarm' });
  // Nour's bench (the upgrade tree), on the left by the wall
  A.deco('bench', -hw + 1.6, 0, -12, { yaw: PI / 2, stage: st });
  A.mark('use', -hw + 3.2, 0, -12, { id: 'bench', r: 2.6, label: 'طاولة نور: شجرة التطوير' });
  A.light(-hw + 2, 2.4, -12, 0xbfe0ff, 8, 7);
  // stage 2+: string lights over the seats
  if (st >= 2) for (let i = 0; i < 5; i++) A.deco('stringlights', 0, h - 2 - (i % 2) * 0.6, -d + 8 + i * 5.5, { w: w - 2 });
  // stage 3+: Abu Yassin's kitchen in the corner by the door, and the balcony garden
  if (st >= 3 || HQ.kitchen > 0) { A.deco('kitchen', -hw + 2.4, 0, -3.4, { yaw: PI / 2 }); A.light(-hw + 2.5, 2.2, -3.2, 0xffa860, 12, 8); }
  // the projection booth over the entrance (a balcony at 4.4 m) with the projector's beam to the screen
  A.block(0, 4.0, -3, w, 0.4, 6, 'wood', { col: '#3a261a' });
  A.deco('railing', 0, 4.4, -6.05, { w: w - 1 });
  A.box(0, 4.9, -6.05, w, 1, 0.2, 'inv', { see: 1 });
  for (const s of [-1, 1]) A.ramp(s * (hw - 1.6), 0, -9.5, 3, 4.4, 7, PI, 'wood', { col: WOOD, nav: 1 });
  A.deco('projector', 0, 4.4, -1.6, { on: st >= 1 });
  if (st >= 1) A.deco('beam', 0, 5.6, -2.2, { to: [0, 4.6, -d + 0.9], col: st >= 4 ? '#fff2d0' : '#d8e8ff' });
  if (st >= 3) for (let i = 0; i < 5; i++) A.deco('pottedplant', -hw + 3 + i * 4.5, 4.4, -5.5, { seed: i });
  // the door to the night (shown only when a night is waiting: the base UI decides)
  A.mark('use', 0, 0, -1.6, { id: 'door', r: 2.4, label: 'الباب: اخرج إلى الساحة' });
  // the table with the quarter's map: the survival loop starts here
  A.block(5.4, 0, -1.1, 2.4, 0.9, 1.1, 'wood', { col: '#4a2f1c' }); A.box(5.4, 0.915, -1.1, 1.9, 0.02, 0.8, 'paint', { col: '#d8c8a0' }); A.box(5.0, 0.93, -1.0, 0.5, 0.01, 0.06, 'paint', { col: '#b03020' }); A.box(5.8, 0.93, -1.3, 0.06, 0.01, 0.4, 'paint', { col: '#b03020' });
  A.mark('use', 5.4, 0, -2.4, { id: 'map', r: 1.9, label: 'خريطة الحي: الليل والنهار' });
  // the stations (phase 6): each fills up with its level
  const use = (id, x, y, z, label, r = 2) => A.mark('use', x, y, z, { id, r, label, st: id });
  A.deco('clinic', 5.6, 0, -11.6, { yaw: 0, lv: HQ.clinic }); A.box(5, 0.35, -11.6, 2.4, 0.7, 1.9, 'inv', { see: 1 }); use('clinic', 5.4, 0, -9.9, 'العيادة'); if (HQ.clinic) A.light(5.4, 2.6, -11.4, 0xd8f0ff, 5, 5);
  A.deco('gunrack', -6.4, 0, -0.34, { yaw: PI, n: Math.max(1, st) }); use('rack', -6.4, 0, -1.4, 'مخزن السلاح: عتادك'); A.light(-6.4, 2.8, -1.6, 0xffd8a0, 4, 5);
  A.deco('jobboard', -3.5, 0, -0.34, { yaw: PI }); use('board', -3.4, 0, -1.4, 'لوحة المهام', 1.7);
  A.deco('stall', 10.4, 0, -3.2, { yaw: -PI / 2, lv: HQ.stall }); A.box(10.1, 0.5, -3.2, 0.9, 1, 2.7, 'inv', { see: 1 }); use('stall', 8.8, 0, -3.2, 'ركن التاجر'); A.light(9.8, 2.2, -3.2, 0xffb868, HQ.stall ? 6 : 3, 5);
  A.deco('radiodesk', -8, 1.1, -d + 2.2, { yaw: 0, lv: HQ.radio }); A.box(-8, 1.6, -d + 2.2, 2.2, 1, 0.8, 'inv', { see: 1 }); use('radio', -8, 1.1, -d + 3.5, 'غرفة الراديو'); A.light(-8, 3, -d + 3, 0xffc890, HQ.radio ? 6 : 3, 6);
  A.deco('forge', 8, 1.1, -d + 2, { yaw: 0, lv: HQ.forge }); A.box(8, 1.5, -d + 2, 1.2, 0.8, 0.8, 'inv', { see: 1 }); if (HQ.forge) A.box(6.6, 2, -d + 1.8, 1.2, 1.8, 0.9, 'inv', { see: 1 }); use('forge', 8, 1.1, -d + 3.5, 'الورشة'); A.light(7, 2.6, -d + 3, 0xff9050, HQ.forge ? 9 : 3, 6);
  // the storeroom shelves by the left wall show what is in the stash; the endings already lived hang on the right wall
  A.deco('store', -hw + 0.75, 0, -18.4, { yaw: PI / 2, g: sp.hq?.goods }); A.box(-hw + 0.7, 1, -18.4, 0.8, 2, 4, 'inv', { see: 1 }); use('store', -hw + 1.8, 0, -18.4, 'المخزن: موارد الفريق'); A.light(-hw + 1.6, 2.7, -18.4, 0xffd8a0, 4, 5);
  Object.entries(sp.hq?.ch || {}).forEach(([id, c], i) => A.deco('decision', hw - 0.1, 2.05, -13.6 - i * 2.1, { yaw: -PI / 2, id: id + c })); // what the team decided at the end of each story
  (sp.hq?.ends || []).forEach((id, i) => A.deco('endbanner', hw - 0.12, 7.6, -17 - i * 3.2, { yaw: -PI / 2, id }));
  // stools where people sit round the lamp, and boards over the threshold
  for (const [x, z] of [[5, -7.5], [7.4, -4.6], [8.6, -7.4]]) A.deco('box', x, 0.21, z, { w: 0.46, h: 0.42, d: 0.42, col: '#6a4a30', mat: 'crate', yaw: x });
  A.deco('box', 0, 0.006, -1.6, { w: 23.8, h: 0.012, d: 3.3, col: '#4a3222', mat: 'wood' });
  A.deco('trophies', 0, 1.1, -d + 5.05, { n: HQ.done ?? st });
  // warm practical lights
  A.light(0, h - 1, -d / 2, 0xffc890, st >= 2 ? 40 : 28, 30, { grp: 'roomwarm' }); A.light(0, 3, -14, 0xffa870, 10, 14);
  A.light(0, 6, -d + 4, 0xfff0d0, 18, 16);
  A.mark('player', 0, 0, -4, { yaw: 0 }); A.mark('checkpoint', 0, 0, -4, { yaw: 0, r: 2 });
  // where the people of the base stand, sit and argue (renderer + base UI read these)
  const spots = { bench: [-hw + 3, 0, -12.6], bench2: [-hw + 3.6, 0, -10.8], camp: [5, 0, -7.5], camp2: [7.4, 0, -4.6], seats: [-6, 0, -18], screen: [-2.4, 1.1, -d + 4.2], screen2: [2.2, 1.1, -d + 4.4], kitchen: [-hw + 3.4, 0, -3.4], kitchen2: [-hw + 4.6, 0, -5.2], booth: [3, 4.4, -3.4], door: [1.6, 0, -2.2], clinic: [7.4, 0, -10.4], rack: [-5, 0, -2], stall: [11.3, 0, -3.2], radio: [-6.6, 1.1, -d + 3.2], forge: [9.2, 1.1, -d + 3.1], aisle: [0, 0, -12], aisle2: [-1, 0, -20], aisle3: [1.4, 0, -7], front: [2, 0, -26], fire: [8.6, 0, -7.4] };
  for (const [id, p] of Object.entries(spots)) A.mark('spot', p[0], p[1], p[2], { id });
}

export function b_plaza(A, sp, rng) {
  const { w = 34, d = 40 } = sp.size, hw = w / 2, defend = !!sp.defend, st = sp.stage ?? 4;
  A.block(0, -1, d / 2, w + 8, 1, d + 8, 'asphalt', { nav: 1 });
  // the cinema facade behind the door (z = 0): tall, with the marquee and the sign
  for (const s of [-1, 1]) A.box(s * (hw + 4) / 2 + s, 8, -0.6, hw + 2, 16, 1.2, 'plaster', { col: '#7a5a48' }); // the door gap is x -2..2, 4.2 high
  A.box(0, 10.1, -0.6, 4, 11.8, 1.2, 'plaster', { col: '#7a5a48' });
  A.deco('cinemafront', 0, 0, 0.05, { stage: st, w: 18 });
  if (defend) A.box(0, 2.1, 0.1, 4.2, 4.2, 0.6, 'wood', { struct: 'door', col: '#4a2a1a' }); // the door they try to break
  // the buildings left and right, with an alley mouth on each side at z 22..27
  for (const s of [-1, 1]) {
    A.box(s * (hw + 3), 7, 11, 6, 14, 22, 'facade'); A.box(s * (hw + 3), 7, 34.5, 6, 14, 15, 'facade');
    A.box(s * (hw + 7), 6, 24.5, 2, 12, 5, 'brick'); // the alley's back
    A.block(s * (hw + 3.5), -1, 24.5, 8, 1, 5.2, 'asphalt', { nav: 1 }); // the alley's floor
    for (const [z, y] of [[4.5, 4], [12, 7.3], [17.5, 4], [31, 7.3], [38, 4]]) A.deco('balcony', s * hw, y, z, { yaw: -s * PI / 2, w: 2.6 });
    for (const [z, y] of [[8, 5.5], [14.5, 9], [33.5, 5.5], [36.5, 12]]) A.deco('ac', s * hw, y, z, { yaw: -s * PI / 2 });
    A.deco('shutter', s * (hw - 0.05), 0, 6, { yaw: -s * PI / 2, w: 3.4, col: s > 0 ? 1 : 3 });
    A.deco('shutter', s * (hw - 0.05), 0, 15, { yaw: -s * PI / 2, w: 3.4, col: s > 0 ? 2 : 4 });
    A.deco('pole', s * (hw - 1.2), 0, 18, { h: 6 }); A.light(s * (hw - 1.6), 5.6, 18, 0xffc080, 12, 14);
  }
  // the far street (z = d) is open: the clones come from there and from the alleys
  if (!sp.open) A.box(0, 6, d + 7, w + 20, 12, 2, 'facade');
  if (!sp.open) for (const x of [-12, -4, 6, 14]) A.deco('balcony', x, 4.2, d + 6, { yaw: PI, w: 2.6 });
  // cover in the square: the dry fountain in the middle, a kiosk, a burnt bus across the far street, low walls
  A.deco('fountain', 0, 0, 18, { r: 3.2 }); A.box(0, 0.5, 18, 6, 1, 6, 'stone', { col: '#9a8f80', round: 1 });
  A.block(-9, 0, 10, 3, 2.6, 2.2, 'paint', { col: '#2f6a5a' }); A.deco('kiosk', -9, 0, 10, {});
  A.block(4, 0, d - 3, 10, 3.0, 2.8, 'paint', { col: '#2c2a2c', yaw: 0.15 }); A.deco('box', 4, 3.05, d - 3, { w: 9.4, h: 0.1, d: 2.6, col: '#1a1a1c', mat: 'metal', yaw: 0.15 });
  if (sp.open) { const c = Math.cos(0.15), s = Math.sin(0.15), at = (x, y, z, o) => A.deco('box', 4 + x * c + z * s, y, d - 3 - x * s + z * c, { yaw: 0.15, ...o }); for (const f of [-1, 1]) { for (let i = 0; i < 6; i++) at(-3.9 + i * 1.5, 2.05, f * 1.41, { w: 1.2, h: 0.9, d: 0.05, col: '#07090b', mat: 'paint' }); at(0, 1.25, f * 1.41, { w: 9.9, h: 0.16, d: 0.04, col: '#7a4a24', mat: 'paint' }); for (const x of [-3.3, 3.1]) at(x, 0.42, f * 1.3, { w: 0.95, h: 0.84, d: 0.3, col: '#0c0c0d', mat: 'paint' }); } } // the burnt bus
  for (const [x, z, l, y] of [[-11, 30, 4, 0.3], [11, 9, 4, -0.2], [9, 28, 3, 0.5]]) A.block(x, 0, z, l, 1.1, 0.5, 'concrete', { yaw: y });
  A.deco('pole', -5, 0, 4, { h: 5 }); A.deco('pole', 5, 0, 4, { h: 5 });
  A.light(0, 6, 3, 0xffd8a0, 22, 18); A.light(0, 7, 26, 0xa0c0ff, 10, 22);
  if (!defend) { A.deco('neon', -hw - 5.95, 3.3, 24.5, { yaw: PI / 2, text: 'حارة السينما', col: '#ffb050' }); A.light(-hw - 4, 3, 24.5, 0xffb060, 6, 8); A.mark('use', -hw - 4, 0, 24.5, { id: 'place', d: 'quarter', r: 2.8 }); }
  if (!defend) { A.mark('player', 0, 0, 6, { yaw: PI }); A.mark('checkpoint', 0, 0, 6, { yaw: PI, r: 2 }); A.mark('use', 0, 0, 1.6, { id: 'indoor', r: 2.2, label: 'الباب: ادخل السينما' }); return; }
  A.mark('player', 0, 0, 5, { yaw: PI }); A.mark('player', 2, 0, 5, { yaw: PI }); A.mark('checkpoint', 0, 0, 5, { yaw: PI, r: 2 });
  A.mark('door', 0, 0, 1.2, {});
  // build pads: the places are fixed (designed), the player chooses which to build
  const pads = [
    ['turret', -6, 6], ['turret', 6, 6], ['turret', -11, 19], ['turret', 11, 19],
    ['fire', 0, 12.4], ['fire', 0, 26], ['silence', -12, 31], ['silence', 12, 31],
    ['float', -5, 23], ['float', 5, 23], ['mirror', 0, 8.4], ['barrier', -14.4, 24.5], ['barrier', 14.4, 24.5], ['barrier', -6, 35], ['barrier', 8, 35.5],
  ];
  pads.forEach(([kind, x, z], i) => A.mark('pad', x, 0, z, { kind, i, yaw: kind === 'barrier' && Math.abs(x) > 13 ? PI / 2 : 0 }));
  // spawn mouths: the far street and the two alleys
  for (const [x, z, tag] of [[-12, d + 3, 'far'], [0, d + 3, 'far'], [12, d + 3, 'far'], [-hw - 4.5, 24.5, 'alleyL'], [hw + 4.5, 24.5, 'alleyR']]) A.mark('spawn', x, 0, z, { tag });
  for (const [x, z] of [[-8, 30], [8, 30], [0, 34], [-4, 16], [4, 16]]) A.mark('drop', x, 0, z); // where floating clones come down (night 3)
}
