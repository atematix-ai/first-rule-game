// Test arena (phase 3): a walled yard with a raised deck, stairs, a ramp, crates to mantle,
// a central container stack to fight around, explosive barrels and sniper/gunner perches.
export function arena(A, sp, rng) {
  const { w = 46, d = 46, h = 8 } = sp.size;
  A.block(0, -1, 0, w, 1, d, 'asphalt', { nav: 1 });
  A.block(-w / 2 - 0.5, -1, 0, 1, h + 1, d, 'brick'); A.block(w / 2 + 0.5, -1, 0, 1, h + 1, d, 'brick');
  A.block(0, -1, -d / 2 - 0.5, w + 2, h + 1, 1, 'brick'); A.block(0, -1, d / 2 + 0.5, w + 2, h + 1, 1, 'brick');
  // raised deck along the back wall with stairs on the left and a ramp on the right
  const dw = w * 0.62, dz = -d / 2 + 4;
  A.block(0, 0, dz, dw, 2.4, 8, 'concrete');
  for (let i = 0; i < 6; i++) A.block(-dw / 2 - 1.2, 0, dz + 4 - 0.45 - i * 0.9 + 0.9 * 0, 2.4, 0.4 * (i + 1), 0.9, 'concrete', {});
  A.ramp(dw / 2 + 1.5, 0, dz, 3, 2.4, 8, Math.PI, 'metal');
  A.block(0, 2.4, dz + 3.9, dw, 1.0, 0.2, 'rail', { thin: 1 }); // railing (cover while on the deck)
  // central container stack: a landmark you can climb (crate -> container -> top)
  A.block(0, 0, 2, 2.6, 2.6, 6.2, 'container', { yaw: 0.25 });
  A.block(1.3, 2.6, 1.0, 2.6, 2.6, 6.2, 'container', { yaw: 1.4 });
  A.block(-2.6, 0, 4.5, 1.4, 1.3, 1.4, 'crate', {});
  // low walls for cover at the sides
  A.block(-w / 2 + 6, 0, 8, 0.6, 1.2, 7, 'concrete'); A.block(w / 2 - 6, 0, -2, 0.6, 1.2, 7, 'concrete');
  // random crates (seeded per run) — cover and mantle steps
  const keep = [[0, 2, 5], [0, -d / 2 + 4, 9]];
  for (let i = 0, n = 0; i < 60 && n < 12; i++) {
    const x = rng.range(-w / 2 + 3, w / 2 - 3), z = rng.range(-d / 2 + 10, d / 2 - 5), s = rng.pick([1, 1.2, 1.6, 2.2]);
    if (keep.some(([kx, kz, r]) => Math.hypot(x - kx, z - kz) < r)) continue;
    keep.push([x, z, s + 2]); n++;
    A.block(x, 0, z, s, rng.pick([1, 1.2, 1.6, 2.4]), s * rng.range(1, 1.8), 'crate', { yaw: rng.range(-0.4, 0.4) });
  }
  for (let i = 0, n = 0; i < 40 && n < 6; i++) {
    const x = rng.range(-w / 2 + 2, w / 2 - 2), z = rng.range(-d / 2 + 9, d / 2 - 6);
    if (keep.some(([kx, kz, r]) => Math.hypot(x - kx, z - kz) < r * 0.7)) continue;
    keep.push([x, z, 2]); n++; A.prop('barrel', x, 0, z);
  }
  A.mark('player', 0, 0, d / 2 - 3, { yaw: 0 });
  A.mark('checkpoint', 0, 0, d / 2 - 3, { yaw: 0, r: 3 });
  // spawn doors: along the back deck and the side walls
  const sp2 = [[-w / 2 + 2, 0, -6], [w / 2 - 2, 0, -8], [-w / 2 + 2, 0, 12], [w / 2 - 2, 0, 10], [-dw / 2 + 2, 2.4, dz - 2], [dw / 2 - 2, 2.4, dz - 2], [0, 2.4, dz - 2], [-w / 2 + 3, 0, -d / 2 + 10], [w / 2 - 3, 0, -d / 2 + 10]];
  for (const [x, y, z] of sp2) A.mark('spawn', x, y, z);
  for (const x of [-dw / 2 + 2, -4, 4, dw / 2 - 2]) A.mark('perch', x, 2.4, dz);
  A.light(0, 7, 0, 0xffc890, 40, 30);
}
