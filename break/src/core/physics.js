// Static world collision: boxes (optionally yaw-rotated) and ramps, in a 2D spatial hash.
// Bodies are vertical cylinders (feet position p, radius r, height h). Pure JS, no three.
// Box record: {x,y,z centre, hx,hy,hz half sizes, yaw, ramp(0|1), solid, nav, mat, tags, id}
const EPS = 1e-4;

export class World {
  constructor(cell = 4) {
    this.cell = cell; this.grid = new Map(); this.boxes = []; this.stamp = 1;
    this.dyn = []; // dynamic box bodies (cars, crates) that also block movement
  }
  key(i, j) { return i * 73856093 ^ j * 19349663; }
  add(b) {
    b.id = this.boxes.length; b.yaw = b.yaw || 0; b.c = Math.cos(b.yaw); b.s = Math.sin(b.yaw);
    if (b.solid === undefined) b.solid = true;
    const ex = Math.abs(b.c) * b.hx + Math.abs(b.s) * b.hz, ez = Math.abs(b.s) * b.hx + Math.abs(b.c) * b.hz;
    b.minx = b.x - ex; b.maxx = b.x + ex; b.minz = b.z - ez; b.maxz = b.z + ez; b.miny = b.y - b.hy; b.maxy = b.y + b.hy;
    b._st = 0;
    this.boxes.push(b);
    const C = this.cell;
    for (let i = Math.floor(b.minx / C); i <= Math.floor(b.maxx / C); i++)
      for (let j = Math.floor(b.minz / C); j <= Math.floor(b.maxz / C); j++) {
        const k = this.key(i, j); let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(b);
      }
    return b;
  }
  // Remove a box (e.g. destructible wall). Keeps ids stable by marking dead.
  remove(b) { b.dead = true; b.solid = false; }
  query(minx, minz, maxx, maxz, out = []) {
    out.length = 0; const st = ++this.stamp, C = this.cell;
    for (let i = Math.floor(minx / C); i <= Math.floor(maxx / C); i++)
      for (let j = Math.floor(minz / C); j <= Math.floor(maxz / C); j++) {
        const a = this.grid.get(this.key(i, j)); if (!a) continue;
        for (const b of a) if (b._st !== st && !b.dead) { b._st = st; if (b.maxx >= minx && b.minx <= maxx && b.maxz >= minz && b.minz <= maxz) out.push(b); }
      }
    for (const d of this.dyn) if (!d.dead && d.maxx >= minx && d.minx <= maxx && d.maxz >= minz && d.minz <= maxz) out.push(d);
    return out;
  }
  // local coords of a world XZ point in box frame
  static loc(b, x, z) { const dx = x - b.x, dz = z - b.z; return [dx * b.c - dz * b.s, dx * b.s + dz * b.c]; }
  static wdir(b, lx, lz) { return [lx * b.c + lz * b.s, -lx * b.s + lz * b.c]; }
  // top surface height of a box at world x,z (ramps slope along local z)
  static topAt(b, x, z) {
    if (!b.ramp) return b.maxy;
    const [, lz] = World.loc(b, x, z); const t = Math.min(1, Math.max(0, (lz + b.hz) / (2 * b.hz)));
    return b.miny + t * 2 * b.hy;
  }
  // circle (x,z,r) vs box footprint: returns [penetration, nx, nz] or null
  static circleRect(b, x, z, r) {
    const [lx, lz] = World.loc(b, x, z);
    const cx = Math.max(-b.hx, Math.min(b.hx, lx)), cz = Math.max(-b.hz, Math.min(b.hz, lz));
    let dx = lx - cx, dz = lz - cz; const d2 = dx * dx + dz * dz;
    if (d2 > r * r) return null;
    if (d2 > EPS * EPS) { const d = Math.sqrt(d2); const [nx, nz] = World.wdir(b, dx / d, dz / d); return [r - d, nx, nz]; }
    // centre inside: push out along the smallest axis
    const px = b.hx - Math.abs(lx), pz = b.hz - Math.abs(lz);
    if (px < pz) { const [nx, nz] = World.wdir(b, Math.sign(lx) || 1, 0); return [px + r, nx, nz]; }
    const [nx, nz] = World.wdir(b, 0, Math.sign(lz) || 1); return [pz + r, nx, nz];
  }
  // highest walkable top under (x,z) circle with top <= maxY. Returns {y, box} or null.
  floorAt(x, z, r, maxY, minY = -1e9, out) {
    const list = this.query(x - r, z - r, x + r, z + r, this._q1 || (this._q1 = []));
    let best = null, by = minY;
    for (const b of list) {
      if (!b.solid) continue;
      if (!World.circleRect(b, x, z, r * 0.75)) continue;
      const top = World.topAt(b, x, z);
      if (top <= maxY + EPS && top > by) { by = top; best = b; }
    }
    if (out) { out.y = by; out.box = best; }
    return best ? by : null;
  }
  // Move a cylinder body. body: {p:[x,y,z], v:[x,y,z], r, h, onGround, stepH}
  // Returns contact info in body.hitWall (normal) / body.hitCeil / body.landed.
  move(body, dt) {
    const p = body.p, v = body.v, r = body.r, h = body.h;
    const sub = Math.max(1, Math.ceil(Math.hypot(v[0], v[1], v[2]) * dt / (r * 0.5)));
    const sdt = dt / sub;
    body.hitWall = null; body.hitCeil = false; body.landed = false;
    const wasGround = body.onGround; let ground = false;
    const list = this._q2 || (this._q2 = []);
    for (let s = 0; s < sub; s++) {
      let stepTop = null;
      // horizontal
      p[0] += v[0] * sdt; p[2] += v[2] * sdt;
      this.query(p[0] - r - 1, p[2] - r - 1, p[0] + r + 1, p[2] + r + 1, list);
      for (let it = 0; it < 3; it++) {
        let any = false;
        for (const b of list) {
          if (!b.solid || b.ramp) continue;
          const feet = p[1], top = b.maxy;
          if (top <= feet + EPS || b.miny >= feet + h) continue; // no vertical overlap
          const c = World.circleRect(b, p[0], p[2], r); if (!c) continue;
          // step up small ledges when grounded
          if ((wasGround || body.onGround) && top - feet <= (body.stepH ?? 0.45) && this.headClear(p[0], p[2], r, top, h, list)) {
            p[1] = top; stepTop = top; body.stepped = (body.stepped || 0) + (top - feet); continue;
          }
          p[0] += c[1] * c[0]; p[2] += c[2] * c[0];
          const vn = v[0] * c[1] + v[2] * c[2];
          if (vn < 0) { v[0] -= vn * c[1]; v[2] -= vn * c[2]; }
          body.hitWall = [c[1], c[2], b]; any = true;
        }
        if (!any) break;
      }
      // vertical
      const prevFeet = p[1];
      p[1] += v[1] * sdt;
      this.query(p[0] - r, p[2] - r, p[0] + r, p[2] + r, list);
      let floorY = -1e9, ceilY = 1e9;
      for (const b of list) {
        if (!b.solid) continue;
        if (!World.circleRect(b, p[0], p[2], r * 0.75)) continue;
        const top = World.topAt(b, p[0], p[2]);
        // floor: we were above (or within step) the top
        if (top <= Math.max(prevFeet, p[1]) + (b.ramp ? 0.5 : 0.02) && top > floorY) floorY = top;
        if (!b.ramp && b.miny >= prevFeet + h - 0.05 && b.miny < ceilY) ceilY = b.miny;
      }
      if (stepTop != null && stepTop > floorY && p[1] <= stepTop + EPS) floorY = stepTop; // the ledge we just stepped onto
      if (p[1] <= floorY + EPS && v[1] <= 0.01) { if (!ground && !wasGround && v[1] < -1) body.landed = -v[1]; p[1] = floorY; v[1] = 0; ground = true; }
      else if (wasGround && v[1] <= 0 && p[1] - floorY < (body.stepH ?? 0.45) + 0.07 && p[1] - floorY > 0) { p[1] = floorY; v[1] = 0; ground = true; } // snap down stairs/ramps
      if (p[1] + h > ceilY) { p[1] = ceilY - h; if (v[1] > 0) v[1] = 0; body.hitCeil = true; }
    }
    body.onGround = ground;
    if (p[1] < -60) body.fellOut = true;
  }
  headClear(x, z, r, y, h, list) {
    for (const b of list) {
      if (!b.solid || b.ramp) continue;
      if (b.miny < y + h && b.maxy > y + 0.01 && World.circleRect(b, x, z, r * 0.9)) return false;
    }
    return true;
  }
  // Ray vs world. Returns {t, x,y,z, nx,ny,nz, box} or null. dir must be normalised.
  raycast(ox, oy, oz, dx, dy, dz, maxD, filter) {
    let best = null, bt = maxD;
    const C = this.cell, st = ++this.stamp;
    // walk grid cells along the ray (2D DDA in XZ)
    let i = Math.floor(ox / C), j = Math.floor(oz / C);
    const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
    const tdx = Math.abs(dx) > 1e-9 ? C / Math.abs(dx) : 1e9, tdz = Math.abs(dz) > 1e-9 ? C / Math.abs(dz) : 1e9;
    let tx = Math.abs(dx) > 1e-9 ? ((dx > 0 ? (i + 1) * C - ox : ox - i * C) / Math.abs(dx)) : 1e9;
    let tz = Math.abs(dz) > 1e-9 ? ((dz > 0 ? (j + 1) * C - oz : oz - j * C) / Math.abs(dz)) : 1e9;
    let tcell = 0;
    for (let n = 0; n < 512 && tcell <= bt; n++) {
      const a = this.grid.get(this.key(i, j));
      if (a) for (const b of a) {
        if (b._st === st || b.dead) continue; b._st = st;
        if ((!b.solid && !b.shootable) || b.see) continue; if (filter && !filter(b)) continue;
        const h = rayBox(b, ox, oy, oz, dx, dy, dz, bt); if (h && h.t < bt) { bt = h.t; best = h; best.box = b; }
      }
      if (tx < tz) { tcell = tx; tx += tdx; i += si; } else { tcell = tz; tz += tdz; j += sj; }
    }
    for (const b of this.dyn) {
      if (b.dead) continue;
      const h = rayBox(b, ox, oy, oz, dx, dy, dz, bt); if (h && h.t < bt) { bt = h.t; best = h; best.box = b; }
    }
    if (best) { best.x = ox + dx * best.t; best.y = oy + dy * best.t; best.z = oz + dz * best.t; }
    return best;
  }
  los(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz);
    if (d < 1e-3) return true;
    return !this.raycast(ax, ay, az, dx / d, dy / d, dz / d, d - 0.05);
  }
}

// slab test in the box's local frame (yaw only). Ramps are treated as their bounding box,
// except for rays from above, which use the sloped plane.
export function rayBox(b, ox, oy, oz, dx, dy, dz, maxT) {
  const [lox, loz] = World.loc(b, ox, oz);
  const ldx = dx * b.c - dz * b.s, ldz = dx * b.s + dz * b.c;
  const loy = oy - b.y;
  let tmin = 0, tmax = maxT, nx = 0, ny = 0, nz = 0;
  const ax = [[lox, ldx, b.hx, 0], [loy, dy, b.hy, 1], [loz, ldz, b.hz, 2]];
  for (const [o, d, hlf, k] of ax) {
    if (Math.abs(d) < 1e-9) { if (o < -hlf || o > hlf) return null; continue; }
    let t1 = (-hlf - o) / d, t2 = (hlf - o) / d, s = -1;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; s = 1; }
    if (t1 > tmin) { tmin = t1; nx = k === 0 ? s : 0; ny = k === 1 ? s : 0; nz = k === 2 ? s : 0; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (tmin <= 0 && nx === 0 && ny === 0 && nz === 0) { /* origin inside */ return { t: 0, nx: 0, ny: 1, nz: 0 }; }
  const [wx, wz] = World.wdir(b, nx, nz);
  return { t: tmin, nx: wx, ny, nz: wz };
}

// Ray vs sphere / capsule for entity hitboxes.
export function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const lx = ox - cx, ly = oy - cy, lz = oz - cz;
  const b = lx * dx + ly * dy + lz * dz, c = lx * lx + ly * ly + lz * lz - r * r;
  const disc = b * b - c; if (disc < 0) return -1;
  const t = -b - Math.sqrt(disc); return t >= 0 ? t : (c < 0 ? 0 : -1);
}
export function rayCapsuleY(ox, oy, oz, dx, dy, dz, cx, y0, y1, cz, r) {
  // infinite cylinder along Y, then clamp; plus end spheres
  const lx = ox - cx, lz = oz - cz;
  const a = dx * dx + dz * dz; let best = -1;
  if (a > 1e-9) {
    const b = lx * dx + lz * dz, c = lx * lx + lz * lz - r * r, disc = b * b - a * c;
    if (disc >= 0) { const t = (-b - Math.sqrt(disc)) / a; const y = oy + dy * t; if (t >= 0 && y >= y0 && y <= y1) best = t; }
  }
  for (const yy of [y0, y1]) { const t = raySphere(ox, oy, oz, dx, dy, dz, cx, yy, cz, r); if (t >= 0 && (best < 0 || t < best)) best = t; }
  return best;
}
